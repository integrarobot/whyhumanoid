import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {buildAtlas} from '../src/data-atlas/atlas.js';
import {buildDataSupply} from '../src/data-atlas/providers.js';
import {readPublicDatasets,DATASETS_PATH,MAX_DATASETS_BYTES} from '../src/data-atlas/public.js';
import {setup} from './helpers.js';
const fixture=()=>({...buildAtlas({catalogue:[],metrics:[],benchmarks:[],exportedAt:'2026-12-14T00:00:00.000Z',builtAt:'2026-12-14T00:00:00.000Z'}),data_supply:buildDataSupply([],[])});
const response=x=>new Response(JSON.stringify(x),{headers:{'content-type':'application/json'}});
const unavailable=f=>assert.rejects(f,e=>e.status===503&&e.code==='atlas_unavailable');
test('documented Datasets HTTP route and official MCP client return the same complete published atlas; invalid credentials stay refused',async()=>{
 const ctx=await setup(),atlas=fixture();ctx.publicFiles.set(DATASETS_PATH,JSON.stringify(atlas));
 const result=await ctx.call('GET','/v1/atlases/datasets');assert.equal(result.status,200);assert.deepEqual(await result.json(),atlas);
 assert.equal(result.headers.get('cache-control'),'public, max-age=0, must-revalidate');
 const index=await(await ctx.call('GET','/v1/atlases')).json();assert.ok(index.atlases.some(a=>a.id==='datasets'&&a.path==='/v1/atlases/datasets'));
 assert.equal((await ctx.call('GET','/v1/atlases/datasets?unknown=x')).status,400);
 assert.equal((await ctx.call('GET','/v1/atlases/datasets',{token:'bad-fixture-key'})).status,401);
 const c=new Client({name:'datasets-http-parity-test',version:'1.0.0'});
 await c.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'),{fetch:(url,init={})=>ctx.call(init.method??'GET',new URL(url).pathname,{body:init.body,headers:Object.fromEntries(new Headers(init.headers))})}));
 try{const r=await c.callTool({name:'get_atlas',arguments:{name:'datasets'}});assert.deepEqual(JSON.parse(r.content[0].text),atlas);}finally{await c.close();}
 ctx.publicFiles.set(DATASETS_PATH,'{}');assert.equal((await ctx.call('GET','/v1/atlases/datasets')).status,503);
});
test('Datasets reader has one fixed public source, refuses redirects, malformed or oversized data and internal fields, and enforces a deadline',async()=>{
 const calls=[];assert.deepEqual(await readPublicDatasets(async(path,options)=>{calls.push({path,options});return response(fixture());}),fixture());
 assert.equal(calls[0].path,DATASETS_PATH);assert.equal(calls[0].options.redirect,'manual');
 const extra=fixture();extra.private_notes='fixture secret';
 const broken=fixture();broken.data_supply.counts.providers=1;
 for(const r of[new Response('{}',{status:302,headers:{location:'https://example.org/'}}),new Response('html',{headers:{'content-type':'text/html'}}),new Response('{}',{headers:{'content-type':'application/json','content-length':String(MAX_DATASETS_BYTES+1)}}),new Response('x'.repeat(MAX_DATASETS_BYTES+1),{headers:{'content-type':'application/json'}}),response({}),response(extra),response(broken)])await unavailable(()=>readPublicDatasets(async()=>r));
 await unavailable(()=>readPublicDatasets(()=>new Promise(()=>{}),{timeoutMs:5}));
 await unavailable(()=>readPublicDatasets(async()=>new Response(new ReadableStream({pull(){return new Promise(()=>{});}}),{headers:{'content-type':'application/json'}}),{timeoutMs:5}));
});
