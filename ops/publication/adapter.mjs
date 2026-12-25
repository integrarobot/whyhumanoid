// Protected adapter: runs one approved step and closes it only with an observation. A lost answer leaves the step
// pending and the turn taken; recover() looks at the destination and never sends anything again.
import { publish, reconcile } from '../cloud/pages-admission.mjs';
import { allowedChange, archive, manifestOf, sha256, unpack } from './package.mjs';
import { refuse } from './coordinator.mjs';

// Activation is a separate, reviewed decision (README.md, "Minimum requirements"). While closed, only synthetic
// destinations run: a destination says so itself and the real ones do not exist in this folder.
export const PUBLICATION_OPEN = false;
const allowed = (destination) => { if (!PUBLICATION_OPEN && destination?.synthetic !== true) refuse('publication is closed'); };

// D1 step. d1 is the environment's database, reached only by the coordinator; send() starts the approved run.
export async function runImport(co, generation, row, { d1, send, synthetic }) {
  allowed({ synthetic });
  co.begin(generation);
  await d1.prepare(`INSERT INTO import_admission(generation,environment,run,sha,body_hash,source_hash,values_hash)
    VALUES(?,?,?,?,?,?,?)`).bind(row.generation, row.environment, row.run, row.sha, row.body_hash, row.source_hash, row.values_hash).run();
  try { await send(); } catch { /* the answer proves nothing: observe */ }
  return recoverImport(co, generation, { d1 });
}
export async function recoverImport(co, generation, { d1, fence = false }) {
  const read = () => d1.prepare('SELECT * FROM import_admission WHERE generation=?').bind(generation).first();
  let row = await read();
  if (fence && !row) {
    // The reservation never arrived. A closed one takes its generation, so a late one is refused.
    await d1.prepare("INSERT INTO import_admission(generation,environment,run,sha,body_hash,source_hash,values_hash) VALUES(?,?,?,'-','-','-','-')")
      .bind(generation, co.step(generation).environment, `closed-${generation}`).run();
    row = await read();
  }
  if (fence && row && ['ready', 'pending'].includes(row.state)) {
    // The conditional update and the import's own transaction exclude each other: whichever commits first decides.
    await d1.prepare("UPDATE import_admission SET state='hold' WHERE generation=? AND state IN ('ready','pending')").bind(generation).run();
    row = await read();
  }
  const action = co.step(generation).action;
  const applied = action === 'dry' ? row?.state === 'done' : ['committed', 'done'].includes(row?.state) && row.import_id;
  if (!applied && row?.state !== 'hold') return 'pending';
  await d1.prepare("UPDATE import_admission SET state='reconciled' WHERE generation=?").bind(generation).run();
  return co.settle(generation, applied ? { outcome: 'applied', receipt: row.receipt ?? `observed ${row.import_id}` }
    : { outcome: 'not_applied', fenced: true, receipt: row.receipt ?? 'held before any commit' });
}

// Site step: the exact archive that was reviewed. previous is the manifest of the version being served.
export async function runSite(co, db, generation, { files, previous, ctx, grant, tabs, keys, clock, site }) {
  allowed(site);
  const step = co.step(generation), turn = co.turn(step.turn), bytes = archive(files), manifest = manifestOf(files);
  if (sha256(JSON.stringify(manifest)) !== turn.manifest) refuse('not the reserved package');
  if (turn.kind !== 'rollback') allowedChange(turn.kind, previous, manifest);
  co.begin(generation);
  try { await publish(db, ctx, grant, bytes, tabs, keys, site, clock); } catch (e) {
    const row = db.prepare('SELECT state FROM publication WHERE target=?').get(ctx.target);
    if (row.state !== 'published') return { state: 'pending', reason: e.message };
  }
  return { state: co.settle(generation, { outcome: 'applied', receipt: sha256(bytes) }) };
}
export async function recoverSite(co, db, generation, { ctx, site, fence = false }) {
  const row = db.prepare('SELECT * FROM publication WHERE target=?').get(ctx.target);
  if (row.generation !== generation) refuse('another generation holds the site');
  if (row.state === 'pending') {
    const seen = await site.observe(ctx.target);
    if (seen.generation === generation && sha256(seen.archive) === row.artifact) reconcile(db, ctx, seen);
  }
  if (db.prepare('SELECT state FROM publication WHERE target=?').get(ctx.target).state === 'published') return co.settle(generation, { outcome: 'applied', receipt: row.artifact });
  if (!fence) return 'pending';
  const closed = await site.fence(ctx.target, generation);
  if (closed.fenced !== true || closed.active !== ctx.prior) return 'pending';
  return co.settle(generation, { outcome: 'not_applied', fenced: true, receipt: 'fenced before promotion' });
}
// Periodic check of what is served. A difference with nobody publishing stops both routes.
export async function watch(co, site, target) {
  const seen = await site.observe(target);
  let digest = sha256(seen.archive);
  try { unpack(seen.archive); } catch { digest = `unreadable ${digest}`; }
  return co.reportDrift(digest);
}
