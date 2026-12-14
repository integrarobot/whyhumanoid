import { loadEngine } from './engine-loader.js';
import { createLocomotionPolicy } from './locomotion-policy.js';

let sequence = 0;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export async function verifiedAsset(url, file, fetchAsset = fetch) {
  const response = await fetchAsset(url);
  if (!response.ok) throw new Error(`Could not load ${file.path}.`);
  const buffer = await response.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
  const hash = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
  if (hash !== file.sha256 || buffer.byteLength !== file.bytes) throw new Error(`Asset integrity mismatch: ${file.path}`);
  return buffer;
}

export async function createLocomotionWorld({ robotId = 'asimov-1', policyId = 'whole-body', friction = .6, progress = () => {}, fetchAsset = fetch } = {}) {
  if (!/^[a-z0-9-]+$/.test(robotId) || !/^[a-z0-9-]+$/.test(policyId) || !Number.isFinite(friction) || friction < .05 || friction > 1.5) throw new Error('Unsupported experiment settings.');
  const base = new URL(`./robot-labs/${robotId}/`, import.meta.url);
  const response = await fetchAsset(new URL('manifest.json', base));
  if (!response.ok) throw new Error('The model manifest is unavailable.');
  const manifest = await response.json();
  if (manifest.schemaVersion !== 1 || manifest.id !== robotId || !manifest.policies.includes(policyId)) throw new Error('Unsupported robot manifest.');
  const entry = (path) => {
    const file = manifest.files.find((f) => f.path === path);
    if (!file) throw new Error(`Unlisted model asset: ${path}`);
    return file;
  };
  progress('Loading the physics engine and checked policy');
  const engine = await loadEngine();
  const get = (path) => verifiedAsset(new URL(path, base), entry(path), fetchAsset);
  const config = JSON.parse(new TextDecoder().decode(await get(`${policyId}.json`)));
  const policy = createLocomotionPolicy(config, await get(config.weights));
  const vfs = `/locomotion/${robotId}-${++sequence}`;
  engine.FS.mkdirTree(vfs);
  const files = manifest.files.filter((f) => f.path.startsWith('model/') && /\.(xml|stl)$/i.test(f.path));
  let next = 0, loaded = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < files.length) {
      const file = files[next++], bytes = await get(file.path), path = `${vfs}/${file.path}`;
      engine.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')));
      engine.FS.writeFile(path, new Uint8Array(bytes));
      progress(`Verifying source model ${++loaded}/${files.length}`);
    }
  }));
  let xml = new TextDecoder().decode(engine.FS.readFile(`${vfs}/${manifest.model}`));
  if (/<actuator\b/.test(xml.replace(/<!--[\s\S]*?-->/g, ''))) throw new Error('This robot needs a reviewed actuator adapter.');
  const motors = config.jointNames.map((name, i) => `<motor name="policy_${i}" joint="${name}" ctrllimited="true" ctrlrange="-${config.effortLimits[i]} ${config.effortLimits[i]}"/>`).join('');
  // Source bodies, mass properties, contacts and geometry stay in their source frames.
  // The published scene has no actuators; training gains and armatures are an explicit overlay.
  xml = xml.replace('</mujoco>', `<actuator>${motors}</actuator></mujoco>`);
  config.jointNames.forEach((name, i) => {
    const pattern = new RegExp(`<joint\\b(?=[^>]*\\bname="${name}")[^>]*>`);
    if (!pattern.test(xml)) throw new Error(`Missing source joint ${name}.`);
    xml = xml.replace(pattern, (tag) => tag.replace(/\sarmature="[^"]*"/, '').replace(/\s*\/>$/, ` armature="${config.armatures[i]}"/>`));
  });
  const runtimePath = `${vfs}/${manifest.model.slice(0, manifest.model.lastIndexOf('/') + 1)}experiment.xml`;
  engine.FS.writeFile(runtimePath, xml);
  progress('Compiling the source robot');
  const model = engine.MjModel.from_xml_path(runtimePath);
  let data;
  try { data = new engine.MjData(model); } catch (error) { model.delete(); throw error; }
  // The compiled model owns its geometry. Release the temporary 43 MB source staging.
  for (const file of files) engine.FS.unlink(`${vfs}/${file.path}`);
  engine.FS.unlink(runtimePath);
  const id = (type, name) => engine.mj_name2id(model, engine.mjtObj[type].value, name);
  const root = id('mjOBJ_BODY', manifest.rootBody);
  const joints = config.jointNames.map((name) => id('mjOBJ_JOINT', name));
  if (root < 0 || joints.some((j) => j < 0)) { data.delete(); model.delete(); throw new Error('The source joint mapping is incomplete.'); }
  const qadr = joints.map((j) => model.jnt_qposadr[j]), vadr = joints.map((j) => model.jnt_dofadr[j]);
  for (let i = 0; i < model.ngeom; i++) {
    if (model.geom_contype[i] || model.geom_conaffinity[i]) model.geom_friction[3 * i] = friction;
  }
  let lastActions, delay, command = [0, 0, 0], frames, events, pushes, fallen, peakTorque;
  const massKg = Array.from(model.body_mass).reduce((a, b) => a + b, 0);
  function reset() {
    engine.mj_resetData(model, data);
    data.qpos.set(config.initial.pos, 0); data.qpos.set(config.initial.rot, 3);
    config.defaultPositions.forEach((v, i) => { data.qpos[qadr[i]] = v; });
    engine.mj_forward(model, data);
    lastActions = new Float32Array(config.outputSize); delay = []; frames = []; events = []; pushes = [];
    command = [0, 0, 0]; fallen = false; peakTorque = 0;
    frames.push(sample());
  }
  function sample() {
    const q = data.qpos, [w, x, y, z] = q.subarray(3, 7);
    const tiltDeg = Math.acos(clamp(1 - 2 * (x * x + y * y), -1, 1)) * 180 / Math.PI;
    const velocity = data.qvel;
    const vx = (1 - 2 * (y * y + z * z)) * velocity[0] + 2 * (x * y + w * z) * velocity[1] + 2 * (x * z - w * y) * velocity[2];
    const vy = 2 * (x * y - w * z) * velocity[0] + (1 - 2 * (x * x + z * z)) * velocity[1] + 2 * (y * z + w * x) * velocity[2];
    return { time: data.time, basePosition: Array.from(q.subarray(0, 3)), tiltDeg, velocityBody: [vx, vy], yawRate: velocity[5], contacts: data.ncon, peakTorqueNm: peakTorque,
      qpos: Array.from(q), qvel: Array.from(velocity), torques: Array.from(data.ctrl), command: [...command] };
  }
  function step() {
    if (data.time >= 60 || fallen) return sample();
    const [w, x, y, z] = data.qpos.subarray(3, 7);
    const observation = policy.observe({ angularVelocity: Array.from(data.qvel.subarray(3, 6)),
      gravity: [2 * (w * y - x * z), -2 * (y * z + w * x), -1 + 2 * (x * x + y * y)],
      command, positions: qadr.map((a) => data.qpos[a]), velocities: vadr.map((a) => data.qvel[a]), lastActions });
    const actions = policy.infer(observation), target = policy.targets(actions);
    lastActions = actions;
    for (let sub = 0; sub < config.decimation; sub++) {
      delay.push(target); if (delay.length > config.delayPhysicsSteps + 1) delay.shift();
      const delayed = delay[0];
      for (let i = 0; i < joints.length; i++) {
        const torque = config.stiffness[i] * (delayed[i] - data.qpos[qadr[i]]) - config.damping[i] * data.qvel[vadr[i]];
        data.ctrl[i] = clamp(torque, -config.effortLimits[i], config.effortLimits[i]);
        peakTorque = Math.max(peakTorque, Math.abs(data.ctrl[i]));
      }
      data.xfrc_applied.fill(0);
      for (const push of pushes) if (data.time >= push.time && data.time < push.time + push.duration) {
        data.xfrc_applied[root * 6 + push.axis] += push.force;
      }
      engine.mj_step(model, data);
    }
    const frame = sample();
    if (![...frame.qpos, ...frame.qvel].every(Number.isFinite)) throw new Error('The physics state became non-finite. Reset the experiment.');
    fallen = frame.basePosition[2] < .28 || frame.tiltDeg > 70;
    frames.push(frame);
    return frame;
  }
  function setCommand(values) {
    if (values.length !== 3 || !values.every(Number.isFinite) || Math.abs(values[0]) > .8 || Math.abs(values[1]) > .4 || Math.abs(values[2]) > 1) throw new Error('Command outside the experiment range.');
    command = [...values]; events.push({ type: 'command', time: data.time, value: [...values] });
  }
  function push(force = 70, axis = 1, duration = .15) {
    if (!Number.isFinite(force) || Math.abs(force) > 250 || ![0, 1].includes(axis) || !Number.isFinite(duration) || duration <= 0 || duration > 1) throw new Error('Push outside the experiment range.');
    const event = { type: 'push', time: data.time, force, axis, duration, body: manifest.rootBody, frame: 'world', impulseNs: force * duration };
    pushes.push(event); events.push(event);
  }
  function geometry() {
    const geoms = [];
    for (let i = 0; i < model.ngeom; i++) {
      if (model.geom_group[i] !== 2 && model.geom_type[i] !== engine.mjtGeom.mjGEOM_PLANE.value) continue;
      const type = model.geom_type[i], size = Array.from(model.geom_size.subarray(i * 3, i * 3 + 3));
      const g = { id: i, name: `source_geom_${i}`, rgba: Array.from(model.geom_rgba.subarray(i * 4, i * 4 + 4)), size };
      if (type === engine.mjtGeom.mjGEOM_MESH.value) {
        g.type = 'mesh'; const m = model.geom_dataid[i], v = model.mesh_vertadr[m] * 3, f = model.mesh_faceadr[m] * 3;
        g.vertices = Array.from(model.mesh_vert.subarray(v, v + 3 * model.mesh_vertnum[m]));
        g.faces = Array.from(model.mesh_face.subarray(f, f + 3 * model.mesh_facenum[m]));
      } else if (type === engine.mjtGeom.mjGEOM_PLANE.value) g.type = 'plane';
      else continue;
      geoms.push(g);
    }
    return geoms;
  }
  function poses() {
    // Convert MuJoCo's world geom matrices to renderer quaternions.
    const out = [];
    for (let i = 0; i < model.ngeom; i++) {
      const r = data.geom_xmat.subarray(i * 9, i * 9 + 9), t = r[0] + r[4] + r[8];
      let x, y, z, w;
      if (t > 0) { const s = 2 * Math.sqrt(1 + t); w = s / 4; x = (r[7] - r[5]) / s; y = (r[2] - r[6]) / s; z = (r[3] - r[1]) / s; }
      else if (r[0] > r[4] && r[0] > r[8]) { const s = 2 * Math.sqrt(1 + r[0] - r[4] - r[8]); w = (r[7] - r[5]) / s; x = s / 4; y = (r[1] + r[3]) / s; z = (r[2] + r[6]) / s; }
      else if (r[4] > r[8]) { const s = 2 * Math.sqrt(1 + r[4] - r[0] - r[8]); w = (r[2] - r[6]) / s; x = (r[1] + r[3]) / s; y = s / 4; z = (r[5] + r[7]) / s; }
      else { const s = 2 * Math.sqrt(1 + r[8] - r[0] - r[4]); w = (r[3] - r[1]) / s; x = (r[2] + r[6]) / s; y = (r[5] + r[7]) / s; z = s / 4; }
      out.push({ id: i, position: Array.from(data.geom_xpos.subarray(i * 3, i * 3 + 3)), quaternionXyzw: [x, y, z, w] });
    }
    return { geoms: out, robot: { basePosition: Array.from(data.qpos.subarray(0, 3)) } };
  }
  function record() {
    return { schemaVersion: 1, kind: 'interactive-locomotion-experiment', computedAt: new Date().toISOString(), engine: { name: 'MuJoCo', version: engine.mj_versionString() },
      robot: { id: manifest.id, source: manifest.source, revision: manifest.robotRevision, massKg, controlledBodyJoints: config.jointNames.length, configurationNote: manifest.configurationNote },
      policy: { id: config.repo, revision: config.revision, inputs: config.inputSize, actions: config.outputSize, config },
      conditions: { friction, timestep: config.timestep, policyHz: 50, actuatorDelayMs: config.delayPhysicsSteps * config.timestep * 1000, observationDelayMs: 0, noise: 'none' },
      events: structuredClone(events), frames: structuredClone(frames), outcome: { stoppedAfterFall: fallen, durationSeconds: data.time, fallRule: 'pelvis height < 0.28 m or tilt > 70 degrees', hardwareValidated: false }, assetManifest: manifest };
  }
  reset();
  return { config, manifest, massKg, reset, step, sample, setCommand, push, geometry, poses, record,
    trace: () => frames.slice(-500).map((f) => ({ time: f.time, vx: f.velocityBody[0] })),
    get fallen() { return fallen; }, dispose() { data.delete(); model.delete(); } };
}
