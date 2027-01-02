import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {checkMarket} from './insurance-market.mjs';
import {checkKorea} from './insurance-korea.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url));
const d=JSON.parse(read('tools/insurance-market.json'));
const {inputs,series,evidenceCsv,motorCsv}=globalThis.whyhumanoidMarket;
const a=d.observations.drones.korea, k=d.motor.korea;
const src=new Set(d.sources.map(s=>s.id));
const page=read('insurance/index.html').toString('utf8');
test('KIRI table 4 gives a three-year two-line estimate with payment counts',()=>{
  checkMarket(d,d.date);
  assert.deepEqual(a.annual.map(y=>Object.values(y)),[
    [2022,6280,6974,158,429],[2023,11098,9411,255,740],[2024,12381,12777,424,1660]
  ]);
  assert.equal((100*(12777/6974-1)).toFixed(1),'83.2');
  assert.equal((100*(12381/6280-1)).toFixed(1),'97.1');
  assert.equal((100*(1-12777*6280/(12381*6974))).toFixed(1),'7.1');
  assert.equal(a.reports.accidentReports,25);
});
test('KIRI table 5 retains source shares, totals and missing counts',()=>{
  assert.deepEqual(a.products.map(t=>[t.contracts,t.premiumKrwM,t.paidKrwM,t.reportedPaidPct]),[[8074,5737,82,5],[4307,7040,1578,95]]);
  assert.equal((100*1578/1660).toFixed(2),'95.06');
  for(const row of a.products)assert(!('payments' in row));
  const out=evidenceCsv(d).split('\r\n').filter(line=>line.startsWith('"krkiri",'));
  assert.equal(out.length,21);
  assert.equal(out.filter(l=>l.includes('Both products payments')).length,3);
  assert.equal(out.filter(l=>l.includes('Agricultural machinery payments')).length,0);
  assert.equal(out.filter(l=>l.includes('Drone accident reports')).length,1);
});
test('FSS units convert in hundreds of KRW million and match the underwriting result',()=>{
  assert.deepEqual(k.annual.map(v=>v.directKrwM/100),[163778,168165,166655,175160,195510,202774,207674,210484,206641,202890]);
  assert.deepEqual(k.annual.map(v=>v.underwritingKrwM/100),[-3418,266,-7237,-16445,-3799,3981,4780,5539,-97,-7080]);
  assert.equal(k.annual.filter(y=>y.combinedPct>100).length,6);
  assert.deepEqual(k.annual.slice(-2).map(v=>[v.investmentKrwM,v.totalKrwM]),[[598800,589100],[803100,95100]]);
  assert.equal((a.annual.at(-1).premiumKrwM*1000/k.annual.at(-2).directKrwM).toFixed(2),'0.62');
});
test('company totals reconcile on premium and signed results without combining channels',()=>{
  const text=motorCsv(d);
  const out=text.split('\r\n').filter(line=>line.startsWith('"krfss25",'));
  assert.equal(out.length,184);
  assert.equal(out.filter(l=>l.includes('motor_market')).length,54);
  assert.equal(out.filter(l=>l.includes('motor_channels')).length,22);
  assert.equal(out.filter(l=>l.includes('motor_Carrot_Jan_Sep')).length,3);
  assert.equal(out.filter(l=>l.includes('platformPct')).length,2);
  assert.equal(out.filter(l=>l.endsWith(',-708000')).length,1);
  assert.deepEqual(k.firms.map(f=>f.annual.at(-1).underwritingKrwM/100),[-1461,-926,-792,-666,-597,-702,-179,-71,-362,-400,-441,-483]);
  for(const y of [2023,2024,2025]){
    const v=k.annual.find(z=>z.year===y);
    for(const key of ['underwritingKrwM','directKrwM']){
      assert.equal(k.firms.reduce((s,f)=>s+f.annual.find(p=>p.year===y)[key],0),v[key]);
    }
  }
});
test('fail on double counts, swapped measures, missing links and unreconciled amounts',()=>{
  for(const change of [
    (a,k)=>a.annual[2].contracts++, (a,k)=>a.products[1].paidKrwM++,
    (a,k)=>a.products[0].payments=25, (a,k)=>a.products[0].reportedPaidPct=95,
    (a,k)=>k.annual[8].totalKrwM=598100, (a,k)=>k.annual[0].combinedPct=99,
    (a,k)=>k.distribution[1].platformPct=0, (a,k)=>k.firms[0].annual[0].directKrwM++,
    (a,k)=>k.firms[1].annual[2].underwritingKrwM*=-1,(a,k)=>k.source='missing'
  ]){
    const c=structuredClone(d);
    change(c.observations.drones.korea,c.motor.korea);
    assert.throws(()=>checkKorea(c,src));
  }
  for(const key of ['krkiri','krfss24','krfss25']){
    const ids=new Set(src);ids.delete(key);assert.throws(()=>checkKorea(d,ids));
  }
});
test('separate audit data cannot change the forward five-segment projection',()=>{
  const x=structuredClone(d);
  delete x.observations.drones.korea;delete x.motor.korea;x.version=6;
  for(let i=0;i<3;i++)assert.deepEqual(series(inputs(x,i)),series(inputs(d,i)));
  for(const [fn,id] of [[motorCsv,'krfss25'],[evidenceCsv,'krkiri']]){
    assert.equal(fn(d).split('\r\n').filter(l=>!l.startsWith('"'+id+'",')).join('\r\n'),fn(x));
  }
});
test('both charts have offline labels and accessible data tables',()=>{
  for(const id of ['korea-drones','korea-motor']){
    assert.equal(page.split('id="'+id+'"').length,2);
    assert(page.includes('href="#'+id+'"'));
  }
  assert.equal(page.split('data-kr-year=').length-1,10);
  assert.equal(page.split('data-kr-mix=').length-1,3);
  for(const text of ['₩0.62 per ₩1,000','95.06%','₩708.0bn','₩95.1bn','₩589.1bn','₩598.1bn','Two drone products combined','Carrot covers January']){
    assert(page.includes(text),text);
  }
  for(const s of d.sources.filter(r=>['krkiri','krfss25','krfss24'].includes(r.id)))assert(page.includes('href="'+s.url+'"'));
});
test('version 7 archive keeps fourteen CSV files with a model and guide',()=>{
  const name='robot-insurance-data-2026-12-31-v7-r2.zip',zip=read('insurance/'+name);
  assert.equal(zip.length,151025);
  assert.equal(zip.readUInt16LE(zip.length-12),16);
  assert.equal(createHash('sha256').update(zip).digest('hex'),'94de8fa88e0eef0f15826ac789f346d4e3ca8aa3857f69f52154ee7e2ae00a58');
  if(page.includes('href="./'+name+'"'))assert(page.includes('Model 7 · Revision 2 · 151 KB · 14 CSV files'));
});
