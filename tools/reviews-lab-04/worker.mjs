import {memberGuard} from './guards.mjs'
// Test entry only. Never registered by app.js.
import {authenticate} from 'repo/auth.js'
import {findCase} from 'repo/planner/service.js'
import {sha256Hex} from 'repo/crypto.js'
const check=x=>{if(!x)throw Error('unavailable')}
const keys=(obj,names)=>check(obj && Object.keys(obj).sort().join()==names.split(' ').sort().join())
const fields=['identity','process','quote','cohort']
const withheld={status:'withheld'}
const response=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
export function current(state){
 const latest=new Map()
 for(const r of Object.values(state.rows)){
  const k=JSON.stringify([r.segment,r.org])
  if(r.final && r.final.seq>(latest.get(k)?.final.seq??-1))latest.set(k,r)
 }
 return [...latest.values()].filter(r=>r.final.kind==='verified' && r.final.data.cohort && r.final.data.scores.some(Boolean))
}
export function freeze(s,slot,day){
 const w=s.windows[slot]
 check(w && w.end<day && w.start<=w.end)
 const members=current(s).filter(r=>r.segment===w.segment && r.date>=w.start && r.date<=w.end)
 check(members.length>=5)
 for(const old of s.frozen){
  check(old.end<w.start||old.start>w.end)
  check(!members.some(r=>old.orgs.includes(r.org)))
 }
 // All six complete, each observed bucket >=5, no unanimous dimension.
 for(let i=0;i<6;i++){
  const cells=new Map()
  for(const r of members){
   const n=r.final.data.scores[i];check(n)
   cells.set(n,(cells.get(n)||0)+1)
  }
  check(cells.size>1 && Math.min(...cells.values())>=5)
 }
 s.frozen.push({...w,slot,members:members.map(r=>Object.keys(s.rows).find(id=>s.rows[id]===r)),orgs:members.map(r=>r.org),versions:members.map(r=>r.final.seq),status:'awaiting independent review'})
}
function invalidate(s,r){
 for(const f of s.frozen)if(f.orgs.includes(r.org))f.status='invalidated'
}
function transition(s,r,action,d,seq){
 if(action==='withdraw'){
  keys(d,'');check(!r.withdrawn)
  invalidate(s,r)
  r.withdrawn=true;r.pending=null;r.appeal=false;r.final={seq,kind:'withdrawn'}
 }else if(action==='submit'){
  check(!r.withdrawn)
  keys(d,'scores identity process quote cohort hire')
  check(fields.every(k=>typeof d[k]==='boolean') && d.identity && d.process && ['yes','no','unsure'].includes(d.hire))
  check(Array.isArray(d.scores)&&d.scores.length===6&&d.scores.every(x=>x===null||Number.isInteger(x)&&x>=1&&x<=5))
  if(!d.cohort){invalidate(s,r);r.final={seq,kind:'private'}}
  r.pending=d;r.returned=false;r.appeal=false
 }else if(action==='appeal'){
  keys(d,'');check(r.returned&&!r.appeal&&!r.withdrawn);r.appeal=true
 }else if(action==='return'){
  keys(d,'');check(r.pending&&!r.returned);r.returned=true
 }else{
  check(action==='verify' && r.pending && (!r.returned||r.appeal))
  keys(d,'identity relationship scope independent')
  check(Object.values(d).every(x=>x===true)&&r.evidence==='synthetic acceptance')
  invalidate(s,r);r.final={seq,kind:'verified',data:r.pending}
  r.pending=null;r.appeal=false;r.returned=false
 }
}
function status(r){
 return r.withdrawn?'withdrawn':r.appeal?'appealed':r.returned?'returned':r.pending?'pending':r.final?.kind==='verified'?(!r.final.data.cohort?'private':r.final.data.scores.some(Boolean)?'verified':'qualitative'):'invited'
}
async function run(req,env){
 if(env.SYNTHETIC!=='LOCAL_ONLY')return response({},404)
 const url=new URL(req.url)
 check(!url.search && url.origin==='https://local.invalid')
 if(req.method==='GET'&&url.pathname==='/public')return response(withheld)
 check(req.method==='POST'&&url.pathname==='/planner/review'&&req.headers.get('Content-Type')==='application/json'&&req.headers.get('Origin')===url.origin)
 const db=env.DB, now=Math.floor(Date.now()/1000)
 const actor=await authenticate(req,db,now,{cookie:true})
 check(actor?.kind==='session')
 const body=await req.text();check(body.length<=2048)
 const x=JSON.parse(body)
 keys(x,'action target revision op data purpose')
 const {action,target,revision,op,data,purpose}=x
 check(typeof action==='string'&&typeof target==='string'&&typeof op==='string'&&/^[a-z0-9-]{6,64}$/.test(op)&&Number.isSafeInteger(revision)&&revision>=0)
 const a=actor.accountId
 const base=await db.prepare('SELECT rev,body FROM review_lab WHERE singleton=1').first()
 const s=JSON.parse(base.body)
 const role=s.roles[a]
 check(role && purpose===role)
 let r,guard='1',args=[],out
 if(role==='supplier'){
  check(action==='reply'&&target==='general');keys(data,'message');check(data.message==='request moderated response')
  r=s.inbox
 }else if(role==='privacy'){
  check(action==='freeze'&&Object.hasOwn(s.windows,target));keys(data,'')
  r=s.queue
 }else if(role==='second'){
  check(action==='check'&&Object.hasOwn(s.windows,target));keys(data,'review');check(data.review==='retain hold')
  r=s.queue
 }else{
  check(Object.hasOwn(s.rows,target));r=s.rows[target]
  if(role==='client'){
   check(['submit','withdraw','appeal','receipt'].includes(action)&&a===r.owner)
   await findCase(db,target,a)
  }else{
   check(a!==r.owner && (role==='moderator'&&['verify','return','inspect'].includes(action)||role==='appeals'&&['verify','inspect'].includes(action)))
  }
  guard='EXISTS(SELECT 1 FROM planner_cases WHERE id=? AND account_id=? AND revision=? AND archived_at IS NULL)'
  args=[target,r.owner,r.caseRevision]
  if(action==='withdraw'||action==='receipt')guard='EXISTS(SELECT 1 FROM planner_cases WHERE id=? AND account_id=?)',args=[target,r.owner]
 }
 if(r!==s.inbox&&r!==s.queue&&!['withdraw','receipt'].includes(action)){
  check(r.permitted===true&&s.roles[r.owner]==='client'&&r.evidence==='synthetic acceptance')
  guard+=' AND NOT EXISTS(SELECT 1 FROM review_veto WHERE case_id=?)'
  args.push(target)
 }
 const key=await sha256Hex(JSON.stringify([a,op])), digest=await sha256Hex(body)
 const old=s.receipts[key]
 if(action==='receipt')check(old && old.target===target)
 const inspect=action==='inspect'
 if(inspect){
  keys(data,'');check(!old && r.pending && revision===r.v && !!r.appeal===(role==='appeals'))
  out={version:r.v,state:status(r)}
 }else if(old){check(action==='receipt'||old.digest===digest);out=old.original}
 else{
  check(revision===r.v||action==='withdraw')
  if(role==='supplier')r.pending=true
  else if(role==='privacy')freeze(s,target,new Date().toISOString().slice(0,10))
  else if(role==='second'){
   const f=s.frozen.find(f=>f.slot===target)
   check(f?.status==='awaiting independent review');f.status='reviewed hold'
  }else{
   if(action==='verify')check(!!r.appeal===(role==='appeals'))
   transition(s,r,action,data,base.rev+1)
   if(action==='verify')r.final.attestation={by:a,role,checks:data}
  }
  r.v++
  out={version:r.v,state:r===s.inbox?'moderation only':r===s.queue?'withheld':status(r)}
  s.receipts[key]={digest,original:out,at:now,action,target}
 }
 if(r===s.queue){
  const f=s.frozen.find(f=>f.slot===target)
  if(!f||f.status==='invalidated')return response({status:'withheld'},409)
  const w=s.windows[target],members=f.members.map(id=>s.rows[id])
  const live=current(s).filter(x=>x.segment===w.segment&&x.date>=w.start&&x.date<=w.end)
  check(f.start===w.start&&f.end===w.end&&f.segment===w.segment&&f.end<new Date().toISOString().slice(0,10))
  check(members.length>=5&&members.length===live.length&&new Set(f.members).size===members.length)
  check(members.every((x,i)=>x&&live.includes(x)&&!x.withdrawn&&x.org===f.orgs[i]&&x.org!=null&&
   x.permitted===true&&s.roles[x.owner]==='client'&&x.evidence==='synthetic acceptance'&&
   x.final.seq===f.versions[i]&&x.final.kind==='verified'&&
   ['moderator','appeals'].includes(x.final.attestation?.role)&&x.final.attestation.by!==x.owner&&
   s.roles[x.final.attestation.by]===x.final.attestation.role&&
   ['identity','relationship','scope','independent'].every(k=>x.final.attestation.checks[k]===true)&&
   ['identity','process','cohort'].every(k=>x.final.data[k]===true)))
  const refs=JSON.stringify(members.map(({owner,caseRevision})=>({owner,caseRevision})))
  guard=memberGuard;args=[JSON.stringify(f.members),refs,refs]
 }
 const state=r===s.inbox?'moderation only':r===s.queue?'withheld':status(r)
 // Single guarded transaction. Even replay rechecks live authority at commit.
 const result=await db.prepare(`UPDATE review_lab SET rev=rev+?,body=? WHERE singleton=1 AND rev=? AND body=? AND
 EXISTS(SELECT 1 FROM credentials WHERE token_hash=? AND account_id=? AND kind='session' AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>unixepoch()))
 AND ${guard}`).bind(old||inspect?0:1,JSON.stringify(s),base.rev,base.body,actor.tokenHash,a,...args).run()
 if(result.meta.changes!==1)return response({status:'retry or unavailable'},409)
 if(inspect)return response({review:r.pending,scope:r.segment,evidence:r.evidence,version:r.v})
 return response({original:out,current:{version:r.v,state},projection:withheld})
}
export default {async fetch(req,env){try{return await run(req,env)}catch{return response({status:'unavailable'},403)}}}
