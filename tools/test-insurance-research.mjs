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
  // A later directory release must not move this case’s evidence cut-off.
  const sample={date:event.checked,ref:event.refs[0],note:'Test only'};
  event.ruling.collection=sample;
  validateResearch(example,records,date);
  const afterReview=new Date(Date.parse(event.checked+'T00:00:00Z')+86400000).toISOString().slice(0,10);
  for(const bad of [{date:afterReview},{date:'2000-01-01'},{ref:'invalid-ref'},{date:'2099-12-30'},{note:''}]){
    rejects(d=>{d.events.find(e=>e.id==='nantes').ruling.collection={...sample,...bad}});
  }
  rejects(d=>{d.events.find(e=>e.id==='drenthe').ruling.collection={...sample,ref:'dutch'}});
});
test('a Japanese customer charge is part of a booking, distinct from an annual premium',()=>{
  const customer=records.filter(r=>r.rental);
  assert(customer.every(r=>r.market==='Japan' && r.pricing.startsWith('Renter fee') && r.alsoCategories.includes('Quadruped')));
  const clear=customer.find(r=>r.id==='clearai').rental;
  assert.equal(clear.hire+clear.delivery+clear.attendance+clear.fee,clear.listedTotal);
  assert.equal(clear.listedTotal,260000);
  assert.equal(clear.withTax,286000);
  const finext=customer.find(r=>r.id==='robo-renta').rental;
  assert.equal(finext.hire+finext.delivery+finext.attendance+finext.fee,154000);
  assert.equal(finext.listedTotal,null);
  for(const bad of [{fee:0},{hire:-1},{tax:'unspecified'},{listedTotal:290000},{withTax:120000}]){
    const altered=structuredClone(records);
    Object.assign(altered.find(r=>r.id==='clearai').rental,bad);
    assert.throws(()=>validateResearch(data,altered,date));
  }
  for(const bad of [{cost:'JPY 260,000 / booking'},{alsoCategories:['Humanoid']},{pricing:'Renter fee · tax included'}]){
    const altered=structuredClone(records);
    Object.assign(altered.find(r=>r.id==='clearai'),bad);
    assert.throws(()=>validateResearch(data,altered,date));
  }
});
test('published evidence is linked and internally consistent',()=>{
  validateResearch(data,records,date);
  const known=data.events.find(e=>e.id==='shanghai');
  assert.equal(known.settlement.scope,'One robot');
  const sites=['andover','erith'].map(id=>data.events.find(e=>e.id===id));
  for (const e of sites){
    assert.equal(e.settlement.scope,'Entire site claim');
    assert.equal(e.record,'ocado-sites');
    const filing=records.find(r=>r.id===e.record);
    assert.equal(filing.type,'Company filing');
    assert.equal(filing.source,data.sources.accounts.url);
    assert.equal(filing.cost,null);
    assert(e.refs.includes('accounts'));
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
test('manufacturer settlements cannot stand in for hospital cover or payments on later recalls',()=>{
  const timeline=data.histories.find(h=>h.id==='davinci');
  const reports=data.events.filter(e=>timeline.events.includes(e.id));
  const settled=reports.find(e=>e.id==='intuitive');
  assert.equal(settled.kind,'Settlement');
  assert.equal(settled.settlement.amount,10000000);
  assert.match(settled.settlement.note,/Receipt is unverified/);
  const notices=reports.filter(e=>e.kind==='Recall');
  assert.equal(new Set(notices.map(e=>data.sources[e.refs[0]].url)).size,2);
  assert.ok(notices.every(e=>!e.record && !e.settlement && e.reported>settled.reported));
  assert.ok(records.filter(r=>timeline.records.includes(r.id)).every(r=>!r.cost));
  rejects(d=>{d.events.find(e=>e.id==='davinci-monitor').record=settled.record});
});
test('a platform estimate for slow service robots stays separate from a purchased policy',()=>{
  const tier=records.find(r=>r.id==='juzhibao');
  const {units,liabilityLimit,annualTotal,highExcessBps,lowExcessBps}=tier.illustration;
  assert.equal(annualTotal/units,1600);
  assert.equal(liabilityLimit*lowExcessBps/10000,2000);
  assert.equal(liabilityLimit*highExcessBps/10000,1600);
  assert.notEqual(tier.pricing,'Reported payment');
  for(const mutate of [r=>r.illustration.annualTotal++,r=>r.pricing='Reported payment',r=>r.robot='Unitree G1',r=>r.illustration.highExcessBps=20]){
    const copy=structuredClone(records);
    mutate(copy.find(r=>r.id==='juzhibao'));
    assert.throws(()=>validateResearch(data,copy,date));
  }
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
