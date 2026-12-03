import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { softwareProfiles, SOFTWARE_PATH } from '../src/catalogue/software-profiles.js';
import { readPublicSoftware, MAX_SOFTWARE_BYTES } from '../src/catalogue/software-public.js';
import { setup } from './helpers.js';

const fixture = () => ({snapshot:'2026-12-03T19:00:00.000Z', profiles:[{
  id:'fixture-model',name:'Fixture model',provider:'Example research group',version_scope:'Fixture v1, not later versions.',summary:'Synthetic model profile.',
  resource_type_label:'Action model',filter_type:'model',task_ids:['robot-learning'],classification_source_ids:['fixture-source'],scope_relationship:'versioned-profile-of-catalogue-resource',access_tags:['provider-system'],
  facts:Object.fromEntries(['purpose','best_for','requirements','availability','license','evidence','limitations'].map(k=>[k,[{text:'Synthetic '+k,kind:k==='best_for'?'editorial-inference':k==='evidence'?'provider-claim':'not-verified',source_ids:['fixture-source']}]])),
  robot_relations:[{robot:'Fixture arm',relationship:'documented-embodiment-and-provider-demo',evidence:'A synthetic provider demonstration, not reliability evidence.',source_ids:['fixture-source']}],
  sources:[{id:'fixture-source',url:'https://example.org/research',title:'Fixture source',accessed:'2026-12-03',locator:'Synthetic methods'}],enrichment_id:'swe_1234567890abcdef',reviewed_at:'2026-12-03',
  catalogue:{list:'software',name:'Fixture model',url:'https://example.org/model',description:'Synthetic model.',group:null,resource_type:'model',task_ids:['robot-learning']}
}]});
const response=x=>new Response(JSON.stringify(x),{headers:{'content-type':'application/json'}});
const unavailable=f=>assert.rejects(f,e=>e.status===503&&e.code==='atlas_unavailable');
test('software projection preserves every reviewed profile field, attribution, source and robot scope',()=>{
  const a=fixture(),p=softwareProfiles(a);assert.deepEqual(p.profiles,a.profiles);assert.equal(p.total,1);
  assert.deepEqual(softwareProfiles(a,'fixture-model').profiles,a.profiles);
  assert.deepEqual(softwareProfiles(a,'missing-model').profiles,[]);
  assert.equal(softwareProfiles(a,'missing-model').total,1);
  assert.throws(()=>softwareProfiles(a,'../private'));
});
test('software refuses malformed profiles, nested private fields, unresolved sources and unsafe source URLs',()=>{
  for(const mutate of [a=>a.profiles.push(a.profiles[0]),a=>a.profiles[0].private_notes='fixture secret',a=>a.profiles[0].sources[0].private_notes='fixture secret',a=>a.profiles[0].facts.evidence[0].source_ids=['missing'],a=>a.profiles[0].facts.evidence[0].kind='audited',a=>a.profiles[0].robot_relations[0].private_notes='fixture secret',a=>a.profiles[0].sources[0].url='https://user:pass@example.org/',a=>a.profiles[0].catalogue.url=new URL('/spreadsheets/d/fixture','https://'+'docs.google.com').href,a=>a.profiles[0].version_scope='',a=>a.profiles[0].catalogue.task_ids=['unknown']]){
    const a=fixture();mutate(a);assert.throws(()=>softwareProfiles(a));
  }
  const a=fixture();a.private_notes='must not appear';assert.ok(!JSON.stringify(softwareProfiles(a)).includes('must not appear'));
});
test('software reader uses a fixed public path, bounded streaming, no redirects and a deadline',async()=>{
  const calls=[];assert.deepEqual(await readPublicSoftware(async(path,options)=>{calls.push({path,options});return response(fixture());}),softwareProfiles(fixture()));
  assert.equal(calls[0].path,SOFTWARE_PATH);assert.equal(calls[0].options.redirect,'manual');
  for(const r of [new Response('{}',{status:302,headers:{location:'https://example.org/'}}),new Response('html',{headers:{'content-type':'text/html'}}),new Response('{}',{headers:{'content-type':'application/json','content-length':String(MAX_SOFTWARE_BYTES+1)}}),new Response('x'.repeat(MAX_SOFTWARE_BYTES+1),{headers:{'content-type':'application/json'}}),response({profiles:[]})])await unavailable(()=>readPublicSoftware(async()=>r));
  await unavailable(()=>readPublicSoftware(()=>new Promise(()=>{}),{timeoutMs:5}));
  await unavailable(()=>readPublicSoftware(async()=>new Response(new ReadableStream({pull(){return new Promise(()=>{});}}),{headers:{'content-type':'application/json'}}),{timeoutMs:5}));
});
test('HTTP and official MCP client return identical public profiles and exact-id selection; bad credentials remain refused',async()=>{
  const ctx=await setup();ctx.publicFiles.set(SOFTWARE_PATH,JSON.stringify(fixture()));
  const result=await ctx.call('GET','/v1/atlases/software?profile=fixture-model');assert.equal(result.status,200);assert.deepEqual(await result.json(),softwareProfiles(fixture(),'fixture-model'));
  assert.equal((await ctx.call('GET','/v1/atlases/software?profile=a&profile=b')).status,400);
  assert.equal((await ctx.call('GET','/v1/atlases/software?unknown=x')).status,400);
  assert.equal((await ctx.call('GET','/v1/atlases/software',{token:'bad-fixture-key'})).status,401);
  const index=await(await ctx.call('GET','/v1/atlases')).json();assert.ok(index.atlases.some(a=>a.id==='software'));
  const c=new Client({name:'software-test',version:'1.0.0'});
  await c.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'),{fetch:(url,init={})=>ctx.call(init.method??'GET',new URL(url).pathname,{body:init.body,headers:Object.fromEntries(new Headers(init.headers))})}));
  try{
    const tools=await c.listTools();assert.ok(tools.tools.find(t=>t.name==='get_atlas').inputSchema.properties.name.enum.includes('software'));
    const r=await c.callTool({name:'get_atlas',arguments:{name:'software',profile:'fixture-model'}});assert.deepEqual(JSON.parse(r.content[0].text),softwareProfiles(fixture(),'fixture-model'));
    const wrong=await c.callTool({name:'get_atlas',arguments:{name:'manufacturing',profile:'fixture-model'}});assert.equal(wrong.isError,true);
    ctx.publicFiles.set(SOFTWARE_PATH,JSON.stringify({profiles:[]}));const failed=await c.callTool({name:'get_atlas',arguments:{name:'software'}});assert.equal(failed.isError,true);assert.deepEqual(JSON.parse(failed.content[0].text),{error:'atlas_unavailable'});
  }finally{await c.close();}
});
