import assert from 'node:assert/strict';
import test from 'node:test';
import { supplyEdge, shipmentSeries } from './evidence-series.mjs';
const url='https://example.org/fixture';
test('BH EVS charging lead does not establish Atlas fitment',()=>{
  const edge={url,model:'Atlas',version:'fixture',component:'BH EVS charging',status:'fitted',installation:'press',verified:false};
  assert.throws(()=>supplyEdge(edge));
  assert.equal(supplyEdge({...edge,installation:'documented_use',verified:true}).status,'fitted');
});
test('volume series retain definitions, stages and periods separately',()=>{
  const row={url,model:'Example',from:'2026-01',to:'2026-03',publisher:'Source',definition:'Quarterly robots',units:3};
  const rows=['forecast','ordered','shipped','accepted','operating'].map(stage=>({...row,stage,id:stage}));
  assert.deepEqual(shipmentSeries(rows),rows);
  assert.throws(()=>shipmentSeries([{...rows[0],definition:''}]));
  assert.throws(()=>shipmentSeries([rows[0],rows[0]]));
});
