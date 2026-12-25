import test from 'node:test';
import assert from 'node:assert/strict';
import { publicCases } from '../server/src/public/cases.js';
import { matrixCase, linkedSite } from './case-matrix.mjs';
import atlas from '../data/integrators/atlas.json' with {type:'json'};
import preview from '../data/preview/deployments.json' with {type:'json'};
const cases = publicCases(preview.rows);
test('Cheraw has one reviewed plant, one customer identity and five evidence records', () => {
  const relevant = cases.filter(c => c.record_ids.some(id => /^rec_agility_schaeffler_00[1-5]$/.test(id)));
  assert.equal(relevant.length,1);
  const c = relevant[0];
  assert.equal(new Set(c.record_ids).size,5);
  assert.equal(new Set(c.public_records.map(r => r.organization_id)).size,1);
  assert.match(linkedSite(c,atlas).name,/Cheraw/);
  assert.equal(linkedSite({...c,id:'another'},atlas),null);
});
const row = (date,status) => ({publication_date:date,operational_status:status});
const evaluate = (records,events=[]) => matrixCase({id:'c',public_records:records,status:{dated:true,key:'pilot'}},[],events,'2026-12-24');
test('non-overlapping trial, operation, extension; a later pilot does not erase the peak',()=>{
  const rows=[row('2023','pilot'),row('2024','operational'),row('2026','pilot')];
  const event={case_ids:['c'],source:{published:'2025',url:'https://example.org/a'},kind:'extension'};
  assert.equal(evaluate(rows,[event]).step,3);
  assert.equal(evaluate(rows,[{...event,kind:'planned_expansion'}]).step,2);
  assert.equal(evaluate(rows,[{...event,kind:'closure'}]).links[0][0],'closure');
  assert.equal(evaluate(rows).lower,true);
  assert.equal(evaluate([row('2025','pilot'),row('2025-02','operational')]).step,1);
  assert.equal(evaluate([row('2025','pilot'),row('2026','vendor_claimed_operational')]).step,1);
});
test('Primax and Foxconn Technology 2354 Japan 2027 manufacturing plan is not a live site',()=>{
  const result=evaluate([{...row('2026','planned'),manufacturer:'Foxconn Technology 2354',organization_name:'Primax'}]);
  assert.equal(result.peak,'Announced');
  assert.equal(result.step,0);
  assert.equal(result.rows[0][0],'Foxconn Technology 2354');
  assert.equal(result.rows[0][4][0],'Not disclosed or not confirmed');
});
