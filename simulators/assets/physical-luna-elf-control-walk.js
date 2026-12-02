import {bindSourceMotors,createStablePD} from './physical-stable-pd.js';
import {loadH2VelocityPolicy} from './physical-h2-policy.js';
import {loadUnitreeWalkingPolicy} from './physical-unitree-control-policy.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mul=(A,B)=>Array.from({length:9},(_,i)=>{const r=Math.floor(i/3),c=i%3;return A[r*3]*B[c]+A[r*3+1]*B[3+c]+A[r*3+2]*B[6+c];});
const rx=a=>[1,0,0,0,Math.cos(a),-Math.sin(a),0,Math.sin(a),Math.cos(a)];
const ry=a=>[Math.cos(a),0,Math.sin(a),0,1,0,-Math.sin(a),0,Math.cos(a)];
const rz=a=>[Math.cos(a),-Math.sin(a),0,Math.sin(a),Math.cos(a),0,0,0,1];
function obliqueY(angle,tilt){return mul(mul(rx(tilt),ry(angle)),rx(-tilt));}
const elfName=name=>name.includes('wrist_roll')?null:name.replace(/^left_/,'l_').replace(/^right_/,'r_').replace('hip_pitch','hip_y').replace('hip_roll','hip_x').replace('hip_yaw','hip_z').replace('knee','knee_y').replace('ankle_pitch','ankle_y').replace('ankle_roll','ankle_x').replace('waist_yaw','waist_z').replace('waist_roll','waist_x').replace('shoulder_pitch','shld_y').replace('shoulder_roll','shld_x').replace('shoulder_yaw','shld_z').replace('elbow','elb_y');

export function r1TargetsToElf(values,elbowOffset){
  const result={};for(const [name,value]of Object.entries(values)){const key=elfName(name);if(key)result[key]=value+(name.includes('elbow')?elbowOffset:0);}
  for(const [side,sign]of[['left',-1],['right',1]]){const tilt=sign*25*Math.PI/180,R=mul(mul(obliqueY(values[`${side}_hip_pitch_joint`],tilt),rx(values[`${side}_hip_roll_joint`])),rz(values[`${side}_hip_yaw_joint`])),prefix=side==='left'?'l':'r';result[`${prefix}_hip_z_joint`]=Math.atan2(-R[1],R[4]);result[`${prefix}_hip_x_joint`]=Math.asin(clamp(R[7],-1,1));result[`${prefix}_hip_y_joint`]=Math.atan2(-R[6],R[8]);}
  return result;
}
export function elfMeasurementsToR1(values,names,defaults,elbowOffset){
  const result=Object.fromEntries(names.map((name,i)=>{const key=elfName(name);return[name,key?(values[key]-(name.includes('elbow')?elbowOffset:0)):defaults[i]];}));
  for(const [side,sign]of[['left',-1],['right',1]]){const p=side==='left'?'l':'r',tilt=sign*25*Math.PI/180,R=mul(rx(-tilt),mul(mul(rz(values[`${p}_hip_z_joint`]),rx(values[`${p}_hip_x_joint`])),ry(values[`${p}_hip_y_joint`])));result[`${side}_hip_pitch_joint`]=Math.atan2(R[2],R[8]);result[`${side}_hip_roll_joint`]=Math.asin(clamp(-R[5],-1,1))+tilt;result[`${side}_hip_yaw_joint`]=Math.atan2(R[3],R[4]);}
  return result;
}

/** Experimental source-network transfer. The world initialises spec.initialJointTargets
 * once before stepping; this controller never writes real qpos/qvel or applied forces.
 */
export async function createLunaElfTransportController({engine,model,data,robotId,spec,settings={},fetchAsset=fetch}){
  const joints=bindSourceMotors(engine,model,data),byName=new Map(joints.map(j=>[j.name,j])),gain=spec.policy.gainScale;let targets={...spec.initialJointTargets},kp={},kd={},next=robotId==='limx_luna'?-Infinity:.02;
  const isLuna=robotId==='limx_luna',loaded=isLuna?await loadH2VelocityPolicy({fetchAsset}):await loadUnitreeWalkingPolicy('r1',{fetchAsset});
  const policy=isLuna?loaded.policy:loaded,config=isLuna?loaded.descriptor.config.agile.articulations.robot:policy.descriptor.config,names=isLuna?config.joint_names:config.jointNames,defaults=isLuna?config.default_joint_pos:config.rl_default_pos;
  for(const j of joints){kp[j.name]=100;kd[j.name]=2;}
  if(isLuna)names.forEach((name,i)=>{if(byName.has(name)){kp[name]=config.default_joint_stiffness[i]*gain;kd[name]=config.default_joint_damping[i]*gain;}});
  else names.forEach((name,i)=>{const key=elfName(name);if(key){kp[key]=config.kp[i]*gain;kd[key]=config.kd[i]*gain;}});
  const pd=isLuna?null:createStablePD({engine,model,data,joints,gravityBias:false}),start=data.time;
  function measured(){return Object.fromEntries(joints.map(j=>[j.name,data.qpos[j.position]]));}
  return{spec,joints,duration:spec.timing.duration,
    update(){
      const time=data.time-start;
      if(time+1e-8>=next){
        const q=measured(),v=Object.fromEntries(joints.map(j=>[j.name,data.qvel[j.velocity]]));let out;
        if(isLuna){
          let positions=Object.fromEntries(names.map(n=>[n,q[n]??0])),velocities=Object.fromEntries(names.map(n=>[n,v[n]??0]));
          if(spec.policy.hipMappingKind!=='matched-source-30deg')for(const [side,z]of[['left',-.5],['right',.5]]){const p=`${side}_hip_pitch_joint`,y=`${side}_hip_yaw_joint`;positions[y]+=z*positions[p];velocities[y]+=z*velocities[p];positions[p]*=.86602655;velocities[p]*=.86602655;}
          out=policy.update({quaternionXyzw:[data.qpos[4],data.qpos[5],data.qpos[6],data.qpos[3]],gyroBody:Array.from(data.qvel.subarray(3,6)),jointPositions:positions,jointVelocities:velocities,command:[Number(settings.speed??spec.policy.commandVelocity),0,0]});
          Object.assign(targets,out.targets);if(spec.policy.hipMappingKind!=='matched-source-30deg')for(const [side,z]of[['left',-.5],['right',.5]]){const p=`${side}_hip_pitch_joint`,y=`${side}_hip_yaw_joint`;targets[p]/=.86602655;targets[y]-=z*targets[p];}
        }else{
          const positions=elfMeasurementsToR1(q,names,defaults,spec.policy.elbowOffsetRad),future=Object.fromEntries(joints.map(j=>[j.name,q[j.name]+1e-6*v[j.name]])),forward=elfMeasurementsToR1(future,names,defaults,spec.policy.elbowOffsetRad),velocities=Object.fromEntries(names.map(n=>[n,(forward[n]-positions[n])/1e-6]));
          out=policy.update({time,quaternionWxyz:Array.from(data.qpos.subarray(3,7)),gyroBody:Array.from(data.qvel.subarray(3,6)),jointPositions:positions,jointVelocities:velocities,command:[Number(settings.speed??spec.policy.commandVelocity),0,0]});Object.assign(targets,r1TargetsToElf(out.targets,spec.policy.elbowOffsetRad));
        }
        for(const [name,g]of Object.entries(out.gains)){const key=isLuna?name:elfName(name);if(key){kp[key]=g.kp*gain;kd[key]=g.kd*gain;}}next=time+.02;
      }
      let maximum=0;if(pd)maximum=pd.update({targets,positionGain:kp,velocityGain:kd}).maximumTorqueNm;else for(const j of joints){const force=kp[j.name]*(clamp(targets[j.name]??0,...j.limits)-data.qpos[j.position])-kd[j.name]*data.qvel[j.velocity];data.ctrl[j.actuator]=clamp(force,...j.force);maximum=Math.max(maximum,Math.abs(data.ctrl[j.actuator]));}
      return{mode:isLuna?'experimental-H2-policy-on-Luna':'experimental-R1-policy-on-Elf2',phase:'Walk with a compliant handle',maximumTorqueNm:maximum};
    },
    dispose(){pd?.dispose();},
  };
}
