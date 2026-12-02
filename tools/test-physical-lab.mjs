import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {simulatorLanding,simulatorsAtlas} from './simulators-view.mjs';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root)),json=p=>JSON.parse(read(p));
const index=json('simulators/assets/physical-models/index.json'),availability=json('simulators/assets/physical-models/task-availability.json');
test('model availability distinguishes complete dynamic source data from renderable geometry',()=>{
  assert.equal(index.models.length,10);assert.ok(index.additionalModels.some(m=>m.id==='g1_box'));
  const ready=index.models.filter(m=>m.availability==='source-description-ready');assert.equal(ready.length,5);
  for(const id of ['calvin','limx_oli','ergocub_sn003','bambot_v0','eve_r3']){const m=index.models.find(m=>m.id===id);assert.equal(m.availability,'blocked');assert.ok(m.sourceMissing.length>0);assert.ok(!availability.fixtures.some(f=>f.modelId===id));}
  assert.equal(index.models.find(m=>m.id==='unitree_h1_2').runtimes.bullet,'blocked-mimic-constraints');
  for(const m of ready){const source=json(m.manifestUrl.slice(1));assert.ok(source.source&&source.links.length>10&&source.joints.length>10);for(const asset of m.assets){assert.equal(createHash('sha256').update(read(asset.url.slice(1))).digest('hex'),asset.sha256,`${m.id}/${asset.path}: original asset integrity`);}}
});
test('task readiness is specific to engine, physical model and task, with measured source evidence',()=>{
  assert.equal(availability.engineRecords.length,18);assert.equal(new Set(availability.engineRecords.map(e=>e.engine)).size,18);
  assert.equal(availability.fixtures.length,14);const keys=new Set();
  for(const f of availability.fixtures){const key=[f.engine,f.modelId,f.task].join('/');assert.ok(!keys.has(key));keys.add(key);assert.ok(['g1_box','unitree_h2','unitree_h1_2','unitree_r1','limx_luna','bxi_elf2'].includes(f.modelId));assert.equal(f.verified,true);assert.ok(f.evidence.length);assert.equal(f.successConfirmed,true);assert.equal(f.expectedOutcome,'passed');}
  const evidence=json('ops/simulators/physical-control/g1-baselines.json');assert.equal(evidence.results.length,4);
  for(const file of evidence.files)assert.equal(createHash('sha256').update(read(file.path)).digest('hex'),file.sha256,`${file.path}: fixture evidence is current`);
  for(const r of evidence.results){assert.ok(r.steps>400&&r.elapsedSimulationS>=5.99);assert.equal(r.stopReason,'duration-reached');assert.equal(r.summary.fallAtS,null);}
  const prior=json('ops/simulators/physical-control/g1-transfer-before-controller-fix.json');assert.ok(prior.results.filter(r=>r.engine==='bullet').every(r=>r.summary.fallAtS>0),'Earlier failed Bullet transfers remain part of the evidence.');
  const source=json('ops/simulators/task-controllers/baselines.json');assert.equal(source.results.length,10);
  for(const file of source.files)assert.equal(createHash('sha256').update(read(file.path)).digest('hex'),file.sha256,`${file.path}: source controller evidence is current`);
  for(const r of source.results){assert.equal(r.passed,true);assert.equal(r.summary.fallAtS,null);if(r.mode==='pickup')assert.ok(r.heldOver30cmS>2);else assert.ok(r.objectTiltDeg<25&&r.summary.maximumObjectTravelM>1);}
});
test('the articulated lab leads the page, the simulator profiles follow, and the visual demo is secondary',()=>{
  const dom=new JSDOM(simulatorLanding(simulatorsAtlas(),{explorer:'<section id="model-explorer-test"></section>'})),d=dom.window.document;
  const lab=d.querySelector('[data-physical-lab]'),library=d.querySelector('#engines'),guided=d.querySelector('[data-task-lab]');
  assert.equal(lab.id,'task-lab');assert.ok(lab.compareDocumentPosition(library)&dom.window.Node.DOCUMENT_POSITION_FOLLOWING);assert.ok(library.compareDocumentPosition(guided)&dom.window.Node.DOCUMENT_POSITION_FOLLOWING);assert.equal(guided.closest('details').open,false);
  for(const selector of ['[data-phy-run]','[data-phy-probe]'])assert.equal(d.querySelector(selector).disabled,true,'Execution stays closed until a real worker/model/controller is ready.');
  assert.ok(d.querySelector('[data-phy-method]'));assert.ok(d.querySelector('[data-phy-outcome]'));assert.ok(d.querySelector('[data-phy-export]'));
  dom.window.close();
});
