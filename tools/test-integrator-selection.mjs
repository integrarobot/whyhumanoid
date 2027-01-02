import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectIntegrators,plannerDraft,recheckProposal,savedSelection} from '../assets/integrator-selection-core.js';
const source='https://example.com/robot-inspection';
const provider=(id,name,extra={})=>({id,name,display_name:name,url:source,status:'humanoid',tags:{roles:['integration']},fields:{humanoid_platforms:'Named inspection platform',reviewed_at:'2026-12-01',limitations:'Fictional development fixture only.'},sources:[source],links:{robots:[]},capabilities:[{id:'cap_'+id,task:'Inspection',tasks:['inspection'],task_status:'offered',service_territory:'France: explicit service offering',territories:['france'],platforms:['unitree-g1'],statement:'Inspection software integration offered.',support:'Maintenance offered; terms to establish',evidence_stage:'offered',source:{url:source,locator:'Services'},checked_at:'2026-12-01'}],...extra});
const knowledge=(providers=[])=>({atlas:{snapshot:'2026-12-01',providers,vocab:{territories:[{id:'france',label:'France'},{id:'spain',label:'Spain'}],platforms:[{id:'unitree-g1',label:'G1'},{id:'unitree',label:'Unitree'}]}},evidence:{exported_at:'2026-12-01',projects:[]}});
const brief={task:'inspection',territory:'france',load_kg:2,environment:'indoor'};
test('development: source-linked offers stay offers, load and response remain unknown',async()=>{
 const r=await selectIntegrators(knowledge([provider('int_fixture','Fixture')]),brief);
 assert.equal(r.candidates.length,1);const a=r.candidates[0].attributes;
 assert.equal(a.task.state,'offered');assert.equal(a.task.sources[0].attribution,'Provider offering; delivery not established');assert.equal(a.load.state,'unknown');assert.equal(a.response_time.state,'unknown');assert.equal(r.questions.length,3);
});
test('development: headquarters and a named project site are not service coverage',async()=>{
 const p=provider('int_fixture','Fixture');p.capabilities[0].service_territory='France project location; wider service territory not established';
 const r=await selectIntegrators(knowledge([p]),brief);assert.equal(r.decision,'abstain');assert.match(r.excluded[0].reasons.join(' '),/coverage/);
});
test('development: exact platform is not inferred from manufacturer scope',async()=>{
 const p=provider('int_fixture','Fixture');p.capabilities[0].platforms=['unitree'];
 assert.equal((await selectIntegrators(knowledge([p]),{...brief,platform:'unitree-g1'})).candidates.length,0);
});
test('development: an announcement alone and an unconfirmed record do not qualify',async()=>{
 const p=provider('int_fixture','Fixture');p.capabilities[0].task_status='planned';
 const k=knowledge([p]);k.evidence.projects=[{id:'proj_fictional',tasks:['inspection'],participants:[{provider_id:p.id,role:'planned integration'}],stage:'announced',sources:[]}];
 assert.equal((await selectIntegrators(k,brief)).candidates.length,0);
 p.status='unconfirmed';p.capabilities[0].task_status='offered';assert.equal((await selectIntegrators(k,brief)).candidates.length,0);
});
test('development: buyer contradictions are separate and exclude the affected candidate',async()=>{
 const k=knowledge([provider('int_fixture','Fixture')]);const r=await selectIntegrators(k,brief,{sourceChecks:[{provider_id:'int_fixture',url:source,state:'contradiction',note:'The current source withdraws this offering.',checked_at:'2026-12-14'}]});
 assert.equal(r.candidates.length,0);assert.match(r.excluded[0].source_checks[0].attribution,/Buyer-entered/);
});
test('development: dates and customer attribution remain scoped; pilot is not operation',async()=>{
 const p=provider('int_fixture','Fixture');p.capabilities[0].evidence_stage='customer_documented';
 const k=knowledge([p]);k.evidence.projects=[{id:'proj_fictional',name:'Fictional inspection pilot',tasks:['inspection'],stage:'pilot',participants:[{provider_id:p.id,role:'integration'}],dates:'Trial dates, publication date not established',sources:[{url:source,locator:'Pilot account'}],checked_at:'2026-12-01'}];
 const r=await selectIntegrators(k,brief);assert.equal(r.candidates[0].projects[0].stage,'pilot');assert.equal(r.candidates[0].attributes.task.sources[0].publication_date,null);
});
test('development: revised or removed knowledge invalidates a saved proposal',async()=>{
 const k=knowledge([provider('int_fixture','Fixture')]);const r=await selectIntegrators(k,brief);assert.equal((await recheckProposal(r,k)).state,'unchanged');
 k.atlas.providers[0].capabilities[0].source.url='https://example.com/revised';assert.equal((await recheckProposal(r,k)).state,'changed');
 k.atlas.providers=[];assert.equal((await recheckProposal(r,k)).state,'unavailable');
});
test('development: Planner conversion needs confirmation and creates only native draft options',async()=>{
 const r=await selectIntegrators(knowledge([provider('int_fixture','Fixture')]),brief);
 assert.throws(()=>plannerDraft(r,{revision:1,operationId:'fixture_0001'}),/Confirm/);
 const b=plannerDraft(r,{revision:1,operationId:'fixture_0001',confirmed:true});assert.equal(b.items.length,2);assert.ok(b.items.every(x=>x.kind==='option'&&!('status'in x)));
 assert.equal(savedSelection({data:b.items[0].data}).brief.task,'inspection');assert.match(b.items[1].data.evidence,/offered/);
});
test('selection is read only and only published provider IDs appear in the atlas',async()=>{
 const atlas=JSON.parse(readFileSync(new URL('../data/integrators/atlas.json',import.meta.url)));const evidence=JSON.parse(readFileSync(new URL('../data/integrators/evidence.json',import.meta.url)));
 const old=JSON.stringify(atlas);await selectIntegrators({atlas,evidence},brief);assert.equal(JSON.stringify(atlas),old);const listed=JSON.parse(readFileSync(new URL('../data/preview/integrators.json',import.meta.url))).rows;
 assert.deepEqual(atlas.providers.map(p=>p.id).sort(),listed.map(p=>p.provider_id).sort());
 assert.equal(atlas.providers.filter(p=>p.id==='int_invelon').length,1);
});
