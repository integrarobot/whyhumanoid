import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {subseaRows,subseaExample} from './insurance-subsea.mjs';
import {evidenceFiles} from './insurance-evidence.mjs';

const read=file=>readFileSync(new URL(file,import.meta.url));
const book=JSON.parse(read('./insurance-records.json'));
const study=JSON.parse(read('./insurance-research.json'));
const page=read('../insurance/index.html').toString('utf8');
const csv=evidenceFiles(book,study).find(x=>x.file==='subsea-prices.csv');

test('direct links lead to the tariff selector within Prices',()=>{
  assert.equal(page.split('id="subsea-pricing"').length-1,1);
  assert(page.includes('href="#subsea-pricing"'));
  assert(read('../insurance/research.js').toString('utf8').includes("target===get('subsea-pricing')"));
  for(let i=0;i<3;i++){
    assert(page.includes('aria-controls="rov-'+i+'-data"'));
    assert(page.includes('aria-labelledby="rov-'+i+'-label"'));
  }
});

test('compare like limits for paid hire without duplicating an annual premium',()=>{
  const rows=subseaRows();
  assert.equal(rows.length,20);
  assert.equal(new Set(rows.map(r=>[r.line,r.plan,r.cap].join('/'))).size,20);
  const liab=rows.filter(v=>v.line==='Liability');
  for(const [limit,terms] of [[100000000,[7200,8400,10200,12000,14400]],[500000000,[10800,12600,15000,18000,21600]],[1000000000,[14400,16800,20400,24000,28800]]]){
    const group=liab.filter(r=>r.cap===limit);
    assert.deepEqual(group.map(r=>r.premium),terms);
    assert.deepEqual(group.map(r=>r.plan),['A','B','C','Rental B','Rental C']);
    assert.deepEqual(group.map(r=>r.comparison),[null,null,null,terms[1],terms[2]]);
    assert(group.every(r=>r.amount===null && r.search===null && r.rate===null));
  }
  const hull=rows.filter(r=>r.line==='Hull');
  assert.deepEqual(hull.map(r=>r.rate),[6.1,8.5,10.8,11.9,15.12]);
  assert.deepEqual(hull.map(r=>r.premium),[18300,25500,32400,35700,45360]);
  assert.deepEqual(hull.map(r=>r.comparison),[null,null,null,25500,32400]);
  assert(hull.every(r=>r.amount===300000&&r.search===30000&&r.cap===null));
  assert.equal(csv.count,20);
  assert.equal(csv.csv,read('../insurance/subsea-prices.csv').toString('utf8'));
  const all=csv.csv.trimEnd().split('\n').slice(1);
  assert(all.every(l=>l.includes('"2026-06-10","2027-06-09"') && l.includes('https://rov.aeroentry.jp/')));
  assert.equal(all.filter(l=>l.includes('"Rental B"')).length,4);
  assert(all.some(l=>l.includes('"8400","3600","42.9"')));
  assert(all.some(l=>l.includes('"25500","10200","40"')));
});

test('three matched comparisons work as static HTML with independent sources',()=>{
  const {sources}=study;
  const html=subseaExample({records:book.records,sources,link:url=>url});
  assert.equal((html.match(/class="rov-option"/g)||[]).length,3);
  assert.equal((html.match(/<figure>/g)||[]).length,6);
  for(const total of ['33,900','47,700','38,100','53,700','42,300','59,700'])assert(html.includes('JPY '+total));
  for(const text of ['40.7%','42.9%','JPY 30,000','8% in total','#history-theseus'])assert(page.includes(text),text);
  for(const ref of ['jp-rov-rc','jp-rov-hull','jp-rov-rent','space-rules'])assert(html.includes(sources[ref].url));
  assert(!/<script|style=|\bonclick=|undefined|NaN/.test(html));
  assert(page.includes('href="#subsea-pricing"') && page.includes('id="subsea-pricing"'));
});

test('an operator contribution, a recovery and a lost vehicle cannot create an insurer payment',()=>{
  const cases=['jp-teaching-impact','theseus-stop','autosub-sicily','autosub-mud','autosub-ice'].map(id=>study.events.find(r=>r.id===id));
  for(const e of cases){
    assert.equal(e.kind,'Incident');assert.equal(e.settlement,null);
    assert(e.refs.every(k=>study.sources[k]));
  }
  assert(cases[0].retained.startsWith('JPY 0'));
  assert.equal(cases[4].occurred,'2005-02-16');
  assert.equal(study.histories.find(h=>h.id==='autosub').events.length,3);
  assert.equal(study.profiles.find(p=>p.id==='event').risks.includes('demo-custody'),true);
  const historic=book.records.find(r=>r.id==='hiobot');
  if(book.date==='2027-01-01'){
    assert.equal(historic.validUntil,undefined);
    assert.equal(historic.cost,null);
    assert(historic.gap.includes('ended on 31 December 2026'));
  }
});

test('the 1 January evidence edition preserves the five-segment model and seventeen tables',()=>{
  const file='robot-insurance-data-2027-01-01-v7.zip',zip=read('../insurance/'+file);
  assert.equal(zip.readUInt16LE(zip.length-12),19);
  assert.equal(createHash('sha256').update(zip).digest('hex'),'7cc66b08f9cf863437e4bbcf9d8a6a51fcdd0346b34c12baf0ee180361aef756');
  if(page.includes('id="mk-archive" href="./'+file+'"')){
    assert(page.includes('1 Jan 2027 · Model 7 · 170 KB · 17 CSV files'));
    for(const rev of [2,3,4])assert(page.includes('href="./robot-insurance-data-2026-12-31-v7-r'+rev+'.zip"'));
  }
});
