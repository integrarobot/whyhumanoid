import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
for(const task of ['transport','pickup'])test(`G1 ${task}: fresh MuJoCo dynamics with a free robot, motor torques and physical object interaction`,()=>{
  const result=spawnSync(process.execPath,['--no-warnings',fileURLToPath(new URL('./simulators/check-g1-task.mjs',import.meta.url)),'mujoco',task],{encoding:'utf8',timeout:180000,maxBuffer:2*1024*1024});
  assert.equal(result.status,0,`${result.stderr}\n${result.stdout}`);
  const evidence=JSON.parse(result.stdout.trim().split('\n').at(-1));
  assert.equal(evidence.engine,'mujoco');assert.equal(evidence.task,task);assert.equal(evidence.timestep,.001);assert.ok(evidence.steps>=6000);assert.ok(Math.abs(evidence.robotMassKg-33.331142)<1e-5);
});
