import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {core,tariffRows,hireComparisons} from './insurance-air.mjs';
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
  assert.equal(rows.length,58);
  assert.equal(rows.filter(r=>r.premium!==null).length,57);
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

test('JULC rates keep alternative limits, paid hire, components and deductible apart',()=>{
  const annual=find('julc-liability');
  assert.equal(annual.length,15);
  for(const [i,level] of [1e8,5e8,1e9].entries()){
    const r=annual.filter(x=>x.limit===level);
    assert.deepEqual(r.map(x=>x.plan),['A','B','C','Rental B','Rental C']);
    assert.deepEqual(r.map(x=>x.premium),[
      [8900,10800,11900,13000,14300],[14400,17400,19300,20900,23200],[15500,20900,23300,25100,28000]
    ][i]);
    assert(r.every(x=>x.fee===null&&x.base===null&&x.pct===null&&x.source==='julc-liability'));
  }
  const eq=find('julc-hull');
  assert.deepEqual(eq.map(x=>x.pct),[9,12,16,18,24]);
  assert.deepEqual(eq.map(x=>x.premium),[45000,60000,80000,90000,120000]);
  assert(eq.every(x=>x.retention.includes('1%')&&x.premium===x.base*x.pct/100&&x.limit===null));
  assert.equal(eq.filter(x=>x.method==='Published example').length,1);
  assert(!rows.some(x=>x.record==='dpa-licence-cover'));
});

test('hire chart compares each programme with its own Plan B and leaves claims open',()=>{
  const hire=hireComparisons();
  assert.deepEqual(hire.map(x=>[x.programme,x.cover,x.standard,x.rental,x.increase.toFixed(1)]),[
    ['JULC','Liability',10800,13000,'20.4'],['DJI','Liability',7500,11250,'50.0'],
    ['JULC','Equipment',12,18,'50.0'],['DJI','Equipment',11,17,'54.5']
  ]);
  const chart=page.split('id="paid-hire"')[1].split('</figure>')[0];
  assert.equal(chart.match(/class="mr-index-row"/g).length,4);
  for(const x of hire){
    const row=chart.split(x.programme+' · '+x.cover+'</span><b>+')[1].split('</div>')[0];
    assert.equal(parseFloat(row),Number(x.increase.toFixed(1)));
    assert(row.includes('width="'+100*x.increase/60+'"'));
  }
  for(const ref of ['fos-food-use','fos-commute','dpa-use','dpa-licence','julc-liability','julc-hull']){
    assert(chart.includes(study.sources[ref].url));
  }
  for(const id of ['sydney-window','wallsend-survey','liverpool-training','orca-control']){
    const e=study.events.find(x=>x.id===id);
    assert(e.kind==='Incident'&&e.record===null&&e.settlement===null);
    assert(study.scenarios.find(s=>s.id===e.risk).events.includes(id));
  }
  assert.equal(study.histories.find(h=>h.id==='inspire-tasks').scope,'Model family');
  assert.equal(study.histories.find(h=>h.id==='orca-update').scope,'Single unit');
});

test('managed hire and operator repair concessions are not standalone premiums',()=>{
  const record=id=>book.records.find(r=>r.id===id);
  for(const id of ['roboready','ras-robotics','heliguy-hire','jp-net-liability','jp-net-repair','drosatsu-hire','flyuav-nz','keu-drone']){
    assert.equal(record(id).cost,null);
    assert.equal(find(id).length,0);
  }
  assert.equal(record('roboready').pricing,'Bundled');
  assert.match(record('roboready').scope,/GBP 1,750/);
  assert(study.g1Notes.people.roboready);
  assert.equal(record('aerial-hire').pricing,'Illustrative premium');
  assert.match(record('aerial-hire').gap,/more than GBP 1m/);
  assert.match(record('jp-net-repair').excess,/12,000/);
  assert.match(record('jp-net-liability').excess,/50,000/);
  assert.equal(record('flyuav-nz').limit,null);
  assert(page.includes('£1,750 a day') && page.includes('clause 9.1 requires more'));
  assert(page.includes(study.sources['net-wording'].url) && page.includes(study.sources['aerial-terms'].url));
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
