import assert from 'node:assert/strict';
import test from 'node:test';
import { graph, supplyEdge, shipmentSeries } from './evidence-series.mjs';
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
test('a relation that names no part is left out; a documented use without its part is refused',()=>{
  const use={relation_id:'r1',evidence_status:'documented_use',component_id:'c1',robot_model_id:'1',sources:[{url}]};
  const parts=[{component_id:'c1',manufacturer:'Maker'}], robots=[{id:1,Lab:'Lab'}];
  const rows=graph([use,{...use,relation_id:'r2',evidence_status:'mechanism_only',component_id:null}],parts,robots);
  assert.deepEqual(rows.map(r=>[r.relation_id,r.maker,r.componentMaker]),[['r1','Lab','Maker']]);
  assert.throws(()=>graph([use],[],robots),/Unresolved/);
});
