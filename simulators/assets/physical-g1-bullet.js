import {createG1World} from './physical-g1.js';
import {createG1StatePolicy} from './physical-controllers.js';
import {physicalManifestFromMujoco} from './physical-engines/bullet-mujoco.js';
import {createBulletWorld} from './physical-engines/bullet-runtime.js';
import {loadBullet} from './physical-engines/bullet-loader.js';
import {compose,qrotate,qinv,add,sub,scale,norm} from './physical-engines/bullet-math.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wxyz=(q)=>[q[3],q[0],q[1],q[2]];
const xyzw=(q)=>[q[1],q[2],q[3],q[0]];

/** Execute the G1 model and neural controllers in Bullet. MuJoCo is used ONLY to
 * compile the versioned source MJCF and its declared initial kinematics. No
 * MuJoCo integration or MuJoCo-generated measurement enters a Bullet rollout. */
export async function createG1BulletWorld({mode='pickup',settings={},progress=()=>{},fetchAsset=fetch,ammo=null}={}) {
  if(!['pickup','transport'].includes(mode))throw new Error('Choose a supported G1 task.');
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
  const A=ammo??await loadBullet(),dt=.001;
  const runtime=createBulletWorld(A,manifest,{basePose:manifest.initialBasePose,friction:settings.friction??.6,collisionMargin:settings.collisionMargin??.0005,solverIterations:settings.solverIterations??120,selfCollision:true,timestep:dt});
  const mass=Number(settings.mass??(mode==='pickup'?policies.motion.object.massKg:2));
  runtime.addTaskObject({task:mode,mass,halfExtents:mode==='pickup'?policies.motion.object.halfExtents:[.14,.18,.28],position:initialObject.position,quaternionXyzw:initialObject.quaternionXyzw,wheelPositions:[[-.11,-.15,-.30],[-.11,.15,-.30],[.11,-.15,-.30],[.11,.15,-.30]],wheelRadius:.06,wheelWidth:.044,withHandle:false});
  const initialFrame=runtime.snapshot(),initialRoot=[...initialFrame.robot.basePosition],initialPosition=[...initialFrame.object.position];
  const jointNames=policies.box.config.jointNames.map((n)=>`${n}_joint`),initialJoints=new Map(initialFrame.joints.map((j)=>[j.name,j.position]));
  const jointLimits=new Map(manifest.joints.map((j)=>[j.name,j.type==='continuous'?[-Infinity,Infinity]:[j.limit?.lower??-Infinity,j.limit?.upper??Infinity]]));
  for(const name of jointNames)if(!initialJoints.has(name)){runtime.dispose();throw new Error(`The Bullet conversion omitted controller joint ${name}.`);}
  let frame=initialFrame,disposed=false,released=false,fallAt=null,maximumLift=0,maximumTravel=0,maximumGripForce=0,lastControl=null,lastDepthMs=0;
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
  function depth(){
    const start=performance.now(),cam=compose(body(camera.body),camera.local);
    for(let i=0;i<localRays.length;i++){
      const direction=qrotate(cam.quaternion,localRays[i]),from=add(cam.position,scale(direction,camera.clipNear)),to=add(cam.position,scale(direction,camera.farM));
      const hit=runtime.raycast(from,to,{mask:7});
      const axial=hit?camera.clipNear+(camera.farM-camera.clipNear)*hit.fraction:camera.farM;
      image[i]=clamp(axial,camera.nearM,camera.farM)/camera.farM;
    }
    lastDepthMs=performance.now()-start;return image;
  }
  const controller=createG1StatePolicy({policies,mode:mode==='pickup'?'box':'walk',getDepthNormalized:depth});
  function setGrip(state){
    if(mode!=='transport')return;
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
    maximumLift=Math.max(maximumLift,lift);maximumTravel=Math.max(maximumTravel,travel);const force=mode==='transport'?frame.forceN:normal;maximumGripForce=Math.max(maximumGripForce,force);
    if(fallAt===null&&(rp[2]<.35||bodyOnFloor))fallAt=frame.time;
    const palm=runtime.getPointState('right_wrist_yaw_link',[.08,0,0]).position;
    const handle=mode==='transport'?runtime.getPointState('task-object',[0,0,initialGripPoint]).position:null;
    return{...frame,engine:{...frame.engine,execution:'fresh Bullet WebAssembly computation'},contacts:contacts.length,contactDetails:contacts,objectContacts,handContacts,forceN:force,graspEngaged:mode==='transport'?!released:handContacts>0,robot:{...frame.robot,massKg:runtime.modelInfo.massKg},object:{...frame.object,massKg:mass,travelM:travel,liftM:lift},handPosition:palm,connector:handle?{from:palm,to:handle,forceN:force,engaged:!released}:null,control:lastControl,summary:{maximumLiftM:maximumLift,maximumObjectTravelM:maximumTravel,maximumGripForceN:maximumGripForce,fallAtS:fallAt,objectContactBodies:[...contactBodies],initialObjectPosition:initialPosition,initialRobotPosition:initialRoot}};
  }
  const bulletMetadata={...metadata,id:'g1_box_bullet',physics:'Bullet alone integrates every body and joint during a rollout. MuJoCo compiles the sourced MJCF and initial link frames only; no MuJoCo stepping or measurements drive Bullet.',grasp:mode==='pickup'?'Native Bullet contact between the free object and rigid hand collision shapes. No object coupling or applied pickup force; finger closure is not modelled.':'A bilateral compliant spring connects the real palm and handle points: 80 N/m, 6 Ns/m damping and 0.5 m rest length. Equal and opposite forces, including their moments, act on the two bodies in Bullet. This ideal handle grip is not simulated finger closure.',depth:mode==='pickup'?'Fresh Bullet collision-world raycast depth at the source head-camera transform. The perception geometry follows Bullet collision hulls, which differ from MuJoCo visual mesh rays.':null,conversion:manifest.conversion,conversionGaps:manifest.gaps,transfer:'The policy was trained in the source research task and verified in MuJoCo, not for this maximal-coordinate Bullet conversion. A real failure is recorded as a failed transfer.',engine:runtime.engine};
  progress('Physical G1 ready in Bullet');
  return{engine:runtime.engine,model:null,data:null,native:runtime,geometry:runtime.geometry,manifest,metadata:bulletMetadata,method:bulletMetadata,timestep:dt,robotRootName:'pelvis',objectName:'task-object',controller,sourceGeometry,snapshot,
    step(state={}){
      if(disposed)throw new Error('The Bullet G1 world was disposed.');setGrip(state);
      const sensor=measuredState(),out=controller.update(sensor,state.command??[clamp(Number(settings.speed??.35),-.5,1),0,0]);
      const states=new Map(frame.joints.map((j)=>[j.name,j]));
      const commands=Object.fromEntries(jointNames.map((name,i)=>{const j=states.get(name),target=clamp(out.targets[i],...jointLimits.get(name));const tau=out.config.kp[i]*(target-j.position)-out.config.kd[i]*j.velocity;return[name,{torque:tau}];}));
      lastControl={mode:mode==='pickup'?'box':'walk',referenceFrame:out.referenceFrame,policyMilliseconds:out.policyMilliseconds,depthMilliseconds:lastDepthMs,complete:out.complete};frame=runtime.step(dt,commands);return snapshot();
    },
    probeStep(state={}){
      if(disposed)throw new Error('The Bullet G1 world was disposed.');setGrip(state);
      const commands=Object.fromEntries(frame.joints.map((j)=>[j.name,{position:initialJoints.get(j.name),kp:state.kp??60,kd:state.kd??3}]));
      lastControl={mode:'initial-joint-PD-probe',policyMilliseconds:0,depthMilliseconds:0,scope:'Initial source angles are held by physical motors; no neural policy or balance controller.'};frame=runtime.step(dt,commands);return snapshot();
    },
    dispose(){if(disposed)return;disposed=true;runtime.dispose();},
  };
}
