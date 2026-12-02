import {loadEngine} from './engine-loader.js';
import {loadPhysicalPolicies,createController,createPhysicalDepthCamera} from './physical-controllers.js';

let sequence=0;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const quat=(r)=>{const t=r[0]+r[4]+r[8];let x,y,z,w;if(t>0){const s=Math.sqrt(t+1)*2;w=s/4;x=(r[7]-r[5])/s;y=(r[2]-r[6])/s;z=(r[3]-r[1])/s;}else if(r[0]>r[4]&&r[0]>r[8]){const s=Math.sqrt(1+r[0]-r[4]-r[8])*2;w=(r[7]-r[5])/s;x=s/4;y=(r[1]+r[3])/s;z=(r[2]+r[6])/s;}else if(r[4]>r[8]){const s=Math.sqrt(1+r[4]-r[0]-r[8])*2;w=(r[2]-r[6])/s;x=(r[1]+r[3])/s;y=s/4;z=(r[5]+r[7])/s;}else{const s=Math.sqrt(1+r[8]-r[0]-r[4])*2;w=(r[3]-r[1])/s;x=(r[2]+r[6])/s;y=(r[5]+r[7])/s;z=s/4;}return[x,y,z,w];};
const inner=(xml)=>xml.slice(xml.indexOf('>')+1,xml.lastIndexOf('</mujoco>'));
function transportXML(robot,mass,friction) {
  const wheels=[[-.11,-.15],[-.11,.15],[.11,-.15],[.11,.15]].map(([x,y],i)=>`<body name="case_wheel_${i}" pos="${x} ${y} -.30"><joint name="case_wheel_joint_${i}" type="hinge" axis="0 1 0" damping=".001"/><geom type="cylinder" size=".06 .022" quat=".70710678 .70710678 0 0" mass=".03" friction="${friction} .005 .0001" rgba=".2 .22 .24 1"/></body>`).join('');
  let xml=robot.replace('<body name="right_wrist_yaw_link" pos="0.046 0 0">','<body name="right_wrist_yaw_link" pos="0.046 0 0"><site name="palm_tow" pos=".08 0 0" size=".008" rgba=".9 .7 .4 1"/>');
  if(xml===robot)throw new Error('The pinned G1 palm frame changed.');
  return xml.replace('</mujoco>',`<option timestep=".001"/><worldbody><geom name="floor" type="plane" size="0 0 .1" friction="${friction} .005 .0001" rgba=".11 .12 .13 1"/><body name="object" pos="0 0 .36"><freejoint name="object_freejoint"/><site name="case_handle" pos="0 0 .5" size=".009" rgba=".9 .7 .4 1"/><geom name="case_body" type="box" size=".14 .18 .28" mass="${mass-.12}" rgba=".6 .38 .2 1"/>${wheels}</body></worldbody><tendon><spatial name="handle_tow" stiffness="80" damping="6" springlength=".5" width=".008" rgba=".85 .66 .4 1"><site site="palm_tow"/><site site="case_handle"/></spatial></tendon></mujoco>`);
}

/** Fresh physics for the exact sourced G1 and trained motor policies.
 * Initialization alone places robot/box. Thereafter only the policy's actuators drive
 * the robot; MuJoCo computes the free base, contacts and internal handle reactions.
 */
export async function createG1World({mode='pickup',settings={},progress=()=>{},fetchAsset=fetch,depthReader}={}) {
  if(!['pickup','transport'].includes(mode))throw new Error('Choose a supported G1 task.');
  progress('Loading the G1 model and motor policies');
  const engine=await loadEngine(),baseURL=new URL('./physical-models/g1_box/',import.meta.url),vfs=`/physical/g1_box/${++sequence}`;
  const get=async(path)=>{const response=await fetchAsset(new URL(path,baseURL).href);if(!response.ok)throw new Error(`The G1 source file could not be loaded: ${path}`);return response;};
  const [manifest,policies]=await Promise.all([(await get('manifest.json')).json(),loadPhysicalPolicies({fetchAsset})]);
  const motion=policies.motion;
  engine.FS.mkdirTree(vfs);let next=0,loaded=0;
  const sourceFiles=manifest.assets.filter((a)=>/\.(?:xml|stl|obj)$/i.test(a.path));
  await Promise.all(Array.from({length:4},async()=>{while(next<sourceFiles.length){const file=sourceFiles[next++],response=await get(file.path),buffer=await response.arrayBuffer();const path=`${vfs}/${file.path}`;engine.FS.mkdirTree(path.slice(0,path.lastIndexOf('/')));engine.FS.writeFile(path,new Uint8Array(buffer));loaded++;progress(`Loading G1 source geometry ${loaded}/${sourceFiles.length}`);}}));
  const robot=new TextDecoder().decode(engine.FS.readFile(`${vfs}/g1_29dof_dummyhands.xml`));
  const mass=Number(settings.mass??(mode==='pickup'?motion.object.massKg:2)),friction=Number(settings.friction??motion.object.friction);
  if(!Number.isFinite(mass)||mass<=.12||mass>12||!Number.isFinite(friction)||friction<.05||friction>1.5)throw new Error('Choose a supported object mass and friction.');
  let xml;
  if(mode==='pickup'){
    let ground=new TextDecoder().decode(engine.FS.readFile(`${vfs}/ground_box.xml`));
    ground=ground.replace('mass="0.6"',`mass="${mass}"`).replaceAll('friction="0.6 0.0001 0.0001"',`friction="${friction} 0.0001 0.0001"`);
    xml=robot.replace('</mujoco>',`${inner(ground)}<option timestep=".001"/></mujoco>`);
  }else xml=transportXML(robot,mass,friction);
  engine.FS.writeFile(`${vfs}/world.xml`,xml);
  progress('Compiling the articulated G1 and contact geometry');
  const model=engine.MjModel.from_xml_path(`${vfs}/world.xml`);let data;
  try{data=new engine.MjData(model);}catch(error){model.delete();throw error;}
  const id=(type,name)=>engine.mj_name2id(model,engine.mjtObj[type].value,name);
  const name=(type,index)=>engine.mj_id2name(model,engine.mjtObj[type].value,index);
  const position=(joint)=>{const j=id('mjOBJ_JOINT',joint);if(j<0)throw new Error(`The G1 joint ${joint} is missing.`);return model.jnt_qposadr[j];};
  const rootAddress=position('floating_base_joint'),objectAddress=position('object_freejoint');
  // The only writes to generalized positions: declared initial conditions, before any mj_step.
  data.qpos.set(motion.initial.rootPosition,rootAddress);data.qpos.set(motion.initial.rootQuaternionWxyz,rootAddress+3);
  motion.initial.jointNames.forEach((joint,i)=>{data.qpos[position(`${joint}_joint`)]=motion.initial.jointPositions[i];});
  if(mode==='pickup'){
    data.qpos.set(motion.initial.objectPosition,objectAddress);data.qpos.set(motion.initial.objectQuaternionWxyz,objectAddress+3);
    data.qpos[objectAddress]+=Number(settings.objectOffsetX??0);data.qpos[objectAddress+1]+=Number(settings.objectOffsetY??0);
  }
  engine.mj_forward(model,data);
  const root=id('mjOBJ_BODY','pelvis'),object=id('mjOBJ_BODY','object'),rightHand=id('mjOBJ_BODY','right_wrist_yaw_link'),leftHand=id('mjOBJ_BODY','left_wrist_yaw_link');
  const torso=id('mjOBJ_BODY','torso_link'),head=id('mjOBJ_BODY','head_link');
  const objectBodies=new Set([object]);for(let b=object+1;b<model.nbody;b++)if(objectBodies.has(model.body_parentid[b]))objectBodies.add(b);
  if(mode==='transport'){
    const r=data.xmat.subarray(rightHand*9,rightHand*9+9),hp=Array.from(data.xpos.subarray(rightHand*3,rightHand*3+3),(v,i)=>v+r[i*3]*.08);
    const heading=data.xmat.subarray(root*9,root*9+9),headingYaw=Math.atan2(heading[3],heading[0]);
    data.qpos.set([hp[0]-.6*heading[0],hp[1]-.6*heading[3],.36],objectAddress);
    data.qpos.set([Math.cos(headingYaw/2),0,0,Math.sin(headingYaw/2)],objectAddress+3);
    const site=id('mjOBJ_SITE','case_handle');model.site_pos[site*3+2]=hp[2]-.36;
    engine.mj_forward(model,data);
  }
  const depth=depthReader??createPhysicalDepthCamera({engine,model,data});
  const controller=createController({engine,model,data,policies,mode:mode==='pickup'?'box':'walk',getDepthNormalized:()=>typeof depth==='function'?depth():depth.read()});
  const initialJointTargets=new Map(controller.joints.map((j)=>[j.name,data.qpos[j.position]]));
  const geometry=[];const visualBodies=new Set(Array.from({length:model.ngeom},(_,g)=>g).filter((g)=>model.geom_group[g]===1&&model.geom_contype[g]===0).map((g)=>model.geom_bodyid[g]));
  for(let g=0;g<model.ngeom;g++){
    const type=model.geom_type[g],mesh=model.geom_dataid[g],body=model.geom_bodyid[g];
    const geom={id:g,name:name('mjOBJ_GEOM',g),bodyId:body,type:{0:'plane',2:'sphere',3:'capsule',4:'ellipsoid',5:'cylinder',6:'box',7:'mesh'}[type],size:Array.from(model.geom_size.subarray(g*3,g*3+3)),rgba:Array.from(model.geom_rgba.subarray(g*4,g*4+4)),hidden:model.geom_group[g]!==1&&visualBodies.has(body)};
    if(type===7){const v=model.mesh_vertadr[mesh]*3,n=model.mesh_vertnum[mesh]*3,f=model.mesh_faceadr[mesh]*3,fn=model.mesh_facenum[mesh]*3;geom.vertices=Array.from(model.mesh_vert.subarray(v,v+n));geom.faces=Array.from(model.mesh_face.subarray(f,f+fn));}
    if(!geom.type){data.delete();model.delete();throw new Error(`Unsupported G1 compiled geometry ${type}.`);}geometry.push(geom);
  }
  const initialObject=Array.from(data.xpos.subarray(object*3,object*3+3)),initialRoot=Array.from(data.xpos.subarray(root*3,root*3+3));
  const objectJoint=id('mjOBJ_JOINT','object_freejoint'),objectVelocity=model.jnt_dofadr[objectJoint];
  const palmSite=mode==='transport'?id('mjOBJ_SITE','palm_tow'):-1,handleSite=mode==='transport'?id('mjOBJ_SITE','case_handle'):-1;
  let disposed=false,released=false,maximumLift=0,maximumGripForce=0,maximumTravel=0,fallAt=null,contactBodies=new Set(),lastControl=null;
  function objectContacts(){
    let contacts=0,handContacts=0,normalForce=0,bodyOnFloor=false;const vector=data.contact;
    try{for(let i=0;i<data.ncon;i++){const c=vector.get(i);try{
      const a=model.geom_bodyid[c.geom1],b=model.geom_bodyid[c.geom2];
      if((a===0&&[root,torso,head].includes(b))||(b===0&&[root,torso,head].includes(a)))bodyOnFloor=true;
      if(!objectBodies.has(a)&&!objectBodies.has(b))continue;contacts++;const other=objectBodies.has(a)?b:a;if(objectBodies.has(other))continue;
      contactBodies.add(name('mjOBJ_BODY',other));if(other===leftHand||other===rightHand){handContacts++;if(c.efc_address>=0)normalForce+=Math.max(0,data.efc_force[c.efc_address]);}
    }finally{c.delete();}}}finally{vector.delete();}
    return{contacts,handContacts,normalForce,bodyOnFloor};
  }
  function snapshot(){
    const op=Array.from(data.xpos.subarray(object*3,object*3+3)),rp=Array.from(data.xpos.subarray(root*3,root*3+3)),oq=Array.from(data.xquat.subarray(object*4,object*4+4)),rq=Array.from(data.xquat.subarray(root*4,root*4+4));
    const contacts=objectContacts(),grip=mode==='transport'&&!released?Math.abs(80*(data.ten_length[0]-.5)+6*data.ten_velocity[0]):contacts.normalForce;
    const lift=op[2]-initialObject[2],travel=Math.hypot(op[0]-initialObject[0],op[1]-initialObject[1]);
    maximumLift=Math.max(maximumLift,lift);maximumTravel=Math.max(maximumTravel,travel);maximumGripForce=Math.max(maximumGripForce,grip);
    // Leaning forward is part of the trained pickup, not evidence of a fall.
    if(fallAt===null&&(rp[2]<.35||contacts.bodyOnFloor))fallAt=data.time;
    const connector=mode==='transport'?{from:Array.from(data.site_xpos.subarray(palmSite*3,palmSite*3+3)),to:Array.from(data.site_xpos.subarray(handleSite*3,handleSite*3+3)),forceN:grip,engaged:!released}:null;
    return{time:data.time,engine:{id:'mujoco',version:engine.mj_versionString(),execution:'fresh browser computation'},robot:{basePosition:rp,baseQuaternion:[rq[1],rq[2],rq[3],rq[0]],massKg:Array.from(model.body_mass).reduce((a,b)=>a+b,0)-mass},object:{position:op,quaternionXyzw:[oq[1],oq[2],oq[3],oq[0]],speed:Math.hypot(...data.qvel.subarray(objectVelocity,objectVelocity+3)),massKg:mass,travelM:travel,liftM:lift},geoms:geometry.map((g)=>({id:g.id,position:Array.from(data.geom_xpos.subarray(g.id*3,g.id*3+3)),quaternionXyzw:quat(data.geom_xmat.subarray(g.id*9,g.id*9+9))})),joints:controller.joints.map((j)=>({name:j.name,position:data.qpos[j.position],velocity:data.qvel[j.velocity],torque:data.actuator_force[j.actuator],commandTorque:data.ctrl[j.actuator]})),contacts:data.ncon,objectContacts:contacts.contacts,handContacts:contacts.handContacts,graspEngaged:mode==='transport'?!released:contacts.handContacts>0,forceN:grip,handPosition:Array.from(data.xpos.subarray(rightHand*3,rightHand*3+3)),connector,control:lastControl,summary:{maximumLiftM:maximumLift,maximumObjectTravelM:maximumTravel,maximumGripForceN:maximumGripForce,fallAtS:fallAt,objectContactBodies:[...contactBodies],initialObjectPosition:initialObject,initialRobotPosition:initialRoot},qpos:Array.from(data.qpos)};
  }
  const metadata={id:'g1_box',name:manifest.name,source:manifest.source,controllerSource:policies[mode==='pickup'?'box':'walk'].config.source,configuration:'G1 29 actuated joints with rigid rubber hands; source calls this a dummyhands research configuration.',task:mode,physics:'The complete articulated robot and free object are integrated. The root is never prescribed. Only actuator torques drive the robot.',grasp:mode==='pickup'?'Bilateral rigid-palm contact from the trained motor policy; no object coupling or applied force. No actuated fingers.':'An ideal compliant handle connector joins a reachable palm point to the case handle. MuJoCo tendon forces act on both bodies; no independently driven object or torso force. Finger closure is not modelled.',scope:'A research robot description and simulated task, not a validated digital twin or proof of hardware performance.',depth:mode==='pickup'?'Fresh metric raycast image, 64×48, 58° vertical FOV, from the source head camera. The network receives camera depth and robot state.':null,initializationOnly:{rootPose:motion.initial.rootPosition,objectMassKg:mass,friction},durationSeconds:mode==='pickup'?motion.frames/motion.fps:6};
  progress('Physical G1 ready');
  return{engine,model,data,geometry,manifest,metadata,method:metadata,xml,timestep:model.opt.timestep,robotRootName:'pelvis',objectName:'object',controller,policies,depth,snapshot,
    step(state={}){
      if(disposed)throw new Error('The G1 world was disposed.');
      if(mode==='transport'&&(state.grasp===false||(!released&&data.time>.05&&Math.abs(80*(data.ten_length[0]-.5)+6*data.ten_velocity[0])>Number(state.gripForce??settings.gripForce??80)))){released=true;model.tendon_stiffness[0]=0;model.tendon_damping[0]=0;}
      lastControl=controller.update(state.command??[clamp(Number(settings.speed??.35),-.5,1),0,0],{mode:mode==='pickup'?'box':'walk'});
      engine.mj_step(model,data);return snapshot();
    },
    probeStep(state={}){
      if(disposed)throw new Error('The G1 world was disposed.');
      const kp=Number(state.kp??60),kd=Number(state.kd??3);if(!Number.isFinite(kp)||!Number.isFinite(kd)||kp<0||kd<0)throw new Error('Choose nonnegative PD probe gains.');
      for(const j of controller.joints)data.ctrl[j.actuator]=clamp(kp*(initialJointTargets.get(j.name)-data.qpos[j.position])-kd*data.qvel[j.velocity],...j.force);
      lastControl={mode:'initial-joint-PD-probe',policyMilliseconds:0,depthMilliseconds:0,scope:'Initial source angles are held by physical motors; no neural policy or balance controller.'};
      engine.mj_step(model,data);return snapshot();
    },
    dispose(){if(disposed)return;disposed=true;data.delete();model.delete();},
  };
}
