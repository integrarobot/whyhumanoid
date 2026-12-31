import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {core,tariffRows} from './insurance-air.mjs';
import {checkMarket} from './insurance-market.mjs';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const book=JSON.parse(read('./insurance-records.json'));
const study=JSON.parse(read('./insurance-research.json'));
const market=JSON.parse(read('./insurance-market.json'));
const page=read('../insurance/index.html');
const {evidenceCsv,motorCsv,inputs,series}=globalThis.whyhumanoidMarket;
const rows=tariffRows();
const find=id=>rows.filter(r=>r.record===id);

test('one optional rental fee, independent annual prices and a single subsidy per county example',()=>{
  assert.equal(rows.length,38);
  assert.equal(rows.filter(r=>r.premium!==null).length,37);
  assert.equal(rows.filter(r=>r.fee!==null).length,1);
  assert.equal(find('shimonoseki')[0].premium,null);
  assert.equal(find('shimonoseki')[0].fee,11000);
  for(const r of rows){
    assert(book.records.some(rec=>rec.id===r.record));
    assert(page.includes(study.sources[r.source].url));
    assert((r.premium===null)!==(r.fee===null));
    assert.equal(r.subsidy!==null,r.record==='haiyan');
    if(r.record==='haiyan'){
      assert.equal(r.premium,(r.base||r.limit)*r.pct/100);
      assert.equal(r.subsidy,r.premium/2);
    }
  }
  assert.deepEqual(find('haiyan').map(r=>r.premium),[1600,300,600,900]);
  assert.equal(new Set(rows.map(r=>[r.record,r.cover,r.plan,r.limit].join('|'))).size,rows.length);
});

test('compare rental with the same liability limit, distinguish equipment rates and preserve component rounding',()=>{
  const rc=find('dji-liability');
  assert.equal(rc.length,18);
  for(const plan of ['B','C'])for(const limit of [100000000,500000000,1000000000]){
    const get=p=>rc.find(r=>r.plan===p&&r.limit===limit).premium;
    assert.equal(get(plan)*1.5,get('Rental '+plan));
  }
  const eq=find('dji-hull');
  assert.deepEqual(eq.filter(r=>r.base===200000).map(r=>r.premium),[16000,22000,28000,34000,42000]);
  assert.deepEqual(eq.filter(r=>r.base===1955000).map(r=>r.premium),[140760,193540]);
  assert.deepEqual(find('kyoei-liability').map(r=>r.premium),[10720,9010,14050,11790,15950,13370]);
  assert.deepEqual(find('kyoei-hull').map(r=>r.premium),[88500,82500]);
});

test('renewal grade and within-year deductible are independent',()=>{
  assert.deepEqual([1,2,3,4].map(i=>core(400000,0,i)),[400000,300000,250000,250000]);
  assert.deepEqual([1,2,3].map(i=>core(400000,3,i)),[200000,150000,125000]);
  assert.deepEqual([-10,-1,0,1,2,3,4,5,6].map(g=>core(200000,g,2)),[100000,100000,100000,70000,60000,50000,40000,30000,30000]);
  assert.equal(core(90000,1,3),0);
  for(const args of [[400000,7,1],[1,-11,2],[-1,0,1],[1000,1,0]])assert.throws(()=>core(...args));
});

test('preserve the two drone denominators and exclude them from the five priced segments',()=>{
  const raw=evidenceCsv(market).trim().split('\r\n');
  assert.equal(raw.filter(r=>/^"(caac24|caac25|pingair)"/.test(r)).length,5);
  assert(page.includes('CNY 321.54 per registration'));
  const clone=structuredClone(market);
  clone.observations.drones.china2024.premiumCnyM*=2;
  for(let i=0;i<3;i++)assert.deepEqual(series(inputs(market,i)),series(inputs(clone,i)));
  clone.observations.drones.china2024.registered=0;
  assert.throws(()=>checkMarket(clone,market.date));
});

test('UK quarters keep accidental damage separate from all claims and exclude missing values',()=>{
  const raw=motorCsv(market).trim().split('\r\n').filter(l=>l.startsWith('"abi26'));
  assert.equal(raw.length,11);
  assert.equal(raw.filter(l=>l.includes('"average_claim"')).length,2);
  assert(raw.some(l=>l.includes('"motor_Q1","accidental_damage","GBP",3699')));
  assert(!raw.some(l=>l.includes('"motor_Q1","average_claim"')));
  assert(!raw.some(l=>l.includes('null')));
  for(const key of ['averageClaimGbp','windscreenGbp','accidentalDamageGbp']){
    const clone=structuredClone(market);clone.motor.uk2026[0][key]=0;
    assert.throws(()=>checkMarket(clone,market.date));
  }
});
