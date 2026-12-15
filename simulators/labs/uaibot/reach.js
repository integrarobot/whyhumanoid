import { Robot, Simulation } from './vendor/UAIbot.js';
import { matrix } from './vendor/math-api.js';
import {
  Color, CylinderBufferGeometry, Mesh, MeshStandardMaterial, RingBufferGeometry,
  SphereBufferGeometry, Vector3,
} from './vendor/three.module.js';

const defaults = [0.54, 0.46];
const initialAngles = [0.4, -1.03];
const lengths = [0.58, 0.43];
const outerReach = lengths[0] + lengths[1];
const innerReach = lengths[0] - lengths[1];
const tolerance = 0.002;
const maxSteps = 80;
const form = {
  controls: ['target-x', 'target-y'].map(id => document.getElementById(id)),
  values: ['x-value', 'y-value'].map(id => document.getElementById(id)),
  run: document.getElementById('run'),
  reset: document.getElementById('reset'),
  status: document.getElementById('status'),
  error: document.getElementById('error'),
  iterations: document.getElementById('iterations'),
  joints: document.getElementById('joints'),
};

function start() {
  const scene = new Simulation();
  scene.canvas.style.width = '100%';
  scene.canvas.style.height = '100%';
  scene.scene.background = new Color('#111e18');
  scene.scene.remove(scene.axesHelper, scene.gridHelper);
  scene.camera.position.set(0.35, -1.1, 4.2);
  scene.controls.target.set(0, 0, 0.04);
  scene.controls.enablePan = true;
  scene.controls.minDistance = 1.8;
  scene.controls.maxDistance = 7;
  scene.controls.update();
  const home={position:scene.camera.position.toArray(),target:scene.controls.target.toArray()};
  const cameraState=()=>({position:scene.camera.position.toArray(),target:scene.controls.target.toArray()});
  const fit=()=>{scene.camera.position.set(...home.position);scene.controls.target.set(...home.target);scene.controls.update();scene.render();};
  scene.canvas.simulatorCamera={fit,getState:cameraState,preset(id){fit();if(id==='top')scene.camera.position.set(.001,.001,4.2);else if(id==='side')scene.camera.position.set(0,-4.2,.15);scene.controls.update();scene.render();}};
  scene.canvas.addEventListener('dblclick',fit);

  // The upstream Robot supplies the transform chain. Our own primitive meshes visualise it.
  const robot = new Robot([[0, 0], [0, 0], [0, 0], lengths, [0, 0, 2]]);
  const makeMesh = (geometry, color, emissive = '#000000') => {
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, emissive, roughness: 0.55 }));
    scene.scene.add(mesh);
    return mesh;
  };
  for (const radius of [innerReach, outerReach]) {
    const reach = makeMesh(new RingBufferGeometry(radius - 0.006, radius, 100), '#6d937b');
    reach.position.z = -0.075;
  }
  const tip = makeMesh(new SphereBufferGeometry(.058, 24, 18), '#a1ffb7', '#33754b');
  const hinge = makeMesh(new SphereBufferGeometry(.085, 24, 18), '#a9c0b0');
  const mount = makeMesh(new SphereBufferGeometry(.11, 24, 18), '#a9c0b0');
  const links = lengths.map(length => makeMesh(new CylinderBufferGeometry(.042, .062, length, 20), '#aacaba'));
  const goal = makeMesh(new RingBufferGeometry(.055, .073, 42), '#ffc26b', '#92592d');
  const goalDot = makeMesh(new SphereBufferGeometry(.024, 20, 12), '#ffc26b', '#92592d');
  const up = new Vector3(0, 1, 0);
  const difference = new Vector3();
  let angles = [...initialAngles];
  let target = [...defaults];
  let iterations = 0;
  let request = 0;
  let lastStep = 0;
  let unchangedSteps = 0, running = false, playbackSpeed = 1;

  function position(config, frame = 2) {
    robot.config(matrix(config.map(angle => [angle])));
    robot.shape.updateMatrixWorld(true);
    const transform = robot.fkm(frame);
    return [transform.get([0, 3]), transform.get([1, 3])];
  }

  function draw() {
    const middle = position(angles, 1);
    const end = position(angles);
    hinge.position.set(...middle, 0);
    tip.position.set(...end, 0);
    const joints = [mount.position, hinge.position, tip.position];
    links.forEach((link, index) => {
      const a = joints[index];
      const b = joints[index + 1];
      link.position.copy(a).lerp(b, .5);
      link.quaternion.setFromUnitVectors(up, difference.subVectors(b, a).normalize());
    });
    goal.position.set(...target, -0.045);
    goalDot.position.set(...target, -0.035);
    form.error.textContent = `${(errorAt(end) * 1000).toFixed(1)} mm`;
    form.iterations.textContent = iterations;
    form.joints.textContent = angles.map(angle => `${(angle * 180 / Math.PI).toFixed(1)}°`).join(', ');
    scene.render();
  }

  const errorAt = ([x, y]) => Math.hypot(target[0] - x, target[1] - y);

  function setMessage(message) {
    form.status.textContent = message;
  }

  function cancel() {
    cancelAnimationFrame(request);
    request = 0;
    running = false;
    form.run.disabled = false;
  }

  function setTarget(values) {
    cancel();
    target = values;
    iterations = 0;
    for (const [index, input] of form.controls.entries()) {
      input.value = target[index];
      form.values[index].textContent = `${target[index].toFixed(2)} m`;
    }
    setMessage('Target set. Run the solver to move the arm.');
    draw();
  }

  function solverStep() {
    const point = position(angles);
    const remaining = target.map((value, axis) => value - point[axis]);
    // Numerical Jacobian from UAIbot's forward kinematics, with damping near singularities.
    const delta = 0.0001;
    const [dx, dy] = angles.map((_, index) => {
      const shifted = angles.map((angle, i) => angle + (index === i ? delta : 0));
      return position(shifted).map((value, axis) => (value - point[axis]) / delta);
    });
    const damping = 0.003;
    const a = dx[0] ** 2 + dy[0] ** 2 + damping;
    const b = dx[0] * dx[1] + dy[0] * dy[1];
    const d = dx[1] ** 2 + dy[1] ** 2 + damping;
    const determinant = a * d - b ** 2;
    const correction = [(d * remaining[0] - b * remaining[1]) / determinant,
      (-b * remaining[0] + a * remaining[1]) / determinant];
    const proposed = [dx, dy].map(column => 0.35 * (column[0] * correction[0] + column[1] * correction[1]));
    const stepLimit = Math.max(1, ...proposed.map(value => Math.abs(value) / 0.15));
    for (const amount of [1, .5, .25, .125, .0625, .03125]) {
      const candidate = angles.map((angle, index) => angle + proposed[index] * amount / stepLimit);
      if (errorAt(position(candidate)) < errorAt(point) - 1e-7) {
        angles = candidate;
        return true;
      }
    }
    return false;
  }

  function animate(time) {
    if (time - lastStep < 24 / playbackSpeed) {
      request = requestAnimationFrame(animate);
      return;
    }
    lastStep = time;
    unchangedSteps = solverStep() ? 0 : unchangedSteps + 1;
    iterations++;
    draw();
    const reached = errorAt(position(angles)) <= tolerance;
    const radius = Math.hypot(...target);
    if (reached) {
      setMessage('Target reached within 2 mm.');
    } else if (iterations >= maxSteps || unchangedSteps >= 3) {
      setMessage(radius > outerReach || radius < innerReach
        ? 'Target is outside the arm’s workspace.' : 'Solver stopped before reaching the target. Try a different starting pose or target.');
    } else {
      request = requestAnimationFrame(animate);
      return;
    }
    cancel();
  }

  form.controls.forEach(input => input.addEventListener('input', () => setTarget(form.controls.map(control => Number(control.value)))));
  document.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => setTarget(button.dataset.preset.split(',').map(Number))));
  form.run.addEventListener('click', () => {
    cancel();
    iterations = 0;
    unchangedSteps = 0;
    form.run.disabled = true;
    setMessage('Solving for the joint angles…');
    running = true;
    request = requestAnimationFrame(animate);
  });
  scene.canvas.simulatorController={get ready(){return true;},get running(){return running;},play(){running=true;form.run.disabled=true;lastStep=0;setMessage('Solving for the joint angles…');request=requestAnimationFrame(animate);},pause(){cancel();setMessage('Solver paused.');},step(){cancel();lastStep=0;animate(performance.now()+24);cancel();},reset(){form.reset.click();},setSpeed(value){playbackSpeed=value;},getRecord:()=>({schemaVersion:1,mode:'Kinematic solver; no contact physics',targetMetres:[...target],jointAnglesRadians:[...angles],iterations,errorMetres:errorAt(position(angles)),linkLengthsMetres:[...lengths]})};
  form.reset.addEventListener('click', () => {
    angles = [...initialAngles];
    setTarget([...defaults]);
  });
  scene.controls.addEventListener('change', () => scene.render());
  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = scene.canvas;
    if (!width || !height) return;
    scene.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    scene.renderer.setSize(width, height, false);
    scene.camera.aspect = width / height;
    scene.camera.updateProjectionMatrix();
    draw();
  });
  resize.observe(scene.canvas);
  setTarget([...defaults]);
}

try {
  start();
} catch (error) {
  form.status.textContent = 'The 3D scene could not load. This lab needs WebGL in your browser.';
  console.error('UAIbot reach lab:', error);
}
