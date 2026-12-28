import {install} from './guards.mjs'
import {archiveTests} from './archive.mjs'
import {browser} from './browser.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Miniflare} from 'miniflare'
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const root=resolve(process.argv[2]||'../whyhumanoid/server')
const src=root+'/src'
const {findOrCreateAccount,issueCredential}=await import(src+'/auth.js')
const {createCase,archiveCase}=await import(src+'/planner/service.js')
const script=(await build({entryPoints:['worker.mjs'],bundle:true,alias:{repo:src},format:'esm',platform:'browser',write:false})).outputFiles[0].text
const {current,freeze}=await import('data:text/javascript;base64,'+Buffer.from(script).toString('base64'))
const dir=mkdtempSync(join(tmpdir(),'review03-'))
const options={d1Persist:dir,script,modules:true,compatibilityDate:'2026-04-01',d1Databases:['DB'],outboundService:()=>new Response(null,{status:403})}
const host='https://local.invalid'
let mf=new Miniflare(options)
try{
 assert.equal((await mf.dispatchFetch(host+'/public')).status,404)
 await mf.setOptions({...options,bindings:{SYNTHETIC:'LOCAL_ONLY'}})
 let db=await mf.getD1Database('DB')
 for(const file of ['0001_init','0010_deployment_planner']){
  for(const sql of readFileSync(root+'/migrations/'+file+'.sql','utf8').replace(/--.*/g,'').split(';'))
   if(/CREATE TABLE IF NOT EXISTS (accounts|credentials|planner_cases|planner_events) \(/.test(sql))await db.prepare(sql).run()
 }
 await db.prepare('CREATE TABLE review_lab(singleton INTEGER PRIMARY KEY,rev INTEGER,body TEXT)').run()
 await install(db)
 const s={roles:{},rows:{},receipts:{},inbox:{v:0},queue:{v:0},windows:{winter:{start:'2025-01-01',end:'2025-12-31',segment:'SIM food packing accepted'}},frozen:[]}
 const now=Math.floor(Date.now()/1000),users={},cases=[]
 async function user(name,role){
  const {id}=await findOrCreateAccount(db,name+'@example.invalid',now)
  s.roles[id]=role
  users[name]={id,role,token:(await issueCredential(db,id,'session',now,{expiresAt:now+600})).token}
 }
 for(const role of ['moderator','appeals','supplier','privacy','second'])await user(role,role)
 for(let i=0;i<11;i++){
  if(i<10)await user('u'+i,'client')
  const owner=users['u'+(i%10)].id
  const id=await createCase(db,{accountId:owner},{name:'SIM '+i},now)
  cases.push(id);s.rows[id]={owner,org:i%10,segment:s.windows.winter.segment,date:'2025-03-02',v:0,caseRevision:1,permitted:true,evidence:'synthetic acceptance'}
 }
 await db.prepare('INSERT INTO review_lab VALUES(1,0,?)').bind(JSON.stringify(s)).run()
 const read=async()=>JSON.parse((await db.prepare('SELECT body FROM review_lab').first()).body)
 let seq=0
 const send=async(name,target,action,revision,data={},op='request-'+(++seq),purpose=users[name]?.role)=>{
  const r=await mf.dispatchFetch(host+'/planner/review',{method:'POST',headers:{Origin:host,'Content-Type':'application/json',Authorization:'Bearer '+users[name]?.token},body:JSON.stringify({target,action,revision,op,purpose,data})})
  return [r.status,await r.json()]
 }
 const expect=async(code,...args)=>{const [c,o]=await send(...args);assert.equal(c,code,args[2]+' '+JSON.stringify(o));return o}
 const form=n=>({scores:Array(6).fill(n),hire:'unsure',identity:true,process:true,quote:false,cohort:true})
 const evidence={identity:true,relationship:true,scope:true,independent:true}
 const pub=async()=>await (await mf.dispatchFetch(host+'/public')).text()
 const fixed=await pub();assert.deepEqual(JSON.parse(fixed),{status:'withheld'})
 const a=cases[0],b=cases[10]
 await expect(403,'u1',a,'submit',0,form(2))
 await expect(403,'supplier',a,'verify',0,evidence)
 await expect(403,'u0',a,'submit',0,{...form(2),identity:false})
 await expect(403,'u0',a,'submit',0,form(2),'wrongpurpose','moderator')
 await expect(403,'u0',a,'submit',0,{...form(2),untrusted:'foo'})
 assert.equal((await mf.dispatchFetch(host+'/public?org=1')).status,403)
 console.log('Default 404, ACL, purpose, scope, consent and subgroup rejection OK')
 for(let i=0;i<10;i++){
  await expect(200,'u'+i,cases[i],'submit',0,form(i<5?3:4))
  await expect(200,'moderator',cases[i],'verify',1,evidence)
  assert.equal(await pub(),fixed)
 }
 if(process.argv.includes('--archive')){
  await archiveTests({mf,db,host,read,archiveCase,expect,send,users,cases,form,now,pub,fixed})
 }else{
 const copy=await read()
 for(const n of [4,5,6,9]){
  const x=structuredClone(copy);x.rows=Object.fromEntries(Object.entries(x.rows).slice(0,n));assert.throws(()=>freeze(x,'winter','2026-01-01'))
 }
 assert.throws(()=>freeze(copy,'winter','2025-01-01'))
 await expect(200,'privacy','winter','freeze',0)
 await expect(403,'privacy','winter','freeze',1)
 const frozen=await read()
 for(const start of ['2025-03-01','2026-01-01']){
  const x=structuredClone(frozen);x.windows.other={start,end:'2026-03-31',segment:'other'}
  for(const r of Object.values(x.rows)){r.date=start;r.segment='other'}
  assert.equal(current(x).length,10);assert.throws(()=>freeze(x,'other','2027-01-01'))
 }
 await expect(200,'second','winter','check',1,{review:'retain hold'})
 console.log('Closed cohort, minimum cells, repeat, overlap, cross-segment intersection, separate review HOLD OK')
 await expect(200,'u0',b,'submit',0,form(null))
 assert.equal(current(await read()).length,10)
 const privateReview=await expect(200,'moderator',b,'inspect',1)
 assert.deepEqual(privateReview.review,form(null))
 await expect(403,'supplier',b,'inspect',1)
 await expect(200,'moderator',b,'return',1)
 await expect(200,'u0',b,'appeal',2)
 await expect(403,'moderator',b,'inspect',3)
 await expect(200,'appeals',b,'inspect',3)
 await expect(403,'moderator',b,'verify',3,evidence)
 await expect(200,'appeals',b,'verify',3,evidence,'verified-na')
 assert.equal(current(await read()).length,9)
 assert.equal((await read()).frozen[0].status,'invalidated')
 await expect(200,'supplier','general','reply',0,{message:'request moderated response'})
 await expect(200,'u0',b,'withdraw',0,{},'withdraw-now')
 assert.equal(current(await read()).length,9)
 const retry=await expect(200,'appeals',b,'verify',3,evidence,'verified-na')
 assert.equal(retry.original.state,'qualitative');assert.equal(retry.current.state,'withdrawn')
 await expect(403,'u0',b,'submit',5,form(2))
 console.log('Pending preserved, appeal, qualitative supersession 10→9, withdrawal stays 9, historical receipt OK')
 const correction=['u1',cases[1],'submit',2,form(4),'correction']
 const race=await Promise.all([send(...correction),send(...correction)])
 assert.ok(race.some(r=>r[0]===200))
 assert.equal((await expect(200,...correction)).current.version,3)
 assert.equal(current(await read()).length,9)
 await expect(403,'u1',cases[1],'submit',2,form(5),'correction')
 await db.prepare('UPDATE planner_cases SET revision=revision+1 WHERE id=?').bind(cases[1]).run()
 await expect(409,'moderator',cases[1],'verify',3,evidence)
 await expect(200,'u1',cases[1],'withdraw',1)
 await db.prepare('UPDATE credentials SET revoked_at=unixepoch() WHERE account_id=?').bind(users.u1.id).run()
 await expect(403,...correction)
 assert.equal(await pub(),fixed)
 console.log('Concurrent duplicates, discarded response/retry, changed payload, stale case revision, revoked session OK')
 await mf.dispose()
 mf=new Miniflare({...options,bindings:{SYNTHETIC:'LOCAL_ONLY'}})
 db=await mf.getD1Database('DB')
 assert.deepEqual(await expect(200,'appeals',b,'verify',3,evidence,'verified-na'),retry)
 await expect(403,'u0',a,'receipt',0,{},'withdraw-now')
 const before=await read()
 await db.prepare("CREATE TRIGGER stop_lab AFTER UPDATE ON review_lab BEGIN SELECT RAISE(ABORT,'test rollback'); END").run()
 await expect(403,'u2',cases[2],'withdraw',0,{},'crash-before')
 assert.deepEqual(await read(),before)
 await db.prepare('DROP TRIGGER stop_lab').run()
 await expect(200,'u2',cases[2],'withdraw',0,{},'crash-before')
 console.log('Worker restart, D1 rollback + retry, cross-case receipt denial OK')
 await browser(mf,host,cases[3],users.u3.token)
 // Synthetic second scenario only. Restore saved fixture BEFORE the qualitative replacement.
 await db.prepare('UPDATE review_lab SET body=?,rev=rev+1').bind(JSON.stringify(frozen)).run()
 await expect(200,'u0',a,'withdraw',1)
 const after=await read()
 assert.deepEqual(after.frozen,[{...frozen.frozen[0],status:'invalidated'}])
 assert.equal(await pub(),fixed)
 console.log('Direct withdrawal invalidates whole frozen window without replacing members OK')
 }
}finally{await mf.dispose();rmSync(dir,{recursive:true,force:true})}
