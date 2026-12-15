/* Classic worker: each new world gets a new worker and its own engine heap.
 * ESM engine adapters are imported dynamically. No source robot pose is prescribed here.
 */
let world = null, configuration = null, fixture = null, metadata = null, probeController = null;
let running = false, timer = null, startClock = 0, startTime = 0, nextSample = 0, lastPost = -Infinity;
let initial = null, runKind = 'probe', duration = 3, summary = null, session = 0, playbackSpeed=1;
const send = (type, data = {}) => self.postMessage({ type, session, ...data });
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const tilt = (q) => Array.isArray(q) && q.length === 4 ? Math.acos(clamp(1 - 2 * (q[0] ** 2 + q[1] ** 2), -1, 1)) * 180 / Math.PI : null;
const local = (path) => { const url = new URL(path, self.location.href); if (url.pathname.endsWith('.js')) url.searchParams.set('v', 'task-controllers-20261202'); return url.href; };
async function fetchAsset(input, options) {
  const url = new URL(input, self.location.href);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/simulators/assets/')) throw new Error('The physical laboratory only loads reviewed local assets.');
  return fetch(url.href, { ...(url.pathname.endsWith('.json') ? { cache: 'no-store' } : {}), ...options });
}
async function read(path, optional = false) {
  const response = await fetchAsset(local(path), { cache: 'no-store' });
  if (!response.ok) { if (optional) return null; throw new Error(`Physical source unavailable (${response.status}): ${path}`); }
  return response.json();
}
function progress(message) { send('progress', { message }); }
function rootMass() {
  if (finite(world?.method?.massKg)) return world.method.massKg;
  if (finite(world?.native?.modelInfo?.massKg)) return world.native.modelInfo.massKg;
  const links = world?.manifest?.links;
  return links ? links.reduce((sum, link) => sum + (link.inertial?.mass ?? 0), 0) : null;
}
function effortLimits() {
  if (world.controller?.joints) return world.controller.joints.map((j) => ({ name: j.name, effort: j.force?.every(Number.isFinite) ? Math.max(...j.force.map(Math.abs)) : null }));
  const links = world.manifest?.joints ?? world.native?.manifest?.joints ?? [];
  return links.filter((j) => j.type !== 'fixed').map((j) => ({ name: j.name, effort: j.limit?.effort ?? null }));
}
let limits = new Map();
function objectHandContacts(raw) {
  if (finite(raw.handContacts)) return raw.handContacts;
  if (!Array.isArray(raw.contacts)) return null;
  return raw.contacts.filter((c) => {
    const a = String(c.a ?? c.bodyA ?? ''), b = String(c.b ?? c.bodyB ?? '');
    return (/object|box|suitcase/.test(a) && /hand|palm|wrist/.test(b)) || (/object|box|suitcase/.test(b) && /hand|palm|wrist/.test(a));
  }).length;
}
function normalize(raw) {
  if (!raw?.robot?.basePosition?.every(Number.isFinite) || !raw?.object?.position?.every(Number.isFinite) || !finite(raw.time)) throw new Error('The engine returned an invalid physical state.');
  const robot = { ...raw.robot, massKg: finite(raw.robot.massKg) ? raw.robot.massKg : rootMass() };
  const position = raw.object.position;
  const travel = initial ? Math.hypot(position[0] - initial.object[0], position[1] - initial.object[1]) : 0;
  const lift = initial ? position[2] - initial.object[2] : 0;
  const baseTilt = tilt(robot.baseQuaternion), hand = objectHandContacts(raw);
  const joints = raw.joints ?? [];
  const torques = joints.map((j) => Math.abs(j.torque ?? j.commandTorque ?? 0)).filter(Number.isFinite);
  const over = joints.filter((j) => finite(limits.get(j.name)) && Math.abs(j.torque ?? 0) > limits.get(j.name) + 1e-4);
  const frame = { ...raw, robot, object: { ...raw.object, travelM: travel, liftM: lift },
    contacts: Array.isArray(raw.contacts) ? raw.contacts.length : raw.contacts,
    contactDetails: Array.isArray(raw.contacts) ? raw.contacts : raw.contactDetails,
    handContacts: hand, baseTiltDeg: baseTilt, objectTiltDeg: tilt(raw.object.quaternionXyzw),
    maximumTorqueNm: torques.length ? Math.max(...torques) : 0, effortCapsKnown: limits.size > 0 && [...limits.values()].every((v) => finite(v) && v > 0), torqueLimitViolations: over.map((j) => j.name) };
  if (summary) {
    summary.maximumLiftM = Math.max(summary.maximumLiftM, lift);
    summary.maximumObjectTravelM = Math.max(summary.maximumObjectTravelM, travel);
    summary.maximumTorqueNm = Math.max(summary.maximumTorqueNm, frame.maximumTorqueNm);
    summary.maximumBaseTiltDeg = Math.max(summary.maximumBaseTiltDeg, baseTilt ?? 0);
    if (raw.time <= Number(world.metadata?.approachDurationSeconds ?? 0) + 1e-8) summary.maximumApproachTravelM = Math.max(summary.maximumApproachTravelM, initial ? Math.hypot(robot.basePosition[0] - initial.robot[0], robot.basePosition[1] - initial.robot[1]) : 0);
    summary.maximumRobotTravelM = Math.max(summary.maximumRobotTravelM, initial ? Math.hypot(robot.basePosition[0] - initial.robot[0], robot.basePosition[1] - initial.robot[1]) : 0);
    const holding = lift > .3 && raw.graspEngaged;
    if (holding && summary.holdStartedAtS === null) summary.holdStartedAtS = raw.time;
    if (!holding) summary.holdStartedAtS = null;
    if (summary.holdStartedAtS !== null) summary.maximumHoldOver30cmS = Math.max(summary.maximumHoldOver30cmS, raw.time - summary.holdStartedAtS);
    if (finite(hand) && hand > 0) summary.handContactObserved = true;
    if (raw.graspEngaged && (raw.forceN ?? 0) > .01) summary.couplingObserved = true;
    if (over.length) summary.torqueLimitViolations = [...new Set([...summary.torqueLimitViolations, ...over.map((j) => j.name)])];
    if (summary.fallAtS === null && raw.summary?.fallAtS !== null && finite(raw.summary?.fallAtS)) summary.fallAtS = raw.summary.fallAtS;
    if (summary.fallAtS === null && (baseTilt > 85 || !raw.summary && robot.basePosition[2] < .35)) summary.fallAtS = raw.time;
  }
  return frame;
}
function phase(frame) {
  if (runKind === 'probe') return { label: 'Joint PD dynamics probe', detail: 'The free articulated robot responds to motor torques, gravity and contacts. No task controller is being evaluated.' };
  if (configuration.task === 'transport') return { label: frame.graspEngaged ? 'Walking with a compliant handle' : 'Handle released', detail: 'The locomotion controller drives joint torques. The connector reacts on both physical bodies; finger closure is not modelled.' };
  if (frame.object.liftM > .3) return { label: 'Object lifted', detail: 'The object is above its starting height through measured physical interaction. The result also checks robot stability.' };
  if (summary.maximumLiftM > .3 && frame.object.liftM < .1) return { label: 'Object set down', detail: 'A lift was measured earlier; the current object state is near its initial floor height.' };
  if ((frame.handContacts ?? 0) > 0) return { label: 'Hand contact', detail: 'The engine reports contact between the physical hands and object.' };
  return { label: frame.control?.phase ?? 'Approach and reach', detail: world.metadata?.depth ?? 'The controller uses the current physical robot state. The object is free to move through contacts.' };
}
function outcome(frame) {
  if (runKind === 'probe') return { kind: 'dynamics-probe', passed: null, text: summary.fallAtS === null ? 'Dynamics probe ended. No task controller was evaluated.' : 'The robot fell during the dynamics probe. No task controller was evaluated.', ...summary };
  const noFall = summary.fallAtS === null, withinLimits = summary.torqueLimitViolations.length === 0;
  if (configuration.task === 'pickup') {
    const approach = !world.metadata?.requiresApproach || summary.maximumApproachTravelM > .15;
    const sustained = summary.maximumHoldOver30cmS > 2;
    const finalHold = !!frame.graspEngaged && frame.object.liftM > .3;
    const hold = sustained && (!world.metadata?.requiresHold || finalHold);
    const passed = summary.maximumLiftM > .3 && summary.handContactObserved && noFall && withinLimits && approach && hold;
    return { kind: 'task', passed, ...summary, criteria: { liftOver30cm: summary.maximumLiftM > .3, physicalHandContact: summary.handContactObserved, holdOver30cmFor2s: sustained, robotStayedUpright: noFall, motorEffortWithinSourceCaps: withinLimits, ...(world.metadata?.requiresApproach ? { approachOver15cm: approach } : {}), ...(world.metadata?.requiresHold ? { gripConnectedAtEnd: !!frame.graspEngaged, finalLiftOver30cm: frame.object.liftM > .3 } : {}) }, text: passed ? `The object rose more than 30 cm with physical hand contact for at least two seconds. The robot stayed upright.${world.metadata?.requiresHold ? ' The object remained held above 30 cm at the end.' : ''}` : 'Pickup did not meet every criterion. Inspect approach, lift, hold, physical contacts, robot tilt and motor limits.' };
  }
  const upright = finite(frame.objectTiltDeg) && frame.objectTiltDeg < 25;
  const connected = !!frame.graspEngaged;
  const walked = summary.maximumRobotTravelM > .5;
  const passed = summary.maximumObjectTravelM > 1 && walked && upright && noFall && summary.couplingObserved && connected && withinLimits;
  return { kind: 'task', passed, ...summary, criteria: { objectTravelOver1m: summary.maximumObjectTravelM > 1, robotTravelOver50cm: walked, suitcaseTiltUnder25deg: upright, robotStayedUpright: noFall, physicalHandleCoupling: summary.couplingObserved, handleConnectedAtEnd: connected, motorEffortWithinSourceCaps: withinLimits }, text: passed ? 'The robot walked more than 50 cm, pulling the suitcase over 1 m. Both finished upright with the handle connected.' : 'Transport did not meet every criterion. Inspect robot and object travel, suitcase tilt, handle connection and stability.' };
}
function compact(frame) { const { geoms, qpos, contactDetails, ...measurement } = frame; return measurement; }
function stop() { running = false; clearTimeout(timer); timer = null; }
function advance() {
  const settings = configuration.settings;
  let raw;
  if (runKind === 'probe' && configuration.modelId === 'g1_box') {
    if (configuration.engine === 'mujoco') { probeController.update(); world.engine.mj_step(world.model, world.data); raw = world.snapshot(); }
    else if (world.probeStep) raw = world.probeStep({ kp: settings.kp, kd: settings.kd });
    else throw new Error('A joint-PD probe is not available for this Bullet G1 adapter.');
  } else if (runKind === 'probe' && world.probeStep) raw = world.probeStep({ kp: settings.kp, kd: settings.kd });
  else raw = world.step(runKind === 'probe' ? { kp: settings.kp, kd: settings.kd, grasp: false } : { command: [settings.speed, 0, 0], gripForce: settings.gripForce });
  return normalize(raw);
}
function postFrame(frame, measurements = [], final = false) { send('frame', { frame, measurements, summary, phase: phase(frame), final }); }
function complete(frame, measurements, stopReason = 'duration-reached') { stop(); postFrame(frame, measurements, true); send('complete', { outcome: { ...outcome(frame), elapsedSeconds: frame.time, scheduledDurationSeconds: duration, stopReason }, summary }); }
function tick() {
  if (!running || !world) return;
  try {
    const target = startTime + (performance.now() - startClock) / 1000 * playbackSpeed;
    let frame = normalize(world.snapshot()), measurements = [], steps = 0;
    while (frame.time < target && steps < 32 && frame.time < duration) {
      frame = advance(); steps++;
      if (frame.time + 1e-8 >= nextSample) { measurements.push(compact(frame)); nextSample += .02; }
      if (summary.fallAtS !== null && frame.time >= summary.fallAtS + .15) return complete(frame, measurements, 'robot-fell');
    }
    if (frame.time >= duration) return complete(frame, measurements);
    if (measurements.length || frame.time - lastPost >= 1 / 30) { postFrame(frame, measurements); lastPost = frame.time; }
    timer = setTimeout(tick, steps ? 0 : 5);
  } catch (error) { stop(); send('error', { message: error.message, stack: error.stack }); }
}
async function initialize(message) {
  stop(); world?.dispose?.(); world = null; configuration = message.configuration; session = message.session;
  if (!['mujoco', 'bullet'].includes(configuration.engine) || !['transport', 'pickup'].includes(configuration.task)) throw new Error('Choose a supported engine and task.');
  const index = await read('./physical-models/index.json');
  const entry = [...index.models, ...(index.additionalModels ?? [])].find((m) => m.id === configuration.modelId);
  if (configuration.modelId !== 'g1_box' && (!entry || entry.availability !== 'source-description-ready' || entry.runtimes?.[configuration.engine] !== 'source-description-ready')) throw new Error(entry?.sourceMissing?.join(' ') || 'This physical model is not available on the selected engine.');
  const available = await read('./physical-models/task-availability.json', true);
  fixture = available?.fixtures?.find((f) => f.verified === true && f.engine === configuration.engine && f.modelId === configuration.modelId && f.task === configuration.task) ?? null;
  const settings = configuration.settings;
  if (configuration.modelId === 'g1_box') {
    if (configuration.engine === 'mujoco') {
      const { createG1World } = await import(local('./physical-g1.js'));
      world = await createG1World({ mode: configuration.task, settings, progress, fetchAsset });
      const { createJointPDController } = await import(local('./physical-controllers.js'));
      probeController = createJointPDController({ engine: world.engine, model: world.model, data: world.data, kp: settings.kp, kd: settings.kd });
    } else {
      const { createG1BulletWorld } = await import(local('./physical-g1-bullet.js'));
      world = await createG1BulletWorld({ mode: configuration.task, settings, progress, fetchAsset });
    }
  } else if (fixture && configuration.engine === 'mujoco') {
    if (['unitree_h1_2', 'unitree_r1'].includes(configuration.modelId)) {
      const { createUnitreeTaskWorld } = await import(local('./physical-unitree-control-world.js'));
      world = await createUnitreeTaskWorld({ robotId: configuration.modelId, mode: configuration.task, settings, progress, fetchAsset });
    } else {
      const { createSourceTaskWorld } = await import(local('./physical-source-task-world.js'));
      world = await createSourceTaskWorld({ modelId: configuration.modelId, mode: configuration.task, settings, progress, fetchAsset });
    }
  } else {
    const manifest = await read(entry.manifestUrl);
    const adapter = configuration.engine === 'mujoco' ? './physical-engines/mujoco.js' : './physical-engines/bullet-factory.js';
    const module = await import(local(adapter));
    world = await (module.createMujocoPhysicalWorld ?? module.createBulletPhysicalWorld)({ manifest, settings: { ...settings, task: configuration.task }, progress, fetchAsset });
  }
  limits = new Map(effortLimits().map((j) => [j.name, j.effort]));
  const raw = world.snapshot(); initial = { robot: [...raw.robot.basePosition], object: [...raw.object.position] };
  summary = { maximumLiftM: 0, maximumObjectTravelM: 0, maximumRobotTravelM: 0, maximumApproachTravelM: 0, maximumHoldOver30cmS: 0, holdStartedAtS: null, maximumTorqueNm: 0, maximumBaseTiltDeg: 0, handContactObserved: false, couplingObserved: false, fallAtS: null, torqueLimitViolations: [] };
  runKind = 'probe'; duration = 3; nextSample = 0; lastPost = -Infinity;
  metadata = { ...(world.metadata ?? world.method ?? {}), model: { id: configuration.modelId, name: world.manifest?.name ?? entry?.name, source: world.manifest?.source ?? entry?.sourceUrl, sourceVersion: world.manifest?.sourceVersion ?? entry?.sourceVersion },
    modelConfiguration: world.metadata?.configuration ?? world.method?.configuration ?? null,
    engine: raw.engine, configuration, integrationTimestep: world.timestep, measurementPeriodSeconds: .02,
    outcomeSampling: 'Outcomes inspect every integration step. Export measurements are sampled at 50 Hz; replay poses are sampled for display.', limits: effortLimits(), fixture, scope: world.metadata?.scope ?? world.method?.scope ?? 'A source physical model and experimental controller, not a validated hardware digital twin.' };
  const probeReady = configuration.modelId !== 'g1_box' || configuration.engine === 'mujoco' || typeof world.probeStep === 'function';
  send('ready', { geometry: world.geometry, frame: normalize(raw), metadata, taskReady: !!fixture, probeReady, fixture, duration: fixture?.settings?.duration ?? world.metadata?.durationSeconds ?? 6 });
}
self.onmessage = async (event) => {
  const message = event.data;
  try {
    if (message.type === 'init') {playbackSpeed=[.25,.5,1,2].includes(message.playbackSpeed)?message.playbackSpeed:1;return await initialize(message);}
    if (message.session !== session || !world) return;
    if (message.type === 'playback-speed') {if([.25,.5,1,2].includes(message.speed)){startTime=world.snapshot().time;startClock=performance.now();playbackSpeed=message.speed;}return;}
    if (message.type === 'pause') { stop(); send('paused'); }
    else if (message.type === 'run') {
      if (message.kind === 'task' && !fixture) throw new Error('No verified task fixture exists for this engine, model and task.');
      if (message.kind === 'probe' && configuration.modelId === 'g1_box' && configuration.engine === 'bullet' && !world.probeStep) throw new Error('A Bullet G1 dynamics probe is not connected.');
      runKind = message.kind ?? runKind;
      duration = runKind === 'task' ? Number(fixture.settings?.duration ?? world.metadata?.durationSeconds ?? 6) : 3;
      if (!(duration > 0 && duration <= 30)) throw new Error('The reviewed task duration is invalid.');
      running = true; startClock = performance.now(); startTime = world.snapshot().time; send('running', { kind: runKind, duration }); tick();
    } else if (message.type === 'step') {
      stop(); runKind = message.kind ?? runKind;
      if (runKind === 'task' && !fixture) throw new Error('No verified task fixture exists for this controller.');
      duration = runKind === 'task' ? Number(fixture.settings?.duration ?? world.metadata?.durationSeconds ?? 6) : 3;
      const count = Math.ceil(.05 / world.timestep); let frame = normalize(world.snapshot()); const measurements = [];
      for (let i = 0; i < count && frame.time < duration - 1e-8; i++) {
        frame = advance(); if (frame.time + 1e-8 >= nextSample) { measurements.push(compact(frame)); nextSample += .02; }
        if (summary.fallAtS !== null && frame.time >= summary.fallAtS + .15) return complete(frame, measurements, 'robot-fell');
      }
      if (frame.time >= duration - 1e-8) return complete(frame, measurements);
      postFrame(frame, measurements); send('paused');
    } else if (message.type === 'dispose') { stop(); world.dispose(); world = null; }
  } catch (error) { stop(); send('error', { message: error.message, stack: error.stack }); }
};
