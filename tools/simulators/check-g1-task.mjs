import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createG1World} from '../../simulators/assets/physical-g1.js';
const root=new URL('../../',import.meta.url),[engine='mujoco',task='pickup']=process.argv.slice(2);
if(!['mujoco','bullet'].includes(engine)||!['transport','pickup'].includes(task))throw new Error('Choose a reviewed engine and task.');
const fetchAsset=async(url)=>{const u=new URL(url,'https://local.invalid');return new Response(readFileSync(u.protocol==='file:'?u:new URL(u.pathname.slice(1),root)));};
const create=engine==='mujoco'?createG1World:(await import('../../simulators/assets/physical-g1-bullet.js')).createG1BulletWorld;
const ammo=engine==='bullet'?await (await import('../../simulators/assets/physical-engines/bullet-loader.js')).loadTaskBullet():undefined;
const world=await create({mode:task,fetchAsset,ammo,settings:{mass:task==='pickup'?.6:2,friction:.6,speed:.35,gripForce:80}});
try{
  const initial=world.snapshot(),rootAtStart=initial.robot.basePosition;
  let frame=initial,maximumTorque=0,steps=0,stopReason='duration-reached',held=0,maximumHeld=0,maximumRobotTravel=0,observedFall=null;
  for(;steps<Math.round(world.metadata.durationSeconds/world.timestep);steps++){
    frame=world.step({command:[.35,0,0],gripForce:80});
    const bq=frame.robot.baseQuaternion;
    if(observedFall===null&&(frame.summary.fallAtS!==null||1-2*(bq[0]**2+bq[1]**2)<Math.cos(85*Math.PI/180)))observedFall=frame.summary.fallAtS??frame.time;
    held=frame.object.liftM>.3&&frame.graspEngaged?held+world.timestep:0;maximumHeld=Math.max(maximumHeld,held);
    maximumRobotTravel=Math.max(maximumRobotTravel,Math.hypot(frame.robot.basePosition[0]-rootAtStart[0],frame.robot.basePosition[1]-rootAtStart[1]));
    assert.ok([...frame.robot.basePosition,...frame.object.position].every(Number.isFinite),'Native physics remains finite.');
    for(const j of frame.joints??[])maximumTorque=Math.max(maximumTorque,Math.abs(j.torque));
    if(engine==='bullet')for(const j of frame.joints??[]){const cap=world.manifest.joints.find(s=>s.name===j.name)?.limit?.effort;if(Number.isFinite(cap))assert.ok(Math.abs(j.torque)<=cap+1e-6,'Bullet torques respect the same source effort caps.');}
    if(engine==='mujoco'){
      assert.equal(world.model.nmocap,0,'No externally prescribed robot body.');
      assert.ok(world.data.xfrc_applied.every(x=>x===0),'No hidden world force moves the robot.');
      assert.ok(world.data.qfrc_applied.every(x=>x===0),'No hidden generalized force moves the robot.');
    }
    if(engine==='bullet'&&observedFall!==null&&frame.time>=observedFall+.15){steps++;stopReason='robot-fell';break;}
  }
  const summary={...frame.summary,fallAtS:observedFall},bodyTravel=Math.hypot(frame.robot.basePosition[0]-rootAtStart[0],frame.robot.basePosition[1]-rootAtStart[1]);
  if(engine==='mujoco'){
    assert.equal(summary.fallAtS,null,'A task crouch is not a fall.');
    if(task==='pickup'){
      assert.ok(summary.maximumLiftM>.5,'The free object rises through native contacts.');
      assert.ok(summary.objectContactBodies.some(b=>/left_wrist/.test(b))&&summary.objectContactBodies.some(b=>/right_wrist/.test(b)),'Both real hand bodies contact the object.');
    }else{
      assert.ok(summary.maximumObjectTravelM>1.5,'The four-wheel suitcase moves through an internal compliant handle.');
      assert.ok(bodyTravel>1,'The articulated robot walks under joint torques.');
      assert.ok(summary.maximumGripForceN<80,'The measured compliant handle force remains under its release limit.');
    }
  }
  const q=frame.object.quaternionXyzw,objectTiltDeg=Math.acos(Math.max(-1,Math.min(1,1-2*(q[0]**2+q[1]**2))))*180/Math.PI;
  const bilateral=summary.objectContactBodies.some(b=>/left_wrist/.test(b))&&summary.objectContactBodies.some(b=>/right_wrist/.test(b));
  const passed=summary.fallAtS===null&&stopReason==='duration-reached'&&(task==='pickup'?summary.maximumLiftM>.3&&maximumHeld>2&&bilateral&&(!world.metadata.requiresHold||(frame.graspEngaged&&frame.object.liftM>.3)):summary.maximumObjectTravelM>1&&maximumRobotTravel>.5&&objectTiltDeg<25&&frame.graspEngaged);
  console.log(JSON.stringify({engine,task,passed,timestep:world.timestep,steps,elapsedSimulationS:frame.time,stopReason,bodyTravelM:bodyTravel,maximumRobotTravelM:maximumRobotTravel,robotMassKg:frame.robot.massKg,maximumTorqueNm:maximumTorque,heldOver30cmS:maximumHeld,graspEngagedAtEnd:frame.graspEngaged,objectTiltDeg,summary,objectFinal:frame.object,method:world.metadata}));
  assert.ok(passed,'The real engine must complete every declared task criterion.');
}finally{world.dispose();}
