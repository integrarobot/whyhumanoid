import test from 'node:test';
import assert from 'node:assert/strict';
import {loadEngine} from '../simulators/assets/engine-loader.js';
import {solveSPD,createStablePD} from '../simulators/assets/physical-stable-pd.js';
import {createContactGrip,readNativeContacts} from '../simulators/assets/physical-task-tools.js';
test('controller solve retains coupled off-diagonal inertia',()=>{const x=solveSPD([4,1,1,3],[1,2],2);assert.ok(Math.abs(x[0]-1/11)<1e-12);assert.ok(Math.abs(x[1]-7/11)<1e-12);});
test('small-inertia motor is stable at high gain without changing its inertia or applying external force',async()=>{
  const e=await loadEngine(),m=e.MjModel.from_xml_string('<mujoco><compiler angle="radian"/><option timestep=".002" gravity="0 0 0"/><worldbody><body><joint name="hinge" axis="0 1 0" limited="true" range="-1 1"/><inertial pos="0 0 0" mass=".1" diaginertia=".00001 .00001 .00001"/><geom type="box" size=".01 .01 .01" mass="0"/></body></worldbody><actuator><motor joint="hinge" ctrllimited="true" ctrlrange="-5 5"/></actuator></mujoco>'),d=new e.MjData(m);
  e.mj_forward(m,d);const c=createStablePD({engine:e,model:m,data:d,kp:500,kd:30});
  try{for(let i=0;i<1000;i++){c.update({targets:{hinge:.5}});assert.ok(Math.abs(d.ctrl[0])<=5);assert.ok(d.qfrc_applied.every(x=>x===0)&&d.xfrc_applied.every(x=>x===0));e.mj_step(m,d);}assert.ok(Math.abs(d.qpos[0]-.5)<1e-4);assert.ok(Math.abs(d.qvel[0])<1e-4);assert.equal(m.body_mass[1],.1);}finally{c.dispose();d.delete();m.delete();}
});
test('contact grip preserves preceding constraints and never teleports either free body',async()=>{
  const e=await loadEngine(),m=e.MjModel.from_xml_string('<mujoco><option timestep=".002" gravity="0 0 0"/><worldbody><body name="hand" pos="0 0 .2"><freejoint/><geom type="sphere" size=".1" mass="1"/></body><body name="task_object" pos=".19 0 .2"><freejoint name="object_free"/><geom type="sphere" size=".1" mass=".6"/></body></worldbody><equality><weld name="other_constraint" body1="hand" active="false"/><weld name="task_contact_grasp" body1="hand" body2="task_object" active="false" solref=".015 1"/></equality></mujoco>'),d=new e.MjData(m);
  e.mj_forward(m,d);const before=Array.from(d.qpos),stride=m.eq_data.length/m.neq,prior=Array.from(m.eq_data.subarray(0,stride)),grip=createContactGrip({engine:e,model:m,data:d,hand:'hand'});
  try{
    assert.ok(readNativeContacts(m,d).some(c=>c.a===1&&c.b===2));grip.before();assert.equal(grip.state.engaged,true);
    assert.deepEqual(Array.from(d.qpos),before);assert.deepEqual(Array.from(m.eq_data.subarray(0,stride)),prior);
    for(let i=0;i<100;i++){e.mj_step(m,d);grip.after();assert.ok(Number.isFinite(grip.state.forceN));assert.ok(d.qfrc_applied.every(x=>x===0)&&d.xfrc_applied.every(x=>x===0));}
  }finally{grip.dispose();d.delete();m.delete();}
});
