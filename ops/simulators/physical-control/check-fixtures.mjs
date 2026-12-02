// Recompute the public fixture evidence with the actual shipping WASM engines.
// node ops/simulators/physical-control/check-fixtures.mjs --write
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=new URL('../../../',import.meta.url),results=[];
for(const engine of ['mujoco','bullet'])for(const task of ['transport','pickup']){
  const command=spawnSync(process.execPath,['--no-warnings',fileURLToPath(new URL('tools/simulators/check-g1-task.mjs',root)),engine,task],{encoding:'utf8',timeout:240000,maxBuffer:2*1024*1024});
  assert.equal(command.status,0,`${engine}/${task}: ${command.stderr}\n${command.stdout}`);
  const r=JSON.parse(command.stdout.trim().split('\n').at(-1));
  assert.equal(r.passed,true,'A fixture is promoted only after the actual task criteria pass.');
  assert.ok(Math.abs(r.robotMassKg-33.331142)<1e-5);
  results.push({...r,method:undefined});console.log(`${engine}/${task}: ${r.stopReason}, ${r.elapsedSimulationS.toFixed(3)} s, lift ${r.summary.maximumLiftM.toFixed(3)} m, travel ${r.summary.maximumObjectTravelM.toFixed(3)} m`);
}
const files=['tools/simulators/check-g1-task.mjs','simulators/assets/physical-g1.js','simulators/assets/physical-g1-bullet.js','simulators/assets/physical-controllers.js','simulators/assets/physical-engines/bullet-runtime.js','simulators/assets/physical-engines/bullet-loader.js','simulators/assets/physical-engines/bullet-math.js','simulators/assets/physical-engines/bullet-mujoco.js','simulators/assets/physical-engines/bullet-hull-profile.js','simulators/assets/physical-controllers/g1-bullet-hulls.json','simulators/assets/physical-controllers/g1-bullet-carry.json','simulators/assets/physical-models/g1_box/manifest.json',...['ammo.wasm.js','ammo.wasm.wasm','provenance.json'].map(name=>`simulators/assets/vendor/ammo/task/${name}`)];
const evidence={schemaVersion:1,checkedAt:new Date().toISOString(),kind:'fresh-wasm-node-computation',modelSourceRevision:'9c0213de26f92fa924fbf69497fc701f750b394c',scope:'Research model and experimental finite-duration controllers; ideal handle and contact-activated Bullet grip. Bullet integrates its own articulated dynamics, including source rotor armature. These checks do not validate hardware or indefinite balance. Historical failed development transfers remain in g1-transfer-before-controller-fix.json.',files:files.map(path=>({path,sha256:createHash('sha256').update(readFileSync(new URL(path,root))).digest('hex')})),results};
if(process.argv.includes('--write')){
  writeFileSync(new URL('ops/simulators/physical-control/g1-baselines.json',root),JSON.stringify(evidence,null,2)+'\n');
  const path=new URL('simulators/assets/physical-models/task-availability.json',root),availability=JSON.parse(readFileSync(path));
  const updated=results.map(r=>({engine:r.engine,modelId:'g1_box',task:r.task,verified:true,successConfirmed:r.passed,expectedOutcome:r.passed?'passed':'failed',settings:{mass:r.task==='pickup'?.6:2,friction:.6,speed:.35,gripForce:80,duration:r.task==='pickup'?9.9:6},scope:'The experimental controller passes the measured finite-duration task under these preset conditions. Source effort caps are enforced; this does not certify hardware performance or indefinite balance.',sourceRevision:evidence.modelSourceRevision,evidence:[{kind:'wasm-node',url:'https://github.com/integrarobot/whyhumanoid/blob/main/ops/simulators/physical-control/g1-baselines.json'}]}));
  availability.fixtures=[...updated,...availability.fixtures.filter(f=>f.modelId!=='g1_box')];
  writeFileSync(path,JSON.stringify(availability,null,2)+'\n');
}
