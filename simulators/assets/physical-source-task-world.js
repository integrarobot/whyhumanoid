import {createMujocoPhysicalWorld} from './physical-engines/mujoco.js?v=task-controllers-20261202';
import {loadH2VelocityPolicy} from './physical-h2-policy.js';
import {createStablePD} from './physical-stable-pd.js';
import {createFootSupport,createContactGrip,taskXML,bodyId,readNativeContacts} from './physical-task-tools.js';
import {createLunaElfTaskController} from './physical-luna-elf-control.js';
import {createLunaElfApproachPickupController} from './physical-luna-elf-control-hybrid.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const json=async(fetchAsset,path)=>{const r=await fetchAsset(new URL(path,import.meta.url).href);if(!r.ok)throw Error('The physical controller source could not load.');return r.json();};

const centralFloorBodies={limx_luna:new Set(['waist_pitch_link']),bxi_elf2:new Set(['waist_y_link'])};
// Some sourced torso/head collision meshes use a waist name. Classify their
// native floor contacts explicitly rather than relying only on a name pattern.
export function classifySourceFloorContacts(modelId,root,bodyNames,contacts){
  const floorContactBodies=new Set();let bodyOnFloor=false;
  for(const {a,b}of contacts){const other=a===0?b:b===0?a:-1;if(other<=0)continue;const name=bodyNames[other];if(!name)continue;floorContactBodies.add(name);if(other===root||centralFloorBodies[modelId]?.has(name)||/torso|head|chest/.test(name))bodyOnFloor=true;}
  return{bodyOnFloor,floorContactBodies:[...floorContactBodies]};
}

/** Fresh source physics with a motor controller; reference root poses are never played back. */
export async function createSourceTaskWorld({modelId,mode='pickup',settings={},fetchAsset=fetch,progress=()=>{}}){
  if(!['unitree_h2','limx_luna','bxi_elf2'].includes(modelId)||!['transport','pickup'].includes(mode))throw Error('Choose a checked source task controller.');
  const isH2=modelId==='unitree_h2';
  const manifest=await json(fetchAsset,`./physical-models/${modelId}/manifest.json`);
  const spec=await json(fetchAsset,isH2?'./physical-unitree-control/h2-approach-pickup-reference.json':`./physical-luna-elf-control/${modelId==='limx_luna'?'luna':'elf2'}-${mode==='pickup'?'approach-pickup':mode}.json`);
  const handName=isH2?'right_hand_link':spec.handBody,objectPosition=mode==='pickup'?(spec.objectPosition??spec.object.initialPosition):(spec.object?.initialPosition??[-.4,-.22,.36]),stiffness=spec.grip?.stiffnessNPerM??80,damping=spec.grip?.dampingNsPerM??6,restLength=spec.grip?.restLengthM??.5;
  const parameters={...settings,task:mode,mass:Number(settings.mass??(mode==='pickup'?.6:2)),friction:Number(settings.friction??.8),objectX:objectPosition[0]+Number(settings.objectOffsetX??0),objectY:objectPosition[1]+Number(settings.objectOffsetY??0),initialJointPositions:spec.initialJointTargets,timestep:(isH2||mode==='transport'||!!spec.approach) ? .001 : .002};
  progress('Loading the source articulated robot and its task controller');
  const raw=await createMujocoPhysicalWorld({manifest,settings:parameters,fetchAsset,progress,prepareXML:xml=>taskXML(xml,{hand:handName,task:mode,exclusions:spec.collisionProfile?.exclude,solref:spec.grasp?.solref??[.015,1],palm:spec.handPoint??[0,0,0],stiffness,damping,restLength})});
  const {engine:e,model:m,data:d}=raw,root=bodyId(e,m,manifest.rootLink),object=bodyId(e,m,'task_object'),hand=bodyId(e,m,handName),jointsByName=new Map();
  let pd,policy,defaultTargets={},defaultKp={},defaultKd={};
  if(isH2){
    const loaded=await loadH2VelocityPolicy({fetchAsset});policy=loaded.policy;const c=loaded.descriptor.config.agile.articulations.robot;
    pd=createStablePD({engine:e,model:m,data:d});for(const j of pd.joints)jointsByName.set(j.name,j);
    c.joint_names.forEach((name,i)=>{const j=jointsByName.get(name);if(!j)throw Error(`Missing H2 controller motor ${name}`);defaultTargets[name]=c.default_joint_pos[i];defaultKp[name]=c.default_joint_stiffness[i];defaultKd[name]=c.default_joint_damping[i];d.qpos[j.position]=defaultTargets[name];});
    d.qpos.set(spec.initialRootPosition,0);d.qpos.set(spec.initialRootQuaternionWxyz,3);
  }
  // Initial placement only. All subsequent root/object motion is engine-integrated.
  e.mj_forward(m,d);
  const initial=raw.snapshot(),initialObject=[...initial.object.position],initialRoot=[...initial.robot.basePosition];
  let controller=isH2?pd:await (mode==='pickup'?createLunaElfApproachPickupController:createLunaElfTaskController)({engine:e,model:m,data:d,robotId:modelId,task:mode,manifest,fetchAsset,settings});
  const motorJoints=controller.joints,bodyNames=Array.from({length:m.nbody},(_,i)=>e.mj_id2name(m,e.mjtObj.mjOBJ_BODY.value,i));
  const grip=mode==='pickup'?createContactGrip({engine:e,model:m,data:d,hand:handName,window:isH2?spec.grasp.closeWindowS:[spec.grip.activateAfterSeconds,Infinity],maxForceN:Number(settings.gripForce??80)}):null;
  const support=isH2&&mode==='pickup'?createFootSupport({engine:e,model:m,data:d,feet:['left','right'].map((side,i)=>({body:`${side}_ankle_pitch_link`,points:[[-.07,.008],[-.07,.065],[.15,.008],[.15,.065]].map(([x,y])=>[x,i?-y:y,-.0543])}))}):null;
  const probeTargets=Object.fromEntries(motorJoints.map(j=>[j.name,d.qpos[j.position]]));
  let probing=false,nextPolicy=-Infinity,lastControl=null,lastTargets={...defaultTargets},lastKp={...defaultKp},lastKd={...defaultKd},disposed=false,released=false,maximumLift=0,maximumTravel=0,maximumGrip=0,fallAt=null,contactBodies=new Set(),floorBodies=new Set(),handoff=null,comGoal=null,previousCOM=null;
  const palm=mode==='transport'?e.mj_name2id(m,e.mjtObj.mjOBJ_SITE.value,'task_palm'):-1,handle=mode==='transport'?e.mj_name2id(m,e.mjtObj.mjOBJ_SITE.value,'task_handle'):-1;
  function walk(command){
    if(d.time+1e-8>=nextPolicy){const values=Object.fromEntries(motorJoints.map(j=>[j.name,d.qpos[j.position]])),velocities=Object.fromEntries(motorJoints.map(j=>[j.name,d.qvel[j.velocity]]));const out=policy.update({quaternionXyzw:[d.qpos[4],d.qpos[5],d.qpos[6],d.qpos[3]],gyroBody:Array.from(d.qvel.subarray(3,6)),jointPositions:values,jointVelocities:velocities,command});
      lastTargets={...defaultTargets,...out.targets};lastKp={...defaultKp};lastKd={...defaultKd};for(const [name,gain]of Object.entries(out.gains)){lastKp[name]=gain.kp;lastKd[name]=gain.kd;}nextPolicy=d.time+.02;
    }
    // Match the source policy PD: graph-clipped targets may lie beyond a physical
    // end-stop to command spring effort. Actual joint limits remain native constraints;
    // only source-capped motor torque is applied. Transport uses a separately checked
    // target limiter for the towed load; pickup preserves the original graph output.
    for(const j of motorJoints)d.ctrl[j.actuator]=clamp(lastKp[j.name]*((mode==='transport'?clamp(lastTargets[j.name],...j.limits):lastTargets[j.name])-d.qpos[j.position])-lastKd[j.name]*d.qvel[j.velocity],...j.force);
    return{mode:'source-H2-neural-locomotion',phase:command[0]?'Approach':'Settle before reaching'};
  }
  function wholeBody(){
    if(!handoff){handoff=Object.fromEntries(motorJoints.map(j=>[j.name,d.qpos[j.position]]));comGoal=[...spec.comGoal];previousCOM=Array.from(d.subtree_com.subarray(root*3,root*3+2));}
    const t=d.time-3,phase=spec.phases,reachStart=phase.blendWbcS,reachEnd=reachStart+phase.reachS,liftStart=reachEnd+phase.settleS;
    let u=t<reachStart?0:t<reachEnd?smooth((t-reachStart)/phase.reachS):t<liftStart?1:1-smooth((t-liftStart)/phase.liftS);u=clamp(u,0,1);
    const f=u*(spec.targets.length-1),index=Math.min(Math.floor(f),spec.targets.length-2),a=f-index,ref=spec.targets[index].map((v,i)=>v*(1-a)+spec.targets[index+1][i]*a),targets=Object.fromEntries(spec.jointNames.map((name,i)=>[name,ref[i]]));
    if(t<reachStart)for(const name of spec.jointNames)targets[name]=handoff[name]+smooth(t/reachStart)*(targets[name]-handoff[name]);
    const com=d.subtree_com.subarray(root*3,root*3+2),balance=comGoal.map((v,i)=>clamp(2*(com[i]-v)+.6*(com[i]-previousCOM[i])/m.opt.timestep,-.3,.3));previousCOM[0]=com[0];previousCOM[1]=com[1];const kp={},kd={};
    for(const j of motorJoints){const leg=/hip|knee|ankle|waist/.test(j.name);kp[j.name]=leg?500:150;kd[j.name]=leg?30:10;if(j.name.includes('ankle_pitch'))targets[j.name]+=balance[0];if(j.name.includes('ankle_roll'))targets[j.name]-=balance[1];}
    const result=pd.update({targets,positionGain:kp,velocityGain:kd,feedforward:support.update()});return{...result,phase:t<reachStart?'Balance transition':t<reachEnd?'Reach to the floor':t<liftStart?'Contact and grasp':t<liftStart+phase.liftS?'Lift':'Hold'};
  }
  function snapshot(){
    const frame=raw.snapshot(),op=frame.object.position,rp=frame.robot.basePosition,contacts=readNativeContacts(m,d),floor=classifySourceFloorContacts(modelId,root,bodyNames,contacts);let handContacts=0,objectContacts=0;
    for(const name of floor.floorContactBodies)floorBodies.add(name);
    for(const {a,b} of contacts){if(a===object||b===object){objectContacts++;const other=a===object?b:a;const name=bodyNames[other];contactBodies.add(name);if(other===hand||/hand|wrist|finger|palm|elb_z/.test(name??''))handContacts++;}}
    if(fallAt===null&&(rp[2]<.15||floor.bodyOnFloor||1-2*(frame.robot.baseQuaternion[0]**2+frame.robot.baseQuaternion[1]**2)<Math.cos(85*Math.PI/180)))fallAt=d.time;
    const state=grip?.state,force=probing?0:state?.forceN??(released?0:Math.abs(stiffness*(d.ten_length[0]-restLength)+damping*d.ten_velocity[0]));maximumLift=Math.max(maximumLift,op[2]-initialObject[2]);maximumTravel=Math.max(maximumTravel,Math.hypot(op[0]-initialObject[0],op[1]-initialObject[1]));maximumGrip=Math.max(maximumGrip,force||0);
    const connector=mode==='transport'&&!probing?{from:Array.from(d.site_xpos.subarray(palm*3,palm*3+3)),to:Array.from(d.site_xpos.subarray(handle*3,handle*3+3)),forceN:force,engaged:!released}:null;
    return{...frame,object:{...frame.object,massKg:parameters.mass,travelM:Math.hypot(op[0]-initialObject[0],op[1]-initialObject[1]),liftM:op[2]-initialObject[2]},handContacts,objectContacts,graspEngaged:!probing&&(mode==='pickup'?!!state.engaged:!released),forceN:force||0,connector,control:lastControl,summary:{maximumLiftM:maximumLift,maximumObjectTravelM:maximumTravel,maximumGripForceN:maximumGrip,fallAtS:fallAt,objectContactBodies:[...contactBodies],floorContactBodies:[...floorBodies],initialObjectPosition:initialObject,initialRobotPosition:initialRoot,contactGraspAtS:state?.contactAtS??null}};
  }
  const duration=isH2?(mode==='transport'?8:20):spec.timing.duration;
  const metadata={id:modelId,task:mode,source:manifest.source,controllerSource:isH2?'NVIDIA Agile velocity transfer plus authored source-model whole-body control':spec.method,physics:'The complete source articulated robot, free base and free object are integrated. Only bounded joint motor torques drive the robot.',grasp:mode==='pickup'?'An explicitly ideal rigid gripper activates only after measured collision with the source hand or forearm end. The native internal constraint reacts on both bodies and releases above the force limit. This does not model finger closure.':`A compliant internal ${stiffness} N/m, ${damping} Ns/m handle connector (rest length ${restLength} m) reacts on both robot and four-wheel suitcase; finger closure is not modelled.`,scope:'An experimental source-model controller, not calibrated hardware performance.',durationSeconds:duration,requiresApproach:mode==='pickup',approachDurationSeconds:mode==='pickup'?(spec.approach?spec.approach.walkSeconds+spec.approach.settleSeconds:3):0,requiresHold:mode==='pickup',policy:controller.policySource??(isH2?{source:'https://huggingface.co/nvidia/agile_wbc_unitree_h2'}:spec.policy),collisionProfile:spec.collisionProfile??null};
  return{engine:e,model:m,data:d,manifest,geometry:raw.geometry,controller:{joints:motorJoints},metadata,method:metadata,timestep:m.opt.timestep,snapshot,
    step(state={}){if(disposed)throw Error('The physical task world was disposed.');
      if(mode==='transport'&&!released&&(state.grasp===false||d.time>.05&&Math.abs(stiffness*(d.ten_length[0]-restLength)+damping*d.ten_velocity[0])>Number(state.gripForce??settings.gripForce??80))){released=true;m.tendon_stiffness[0]=0;m.tendon_damping[0]=0;}
      lastControl=isH2?(mode==='transport'?walk(state.command??[Number(settings.speed??.5),0,0]):d.time<3-1e-8?walk([d.time<2-1e-8?.5:0,0,0]):wholeBody()):controller.update();grip?.before();e.mj_step(m,d);grip?.after();return snapshot();
    },
    probeStep(state={}){probing=true;if(mode==='transport'){m.tendon_stiffness[0]=0;m.tendon_damping[0]=0;}else grip.release();raw.step({...state,targets:probeTargets,grasp:false});return snapshot();},
    dispose(){if(disposed)return;disposed=true;controller.dispose?.();support?.dispose();grip?.dispose();raw.dispose();},
  };
}
