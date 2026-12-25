import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash,createHmac} from 'node:crypto';
import {admit,reconcile,schema} from './pages-admission.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const sign=(key,p)=>createHmac('sha256',key).update(JSON.stringify(p)).digest('hex');
function fixture(scope='snapshot'){
  const db=new DatabaseSync(':memory:'); db.exec(schema);
  const keys={review:Buffer.alloc(32,1),tabs:Buffer.alloc(32,2)};
  const ctx={target:'pages-test',environment:'test',generation:4,sha:'a'.repeat(40),run:'88',
    prior:hash('previous'),scope,attempt:1,now:100};
  const tabs=[['One',[[0,false]]],['Two',[['example']]]];
  const artifact=Buffer.from('synthetic complete bundle');
  const tags=tabs.map(([tab,rows])=>sign(keys.tabs,['test',4,tab,rows]));
  const signature=sign(keys.review,['wh-pages-v1','pages-test','test',4,ctx.sha,'88',ctx.prior,
    scope,tags,hash(artifact),artifact.length,90,200]);
  ctx.approval=hash(signature);
  const grant={issued:90,expires:200,signature};
  db.prepare("INSERT INTO publication VALUES('pages-test',4,?,?,'ready',NULL,NULL)").run(ctx.prior,ctx.approval);
  const go=()=>admit(db,ctx,grant,artifact,tabs,keys);
  const state=()=>db.prepare('SELECT state FROM publication').get().state;
  const seen={destination:ctx.target,version:'v4',active:'v4',archive:Buffer.from(artifact),complete:true,previous:ctx.prior};
  return {db,ctx,grant,artifact,tabs,go,state,seen};
}
for(const [name,alter] of Object.entries({
  unsigned:f=>delete f.grant.signature, forged:f=>f.grant.signature='0'.repeat(64),
  expired:f=>f.ctx.now=200, future:f=>f.ctx.now=89, old:f=>f.ctx.generation--,
  rerun:f=>f.ctx.attempt++, otherRun:f=>f.ctx.run='89', wrongSha:f=>f.ctx.sha='b'.repeat(40),
  production:f=>f.ctx.environment='production', wrongBase:f=>f.ctx.prior=hash('foreign'),
  changed:f=>f.artifact[0]++, typed:f=>f.tabs[0][1][0][0]='0',
  missing:f=>f.tabs.pop(), extra:f=>f.tabs.push(['Three',[]]), order:f=>f.tabs.reverse(),
  replaced:f=>f.ctx.approval=hash('other'),
  staleSigned:f=>f.db.exec("UPDATE publication SET state='pending',artifact='x'; UPDATE publication SET state='published',receipt='v'; UPDATE publication SET generation=5,state='ready',prior='x',approval='next',artifact=NULL,receipt=NULL")
})){
  test(name,()=>{const f=fixture();alter(f);assert.throws(f.go);assert.equal(f.state(),'ready');});
}
for(const scope of ['snapshot','unchanged']) test(scope+' one reservation, immutable input, recovery',()=>{
  const f=fixture(scope);const ticket=f.go();f.artifact.fill(0);
  assert.deepEqual(ticket.bytes,f.seen.archive);assert.throws(f.go);
  assert.throws(()=>f.db.exec("UPDATE publication SET generation=5,state='ready'"));
  for(const bad of [{complete:false},{archive:ticket.bytes.subarray(1)},{active:'v3'},
    {previous:hash('foreign')},{destination:'pages-production'}]){
    assert.throws(()=>reconcile(f.db,f.ctx,{...f.seen,...bad}));assert.equal(f.state(),'pending');
  }
  reconcile(f.db,f.ctx,f.seen);assert.equal(f.state(),'published');assert.throws(f.go);
  assert.throws(()=>reconcile(f.db,f.ctx,f.seen));
});

import {publish} from './pages-admission.mjs';
for (const mode of ['nonAtomic','partial','changedPrior','lost','ok']) test('promotion '+mode,async()=>{
  const f=fixture();
  let promotions=0;
  const adapter={
    privateStage:true,atomicPromotion:mode!=='nonAtomic',
    stage:async bytes=>({id:'v4',archive:bytes,complete:mode!=='partial'}),
    promote:async(target,id,digest,prior,generation,approval)=>{
      assert.equal(target,'pages-test');assert.equal(id,'v4');assert.equal(hash(f.artifact),digest);
      assert.equal(generation,4);assert.equal(approval,f.ctx.approval);
      assert.equal(prior,mode==='changedPrior'?hash('foreign'):f.ctx.prior);
      promotions++;
      if(mode==='lost') throw Error('lost');
    },
    observe:async()=>f.seen,
  };
  const run=()=>publish(f.db,f.ctx,f.grant,f.artifact,f.tabs,
    {review:Buffer.alloc(32,1),tabs:Buffer.alloc(32,2)},adapter);
  if(mode==='ok') await run(); else await assert.rejects(run);
  assert.equal(f.state(),mode==='ok'?'published':mode==='nonAtomic'?'ready':'pending');
  if(mode==='lost'){await assert.rejects(run);reconcile(f.db,f.ctx,f.seen);}
  assert.equal(promotions,['ok','lost'].includes(mode)?1:0);
});

test('state only moves forward; history stays',()=>{
  const f=fixture();f.go();
  for(const sql of ["UPDATE publication SET state='ready'","UPDATE publication SET state='published'","DELETE FROM publication",
    "UPDATE publication SET prior='x'","UPDATE publication SET artifact='x'","UPDATE publication SET target='other'",
    "INSERT OR REPLACE INTO publication VALUES('pages-test',1,'p','a','ready',NULL,NULL)"])
    assert.throws(()=>f.db.exec(sql),/hold/,sql);
  assert.equal(f.state(),'pending');
});
test('an approval that expires while staging never promotes',async()=>{
  const f=fixture();let promoted=0;
  const adapter={privateStage:true,atomicPromotion:true,stage:async b=>({id:'v4',archive:b,complete:true}),
    promote:async()=>{promoted++},observe:async()=>f.seen};
  await assert.rejects(publish(f.db,f.ctx,f.grant,f.artifact,f.tabs,
    {review:Buffer.alloc(32,1),tabs:Buffer.alloc(32,2)},adapter,()=>200),/refused/);
  assert.equal(promoted,0);assert.equal(f.state(),'pending');
});
