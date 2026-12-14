import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createLocomotionWorld,verifiedAsset} from '../simulators/assets/locomotion-world.js';
const fetchAsset=async(url)=>{
  try { const b=readFileSync(fileURLToPath(url)); return {ok:true,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),json:async()=>JSON.parse(b)}; }
  catch { return {ok:false}; }
};
test('a corrupted downloaded model asset is rejected before physics compilation',async()=>{
  await assert.rejects(verifiedAsset('https://example.invalid/model', {path:'model',bytes:3,sha256:'0'.repeat(64)},async()=>({ok:true,arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer})), /integrity mismatch/);
});
for(const policyId of ['whole-body','legs-only'])test(`${policyId}: a force changes fresh dynamics; reset removes it; sustained force preserves a measured fall`,async()=>{
  const world=await createLocomotionWorld({policyId,fetchAsset});
  try {
    const advance=(ticks)=>{for(let i=0;i<ticks&&!world.fallen;i++)world.step();return world.sample();};
    advance(100);advance(50);const unforced=world.record().frames;
    world.reset();advance(100);world.push(70,1,.15);advance(50);const forced=world.record().frames;
    const largestResponse=Math.max(...forced.map((f,i)=>Math.hypot(...f.basePosition.map((n,j)=>n-unforced[i].basePosition[j]))));
    assert(largestResponse>.005,'The same controller and initial state respond to an applied force, even when the controller later recovers');
    assert.equal(world.record().events.filter(e=>e.type==='push').length,1);
    world.reset();assert.equal(world.sample().time,0);assert.equal(world.record().events.length,0);
    advance(100);world.push(250,1,1);const fallen=advance(250),record=world.record();
    assert(world.fallen,'A sustained extreme disturbance reaches the documented fall threshold');
    assert(fallen.basePosition[2]<.28||fallen.tiltDeg>70);
    assert.equal(record.outcome.hardwareValidated,false);
    const stopped=world.step();assert.equal(stopped.time,fallen.time,'A stopped fall cannot generate additional physics frames');
    assert(record.frames.every(f=>f.torques.every((tau,i)=>Math.abs(tau)<=world.config.effortLimits[i]+1e-5)));
    assert.throws(()=>world.setCommand([10,0,0]),/range/);
  } finally {world.dispose();}
});
