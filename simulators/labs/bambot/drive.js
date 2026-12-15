import * as THREE from "../../assets/vendor/three/three.module.min.js";
import { attachSimulatorCamera } from "../../assets/simulator-camera.js?v=3.0.0";
import { createStepRunner } from "../../assets/simulator-step-runner.js?v=3.0.0";
import { loadEngine } from "../../assets/engine-loader.js";

const find = (id) => document.getElementById(id);
const mount = find("viewport");
const status = find("status");
const start = find("run");
const reset = find("reset");
const speed = find("speed");
const buttons = Array.from(document.querySelectorAll("[data-movement]"));
const commands = {
  forward: [0.48, 0, 0],
  strafe: [0, 0.38, 0],
  pivot: [0, 0, 1.05],
  arc: [0.32, 0, 0.65],
};
const wheels = [
  { name: "left", axleAngle: -2 * Math.PI / 3 },
  { name: "right", axleAngle: 2 * Math.PI / 3 },
  { name: "back", axleAngle: 0 },
];
const timeStepCount = 480;
const stepsPerFrame = 4;
const linePositions = new Float32Array(3 * (timeStepCount + 1));
const rotation = new THREE.Matrix4();
let engine, model, data, renderer, scene, camera, visualParts, trail, trailLength;
let movement = "forward";
let playback, orbit;

function setupView() {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x0b2030);
  mount.append(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, 1, .05, 20);
  camera.up.set(0, 0, 1);
  orbit = attachSimulatorCamera(camera, renderer.domElement, {target:[0,0,.055],position:[1.45,-1.7,1.75],changed:()=>renderer.render(scene,camera)});
  mount.simulatorCamera=orbit;
  const grid = new THREE.GridHelper(8, 32, 0x497283, 0x254c62);
  grid.rotation.x = Math.PI / 2;
  const key = new THREE.DirectionalLight(0xffefda, 3.2);
  key.position.set(1.5, -2, 3);
  scene.add(grid, key, new THREE.HemisphereLight(0xd8f5ff, 0x697f97, 2.4));
  const line = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
  line.setDrawRange(0, 0);
  trail = new THREE.Line(line, new THREE.LineBasicMaterial({ color: 0x8ffff0 }));
  trail.frustumCulled = false;
  scene.add(trail);
  visualParts = Array.from({ length: model.ngeom }, (_, index) => {
    const type = model.geom_type[index];
    const [a, b, c] = model.geom_size.subarray(3 * index, 3 * index + 3);
    let geometry;
    if (type === engine.mjtGeom.mjGEOM_CYLINDER.value) {
      geometry = new THREE.CylinderGeometry(a, a, 2 * b, 32);
      geometry.rotateX(Math.PI / 2);
    } else if (type === engine.mjtGeom.mjGEOM_SPHERE.value) {
      geometry = new THREE.SphereGeometry(a, 20, 12);
    } else {
      geometry = new THREE.BoxGeometry(2 * a, 2 * b, 2 * c);
    }
    const color = new THREE.Color().fromArray(model.geom_rgba, 4 * index);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: .5, metalness: .25 }));
    scene.add(mesh);
    return mesh;
  });
  new ResizeObserver(() => {
    if (!mount.clientWidth || !mount.clientHeight) return;
    const aspect = mount.clientWidth / mount.clientHeight;
    camera.aspect = aspect;
    camera.fov = aspect < 1 ? 49 : 40;
    camera.updateProjectionMatrix();
    renderer.setSize(mount.clientWidth, mount.clientHeight, false);
    render();
  }).observe(mount);
}

function render() {
  if (!renderer) return;
  const positions = data.geom_xpos;
  const bases = data.geom_xmat;
  for (const [index, mesh] of visualParts.entries()) {
    const j = 9 * index;
    mesh.position.fromArray(positions, 3 * index);
    rotation.set(
      bases[j], bases[j + 1], bases[j + 2], 0,
      bases[j + 3], bases[j + 4], bases[j + 5], 0,
      bases[j + 6], bases[j + 7], bases[j + 8], 0,
      0, 0, 0, 1,
    );
    mesh.quaternion.setFromRotationMatrix(rotation);
  }
  const [x, y] = data.qpos;
  orbit?.follow([x * .45, y * .45, .055]);
  renderer.render(scene, camera);
}

function present() {
  const [x, y, yaw] = data.qpos;
  find("position").textContent = `X ${x.toFixed(2)} m · Y ${y.toFixed(2)} m`;
  find("heading").textContent = `${Math.round(yaw * 180 / Math.PI)}°`;
  find("wheels").textContent = Array.from(data.qvel.subarray(3), (value) => value.toFixed(1)).join(" / ") + " rad/s";
  find("wheels").title = "Left, right, rear";
  find("time").textContent = `${data.time.toFixed(2)} s`;
  if (trail && trailLength <= timeStepCount) {
    linePositions.set([x, y, .009], 3 * trailLength);
    trailLength += 1;
    trail.geometry.getAttribute("position").needsUpdate = true;
    trail.geometry.setDrawRange(0, trailLength);
  }
  render();
}

function initialState() {
  engine.mj_resetData(model, data);
  engine.mj_forward(model, data);
  trailLength = 0;
  present();
}

function applyCommand(vx, vy, angular) {
  const yaw = data.qpos[2];
  data.ctrl[0] = vx * Math.cos(yaw) - vy * Math.sin(yaw);
  data.ctrl[1] = vx * Math.sin(yaw) + vy * Math.cos(yaw);
  data.ctrl[2] = angular;
  for (const [index, wheel] of wheels.entries()) {
    const body = wheel.body * 3;
    const x = model.body_pos[body];
    const y = model.body_pos[body + 1];
    const tangentX = -Math.sin(wheel.axleAngle);
    const tangentY = Math.cos(wheel.axleAngle);
    data.ctrl[index + 3] = ((vx - angular * y) * tangentX + (vy + angular * x) * tangentY) / .075;
  }
}

function enableMovement(enabled) {
  start.disabled = !enabled;
  speed.disabled = !enabled;
  for (const button of buttons) button.disabled = !enabled;
}

for (const button of buttons) {
  button.addEventListener("click", () => {
    movement = button.dataset.movement;
    for (const other of buttons) other.setAttribute("aria-pressed", String(other === button));
  });
}
speed.addEventListener("input", () => { find("speed-label").textContent = `${speed.value}%`; });
reset.addEventListener("click", () => playback?.reset());
start.addEventListener("click", () => playback?.play());

try {
  const [runtime, response] = await Promise.all([loadEngine(), fetch(new URL("model.xml", import.meta.url))]);
  if (!response.ok) throw new Error("The drive model is unavailable.");
  engine = runtime;
  model = engine.MjModel.from_xml_string(await response.text());
  data = new engine.MjData(model);
  for (const wheel of wheels) {
    wheel.body = engine.mj_name2id(model, engine.mjtObj.mjOBJ_BODY.value, wheel.name);
  }
  try { setupView(); } catch {
    renderer = null;
    find("view-note").textContent = "WebGL is unavailable. You can still run the engine and inspect the measurements.";
  }
  playback = createStepRunner({ count:timeStepCount, batch:stepsPerFrame,
    initialise:initialState, present,
    advance() { applyCommand(...commands[movement].map(value=>value*Number(speed.value)/100)); engine.mj_step(model,data); },
    changed(state) { enableMovement(state!=='running'); status.textContent=`MuJoCo ${engine.mj_versionString()} · ${state}`; }
  });
  mount.simulatorController={ ...playback, get running(){return playback.running;}, get ready(){return Boolean(data);},
    getRecord:()=>({schemaVersion:1,mode:'Live MuJoCo dynamics',movement,commandPercent:Number(speed.value),time:data.time,qpos:Array.from(data.qpos),qvel:Array.from(data.qvel),engineVersion:engine.mj_versionString()}) };
  playback.reset();
  start.disabled = false;
  reset.disabled = false;
  status.textContent = `MuJoCo ${engine.mj_versionString()} · live in browser`;
} catch (error) {
  status.textContent = `Drive unavailable. ${error.message}`;
}
