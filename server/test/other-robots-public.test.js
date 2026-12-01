import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { contentHash, SNAPSHOT_KEYS } from '../src/other-robots/atlas.js';
import { MAX_ATLAS_BYTES, OTHER_ROBOTS_PATH, readPublicOtherRobots } from '../src/other-robots/public.js';
import { T0, setup, signIn, sendWebhook, subscriptionEvent } from './helpers.js';

const current = () => JSON.parse(readFileSync(new URL('../../data/other-robots/atlas.json', import.meta.url), 'utf8'));
const response = (v, init = {}) => new Response(typeof v === 'string' ? v : JSON.stringify(v), { headers: { 'content-type': 'application/json' }, ...init });
const unavailable = (fn) => assert.rejects(fn, (e) => e.status === 503 && e.code === 'atlas_unavailable' && e.message === 'atlas_unavailable');
const parse = (r) => JSON.parse(r.content[0].text);
async function connect(ctx, token) {
 const client = new Client({ name: 'other-robots-contract-test', version: '1.0.0' });
 await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init={}) => ctx.call(init.method??'GET', new URL(url).pathname, { body:init.body, headers:{...Object.fromEntries(new Headers(init.headers)),...(token?{authorization:`Bearer ${token}`}:{})} }) }));
 return client;
}

test('public atlas: only the fixed public resource is fetched and its current validated snapshot returned', async () => {
 const atlas=current(), calls=[];
 const fetcher=async(path,init)=>{calls.push({path,init});return response(atlas);};
 assert.deepEqual(await readPublicOtherRobots(fetcher),atlas);
 assert.equal(calls[0].path,OTHER_ROBOTS_PATH);
 assert.equal(calls[0].init.redirect,'manual'); // the only non-following value the Workers runtime accepts
 assert.equal(calls[0].init.headers['cache-control'],'no-cache');
 assert.ok(calls[0].init.signal instanceof AbortSignal);
 const newer=current();newer.models[0].limitations+=' Newer public source review.';
 newer.content_sha256=contentHash(Object.fromEntries(SNAPSHOT_KEYS.map(k=>[k,newer[k]])));
 assert.deepEqual(await readPublicOtherRobots(async()=>response(newer)),newer);
 assert.notEqual(newer.content_sha256,atlas.content_sha256);
});

test('public atlas: no upstream, errors, bad status, HTML and invalid JSON fail closed', async () => {
 for(const f of [null,async()=>{throw new Error('private upstream diagnostics');},async()=>response(current(),{status:404}),async()=>new Response('<html>secret</html>'),async()=>response('{')]) await unavailable(()=>readPublicOtherRobots(f));
});

test('public atlas: stale hash, private fields, unpublished flags and malformed nested data are never returned', async () => {
 const mutations=[a=>{a.content_sha256='0'.repeat(64);},a=>{a.private_notes='private fixture';},a=>{a.models[0].review_status='internal';},a=>{a.cases[0].sources[0].workbook='private fixture';},a=>{a.models[0]=null;},a=>{a.models[0].commercial_terms=[null];},a=>{a.counts.models+=1;}];
 for(const mutate of mutations){const a=current();mutate(a);await unavailable(()=>readPublicOtherRobots(async()=>response(a)));}
});

test('public atlas: declared and streamed oversize bodies are bounded and cancelled', async () => {
 await unavailable(()=>readPublicOtherRobots(async()=>response('{}',{headers:{'content-type':'application/json','content-length':String(MAX_ATLAS_BYTES+1)}})));
 let cancelled=false;
 const body=new ReadableStream({pull(c){c.enqueue(new Uint8Array(64*1024));},cancel(){cancelled=true;}});
 await unavailable(()=>readPublicOtherRobots(async()=>new Response(body,{headers:{'content-type':'application/json'}})));
 assert.equal(cancelled,true);
});

test('public atlas: fetch and body deadlines return a bounded public error even for an unresponsive source', async () => {
 await unavailable(()=>readPublicOtherRobots(()=>new Promise(()=>{}),{timeoutMs:10}));
 let cancelled=false;
 const body=new ReadableStream({cancel(){cancelled=true;}});
 await unavailable(()=>readPublicOtherRobots(async()=>new Response(body,{headers:{'content-type':'application/json'}}),{timeoutMs:10}));
 assert.equal(cancelled,true);
});

test('HTTP and real MCP client: public snapshot parity, discovery, legacy rows and bounded errors', async () => {
 const ctx=await setup(),atlas=current();ctx.publicFiles.set(OTHER_ROBOTS_PATH,JSON.stringify(atlas));
 const r=await ctx.call('GET','/v1/atlases/other-robots');assert.equal(r.status,200);assert.deepEqual(await r.json(),atlas);
 assert.match(r.headers.get('cache-control'),/must-revalidate/);
 const discovery=await(await ctx.call('GET','/v1/atlases')).json();assert.deepEqual(discovery.atlases[0].collections,SNAPSHOT_KEYS);
 assert.equal((await ctx.call('GET','/v1/atlases/unknown')).status,404);
 assert.equal((await ctx.call('GET','/v1/atlases/other-robots?q=ignored-filter')).status,400);
 assert.equal((await ctx.call('GET','/v1/atlases/other-robots',{token:'bad-fixture-token'})).status,401);
 const client=await connect(ctx);
 try{
  const categories=parse(await client.callTool({name:'list_categories',arguments:{}}));assert.ok(categories.atlases.some(a=>a.id==='other-robots'));
  assert.deepEqual(parse(await client.callTool({name:'get_atlas',arguments:{name:'other-robots'}})),atlas);
  const legacy=parse(await client.callTool({name:'get_rows',arguments:{table:'other-robots',limit:1}}));assert.equal(legacy.rows.length,1);assert.ok(!legacy.rows[0].model_id);
  ctx.publicFiles.set(OTHER_ROBOTS_PATH,JSON.stringify({...atlas,private_notes:'must never leak'}));
  const failed=await client.callTool({name:'get_atlas',arguments:{name:'other-robots'}});assert.equal(failed.isError,true);assert.deepEqual(parse(failed),{error:'atlas_unavailable'});
  const bad=await ctx.call('GET','/v1/atlases/other-robots');assert.equal(bad.status,503);assert.ok(!JSON.stringify(await bad.json()).includes('must never leak'));
 }finally{await client.close();}
});

test('HTTP and MCP: the atlas stays public for valid subscriber and non-subscriber keys, revoked keys are refused', async()=>{
 for(const entitled of [false,true]){
  const ctx=await setup(),account=await signIn(ctx);
  await sendWebhook(ctx,subscriptionEvent({accountId:account.accountId}));
  const key=(await(await ctx.call('POST','/v1/api-keys',{token:account.session,body:{label:'atlas-test'}})).json()).api_key;
  assert.equal(typeof key,'string');
  if(!entitled)await sendWebhook(ctx,subscriptionEvent({id:'evt_atlas_ended',type:'customer.subscription.deleted',status:'canceled',created:T0+10,accountId:account.accountId}));
  ctx.publicFiles.set(OTHER_ROBOTS_PATH,JSON.stringify(current()));
  assert.equal((await ctx.call('GET','/v1/atlases/other-robots',{token:key})).status,200);
  const client=await connect(ctx,key);try{assert.deepEqual(parse(await client.callTool({name:'get_atlas',arguments:{name:'other-robots'}})),current());}finally{await client.close();}
  const keys=(await(await ctx.call('GET','/v1/api-keys',{token:account.session})).json()).keys;
  await ctx.call('POST',`/v1/api-keys/${keys[0].id}/revoke`,{token:account.session});
  assert.equal((await ctx.call('GET','/v1/atlases/other-robots',{token:key})).status,401);
  await assert.rejects(connect(ctx,key));
 }
});

test('public atlas: a redirect is never followed; a 3xx answer fails closed (Workers runtime has no redirect:error)', async () => {
 const seen=[];
 const workersFetch=async(path,init)=>{ if(!['follow','manual'].includes(init.redirect)) throw new TypeError('Invalid redirect value, must be one of "follow" or "manual"'); seen.push(init.redirect); return new Response(null,{status:301,headers:{location:'https://example.invalid/atlas.json'}}); };
 await unavailable(()=>readPublicOtherRobots(workersFetch));
 assert.deepEqual(seen,['manual']);
 const atlas=current();
 assert.deepEqual(await readPublicOtherRobots(async(path,init)=>{ if(!['follow','manual'].includes(init.redirect)) throw new TypeError('Invalid redirect value'); return response(atlas); }),atlas);
});
