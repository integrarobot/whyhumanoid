import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { manufacturingProblems } from '../src/manufacturing/contract.js';
import { MAX_ATLAS_BYTES, MANUFACTURING_PATH, readPublicManufacturing } from '../src/manufacturing/public.js';
import { T0, setup, signIn, sendWebhook, subscriptionEvent } from './helpers.js';
const current=()=>JSON.parse(readFileSync(new URL('../../data/companies/manufacturing.json',import.meta.url)));
const response=(x,init={})=>new Response(typeof x==='string'?x:JSON.stringify(x),{headers:{'content-type':'application/json'},...init});
const unavailable=f=>assert.rejects(f,e=>e.status===503&&e.code==='atlas_unavailable'&&e.message==='atlas_unavailable');
const parse=r=>JSON.parse(r.content[0].text);
async function connect(ctx,token){
 const c=new Client({name:'manufacturing-contract-test',version:'1.0.0'});
 await c.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'),{fetch:async(url,init={})=>ctx.call(init.method??'GET',new URL(url).pathname,{body:init.body,headers:{...Object.fromEntries(new Headers(init.headers)),...(token?{authorization:`Bearer ${token}`}:{})}})}));return c;
}
test('manufacturing reader returns the exact current public claims and later valid updates, without unit conversion',async()=>{
 const s=current(),calls=[];assert.deepEqual(manufacturingProblems(s),[]);
 assert.deepEqual(await readPublicManufacturing(async(path,init)=>{calls.push({path,init});return response(s);}),s);
 assert.equal(calls[0].path,MANUFACTURING_PATH);assert.equal(calls[0].init.redirect,'manual');assert.equal(calls[0].init.headers['cache-control'],'no-cache');
 const next=current();next.claims[0].limitations+=' New source review.';
 assert.deepEqual(await readPublicManufacturing(async()=>response(next)),next);
 const by=new Map(s.claims.map(c=>[c.claim_id,c]));
 assert.equal(by.get('mfg_robros_output').metric,'production_total');assert.equal(by.get('mfg_robros_output').value,36);
 assert.equal(by.get('mfg_robotis_production_target').metric,'production_target');
 assert.equal(by.get('mfg_xpeng_cycle_target').metric,'cycle_time_target');
 assert.equal(by.get('mfg_feather_capacity').unit,'robots/month');assert.equal(by.get('mfg_feather_expansion').metric,'capacity_target');
 assert.equal(by.get('mfg_kivnon_output').as_of,'');assert.equal(by.get('mfg_tesla_fremont').value,null);
 assert.equal(by.get('mfg_primebot_monthly_unverified').evidence,'third_party_unverified');
});
test('manufacturing reader rejects private/unknown fields, malformed claims, zero unknowns and stripped evidence',async()=>{
 const mutations=[s=>s.private_notes='private fixture',s=>s.claims[0].private_notes='private fixture',s=>s.claims[0]=null,s=>s.claims[0].target_period={private_notes:'must never leak'},s=>s.claims[0].metric='actual_capacity',s=>s.claims[0].source_url=new URL('/spreadsheets/d/synthetic-fixture','https://'+'docs.google.com').href,s=>s.claims[0].source_date='2026-99',s=>s.claims[0].unit='robots/century',s=>s.claims[0].value=Infinity,s=>s.claims.find(c=>c.value===null).value=0,s=>s.claims.find(c=>c.evidence==='third_party_unverified').evidence='company_statement',s=>s.claims.push(s.claims[0])];
 for(const mutate of mutations){const s=current();mutate(s);assert.ok(manufacturingProblems(s).length);await unavailable(()=>readPublicManufacturing(async()=>response(s)));}
 assert.ok(manufacturingProblems({...current(),claims:Array(5001).fill(null)}).length);
});
test('manufacturing reader fails closed on upstream errors, redirects, HTML, oversized or stalled responses',async()=>{
 for(const f of [null,async()=>{throw Error('private upstream diagnostics');},async()=>response(current(),{status:404}),async()=>new Response('<html>secret</html>'),async()=>response('{')])await unavailable(()=>readPublicManufacturing(f));
 for(const status of [301,302,303,307,308]){let calls=0;await unavailable(()=>readPublicManufacturing(async(path,init)=>{calls++;assert.equal(init.redirect,'manual');return new Response(null,{status,headers:{location:'https://example.com/untrusted'}});}));assert.equal(calls,1);}
 await unavailable(()=>readPublicManufacturing(async()=>response('{}',{headers:{'content-type':'application/json','content-length':String(MAX_ATLAS_BYTES+1)}})));
 let cancelled=false;const body=new ReadableStream({pull(c){c.enqueue(new Uint8Array(64*1024));},cancel(){cancelled=true;}});
 await unavailable(()=>readPublicManufacturing(async()=>new Response(body,{headers:{'content-type':'application/json'}})));assert.equal(cancelled,true);
 await unavailable(()=>readPublicManufacturing(()=>new Promise(()=>{}),{timeoutMs:10}));
 let stopped=false;const stalled=new ReadableStream({cancel(){stopped=true;}});await unavailable(()=>readPublicManufacturing(async()=>new Response(stalled,{headers:{'content-type':'application/json'}}),{timeoutMs:10}));assert.equal(stopped,true);
});
test('HTTP and real MCP client have exact parity, discover the source and reject unsupported parameters and invalid credentials',async()=>{
 const ctx=await setup(),s=current();ctx.publicFiles.set(MANUFACTURING_PATH,JSON.stringify(s));
 const r=await ctx.call('GET','/v1/atlases/manufacturing');assert.equal(r.status,200);assert.deepEqual(await r.json(),s);assert.match(r.headers.get('cache-control'),/must-revalidate/);
 const index=await(await ctx.call('GET','/v1/atlases')).json();assert.deepEqual(index.atlases.find(a=>a.id==='manufacturing').collections,['claims']);
 assert.equal((await ctx.call('GET','/v1/atlases/manufacturing?company=ignored')).status,400);
 assert.equal((await ctx.call('GET','/v1/atlases/manufacturing',{token:'bad-fixture-token'})).status,401);
 const c=await connect(ctx);try{
  const tools=await c.listTools();const tool=tools.tools.find(t=>t.name==='get_atlas');assert.ok(tool.inputSchema.properties.name.enum.includes('manufacturing'));assert.match(tool.description,/targets/);
  assert.ok(parse(await c.callTool({name:'list_categories',arguments:{}})).atlases.some(a=>a.id==='manufacturing'&&a.access==='public'));
  assert.deepEqual(parse(await c.callTool({name:'get_atlas',arguments:{name:'manufacturing'}})),s);
  ctx.publicFiles.set(MANUFACTURING_PATH,JSON.stringify({...s,private_notes:'must never leak'}));
  const failed=await c.callTool({name:'get_atlas',arguments:{name:'manufacturing'}});assert.equal(failed.isError,true);assert.deepEqual(parse(failed),{error:'atlas_unavailable'});
  const bad=await ctx.call('GET','/v1/atlases/manufacturing');assert.equal(bad.status,503);const error=await bad.json();assert.equal(error.error,'atlas_unavailable');assert.ok(!JSON.stringify(error).includes('must never leak')); 
 }finally{await c.close();}
});
test('manufacturing remains public for valid subscriber and non-subscriber keys; revoked keys cannot use HTTP or MCP',async()=>{
 for(const entitled of [false,true]){
  const ctx=await setup(),a=await signIn(ctx);await sendWebhook(ctx,subscriptionEvent({accountId:a.accountId}));
  const key=(await(await ctx.call('POST','/v1/api-keys',{token:a.session,body:{label:'manufacturing'}})).json()).api_key;
  if(!entitled)await sendWebhook(ctx,subscriptionEvent({id:'evt_mfg_ended',type:'customer.subscription.deleted',status:'canceled',created:T0+10,accountId:a.accountId}));
  ctx.publicFiles.set(MANUFACTURING_PATH,JSON.stringify(current()));assert.equal((await ctx.call('GET','/v1/atlases/manufacturing',{token:key})).status,200);
  const c=await connect(ctx,key);try{assert.deepEqual(parse(await c.callTool({name:'get_atlas',arguments:{name:'manufacturing'}})),current());}finally{await c.close();}
  const keys=(await(await ctx.call('GET','/v1/api-keys',{token:a.session})).json()).keys;await ctx.call('POST',`/v1/api-keys/${keys[0].id}/revoke`,{token:a.session});
  assert.equal((await ctx.call('GET','/v1/atlases/manufacturing',{token:key})).status,401);await assert.rejects(connect(ctx,key));
 }
});
