import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import { DEFAULTS, DURATION, layout, pose, solveArm, assess, parameters, exportPlan, norm, sub } from '../simulators/assets/workcell/workcell-core.mjs';
const near=(a,b,tol=1e-8)=>assert.ok(norm(sub(a,b))<tol,`${a} differs from ${b}`);
test('baseline reaches every sampled wrist target and fixture footprints fit',()=>{
  const r=assess();assert.equal(r.withinSampledReach,true);assert.equal(r.unreachableSamples,0);assert.deepEqual(r.layoutIssues,[]);
});
test('IK preserves physical link lengths for reachable, unreachable and near-zero targets',()=>{
  for(const target of [[0,.5,1],[0,5,0],[.235,-.02,1.36],[.8,0,1.6]]){
    const a=solveArm([.235,-.02,1.36],target,1);
    assert.ok(Math.abs(norm(sub(a.elbow,a.shoulder))-.35)<1e-8);
    assert.ok(Math.abs(norm(sub(a.wrist,a.elbow))-.34)<1e-8);
    assert.ok(Number.isFinite(a.error));
  }
});
test('all five connectors load, receive the illustrative fill and reach output',()=>{
  const l=layout();const loaded=pose(15),done=pose(DURATION);
  loaded.connectors.forEach((v,i)=>{near(v.point,l.nest[i]);assert.equal(v.filled,0);});
  done.connectors.forEach((v,i)=>{near(v.point,l.output[i]);assert.equal(v.filled,1);assert.equal(v.held,false);});
});
test('wrist targets are continuous at phase and dispensing transitions',()=>{
  for(const t of [3,6,9,12,15,18,20,22,24,26,28,31,34,37,40,43,46]){
    const before=pose(t-.00001),after=pose(t+.00001);
    for(const s of ['R','L'])near(before[s].target,after[s].target,.0001);
  }
});
test('unreachable layout reports error and does not teleport connectors or fill them',()=>{
  const p={...DEFAULTS,nestY:.73,robotY:-.16};const r=assess(p),done=pose(DURATION,p),l=layout(p);
  assert.equal(r.withinSampledReach,false);assert.ok(r.maxError>.2);
  done.connectors.forEach((v,i)=>{near(v.point,l.input[i]);assert.equal(v.filled,0);});
});
test('footprint checks distinguish overlap and table overhang',()=>{
  assert.ok(assess({...DEFAULTS,inputX:-.23}).layoutIssues.some(x=>x.includes('overlaps')));
  assert.ok(assess({...DEFAULTS,nestY:.88}).layoutIssues.some(x=>x.includes('beyond')));
});
test('imported layout settings reject unknown, malformed and non-finite input',()=>{
  for(const p of [{tableHeight:0},{tableHeight:NaN},{script:'alert(1)'},{robotY:'0'},null,[]])assert.throws(()=>parameters(p));
  assert.equal(parameters({nestY:.55}).nestY,.55);
});
test('export states the scope and records samples derived from current settings',()=>{
  const p={...DEFAULTS,tableHeight:.88},out=exportPlan(p);
  assert.equal(out.schema,'whyhumanoid.workcell-plan');assert.equal(out.samples.length,553);
  assert.equal(out.settings.tableHeight,.88);assert.match(out.timeBasis,/illustrative/);
  assert.match(out.assessment.scope,/No joint limits/);near(out.samples.at(-1).connectors[0].point,layout(p).output[0]);
});
test('GLB textures use existing same-origin files compatible with the production CSP',()=>{
  const asset=new URL('../simulators/assets/workcell/humanoid-workcell.glb',import.meta.url),b=readFileSync(asset);
  assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(8),b.length);
  const g=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  assert.ok(g.images.length>0);
  for(const image of g.images){assert.equal(image.bufferView,undefined);assert.equal(image.uri,'brand.png');assert.ok(existsSync(new URL(image.uri,asset)));}
  const image=readFileSync(new URL('brand.png',asset));assert.equal(image.subarray(1,4).toString('ascii'),'PNG');
});
