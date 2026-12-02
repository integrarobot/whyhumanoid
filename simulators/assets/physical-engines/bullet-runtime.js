import {BULLET_BUILD} from './bullet-loader.js';
import {bulletGeometryDescriptor} from './bullet-geometry.js';
import {add,sub,scale,dot,cross,norm,unit,qmul,qrotate,identity,origin,compose,inverse,point,align,compilePhysicalModel} from './bullet-math.js';

const finite=(x,label)=>{if(!Number.isFinite(x))throw new Error(`Missing or invalid ${label}`);return x;};
const positive=(x,label)=>{finite(x,label);if(x<=0)throw new Error(`Nonpositive ${label}`);return x;};
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

/** Fresh Bullet simulation. No frame teleporting, qpos writes, generic robot mass
 * substitution, root-position servos, or external object COM tow is used here.
 * targets = {jointName:{position,velocity?,kp,kd,maxEffort?}}; maxEffort can only
 * reduce the model's limit. Missing effort limits prevent actuation of that joint.
 */
export function createBulletWorld(A,manifest,options={}) {
  const compiled=compilePhysicalModel(manifest),owned=[],bodies=[],constraints=[],robotGroups=new Map(),linkIndex=new Map(),jointList=[],geometry=[],renderBindings=[],renderGaps=[];
  let time=0,disposed=false,grasp=null,graspEngaged=false,forceN=0,rawForceN=0,taskBody=null;
  const own=(v)=>{owned.push(v);return v;};
  const v3=(v)=>own(new A.btVector3(...v));
  const tf=(t)=>{const a=own(new A.btTransform());a.setIdentity();a.setOrigin(v3(t.position));a.setRotation(own(new A.btQuaternion(...t.quaternion)));return a;};
  const xyz=(v)=>[v.x(),v.y(),v.z()];
  const readTf=(t)=>{const q=t.getRotation();const value={position:xyz(t.getOrigin()),quaternion:[q.x(),q.y(),q.z(),q.w()]};A.destroy(q);return value;};
  const physicsPose=(b)=>readTf(b.body.getCenterOfMassTransform());
  const groupPose=(b)=>compose(physicsPose(b),inverse(b.comFrame));
  const linkPose=(name)=>{const entry=linkIndex.get(name);if(!entry)throw new Error(`Unknown physical link ${name}`);return compose(groupPose(entry.body),entry.pose);};
  const tempVector=(v,fn)=>{const t=new A.btVector3(...v);try{return fn(t);}finally{A.destroy(t);}};
  const collisionConfig=own(new A.btDefaultCollisionConfiguration()),dispatcher=own(new A.btCollisionDispatcher(collisionConfig)),broadphase=own(new A.btDbvtBroadphase()),solver=own(new A.btSequentialImpulseConstraintSolver());
  const world=own(new A.btDiscreteDynamicsWorld(dispatcher,broadphase,solver,collisionConfig));
  world.setGravity(v3(options.gravity??[0,0,-9.81]));
  world.getSolverInfo().set_m_numIterations(options.solverIterations??80);
  const basePose=origin(options.basePose??manifest.initialBasePose??identity());
  const friction=options.friction??.6,margin=options.collisionMargin??.001;
  positive(friction,'floor friction');finite(margin,'collision margin');if(margin<0||margin>.02)throw new Error('Invalid collision margin');
  function renderGeometry(name,item){const descriptor=bulletGeometryDescriptor(item,{id:geometry.length,name:item.name??`${name}-${geometry.length}`,meshData:options.visualMeshes});if(!descriptor){renderGaps.push({body:name,asset:item.geometry.asset??item.geometry.filename,reason:'Original visual mesh triangles were not loaded; no replacement mesh is fabricated.'});return;}geometry.push(descriptor);renderBindings.push({id:descriptor.id,name,local:item.origin?.position?item.origin:origin(item.origin)});}

  function shape(geometry) {
    let s;
    if(geometry.type==='box'){if(!geometry.size?.every((x)=>Number.isFinite(x)&&x>0))throw new Error('Invalid box dimensions');s=own(new A.btBoxShape(v3(geometry.size.map((v)=>v/2))));}
    else if(geometry.type==='sphere')s=own(new A.btSphereShape(positive(geometry.radius,'sphere radius')));
    else if(geometry.type==='cylinder')s=own(new A.btCylinderShapeZ(v3([positive(geometry.radius,'cylinder radius'),geometry.radius,positive(geometry.length,'cylinder length')/2])));
    else if(geometry.type==='capsule')s=own(new A.btCapsuleShapeZ(positive(geometry.radius,'capsule radius'),positive(geometry.length,'capsule segment length')));
    else if(geometry.type==='mesh'){
      const key=geometry.vertexData?.url??geometry.vertexData?.path,vertices=geometry.vertices??options.meshVertices?.get?.(key)??options.meshVertices?.[key];
      if(!vertices||vertices.length<12||vertices.length%3)throw new Error(`Missing collision vertices: ${key??geometry.asset}`);
      const meshScale=geometry.scale??[1,1,1];if(!meshScale.every((x)=>Number.isFinite(x)&&x>0))throw new Error('Invalid mesh scale');
      s=own(new A.btConvexHullShape());const p=new A.btVector3(0,0,0);
      try{for(let i=0;i<vertices.length;i+=3){p.setValue(vertices[i]*meshScale[0],vertices[i+1]*meshScale[1],vertices[i+2]*meshScale[2]);s.addPoint(p,false);}s.recalcLocalAabb();}
      finally{A.destroy(p);}
    }else throw new Error(`Unsupported collision geometry ${geometry.type}`);
    if(s.setMargin)s.setMargin(margin);return s;
  }
  function addBody({name,mass,collisions,pose,comFrame=identity(),principal=null,group=1,mask=7}) {
    const s=collisions.length?own(new A.btCompoundShape()):own(new A.btEmptyShape());
    for(const c of collisions){const local=compose(inverse(comFrame),c.origin?.position?c.origin:origin(c.origin));s.addChildShape(tf(local),shape(c.geometry));}
    const inertia=v3(principal??[0,0,0]);if(mass>0&&!principal)s.calculateLocalInertia(mass,inertia);
    const start=compose(pose,comFrame),motion=own(new A.btDefaultMotionState(tf(start))),info=own(new A.btRigidBodyConstructionInfo(mass,motion,s,inertia));
    info.set_m_friction(Math.sqrt(friction));info.set_m_restitution(0);info.set_m_linearDamping(0);info.set_m_angularDamping(0);
    const body=own(new A.btRigidBody(info));body.setActivationState(4);body.setUserIndex(bodies.length+1);world.addRigidBody(body,group,mask);
    const b={name,body,mass,shape:s,comFrame,group,mask};bodies.push(b);if(group!==1)for(const c of collisions)renderGeometry(name,c);return b;
  }
  function registerConstraint(c,a,b) {constraints.push(c);world.addConstraint(c,true);return c;}
  for(const g of compiled.clusters){
    const isRoot=g.name===compiled.linkFrames.get(manifest.rootLink).group;
    const b=addBody({name:g.name,mass:options.fixedBase&&isRoot?0:g.mass,principal:g.principal,collisions:g.collisions,pose:compose(basePose,g.zeroPose),comFrame:g.comFrame,group:1,mask:options.selfCollision===false?6:7});
    robotGroups.set(g.name,b);
  }
  for(const [name,frame]of compiled.linkFrames)linkIndex.set(name,{body:robotGroups.get(frame.group),pose:frame.pose});
  for(const link of manifest.links)for(const item of link.visuals?.length?link.visuals:link.collisions??[])renderGeometry(link.name,item);
  for(const j of compiled.joints){
    const a=robotGroups.get(j.parentGroup),b=robotGroups.get(j.childGroup),axisFrame={position:[0,0,0],quaternion:align(j.type==='prismatic'?[1,0,0]:[0,0,1],j.axis)};
    const atWorld=compose(basePose,j.worldZeroJoint),jointWorld=compose(atWorld,axisFrame);
    const frameA=compose(inverse(physicsPose(a)),jointWorld),frameB=compose(inverse(physicsPose(b)),jointWorld);
    let c,coordinateReference=j.referencePosition??0;
    if(j.type==='prismatic'){
      c=own(new A.btSliderConstraint(a.body,b.body,tf(frameA),tf(frameB),true));
      if(!Number.isFinite(j.limit?.lower)||!Number.isFinite(j.limit?.upper)||j.limit.lower>j.limit.upper)throw new Error(`Invalid translation limits ${j.name}`);
      c.setLowerLinLimit(j.limit.lower-(j.referencePosition??0));c.setUpperLinLimit(j.limit.upper-(j.referencePosition??0));c.setLowerAngLimit(0);c.setUpperAngLimit(0);c.setPoweredLinMotor(false);
    }else {
      if(j.type==='revolute'){
        if(!Number.isFinite(j.limit?.lower)||!Number.isFinite(j.limit?.upper)||j.limit.lower>j.limit.upper)throw new Error(`Invalid hinge limits ${j.name}`);
        if(j.limit.upper-j.limit.lower>2*Math.PI)throw new Error(`Hinge ${j.name} has a bounded range wider than one revolution; this Ammo hinge wrapper cannot preserve it.`);
        // Bullet normalises bounded hinge limits to [-pi, pi]. Centre its
        // internal coordinate on the source range, independently of q_initial.
        // Rotating a constraint frame about its hinge axis changes only this
        // coordinate reference; the source body pose and joint axis stay exact.
        coordinateReference=(j.limit.lower+j.limit.upper)/2;
        const delta=(j.referencePosition??0)-coordinateReference;
        if(Math.abs(delta)>Math.PI+1e-8)throw new Error(`Initial hinge ${j.name} lies outside the supported angle branch.`);
        frameB.quaternion=qmul(frameB.quaternion,[0,0,Math.sin(delta/2),Math.cos(delta/2)]);
      }
      c=own(new A.btHingeConstraint(a.body,b.body,tf(frameA),tf(frameB),true));
      if(j.type==='revolute')c.setLimit(j.limit.lower-coordinateReference,j.limit.upper-coordinateReference,.9,.3,1);
      else c.setLimit(1,-1,.9,.3,1);
      c.enableMotor(false);
    }
    registerConstraint(c,a,b);
    const groupToJoint=compose(inverse(compiled.clusters.find((g)=>g.name===j.parentGroup).zeroPose),j.worldZeroJoint);
    jointList.push({...j,a,b,constraint:c,coordinateReference,axisInParent:qrotate(groupToJoint.quaternion,j.axis),position:j.referencePosition??0,velocity:0,torque:0,passiveTorque:0,rawAngle:0});
  }
  const floor=addBody({name:'floor',mass:0,collisions:[{origin:{xyz:[0,0,-.05],rpy:[0,0,0]},geometry:{type:'box',size:[20,20,.1]}}],pose:identity(),group:2,mask:5});

  function jointState(j) {
    const raw=j.type==='prismatic'?j.constraint.getLinearPos():j.constraint.getHingeAngle();
    if(j.type==='continuous'){let d=raw-j.rawAngle;while(d>Math.PI)d-=2*Math.PI;while(d< -Math.PI)d+=2*Math.PI;j.position+=d;}else j.position=raw+j.coordinateReference;
    j.rawAngle=raw;
    const axis=qrotate(groupPose(j.a).quaternion,j.axisInParent);
    if(j.type==='prismatic')j.velocity=dot(sub(xyz(j.b.body.getLinearVelocity()),xyz(j.a.body.getLinearVelocity())),axis);
    else j.velocity=dot(sub(xyz(j.b.body.getAngularVelocity()),xyz(j.a.body.getAngularVelocity())),axis);
    return axis;
  }
  function forceAt(b,force,worldPoint) {const relative=sub(worldPoint,physicsPose(b).position);tempVector(force,(f)=>tempVector(relative,(r)=>b.body.applyForce(f,r)));b.body.activate(true);}
  function velocityAt(b,worldPoint) {return add(xyz(b.body.getLinearVelocity()),cross(xyz(b.body.getAngularVelocity()),sub(worldPoint,physicsPose(b).position)));}
  function bodyFor(name){const mapped=linkIndex.get(name);return mapped?.body??bodies.find((b)=>b.name===name);}
  function worldPoint(name,p){const b=bodyFor(name);if(!b)throw new Error(`Unknown body ${name}`);return point(linkIndex.has(name)?linkPose(name):groupPose(b),p);}
  function contacts() {
    const result=[];
    for(let i=0;i<dispatcher.getNumManifolds();i++){
      const m=dispatcher.getManifoldByIndexInternal(i),a=bodies[m.getBody0().getUserIndex()-1],b=bodies[m.getBody1().getUserIndex()-1];
      for(let j=0;j<m.getNumContacts();j++){const c=m.getContactPoint(j);if(c.getDistance()<=.002)result.push({a:a?.name??'unknown',b:b?.name??'unknown',positionA:xyz(c.getPositionWorldOnA()),positionB:xyz(c.getPositionWorldOnB()),distance:c.getDistance(),impulse:c.getAppliedImpulse()});}
    }return result;
  }
  function addTaskObject(parameters={}) {
    if(taskBody)throw new Error('A task object already exists; create a new world to reset.');
    const mass=parameters.mass??2;if(!Number.isFinite(mass)||mass<.2||mass>12)throw new Error('Task object mass must be 0.2–12 kg');
    const task=parameters.task??'pickup',half=parameters.halfExtents??parameters.objectHalfExtents??(task==='transport'?[.14,.18,.28]:[.09,.09,.09]),position=parameters.position??[parameters.distance??.6,parameters.offset??-.35,task==='transport'?half[2]+.02+(parameters.wheelRadius??.06):half[2]+.005],quaternion=parameters.quaternionXyzw??parameters.quaternion??[0,0,0,1];
    if(half.length!==3||!half.every(v=>Number.isFinite(v)&&v>0)||position.length!==3||!position.every(Number.isFinite)||quaternion.length!==4||!quaternion.every(Number.isFinite)||norm(quaternion)<1e-9)throw new Error('Invalid source object dimensions or pose');
    const pose={position,quaternion:scale(quaternion,1/norm(quaternion))},collisions=[{origin:identity(),geometry:{type:'box',size:half.map(v=>v*2)}}];
    if(task==='transport'&&parameters.withHandle!==false)collisions.push({origin:{xyz:[0,0,half[2]+.13],rpy:[0,0,0]},geometry:{type:'box',size:[.025,.025,.26]}},{origin:{xyz:[0,0,half[2]+.27],rpy:[0,0,0]},geometry:{type:'box',size:[.24,.025,.025]}});
    const principal=parameters.inertiaDiagonal??(task==='pickup'?[mass/3*(half[1]**2+half[2]**2),mass/3*(half[0]**2+half[2]**2),mass/3*(half[0]**2+half[1]**2)]:null);
    taskBody=addBody({name:'task-object',mass:task==='transport'?mass-.12:mass,principal,collisions,pose,group:4,mask:7});
    const wheelPositions=parameters.wheelPositions??[-1,1].flatMap(x=>[-1,1].map(y=>[x*Math.max(.01,half[0]-.03),y*Math.max(.01,half[1]-.03),-half[2]-.02]));
    if(task==='transport'&&(wheelPositions.length!==4||!wheelPositions.every(p=>p.length===3&&p.every(Number.isFinite))))throw new Error('The task suitcase requires four explicit finite wheel positions');
    if(task==='transport')for(const [i,p]of wheelPositions.entries()){
      const wheelPose=compose(pose,{position:p,quaternion:[0,0,0,1]});
      const wheel=addBody({name:`task-wheel-${i}`,mass:.03,collisions:[{origin:{xyz:[0,0,0],rpy:[Math.PI/2,0,0]},geometry:{type:'cylinder',radius:parameters.wheelRadius??.06,length:parameters.wheelWidth??.044}}],pose:wheelPose,group:4,mask:7});
      const c=own(new A.btHingeConstraint(taskBody.body,wheel.body,v3(p),v3([0,0,0]),v3([0,1,0]),v3([0,1,0]),true));c.setLimit(1,-1,.9,.3,1);c.enableMotor(false);registerConstraint(c,taskBody,wheel);
      wheel.passiveAxle={base:taskBody,constraint:c};
    }
    return taskBody;
  }
  if(options.task)addTaskObject({...options.parameters,task:options.task});

  function applyGrasp() {
    forceN=0;rawForceN=0;if(!grasp?.enabled||!taskBody){graspEngaged=false;return;}
    const hand=bodyFor(grasp.robotLink);if(!hand)throw new Error('Unknown grasp link');
    const pA=worldPoint(grasp.robotLink,grasp.robotPoint??[0,0,0]),pB=worldPoint('task-object',grasp.objectPoint??[0,0,0]);
    const distance=norm(sub(pA,pB)),threshold=grasp.maxDistance??.06;
    if(threshold<=0||threshold>.16)throw new Error('Invalid grasp engagement distance');
    if(!graspEngaged&&!grasp.preAttached&&distance>threshold)return;
    graspEngaged=true;
    const delta=sub(pA,pB),relativeVelocity=sub(velocityAt(hand,pA),velocityAt(taskBody,pB));let raw;
    if(grasp.mode==='tendon'||grasp.mode==='spatial-tendon'||grasp.restLength>0){
      const rest=grasp.restLength??0;if(!Number.isFinite(rest)||rest<0)throw new Error('Invalid tendon rest length');
      const n=scale(delta,1/Math.max(distance,1e-12)),rate=dot(relativeVelocity,n),spring=(grasp.kp??800)*(distance-rest),damper=(grasp.kd??40)*rate;
      // MuJoCo's single rest-length spatial spring is bilateral: a shorter
      // length produces compression. A cable is a distinct, tension-only mode.
      const tension=grasp.mode==='spatial-tendon'?spring+damper:(distance>=rest?Math.max(0,spring+damper):0);
      raw=scale(n,tension);
    }
    else raw=add(scale(delta,grasp.kp??800),scale(relativeVelocity,grasp.kd??40));
    const limit=grasp.maxForce??90;if(!Number.isFinite(limit)||limit<0||limit>500)throw new Error('Invalid grasp force cap');
    rawForceN=norm(raw);const f=scale(raw,Math.min(1,limit/Math.max(rawForceN,1e-12)));forceN=norm(f);
    forceAt(taskBody,f,pB);forceAt(hand,scale(f,-1),pA);
  }
  function state() {
    if(disposed)throw new Error('Bullet world is disposed');
    const physicalBodies=manifest.links.map((l)=>{const p=linkPose(l.name);return {id:l.name,name:l.name,position:p.position,quaternionXyzw:p.quaternion};});
    for(const b of bodies.filter((b)=>b.group!==1)){const p=groupPose(b);physicalBodies.push({id:b.name,name:b.name,position:p.position,quaternionXyzw:p.quaternion});}
    const base=linkPose(manifest.rootLink),object=taskBody?groupPose(taskBody):null;
    return {time,engine:BULLET_BUILD,robot:{basePosition:base.position,baseQuaternion:base.quaternion},bodies:physicalBodies,
      geoms:renderBindings.map((g)=>{const pose=compose(linkIndex.has(g.name)?linkPose(g.name):groupPose(bodyFor(g.name)),g.local);return {id:g.id,position:pose.position,quaternionXyzw:pose.quaternion};}),
      joints:jointList.map((j)=>{jointState(j);return {name:j.name,position:j.position,velocity:j.velocity,torque:j.torque,passiveTorque:j.passiveTorque,effortLimit:j.limit?.effort??null};}),
      object:object?{position:object.position,quaternionXyzw:object.quaternion,speed:norm(xyz(taskBody.body.getLinearVelocity()))}:null,contacts:contacts(),graspEngaged,forceN};
  }
  function step(dt=options.timestep??.002,targets={}) {
    if(disposed)throw new Error('Bullet world is disposed');if(!Number.isFinite(dt)||dt<=0||dt>.01)throw new Error('Physics step must be positive and at most 10 ms');
    for(const j of jointList){
      const axis=jointState(j),target=targets[j.name];j.torque=0;
      const damping=Number.isFinite(j.dynamics?.damping)?j.dynamics.damping:0,frictionLoss=Number.isFinite(j.dynamics?.friction)?j.dynamics.friction:0,stiffness=Number.isFinite(j.dynamics?.stiffness)?j.dynamics.stiffness:0;
      j.passiveTorque=-damping*j.velocity-(Math.abs(j.velocity)>1e-5?frictionLoss*Math.sign(j.velocity):0)-stiffness*(j.position-(j.dynamics?.springReference??0));
      if(target!==undefined&&target!==null){
        const p=typeof target==='number'?{position:target,kp:80,kd:4}:target;
        const effort=positive(j.limit?.effort,`${j.name} source effort limit`),cap=Math.min(effort,p.maxEffort===undefined?effort:positive(p.maxEffort,'requested effort cap'));
        if(p.torque!==undefined)j.torque=clamp(finite(p.torque,'direct joint effort'),-cap,cap);
        else {
          let destination=finite(p.position,'joint position target');if(j.type!=='continuous')destination=clamp(destination,j.limit.lower,j.limit.upper);
          const vmax=Number.isFinite(j.limit?.velocity)&&j.limit.velocity>0?j.limit.velocity:(p.maxVelocity===undefined?Infinity:positive(p.maxVelocity,'controller velocity cap')),velocity=clamp(p.velocity??0,-vmax,vmax);
          const kp=finite(p.kp??80,'controller kp'),kd=finite(p.kd??4,'controller kd');if(kp<0||kd<0)throw new Error('Controller gains cannot be negative');
          let error=destination-j.position;if(j.type==='continuous')error=Math.atan2(Math.sin(error),Math.cos(error));
          j.torque=clamp(kp*error+kd*(velocity-j.velocity),-cap,cap);
        }
        if(Number.isFinite(j.limit?.velocity)&&j.limit.velocity>0&&Math.abs(j.velocity)>j.limit.velocity&&Math.sign(j.torque)===Math.sign(j.velocity))j.torque=0;
      }
      const physical=scale(axis,j.torque+j.passiveTorque);
      if(j.type==='prismatic'){
        const anchor=point(groupPose(j.a),compose(inverse(compiled.clusters.find((g)=>g.name===j.parentGroup).zeroPose),j.worldZeroJoint).position);
        forceAt(j.b,physical,anchor);forceAt(j.a,scale(physical,-1),anchor);
      }else {tempVector(physical,(f)=>j.b.body.applyTorque(f));tempVector(scale(physical,-1),(f)=>j.a.body.applyTorque(f));}
    }
    for(const w of bodies.filter((b)=>b.passiveAxle)){const axis=qrotate(groupPose(w.passiveAxle.base).quaternion,[0,1,0]),velocity=dot(sub(xyz(w.body.getAngularVelocity()),xyz(w.passiveAxle.base.body.getAngularVelocity())),axis),torque=scale(axis,-.001*velocity);tempVector(torque,(f)=>w.body.applyTorque(f));tempVector(scale(torque,-1),(f)=>w.passiveAxle.base.body.applyTorque(f));}
    applyGrasp();world.stepSimulation(dt,0,dt);time+=dt;return state();
  }
  function dispose() {if(disposed)return;disposed=true;for(const c of constraints)world.removeConstraint(c);for(const b of bodies)world.removeRigidBody(b.body);for(let i=owned.length-1;i>=0;i--)A.destroy(owned[i]);}
  return {engine:BULLET_BUILD,manifest,compiled,geometry,step,state,snapshot:state,addTaskObject,setGrasp:(config)=>{grasp=config;if(!config?.enabled)graspEngaged=false;},dispose,
    getGraspForceInfo:()=>({rawForceN,appliedForceN:forceN}),
    getPointState:(name,localPoint=[0,0,0])=>{const b=bodyFor(name),p=worldPoint(name,localPoint);return {position:p,velocity:velocityAt(b,p)};},
    getBodyState:(name)=>{const b=bodyFor(name);if(!b)throw new Error(`Unknown body ${name}`);const p=physicsPose(b);return {name,mass:b.mass,centerOfMassPosition:p.position,centerOfMassQuaternion:p.quaternion,linearVelocity:xyz(b.body.getLinearVelocity()),angularVelocity:xyz(b.body.getAngularVelocity())};},
    raycast:(from,to,{mask=7}={})=>{if(disposed)throw new Error('Bullet world is disposed');const a=new A.btVector3(...from),b=new A.btVector3(...to),callback=new A.ClosestRayResultCallback(a,b);try{callback.set_m_collisionFilterMask(mask);world.rayTest(a,b,callback);if(!callback.hasHit())return null;const fraction=callback.get_m_closestHitFraction(),body=bodies[callback.get_m_collisionObject().getUserIndex()-1];return {body:body?.name??null,fraction,distance:norm(sub(to,from))*fraction,point:add(from,scale(sub(to,from),fraction))};}finally{A.destroy(callback);A.destroy(b);A.destroy(a);}},
    modelInfo:{source:manifest.source,bodyGroups:compiled.clusters.length,joints:jointList.length,massKg:compiled.clusters.reduce((s,g)=>s+g.mass,0),collisionMode:'Source primitives; convex hulls of original mesh vertices',jointLosses:'Unspecified source damping/friction add no passive loss; this is an idealisation, not measured hardware loss.',root:'Free dynamic base unless fixedBase was explicitly requested',collisionMargin:margin,selfCollision:options.selfCollision!==false,renderGaps}};
}
