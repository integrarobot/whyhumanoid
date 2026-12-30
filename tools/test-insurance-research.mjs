import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateResearch} from './insurance-research.mjs';

const load = name => JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const data=load('./insurance-research.json');
const {records,date}=load('./insurance-records.json');
function rejects(mutate){
  const copy=structuredClone(data);
  mutate(copy);
  assert.throws(()=>validateResearch(copy,records,date));
}

test('one insured loss may have a separate recovery action without a second payout',()=>{
  const paid=data.events.find(e=>e.id==='nantes');
  assert.equal(paid.kind,'Paid claim');
  assert.equal(paid.settlement.amount,54320);
  assert.equal(paid.settlement.currency,paid.ruling.currency);
  assert.equal(paid.ruling.awarded,55320);
  assert.equal(paid.ruling.deductible,1000);
  assert.equal(data.events.filter(e=>e.record==='chubb-delivery').length,1);
  assert.deepEqual(data.events.filter(e=>e.id==='nereus').map(e=>[e.kind,e.settlement]),[['Insurance proceeds',null]]);
  rejects(d=>{d.events.find(e=>e.id==='nereus').reported=null});
  rejects(d=>{d.events.find(e=>e.id==='nereus').record=null});
  rejects(d=>{d.events.find(e=>e.id==='nantes').ruling.date='2023-04-20'});
  assert.equal(data.events.find(e=>e.id==='hercules').record,null);
});
test('collection requires separate dated evidence and a matching paid claim',()=>{
  const example=structuredClone(data);
  const event=example.events.find(e=>e.id==='nantes');
  assert.equal(event.ruling.collection,undefined);
  const sample={date:date,ref:event.refs[0],note:'Test only'};
  event.ruling.collection=sample;
  validateResearch(example,records,date);
  for(const bad of [{date:'2000-01-01'},{ref:'invalid-ref'},{date:'2099-12-30'},{note:''}]){
    rejects(d=>{d.events.find(e=>e.id==='nantes').ruling.collection={...sample,...bad}});
  }
  rejects(d=>{d.events.find(e=>e.id==='drenthe').ruling.collection={...sample,ref:'dutch'}});
});
test('published evidence is linked and internally consistent',()=>{
  validateResearch(data,records,date);
  const known=data.events.find(e=>e.id==='shanghai');
  assert.equal(known.settlement.scope,'One robot');
  const sites=['andover','erith'].map(id=>data.events.find(e=>e.id===id));
  for (const e of sites){
    assert.equal(e.settlement.scope,'Entire site claim');
    assert.equal(e.record,null);
  }
  assert.equal(new Set(sites.map(e=>e.settlement.amount)).size,2);
});
test('a recall, court decision or reported incident cannot inherit another case payout',()=>{
  for(const kind of ['Recall','Incident','Court decision','Insurance proceeds'])rejects(d=>{
    d.events.find(e=>e.kind===kind).settlement=d.events.find(e=>e.kind==='Paid claim').settlement;
  });
  rejects(d=>{d.events.find(e=>e.kind==='Settlement').settlement.amount=0});
  rejects(d=>{d.events.find(e=>e.kind==='Recall').record=records[0].id});
});
test('an order, an insurance payment and a manufacturer remedy are separate evidence',()=>{
  const ruling=data.events.find(e=>e.id==='drenthe');
  assert.equal(ruling.kind,'Court decision');
  assert.equal(ruling.settlement,null);
  assert.equal(ruling.risk,'commissioning');
  assert.equal(ruling.ruling.awarded,139478.82);
  rejects(d=>{d.events.find(e=>e.id==='drenthe').ruling.date='2025-01-02'});
  rejects(d=>{d.events.find(e=>e.id==='drenthe').ruling.awarded=-1});
  rejects(d=>{delete d.events.find(e=>e.id==='drenthe').ruling});
  rejects(d=>{d.events.find(e=>e.id==='drenthe').reported=null});
  const family=data.histories.find(h=>h.id==='eufy');
  const reports=data.events.filter(e=>family.events.includes(e.id));
  assert.equal(new Set(reports.map(e=>e.robot)).size,2);
  assert.ok(reports.every(e=>e.kind==='Incident' && e.settlement===null));
});
test('rejects duplicate IDs, broken references and invalid dates',()=>{
  rejects(d=>d.events.push(d.events[0]));
  rejects(d=>{d.histories[0].steps[0].ref='missing-reference'});
  rejects(d=>{d.scenarios[0].records.push('missing-record')});
  rejects(d=>{d.profiles[0].risks.push('missing-risk')});
  rejects(d=>{d.events[0].checked='2035-02-31'});
  rejects(d=>{d.events[0].occurred='2099-12-30'});
  rejects(d=>{d.events[0].reported='2026-02-30'});
  rejects(d=>{d.g1Notes.fall.automower='Wrong model'});
});
test('private fields, messages and non-public links stay out',()=>{
  rejects(d=>{d.events[0].internalMemo='Confidential'});
  rejects(d=>{d.events[0].evidence='test@example.org'});
  rejects(d=>{d.sources.sh.url='https://mail.google.com/example'});
  rejects(d=>{d.sources.sh.url='https://example.com/?token=value'});
  rejects(d=>{d.sources.sh.url='http://example.com/'});
  rejects(d=>{d.histories[0].steps[0].serial='test-unit'});
});
test('no catch-all service, tracking or upload endpoint in the worksheets',()=>{
  const js=readFileSync(new URL('../insurance/research.js',import.meta.url),'utf8');
  assert.doesNotMatch(js,/\b(fetch|sendBeacon|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|innerHTML|eval)\b/);
});
