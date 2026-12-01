// Anatomy of a humanoid (/components/#anatomy, tools/anatomy-view.mjs). A 3D whole body and an enlarged rotary joint,
// drawn with the locally hosted three.js (MIT, /simulators/assets/vendor/three/). Original, generic presentation
// geometry: no particular robot, no dimensions, no bill of materials, no gear ratio or other figure.
//
// The HTML already holds every area and part, their links and explanations, and two 2D drawings; this module adds
// the 3D view and keeps the controls in sync. If WebGL is missing or lost, the 2D drawings stay, the status says the
// 3D view is unavailable, and the area buttons and drawing zones keep working.
//
// Rendering is on demand: a frame is drawn after a change, and a loop runs only while a transition or the joint motion
// is playing, and only while the view is on screen and the tab is visible. prefers-reduced-motion makes transitions
// instant. Touch: a tap selects, a horizontal drag rotates, vertical swipes keep scrolling the page.

const root = document.getElementById('anatomy');
const section = document.getElementById('explore');

const $ = (sel, el = root) => el.querySelector(sel);
const $$ = (sel, el = section) => Array.from(el.querySelectorAll(sel));
const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- State shared by the 2D and 3D views.
const DEFAULTS = { mode: 'body', body: 'perception', joint: 'motor', casing: true, explode: 0, playing: false, view: 'three' };
const state = { ...DEFAULTS };
const listeners = [];
const onChange = (fn) => listeners.push(fn);
function set(patch) { Object.assign(state, patch); listeners.forEach((fn) => fn(state)); }
const selected = () => (state.mode === 'body' ? state.body : state.joint);

function bindHtml() {
  const modes = $('[data-an-modes]');
  if (modes) modes.hidden = false;
  $$('[data-an-mode]').forEach((b) => b.addEventListener('click', () => set({ mode: b.dataset.anMode, playing: false })));
  $$('.hx-b').forEach((b) => b.addEventListener('click', () => set(b.dataset.mode === 'joint' ? { mode: 'joint', joint: b.dataset.area } : { mode: 'body', body: b.dataset.area })));
  // 2D drawing zones select too (also the fallback when 3D is unavailable).
  $$('.hx-z').forEach((z) => z.addEventListener('click', () => {
    const joint = !!z.closest('[data-an-static-mode="joint"]');
    set(joint ? { joint: z.dataset.area } : { body: z.dataset.area });
    const b = section.querySelector(`.hx-b[data-mode="${joint ? 'joint' : 'body'}"][data-area="${z.dataset.area}"]`);
    if (b) b.focus({ preventScroll: true });
  }));
  onChange(syncHtml);
  syncHtml(state);
}
function syncHtml(s) {
  $$('[data-an-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.anMode === s.mode)));
  $$('[data-an-parts]').forEach((g) => { g.hidden = g.dataset.anParts !== s.mode; });
  $$('[data-an-static-mode]').forEach((g) => { g.hidden = g.dataset.anStaticMode !== s.mode; });
  const sel = selected();
  $$('.hx-b').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === s.mode && b.dataset.area === sel)));
  $$('.hx-p').forEach((p) => { p.hidden = !(p.dataset.mode === s.mode && p.dataset.area === sel); });
  $$('.hx-z').forEach((z) => { const joint = !!z.closest('[data-an-static-mode="joint"]'); z.classList.toggle('on', (joint ? 'joint' : 'body') === s.mode && z.dataset.area === sel); });
  const casing = $('[data-an-casing]');
  if (casing) { casing.setAttribute('aria-pressed', String(s.casing)); casing.textContent = s.casing ? 'Casing on' : 'Casing off'; }
  const ex = $('[data-an-explode]');
  if (ex) { ex.value = String(Math.round(s.explode * 100)); ex.setAttribute('aria-valuetext', s.explode ? `Exploded ${Math.round(s.explode * 100)}%` : 'Assembled'); }
  const play = $('[data-an-play]');
  if (play) { play.hidden = s.mode !== 'joint'; play.setAttribute('aria-pressed', String(s.playing)); play.textContent = s.playing ? 'Pause motion' : 'Play motion'; }
  $$('[data-an-view-preset]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.anViewPreset === s.view)));
}
function status(text) { const el = $('[data-an-status]'); if (el) el.textContent = text; }
function fallback(text) {
  const view = $('[data-an-view]'); if (view) view.hidden = true;
  const st = $('[data-an-static]'); if (st) st.hidden = false;
  const tools = $('[data-an-tools]'); if (tools) tools.hidden = true;
  status(text);
  window.__whAnatomy = { ready: false, fallback: true, state: () => ({ ...state }) };
}

// ---- 3D.
async function start() {
  bindHtml();
  const canvas = $('[data-an-canvas]');
  let probeCtx = null;
  // three.js r180 needs WebGL 2.
  try { probeCtx = canvas.getContext('webgl2'); } catch { probeCtx = null; }
  if (!probeCtx) { fallback('3D view unavailable: this browser did not provide WebGL 2. Showing the 2D drawing; every area, link and explanation still works.'); return; }
  const THREE = await import(root.dataset.three);
  const scene3d = buildScene(THREE, canvas);
  window.__whAnatomy = scene3d.api;
}

function buildScene(THREE, canvas) {
  const view = $('[data-an-view]');
  const label = $('[data-an-label]');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); } catch (e) { throw new Error('WebGL renderer could not start'); }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  view.hidden = false;
  $('[data-an-static]').hidden = true;
  $('[data-an-tools]').hidden = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
  scene.add(new THREE.HemisphereLight(0xeae6dd, 0x16181b, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2.5, 4, 3.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffba5e, 0.6); rim.position.set(-3, 2, -2.5); scene.add(rim);

  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };
  const COLORS = { shell: 0x3a4146, limb: 0x30363b, joint: 0x23272b, module: 0x5a6167, sensor: 0xaf7136, cell: 0x6c7278, board: 0x2f6b4f, metal: 0x8d9298, gear: 0x9a8f7e, signal: 0xffba5e };
  const HILITE = new THREE.Color(0xf0a23b);
  const mat = (color, extra = {}) => keep(new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.55, transparent: true, opacity: 1, ...extra }));
  const edgesMat = keep(new THREE.LineBasicMaterial({ color: 0xb4a998, transparent: true, opacity: 0.28 }));
  const pickables = [];
  const named = new Map();
  // A mesh with an area (selectable meaning), a role (shell, structure, module) and its own material.
  function mesh(geo, color, { area = null, role = 'structure', name = null, edges = true } = {}) {
    keep(geo);
    const m = new THREE.Mesh(geo, mat(color));
    m.userData = { area, role, base: new THREE.Color(color) };
    if (edges) { const e = new THREE.LineSegments(keep(new THREE.EdgesGeometry(geo, 30)), edgesMat); m.add(e); }
    if (name) named.set(name, m);
    return m;
  }
  // Invisible, generous hit volumes: selection never depends on a thin mesh.
  function hit(geo, area, parent) {
    keep(geo);
    const h = new THREE.Mesh(geo, keep(new THREE.MeshBasicMaterial({ visible: false })));
    geo.computeBoundingBox();
    const size = geo.boundingBox.getSize(new THREE.Vector3());
    h.userData = { area, hit: true, vol: size.x * size.y * size.z };
    parent.add(h); pickables.push(h);
    return h;
  }
  // An exploding group: its home position and the direction it moves along when the view explodes.
  const exploding = [];
  function part(parent, home, dir, name) {
    const g = new THREE.Group(); g.position.copy(home); g.userData = { home: home.clone(), dir: dir.clone() };
    parent.add(g); exploding.push(g); if (name) named.set(name, g);
    return g;
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---------------- Whole body (about 1.7 units tall, standing on y = 0, facing +z).
  const body = new THREE.Group(); scene.add(body);
  const torso = part(body, V(0, 1.2, 0), V(0, 0, 0), 'torso');
  torso.add(mesh(new THREE.BoxGeometry(0.42, 0.5, 0.2), COLORS.shell, { role: 'shell', name: 'torsoShell' }));
  const cover = part(body, V(0, 1.2, 0.115), V(0, 0, 0.55), 'torsoCover');
  cover.add(mesh(new THREE.BoxGeometry(0.4, 0.46, 0.025), COLORS.shell, { role: 'shell', name: 'torsoCover' }));
  // Compute module, upper chest.
  const compute = part(body, V(0, 1.33, 0.02), V(0, 0.15, 0.36), 'compute');
  compute.add(mesh(new THREE.BoxGeometry(0.26, 0.12, 0.08), COLORS.board, { area: 'compute', role: 'module', name: 'computeModule' }));
  for (let i = 0; i < 3; i += 1) { const c = mesh(new THREE.BoxGeometry(0.05, 0.05, 0.015), COLORS.metal, { area: 'compute', role: 'module', edges: false }); c.position.set(-0.08 + i * 0.08, 0, 0.045); compute.add(c); }
  hit(new THREE.BoxGeometry(0.34, 0.18, 0.26), 'compute', compute);
  // Battery pack, lower torso: a block of cells.
  const battery = part(body, V(0, 1.08, 0.02), V(0, -0.12, 0.36), 'battery');
  for (let r = 0; r < 2; r += 1) for (let c = 0; c < 5; c += 1) { const cell = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 16), COLORS.cell, { area: 'energy', role: 'module', edges: false }); cell.rotation.z = Math.PI / 2; cell.position.set(0, -0.035 + r * 0.07, 0); cell.position.x = -0.12 + c * 0.06; cell.rotation.z = 0; cell.position.y = -0.035 + r * 0.07; battery.add(cell); }
  battery.add(mesh(new THREE.BoxGeometry(0.32, 0.16, 0.09), COLORS.module, { area: 'energy', role: 'module', name: 'batteryPack', edges: true }));
  named.get('batteryPack').material.opacity = 0.35;
  hit(new THREE.BoxGeometry(0.36, 0.2, 0.26), 'energy', battery);
  // Head: shell and the perception module (camera pair) at the front.
  const head = part(body, V(0, 1.6, 0), V(0, 0.35, 0.05), 'head');
  head.add(mesh(new THREE.BoxGeometry(0.2, 0.18, 0.19), COLORS.shell, { role: 'shell', name: 'headShell' }));
  const sensor = mesh(new THREE.BoxGeometry(0.16, 0.06, 0.05), COLORS.sensor, { area: 'perception', role: 'module', name: 'sensorModule' });
  sensor.position.set(0, 0.01, 0.085); head.add(sensor);
  for (const x of [-0.045, 0.045]) { const lens = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 20), 0x111316, { area: 'perception', role: 'module', edges: false }); lens.rotation.x = Math.PI / 2; lens.position.set(x, 0.01, 0.115); head.add(lens); }
  hit(new THREE.BoxGeometry(0.28, 0.26, 0.3), 'perception', head);
  // Neck and waist joints.
  const jointMesh = (r, len, axis = 'x') => { const j = mesh(new THREE.CylinderGeometry(r, r, len, 20), COLORS.joint, { area: 'motion', role: 'joint' }); if (axis === 'x') j.rotation.z = Math.PI / 2; return j; };
  const neck = part(body, V(0, 1.49, 0), V(0, 0.2, 0), 'neck'); neck.add(jointMesh(0.04, 0.06, 'y')); hit(new THREE.SphereGeometry(0.08, 10, 8), 'motion', neck);
  const pelvis = part(body, V(0, 0.9, 0), V(0, -0.1, 0), 'pelvis');
  pelvis.add(mesh(new THREE.BoxGeometry(0.34, 0.12, 0.19), COLORS.limb));
  const waist = jointMesh(0.05, 0.08, 'y'); waist.position.y = 0.08; pelvis.add(waist);
  // Limbs: a joint actuator at each articulation, structure between.
  function limb(parent, points, side) {
    // points: list of joint centres from the root outwards (in parent space).
    const g = part(parent, points[0], V(side * 0.35, 0, 0), null);
    points.forEach((p, i) => {
      const local = p.clone().sub(points[0]);
      const j = jointMesh(i === 0 ? 0.06 : 0.048, i === 0 ? 0.11 : 0.09); j.position.copy(local); g.add(j);
      hit(new THREE.SphereGeometry(0.085, 10, 8), 'motion', g).position.copy(local);
      if (i < points.length - 1) {
        const next = points[i + 1].clone().sub(points[0]);
        const len = local.distanceTo(next);
        const seg = mesh(new THREE.CapsuleGeometry(0.042, Math.max(0.01, len - 0.12), 4, 12), COLORS.limb);
        seg.position.copy(local.clone().add(next).multiplyScalar(0.5));
        seg.quaternion.setFromUnitVectors(V(0, 1, 0), next.clone().sub(local).normalize());
        g.add(seg);
      }
    });
    return g;
  }
  const arms = [1, -1].map((s) => {
    const g = limb(body, [V(s * 0.27, 1.39, 0), V(s * 0.29, 1.12, 0), V(s * 0.3, 0.88, 0.02)], s);
    // Hand: palm, four fingers and a thumb, at the end of the forearm.
    const hand = part(g, V(s * 0.03, -0.6, 0.02), V(s * 0.12, -0.18, 0.08), s > 0 ? 'handRight' : 'handLeft');
    hand.add(mesh(new THREE.BoxGeometry(0.06, 0.09, 0.035), COLORS.module, { area: 'manipulation', role: 'module' }));
    for (let f = 0; f < 4; f += 1) { const fi = mesh(new THREE.BoxGeometry(0.012, 0.06, 0.016), COLORS.module, { area: 'manipulation', role: 'module', edges: false }); fi.position.set(-0.022 + f * 0.015, -0.075, 0); hand.add(fi); }
    const th = mesh(new THREE.BoxGeometry(0.014, 0.045, 0.016), COLORS.module, { area: 'manipulation', role: 'module', edges: false }); th.position.set(s * -0.04, -0.02, 0.012); th.rotation.z = s * 0.5; hand.add(th);
    hit(new THREE.BoxGeometry(0.16, 0.22, 0.14), 'manipulation', hand);
    return g;
  });
  const legs = [1, -1].map((s) => {
    const g = limb(body, [V(s * 0.11, 0.84, 0), V(s * 0.12, 0.47, 0.01), V(s * 0.12, 0.1, 0)], s * 0.4);
    const foot = mesh(new THREE.BoxGeometry(0.1, 0.05, 0.24), COLORS.limb); foot.position.set(0, -0.815, 0.04); g.add(foot);
    return g;
  });
  void arms; void legs;

  // ---------------- Joint detail: an illustrative geared rotary joint on the x axis (encoder, motor, reducer, output).
  const joint = new THREE.Group(); joint.visible = false; scene.add(joint);
  const along = (x) => V(x, 0, 0);
  const encoder = part(joint, along(-0.26), along(-0.22), 'encoder');
  // The code disc turns with the motor shaft (motor-side encoder in this illustration).
  const encRot = new THREE.Group(); encRot.userData.spins = true; encoder.add(encRot); named.set('encoderSpin', encRot);
  const disc = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 40), COLORS.metal, { area: 'encoder', role: 'module', name: 'encoderDisc' }); disc.rotation.z = Math.PI / 2; encRot.add(disc);
  for (let i = 0; i < 24; i += 1) { const t = mesh(new THREE.BoxGeometry(0.014, 0.012, 0.006), 0x1a1d20, { area: 'encoder', role: 'module', edges: false }); const a = (i / 24) * Math.PI * 2; t.position.set(0.008, Math.cos(a) * 0.075, Math.sin(a) * 0.075); t.rotation.x = a; encRot.add(t); }
  const readHead = mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), COLORS.sensor, { area: 'encoder', role: 'module', name: 'readHead' }); readHead.position.set(0.025, 0.1, 0); encoder.add(readHead);
  // The signal path to the drive electronics: dashed line and board, not part of the torque path.
  const drive = part(joint, V(-0.05, 0.36, 0), V(0, 0.22, 0), 'drive');
  drive.add(mesh(new THREE.BoxGeometry(0.22, 0.03, 0.12), COLORS.board, { area: 'encoder', role: 'module', name: 'driveBoard' }));
  const signalGeo = keep(new THREE.BufferGeometry());
  const signal = new THREE.Line(signalGeo, keep(new THREE.LineDashedMaterial({ color: COLORS.signal, dashSize: 0.025, gapSize: 0.018 })));
  signal.userData = { area: 'encoder' }; joint.add(signal); named.set('signal', signal);
  const axisHit = (r, len, area, parent, x = 0) => { const h = hit(new THREE.CylinderGeometry(r, r, len, 24), area, parent); h.rotation.z = Math.PI / 2; h.position.x = x; return h; };
  axisHit(0.1, 0.06, 'encoder', encoder);
  hit(new THREE.BoxGeometry(0.06, 0.06, 0.06), 'encoder', encoder).position.set(0.025, 0.1, 0);
  hit(new THREE.BoxGeometry(0.26, 0.1, 0.16), 'encoder', drive);
  const motor = part(joint, along(-0.11), along(-0.12), 'motor');
  const stator = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 36, 1, true), COLORS.module, { area: 'motor', role: 'module', name: 'stator' }); stator.rotation.z = Math.PI / 2; stator.material.side = THREE.DoubleSide; motor.add(stator);
  const rotor = new THREE.Group(); rotor.userData.spins = true; motor.add(rotor); named.set('rotor', rotor);
  const rotorCore = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.15, 32), COLORS.metal, { area: 'motor', role: 'module', name: 'rotorCore' }); rotorCore.rotation.z = Math.PI / 2; rotor.add(rotorCore);
  for (let i = 0; i < 8; i += 1) { const mg = mesh(new THREE.BoxGeometry(0.14, 0.03, 0.012), i % 2 ? 0x8a3b2f : 0x2f4f8a, { area: 'motor', role: 'module', edges: false }); const a = (i / 8) * Math.PI * 2; mg.position.set(0, Math.cos(a) * 0.08, Math.sin(a) * 0.08); mg.rotation.x = a; rotor.add(mg); }
  for (let i = 0; i < 12; i += 1) { const coil = mesh(new THREE.BoxGeometry(0.15, 0.022, 0.03), 0xb87333, { area: 'motor', role: 'module', edges: false }); const a = (i / 12) * Math.PI * 2; coil.position.set(0, Math.cos(a) * 0.105, Math.sin(a) * 0.105); coil.rotation.x = a; motor.add(coil); }
  axisHit(0.13, 0.16, 'motor', motor);
  // The motor shaft carries the encoder disc at the back and the sun gear at the front.
  const shaft = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 16), COLORS.metal, { area: 'motor', role: 'module', name: 'shaft', edges: false }); shaft.rotation.z = Math.PI / 2; shaft.position.x = -0.04; rotor.add(shaft);
  const reducer = part(joint, along(0.06), along(0.1), 'reducer');
  const gear = (r, teeth, w, color) => { const g = new THREE.Group(); const c = mesh(new THREE.CylinderGeometry(r, r, w, 32), color, { area: 'reducer', role: 'module' }); c.rotation.z = Math.PI / 2; g.add(c); for (let i = 0; i < teeth; i += 1) { const t = mesh(new THREE.BoxGeometry(w, 0.012, 0.012), color, { area: 'reducer', role: 'module', edges: false }); const a = (i / teeth) * Math.PI * 2; t.position.set(0, Math.cos(a) * (r + 0.005), Math.sin(a) * (r + 0.005)); t.rotation.x = a; g.add(t); } return g; };
  const sun = gear(0.03, 10, 0.05, COLORS.gear); sun.userData.spins = true; reducer.add(sun); named.set('sun', sun);
  const carrier = new THREE.Group(); carrier.userData.spins = true; reducer.add(carrier); named.set('carrier', carrier);
  const planets = [0, 1, 2].map((i) => { const p = gear(0.033, 11, 0.05, COLORS.gear); const a = (i / 3) * Math.PI * 2; p.position.set(0, Math.cos(a) * 0.066, Math.sin(a) * 0.066); carrier.add(p); return p; });
  const ring = mesh(new THREE.TorusGeometry(0.115, 0.012, 10, 48), COLORS.metal, { area: 'reducer', role: 'module', name: 'ringGear' }); ring.rotation.y = Math.PI / 2; reducer.add(ring);
  axisHit(0.13, 0.07, 'reducer', reducer);
  const output = part(joint, along(0.16), along(0.26), 'output');
  const flange = new THREE.Group(); flange.userData.spins = true; output.add(flange); named.set('flange', flange);
  const plate = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 40), COLORS.metal, { area: 'output', role: 'module', name: 'flangePlate' }); plate.rotation.z = Math.PI / 2; flange.add(plate);
  for (let i = 0; i < 6; i += 1) { const b = mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.034, 10), 0x1a1d20, { area: 'output', role: 'module', edges: false }); const a = (i / 6) * Math.PI * 2; b.rotation.z = Math.PI / 2; b.position.set(0, Math.cos(a) * 0.085, Math.sin(a) * 0.085); flange.add(b); }
  const link = mesh(new THREE.BoxGeometry(0.05, 0.36, 0.07), COLORS.limb, { area: 'output', role: 'module', name: 'link' }); link.position.set(0.05, 0.16, 0); flange.add(link);
  const bearing = mesh(new THREE.TorusGeometry(0.125, 0.01, 8, 40), COLORS.gear, { area: 'output', role: 'module', name: 'bearing' }); bearing.rotation.y = Math.PI / 2; bearing.position.x = -0.02; output.add(bearing);
  axisHit(0.13, 0.05, 'output', output, -0.005);
  hit(new THREE.BoxGeometry(0.07, 0.38, 0.09), 'output', output).position.set(0.05, 0.16, 0);
  // Housing: two halves that open along z when the view explodes; hidden with the casing off.
  const housing = [1, -1].map((s) => {
    const h = part(joint, V(-0.04, 0, 0), V(0, 0, s * 0.3), s > 0 ? 'housingFront' : 'housingBack');
    const geo = new THREE.CylinderGeometry(0.15, 0.15, 0.46, 40, 1, true, s > 0 ? 0 : Math.PI, Math.PI);
    const m = mesh(geo, COLORS.shell, { role: 'shell', name: s > 0 ? 'housingFrontMesh' : 'housingBackMesh' }); m.rotation.z = Math.PI / 2; m.material.side = THREE.DoubleSide; h.add(m);
    return h;
  });
  void housing;

  // ---------------- Camera, selection, explode, casing, motion.
  const VIEWS = { body: { target: V(0, 0.9, 0), radius: 3.25, three: [0.62, 1.38], front: [0, 1.45], side: [Math.PI / 2, 1.45] }, joint: { target: V(0, 0.08, 0), radius: 1.35, three: [0.75, 1.15], front: [Math.PI / 2, 1.4], side: [0, 1.4] } };
  const cam = { theta: 0.62, phi: 1.38, radius: 3.25, target: V(0, 0.9, 0) };
  const camTo = { ...cam, target: cam.target.clone() };
  let explodeNow = 0;
  let angle = 0;
  let renders = 0;
  let running = false;
  let onScreen = true;
  let last = 0;

  function applyCamera() {
    const sp = Math.sin(cam.phi);
    camera.position.set(cam.target.x + cam.radius * sp * Math.sin(cam.theta), cam.target.y + cam.radius * Math.cos(cam.phi), cam.target.z + cam.radius * sp * Math.cos(cam.theta));
    camera.lookAt(cam.target);
  }
  // Framing: the camera looks at the centre of everything the current view draws (both casing states, at the target
  // explosion) from the distance that fits all of it in the canvas, for this direction and aspect ratio. Manual zoom
  // scales that distance; presets, reset, explosion, mode and resize refit it.
  let zoomFactor = 1;
  // The swept envelope: a part that turns about the joint axis (x, through y = z = 0) can reach any angle, so its box
  // is widened to the full circle it sweeps. The camera fitted to it stays still while the motion plays.
  const spinning = (o) => { for (let a = o; a; a = a.parent) if (a.userData && a.userData.spins) return true; return false; };
  function drawnBox(explodeAt, { envelope = true } = {}) {
    const keepE = explodeNow; explodeNow = explodeAt; applyExplode();
    const group = state.mode === 'body' ? body : joint;
    const wasVisible = group.visible; group.visible = true; group.updateMatrixWorld(true);
    const box = new THREE.Box3(); const b = new THREE.Box3();
    group.traverse((o) => {
      if (o.userData.hit || o.isLineSegments || !(o.isMesh || o.isLine)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      if (envelope && state.mode === 'joint' && spinning(o)) {
        let r = 0;
        for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) r = Math.max(r, Math.hypot(y, z));
        b.min.y = Math.min(b.min.y, -r); b.max.y = Math.max(b.max.y, r); b.min.z = Math.min(b.min.z, -r); b.max.z = Math.max(b.max.z, r);
      }
      box.union(b);
    });
    group.visible = wasVisible; explodeNow = keepE; applyExplode();
    return box;
  }
  function fit(theta, phi) {
    const box = drawnBox(state.explode);
    const c = box.getCenter(new THREE.Vector3());
    const D = V(Math.sin(phi) * Math.sin(theta), Math.cos(phi), Math.sin(phi) * Math.cos(theta));
    const f = D.clone().negate();
    const r = new THREE.Vector3().crossVectors(f, V(0, 1, 0)).normalize();
    const u = new THREE.Vector3().crossVectors(r, f).normalize();
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * 0.9;
    const tanH = tanV * camera.aspect;
    let d = 0;
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const p = V(x, y, z).sub(c);
      const toward = p.dot(D);
      d = Math.max(d, toward + Math.abs(p.dot(r)) / tanH, toward + Math.abs(p.dot(u)) / tanV);
    }
    return { target: c, radius: d };
  }
  function refit(instant) {
    const { target, radius } = fit(camTo.theta, camTo.phi);
    camTo.target.copy(target); camTo.radius = radius * zoomFactor;
    if (instant || reduced()) { cam.target.copy(target); cam.radius = camTo.radius; }
  }
  function setView(name, instant) {
    const v = VIEWS[state.mode];
    const [theta, phi] = v[name] ?? v.three;
    zoomFactor = 1;
    Object.assign(camTo, { theta, phi });
    if (instant || reduced()) Object.assign(cam, { theta, phi });
    refit(instant);
    kick();
  }
  function applyExplode() {
    for (const g of exploding) {
      const scaleDir = g.parent === body || g.parent === joint ? 1 : 0.6;
      g.position.copy(g.userData.home).addScaledVector(g.userData.dir, explodeNow * scaleDir);
    }
    // The signal line follows the read head and the board.
    const a = new THREE.Vector3(); readHead.getWorldPosition(a);
    const b = new THREE.Vector3(); named.get('driveBoard').getWorldPosition(b);
    signalGeo.setFromPoints([a, V(a.x, b.y, a.z), b]);
    signal.computeLineDistances();
  }
  // A selected inner part is never hidden under an opaque shell: with the casing on, the shell turns see-through.
  const xrayOn = () => state.casing && (state.mode === 'joint' || ['compute', 'energy', 'perception'].includes(state.body));
  function applyLook() {
    const sel = selected();
    const xray = xrayOn();
    scene.traverse((o) => {
      if (!o.isMesh || o.userData.hit) return;
      const m = o.material; const ud = o.userData;
      if (ud.role === 'shell') {
        o.visible = state.casing;
        // A selected inner part is never hidden under an opaque shell: the casing turns see-through.
        m.opacity = xray ? 0.22 : 1; m.depthWrite = !xray;
      }
      const on = ud.area && ud.area === sel;
      if (m.emissive) { m.emissive.copy(on ? HILITE : new THREE.Color(0x000000)); m.emissiveIntensity = on ? 0.55 : 0; }
    });
    body.visible = state.mode === 'body';
    joint.visible = state.mode === 'joint';
  }
  const ANCHOR = { perception: 'sensorModule', manipulation: 'handRight', motion: 'neck', compute: 'computeModule', energy: 'batteryPack', motor: 'stator', reducer: 'ringGear', output: 'flangePlate', encoder: 'readHead' };
  const LABEL = Object.fromEntries($$('.hx-b').map((b) => [b.dataset.area, b.querySelector('.hx-bl').textContent]));
  function anchorPoint(area) {
    const obj = named.get(ANCHOR[area]);
    if (!obj) return null;
    const p = new THREE.Vector3(); obj.getWorldPosition(p);
    if (['motor', 'reducer', 'output'].includes(area)) {
      const toCam = camera.position.clone().sub(p); toCam.x = 0;
      if (toCam.lengthSq() > 1e-6) p.add(toCam.normalize().multiplyScalar(area === 'reducer' ? 0.1 : 0.115));
    }
    return p;
  }
  function placeLabel() {
    const sel = selected();
    const p = anchorPoint(sel);
    if (!p) { label.hidden = true; return; }
    p.project(camera);
    const w = canvas.clientWidth; const h = canvas.clientHeight;
    const x = (p.x * 0.5 + 0.5) * w; const y = (-p.y * 0.5 + 0.5) * h;
    const inside = p.z < 1 && x > 8 && x < w - 8 && y > 8 && y < h - 8;
    label.hidden = !inside;
    label.textContent = LABEL[sel] ?? sel;
    label.dataset.area = sel;
    label.style.left = `${Math.round(Math.min(Math.max(x, 70), w - 70))}px`; label.style.top = `${Math.round(Math.max(y, 40))}px`;
  }
  function resize() {
    const w = view.clientWidth; const h = Math.round(Math.min(Math.max(w * 1.05, 320), 620));
    renderer.setSize(w, h, false); canvas.style.height = `${h}px`;
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  function draw() {
    applyCamera(); applyExplode(); applyLook();
    // Motion: rotor and encoder at motor speed; the carrier and output at an illustrative reduced speed.
    named.get('rotor').rotation.x = angle; encRot.rotation.x = angle;
    named.get('sun').rotation.x = angle; planets.forEach((p) => { p.rotation.x = -angle * 0.9; }); named.get('carrier').rotation.x = angle / 4; named.get('flange').rotation.x = angle / 4;
    renderer.render(scene, camera); renders += 1; placeLabel();
  }
  const near = (a, b) => Math.abs(a - b) < 1e-3;
  function step(t) {
    const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016); last = t;
    const k = reduced() ? 1 : 1 - Math.pow(0.0015, dt);
    cam.theta += (camTo.theta - cam.theta) * k; cam.phi += (camTo.phi - cam.phi) * k; cam.radius += (camTo.radius - cam.radius) * k; cam.target.lerp(camTo.target, k);
    explodeNow += (state.explode - explodeNow) * k;
    if (state.playing && state.mode === 'joint') angle += dt * 2.4;
    draw();
    const settled = near(cam.theta, camTo.theta) && near(cam.phi, camTo.phi) && near(cam.radius, camTo.radius) && cam.target.distanceTo(camTo.target) < 1e-3 && near(explodeNow, state.explode);
    if (settled) { Object.assign(cam, { theta: camTo.theta, phi: camTo.phi, radius: camTo.radius }); cam.target.copy(camTo.target); explodeNow = state.explode; }
    if ((!settled || (state.playing && state.mode === 'joint')) && onScreen && !document.hidden) requestAnimationFrame(step); else { running = false; last = 0; if (!settled) snap(); else draw(); }
  }
  // Off screen or in a hidden tab nothing animates: the view jumps to its target state and draws one frame.
  function snap() { Object.assign(cam, { theta: camTo.theta, phi: camTo.phi, radius: camTo.radius }); cam.target.copy(camTo.target); explodeNow = state.explode; draw(); }
  function kick() { if (running) return; if (onScreen && !document.hidden) { running = true; requestAnimationFrame(step); } else snap(); }

  // Pointer: a tap selects; a drag rotates (horizontal on touch, both axes with a mouse). Wheel zoom only with Ctrl or
  // a trackpad pinch, so the page keeps scrolling.
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), theta: camTo.theta, phi: camTo.phi, drag: false, id: e.pointerId, type: e.pointerType }; });
  canvas.addEventListener('pointermove', (e) => {
    if (!down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.x; const dy = e.clientY - down.y;
    if (!down.drag && Math.hypot(dx, dy) > 6) { down.drag = true; try { canvas.setPointerCapture(e.pointerId); } catch { /* not captured */ } }
    if (down.drag) {
      camTo.theta = down.theta - dx * 0.008; if (down.type !== 'touch') camTo.phi = Math.min(2.6, Math.max(0.5, down.phi - dy * 0.006));
      Object.assign(cam, { theta: camTo.theta, phi: camTo.phi }); set({ view: 'custom' }); kick();
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || e.pointerId !== down.id) return;
    const tap = !down.drag && performance.now() - down.t < 600;
    down = null;
    if (!tap) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const group = state.mode === 'body' ? body : joint;
    group.updateMatrixWorld(true);
    const hits = ray.intersectObjects(pickables.filter((h) => { let o = h; while (o.parent && o.parent !== scene) o = o.parent; return o === group; }), false);
    // Overlapping hit volumes (the neck joint inside the head's volume): the most specific, smallest volume near the
    // first hit wins, so a visible joint is never shadowed by a larger neighbour.
    if (hits.length) {
      const close = hits.filter((h) => h.distance - hits[0].distance < (state.mode === 'body' ? 0.2 : 0.02)).sort((a, z) => a.object.userData.vol - z.object.userData.vol);
      const area = close[0].object.userData.area;
      set(state.mode === 'body' ? { body: area } : { joint: area });
    }
  });
  canvas.addEventListener('pointercancel', () => { down = null; });
  canvas.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(e.deltaY < 0 ? 1 : -1); }, { passive: false });
  function zoom(dir) { zoomFactor = Math.min(1.6, Math.max(0.45, zoomFactor * (dir > 0 ? 0.82 : 1.22))); refit(); kick(); }

  // Controls.
  $$('[data-an-view-preset]').forEach((b) => b.addEventListener('click', () => { set({ view: b.dataset.anViewPreset }); setView(b.dataset.anViewPreset); }));
  $$('[data-an-rotate]').forEach((b) => b.addEventListener('click', () => { camTo.theta += Number(b.dataset.anRotate) * 0.5; if (reduced()) cam.theta = camTo.theta; refit(); set({ view: 'custom' }); kick(); }));
  $$('[data-an-zoom]').forEach((b) => b.addEventListener('click', () => zoom(Number(b.dataset.anZoom))));
  $('[data-an-casing]').addEventListener('click', () => set({ casing: !state.casing }));
  $('[data-an-explode]').addEventListener('input', (e) => { set({ explode: Number(e.target.value) / 100 }); refit(); kick(); });
  $('[data-an-play]').addEventListener('click', () => set({ playing: !state.playing }));
  // Reset: view, casing, explosion, motion and the current view's selection; the other view keeps its own selection.
  $('[data-an-reset]').addEventListener('click', () => { angle = 0; set({ casing: DEFAULTS.casing, explode: DEFAULTS.explode, playing: false, view: 'three', [state.mode]: DEFAULTS[state.mode] }); setView('three'); });
  // Pointer release after a drag: refit the distance for the new direction, keeping the manual zoom.
  canvas.addEventListener('pointerup', () => { if (state.view === 'custom') { refit(); kick(); } });
  let lastMode = state.mode;
  onChange((s) => {
    if (s.mode !== lastMode) { lastMode = s.mode; setView(s.view === 'custom' ? 'three' : s.view, true); if (s.view === 'custom') set({ view: 'three' }); }
    if (reduced()) explodeNow = s.explode;
    status(`${s.mode === 'body' ? 'Whole body: drag to rotate, tap or click an area to select it.' : `Joint detail: ${s.playing ? 'playing the illustrative motion' : 'motion stopped'}. Drag to rotate, tap or click a part.`}${xrayOn() ? ' Casing shown see-through so the selected part stays visible.' : s.casing ? '' : ' Casing removed.'}`);
    kick(); draw();
  });

  // Lifecycle: on demand, paused off screen or in a hidden tab; context loss falls back to 2D.
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => { onScreen = es.some((x) => x.isIntersecting); if (onScreen) kick(); }) : null;
  if (io) io.observe(view);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
  const ro = 'ResizeObserver' in window ? new ResizeObserver(() => { resize(); refit(true); draw(); }) : null;
  if (ro) ro.observe(view); else window.addEventListener('resize', () => { resize(); refit(true); draw(); });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); running = false; fallback('3D view lost its graphics context. Showing the 2D drawing; every area, link and explanation still works.'); });
  canvas.addEventListener('webglcontextrestored', () => { view.hidden = false; $('[data-an-static]').hidden = true; $('[data-an-tools]').hidden = false; window.__whAnatomy = api; resize(); draw(); status('3D view restored.'); });
  function dispose() { io && io.disconnect(); ro && ro.disconnect(); disposables.forEach((d) => d.dispose && d.dispose()); renderer.dispose(); }

  resize(); setView('three', true); draw();
  status('Whole body: drag to rotate, tap or click an area to select it.');

  // A read-only probe for the browser verifier: real scene values, not text.
  const api = {
    ready: true, fallback: false,
    state: () => ({ ...state }),
    renders: () => renders,
    camera: () => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z, radius: cam.radius }),
    probe: (name) => { const o = named.get(name); if (!o) return null; const p = new THREE.Vector3(); o.getWorldPosition(p); let vis = o.visible; let a = o.parent; while (a) { vis = vis && a.visible; a = a.parent; } return { x: p.x, y: p.y, z: p.z, visible: vis, opacity: o.material ? o.material.opacity : null, emissive: o.material && o.material.emissive ? o.material.emissiveIntensity : null, rotation: o.rotation.x }; },
    // Screen position of an area's anchor, for a real click or tap in the verifier.
    screen: (area) => { const p = anchorPoint(area); if (!p) return null; p.project(camera); const r = canvas.getBoundingClientRect(); return { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (-p.y * 0.5 + 0.5) * r.height }; },
    angle: () => angle,
    // Drawn pixels on the canvas border (alpha of the four edge lines, read right after a render): 0 means nothing cut.
    edgePixels: () => { draw(); const gl = renderer.getContext(); const w = gl.drawingBufferWidth; const h = gl.drawingBufferHeight; let n = 0; const row = new Uint8Array(w * 4); const col = new Uint8Array(h * 4); for (const y of [0, h - 1]) { gl.readPixels(0, y, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, row); for (let i = 3; i < row.length; i += 4) if (row[i] > 8) n += 1; } for (const x of [0, w - 1]) { gl.readPixels(x, 0, 1, h, gl.RGBA, gl.UNSIGNED_BYTE, col); for (let i = 3; i < col.length; i += 4) if (col[i] > 8) n += 1; } return n; },
    // Screen bounds (canvas pixels) of everything the current view draws, at the current state: for framing checks.
    bounds: (opts = {}) => { const box = drawnBox(explodeNow, { envelope: !opts.pose }); const w = canvas.clientWidth; const h = canvas.clientHeight; let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) { const q = V(x, y, z).project(camera); const sx = (q.x * 0.5 + 0.5) * w; const sy = (-q.y * 0.5 + 0.5) * h; minX = Math.min(minX, sx); maxX = Math.max(maxX, sx); minY = Math.min(minY, sy); maxY = Math.max(maxY, sy); } return { minX, maxX, minY, maxY, w, h }; },
    loop: () => ({ running, onScreen, hidden: document.hidden }),
    dispose,
  };
  return { api };
}

if (root && section) start().catch((e) => { console.error('anatomy: 3D view could not start', e); fallback('3D view unavailable: it could not start in this browser. Showing the 2D drawing; every area, link and explanation still works.'); });
