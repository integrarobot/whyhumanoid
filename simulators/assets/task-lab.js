import { attachSimulatorCamera } from './simulator-camera.js?v=3.0.0';
import * as THREE from './vendor/three/three.module.min.js';
import { createCalvinIllustration } from './calvin-illustration.js';
import { loadEngine } from './engine-loader.js';
import { TASKS, TASK_LAB_VERSION, DT, taskInputs, taskTiming, taskPose, taskScene, taskOutcome, startTask } from './task-lab-core.js';
import { TASK_ROBOT_MODELS, createTaskRobotModels } from './task-robot-models.js';

const explanations = {
  transport: [
    'Read the destination and object settings. A smooth route is prescribed for the robot; no navigation policy is trained or evaluated here.',
    'Move the guided hand into the towing pose. The dashed link illustrates a compliant tow; joint torques, a physical handle and finger contact are not solved.',
    'Engage a compliant horizontal tow. Its force is limited by the chosen setting and applied at the suitcase centre of mass, without handle torque.',
    'Follow the route while the physics engine integrates wheel rotation, object inertia and floor contact. A heavy load or limited tow can leave the suitcase behind.',
    'Allow the object to settle. Test its measured position against a 15 cm target zone and check that its centre remains at an upright height.',
  ],
  pickup: [
    'Use the known object coordinates as the reach target. This demonstration does not run a camera or an object detector.',
    'Move along a prescribed approach route. The foot motion and support guide illustrate locomotion; robot balance is not computed.',
    'Lower the body and reach toward the object. The arm illustrates a two-link reach while the guided hand defines the coupling target.',
    'Engage the hand coupling only within 16 cm of the object. A bounded force opposes gravity and tracks the lifting target; a load above this limit can remain on the floor.',
    'Hold the guided hand at 96 cm. Measure whether the object reaches the hold zone; the result comes from the object state in the physics engine.',
  ],
};
const fieldFormat = { mass: (v) => `${v.toFixed(1)} kg`, friction: (v) => v.toFixed(2), distance: (v) => `${v.toFixed(2)} m`, offset: (v) => `${v.toFixed(2)} m`, speed: (v) => `${v.toFixed(2)} m/s`, grip: (v) => `${v.toFixed(0)} N` };
const disposeMaterial = (material) => { if (Array.isArray(material)) material.forEach((m) => m.dispose()); else material?.dispose(); };

function makeBox(size, color, outline = 0xb5a58d) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color, roughness: .65, metalness: .15 }));
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: outline })));
  return mesh;
}
function line(points, color, dashed = false) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p)));
  const material = dashed ? new THREE.LineDashedMaterial({ color, dashSize: .09, gapSize: .07 }) : new THREE.LineBasicMaterial({ color });
  const result = new THREE.Line(geometry, material); result.computeLineDistances(); return result;
}
function createScene(mount, settings, onRender) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setClearColor(0x0d0e10); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  mount.replaceChildren(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff0db, 0x4c505a, 2.8));
  const light = new THREE.DirectionalLight(0xffecd4, 3.2); light.position.set(1, -3, 5); scene.add(light);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 12), new THREE.MeshStandardMaterial({ color: 0x171a1d, roughness: .95 })); floor.position.z = -.009; scene.add(floor);
  const grid = new THREE.GridHelper(12, 48, 0x4a4741, 0x282b2e); grid.rotation.x = Math.PI / 2; grid.position.z = -.005; scene.add(grid);
  const camera = new THREE.PerspectiveCamera(36, 1, .05, 50); camera.up.set(0, 0, 1);
  const robot = new THREE.Group(), objects = new THREE.Group(), overlays = new THREE.Group(); scene.add(robot, objects, overlays);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(.027, 12, 8), new THREE.MeshBasicMaterial({ color: 0xf0c78a })); overlays.add(hand);
  const force = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), .1, 0xe7b36d, .08, .045); overlays.add(force);
  const support = new THREE.Group();
  support.add(line([[-.16, -.25, .008], [.18, -.25, .008], [.18, .25, .008], [-.16, .25, .008], [-.16, -.25, .008]], 0x72a795));
  const com = new THREE.Mesh(new THREE.RingGeometry(.018, .035, 20), new THREE.MeshBasicMaterial({ color: 0x72a795, side: THREE.DoubleSide })); com.position.set(0, 0, .009);support.add(com); overlays.add(support);
  const route = new THREE.Group(); overlays.add(route);
  let box, wheels = [], collision, target, connector, p = settings, lastPose = taskPose(p, 0), lastFrame = null;
  const vec = new THREE.Vector3(), matrix = new THREE.Matrix4();
  const orbit=attachSimulatorCamera(camera,renderer.domElement,{target:[p.distance*.22,0,.75],position:[p.distance*.22+2.55,-3.15,2.1],changed:()=>renderer.render(scene,camera)});
  mount.simulatorCamera=orbit;
  function render() { orbit.follow([lastPose.position[0]*.55+p.distance*.22,0,.75]); renderer.render(scene,camera); }

  function empty(group) { while (group.children.length) { const child = group.children.pop(); child.parent = null; child.traverse((node) => { node.geometry?.dispose(); disposeMaterial(node.material); }); } }
  function setup(next) {
    p = next; empty(objects); empty(route); wheels = [];
    box = new THREE.Group();
    if (p.task === 'transport') {
      box.add(makeBox([.28, .36, .56], 0x9f7047));
      for (const x of [-.11, .11]) for (const y of [-.15, .15]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .044, 18), new THREE.MeshStandardMaterial({ color: 0x3e454a }));
        wheel.position.set(x, y, -.30);
        wheel.add(line([[0, .024, -.045], [0, .024, .045]], 0xb8aa98)); box.add(wheel); wheels.push(wheel);
      }
      box.add(line([[-.06, 0, .28], [-.06, 0, .57], [.06, 0, .57], [.06, 0, .28]], 0xcbb799));
      collision = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.28, .36, .56)), new THREE.LineBasicMaterial({ color: 0x7bb6c5 }));
    } else {
      box.add(makeBox([.18, .18, .18], 0xc49b64));
      collision = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.184, .184, .184)), new THREE.LineBasicMaterial({ color: 0x7bb6c5 }));
    }
    collision.visible = mount.closest('[data-task-lab]').querySelector('[data-task-overlay="collision"]').checked;
    box.add(collision); objects.add(box);
    const size = p.task === 'transport' ? [.42, .52] : [.34, .34];
    const targetGeometry = new THREE.PlaneGeometry(...size);
    target = new THREE.Mesh(targetGeometry, new THREE.MeshBasicMaterial({ color: 0x7ba58b, transparent: true, opacity: .20, side: THREE.DoubleSide }));
    target.position.set(p.task === 'transport' ? p.distance - .58 : p.distance, p.offset, p.task === 'transport' ? .005 : .96);
    route.add(target);
    route.add(line([[0, 0, .015], [p.task === 'transport' ? p.distance : p.distance - .35, 0, .015]], 0x82745f, true));
    if (p.task === 'pickup') route.add(line([[p.distance, p.offset, .1], [p.distance, p.offset, .96]], 0x7ba58b, true));
    connector = line([[0, 0, 0], [1, 0, 0]], 0xd7b782, true); objects.add(connector);
    const initial = taskScene(p).initial;
    update({ position: initial, quaternionXyzw: [0, 0, 0, 1], robot: taskPose(p, 0), couplingForce: [0,0,0], forceN: 0, coupled: false, wheelAngles: [] });
  }
  function update(frame) {
    lastFrame = frame; lastPose = frame.robot;
    box.position.fromArray(frame.position);box.quaternion.fromArray(frame.quaternionXyzw);
    wheels.forEach((wheel, i) => { wheel.rotation.y = frame.wheelAngles?.[i] ?? 0; });
    hand.position.fromArray(lastPose.hand);
    support.position.set(lastPose.position[0], 0, 0);
    com.position.x = .035 + lastPose.crouch * .055;
    const end = p.task === 'transport' ? vec.set(0, 0, .57).applyQuaternion(box.quaternion).add(box.position) : box.position;
    connector.geometry.setFromPoints([hand.position, end]);connector.computeLineDistances(); connector.visible = frame.coupled && mount.closest('[data-task-lab]').querySelector('[data-task-overlay="force"]').checked;
    force.position.copy(box.position);
    const magnitude = frame.forceN || 0;
    force.setDirection(magnitude > 1e-5 ? vec.fromArray(frame.couplingForce).normalize() : vec.set(1,0,0));force.setLength(Math.min(.9, magnitude / 120) + .001, .06, .03);
    force.visible = magnitude > .1 && mount.closest('[data-task-lab]').querySelector('[data-task-overlay="force"]').checked;
    onRender?.(lastPose); render();
  }
  const resize = new ResizeObserver(() => { if (mount.clientWidth && mount.clientHeight) { camera.aspect = mount.clientWidth / mount.clientHeight;camera.fov = camera.aspect < 1 ? 42 : 32;camera.updateProjectionMatrix();renderer.setSize(mount.clientWidth,mount.clientHeight,false);render(); } });resize.observe(mount);
  setup(p);
  return { scene, robot, setup, update, render,
    camera(id) { orbit.preset(id); },
    zoom(direction) { orbit.zoom(direction==='in'?.82:1.22); },
    overlay(id, shown) { if (id === 'route') route.visible = shown;else if (id === 'support') support.visible = shown;else if (id === 'collision') collision.visible = shown;else if (id === 'force') {force.visible = shown && (lastFrame?.forceN ?? 0) > .1;connector.visible = shown && !!lastFrame?.coupled;} render(); },
    dispose() { orbit.dispose();resize.disconnect();scene.traverse((n)=>{ n.geometry?.dispose();disposeMaterial(n.material); });renderer.dispose(); },
  };
}

export function initTaskLab(root) {
  if (!root || root.taskLab) return root?.taskLab;
  const q = (name) => root.querySelector(`[data-task-${name}]`);
  const fields = [...root.querySelectorAll('[data-task-input]')];
  let task = 'transport', selectedEngine = { id: 'mujoco', name: 'MuJoCo' }, p = taskInputs(), viewport, models, calvin, initial;
  let engine, runner, phase = 'idle', raf = 0, lastClock = 0, accumulator = 0, playhead = 0, record = null, currentFrame = null, initPromise, generation = 0;
  let visualId = 'calvin', importedRecording = false, playbackSpeed=1;
  const rootPose = new THREE.Matrix4(), initialRotation = new THREE.Matrix4();
  function settings() { return taskInputs({ task, ...Object.fromEntries(fields.map((input) => [input.dataset.taskInput, input.value])) }); }
  function configuration() { return { laboratoryVersion: TASK_LAB_VERSION, selectedEngine, visualModel: {id:visualId,note:'Appearance only; same guided demonstration dynamics'}, parameters: settings(), execution: importedRecording&&record ? 'Recorded native-engine output; no fresh native computation' : selectedEngine.id === 'mujoco' ? 'MuJoCo object dynamics with guided robot' : 'Configuration preview; native engine not running' }; }
  function state(text) { q('status').textContent = text;root.dataset.taskState = phase; }
  function controls() {
    const busy = phase === 'loading';
    q('run').disabled = busy || selectedEngine.id !== 'mujoco' || !viewport;
    q('pause').disabled = !['running','paused','replaying'].includes(phase);
    q('pause').textContent = phase === 'paused' ? 'Resume' : 'Pause';
    q('step').disabled = busy || (selectedEngine.id !== 'mujoco' && !(importedRecording && record)) || !viewport;
    q('reset').disabled = busy;
    q('replay').disabled = !record?.frames?.length || ['loading','running'].includes(phase);
    q('timeline').disabled = !record?.frames?.length || ['loading','running'].includes(phase);
    q('export').disabled = false;
  }
  function animateCalvin(pose) {
    if (!calvin || !initial) return;
    const positions = initial.positions.slice(), rotations = initial.orientations.slice();
    const torso = initial.geometry.find((g)=>g.name==='torso');
    positions[torso.index*3] += pose.position[0];positions[torso.index*3+2] -= pose.crouch*.43;
    const shoulder = [pose.position[0] + pose.crouch*.1, -.28, 1.36 - pose.crouch * .43];
    const dx = pose.hand[0] - shoulder[0], dz = pose.hand[2] - shoulder[2], distance = Math.min(.854, Math.max(.02, Math.hypot(dx,dz)));
    const phi = Math.atan2(dx, -dz), elbow = Math.acos(THREE.MathUtils.clamp((distance*distance-.43*.43*2)/(.43*.43*2),-1,1));
    const upper = phi - Math.acos(THREE.MathUtils.clamp(distance/(.86),-1,1));
    for (const g of initial.geometry) {
      const name = g.name; let angle = 0;
      if (['torso','waist_lower'].includes(name)) angle = pose.crouch * .25;
      else if (name.startsWith('thigh')) angle = -1.1*pose.crouch + (name.includes('right')?pose.walk:-pose.walk);
      else if (name.startsWith('shin')) angle = 1.25*pose.crouch + Math.max(0,name.includes('right')?-pose.walk:pose.walk);
      else if (name === 'upper_arm_right') angle = -upper;
      else if (name === 'lower_arm_right' || name === 'hand_right') angle = -(upper+elbow);
      else if (name.includes('arm_left') || name === 'hand_left') angle = -pose.walk * .7;
      const i = g.index*9;
      initialRotation.set(rotations[i],rotations[i+1],rotations[i+2],0,rotations[i+3],rotations[i+4],rotations[i+5],0,rotations[i+6],rotations[i+7],rotations[i+8],0,0,0,0,1);
      rootPose.makeRotationY(angle).multiply(initialRotation);
      const e=rootPose.elements;rotations.splice(i,9,e[0],e[4],e[8],e[1],e[5],e[9],e[2],e[6],e[10]);
    }
    calvin.follow(positions,rotations);
  }
  function poseModels(pose) {
    animateCalvin(pose);models?.follow({position:pose.position,yaw:0,joints:{crouch:pose.crouch,walk:pose.walk,hand:pose.hand}});
    const diagnostics=models?.diagnostics,note=q('visual-reach');
    if(note){const error=diagnostics?.visualHandErrorM;note.hidden=!(visualId!=='calvin'&&Number.isFinite(error)&&error>.15);if(!note.hidden)note.textContent=`Visual hand misses the guided target by ${error.toFixed(2)} m. The object follows the generic guided hand; this model’s grasp is not simulated.`;}
    root.dispatchEvent(new CustomEvent('tasklab:pose',{detail:pose}));
  }
  function preview() {
    const pose = taskPose(p,0);
    currentFrame = { t:0,position:taskScene(p).initial, quaternionXyzw:[0,0,0,1],couplingForce:[0,0,0],forceN:0,speed:0,contacts:null,coupled:false,robot:pose,wheelAngles:[] };
    viewport?.setup(p);viewport?.update(currentFrame);showFrame(currentFrame);drawChart();
  }
  function cancel() { generation++;cancelAnimationFrame(raf);raf=0;runner?.dispose();runner=null; }
  function sceneCopy(recorded=false) {
    q('scene-title').textContent=task==='transport'?'Wheeled transport':'Floor pickup';
    q('distance-label').textContent=task==='transport'?'Destination distance':'Object forward position';
    if(recorded){q('object-note').textContent=task==='transport'?'A dynamic four-wheel suitcase is pulled by a compliant tow. Inspect the recorded native-engine wheel and floor contacts.':'A free object starts on the floor. Inspect the recorded native-engine lifting force and object motion.';return;}
    q('object-note').textContent=task==='transport'?(selectedEngine.id==='mujoco'?'A four-wheel suitcase is pulled by a compliant tow. Wheels and floor contact are computed by MuJoCo.':'Configure a four-wheel suitcase and a compliant tow. This preview does not calculate native-engine physics.'):(selectedEngine.id==='mujoco'?'A free object starts on the floor. The guided hand approaches it, then applies a bounded lifting force.':'Configure a floor object and a bounded lifting force. This preview does not calculate native-engine physics.');
  }
  function reset() { cancel();phase='idle';record=null;importedRecording=false;playhead=0;accumulator=0;p=settings();sceneCopy();preview();state(selectedEngine.id==='mujoco'?'MuJoCo · ready to run':`${selectedEngine.name} · configuration preview`);q('physics').textContent=selectedEngine.id==='mujoco'?'MuJoCo · not started':`${selectedEngine.name} · not running`;q('execution-note').textContent=selectedEngine.id==='mujoco'?'Object dynamics run locally in your browser. The robot follows a guided trajectory.':`${selectedEngine.name} configuration preview. Editing the setup does not recalculate a native recording.`;q('result').textContent='Run the task or load a recorded preset to measure its outcome.';q('result').removeAttribute('data-passed');q('timeline').max='1';q('timeline').value='0';q('trace-summary').textContent='No measured trace yet. The preview shows the prescribed starting scene.';controls(); }
  function notifySettings() {
    p=settings();for (const input of fields) root.querySelector(`[data-task-value="${input.dataset.taskInput}"]`).textContent=fieldFormat[input.dataset.taskInput](Number(input.value));
    reset();root.dispatchEvent(new CustomEvent('tasklab:config',{detail:configuration()}));
  }
  function showFrame(frame) {
    currentFrame=frame;
    const pose=frame.robot;
    q('timeline-value').textContent=`${frame.t.toFixed(2)} s`;
    q('current-phase').textContent=pose.label;q('internal-title').textContent=pose.label;
    q('internal-explanation').textContent=explanations[p.task][pose.phase];
    q('coupling').textContent=frame.coupled?`Engaged · ${frame.forceN.toFixed(1)} N / ${p.grip} N limit`:'Not engaged';
    root.querySelectorAll('[data-task-phase]').forEach((el)=>{const index=Number(el.dataset.taskPhase);el.dataset.active=String(index===pose.phase);el.dataset.done=String(index<pose.phase);el.querySelector('b').textContent=TASKS[p.task].phases[index];});
    const outcome=taskOutcome(p,frame);
    const values={time:`${frame.t.toFixed(2)} s`,height:`${frame.position[2].toFixed(2)} m`,speed:`${frame.speed.toFixed(2)} m/s`,force:`${frame.forceN.toFixed(1)} N`,contacts:frame.contacts===null?'—':String(frame.contacts),error:record?`${outcome.error.toFixed(2)} m`:'—'};
    for(const[key,value]of Object.entries(values)) root.querySelector(`[data-task-metric="${key}"]`).textContent=value;
    viewport?.update(frame);
    if(record){q('trace-summary').textContent=`${record.frames.length.toLocaleString('en')} measured samples · ${record.engine.id} ${record.engine.version} · ${Number(record.timestep ?? DT)*1000} ms integration step · ${visualId==='calvin'?'Calvin illustration':'selected visual model'}; object dynamics are unchanged by appearance.`;if(importedRecording&&frame===record.frames.at(-1)){const outcome=record.outcome??taskOutcome(p,frame);q('result').textContent=`Recorded result: ${outcome.text}`;q('result').dataset.passed=String(outcome.passed);}}
  }
  function drawChart() {
    const canvas=q('chart'),ctx=canvas.getContext('2d');if(!ctx)return;
    const width=canvas.clientWidth||600,height=canvas.clientHeight||135,ratio=Math.min(devicePixelRatio||1,2);
    if(canvas.width!==width*ratio||canvas.height!==height*ratio){canvas.width=width*ratio;canvas.height=height*ratio;}ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
    const field=q('chart-metric').value,units={height:'m',force:'N',speed:'m/s'}[field];
    const frames=record?.frames??[],value=(f)=>field==='height'?f.position[2]:field==='force'?f.forceN:f.speed;
    const max=Math.max(field==='height'?1.1:1,...frames.map(value)),duration=importedRecording&&frames.length?frames.at(-1).t:taskTiming(p).duration,left=48,right=width-12,bottom=height-25,top=13;
    ctx.strokeStyle='#363735';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,top);ctx.lineTo(left,bottom);ctx.lineTo(right,bottom);ctx.stroke();
    ctx.fillStyle='#9d978c';ctx.font='11px monospace';ctx.fillText(`${max.toFixed(field==='force'?0:1)} ${units}`,3,top+5);ctx.fillText('0',30,bottom+3);ctx.fillText('0 s',left,bottom+17);ctx.fillText(`${duration.toFixed(1)} s`,Math.max(left,right-42),bottom+17);
    if(!frames.length)return;
    ctx.strokeStyle='#deb77d';ctx.lineWidth=1.6;ctx.beginPath();const stride=Math.max(1,Math.floor(frames.length/(width*1.5)));
    for(let i=0;i<frames.length;i+=stride){const f=frames[i],x=left+f.t/duration*(right-left),y=bottom-value(f)/max*(bottom-top);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();
    if(currentFrame){const x=left+currentFrame.t/duration*(right-left);ctx.strokeStyle='#7fa58d';ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,bottom);ctx.stroke();}
  }
  async function prepare() {
    const mine=++generation;cancelAnimationFrame(raf);runner?.dispose();runner=null;phase='loading';state('Loading MuJoCo…');q('error').hidden=true;controls();
    try {engine??=await loadEngine();if(mine!==generation)return false;p=settings();runner=startTask(engine,p);record=runner.record;importedRecording=false;record.visualModel={id:visualId,note:'Appearance only; guided proxy demonstration, not this robot dynamics.'};phase='paused';playhead=0;accumulator=0;lastClock=0;q('physics').textContent=`MuJoCo ${record.engine.version} · ${DT*1000} ms steps`;showFrame(record.frames[0]);state('MuJoCo · paused at start');controls();return true;}
    catch(error){if(mine!==generation)return false;phase='error';q('error').hidden=false;q('error').textContent=`MuJoCo could not start: ${error.message}`;state('Task unavailable · try Reset');controls();return false;}
  }
  function finish() { phase='complete';state('MuJoCo · task complete');const outcome=taskOutcome(p,record.frames.at(-1));q('result').textContent=outcome.text;q('result').dataset.passed=String(outcome.passed);record.outcome=outcome;controls(); }
  function advance(count) {
    if(!runner)return;
    try {let frame;for(let i=0;i<count;i++){if(record.frames.at(-1).t>=taskTiming(p).duration){finish();break;}frame=runner.step();}playhead=record.frames.length-1;q('timeline').max=String(playhead);q('timeline').value=String(playhead);if(frame)showFrame(frame);drawChart();}
    catch(error){phase='error';q('error').hidden=false;q('error').textContent=error.message;state('Task interrupted');controls();}
  }
  function tick(clock) {
    if(!['running','replaying'].includes(phase))return;
    const elapsed=lastClock?Math.min(.08,(clock-lastClock)/1000)*playbackSpeed:1/60*playbackSpeed;lastClock=clock;accumulator+=elapsed;
    if(phase==='running'){const steps=Math.min(40,Math.floor(accumulator/DT));accumulator-=steps*DT;advance(steps);}
    else {const targetTime=record.frames[Math.floor(playhead)].t+elapsed;let low=Math.floor(playhead),high=record.frames.length-1;while(low<high){const mid=Math.floor((low+high)/2);if(record.frames[mid].t<targetTime)low=mid+1;else high=mid;}playhead=low;const index=low;q('timeline').value=String(index);showFrame(record.frames[index]);drawChart();if(index>=record.frames.length-1){phase='complete';state(`${record.engine.id} · replay ended`);if(importedRecording){const outcome=record.outcome??taskOutcome(p,record.frames.at(-1));q('result').textContent=`Recorded result: ${outcome.text}`;q('result').dataset.passed=String(outcome.passed);}controls();}}
    if(['running','replaying'].includes(phase))raf=requestAnimationFrame(tick);
  }
  function startAnimation(){lastClock=0;accumulator=0;cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);controls();}
  async function run(){if(selectedEngine.id!=='mujoco'||!viewport)return;if(!await prepare())return;phase='running';q('result').textContent='Running: the outcome will be checked against the measured object state.';q('result').removeAttribute('data-passed');state('MuJoCo · running guided task');startAnimation();}
  async function step(){
    if(!viewport)return;
    if(importedRecording&&record){cancelAnimationFrame(raf);const time=record.frames[Math.floor(playhead)].t+.05;let next=record.frames.findIndex((f)=>f.t>=time);if(next<0)next=record.frames.length-1;playhead=next;phase='paused';q('timeline').value=String(next);showFrame(record.frames[next]);drawChart();state(`${record.engine.id} · advanced through recording`);controls();return;}
    if(selectedEngine.id!=='mujoco')return;if(!runner||['idle','complete','error'].includes(phase)){if(!await prepare())return;}cancelAnimationFrame(raf);phase='paused';advance(25);if(phase!=='complete')state('MuJoCo · paused, advanced 50 ms');controls();
  }
  function download() {
    const config=configuration();const payload=record?{...record,selectedConfiguration:config}: {schemaVersion:1,...config,execution:'Configuration only; no measured result',scene:taskScene(settings()).xml,referenceEngine:'MuJoCo MJCF reference scene; other simulators require their own model conversion and native execution',method:'Guided robot and dynamic object; changing appearance does not provide model-specific dynamics.'};
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`whyhumanoid-${selectedEngine.id}-${task}-${record?'trace':'configuration'}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function loadRecording(input) {
    if (!input?.engine?.id || !Array.isArray(input.frames) || input.frames.length < 2) throw new Error('Invalid engine recording.');
    const parameters = taskInputs(input.parameters);
    let previous = -1;
    for (const f of input.frames) {
      if (!Number.isFinite(f.t) || f.t < previous || !Array.isArray(f.position) || f.position.length !== 3 || !f.position.every(Number.isFinite)
          || !Array.isArray(f.quaternionXyzw) || f.quaternionXyzw.length !== 4 || !f.quaternionXyzw.every(Number.isFinite)
          || !Number.isFinite(f.speed) || !Number.isFinite(f.forceN)) throw new Error('Invalid measured frame.');
      previous = f.t;
    }
    cancel();p=parameters;task=p.task;
    for(const input of fields){input.value=String(p[input.dataset.taskInput]);root.querySelector(`[data-task-value="${input.dataset.taskInput}"]`).textContent=fieldFormat[input.dataset.taskInput](p[input.dataset.taskInput]);}
    root.querySelectorAll('[data-task-test]').forEach((b)=>b.setAttribute('aria-pressed',String(b.dataset.taskTest===task)));
    sceneCopy(true);
    record={...input,parameters:p,frames:input.frames.map((f)=>({...f,robot:f.robot??taskPose(p,f.t),contacts:f.contacts??null,couplingForce:f.couplingForce??[0,0,0],wheelAngles:f.wheelAngles??[]}))};
    importedRecording=true;phase='complete';playhead=0;q('timeline').max=String(record.frames.length-1);q('timeline').value='0';
    viewport?.setup(p);showFrame(record.frames[0]);drawChart();
    q('physics').textContent=`${record.engine.id} ${record.engine.version} · recorded output`;
    q('execution-note').textContent=`Recorded ${record.engine.id} output, not fresh computation. The loaded settings belong to this trace. Editing any task setting clears the recording.`;
    q('result').textContent='Recorded native-engine output loaded. Replay or scrub to inspect the measured task.';q('result').removeAttribute('data-passed');
    state(`${record.engine.id} · recorded output ready`);controls();
    return true;
  }
  root.simulatorController={get ready(){return Boolean(viewport)&&phase!=='loading';},get running(){return ['running','replaying'].includes(phase);},play(){if(phase==='paused')q('pause').click();else if(importedRecording)q('replay').click();else void run();},pause(){if(['running','replaying'].includes(phase))q('pause').click();},step,reset,setSpeed(value){playbackSpeed=value;}};
  root.taskLab={ getConfiguration:configuration,getScene:()=>taskScene(settings()),getRecord:()=>record,getCurrentFrame:()=>currentFrame,get scene(){return viewport?.scene;}, get currentPose(){return currentFrame?.robot;},render:()=>viewport?.render(),setVisualModel:(id)=>models?.select(id),reset,loadRecording };
  fields.forEach((input)=>input.addEventListener('input',notifySettings));
  root.querySelectorAll('[data-task-test]').forEach((button)=>button.addEventListener('click',()=>{task=button.dataset.taskTest;root.querySelectorAll('[data-task-test]').forEach((b)=>b.setAttribute('aria-pressed',String(b===button)));q('scene-title').textContent=task==='transport'?'Wheeled transport':'Floor pickup';q('object-note').textContent=task==='transport'?'A four-wheel suitcase is pulled by a compliant tow. Wheels and floor contact are computed by MuJoCo.':'A free object starts on the floor. The guided hand approaches it, then applies a bounded lifting force.';q('distance-label').textContent=task==='transport'?'Destination distance':'Object forward position';notifySettings();}));
  root.querySelectorAll('[data-task-position]').forEach((button)=>button.addEventListener('click',()=>{root.querySelector('[data-task-input="offset"]').value={left:.4,centre:0,right:-.4}[button.dataset.taskPosition];notifySettings();}));
  root.querySelectorAll('[data-task-camera]').forEach((button)=>button.addEventListener('click',()=>{viewport?.camera(button.dataset.taskCamera);root.querySelectorAll('[data-task-camera]').forEach((b)=>b.setAttribute('aria-pressed',String(b===button)));}));
  root.querySelectorAll('[data-task-zoom]').forEach((button)=>button.addEventListener('click',()=>viewport?.zoom(button.dataset.taskZoom)));
  root.querySelectorAll('[data-task-overlay]').forEach((input)=>input.addEventListener('change',()=>viewport?.overlay(input.dataset.taskOverlay,input.checked)));
  q('run').addEventListener('click',run);q('step').addEventListener('click',step);q('reset').addEventListener('click',reset);q('export').addEventListener('click',download);
  q('pause').addEventListener('click',()=>{if(['running','replaying'].includes(phase)){cancelAnimationFrame(raf);phase='paused';state(`${record.engine.id} · paused`);controls();}else if(phase==='paused'){phase=importedRecording||playhead<record.frames.length-1?'replaying':'running';state(`${record.engine.id} · ${phase==='running'?'running guided task':'replaying measured trace'}`);startAnimation();}});
  q('replay').addEventListener('click',()=>{if(!record?.frames.length)return;cancelAnimationFrame(raf);playhead=0;phase='replaying';state(`${record.engine.id} · replaying measured trace`);startAnimation();});
  q('timeline').addEventListener('input',()=>{if(!record?.frames.length)return;cancelAnimationFrame(raf);phase='paused';playhead=Math.min(record.frames.length-1,Number(q('timeline').value));showFrame(record.frames[playhead]);state(`${record.engine.id} · inspecting measured trace`);drawChart();controls();});
  q('chart-metric').addEventListener('change',drawChart);
  q('use-mujoco').addEventListener('click',()=>root.dispatchEvent(new CustomEvent('tasklab:request-engine',{detail:{id:'mujoco'}})));
  root.addEventListener('tasklab:engine',(event)=>{selectedEngine={...event.detail};q('execution-note').textContent=selectedEngine.id==='mujoco'?'Object dynamics run locally in your browser. The robot follows a guided trajectory.':`${selectedEngine.name} configuration preview. Export the setup and use its own environment; the task scene does not run this engine.`;q('use-mujoco').hidden=selectedEngine.id==='mujoco';reset();root.dispatchEvent(new CustomEvent('tasklab:config',{detail:configuration()}));});
  root.addEventListener('tasklab:model',(event)=>{const id=event.detail.id;if(models)models.select(id);});
  root.addEventListener('tasklab:recording',(event)=>loadRecording(event.detail.record??event.detail));
  q('model').replaceChildren(...TASK_ROBOT_MODELS.map((m)=>{const o=document.createElement('option');o.value=m.id;o.textContent=m.label;return o;}));
  q('model').addEventListener('change',()=>{visualId=q('model').value;models?.select(visualId);if(record)record.visualModel={id:visualId,note:'Appearance only; demonstration dynamics unchanged.'};root.dispatchEvent(new CustomEvent('tasklab:config',{detail:configuration()}));});
  const ready=(async()=>{
    try {const response=await fetch(new URL('./humanoid-initial-pose.json',import.meta.url));if(!response.ok)throw new Error('The Calvin illustration could not be loaded.');initial=await response.json();calvin=createCalvinIllustration(initial);viewport=createScene(q('view'),p,poseModels);viewport.robot.add(calvin.model);
      models=createTaskRobotModels({scene:viewport.scene,calvin:calvin.model,onState:({status,message,id,record:modelRecord})=>{q('model-state').replaceChildren(document.createTextNode(message));if(modelRecord?.licence){const a=document.createElement('a');a.href=modelRecord.licencePath;a.textContent=modelRecord.licence;const source=document.createElement('a');source.href=modelRecord.source;source.textContent=modelRecord.authors;q('model-state').append(document.createTextNode(' Geometry: '),source,document.createTextNode(' · '),a);}if(status==='ready'){visualId=id;q('model').value=id;poseModels(currentFrame?.robot??taskPose(p,0));viewport.render();}}});
      preview();q('view').addEventListener('webglcontextlost',(event)=>{event.preventDefault();cancel();phase='error';viewport=null;state('WebGL context lost · reload to restore');q('error').hidden=false;q('error').textContent='The browser lost the 3D context. Reload this page to restore the laboratory.';controls();},true);
      root.dispatchEvent(new CustomEvent('tasklab:ready',{detail:root.taskLab}));controls();
    }catch(error){phase='error';state('3D task scene unavailable');q('view').textContent=`The 3D scene could not start: ${error.message} You can still edit and export a configuration or read the simulator profiles.`;q('error').textContent=error.message;q('error').hidden=false;controls();}
  })();
  root.taskLab.ready=ready;
  notifySettings();
  window.addEventListener('resize',drawChart);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&phase==='running'){cancelAnimationFrame(raf);phase='paused';state('MuJoCo · paused while the page is hidden');controls();}});
  return root.taskLab;
}

for(const root of document.querySelectorAll('[data-task-lab]'))initTaskLab(root);
