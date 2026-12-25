// Private coordinator prototype. No deploy adapter or network access.
// Context, destination and receipt must come from trusted control-plane reads.
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';

function requireTrue(ok) { if (!ok) throw Error('publication refused'); }
const hash = b => createHash('sha256').update(b).digest('hex');
const hex = s => typeof s==='string' && /^[0-9a-f]{64}$/.test(s);
const mac = (key,value) => createHmac('sha256',key).update(JSON.stringify(value)).digest('hex');
const same = (a,b) => hex(a) && hex(b) && timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));

export const schema = `
CREATE TABLE publication(
 target TEXT PRIMARY KEY, generation INTEGER NOT NULL, prior TEXT NOT NULL,
 approval TEXT NOT NULL UNIQUE, state TEXT NOT NULL CHECK(state IN ('ready','pending','published','void')),
 artifact TEXT, receipt TEXT
);
CREATE TRIGGER forward_only BEFORE UPDATE OF generation ON publication
 WHEN OLD.state NOT IN ('published','void') OR NEW.state!='ready' OR NEW.generation<=OLD.generation
 OR NEW.prior!=(CASE OLD.state WHEN 'void' THEN OLD.prior ELSE OLD.artifact END) OR NEW.approval=OLD.approval
 BEGIN SELECT RAISE(ABORT,'hold'); END;
-- Within one generation: ready, pending, then published with its receipt, or void once the provider has fenced it.
CREATE TRIGGER one_way BEFORE UPDATE ON publication
 WHEN NEW.generation=OLD.generation AND (NEW.prior!=OLD.prior OR NEW.approval!=OLD.approval OR
 (OLD.artifact IS NOT NULL AND NEW.artifact IS NOT OLD.artifact) OR NOT (
  (OLD.state='ready' AND NEW.state IN ('pending','void')) OR (OLD.state='pending' AND NEW.state='void') OR
  (OLD.state='pending' AND NEW.state='published' AND NEW.artifact IS NOT NULL AND NEW.receipt IS NOT NULL)))
 BEGIN SELECT RAISE(ABORT,'hold'); END;
CREATE TRIGGER one_target BEFORE UPDATE OF target ON publication WHEN NEW.target!=OLD.target BEGIN SELECT RAISE(ABORT,'hold'); END;
CREATE TRIGGER kept BEFORE DELETE ON publication BEGIN SELECT RAISE(ABORT,'hold'); END;
CREATE TRIGGER single BEFORE INSERT ON publication WHEN EXISTS (SELECT 1 FROM publication WHERE target=NEW.target)
 BEGIN SELECT RAISE(ABORT,'hold'); END;
`;

// Ordered D1-compatible tags. Use identical cell types and JSON encoding.
export function tabTags(key,environment,generation,tabs) {
  requireTrue(Buffer.isBuffer(key) && key.length>=32 && Array.isArray(tabs) && tabs.length>0);
  const names=new Set();
  return tabs.map(([name,rows])=>{
    requireTrue(typeof name==='string' && name.length && !names.has(name) && Array.isArray(rows));
    names.add(name);
    return mac(key,[environment,generation,name,rows]);
  });
}

// The exact list the reviewer signs for the site.
export const sitePayload=({target,environment,generation,sha,run,prior,scope,worker=null},tags,digest,size,{issued,expires})=>
  ['wh-pages-v1',target,environment,generation,sha,run,prior,scope,tags,digest,size,issued,expires,...(worker===null?[]:[worker])];

export function admit(db,ctx,grant,artifact,tabs,keys) {
  const {target,environment,generation,sha,run,attempt,now,prior,approval,scope}=ctx;
  requireTrue(['test','production'].includes(environment) && target==='pages-'+environment &&
    Number.isSafeInteger(generation) && generation>0 && typeof sha==='string' && /^[0-9a-f]{40}$/.test(sha) &&
    typeof run==='string' && /^[1-9][0-9]*$/.test(run) && attempt===1 && hex(prior) && hex(approval) &&
    Number.isSafeInteger(now) && Buffer.isBuffer(keys.review) && keys.review.length>=32 &&
    !keys.review.equals(keys.tabs) && Buffer.isBuffer(artifact) && artifact.length>0);
  // Bind a single complete, previously reviewed Pages archive. Never re-open a source path.
  const bytes=Buffer.from(artifact);
  const digest=hash(bytes);
  requireTrue(['snapshot','unchanged'].includes(scope));
  const tags=tabTags(keys.tabs,environment,generation,tabs);
  const {issued,expires,signature}=grant;
  requireTrue(Number.isSafeInteger(issued) && Number.isSafeInteger(expires) &&
    issued<=now && now<expires && expires-issued<=900);
  const payload=sitePayload(ctx,tags,digest,bytes.length,grant);
  requireTrue(same(mac(keys.review,payload),signature) && same(hash(signature),approval));
  // Atomic compare-and-set. No automatic lease expiry or re-upload on uncertainty.
  const result=db.prepare(`UPDATE publication SET state='pending',artifact=?
    WHERE target=? AND generation=? AND prior=? AND approval=? AND state='ready'`)
    .run(digest,target,generation,prior,approval);
  requireTrue(result.changes===1);
  return {bytes,digest};
}

// Private adapter must verify provider receipt, current pointer AND complete readback.
// A partial, missing or ambiguous result remains pending for manual reconciliation.
export function reconcile(db,ctx,observation) {
  const {target,generation,approval}=ctx;
  const {destination,version,active,archive,complete,previous}=observation;
  requireTrue(destination===target && typeof version==='string' && version.length>0 &&
    active===version && complete===true && Buffer.isBuffer(archive) && hex(previous));
  const digest=hash(archive);
  const result=db.prepare(`UPDATE publication SET state='published',receipt=?
    WHERE target=? AND generation=? AND approval=? AND prior=? AND artifact=? AND state='pending'`)
    .run(version,target,generation,approval,previous,digest);
  requireTrue(result.changes===1);
}

// Reference contract only. Do not adapt a non-atomic provider by setting a flag.
// stage must be private. promote must atomically check target, prior and generation.
export async function publish(db,ctx,grant,artifact,tabs,keys,provider,clock=()=>ctx.now) {
  requireTrue(provider.atomicPromotion===true && provider.privateStage===true);
  const frozen={...ctx};
  const {bytes,digest}=admit(db,frozen,grant,artifact,tabs,keys);
  const stage=await provider.stage(bytes,digest);
  requireTrue(stage.complete===true && Buffer.isBuffer(stage.archive) &&
    hash(stage.archive)===digest && typeof stage.id==='string' && stage.id.length>0);
  // Staging a whole site takes time: an approval that expired meanwhile never promotes.
  requireTrue(clock()<grant.expires);
  await provider.promote(frozen.target,stage.id,digest,frozen.prior,frozen.generation,frozen.approval);
  const observed=await provider.observe(frozen.target);
  requireTrue(observed.version===stage.id);
  reconcile(db,frozen,observed);
}
