import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setup} from './helpers.js';
import {search, searchDoc} from '../src/search/index.js';
import {norm} from '../src/search/normalize.js';
import profiles from '../../data/companies/search.json' with {type:'json'};
import {publicModel} from '../../tools/build-pages.mjs';

test('every public company name, advertised alias, Investment name and ticker leads to its main profile in both scopes', async () => {
  const {db}=await setup(), model=publicModel(), cases=new Map();
  const add=(q,c)=>{if(!q?.trim())return;const key=norm(q);if(!cases.has(key))cases.set(key,{q,paths:new Set()});cases.get(key).paths.add(c.path);};
  for(const c of model.companies){
    add(c.name,c);
    for(const alias of profiles.documents.find(d=>d.row_id===c.id).names.split('|').filter(Boolean))add(alias,c);
    for(const row of c.listings??[]){add(row.name,c);add(row.ticker,c);}
  }
  const stocks=JSON.parse(readFileSync(new URL('../../data/preview/stocks.json',import.meta.url),'utf8')).rows;
  for(const [i,row] of stocks.entries()){
    const d=searchDoc('stocks',{id:'coverage_'+i,position:i,data:row});
    for(const scope of ['preview','full'])await db.prepare('INSERT INTO search_docs (scope,dataset,row_id,position,title,subtitle,names,haystack,tags,link) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(scope,...[d.dataset,d.row_id,d.position,d.title,d.subtitle,d.names,d.haystack,d.tags,d.link]).run();
  }
  for(const scope of ['preview','full'])for(const {q,paths}of cases.values()){
    const r=await search(db,{scope,q}), first=r.results[0];
    assert.equal(first?.category,'companies',`${scope}: ${q}`);
    assert(paths.has(first.link),`${scope}: ${q} led to ${first.link}`);
    assert.equal(new Set(r.results.map(x=>x.category+'|'+x.id)).size,r.results.length,`${scope}: duplicate result for ${q}`);
  }
  // Restoring a known ticker must not turn every stopword into a catalogue-wide query.
  assert.equal((await search(db,{scope:'preview',q:'of'})).total,0);
  const filtered=await search(db,{scope:'preview',q:'DE',category:'stocks'});
  assert.equal(filtered.results[0]?.category,'stocks');
  assert(filtered.results[0].title.includes('Deere'));
});
