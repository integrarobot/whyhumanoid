import * as THREE from './vendor/three/three.module.min.js';

// Shared Z-up navigation. Camera movement never edits a robot or its simulation state.
export function attachSimulatorCamera(camera, canvas, { target = [0, 0, .8], position = [3, -3.7, 2.4], changed = () => {}, minDistance = .2, maxDistance = 30 } = {}) {
  const centre = new THREE.Vector3(...target), home = centre.clone();
  const initial = new THREE.Vector3(...position).sub(centre);
  const start = { distance:initial.length(), azimuth:Math.atan2(initial.x, initial.y), elevation:Math.asin(initial.z / initial.length()) };
  let distance = start.distance, azimuth = start.azimuth, elevation = start.elevation;
  const pointers = new Map(), controller = new AbortController(), options = { signal:controller.signal };
  function update() {
    camera.position.set(centre.x + distance * Math.cos(elevation) * Math.sin(azimuth), centre.y + distance * Math.cos(elevation) * Math.cos(azimuth), centre.z + distance * Math.sin(elevation));
    camera.lookAt(centre); camera.updateMatrixWorld(); changed();
  }
  function zoom(factor) { distance = THREE.MathUtils.clamp(distance * factor, minDistance, maxDistance); update(); }
  function pan(dx, dy) {
    camera.updateMatrixWorld();
    const scale = 2 * distance * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, canvas.clientHeight);
    centre.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), -dx * scale);
    centre.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), dy * scale); update();
  }
  function fit() { centre.copy(home); ({ distance, azimuth, elevation } = start); update(); }
  function preset(id) {
    centre.copy(home); distance = start.distance;
    if (id === 'top') { azimuth = Math.PI; elevation = Math.PI / 2 - .001; }
    else if (id === 'side') { azimuth = Math.PI; elevation = .05; }
    else { azimuth = start.azimuth; elevation = start.elevation; }
    update();
  }
  function gesture() {
    const values = [...pointers.values()];
    return { x:values.reduce((v,p) => v+p.x, 0)/values.length, y:values.reduce((v,p) => v+p.y, 0)/values.length, span:values.length > 1 ? Math.hypot(values[1].x-values[0].x, values[1].y-values[0].y) : 0 };
  }
  canvas.style.touchAction = 'none';
  canvas.addEventListener('contextmenu', e => e.preventDefault(), options);
  canvas.addEventListener('pointerdown', e => { pointers.set(e.pointerId, { x:e.clientX, y:e.clientY, pan:e.button !== 0 || e.shiftKey }); canvas.setPointerCapture(e.pointerId); }, options);
  canvas.addEventListener('pointermove', e => {
    const p = pointers.get(e.pointerId); if (!p) return;
    const before = gesture(), dx = e.clientX-p.x, dy = e.clientY-p.y;
    p.x=e.clientX; p.y=e.clientY;
    if (pointers.size > 1) { const after=gesture(); pan(after.x-before.x, after.y-before.y); if (before.span > 0 && after.span > 0) zoom(before.span/after.span); }
    else if (p.pan || e.shiftKey) pan(dx,dy);
    else { azimuth -= dx*.006; elevation=THREE.MathUtils.clamp(elevation+dy*.006,-1.5,1.56); update(); }
  }, options);
  for (const event of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(event,e=>pointers.delete(e.pointerId),options);
  canvas.addEventListener('wheel',e=>{ e.preventDefault(); zoom(Math.exp(THREE.MathUtils.clamp(e.deltaY,-600,600)*.001)); },{...options,passive:false});
  canvas.addEventListener('dblclick',fit,options);
  const api = { fit, preset, zoom, render:update, saveHome() { Object.assign(start,{distance,azimuth,elevation});home.copy(centre); }, follow(next) { const n=new THREE.Vector3(...next); centre.add(n.clone().sub(home)); home.copy(n); update(); }, getState:()=>({ target:centre.toArray(), position:camera.position.toArray(), distance, azimuth, elevation }), dispose:()=>controller.abort() };
  canvas.simulatorCamera=api; update(); return api;
}
