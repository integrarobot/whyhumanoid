import test from 'node:test';
import assert from 'node:assert/strict';
import {plan,example} from '../simulators/assets/transfer-plan.mjs';
const row=(p,source='Synthetic drawing')=>({data:{title:'Transfer v1',notes:JSON.stringify({...example,...p}),source}});
test('synthetic, no false measured values',()=>assert.equal(plan().blocked,false));
test('straight sweep includes front overhang and contact',()=>{
  assert.ok(plan([row({obstacleZ:2,obstacleX:8.5})]).blocked);
  assert.ok(plan([row({obstacleZ:3.1})]).blocked);
});
test('invalid dimensions and conflicting records fail closed',()=>{
  for(const rows of [[row({width:0})],[row({to:15})],[row({},'')],[row({}),row({})]])assert.throws(()=>plan(rows));
});
