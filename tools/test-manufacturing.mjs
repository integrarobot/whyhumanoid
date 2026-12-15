import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readManufacturing, manufacturingProblems, fromWorkbook, HEADERS, renderManufacturing, manufacturingSummary, quantity } from './manufacturing.mjs';
const snap=readManufacturing();
const clone=()=>structuredClone(snap);
test('reviewed snapshot preserves the initial ten scopes and expands coverage, original units and null disclosures',()=>{
 assert.deepEqual(manufacturingProblems(snap),[]);
 assert.ok(new Set(snap.claims.map(c=>c.company_id)).size > 10);
 assert.ok(snap.claims.length > 19);
 const by=new Map(snap.claims.map(c=>[c.claim_id,c]));
 assert.equal(by.get('mfg_primebot_output').metric,'production_total');
 assert.equal(by.get('mfg_primebot_monthly_unverified').evidence,'third_party_unverified');
 assert.equal(by.get('mfg_primebot_monthly_unverified').unit,'robots/month');
 assert.equal(by.get('mfg_tesla_fremont').value,null);
 assert.equal(by.get('mfg_figure_cycle').unit,'hours/robot');
 assert.equal(by.get('mfg_agibot_output').value,20000);
});
test('unknown is never zero and plans cannot lose their attribution',()=>{
 for(const mutate of [s=>s.claims.find(c=>c.metric==='disclosure').value=0,s=>s.claims[0].value=-1,s=>s.claims[0].unit='robots/fortnight',s=>s.claims.find(c=>c.metric==='unverified_claim').evidence='company_statement',s=>s.claims[1].source_url='javascript:alert(1)',s=>s.claims[1].company_path='/companies/wrong/',s=>s.claims.push(s.claims[0])]){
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
 const index=readFileSync(new URL('../companies/index.html',import.meta.url),'utf8');assert.ok(index.includes(`${new Set(snap.claims.map(c=>c.company_id)).size} manufacturers, ${snap.claims.filter(c=>c.metric!=='identity').length} sourced manufacturing claims`));
});
test('expanded sources keep plans, original rates, unknown dates and product scopes distinct',()=>{
 const by=new Map(snap.claims.map(c=>[c.claim_id,c]));
 assert.equal(by.get('mfg_feather_capacity').unit,'robots/month');
 assert.equal(by.get('mfg_feather_expansion').metric,'capacity_target');
 assert.equal(by.get('mfg_robros_output').metric,'production_total');
 assert.equal(by.get('mfg_robros_output').value,36);
 assert.equal(by.get('mfg_xpeng_cycle_target').metric,'cycle_time_target');
 // 15 Dec 2026: XPENG reported the lines commissioned and the first unit on 8 Sep 2026; the cadence is still a target.
 assert.equal(by.get('mfg_xpeng_cycle_target').facility_status,'ramping');
 assert.equal(by.get('mfg_robotis_production_target').metric,'production_target');
 assert.equal(by.get('mfg_neura_delivery_target').metric,'shipments_target');
 assert.equal(by.get('mfg_astribot_combined').unit,'robots');
 assert.match(by.get('mfg_astribot_combined').period,/not specified/);
 assert.equal(by.get('mfg_kivnon_output').as_of,'');
 assert.equal(by.get('mfg_addverb_valley').as_of,'2023');
 assert.match(by.get('mfg_aimoga_dog_capacity').models,/not Mornine/);
 assert.match(by.get('mfg_genisom_output').models,/quadrupeds/);
 assert.match(by.get('mfg_holiday_seongsu').limitations,/unfinished/);
 const k=by.get('mfg_kivnon_rate');assert.equal(quantity(k),'approximately 1,000 robots/year');
 assert.match(renderManufacturing({id:k.company_id,path:k.company_path},snap),/Not dated in source/);
 for(const field of ['as_of','source_date']){const s=clone();s.claims[0][field]='2026-99';assert.ok(manufacturingProblems(s).length);}
});
