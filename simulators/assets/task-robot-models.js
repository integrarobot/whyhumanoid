import * as THREE from './vendor/three/three.module.min.js';
import { GLTFLoader } from './vendor/three/addons/GLTFLoader.js';

// The same nine humanoid identities as tools/robot-model-explorer.json. These are visual assets,
// not the masses, actuators, collisions or controllers of the named hardware.
const DATASET = 'https://huggingface.co/datasets/codepawl/open-robots-glb';
export const TASK_ROBOT_MODELS = Object.freeze([
  { id: 'calvin', label: 'Calvin', licence: null, authors: 'Why Humanoid? illustration of Wandercraft Calvin', source: '/humanoids/wandercraft-calvin-40-97/' },
  { id: 'limx_luna', label: 'LimX Luna', licence: 'Apache-2.0', authors: 'LimX Dynamics' },
  { id: 'unitree_h1_2', label: 'Unitree H1-2', licence: 'BSD-3-Clause', authors: '2016-2022 HangZhou YuShu TECHNOLOGY CO.,LTD. ("Unitree Robotics")' },
  { id: 'unitree_h2', label: 'Unitree H2', licence: 'BSD-3-Clause', authors: '2016-2022 HangZhou YuShu TECHNOLOGY CO.,LTD. ("Unitree Robotics")' },
  { id: 'limx_oli', label: 'LimX Oli', licence: 'Apache-2.0', authors: 'LimX Dynamics' },
  { id: 'bxi_elf2', label: 'BXI Elf2', licence: 'Apache-2.0', authors: 'BXI Robotics' },
  { id: 'unitree_r1', label: 'Unitree R1', licence: 'BSD-3-Clause', authors: '2016-2022 HangZhou YuShu TECHNOLOGY CO.,LTD. ("Unitree Robotics")' },
  { id: 'ergocub_sn003', label: 'IIT ergoCub', licence: 'BSD-3-Clause', authors: '2022, iCub Tech' },
  { id: 'bambot_v0', label: 'Bambot v0', licence: 'Apache-2.0', authors: 'Tim Qian' },
  { id: 'eve_r3', label: '1X EVE R3', licence: 'Apache-2.0', authors: '1X / Halodi' },
].map((record) => Object.freeze({ ...record, kind: 'visual', source: record.source ?? `${DATASET}/tree/89daf169ecc8ccefdc22c2bb44b78a7e37ae9bc9/preview/${record.id}`, licencePath: record.licence ? `/simulators/assets/models/${record.id}/LICENSE.txt` : null })));

function disposeObject(object) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  object.traverse((node) => {
    if (node.geometry) geometries.add(node.geometry);
    for (const material of Array.isArray(node.material) ? node.material : node.material ? [node.material] : []) {
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  for (const texture of textures) { texture.source?.data?.close?.(); texture.dispose(); }
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
  object.removeFromParent();
}

function motionAngle(name, { crouch = 0, walk = 0, reach = 0 } = {}) {
  const side = /(?:^|_)left(?:_|$)|^l_/.test(name) ? 1 : -1;
  if (/hip.*(?:pitch|_y(?:_|$))/.test(name)) return -1.05 * crouch + walk * side;
  if (/knee/.test(name)) return 2.1 * crouch + .4 * Math.abs(walk);
  if (/ankle.*(?:pitch|_y(?:_|$))/.test(name)) return -1.05 * crouch - .5 * walk * side;
  if (/waist.*(?:pitch|_y(?:_|$))|torso.*pitch/.test(name)) return .5 * crouch;
  if (/shoulder.*pitch/.test(name)) return -.2 * walk * side - .55 * reach;
  if (/elbow/.test(name)) return .3 * reach;
  return 0;
}

/** Local, lazy visual skins for the task lab. World coordinates are Z-up; translation is in metres.
 * follow() accepts {position:[x,y,z], yaw, joints:{crouch,walk,reach,hand}}. Joint motion illustrates
 * the phase and stays within the supplied description's limits. It is not a calibrated IK solution.
 * The caller owns Calvin's geometry and animation; this module only manages its visibility.
 */
export function createTaskRobotModels({ scene, calvin, onState = () => {} }) {
  const loader = new GLTFLoader();
  const stage = new THREE.Group();
  stage.name = 'task-visual-model';
  scene.add(stage);
  let serial = 0, pending = null, selected = 'calvin', loaded = null, bindings = [], groundMeshes = [], arm = [], tip = null;
  let lastPose = { position: [0, 0, 0], yaw: 0, joints: {} };
  let disposed = false;
  const groundBox = new THREE.Box3(), jointPosition = new THREE.Vector3(), tipPosition = new THREE.Vector3();
  const targetPosition = new THREE.Vector3(), axisWorld = new THREE.Vector3(), toTip = new THREE.Vector3(), toTarget = new THREE.Vector3(), cross = new THREE.Vector3(), worldRotation = new THREE.Quaternion();

  const report = (status, record, message) => onState({ status, id: record.id, label: record.label, record, message });
  const clear = () => {
    bindings = []; groundMeshes = []; arm = []; tip = null;
    if (loaded) disposeObject(loaded);
    loaded = null;
  };

  function follow(pose = {}) {
    lastPose = { ...lastPose, ...pose };
    if (!loaded) return;
    const position = lastPose.position ?? [0, 0, 0];
    const crouch = THREE.MathUtils.clamp(Number(lastPose.joints?.crouch) || 0, 0, 1);
    stage.position.set(Number(position[0]) || 0, Number(position[1]) || 0, Number(position[2]) || 0);
    stage.rotation.z = Number(lastPose.yaw) || 0;
    const params = { ...lastPose.joints, crouch };
    for (const item of bindings) {
      let requested = motionAngle(item.name, params);
      if (/knee/.test(item.name) && item.upper < .3 && item.lower < -1) requested = -requested;
      if (/hip.*pitch/.test(item.name) && /^(?:l|r)_/.test(item.name) && selected === 'ergocub_sn003') requested = -requested;
      const angle = THREE.MathUtils.clamp(requested, item.lower, item.upper);
      item.angle = angle;
      item.node.quaternion.copy(item.rest).multiply(item.turn.setFromAxisAngle(item.axis, angle));
    }
    // Keep the visual feet/wheels on the ground after illustrative crouch. No contact force is inferred.
    stage.updateWorldMatrix(true, true);
    if (groundMeshes.length) {
      let minimum = Infinity;
      for (const mesh of groundMeshes) minimum = Math.min(minimum, groundBox.setFromObject(mesh).min.z);
      if (Number.isFinite(minimum)) { stage.position.z += (Number(position[2]) || 0) - minimum; stage.updateWorldMatrix(true, true); }
    }
    // Bounded cyclic-coordinate descent on the supplied description's visual joint hierarchy.
    // It gives a visible reach toward the guided hand, not a physical grasp or a calibrated robot controller.
    const hand = lastPose.joints?.hand;
    if (tip && arm.length && Array.isArray(hand) && hand.length === 3 && hand.every(Number.isFinite)) {
      targetPosition.fromArray(hand);
      for (let pass = 0; pass < 10; pass++) {
        tip.getWorldPosition(tipPosition);
        if (tipPosition.distanceToSquared(targetPosition) < .0004) break;
        for (let i = arm.length - 1; i >= 0; i--) {
          const item = arm[i];
          item.node.getWorldPosition(jointPosition);
          item.node.getWorldQuaternion(worldRotation);
          axisWorld.copy(item.axis).applyQuaternion(worldRotation).normalize();
          tip.getWorldPosition(tipPosition);
          toTip.subVectors(tipPosition, jointPosition).addScaledVector(axisWorld, -toTip.dot(axisWorld));
          toTarget.subVectors(targetPosition, jointPosition).addScaledVector(axisWorld, -toTarget.dot(axisWorld));
          if (toTip.lengthSq() < 1e-8 || toTarget.lengthSq() < 1e-8) continue;
          toTip.normalize(); toTarget.normalize();
          const change = Math.atan2(axisWorld.dot(cross.crossVectors(toTip, toTarget)), THREE.MathUtils.clamp(toTip.dot(toTarget), -1, 1));
          item.angle = THREE.MathUtils.clamp(item.angle + THREE.MathUtils.clamp(change, -.35, .35), item.lower, item.upper);
          item.node.quaternion.copy(item.rest).multiply(item.turn.setFromAxisAngle(item.axis, item.angle));
          item.node.updateWorldMatrix(true, true);
        }
      }
      tip.getWorldPosition(tipPosition);
      loaded.userData.visualHandErrorM = tipPosition.distanceTo(targetPosition);
    }
  }

  async function select(id) {
    if (disposed) return false;
    const record = TASK_ROBOT_MODELS.find((model) => model.id === id);
    if (!record) throw new Error('That visual robot model is not available.');
    const mine = ++serial;
    pending?.abort();
    pending = null;
    selected = id;
    clear();
    calvin.visible = id === 'calvin';
    if (id === 'calvin') {
      report('ready', record, 'Calvin illustration · guided teaching model.');
      return true;
    }
    report('loading', record, `Loading ${record.label} geometry…`);
    const controller = pending = new AbortController();
    const folder = new URL(`./models/${record.id}/`, import.meta.url);
    try {
      const responses = await Promise.all([
        fetch(new URL(`${record.id}.glb`, folder), { signal: controller.signal }),
        fetch(new URL('joints.json', folder), { signal: controller.signal }),
      ]);
      if (responses.some((response) => !response.ok)) throw new Error('Model assets could not be loaded.');
      const [buffer, metadata] = await Promise.all([responses[0].arrayBuffer(), responses[1].json()]);
      if (mine !== serial || disposed) return false;
      const gltf = await loader.parseAsync(buffer, folder.href);
      if (mine !== serial || disposed) { disposeObject(gltf.scene); return false; }
      const object = gltf.scene;
      object.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(object);
      const size = box.getSize(new THREE.Vector3());
      if (!(size.y > .05 && Number.isFinite(size.y))) { disposeObject(object); throw new Error('Model geometry has no usable height.'); }
      const group = new THREE.Group();
      const scale = 1.6 / size.y;
      group.rotation.x = Math.PI / 2;
      group.scale.setScalar(scale);
      object.position.x -= (box.min.x + box.max.x) / 2;
      object.position.z -= (box.min.z + box.max.z) / 2;
      object.position.y -= box.min.y;
      group.add(object);
      bindings = (metadata.joints ?? []).filter((joint) => joint.type === 'revolute' || joint.type === 'continuous').flatMap((joint) => {
        const node = object.getObjectByName(joint.node);
        if (!node || !Array.isArray(joint.axis) || joint.axis.length !== 3) return [];
        const axis = new THREE.Vector3().fromArray(joint.axis).normalize();
        if (axis.lengthSq() < .9) return [];
        return [{ node, child: joint.child, name: joint.name.toLowerCase(), axis, rest: node.quaternion.clone(), turn: new THREE.Quaternion(), lower: Number.isFinite(joint.lower) ? joint.lower : -Math.PI, upper: Number.isFinite(joint.upper) ? joint.upper : Math.PI }];
      });
      loaded = group;
      stage.add(group);
      stage.position.set(0, 0, 0); stage.rotation.z = 0; stage.updateWorldMatrix(true, true);
      object.traverse((node) => {
        if (!node.isMesh) return;
        const bounds = new THREE.Box3().setFromObject(node);
        if (bounds.min.z < .12 && bounds.max.z < .38) groundMeshes.push(node);
      });
      arm = bindings.filter((item) => /(?:^|_)right(?:_|$)|(?:^|_)r(?:_|$)/.test(item.name)
        && /shoulder|shld|elbow|elb|wrist|^r_(?:rotation|pitch)/.test(item.name));
      if (arm.length) {
        const last = arm.at(-1), palm = object.getObjectByName(last.child) ?? last.node;
        const bounds = new THREE.Box3().setFromObject(palm);
        if (!bounds.isEmpty()) {
          tip = new THREE.Object3D(); tip.name = 'task-visual-hand-target';
          tip.position.copy(palm.worldToLocal(bounds.getCenter(new THREE.Vector3()))); palm.add(tip);
        }
      }
      pending = null;
      follow(lastPose);
      report('ready', record, `${record.label} visual · normalized to 1.6 m. Illustrative reach; the physical controller is unchanged.`);
      return true;
    } catch (error) {
      if (mine !== serial || disposed || controller.signal.aborted) return false;
      pending = null;
      clear();
      report('error', record, `${record.label} could not be loaded. Choose Calvin or try this model again.`);
      return false;
    }
  }

  return {
    select, follow,
    get selected() { return selected; },
    get diagnostics() { return { id: selected, rendered: selected === 'calvin' || !!loaded, visualHandErrorM: loaded?.userData.visualHandErrorM ?? null, scope: 'Visual reach only; no physical grasp, balance or model-specific dynamics.' }; },
    dispose() { disposed = true; ++serial; pending?.abort(); clear(); stage.removeFromParent(); calvin.visible = true; },
  };
}
