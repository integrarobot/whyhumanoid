import * as THREE from "../../assets/vendor/three/three.module.min.js";
import { attachSimulatorCamera } from "../../assets/simulator-camera.js?v=3.0.0";
import { createStepRunner } from "../../assets/simulator-step-runner.js?v=3.0.0";
import { loadEngine } from "../../assets/engine-loader.js";

const find = (id) => document.getElementById(id);
const mount = find("viewport");
const status = find("status");
const start = find("run");
const reset = find("reset");
const chart = find("chart");
const chartContext = chart.getContext("2d");
const presets = [...document.querySelectorAll("[data-yaw]")];
const stepCount = 1200;
const stepsPerFrame = 20;
const toDegrees = 180 / Math.PI;
const basis = new THREE.Matrix4();
let command = 10;
let engine, model, data, jointAddress, actuator, view;
let trajectory = [];
let playback;

async function loadFiles() {
  const manifestResponse = await fetch(new URL("model-files.json", import.meta.url));
  if (!manifestResponse.ok) throw new Error("Missing model file manifest.");
  const manifest = await manifestResponse.json();
  const source = new URL("model/", import.meta.url);
  const files = manifest.files.filter(({ path }) => path !== "LICENSE");
  let completed = 0;
  for (let offset = 0; offset < files.length; offset += 5) {
    await Promise.all(files.slice(offset, offset + 5).map(async (file) => {
      const response = await fetch(new URL(file.path, source));
      if (!response.ok) throw new Error(`Could not load ${file.path}.`);
      const bytes = await response.arrayBuffer();
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      const hash = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
      if (bytes.byteLength !== file.bytes || hash !== file.sha256) {
        throw new Error(`Model file did not match its manifest. ${file.path}`);
      }
      const filename = `/reachy/${file.path}`;
      engine.FS.mkdirTree(filename.slice(0, filename.lastIndexOf("/")));
      engine.FS.writeFile(filename, new Uint8Array(bytes));
      completed += 1;
      status.textContent = `Model files verified · ${completed}/${files.length}`;
    }));
  }
}

function createGeometry(index, meshCache) {
  const shape = model.geom_type[index];
  const kinds = engine.mjtGeom;
  const [radius, halfLength, depth] = model.geom_size.subarray(3 * index, 3 * index + 3);
  if (shape === kinds.mjGEOM_MESH.value) {
    const mesh = model.geom_dataid[index];
    if (meshCache.has(mesh)) return meshCache.get(mesh);
    const firstVert = model.mesh_vertadr[mesh] * 3;
    const firstFace = model.mesh_faceadr[mesh] * 3;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(
      new Float32Array(model.mesh_vert.subarray(firstVert, firstVert + 3 * model.mesh_vertnum[mesh])), 3,
    ));
    geometry.setIndex(new THREE.BufferAttribute(
      new Uint32Array(model.mesh_face.subarray(firstFace, firstFace + 3 * model.mesh_facenum[mesh])), 1,
    ));
    geometry.computeVertexNormals();
    meshCache.set(mesh, geometry);
    return geometry;
  }
  if (shape === kinds.mjGEOM_BOX.value) return new THREE.BoxGeometry(2 * radius, 2 * halfLength, 2 * depth);
  if (shape === kinds.mjGEOM_SPHERE.value) return new THREE.SphereGeometry(radius, 16, 10);
  if (shape === kinds.mjGEOM_ELLIPSOID.value) return new THREE.SphereGeometry(1, 16, 10).scale(radius, halfLength, depth);
  if (shape === kinds.mjGEOM_CYLINDER.value) return new THREE.CylinderGeometry(radius, radius, 2 * halfLength, 20).rotateX(Math.PI / 2);
  if (shape === kinds.mjGEOM_CAPSULE.value) return new THREE.CapsuleGeometry(radius, 2 * halfLength, 8, 12).rotateX(Math.PI / 2);
  return null;
}

function buildView() {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x0b2030);
  mount.append(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(42, 1, .05, 12);
  camera.up.set(0, 0, 1);
  camera.position.set(1.95, -2.05, 1.48);
  camera.lookAt(0, 0, .72);
  const scene = new THREE.Scene();
  const grid = new THREE.GridHelper(6, 24, 0x4e7389, 0x254557);
  grid.rotation.x = Math.PI / 2;
  const light = new THREE.DirectionalLight(0xffedda, 2.7);
  light.position.set(2, -2, 4);
  scene.add(grid, light, new THREE.HemisphereLight(0xd8f4ff, 0x594a44, 2));
  const parts = [];
  const meshCache = new Map();
  for (let index = 0; index < model.ngeom; index += 1) {
    if (model.geom_group[index] !== 2) continue;
    const geometry = createGeometry(index, meshCache);
    if (!geometry) continue;
    const [r, g, b, opacity] = model.geom_rgba.subarray(4 * index, 4 * index + 4);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color: new THREE.Color(r, g, b), opacity, transparent: opacity < 1, roughness: .46,
    }));
    scene.add(mesh);
    parts.push({ index, mesh });
  }
  new ResizeObserver(() => {
    if (!mount.clientWidth || !mount.clientHeight) return;
    camera.aspect = mount.clientWidth / mount.clientHeight;
    camera.fov = camera.aspect < 1 ? 51 : 42;
    camera.updateProjectionMatrix();
    renderer.setSize(mount.clientWidth, mount.clientHeight, false);
    displayView();
  }).observe(mount);
  const orbit=attachSimulatorCamera(camera,renderer.domElement,{target:[0,0,.72],position:[1.95,-2.05,1.48],changed:()=>renderer.render(scene,camera)});
  mount.simulatorCamera=orbit;
  return { renderer, camera, scene, parts };
}

function displayView() {
  if (!view) return;
  const positions = data.geom_xpos;
  const transforms = data.geom_xmat;
  for (const { index, mesh } of view.parts) {
    const i = index * 9;
    mesh.position.fromArray(positions, index * 3);
    basis.set(
      transforms[i], transforms[i + 1], transforms[i + 2], 0,
      transforms[i + 3], transforms[i + 4], transforms[i + 5], 0,
      transforms[i + 6], transforms[i + 7], transforms[i + 8], 0,
      0, 0, 0, 1,
    );
    mesh.quaternion.setFromRotationMatrix(basis);
  }
  view.renderer.render(view.scene, view.camera);
}

function drawTrajectory() {
  if (!chartContext) return;
  const { width, height } = chart;
  const center = height / 2;
  const targetY = center - 7 * command;
  chartContext.clearRect(0, 0, width, height);
  chartContext.strokeStyle = "#487280";
  chartContext.lineWidth = 2;
  chartContext.beginPath();
  chartContext.moveTo(0, center);
  chartContext.lineTo(width, center);
  chartContext.stroke();
  chartContext.strokeStyle = "#efbc7c";
  chartContext.setLineDash([8, 8]);
  chartContext.beginPath();
  chartContext.moveTo(0, targetY);
  chartContext.lineTo(width, targetY);
  chartContext.stroke();
  chartContext.setLineDash([]);
  chartContext.strokeStyle = "#81edda";
  chartContext.lineWidth = 4;
  chartContext.beginPath();
  chartContext.moveTo(0, center);
  for (const [time, angle] of trajectory) chartContext.lineTo(250 * time, center - 7 * angle);
  chartContext.stroke();
}

function present() {
  const angle = data.qpos[jointAddress] * toDegrees;
  find("angle").textContent = `${angle.toFixed(2)}°`;
  find("error").textContent = `${Math.abs(command - angle).toFixed(2)}°`;
  find("time").textContent = `${data.time.toFixed(2)} s`;
  trajectory.push([data.time, angle]);
  drawTrajectory();
  displayView();
}

function controls(ready) {
  start.disabled = !ready;
  for (const button of presets) button.disabled = !ready;
}

function resetPose() {
  engine.mj_resetData(model, data);
  engine.mj_forward(model, data);
  trajectory = [];
  present();
}

function runPose() { playback?.play(); }

for (const button of presets) {
  button.addEventListener("click", () => {
    command = Number(button.dataset.yaw);
    for (const other of presets) other.setAttribute("aria-pressed", String(other === button));
    find("target").textContent = `${command.toFixed(2)}°`;
    playback?.reset();
  });
}
reset.addEventListener("click", () => {
  playback?.reset();
  controls(true);
  status.textContent = "Initial pose";
});
start.addEventListener("click", async () => {
  if (data) {
    runPose();
    return;
  }
  controls(false);
  try {
    status.textContent = "Loading MuJoCo";
    engine = await loadEngine();
    await loadFiles();
    model = engine.MjModel.from_xml_path("/reachy/scenes/base_scene.xml");
    data = new engine.MjData(model);
    const joint = engine.mj_name2id(model, engine.mjtObj.mjOBJ_JOINT.value, "neck_yaw");
    actuator = engine.mj_name2id(model, engine.mjtObj.mjOBJ_ACTUATOR.value, "neck_yaw");
    jointAddress = model.jnt_qposadr[joint];
    try {
      view = buildView();
      find("view-note").textContent = "Official Reachy 2 model";
    } catch {
      find("view-note").textContent = "WebGL is unavailable. Joint measurements remain available.";
    }
    playback=createStepRunner({count:stepCount,batch:stepsPerFrame,initialise:resetPose,present,
      advance(){data.ctrl[actuator]=command/toDegrees;engine.mj_step(model,data);},
      changed(state){controls(state!=='running');status.textContent=`MuJoCo ${engine.mj_versionString()} · ${state}`;}
    });
    mount.simulatorController={...playback,get running(){return playback.running;},get ready(){return Boolean(data);},getRecord:()=>({schemaVersion:1,mode:'Live MuJoCo dynamics',targetDegrees:command,time:data.time,qpos:Array.from(data.qpos),trajectory:trajectory.map(row=>[...row]),engineVersion:engine.mj_versionString(),source:'Pollen Robotics Reachy 2 base scene'})};
    playback.reset();
    controls(true);
    reset.disabled = false;
    start.textContent = "Run motion";
    status.textContent = `MuJoCo ${engine.mj_versionString()} · Pollen Robotics base scene`;
  } catch (error) {
    status.textContent = `Model unavailable. ${error.message}`;
    start.disabled = false;
  }
});

// Prepare the official model without starting motion.
start.click();
