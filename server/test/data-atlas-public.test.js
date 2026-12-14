import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { DATASETS_PATH, DATASETS_API_PATH, DATASETS_ATLAS, MAX_DATASETS_BYTES, publicDatasetsSnapshot, readPublicDatasets } from '../src/data-atlas/public.js';
import { setup } from './helpers.js';
const current=()=>JSON.parse(readFileSync(new URL('../../data/datasets/atlas.json',import.meta.url)));
const response=(value,init={})=>new Response(typeof value==='string'?value:JSON.stringify(value),{headers:{'content-type':'application/json'},...init});
const unavailable=run=>assert.rejects(run,error=>error.status===503&&error.code==='atlas_unavailable'&&error.message==='atlas_unavailable');
async function connect(ctx){
  const client=new Client({name:'datasets-public-contract-test',version:'1.0.0'});
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'),{fetch:async(url,init={})=>ctx.call(init.method??'GET',new URL(url).pathname,{body:init.body,headers:Object.fromEntries(new Headers(init.headers))})}));return client;
}
const parse=result=>JSON.parse(result.content[0].text);
test('public Datasets preserves all reviewed resource, quantity and provider fields, including legacy optional absence',async()=>{
  const atlas=current(),calls=[];assert.equal(publicDatasetsSnapshot(atlas),atlas);
  assert.deepEqual(await readPublicDatasets(async(path,init)=>{calls.push({path,init});return response(atlas);}),atlas);
  assert.equal(calls[0].path,DATASETS_PATH);assert.equal(calls[0].init.redirect,'manual');assert.equal(calls[0].init.headers['cache-control'],'no-cache');
  const legacy=current();delete legacy.data_supply;assert.deepEqual(await readPublicDatasets(async()=>response(legacy)),legacy);
  const later=current();later.snapshot.exported_at='2026-12-15T08:00:00.000Z';assert.deepEqual(await readPublicDatasets(async()=>response(later)),later);
});
test('public Datasets rejects private/unknown nested fields, malformed shapes and broken resource or provider contracts',async()=>{
  for(const mutate of [atlas=>atlas.private_notes='private fixture',atlas=>atlas.snapshot.private_notes='private fixture',atlas=>atlas.counts.private_notes='private fixture',atlas=>atlas.vocabulary.origins.private_notes='private fixture',atlas=>atlas.resources[0].private_notes='private fixture',atlas=>atlas.resources[0].modalities[0].private_notes='private fixture',atlas=>atlas.resources[0].related_benchmarks.push({id:'bm-example',name:'Example',private_notes:'private fixture'}),atlas=>atlas.quantities[0].private_notes='private fixture',atlas=>atlas.resources[0].name={},atlas=>atlas.counts.resources++,atlas=>atlas.resources.push(atlas.resources[0]),atlas=>atlas.quantities[0].dataset_id='ds-missing',atlas=>atlas.data_supply.providers[0].private_notes='private fixture',atlas=>atlas.data_supply.providers[0].signals='all',atlas=>atlas.data_supply.providers[0].evidence_status='independently_verified',atlas=>atlas.resources[0].url=new URL('/spreadsheets/d/synthetic-fixture','https://'+'docs.google.com').href]){
    const atlas=current();mutate(atlas);await unavailable(()=>readPublicDatasets(async()=>response(atlas)));
  }
  for(const atlas of [null,{},[],{...current(),resources:Array(5001).fill(null)}])await unavailable(()=>readPublicDatasets(async()=>response(atlas)));
});
test('public Datasets reader bounds redirects, errors, byte counts and stalled fetches or bodies',async()=>{
  for(const fetcher of [null,async()=>{throw Error('private upstream diagnostics');},async()=>response(current(),{status:404}),async()=>new Response('<html>private fixture</html>'),async()=>response('{')])await unavailable(()=>readPublicDatasets(fetcher));
  for(const status of [301,302,303,307,308]){let calls=0;await unavailable(()=>readPublicDatasets(async(path,init)=>{calls++;assert.equal(init.redirect,'manual');return new Response(null,{status,headers:{location:'https://example.com/untrusted'}});}));assert.equal(calls,1);}
  await unavailable(()=>readPublicDatasets(async()=>response('{}',{headers:{'content-type':'application/json','content-length':String(MAX_DATASETS_BYTES+1)}})));
  let cancelled=false;const oversized=new ReadableStream({pull(controller){controller.enqueue(new Uint8Array(64*1024));},cancel(){cancelled=true;}});
  await unavailable(()=>readPublicDatasets(async()=>new Response(oversized,{headers:{'content-type':'application/json'}})));assert.equal(cancelled,true);
  await unavailable(()=>readPublicDatasets(()=>new Promise(()=>{}),{timeoutMs:10}));
  let stopped=false;const stalled=new ReadableStream({cancel(){stopped=true;}});await unavailable(()=>readPublicDatasets(async()=>new Response(stalled,{headers:{'content-type':'application/json'}}),{timeoutMs:10}));assert.equal(stopped,true);
});
test('HTTP and real MCP client return the exact same public atlas and discover provider access',async()=>{
  const ctx=await setup(),atlas=current();ctx.publicFiles.set(DATASETS_PATH,JSON.stringify(atlas));
  const http=await ctx.call('GET',DATASETS_API_PATH);assert.equal(http.status,200);assert.deepEqual(await http.json(),atlas);assert.match(http.headers.get('cache-control'),/must-revalidate/);
  const index=await(await ctx.call('GET','/v1/atlases')).json();assert.deepEqual(index.atlases.find(value=>value.id==='datasets'),DATASETS_ATLAS);
  assert.equal((await ctx.call('GET',DATASETS_API_PATH+'?provider=ignored')).status,400);
  assert.equal((await ctx.call('GET',DATASETS_API_PATH,{token:'bad-fixture-token'})).status,401);
  const client=await connect(ctx);try{
    const tools=await client.listTools();assert.match(tools.tools.find(value=>value.name==='get_atlas').description,/data_supply\.providers/);
    assert.deepEqual(parse(await client.callTool({name:'get_atlas',arguments:{name:'datasets'}})),atlas);
    assert.equal((await client.callTool({name:'get_atlas',arguments:{name:'datasets',profile:'unsupported'}})).isError,true);
    ctx.publicFiles.set(DATASETS_PATH,JSON.stringify({...atlas,private_notes:'must never leak'}));
    const failed=await client.callTool({name:'get_atlas',arguments:{name:'datasets'}});assert.equal(failed.isError,true);assert.deepEqual(parse(failed),{error:'atlas_unavailable'});
    const bad=await ctx.call('GET',DATASETS_API_PATH);assert.equal(bad.status,503);const error=await bad.json();assert.equal(error.error,'atlas_unavailable');assert.ok(!JSON.stringify(error).includes('must never leak'));
  }finally{await client.close();}
});
