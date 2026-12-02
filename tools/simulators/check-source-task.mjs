import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createSourceTaskWorld} from '../../simulators/assets/physical-source-task-world.js';
const root=new URL('../../',import.meta.url),[modelId='unitree_h2',mode='transport',output]=process.argv.slice(2);
const fetchAsset=async(url)=>{const u=new URL(url,'https://local.invalid');return new Response(readFileSync(u.protocol==='file:'?u:new URL(u.pathname.slice(1),root)));};
const world=['unitree_h1_2','unitree_r1'].includes(modelId)?await (await import('../../simulators/assets/physical-unitree-control-world.js')).createUnitreeTaskWorld({robotId:modelId,mode,fetchAsset}):await createSourceTaskWorld({modelId,mode,fetchAsset});
try{
  const first=world.snapshot();let frame=first,maxTorque=0,held=0,maxHeld=0,maximumRobotTravel=0,approachTravel=0;
  for(let i=0,n=Math.round(world.metadata.durationSeconds/world.timestep);i<n;i++){
    frame=world.step();
    assert.ok([...frame.robot.basePosition,...frame.object.position,...world.data.qvel].every(Number.isFinite));
    assert.equal(world.model.nmocap,0);assert.ok(world.data.xfrc_applied.every(x=>x===0));assert.ok(world.data.qfrc_applied.every(x=>x===0));
    for(const j of world.controller.joints){const tau=world.data.ctrl[j.actuator];assert.ok(tau>=j.force[0]-1e-6&&tau<=j.force[1]+1e-6,'Source effort cap');maxTorque=Math.max(maxTorque,Math.abs(tau));}
    held=mode==='pickup'&&frame.object.liftM>.3&&frame.graspEngaged?held+world.timestep:0;maxHeld=Math.max(maxHeld,held);
    maximumRobotTravel=Math.max(maximumRobotTravel,Math.hypot(...frame.robot.basePosition.slice(0,2).map((v,i)=>v-first.robot.basePosition[i])));
    if(frame.time<=Number(world.metadata.approachDurationSeconds??3)+1e-8)approachTravel=Math.max(approachTravel,Math.hypot(...frame.robot.basePosition.slice(0,2).map((v,i)=>v-first.robot.basePosition[i])));
  }
  const travel=Math.hypot(...frame.robot.basePosition.slice(0,2).map((v,i)=>v-first.robot.basePosition[i]));
  const q=frame.object.quaternionXyzw,objectTiltDeg=Math.acos(Math.max(-1,Math.min(1,1-2*(q[0]**2+q[1]**2))))*180/Math.PI;
  const passed=frame.summary.fallAtS===null&&(mode==='pickup'?approachTravel>.15&&frame.summary.maximumLiftM>.3&&maxHeld>2&&frame.graspEngaged&&frame.object.liftM>.3:frame.summary.maximumObjectTravelM>1&&maximumRobotTravel>.5&&frame.graspEngaged&&objectTiltDeg<25);
  const result={modelId,mode,passed,elapsedS:frame.time,bodyTravelM:travel,maximumRobotTravelM:maximumRobotTravel,approachTravelM:approachTravel,heldOver30cmS:maxHeld,objectTiltDeg,maximumTorqueNm:maxTorque,object:frame.object,summary:frame.summary,metadata:world.metadata};
  if(output)writeFileSync(output,JSON.stringify(result,null,2));console.log(JSON.stringify(result));assert.ok(passed,'Source-model task must physically complete its declared duration.');
}finally{world.dispose();}
