// Independent cross-engine initial-observation and real Bullet rollout checks.
// Full finite-duration task outcomes are checked by check-g1-task.mjs; these isolate observations and motor limits.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createG1World} from '../../../simulators/assets/physical-g1.js';
import {createG1BulletWorld} from '../../../simulators/assets/physical-g1-bullet.js';
const root=new URL('../../../',import.meta.url),file=(p)=>readFileSync(new URL(p,root));
const {loadTaskBullet}=await import('../../../simulators/assets/physical-engines/bullet-loader.js');const A=await loadTaskBullet();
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
    assert.match(bullet.metadata.transfer,/not for this Bullet contact/u);
  }finally{bullet?.dispose();mujoco.dispose();}
});
test('source rotor inertia keeps torque feedback stable at the declared 1 ms native step',async()=>{
  const world=await createG1BulletWorld({mode:'transport',settings:{mass:2},fetchAsset,ammo:A});
  try{let peak=0;assert.equal(world.timestep,.001);assert.match(world.engine.formulation,/Featherstone/);assert.ok(world.manifest.joints.filter(j=>j.type!=='fixed').every(j=>j.dynamics.armature===.01));assert.ok(!world.metadata.conversionGaps.some(g=>g.kind==='armature-not-mapped'));for(let i=0;i<50;i++){const f=world.step();for(const j of f.joints){peak=Math.max(peak,Math.abs(j.velocity));assert.ok(Math.abs(j.torque)<=j.effortLimit+1e-9);}}assert.ok(peak<10,`Source armature removes the previous >100 rad/s numerical explosion; measured ${peak}`);}
  finally{world.dispose();}
});
