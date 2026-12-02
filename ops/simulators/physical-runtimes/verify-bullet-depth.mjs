import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createG1BulletWorld} from '../../../simulators/assets/physical-g1-bullet.js';
import {loadPhysicalPolicies} from '../../../simulators/assets/physical-controllers.js';
import {loadTaskBullet} from '../../../simulators/assets/physical-engines/bullet-loader.js';
const root=new URL('../../../',import.meta.url),fetchAsset=async url=>{const u=new URL(url,'https://local.invalid');return new Response(readFileSync(u.protocol==='file:'?u:new URL(u.pathname.slice(1),root)));};
const A=await loadTaskBullet();assert.equal(typeof A.btTaskRaycaster,'function','The reviewed release must expose native batch sensor queries');
const world=await createG1BulletWorld({ammo:A,mode:'pickup',fetchAsset}),policies=await loadPhysicalPolicies({fetchAsset}),timings=[];
try{
 let frame=world.snapshot();
 for(const time of [.001,.5,1.5,2])await test(`Native ordered depth batch agrees with scalar rays and policy at ${time}s`,()=>{
  while(frame.time+1e-9<time)frame=world.step();
  const before=world.native.snapshot();let start=performance.now();const batch=Float32Array.from(world.readDepth());const batchMs=performance.now()-start;start=performance.now();const scalar=Float32Array.from(world.readDepth({scalar:true}));const scalarMs=performance.now()-start;
  assert.equal(batch.length,64*48);let difference=0,changedPixels=0;
  for(let i=0;i<batch.length;i++){assert.ok(Number.isFinite(batch[i])&&batch[i]>=.168/2.5&&batch[i]<=1);difference=Math.max(difference,Math.abs(batch[i]-scalar[i]));if(batch[i]!==scalar[i])changedPixels++;}
  assert.ok(difference<=1e-7,`Ordered pixel depths differ by ${difference}; changed ${changedPixels}`);
  const observation=world.controller.lastObservation,a=policies.box.network.forward(observation,batch),b=policies.box.network.forward(observation,scalar),actionDifference=Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
  assert.ok(actionDifference<2e-6,`The read-only query path must preserve the same policy input/action: ${actionDifference}`);
  const after=world.native.snapshot();assert.equal(after.time,before.time);assert.deepEqual(after.robot,before.robot);assert.deepEqual(after.joints,before.joints);assert.deepEqual(after.object,before.object);
  timings.push({time:frame.time,maximumPixelDifference:difference,changedPixels,maximumActionDifference:actionDifference,batchMs,scalarMs});
 });
 console.log(JSON.stringify({scope:'Same live Bullet world and ordered pixels; no sensor call advances physics',timings}));
}finally{world.dispose();}
