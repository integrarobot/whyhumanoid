import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {rentalClaims,rentalClaimsSection} from './insurance-rental-claims.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const research=JSON.parse(read('tools/insurance-research.json'));
const rows=Object.fromEntries(rentalClaims.map(([key,...data])=>[key,data]));
const item=id=>research.events.find(e=>e.id===id);
const html=read('insurance/index.html');

test('dispatched, insured and aggregate protection have distinct dates and bases',()=>{
 assert.deepEqual(rows.dispatch_pool.slice(0,4),['2026-02-24','over',3000,'robots']);
 assert.deepEqual(rows.insured.slice(0,4),['2026-04-24','over',1000,'robots']);
 assert.deepEqual(rows.cover.slice(0,4),['2026-04-24','over',200000000,'CNY']);
 assert.equal(rentalClaims.length,12);
 assert(rentalClaims.every(r=>research.sources[r.at(-1)]));
 assert.equal(read('insurance/rental-claims.csv').trimEnd().split('\n').length,13);
 assert.match(html,/Different dates and populations rule out a take-up rate/);
});
test('payment starts only after agreement and documentation, not at notification',()=>{
 assert.deepEqual(rows.contact.slice(1,4),['target within',30,'minutes']);
 assert.deepEqual(rows.payment.slice(1,4),['target within',7,'working days']);
 assert.match(rows.payment[4],/complete documents and confirmation of amount/);
 assert.equal(item('shanghai').downtime,null);
 assert.equal(item('shanghai').repair,null);
 assert(html.includes('id="rental-claim-stages"')&&html.includes('id="history-qt-hire"'));
 assert(html.includes('Within 7 working days')&&html.includes('Within 30 minutes'));
});
test('one camera claim within a batch, with alternative liability limits',()=>{
 assert.equal(rows.camera[2],item('shanghai').settlement.amount);
 assert.equal(rows.camera[2],5976.87);
 assert.equal(rows.batch[1],'over');
 assert.equal(rows.batch[2],10000);
 assert.match(rows.smallest[4],/Smallest reported/);
 assert.equal(rows.smallest[2],400);
 assert.deepEqual(rentalClaims.filter(r=>r[0].startsWith('liability_')).map(r=>r[3]),[1e5,3e5,5e5]);
 const bad=structuredClone(item('shanghai'));
 bad.settlement.amount=10000;
 assert.throws(()=>rentalClaimsSection({incident:{shanghai:bad}}),assert.AssertionError);
});
test('a venue incident is distinct from the rental claim',()=>{
 const incident=item('chengdu-show');
 assert.equal(incident.kind,'Incident');
 assert.equal(incident.occurred,'2026-02-03');
 assert.deepEqual(incident.refs,['cd-venue','cd-show']);
 assert.equal(incident.record,null);
 assert.equal(incident.settlement,null);
 assert.equal(incident.repair,null);
 assert.equal(incident.downtime,null);
 assert(!research.histories.find(h=>h.id==='qt-hire').events.includes(incident.id));
 assert(research.scenarios.find(s=>s.id==='people').events.includes(incident.id));
 assert(html.includes('id="risk-changing-venue"')&&html.includes('id="case-chengdu-show"'));
});
