import {AUTOMATED_ABSENCE} from '../../simulators/assets/task-replay/model.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setupLegacyDiagnostic as setup,signIn,sendWebhook,T0} from './helpers.js';
import {intakeQuestionnaireFor} from '../src/orders/questionnaire.js';
import {automationConfig,runReportAutomation,checkGenerated,EXECUTION_VERSION} from '../src/reports/automation.js';
import {createScriptedProvider,mockAnswer} from '../src/planner/assistant/provider.js';
import {REPORT_SCHEMA,runReportSchema,validReportSchemaRequest} from '../src/reports/schema.js';
import {researchBrief,sourceUrls,fetchEvidence} from '../src/reports/evidence.js';
import {readFileSync} from 'node:fs';
import {releasePdf,releaseRecords} from '../src/planner/release.js';
import {PDFDocument} from 'pdf-lib';
import {INTAKE_OUTPUT_SCHEMA,releaseOutputSchema} from '../src/reports/output-schema.js';
import {deliverOutbox} from '../src/orders/orders.js';
const service='humanoid-adoption-assessment';
const full=()=>Object.fromEntries(intakeQuestionnaireFor(service).fields.filter(f=>f.required).map(f=>[f.id,f.kind==='ack'?true:f.kind==='select'?f.options[0][0]:f.kind==='tasks'?['Inspect equipment at a fixed station; human review today.']:f.unknown?'Unknown':'Synthetic private '+f.id]));
const assessment={sufficient:true,coverage:'A bounded assessment with a PDF and populated Planner. AI generates and checks the report.',limits:'No on-site validation, meeting, guaranteed ROI or supplier commitment. Costs and deployment coverage need verification.',questions:[],country:'ES',sector:'manufacturing',task_tags:['inspection']};
const body='The Example robot is a programmable research platform. The manufacturer offers direct quotation for the development configuration. Actual deployment requires validation and a separate safety assessment. '.repeat(2);
const evidence=[{source_id:'S1',url:'https://manufacturer.example.org/platform',title:'Official platform',body,checked_at:T0},{source_id:'S2',url:'https://research.example.org/study',title:'Research study',body,checked_at:T0}];
const content={summary:'Measure the process before purchasing.',business_summary:'Prepare a bounded inspection test first.',technical_summary:'The platform is described as programmable [S1]. Local support is unverified.',recommendation:'prepare',recommendation_rationale:'Required measurements and evidence are incomplete.',priorities:[{task:'Inspection',priority:'high',rationale:'First measure accepted readings and interventions.'}],alternatives:[{title:'Improve the inspection procedure',approach:'process_change',investment:'no_capex',commercial_mode:'process_improvement',proposal:'Measure errors and improve the checklist.'},{title:'Example research platform',approach:'mobile_manipulator',provider:'Example manufacturer',configuration:'Example robot development configuration',purchase_url:evidence[0].url,purchase_conditions:'Direct manufacturer quotation [S1]. Spain coverage, stock, price, taxes, shipping and SDK terms require written confirmation.',checked_at:'2026-12-03',source_urls:[evidence[0].url]}],provider_scope_note:'No integrator with documented local coverage verified. Obtain written confirmation.',economics:{currency:'EUR',notes:'No ROI: baseline and supplier cost inputs are missing.'},preparation:[{title:'Measure baseline',details:'Record accepted readings and time.'}],actions:[{title:'Check deployment conditions',owner_label:'Operations',priority:'high',initial_status:'blocked',blocked_reason:'Requires baseline first',depends_on_key:'prep:0'}],milestones:[{title:'Baseline recorded',details:'Representative exceptions recorded.'}],report_sections:[{heading:'Evidence and proposed next step',body:'The manufacturer describes a programmable research platform [S1]. No field performance is established.'}],sources:evidence.map(s=>({id:s.source_id,url:s.url,title:s.title,checked_at:'2026-12-03'})),claims:[{statement:'A programmable research platform is described [S1].',source_id:'S1',quote:'The Example robot is a programmable research platform.',evidence_type:'vendor_claim'}]};
async function start(ctx,email='auto@example.com'){
 ctx.config.reportAutomation=automationConfig({REPORT_AUTOMATION_ENABLED:'true'});
 const owner=await signIn(ctx,email);
 const r=await ctx.call('POST','/v1/reports/requests',{token:owner.session,body:{service}});assert.equal(r.status,200);const q=(await r.json()).request;
 const sent=await ctx.call('POST',`/v1/reports/requests/${q.id}/submit`,{token:owner.session,body:{answers:full()}});assert.equal(sent.status,200,await sent.clone().text());return {...owner,id:q.id};
}
const view=async(ctx,o)=>(await (await ctx.call('GET',`/v1/reports/requests/${o.id}`,{token:o.session})).json());
const process=(ctx,provider,extra={})=>runReportAutomation({db:ctx.db,config:ctx.config,provider,now:ctx.now(),fetchPublic:async()=>new Response('missing',{status:404}),...extra});
async function pay(ctx,o){
 const v=await view(ctx,o);assert.equal(v.request.status,'approved');
 const checkout=()=>ctx.call('POST','/v1/reports/orders',{token:o.session,body:{service,request_id:o.id}});
 assert.equal((await checkout()).status,409);
 assert.equal((await ctx.call('POST',`/v1/reports/requests/${o.id}/accept-scope`,{token:o.session,body:{revision:1,scope_hash:'outdated'}})).status,409);
 assert.equal((await ctx.call('POST',`/v1/reports/requests/${o.id}/accept-scope`,{token:o.session,body:{revision:1,scope_hash:v.automation.scope_hash}})).status,200);
 const made=await checkout();assert.equal(made.status,200,await made.clone().text());const order=(await made.json()).order_id;
 const s=[...ctx.reportSessions.values()][0];
 assert.equal((await sendWebhook(ctx,{id:'evt_autonomous',object:'event',type:'checkout.session.completed',created:T0,livemode:false,data:{object:{...s,status:'complete',payment_status:'paid',payment_intent:'pi_synthetic_autonomous'}}})).status,200);return order;
}
test('additive schema equals migration, is idempotent and refuses caller SQL',async()=>{
 assert.equal(readFileSync(new URL('../migrations/0014_report_automation.sql',import.meta.url),'utf8'),REPORT_SCHEMA.join(';\n')+';\n');
 assert.equal(validReportSchemaRequest({operation:'schema-0014',sql:'DELETE FROM accounts'}),false);
 const ctx=await setup();await runReportSchema(ctx.db,{now:T0});await runReportSchema(ctx.db,{now:T0});
 assert.equal((await ctx.call('POST','/v1/admin/schema/report-automation',{body:{operation:'schema-0014'}})).status,401);
});
test('form → automatic assessment → accepted scope → signed paid event → research → verified PDF and Planner, once',async()=>{
 const ctx=await setup(),o=await start(ctx);assert.ok(!ctx.mailer.outbox.some(x=>x.subject.includes('Information to review')));
 await process(ctx,createScriptedProvider(()=>mockAnswer(assessment)));const orderId=await pay(ctx,o);
 const research={...mockAnswer('Public research'),output:[{type:'message',content:[{type:'output_text',text:'Research',annotations:evidence.map(s=>({type:'url_citation',url:s.url,title:s.title}))}]}]};
 const provider=createScriptedProvider((input,call)=>call===1?research:call===2?mockAnswer(content):mockAnswer({pass:true,problems:[]}));
 const fetchResearch=async(url,init)=>{assert.equal(init.redirect,'manual','Pinned Worker runtime supports manual/follow, not redirect:error; all redirects remain explicit');return url.startsWith('https://cloudflare-dns.com/')?Response.json({Answer:[{type:1,data:'93.184.216.34'}]}):new Response(body,{headers:{'content-type':'text/html'}});};
 for(let i=0;i<5;i++)await process(ctx,provider,{fetchResearch});
 const row=await ctx.db.prepare('SELECT * FROM report_orders WHERE id=?').bind(orderId).first();assert.equal(row.status,'delivered');assert.equal(row.due_at,T0+86400);
 const release=await ctx.db.prepare('SELECT * FROM planner_releases WHERE order_id=?').bind(orderId).first();assert.equal(release.status,'issued');assert.match(release.authored_by,/^service:autonomous/);
 assert.ok((await PDFDocument.load(await releasePdf(ctx.db,release.id))).getPageCount()>1);
 const items=(await ctx.db.prepare('SELECT * FROM planner_items WHERE release_id=?').bind(release.id).all()).results;assert.equal(items.filter(x=>x.kind==='action').length,2);
 const dependent=items.find(x=>x.source_key==='act:0'),prerequisite=items.find(x=>x.source_key==='prep:0');assert.equal(dependent.status,'blocked');assert.equal(JSON.parse(dependent.data_json).depends_on,prerequisite.id);
 const comparison=await ctx.call('GET',`/v1/planner/cases/${release.case_id}/releases/${release.id}/compare`,{token:o.session});assert.equal(comparison.status,200);assert.equal((await comparison.json()).counts.edited,0);
 assert.equal((await ctx.db.prepare('SELECT status FROM planner_entitlements WHERE order_id=?').bind(orderId).first()).status,'active');await process(ctx,provider,{fetchResearch});
 assert.equal((await ctx.db.prepare('SELECT COUNT(*) AS n FROM planner_items WHERE release_id=?').bind(release.id).first()).n,items.length);
 assert.equal((await ctx.db.prepare("SELECT COUNT(*) AS n FROM notification_outbox WHERE order_id=? AND kind='planner_ready'").bind(orderId).first()).n,1);
 assert.equal((await view(ctx,o)).automation.stage,'done');
 await deliverOutbox({db:ctx.db,mailer:ctx.mailer,now:T0});const readyMail=ctx.mailer.outbox.find(m=>m.subject==='Your Robot integration diagnostic and Planner are ready');assert.ok(readyMail.attachments[0].content);assert.deepEqual(new Uint8Array(Buffer.from(readyMail.attachments[0].content,'base64')),await releasePdf(ctx.db,release.id));
 const next=await ctx.call('POST',`/v1/planner/cases/${release.case_id}/diagnostic`,{token:o.session,body:{}});assert.equal(next.status,200);assert.equal((await next.json()).delivered_release,null,'An older report never fulfils the newly requested diagnostic');
 const other=await signIn(ctx,'outsider@example.com');assert.equal((await ctx.call('GET',`/v1/reports/requests/${o.id}`,{token:other.session})).status,404);
 assert.ok(!JSON.stringify(provider.calls[0]).includes('Synthetic private'));
});
test('clarifications stay in forms; each resubmission freezes a new scope',async()=>{
 const ctx=await setup(),o=await start(ctx);await process(ctx,createScriptedProvider(()=>mockAnswer({...assessment,sufficient:false,questions:['Which operation should be assessed?']})));
 assert.equal((await view(ctx,o)).request.status,'needs_information');
 assert.equal((await ctx.call('POST',`/v1/reports/requests/${o.id}/submit`,{token:o.session,body:{answers:full()}})).status,200);
 await process(ctx,createScriptedProvider(()=>mockAnswer(assessment)));const v=await view(ctx,o);assert.equal(v.request.revision,2);assert.equal(v.automation.accepted_at,null);
 assert.equal((await ctx.call('POST',`/v1/reports/requests/${o.id}/accept-scope`,{token:o.session,body:{revision:1,scope_hash:v.automation.scope_hash}})).status,409);
});
test('ambiguous upstream failure reserves budget; leases and backoff exclude duplicate concurrent work',async()=>{
 const ctx=await setup(),o=await start(ctx),provider=createScriptedProvider(()=>{throw Error('private upstream body');});await Promise.all([process(ctx,provider),process(ctx,provider)]);assert.equal(provider.calls.length,1);
 const j=await ctx.db.prepare('SELECT * FROM report_automation_jobs WHERE request_id=?').bind(o.id).first();assert.equal(j.last_error,'automation_retry');assert.equal(j.calls,1);assert.ok(j.reserved_tokens>0);assert.ok(j.next_attempt_at>T0);
 await process(ctx,provider);assert.equal(provider.calls.length,1);assert.equal((await view(ctx,o)).automation.delayed,true);
 ctx.setNow(j.next_attempt_at);await process(ctx,createScriptedProvider(()=>mockAnswer(assessment)));assert.equal((await view(ctx,o)).request.status,'approved');assert.equal((await view(ctx,o)).automation.delayed,false);
});
test('unsupported source URLs, quotes and prices cannot reach delivery',()=>{
 assert.ok(checkGenerated(content,evidence));
 assert.throws(()=>checkGenerated({...content,claims:[{...content.claims[0],quote:'This fabricated sentence does not appear anywhere.'}]},evidence),/unsupported_claim_quote/);
 assert.throws(()=>checkGenerated({...content,alternatives:[{title:'Robot',provider:'Invented seller',source_urls:['https://invented.example.org/']}]},evidence),/unsupported_source_url/);
 assert.throws(()=>checkGenerated({...content,alternatives:[{title:'Robot',provider:'OEM',source_urls:[evidence[0].url],quote_amount:100}]},evidence),/price_basis_required/);
});
test('public research drops private fields; unsafe destinations are rejected',async()=>{
 assert.doesNotMatch(researchBrief({...assessment,company_name:'Private client',sector:'Private client',country:'Internal Office',task_tags:['private budget','harvesting']}),/Private client|Internal Office|private budget/);
 assert.deepEqual(sourceUrls({output:[{content:[{annotations:[{type:'url_citation',url:'https://127.0.0.1/'}]}]}]}),[]);
 await assert.rejects(fetchEvidence({url:'https://localhost/a'},{now:T0}),/unsafe_source/);
 await assert.rejects(fetchEvidence({url:'https://public.example.org/'},{now:T0,fetchImpl:async()=>Response.json({Answer:[{type:1,data:'10.0.0.1'}]})}),/unsafe_source_dns/);
});

test('historical analyst provenance remains unchanged; automatic releases identify the service',()=>{assert.equal(releaseRecords(content).find(r=>r.key==='decision').data.decided_by,'Why Humanoid? analyst');assert.equal(releaseRecords(content,'rel_synthetic',{automatic:true}).find(r=>r.key==='decision').data.decided_by,'Why Humanoid? automated diagnostic');});

test('all model output objects use strict schemas, including nullable procurement fields',()=>{const schema=releaseOutputSchema();const visit=s=>{if(s.properties){assert.equal(s.additionalProperties,false);assert.deepEqual(s.required,Object.keys(s.properties));Object.values(s.properties).forEach(visit);}if(s.items)visit(s.items);};visit(schema);visit(INTAKE_OUTPUT_SCHEMA);assert.deepEqual(schema.properties.alternatives.items.properties.purchase_url.type,['string','null']);assert.ok(!schema.properties.alternatives.items.properties.task_ref);});

 test('nullable structured-output action metadata uses native defaults without false validation errors',()=>{const c=structuredClone(content);c.actions=[{title:'Measure baseline',initial_status:null,due_on:null,depends_on_key:null}];c.milestones=[{title:'Review baseline',initial_status:null,due_on:null}];const checked=checkGenerated(c,evidence);assert.equal(checked.actions[0].initial_status,undefined);assert.equal(checked.actions[0].depends_on_key,undefined);assert.equal(releaseRecords(checked).find(r=>r.key==='act:0').status,'todo');});

test('robot procurement validation identifies the exact option and missing fields for automatic repair',()=>{const c=structuredClone(content);delete c.alternatives[1].purchase_url;assert.throws(()=>checkGenerated(c,evidence),error=>error.message==='robot_procurement_details_required'&&error.problems[0].field==='alternatives[1].purchase_url'&&error.problems[0].title==='Example research platform');});

test('a class-only research comparison needs no invented model or purchasing route',()=>{const c=structuredClone(content);c.alternatives.push({title:'Investigate mobile manipulation',approach:'mobile_manipulator',selection_scope:'class_only',proof_needed:'No named platform selected; define reach, environment and SDK needs before procurement.'});assert.ok(checkGenerated(c,evidence));c.alternatives.at(-1).provider='Invented OEM';c.alternatives.at(-1).source_urls=[evidence[0].url];assert.throws(()=>checkGenerated(c,evidence),/concept_must_not_claim_named_procurement/);});

test('a corrected execution resumes a failed job once without resetting paid work or deadline',async()=>{const ctx=await setup(),o=await start(ctx);await process(ctx,createScriptedProvider(()=>mockAnswer(assessment)));const order=await pay(ctx,o);await process(ctx,createScriptedProvider(()=>{throw Error('interrupted');}));const j=await ctx.db.prepare("SELECT * FROM report_automation_jobs WHERE kind='report' AND order_id=?").bind(order).first();await ctx.db.prepare("UPDATE report_automation_jobs SET calls=14,reserved_tokens=1000000,next_attempt_at=?,payload_json=? WHERE id=?").bind(T0+10000,JSON.stringify({version:'autonomous-diagnostic-1',execution_version:'old-execution'}),j.id).run();await process(ctx,createScriptedProvider(()=>{throw Error('still unavailable');}));const after=await ctx.db.prepare('SELECT * FROM report_automation_jobs WHERE id=?').bind(j.id).first();assert.equal(after.calls,15);assert.ok(after.reserved_tokens>1000000);assert.equal(JSON.parse(after.payload_json).execution_version,EXECUTION_VERSION);assert.equal((await ctx.db.prepare('SELECT due_at FROM report_orders WHERE id=?').bind(order).first()).due_at,T0+86400);await process(ctx,createScriptedProvider(()=>{throw Error('not due');}));assert.equal((await ctx.db.prepare('SELECT calls FROM report_automation_jobs WHERE id=?').bind(j.id).first()).calls,15);});

// The repair loop needs the precise failing record, especially when discovery URLs are not retrieved evidence.
test('unsupported catalogue URLs identify the provider field and exact rejected URL for automatic repair',()=>{const c=structuredClone(content);c.providers=[{name:'Discovery lead',role:'integration',confidence:'low',rationale:'Catalogue discovery lead only; country and capability unverified.',source_urls:['https://unretrieved.example.org/lead']}];assert.throws(()=>checkGenerated(c,evidence),error=>error.message==='unsupported_source_url'&&error.problems[0].field==='providers[0].source_urls'&&error.problems[0].unsupported_urls[0]==='https://unretrieved.example.org/lead');});


test('draft decoding allows only retrieved routes and evidence identifiers',()=>{
 const schema=releaseOutputSchema({evidence});
 for(const name of ['alternatives','providers'])assert.deepEqual(schema.properties[name].items.properties.source_urls.items.enum,evidence.map(s=>s.url));
 assert.deepEqual(schema.properties.alternatives.items.properties.purchase_url.enum,[...evidence.map(s=>s.url),null]);
 assert.deepEqual(schema.properties.sources.items.properties.id.enum,['S1','S2']);
 assert.deepEqual(schema.properties.claims.items.properties.source_id.enum,['S1','S2']);
 assert.equal(releaseOutputSchema().properties.alternatives.items.properties.purchase_url.enum,undefined);
});
test('quote repair identifies the exact offending claim and cumulative source budget',()=>{
 const c=structuredClone(content);c.claims=Array.from({length:4},()=>({...c.claims[0]}));
 assert.throws(()=>checkGenerated(c,evidence),e=>e.message==='source_quote_limit'&&e.problems[0].field==='claims[3].quote'&&e.problems[0].source_id==='S1'&&e.problems[0].total_quoted_words===32&&e.problems[0].max_total_words===25);
 c.claims=[{...content.claims[0],quote:'The Example robot is a research platform.'}];
 assert.throws(()=>checkGenerated(c,evidence),e=>e.message==='unsupported_claim_quote'&&e.problems[0].field==='claims[0].quote'&&e.problems[0].rejected_quote===c.claims[0].quote);
});
test('the same paid job receives actionable quote repair feedback and then delivers without budget reset',async()=>{
 const ctx=await setup(),o=await start(ctx);await process(ctx,createScriptedProvider(()=>mockAnswer(assessment)));const order=await pay(ctx,o);
 const research={...mockAnswer('Research'),output:[{type:'message',content:[{type:'output_text',text:'Research',annotations:evidence.map(s=>({type:'url_citation',url:s.url,title:s.title}))}]}]};
 const bad=structuredClone(content);bad.claims[0].quote='The Example robot is a research platform.';
 const provider=createScriptedProvider((input,call)=>{
  if(call===1)return research;if(call===2)return mockAnswer(bad);
  if(call===3){const brief=JSON.parse(input.input);assert.equal(brief.claims[0].index,0);assert.equal(brief.claims[0].statement,bad.claims[0].statement);assert.equal(brief.errors[0].field,'claims[0].quote');assert.deepEqual(input.text.format.schema.required,['claim_0']);assert.equal(input.max_output_tokens,2500);return mockAnswer({claim_0:content.claims[0].quote});}
  return mockAnswer({pass:true,problems:[]});
 });
 const fetchResearch=async(url)=>url.startsWith('https://cloudflare-dns.com/')?Response.json({Answer:[{type:1,data:'93.184.216.34'}]}):new Response(body,{headers:{'content-type':'text/html'}});
 for(let i=0;i<7;i++){await process(ctx,provider,{fetchResearch});ctx.setNow(ctx.now()+60);}
 assert.equal((await ctx.db.prepare('SELECT status FROM report_orders WHERE id=?').bind(order).first()).status,'delivered');
 const j=await ctx.db.prepare("SELECT calls FROM report_automation_jobs WHERE kind='report' AND order_id=?").bind(order).first();assert.equal(j.calls,4);
 const issued=JSON.parse((await ctx.db.prepare('SELECT content_json FROM planner_releases WHERE order_id=?').bind(order).first()).content_json);assert.deepEqual(issued.actions,checkGenerated(content,evidence).actions);assert.equal(issued.summary,content.summary);
 assert.equal(issued.task_replay,undefined,'An autonomous release never carries a scene');assert.deepEqual(issued.task_replay_absence,AUTOMATED_ABSENCE,'It states the justified absence with the pending measurements (review R1)');
 assert.equal((await ctx.db.prepare('SELECT COUNT(*) AS n FROM report_orders').first()).n,1);
});


test('provider repair points to the exact record and keeps catalogue-only leads out of sourced records',()=>{
 const c=structuredClone(content);c.providers=[{name:'Catalogue lead',role:'integration',confidence:'low',rationale:'Discovery only',source_urls:[]}];
 assert.throws(()=>checkGenerated(c,evidence),e=>e.message==='provider_source_required'&&e.problems[0].field==='providers[0].source_urls'&&e.problems[0].title==='Catalogue lead'&&e.problems[0].repair.includes('catalogue-only'));
});
test('exhausted repair limits never call the provider or reset the paid job',async()=>{
 const ctx=await setup(),o=await start(ctx);await process(ctx,createScriptedProvider(()=>mockAnswer(assessment)));const order=await pay(ctx,o);
 await process(ctx,createScriptedProvider(()=>{throw Error('Initial upstream outage');}));
 const provider=createScriptedProvider(()=>{throw Error('Must never run after the cap');});
 const j=await ctx.db.prepare("SELECT id FROM report_automation_jobs WHERE kind='report' AND order_id=?").bind(order).first();
 await ctx.db.prepare('UPDATE report_automation_jobs SET calls=?,next_attempt_at=? WHERE id=?').bind(ctx.config.reportAutomation.maxCalls,ctx.now(),j.id).run();
 await process(ctx,provider);let row=await ctx.db.prepare('SELECT * FROM report_automation_jobs WHERE id=?').bind(j.id).first();assert.equal(row.last_error,'automation_budget_exhausted');assert.equal(row.calls,ctx.config.reportAutomation.maxCalls);assert.equal(provider.calls.length,0);
 ctx.setNow(row.next_attempt_at);await ctx.db.prepare('UPDATE report_automation_jobs SET calls=0,reserved_tokens=? WHERE id=?').bind(ctx.config.reportAutomation.maxReservedTokens,j.id).run();
 await process(ctx,provider);row=await ctx.db.prepare('SELECT * FROM report_automation_jobs WHERE id=?').bind(j.id).first();assert.equal(row.last_error,'automation_budget_exhausted');assert.equal(row.reserved_tokens,ctx.config.reportAutomation.maxReservedTokens);assert.equal(provider.calls.length,0);
 const paid=await ctx.db.prepare('SELECT status,paid_at,due_at FROM report_orders WHERE id=?').bind(order).first();assert.equal(paid.status,'awaiting_report');assert.equal(paid.due_at,T0+86400);assert.ok(paid.paid_at);
});

test('quote-budget repair handles every claim for the offending source and preserves the report',async()=>{
 const ctx=await setup(),o=await start(ctx);await process(ctx,createScriptedProvider(()=>mockAnswer(assessment)));const order=await pay(ctx,o);
 const research={...mockAnswer('Research'),output:[{type:'message',content:[{type:'output_text',text:'Research',annotations:evidence.map(s=>({type:'url_citation',url:s.url,title:s.title}))}]}]};
 const bad=structuredClone(content);bad.claims=Array.from({length:4},()=>({...content.claims[0]}));
 const provider=createScriptedProvider((input,call)=>{
  if(call===1)return research;if(call===2)return mockAnswer(bad);
  if(call===3){const brief=JSON.parse(input.input);assert.deepEqual(brief.claims.map(c=>c.index),[0,1,2,3]);assert.equal(brief.sources.length,1);assert.equal(brief.sources[0].source_id,'S1');assert.equal(brief.errors[0].total_quoted_words,32);return mockAnswer(Object.fromEntries(brief.claims.map(c=>['claim_'+c.index,'The Example robot is a programmable'])));}
  return mockAnswer({pass:true,problems:[]});
 });
 const fetchResearch=async(url)=>url.startsWith('https://cloudflare-dns.com/')?Response.json({Answer:[{type:1,data:'93.184.216.34'}]}):new Response(body,{headers:{'content-type':'text/html'}});
 for(let i=0;i<7;i++){await process(ctx,provider,{fetchResearch});ctx.setNow(ctx.now()+60);}
 const issued=JSON.parse((await ctx.db.prepare('SELECT content_json FROM planner_releases WHERE order_id=?').bind(order).first()).content_json);assert.equal(issued.claims.length,4);assert.ok(issued.claims.every(c=>c.statement===content.claims[0].statement&&c.source_id==='S1'));assert.equal(issued.summary,content.summary);assert.deepEqual(issued.actions,checkGenerated(content,evidence).actions);assert.equal(provider.calls.length,4);
});

// Review R2 (24 Dec 2026): jobs verified before the justified-absence rule. They are never re-fingerprinted to slip past
// verification: a job in deliver returns once, in a controlled way, to verify, keeping its budget, reservations, deadline
// and evidence, and delivers exactly once.
import {sha256Hex} from '../src/crypto.js';
const R2_RESEARCH={...mockAnswer('Research'),output:[{type:'message',content:[{type:'output_text',text:'Research',annotations:evidence.map(s=>({type:'url_citation',url:s.url,title:s.title}))}]}]};
const r2Fetch=async(url)=>url.startsWith('https://cloudflare-dns.com/')?Response.json({Answer:[{type:1,data:'93.184.216.34'}]}):new Response(body,{headers:{'content-type':'text/html'}});
async function r2Job(ctx,order){return ctx.db.prepare("SELECT * FROM report_automation_jobs WHERE kind='report' AND order_id=?").bind(order).first();}
async function r2Until(ctx,order,provider,stage,steps=12){for(let i=0;i<steps;i++){const j=await r2Job(ctx,order);if(j?.stage===stage)return j;await process(ctx,provider,{fetchResearch:r2Fetch});ctx.setNow(ctx.now()+60);}return r2Job(ctx,order);}
async function r2Legacy(ctx,order,stage){
 const j=await r2Job(ctx,order),p=JSON.parse(j.payload_json);
 const {task_replay_absence,...legacy}=p.content;p.content=legacy;
 if(stage==='deliver')p.verified_sha256=await sha256Hex(JSON.stringify(legacy));else delete p.verified_sha256;
 await ctx.db.prepare('UPDATE report_automation_jobs SET stage=?,payload_json=?,next_attempt_at=0,last_error=NULL WHERE id=?').bind(stage,JSON.stringify(p),j.id).run();
 return {job:await r2Job(ctx,order),legacySha:p.verified_sha256};
}
const r2Counts=async(ctx,order)=>({releases:(await ctx.db.prepare('SELECT COUNT(*) AS n FROM planner_releases WHERE order_id=?').bind(order).first()).n,outbox:(await ctx.db.prepare('SELECT COUNT(*) AS n FROM notification_outbox').first()).n,orders:(await ctx.db.prepare('SELECT COUNT(*) AS n FROM report_orders').first()).n});

test('R2: a legacy job in deliver returns once to verify, survives two retries and delivers exactly once with the absence',async()=>{
 const ctx=await setup(),o=await start(ctx);await process(ctx,createScriptedProvider(()=>mockAnswer(assessment)));const order=await pay(ctx,o);
 let verdicts=0,fail=0;
 const provider=createScriptedProvider((input,call)=>{if(call===1)return R2_RESEARCH;if(call===2)return mockAnswer(content);verdicts++;if(fail>0){fail--;throw Object.assign(new Error('upstream'),{kind:'server'});}return mockAnswer({pass:true,problems:[]});});
 assert.equal((await r2Until(ctx,order,provider,'deliver')).stage,'deliver');
 const {job:before,legacySha}=await r2Legacy(ctx,order,'deliver');
 const due=(await ctx.db.prepare('SELECT due_at FROM report_orders WHERE id=?').bind(order).first()).due_at;
 const verdictsBefore=verdicts;
 await process(ctx,provider,{fetchResearch:r2Fetch});
 let j=await r2Job(ctx,order),p=JSON.parse(j.payload_json);
 assert.equal(j.stage,'verify');assert.equal(j.last_error,null,'controlled transition, not verified_content_changed or automation_retry');
 assert.equal(j.calls,before.calls);assert.equal(j.reserved_tokens,before.reserved_tokens);assert.equal(verdicts,verdictsBefore,'no model call to move back');
 assert.equal(p.verified_sha256,undefined,'the fingerprint is not recomputed to skip verification');
 assert.equal(p.replay_reverification.previous_verified_sha256,legacySha);assert.deepEqual(p.content.task_replay_absence,AUTOMATED_ABSENCE);
 assert.deepEqual(p.evidence??null,JSON.parse(before.payload_json).evidence??null);
 assert.equal((await r2Counts(ctx,order)).releases,0);
 fail=2;
 for(let i=0;i<8&&(await r2Job(ctx,order)).stage!=='done';i++){await process(ctx,provider,{fetchResearch:r2Fetch});ctx.setNow(ctx.now()+3600);}
 j=await r2Job(ctx,order);p=JSON.parse(j.payload_json);
 assert.equal(j.stage,'done');assert.equal(verdicts,verdictsBefore+3,'two failed verifications, then one pass');
 assert.equal(j.calls,before.calls+3,'the budget continues and is never reset');
 assert.equal(p.verified_sha256,await sha256Hex(JSON.stringify(p.content)),'fingerprint from the new verification');
 const row=await ctx.db.prepare('SELECT status,due_at FROM report_orders WHERE id=?').bind(order).first();assert.equal(row.status,'delivered');assert.equal(row.due_at,due);
 const issued=JSON.parse((await ctx.db.prepare('SELECT content_json FROM planner_releases WHERE order_id=?').bind(order).first()).content_json);
 assert.deepEqual(issued.task_replay_absence,AUTOMATED_ABSENCE);assert.equal(issued.summary,content.summary);
 const once=await r2Counts(ctx,order);assert.equal(once.releases,1);assert.equal(once.orders,1);
 for(let i=0;i<2;i++){await process(ctx,provider,{fetchResearch:r2Fetch});ctx.setNow(ctx.now()+3600);}
 assert.deepEqual(await r2Counts(ctx,order),once,'no duplicate release, order or notification');
});

test('R2: a legacy job in deliver whose release is already issued finishes without re-verification or a second delivery',async()=>{
 const ctx=await setup(),o=await start(ctx);await process(ctx,createScriptedProvider(()=>mockAnswer(assessment)));const order=await pay(ctx,o);
 let verdicts=0;const provider=createScriptedProvider((input,call)=>{if(call===1)return R2_RESEARCH;if(call===2)return mockAnswer(content);verdicts++;return mockAnswer({pass:true,problems:[]});});
 assert.equal((await r2Until(ctx,order,provider,'done')).stage,'done');
 const once=await r2Counts(ctx,order),v=verdicts;
 const {job:before}=await r2Legacy(ctx,order,'deliver');
 await process(ctx,provider,{fetchResearch:r2Fetch});
 const j=await r2Job(ctx,order);assert.equal(j.stage,'done');assert.equal(j.last_error,null);assert.equal(j.calls,before.calls);assert.equal(verdicts,v);
 assert.deepEqual(await r2Counts(ctx,order),once);
});

test('R2: legacy and new jobs in verify both deliver once with the absence',async()=>{
 for(const legacy of [true,false]){
  const ctx=await setup(),o=await start(ctx,`r2-verify-${legacy}@example.com`);await process(ctx,createScriptedProvider(()=>mockAnswer(assessment)));const order=await pay(ctx,o);
  const provider=createScriptedProvider((input,call)=>call===1?R2_RESEARCH:call===2?mockAnswer(content):mockAnswer({pass:true,problems:[]}));
  assert.equal((await r2Until(ctx,order,provider,'verify')).stage,'verify');
  if(legacy)await r2Legacy(ctx,order,'verify');
  const j=await r2Until(ctx,order,provider,'done');
  assert.equal(j.stage,'done',legacy?'legacy':'new');assert.equal(j.last_error,null);
  const issued=JSON.parse((await ctx.db.prepare('SELECT content_json FROM planner_releases WHERE order_id=?').bind(order).first()).content_json);
  assert.deepEqual(issued.task_replay_absence,AUTOMATED_ABSENCE);assert.equal((await r2Counts(ctx,order)).releases,1);
 }
});

// Review R3: the migration accepts only exactly-verified content, once. Each discrepancy stops delivery with its own error
// and leaves the stored payload untouched; nothing is re-fingerprinted.
const R3_CASES={
  replay_migration_unverified:(p)=>{delete p.verified_sha256;},
  replay_migration_fingerprint_mismatch:(p)=>{p.content.summary='Changed after verification.';},
  replay_migration_repeated:(p)=>{p.replay_reverification={previous_verified_sha256:p.verified_sha256,returned_at:1};},
};
const R3_TITLES={replay_migration_unverified:'no previous fingerprint',replay_migration_fingerprint_mismatch:'content changed against its fingerprint',replay_migration_repeated:'a second migration after the absence was lost'};
for(const [code,tamper] of Object.entries(R3_CASES))test(`R3: ${R3_TITLES[code]} stops delivery with ${code} and keeps the trace`,async()=>{
  const ctx=await setup(),o=await start(ctx,`r3-${code}@example.com`);await process(ctx,createScriptedProvider(()=>mockAnswer(assessment)));const order=await pay(ctx,o);
  let verdicts=0;const provider=createScriptedProvider((input,call)=>{if(call===1)return R2_RESEARCH;if(call===2)return mockAnswer(content);verdicts++;return mockAnswer({pass:true,problems:[]});});
  assert.equal((await r2Until(ctx,order,provider,'deliver')).stage,'deliver');
  await r2Legacy(ctx,order,'deliver');
  const j0=await r2Job(ctx,order),p=JSON.parse(j0.payload_json);tamper(p);
  await ctx.db.prepare('UPDATE report_automation_jobs SET payload_json=? WHERE id=?').bind(JSON.stringify(p),j0.id).run();
  const stored=JSON.stringify(p),v=verdicts;
  for(let i=0;i<2;i++){await process(ctx,provider,{fetchResearch:r2Fetch});ctx.setNow(ctx.now()+86400);}
  const j=await r2Job(ctx,order);
  assert.equal(j.stage,'deliver',code);assert.equal(j.last_error,code);
  assert.equal(j.payload_json,stored,`${code}: payload and trace untouched, no recalculated fingerprint`);
  assert.equal(j.calls,j0.calls);assert.equal(j.reserved_tokens,j0.reserved_tokens);assert.equal(verdicts,v,'no verification ran');
  assert.equal((await r2Counts(ctx,order)).releases,0,'nothing delivered');
  assert.notEqual((await ctx.db.prepare('SELECT status FROM report_orders WHERE id=?').bind(order).first()).status,'delivered');
});
