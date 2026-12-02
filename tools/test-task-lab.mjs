import test from 'node:test';
import assert from 'node:assert/strict';
import { loadEngine } from '../simulators/assets/engine-loader.js';
import { taskInputs, taskPose, taskTiming, taskScene, taskOutcome, startTask } from '../simulators/assets/task-lab-core.js';

const engine = await loadEngine();
function compute(parameters) {
  const task = startTask(engine, parameters);
  try {
    let frame = task.record.frames[0];
    const steps = Math.ceil(taskTiming(task.record.parameters).duration / .002);
    for (let i = 0; i < steps; i++) frame = task.step();
    return { frame, record: task.record, outcome: taskOutcome(task.record.parameters, frame) };
  } finally { task.dispose(); }
}
test('invalid inputs never enter the scene compiler', () => {
  for (const p of [{mass:0}, {friction:NaN}, {speed:10}, {distance:-1}, {task:'arbitrary'}]) assert.throws(() => taskInputs(p), RangeError);
  assert.match(taskScene({task:'transport'}).xml, /wheel_b0/);
});
test('the guided task has five ordered phases and finite reachable targets', () => {
  for (const task of ['transport','pickup']) {
    const p = taskInputs({task}), timing=taskTiming(p);
    assert.equal(taskPose(p,0).phase,0);
    assert.equal(taskPose(p,timing.duration).phase,4);
    assert.equal(taskPose(p,timing.duration).complete,true);
    for (let i=0;i<5;i++) {
      const pose=taskPose(p,(timing.bounds[i]+timing.bounds[i+1])/2);
      assert.equal(pose.phase,i);
      assert.ok([...pose.position,...pose.hand].every(Number.isFinite));
    }
  }
});
test('MuJoCo moves a wheeled suitcase and records rotation, contact and actual state', () => {
  const {frame,record,outcome}=compute({task:'transport'});
  assert.equal(record.engine.id,'mujoco');
  assert.equal(outcome.passed,true);
  assert.ok(frame.position[0]>.8);
  assert.ok(frame.wheelAngles.some((a)=>Math.abs(a)>5));
  assert.ok(record.frames.some((f)=>f.contacts>0));
  assert.ok(record.frames.some((f)=>f.forceN>1));
  assert.match(record.method.robot,/no robot dynamics/);
});
test('a sufficient bounded hand force lifts the object; an insufficient force fails', () => {
  const normal=compute({task:'pickup'});
  const heavy=compute({task:'pickup',mass:12,grip:30});
  assert.equal(normal.outcome.passed,true);
  assert.ok(normal.frame.position[2]>.9);
  assert.equal(heavy.outcome.passed,false);
  assert.ok(heavy.frame.position[2]<.15);
  assert.ok(heavy.record.frames.every((f)=>f.forceN<=30.00001));
  assert.ok(heavy.record.frames.every((f)=>f.position.every(Number.isFinite)));
});
test('being in the target zone does not certify an overturned suitcase', () => {
  const p=taskInputs(),position=[p.distance-.58,p.offset,.36];
  assert.equal(taskOutcome(p,{position,quaternionXyzw:[1,0,0,0]}).passed,false);
});
