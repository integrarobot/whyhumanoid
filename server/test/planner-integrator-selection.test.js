import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helpers.js';
import {ownerWithCase,getCase} from './planner-fixtures.js';
import {selectIntegrators,plannerDraft,savedSelection,recheckProposal} from '../../assets/integrator-selection-core.js';
const url='https://example.com/fixture-inspection';
const k={atlas:{snapshot:'2026-12-01',vocab:{territories:[{id:'france',label:'France'}],platforms:[]},providers:[{id:'int_development',display_name:'Fictional inspection engineering',name:'Fictional inspection engineering',status:'humanoid',url,sources:[url],tags:{roles:['integration']},fields:{humanoid_platforms:'Not established',reviewed_at:'2026-12-01',limitations:'Fictional development fixture only.'},capabilities:[{id:'cap_dev',tasks:['inspection'],task:'Inspection',task_status:'offered',territories:['france'],service_territory:'France, stated service coverage',statement:'Inspection application integration offered.',support:'Not established',source:{url,locator:'Services'},checked_at:'2026-12-01',evidence_stage:'offered'}]}]},evidence:{projects:[],exported_at:'2026-12-01'}};
const proposal=()=>selectIntegrators(k,{task:'inspection',territory:'france',load_kg:2,environment:'indoor'});
test('native Planner: candidate draft retries are idempotent and a new session reopens its receipt without duplication',async()=>{
 const email='selection-development@example.com',ctx=await setup({plannerIntakeEnabled:true,internalAccessEmails:[email]}),o=await ownerWithCase(ctx,email);
 const before=(await getCase(ctx,o)).body;const p=await proposal();
 const body=plannerDraft(p,{revision:before.case.revision,operationId:'selection_development_0001',confirmed:true,signature:'development_signature'});
 const endpoint=`/v1/planner/cases/${o.caseId}/intake/draft`;
 const first=await ctx.call('POST',endpoint,{token:o.session,body});assert.equal(first.status,200,await first.clone().text());
 const replay=await ctx.call('POST',endpoint,{token:o.session,body});assert.equal(replay.status,200);assert.equal((await replay.json()).replayed,true);
 const after=(await getCase(ctx,o)).body;const added=after.items.filter(i=>i.kind==='option');assert.equal(added.length,2);assert.ok(added.every(i=>i.status==='candidate'));
 const saved=added.map(savedSelection).find(Boolean);assert.equal(saved.operation_id,body.operation_id);assert.equal((await recheckProposal(saved,k)).state,'unchanged');
 assert.deepEqual(after.case.context,before.case.context);assert.equal(after.case.phase,before.case.phase);
 const otherSession=await ownerWithCase(ctx,email); // a separate session of the same owner, with another ordinary case
 const reopened=await ctx.call('GET',`/v1/planner/cases/${o.caseId}`,{token:otherSession.session});assert.equal(reopened.status,200);assert.equal((await reopened.json()).items.filter(i=>savedSelection(i)).length,1);
 // The native ledger binds retries to the executing credential. A new session
 // reconciles the already-saved signature before the UI attempts another write.
 const newSessionReplay=await ctx.call('POST',endpoint,{token:otherSession.session,body});assert.equal(newSessionReplay.status,409);assert.equal((await newSessionReplay.json()).error,'operation_id_reused');
 assert.equal((await getCase(ctx,o)).body.items.filter(i=>i.kind==='option').length,2);
});
test('native Planner: inaccessible case and closed planning access reject the same draft payload',async()=>{
 const email='selection-open@example.com',ctx=await setup({plannerIntakeEnabled:true,internalAccessEmails:[email]}),o=await ownerWithCase(ctx,email),outsider=await ownerWithCase(ctx,'selection-no-access@example.com');
 const p=await proposal(),body=plannerDraft(p,{revision:(await getCase(ctx,o)).body.case.revision,operationId:'selection_development_0002',confirmed:true});
 assert.equal((await ctx.call('POST',`/v1/planner/cases/${o.caseId}/intake/draft`,{token:outsider.session,body})).status,404);
 const ownBody={...body,revision:(await getCase(ctx,outsider)).body.case.revision};
 assert.equal((await ctx.call('POST',`/v1/planner/cases/${outsider.caseId}/intake/draft`,{token:outsider.session,body:ownBody})).status,403);
 assert.equal((await getCase(ctx,outsider)).body.items.filter(i=>i.kind==='option').length,0);
});
test('native Planner: a stale revision writes nothing and a changed retry payload is rejected',async()=>{
 const email='selection-concurrent@example.com',ctx=await setup({plannerIntakeEnabled:true,internalAccessEmails:[email]}),o=await ownerWithCase(ctx,email),before=(await getCase(ctx,o)).body,p=await proposal();
 const endpoint=`/v1/planner/cases/${o.caseId}/intake/draft`,body=plannerDraft(p,{revision:before.case.revision-1,operationId:'selection_development_0003',confirmed:true});
 assert.equal((await ctx.call('POST',endpoint,{token:o.session,body})).status,409);assert.equal((await getCase(ctx,o)).body.items.filter(i=>i.kind==='option').length,0);
 body.revision=before.case.revision;assert.equal((await ctx.call('POST',endpoint,{token:o.session,body})).status,200);
 body.source_note+=' Changed';assert.equal((await ctx.call('POST',endpoint,{token:o.session,body})).status,409);assert.equal((await getCase(ctx,o)).body.items.filter(i=>i.kind==='option').length,2);
});
