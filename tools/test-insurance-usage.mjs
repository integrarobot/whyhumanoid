import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {usageRows,usageFile} from './insurance-usage.mjs';
const read=file=>readFileSync(new URL('../'+file,import.meta.url));
const {bill,defaults,explain,exportRows}=globalThis.whyhumanoidUsage;
const {records}=JSON.parse(read('tools/insurance-records.json'));
const study=JSON.parse(read('tools/insurance-research.json'));
const page=read('insurance/index.html').toString('utf8');
test('the usage worksheet reports both endpoints and the first strictly cheaper whole day',()=>{
  const s=explain(defaults);
  assert.deepEqual([s.low,s.high,s.tie,s.first],[55000,70000,80,81]);
  assert.match(s.headline,/reverse/);
  assert.equal(s.widths[2],100);
  assert.equal(s.widths[0],92.86);
  assert.match(s.detail,/\$100 less.*\$50 more/);
  assert.match(explain({...defaults,logged:80,unknown:0}).detail,/same as/);
  assert.match(explain({...defaults,unknown:20}).headline,/same or less/);
  assert.match(explain({...defaults,logged:80}).headline,/same or less/);
});
test('all crossovers agree with enumerating the actual prices for 366 possible day counts',()=>{
  for(const flat of [1,65000,65001,100000000])for(const base of [0,1,65000,65001,100000000])for(const day of [0,1,7,500,700,1000000]){
    const v={...defaults,flat,base,day};
    const s=bill(v);
    const all=Array.from({length:366},(_,i)=>({i,val:base+i*day}));
    assert.equal(s.first,all.find(x=>x.val>flat)?.i??null);
    assert.equal(s.tie,day===0?null:all.find(x=>x.val===flat)?.i??null);
    assert(s.low<=s.high&&s.widths.every(x=>x>=0&&x<=100));
    assert(Math.max(...s.widths)===100);
  }
  assert.equal(bill({...defaults,flat:36500,base:0,day:100}).tie,365);
  assert.equal(bill({...defaults,flat:36500,base:0,day:100}).first,null);
  assert.equal(bill({...defaults,flat:1,base:1,day:1}).tie,0);
});
test('do not publish a bill for impossible or incomplete inputs',()=>{
  for(const item of [{logged:366},{logged:100,unknown:266},{unknown:-1},{base:-1},{day:-1},{day:1000001},
    {base:Infinity},{flat:0},{day:0.5},{logged:null},{logged:2.5},{unknown:NaN},{flat:100000001}]){
    const v={...defaults,...item};
    assert.equal(explain(v),null);
    assert.throws(()=>exportRows(v));
  }
  assert.equal(bill({...defaults,logged:365,unknown:0}).high,207500);
});
test('each exported row is auditable to the cent and flags the unresolved days',()=>{
  const model={...defaults,logged:70,unknown:7,day:498,base:25951,flat:64301};
  const text=exportRows(model).trimEnd().split('\n');
  assert.equal(text.length,367);
  for(let i=0;i<366;i++){
    const row=text[i+1].split(',');
    assert.equal(row.length,12);
    assert.equal(+row[8],i);
    assert.equal(row[9],((25951+i*498)/100).toFixed(2));
    assert.equal(row[10],((25951+i*498-64301)/100).toFixed(2));
    assert.equal(row[11],i>=70&&i<=77?'yes':'no');
  }
});
test('mileage, fleet size, quoted alternatives and time blocks are distinct from paid prices',()=>{
  const items=usageRows();
  assert.equal(items.length,15);
  assert.deepEqual(items.filter(x=>x[5]==='EUR').map(x=>x[7]),[92,92,116,92]);
  assert.deepEqual(items.filter(x=>x[5]==='USD').map(x=>x[7]),[14,62,750,25,108,1131]);
  assert.deepEqual(items.filter(x=>x[5]===null).map(x=>x[7]),[null,150,40,743,4]);
  assert.equal(items.filter(x=>x[1]==='fr-automower-pro').length,2);
  assert.equal(records.filter(x=>x.id==='fr-automower-pro').length,1);
  assert.equal(records.find(x=>x.id==='fr-pool-lease').cost,null);
  for(const item of items)assert(study.sources[item.at(-1)]);
  const changed=structuredClone(records);
  changed.find(x=>x.id==='fr-automower-pro').cost='€92 / year';
  assert.throws(()=>usageFile(changed,study.sources,()=>true));
});
test('the public lease records a decision and contingent duties without creating a paid claim',()=>{
  const lease=study.histories.find(x=>x.id==='gueugnon');
  assert.equal(lease.steps.length,4);
  assert.equal(lease.events.length,0);
  assert.equal(lease.risk,'handover');
  assert(!study.events.some(x=>x.record==='fr-pool-lease'));
  for(const id of ['handover','missing-log']){
    assert(study.profiles.find(r=>r.id==='hire').risks.includes(id));
    assert(study.scenarios.find(s=>s.id===id).refs.length>=2);
  }
  for(const id of ['usage-pricing','rental-terms','history-gueugnon','risk-handover','risk-missing-log']){
    assert.equal(page.split('id="'+id+'"').length,2);
    assert(page.includes('href="#'+id+'"'));
  }
  assert(page.includes('href="./usage-prices.csv" download'));
  assert(page.includes('80 days')&&page.includes('81 days')&&page.includes('26.1%'));
});
test('the December usage supplement is immutable and leaves the original downloads intact',()=>{
  const name='robot-insurance-data-2026-12-31-v6-r2.zip';
  const zip=read('insurance/'+name);
  assert.equal(zip.length,145571);
  assert.equal(zip.readUInt16LE(zip.length-12),16);
  assert.equal(createHash('sha256').update(zip).digest('hex'),'b8d2f7bafbfc3e3426a0f9bdcff9f9a8de23ed3bf857adf1c3b31674ab06a88b');
  if(page.includes('href="./'+name+'"'))assert(page.includes('Model 6 · Revision 2 · 146 KB · 14 CSV files'));
});
