import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {accountSizes,fleetFile,fleetExamples} from './insurance-fleet.mjs';
const read=f=>readFileSync(new URL(f,import.meta.url));
const study=JSON.parse(read('./insurance-research.json'));
const page=read('../insurance/index.html').toString('utf8');
test('the first Jinan account is a dated interview and cannot be priced as the Shanghai collision',()=>{
 const incident=study.events.find(x=>x.id==='jinan-fair');
 assert.equal(incident.reported,'2026-04-21');
 assert.equal(incident.risk,'fall');
 assert(incident.refs.includes('jinan-rental'));
 assert(!incident.refs.includes('picc'));
 if(incident.kind==='Incident' && incident.checked==='2026-12-31'){
   assert.deepEqual([incident.occurred,incident.settlement,incident.record,incident.repair,incident.retained,incident.downtime],Array(6).fill(null));
   assert(!/unitree|\\bG1\\b|picc/i.test(incident.robot+incident.evidence+incident.impact));
 }
 const fall=study.scenarios.find(x=>x.id==='fall');
 assert(fall.events.includes('jinan-fair') && fall.events.includes('shanghai'));
 const history=study.histories.find(x=>x.id==='g1');
 assert(!history.events.includes('jinan-fair'));
 assert(history.steps.some(s=>s.ref==='pedaily-hire' && s.when==='Apr 2025'));
});
test('fleet reports and targets stay distinct from the number of contracts',()=>{
 const a=accountSizes(study.sources);
 assert.deepEqual(a.map(r=>r.size),[4,5,7,11,20]);
 assert.equal(a[0].url,a[4].url); assert.equal(a[0].date,a[4].date);
 assert.match(a[4].scope,/ambition/);assert.match(a[1].scope,/purchased/);
 assert.equal(a[2].url,a[3].url);
 assert(a[2].scope.includes('Five robot dogs excluded') && a[3].scope.includes('Eight robot dogs excluded'));
 assert.equal(new Set(a.map(r=>r.url)).size,3);
 assert.throws(()=>accountSizes({}));
});
test('whole contracts break even before the conversion assumption is applied',()=>{
 const a=accountSizes(study.sources);
 assert.deepEqual(a.map(r=>r.wins),[291,233,167,106,59]);
 assert.deepEqual(a.map(r=>r.reach),[1164,932,668,424,236]);
 assert.deepEqual(a.map(r=>-r.contribution),[41400,39250,34950,26350,7000]);
 for(const r of a){
  assert.equal(50*r.size,r.bound);
  assert.equal(r.fee,78*r.bound);
  assert.equal(r.unit,43);
  const net=x=>Math.floor(x/4)*r.size*r.unit-50000;
  assert(net(r.reach)>=0 && net(r.reach-1)<0);
 }
});
test('the published size comparison stays readable without scripting and uses positive cost gaps',()=>{
 for(const v of ['$39,250','$34,950','$26,350','$162,500','$227,500'])assert(page.includes(v));
 assert(page.includes('id="fleet-size"') && page.includes('id="case-jinan-fair"'));
 assert(page.includes('href="#case-jinan-fair"') && page.includes('id="fleet-calculations"'));
 assert.equal([...page.matchAll(/data-fleet-size=/g)].length,fleetExamples.length);
 const g=fleetFile(study.sources,(name,headers,cols,rows)=>({name,cols,rows}));
 assert.equal(g.name,'fleet-size.csv');assert.equal(g.rows.length,5);
 assert(g.rows.every(row=>row.length===g.cols.length && row[g.cols.indexOf('shortfall_usd')]>0));
});
test('the fleet supplement has a permanent archive, independent of the current selection',()=>{
 const name='robot-insurance-data-2026-12-31-v7-r3.zip';
 assert.equal(createHash('sha256').update(read('../insurance/'+name)).digest('hex'),'3fc59c96590476d5cdb09587c1f034cd7316afdbb59e434cdc2bfe1d7abd0a8d');
 if(page.includes('href="./'+name+'"'))assert(page.includes('Model 7 · Revision 3 · 153 KB · 15 CSV files'));
});
