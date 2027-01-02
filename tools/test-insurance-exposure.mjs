import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {example,illustrations,lossFile} from './insurance-exposure.mjs';
const read=n=>readFileSync(new URL(n,import.meta.url));
const db=JSON.parse(read('./insurance-research.json'));
const cover=JSON.parse(read('./insurance-records.json')).records;
const page=read('../insurance/index.html').toString('utf8');
test('earned robot-years include covered units without a loss and partial years',()=>{
 const rows=illustrations();
 assert.deepEqual(rows.map(x=>[x.full,x.half,x.months,x.years]),[[120,0,1440,120],[60,60,1080,90],[0,120,720,60]]);
 assert.deepEqual(rows.map(x=>x.unit),[50,6000/90,100]);
 assert.deepEqual(rows.map(x=>x.severity),[1500,1500,1500]);
 assert.deepEqual(rows.map(x=>x.frequency),[400/120,400/90,400/60]);
 for(const x of rows)assert(Math.abs(x.frequency*x.severity/100-x.unit)<1e-10);
 assert.deepEqual([example(3,1,0,0).severity,example(3,1,0,0).frequency,example(3,1,0,0).unit],[null,0,0]);
 assert.equal(example(1,1,2,150).frequency,400);
});
test('impossible periods and inconsistent payments do not produce costs',()=>{
 for(const args of [[-1,0,0,0],[0,0,1,1],[1,.5,1,1],[1,2,1,1],[120,0,0,50],[120,0,4,0],[120,0,-1,200],[120,60,2,NaN],[120,60,2,Infinity]])assert.throws(()=>example(...args));
});
test('the 2024 payment stays distinct from 2025 renewal and the research humanoids',()=>{
 const e=db.events.find(e=>e.id==='tongzhou'),h=db.histories.find(x=>x.id==='tongzhou-tugs');
 assert.equal(e.kind,'Paid claim');assert.equal(e.reported,'2025-11-25');
 assert.equal(e.settlement.amount,3000);assert.equal(e.settlement.currency,'CNY');
 assert(e.refs.includes('tongzhou-news')&&e.refs.includes('tongzhou-print'));
 assert.equal(cover.find(x=>x.id==='wuhan').source,db.sources['tongzhou-news'].url);
 assert.equal(h.scope,'Fleet');assert(h.events.includes(e.id));
 if(e.checked==='2026-12-31'){
  assert.deepEqual([e.record,e.repair,e.retained,e.downtime,e.occurred],Array(5).fill(null));
  assert.deepEqual(h.records,[]);
  assert.deepEqual(h.steps.map(x=>x.when),['Date not given','Late 2024','Early 2025']);
  assert(h.steps[2].entry.includes('more than 60'));
  assert(!/PICC|5,000|1,600/.test(JSON.stringify([e,h])));
 }
});
test('the factory risk links the reported payment and a separate eligibility example',()=>{
 const risk=db.scenarios.find(x=>x.id==='site-property');
 assert(risk.events.includes('tongzhou')&&risk.records.includes('juzhibao'));
 assert(!risk.records.includes('wuhan'));
 for(const id of ['business','fleet','maker'])assert(db.profiles.find(p=>p.id===id).risks.includes(risk.id));
 assert(risk.refs.includes('jzb-products')&&risk.refs.includes('jzb-faq'));
 for(const id of ['loss-exposure','loss-math','tongzhou-comparison','case-tongzhou','history-tongzhou-tugs','risk-site-property'])assert.equal(page.split('id="'+id+'"').length,2);
});
test('the downloadable example never treats real losses or renewals as exposure',()=>{
 const a=lossFile((name,title,cols,rows)=>({name,title,cols,rows}));
 assert.equal(a.name,'claim-exposure.csv');assert.equal(a.rows.length,3);assert.equal(a.cols.length,12);
 assert(a.rows.every(r=>r[0].startsWith('Hypothetical')&&r[1]===120&&r[6]===4&&r[7]===6000&&r[11].endsWith('#loss-exposure')));
 assert.equal([...page.matchAll(/data-robot-years=/g)].length,3);
 assert(page.includes('90 robot-years')&&page.includes('4.44 paid claims')&&page.includes('$66.67'));
});
test('the factory and exposure edition preserves the public sources and 16 tables',()=>{
 const name='robot-insurance-data-2026-12-31-v7-r4.zip',b=read('../insurance/'+name);
 assert.equal(b.readUInt16LE(b.length-12),18);
 assert.equal(createHash('sha256').update(b).digest('hex'),'514890a9f2ef41c7c3c891c8a44835fadeae7cc8012225ea5606036c2d5a2e98');
 if(page.includes('id="mk-archive" href="./'+name+'"')){
   assert(page.includes('Model 7 · Revision 4 · 155 KB · 16 CSV files'));
   for(const rev of [2,3]){
     const file='robot-insurance-data-2026-12-31-v7-r'+rev+'.zip';
     const prior=read('../insurance/'+file);
     assert.equal(prior.readUInt16LE(prior.length-12),14+rev);
     assert(page.includes('href="./'+file+'" title="Model 7 · Revision '+rev));
     assert(page.includes('<br>'+String(12+rev)+' CSV files · ZIP ↓'));
   }
 }
});
