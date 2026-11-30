import * as THREE from "./vendor/three/three.module.min.js";
import { createCalvinIllustration } from "./calvin-illustration.js";
import { loadEngine } from "./engine-loader.js";

const find = (id) => document.getElementById(`humanoid-${id}`);
const force = find("force");
const run = find("run");
const reset = find("reset");
const hold = find("hold");
const mount = find("view");
let renderer, camera, scene, illustration, model, data, engine, torso, targets;
let animation;
const focus = new THREE.Vector3();

function createView() {
  scene = new THREE.Scene();
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x0e1013);
  mount.append(renderer.domElement);
  camera = new THREE.PerspectiveCamera(33, 1, .05, 40);
  camera.up.set(0, 0, 1);
  const grid = new THREE.GridHelper(10, 40, 0x5b5750, 0x323135);
  grid.rotation.x = Math.PI / 2;
  scene.add(grid, new THREE.HemisphereLight(0xf7ede1, 0x56514e, 2.1));
  const light = new THREE.DirectionalLight(0xffecce, 2.75);
  light.position.set(1, -2, 4);
  scene.add(light);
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
  camera.position.set(3.75 + followX, -1.05 + followY, 1.68);
  camera.lookAt(followX, followY, .78);
  renderer.render(scene, camera);
}

function updateIllustration(positions, orientations) {
  illustration?.follow(positions, orientations);
  render();
}

function present() {
  updateIllustration(data.geom_xpos, data.geom_xmat);
  find("time").textContent = `${data.time.toFixed(2)} s`;
  find("height").textContent = `${data.xpos[3 * torso + 2].toFixed(2)} m`;
  const upright = Math.max(-1, Math.min(1, data.xmat[9 * torso + 8]));
  find("tilt").textContent = `${Math.round(Math.acos(upright) * 180 / Math.PI)}°`;
  find("contacts").textContent = data.ncon;
}

function resetPose() {
  cancelAnimationFrame(animation);
  engine.mj_resetData(model, data);
  data.xfrc_applied.fill(0);
  engine.mj_forward(model, data);
  present();
}

async function initialize() {
  await preview;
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
  resetPose();
  find("status").textContent = `MuJoCo ${engine.mj_versionString()} · live in browser`;
}

function setActive(active) {
  force.disabled = active;
  hold.disabled = active;
  run.disabled = active;
  reset.disabled = !model;
}

const preview = (async () => {
  try {
    const response = await fetch(new URL("humanoid-initial-pose.json", import.meta.url));
    if (!response.ok) throw new Error("The initial pose could not be loaded.");
    const initial = await response.json();
    createView();
    illustration = createCalvinIllustration(initial);
    scene.add(illustration.model);
    updateIllustration(initial.positions, initial.orientations);
  } catch (error) {
    mount.textContent = "The 3D preview is unavailable. The engine can still run and report telemetry below.";
  }
})();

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
      engine.mj_forward(model, data);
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
