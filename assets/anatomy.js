// Anatomy of a humanoid (/components/#anatomy, tools/anatomy-view.mjs). A 3D whole body and an enlarged rotary joint,
// drawn with the locally hosted three.js (MIT, /simulators/assets/vendor/three/). The body's exterior is our illustration
// of Wandercraft's Calvin (assets/anatomy-calvin.js: the explorer drawing, as in the Simulators lab), not Wandercraft's
// CAD. The frame and modules inside it and the enlarged joint are generic teaching drawings, not Calvin's hardware: no
// dimensions, no bill of materials, no gear ratio or other figure.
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
  const [THREE, calvin] = await Promise.all([import(root.dataset.three), import(root.dataset.calvin)]);
  const scene3d = buildScene(THREE, canvas, calvin);
  window.__whAnatomy = scene3d.api;
}

function buildScene(THREE, canvas, calvin) {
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
  function mesh(geo, color, { area = null, role = 'structure', name = null, edges = true, finish = {}, outline = edgesMat } = {}) {
    keep(geo);
    const m = new THREE.Mesh(geo, mat(color, finish));
    m.userData = { area, role, base: new THREE.Color(color) };
    if (edges) { const e = new THREE.LineSegments(keep(new THREE.EdgesGeometry(geo, 30)), outline); m.add(e); }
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

  // ---------------- Whole body: the exterior is our illustration of Wandercraft's Calvin (assets/anatomy-calvin.js, the
  // explorer drawing given depth as in the Simulators lab), about 1.7 units tall, standing on y = 0 and facing +z. The
  // frame and the modules inside the torso are generic teaching drawings, not Calvin's hardware.
  const { CALVIN, SCALE, ANCHORS, depth, toWorld, mirror, polygon, roundedRect } = calvin;
  const D = CALVIN.depths;
  const CAL = { shell: 0x343b40, module: 0x454a4d, joint: 0x2a2d30, sensor: 0xaf7136 };
  const finish = { metalness: 0.24, roughness: 0.66 };
  // Outlines as in the Simulators illustration; the casing's own lines fade with it when it turns see-through.
  const outline = keep(new THREE.LineBasicMaterial({ color: 0xb4a998, transparent: true, opacity: 0.7 }));
  const accent = keep(new THREE.LineBasicMaterial({ color: 0xb8a789, transparent: true, opacity: 0.85 }));
  const shellOutline = keep(new THREE.LineBasicMaterial({ color: 0xb4a998, transparent: true, opacity: 0.7 }));
  const shellAccent = keep(new THREE.LineBasicMaterial({ color: 0xb8a789, transparent: true, opacity: 0.85 }));
  const W = (pt, z = 0) => { const [x, y] = toWorld(pt); return V(x, y, z); };
  const rel = (pt, pivot, z = 0) => V((pt[0] - pivot[0]) * SCALE, (pivot[1] - pt[1]) * SCALE, z);
  function shapeOf(commands, pivot) {
    const s = new THREE.Shape();
    for (const [c, x, y, tx, ty] of commands) {
      const p = rel([x, y], pivot);
      if (c === 'M') s.moveTo(p.x, p.y); else if (c === 'L') s.lineTo(p.x, p.y); else { const q = rel([tx, ty], pivot); s.quadraticCurveTo(p.x, p.y, q.x, q.y); }
    }
    s.closePath();
    return s;
  }
  // A panel of the drawing extruded from z0 to z0 + d, in a group whose origin is `pivot` (drawing units).
  function slab(group, pivot, commands, z0, d, color, opts = {}) {
    const geo = new THREE.ExtrudeGeometry(shapeOf(commands, pivot), { depth: d, bevelEnabled: false, curveSegments: 10 });
    geo.translate(0, 0, z0);
    const shell = opts.role === 'shell';
    const m = mesh(geo, color, { finish, outline: shell ? shellOutline : outline, ...opts });
    group.add(m);
    return m;
  }
  const centred = (group, pivot, commands, d, color, opts, face = 0) => slab(group, pivot, commands, face - d / 2, d, color, opts);
  // Engraved lines of the drawing on a panel's front face; they belong to the panel (and hide with it).
  function lines(panel, pivot, segments, z) {
    const geo = keep(new THREE.BufferGeometry().setFromPoints(segments.flat().map((pt) => rel(pt, pivot, z))));
    panel.add(new THREE.LineSegments(geo, panel.userData.role === 'shell' ? shellAccent : accent));
  }
  // A round joint of the drawing: a disc whose axis runs front to back, so the front view shows the circle.
  function roundJoint(group, pivot, { at, r }, d, name) {
    const geo = new THREE.CylinderGeometry(r * SCALE, r * SCALE, d, 28); geo.rotateX(Math.PI / 2);
    const m = mesh(geo, CAL.joint, { area: 'motion', role: 'joint', finish, outline, name });
    m.position.copy(rel(at, pivot)); group.add(m);
    hit(new THREE.SphereGeometry(Math.max(r * SCALE + 0.025, 0.065), 12, 10), 'motion', group).position.copy(rel(at, pivot));
    return m;
  }
  const marker = (group, pivot, pt, name, z = 0) => { const o = new THREE.Object3D(); o.position.copy(rel(pt, pivot, z)); group.add(o); named.set(name, o); return o; };

  const body = new THREE.Group(); scene.add(body);
  const torsoD = depth(D.torso); const coverD = 0.022; const front = torsoD / 2;
  const tp = CALVIN.torsoPivot;
  // Casing: the broad rounded upper torso and the tapered lower torso (back and sides), and their front cover, which
  // carries the two panels of the drawing and comes forward when the view explodes.
  const torso = part(body, W(tp), V(0, 0, 0), 'torso');
  slab(torso, tp, CALVIN.upperTorso, -front, torsoD - coverD, CAL.shell, { role: 'shell', name: 'torsoShell' });
  slab(torso, tp, CALVIN.lowerTorso, -front + 0.002, torsoD - coverD - 0.004, CAL.shell, { role: 'shell', name: 'lowerShell' });
  const cover = part(body, W(tp, front - coverD), V(0, 0, 0.55), 'torsoCover');
  slab(cover, tp, CALVIN.upperTorso, 0, coverD, CAL.shell, { role: 'shell', name: 'torsoCover' });
  slab(cover, tp, CALVIN.lowerTorso, 0, coverD - 0.002, CAL.shell, { role: 'shell', name: 'lowerCover' });
  for (const [key, area] of [['computePanel', 'compute'], ['energyPanel', 'energy']]) {
    const p = CALVIN[key];
    const plate = slab(cover, tp, roundedRect(...p.rect), coverD - 0.004, depth(0.018), CAL.module, { role: 'shell', area, name: key });
    lines(plate, tp, p.lines, coverD - 0.004 + depth(0.018) + 0.001);
  }
  // Inside (generic teaching drawing): a frame that carries the shoulders and the hips.
  const frame = (w, h, at, z) => { const m = mesh(new THREE.BoxGeometry(w * SCALE, h * SCALE, 0.035), CAL.joint, { finish, outline }); m.position.copy(rel(at, tp, z)); torso.add(m); return m; };
  frame(18, 112, [120, 130], -0.052);
  frame(130, 12, [120, 62], -0.04);
  // Perception: the integrated top sensor, exposed on the front of the upper torso (a window and two lenses).
  const sensorAt = ANCHORS.perception;
  const sensor = part(body, W(sensorAt), V(0, 0.2, 0.32), 'sensor');
  slab(sensor, sensorAt, roundedRect(...CALVIN.sensor.rect), front - 0.05, 0.07, CAL.sensor, { area: 'perception', role: 'module', name: 'sensorModule' });
  const [[sx0], [sx1]] = CALVIN.sensor.slit;
  const slit = mesh(new THREE.BoxGeometry((sx1 - sx0) * SCALE, 0.014, 0.006), 0x15171a, { area: 'perception', role: 'module', edges: false });
  slit.position.set(0, 0, front + 0.021); sensor.add(slit);
  for (const x of [sx0 + 4, sx1 - 4]) { const lens = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 20), 0x0d0f11, { area: 'perception', role: 'module', edges: false }); lens.rotation.x = Math.PI / 2; lens.position.copy(rel([x, sensorAt[1]], sensorAt, front + 0.024)); sensor.add(lens); }
  hit(new THREE.BoxGeometry(0.3, 0.14, 0.22), 'perception', sensor).position.z = front - 0.02;
  // Onboard compute, behind the upper panel: a board with three chips.
  const compute = part(body, W(ANCHORS.compute), V(0, 0.08, 0.42), 'compute');
  compute.add(mesh(new THREE.BoxGeometry(0.22, 0.13, 0.04), COLORS.board, { area: 'compute', role: 'module', name: 'computeModule' }));
  for (let i = 0; i < 3; i += 1) { const c = mesh(new THREE.BoxGeometry(0.045, 0.045, 0.014), COLORS.metal, { area: 'compute', role: 'module', edges: false }); c.position.set(-0.07 + i * 0.07, 0, 0.026); compute.add(c); }
  hit(new THREE.BoxGeometry(0.3, 0.18, 0.22), 'compute', compute);
  // Energy, behind the lower panel: a pack of cells.
  const battery = part(body, W(ANCHORS.energy), V(0, -0.06, 0.42), 'battery');
  for (let r = 0; r < 2; r += 1) for (let c = 0; c < 5; c += 1) { const cell = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 16), COLORS.cell, { area: 'energy', role: 'module', edges: false }); cell.position.set(-0.1 + c * 0.05, -0.035 + r * 0.07, 0); battery.add(cell); }
  battery.add(mesh(new THREE.BoxGeometry(0.26, 0.15, 0.065), COLORS.module, { area: 'energy', role: 'module', name: 'batteryPack' }));
  named.get('batteryPack').material.opacity = 0.35;
  hit(new THREE.BoxGeometry(0.3, 0.19, 0.22), 'energy', battery);
  // Waist and pelvis.
  const pp = CALVIN.pelvis.pivot;
  const pelvis = part(body, W(pp), V(0, -0.1, 0), 'pelvis');
  centred(pelvis, pp, roundedRect(...CALVIN.waist.rect), depth(D.waist), CAL.module);
  centred(pelvis, pp, CALVIN.pelvis.outline, depth(D.pelvis), CAL.shell);
  // Limbs, robot's right (drawn on the viewer's left) and left: round joints, panels and complete feet.
  const sideName = (side) => (side === 'right' ? 'Right' : 'Left');
  const arms = ['right', 'left'].map((side) => {
    const X = side === 'right' ? (x) => x : mirror; const s = side === 'right' ? -1 : 1;
    const flip = (pts) => pts.map(([x, y]) => [X(x), y]);
    const A = CALVIN.arm; const sh = [X(A.shoulder.at[0]), A.shoulder.at[1]];
    const g = part(body, W(sh), V(s * 0.35, 0, 0), null);
    roundJoint(g, sh, { at: sh, r: A.shoulder.r }, depth(D.shoulder), `shoulder${sideName(side)}`);
    const upper = centred(g, sh, polygon(flip(A.upper)), depth(D.upperArm), CAL.shell);
    lines(upper, sh, [flip(A.upperLine)], depth(D.upperArm) / 2 + 0.001);
    roundJoint(g, sh, { at: [X(A.elbow.at[0]), A.elbow.at[1]], r: A.elbow.r }, depth(D.elbow));
    centred(g, sh, polygon(flip(A.fore)), depth(D.forearm), CAL.shell);
    const ha = [X(A.hand.at[0]), A.hand.at[1]];
    const hand = part(g, rel(ha, sh), V(s * 0.12, -0.18, 0.08), null);
    const [hx, hy, hw, hh, hr] = A.hand.rect;
    centred(hand, ha, roundedRect(Math.min(X(hx), X(hx + hw)), hy, hw, hh, hr), depth(D.hand), CAL.joint, { area: 'manipulation', role: 'module', name: `handMesh${sideName(side)}` });
    const centre = [X(hx + hw / 2), hy + hh / 2];
    marker(hand, ha, centre, `hand${sideName(side)}`);
    hit(new THREE.BoxGeometry(0.16, 0.22, 0.16), 'manipulation', hand).position.copy(rel(centre, ha));
    return g;
  });
  const legs = ['right', 'left'].map((side) => {
    const X = side === 'right' ? (x) => x : mirror; const s = side === 'right' ? -1 : 1;
    const flip = (pts) => pts.map(([x, y]) => [X(x), y]);
    const L = CALVIN.leg; const hp = [X(L.hip.at[0]), L.hip.at[1]];
    const g = part(body, W(hp), V(s * 0.14, -0.1, 0), null);
    roundJoint(g, hp, { at: hp, r: L.hip.r }, depth(D.hip), `hip${sideName(side)}`);
    const thigh = centred(g, hp, polygon(flip(L.thigh)), depth(D.thigh), CAL.shell);
    lines(thigh, hp, [flip(L.thighLine)], depth(D.thigh) / 2 + 0.001);
    roundJoint(g, hp, { at: [X(L.knee.at[0]), L.knee.at[1]], r: L.knee.r }, depth(D.knee));
    centred(g, hp, polygon(flip(L.shin)), depth(D.shin), CAL.shell);
    roundJoint(g, hp, { at: [X(L.ankle.at[0]), L.ankle.at[1]], r: L.ankle.r }, depth(D.ankle));
    centred(g, hp, polygon(flip(L.foot)), depth(D.foot), CAL.module, {}, depth(D.footForward));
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
  // The body's Front view is level, so it reads like the 2D drawing; 3/4 and Side look down slightly.
  const VIEWS = { body: { target: V(0, 0.9, 0), radius: 3.25, three: [0.62, 1.38], front: [0, Math.PI / 2], side: [Math.PI / 2, 1.45] }, joint: { target: V(0, 0.08, 0), radius: 1.35, three: [0.75, 1.15], front: [Math.PI / 2, 1.4], side: [0, 1.4] } };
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
  // The perception sensor is exposed on the outside, so selecting it leaves the casing solid; compute and energy sit inside.
  const xrayOn = () => state.casing && (state.mode === 'joint' || ['compute', 'energy'].includes(state.body));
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
    shellOutline.opacity = xray ? 0.12 : 0.7; shellAccent.opacity = xray ? 0.12 : 0.85;
    body.visible = state.mode === 'body';
    joint.visible = state.mode === 'joint';
  }
  const ANCHOR = { perception: 'sensorModule', manipulation: 'handLeft', motion: 'shoulderLeft', compute: 'computeModule', energy: 'batteryPack', motor: 'stator', reducer: 'ringGear', output: 'flangePlate', encoder: 'readHead' };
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
  // The label sits above its anchor; the sensor's is lifted so the label does not cover the sensor itself.
  const LABEL_LIFT = { perception: 0.05 };
  function placeLabel() {
    const sel = selected();
    const p = anchorPoint(sel);
    if (!p) { label.hidden = true; return; }
    if (LABEL_LIFT[sel]) p.y += LABEL_LIFT[sel];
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
    // Overlapping hit volumes (a joint next to a module): the most specific, smallest volume near the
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
