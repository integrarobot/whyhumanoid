import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createTestDb} from './helpers.js';
import {readFileSync} from 'node:fs';
import {recent,operate,compact,digest} from '../src/planner/inspection/trace.mjs';
const auth={kind:'session',accountId:'a',tokenHash:await digest('synthetic'),grantId:'grant'};
const id='case_sample01',view='test-view',body={id,view};
async function setup(){
 const db=createTestDb();
 const ddl=readFileSync(new URL('../../ops/planner/review-r6/proposal.sql',import.meta.url),'utf8');
 for(const sql of ddl.split(';').filter(s=>s.trim()))await db.prepare(sql).run();
 for(const sql of [
 "INSERT INTO accounts(id,email,created_at) VALUES('a','a@example.com',1),('b','b@example.com',1)",
 "INSERT INTO planner_cases(id,account_id,name,phase,revision,created_at,updated_at) VALUES('case_sample01','a','Synthetic','exploring',5,1,1)",
 `INSERT INTO credentials(token_hash,account_id,kind,created_at,expires_at) VALUES('${auth.tokenHash}','a','session',1,unixepoch()+300),('key','a','api_key',1,NULL)`,
 "INSERT INTO entitlements(account_id,product,source,status,current_period_end,last_event_created,updated_at) VALUES('a','premium','fixture','active',unixepoch()+300,1,1)",
 "INSERT INTO planner_grants VALUES('grant','case_sample01','a','key','planner:read',1,NULL)",
 "INSERT INTO planner_agent_scopes VALUES('grant','write')",
 `INSERT INTO lab_views VALUES('${auth.tokenHash}','case_sample01','test-view')`])await db.prepare(sql).run();
 return db
}
async function permit(db,seed){
 const output={report:await digest(String(seed)),generator:'ceramic-crossed/2.0',provider:'fixture',seed,tool:'S1.relative',result:'PASS',TP:16,TN:16,FP:0,FN:0,offset:0,rejected:0};
 const b={...body,action:'draft',output,digest:await digest(compact(output))};
 return {...b,...await operate(db,auth,'consent',b)}
}
test('one trace invalidates sibling drafts, not unrelated file consent',async()=>{
 const db=await setup(),a=await permit(db,1),b=await permit(db,2);
 await operate(db,auth,'consent',{...body,action:'json',digest:b.digest});
 const read=async()=> (await recent(db,auth,body)).operations.map(o=>o.state);
 assert.deepEqual(await read(),['pending','pending','pending']);
 await operate(db,auth,'use',a);
 await assert.rejects(operate(db,auth,'use',b));
 assert.deepEqual(await read(),['pending','obsolete','consumed'])
});
test('oldest saved trace reachable once across tied timestamps and a concurrent insertion',async()=>{
 const db=await setup();
 await operate(db,auth,'use',await permit(db,1));
 for(let i=2;i<=43;i++)await permit(db,i);
 await db.prepare('UPDATE lab_consent SET expires=unixepoch()+60').run();
 const first=await recent(db,auth,body);
 assert.equal(first.operations.length,20);assert.ok(first.nextCursor);
 assert.equal(first.operations.some(x=>x.trace),false);
 await permit(db,44);
 const second=await recent(db,auth,{...body,cursor:first.nextCursor});
 const last=await recent(db,auth,{...body,cursor:second.nextCursor});
 const rows=[...first.operations,...second.operations,...last.operations];
 assert.equal(rows.length,43);assert.equal(new Set(rows.map(r=>r.ref)).size,43);
 assert.equal(rows.at(-1).trace,1);assert.equal(last.nextCursor,null);
 for(const extra of [{cursor:first.nextCursor+'x'},{cursor:42},{view:'wrong',cursor:first.nextCursor},{id:'case_other000',cursor:first.nextCursor}])
  await assert.rejects(recent(db,auth,{...body,...extra}));
 await assert.rejects(recent(db,{...auth,accountId:'b'},{...body,cursor:first.nextCursor}));
 await db.prepare("UPDATE planner_grants SET revoked_at=unixepoch()").run();
 await assert.rejects(recent(db,auth,{...body,cursor:first.nextCursor}));
});
test('disabled endpoint returns 404 before auth or DB access',async()=>{
 const {traceEndpoint}=await import('../src/planner/inspection/endpoint.mjs');
 const response=await traceEndpoint({})(new Request('https://fixture.invalid/v1/planner/cases/case_sample01/inspection/recent'),null);
 assert.equal(response.status,404);
});
