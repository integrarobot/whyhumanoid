import * as THREE from '../vendor/three/three.module.min.js';

// Rest pose used until the first frame arrives (metres, y up).
const REST = {
  p: { x: 0, y: 0.04, z: 0 },
  q: { x: 0, y: 0, z: 0, w: 1 },
  left: { x: -0.092, y: 0.045, z: 0 },
  right: { x: 0.092, y: 0.045, z: 0 },
};

const TABLE_W = 0.62, TABLE_D = 0.34;
const RULER_X = -0.235, RULER_W = 0.042, RULER_H = 0.196;
const TARGET = new THREE.Vector3(0, 0.19, 0);
const ELEV = 0.3, DIST = 2;

// Small deterministic RNG so procedural textures look identical on every load.
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const finiteVec = (v, d) =>
  v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z) ? v : d;

export function makeView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const rand = rng(7);
  const textures = [];

  // Procedural canvas texture helper.
  function tex(w, h, paint, { color = true, repeat = false } = {}) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    textures.push(t);
    return t;
  }

  // Chamfered box via extruded rectangle, with box-projected UVs (metres * uvScale).
  function chamferBox(w, h, d, r, segs = 1, uvScale = 8) {
    const x = w / 2 - r, y = h / 2 - r, s = new THREE.Shape();
    s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: d - 2 * r, steps: 1, curveSegments: 1,
      bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: segs,
    });
    g.translate(0, 0, -(d - 2 * r) / 2);
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      const [u, v] = ax >= ay && ax >= az ? [p.getZ(i), p.getY(i)]
        : ay >= az ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
      uv[2 * i] = u * uvScale; uv[2 * i + 1] = v * uvScale;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }

  function add(parent, geo, mat, x = 0, y = 0, z = 0, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  // ---------- Textures ----------
  const brushed = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#9c9c9c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) {
      const v = (115 + rand() * 100) | 0;
      g.fillStyle = `rgba(${v},${v},${v},${0.12 + rand() * 0.35})`;
      g.fillRect(0, rand() * h, w, 0.5 + rand() * 1.5);
    }
  }, { color: false, repeat: true });

  const knurl = tex(256, 256, (g, w, h) => {
    g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2c2c2c'; g.lineWidth = 4;
    g.beginPath();
    for (let i = -h; i <= w + h; i += 16) {
      g.moveTo(i, 0); g.lineTo(i + h, h);
      g.moveTo(i, h); g.lineTo(i + h, 0);
    }
    g.stroke();
  }, { color: false, repeat: true });

  const gridTex = tex(2048, 1124, (g, w, h) => {
    g.fillStyle = '#1c232a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(255,255,255,${rand() * 0.025})`;
      g.fillRect(rand() * w, rand() * h, 1.5, 1.5);
    }
    const kx = w / (TABLE_W * 1000), ky = h / (TABLE_D * 1000);
    const line = (vertical, mm, style, lw) => {
      g.fillStyle = style;
      if (vertical) g.fillRect((mm + TABLE_W * 500) * kx - lw / 2, 0, lw, h);
      else g.fillRect(0, (mm + TABLE_D * 500) * ky - lw / 2, w, lw);
    };
    const style = (mm) => (mm % 50 ? ['rgba(150,172,196,.10)', 1.2] : ['rgba(150,172,196,.22)', 2]);
    for (let mm = -300; mm <= 300; mm += 10) line(true, mm, ...style(mm));
    for (let mm = -170; mm <= 170; mm += 10) line(false, mm, ...style(mm));
    line(true, 0, 'rgba(255,128,40,.28)', 2);
    line(false, 0, 'rgba(255,128,40,.28)', 2);
    g.strokeStyle = 'rgba(170,190,210,.22)'; g.lineWidth = 3;
    g.strokeRect(14, 14, w - 28, h - 28);
  });

  const rulerTex = tex(256, 1196, (g, w, h) => {
    g.fillStyle = '#1b2127'; g.fillRect(0, 0, w, h);
    const k = h / (RULER_H * 1000);
    g.textAlign = 'right'; g.textBaseline = 'middle';
    g.font = '600 54px ui-sans-serif, system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';
    for (let mm = 0; mm <= 180; mm += 5) {
      const y = h - mm * k, major = mm % 30 === 0, mid = mm % 10 === 0;
      const len = major ? 86 : mid ? 56 : 30, lw = major ? 5 : 3;
      g.fillStyle = mm === 180 ? '#ff8a3d' : major ? '#e2e8ef' : 'rgba(200,210,222,.6)';
      g.fillRect(w - len, y - lw / 2, len, lw);
      if (major) {
        g.fillStyle = mm === 180 ? '#ff8a3d' : '#cfd7e0';
        g.fillText(String(mm), w - len - 12, Math.min(h - 30, Math.max(30, y)));
      }
    }
  });

  const blobTex = tex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,.85)');
    gr.addColorStop(0.45, 'rgba(0,0,0,.42)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, { color: false });

  // ---------- Materials ----------
  const steel = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, metalness: 1, roughness: 0.42, roughnessMap: brushed });
  const steelPlain = new THREE.MeshStandardMaterial({ color: 0xd2d8de, metalness: 1, roughness: 0.3 });
  const graphite = new THREE.MeshPhysicalMaterial({
    color: 0x2a2e34, metalness: 0.35, roughness: 0.55, roughnessMap: brushed, clearcoat: 0.35, clearcoatRoughness: 0.4,
  });
  const graphiteDark = new THREE.MeshStandardMaterial({ color: 0x17191d, metalness: 0.4, roughness: 0.6 });
  const orange = new THREE.MeshPhysicalMaterial({ color: 0xff6b1a, metalness: 0.15, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const amber = new THREE.MeshPhysicalMaterial({
    color: 0xffa31f, metalness: 0, roughness: 0.5, roughnessMap: brushed, clearcoat: 0.35, clearcoatRoughness: 0.35,
  });
  const band = new THREE.MeshPhysicalMaterial({ color: 0x20252b, metalness: 0.3, roughness: 0.45, clearcoat: 0.4 });
  const mark = new THREE.MeshStandardMaterial({ color: 0x8a3a08, roughness: 0.6 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x1c1f23, roughness: 0.92, bumpMap: knurl, bumpScale: 1.2, roughnessMap: knurl });
  const screwMat = new THREE.MeshStandardMaterial({ color: 0x8b9198, metalness: 1, roughness: 0.28 });
  const socketMat = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.8 });
  const led = new THREE.MeshStandardMaterial({ color: 0xff7a1f, emissive: 0xff6a10, emissiveIntensity: 2.2 });

  // Socket-head screw facing a given axis direction.
  const headGeo = new THREE.CylinderGeometry(0.0034, 0.0036, 0.0018, 20);
  const hexGeo = new THREE.CylinderGeometry(0.0017, 0.0017, 0.0004, 6);
  const H = Math.PI / 2;
  const ORIENT = { '+x': [0, 0, -H], '-x': [0, 0, H], '+z': [H, 0, 0], '-z': [-H, 0, 0], '+y': [0, 0, 0] };
  function screw(parent, x, y, z, dir) {
    const s = new THREE.Group();
    add(s, headGeo, screwMat, 0, 0.0009, 0, false);
    add(s, hexGeo, socketMat, 0, 0.0019, 0, false);
    s.position.set(x, y, z);
    s.rotation.set(...ORIENT[dir]);
    parent.add(s);
  }

  // ---------- Scene, camera, lights ----------
  const scene = new THREE.Scene();
  scene.background = tex(4, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#1d252d'); gr.addColorStop(1, '#0c1014');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });

  // Procedural studio environment for metal reflections.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envGeo = new THREE.PlaneGeometry(1, 1);
  const room = new THREE.Mesh(new THREE.BoxGeometry(12, 12, 12), new THREE.MeshBasicMaterial({ color: 0x15191e, side: THREE.BackSide }));
  envScene.add(room);
  const envMats = [];
  for (const [w, h, rgb, x, y, z] of [
    [7, 3, [4, 4, 4.2], 0, 5.9, 0],
    [1.4, 6, [2.4, 2.5, 2.7], -5.9, 1, 1.5],
    [1.4, 6, [1.8, 1.7, 1.6], 5.9, 1, -1],
    [3, 2, [1.4, 1.4, 1.5], 0, 1.5, 5.9],
    [5, 0.7, [2.6, 1.0, 0.3], 0, 0.6, -5.9],
  ]) {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb), side: THREE.DoubleSide });
    const p = new THREE.Mesh(envGeo, m);
    p.scale.set(w, h, 1); p.position.set(x, y, z); p.lookAt(0, 0, 0);
    envScene.add(p); envMats.push(m);
  }
  const envRT = pmrem.fromScene(envScene, 0.035);
  scene.environment = envRT.texture;
  room.geometry.dispose(); room.material.dispose(); envGeo.dispose();
  envMats.forEach((m) => m.dispose()); pmrem.dispose();

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 6);

  scene.add(new THREE.HemisphereLight(0xcfd8e3, 0x1a1f24, 0.35));
  const key = new THREE.DirectionalLight(0xfff4e8, 2.2);
  key.position.set(0.45, 1.2, 0.9);
  key.target.position.set(0, 0.1, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -0.5, right: 0.5, top: 0.5, bottom: -0.5, near: 0.3, far: 3 });
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.0015; key.shadow.radius = 3;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x9fc3ff, 1.2);
  rim.position.set(-0.6, 0.6, -0.8);
  const fill = new THREE.DirectionalLight(0xffd9b0, 0.4);
  fill.position.set(-0.8, 0.4, 0.6);
  scene.add(rim, fill);

  // ---------- Workbench ----------
  const side = new THREE.MeshStandardMaterial({ color: 0x12161a, roughness: 0.7 });
  const front = new THREE.MeshStandardMaterial({ color: 0x171c21, roughness: 0.6, metalness: 0.2 });
  const topMat = new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.82, metalness: 0.05 });
  const table = new THREE.Mesh(new THREE.BoxGeometry(TABLE_W, 0.03, TABLE_D), [side, side, topMat, side, front, side]);
  table.position.y = -0.015; table.receiveShadow = true;
  scene.add(table);
  add(scene, chamferBox(TABLE_W, 0.005, 0.004, 0.001), steel, 0, -0.0025, TABLE_D / 2 + 0.002, false);

  // Soft ambient contact shadows (decals) complementing the real shadow map.
  function blob() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: blobTex, transparent: true, depthWrite: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -2,
    }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 1;
    scene.add(m);
    return m;
  }
  const cubeBlob = blob();
  const gripBlob = blob();
  gripBlob.scale.set(0.38, 0.16, 1);

  // ---------- Ruler (0-180 mm cube bottom height) ----------
  const ruler = new THREE.Group();
  ruler.position.set(RULER_X, 0, 0);
  const rulerFace = new THREE.MeshStandardMaterial({ map: rulerTex, roughness: 0.6, metalness: 0.1 });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(RULER_W, RULER_H, 0.006), [graphite, graphite, graphite, graphite, rulerFace, graphite]);
  plate.position.y = RULER_H / 2; plate.castShadow = plate.receiveShadow = true;
  ruler.add(plate);
  add(ruler, chamferBox(RULER_W, 0.024, 0.018, 0.002), graphiteDark, 0, 0.012, -0.012);
  screw(ruler, -0.012, 0.012, -0.003, '+z'); // decorative clamp screws on the foot
  scene.add(ruler);

  const tri = new THREE.Shape();
  tri.moveTo(0, 0); tri.lineTo(0.009, 0.0045); tri.lineTo(0.009, -0.0045); tri.closePath();
  const marker = new THREE.Mesh(new THREE.ShapeGeometry(tri), new THREE.MeshBasicMaterial({ color: 0xff7a1f, side: THREE.DoubleSide }));
  marker.position.set(RULER_X + RULER_W / 2 + 0.0005, 0, 0.0036);
  scene.add(marker);

  // Discreet dashed target line at 180 mm bottom height.
  const target = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(RULER_X + RULER_W / 2 + 0.002, 0.18, 0), new THREE.Vector3(0.2, 0.18, 0)]),
    new THREE.LineDashedMaterial({ color: 0xff8a3d, dashSize: 0.006, gapSize: 0.005, transparent: true, opacity: 0.6 }),
  );
  target.computeLineDistances();
  scene.add(target);

  // ---------- Workpiece ----------
  const cube = new THREE.Group();
  add(cube, chamferBox(0.08, 0.08, 0.08, 0.0035, 2, 12), amber);
  add(cube, chamferBox(0.0814, 0.013, 0.0814, 0.0032, 2), band);
  const tickGeo = new THREE.BoxGeometry(0.0012, 0.011, 0.0006);
  for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (const y of [-0.024, 0.024]) {
      const t = add(cube, tickGeo, mark, nx * 0.0401, y, nz * 0.0401, false);
      if (nx) t.rotation.y = Math.PI / 2;
    }
    const e = add(cube, new THREE.BoxGeometry(0.0012, 0.0006, 0.008), mark, nx * 0.033, 0.0401, nz * 0.033, false);
    if (nx) e.rotation.y = Math.PI / 2;
  }
  const crossGeo = new THREE.BoxGeometry(0.016, 0.0006, 0.0012);
  add(cube, crossGeo, mark, 0, 0.0401, 0, false);
  add(cube, crossGeo, mark, 0, 0.0401, 0, false).rotation.y = Math.PI / 2;
  const ring = add(cube, new THREE.RingGeometry(0.0055, 0.0067, 32), mark, 0, 0.0404, 0, false);
  ring.rotation.x = -Math.PI / 2;
  scene.add(cube);

  // ---------- Gripper ----------
  // Jaw: origin at pad centre; s = -1 left, +1 right.
  function makeJaw(s) {
    const g = new THREE.Group();
    add(g, chamferBox(0.018, 0.07, 0.08, 0.0016, 1, 25), rubber);
    const px = s * 0.015;
    add(g, chamferBox(0.012, 0.108, 0.074, 0.0016), steel, px, 0.011, 0);
    add(g, chamferBox(0.046, 0.032, 0.052, 0.002), steel, px + s * 0.008, 0.076, 0);
    add(g, chamferBox(0.044, 0.003, 0.0535, 0.0008), graphiteDark, px + s * 0.008, 0.0615, 0, false);
    for (const y of [-0.022, 0.022]) for (const z of [-0.024, 0.024]) screw(g, px + s * 0.006, y, z, s > 0 ? '+x' : '-x');
    for (const dx of [-0.013, 0.013]) screw(g, px + s * 0.008 + dx, 0.078, 0.026, '+z');
    return g;
  }
  const jawL = makeJaw(-1), jawR = makeJaw(1);
  scene.add(jawL, jawR);

  // Actuator: origin at jaw centre height.
  const actuator = new THREE.Group();
  add(actuator, chamferBox(0.27, 0.014, 0.022, 0.002), steel, 0, 0.084, 0);
  for (const s of [-1, 1]) add(actuator, chamferBox(0.006, 0.016, 0.026, 0.001), orange, s * 0.139, 0.084, 0);
  add(actuator, chamferBox(0.28, 0.009, 0.06, 0.0015), graphiteDark, 0, 0.0965, 0);
  add(actuator, chamferBox(0.29, 0.07, 0.095, 0.006, 2), graphite, 0, 0.135, 0);
  for (const s of [-1, 1]) {
    add(actuator, chamferBox(0.01, 0.066, 0.091, 0.003, 2), orange, s * 0.15, 0.135, 0);
    for (const z of [-0.018, 0.018]) {
      const fit = add(actuator, new THREE.CylinderGeometry(0.0045, 0.0045, 0.009, 20), graphiteDark, s * 0.1595, 0.148, z);
      fit.rotation.z = H;
      const nut = add(actuator, new THREE.CylinderGeometry(0.0058, 0.0058, 0.003, 6), steelPlain, s * 0.1565, 0.148, z, false);
      nut.rotation.z = H;
    }
  }
  add(actuator, chamferBox(0.19, 0.036, 0.004, 0.0012), graphiteDark, 0, 0.14, 0.0475, false);
  add(actuator, chamferBox(0.19, 0.004, 0.003, 0.001), orange, 0, 0.115, 0.048, false);
  for (let i = 0; i < 5; i++) add(actuator, new THREE.BoxGeometry(0.0022, 0.022, 0.001), socketMat, -0.07 + i * 0.008, 0.14, 0.0498, false);
  const lens = add(actuator, new THREE.CylinderGeometry(0.0028, 0.0028, 0.002, 20), led, 0.075, 0.14, 0.05, false);
  lens.rotation.x = H;
  for (const x of [-0.128, 0.128]) for (const y of [0.112, 0.158]) screw(actuator, x, y, 0.0475, '+z');
  add(actuator, chamferBox(0.1, 0.012, 0.075, 0.002), graphite, 0, 0.176, 0);
  for (const x of [-0.038, 0.038]) for (const z of [-0.026, 0.026]) screw(actuator, x, 0.182, z, '+y');
  add(actuator, new THREE.CylinderGeometry(0.03, 0.03, 0.024, 40), graphite, 0, 0.194, 0);
  add(actuator, new THREE.CylinderGeometry(0.0305, 0.0305, 0.005, 40), orange, 0, 0.194, 0, false);
  add(actuator, new THREE.CylinderGeometry(0.021, 0.021, 1.4, 40), steelPlain, 0, 0.906, 0); // gantry tube, exits frame
  scene.add(actuator);

  // ---------- Framing ----------
  // Envelope of all motion (tube excluded so it always leaves the top of frame).
  const FIT = [];
  for (const x of [-TABLE_W / 2, TABLE_W / 2]) for (const z of [-TABLE_D / 2, TABLE_D / 2]) for (const y of [0, -0.03]) FIT.push([x, y, z]);
  for (const x of [-0.166, 0.166]) for (const z of [-0.05, 0.05]) for (const y of [0.01, 0.482]) FIT.push([x, y, z]);
  FIT.push([RULER_X - RULER_W / 2, RULER_H, 0.003], [RULER_X - RULER_W / 2, RULER_H, -0.021]);

  let theta = 0.42;
  function fitCamera(aspect) {
    const ct = Math.cos(theta), st = Math.sin(theta), ce = Math.cos(ELEV), se = Math.sin(ELEV);
    camera.position.set(TARGET.x + st * ce * DIST, TARGET.y + se * DIST, TARGET.z + ct * ce * DIST);
    camera.up.set(0, 1, 0);
    camera.lookAt(TARGET);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y, z] of FIT) {
      const dx = x - TARGET.x, dy = y - TARGET.y, dz = z - TARGET.z;
      const sx = dx * ct - dz * st, sy = dy * ce - (dx * st + dz * ct) * se;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    const pad = 0.035 * Math.max(x1 - x0, y1 - y0);
    let w = x1 - x0 + 2 * pad, h = y1 - y0 + 2 * pad;
    if (w / h < aspect) w = h * aspect; else h = w / aspect;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    Object.assign(camera, { left: cx - w / 2, right: cx + w / 2, top: cy + h / 2, bottom: cy - h / 2 });
    camera.updateProjectionMatrix();
  }

  // ---------- Frame application ----------
  const m4 = new THREE.Matrix4();
  let last = REST;
  function apply(f) {
    const p = finiteVec(f.p, REST.p), l = finiteVec(f.left, REST.left), r = finiteVec(f.right, REST.right), q = f.q;
    cube.position.set(p.x, p.y, p.z);
    if (q && [q.x, q.y, q.z, q.w].every(Number.isFinite) && q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w > 1e-8) {
      cube.quaternion.set(q.x, q.y, q.z, q.w).normalize();
    } else cube.quaternion.identity();
    jawL.position.set(l.x, l.y, l.z);
    jawR.position.set(r.x, r.y, r.z);
    actuator.position.set((l.x + r.x) / 2, (l.y + r.y) / 2, (l.z + r.z) / 2);

    // Lowest point of the rotated cube drives the ruler marker and contact shadow.
    const e = m4.makeRotationFromQuaternion(cube.quaternion).elements;
    const h = Math.max(0, p.y - 0.04 * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])));
    marker.position.y = Math.min(h, RULER_H);
    const k = 1 + h * 5;
    cubeBlob.position.set(p.x, 0.0005, p.z);
    cubeBlob.scale.set(0.12 * k, 0.12 * k, 1);
    cubeBlob.material.opacity = 0.55 * Math.max(0, 1 - h / 0.25);
    const lift = Math.max(0, actuator.position.y - 0.045);
    gripBlob.position.set(actuator.position.x, 0.0004, actuator.position.z);
    gripBlob.material.opacity = 0.3 * Math.max(0, 1 - lift / 0.35);
  }

  // ---------- Rendering ----------
  const size = new THREE.Vector2();
  let disposed = false, raf = 0;
  function draw(frame) {
    if (disposed) return;
    if (frame) last = frame;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (renderer.getPixelRatio() !== dpr) renderer.setPixelRatio(dpr);
    const w = Math.max(1, Math.round(canvas.clientWidth || canvas.width));
    const h = Math.max(1, Math.round(canvas.clientHeight || canvas.height));
    renderer.getSize(size);
    if (size.x !== w || size.y !== h) renderer.setSize(w, h, false);
    apply(last);
    fitCamera(w / h);
    renderer.render(scene, camera);
  }

  // ---------- Buttonless orbit around the vertical axis ----------
  const prevStyle = { touchAction: canvas.style.touchAction, cursor: canvas.style.cursor };
  canvas.style.touchAction = 'pan-y';
  canvas.style.cursor = 'grab';
  let dragId = null, lastX = 0;
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
  const onDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragId = e.pointerId; lastX = e.clientX;
    canvas.setPointerCapture?.(e.pointerId);
    canvas.style.cursor = 'grabbing';
  };
  const onMove = (e) => {
    if (e.pointerId !== dragId) return;
    theta = (theta - (e.clientX - lastX) * 0.008) % (Math.PI * 2);
    lastX = e.clientX;
    schedule();
  };
  const onUp = (e) => {
    if (e.pointerId !== dragId) return;
    dragId = null;
    if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    canvas.style.cursor = 'grab';
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
    Object.assign(canvas.style, prevStyle);
    const geos = new Set(), mats = new Set();
    scene.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) [].concat(o.material).forEach((m) => mats.add(m));
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    envRT.dispose();
    key.shadow.map?.dispose();
    renderer.dispose();
  }

  return { draw, dispose, camera: {
    views: ['3d','side'], hint: 'Drag to rotate · Fit restores the starting view',
    preset(name) { theta = name==='side' ? 0 : .42; draw(); },
    fit() { theta=.42; draw(); },
    getState() {return {theta};}
  } };
}
