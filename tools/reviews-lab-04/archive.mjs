import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
export async function archiveTests({mf,db,host,read,archiveCase,expect,send,users,cases,form,now,pub,fixed}){
 const initial=await read(), id=cases[8],accountId=users.u8.id
 const close=['privacy','winter','freeze',0,{},'close-window']
 const second=['second','winter','check',1,{review:'retain hold'},'second-review']
 const exec=(sql,...args)=>db.prepare(sql).bind(...args).run()
 const archive=()=>archiveCase(db,{accountId},id,{revision:1},now)
 const reset=async()=>{
  // Destructive only within temporary synthetic test DB. No reset route exists.
  await exec('DELETE FROM review_lab')
  await exec('UPDATE planner_cases SET account_id=?,revision=1,archived_at=NULL WHERE id=?',accountId,id)
  await exec('DELETE FROM review_veto')
  await exec('INSERT INTO review_lab VALUES(1,100,?)',JSON.stringify(initial))
 }
 const mutate=async f=>{
  const s=await read();f(s.rows[id],s)
  await exec('UPDATE review_lab SET rev=rev+1,body=?',JSON.stringify(s))
 }
 const changes={
  archive,
  transfer:()=>exec('UPDATE planner_cases SET account_id=? WHERE id=?',users.u7.id,id),
  revision:()=>exec('UPDATE planner_cases SET revision=revision+1 WHERE id=?',id),
  role:()=>mutate((r,s)=>delete s.roles[accountId]),
  permission:()=>mutate(r=>r.permitted=false),
  reviewer:()=>mutate((r,s)=>delete s.roles[users.moderator.id]),
  relationship:()=>mutate(r=>r.final.attestation.checks.relationship=false),
  proof:()=>mutate(r=>r.evidence=null),
  consent:()=>mutate(r=>r.final.data.cohort=false),
  identity:()=>mutate(r=>r.final.data.identity=false),
  process:()=>mutate(r=>r.final.data.process=false)
 }
 const blocked=async args=>{
  const [code,data]=await send(...args)
  assert.ok([403,409].includes(code),JSON.stringify([code,data]))
  assert.deepEqual(Object.keys(data),['status'])
  assert.equal(await pub(),fixed)
 }
 for(const [name,change] of Object.entries(changes)){
  await reset();await change();await blocked(close)
  assert.equal((await read()).frozen.length,0)
  if(name==='archive')await expect(409,'u8',id,'submit',2,form(4))
  await reset();await expect(200,...close)
  const original=(await read()).frozen[0]
  await change()
  assert.deepEqual((await read()).frozen,[{...original,status:'invalidated'}],name)
  await blocked(second);await blocked(close)
  await reset();await expect(200,...close);await expect(200,...second);await change()
  assert.equal((await read()).frozen[0].status,'invalidated')
  await blocked(second)
  console.log(name,'before / between / after and replay blocked')
 }
 // Independent SQL guard for stale snapshots loaded AFTER a Planner change.
 for(const change of [archive,changes.transfer,changes.revision]){
  await reset()
  await exec('DELETE FROM review_lab')
  await change()
  await exec('INSERT INTO review_lab VALUES(1,100,?)',JSON.stringify(initial))
  assert.equal((await db.prepare('SELECT COUNT(*) n FROM review_veto').first()).n,0)
  await expect(409,...close)
 }
 console.log('Pre-existing mismatches blocked by the SQL predicate without prior veto')
 await reset();await archive()
 await archiveCase(db,{accountId},id,{revision:2,restore:true},now+1)
 await blocked(close)
 await reset();await changes.permission();await mutate(r=>r.permitted=true);await blocked(close)
 await reset();await changes.transfer();await exec('UPDATE planner_cases SET account_id=? WHERE id=?',accountId,id);await blocked(close)
 console.log('Restore, grant reinstatement and owner ABA do not lift veto')
 await reset()
 await exec("CREATE TRIGGER rollback_freeze AFTER UPDATE ON review_lab BEGIN SELECT RAISE(ABORT,'rollback'); END")
 await blocked(close);assert.deepEqual(await read(),initial)
 await exec('DROP TRIGGER rollback_freeze');await expect(200,...close)
 await expect(200,...close);assert.equal((await read()).frozen.length,1)
 const before=await read()
 await exec("CREATE TRIGGER rollback_archive AFTER INSERT ON planner_events WHEN NEW.kind='case_archived' BEGIN SELECT RAISE(ABORT,'rollback'); END")
 await assert.rejects(archive)
 assert.deepEqual(await read(),before)
 await exec('DROP TRIGGER rollback_archive');await archive();await blocked(second)
 console.log('Rollback of closure and Planner archive, idempotent retry OK')
 for(const op of [close,second]){
  await reset();if(op===second)await expect(200,...close)
  const [[code]]=await Promise.all([send(...op),archive()])
  assert.ok([200,403,409].includes(code))
  const frozen=(await read()).frozen
  assert.ok(frozen.every(f=>f.status==='invalidated'))
  await blocked(op)
  console.log('Race',op[2],code,'remaining usable windows 0')
 }
 await reset()
 const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--disable-background-networking']})
 try{
  const ctx=await b.newContext({viewport:{width:800,height:420}})
  await ctx.addCookies([{name:'__Host-wh_session',value:users.privacy.token,url:host+'/',secure:true,httpOnly:true,sameSite:'Strict'}])
  await ctx.route('**/*',async route=>{
   const req=route.request()
   if(req.url()===host+'/lab')return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset=utf-8><style>body{margin:10%;background:#eef3ef;color:#173a34;font:18px system-ui}button{background:#154a3e;color:white;padding:12px;border-radius:8px;font:inherit}p{font-weight:bold}</style>PLANNER · SYNTHETIC TEST<h1>Archived project / closed window</h1><button>Check frozen cohort</button><p></p><script>document.querySelector('button').onclick=async()=>{let res=await fetch('/planner/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({purpose:'privacy',target:'winter',action:'freeze',revision:0,data:{},op:'browser-close'})});document.querySelector('p').textContent=res.status+' · '+(await res.json()).status}</script>`})
   if(req.url()!==host+'/planner/review')return route.abort()
   const h=await req.allHeaders()
   const res=await mf.dispatchFetch(req.url(),{method:'POST',headers:{cookie:h.cookie||'',origin:h.origin,'content-type':h['content-type']},body:req.postData()})
   await route.fulfill({status:res.status,body:await res.text(),contentType:'application/json'})
  })
  const p=await ctx.newPage();await p.goto(host+'/lab');await archive()
  await p.click('button');await p.waitForSelector('text=409',{timeout:3000})
  assert.equal((await read()).frozen.length,0)
  await p.screenshot({path:'archive.png'})
  console.log('Browser stale screen + Planner archive + close 409, no members exposed')
 }finally{await b.close()}
}
