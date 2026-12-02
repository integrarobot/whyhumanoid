// Guided task demonstrations. MuJoCo computes the object's dynamics; the robot path is prescribed.
export const TASK_LAB_VERSION = '1.0.0';
export const DT = .002;
export const TASKS = {
  transport: { label: 'Pull a wheeled suitcase', phases: ['Plan route', 'Prepare tow', 'Take up load', 'Walk and pull', 'Settle and check'] },
  pickup: { label: 'Pick an object from the floor', phases: ['Locate target', 'Approach', 'Lower and reach', 'Grip and lift', 'Hold and check'] },
};
export function taskInputs(values = {}) {
  const task = values.task ?? 'transport';
  if (!TASKS[task]) throw new RangeError('Choose a supported task.');
  const defaults = { mass: 2, friction: .6, distance: 1.5, offset: -.35, speed: .4, grip: 90 };
  const limits = { mass: [.5, 12], friction: [.05, 1.5], distance: [.6, 3], offset: [-.6, .6], speed: [.15, .8], grip: [30, 180] };
  const p = { task };
  for (const [key, [min, max]] of Object.entries(limits)) {
    p[key] = Number(values[key] ?? defaults[key]);
    if (!Number.isFinite(p[key]) || p[key] < min || p[key] > max) throw new RangeError(`Invalid ${key}.`);
  }
  return p;
}
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
export function taskTiming(p) {
  const walk = (p.task === 'transport' ? p.distance : Math.max(.15, p.distance - .35)) / p.speed;
  const bounds = p.task === 'transport' ? [0, .5, 1.1, 1.6, 1.6 + walk, 2.6 + walk] : [0, .5, .5 + walk, 1.7 + walk, 3.3 + walk, 4.3 + walk];
  return { bounds, duration: bounds.at(-1), walk };
}
export function taskPose(p, seconds) {
  const { bounds: b, duration } = taskTiming(p);
  const t = clamp(seconds, 0, duration);
  let phase = b.findIndex((end, i) => i > 0 && t < end) - 1;
  if (phase < 0) phase = 4;
  let x, crouch = 0, hand, walking = false;
  if (p.task === 'transport') {
    x = p.distance * smooth((t - b[3]) / (b[4] - b[3]));
    hand = [x - mix(0, .23, smooth((t - b[1]) / .6)), mix(-.32, p.offset, smooth((t - b[1]) / .6)), .91];
    walking = t > b[3] && t < b[4];
  } else {
    x = (p.distance - .35) * smooth((t - b[1]) / (b[2] - b[1]));
    const down = smooth((t - b[2]) / (b[3] - b[2]));
    const up = smooth((t - b[3] - .15) / (b[4] - b[3] - .15));
    crouch = down * (1 - up);
    const reach = [p.distance, p.offset, mix(.105, .96, up)];
    hand = [mix(x + .12, reach[0], down), mix(-.32, reach[1], down), mix(.91, reach[2], down)];
    walking = t > b[1] && t < b[2];
  }
  return { t, phase, label: TASKS[p.task].phases[phase], position: [x, 0, 0], crouch, hand,
    walk: walking ? Math.sin(t * p.speed * 13) * .28 : 0,
    coupled: p.task === 'transport' ? t >= b[2] : t >= b[3], complete: t >= duration };
}
export function taskScene(parameters) {
  const p = taskInputs(parameters);
  const initial = p.task === 'transport' ? [-.58, p.offset, .36] : [p.distance, p.offset, .095];
  const object = p.task === 'transport' ? `<geom name="case" type="box" size=".14 .18 .28" mass="${p.mass - .12}"/>
    ${[-.11, .11].flatMap((x) => [-.15, .15].map((y, i) => `<body name="wheel_${x < 0 ? 'b' : 'f'}${i}" pos="${x} ${y} -.30"><joint type="hinge" axis="0 1 0" damping=".001"/><geom type="cylinder" size=".06 .022" quat=".70710678 .70710678 0 0" mass=".03"/></body>`)).join('')}`
    : '<geom name="object_geom" type="box" size=".09 .09 .09" mass="' + p.mass + '"/>';
  const xml = `<mujoco model="whyhumanoid_guided_${p.task}">
  <option timestep="${DT}" gravity="0 0 -9.81" integrator="implicitfast" iterations="60"/>
  <default><geom friction="${p.friction} .005 .0001" condim="3" solref=".01 1"/><joint armature=".001"/></default>
  <worldbody><geom name="floor" type="plane" size="8 5 .1"/>
  <body name="object" pos="${initial.join(' ')}"><freejoint/>${object}</body></worldbody></mujoco>`;
  return { xml, initial, parameters: p };
}
export function taskOutcome(p, frame) {
  if (!frame) return { passed: false, text: 'Run the task to measure its outcome.' };
  if (p.task === 'transport') {
    const error = Math.hypot(frame.position[0] - (p.distance - .58), frame.position[1] - p.offset);
    const [qx, qy] = frame.quaternionXyzw;
    const upright = 1 - 2 * (qx*qx + qy*qy);
    const passed = error < .15 && frame.position[2] > .2 && frame.position[2] < .6 && upright > Math.cos(25 * Math.PI / 180);
    return { passed, error, text: passed ? 'Suitcase reached the target zone upright.' : 'Suitcase missed the target or tipped. Change one condition and try again.' };
  }
  const error = Math.hypot(frame.position[0] - p.distance, frame.position[1] - p.offset, frame.position[2] - .96);
  const passed = error < .12 && frame.position[2] > .8;
  return { passed, error, text: passed ? 'Object lifted into the hold zone.' : 'Object did not reach the hold zone. Inspect reach, force limit and load.' };
}
export function startTask(engine, parameters) {
  const scene = taskScene(parameters), p = scene.parameters;
  const model = engine.MjModel.from_xml_string(scene.xml);
  let data;
  try { data = new engine.MjData(model); engine.mj_forward(model, data); }
  catch (error) { data?.delete(); model.delete(); throw error; }
  const objectId = engine.mj_name2id(model, engine.mjtObj.mjOBJ_BODY.value, 'object');
  let coupled = false, couplingForce = [0, 0, 0];
  const record = {
    schemaVersion: 1, laboratoryVersion: TASK_LAB_VERSION, scene: `guided-${p.task}-v1`,
    engine: { id: 'mujoco', version: engine.mj_versionString(), runtime: 'WebAssembly in browser' },
    parameters: p, timestep: DT, xml: scene.xml,
    method: { robot: 'Prescribed path and illustrative joint motion; no robot dynamics or balance controller.',
      transport: 'Dynamic four-wheel suitcase; bounded compliant horizontal tow applied at its centre of mass, without handle torque.',
      pickup: 'Dynamic object; bounded three-axis hand coupling, enabled only when the guided hand is within 16 cm. No finger-contact model.',
      modelSelection: 'Visual geometry only; the same demonstration dynamics apply to every selected appearance.',
      balance: 'Illustrative centre projection and support area; not a dynamic stability measurement.' },
    units: { time: 's', position: 'm', force: 'N', speed: 'm/s' }, frames: [],
  };
  function sample() {
    const pose = taskPose(p, data.time);
    const frame = { t: data.time, position: Array.from(data.qpos.slice(0, 3)),
      quaternionXyzw: [data.qpos[4], data.qpos[5], data.qpos[6], data.qpos[3]],
      wheelAngles: p.task === 'transport' ? Array.from(data.qpos.slice(7, 11)) : [],
      speed: Math.hypot(...data.qvel.slice(0, 3)), contacts: data.ncon,
      couplingForce: [...couplingForce], forceN: Math.hypot(...couplingForce), coupled,
      handError: Math.hypot(data.qpos[0] - pose.hand[0], data.qpos[1] - pose.hand[1], data.qpos[2] - pose.hand[2]),
      phase: pose.phase, robot: pose };
    record.frames.push(frame); return frame;
  }
  sample();
  return { record,
    step() {
      const pose = taskPose(p, data.time);
      const desired = p.task === 'transport' ? [pose.position[0] - .58, p.offset, .36] : pose.hand;
      const error = desired.map((value, i) => value - data.qpos[i]);
      if (pose.coupled && (p.task === 'transport' || Math.hypot(...error) < .16)) coupled = true;
      couplingForce = [0, 0, 0];
      if (coupled) {
        const kp = p.task === 'transport' ? 100 : 220;
        const kd = p.task === 'transport' ? 16 : 20;
        couplingForce = error.map((e, i) => kp * e - kd * data.qvel[i] + (i === 2 ? p.mass * 9.81 : 0));
        if (p.task === 'transport') couplingForce[2] = 0;
        const magnitude = Math.hypot(...couplingForce);
        const factor = Math.min(1, p.grip / Math.max(magnitude, 1e-8));
        couplingForce = couplingForce.map((value) => value * factor);
      }
      for (let i = 0; i < 3; i++) data.xfrc_applied[6 * objectId + i] = couplingForce[i];
      engine.mj_step(model, data);
      if (!Number.isFinite(data.qpos[0]) || Math.abs(data.qpos[0]) > 50) throw new Error('The task became unstable. Reset and reduce the load or speed.');
      return sample();
    },
    dispose() { data.delete(); model.delete(); },
  };
}
