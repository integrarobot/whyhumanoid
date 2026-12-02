// Independent cross-engine initial-observation and real Bullet rollout checks.
// This does not require the transferred policy to succeed in another solver.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createG1World} from '../../../simulators/assets/physical-g1.js';
import {createG1BulletWorld} from '../../../simulators/assets/physical-g1-bullet.js';
const root=new URL('../../../',import.meta.url),file=(p)=>readFileSync(new URL(p,root));
const require=createRequire(import.meta.url),A=await require(fileURLToPath(new URL('simulators/assets/vendor/ammo/ammo.wasm.js',root)))({wasmBinary:file('simulators/assets/vendor/ammo/ammo.wasm.wasm')});
const fetchAsset=async(url)=>{const u=new URL(url,'https://local.invalid');return new Response(readFileSync(u.protocol==='file:'?u:new URL(u.pathname.slice(1),root)));};
for(const mode of ['transport','pickup'])test(`G1 ${mode}: initial policy observations agree and subsequent measurements come from real Bullet`,async()=>{
  const options={mode,settings:{mass:mode==='pickup'?.6:2,friction:.6,speed:.35,gripForce:80},fetchAsset};
  const mujoco=await createG1World(options);let bullet;
  try{
    bullet=await createG1BulletWorld({...options,ammo:A});
    const initial=bullet.snapshot(),start=initial.robot.basePosition;
    assert.equal(bullet.model,null);assert.equal(bullet.data,null);
    assert.equal(initial.joints.length,29);assert.ok(Math.abs(initial.robot.massKg-33.331142)<1e-6);
    assert.equal(bullet.native.modelInfo.renderGaps.length,0);
    if(mode==='transport')assert.equal(initial.bodies.filter(b=>b.name.startsWith('task-wheel-')).length,4);
    else assert.equal(initial.bodies.filter(b=>b.name.startsWith('task-wheel-')).length,0);
    mujoco.step({command:[.35,0,0],gripForce:80});bullet.step({command:[.35,0,0],gripForce:80});
    const expected=mujoco.controller.lastObservation,actual=bullet.controller.lastObservation;
    assert.equal(actual.length,expected.length);
    const difference=Math.max(...actual.map((v,i)=>Math.abs(v-expected[i])));
    assert.ok(difference<2e-5,`Initial source/torso/IMU/joint observations differ by ${difference}.`);
    const maximumEffort=new Map(bullet.manifest.joints.map(j=>[j.name,j.limit?.effort]));
    let last,seenContacts=false;
    for(let i=0;i<499;i++){
      last=bullet.step({command:[.35,0,0],gripForce:80});
      assert.ok([...last.robot.basePosition,...last.object.position,...last.object.quaternionXyzw].every(Number.isFinite));
      assert.ok(last.joints.every(j=>Number.isFinite(j.position)&&Number.isFinite(j.velocity)&&Math.abs(j.torque)<=maximumEffort.get(j.name)+1e-9));
      assert.ok(last.contactDetails.every(c=>Number.isFinite(c.impulse)&&c.impulse>=0));seenContacts ||= last.contacts>0;
      assert.ok(Number.isFinite(last.summary.maximumLiftM)&&Number.isFinite(last.summary.maximumObjectTravelM));
    }
    assert.ok(Math.abs(last.time-.5)<1e-9);assert.ok(seenContacts,'Native contacts are generated during the rollout.');
    assert.ok(Math.hypot(...last.robot.basePosition.map((v,i)=>v-start[i]))>.005,'The root evolves under native dynamics.');
    assert.ok(bullet.controller.lastObservation.every(Number.isFinite));
    assert.match(bullet.metadata.transfer,/not for this maximal-coordinate Bullet conversion/u);
  }finally{bullet?.dispose();mujoco.dispose();}
});
