import test from 'node:test';
import '../insurance/market.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {householdExample,repairSplit} from './insurance-households.mjs';

const load=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const records=JSON.parse(load('./insurance-records.json')).records;
const page=load('../insurance/index.html');
const {sources,events}=JSON.parse(load('./insurance-research.json'));
const suppliers=['if-sweden-mower','folksam-mower'];
const model=()=>({
  record:structuredClone(Object.fromEntries(records.map(x=>[x.id,x]))),
  sources:structuredClone(sources),
  src:id=>sources[id].name,
  recordLink:id=>id
});

test('removing all separately priced consumer cover changes only its own contribution',()=>{
  const text=page.match(/<div[^>]*id="market-size"[^>]*>|<section[^>]*id="market-size"[^>]*>/);
  assert(text);
  assert.match(page,/2035 working total falls by \$116m to \$1\.43bn/);
  assert.match(page,/href="#mower-cover">Compare two Swedish home policies/);
  const db=JSON.parse(load('./insurance-market.json'));
  const {inputs,estimate}=globalThis.whyhumanoidMarket;
  const working=inputs(db,1);
  assert.equal(working[3].id,'consumer');
  const full=estimate(working,2035);
  const reduced=estimate(working.map(group=>group.id==='consumer'?{...group,take35:0}:group),2035);
  assert(Math.abs(reduced.premium-(full.premium-full.rows[3].premium))<.00001);
  assert.equal(Math.round((full.premium-reduced.premium)/1e6),116);
  assert.equal((reduced.premium/1e9).toFixed(2),'1.43');
});

test('both home policies can cover a mower without an attributable premium',()=>{
  const mock=model();
  for(const id of suppliers){
    const row=mock.record[id];
    assert.equal(row.market,'Sweden');
    assert.equal(row.cost,null);
    assert.equal(row.pricing,'Bundled');
    assert(!events.some(e=>e.record===id));
    const wrong=model();
    wrong.record[id].cost='SEK 1,800';
    assert.throws(()=>householdExample(wrong));
    assert(page.includes('data-open="'+id+'"'));
  }
  assert.equal(mock.record['if-sweden-mower'].excess,null);
  assert.match(mock.record['if-sweden-mower'].scope,/theft of an unlocked mower/);
  const wrong=model();
  wrong.record['folksam-mower'].limit='SEK 80,000';
  assert.throws(()=>householdExample(wrong));
});

test('an accepted repair splits once and the owner never pays more than the repair',()=>{
  for(const [bill,excess,owner,payment] of [[3000,1800,1800,1200],[3000,900,900,2100],[900,900,900,0],[150,1800,150,0],[0,900,0,0],[3000,0,0,3000]]){
    assert.deepEqual(repairSplit(bill,excess),{owner,payment});
    assert.equal(owner+payment,bill);
  }
  for(const n of [NaN,-1,Infinity,'900',null])assert.throws(()=>repairSplit(3000,n));
  assert.match(page,/<td>1,800<\/td><td>1,200<\/td>/);
  assert.match(page,/<td>900<\/td><td>2,100<\/td>/);
});

test('the lightning series retains its thresholds and distinguishes the populations',()=>{
  const {csv,html}=householdExample(model());
  assert.equal(load('../insurance/mower-claims.csv'),csv);
  const [header,...body]=csv.trim().split('\n').map(s=>s.split(','));
  assert.equal(header.length,9);
  assert(body.every(row=>row.length===header.length && row[8].startsWith('https://nyhetsrum.folksam.se/')));
  assert.deepEqual(body.map(row=>[+row[2],+row[5],row[6]]),[[2015,14,'about'],[2017,25,'one quarter'],[2019,38,'reported'],[2020,39.3,'reported'],[2021,44,'over']]);
  assert.match(body[3][7],/homeowners/);
  assert.equal(new Set(body.map(r=>r[8])).size,3);
  assert.equal((html.match(/<svg /g)||[]).length,3);
  assert(html.includes('&gt;44%') && html.includes('≈14%'));
  assert(!csv.includes('NOK') && !csv.includes('SEK') && !csv.includes('premium'));
  assert(page.includes('href="./mower-claims.csv" download'));
  for(const id of ['folksam-2018','folksam-2021','folksam-2022','if-loss','if-terms','folksam-claims']){
    assert(page.includes(sources[id].url.replaceAll('&','&amp;')));
  }
  const bad=model();
  bad.sources['folksam-2022'].url='https://invalid.example/';
  assert.throws(()=>householdExample(bad));
});
