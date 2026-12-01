import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeEngine, ContractError } from '../src/evidence/engine.js';
import { setup, signIn, sendWebhook, subscriptionEvent } from './helpers.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const read = (file) => JSON.parse(readFileSync(new URL('./fixtures/evidence/'+file,import.meta.url)));
const snapshot = read('snapshot.json'), cases = read('regression.json');
async function seeded() {
  const ctx = await setup();
  await ctx.db.prepare("DELETE FROM premium_rows WHERE dataset IN ('deployments','humanoids')").run();
  for (const [dataset,rows] of [['deployments',snapshot.evidence],['humanoids',snapshot.catalogue]]) for (const [i,row] of rows.entries()) {
    const data = dataset === 'deployments' ? row : {Lab:row.manufacturer,Robot:row.robot_label,'Model checked':row.model_checked,'Payload/carry (kg)':row.payload_carry_text,'Power (hours)':row.battery_hours_text,'Price / availability':row.availability_text,'Autonomy / supervision':row.autonomy_text,'Sources / checked':row.sources_checked};
    const id = dataset === 'deployments' ? row.record_id : String(row.catalogue_id);
    await ctx.db.prepare(`INSERT INTO premium_rows (dataset,row_id,position,sheet_row,visibility,data,preview_data,snapshot_id) VALUES (?,?,?,2,'customer',?,?,?)`).bind(dataset,id,i,JSON.stringify({...data,secret_canary:'NEVER_EXPOSE_PRIVATE'}),JSON.stringify(data),'evidence-fixture').run();
  }
  return ctx;
}
function check(result,c) { assert.equal(result.status,c.status,c.id); assert.deepEqual(result.rows,c.rows,c.id); assert.deepEqual(result.reason_codes,c.reason_codes,c.id); assert.equal(result.trace.snapshot_sha256.length,64); assert.ok(!JSON.stringify(result).includes('NEVER_EXPOSE_PRIVATE')); }
test('original twelve questions: exact rows and typed evidence gaps',async () => { const engine=await makeEngine(snapshot); for(const c of cases) check(engine.execute(c.request),c); });
test('same twelve questions through real HTTP and MCP transport',async () => {
  const ctx=await seeded();
  const client=new Client({name:'evidence-regression',version:'1'});
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'),{fetch:async(url,init={}) => ctx.call(init.method??'GET',new URL(url).pathname,{body:init.body,headers:Object.fromEntries(new Headers(init.headers))})}));
  for(const c of cases) {
    const api=await ctx.call('POST','/v1/evidence/query',{body:c.request}); assert.equal(api.status,200); const answer=await api.json(); check(answer,c);
    const mcp=JSON.parse((await client.callTool({name:'query_evidence',arguments:{request:c.request}})).content[0].text); check(mcp,c); assert.deepEqual(mcp,answer);
  }
  await client.close();
});
test('unknown fields, SQL and invalid requirements fail closed; source fields cannot add new operations',async()=>{
  const e=await makeEngine(snapshot);
  for(const r of [{operation:'sql',sql:'DELETE FROM premium_rows'},{operation:'aggregate',metrics:['cases'],filters:{organization_country:{sql:'1=1'}}},{operation:'aggregate',metrics:['count']},{operation:'aggregate',metrics:['cases'],dimensions:['city']},{operation:'aggregate',metrics:['cases'],sql:'SELECT *'},{operation:'latest_evidence',deployment_id:'x',published_on_or_before:'2026-02-30'},{operation:'assess_task',robot:'Atlas',load_kg:-1,bilateral:true,repeated:true,protocol:'p'}]) assert.throws(()=>e.execute(r),ContractError);
});
test('duplicate evidence changes records but not cases; renamed dates preserve results; ambiguous alias fails',async()=>{
  const duplicate=structuredClone(snapshot); duplicate.evidence.push({...duplicate.evidence[0],record_id:'duplicate-new-id'});
  const e=await makeEngine(duplicate); assert.deepEqual(e.execute(cases[0].request).rows,[{cases:8,records:24}]);
  const renamed=structuredClone(snapshot); for(const r of renamed.evidence){r.source_published_on=r.publication_date;delete r.publication_date;} const re=await makeEngine(renamed); for(const c of cases) check(re.execute(c.request),c);
  renamed.evidence[0].publication_date='2026-01-01'; await assert.rejects(makeEngine(renamed),ContractError);
  const invalid=structuredClone(snapshot); invalid.evidence[0].record_id=invalid.evidence[1].record_id; await assert.rejects(makeEngine(invalid),ContractError);
});
test('partial source dates never acquire invented days; latest has stable ties',async()=>{
  const s=structuredClone(snapshot); s.evidence[0].publication_date='2026'; const e=await makeEngine(s); assert.equal(e.execute({operation:'latest_evidence',deployment_id:s.evidence[0].deployment_id}).reason_codes[0],'insufficient_publication_date_precision');
  const ties=structuredClone(snapshot); for(const r of ties.evidence)r.publication_date='2026-01-01'; const t=await makeEngine(ties); const id=ties.evidence[0].deployment_id; assert.equal(t.execute({operation:'latest_evidence',deployment_id:id}).rows[0].record_id,ties.evidence.filter(r=>r.deployment_id===id).map(r=>r.record_id).sort()[0]);
});
test('visitor and subscriber share the public projection; invalid and revoked credentials are refused',async()=>{
  const ctx=await seeded(), {session,accountId}=await signIn(ctx); await sendWebhook(ctx,subscriptionEvent({accountId}));
  const key=(await(await ctx.call('POST','/v1/api-keys',{token:session,body:{label:'controls'}})).json()).api_key;
  const anonymous=await(await ctx.call('POST','/v1/evidence/query',{body:cases[0].request})).json();
  for(const token of [session,key]) assert.deepEqual(await(await ctx.call('POST','/v1/evidence/query',{token,body:cases[0].request})).json(),anonymous);
  assert.equal((await ctx.call('POST','/v1/evidence/query',{token:'invalid',body:cases[0].request})).status,401);
  const keys=(await(await ctx.call('GET','/v1/api-keys',{token:session})).json()).keys; await ctx.call('POST',`/v1/api-keys/${keys[0].id}/revoke`,{token:session}); assert.equal((await ctx.call('POST','/v1/evidence/query',{token:key,body:cases[0].request})).status,401);
});

test('missing unrelated robot labels do not invent an identity or crash a capability check',async()=>{
 const s=structuredClone(snapshot);s.catalogue.push({...s.catalogue[0],catalogue_id:'unnamed',robot_label:null});const e=await makeEngine(s);assert.equal(e.execute(cases[9].request).status,'insufficient_evidence');assert.throws(()=>e.execute({operation:'assess_task',robot:'unknown',load_kg:25,bilateral:true,repeated:true,protocol:'p'}),ContractError);
});

test('expired credentials are rejected on contract, HTTP query and MCP; missing public values never fall back to paid values',async()=>{
 const {issueCredential}=await import('../src/auth.js');const {T0}=await import('./helpers.js');
 const ctx=await seeded(),{accountId}=await signIn(ctx);const {token}=await issueCredential(ctx.db,accountId,'api_key',T0-10,{expiresAt:T0-1});
 for(const path of ['/v1/evidence/contract','/v1/evidence/query','/mcp']){
  const method=path.endsWith('/contract')?'GET':'POST';const body=path==='/mcp'?{jsonrpc:'2.0',id:1,method:'tools/list'}:cases[0].request;
  assert.equal((await ctx.call(method,path,{token,...(method==='POST'?{body}:{}),headers:{accept:'application/json, text/event-stream'}})).status,401);
 }
 await ctx.db.prepare("UPDATE premium_rows SET preview_data = NULL WHERE dataset = 'deployments' AND position = 0").run();
 const unavailable=await ctx.call('POST','/v1/evidence/query',{body:cases[0].request});assert.equal(unavailable.status,503);assert.ok(!JSON.stringify(await unavailable.json()).includes('NEVER_EXPOSE_PRIVATE'));
});
