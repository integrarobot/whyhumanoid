// Same measured state and current raycast image, two controller APIs, full policy history.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createG1World} from '../../../simulators/assets/physical-g1.js';
import {createG1StatePolicy,createPhysicalDepthCamera} from '../../../simulators/assets/physical-controllers.js';
const root=new URL('../../../',import.meta.url);
const fetchAsset=async(url)=>{const u=new URL(url,'https://local.invalid');return new Response(readFileSync(u.protocol==='file:'?u:new URL(u.pathname.slice(1),root)));};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function difference(a,b){assert.equal(a.length,b.length);return Math.max(0,...a.map((v,i)=>Math.abs(v-b[i])));}
for(const mode of ['transport','pickup'])test(`G1 ${mode}: state-based controller preserves observations, policy history, actions, targets and bounded PD over 1 s`,async()=>{
  let image;const world=await createG1World({mode,settings:{mass:mode==='pickup'?.6:2},fetchAsset,depthReader:()=>image});
  try{
    const {engine,model,data,controller,policies}=world;
    const id=(type,name)=>engine.mj_name2id(model,engine.mjtObj[type].value,name);
    const imu=model.sensor_adr[id('mjOBJ_SENSOR','imu_quat')],gyro=model.sensor_adr[id('mjOBJ_SENSOR','imu_gyro')],torso=id('mjOBJ_BODY','torso_link');
    const camera=mode==='pickup'?createPhysicalDepthCamera({engine,model,data}):null;
    const portable=createG1StatePolicy({policies,mode:mode==='pickup'?'box':'walk',getDepthNormalized:()=>image});
    let lastImage=-Infinity,updates=0,lastReference=-1,previousObservation=null;
    for(let i=0;i<1000;i++){
      if(camera&&data.time-lastImage>=.02-1e-8){image=camera.read();lastImage=data.time;}
      const state={time:data.time,imuQuaternionWxyz:Array.from(data.sensordata.subarray(imu,imu+4)),gyroBody:Array.from(data.sensordata.subarray(gyro,gyro+3)),torsoQuaternionWxyz:Array.from(data.xquat.subarray(torso*4,torso*4+4)),jointPositionDds:controller.joints.map(j=>data.qpos[j.position]),jointVelocityDds:controller.joints.map(j=>data.qvel[j.velocity])};
      const command=data.time<.5?[.35,0,0]:[.2,.03,.05];
      const result=portable.update(state,command),frame=world.step({command});
      assert.ok(difference(portable.lastObservation,controller.lastObservation)<1e-7,`Observation parity at ${state.time}.`);
      assert.ok(difference(portable.lastAction,controller.lastAction)<1e-7,`Policy action parity at ${state.time}.`);
      assert.ok(difference(result.targets,controller.targets)<1e-7,`Motor target parity at ${state.time}.`);
      controller.joints.forEach((joint,j)=>{
        const target=clamp(result.targets[j],...joint.limits),effort=clamp(result.config.kp[j]*(target-state.jointPositionDds[j])-result.config.kd[j]*state.jointVelocityDds[j],...joint.force);
        assert.ok(Math.abs(effort-data.ctrl[joint.actuator])<1e-7,`Bounded PD parity at ${state.time}: ${joint.name}.`);
      });
      assert.equal(result.referenceFrame,frame.control.referenceFrame);assert.equal(result.complete,frame.control.complete);
      if(portable.lastObservation!==previousObservation){updates++;previousObservation=portable.lastObservation;}
      lastReference=result.referenceFrame;
    }
    assert.equal(updates,50,'Both wrappers update at 50 Hz while PD runs at 1 kHz.');
    if(mode==='pickup')assert.equal(lastReference,Math.floor(.98*policies.motion.fps+1e-6));
  }finally{world.dispose();}
});
