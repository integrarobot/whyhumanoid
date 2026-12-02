// Native recordings are measured object dynamics, never a humanoid capability claim.
// Reproduce with ops/simulators/tasks/pybullet.py; this test needs only Node, plus
// Python stdlib for trajectory-translation parity. PyBullet itself is not a CI dependency.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { taskInputs, taskPose, taskScene, taskTiming, taskOutcome, DT } from '../simulators/assets/task-lab-core.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const hash = (x) => createHash('sha256').update(x).digest('hex');
const bundle = JSON.parse(read('simulators/assets/task-traces/pybullet.json'));
const recordings = new Map(bundle.runs.map((r) => [r.id, r]));
const close = (a, b, message, tolerance = 1e-10) => assert.ok(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tolerance, `${message}: ${a} vs ${b}`);
const vector = (a, b, message, tolerance) => { assert.equal(a.length, b.length); a.forEach((v, i) => close(v, b[i], `${message}[${i}]`, tolerance)); };

test('four native task recordings identify exact provenance, units, inputs and remaining model differences', () => {
  assert.equal(bundle.schemaVersion, 1);
  assert.deepEqual(new Set(recordings.keys()), new Set(['transport-default', 'transport-heavy-weak', 'pickup-default', 'pickup-heavy-weak']));
  assert.equal(recordings.size, bundle.runs.length, 'Unique run identities.');
  for (const r of bundle.runs) {
    assert.equal(r.schemaVersion, 1); assert.equal(r.engine.id, 'pybullet'); assert.equal(r.engine.version, '3.2.7');
    assert.equal(r.engine.runtime, 'Recorded native CPU run'); assert.equal(r.engine.device, 'CPU');
    assert.ok(r.engine.platform && r.engine.pythonVersion && r.engine.apiVersion);
    assert.ok(Number.isFinite(Date.parse(r.recordedAt)));
    assert.equal(r.timestep, DT); assert.equal(r.sampleInterval, DT);
    assert.equal(r.reference.sha256, hash(read(r.reference.path)), 'Record was produced from the current reference task version.');
    assert.equal(r.recipe.sha256, hash(read(r.recipe.path)), 'Record was produced by the checked-in native recipe.');
    assert.deepEqual(r.parameters, taskInputs({ task: r.parameters.task, ...(r.id.endsWith('heavy-weak') ? { mass: 12, grip: 30 } : {}) }));
    assert.equal(r.units.position, 'm'); assert.equal(r.units.time, 's'); assert.equal(r.units.force, 'N');
    assert.match(r.method.robot, /no robot dynamics or balance controller/u);
    assert.match(r.method.pickup, /No finger-contact model/u);
    assert.ok(r.method.nativeDifferences.some((s) => /armature/u.test(s)));
    assert.ok(r.method.nativeDifferences.some((s) => /Contact counts/u.test(s)));
    assert.equal(r.computedSuccess, undefined, 'The viewer evaluates its own current task criteria.');
  }
});

test('native primitive geometry and mass match the browser reference scene, including four physical wheel joints', () => {
  for (const r of bundle.runs) {
    const p = r.parameters;
    vector(r.frames[0].position, taskScene(p).initial, 'same initial object position');
    vector(r.nativeModel.baseCollisionDimensionsM, r.geometry.baseHalfExtentsM.map((v) => 2 * v), 'native base collision size');
    close(r.nativeModel.linkMassesKg.reduce((a, b) => a + b, 0), p.mass, 'native articulated total mass');
    if (p.task === 'transport') {
      assert.equal(r.nativeModel.wheelJoints.length, 4);
      vector(r.nativeModel.linkMassesKg, [p.mass - .12, .03, .03, .03, .03], 'base and four wheel masses');
      r.nativeModel.wheelJoints.forEach((j, i) => {
        vector(j.axis, [0, 1, 0], 'native wheel hinge axis');
        vector(j.parentOriginM, r.geometry.wheelOffsetsM[i], 'native wheel origin');
        vector(j.cylinderDimensions, [.044, .06, 0], 'native cylinder length and radius');
        vector(j.collisionQuaternionXyzw, [Math.SQRT1_2, 0, 0, Math.SQRT1_2], 'native cylinder axis orientation');
      });
      const last = r.frames.at(-1);
      assert.ok(last.wheelAngles.some((v) => Math.abs(v) > 5), 'A physical wheel actually rotated during transport.');
    } else assert.equal(r.nativeModel.wheelJoints.length, 0);
    close(r.contactSettings.perSurfaceBulletFriction ** 2, p.friction, 'Bullet product matches nominal pair sliding friction');
    assert.equal(r.contactSettings.rollingFriction, 0); assert.equal(r.contactSettings.spinningFriction, 0);
  }
});

test('traces have monotone engine times, finite state, normalized quaternions and measured floor contacts', () => {
  for (const r of bundle.runs) {
    assert.ok(r.frames.length > 10);
    assert.equal(r.frames[0].t, 0);
    const duration = taskTiming(r.parameters).duration;
    assert.ok(r.frames.at(-1).t >= duration - 1e-9 && r.frames.at(-1).t <= duration + DT + 1e-9);
    for (let i = 0; i < r.frames.length; i++) {
      const f = r.frames[i];
      if (i) close(f.t - r.frames[i - 1].t, DT, 'sample spacing', 1e-9);
      assert.ok([...f.position, ...f.quaternionXyzw, ...f.linearVelocity, ...f.couplingForce, f.speed, f.forceN].every(Number.isFinite));
      close(Math.hypot(...f.quaternionXyzw), 1, 'unit orientation', 1e-8);
      close(f.speed, Math.hypot(...f.linearVelocity), 'speed from engine velocity');
      close(f.forceN, Math.hypot(...f.couplingForce), 'reported coupling magnitude');
      assert.ok(f.forceN <= r.parameters.grip + 1e-9, 'Force never exceeds the selected cap.');
      assert.ok(Number.isInteger(f.contacts) && f.contacts >= 0);
      assert.equal(f.wheelAngles.length, r.parameters.task === 'transport' ? 4 : 0);
    }
    assert.ok(r.frames.some((f) => f.contacts > 0), 'Actual floor contact was computed.');
  }
});

test('every recorded force follows the reference bounded spring law and pickup cannot latch remotely', () => {
  for (const r of bundle.runs) {
    const p = r.parameters;
    for (let i = 1; i < r.frames.length; i++) {
      const previous = r.frames[i - 1], current = r.frames[i], pose = taskPose(p, previous.t);
      const desired = p.task === 'transport' ? [pose.position[0] - .58, p.offset, .36] : pose.hand;
      const error = desired.map((v, axis) => v - previous.position[axis]);
      const shouldLatch = previous.coupled || (pose.coupled && (p.task === 'transport' || Math.hypot(...error) < .16));
      assert.equal(current.coupled, shouldLatch);
      let force = [0, 0, 0];
      if (shouldLatch) {
        const [kp, kd] = p.task === 'transport' ? [100, 16] : [220, 20];
        force = error.map((e, axis) => kp * e - kd * previous.linearVelocity[axis] + (axis === 2 ? p.mass * 9.81 : 0));
        if (p.task === 'transport') force[2] = 0;
        const scale = Math.min(1, p.grip / Math.max(Math.hypot(...force), 1e-8));
        force = force.map((v) => v * scale);
      }
      vector(current.couplingForce, force, 'same prescribed coupling law', 1e-9);
    }
  }
});

test('the same task criteria accept successful runs and reject a load the bounded lift cannot support', () => {
  for (const id of ['transport-default', 'transport-heavy-weak', 'pickup-default']) {
    const r = recordings.get(id);
    assert.equal(taskOutcome(r.parameters, r.frames.at(-1)).passed, true, id);
  }
  const heavy = recordings.get('pickup-heavy-weak');
  assert.equal(taskOutcome(heavy.parameters, heavy.frames.at(-1)).passed, false);
  assert.ok(heavy.parameters.grip < heavy.parameters.mass * 9.81);
  assert.ok(heavy.frames.at(-1).position[2] < .15, 'Insufficient lift force leaves the object on the floor.');
  const normal = recordings.get('pickup-default');
  assert.ok(normal.frames.at(-1).position[2] > .8);
  assert.ok(Math.abs(recordings.get('transport-default').frames.at(-1).position[0] - recordings.get('transport-heavy-weak').frames.at(-1).position[0]) > .001,
    'Different physical inputs produce a measured difference without inventing a failure.');
});

test('Python trajectory translation agrees with taskPose across phase boundaries and parameter extremes', () => {
  const cases = [];
  for (const task of ['transport', 'pickup']) for (const values of [{}, { mass: 12, grip: 30 }, { distance: .6, speed: .8, offset: .6 }, { distance: 3, speed: .15, offset: -.6 }]) {
    const parameters = taskInputs({ task, ...values });
    for (const t of [-1, 0, ...taskTiming(parameters).bounds.flatMap((v) => [v - 1e-6, v, v + 1e-6]), taskTiming(parameters).duration + 1]) cases.push({ parameters, t });
  }
  const dir = mkdtempSync(join(tmpdir(), 'wh-task-pose-'));
  try {
    const path = join(dir, 'fixture.json'); writeFileSync(path, JSON.stringify(cases));
    const process = spawnSync(globalThis.process.env.WH_TASK_PYTHON || 'python3', ['ops/simulators/tasks/pybullet.py', '--pose-fixture', path], { cwd: fileURLToPath(root), encoding: 'utf8' });
    assert.equal(process.status, 0, process.stderr);
    const poses = JSON.parse(process.stdout);
    assert.equal(poses.length, cases.length);
    function compare(a, b, path) {
      if (typeof a === 'number') close(a, b, path, 1e-12);
      else if (Array.isArray(a)) { assert.equal(a.length, b.length); a.forEach((v, i) => compare(v, b[i], `${path}/${i}`)); }
      else if (a && typeof a === 'object') for (const [k, v] of Object.entries(a)) compare(v, b[k], `${path}/${k}`);
      else assert.equal(a, b, path);
    }
    cases.forEach((c, i) => compare(taskPose(c.parameters, c.t), poses[i], String(i)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('an independent repeat reproduced each recorded measurement series', () => {
  const receipt = JSON.parse(read('ops/simulators/tasks/pybullet-verification.json'));
  assert.equal(receipt.engineVersion, '3.2.7'); assert.equal(receipt.independentNativeProcesses, 2);
  assert.equal(receipt.recipeSha256, hash(read('ops/simulators/tasks/pybullet.py')));
  assert.equal(receipt.referenceSha256, hash(read('simulators/assets/task-lab-core.js')));
  assert.deepEqual(new Set(receipt.runs.map((r) => r.id)), new Set(recordings.keys()));
  for (const checked of receipt.runs) {
    assert.equal(checked.identicalSamples, true);
    assert.equal(checked.framesSha256, hash(JSON.stringify(recordings.get(checked.id).frames)));
  }
});
