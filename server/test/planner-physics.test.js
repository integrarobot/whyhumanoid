import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {setupLegacyDiagnostic as setup,operatorSignIn,sendWebhook,T0} from './helpers.js';
import {ownerWithCase,write,getCase,purchaseDiagnostic,RELEASE_CONTENT} from './planner-fixtures.js';
import {issueCredential} from '../src/auth.js';
import {renderAgenteReport} from '../src/planner/agente-report.js';
import {reportChapters} from '../src/planner/report-chapters.js';
import {PDFDocument} from 'pdf-lib';
import {caseContext,SECTIONS} from '../src/planner/assistant/context.js';
import {configFromEnv} from '../src/worker.js';
import {isPhysics,PHYSICS_SCHEMA} from '../src/planner/physics/model.js';
const email='physics@example.com';
async function fixture(extra={}){
 const ctx=await setup({plannerVisionEnabled:true,plannerPhysicsEnabled:true,internalAccessEmails:[email],...extra}),o=await ownerWithCase(ctx,email);
 const source=await write(ctx,o,'/vision/records',{kind:'media',data:{title:'Synthetic operating video',filename:'synthetic.webm',sha256:'b'.repeat(64),mime:'video/webm',bytes:4096,duration_s:30,task_ref:o.tasks[0].id,source_context:'Generated test scene. No customer data.',sampling:'Software verification only.'}});assert.equal(source.status,200);
 const media=source.body.record,observation=await write(ctx,o,'/vision/records',{kind:'observation',data:{media_ref:media.id,title:'Synthetic accepted cycle',statement:'One complete generated cycle.',type:'cycle',basis:'manual_observation',status:'reviewed',start_s:0,end_s:2,limitations:'Synthetic test only.',review_note:'Complete generated cycle reviewed.',complete_accepted_cycle:true}});assert.equal(observation.status,200);
 return{ctx,o,media,observation:observation.body.record};
}
const plan=f=>({title:'Synthetic physical comparison',media_ref:f.media.id,observation_refs:[f.observation.id],task:'transport',scene_acknowledged:true,scene_note:'Ideal fixture, not a reconstruction of any factory. Object geometry and contact require calibration.',mass:{value:2,low:2,high:2.4,basis:'user_assumption',source_note:'Synthetic reference load.'},friction:{value:.6,low:.4,high:.6,basis:'user_assumption',source_note:'Synthetic contact coefficient.'},target:{value:1,source_note:'Provisional software-test requirement.'},sensitivity:false,alternatives:[['mujoco:g1_box','A'],['bullet:g1_box','B']].map(([configuration,label])=>({configuration,label,speed:.35,grip_force:80,mapping_note:'Research configuration, not measured commercial performance.'}))});
async function request(f,path,body){const r=await f.ctx.call(body?'POST':'GET',`/v1/planner/cases/${f.o.caseId}/vision/physics${path}`,{token:f.o.session,...(body?{body:{revision:f.o.revision,...body}}:{})});const data=await r.json();if(Number.isInteger(data.revision))f.o.revision=data.revision;return{status:r.status,data};}
async function prepared(f,raw=plan(f)){const r=await request(f,'/prepare',{plan:raw});assert.equal(r.status,200,JSON.stringify(r.data));return r.data;}
function runs(p,extra={}){return p.plan.runs.map(r=>({id:r.id,status:'completed',samples:[[0,0,0,0,0],[r.duration_s,1.3,.01,2,20]],report:{configuration:r.configuration,engine_version:r.configuration.engine==='mujoco'?'4.0.1':'3.27',object_mass_kg:r.configuration.settings.mass,object_geometry:[{type:'box',size:[.14,.18,.28]}],controller_passed:true,effort_caps_known:true,fall_at_s:null,torque_limit_violations:[],...extra}}));}
const result=(p,rs=runs(p))=>({execution_id:p.execution_id,plan:p.plan.inputs,plan_hash:p.plan_hash,runs:rs});

test('physics is off by default; owner rights, case isolation and no-store precede physics reads',async()=>{
 assert.equal(configFromEnv({}).plannerPhysicsEnabled,false);
 const f=await fixture(),other=await ownerWithCase(f.ctx,'other-physics@example.com'),path=`/v1/planner/cases/${f.o.caseId}/vision/physics`;
 assert.equal((await f.ctx.call('GET',path)).status,401);
 assert.equal((await f.ctx.call('GET',path,{token:other.session})).status,404);
 assert.equal((await f.ctx.call('GET',`/v1/planner/cases/${other.caseId}/vision/physics`,{token:other.session})).status,403);
 const key=await issueCredential(f.ctx.db,f.o.accountId,'api_key',f.ctx.now(),{label:'agent'});assert.equal((await f.ctx.call('GET',path,{token:key.token})).status,403);
 const r=await f.ctx.call('GET',path,{token:f.o.session});assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/private, no-store/);
 const disabled=await fixture({plannerPhysicsEnabled:false});assert.equal((await request(disabled,'')).status,503);
});
test('prepare links reviewed video and declared parameters without writing or inferring measurements',async()=>{
 const f=await fixture(),before=(await getCase(f.ctx,f.o)).body,p=await prepared(f);assert.equal(p.plan.schema,PHYSICS_SCHEMA);assert.equal(p.plan.source_snapshot.observations[0].data.basis,'manual_observation');assert.equal(p.plan.inputs.mass.basis,'user_assumption');assert.equal(p.plan.runs.length,2);assert.equal((await getCase(f.ctx,f.o)).body.case.revision,before.case.revision);
 for(const change of [{observation_refs:[]},{observation_refs:['pev_unknown_observation']},{scene_acknowledged:false},{mass:{...plan(f).mass,value:null}},{mass:{...plan(f).mass,low:3}},{alternatives:[plan(f).alternatives[0]]},{alternatives:[{...plan(f).alternatives[0],configuration:'mujoco:invented_robot'},plan(f).alternatives[1]]}])assert.equal((await request(f,'/prepare',{plan:{...plan(f),...change}})).status,422);
 const ranged=await prepared(f,{...plan(f),sensitivity:true});assert.equal(ranged.plan.runs.length,4);for(const r of ranged.plan.runs.filter(r=>r.condition!=='nominal'))assert.deepEqual([r.configuration.settings.mass,r.configuration.settings.friction],[2.4,.4]);
});
test('recorded checks are derived, failures preserved, and malformed or changed runs rejected',async()=>{
 const f=await fixture(),p=await prepared(f),before=f.o.revision,body=result(p);const evalResult=await request(f,'/evaluate',body);assert.equal(evalResult.status,200,JSON.stringify(evalResult.data));assert.ok(evalResult.data.results.every(r=>r.status==='met_modelled_checks'));assert.equal(f.o.revision,before);assert.match(evalResult.data.notice,/not a calibrated/);
 const short=runs(p);short[0].samples[1][1]=.1;const check=await request(f,'/evaluate',result(p,short));assert.equal(check.data.results[0].status,'did_not_meet_modelled_checks','client controller pass cannot override target shortfall');
 const fallen=runs(p,{fall_at_s:1,controller_passed:false});assert.ok((await request(f,'/evaluate',result(p,fallen))).data.results.every(r=>r.status==='did_not_meet_modelled_checks'));
 for(const mutate of [b=>b.plan_hash='0'.repeat(64),b=>b.runs.pop(),b=>b.runs[0].samples[1][0]=0,b=>b.runs[0].report.object_mass_kg=3,b=>b.runs[0].report.configuration.settings.mass=4]){const b=structuredClone(body);mutate(b);assert.ok([409,422].includes((await request(f,'/evaluate',b)).status));}
 assert.equal((await getCase(f.ctx,f.o)).body.case.revision,before);
});
test('save is explicit, immutable, bounded and idempotent on a retried execution',async()=>{
 const f=await fixture(),p=await prepared(f),b=result(p);const saved=await request(f,'/results',b);assert.equal(saved.status,200,JSON.stringify(saved.data));assert.equal(saved.data.record.data.provenance,'team_submitted_browser_computation');const revision=f.o.revision;
 const again=await request(f,'/results',{...b,revision:revision-1});assert.equal(again.status,200);assert.equal(again.data.already,true);assert.equal(f.o.revision,revision);
 const tampered=structuredClone(b);tampered.runs[0].samples[1][1]=2;assert.equal((await request(f,'/results',tampered)).status,409);
 const all=(await getCase(f.ctx,f.o)).body.operation_evidence;assert.equal(all.filter(r=>isPhysics(r.data)).length,1);assert.equal(all.find(r=>isPhysics(r.data)).source_changed,false);
 const exportResponse=await f.ctx.call('GET',`/v1/planner/cases/${f.o.caseId}/export.json`,{token:f.o.session});assert.equal((await exportResponse.json()).operation_evidence.filter(r=>isPhysics(r.data)).length,1);
});
test('changed evidence stales comparisons; original result stays fixed; source removal removes dependents',async()=>{
 const f=await fixture(),p=await prepared(f),saved=await request(f,'/results',result(p)),original=structuredClone(saved.data.record.data);
 const edit=await write(f.ctx,f.o,'/vision/records',{id:f.observation.id,kind:'observation',data:{...f.observation.data,status:'rejected',review_note:'Rejected after a new review.'}});assert.equal(edit.status,200);
 const all=(await getCase(f.ctx,f.o)).body.operation_evidence,r=all.find(r=>isPhysics(r.data));assert.equal(r.source_changed,true);assert.deepEqual(r.data,original);
 assert.equal((await request(f,'/pilot-preview',{comparison_ref:r.id})).status,409);
 const removed=await write(f.ctx,f.o,'/vision/remove-source',{id:f.media.id});assert.equal(removed.status,200);assert.equal((await getCase(f.ctx,f.o)).body.operation_evidence.length,0);
});
test('pilot preview makes no plan change and explicit creation preserves an existing pilot',async()=>{
 const f=await fixture(),p=await prepared(f),saved=await request(f,'/results',result(p)),id=saved.data.record.id,revision=f.o.revision;
 const preview=await request(f,'/pilot-preview',{comparison_ref:id});assert.equal(preview.status,200);assert.equal(f.o.revision,revision);assert.match(preview.data.draft.acceptance,/Simulation results do not accept/);
 const created=await request(f,'/pilot',{comparison_ref:id});assert.equal(created.status,201,JSON.stringify(created.data));assert.equal(created.data.saved,true);assert.equal(created.data.item.status,'draft');assert.match(created.data.item.data.scope,new RegExp(id));
 assert.equal((await request(f,'/pilot',{comparison_ref:id})).status,409);
});
test('reviewed runtime and controller hashes are current, not labels for another engine',()=>{
 const output=execFileSync(process.execPath,['tools/planner-physics-catalogue.mjs','--check'],{cwd:new URL('../../',import.meta.url),encoding:'utf8'});assert.match(output,/7 configurations/);
});

test('physical results freeze with the diagnostic and appear in the generated report without following later edits',async()=>{
 const f=await fixture(),p=await prepared(f),saved=await request(f,'/results',result(p));const op=(await operatorSignIn(f.ctx)).session;
 const {orderId,requestId}=await purchaseDiagnostic(f.ctx,f.o,op,{sendWebhook,T0});
 const frozen=JSON.parse((await f.ctx.db.prepare('SELECT evidence_json FROM planner_vision_scopes WHERE request_id = ?').bind(requestId).first()).evidence_json);
 assert.equal(frozen.find(r=>isPhysics(r.data)).id,saved.data.record.id);
 const changed=await write(f.ctx,f.o,'/vision/records',{id:f.observation.id,data:{...f.observation.data,status:'rejected',review_note:'Changed after the submitted scope.'}});assert.equal(changed.status,200);
 const response=await f.ctx.call('POST',`/v1/ops/planner/orders/${orderId}/release`,{token:op,body:{}});assert.equal(response.status,200);const release=(await response.json()).release;
 assert.equal(release.scope.operation_evidence.records.find(r=>isPhysics(r.data)).data.source_snapshot.observations[0].data.status,'reviewed');
 const chapters=reportChapters(release.scope,RELEASE_CONTENT).chapters;
 const physical=chapters.find(c=>c.title==='Physical comparisons in the approved evidence');assert.ok(physical);
 const physicalText=JSON.stringify(physical);assert.ok(physicalText.includes(saved.data.record.data.inputs.title));assert.ok(physicalText.includes('not hardware acceptance'));assert.ok(physicalText.includes('Travel '));assert.ok(!physicalText.includes('Changed after the submitted scope.'));
 const bytes=await renderAgenteReport({scope:release.scope,content:RELEASE_CONTENT,releaseId:release.id,date:'2026-12-03'});const pdf=await PDFDocument.load(bytes);assert.ok(pdf.getPageCount()>1);
 assert.ok(f.ctx.mailer.outbox.every(m=>!m.text.includes('Synthetic physical comparison')),'notification emails contain no private physical comparison');
});

test('physics assistant context includes the results and limits, with no simulation trace or media bytes',async()=>{
 const f=await fixture(),p=await prepared(f),saved=await request(f,'/results',result(p));const view=(await getCase(f.ctx,f.o)).body;
 const context=caseContext(view,{section:'physics',recordId:null}),r=context.operation_evidence.find(r=>r.id===saved.data.record.id);
 assert.ok(SECTIONS.includes('physics'));assert.match(r.data,/modelled runs/);assert.match(r.data,/maximumObjectTravelM/);assert.ok(!r.data.includes('samples'));assert.match(r.notice,/not rank/);assert.equal(r.runtime_changed,false);
});
