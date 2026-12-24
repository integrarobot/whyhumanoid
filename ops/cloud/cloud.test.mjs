import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import {join} from 'node:path'
import advance from './writer.js'
import {rehearse,authorize} from './release.mjs'
const sha='a'.repeat(40), old='1'.repeat(36), next='2'.repeat(36)
function cloud(){
 let active=old
 return {
 evidence:env=>proof(env),
 approvedMainGreen:()=>true, activeSingle:()=>active, matchesReviewedConfig:()=>true,
 profile:()=>({runtime:'standard',bindings:['DB'],vars:{private:'CANARY'},secretNames:[]}),
 uploadWithoutTraffic:()=>next, activate:(_,id)=>active=id, probe:()=>true,
 testStillActive:()=>true
 }
}
const run=a=>rehearse(a,'test',sha,old)
test('production requires TEST receipt, redacted',async()=>{
 const a=cloud()
 await assert.rejects(rehearse(a,'production',sha,old))
 const receipt=await run(a)
 assert.ok(!JSON.stringify(receipt).includes('CANARY'))
 assert.equal((await rehearse(cloud(),'production',sha,old,receipt)).status,'verified')
})
for(const issue of ['profile','ci','race','health','rollback','foreign']) test(issue,async()=>{
 const a=cloud(), original=a.profile
 if(issue==='profile') a.profile=(_,id)=>id===old?original():{...original(),bindings:[]}
 if(issue==='ci') a.approvedMainGreen=()=>false
 if(issue==='race') a.uploadWithoutTraffic=()=>{a.activate('',old+'x');return next}
 if(issue==='health') {
   a.probe=()=>a.activeSingle()===old
   assert.equal((await run(a)).status,'rolled-back')
   return
 }
 if(issue==='rollback') a.probe=()=>false
 if(issue==='foreign') a.probe=()=>{a.activate('','third');return false}
 await assert.rejects(run(a))
 assert.equal(a.activeSingle(),issue==='foreign'?'third':issue==='race'?old+'x':old)
})
const id='a'.repeat(64), second='b'.repeat(64)
function fixture(){
 const dir=fs.mkdtempSync(join(os.tmpdir(),'wh-')), file=join(dir,'ledger')
 const store={getProperty:()=>fs.readFileSync(file,'utf8'),setProperty:(_,s)=>fs.writeFileSync(file,s)}
 store.setProperty('',JSON.stringify({localRetired:true,epoch:1,enabled:true,jobs:[id,second],done:[],phase:'ready'}))
 const lock={tryLock(){try{fs.mkdirSync(file+'.lock');return true}catch{return false}},
 releaseLock(){fs.rmdirSync(file+'.lock')}}
 const io={epoch:1,stamp:'',receipt:()=>io.stamp,count:689,values:Array(689).fill('before'),read:()=>io.values,
 validateAndHash:()=>id,writes:0, atomicBatch(){io.writes++;io.stamp=id;io.values.fill('after')}}
 return {io,store,call:(key=id)=>advance(lock,store,io,key)}
}
for(const mode of ['normal','pre','post','partial','order','drift','contention']) test('writer '+mode,()=>{
 const {io,call,store}=fixture(), write=io.atomicBatch.bind(io)
 if(mode==='order') {assert.throws(()=>call(second));assert.equal(io.writes,0);return}
 if(mode==='drift'){io.values[0]='other';assert.throws(()=>call());assert.equal(io.writes,0);return}
 if(mode==='contention') io.atomicBatch=()=>{assert.throws(()=>call(),/busy/);write()}
 if(['pre','post','partial'].includes(mode)){
   io.atomicBatch=()=>{if(mode==='post')write();if(mode==='partial')io.values[0]='after';throw Error('disconnect')}
   assert.throws(()=>call(),/disconnect/)
   assert.equal(JSON.parse(store.getProperty()).phase,'pending')
   io.atomicBatch=write
   if(mode!=='post'){assert.throws(()=>call(),/hold/);assert.equal(io.writes,0);return}
 }
 assert.equal(call().cells,689)
 assert.equal(call(),'already verified')
 io.validateAndHash=()=>second
 assert.throws(()=>call(second),/hold/)
 assert.equal(io.writes,1)
})
function proof(env){
 const inventory={test:{worker:'test',origin:'https://test.example.org',account:'a',bindings:['DB'],db:'fixture',synthetic:true},
 production:{worker:'prod',origin:'https://example.org',account:'a',bindings:['DB'],db:'live'}}
 return {target:{env,...inventory[env]},inventory,review:{initiator:'operator',owner:'owner',reviewer:'owner',preventSelfReview:true}}
}
for(const key of ['origin','db','worker','bindings','synthetic','self','shared']) test('deny '+key,()=>{
 const {target,inventory,review}=proof('test')
 if(key==='self')review.initiator='owner'
 else if(key==='shared')inventory.production.db=inventory.test.db
 else if(key==='synthetic')inventory.test.synthetic=false
 else if(key==='origin')target.origin='https://version-prod.example.workers.dev'
 else target[key]=key==='bindings'?['DB','OTHER']:inventory.production[key]
 assert.throws(()=>authorize(target,inventory,review))
})
test('old writer not drained, stale epoch or missing receipt',()=>{
 const {store,io,call}=fixture(), state=JSON.parse(store.getProperty())
 store.setProperty('',JSON.stringify({...state,localRetired:false}))
 assert.throws(()=>call(),/fence/)
 store.setProperty('',JSON.stringify(state))
 io.epoch=2
 assert.throws(()=>call(),/fence/)
 io.epoch=1
 io.receipt=()=>''
 assert.throws(()=>call(),/hold/)
 assert.throws(()=>call(),/hold/)
 assert.equal(io.writes,1)
})
import vm from 'node:vm'
import crypto from 'node:crypto'
test('manualCopy owner only, atomic IDs + receipt, lost reply, no second request',()=>{
 let row=[], calls=0, actor='other',ledger
 const hash=crypto.createHash('sha256').update('["fixture-v1",["atlas-fixture","robot-fixture"]]').digest()
 ledger=JSON.stringify({epoch:'fixture-v1',localRetired:true,enabled:true,jobs:[hash.toString('hex')],done:[],phase:'ready'})
 const props={getProperty:k=>k==='fixtureId'?'copy':ledger,setProperty:(_,s)=>ledger=s}
 const owner={getEmail:()=>'owner'}
 const ctx=vm.createContext({
   PropertiesService:{getScriptProperties:()=>props},
   Session:{getActiveUser:()=>({getEmail:()=>actor}),getEffectiveUser:()=>owner},
   SpreadsheetApp:{getActiveSpreadsheet:()=>({getId:()=>'copy',getName:()=>'WH-SYNTHETIC-ONLY',getOwner:()=>owner,
     getEditors:()=>[],getSheets:()=>[{getName:()=>'Synthetic',getSheetId:()=>7}]})},
   Utilities:{DigestAlgorithm:{},computeDigest:(_,s)=>Array.from(crypto.createHash('sha256').update(s).digest())},
   LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
   Sheets:{Spreadsheets:{Values:{get:()=>({values:[row]})},batchUpdate:({requests})=>{
     calls++
     assert.equal(requests.length,1)
     row=requests[0].updateCells.rows[0].values.map(v=>v.userEnteredValue.stringValue)
     assert.equal(JSON.parse(row[2]).ids.join(),row.slice(0,2).join())
     throw Error('lost response')
   }}}
 })
 for(const f of ['writer.js','manual.gs'])vm.runInContext(fs.readFileSync(new URL(f,import.meta.url),'utf8'),ctx)
 assert.throws(ctx.manualCopy,/fixture only/)
 actor='owner'
 assert.throws(ctx.manualCopy,/lost response/)
 assert.equal(ctx.manualCopy().status,'verified')
 assert.equal(ctx.manualCopy(),'already verified')
 assert.equal(calls,1)
})
