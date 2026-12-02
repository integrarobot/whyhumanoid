import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
for(const engine of ['mujoco','bullet'])for(const task of ['transport','pickup'])test(`G1 ${engine}/${task}: fresh native dynamics with a free robot, motor torques and physical object interaction`,()=>{
  const result=spawnSync(process.execPath,['--no-warnings',fileURLToPath(new URL('./simulators/check-g1-task.mjs',import.meta.url)),engine,task],{encoding:'utf8',timeout:240000,maxBuffer:2*1024*1024});
  assert.equal(result.status,0,`${result.stderr}\n${result.stdout}`);
  const evidence=JSON.parse(result.stdout.trim().split('\n').at(-1));
  assert.equal(evidence.engine,engine);assert.equal(evidence.task,task);assert.equal(evidence.timestep,.001);assert.ok(evidence.steps>=6000);assert.ok(Math.abs(evidence.robotMassKg-33.331142)<1e-5);
  assert.equal(evidence.passed,true);assert.equal(evidence.stopReason,'duration-reached');assert.equal(evidence.summary.fallAtS,null);
  if(task==='pickup')assert.ok(evidence.heldOver30cmS>2,'Pickup must sustain the real lift, not pass on a peak.');
  if(engine==='bullet')assert.equal(evidence.graspEngagedAtEnd,true,'The final handle/grip must remain connected.');
});
