// Humanoid Skills Lab engine adapter (WH-HSL-20261218). Shared by the browser worker and the Node runner.
// It wraps the existing createG1World pickup unchanged: the robot is driven only by the LSY depth policy's
// actuator torques; the box is free. The only external force is the opt-in, labelled lateral push.
//
// Timestep consistency: MuJoCo's mj_step runs mj_forward on the current state and then integrates.
// After world.step(), positions (xpos, xquat), contacts, actuator forces and body velocities (cvel) all
// describe the state at the *start* of that step. Every measurement below reads only those arrays and is
// stamped with that start time, so lift, contact, tilt, footprint and velocity refer to the same instant.
// The trace's qpos is captured just before the step, which is that same state.
import { createG1World } from './physical-g1.js';
import {
  CORE_VERSION, DURATION_S, SAMPLE_HZ, BOX_HALF_EXTENTS_M, THRESHOLDS, normalizeInputs, normalizeTarget, normalizePush,
  createEvaluator, boxCorners, tiltDeg, phaseOf, MODEL_DIMS, ENGINE_VERSION,
} from './humanoid-skills-core.js';

// createG1World (unchanged) writes each world's files under /physical/g1_box/<n> in the engine's in-memory
// filesystem and does not remove them on dispose. The lab finds the directory its world created and removes it,
// so repeated runs in one worker do not accumulate files. Browser workers are also terminated between jobs.
const VFS_ROOT = '/physical/g1_box';
function vfsEntries(FS) { try { return new Set(FS.readdir(VFS_ROOT).filter((n) => n !== '.' && n !== '..')); } catch { return new Set(); } }
function removeTree(FS, path) {
  for (const name of FS.readdir(path)) {
    if (name === '.' || name === '..') continue;
    const child = `${path}/${name}`;
    if (FS.isDir(FS.stat(child).mode)) removeTree(FS, child); else FS.unlink(child);
  }
  FS.rmdir(path);
}
export async function createOwnedWorld(createWorld, options) {
  const { loadEngine } = await import('./engine-loader.js');
  const engine = await loadEngine();
  const before = vfsEntries(engine.FS);
  const world = await createWorld(options);
  const created = [...vfsEntries(engine.FS)].filter((n) => !before.has(n));
  if (engine.mj_versionString() !== ENGINE_VERSION) { world.dispose(); throw new Error(`This lab is pinned to MuJoCo ${ENGINE_VERSION}; the loaded engine is ${engine.mj_versionString()}.`); }
  const dims = { nq: world.model.nq, nu: world.model.nu };
  if (dims.nq !== MODEL_DIMS.nq || dims.nu !== MODEL_DIMS.nu) { world.dispose(); throw new Error(`The G1 scene has nq=${dims.nq}, nu=${dims.nu}; this lab expects nq=${MODEL_DIMS.nq}, nu=${MODEL_DIMS.nu}.`); }
  let gone = false;
  return Object.assign(world, {
    vfsDirs: created.map((n) => `${VFS_ROOT}/${n}`),
    dispose: ((original) => () => { if (gone) return; gone = true; original(); for (const n of created) removeTree(engine.FS, `${VFS_ROOT}/${n}`); })(world.dispose),
  });
}
export function vfsFileCount() { return import('./engine-loader.js').then(({ loadEngine }) => loadEngine()).then((engine) => { let n = 0; const walk = (p) => { for (const x of engine.FS.readdir(p)) { if (x === '.' || x === '..') continue; const c = `${p}/${x}`; if (engine.FS.isDir(engine.FS.stat(c).mode)) walk(c); else n++; } }; try { walk(VFS_ROOT); } catch { /* none yet */ } return n; }); }

const COMMAND = [0.35, 0, 0];

export async function createSkillRun({ inputs: rawInputs, target: rawTarget, push: rawPush = null, fetchAsset, progress = () => {}, recordTrace = true, createWorld = createG1World } = {}) {
  const inputs = normalizeInputs(rawInputs), target = normalizeTarget(rawTarget), push = normalizePush(rawPush);
  const world = await createOwnedWorld(createWorld, { mode: 'pickup', fetchAsset, progress, settings: { mass: inputs.massKg, friction: inputs.friction, objectOffsetX: inputs.offsetXcm / 100, objectOffsetY: inputs.offsetYcm / 100 } });
  const { engine, model, data, controller } = world;
  const dt = world.timestep;
  if (Math.abs(dt - 0.001) > 1e-12) { world.dispose(); throw new Error('The G1 world must integrate at 1 ms.'); }
  const obj = (type, name) => { const id = engine.mj_name2id(model, engine.mjtObj[type].value, name); if (id < 0) { world.dispose(); throw new Error(`The G1 world is missing ${name}.`); } return id; };
  const object = obj('mjOBJ_BODY', 'object'), pelvis = obj('mjOBJ_BODY', 'pelvis'), torso = obj('mjOBJ_BODY', 'torso_link'), head = obj('mjOBJ_BODY', 'head_link');
  const leftHand = obj('mjOBJ_BODY', 'left_wrist_yaw_link'), rightHand = obj('mjOBJ_BODY', 'right_wrist_yaw_link');
  const floorGeom = obj('mjOBJ_GEOM', 'floor');
  const caps = controller.joints.map((j) => ({ name: j.name, actuator: j.actuator, cap: Math.max(...j.force.map(Math.abs)) }));
  const evaluator = createEvaluator({ target, durationS: DURATION_S });
  const totalSteps = Math.round(DURATION_S / dt);
  const sampleEvery = Math.round(1 / SAMPLE_HZ / dt);
  const trace = recordTrace ? { t: [], qpos: [], action: [], box: [], boxQuat: [], boxLinVel: [], boxAngVel: [], contacts: [], phase: [], basePos: [], baseQuat: [] } : null;
  const pushLog = push ? { ...push, appliedSteps: 0, appliedFromS: null, appliedToS: null, fallWithinRecovery: null } : null;
  let initialBoxZ = null, initialBox = null, step = 0, last = null, holdMet = false, released = false, cancelled = false, disposed = false;
  const xfrcIndex = pelvis * 6 + 1; // world +Y force on the pelvis body

  function contactsAtStepStart() {
    let left = false, right = false, floor = false, bodyOnFloor = false;
    const vec = data.contact;
    try {
      for (let i = 0; i < data.ncon; i++) {
        const c = vec.get(i);
        try {
          const a = model.geom_bodyid[c.geom1], b = model.geom_bodyid[c.geom2];
          if ((a === 0 && [pelvis, torso, head].includes(b)) || (b === 0 && [pelvis, torso, head].includes(a))) bodyOnFloor = true;
          if (a !== object && b !== object) continue;
          const other = a === object ? b : a, otherGeom = a === object ? c.geom2 : c.geom1;
          if (other === leftHand) left = true; else if (other === rightHand) right = true; else if (otherGeom === floorGeom) floor = true;
        } finally { c.delete(); }
      }
    } finally { vec.delete(); }
    return { left, right, floor, bodyOnFloor };
  }
  function measure(time) {
    const p = Array.from(data.xpos.subarray(object * 3, object * 3 + 3)), qw = data.xquat.subarray(object * 4, object * 4 + 4), q = [qw[1], qw[2], qw[3], qw[0]];
    const bp = Array.from(data.xpos.subarray(pelvis * 3, pelvis * 3 + 3)), bw = data.xquat.subarray(pelvis * 4, pelvis * 4 + 4), bq = [bw[1], bw[2], bw[3], bw[0]];
    // cvel = [angular; linear] in a world-aligned frame at the subtree centre of mass. The box is its own
    // root body with a uniform box geom, so this is the box centre's linear and angular velocity.
    const cv = Array.from(data.cvel.subarray(object * 6, object * 6 + 6));
    const corners = boxCorners(p, q, BOX_HALF_EXTENTS_M), c = contactsAtStepStart();
    initialBoxZ ??= p[2]; initialBox ??= p.slice();
    const effortViolations = caps.filter((j) => Math.abs(data.actuator_force[j.actuator]) > j.cap + THRESHOLDS.effortToleranceNm).map((j) => j.name);
    return {
      time, liftM: p[2] - initialBoxZ, handContactLeft: c.left, handContactRight: c.right, floorContact: c.floor, bodyOnFloor: c.bodyOnFloor,
      minCornerZ: Math.min(...corners.map((k) => k[2])), tiltDeg: tiltDeg(q), linearSpeed: Math.hypot(cv[3], cv[4], cv[5]), angularSpeed: Math.hypot(cv[0], cv[1], cv[2]),
      boxPosition: p, boxQuat: q, boxLinVel: cv.slice(3), boxAngVel: cv.slice(0, 3), footprint: corners.map(([x, y]) => [x, y]), initialBoxPosition: initialBox,
      pelvisHeight: bp[2], basePos: bp, baseQuat: bq, baseTiltDeg: tiltDeg(bq), effortViolations,
    };
  }
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  function advance(maxSteps = 1) {
    if (disposed) throw new Error('The run was disposed.');
    let n = 0;
    while (n < maxSteps && step < totalSteps && !cancelled) {
      const t0 = data.time, sample = recordTrace && step % sampleEvery === 0;
      const qpos = sample ? Array.from(data.qpos, r6) : null;
      if (push) {
        const on = t0 >= push.startS - 1e-9 && t0 < push.startS + push.durationS - 1e-9;
        data.xfrc_applied[xfrcIndex] = on ? push.forceN : 0;
        if (on) { pushLog.appliedSteps++; pushLog.appliedFromS ??= t0; pushLog.appliedToS = t0 + dt; }
      }
      last = world.step({ command: COMMAND });
      const m = measure(r6(t0));
      evaluator.observe(m);
      const hand = m.handContactLeft || m.handContactRight;
      if (!holdMet && evaluatorState.holdMet(m, hand)) holdMet = true;
      if (holdMet && !hand) released = true; else if (hand) released = false;
      if (pushLog && pushLog.fallWithinRecovery === null && m.time >= push.startS + push.durationS + push.recoveryWindowS) pushLog.fallWithinRecovery = false;
      if (pushLog && pushLog.fallWithinRecovery === null && m.time >= push.startS && (m.pelvisHeight < THRESHOLDS.fallPelvisHeightM || m.bodyOnFloor || m.baseTiltDeg > THRESHOLDS.fallBaseTiltDeg)) pushLog.fallWithinRecovery = true;
      if (sample) {
        trace.t.push(r6(t0)); trace.qpos.push(qpos); trace.action.push(Array.from(caps, (j) => Math.round(data.ctrl[j.actuator] * 1e4) / 1e4));
        trace.box.push(m.boxPosition.map(r6)); trace.boxQuat.push(m.boxQuat.map(r6)); trace.boxLinVel.push(m.boxLinVel.map(r6)); trace.boxAngVel.push(m.boxAngVel.map(r6));
        trace.contacts.push([+m.handContactLeft, +m.handContactRight, +m.floorContact]); trace.basePos.push(m.basePos.map(r6)); trace.baseQuat.push(m.baseQuat.map(r6));
        trace.phase.push(phaseOf({ liftM: m.liftM, hand, released, holdMet, fell: m.pelvisHeight < THRESHOLDS.fallPelvisHeightM || m.bodyOnFloor || m.baseTiltDeg > THRESHOLDS.fallBaseTiltDeg }));
      }
      step++; n++;
      if (!m.boxPosition.every(Number.isFinite)) break;
    }
    if (push) data.xfrc_applied[xfrcIndex] = 0;
    return { step, totalSteps, time: data.time, done: step >= totalSteps, last };
  }
  // Local hold tracker used only for the phase label; scoring stays in the evaluator.
  let holdStart = null;
  const evaluatorState = { holdMet(m, hand) { const h = m.liftM > THRESHOLDS.pickupLiftM && hand; if (h && holdStart === null) holdStart = m.time; if (!h) holdStart = null; return holdStart !== null && m.time - holdStart > THRESHOLDS.pickupHoldS; } };

  function provenance() {
    return { coreVersion: CORE_VERSION, engine: { id: 'mujoco', version: engine.mj_versionString(), build: 'MuJoCo WebAssembly (simulators/assets/vendor/mujoco)' }, model: world.metadata.source, controllerSource: world.metadata.controllerSource, timestepS: dt, sampleHz: SAMPLE_HZ, durationS: DURATION_S, command: COMMAND };
  }
  function result() {
    const status = cancelled ? 'cancelled' : step >= totalSteps ? 'complete' : 'incomplete';
    const r = evaluator.finish({ status, reason: cancelled ? 'Cancelled by the user before the full duration.' : null });
    return { inputs, target, push: pushLog, outcome: r, trace };
  }
  return {
    inputs, target, push, totalSteps, timestep: dt, geometry: world.geometry, metadata: world.metadata, world,
    advance, result, provenance, measure: () => measure(data.time),
    cancel() { cancelled = true; },
    dispose() { if (disposed) return; disposed = true; world.dispose(); },
  };
}


// Row-major 3x3 rotation to [x, y, z, w].
export function xmatToQuat(m) {
  const t = m[0] + m[4] + m[8];
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, 0.25 * s]; }
  if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; return [0.25 * s, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; }
  if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; return [(m[1] + m[3]) / s, 0.25 * s, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; }
  const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; return [(m[2] + m[6]) / s, (m[5] + m[7]) / s, 0.25 * s, (m[3] - m[1]) / s];
}
// Writes the current geom poses (position xyz, quaternion xyzw) of `ids` into `out` at `offset`.
export function readGeomPoses(data, ids, out = new Float32Array(ids.length * 7), offset = 0) {
  ids.forEach((id, g) => {
    const o = offset + g * 7, p = data.geom_xpos.subarray(id * 3, id * 3 + 3), r = xmatToQuat(data.geom_xmat.subarray(id * 9, id * 9 + 9));
    out[o] = p[0]; out[o + 1] = p[1]; out[o + 2] = p[2]; out[o + 3] = r[0]; out[o + 4] = r[1]; out[o + 5] = r[2]; out[o + 6] = r[3];
  });
  return out;
}

// Replay: kinematics only. Sets a recorded qpos, runs mj_kinematics, and reads geom poses. No dynamics,
// no policy and no scoring: a replay shows what was recorded, it never re-evaluates it.
export async function createPoseSolver({ fetchAsset, progress = () => {}, createWorld = createG1World } = {}) {
  const world = await createOwnedWorld(createWorld, { mode: 'pickup', fetchAsset, progress, settings: {} });
  const { engine, model, data, geometry } = world;
  const ids = geometry.map((g) => g.id), nq = model.nq;
  // Returns a Float32Array of frames x geoms x 7 (position xyz, quaternion xyzw), in geometry order.
  function poses(qposFrames) {
    const out = new Float32Array(qposFrames.length * ids.length * 7);
    qposFrames.forEach((q, f) => {
      if (!Array.isArray(q) || q.length !== nq || !q.every(Number.isFinite)) throw new Error(`Recorded pose ${f} does not match the model (${nq} values expected).`);
      data.qpos.set(q); engine.mj_kinematics(model, data);
      readGeomPoses(data, ids, out, f * ids.length * 7);
    });
    return out;
  }
  return { geometry, nq, poses, dispose() { world.dispose(); } };
}
