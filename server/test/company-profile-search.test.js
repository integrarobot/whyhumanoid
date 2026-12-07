import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';
import { search, searchDoc } from '../src/search/index.js';
import profiles from '../../data/companies/search.json' with {type:'json'};

test('canonical company pages are first-class results before Investment, with one identity in both scopes', async () => {
  const {db} = await setup();
  const row = {id:'fx_nvidia',position:0,data:{name:'NVIDIA',ticker:'NVDA',country:'United States',description:'Fixture only'}};
  const doc = searchDoc('stocks',row);
  for(const scope of ['preview','full']) await db.prepare('INSERT INTO search_docs (scope,dataset,row_id,position,title,subtitle,names,haystack,tags,link) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(scope,...[doc.dataset,doc.row_id,doc.position,doc.title,doc.subtitle,doc.names,doc.haystack,doc.tags,doc.link]).run();
  for(const scope of ['preview','full']) for(const q of ['nvidia','NVDA','nvid']) {
    const result = await search(db,{scope,q});
    assert.equal(result.results[0].category,'companies');
    assert.equal(result.results[0].link,'/companies/nvidia/');
    assert.equal(result.categories.find(c=>c.id==='companies').count,1);
    assert.equal(result.results.filter(r=>r.link==='/companies/nvidia/').length,1);
    assert.equal(result.results[1].category,'stocks');
  }
  const filtered = await search(db,{scope:'preview',q:'nvidia',category:'companies',tags:'hq:united_states'});
  assert.equal(filtered.total,1);assert.equal(filtered.results[0].link,'/companies/nvidia/');
  assert.equal((await search(db,{scope:'preview',q:'nvidia',category:'stocks'})).results[0].category,'stocks');
  assert.equal((await search(db,{scope:'preview',q:'nvidia',tags:'hq:germany'})).total,0);
});

test('the same company is not duplicated when an older D1 company document also matches', async () => {
  const {db} = await setup();const p=profiles.documents.find(d=>d.link==='/companies/nvidia/');
  await db.prepare('INSERT INTO search_docs (scope,dataset,row_id,position,title,subtitle,names,haystack,tags,link) VALUES (?,?,?,?,?,?,?,?,?,?)').bind('full','companies',p.row_id,0,p.title,p.subtitle,p.names,p.haystack,p.tags,'company/'+p.row_id).run();
  const r=await search(db,{scope:'full',q:'nvidia'});
  assert.equal(r.results.filter(x=>x.category==='companies').length,1);assert.equal(r.results[0].link,p.link);
});

test('HTTP and the official MCP client receive the same canonical company result and Companies category', async () => {
  const ctx=await setup({companyDocuments:profiles.documents});
  const response=await ctx.call('GET','/v1/search?q=nvidia');assert.equal(response.status,200);const http=await response.json();
  assert.equal(http.results[0].category,'companies');assert.equal(http.results[0].link,'/companies/nvidia/');
  const {Client}=await import('@modelcontextprotocol/sdk/client/index.js');
  const {StreamableHTTPClientTransport}=await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
  const client=new Client({name:'company-search-test',version:'1.0.0'});
  const fetch=async(url,init={})=>ctx.call(init.method||'GET',new URL(url).pathname,{body:init.body,headers:Object.fromEntries(new Headers(init.headers).entries())});
  try {await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'),{fetch}));
    const result=await client.callTool({name:'search_catalogue',arguments:{query:'nvidia'}});
    assert.deepEqual(JSON.parse(result.content[0].text),http);
  } finally {await client.close();}
});
