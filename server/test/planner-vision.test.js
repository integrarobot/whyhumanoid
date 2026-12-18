import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupLegacyDiagnostic as setup, operatorSignIn, sendWebhook, T0 } from './helpers.js';
import { ownerWithCase, write, getCase, purchaseDiagnostic } from './planner-fixtures.js';
import { issueCredential } from '../src/auth.js';
import { createScriptedProvider, mockAnswer, ProviderError } from '../src/planner/assistant/provider.js';
import { ASSISTANT_DEFAULTS } from '../src/planner/assistant/budget.js';
import { migrationStatements } from '../src/planner/schema.js';
import { VISION_SCHEMA, runVisionSchema } from '../src/planner/vision/schema.js';
import { jpegSize } from '../src/planner/vision/analyze.js';
import { configFromEnv } from '../src/worker.js';
const email='vision@example.com';
export const jpeg=readFileSync(new URL('./fixtures/operation-synthetic.jpg',import.meta.url)).toString('base64');
export const answer={summary:'A fixture holds a workpiece.',observations:[{title:'Workpiece presentation',statement:'A part is visible on the work surface.',type:'visible_action',frame_indices:[0],limitations:'One selected frame; movement and full cycles are not visible.'}],missing_measurements:['Object mass and required precision.']};
const options=provider=>({plannerVisionEnabled:true,internalAccessEmails:[email],plannerAssistant:{...ASSISTANT_DEFAULTS,enabled:true},assistantProvider:provider});
async function fixture(script=()=>mockAnswer(answer)){
 const provider=createScriptedProvider(script),ctx=await setup(options(provider)),o=await ownerWithCase(ctx,email);
 const data={title:'Synthetic source',filename:'synthetic.webm',sha256:'a'.repeat(64),mime:'video/webm',bytes:4096,duration_s:60,task_ref:o.tasks[0].id,source_context:'Synthetic station, first shift.',sampling:'Selected example only. No shift-wide inference.'};
 const r=await write(ctx,o,'/vision/records',{kind:'media',data});assert.equal(r.status,200,JSON.stringify(r.body));
 return{ctx,o,provider,media:r.body.record};
}
const ask=(ctx,o,media,extra={})=>ctx.call('POST',`/v1/planner/cases/${o.caseId}/vision/analyze`,{token:o.session,body:{revision:o.revision,media_ref:media.id,consent:true,frames:[{jpeg,time_s:12}],...extra}});
const cycle=(media,extra={})=>({media_ref:media.id,title:'Complete cycle',statement:'Observed accepted operation.',type:'cycle',basis:'manual_observation',status:'reviewed',start_s:0,end_s:10,limitations:'One source and one condition only.',review_note:'Start and next start checked; accepted output.',complete_accepted_cycle:true,...extra});
const sim=media=>({media_ref:media.id,robot_cycle_s:20,intervention_s_per_cycle:5,availability:.8,accepted_fraction:.9,hours:8,demand:1000,assumptions:'Hypothetical robot performance to test; no supplier commitment.'});

test('schema 0012 is additive, fixed and idempotent; dry run does not mutate',async()=>{
 const ctx=await setup();await ctx.db.prepare('DROP TABLE planner_vision_records').run();await ctx.db.prepare('DROP TABLE planner_vision_scopes').run();
 const sql=readFileSync(new URL('../migrations/0012_planner_vision.sql',import.meta.url),'utf8');assert.deepEqual(migrationStatements(sql),migrationStatements(VISION_SCHEMA.map(x=>x.sql).join(';')));
 const dry=await runVisionSchema(ctx.db,{dryRun:true,now:ctx.now()});assert.ok(dry.objects.every(x=>x.status==='planned'));
 assert.equal((await ctx.db.prepare("SELECT name FROM sqlite_master WHERE name='planner_vision_records'").all()).results.length,0);
 const done=await runVisionSchema(ctx.db,{now:ctx.now()});assert.ok(done.objects.every(x=>x.status==='created'));
 assert.ok((await runVisionSchema(ctx.db,{now:ctx.now()})).objects.every(x=>x.status==='existed'));
 assert.equal(configFromEnv({}).plannerVisionEnabled,false);
});
test('authorization before reading evidence or calling a provider: owner, other account, anonymous, key, free',async()=>{
 const {ctx,o,media,provider}=await fixture(),other=await ownerWithCase(ctx,'other-vision@example.com');
 const path=`/v1/planner/cases/${o.caseId}/vision`;
 assert.equal((await ctx.call('GET',path)).status,401);
 assert.equal((await ctx.call('GET',path,{token:other.session})).status,404);
 const key=await issueCredential(ctx.db,o.accountId,'api_key',ctx.now(),{label:'agent'});
 assert.equal((await ctx.call('GET',path,{token:key.token})).status,403);
 assert.equal((await ctx.call('GET',`/v1/planner/cases/${other.caseId}/vision`,{token:other.session})).status,403);
 const view=await ctx.call('GET',path,{token:o.session});assert.match(view.headers.get('cache-control'),/private, no-store/);assert.equal(view.status,200);
 const bad=await write(ctx,o,'/vision/records',{kind:'observation',data:cycle({...media,id:'pev_foreign_source'})});assert.equal(bad.status,422);assert.equal(provider.calls.length,0);
});
test('metadata, observations and exports persist; no file bytes are saved; stale writes do not change history',async()=>{
 const {ctx,o,media}=await fixture();
 const r=await write(ctx,o,'/vision/records',{kind:'observation',data:cycle(media)});assert.equal(r.status,200);
 const before=(await getCase(ctx,o)).body;assert.equal(before.operation_evidence.length,2);
 const stale=await write(ctx,o,'/vision/records',{revision:o.revision-1,kind:'observation',data:cycle(media)});assert.equal(stale.status,409);
 assert.equal((await getCase(ctx,o)).body.case.revision,before.case.revision);
 const exp=await ctx.call('GET',`/v1/planner/cases/${o.caseId}/export.json`,{token:o.session});assert.equal(exp.status,200);assert.equal((await exp.json()).operation_evidence.length,2);
 const raw=JSON.stringify((await ctx.db.prepare('SELECT * FROM planner_vision_records').all()).results);assert.ok(!raw.includes(jpeg));assert.ok(!raw.includes('data:image'));
});
test('analysis requires consent, a current case revision, in-source timestamps and bounded real JPEG frames',async()=>{
 const {ctx,o,media,provider}=await fixture();assert.deepEqual(jpegSize(jpeg),{width:384,height:216});
 for(const [extra,status]of [[{consent:false},400],[{revision:o.revision-1},409],[{frames:[{jpeg,time_s:61}]},422],[{frames:[{jpeg:'abcd',time_s:0}]},422],[{frames:Array.from({length:5},(_,i)=>({jpeg,time_s:i}))},422],[{frames:[{jpeg,time_s:1},{jpeg,time_s:1}]},422]])assert.equal((await ask(ctx,o,media,extra)).status,status);
 assert.equal(provider.calls.length,0);
 const r=await ask(ctx,o,media);assert.equal(r.status,200);const out=await r.json();assert.equal(out.observations[0].start_s,12);assert.equal(out.observations[0].basis,'ai_interpretation');assert.equal(out.observations[0].status,'proposed');
 assert.equal((await getCase(ctx,o)).body.operation_evidence.length,1,'AI analysis changes no records');
 const body=provider.calls[0];assert.equal(body.store,false);assert.equal(body.input[0].content.filter(x=>x.type==='input_image').length,1);assert.equal(body.tools,undefined);
 const held=(await ctx.db.prepare('SELECT reserved_tokens,charged_tokens FROM planner_assistant_calls').all()).results[0];assert.ok(held.reserved_tokens>16384);assert.equal(held.charged_tokens,1200);
});
test('fabricated citations, cycle timing and out-of-schema types are rejected after settling usage',async()=>{
 for(const change of [{frame_indices:[99]},{type:'cycle'},{title:'x'.repeat(201)}]){
  const {ctx,o,media}=await fixture(()=>mockAnswer({...answer,observations:[{...answer.observations[0],...change}]}));
  assert.equal((await ask(ctx,o,media)).status,502);assert.equal((await getCase(ctx,o)).body.operation_evidence.length,1);
  assert.equal((await ctx.db.prepare('SELECT status FROM planner_assistant_calls').first()).status,'settled');
 }
});
test('provider failures are settled once; uncertainty retains reserved budget',async()=>{
 for(const certain of [true,false]){
  const {ctx,o,media}=await fixture(()=>{throw new ProviderError('network',{certain});});assert.equal((await ask(ctx,o,media)).status,502);
  const call=await ctx.db.prepare('SELECT * FROM planner_assistant_calls').first();assert.equal(call.charged_tokens,certain?0:call.reserved_tokens);
 }
});
test('review does not rewrite provenance; AI interpretation never becomes a measured cycle',async()=>{
 const {ctx,o,media}=await fixture();const out=await(await ask(ctx,o,media)).json();const p=await write(ctx,o,'/vision/records',{kind:'observation',data:out.observations[0]});assert.equal(p.status,200);
 assert.equal((await write(ctx,o,'/vision/records',{id:p.body.record.id,data:{...p.body.record.data,status:'reviewed'}})).status,422);
 const reviewed=await write(ctx,o,'/vision/records',{id:p.body.record.id,data:{...p.body.record.data,status:'reviewed',review_note:'Checked against original.'}});assert.equal(reviewed.status,200);assert.equal(reviewed.body.record.data.basis,'ai_interpretation');
 assert.equal((await write(ctx,o,'/vision/records',{id:p.body.record.id,data:{...reviewed.body.record.data,statement:'rewritten'}})).status,409);
 assert.equal((await write(ctx,o,'/vision/records',{kind:'observation',data:cycle(media,{basis:'ai_interpretation'})})).status,422);
});
test('capacity abstains for missing data, uses reviewed cycles only, preserves zero and separates robot hypotheses',async()=>{
 const {ctx,o,media}=await fixture();const path=`/v1/planner/cases/${o.caseId}/vision/simulate`,calc=async body=>(await(await ctx.call('POST',path,{token:o.session,body})).json());
 assert.equal((await calc(sim(media))).status,'not_estimable');
 const c=await write(ctx,o,'/vision/records',{kind:'observation',data:cycle(media)});assert.equal(c.status,200);
 let result=await calc(sim(media));assert.equal(result.sample.mean_s,10);assert.equal(result.outputs.observed_sample_rate_per_hour,360);assert.ok(Math.abs(result.outputs.hypothetical_accepted_capacity-829.44)<1e-8);
 assert.equal((await calc({...sim(media),availability:null})).status,'not_estimable');
 result=await calc({...sim(media),availability:0});assert.equal(result.outputs.hypothetical_accepted_capacity,0);
 assert.equal((await calc({...sim(media),accepted_fraction:1.01})).error,'invalid_evidence');
 const saved=await write(ctx,o,'/vision/records',{kind:'scenario',data:sim(media)});assert.equal(saved.status,200);assert.equal(saved.body.record.data.source.sha256,media.data.sha256);assert.equal(saved.body.record.data.case_revision,o.revision-1);
 await write(ctx,o,'/vision/records',{id:c.body.record.id,data:{...c.body.record.data,status:'rejected',review_note:'Cycle did not qualify.'}});
 assert.equal((await calc(sim(media))).status,'not_estimable');
});
test('overlapping cycles and image-only sources cannot create a timing baseline',async()=>{
 const {ctx,o,media}=await fixture();
 await write(ctx,o,'/vision/records',{kind:'observation',data:cycle(media)});await write(ctx,o,'/vision/records',{kind:'observation',data:cycle(media,{start_s:5,end_s:15})});
 const r=await ctx.call('POST',`/v1/planner/cases/${o.caseId}/vision/simulate`,{token:o.session,body:sim(media)});assert.ok((await r.json()).missing.includes('non-overlapping cycle intervals'));
 const img=await write(ctx,o,'/vision/records',{kind:'media',data:{...media.data,mime:'image/jpeg',duration_s:0}});
 assert.equal((await write(ctx,o,'/vision/records',{kind:'observation',data:cycle(img.body.record,{start_s:0,end_s:0})})).status,422);
});
test('source removal deletes dependent private data, scenarios and observations, records a revision',async()=>{
 const {ctx,o,media}=await fixture();await write(ctx,o,'/vision/records',{kind:'observation',data:cycle(media)});await write(ctx,o,'/vision/records',{kind:'scenario',data:sim(media)});
 const r=await write(ctx,o,'/vision/remove-source',{id:media.id});assert.equal(r.status,200);assert.equal(r.body.removed.length,3);assert.equal((await getCase(ctx,o)).body.operation_evidence.length,0);
 assert.equal((await ctx.db.prepare('SELECT COUNT(*) AS n FROM planner_vision_records').first()).n,0);
});

test('assistant can cite operation evidence, without raw media or private external media links',async()=>{
 let ref;
 const {ctx,o,media,provider}=await fixture(()=>mockAnswer({answer:'The source needs a mass measurement.',points:[{text:'Selected source '+ref,basis:'operation_observation',refs:[ref]}],proposals:[],missing_information:['Object mass.']}));ref=media.id;
 const r=await ctx.call('POST',`/v1/planner/cases/${o.caseId}/assistant`,{token:o.session,body:{question:'What is supported by the recording?',section:'evidence',consent:true,revision:o.revision}});
 assert.equal(r.status,200);const out=await r.json();assert.equal(out.case_refs[0].id,ref);assert.ok(out.points[0].text.includes('Synthetic source'));
 assert.ok(JSON.stringify(provider.calls[0]).includes('operation_evidence'));assert.ok(!JSON.stringify(provider.calls[0]).includes(jpeg));
});
test('archived cases cannot be analyzed or mutated; the feature is off by default',async()=>{
 const {ctx,o,media,provider}=await fixture();
 const archive=await write(ctx,o,'/archive',{archived:true});assert.equal(archive.status,200);
 assert.equal((await ask(ctx,o,media)).status,409);assert.equal(provider.calls.length,0);
 const res=await write(ctx,o,'/vision/records',{kind:'observation',data:cycle(media)});assert.equal(res.status,409);
 const off=await setup({internalAccessEmails:[email]});const b=await ownerWithCase(off,email);
 assert.equal((await off.call('GET',`/v1/planner/cases/${b.caseId}/vision`,{token:b.session})).status,503);
 assert.equal((await(await off.call('GET','/v1/planner/model')).json()).operation_evidence_enabled,false);
});

test('diagnostic submission freezes operation evidence atomically; later edits do not alter approved release scope',async()=>{
 const {ctx,o,media}=await fixture();
 const recorded=await write(ctx,o,'/vision/records',{kind:'observation',data:cycle(media)});assert.equal(recorded.status,200);
 const op=(await operatorSignIn(ctx)).session;
 const {orderId,requestId}=await purchaseDiagnostic(ctx,o,op,{sendWebhook,T0});
 const snapshot=await ctx.db.prepare('SELECT * FROM planner_vision_scopes WHERE request_id = ?').bind(requestId).first();assert.ok(snapshot);assert.equal(JSON.parse(snapshot.evidence_json).length,2);
 const changed=await write(ctx,o,'/vision/records',{id:recorded.body.record.id,data:{...recorded.body.record.data,status:'rejected',review_note:'Changed after submission.'}});assert.equal(changed.status,200);
 const view=await(await ctx.call('GET',`/v1/planner/cases/${o.caseId}/diagnostic`,{token:o.session})).json();assert.equal(view.operation_evidence_frozen,true);assert.equal(view.operation_evidence.find(r=>r.kind==='observation').data.status,'reviewed');
 const response=await ctx.call('POST',`/v1/ops/planner/orders/${orderId}/release`,{token:op,body:{}});
 assert.equal(response.status,200,await response.clone().text());const release=(await response.json()).release;
 assert.equal(release.scope.operation_evidence.records.find(r=>r.kind==='observation').data.status,'reviewed');
 assert.ok(ctx.mailer.outbox.every(m=>!m.text.includes('Synthetic source')),'mail does not leak private operation evidence');
});

test('malformed bodies are refused before paid work; schema is restricted to fixed authenticated operations',async()=>{
 const {ctx,o,provider}=await fixture();
 for(const path of ['/records','/simulate','/analyze'])for(const body of [null,[],true]){
  const r=await ctx.call('POST',`/v1/planner/cases/${o.caseId}/vision${path}`,{token:o.session,body});assert.equal(r.status,400);
 }
 assert.equal(provider.calls.length,0);
 const admin=await setup({adminToken:'admin-token-fixture'});
 assert.equal((await admin.call('POST','/v1/admin/schema/planner-vision',{body:{operation:'schema-0012'}})).status,401);
 assert.equal((await admin.call('POST','/v1/admin/schema/planner-vision',{headers:{'x-admin-token':'admin-token-fixture'},body:{operation:'schema-0012',sql:'DROP TABLE accounts'}})).status,400);
 const r=await admin.call('POST','/v1/admin/schema/planner-vision',{headers:{'x-admin-token':'admin-token-fixture'},body:{operation:'schema-0012',dry_run:true}});assert.equal(r.status,200);assert.ok((await r.json()).objects.every(x=>x.status==='existed'));
});


const cvObservation = media => ({
  media_ref:media.id,title:'Fixture marking: visual match',statement:'A candidate visual match for the user-labelled reference at 24 s.',
  type:'visible_action',basis:'computer_vision',status:'proposed',start_s:24,end_s:24,limitations:'Selected downscaled frames only; similarity is not probability.',review_note:'',complete_accepted_cycle:false,model:'OpenCV.js 4.13.0',
  recognition:{technology:'OpenCV.js',version:'4.13.0',algorithm:'TM_CCOEFF_NORMED',processing:'local_browser',reference:{frame_index:0,time_s:12,width:384,height:216,region:{x:10,y:20,width:32,height:24},label:'Fixture marking'},frame:{index:1,time_s:24,width:384,height:216},threshold:.8,score:.92,matched:true,is_reference:false,box:{x:100,y:20,width:32,height:24},source_sha256:media.data.sha256}
});
test('OpenCV evidence persists reviewed provenance and negative results without becoming manual cycles',async()=>{
 const {ctx,o,media}=await fixture(),data=cvObservation(media);
 const saved=await write(ctx,o,'/vision/records',{kind:'observation',data});assert.equal(saved.status,200,JSON.stringify(saved.body));
 const reviewed=await write(ctx,o,'/vision/records',{id:saved.body.record.id,data:{...saved.body.record.data,status:'reviewed',review_note:'Checked against original.'}});assert.equal(reviewed.status,200);
 const exported=await(await ctx.call('GET',`/v1/planner/cases/${o.caseId}/export.json`,{token:o.session})).json();
 const record=exported.operation_evidence.find(r=>r.id===saved.body.record.id);assert.deepEqual(record.data.recognition,data.recognition);assert.equal(record.data.basis,'computer_vision');assert.equal(record.data.complete_accepted_cycle,false);
 const altered=structuredClone(record.data);altered.recognition.score=.95;assert.equal((await write(ctx,o,'/vision/records',{id:record.id,data:altered})).status,409);
 const negative=structuredClone(data);negative.recognition.score=.2;negative.recognition.matched=false;
 assert.equal((await write(ctx,o,'/vision/records',{kind:'observation',data:negative})).status,200);
 const scenario=await(await ctx.call('POST',`/v1/planner/cases/${o.caseId}/vision/simulate`,{token:o.session,body:sim(media)})).json();assert.equal(scenario.status,'not_estimable');
 const badCycle={...data,type:'cycle',end_s:30,complete_accepted_cycle:true};assert.equal((await write(ctx,o,'/vision/records',{kind:'observation',data:badCycle})).status,422);
});
test('OpenCV source, timestamp, version, similarity and pixel bounds are checked before saving',async()=>{
 const {ctx,o,media}=await fixture();
 const changes=[d=>{d.recognition.source_sha256='b'.repeat(64)},d=>{d.recognition.version='9.0.0'},d=>{d.recognition.technology='YOLO'},d=>{d.recognition.frame.time_s=61},d=>{d.recognition.box.x=380},d=>{d.recognition.reference.region.width=2},d=>{d.recognition.matched=false},d=>{d.recognition.is_reference=true},d=>{d.recognition.score=1.2},d=>{d.start_s=23},d=>{d.basis='manual_observation'},d=>{d.model='OpenAI'},d=>{d.recognition=null}];
 for(const change of changes){const data=cvObservation(media);change(data);const r=await write(ctx,o,'/vision/records',{kind:'observation',data});assert.equal(r.status,422,JSON.stringify(data));}
 assert.equal((await getCase(ctx,o)).body.operation_evidence.length,1);
 const stale=await write(ctx,o,'/vision/records',{revision:o.revision-1,kind:'observation',data:cvObservation(media)});assert.equal(stale.status,409);
 await write(ctx,o,'/archive',{archived:true});assert.equal((await write(ctx,o,'/vision/records',{kind:'observation',data:cvObservation(media)})).status,409);
});
test('OpenCV records remain account-private and freeze in a diagnostic scope with their original technology',async()=>{
 const {ctx,o,media}=await fixture(),data=cvObservation(media),saved=await write(ctx,o,'/vision/records',{kind:'observation',data});assert.equal(saved.status,200);
 const other=await ownerWithCase(ctx,'opencv-other@example.com');assert.equal((await ctx.call('POST',`/v1/planner/cases/${o.caseId}/vision/records`,{token:other.session,body:{revision:o.revision,kind:'observation',data}})).status,404);
 const op=(await operatorSignIn(ctx)).session;const {requestId}=await purchaseDiagnostic(ctx,o,op,{sendWebhook,T0});
 const snapshot=await ctx.db.prepare('SELECT evidence_json FROM planner_vision_scopes WHERE request_id = ?').bind(requestId).first();
 assert.deepEqual(JSON.parse(snapshot.evidence_json).find(r=>r.id===saved.body.record.id).data.recognition,data.recognition);
 const removed=await write(ctx,o,'/vision/remove-source',{id:media.id});assert.equal(removed.status,200);assert.equal((await getCase(ctx,o)).body.operation_evidence.length,0);
 const frozen=await ctx.db.prepare('SELECT evidence_json FROM planner_vision_scopes WHERE request_id = ?').bind(requestId).first();assert.deepEqual(JSON.parse(frozen.evidence_json).find(r=>r.id===saved.body.record.id).data.recognition,data.recognition);
});
