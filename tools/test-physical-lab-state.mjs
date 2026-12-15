import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
import {createSourceTaskWorld,classifySourceFloorContacts} from '../simulators/assets/physical-source-task-world.js';
import {loadEngine} from '../simulators/assets/engine-loader.js';
import {readNativeContacts} from '../simulators/assets/physical-task-tools.js';

const rootURL = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, rootURL), 'utf8');
const catalogue = JSON.parse(read('simulators/assets/physical-models/index.json'));
const availability = JSON.parse(read('simulators/assets/physical-models/task-availability.json'));
const fixture = availability.fixtures.find(f => f.engine === 'mujoco' && f.modelId === 'unitree_h2' && f.task === 'pickup');

test('native Luna/Elf torso floor contacts are detected even with an upright elevated base; feet alone are allowed', async () => {
  const e=await loadEngine();
  for(const [modelId,central]of [['limx_luna','waist_pitch_link'],['bxi_elf2','waist_y_link']]){
    const manifest=JSON.parse(read(`simulators/assets/physical-models/${modelId}/manifest.json`));
    assert.ok(manifest.links.some(link=>link.name===central&&link.collisions.length),'The explicit central name has source collision geometry.');
    // This primitive collision fixture exercises classification, not a robot task.
    const m=e.MjModel.from_xml_string(`<mujoco><worldbody><geom type="plane" size="2 2 .1"/><body name="base_link" pos="0 0 .4"><freejoint/><inertial pos="0 0 0" mass="1" diaginertia=".01 .01 .01"/><body name="${central}" pos="0 0 -.36"><geom type="box" size=".05 .05 .05" mass=".1"/></body><body name="test_foot" pos=".3 0 -.36"><geom type="box" size=".05 .05 .05" mass=".1"/></body></body></worldbody></mujoco>`),d=new e.MjData(m);
    try{
      e.mj_forward(m,d);const names=Array.from({length:m.nbody},(_,id)=>e.mj_id2name(m,e.mjtObj.mjOBJ_BODY.value,id)),root=names.indexOf('base_link'),torso=names.indexOf(central),contacts=readNativeContacts(m,d),before=Array.from(d.qpos);
      assert.ok(d.qpos[2]>.15&&d.qpos[3]===1,'Root-height/tilt checks alone would not report this contact.');
      assert.ok(contacts.some(c=>(c.a===0&&c.b===torso)||(c.b===0&&c.a===torso)),'MuJoCo reports actual torso/floor contact.');
      const result=classifySourceFloorContacts(modelId,root,names,contacts);
      assert.equal(result.bodyOnFloor,true);assert.ok(result.floorContactBodies.includes(central));assert.ok(result.floorContactBodies.includes('test_foot'));
      const feet=contacts.filter(c=>c.a!==torso&&c.b!==torso);
      assert.ok(feet.length>0);assert.equal(classifySourceFloorContacts(modelId,root,names,feet).bodyOnFloor,false);
      assert.equal(classifySourceFloorContacts(modelId,root,names,contacts.map(({a,b})=>({a:b,b:a}))).bodyOnFloor,true);
      assert.deepEqual(Array.from(d.qpos),before,'Contact inspection never changes the physical pose.');
    }finally{d.delete();m.delete();}
  }
});

async function laboratoryDOM() {
  const dom = new JSDOM(read('tools/simulators/physical.html'), {
    url: 'https://laboratory.test/simulators/?physical_model=unitree_h2&physical_task=pickup',
  });
  const {window} = dom, {document} = window, workers = [];
  window.HTMLCanvasElement.prototype.getContext = () => null;
  class Worker {
    constructor() { this.messages = []; workers.push(this); }
    postMessage(message) { this.messages.push(structuredClone(message)); }
    terminate() { this.terminated = true; }
    emit(type, payload = {}) {
      this.onmessage({data: {type, session: this.messages[0].session, ...payload}});
    }
  }
  // Run the production DOM/event code; only WebGL rendering and the Worker transport
  // are replaced. No laboratory state transition or configuration logic is copied.
  const source = read('simulators/assets/physical-lab.js')
    .replace(/^import .*physical-viewport\.js(?:\?[^']*)?';\n/m, '')
    .replace('export function initPhysicalLab', 'function initPhysicalLab')
    .replaceAll('import.meta.url', JSON.stringify('https://laboratory.test/simulators/assets/physical-lab.js'));
  const context = vm.createContext({
    window, document, location: window.location, Worker, URL, URLSearchParams, Blob,
    devicePixelRatio: 1, setTimeout, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    createPhysicalViewport: () => ({setup() {}, update() {}, dispose() {}}),
    fetch: async url => new Response(JSON.stringify(new URL(url).pathname.endsWith('/index.json') ? catalogue : availability)),
  });
  vm.runInContext(source, context, {filename: 'physical-lab.js'});
  const root = document.querySelector('[data-physical-lab]'), lab = root.physicalLab;
  await lab.ready;
  const q = key => root.querySelector(`[data-phy-${key}]`);
  return {
    lab, workers, q,
    edit(key, value) {
      const input = root.querySelector(`[data-phy-input="${key}"]`);
      input.value = String(value);
      input.dispatchEvent(new window.Event('input', {bubbles: true}));
    },
    ready(worker = workers.at(-1)) {
      const configuration = structuredClone(worker.messages[0].configuration);
      worker.emit('ready', {
        taskReady: true, probeReady: true, fixture: structuredClone(fixture), duration: 20,
        geometry: [], metadata: {configuration, modelConfiguration: 'Complete source physical model.', integrationTimestep: .001},
        frame: {time: 0, robot: {basePosition: [0, 0, 1], massKg: 70}, object: {travelM: 0, liftM: 0}, contacts: 0},
      });
      return worker;
    },
    dispose() { lab.dispose(); window.close(); },
  };
}

test('editing parameters during loading preserves the executed configuration and cancels autoplay until applied', async () => {
  const ui = await laboratoryDOM();
  try {
    ui.ready();
    assert.match(ui.q('method').textContent, /Complete source physical model\./);
    assert.doesNotMatch(ui.q('method').textContent, /\[object Object\]/, 'Structured experiment settings are not printed as a model description.');
    ui.q('run').click();
    const loading = ui.workers.at(-1), executed = structuredClone(loading.messages[0].configuration);
    assert.equal(ui.lab.state, 'loading');
    assert.equal(executed.settings.mass, .6);
    ui.edit('mass', 1.7); ui.edit('friction', .4); ui.edit('gripForce', 120);
    ui.ready(loading);
    assert.deepEqual(structuredClone(ui.lab.getRecord().configuration), executed, 'The export describes the world sent to the Worker.');
    assert.deepEqual(structuredClone(ui.lab.getRecord().metadata.configuration), executed);
    assert.equal(loading.messages.some(m => m.type === 'run'), false, 'A pending edit cancels the queued task.');
    assert.equal(ui.q('run').disabled, true);
    assert.equal(ui.q('apply').hidden, false);

    ui.q('apply').click();
    const applied = ui.workers.at(-1);
    assert.equal(loading.terminated, true);
    for (const [key, value] of Object.entries({mass: 1.7, friction: .4, gripForce: 120})) {
      assert.equal(applied.messages[0].configuration.settings[key], value);
    }
    ui.ready(applied);
    assert.equal(ui.q('run').disabled, false);
    assert.equal(ui.lab.getRecord().configuration.settings.mass, 1.7);
    ui.q('run').click();
    const running = ui.ready();
    assert.equal(running.messages.filter(m => m.type === 'run' && m.kind === 'task').length, 1, 'Unedited task startup still autoplays.');
    running.emit('running', {kind: 'task', duration: 20});
    loading.emit('error', {message: 'Late failure from the discarded world'});
    assert.equal(ui.lab.state, 'running', 'Messages from an old generation cannot replace the active world.');
    ui.edit('mass', 2.4);
    assert.equal(running.messages.at(-1).type, 'pause', 'Editing a running world requests a physical pause.');
    running.emit('paused');
    const runsBefore = running.messages.filter(m => m.type === 'run').length;
    assert.equal(ui.q('pause').disabled, true, 'An edited world cannot resume with the previous conditions.');
    ui.q('pause').click();
    assert.equal(running.messages.filter(m => m.type === 'run').length, runsBefore);
    assert.equal(ui.lab.getRecord().configuration.settings.mass, 1.7, 'The paused export retains the actual old mass.');
  } finally { ui.dispose(); }
});

function workerVM({time = 3, robotTravel = .6, fallAtS = null} = {}) {
  const messages = [];
  let steps = 0;
  const raw = () => ({
    time, engine: {id: 'mujoco'},
    robot: {basePosition: [robotTravel, 0, 1], baseQuaternion: [0, 0, 0, 1]},
    object: {position: [1.1, 0, .4], quaternionXyzw: [0, 0, 0, 1]},
    joints: [{name: 'test_motor', torque: 1}], contacts: 1, handContacts: 0,
    graspEngaged: true, forceN: 1, summary: {fallAtS},
  });
  const world = {
    timestep: .01, metadata: {durationSeconds: 3}, snapshot: raw,
    step() { steps++; time += .01; return raw(); },
    probeStep() { steps++; time += .01; return raw(); },
  };
  const context = vm.createContext({
    self: {location: {href: 'https://laboratory.test/simulators/assets/physical-worker.js'}, postMessage: message => messages.push(structuredClone(message))},
    URL, performance: {now: () => 0}, clearTimeout() {}, setTimeout: () => 1,
    testWorld: world,
  });
  // Synthetic measured states isolate the production message handler and outcome
  // criteria. These are state-machine tests, not evidence of physical task success.
  vm.runInContext(read('simulators/assets/physical-worker.js'), context, {filename: 'physical-worker.js'});
  vm.runInContext(`
    world = testWorld;
    session = 1;
    configuration = {engine: 'mujoco', modelId: 'unitree_h2', task: 'transport', settings: {kp: 60, kd: 3}};
    fixture = {settings: {duration: 3}};
    duration = 3;
    initial = {robot: [0, 0, 1], object: [0, 0, .4]};
    limits = new Map([['test_motor', 10]]);
    summary = {maximumLiftM: 0, maximumObjectTravelM: 0, maximumRobotTravelM: 0,
      maximumApproachTravelM: 0, maximumHoldOver30cmS: 0, holdStartedAtS: null,
      maximumTorqueNm: 0, maximumBaseTiltDeg: 0, handContactObserved: false,
      couplingObserved: false, fallAtS: null, torqueLimitViolations: []};
  `, context);
  return {
    messages,
    get steps() { return steps; },
    get time() { return time; },
    send: (type, kind = 'task') => context.self.onmessage({data: {type, kind, session: 1}}),
  };
}

test('transport requires the physical robot to move as well as the upright connected suitcase', async () => {
  for (const [robotTravel, expected] of [[0, false], [.5, false], [.6, true]]) {
    const worker = workerVM({robotTravel});
    await worker.send('run');
    const result = worker.messages.find(m => m.type === 'complete')?.outcome;
    assert.ok(result, 'The reviewed duration produces a task outcome.');
    assert.equal(result.maximumObjectTravelM, 1.1);
    assert.equal(result.passed, expected, `Robot displacement ${robotTravel} m`);
    assert.equal(result.criteria.motorEffortWithinSourceCaps, true);
  }
});

test('manual steps stop at the reviewed duration and deliver the same terminal outcome as Run', async () => {
  for (const kind of ['probe', 'task']) {
    const worker = workerVM({time: 2.99});
    await worker.send('step', kind);
    assert.ok(Math.abs(worker.time - 3) < 1e-8);
    assert.equal(worker.steps, 1, 'A 50 ms request cannot integrate past the scheduled end.');
    const result = worker.messages.find(m => m.type === 'complete');
    assert.ok(result, 'Step emits completion instead of leaving the experiment paused.');
    assert.equal(result.outcome.stopReason, 'duration-reached');
    assert.equal(result.outcome.kind, kind === 'probe' ? 'dynamics-probe' : 'task');
    assert.equal(worker.messages.some(m => m.type === 'paused'), false);
    assert.equal(worker.messages.find(m => m.type === 'frame').final, true);
    await worker.send('step', kind);
    assert.equal(worker.steps, 1, 'A repeated terminal step does not advance physics.');
  }
});

test('manual task steps respect the fall cutoff and return a failed outcome', async () => {
  const worker = workerVM({time: .14, fallAtS: 0});
  await worker.send('step');
  const result = worker.messages.find(m => m.type === 'complete');
  assert.ok(result, 'The fall cutoff closes a manually stepped experiment.');
  assert.equal(worker.steps, 1);
  assert.equal(result.outcome.stopReason, 'robot-fell');
  assert.equal(result.outcome.passed, false);
  assert.ok(worker.time <= .15 + 1e-8);
});

test('source-model MuJoCo probe uses the selected gains and actual initial angles without a task connector', async () => {
  const fetchAsset = async url => {
    const u = new URL(url, 'https://laboratory.test');
    return new Response(readFileSync(u.protocol === 'file:' ? u : new URL(u.pathname.slice(1), rootURL)));
  };
  const results = [];
  for (const gains of [{kp: 0, kd: 0}, {kp: 120, kd: 12}]) {
    const world = await createSourceTaskWorld({modelId: 'unitree_h2', mode: 'transport', fetchAsset});
    try {
      let frame, maximumTorque = 0;
      for (let i = 0; i < 100; i++) {
        frame = world.probeStep(i === 0 ? {kp: gains.kp, kd: 0} : gains);
        const torque = Math.max(...Array.from(world.data.ctrl, Math.abs));
        if (i === 0) assert.ok(torque < 1e-9, 'The PD reference is the actual initial pose, not pre-initialisation joint zeros.');
        maximumTorque = Math.max(maximumTorque, torque);
        for (const joint of world.controller.joints) assert.ok(world.data.ctrl[joint.actuator] >= joint.force[0] && world.data.ctrl[joint.actuator] <= joint.force[1]);
      }
      assert.equal(world.model.tendon_stiffness[0], 0, 'The task connector does not load the dynamics probe.');
      assert.equal(world.model.tendon_damping[0], 0);
      assert.equal(frame.graspEngaged, false);
      assert.ok(world.data.qfrc_applied.every(v => v === 0));
      assert.ok(world.data.xfrc_applied.every(v => v === 0));
      results.push({maximumTorque, position: frame.robot.basePosition});
    } finally { world.dispose(); }
  }
  assert.equal(results[0].maximumTorque, 0, 'Zero stiffness and damping produce zero motor command.');
  assert.ok(results[1].maximumTorque > .01, 'Nonzero gains change the physical motor commands.');
  assert.ok(Math.hypot(...results[0].position.map((v, i) => v - results[1].position[i])) > 1e-6, 'The gain settings change the integrated motion.');
});
