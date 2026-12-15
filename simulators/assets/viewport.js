import { attachSimulatorCamera } from "./simulator-camera.js?v=3.0.0";
import * as THREE from "./vendor/three/three.module.min.js";
import { halfCubeSize } from "./ramp.js";

function borderedBox(length, width, height, color, border) {
  const geometry = new THREE.BoxGeometry(length, width, height);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color, roughness: 0.55, metalness: 0.32,
  }));
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry),
    new THREE.LineBasicMaterial({ color: border, transparent: true, opacity: 0.85 })));
  return mesh;
}

export function createViewport(mount) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x0a1520);
  mount.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0a1520, 6, 12);
  const camera = new THREE.PerspectiveCamera(35, 2, 0.1, 30);
  camera.up.set(0, 0, 1);
  camera.position.set(3.3, -4.0, 2.85);
  camera.lookAt(0, 0, 0.91);
  scene.add(new THREE.HemisphereLight(0xbdeeff, 0x273c54, 2.3));
  const light = new THREE.DirectionalLight(0xfff0d5, 3);
  light.position.set(-1.6, -2.5, 5);
  scene.add(light);
  const grid = new THREE.GridHelper(12, 48, 0x456a7e, 0x203f52);
  grid.rotation.x = Math.PI / 2;
  scene.add(grid);

  const ramp = borderedBox(3, .8, .1, 0x244356, 0x7db4c6);
  ramp.position.z = 1.1;
  scene.add(ramp);
  const bars = [];
  for (let x = -1.4; x <= 1.401; x += .1) {
    const near = Math.abs(Math.round(x * 10) % 5) < .1;
    const length = near ? .13 : .065;
    bars.push(x, -.39, .051, x, -.39 + length, .051);
  }
  bars.push(-1.45, 0, .051, 1.45, 0, .051);
  const ruler = new THREE.BufferGeometry();
  ruler.setAttribute("position", new THREE.Float32BufferAttribute(bars, 3));
  ramp.add(new THREE.LineSegments(ruler, new THREE.LineBasicMaterial({ color: 0x739aac })));

  const cube = borderedBox(2 * halfCubeSize, 2 * halfCubeSize, 2 * halfCubeSize, 0xe6a95f, 0xffead2);
  scene.add(cube);
  const trailPositions = new Float32Array(3 * 601);
  const trailGeometry = new THREE.BufferGeometry();
  trailGeometry.setAttribute("position", new THREE.BufferAttribute(trailPositions, 3)
    .setUsage(THREE.DynamicDrawUsage));
  const trail = new THREE.Line(trailGeometry, new THREE.LineBasicMaterial({ color: 0x71f6e4 }));
  trailGeometry.setDrawRange(0, 0);
  trail.frustumCulled = false;
  scene.add(trail);

  function render() { renderer.render(scene, camera); }
  mount.simulatorCamera=attachSimulatorCamera(camera,renderer.domElement,{target:[0,0,.91],position:[3.3,-4,2.85],changed:render});
  new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = mount;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.fov = camera.aspect < 1 ? 49 : 35;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render();
  }).observe(mount);
  return {
    update(sceneData, frames) {
      ramp.rotation.y = sceneData.theta;
      const frame = frames.at(-1);
      cube.position.fromArray(frame?.position ?? sceneData.position);
      if (frame) cube.quaternion.fromArray(frame.quaternionXyzw);
      else cube.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), sceneData.theta);
      frames.forEach(({ position }, index) => trailPositions.set(position, index * 3));
      trailGeometry.attributes.position.needsUpdate = true;
      trailGeometry.setDrawRange(0, frames.length);
      render();
    },
  };
}
