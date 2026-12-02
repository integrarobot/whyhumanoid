import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {createG1BulletWorld} from '../../../simulators/assets/physical-g1-bullet.js';
const root=new URL('../../../',import.meta.url),fetchAsset=async url=>{const u=new URL(url,'https://local.invalid');return new Response(readFileSync(u.protocol==='file:'?u:new URL(u.pathname.slice(1),root)));};
const settings={mass:.6,gripForce:80,robotFriction:1.2909944487};
const world=await createG1BulletWorld({mode:'pickup',settings,fetchAsset});
try{
 let frame=world.snapshot();while(frame.time<5&&frame.summary.holdStartedAtS===null)frame=world.step();
 if(frame.summary.holdStartedAtS===null)throw new Error('The measured pickup-to-hold guard was not reached.');
 const nativeBodies=world.native.compiled.clusters.map(c=>world.native.getBodyState(c.name));nativeBodies.push(world.native.getBodyState('task-object'));
 const points=Object.fromEntries(['left_ankle_roll_link','right_ankle_roll_link','left_wrist_yaw_link','right_wrist_yaw_link'].map(name=>[name,world.native.getPointState(name,[0,0,0])]));
 let mass=0,com=[0,0,0],velocity=[0,0,0];for(const b of nativeBodies){mass+=b.mass;for(let i=0;i<3;i++){com[i]+=b.mass*b.centerOfMassPosition[i];velocity[i]+=b.mass*b.linearVelocity[i];}}com=com.map(v=>v/mass);velocity=velocity.map(v=>v/mass);
 const result={scope:'Actual native Bullet state at the first successful pickup-to-reference-hold guard, before any inverse-kinematics modification.',engine:world.engine,settings,time:frame.time,frame,nativeBodies,linkOriginPoints:points,combinedMassKg:mass,combinedCOMWorld:com,combinedCOMVelocityWorld:velocity,jointOrder:world.policies?.box?.config?.jointNames??frame.joints.map(j=>j.name),controllerObservation:Array.from(world.controller.lastObservation??[])};
 const path=process.argv[2];if(!path)throw new Error('Pass the destination JSON path');mkdirSync(dirname(path),{recursive:true});writeFileSync(path,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({path,time:frame.time,holdAt:frame.summary.holdStartedAtS,lift:frame.object.liftM,com,velocity}));
}finally{world.dispose();}
