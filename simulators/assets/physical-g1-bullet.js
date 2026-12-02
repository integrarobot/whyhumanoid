import {createG1World} from './physical-g1.js?v=task-controllers-20261202';
import {createG1StatePolicy} from './physical-controllers.js?v=task-controllers-20261202';
import {physicalManifestFromMujoco} from './physical-engines/bullet-mujoco.js?v=task-controllers-20261202';
import {createBulletWorld} from './physical-engines/bullet-runtime.js?v=task-controllers-20261202';
import {applyCertifiedHullProfile} from './physical-engines/bullet-hull-profile.js?v=task-controllers-20261202';
import {loadTaskBullet} from './physical-engines/bullet-loader.js?v=task-controllers-20261202';
import {compose,inverse,point,qmul,qrotate,qinv,add,sub,scale,norm,dot} from './physical-engines/bullet-math.js?v=task-controllers-20261202';

export const G1_BULLET_DEFAULTS=Object.freeze({timestep:.001,robotFriction:1/Math.sqrt(.6),splitImpulse:true,solverIterations:120,contactLatch:true,pickupStandHold:true,carryBalance:Object.freeze({kp:2,kd:.6,maximumOffsetRad:.3})});

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wxyz=(q)=>[q[3],q[0],q[1],q[2]];
const xyzw=(q)=>[q[1],q[2],q[3],q[0]];

/** Bullet is the only plant integrator. MuJoCo compiles and initializes the
 * sourced MJCF only. No second physical scene, analytical
 * observer or playback drives these task rollouts. */
export async function createG1BulletWorld({mode='pickup',settings={},progress=()=>{},fetchAsset=fetch,ammo=null}={}) {
  settings={...G1_BULLET_DEFAULTS,...settings};
  if(!['pickup','transport'].includes(mode))throw new Error('Choose a supported G1 task.');
  if(settings.carryBalance){const b=typeof settings.carryBalance==='object'?settings.carryBalance:{};settings.carryBalance={kp:Number(b.kp??2),kd:Number(b.kd??.6),maximumOffsetRad:Number(b.maximumOffsetRad??.3)};if(!Object.values(settings.carryBalance).every(Number.isFinite)||settings.carryBalance.kp<0||settings.carryBalance.kd<0||settings.carryBalance.maximumOffsetRad<0||settings.carryBalance.maximumOffsetRad>.3)throw new Error('Invalid bounded carry-balance settings.');}
  if(mode==='pickup'&&settings.carryReference===undefined){const response=await fetchAsset(new URL('./physical-controllers/g1-bullet-carry.json',import.meta.url).href);if(!response.ok)throw new Error('The reviewed carry-reference asset is unavailable');const bytes=new Uint8Array(await response.arrayBuffer()),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(hash!=='6eb6801daf4cb97e397d90325afef0202b0095c920a43521357b0e454f407cd4')throw new Error('Carry-reference checksum mismatch');settings.carryReference=JSON.parse(new TextDecoder().decode(bytes));}
  progress('Reading the exact G1 physical source and policy data');
  const source=await createG1World({mode,settings,progress,fetchAsset});
  let manifest,policies,camera,initialObject,metadata,initialGripPoint,sourceGeometry;
  try{
    const {model,data,engine}=source;
    const nameOf=(type,id)=>engine.mj_id2name(model,engine.mjtObj[{body:'mjOBJ_BODY',jnt:'mjOBJ_JOINT',geom:'mjOBJ_GEOM'}[type]].value,id);
    manifest=physicalManifestFromMujoco(model,{data,nameOf,rootBodyName:'pelvis',id:'g1_box_bullet',name:source.manifest.name,source:source.metadata.source});
    policies=source.policies;const frame=source.snapshot();initialObject=frame.object;initialGripPoint=frame.connector?frame.connector.to[2]-.36:null;metadata=source.metadata;sourceGeometry=source.geometry;
    const cid=engine.mj_name2id(model,engine.mjtObj.mjOBJ_CAMERA.value,'d435_depth');
    camera={body:nameOf('body',model.cam_bodyid[cid]),local:{position:Array.from(model.cam_pos.subarray(cid*3,cid*3+3)),quaternion:xyzw(Array.from(model.cam_quat.subarray(cid*4,cid*4+4)))},clipNear:model.vis.map.znear*model.stat.extent,width:64,height:48,fovyDeg:model.cam_fovy[cid],nearM:.168,farM:2.5};
  }finally{source.dispose();}
  progress('Starting native Bullet WebAssembly articulated dynamics');
  const A=ammo??await loadTaskBullet(),dt=Number(settings.timestep??.001);
  if(!(dt>0&&dt<=.002))throw new Error('Unsupported Bullet integration step.');
  if(!A.btMultiBody?.prototype?.finalizeMultiDof||!A.btMultiBody?.prototype?.setJointArmature)throw new Error('G1 tasks require the reviewed Bullet articulated task build. Use loadTaskBullet().');
  manifest.gaps=manifest.gaps.filter(g=>g.kind!=='armature-not-mapped');manifest.conversion={...manifest.conversion,armature:'Source scalar rotor inertia enters the native ABA denominator and cached inverse inertia for contact impulses.',contacts:'Native Bullet impulse contacts and convex hull rays; MuJoCo contact softening and ray geometry remain different.'};
  let hullOptimization={scope:'All original raw vertices retained',gaps:[]};
  if(settings.optimizeHull!==false){try{const response=await fetchAsset(new URL('./physical-controllers/g1-bullet-hulls.json',import.meta.url).href);if(!response.ok)throw new Error('Hull profile unavailable');hullOptimization=await applyCertifiedHullProfile(manifest,new Uint8Array(await response.arrayBuffer()));}catch(error){hullOptimization={scope:'All original raw vertices retained',gaps:[{reason:error.message}]};}}
  const runtime=createBulletWorld(A,manifest,{basePose:manifest.initialBasePose,friction:settings.friction??.6,robotFriction:settings.robotFriction,splitImpulse:settings.splitImpulse,collisionMargin:settings.collisionMargin??.0005,formulation:'featherstone',solverIterations:settings.solverIterations,selfCollision:true,gripperLinks:mode==='pickup'?['left_wrist_yaw_link','right_wrist_yaw_link']:[],timestep:dt});
  const mass=Number(settings.mass??(mode==='pickup'?policies.motion.object.massKg:2));
  runtime.addTaskObject({task:mode,mass,halfExtents:mode==='pickup'?policies.motion.object.halfExtents:[.14,.18,.28],position:initialObject.position,quaternionXyzw:initialObject.quaternionXyzw,wheelPositions:[[-.11,-.15,-.30],[-.11,.15,-.30],[.11,-.15,-.30],[.11,.15,-.30]],wheelRadius:.06,wheelWidth:.044,withHandle:false});
  const initialFrame=runtime.snapshot(),initialRoot=[...initialFrame.robot.basePosition],initialPosition=[...initialFrame.object.position];
  const jointNames=policies.box.config.jointNames.map((n)=>`${n}_joint`),initialJoints=new Map(initialFrame.joints.map((j)=>[j.name,j.position]));
  const jointLimits=new Map(manifest.joints.map((j)=>[j.name,j.type==='continuous'?[-Infinity,Infinity]:[j.limit?.lower??-Infinity,j.limit?.upper??Infinity]]));
  for(const name of jointNames)if(!initialJoints.has(name)){runtime.dispose();throw new Error(`The Bullet conversion omitted controller joint ${name}.`);}
  let frame=initialFrame,disposed=false,released=false,fallAt=null,maximumLift=0,maximumTravel=0,maximumGripForce=0,maximumHandNormalForce=0,maximumRobotTilt=0,heldSince=null,longestHold=0,lastControl=null,lastDepthMs=0,pickupLatch=null,pickupReleased=false,lastTargets=null,holdTargets=null,holdSince=null,pickupLatchAt=null,pickupReleaseAt=null;
  const contactBodies=new Set();
  function body(name){const pose=frame.bodies.find((b)=>b.name===name);if(!pose)throw new Error(`Missing Bullet measurement frame ${name}.`);return {position:pose.position,quaternion:pose.quaternionXyzw};}
  function measuredState(){
    const root=body('pelvis'),torso=body('torso_link'),rates=runtime.getBodyState('pelvis').angularVelocity;
    const states=new Map(frame.joints.map((j)=>[j.name,j]));
    return{time:frame.time,imuQuaternionWxyz:wxyz(root.quaternion),gyroBody:qrotate(qinv(root.quaternion),rates),torsoQuaternionWxyz:wxyz(torso.quaternion),jointPositionDds:jointNames.map((n)=>states.get(n).position),jointVelocityDds:jointNames.map((n)=>states.get(n).velocity)};
  }
  const fy=camera.height/2/Math.tan(camera.fovyDeg*Math.PI/360);
  const localRays=Array.from({length:camera.width*camera.height},(_,i)=>[(i%camera.width+.5-camera.width/2)/fy,-(Math.floor(i/camera.width)+.5-camera.height/2)/fy,-1]);
  const image=new Float32Array(camera.width*camera.height);
  function depth(options={}){
    const start=performance.now(),cam=compose(body(camera.body),camera.local);
    const batch=options.scalar?null:runtime.raycastDepth(cam,{width:camera.width,height:camera.height,fy,clipNear:camera.clipNear,farM:camera.farM,mask:31});
    if(batch){for(let i=0;i<image.length;i++)image[i]=clamp(batch[i],camera.nearM,camera.farM)/camera.farM;lastDepthMs=performance.now()-start;return image;}
    for(let i=0;i<localRays.length;i++){
      const direction=qrotate(cam.quaternion,localRays[i]),from=add(cam.position,scale(direction,camera.clipNear)),to=add(cam.position,scale(direction,camera.farM));
      const hit=runtime.raycast(from,to,{mask:31});
      const axial=hit?camera.clipNear+(camera.farM-camera.clipNear)*hit.fraction:camera.farM;
      image[i]=clamp(axial,camera.nearM,camera.farM)/camera.farM;
    }
    lastDepthMs=performance.now()-start;return image;
  }
  const controller=createG1StatePolicy({policies,mode:mode==='pickup'?'box':'walk',getDepthNormalized:depth});
  // Carry stabilization uses only measured native body COM states.
  // It changes ankle motor targets, never a body pose or an external force.
  function carryBalance(){
    if(!holdTargets||!settings.carryBalance)return null;
    const config=settings.carryBalance,states=runtime.compiled.clusters.map(g=>runtime.getBodyState(g.name));
    if(pickupLatch)states.push(runtime.getBodyState('task-object'));
    const mass=states.reduce((m,s)=>m+s.mass,0),com=[0,0,0],velocity=[0,0,0];
    for(const s of states)for(let k=0;k<3;k++){com[k]+=s.mass*s.centerOfMassPosition[k]/mass;velocity[k]+=s.mass*s.linearVelocity[k]/mass;}
    const feet=['left_ankle_roll_link','right_ankle_roll_link'].map(name=>runtime.getPointState(name,[.035,0,-.03]).position),center=feet[0].map((x,k)=>(x+feet[1][k])/2),q=frame.robot.baseQuaternion,yaw=Math.atan2(2*(q[3]*q[2]+q[0]*q[1]),1-2*(q[1]**2+q[2]**2)),c=Math.cos(yaw),s=Math.sin(yaw),local=v=>[c*v[0]+s*v[1],-s*v[0]+c*v[1]],error=local(sub(com,center)),speed=local(velocity),ramp=clamp((frame.time-holdSince)/.3,0,1),offset=error.map((v,k)=>ramp*clamp((config.kp??2)*v+(config.kd??.6)*speed[k],-(config.maximumOffsetRad??.3),config.maximumOffsetRad??.3));
    return{comWorld:com,velocityWorld:velocity,supportCenterWorld:center,errorLocal:error,velocityLocal:speed,ankleOffsetRad:offset};
  }
  function retargetReference(index){
    const m=policies.motion,startCommand=[...m.command[index]],startTarget=[...m.pdTarget[index]],targetCommand=[...startCommand.slice(0,29)],targetPD=[...startTarget],startQ=[...m.anchorQuaternionWxyz[index]],duration=Number(settings.carryReference?.transitionSeconds??1.2);
    let endQ=startQ;
    if(settings.carryReference){
      const carry=settings.carryReference;if(carry.schema!=='g1-carry-ik-v1'||!Array.isArray(carry.jointNames)||carry.deltaJointPositionsDds?.length!==29||!carry.deltaJointPositionsDds.every(Number.isFinite)||!(duration>0&&duration<=3))throw new Error('Invalid model-derived carry reference');
      for(let dds=0;dds<29;dds++){const index=carry.jointNames.indexOf(jointNames[dds]);if(index<0)throw new Error('Carry reference omitted a source motor');const delta=carry.deltaJointPositionsDds[index];targetCommand[policies.box.config.isaacToDds[dds]]+=delta;targetPD[dds]+=delta;}
      const yawOf=q=>Math.atan2(2*(q[3]*q[2]+q[0]*q[1]),1-2*(q[1]**2+q[2]**2)),initialTorso=initialFrame.bodies.find(b=>b.name==='torso_link').quaternionXyzw,angle=yawOf(initialTorso)-yawOf(xyzw(m.anchorQuaternionWxyz[0])),alignment=[0,0,Math.sin(angle/2),Math.cos(angle/2)],delta=qmul(xyzw(carry.anchorTorsoQuaternionWxyz),qinv(xyzw(carry.entryTorsoQuaternionWxyz)));
      endQ=wxyz(qmul(qinv(alignment),qmul(delta,qmul(alignment,xyzw(startQ)))));
    }
    if(dot(startQ,endQ)<0)for(let i=0;i<4;i++)endQ[i]*=-1;
    for(let n=index;n<m.frames;n++){
      const u=clamp((n-index)/m.fps/duration,0,1),h00=2*u**3-3*u*u+1,h10=u**3-2*u*u+u,h01=1-h00,command=[];
      for(let i=0;i<29;i++)command[i]=h00*startCommand[i]+h10*duration*startCommand[29+i]+h01*targetCommand[i];
      for(let i=0;i<29;i++)command[29+i]=(6*u*u-6*u)*startCommand[i]/duration+(3*u*u-4*u+1)*startCommand[29+i]+(-6*u*u+6*u)*targetCommand[i]/duration;
      m.command[n]=command;m.pdTarget[n]=startTarget.map((v,i)=>v*h00+targetPD[i]*h01);
      const a=startQ.map((v,i)=>v*h00+endQ[i]*h01),length=norm(a);m.anchorQuaternionWxyz[n]=a.map(v=>v/length);
    }
  }
  function setGrip(state,allowLatch=true){
    if(mode==='pickup'){
      if(!settings.contactLatch||!allowLatch){pickupLatch=null;runtime.setPayloadHandCollisions(true);runtime.setGrasp(null);return;}
      if(state.grasp===false||(pickupLatch&&(runtime.getGraspForceInfo().rawForceN>Number(state.gripForce??settings.gripForce??80)))){pickupReleased=true;pickupReleaseAt=frame.time;pickupLatch=null;runtime.setPayloadHandCollisions(true);runtime.setGrasp(null);return;}
      if(pickupReleased){runtime.setGrasp(null);return;}
      if(!pickupLatch){
        const contactFor=(hand)=>frame.contacts.find(c=>c.distance<=.001&&((c.a===hand&&c.b==='task-object')||(c.b===hand&&c.a==='task-object')));
        const right=contactFor('right_wrist_yaw_link'),left=contactFor('left_wrist_yaw_link');
        if(right&&left&&(right.impulse>0||left.impulse>0)){
          pickupLatchAt=frame.time;pickupLatch=[['right_wrist_yaw_link',right],['left_wrist_yaw_link',left]].map(([name,contact])=>{const handPoint=contact.a===name?contact.positionA:contact.positionB,objectPoint=contact.a==='task-object'?contact.positionA:contact.positionB;return{enabled:true,robotLink:name,robotPoint:point(inverse(body(name)),handPoint),objectPoint:point(inverse({position:frame.object.position,quaternion:frame.object.quaternionXyzw}),objectPoint),maxDistance:.02,kp:400,kd:12,maxForce:(state.gripForce??settings.gripForce??80)/2};});runtime.setPayloadHandCollisions(false);
        }
      }
      if(pickupLatch)for(const lead of pickupLatch)lead.maxForce=Number(state.gripForce??settings.gripForce??80)/2;
      runtime.setGrasp(pickupLatch);return;
    }
    const limit=Number(state.gripForce??settings.gripForce??80),raw=runtime.getGraspForceInfo?.().rawForceN??frame.forceN;
    if(state.grasp===false||(!released&&frame.time>.05&&raw>limit))released=true;
    runtime.setGrasp({enabled:!released,robotLink:'right_wrist_yaw_link',robotPoint:[.08,0,0],objectPoint:[0,0,initialGripPoint],mode:'spatial-tendon',preAttached:true,restLength:.5,maxDistance:.16,kp:80,kd:6,maxForce:limit});
  }
  function snapshot(){
    const op=frame.object.position,rp=frame.robot.basePosition,contacts=frame.contacts;
    const own=(name)=>name==='task-object'||name.startsWith('task-wheel-');
    let objectContacts=0,handContacts=0,normal=0,bodyOnFloor=false;
    for(const c of contacts){const otherFloor=c.a==='floor'?c.b:c.b==='floor'?c.a:null;if(['pelvis','torso_link','head_link'].includes(otherFloor))bodyOnFloor=true;if(!own(c.a)&&!own(c.b))continue;objectContacts++;const other=own(c.a)?c.b:c.a;if(!own(other))contactBodies.add(other);if(['left_wrist_yaw_link','right_wrist_yaw_link'].includes(other)){handContacts++;normal+=c.impulse/dt;}}
    const lift=op[2]-initialPosition[2],travel=norm(sub(op.slice(0,2),initialPosition.slice(0,2)));
    maximumLift=Math.max(maximumLift,lift);maximumTravel=Math.max(maximumTravel,travel);const force=mode==='transport'||settings.contactLatch?frame.forceN:normal;maximumGripForce=Math.max(maximumGripForce,force);maximumHandNormalForce=Math.max(maximumHandNormalForce,normal);
    const tilt=Math.acos(clamp(1-2*(frame.robot.baseQuaternion[0]**2+frame.robot.baseQuaternion[1]**2),-1,1));maximumRobotTilt=Math.max(maximumRobotTilt,tilt);
    if(fallAt===null&&(rp[2]<.35||bodyOnFloor||tilt>Math.PI/2))fallAt=frame.time;
    if(mode==='pickup'&&lift>.3&&pickupLatch&&fallAt===null){heldSince??=frame.time;longestHold=Math.max(longestHold,frame.time-heldSince);}else heldSince=null;
    const palm=runtime.getPointState('right_wrist_yaw_link',[.08,0,0]).position;
    const handle=mode==='transport'?runtime.getPointState('task-object',[0,0,initialGripPoint]).position:null;
    return{...frame,engine:{...frame.engine,execution:'fresh Bullet WebAssembly computation'},contacts:contacts.length,contactDetails:contacts,objectContacts,handContacts,handNormalForceN:normal,forceN:force,graspEngaged:mode==='transport'?!released:Boolean(pickupLatch)||handContacts>0,robot:{...frame.robot,massKg:runtime.modelInfo.massKg},object:{...frame.object,massKg:mass,travelM:travel,liftM:lift},handPosition:palm,connector:handle?{from:palm,to:handle,forceN:force,engaged:!released}:null,control:lastControl,summary:{maximumLiftM:maximumLift,maximumObjectTravelM:maximumTravel,maximumGripForceN:maximumGripForce,maximumHandContactNormalN:maximumHandNormalForce,maximumRobotTiltDeg:maximumRobotTilt*180/Math.PI,currentHoldDurationS:heldSince===null?0:frame.time-heldSince,longestHoldDurationS:longestHold,heldSinceS:heldSince,fallAtS:fallAt,objectContactBodies:[...contactBodies],initialObjectPosition:initialPosition,initialRobotPosition:initialRoot,pickupLatchAtS:pickupLatchAt,pickupReleaseAtS:pickupReleaseAt,holdStartedAtS:holdSince,gripForce:runtime.getGraspForceInfo()}};
  }
  const bulletMetadata={...metadata,id:'g1_box_bullet',physics:'Bullet alone integrates every body and joint during a rollout. MuJoCo compiles the sourced MJCF and initial link frames only; no MuJoCo stepping or measurements drive Bullet.',grasp:mode==='pickup'?'Native Bullet contact between the free object and rigid hand collision shapes. No object coupling or applied pickup force; finger closure is not modelled.':'A bilateral compliant spring connects the real palm and handle points: 80 N/m, 6 Ns/m damping and 0.5 m rest length. Equal and opposite forces, including their moments, act on the two bodies in Bullet. This ideal handle grip is not simulated finger closure.',depth:mode==='pickup'?'Fresh Bullet collision-world raycast depth at the source head-camera transform. The perception geometry follows Bullet collision hulls, which differ from MuJoCo visual mesh rays.':null,conversion:manifest.conversion,conversionGaps:manifest.gaps,transfer:'The policy was trained in the source research task and verified in MuJoCo, not for this Bullet contact/perception domain. A real failure is recorded as a failed transfer.',engine:runtime.engine,hullOptimization,requiresHold:mode==='pickup'};
  if(mode==='pickup'&&settings.contactLatch)bulletMetadata.grasp='After bilateral native hand-object contacts within 1 mm, an ideal compliant gripper creates two 400 N/m, 12 Ns/m point springs at the measured contact points. Their combined applied-force capacity is the selected grip limit, and overload releases the grip. Only the two hand-body/payload collision pairs are excluded while the ideal grip represents that contact; all other collisions remain active. Forces and moments react on both hands and the free object. No finger closure is simulated.';
  bulletMetadata.controller=mode==='pickup'?'The source pickup neural policy uses native Bullet joint, IMU and depth measurements. A model-derived carry reference changes desired motor targets after lifting. During carry, native Bullet centre-of-mass position and velocity add ankle target corrections bounded to 0.3 rad before the original motor PD and source torque caps. No root forces or body-pose assignments are applied.':'The source walking neural policy reads native Bullet joint and IMU measurements; the original motor PD and source torque caps drive the articulated robot.';
  bulletMetadata.scope='Experimental finite-duration validation: 6 simulated seconds for transport and 9.9 for pickup under the reviewed presets. The free base may drift; these tests do not establish stationary, indefinite or hardware-safe holding.';
  bulletMetadata.controllerAdaptation={timestep:dt,sourceScalarArmature:true,splitImpulse:Boolean(settings.splitImpulse),robotBodyFriction:settings.robotFriction,pickupSequence:mode==='pickup'?`Source pickup CNN, followed by a ${settings.carryReference?.transitionSeconds??1.2} s cubic transition to a fixed joint reference with zero reference velocity; every body remains dynamic.`:null,carryReference:settings.carryReference?'Model-derived 29-joint carry-reference correction, preserving hands/object pose and centring static COM over flat feet; changes desired motor targets only.':null,carryBalance:mode==='pickup'&&settings.carryBalance?{...settings.carryBalance,rampSeconds:.3,measurement:'Native Bullet mass-weighted robot and connected-payload COM and velocity, relative to the measured sole centre in pelvis yaw coordinates.',actuation:'Bounded ankle pitch/roll target offsets, added before the original motor PD and source torque caps. No root force, pose assignment or second physics engine.'}:null,scope:'Validated finite-duration task. The free base may drift while balancing; this is not stationary or indefinite holding.'};
  progress('Physical G1 ready in Bullet');
  return{engine:runtime.engine,model:null,data:null,native:runtime,geometry:runtime.geometry,manifest,metadata:bulletMetadata,method:bulletMetadata,timestep:dt,robotRootName:'pelvis',objectName:'task-object',controller,sourceGeometry,snapshot,readDepth:depth,
    step(state={}){
      if(disposed)throw new Error('The Bullet G1 world was disposed.');setGrip(state);
      const baseTilt=Math.acos(clamp(1-2*(frame.robot.baseQuaternion[0]**2+frame.robot.baseQuaternion[1]**2),-1,1));
      const footOnFloor=(foot)=>frame.contacts.some(c=>c.impulse>0&&((c.a==='floor'&&c.b===foot)||(c.b==='floor'&&c.a===foot)));
      if(mode==='pickup'&&settings.pickupStandHold&&!holdTargets&&lastTargets&&frame.object.position[2]-initialPosition[2]>.4&&frame.robot.basePosition[2]>.74&&baseTilt<.3&&footOnFloor('left_ankle_roll_link')&&footOnFloor('right_ankle_roll_link')){holdTargets=Array.from(lastTargets);holdSince=frame.time;retargetReference(lastControl.referenceFrame);}
      const sensor=measuredState(),out=controller.update(sensor,holdTargets?[0,0,0]:state.command??[clamp(Number(settings.speed??.35),-.5,1),0,0]);
      const states=new Map(frame.joints.map((j)=>[j.name,j])),balance=carryBalance();
      const commands=Object.fromEntries(jointNames.map((name,i)=>{const j=states.get(name),offset=balance?(name.includes('ankle_pitch')?balance.ankleOffsetRad[0]:name.includes('ankle_roll')?-balance.ankleOffsetRad[1]:0):0,target=clamp(out.targets[i]+offset,...jointLimits.get(name)),gains=out.config;return[name,{torque:gains.kp[i]*(target-j.position)-gains.kd[i]*j.velocity}];}));
      lastTargets=out.targets;lastControl={mode:holdTargets?'pickup-hold-reference':mode==='pickup'?'box':'walk',referenceFrame:out.referenceFrame,policyMilliseconds:out.policyMilliseconds,depthMilliseconds:lastDepthMs,complete:out.complete,carryBalance:balance};frame=runtime.step(dt,commands);return snapshot();
    },
    probeStep(state={}){
      if(disposed)throw new Error('The Bullet G1 world was disposed.');setGrip(state,false);
      const commands=Object.fromEntries(frame.joints.map((j)=>[j.name,{position:initialJoints.get(j.name),kp:state.kp??60,kd:state.kd??3}]));
      lastControl={mode:'initial-joint-PD-probe',policyMilliseconds:0,depthMilliseconds:0,scope:'Initial source angles are held by physical motors; no neural policy or balance controller.'};frame=runtime.step(dt,commands);return snapshot();
    },
    dispose(){if(disposed)return;disposed=true;runtime.dispose();source.dispose();},
  };
}
