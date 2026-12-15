import { attachSimulatorCamera } from "./simulator-camera.js?v=3.0.0";
import * as THREE from "./vendor/three/three.module.min.js";
import { createCalvinIllustration } from "./calvin-illustration.js";
import { drawCalvinTelemetry } from "./calvin-telemetry.js";
import { loadEngine } from "./engine-loader.js";

const find = (id) => document.getElementById(`humanoid-${id}`);
const force = find("force");
const direction = find("direction");
const duration = find("duration");
const pulses = find("pulses");
const hold = find("hold");
const run = find("run");
const compare = find("compare");
const pause = find("pause");
const play = find("play");
const reset = find("reset");
const replay = find("replay");
const download = find("export");
const watch = find("watch");
const metric = find("metric");
const chart = find("chart");
const mount = find("view");
const presetButtons = Array.from(document.querySelectorAll("[data-calvin-preset]"));
const directions = { left: [0, 1, 0], right: [0, -1, 0], forward: [1, 0, 0], backward: [-1, 0, 0] };
const presets = {
  none: { forceN: 0, direction: "left", durationMs: 80, pulses: 1 },
  side: { forceN: 180, direction: "left", durationMs: 80, pulses: 1 },
  double: { forceN: 180, direction: "left", durationMs: 80, pulses: 2 },
};
const drivers = { idle: "Zero motor input", held: "Hold joint angles" };
const focus = new THREE.Vector3();
const pushAxis = new THREE.Vector3();
const experimentSeconds = 2;
let renderer, camera, scene, illustration, arrow, engine, model, data, comparisonData, torso, targets, timestep;
let recordings = [];
let phase = "idle";
let animation;
let playhead = 0, orbit, playbackSpeed=1, frameBudget=0;

function createView() {
  scene = new THREE.Scene();
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x0e1013);
  mount.append(renderer.domElement);
  camera = new THREE.PerspectiveCamera(33, 1, .05, 40);
  camera.up.set(0, 0, 1);
  orbit=attachSimulatorCamera(camera,renderer.domElement,{target:[0,0,.78],position:[3.75,-1.05,1.68],changed:()=>renderer.render(scene,camera)});
  mount.simulatorCamera=orbit;
  const grid = new THREE.GridHelper(10, 40, 0x5b5750, 0x323135);
  grid.rotation.x = Math.PI / 2;
  scene.add(grid, new THREE.HemisphereLight(0xf7ede1, 0x56514e, 2.1));
  const light = new THREE.DirectionalLight(0xffecce, 2.75);
  light.position.set(1, -2, 4);
  scene.add(light);
  arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), .5, 0xebbd7c);
  arrow.visible = false;
  scene.add(arrow);
  new ResizeObserver(() => {
    if (!mount.clientWidth || !mount.clientHeight) return;
    const aspect = mount.clientWidth / mount.clientHeight;
    camera.aspect = aspect;
    camera.fov = aspect < 1 ? 47 : 33;
    camera.updateProjectionMatrix();
    renderer.setSize(mount.clientWidth, mount.clientHeight, false);
    render();
  }).observe(mount);
}

function render() {
  if (!renderer) return;
  if (illustration) illustration.center(focus);
  const deadZone = Math.min(.38, camera.aspect * .16);
  const followX = focus.x - THREE.MathUtils.clamp(focus.x, -deadZone, deadZone);
  const followY = focus.y - THREE.MathUtils.clamp(focus.y, -deadZone, deadZone);
  orbit.follow([followX, followY, .78]);
  renderer.render(scene, camera);
}

const preview = (async () => {
  try {
    const response = await fetch(new URL("humanoid-initial-pose.json", import.meta.url));
    if (!response.ok) throw new Error("The initial pose could not be loaded.");
    const initial = await response.json();
    createView();
    illustration = createCalvinIllustration(initial);
    scene.add(illustration.model);
    illustration.follow(initial.positions, initial.orientations);
    render();
  } catch {
    mount.textContent = "The 3D preview is unavailable. You can still run the experiment and inspect its results below.";
  }
})();

async function initialize() {
  const [loaded, response] = await Promise.all([loadEngine(), fetch(new URL("humanoid.xml", import.meta.url)), preview]);
  if (!response.ok) throw new Error("The model could not be loaded.");
  const nextModel = loaded.MjModel.from_xml_string(await response.text());
  const nextData = new loaded.MjData(nextModel);
  engine = loaded;
  model = nextModel;
  data = nextData;
  timestep = model.opt.timestep;
  torso = engine.mj_name2id(model, engine.mjtObj.mjOBJ_BODY.value, "torso");
  targets = Array.from({ length: model.nu }, (_, index) => {
    const joint = model.actuator_trnid[2 * index];
    const position = model.jnt_qposadr[joint];
    return { position, velocity: model.jnt_dofadr[joint], initial: model.qpos0[position] };
  });
}

function currentInputs() {
  return { forceN: Number(force.value), direction: direction.value, durationMs: Number(duration.value), pulses: Number(pulses.value) };
}

function showInputs() {
  const inputs = currentInputs();
  find("force-value").textContent = `${inputs.forceN} N`;
  find("duration-value").textContent = `${inputs.durationMs} ms`;
  for (const button of presetButtons) {
    const preset = presets[button.dataset.calvinPreset];
    button.setAttribute("aria-pressed", String(Object.keys(preset).every((key) => preset[key] === inputs[key])));
  }
}

function setControls() {
  const running = phase === "running" || phase === "paused";
  const busy = running || phase === "loading";
  const review = !busy && recordings[0]?.summary;
  for (const control of [force, direction, duration, pulses, hold, run, compare, ...presetButtons]) control.disabled = busy;
  pause.disabled = !running;
  pause.textContent = phase === "paused" ? "Resume" : "Pause";
  reset.disabled = !data || phase === "loading";
  replay.disabled = !review;
  play.disabled = !review;
  play.textContent = phase === "replaying" ? "Pause trace" : "Play trace";
  download.disabled = !review;
  watch.disabled = busy || recordings.length < 2;
}

function forceAt(run, index) {
  return run.windows.some(([start, end]) => index >= start && index < end) ? run.inputs.forceN : 0;
}

function capture(run) {
  const { simulation, index, origin, appliedImpulse } = run;
  const position = Array.from(simulation.xpos.subarray(3 * torso, 3 * torso + 3));
  const upright = THREE.MathUtils.clamp(simulation.xmat[9 * torso + 8], -1, 1);
  run.samples.push({
    time: Number(simulation.time.toFixed(5)), height: position[2], tilt: Math.acos(upright) * 180 / Math.PI,
    contacts: simulation.ncon, force: forceAt(run, index), impulse: appliedImpulse,
    travel: Math.hypot(position[0] - origin[0], position[1] - origin[1]),
  });
  run.poses.push({ position, geoms: new Float32Array(simulation.geom_xpos), poses: new Float32Array(simulation.geom_xmat) });
}

function createRecording(simulation, inputs, driver) {
  engine.mj_resetData(model, simulation);
  engine.mj_forward(model, simulation);
  const startTimes = inputs.pulses === 2 ? [.15, .75] : [.15];
  const width = Math.round(inputs.durationMs / 1000 / timestep);
  const windows = startTimes.map((time) => {
    const start = Math.round(time / timestep);
    return [start, start + width];
  });
  const recording = {
    simulation, windows, index: 0, appliedImpulse: 0, label: drivers[driver],
    origin: Array.from(simulation.xpos.subarray(3 * torso, 3 * torso + 2)),
    inputs: { ...inputs, driver, worldDirection: directions[inputs.direction], pushStartSeconds: startTimes },
    samples: [], poses: [],
  };
  capture(recording);
  return recording;
}

function advance(recording) {
  const { simulation, inputs } = recording;
  const impulseForce = forceAt(recording, recording.index);
  const [axisX, axisY] = inputs.worldDirection;
  simulation.xfrc_applied[6 * torso] = axisX * impulseForce;
  simulation.xfrc_applied[6 * torso + 1] = axisY * impulseForce;
  if (inputs.driver === "held") {
    const { ctrl, qpos, qvel } = simulation;
    for (const [index, target] of targets.entries()) {
      const control = (target.initial - qpos[target.position]) * 1.8 - qvel[target.velocity] * .12;
      ctrl[index] = THREE.MathUtils.clamp(control, -1, 1);
    }
  }
  engine.mj_step(model, simulation);
  engine.mj_forward(model, simulation);
  recording.appliedImpulse += impulseForce * timestep;
  recording.index += 1;
  capture(recording);
}

function activeRecording() {
  return recordings.find((recording) => recording.inputs.driver === watch.value) ?? recordings[0];
}

function updateChart() {
  drawCalvinTelemetry(chart, recordings, activeRecording()?.samples[playhead]?.time, metric.value);
}

function present(index) {
  const recording = activeRecording();
  const sample = recording?.samples[index];
  if (!sample) return;
  const pose = recording.poses[index];
  const time = `${sample.time.toFixed(2)} s`;
  replay.value = index;
  find("replay-time").textContent = time;
  replay.setAttribute("aria-valuetext", time);
  find("time").textContent = time;
  find("height").textContent = `${sample.height.toFixed(2)} m`;
  find("tilt").textContent = `${Math.round(sample.tilt)}°`;
  find("contacts").textContent = sample.contacts;
  find("travel").textContent = `${sample.travel.toFixed(2)} m`;
  find("impulse").textContent = `${sample.impulse.toFixed(1)} N·s`;
  find("vector").textContent = sample.force ? `${sample.force} N · ${recording.inputs.direction}` : "Z up";
  if (arrow) {
    arrow.visible = sample.force > 0;
    if (arrow.visible) {
      pushAxis.fromArray(recording.inputs.worldDirection);
      arrow.position.fromArray(pose.position).addScaledVector(pushAxis, -.20);
      arrow.setDirection(pushAxis);
      arrow.setLength(.28 + sample.force / 900, .12, .095);
    }
  }
  illustration?.follow(pose.geoms, pose.poses);
  render();
  updateChart();
}

function showRecordings(driver) {
  watch.replaceChildren(...recordings.map((item) => new Option(item.label, item.inputs.driver)));
  watch.value = driver;
  const legend = find("legend");
  legend.replaceChildren(...recordings.map(({ label }) => {
    const item = document.createElement("li");
    item.textContent = label;
    return item;
  }));
  legend.hidden = false;
  find("summary").hidden = true;
}

function finish() {
  const rows = recordings.map((recording) => {
    const { samples } = recording;
    const last = samples.at(-1);
    const summary = {
      peakTilt: Math.max(...samples.map(({ tilt }) => tilt)),
      lowestHeight: Math.min(...samples.map(({ height }) => height)),
      finalHeight: last.height, finalTravel: last.travel, impulse: last.impulse,
    };
    recording.summary = summary;
    const row = document.createElement("tr");
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = recording.label;
    row.append(heading);
    for (const value of [`${Math.round(summary.peakTilt)}°`, `${summary.lowestHeight.toFixed(2)} m`,
      `${summary.finalHeight.toFixed(2)} m`, `${summary.finalTravel.toFixed(2)} m`]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    return row;
  });
  find("results").replaceChildren(...rows);
  find("summary").hidden = false;
  find("state").textContent = recordings.length === 2 ? "Comparison complete" : "Run complete";
  phase = "idle";
  setControls();
}

function runFrame() {
  try {
    const end = Number(replay.max);
    frameBudget+=3*playbackSpeed;const batch=Math.floor(frameBudget);frameBudget-=batch;
    for (let count = 0; count < batch && playhead < end; count += 1) {
      for (const recording of recordings) advance(recording);
      playhead += 1;
    }
    present(playhead);
    if (playhead < end) animation = requestAnimationFrame(runFrame);
    else finish();
  } catch (error) {
    showFailure(error);
  }
}

function stopAnimation() {
  cancelAnimationFrame(animation);
  phase = "idle";
}

function showFailure(error) {
  stopAnimation();
  find("status").textContent = "Humanoid run unavailable";
  find("state").textContent = error.message || "The experiment could not be completed.";
  setControls();
}

async function start(paired) {
  stopAnimation();
  phase = "loading";
  setControls();
  if (matchMedia("(max-width: 760px)").matches) {
    mount.focus({ preventScroll: true });
    mount.scrollIntoView({ block: "start" });
  }
  try {
    if (!data) {
      find("status").textContent = "Loading humanoid and engine";
      find("state").textContent = "Loading the experiment";
      await initialize();
    }
    find("status").textContent = `MuJoCo ${engine.mj_versionString()} · live in browser`;
    const inputs = currentInputs();
    const driver = hold.checked ? "held" : "idle";
    if (paired) {
      comparisonData ??= new engine.MjData(model);
      recordings = [createRecording(data, inputs, "idle"), createRecording(comparisonData, inputs, "held")];
    } else recordings = [createRecording(data, inputs, driver)];
    showRecordings(driver);
    replay.max = Math.round(experimentSeconds / timestep);
    playhead = 0;
    present(playhead);
    phase = "running";
    find("state").textContent = paired ? "Comparing motor inputs" : "Running the experiment";
    setControls();
    animation = requestAnimationFrame(runFrame);
  } catch (error) {
    showFailure(error);
  }
}

for (const control of [force, direction, duration, pulses]) {
  control.addEventListener("input", showInputs);
}
for (const button of presetButtons) button.addEventListener("click", () => {
  const selected = presets[button.dataset.calvinPreset];
  force.value = selected.forceN;
  duration.value = selected.durationMs;
  direction.value = selected.direction;
  pulses.value = selected.pulses;
  showInputs();
});
run.addEventListener("click", () => start(false));
compare.addEventListener("click", () => start(true));

pause.addEventListener("click", () => {
  if (phase === "running") {
    cancelAnimationFrame(animation);
    phase = "paused";
    find("state").textContent = "Experiment paused";
  } else {
    phase = "running";
    find("state").textContent = "Experiment resumed";
    animation = requestAnimationFrame(runFrame);
  }
  setControls();
});

reset.addEventListener("click", () => {
  stopAnimation();
  const viewed = activeRecording();
  if (viewed && !viewed.summary) {
    viewed.samples.length = 1;
    viewed.poses.length = 1;
    recordings = [viewed];
    showRecordings(viewed.inputs.driver);
    find("legend").hidden = true;
  }
  playhead = 0;
  present(playhead);
  find("state").textContent = "Initial pose";
  setControls();
});

replay.addEventListener("input", () => {
  stopAnimation();
  playhead = Number(replay.value);
  present(playhead);
  find("state").textContent = "Inspecting the trace";
  setControls();
});
watch.addEventListener("change", () => present(playhead));
metric.addEventListener("change", updateChart);
new ResizeObserver(updateChart).observe(chart);

play.addEventListener("click", () => {
  if (phase === "replaying") {
    stopAnimation();
    find("state").textContent = "Trace paused";
    setControls();
    return;
  }
  const end = Number(replay.max);
  if (playhead >= end) playhead = 0;
  const start = playhead;
  phase = "replaying";
  find("state").textContent = "Playing the trace";
  setControls();
  let firstFrame;
  const replayFrame = (now) => {
    firstFrame ??= now;
    playhead = Math.min(end, start + Math.floor((now - firstFrame) * playbackSpeed / (1000 * timestep)));
    present(playhead);
    if (playhead < end) animation = requestAnimationFrame(replayFrame);
    else {
      phase = "idle";
      find("state").textContent = "Trace complete";
      setControls();
    }
  };
  animation = requestAnimationFrame(replayFrame);
});

download.addEventListener("click", () => {
  const payload = {
    experiment: "calvin-torso-push", schemaVersion: 1,
    engine: { name: "MuJoCo", version: engine.mj_versionString(), timestep },
    model: "MuJoCo example humanoid with a Calvin-40 illustration", experimentSeconds,
    recordings: recordings.map(({ inputs, samples, summary }) => ({ inputs, samples, summary })),
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "calvin-torso-push.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
showInputs();

mount.simulatorController={get ready(){return phase!=='loading';},get running(){return ['running','replaying'].includes(phase);},play(){if(phase==='paused')pause.click();else if(recordings.length&&playhead<Number(replay.max))play.click();else run.click();},pause(){if(phase==='running')pause.click();else if(phase==='replaying')play.click();},step(){if(!recordings.length)return;cancelAnimationFrame(animation);if(phase==='running'||phase==='paused'){for(const recording of recordings)if(!recording.summary)advance(recording);playhead=Math.min(Number(replay.max),playhead+1);phase='paused';}else{playhead=Math.min(Number(replay.max),playhead+1);phase='idle';}present(playhead);setControls();},reset(){reset.click();},setSpeed(value){const replaying=phase==='replaying';if(replaying)play.click();playbackSpeed=value;if(replaying)play.click();}};
