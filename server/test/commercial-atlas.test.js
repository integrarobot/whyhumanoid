import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { setup } from './helpers.js';
import { readCommercial, COMMERCIAL_ATLAS } from '../src/deployments/commercial-atlas.js';
test('The buyer event ledger agrees across HTTP and MCP without private fields',async()=>{
 const ctx=await setup(),path=COMMERCIAL_ATLAS.path,all=readCommercial(),g=readCommercial('gxo');
 assert(g.events.some(e=>e.type==='letter-of-intent'));
 assert(g.events.some(e=>e.type==='signed-agreement'));
 assert.equal(new Set(all.events.map(e=>e.id)).size,all.events.length);
 assert.deepEqual(await (await ctx.call('GET',path)).json(),all);
 assert.deepEqual(await (await ctx.call('GET',path+'?profile=gxo')).json(),g);
 for(const q of ['?profile=','?profile=x&profile=y','?bad=x'])assert.equal((await ctx.call('GET',path+q)).status,400);
 assert.equal((await ctx.call('GET',path,{token:'bad-fixture'})).status,401);
 const client=new Client({name:'commercial-test',version:'1.0.0'});
 await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'),{fetch:async(url,init={})=>ctx.call(init.method??'GET',new URL(url).pathname,{body:init.body,headers:Object.fromEntries(new Headers(init.headers))})}));
 try{
  for(const profile of ['gxo','extension','planned-expansion',undefined]){
   const result=await client.callTool({name:'get_atlas',arguments:{name:'commercial-evidence',profile}});
   assert.deepEqual(JSON.parse(result.content[0].text),readCommercial(profile));
  }
 }finally{await client.close();}
});
