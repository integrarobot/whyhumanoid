#!/usr/bin/env node
// First execution is a reserved technical check; later runs are regression only.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import {selectIntegrators,recheckProposal} from '../assets/integrator-selection-core.js';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root));
const sha=x=>createHash('sha256').update(x).digest('hex');
const set=JSON.parse(read('tools/fixtures/integrator-selection/reserved-v1.json'));
const freeze=JSON.parse(read('ops/integrator-selection/technical-freeze.json'));
const first=process.argv.includes('--first-run'),results=[];
if(first){for(const [p,hash]of Object.entries(freeze.files))assert.equal(sha(read(p)),hash,'Implementation and expected cases must remain frozen before the first reserved run: '+p);}
const source='https://example.com/fictional-reserved-palletising';
for(const c of set.cases){try{
 const providers=Array.from({length:c.provider_count},(_,i)=>({id:'int_fx_reserved_'+i,name:'Fictional provider '+String.fromCharCode(65+i),display_name:'Fictional provider '+String.fromCharCode(65+i),status:c.status||'humanoid',url:source,sources:[source],tags:{roles:['integration']},links:{robots:[]},fields:{humanoid_platforms:'Fictional platform scope; no accepted configuration',reviewed_at:'2026-12-14',limitations:'Fictional test only; no accepted performance or suitability.'},capabilities:[{id:'cap_fx_reserved_'+i,task:c.task_text||'Palletising',tasks:['kitting_packing'],task_status:c.task_status||'offered',service_territory:c.territory_text||'Spain: explicit integration service offering',territories:['spain'],platforms:[c.provider_platform||'unitree-g1'],statement:'Fictional integration offered; exact performance requires a scoped trial.',support:'Not established',evidence_stage:c.task_status==='documented'?'customer_documented':'offered',source:{url:source,locator:'Fictional service record'},checked_at:'2026-12-14'}]}));
 const projects=c.stage?[{id:'proj_fx_reserved',name:'Fictional palletising '+c.stage,task:'Palletising',tasks:['kitting_packing'],stage:c.stage,participants:[{provider_id:providers[0].id,role:'Integration'}],sources:[{url:source,locator:'Fictional project',attribution:'Customer-reported',publication_date:'2026-12-12'}],checked_at:'2026-12-14',dates:'Fictional observation on 2026-12-10',limitations:'Phase only; no accepted production performance or SLA.'}]:[];
 const knowledge={atlas:{snapshot:'2026-12-14',providers,vocab:{territories:[{id:'spain',label:'Spain'}],platforms:[{id:'unitree-g1',label:'G1'},{id:'unitree',label:'Unitree'}]}},evidence:{projects,exported_at:'2026-12-14'}};
 const brief={...set.brief,...('load'in c?{load_kg:c.load}:{}),...(c.environment?{environment:c.environment}:{}),...(c.platform?{platform:c.platform}:{})};
 const checks=c.source_state?[{provider_id:providers[0].id,state:c.source_state,url:source,checked_at:'2026-12-14',note:'Fictional original-page review reports this state.'}]:[];
 const proposal=await selectIntegrators(knowledge,brief,{sourceChecks:checks,createdAt:'2026-12-14T11:00:00Z'});
 assert.equal(proposal.candidates.length,c.expected);assert.equal(proposal.eligible_count,c.eligible??c.expected);assert.equal(proposal.questions.length,3);assert.equal(proposal.brief.territory,'spain');assert.ok(proposal.alternative);
 for(const p of proposal.candidates){assert.equal(p.attributes.load.state,'unknown');assert.equal(p.attributes.response_time.state,'unknown');assert.equal(p.attributes.environment.state,'unknown');assert.ok(p.attributes.task.sources.every(s=>s.checked_at));assert.equal('score'in p,false);}
 if(c.phase){assert.equal(proposal.candidates[0].projects[0].stage,c.phase);assert.equal(proposal.candidates[0].attributes.task.sources[0].phase,c.phase);assert.equal(proposal.candidates[0].attributes.task.sources[0].publication_date,'2026-12-12');assert.equal(proposal.candidates[0].attributes.task.sources[0].attribution,'Customer-reported');}
 if(c.recheck_invalid)assert.equal((await recheckProposal({contract_version:'unsupported',candidates:[]},knowledge)).state,'unavailable');
 results.push({id:c.id,expected:c.expected,observed:proposal.candidates.length,result:'pass',reason:c.reason,severity_if_failed:'critical',attempts:1,human_minutes:null,full_cost:null});
}catch(e){results.push({id:c.id,expected:c.expected,result:'fail',error:e.message,reason:c.reason,severity:'critical',attempts:1,human_minutes:null,full_cost:null});}}
const report={scope:'Fictional technical checks, not owner acceptance or verified real installation',partition:first?'first reserved technical run':'regression of previously reserved cases',fixture_version:set.version,fixture_sha256:sha(read('tools/fixtures/integrator-selection/reserved-v1.json')),core_sha256:sha(read('assets/integrator-selection-core.js')),rules_version:'0.1.0',critical_failures:results.filter(x=>x.result!=='pass').length,model_calls:0,real_client_cases:0,results};
const ix=process.argv.indexOf('--out');if(ix>=0){const out=resolve(process.argv[ix+1]);mkdirSync(dirname(out),{recursive:true});writeFileSync(out,JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify({partition:report.partition,passed:results.filter(x=>x.result==='pass').length,critical_failures:report.critical_failures}));if(report.critical_failures)process.exitCode=1;
