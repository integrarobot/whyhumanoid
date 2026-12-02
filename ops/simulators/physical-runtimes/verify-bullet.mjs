// Tests execute the unchanged upstream WASM binary, not a mock physics engine.
// node --no-warnings --test ops/simulators/physical-runtimes/verify-bullet.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createBulletWorld} from '../../../simulators/assets/physical-engines/bullet-runtime.js';
import {loadCollisionVertices} from '../../../simulators/assets/physical-engines/bullet-loader.js';
import {principalAxes,rotateTensor,compilePhysicalModel} from '../../../simulators/assets/physical-engines/bullet-math.js';
import {physicalManifestFromMujoco} from '../../../simulators/assets/physical-engines/bullet-mujoco.js';
import {initializeBulletJointPose,createBulletPhysicalWorld} from '../../../simulators/assets/physical-engines/bullet-factory.js';
import loadMujoco from '../../../simulators/assets/vendor/mujoco/mujoco.js';
const root=new URL('../../../',import.meta.url),file=(p)=>readFileSync(new URL(p,root));
const require=createRequire(import.meta.url),A=await require(fileURLToPath(new URL('simulators/assets/vendor/ammo/ammo.wasm.js',root)))({wasmBinary:file('simulators/assets/vendor/ammo/ammo.wasm.wasm')});
const close=(a,b,t=1e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<t,`${a} vs ${b}`);
const inertia=(x=.01,y=x,z=x)=>({ixx:x,ixy:0,ixz:0,iyy:y,iyz:0,izz:z});
function body(name,mass=1,size=[.1,.1,.1]){return {name,inertial:{mass,origin:{xyz:[0,0,0],rpy:[0,0,0]},inertia:inertia()},collisions:[{origin:{xyz:[0,0,0],rpy:[0,0,0]},geometry:{type:'box',size}}]};}
function model(links,joints=[],rootLink=links[0].name){return {schema:'physical-model-v1',id:'synthetic-verification-only',source:{scope:'Analytical test fixture, not a catalogue robot'},units:{length:'m',mass:'kg',inertia:'kg m2'},rootLink,links,joints};}
function pendulum(){const b=body('base',10),arm=body('arm',1,[.08,.08,.6]);arm.inertial.origin.xyz=[0,0,-.3];arm.inertial.inertia=inertia(.0305,.0305,.001);arm.collisions[0].origin.xyz=[0,0,-.3];return model([b,arm],[{name:'hinge',type:'revolute',parent:'base',child:'arm',origin:{xyz:[0,0,1.2],rpy:[0,0,0]},axis:[0,1,0],limit:{lower:-1.5,upper:1.5,effort:2,velocity:5},dynamics:{damping:0,friction:0}}]);}

test('upstream WASM bytes and licence match pinned provenance and the required classes really exist',()=>{
  const p=JSON.parse(file('simulators/assets/vendor/ammo/provenance.json'));
  for(const f of p.files){const b=file('simulators/assets/vendor/ammo/'+f.path);assert.equal(b.byteLength,f.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256);}
  assert.equal(p.licence,'zlib');assert.match(file('simulators/assets/vendor/ammo/LICENSE').toString(),/Permission is granted/u);
  for(const name of ['btRigidBody','btHingeConstraint','btSliderConstraint','btFixedConstraint','btConvexHullShape'])assert.equal(typeof A[name],'function');
  assert.equal(A.btMultiBody,undefined,'Do not claim reduced-coordinate multibody support in this wrapper.');
});
test('full inertia diagonalisation retains products of inertia and its principal-frame rotation',()=>{
  const original=[[.035,-.002,.003],[-.002,.027,.001],[.003,.001,.031]];
  const p=principalAxes(original),diagonal=p.moments.map((v,r)=>p.moments.map((_,c)=>r===c?v:0));
  const reconstructed=rotateTensor(diagonal,p.quaternion);
  for(let r=0;r<3;r++)for(let c=0;c<3;c++)close(reconstructed[r][c],original[r][c],1e-10);
  assert.throws(()=>principalAxes([[1,0,0],[0,-1,0],[0,0,1]]),/positive/u);
});
test('native borrowed quaternion getter storage is copied without being destroyed',()=>{
  const witness=new A.btTransform();witness.setIdentity();const borrowed=A.getPointer(witness.getRotation());
  assert.equal(A.getPointer(witness.getRotation()),borrowed,'The pinned binding returns shared native value storage');A.destroy(witness);
  const guarded=new Proxy(A,{get(target,key){if(key==='destroy')return value=>{assert.notEqual(A.getPointer(value),borrowed,'Only objects allocated by this adapter may be destroyed');target.destroy(value);};return Reflect.get(target,key);}});
  const rt=createBulletWorld(guarded,pendulum(),{fixedBase:true});
  try{for(let i=0;i<20;i++)assert.ok(rt.step(.001,{hinge:{torque:1}}).robot.basePosition.every(Number.isFinite));}finally{rt.dispose();}
});
test('real compiled MuJoCo conversion preserves a nonzero reference, off-origin hinge and compiled geom frames',async()=>{
  const M=await loadMujoco({wasmBinary:file('simulators/assets/vendor/mujoco/mujoco.wasm')});
  const model=M.MjModel.from_xml_string('<mujoco><compiler angle="radian"/><worldbody><body name="base" pos="0 0 1.2"><freejoint/><inertial pos="0 0 0" mass="2" diaginertia=".05 .05 .05"/><geom type="box" size=".05 .05 .05"/><body name="arm" pos=".4 0 0"><inertial pos="0 0 -.2" quat=".9238795325 0 0 .3826834324" mass="1" diaginertia=".015 .012 .004"/><joint name="offset_hinge" axis="0 1 0" pos=".1 0 0" ref=".4" range="-1 1" actuatorfrcrange="-2 2"/><geom name="arm_geom" type="box" size=".05 .05 .2" pos="0 0 -.2"/></body></body></worldbody></mujoco>');
  const data=new M.MjData(model);data.qpos[7]=.6;M.mj_forward(model,data);
  let rt;
  try{
    const manifest=physicalManifestFromMujoco(model,{data,nameOf:(type,id)=>M.mj_id2name(model,M.mjtObj[{body:'mjOBJ_BODY',jnt:'mjOBJ_JOINT',geom:'mjOBJ_GEOM'}[type]].value,id),rootBodyName:'base',source:{scope:'Synthetic actual MuJoCo compiler test'}});
    const hinge=manifest.joints.find(j=>j.name==='offset_hinge');close(hinge.referencePosition,.6);assert.deepEqual(hinge.childOrigin.xyz,[.1,0,0]);assert.equal(hinge.limit.effort,2);assert.equal(hinge.limit.velocity,null);
    rt=createBulletWorld(A,manifest,{fixedBase:true,gravity:[0,0,0]});const first=rt.snapshot();close(first.joints[0].position,.6,1e-6);
    for(const g of rt.geometry.filter(g=>g.sourceGeomId!==null)){const pose=first.geoms.find(x=>x.id===g.id);for(let i=0;i<3;i++)close(pose.position[i],data.geom_xpos[g.sourceGeomId*3+i],1e-6);}
    let s;for(let i=0;i<100;i++)s=rt.step(.002,{offset_hinge:{position:.8,kp:10,kd:1}});assert.ok(s.joints[0].position>.61);assert.ok(Math.abs(s.joints[0].torque)<=2);
  }finally{rt?.dispose();data.delete();model.delete();}
});
test('fixed clusters conserve mass, centre of mass and parallel-axis inertia instead of adding dummy masses',()=>{
  const a=body('a',2),b=body('b',1),frame={name:'camera',inertial:null,collisions:[]};a.inertial.inertia=inertia(.2);b.inertial.inertia=inertia(.1);
  const c=compilePhysicalModel(model([a,b,frame],[{name:'fixed',type:'fixed',parent:'a',child:'b',origin:{xyz:[1,0,0]}},{name:'camera',type:'fixed',parent:'b',child:'camera',origin:{xyz:[0,0,.2]}}]));
  assert.equal(c.clusters.length,1);close(c.clusters[0].mass,3);close(c.clusters[0].comFrame.position[0],1/3);close(c.clusters[0].inertia[0][0],.3);close(c.clusters[0].inertia[1][1],.3+2/3);
  const missing=body('unknown');missing.inertial=null;assert.throws(()=>compilePhysicalModel(model([missing])),/Missing inertia/u);
});
test('native hinge PD respects source torque caps and gravity leaves a physically meaningful tracking error',()=>{
  const results=[];
  for(const maxEffort of [1,2]){
    const rt=createBulletWorld(A,pendulum(),{fixedBase:true});let s,early;
    try {for(let n=0;n<1000;n++){s=rt.step(.002,{hinge:{position:.6,kp:20,kd:2,maxEffort}});assert.ok(Math.abs(s.joints[0].torque)<=maxEffort+1e-9);if(n===99)early=s.joints[0].position;}results.push(early);assert.ok(s.joints[0].position>0&&s.joints[0].position<.59);}
    finally{rt.dispose();}
  }
  assert.ok(results[1]-results[0]>.05,`Changing actual effort capacity changes acceleration during the same first 0.2 s: ${results}.`);
});
test('asymmetric source limits survive an initial pose whose upper limit is more than pi away',()=>{
  const source=pendulum();source.joints[0].limit.lower=-.53;source.joints[0].limit.upper=2.88;
  const posed=initializeBulletJointPose(source,{hinge:-.3}),rt=createBulletWorld(A,posed,{fixedBase:true,gravity:[0,0,0]});
  try{
    close(rt.snapshot().joints[0].position,-.3,1e-6);
    let s;for(let i=0;i<1800;i++)s=rt.step(.002,{hinge:{position:2.7,kp:15,kd:2}});
    close(s.joints[0].position,2.7,.02);
    for(let i=0;i<1800;i++)s=rt.step(.002,{hinge:{position:-10,kp:15,kd:2}});
    close(s.joints[0].position,-.53,.02);
  }finally{rt.dispose();}
});
test('a free base falls under gravity instead of following a prescribed root pose',()=>{
  const rt=createBulletWorld(A,model([body('falling',3)]),{basePose:{position:[0,0,2],quaternion:[0,0,0,1]}});
  try {const before=rt.state();let after;for(let n=0;n<100;n++)after=rt.step(.002);assert.ok(after.robot.basePosition[2]<before.robot.basePosition[2]-.15);assert.ok(rt.getBodyState('falling').linearVelocity[2]<-1.8);}
  finally{rt.dispose();}
});
test('native split impulse corrects initial floor penetration without injecting kinetic velocity',()=>{
  const velocities=[];
  for(const splitImpulse of [false,true]){
    const rt=createBulletWorld(A,model([body('penetrating',1)]),{gravity:[0,0,0],basePose:{position:[0,0,.0475],quaternion:[0,0,0,1]},splitImpulse});
    try{rt.step(.0002);velocities.push(rt.getBodyState('penetrating').linearVelocity[2]);}finally{rt.dispose();}
  }
  assert.ok(velocities[0]>1);assert.ok(Math.abs(velocities[1])<1e-5,`Native split correction retains zero physical vertical velocity: ${velocities}.`);
});
test('direct neural-policy torques bypass PD while respecting the same physical actuator limit',()=>{
  const rt=createBulletWorld(A,pendulum(),{fixedBase:true});
  try {const first=rt.step(.002,{hinge:{torque:1000}});assert.equal(first.joints[0].torque,2);const second=rt.step(.002,{hinge:{torque:-1000,maxEffort:.5}});assert.equal(second.joints[0].torque,-.5);assert.doesNotThrow(()=>rt.step(.002,{hinge:null}));}
  finally{rt.dispose();}
});
test('native ray queries see the original object dimensions and orientation and can filter the robot',()=>{
  const half=[.1025,.0625,.14],rt=createBulletWorld(A,model([body('observer')]),{fixedBase:true,basePose:{position:[0,0,2],quaternion:[0,0,0,1]},task:'pickup',parameters:{mass:1.3,halfExtents:half,position:[.4,0,1],quaternionXyzw:[0,0,Math.SQRT1_2,Math.SQRT1_2]}});
  try {const shape=rt.geometry.find(g=>g.name.startsWith('task-object'));assert.deepEqual(shape.size,half);const hit=rt.raycast([.4,0,2],[.4,0,0],{mask:6});assert.equal(hit.body,'task-object');close(hit.point[2],1.14,.002);close(hit.distance,.86,.002);const floor=rt.raycast([0,0,2],[0,0,-1],{mask:6});assert.equal(floor.body,'floor');close(floor.point[2],0,.002);}
  finally{rt.dispose();}
});
test('both task scenes accept the UI minimum mass and preserve the declared total mass',()=>{
  for(const task of ['pickup','transport']){
    const rt=createBulletWorld(A,model([body('observer')]),{fixedBase:true,basePose:{position:[0,0,2],quaternion:[0,0,0,1]},task,parameters:{mass:.2,position:[1,0,1]}});
    try{
      const frame=rt.step(.002);let total=rt.getBodyState('task-object').mass;
      for(const b of frame.bodies.filter(b=>b.name.startsWith('task-wheel-')))total+=rt.getBodyState(b.name).mass;
      close(total,.2,1e-10);assert.ok(frame.object.position.every(Number.isFinite));
    }finally{rt.dispose();}
  }
});
test('robot collision geometry supports an object through actual computed robot-object contacts',()=>{
  const rt=createBulletWorld(A,model([body('support',1,[.4,.4,.2])]),{fixedBase:true,basePose:{position:[0,0,1],quaternion:[0,0,0,1]},task:'pickup',parameters:{mass:2,position:[0,0,1.6]}});
  try {let s;for(let n=0;n<600;n++)s=rt.step(.002);assert.ok(s.contacts.some(c=>[c.a,c.b].includes('support')&&[c.a,c.b].includes('task-object')&&c.impulse>0));close(s.object.position[2],1.19,.01);assert.equal(s.graspEngaged,false);assert.equal(s.forceN,0);}
  finally{rt.dispose();}
});
test('grasp contact replacement excludes only the reviewed hand body and retains other robot-payload collisions',()=>{
  const torso=body('torso',5,[.6,.6,.2]),hand=body('hand',1,[.4,.4,.2]);
  const m=model([torso,hand],[{name:'hand_hinge',type:'revolute',parent:'torso',child:'hand',origin:{xyz:[0,0,.5]},axis:[0,1,0],limit:{lower:-.1,upper:.1,effort:2,velocity:2}}]);
  const rt=createBulletWorld(A,m,{fixedBase:true,basePose:{position:[0,0,.4],quaternion:[0,0,0,1]},gripperLinks:['hand'],task:'pickup',parameters:{mass:1,position:[0,0,1.4]}});
  try{
    let s;for(let i=0;i<600;i++)s=rt.step(.002);assert.ok(s.contacts.some(c=>[c.a,c.b].includes('hand')&&[c.a,c.b].includes('task-object')&&c.impulse>0));
    assert.equal(s.bodies.filter(b=>b.name==='hand').length,1);
    rt.setPayloadHandCollisions(false);for(let i=0;i<600;i++)s=rt.step(.002);
    assert.ok(!s.contacts.some(c=>[c.a,c.b].includes('hand')&&[c.a,c.b].includes('task-object')));
    assert.ok(s.contacts.some(c=>[c.a,c.b].includes('torso')&&[c.a,c.b].includes('task-object')&&c.impulse>0));close(s.object.position[2],.59,.01);
    assert.equal(rt.raycast([3,0,1],[3,0,-1]).body,'floor');
  }finally{rt.dispose();}
});
test('near-point coupling conserves pair momentum and creates off-centre torque; a distant hand cannot engage',()=>{
  for(const distance of [.18,1]){
    const rt=createBulletWorld(A,model([body('hand')]),{gravity:[0,0,0],basePose:{position:[0,0,2],quaternion:[0,0,0,1]},task:'pickup',parameters:{mass:2,position:[distance,0,2]}});
    rt.setGrasp({enabled:true,robotLink:'hand',robotPoint:[.05,.04,0],objectPoint:[-.09,0,0],maxDistance:.06,kp:100,kd:2,maxForce:20});
    try {let s;for(let n=0;n<100;n++){s=rt.step(.002);assert.ok(s.forceN<=20+1e-8);}const hand=rt.getBodyState('hand'),object=rt.getBodyState('task-object');
      for(let i=0;i<3;i++)close(hand.linearVelocity[i]*hand.mass+object.linearVelocity[i]*object.mass,0,1e-5);
      if(distance<.2){assert.equal(s.graspEngaged,true);assert.ok(Math.hypot(...object.angularVelocity)>.01,'Force at the grasp point creates angular motion.');}
      else {assert.equal(s.graspEngaged,false);assert.equal(s.forceN,0);close(object.centerOfMassPosition[0],distance,1e-6);}
    } finally {rt.dispose();}
  }
});
test('bilateral spatial tendon matches real MuJoCo compression while the explicit cable mode stays slack',async()=>{
  const M=await loadMujoco({wasmBinary:file('simulators/assets/vendor/mujoco/mujoco.wasm')});
  const source=M.MjModel.from_xml_string('<mujoco><option gravity="0 0 0"/><worldbody><body name="a" pos="0 0 2"><freejoint/><geom type="sphere" size=".05" mass="1"/><site name="a"/></body><body name="b" pos=".3 0 2"><freejoint/><geom type="sphere" size=".05" mass="1"/><site name="b"/></body></worldbody><tendon><spatial stiffness="80" damping="6" springlength=".5"><site site="a"/><site site="b"/></spatial></tendon></mujoco>');
  const data=new M.MjData(source);M.mj_forward(source,data);
  try{
    close(data.qfrc_passive[0],-16,1e-6);close(data.qfrc_passive[6],16,1e-6);
    for(const [mode,maxForce]of [['spatial-tendon',500],['spatial-tendon',10],['tendon',500]]){
      const rt=createBulletWorld(A,model([body('hand')]),{gravity:[0,0,0],basePose:{position:[0,0,2],quaternion:[0,0,0,1]},task:'pickup',parameters:{mass:1,position:[.3,0,2]}});
      try{
        rt.setGrasp({robotLink:'hand',enabled:true,mode,preAttached:true,restLength:.5,kp:80,kd:6,maxForce});
        const s=rt.step(.002),a=rt.getBodyState('hand'),b=rt.getBodyState('task-object');
        if(mode==='spatial-tendon'){const applied=Math.min(16,maxForce);close(s.forceN,applied,1e-4);close(rt.getGraspForceInfo().rawForceN,16,1e-4);close(rt.getGraspForceInfo().appliedForceN,applied,1e-4);close(a.linearVelocity[0]/.002,data.qfrc_passive[0]*applied/16,1e-3);close(b.linearVelocity[0]/.002,data.qfrc_passive[6]*applied/16,1e-3);}
        else {close(s.forceN,0);close(a.linearVelocity[0],0);close(b.linearVelocity[0],0);}
        close(a.linearVelocity[0]+b.linearVelocity[0],0,1e-6);
      }finally{rt.dispose();}
    }
  }finally{data.delete();source.delete();}
});
test('actual H2 URDF masses, articulations and original-mesh hulls run with finite state and floor contacts',async()=>{
  const m=JSON.parse(file('simulators/assets/physical-models/unitree_h2/manifest.json'));
  const vertices=await loadCollisionVertices(m,{fetchFile:async(url)=>{const b=file(url.replace(/^\//u,''));return {ok:true,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};}});
  const rt=createBulletWorld(A,m,{basePose:{position:[0,0,1.05],quaternion:[0,0,0,1]},meshVertices:vertices,task:'transport',parameters:{mass:2,position:[.6,-.35,.36]}});
  try {close(rt.modelInfo.massKg,m.links.reduce((s,l)=>s+(l.inertial?.mass??0),0),1e-8);assert.equal(rt.modelInfo.joints,m.joints.filter(j=>j.type!=='fixed').length);assert.ok(vertices.size>0);let s,contact=false;
    for(let n=0;n<600;n++){s=rt.step(.002);contact ||= s.contacts.some(c=>c.a==='floor'||c.b==='floor');assert.ok(s.bodies.every(b=>[...b.position,...b.quaternionXyzw].every(Number.isFinite)));}
    assert.ok(contact);assert.ok(s.robot.basePosition[2]<.8,'No balance controller is being disguised as a pose replay.');assert.equal(s.bodies.filter(b=>b.name.startsWith('task-wheel-')).length,4);
  }finally{rt.dispose();}
});
for(const id of ['unitree_r1','limx_luna','bxi_elf2'])test(`${id}: original meshes render and source masses/joints evolve in native Bullet`,async()=>{
  const manifest=JSON.parse(file(`simulators/assets/physical-models/${id}/manifest.json`));
  const fetchAsset=async(url)=>{const u=new URL(url,'https://local.invalid');return new Response(readFileSync(u.protocol==='file:'?u:new URL(u.pathname.slice(1),root)));};
  const world=await createBulletPhysicalWorld({manifest,ammo:A,fetchAsset,settings:{task:'pickup',mass:2}});
  try{
    close(world.method.massKg,manifest.links.reduce((s,l)=>s+(l.inertial?.mass??0),0),1e-8);
    assert.equal(world.method.renderGaps.length,0);assert.ok(world.geometry.some(g=>g.type==='mesh'&&g.vertices.length>0&&g.faces.length>0));
    const first=world.snapshot();let s,seenContacts=false;
    for(let i=0;i<200;i++){s=world.step({});seenContacts ||= s.contacts.length>0;assert.ok(s.bodies.every(b=>[...b.position,...b.quaternionXyzw].every(Number.isFinite)));for(const j of s.joints)assert.ok(Math.abs(j.torque)<=j.effortLimit+1e-9);}
    assert.equal(s.joints.length,manifest.joints.filter(j=>j.type!=='fixed').length);
    assert.ok(seenContacts);assert.ok(Math.abs(s.robot.basePosition[2]-first.robot.basePosition[2])>.01,'Initial-angle PD does not prescribe a root trajectory.');
  }finally{world.dispose();}
});
test('unsupported mimic articulations are blocked instead of becoming independently actuated fingers',()=>{
  const manifest=JSON.parse(file('simulators/assets/physical-models/unitree_h1_2/manifest.json'));
  assert.ok(manifest.joints.some(j=>j.mimic));assert.throws(()=>compilePhysicalModel(manifest),/Mimic joint requires an explicit transmission/u);
});
