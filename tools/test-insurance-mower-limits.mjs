import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {annualCost,caps} from './insurance-mower-limits.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const book=JSON.parse(read('tools/insurance-records.json'));
const study=JSON.parse(read('tools/insurance-research.json'));
const html=read('insurance/index.html').toString('utf8');
test('the category limits intersect at EUR 16,000 of household contents',()=>{
 for (const [contents,share] of [[8000,2000],[16000,4000],[24000,6000],[32000,8000]]) {
   assert.deepEqual(caps(contents),{contents,share,fixed:4000});
   assert(read('insurance/mower-limits.csv').toString().includes('"'+contents+'","4000","25","'+share+'"'));
 }
 assert.throws(()=>caps(-1));assert.throws(()=>caps(NaN));
});
test('a rounded loss size is distinct from an observed price or frequency',()=>{
 const rows=read('insurance/mower-loss-cost.csv').toString().trimEnd().split('\n').slice(1);
 assert.equal(rows.length,4);
 for(const [i,s] of ['7.14','14.29','21.43','28.57'].entries()) {
   const claims=5*(i+1),r=annualCost(claims,1000);
   assert.equal(r.claimsCost,claims);
   assert.equal(r.premium.toFixed(2),s);
   assert(rows[i].includes('"'+claims+'","1000","1000","'+claims+'.00","70","'+s+'"'));
   assert(rows[i].includes('Hypothetical') && rows[i].includes(study.sources['ee-pzu-payments'].url));
   assert(html.includes('€'+s+'</strong>'));
 }
 assert.equal(annualCost(1,2.5,500,0.5).premium,400);
 assert.equal(annualCost(0,1000).premium,0);
 for(const args of [[1,0],[1,1,1,0],[1,1,1,1.1],[1,1,-1],[0.2,90],[1,NaN],[1,2,Infinity]])assert.throws(()=>annualCost(...args));
});
test('a repair bill, payment above a threshold and court-approved relief remain distinct',()=>{
 const hit=study.events.find(x=>x.id==='ee-reversing');
 const bound=study.events.find(x=>x.id==='ee-lightning');
 assert.equal(hit.kind,'Incident');assert.equal(hit.settlement,null);assert.match(hit.repair,/2,700/);
 assert.equal(bound.kind,'Insurance proceeds');assert.equal(bound.settlement,null);assert.match(bound.evidence,/more than EUR 4,700/);
 const relief=study.histories.find(x=>x.id==='lely-a4');
 assert.equal(relief.scope,'Model family');assert(relief.steps.some(s=>s.ref==='lely-order'&&s.entry.includes('121.956')));
 assert(relief.steps.some(s=>s.entry.includes('denied wrongdoing')));
 assert(html.includes('id="history-lely-a4"')&&html.includes('id="mower-limits"'));
});
test('a referral, a platform and an operator have distinct roles and no inferred price',()=>{
 const row=id=>book.records.find(x=>x.id===id);
 assert.equal(row('zunya-intro').type,'Referral platform');
 assert.equal(row('arqis-embedded').type,'Integration platform');
 assert.equal(row('ar-rentabot').type,'Operator statement');
 assert.equal(row('ar-rentabot').pricing,'Bundled');
 for(const id of ['zunya-intro','arqis-embedded','ar-rentabot','ee-seesam','ee-pzu','ee-ergo']) {
    assert.equal(row(id).cost,null);assert.equal(row(id).excess,null);
 }
 assert(study.scenarios.some(s=>s.id==='policy-start'&&s.records.includes('ar-rentabot')));
 assert(study.g1Notes.fall['ar-rentabot'].includes('G1'));
});
test('the first release and revision of 2 January keep separate URLs and contents',()=>{
 for(const [file,hash,files] of [
   ['robot-insurance-data-2027-01-02-v7.zip','ea6eff305f0e32c40f18a845467fb4cd9669ba63d48d08177bf6bb5ef1795c20',21],
   ['robot-insurance-data-2027-01-02-v7-r2.zip','6ab6d67b652dedd8c7bba7d8254fae6180478695ad55c0fcc3b1bc1dcefd03d4',23]
 ]) {
   const z=read('insurance/'+file);
   assert.equal(createHash('sha256').update(z).digest('hex'),hash);
   assert.equal(z.readUInt16LE(z.length-12),files);
   if(html.includes('id="mk-archive" href="./'+file+'"'))assert(html.includes((files-2)+' CSV files, the model in JSON'));
 }
});
