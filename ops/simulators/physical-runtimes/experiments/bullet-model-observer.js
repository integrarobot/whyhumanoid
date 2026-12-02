// Historical maximal-coordinate observer; not imported by the public task runtime.
import {qrotate,qinv,qmul,sub,dot,norm,scale} from '../../../../simulators/assets/physical-engines/bullet-math.js';

// Analytical controller model only. Every state comes from the Bullet plant.
// This module never calls mj_step or applies a force to a MuJoCo world.
export function createBulletModelObserver({engine,model,data,runtime,rootBodyName='pelvis'}) {
  const id=(type,name)=>engine.mj_name2id(model,engine.mjtObj[type].value,name);
  const joint=(name)=>{const j=id('mjOBJ_JOINT',name);if(j<0)throw new Error(`Missing analytical joint ${name}`);return {id:j,q:model.jnt_qposadr[j],v:model.jnt_dofadr[j]};};
  const root=joint('floating_base_joint'),object=joint('object_freejoint'),bindings=runtime.manifest.joints.filter(j=>j.type!=='fixed').map(j=>({name:j.name,...joint(j.name)})),wheels=[];
  for(let i=0;i<4;i++){const j=id('mjOBJ_JOINT',`case_wheel_joint_${i}`);if(j>=0)wheels.push({name:`task-wheel-${i}`,q:model.jnt_qposadr[j],v:model.jnt_dofadr[j],angle:0,previous:0});}
  model.dof_armature.fill(0); // Actual Bullet plant has no scalar rotor armature.
  engine.mj_setConst(model,data); // Refresh cached simple-DOF inertias after the change.
  model.opt.disableflags|=engine.mjtDisableBit.mjDSBL_CONTACT.value|engine.mjtDisableBit.mjDSBL_CONSTRAINT.value;
  const bodyBindings=runtime.manifest.links.map(b=>({name:b.name,id:id('mjOBJ_BODY',b.name)}));
  let evaluations=0,maximumForwardKinematicsErrorM=0;
  function freeState(binding,name,position,quaternion){
    quaternion=scale(quaternion,1/norm(quaternion));const body=runtime.getBodyState(name),point=runtime.getPointState(name,[0,0,0]);
    data.qpos.set(position,binding.q);data.qpos.set([quaternion[3],quaternion[0],quaternion[1],quaternion[2]],binding.q+3);
    data.qvel.set(point.velocity,binding.v);data.qvel.set(qrotate(qinv(quaternion),body.angularVelocity),binding.v+3);
  }
  return {sync(frame){
    freeState(root,rootBodyName,frame.robot.basePosition,frame.robot.baseQuaternion);
    freeState(object,'task-object',frame.object.position,frame.object.quaternionXyzw);
    const states=new Map(frame.joints.map(j=>[j.name,j]));
    for(const j of bindings){const s=states.get(j.name);if(!s)throw new Error(`Missing actual Bullet joint ${j.name}`);data.qpos[j.q]=s.position;data.qvel[j.v]=s.velocity;}
    for(const w of wheels){const pose=frame.bodies.find(b=>b.name===w.name),r=qmul(qinv(frame.object.quaternionXyzw),pose.quaternionXyzw),angle=2*Math.atan2(r[1],r[3]);let delta=angle-w.previous;while(delta>Math.PI)delta-=2*Math.PI;while(delta< -Math.PI)delta+=2*Math.PI;w.angle+=delta;w.previous=angle;data.qpos[w.q]=w.angle;data.qvel[w.v]=dot(sub(runtime.getBodyState(w.name).angularVelocity,runtime.getBodyState('task-object').angularVelocity),qrotate(frame.object.quaternionXyzw,[0,1,0]));}
    data.ctrl.fill(0);data.qfrc_applied.fill(0);data.xfrc_applied.fill(0);data.time=frame.time;
    engine.mj_forward(model,data);evaluations++;const actual=new Map(frame.bodies.map(b=>[b.name,b]));maximumForwardKinematicsErrorM=Math.max(0,...bodyBindings.map(b=>norm(sub(actual.get(b.name).position,Array.from(data.xpos.subarray(b.id*3,b.id*3+3))))));return data;
  },get evaluations(){return evaluations;},get forwardKinematicsErrorM(){return maximumForwardKinematicsErrorM;},scope:'Bullet dynamics; the torque controller evaluates analytical MJCF inertia/Jacobians from actual Bullet state without stepping MuJoCo.'};
}
