import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { setup, signIn, sendWebhook, subscriptionEvent, operatorSignIn } from './helpers.js';
import { FIXTURES, ownerWithCase, getCase } from './planner-fixtures.js';
import { INTAKE_SCHEMA,runIntakeSchema } from '../src/planner/intake/schema.js';
import { readFileSync } from 'node:fs';
const base=(id,suffix)=>`/v1/planner/cases/${id}/intake/${suffix}`;
const parse=r=>JSON.parse(r.content[0].text);
const sha=b=>createHash('sha256').update(b).digest('hex');
async function fixture(scopes={write:true,media:true,request:true},options={}){
 const ctx=await setup({plannerIntakeEnabled:true,...options});
 const o=await ownerWithCase(ctx,'integrator@example.com',FIXTURES.healthcare);
 await sendWebhook(ctx,subscriptionEvent({accountId:o.accountId}));
 const k=await (await ctx.call('POST','/v1/api-keys',{token:o.session,body:{label:'External planning agent'}})).json();
 const keyId=(await (await ctx.call('GET','/v1/api-keys',{token:o.session})).json()).keys[0].id;
 const grant=await ctx.call('POST',`/v1/planner/cases/${o.caseId}/grants`,{token:o.session,body:{key_id:keyId,...scopes}});
 assert.equal(grant.status,201,await grant.clone().text());
 o.revision=(await getCase(ctx,o)).body.case.revision;
 const client=new Client({name:'external-project-agent',version:'1.0.0'});
 await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'),{fetch:async(url,init={})=>ctx.call(init.method??'GET',new URL(url).pathname,{body:init.body,headers:{...Object.fromEntries(new Headers(init.headers).entries()),authorization:`Bearer ${k.api_key}`}})}));
 return {ctx,o,key:k.api_key,keyId,grant:(await grant.json()).grants[0],client};
}
async function tool(f,name,args){const r=await f.client.callTool({name,arguments:{case_id:f.o.caseId,...args}});assert.equal(Boolean(r.isError),false,JSON.stringify(parse(r)));return parse(r);}

test('external MCP agent fills a client project, uploads photo and video and requests its report without a payment',async()=>{
 const f=await fixture(); const {ctx,o}=f;
 const other=await ownerWithCase(ctx,'integrator@example.com',FIXTURES.noRobots);
 const schema=await tool(f,'get_deployment_plan_schema',{});
 assert.ok(schema.context_fields.some(x=>x.id==='planning_organisation'));
 assert.equal(schema.context_fields.some(x=>x.id==='uploaded_media_manifest'),false,'derived attachment manifest is not a writable context field');
 const body={revision:o.revision,operation_id:'intake_batch_0001',source_note:'User-authorised fictional project conversation',context:{planning_role:'integrator',planning_organisation:'Example Integration Ltd',project_lead:'Delivery team',company_name:'Fictional Clinic Client'},items:[{client_id:'taskA',kind:'task',data:{title:'Inspect equipment labels',process:'Read equipment labels at a fixed station.',volume:120,volume_unit:'labels per shift'}},{kind:'requirement',data:{title:'No missed labels',level:'mandatory',task_ref:'@taskA',source:'Fictional client brief'}}]};
 const saved=await tool(f,'edit_deployment_plan',{changes_json:JSON.stringify(body)});
 assert.equal(saved.revision,o.revision+1);
 assert.equal((await tool(f,'edit_deployment_plan',{changes_json:JSON.stringify(body)})).replayed,true);
 let v=(await getCase(ctx,o)).body;assert.equal(v.case.context.company_name,'Fictional Clinic Client');
 assert.equal(v.items.filter(i=>i.kind==='task'&&i.data.title==='Inspect equipment labels').length,1);
 assert.equal((await getCase(ctx,o,other.caseId)).body.case.context.company_name,FIXTURES.noRobots.context.company_name);
 const taskId=saved.items[0].id;
 for(const [name,mime,bytes] of [
   ['station.png','image/png',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aTioAAAAASUVORK5CYII=','base64')],
   ['synthetic.webm','video/webm',Buffer.concat([Buffer.from([26,69,223,163]),Buffer.alloc(40000,42)])],
 ]){
  const media=await tool(f,'begin_deployment_media',{operation_id:'media_'+name.replace('.','_'),filename:name,mime,bytes:bytes.length,sha256:sha(bytes),task_ref:taskId,source_note:'Synthetic media for software tests, not evidence of robot performance.'});
  for(let offset=0,seq=0;offset<bytes.length;offset+=media.chunk_bytes,seq++){
   const args={media_id:media.media_id,seq,data_base64:bytes.subarray(offset,offset+media.chunk_bytes).toString('base64')};
   await tool(f,'upload_deployment_media_chunk',args);await tool(f,'upload_deployment_media_chunk',args);
  }
  v=(await getCase(ctx,o)).body;
  await tool(f,'complete_deployment_media',{media_id:media.media_id,revision:v.case.revision});
  const read=await ctx.call('GET',base(o.caseId,'media/'+media.media_id),{token:o.session});
  assert.equal(read.status,200);assert.equal(sha(Buffer.from(await read.arrayBuffer())),sha(bytes));
  assert.equal((await ctx.call('GET',base(other.caseId,'media/'+media.media_id),{token:o.session})).status,404);
 }
 const ready=await tool(f,'prepare_deployment_report',{});assert.deepEqual(ready.problems,[]);
 assert.match(ready.derived.uploaded_media_manifest,/station.png/);assert.match(ready.derived.uploaded_media_manifest,/synthetic.webm/);
 const before=(await getCase(ctx,o)).body;
 const result=await tool(f,'request_deployment_report',{revision:before.case.revision,acknowledgement:true});
 assert.equal(result.submitted,true);
 const repeated=await tool(f,'request_deployment_report',{revision:before.case.revision,acknowledgement:true});assert.equal(repeated.already,true);
 const request=await ctx.db.prepare('SELECT * FROM report_requests WHERE case_id=?').bind(o.caseId).first();
 assert.equal(request.status,'submitted');
 const op=(await operatorSignIn(ctx)).session;
 for(const m of before.media){
  assert.equal((await ctx.call('GET',`/v1/ops/planner/requests/${request.id}/media/${m.id}`,{token:op})).status,200,'reviewer may read the submitted originals');
  assert.equal((await ctx.call('GET',`/v1/ops/planner/requests/${request.id}/media/${m.id}`,{token:o.session})).status,403,'reviewer route never opens to normal accounts');
 }
 const frozen=await ctx.db.prepare('SELECT * FROM report_request_revisions WHERE request_id=? AND revision=?').bind(request.id,request.revision).first();
 assert.ok(Object.values(frozen).some(x=>typeof x==='string'&&x.includes('station.png')&&x.includes('synthetic.webm')),'request snapshot includes the attachment manifest');
 assert.equal((await ctx.db.prepare('SELECT COUNT(*) AS n FROM report_orders').first()).n,0,'requesting never creates a purchase');
 const denied=await f.client.callTool({name:'edit_deployment_plan',arguments:{case_id:other.caseId,changes_json:JSON.stringify({...body,operation_id:'another_op_01'})}});assert.equal(denied.isError,true);
 await f.client.close();
});

test('read grants remain read only; permission and credential revocation apply to the next HTTP/MCP call',async()=>{
 const f=await fixture({});const names=(await f.client.listTools()).tools.map(x=>x.name);
 assert.equal(names.includes('edit_deployment_plan'),false);
 assert.equal((await f.ctx.call('POST',base(f.o.caseId,'draft'),{token:f.key,body:{}})).status,403);
 await f.ctx.call('POST',`/v1/planner/cases/${f.o.caseId}/grants`,{token:f.o.session,body:{key_id:f.keyId,write:true}});
 const rev=(await getCase(f.ctx,f.o)).body.case.revision;
 const body={revision:rev,operation_id:'revocation_op_01',source_note:'Fictional brief',context:{activity:'Fictional updated activity'}};
 assert.equal((await f.ctx.call('POST',base(f.o.caseId,'draft'),{token:f.key,body})).status,200);
 await f.ctx.call('POST',`/v1/planner/cases/${f.o.caseId}/grants/${f.grant.id}/revoke`,{token:f.o.session,body:{}});
 assert.equal((await f.ctx.call('POST',base(f.o.caseId,'draft'),{token:f.key,body})).status,403);
 await f.client.close();
});

test('bad batches and stale writes are atomic; retry keys cannot be reused with changed values',async()=>{
 const {ctx,o,key,client}=await fixture();
 const before=(await getCase(ctx,o)).body;
 const invalid={revision:before.case.revision,operation_id:'atomic_op_0001',source_note:'Fictional brief',context:{activity:'Should not be saved'},items:[{kind:'task',data:{title:'Valid'}},{kind:'requirement',data:{title:'Missing mandatory level'}}]};
 assert.equal((await ctx.call('POST',base(o.caseId,'draft'),{token:key,body:invalid})).status,422);
 assert.equal((await getCase(ctx,o)).body.case.revision,before.case.revision);
 assert.equal((await getCase(ctx,o)).body.case.context.activity,before.case.context.activity);
 const b={revision:before.case.revision,operation_id:'atomic_op_0001',source_note:'Fictional brief',context:{activity:'Changed once'}};
 assert.equal((await ctx.call('POST',base(o.caseId,'draft'),{token:key,body:b})).status,200);
 assert.equal((await ctx.call('POST',base(o.caseId,'draft'),{token:key,body:{...b,context:{activity:'Different'}}})).status,409);
 assert.equal((await ctx.call('POST',base(o.caseId,'draft'),{token:key,body:{...b,operation_id:'new_stale_op_01'}})).status,409);
 await client.close();
});

test('uploads reject wrong content, lengths, missing chunks, unknown task and changed retry bytes',async()=>{
 const f=await fixture(),{ctx,o,key}=f;
 const req=(s,b)=>ctx.call('POST',base(o.caseId,'media/'+s),{token:key,body:b});
 const bytes=Buffer.from('not a photo');
 const b={operation_id:'bad_media_0001',filename:'wrong.png',mime:'image/png',bytes:bytes.length,sha256:sha(bytes),task_ref:o.tasks[0].id,source_note:'Invalid synthetic media'};
 assert.equal((await req('begin',{...b,bytes:999999999})).status,422);
 const m=await (await req('begin',b)).json();
 assert.equal((await req('complete',{media_id:m.media_id,revision:o.revision})).status,409);
 assert.equal((await req('chunk',{media_id:m.media_id,seq:0,data_base64:'eA=='})).status,422);
 assert.equal((await req('chunk',{media_id:m.media_id,seq:0,data_base64:bytes.toString('base64')})).status,200);
 assert.equal((await req('chunk',{media_id:m.media_id,seq:0,data_base64:Buffer.alloc(bytes.length).toString('base64')})).status,409);
 assert.equal((await req('complete',{media_id:m.media_id,revision:o.revision})).status,422);
 assert.deepEqual((await getCase(ctx,o)).body.media,[]);
 assert.equal((await req('begin',{...b,operation_id:'bad_media_0002',task_ref:'itm_missing'})).status,422);
 await f.client.close();
});

test('additive schema is the migration, dry runs do not write and a second application is safe',async()=>{
 const ctx=await setup();
 assert.equal(readFileSync(new URL('../migrations/0015_planner_agent_intake.sql',import.meta.url),'utf8'),INTAKE_SCHEMA.map(x=>x.sql+';').join('\n'));
 const r=await runIntakeSchema(ctx.db,{dryRun:true,now:ctx.now()});assert.ok(r.objects.every(x=>x.status==='existed'));
 const a=await runIntakeSchema(ctx.db,{now:ctx.now()});assert.ok(a.objects.every(x=>x.status==='existed'));
});


test('feature off, expired access and separate media/request scopes never inherit draft rights',async()=>{
 const f=await fixture({write:true});
 const tools=(await f.client.listTools()).tools.map(t=>t.name);
 assert.equal(tools.includes('begin_deployment_media'),false);assert.equal(tools.includes('request_deployment_report'),false);
 assert.equal((await f.ctx.call('POST',base(f.o.caseId,'media/begin'),{token:f.key,body:{}})).status,403);
 assert.equal((await f.ctx.call('POST',base(f.o.caseId,'request-report'),{token:f.key,body:{acknowledgement:true}})).status,403);
 f.ctx.config.plannerIntakeEnabled=false;
 assert.equal((await f.ctx.call('POST',base(f.o.caseId,'draft'),{token:f.key,body:{}})).status,503);
 f.ctx.config.plannerIntakeEnabled=true;
 await f.ctx.db.prepare('DELETE FROM entitlements WHERE account_id=?').bind(f.o.accountId).run();
 assert.equal((await f.ctx.call('POST',base(f.o.caseId,'draft'),{token:f.key,body:{}})).status,403);
 await f.client.close();
});


test('private originals and existing visual evidence coexist and freeze into the same report request',async()=>{
 const f=await fixture({write:true,media:true,request:true},{plannerVisionEnabled:true});
 const {ctx,o}=f;
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aTioAAAAASUVORK5CYII=','base64');
 const v=(await getCase(ctx,o)).body;
 const source=await ctx.call('POST',`/v1/planner/cases/${o.caseId}/vision/records`,{token:o.session,body:{revision:v.case.revision,kind:'media',data:{title:'Synthetic station',filename:'station.png',sha256:sha(bytes),mime:'image/png',bytes:bytes.length,duration_s:0,task_ref:o.tasks[0].id,source_context:'Synthetic source for software verification',sampling:'Single generated image, no performance claim'}}});
 assert.equal(source.status,200,await source.clone().text());
 const m=await tool(f,'begin_deployment_media',{operation_id:'combined_image_001',filename:'station.png',mime:'image/png',bytes:bytes.length,sha256:sha(bytes),task_ref:o.tasks[0].id,source_note:'Same synthetic original as the visual evidence record'});
 await tool(f,'upload_deployment_media_chunk',{media_id:m.media_id,seq:0,data_base64:bytes.toString('base64')});
 await tool(f,'complete_deployment_media',{media_id:m.media_id,revision:(await getCase(ctx,o)).body.case.revision});
 const ready=await tool(f,'prepare_deployment_report',{});
 assert.ok(ready.operation_evidence.some(x=>x.kind==='media'&&x.data.sha256===sha(bytes)));
 assert.match(ready.derived.uploaded_media_manifest,new RegExp(sha(bytes)));
 const result=await tool(f,'request_deployment_report',{revision:ready.case_revision,acknowledgement:true});assert.equal(result.submitted,true);
 const frozen=await ctx.db.prepare('SELECT * FROM planner_vision_scopes WHERE case_id=?').bind(o.caseId).first();
 assert.ok(frozen.evidence_json.includes(sha(bytes)));
 const req=await ctx.db.prepare('SELECT submitted_json FROM report_requests WHERE case_id=?').bind(o.caseId).first();assert.ok(req.submitted_json.includes(m.media_id));
 await f.client.close();
});

test('attachment names cannot forge a future file into the frozen reviewer scope',async()=>{
 const f=await fixture();const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aTioAAAAASUVORK5CYII=','base64');
 const metadata={mime:'image/png',bytes:bytes.length,sha256:sha(bytes),task_ref:f.o.tasks[0].id,source_note:'Synthetic file-scope boundary test'};
 const future=await tool(f,'begin_deployment_media',{...metadata,filename:'later.png',operation_id:'scope_future_0001'});
 const current=await tool(f,'begin_deployment_media',{...metadata,filename:'current.png\n'+future.media_id+' |',operation_id:'scope_current_0001'});
 await tool(f,'upload_deployment_media_chunk',{media_id:current.media_id,seq:0,data_base64:bytes.toString('base64')});
 let revision=(await getCase(f.ctx,f.o)).body.case.revision;await tool(f,'complete_deployment_media',{media_id:current.media_id,revision});
 const ready=await tool(f,'prepare_deployment_report',{});assert.equal(ready.derived.uploaded_media_manifest.split('\n').some(line=>line.startsWith(future.media_id+' |')),false);
 revision=(await getCase(f.ctx,f.o)).body.case.revision;await tool(f,'request_deployment_report',{revision,acknowledgement:true});
 await tool(f,'upload_deployment_media_chunk',{media_id:future.media_id,seq:0,data_base64:bytes.toString('base64')});
 revision=(await getCase(f.ctx,f.o)).body.case.revision;await tool(f,'complete_deployment_media',{media_id:future.media_id,revision});
 const request=await f.ctx.db.prepare('SELECT id FROM report_requests WHERE case_id=?').bind(f.o.caseId).first(),op=(await operatorSignIn(f.ctx)).session;
 assert.equal((await f.ctx.call('GET',`/v1/ops/planner/requests/${request.id}/media/${current.media_id}`,{token:op})).status,200);
 assert.equal((await f.ctx.call('GET',`/v1/ops/planner/requests/${request.id}/media/${future.media_id}`,{token:op})).status,404,'same bytes and a forged display label never expand the submitted scope');
 await f.client.close();
});
