import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {VERSION,MODEL,DEFAULTS,DURATION,SAMPLE_HZ,layout,pose,assess,parameters,exportPlan,norm,sub} from '../simulators/assets/workcell/workcell-core.mjs';
import {forward,tcp,MOVABLE,quaternion} from '../simulators/assets/workcell/g1-kinematics.mjs';
const near=(a,b,tol=1e-8)=>assert.ok(norm(sub(a,b))<tol,`${a} differs from ${b}`);
const source=new URL('./workcell/models/unitree-g1/g1_29dof_mode_15_with_dex1_1.urdf',import.meta.url);
test('robot identity, dimensions and OEM limits are pinned to the original URDF',()=>{
 const xml=readFileSync(source,'utf8');assert.equal(createHash('sha256').update(xml).digest('hex'),MODEL.urdfSha256);
 assert.equal(MODEL.catalogueId,'hum_FvlRWz-uljF55_Z6');assert.equal(MODEL.variant,'g1_29dof_mode_15_with_dex1_1');
 assert.ok(Math.abs(MODEL.standingVisualBounds.size[2]-1.32)<.004);assert.equal(MOVABLE.length,33);
 for(const j of MOVABLE){const entry=xml.match(new RegExp(`<joint\\s+name="${j.name}"[^>]*>([\\s\\S]*?)</joint>`));assert.ok(entry,j.name);const limit=entry[1].match(/<limit\s+([^>]+)\/>/)[1];for(const k of ['lower','upper','velocity'])assert.equal(j.limit[k],Number(limit.match(new RegExp(`${k}="([^"]+)"`))[1]));}
});
test('all link transforms match independent 4x4 URDF FK at each joint limit and seeded poses',()=>{
 const ref=JSON.parse(readFileSync(new URL('./workcell/g1-fk-reference.json',import.meta.url)));assert.equal(ref.urdfSha256,MODEL.urdfSha256);
 for(const c of ref.cases){const links=forward(c.q,ref.robotY);for(const [n,T]of Object.entries(c.links)){near(links[n].p,T.p);near(links[n].R,T.R);}}
});
test('baseline reaches sampled TCP positions and downward tool axes with OEM position and speed limits',()=>{
 const r=assess();assert.equal(r.withinSampledReach,true);assert.equal(r.unreachableSamples,0);assert.deepEqual(r.layoutIssues,[]);assert.ok(r.maxError<.002);assert.ok(r.maxOrientationError<Math.PI/180);assert.equal(r.jointLimitsRespected,true);assert.equal(r.velocityLimitsRespected,true);
});
test('joint interpolation remains bounded and FK drives the hands between sample times',()=>{
 let before=null;for(let i=0;i<=DURATION*60;i++){const f=pose(i/60),links=forward(f.joints,DEFAULTS.robotY);for(const s of ['R','L'])near(tcp(links,s).p,f[s].tcp);for(const j of MOVABLE){const q=f.joints[j.name];assert.ok(q>=j.limit.lower-1e-9&&q<=j.limit.upper+1e-9,j.name);if(before)assert.ok(Math.abs(q-before.joints[j.name])*60<=j.limit.velocity+1e-8,j.name+' speed');}before=f;}
});
test('all five connectors load, receive illustrative fill and reach output',()=>{
 const l=layout(),loaded=pose(15),done=pose(DURATION);loaded.connectors.forEach((v,i)=>{near(v.point,l.nest[i]);assert.equal(v.filled,0);});done.connectors.forEach((v,i)=>{near(v.point,l.output[i]);assert.equal(v.filled,1);assert.equal(v.held,false);});
});
test('targets and joint angles stay continuous across phase and dispensing transitions',()=>{
 for(const t of [3,6,9,12,15,18,20,22,24,26,28,31,34,37,40,43,46]){const a=pose(t-.00001),b=pose(t+.00001);for(const s of ['R','L'])near(a[s].target,b[s].target,.0001);for(const j of MOVABLE)assert.ok(Math.abs(a.joints[j.name]-b.joints[j.name])<.001,j.name);}
});
test('unreached layout keeps the OEM bounds and leaves failed transfers at source',()=>{
 const p={...DEFAULTS,nestY:.73,robotY:-.16},r=assess(p),done=pose(DURATION,p),l=layout(p);assert.equal(r.withinSampledReach,false);assert.ok(r.maxError>.2);assert.equal(r.jointLimitsRespected,true);assert.equal(r.velocityLimitsRespected,true);done.connectors.forEach((v,i)=>{near(v.point,l.input[i]);assert.equal(v.filled,0);});
});
test('footprints and strict settings validation reject invalid layouts without changing robot scale',()=>{
 assert.ok(assess({...DEFAULTS,inputX:.23}).layoutIssues.some(x=>x.includes('overlaps')));assert.ok(assess({...DEFAULTS,nestY:.88}).layoutIssues.some(x=>x.includes('beyond')));
 for(const p of [{tableHeight:0},{tableHeight:NaN},{script:'alert(1)'},{robotY:'0'},{constructor:1},{robotScale:2},null,[]])assert.throws(()=>parameters(p));assert.equal(parameters({nestY:.55}).nestY,.55);
});
test('export carries exact model revision, radians, joint values and remaining limitations',()=>{
 const out=exportPlan();assert.equal(out.version,VERSION);assert.equal(out.robot.urdfSha256,MODEL.urdfSha256);assert.equal(out.samples.length,DURATION*SAMPLE_HZ+1);assert.equal(out.angles,'radians');assert.match(out.assessment.scope,/No collision/);assert.match(out.assessment.scope,/rotation about that axis is free/);assert.match(out.timeBasis,/illustrative/);assert.equal(Object.keys(out.samples[0].joints).length,33);
});
test('GLB preserves the articulated OEM hierarchy, unit scale and same-origin CSP texture',()=>{
 const asset=new URL('../simulators/assets/workcell/humanoid-workcell.glb',import.meta.url),b=readFileSync(asset);assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(8),b.length);const g=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12))),names=new Map(g.nodes.map(n=>[n.name,n]));
 assert.ok(!g.nodes.some(n=>/^arm_[RL]_(upper|lower)$/.test(n.name)));for(const j of MOVABLE){const n=names.get('g1__'+j.child);assert.ok(n,j.name);assert.equal(n.extras.urdf_joint,j.name);assert.equal(n.extras.lower_limit,j.limit.lower);assert.equal(n.extras.upper_limit,j.limit.upper);near(n.scale??[1,1,1],[1,1,1]);}
 assert.ok(g.images.length>0);for(const image of g.images){assert.equal(image.bufferView,undefined);assert.equal(image.uri,'brand.png');assert.ok(existsSync(new URL(image.uri,asset)));}
});
