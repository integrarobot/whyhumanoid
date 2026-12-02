// Inference and motor control for the pinned LSY G1 policies. Only data.ctrl is written.
// Policy data and attribution: ./physical-controllers/{LSY-LICENSE,LSY-NOTICE,THIRD-PARTY-NOTICES}.
// This module never prescribes a root trajectory or writes qpos, qvel, mocap or applied forces.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const elu=(x)=>x>=0?x:Math.expm1(x);
const nameId=(e,m,type,name)=>e.mj_name2id(m,e.mjtObj[type].value,name);
export const PHYSICAL_CONTROLLER_VERSION='1.0.0';

export function createPolicyNetwork(config, buffer) {
  const weights=buffer instanceof Float32Array?buffer:new Float32Array(buffer);
  const tensor=(name)=>{
    const d=config.tensors[name];if(!d||d.offset+d.length>weights.length)throw new Error(`Missing policy tensor: ${name}`);
    return {shape:d.shape,data:weights.subarray(d.offset,d.offset+d.length)};
  };
  const dense=(input,name,activate)=>{
    const w=tensor(`${name}.weight`),b=tensor(`${name}.bias`),[rows,cols]=w.shape;
    if(input.length!==cols)throw new Error(`Policy dense input mismatch: ${name}`);
    const output=new Float32Array(rows);
    for(let r=0;r<rows;r++){let sum=b.data[r],offset=r*cols;for(let c=0;c<cols;c++)sum+=w.data[offset+c]*input[c];output[r]=activate?elu(sum):sum;}
    return output;
  };
  function conv(input,height,width,layer) {
    const w=tensor(`${layer.name}.weight`),b=tensor(`${layer.name}.bias`),[outChannels,inChannels,kh,kw]=w.shape;
    const [sy,sx]=layer.stride,[py,px]=layer.padding;
    const oh=Math.floor((height+2*py-kh)/sy+1),ow=Math.floor((width+2*px-kw)/sx+1),output=new Float32Array(outChannels*oh*ow);
    for(let oc=0;oc<outChannels;oc++)for(let y=0;y<oh;y++)for(let x=0;x<ow;x++){
      let sum=b.data[oc];
      for(let ic=0;ic<inChannels;ic++)for(let ky=0;ky<kh;ky++){
        const iy=y*sy+ky-py;if(iy<0||iy>=height)continue;
        for(let kx=0;kx<kw;kx++){const ix=x*sx+kx-px;if(ix<0||ix>=width)continue;sum+=input[(ic*height+iy)*width+ix]*w.data[((oc*inChannels+ic)*kh+ky)*kw+kx];}
      }
      output[(oc*oh+y)*ow+x]=elu(sum);
    }
    return {data:output,height:oh,width:ow};
  }
  return {
    forward(observation,depthNormalized) {
      let input=Float32Array.from(observation);
      if(config.kind==='box'){
        if(input.length!==154||depthNormalized?.length!==64*48)throw new Error('G1 pickup policy needs 154 observations and 64×48 updated depth.');
        const mean=tensor('obs_normalizer._mean').data,std=tensor('obs_normalizer._std').data;
        for(let i=0;i<input.length;i++)input[i]=(input[i]-mean[i])/(std[i]+config.normalizerEps);
        let features={data:Float32Array.from(depthNormalized),height:48,width:64};
        for(const layer of config.convLayers)features=conv(features.data,features.height,features.width,layer);
        const px=tensor('cnns.0.spatial_softmax.pos_x').data,py=tensor('cnns.0.spatial_softmax.pos_y').data;
        const length=features.height*features.width,channels=features.data.length/length,latent=new Float32Array(channels*2);
        for(let c=0;c<channels;c++){
          let max=-Infinity;for(let i=0;i<length;i++)max=Math.max(max,features.data[c*length+i]/config.spatialTemperature);
          let total=0,x=0,y=0;
          for(let i=0;i<length;i++){const w=Math.exp(features.data[c*length+i]/config.spatialTemperature-max);total+=w;x+=w*px[i];y+=w*py[i];}
          latent[2*c]=x/total;latent[2*c+1]=y/total;
        }
        const all=new Float32Array(input.length+latent.length);all.set(input);all.set(latent,input.length);input=all;
      }
      for(const [index,name]of config.denseLayers.entries())input=dense(input,name,index<config.denseLayers.length-1);
      if(!input.every(Number.isFinite))throw new Error('The motor policy returned a non-finite target.');
      return input;
    },
  };
}

export async function loadPhysicalPolicies({base=new URL('./physical-controllers/',import.meta.url),signal,fetchAsset=fetch}={}) {
  const json=async(name)=>{const response=await fetchAsset(new URL(name,base).href,{signal});if(!response.ok)throw new Error(`Could not load physical controller ${name}.`);return response.json();};
  const [boxConfig,walkConfig,motion]=await Promise.all([json('g1-lsy-box.json'),json('g1-lsy-walk.json'),json('g1-lsy-motion.json')]);
  const load=async(config)=>{const response=await fetchAsset(new URL(config.weights,base).href,{signal});if(!response.ok)throw new Error('The policy weights could not be loaded.');const buffer=await response.arrayBuffer();if(globalThis.crypto?.subtle){const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),(v)=>v.toString(16).padStart(2,'0')).join('');if(hash!==config.weightsSha256)throw new Error('The physical policy weights failed their integrity check.');}return {config,network:createPolicyNetwork(config,buffer)};};
  const [box,walk]=await Promise.all([load(boxConfig),load(walkConfig)]);
  return {box,walk,motion};
}

const mul=(a,b)=>[
  a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3],
  a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2],
  a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1],
  a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0],
];
const conjugate=(q)=>[q[0],-q[1],-q[2],-q[3]];
const yaw=(q)=>Math.atan2(2*(q[0]*q[3]+q[1]*q[2]),1-2*(q[2]*q[2]+q[3]*q[3]));
const gravity=(q)=>{const[w,x,y,z]=q;return[2*(-z*x+w*y),-2*(z*y+w*x),1-2*(w*w+z*z)];};
const rot6d=(q)=>{const[w,x,y,z]=q;return[1-2*(y*y+z*z),2*(x*y-w*z),2*(x*y+w*z),1-2*(x*x+z*z),2*(x*z-w*y),2*(y*z+w*x)];};

function bindJoints(engine,model,names) {
  return names.map((name)=>{
    const jointName=name.endsWith('_joint')?name:`${name}_joint`,joint=nameId(engine,model,'mjOBJ_JOINT',jointName);
    if(joint<0)throw new Error(`This model does not have the policy joint ${jointName}.`);
    const actuator=Array.from({length:model.nu},(_,i)=>i).find((i)=>model.actuator_trnid[2*i]===joint);
    if(actuator===undefined)throw new Error(`The policy joint ${jointName} has no actuator.`);
    const limits=model.jnt_limited[joint]?[model.jnt_range[2*joint],model.jnt_range[2*joint+1]]:[-Infinity,Infinity];
    const force=model.jnt_actfrclimited?.[joint]?[model.jnt_actfrcrange[2*joint],model.jnt_actfrcrange[2*joint+1]]:[-Infinity,Infinity];
    return {name:jointName,joint,actuator,position:model.jnt_qposadr[joint],velocity:model.jnt_dofadr[joint],limits,force};
  });
}

/** Controller for the exact LSY G1 dummy-hand model. Call update() before EVERY mj_step.
 * update([vx,vy,wz], {mode:'walk'|'box',depthNormalized?}) updates the policy at 50 Hz and
 * applies PD torques at each engine step. The caller advances physics. setMode('box')
 * starts the residual task at its reference frame 0, without changing robot/object pose.
 */
export function createController({engine,model,data,policies,mode='walk',getDepthNormalized}={}) {
  if(!policies?.motion||!policies.box||!policies.walk)throw new Error('Load both pinned G1 policies and their motion first.');
  const motion=policies.motion,config=policies.box.config,joints=bindJoints(engine,model,config.jointNames);
  const rootJoint=nameId(engine,model,'mjOBJ_JOINT','floating_base_joint');
  if(rootJoint<0||model.jnt_type[rootJoint]!==engine.mjtJoint.mjJNT_FREE.value||model.nmocap)throw new Error('The physical G1 controller requires its free base and no mocap bodies.');
  const rootPosition=model.jnt_qposadr[rootJoint],rootVelocity=model.jnt_dofadr[rootJoint];
  const imu=nameId(engine,model,'mjOBJ_SENSOR','imu_quat'),gyroSensor=nameId(engine,model,'mjOBJ_SENSOR','imu_gyro');
  const imuAdr=imu<0?-1:model.sensor_adr[imu],gyroAdr=gyroSensor<0?-1:model.sensor_adr[gyroSensor];
  const torso=nameId(engine,model,'mjOBJ_BODY','torso_link');
  if(torso<0)throw new Error('The G1 torso body was not found.');
  const identity=()=>[1,0,0,0];
  let active=mode,lastAction=new Float32Array(29),targets=Float64Array.from(config.defaultPositionDds),lastTick=-Infinity,startTime=data.time,history=null,frame=0,alignment=identity();
  let lastObservation=null,lastDepth=null,policyMilliseconds=0,maximumTorque=0;
  const q=()=>joints.map((j)=>data.qpos[j.position]),dq=()=>joints.map((j)=>data.qvel[j.velocity]);
  const imuQuat=()=>Array.from(data[imuAdr<0?'qpos':'sensordata'].subarray(imuAdr<0?rootPosition+3:imuAdr,(imuAdr<0?rootPosition+3:imuAdr)+4));
  const gyro=()=>Array.from(data[gyroAdr<0?'qvel':'sensordata'].subarray(gyroAdr<0?rootVelocity+3:gyroAdr,(gyroAdr<0?rootVelocity+3:gyroAdr)+3));
  const torsoQuat=()=>Array.from(data.xquat.subarray(torso*4,torso*4+4));
  function setMode(next){
    if(!['walk','box'].includes(next))throw new Error('Choose a supported physical controller mode.');
    active=next;lastAction.fill(0);history=null;lastTick=-Infinity;startTime=data.time;frame=0;
    const difference=yaw(torsoQuat())-yaw(motion.anchorQuaternionWxyz[0]);alignment=[Math.cos(difference/2),0,0,Math.sin(difference/2)];
    targets=Float64Array.from(next==='box'?motion.pdTarget[0]:policies.walk.config.defaultPositionDds);
  }
  function update(command=[0,0,0],taskState={}) {
    if(taskState.mode&&taskState.mode!==active)setMode(taskState.mode);
    const cp=policies[active].config,positions=q(),velocities=dq();
    if(data.time-lastTick>=cp.period-1e-8){
      const before=globalThis.performance?.now?.()??Date.now();
      if(active==='walk'){
        const cmd=[clamp(Number(command[0])||0,-.5,1),clamp(Number(command[1])||0,-.5,.5),clamp(Number(command[2])||0,-1,1)];
        const terms=[gyro().map((v)=>v*.2),gravity(imuQuat()),cmd,cp.ddsToIsaac.map((i)=>positions[i]-cp.defaultPositionDds[i]),cp.ddsToIsaac.map((i)=>velocities[i]*.05),Array.from(lastAction)];
        if(!history)history=terms.map((term)=>Array.from({length:cp.history},()=>[...term]));else terms.forEach((term,i)=>{history[i].shift();history[i].push(term);});
        lastObservation=Float32Array.from(history.flat(2));lastAction=policies.walk.network.forward(lastObservation);
        targets=Float64Array.from(cp.isaacToDds,(isaac,dds)=>cp.defaultPositionDds[dds]+.25*lastAction[isaac]);
      }else{
        frame=Math.min(motion.frames-1,Math.floor((data.time-startTime)*motion.fps+1e-6));
        const orientationError=mul(conjugate(torsoQuat()),mul(alignment,motion.anchorQuaternionWxyz[frame]));
        lastObservation=Float32Array.from([...motion.command[frame],...rot6d(orientationError),...gyro(),...cp.ddsToIsaac.map((i)=>positions[i]-cp.defaultPositionDds[i]),...cp.ddsToIsaac.map((i)=>velocities[i]),...lastAction]);
        lastDepth=taskState.depthNormalized??getDepthNormalized?.();
        if(!lastDepth)throw new Error('The physical pickup policy needs depth from the current simulated scene.');
        lastAction=policies.box.network.forward(lastObservation,lastDepth);
        targets=Float64Array.from(cp.isaacToDds,(isaac,dds)=>motion.pdTarget[frame][dds]+cp.actionScale[dds]*lastAction[isaac]);
      }
      policyMilliseconds=(globalThis.performance?.now?.()??Date.now())-before;lastTick=data.time;
    }
    for(let i=0;i<joints.length;i++){
      const j=joints[i],override=taskState.jointTargets?.[j.name],target=clamp(Number.isFinite(override)?override:targets[i],...j.limits);
      const tau=clamp(cp.kp[i]*(target-data.qpos[j.position])-cp.kd[i]*data.qvel[j.velocity],...j.force);
      if(!Number.isFinite(tau))throw new Error(`Non-finite actuator command at ${j.name}.`);
      data.ctrl[j.actuator]=tau;maximumTorque=Math.max(maximumTorque,Math.abs(tau));
    }
    return {mode:active,referenceFrame:frame,complete:active==='box'&&data.time-startTime>=motion.frames/motion.fps,policyMilliseconds,maximumCommandTorqueNm:maximumTorque};
  }
  setMode(mode);
  return {update,setMode,reset:()=>setMode(active),get diagnostics(){return {mode:active,referenceFrame:frame,policyMilliseconds,maximumCommandTorqueNm:maximumTorque,scope:'Motor control on the exact modified G1 model; no prescribed root or externally driven object.'};},get lastObservation(){return lastObservation;},get lastAction(){return lastAction;},get targets(){return targets;},joints};
}

/** Metric camera depth by rays through the compiled MuJoCo scene; no prerecorded image.
 * The ray vector is not normalized, so mj_ray's returned multiplier is camera-axis Z depth.
 * Group 0/1/2 matches the default MuJoCo visual camera. */
export function createPhysicalDepthCamera({engine,model,data,name='d435_depth',width=64,height=48,fovyDeg=58,nearM=.168,farM=2.5}={}) {
  const camera=nameId(engine,model,'mjOBJ_CAMERA',name);if(camera<0)throw new Error('The physical pickup camera is missing.');
  const point=new Float64Array(3),origin=new Float64Array(3),ray=new Float64Array(3),groups=new Uint8Array([1,1,1,0,0,0]),id=new Int32Array(1),normal=new Float64Array(3),image=new Float32Array(width*height);
  // Match the source renderer's near plane. The camera lies inside the head mesh;
  // rays starting at its optical centre would hit that invisible, clipped shell.
  const clipNear=Number(model.vis.map.znear)*Number(model.stat.extent);
  const fy=height/2/Math.tan(fovyDeg*Math.PI/360);
  const rays=Array.from({length:width*height},(_,i)=>[(i%width+.5-width/2)/fy,-(Math.floor(i/width)+.5-height/2)/fy,-1]);
  return {read(){
    origin.set(data.cam_xpos.subarray(camera*3,camera*3+3));const r=data.cam_xmat.subarray(camera*9,camera*9+9);
    for(let i=0;i<rays.length;i++){const[x,y,z]=rays[i];ray[0]=r[0]*x+r[1]*y+r[2]*z;ray[1]=r[3]*x+r[4]*y+r[5]*z;ray[2]=r[6]*x+r[7]*y+r[8]*z;
      for(let axis=0;axis<3;axis++)point[axis]=origin[axis]+clipNear*ray[axis];
      const depth=engine.mj_ray(model,data,point,ray,groups,1,-1,id,normal);image[i]=depth<0?1:clamp(depth+clipNear,nearM,farM)/farM;}
    return image;
  },width,height,scope:'Fresh raycast metric depth from the compiled model, not photographic perception.'};
}

/** Experimental joint PD for a sourced articulated model without a pretrained controller.
 * Gains are operator settings, not maker tuning. This does not claim walking balance. */
export function createJointPDController({engine,model,data,kp=50,kd=3,targets={}}={}) {
  const names=[];for(let a=0;a<model.nu;a++){const j=model.actuator_trnid[2*a];if(j<0)continue;const name=engine.mj_id2name(model,engine.mjtObj.mjOBJ_JOINT.value,j);if(name)names.push(name);}
  const joints=bindJoints(engine,model,names),hold=Object.fromEntries(joints.map((j)=>[j.name,data.qpos[j.position]]));
  return {joints,update(_command,taskState={}){for(const j of joints){const requested=taskState.jointTargets?.[j.name]??targets[j.name]??hold[j.name];data.ctrl[j.actuator]=clamp(kp*(clamp(requested,...j.limits)-data.qpos[j.position])-kd*data.qvel[j.velocity],...j.force);}return {mode:'experimental-joint-PD',scope:'Articulated motor control; no validated balance or manipulation policy.'};}};
}

/** Engine-independent adapter for the SAME policies. Inputs must be measured from
 * the executing engine, not copied from a reference trajectory or MuJoCo rollout.
 * State: time, imuQuaternionWxyz, gyroBody, torsoQuaternionWxyz,
 * jointPositionDds[29], jointVelocityDds[29]. It returns motor targets, not poses. */
export function createG1StatePolicy({policies,mode='walk',getDepthNormalized}={}) {
  const motion=policies.motion;let active=mode,start=null,lastTick=-Infinity,lastAction=new Float32Array(29),history=null,alignment=[1,0,0,0],targets=null,lastObservation=null,frame=0,policyMilliseconds=0;
  function reset(next=active){active=next;start=null;lastTick=-Infinity;lastAction.fill(0);history=null;targets=null;}
  function update(state,command=[0,0,0]) {
    const cp=policies[active].config;
    if(start===null){start=state.time;const angle=yaw(state.torsoQuaternionWxyz)-yaw(motion.anchorQuaternionWxyz[0]);alignment=[Math.cos(angle/2),0,0,Math.sin(angle/2)];}
    if(state.time-lastTick>=cp.period-1e-8){
      const before=globalThis.performance?.now?.()??Date.now(),positions=state.jointPositionDds,velocities=state.jointVelocityDds;
      if(active==='walk'){
        const terms=[state.gyroBody.map((v)=>v*.2),gravity(state.imuQuaternionWxyz),[clamp(Number(command[0])||0,-.5,1),clamp(Number(command[1])||0,-.5,.5),clamp(Number(command[2])||0,-1,1)],cp.ddsToIsaac.map((i)=>positions[i]-cp.defaultPositionDds[i]),cp.ddsToIsaac.map((i)=>velocities[i]*.05),Array.from(lastAction)];
        if(!history)history=terms.map((t)=>Array.from({length:cp.history},()=>[...t]));else terms.forEach((t,i)=>{history[i].shift();history[i].push(t);});
        lastObservation=Float32Array.from(history.flat(2));lastAction=policies.walk.network.forward(lastObservation);targets=Float64Array.from(cp.isaacToDds,(isaac,dds)=>cp.defaultPositionDds[dds]+.25*lastAction[isaac]);
      }else{
        frame=Math.min(motion.frames-1,Math.floor((state.time-start)*motion.fps+1e-6));const error=mul(conjugate(state.torsoQuaternionWxyz),mul(alignment,motion.anchorQuaternionWxyz[frame]));
        lastObservation=Float32Array.from([...motion.command[frame],...rot6d(error),...state.gyroBody,...cp.ddsToIsaac.map((i)=>positions[i]-cp.defaultPositionDds[i]),...cp.ddsToIsaac.map((i)=>velocities[i]),...lastAction]);
        lastAction=policies.box.network.forward(lastObservation,getDepthNormalized(state));targets=Float64Array.from(cp.isaacToDds,(isaac,dds)=>motion.pdTarget[frame][dds]+cp.actionScale[dds]*lastAction[isaac]);
      }
      lastTick=state.time;policyMilliseconds=(globalThis.performance?.now?.()??Date.now())-before;
    }
    return {targets,config:cp,referenceFrame:frame,complete:active==='box'&&state.time-start>=motion.frames/motion.fps,policyMilliseconds};
  }
  return {update,reset,get lastObservation(){return lastObservation;},get lastAction(){return lastAction;}};
}
