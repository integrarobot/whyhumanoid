import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {autonomyFiles,matched,premiumCut} from './insurance-autonomy.mjs';
const {renewal,bill,annualLoss,format}=globalThis.whyhumanoidAutonomy;
const text=p=>read(new URL(p,import.meta.url),'utf8');
const book=JSON.parse(text('insurance-records.json'));
const study=JSON.parse(text('insurance-research.json'));
const page=text('../insurance/index.html');
const [claims,premiums]=autonomyFiles(study.sources,(name,title,columns,rows)=>({name,columns,rows}));
const close=(x,y)=>assert(Math.abs(x-y)<1e-8);
test('changes in unit price and price relative to another fleet are different observations',()=>{
  assert.equal(premiumCut,19);
  const x=renewal(19,20);
  close(x.volume,97.2);
  close(x.growthNeeded,10000/81-100);
  close(renewal(19,x.growthNeeded).volume,100);
  assert.deepEqual(renewal(0,0),{volume:100,growthNeeded:0});
  assert.equal(renewal(100,0),null);
  assert.equal(renewal(10,Infinity),null);
  assert.deepEqual(premiums.rows.map(r=>r[6]),[50,40,19,50,50]);
  assert.equal(premiums.rows[2][4],'Prior-year premium per Gen-7 car');
  assert.match(premiums.rows[3][4],/per-mile/);
  const disclosure=book.records.find(r=>r.id==='pony-renewal');
  assert(!disclosure.cost && disclosure.pricing==='Unknown');
  assert.match(disclosure.source,/www\.sec\.gov/);
});
test('per-mile evidence does not scale into an annual price or include own damage',()=>{
  assert.deepEqual(matched.map(x=>x.slice(1)),[[93.7,95.2],[92.3,94.6],[91.9,94.3],[90.9,92.7],[90.4,92.2]]);
  for (const [cut,index,cost,tie] of [[93.7,6.3,50.4,'3.97'],[95.2,4.8,38.4,'5.21']]){
    const x=annualLoss(cut,4,2);
    close(x.perMile,index);close(x.annual,cost);
    assert.equal(format(x.tie,2),tie);
    close(annualLoss(cut,4,x.tie).annual,100);
  }
  close(annualLoss(93.7,8,2).annual,100.8);
  assert.equal(annualLoss(100,4,2),null);assert.equal(annualLoss(19,0,2),null);
  assert.equal(annualLoss(19,4,NaN),null);
  assert.equal(claims.rows.length,14);
  for(const row of claims.rows)assert.equal(row.length,claims.columns.length);
  const [property,injury,modern,modernInjury,...last]=claims.rows;
  assert.deepEqual(property.slice(7,17),[88,9,2,0.36,0.163,0.675,78,3.08,3.063,3.088]);
  assert.deepEqual(injury.slice(7,17),[92,2,2,0.08,0.01,0.285,26,1.04,1.035,1.047]);
  assert.equal(modern[13],63);assert.equal(modernInjury[13],21);
  assert(last.every(row=>row[4]===220.7&&row.slice(8,17).every(x=>x===null)));
  assert.equal(new Set(last.map(row=>row[5])).size,5);
  assert.deepEqual(last.map(row=>row[7]),[93.7,95.2,92.3,94.6,91.9,94.3,90.9,92.7,90.4,92.2]);
});
test('only qualifying miles affect the variable portion of the bill',()=>{
  assert.deepEqual(bill(40,50,50),{total:85,saving:15});
  assert.equal(bill(0,100,50).total,50);
  assert.equal(bill(100,100,50).total,100);
  assert.equal(bill(0,0,50).total,100);
  assert.equal(bill(60,102,50),null);
  assert.equal(bill(60,-1,50),null);
});
test('the safety notice, the renewal and transport cover remain distinct',()=>{
  const recall=study.events.find(r=>r.id==='school-bus');
  assert.equal(recall.kind,'Recall');assert.equal(recall.settlement,null);
  assert.equal(recall.record,null);assert.equal(recall.reported,'2025-12-10');
  assert.match(recall.impact,/3,067/);assert.match(recall.evidence,/2,895/);
  assert.equal(book.records.find(r=>r.id==='eve-auto').pricing,'Bundled');
  assert.match(book.records.find(r=>r.id==='zmp-robot').limit,/10%/);
  assert(study.histories.find(r=>r.id==='waymo-software').records.length===0);
  assert(study.profiles.find(r=>r.id==='transport').risks.includes('mode-switch'));
});
test('standalone evidence tables and annual comparison are available without scripting',()=>{
  for(const item of [claims,premiums]){
    const csv=text('../insurance/'+item.name);
    assert.equal(csv.trimEnd().split('\n').length,item.rows.length+1);
    assert(page.includes('href="./'+item.name+'" download'));
    for(const row of item.rows)assert(row.length===item.columns.length && page.includes(row.at(-3).replaceAll('&','&amp;')));
  }
  assert(page.includes('id="motor-autonomy"'));
  for(const [id,v] of [['book','97.2'],['pd-loss','50.4'],['bi-loss','38.4'],['saving','15.0%']])assert(page.includes('id="av-'+id+'">'+v+'<'));
});
