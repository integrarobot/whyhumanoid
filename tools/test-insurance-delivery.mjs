import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {periods,activity,deliveryExample} from './insurance-delivery.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const book=JSON.parse(read('./insurance-records.json'));
const {sources}=JSON.parse(read('./insurance-research.json'));
const html=read('../insurance/index.html');
const panel=html.slice(html.indexOf('id="motor-robots"'),html.indexOf('<h4>US premium growth'));
const close=(a,b)=>assert(Math.abs(a-b)<1e-8);

test('Serve activity preserves the different reporting periods and daily denominators',()=>{
  const {rows,quarters,recalc}=activity(sources);
  assert.deepEqual(rows.map(({days,active,hours})=>[days,active,hours]),[
    [90,812,10295],[91,792,9809],[92,917,11214],[181,811,10051],[273,842,10462]]);
  assert.equal(quarters.length,3);
  assert.equal(quarters.reduce((n,r)=>n+r.days*r.hours,0),2850857);
  close(recalc[0].active,145152/181);
  close(recalc[1].hours,2850857/273);
  assert.notEqual(Math.round(recalc[0].active),rows[3].active);
  assert.notEqual(Math.round(recalc[1].hours),rows[4].hours);
  assert.equal(recalc.length,2);
});
test('reported fleet metrics stay outside any estimate of insurance uptake',()=>{
  assert.match(panel,/15\.8%/);
  assert.match(panel,/14\.3%/);
  assert.match(panel,/about 802/);
  assert.match(panel,/10,443 hours a day/);
  assert.match(panel,/10,462/);
  assert.match(panel,/not explain the gaps/);
  assert.match(panel,/across services/);
  assert.match(panel,/neither the time spent moving nor how many robots had insurance/);
  assert(!panel.includes('$'));
  assert.equal((panel.match(/class="mr-fill"/g)||[]).length,3);
  assert(html.includes('href="#motor-robots"'));
  for(const name of ['uber-serve-framework','uber-serve-plan-2','serve-2024-k','serve-2026-q2-release','serve-2026-q3-release'])assert(panel.includes(sources[name].url));
});
test('a company disclosure differs from contract requirements for robots and support vehicles',()=>{
  const rows=book.records.filter(x=>x.id==='serve-product');
  assert.equal(rows.length,1);
  const [rec]=rows;
  assert.equal(rec.type,'Company filing');
  assert.equal(rec.pricing,'Unknown');
  assert.equal(rec.excess,null);
  assert.equal(rec.limit,null);
  assert.equal(rec.cost,null);
  assert(panel.includes(rec.source));
  const deploy=book.models.find(x=>x[4]===rec.id);
  assert.equal(deploy[5],rec.source);
  assert(deploy[2].includes('31 Dec 2025'));
  assert(panel.includes('Commercial auto liability applied to vehicles supporting that work.'));
  assert(panel.includes('before deployment'));
  assert(panel.includes('redacted'));
  assert(panel.includes('historical contract'));
  assert(panel.includes('product liability insurance'));
  assert.throws(()=>deliveryExample({sources,records:[{...rec,cost:'$1'}]}),{name:'AssertionError'});
});
test('rejects invented or out-of-scale metrics, overlapping quarter labels and mismatched releases',()=>{
  for(const [index,column,value] of [[0,0,'Q2'],[1,1,1],[2,3,-4],[2,4,0],[1,4,12001],[4,4,2.1],[4,5,'serve-2026-q2-release']]){
    const copy=structuredClone(periods);copy[index][column]=value;
    assert.throws(()=>activity(sources,copy));
  }
  const incorrect=structuredClone(sources);
  incorrect['serve-2026-q3-release'].url=incorrect['serve-2026-q2-release'].url;
  assert.throws(()=>activity(incorrect));
});
test('the public file distinguishes quarterly and year-to-date observations',()=>{
  const csv=read('../insurance/fleet-activity.csv').trimEnd().split('\n');
  assert.equal(csv.length,6);
  assert.equal(csv.filter(x=>x.includes('"quarter"')).length,3);
  assert.equal(csv.filter(x=>x.includes('"year to date"')).length,2);
  assert(csv[1].includes('"2026-01-01","2026-03-31"'));
  assert(csv[5].includes('"2026-01-01","2026-09-30"'));
  assert(csv.slice(1).every(row=>row.includes('"serve-product"')&&row.includes('Insured units and premium unknown.')));
  assert(panel.includes('./fleet-activity.csv'));
});
