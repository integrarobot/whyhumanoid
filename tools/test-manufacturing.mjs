import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readManufacturing, manufacturingProblems, fromWorkbook, HEADERS, renderManufacturing, manufacturingSummary, quantity } from './manufacturing.mjs';
const snap=readManufacturing();
const clone=()=>structuredClone(snap);
test('reviewed snapshot keeps the ten scopes, original units and null disclosures',()=>{
 assert.deepEqual(manufacturingProblems(snap),[]);
 assert.equal(new Set(snap.claims.map(c=>c.company_id)).size,10);
 assert.equal(snap.claims.length,19);
 const by=new Map(snap.claims.map(c=>[c.claim_id,c]));
 assert.equal(by.get('mfg_primebot_output').metric,'production_total');
 assert.equal(by.get('mfg_primebot_monthly_unverified').evidence,'third_party_unverified');
 assert.equal(by.get('mfg_primebot_monthly_unverified').unit,'robots/month');
 assert.equal(by.get('mfg_tesla_fremont').value,null);
 assert.equal(by.get('mfg_figure_cycle').unit,'hours/robot');
 assert.equal(by.get('mfg_agibot_output').value,20000);
});
test('unknown is never zero and plans cannot lose their attribution',()=>{
 for(const mutate of [s=>s.claims.find(c=>c.metric==='disclosure').value=0,s=>s.claims[0].value=-1,s=>s.claims[0].unit='robots/month',s=>s.claims.find(c=>c.metric==='unverified_claim').evidence='company_statement',s=>s.claims[1].source_url='javascript:alert(1)',s=>s.claims[1].company_path='/companies/wrong/',s=>s.claims.push(s.claims[0])]){
  const s=clone(); mutate(s);assert.ok(manufacturingProblems(s).length);
 }
});
test('strict optional tab, exact headers, source readback export is lossless',()=>{
 const fields=HEADERS.map(h=>h.toLowerCase().replaceAll(' ','_'));
 const rows=[HEADERS,...snap.claims.map(c=>fields.map(k=>c[k]??''))];
 assert.deepEqual(fromWorkbook({'Manufacturing Evidence':rows},snap.exported_at),snap);
 assert.equal(fromWorkbook({},snap.exported_at).claims.length,0);
 const bad=structuredClone(rows);bad[0][0]='ID';assert.throws(()=>fromWorkbook({'Manufacturing Evidence':bad},snap.exported_at));
});
test('company rendering separates production, disclosure and unverified claims; unknown coverage is explicit',()=>{
 const prime={id:'mfr_primebot',path:'/companies/primebot/'};
 const html=renderManufacturing(prime,snap);
 assert.match(html,/Cumulative production: 10,000 robots/);
 assert.match(html,/Unsubstantiated third-party claim: at least 10,000 robots\/month/);
 assert.match(html,/49 elapsed days/);
 assert.doesNotMatch(manufacturingSummary(prime,snap),/robots\/month/);
 assert.match(renderManufacturing({id:'missing',path:'/companies/missing/'},snap,{maker:true}),/does not mean the company has no capacity/);
 assert.equal(renderManufacturing({id:'missing',path:'/companies/missing/'},snap), '');
 const c=structuredClone(snap.claims[0]);c.facility='A & B';assert.match(renderManufacturing({id:c.company_id,path:c.company_path},{...snap,claims:[c]}),/A &amp; B/);
 assert.equal(quantity({...c,value:null}),'Not disclosed in this source');
});
test('all published company claims have exact routes, ids, sources and explicit scope',()=>{
 for(const c of snap.claims){
  const html=readFileSync(new URL(`../${c.company_path.slice(1)}index.html`,import.meta.url),'utf8');
  assert.match(html, /id="manufacturing"/);
  assert.ok(html.includes(c.source_url.replaceAll('&','&amp;')));
  if(c.metric!=='identity')assert.ok(html.includes(`id="${c.claim_id}"`));
 }
 const index=readFileSync(new URL('../companies/index.html',import.meta.url),'utf8');assert.match(index,/10 manufacturers, 18 dated manufacturing claims/);
});
