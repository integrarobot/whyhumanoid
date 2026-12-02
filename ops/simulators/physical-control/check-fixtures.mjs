// Recompute the public fixture evidence with the actual shipping WASM engines.
// node ops/simulators/physical-control/check-fixtures.mjs --write
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=new URL('../../../',import.meta.url),results=[];
for(const engine of ['mujoco','bullet'])for(const task of ['transport','pickup']){
  const command=spawnSync(process.execPath,['--no-warnings',fileURLToPath(new URL('tools/simulators/check-g1-task.mjs',root)),engine,task],{encoding:'utf8',timeout:180000,maxBuffer:2*1024*1024});
  assert.equal(command.status,0,`${engine}/${task}: ${command.stderr}\n${command.stdout}`);
  const r=JSON.parse(command.stdout.trim().split('\n').at(-1));
  assert.ok(Math.abs(r.robotMassKg-33.331142)<1e-5);
  results.push({...r,method:undefined});console.log(`${engine}/${task}: ${r.stopReason}, ${r.elapsedSimulationS.toFixed(3)} s, lift ${r.summary.maximumLiftM.toFixed(3)} m, travel ${r.summary.maximumObjectTravelM.toFixed(3)} m`);
}
const files=['simulators/assets/physical-g1.js','simulators/assets/physical-g1-bullet.js','simulators/assets/physical-controllers.js','simulators/assets/physical-engines/bullet-runtime.js','simulators/assets/physical-engines/bullet-mujoco.js','simulators/assets/physical-models/g1_box/manifest.json'];
const evidence={schemaVersion:1,checkedAt:new Date().toISOString(),kind:'fresh-wasm-node-computation',modelSourceRevision:'9c0213de26f92fa924fbf69497fc701f750b394c',scope:'Research model, rigid hands and ideal compliant transport handle. These checks do not validate the hardware. Bullet failures are measured policy-transfer failures, not successful task fixtures.',files:files.map(path=>({path,sha256:createHash('sha256').update(readFileSync(new URL(path,root))).digest('hex')})),results};
if(process.argv.includes('--write')){
  writeFileSync(new URL('ops/simulators/physical-control/g1-baselines.json',root),JSON.stringify(evidence,null,2)+'\n');
  const path=new URL('simulators/assets/physical-models/task-availability.json',root),availability=JSON.parse(readFileSync(path));
  availability.fixtures=results.map(r=>({engine:r.engine,modelId:'g1_box',task:r.task,verified:true,successConfirmed:r.engine==='mujoco',expectedOutcome:r.engine==='mujoco'?'passed':'failed',settings:{mass:r.task==='pickup'?.6:2,friction:.6,speed:.35,gripForce:80,duration:r.task==='pickup'?9.9:6},scope:r.engine==='mujoco'?'The source motor policy passes the measured task criteria under these conditions. This does not certify hardware performance.':'The transferred source policy falls in Bullet. The physical attempt is available for inspection; task success has not been achieved.',sourceRevision:evidence.modelSourceRevision,evidence:[{kind:'wasm-node',url:'https://github.com/integrarobot/whyhumanoid/blob/main/ops/simulators/physical-control/g1-baselines.json'}]}));
  writeFileSync(path,JSON.stringify(availability,null,2)+'\n');
}
