import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import './test-stable-controller.mjs';
const root=new URL('../',import.meta.url);
test('converted walking networks match independently recorded native inference, including recurrent state',()=>{
  for(const name of ['check-h2-network.mjs','check-other-networks.mjs']){
    const r=spawnSync(process.execPath,[fileURLToPath(new URL(`ops/simulators/unitree-controllers/${name}`,root))],{encoding:'utf8',timeout:30000,maxBuffer:1024*1024});
    assert.equal(r.status,0,`${name}: ${r.stdout}\n${r.stderr}`);
  }
});
for(const id of ['unitree_h2','unitree_h1_2','unitree_r1','limx_luna','bxi_elf2'])for(const task of ['transport','pickup'])test(`${id}: ${task} completes with source-capped motors and free-body WASM dynamics`,()=>{
  const r=spawnSync(process.execPath,[fileURLToPath(new URL('tools/simulators/check-source-task.mjs',root)),id,task],{encoding:'utf8',timeout:180000,maxBuffer:2*1024*1024});
  assert.equal(r.status,0,`${r.stdout}\n${r.stderr}`);const result=JSON.parse(r.stdout.trim().split('\n').at(-1));assert.equal(result.passed,true);
  if(task==='pickup')assert.ok(result.approachTravelM>.15&&result.heldOver30cmS>2,'Approach and sustained physical pickup are both required.');
});
