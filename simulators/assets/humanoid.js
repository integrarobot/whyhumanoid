import * as THREE from "./vendor/three/three.module.min.js";
import { loadEngine } from "./engine-loader.js";

const find = (id) => document.getElementById(`humanoid-${id}`);
const force = find("force");
const run = find("run");
const reset = find("reset");
const hold = find("hold");
const mount = find("view");
let renderer, camera, scene, robot, model, data, engine, torso, targets;
let animation;

function createView() {
  scene = new THREE.Scene();
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x0a1520);
  mount.append(renderer.domElement);
  camera = new THREE.PerspectiveCamera(33, 1, .05, 40);
  camera.up.set(0, 0, 1);
  camera.position.set(2.9, -3.5, 2.06);
  const grid = new THREE.GridHelper(10, 40, 0x4c6d80, 0x264353);
  grid.rotation.x = Math.PI / 2;
  scene.add(grid, new THREE.HemisphereLight(0xccecff, 0x39546c, 2.25));
  const light = new THREE.DirectionalLight(0xffecce, 2.75);
  light.position.set(1, -2, 4);
  scene.add(light);
  robot = new THREE.Group();
  scene.add(robot);
  camera.lookAt(.2, 0, .72);
  new ResizeObserver(() => {
    if (!mount.clientWidth || !mount.clientHeight) return;
    const aspect = mount.clientWidth / mount.clientHeight;
    camera.aspect = aspect;
    camera.fov = aspect < 1 ? 47 : 33;
    camera.updateProjectionMatrix();
    renderer.setSize(mount.clientWidth, mount.clientHeight, false);
    renderer.render(scene, camera);
  }).observe(mount);
}

function addModelGeometry() {
  const material = new THREE.MeshStandardMaterial({ color: 0x71d8d1, metalness: .45, roughness: .36 });
  const head = new THREE.MeshStandardMaterial({ color: 0xffc28b, metalness: .38, roughness: .4 });
  for (let geometry = 1; geometry < model.ngeom; geometry++) {
    const dimensions = model.geom_size.subarray(geometry * 3, geometry * 3 + 3);
    const name = engine.mj_id2name(model, engine.mjtObj.mjOBJ_GEOM.value, geometry);
    const shape = model.geom_type[geometry];
    let part;
    if (shape === engine.mjtGeom.mjGEOM_CAPSULE.value) {
      part = new THREE.CapsuleGeometry(dimensions[0], 2 * dimensions[1], 8, 14);
      part.rotateX(Math.PI / 2);
    }
    if (shape === engine.mjtGeom.mjGEOM_SPHERE.value) part = new THREE.SphereGeometry(dimensions[0], 24, 16);
    if (shape === engine.mjtGeom.mjGEOM_BOX.value) part = new THREE.BoxGeometry(...Array.from(dimensions, (value) => 2 * value));
    if (!part) continue;
    const mesh = new THREE.Mesh(part, name === "head" ? head : material);
    mesh.userData.geometry = geometry;
    robot.add(mesh);
  }
}

function present() {
  const poses = data.geom_xpos, orientations = data.geom_xmat;
  const matrix = new THREE.Matrix4();
  for (const mesh of robot?.children ?? []) {
    const k = mesh.userData.geometry;
    mesh.position.fromArray(poses, 3 * k);
    const m = 9 * k;
    matrix.set(
      orientations[m], orientations[m + 1], orientations[m + 2], 0,
      orientations[m + 3], orientations[m + 4], orientations[m + 5], 0,
      orientations[m + 6], orientations[m + 7], orientations[m + 8], 0,
      0, 0, 0, 1,
    );
    mesh.quaternion.setFromRotationMatrix(matrix);
  }
  find("time").textContent = `${data.time.toFixed(2)} s`;
  find("height").textContent = `${data.xpos[3 * torso + 2].toFixed(2)} m`;
  const upright = Math.max(-1, Math.min(1, data.xmat[9 * torso + 8]));
  find("tilt").textContent = `${Math.round(Math.acos(upright) * 180 / Math.PI)}°`;
  find("contacts").textContent = data.ncon;
  renderer?.render(scene, camera);
}

function resetPose() {
  cancelAnimationFrame(animation);
  engine.mj_resetData(model, data);
  data.xfrc_applied.fill(0);
  engine.mj_forward(model, data);
  present();
}

async function initialize() {
  try { createView(); } catch (error) {
    mount.textContent = "WebGL 2 is required to see the humanoid. Engine telemetry is available below.";
  }
  const [loaded, response] = await Promise.all([loadEngine(), fetch(new URL("humanoid.xml", import.meta.url))]);
  if (!response.ok) throw new Error("The model could not be loaded.");
  engine = loaded;
  model = engine.MjModel.from_xml_string(await response.text());
  data = new engine.MjData(model);
  torso = engine.mj_name2id(model, engine.mjtObj.mjOBJ_BODY.value, "torso");
  targets = Array.from({ length: model.nu }, (_, index) => {
    const joint = model.actuator_trnid[2 * index];
    const position = model.jnt_qposadr[joint];
    const velocity = model.jnt_dofadr[joint];
    return { position, velocity, initial: model.qpos0[position] };
  });
  if (renderer) addModelGeometry();
  resetPose();
  find("status").textContent = `MuJoCo ${engine.mj_versionString()} · live in browser`;
}

function setActive(active) {
  force.disabled = active;
  hold.disabled = active;
  run.disabled = active;
  reset.disabled = !model;
}

force.addEventListener("input", () => { find("force-value").textContent = `${force.value} N`; });
run.addEventListener("click", async () => {
  setActive(true);
  try {
    if (!data) {
      find("status").textContent = "Loading humanoid and engine";
      await initialize();
    }
    reset.disabled = false;
    resetPose();
    const magnitude = Number(force.value);
    const holding = hold.checked;
    find("state").textContent = "Running the perturbation";
    const renderRun = () => {
      for (let step = 0; step < 3; step++) {
        const activeForce = data.time >= .15 && data.time < .23;
        data.xfrc_applied[6 * torso + 1] = activeForce ? magnitude : 0;
        for (const [index, target] of targets.entries()) {
          const control = (target.initial - data.qpos[target.position]) * 1.8 - data.qvel[target.velocity] * .12;
          data.ctrl[index] = holding ? Math.max(-1, Math.min(1, control)) : 0;
        }
        engine.mj_step(model, data);
      }
      present();
      if (data.time < 2) animation = requestAnimationFrame(renderRun);
      else {
        find("state").textContent = "Run complete";
        setActive(false);
      }
    };
    animation = requestAnimationFrame(renderRun);
  } catch (error) {
    find("status").textContent = "Humanoid run unavailable";
    find("state").textContent = error.message;
    setActive(false);
  }
});

reset.addEventListener("click", () => {
  resetPose();
  find("state").textContent = "Initial pose";
  setActive(false);
});
