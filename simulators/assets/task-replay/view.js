// Conceptual task replay viewer (24 Dec 2026). Draws one validated scene (contract in ./model.mjs) in 3D with Three.js and
// as a 2D plan, with play, pause and restart, the evidence and hypothesis ledger, the physical tests still needed and a
// local editor of measurements and obstacles. The editor works on a copy in this browser only: nothing is saved or sent.
// Without WebGL the 2D plan and every text remain. The viewer tears itself down when its host leaves the document.
import * as T from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/addons/GLTFLoader.js';
import { cargoUI, installCargo } from './cargo.js';
import { VISUAL_MODELS, checkScene, label, ledger, localVariant, path, pathLength, physicalTests, testText, turnRadius, validateScene } from './model.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const COLORS = { floor: 0x2b3f4f, envelope: 0x5f7c8c, conflict: 0xb34747, start: 0x519ff1, end: 0x35cdad, obstacle: 0xe97742, robot: 0xcfdce3, dark: 0x162330, item: 0x65c7ff };
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const flagged = (check) => new Set([...check.conflicts, ...check.undetermined].filter((c) => c.index !== undefined).map((c) => c.index));

// mode: 'frozen' (the scene of an issued release), 'example' (synthetic) or 'draft' (operator preview).
export function mount(root, input, { language = 'en', mode = 'frozen', releaseId = '', onScene = null } = {}) {
  const original = structuredClone(input);
  let lang = language === 'es' ? 'es' : 'en';
  let working = structuredClone(input);
  let view = null, current = null, pending = null;
  // The original as validated: the frozen (or example) measurements that a local edit never overwrites (review R1).
  const base = validateScene(original).scene ?? null;
  const t = (k, v) => label(lang, k, v);
  // Review R1: a pending editor update never outlives the form it read; reset, replacement and leaving cancel it.
  const cancel = () => { clearTimeout(pending); pending = null; };

  function draw() {
    cancel();
    view?.destroy();
    const checked = validateScene(working);
    root.innerHTML = '';
    const box = document.createElement('section');
    box.className = 'tr';
    box.lang = lang;
    root.append(box);
    if (checked.problems) {
      box.innerHTML = `<h3>${esc(t('title'))}</h3><p class="q-err">${esc(t('invalid'))} ${checked.problems.map((p) => esc(`${p.field} (${p.problem.replace(/_/g, ' ')})`)).join('; ')}</p>`;
      if (JSON.stringify(working) !== JSON.stringify(original)) box.append(editor(box));
      return;
    }
    const variant = localVariant(base, checked.scene);
    current = variant.scene;
    view = render(box, variant.scene, variant.changed);
    onScene?.(variant.scene);
  }

  function render(box, scene, changed) {
    const check = checkScene(scene);
    const issues = [...check.conflicts, ...check.undetermined];
    const origin = mode === 'frozen' ? t('frozen', { release: releaseId }) : mode === 'example' ? t('example') : '';
    const edited = JSON.stringify(working) !== JSON.stringify(original);
    const model = scene.visual_model ? VISUAL_MODELS[scene.visual_model] : null;
    box.innerHTML = `<h3>${esc(t('title'))}</h3>
      <p class="notice tr-terms">${esc(t('terms'))}</p>
      <p class="lbl tr-origin">${esc(origin)}${edited ? ` <b>${esc(t('local'))}</b>` : ''}</p>
      <p class="tr-lang"><span class="lbl">${esc(t('language'))}:</span> <button type="button" class="btn ghost" data-lang="en" aria-pressed="${lang === 'en'}">English</button> <button type="button" class="btn ghost" data-lang="es" aria-pressed="${lang === 'es'}">Español</button></p>
      <dl class="db-kv"><dt>${esc(t('task'))}</dt><dd>${esc(scene.task.title)}</dd><dt>${esc(t('option'))}</dt><dd>${esc(scene.option.title)}</dd><dt>${esc(t('configuration'))}</dt><dd>${esc(scene.option.configuration)}</dd><dt>${esc(t('robot_class'))}</dt><dd>${esc(t(scene.robot_class))}</dd><dt>${esc(t('pattern'))}</dt><dd>${esc(t(scene.pattern))}</dd><dt>${esc(t('visual_model'))}</dt><dd>${model ? `${esc(model.name)} · ${esc(model.authors)} · <a href="/simulators/assets/models/${esc(scene.visual_model)}/LICENSE.txt">${esc(model.licence)}</a>. ${esc(t('model_note'))}` : esc(t('generic'))}</dd></dl>
      <p class="tr-check" role="status"><b>${esc(t(check.status))}</b></p>${issues.length ? `<ul class="tr-conflicts">${issues.map((c) => `<li>${esc(t('c_' + c.kind, { label: c.label, point: c.point }))}</li>`).join('')}</ul>` : ''}
      ${mode === 'example' ? cargoUI(lang === 'es') : ''}
      <div class="tr-stage" style="width:100%;min-height:120px"></div>
      <p class="tr-controls"><button type="button" class="btn" data-play${check.playable ? '' : ' disabled'}>${esc(t('play'))}</button> <button type="button" class="btn ghost" data-pause>${esc(t('pause'))}</button> <button type="button" class="btn ghost" data-restart>${esc(t('restart'))}</button>
      <label>${esc(t('orbit'))} <input type="range" min="-180" max="180" value="30" data-orbit></label> <label>${esc(t('tilt'))} <input type="range" min="15" max="85" value="50" data-tilt></label></p>
      <p class="tr-step" role="status" aria-live="polite"></p><p class="lbl">${esc(t('pace'))}</p>
      <figure class="tr-plan"><figcaption class="lbl">${esc(t('plan'))}</figcaption>${plan(scene, check)}</figure>
      <h4>${esc(t('ledger'))}</h4><div class="db-scroll"><table class="db-table tr-ledger"><thead><tr><th scope="col">${esc(t('group'))}</th><th scope="col">${esc(t('basis'))}</th><th scope="col">${esc(t('source'))}</th><th scope="col">${esc(t('class'))}</th>${changed.length ? `<th scope="col">${esc(t('report_version'))}</th>` : ''}</tr></thead><tbody>${ledger(scene).map((l) => {
        const local = changed.includes(l.group), frozen = base?.measurements[l.group];
        return `<tr data-group="${l.group}"><td>${esc(t(l.group))}</td><td>${esc(t(l.basis))}</td><td>${esc(local ? t('local_variant') : l.source)}</td><td><b data-class>${esc(local ? t('local_hypothesis') : t(l.class))}</b></td>${changed.length ? `<td data-frozen>${local && frozen ? `${esc(t(frozen.basis))} · ${esc(frozen.source)}` : ''}</td>` : ''}</tr>`;
      }).join('')}</tbody></table></div>
      <h4>${esc(t('tests'))}</h4><ol class="tr-tests">${physicalTests(scene, check).map((x) => `<li>${esc(testText(lang, x))}</li>`).join('')}</ol>${scene.notes ? `<p><b>${esc(t('notes'))}:</b> ${esc(scene.notes)}</p>` : ''}`;
    box.append(editor(box));
    box.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => { lang = b.dataset.lang; draw(); }));
    return stage(box, scene, check);
  }

  function plan(scene, check) {
    const { length: L, width: W } = scene.area, s = 600 / Math.max(L, W), pts = path(scene);
    const bad = flagged(check);
    const poly = pts.map((p) => `${(p.x * s).toFixed(1)},${(p.z * s).toFixed(1)}`).join(' ');
    const env = scene.pattern === 'mobile_transfer'
      ? `<polyline points="${poly}" fill="none" stroke="${hex(check.playable ? COLORS.envelope : COLORS.conflict)}" stroke-opacity=".55" stroke-width="${(scene.envelope.half_width * 2 * s).toFixed(1)}" stroke-linejoin="round"/>${pts.slice(1, -1).map((p) => `<circle cx="${p.x * s}" cy="${p.z * s}" r="${turnRadius(scene.envelope) * s}" fill="none" stroke="#dfe7ec" stroke-opacity=".6" stroke-dasharray="3 5"/>`).join('')}`
      : `<circle cx="${scene.points.base.x * s}" cy="${scene.points.base.z * s}" r="${scene.envelope.reach * s}" fill="${hex(COLORS.envelope)}" fill-opacity=".25" stroke="${hex(COLORS.envelope)}"/><circle cx="${scene.points.base.x * s}" cy="${scene.points.base.z * s}" r="${scene.envelope.base_radius * s}" fill="${hex(COLORS.robot)}"/>`;
    const obstacles = scene.obstacles.map((o, i) => `<rect x="${((o.x - o.width / 2) * s).toFixed(1)}" y="${((o.z - o.depth / 2) * s).toFixed(1)}" width="${(o.width * s).toFixed(1)}" height="${(o.depth * s).toFixed(1)}" fill="${hex(bad.has(i) ? COLORS.conflict : COLORS.obstacle)}"><title>${esc(o.label)}</title></rect>`).join('');
    const dot = (p, c, txt) => `<circle cx="${p.x * s}" cy="${p.z * s}" r="7" fill="${hex(c)}"/><text x="${p.x * s + 10}" y="${p.z * s - 8}" fill="#dfe7ec" font-size="14">${esc(txt)}</text>`;
    const summary = `${t('area')} ${L} × ${W} m. ${scene.obstacles.length} ${t('obstacles').toLowerCase()}. ${t(check.status)}`;
    return `<svg viewBox="-10 -10 ${L * s + 20} ${W * s + 20}" role="img" aria-label="${esc(summary)}" style="width:100%;max-width:720px;height:auto;background:#122433"><rect x="0" y="0" width="${L * s}" height="${W * s}" fill="${hex(COLORS.floor)}"/>${env}<polyline points="${poly}" fill="none" stroke="#dfe7ec" stroke-dasharray="6 6"/>${obstacles}${dot(scene.points.start, COLORS.start, 'A')}${dot(scene.points.end, COLORS.end, 'B')}</svg>`;
  }

  function editor(box) {
    const d = document.createElement('details');
    d.className = 'tr-editor';
    const s = working, mobile = s.pattern === 'mobile_transfer';
    const n = (p, v, k) => `<label>${esc(t(k))} <input type="number" step="0.05" inputmode="decimal" data-p="${p}" value="${esc(v ?? '')}"></label>`;
    const xz = (p, v, name) => `<fieldset><legend>${esc(name)}</legend><label>X (m) <input type="number" step="0.05" data-p="${p}.x" value="${esc(v?.x ?? '')}"></label> <label>Z (m) <input type="number" step="0.05" data-p="${p}.z" value="${esc(v?.z ?? '')}"></label></fieldset>`;
    d.innerHTML = `<summary>${esc(t('editor'))}</summary><p class="lbl">${esc(t('local'))}</p><form class="pl-form" novalidate>
      <fieldset><legend>${esc(t('area'))}</legend>${n('area.length', s.area?.length, 'length')} ${n('area.width', s.area?.width, 'width')}</fieldset>
      ${xz('points.start', s.points?.start, 'A')}${xz('points.end', s.points?.end, 'B')}${mobile ? (s.points?.waypoints ?? []).map((w, i) => xz(`points.waypoints.${i}`, w, `${t('layout')} ${i + 1}`) + `<button type="button" class="btn ghost" data-del="waypoints" data-i="${i}">${esc(t('remove'))}</button>`).join('') + `<button type="button" class="btn ghost" data-add="waypoints">${esc(t('add_waypoint'))}</button>` : xz('points.base', s.points?.base, t('base'))}
      <fieldset><legend>${esc(t('envelope'))}</legend>${mobile ? n('envelope.half_width', s.envelope?.half_width, 'half_width') + n('envelope.ahead', s.envelope?.ahead, 'ahead') + n('envelope.behind', s.envelope?.behind, 'behind') : n('envelope.reach', s.envelope?.reach, 'reach') + n('envelope.clearance', s.envelope?.clearance, 'clearance') + n('envelope.base_radius', s.envelope?.base_radius, 'base_radius')}</fieldset>
      ${(s.obstacles ?? []).map((o, i) => `<fieldset><legend>${esc(t('obstacles'))} ${i + 1}</legend><label>${esc(t('label'))} <input type="text" maxlength="200" data-p="obstacles.${i}.label" data-text value="${esc(o.label)}"></label>${['x', 'z', 'width', 'depth', 'height'].map((k) => n(`obstacles.${i}.${k}`, o[k], k === 'x' || k === 'z' ? k : k)).join('')}<button type="button" class="btn ghost" data-del="obstacles" data-i="${i}">${esc(t('remove'))}</button></fieldset>`).join('')}
      <button type="button" class="btn ghost" data-add="obstacles">${esc(t('add_obstacle'))}</button>
      </form><p><button type="button" class="btn ghost" data-reset>${esc(t('reset'))}</button> <button type="button" class="btn ghost" data-copy>${esc(t('copy'))}</button></p><p class="lbl" role="status" data-copy-out></p>`;
    d.open = root.dataset.editorOpen === 'true';
    d.addEventListener('toggle', () => { root.dataset.editorOpen = d.open ? 'true' : ''; });
    const form = d.querySelector('form');
    form.addEventListener('input', () => {
      cancel();
      pending = setTimeout(() => {
        pending = null;
        if (!form.isConnected) return;
        const next = structuredClone(working);
        for (const el of form.querySelectorAll('[data-p]')) {
          const keys = el.dataset.p.split('.'), last = keys.pop();
          let o = next;
          for (const k of keys) o = o[k] ??= {};
          o[last] = el.dataset.text !== undefined ? el.value : el.value.trim() === '' ? null : Number(el.value);
        }
        working = next;
        const focus = document.activeElement?.dataset?.p;
        draw();
        if (focus) root.querySelector(`[data-p="${focus}"]`)?.focus();
      }, 250);
    });
    d.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => {
      cancel();
      working = structuredClone(working);
      const c = { x: (working.area?.length ?? 4) / 2, z: (working.area?.width ?? 3) / 2 };
      if (b.dataset.add === 'obstacles') { (working.obstacles ??= []).push({ label: `${t('obstacles')} ${working.obstacles.length + 1}`, ...c, width: 0.5, depth: 0.5, height: 1 }); working.measurements.obstacles ??= { basis: 'assumption', source: 'Local edit in this browser' }; }
      else (working.points.waypoints ??= []).push(c);
      draw();
    }));
    d.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      cancel();
      working = structuredClone(working);
      const list = b.dataset.del === 'obstacles' ? working.obstacles : working.points.waypoints;
      list.splice(Number(b.dataset.i), 1);
      if (b.dataset.del === 'obstacles' && !list.length) delete working.measurements.obstacles;
      draw();
    }));
    d.querySelector('[data-reset]').addEventListener('click', () => { cancel(); working = structuredClone(original); draw(); });
    d.querySelector('[data-copy]').addEventListener('click', async () => {
      const out = d.querySelector('[data-copy-out]');
      try { await navigator.clipboard.writeText(JSON.stringify(current ?? working, null, 2)); out.textContent = t('copied'); } catch { out.textContent = JSON.stringify(current ?? working); }
    });
    return d;
  }

  function stage(box, scene, check) {
    const host = box.querySelector('.tr-stage'), stepEl = box.querySelector('.tr-step');
    const setStep = (k) => { const txt = t(k); if (stepEl.textContent !== txt) stepEl.textContent = txt; };
    const fallback = () => { box.querySelector('[data-cargo]')?.remove(); host.innerHTML = `<p class="notice">${esc(t('no_webgl'))}</p>`; box.querySelectorAll('[data-play],[data-pause],[data-restart],[data-orbit],[data-tilt]').forEach((el) => { el.disabled = true; }); };
    let renderer;
    try { renderer = new T.WebGLRenderer({ antialias: true }); } catch { fallback(); setStep(check.playable ? 's_start' : 's_blocked'); return { destroy() {} }; }
    host.append(renderer.domElement);
    renderer.domElement.setAttribute('aria-hidden', 'true');
    const scene3 = new T.Scene(), camera = new T.PerspectiveCamera(40, 1, 0.01, 500);
    scene3.background = new T.Color(0x122433);
    scene3.add(new T.HemisphereLight(0xffffff, 0x8899aa, 2));
    const sun = new T.DirectionalLight(0xffffff, 2); sun.position.set(4, 9, 5); scene3.add(sun);
    const mat = (c) => new T.MeshStandardMaterial({ color: c });
    const box3 = (parent, x, y, z, w, h, d, c) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), mat(c)); o.position.set(x, y, z); parent.add(o); return o; };
    const { length: L, width: W } = scene.area, pts = path(scene), mobile = scene.pattern === 'mobile_transfer';
    const bad = flagged(check);
    box3(scene3, L / 2, -0.05, W / 2, L, 0.1, W, COLORS.floor);
    for (const [i, o] of scene.obstacles.entries()) box3(scene3, o.x, o.height / 2, o.z, o.width, o.height, o.depth, bad.has(i) ? COLORS.conflict : COLORS.obstacle);
    for (const [p, c] of [[scene.points.start, COLORS.start], [scene.points.end, COLORS.end]]) box3(scene3, p.x, 0.01, p.z, 0.7, 0.02, 0.7, c);
    const envColor = check.playable ? COLORS.envelope : COLORS.conflict;
    if (mobile) for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.z - a.z);
      const seg = box3(scene3, (a.x + b.x) / 2, 0.005, (a.z + b.z) / 2, len + scene.envelope.half_width * 2, 0.01, scene.envelope.half_width * 2, envColor);
      seg.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); seg.material.transparent = true; seg.material.opacity = 0.5;
    } else {
      const ring = new T.Mesh(new T.RingGeometry(Math.max(0.01, scene.envelope.reach - 0.03), scene.envelope.reach, 64), new T.MeshBasicMaterial({ color: envColor, side: T.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(scene.points.base.x, 0.012, scene.points.base.z); scene3.add(ring);
    }
    // Robot: a verified humanoid visual model or a generic shape for the class. Never sized from the mesh.
    const rig = new T.Group(); scene3.add(rig);
    const arm = { upper: null, fore: null };
    const cls = scene.robot_class, hw = mobile ? scene.envelope.half_width : 0.3;
    if (cls === 'amr' || cls === 'mobile_manipulator') {
      box3(rig, 0, 0.18, 0, Math.min(1.2, hw * 2), 0.3, Math.max(0.2, hw * 1.6), COLORS.dark);
      if (cls === 'mobile_manipulator') { box3(rig, 0, 0.75, 0, 0.12, 0.9, 0.12, COLORS.robot); box3(rig, 0.25, 1.15, 0, 0.5, 0.08, 0.08, COLORS.robot); }
    } else if (cls === 'cobot' || cls === 'industrial_robot') {
      const base = new T.Mesh(new T.CylinderGeometry(0.15, 0.18, 0.3, 24), mat(COLORS.dark)); base.position.y = 0.15; rig.add(base);
      arm.upper = new T.Group(); arm.upper.position.y = 0.45; rig.add(arm.upper);
      box3(arm.upper, scene.envelope.reach * 0.275, 0, 0, scene.envelope.reach * 0.55, 0.08, 0.08, COLORS.robot);
      arm.fore = new T.Group(); arm.fore.position.x = scene.envelope.reach * 0.55; arm.upper.add(arm.fore);
      box3(arm.fore, scene.envelope.reach * 0.25, 0, 0, scene.envelope.reach * 0.5, 0.07, 0.07, COLORS.robot);
    }
    let proxy = null;
    if (cls === 'humanoid') proxy = box3(rig, 0, 0.8, 0, 0.45, 1.6, 0.35, COLORS.robot);
    if (!mobile) rig.position.set(scene.points.base.x, 0, scene.points.base.z);
    const item = box3(scene3, scene.points.start.x, 0.15, scene.points.start.z, 0.4, 0.3, 0.4, COLORS.item);
    let closed = false, dirty = true, playing = false, time = 0, last = null;
    const dispose = (o) => o.traverse((x) => { x.geometry?.dispose(); for (const m of [x.material].flat()) if (m) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); } });
    if (cls === 'humanoid' && scene.visual_model) new GLTFLoader().load(`/simulators/assets/models/${scene.visual_model}/${scene.visual_model}.glb`, ({ scene: g }) => {
      if (closed) { dispose(g); return; }
      proxy.visible = false; g.rotation.y = Math.PI / 2; rig.add(g); dirty = true;
    }, undefined, () => {});
    const total = pathLength(pts), move = mobile ? Math.max(4, total / 0.6) : 4, end = move + 4;
    const at = (u) => { let d = u * total; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z); if (d <= l || i === pts.length - 1) { const k = l ? Math.min(1, d / l) : 0; return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, h: Math.atan2(b.z - a.z, b.x - a.x) }; } d -= l; } return { ...pts[0], h: 0 }; };
    const play = box.querySelector('[data-play]'), orbit = box.querySelector('[data-orbit]'), tilt = box.querySelector('[data-tilt]');
    play.addEventListener('click', () => { if (time >= end) time = 0; playing = true; last = null; });
    box.querySelector('[data-pause]').addEventListener('click', () => { playing = false; });
    box.querySelector('[data-restart]').addEventListener('click', () => { time = 0; last = null; playing = check.playable; dirty = true; });
    orbit.addEventListener('input', () => { dirty = true; }); tilt.addEventListener('input', () => { dirty = true; });
    const cargo = mode === 'example' ? installCargo(box, item, lang === 'es', dispose, () => { dirty = true; }) : null;
    const resize = new ResizeObserver(() => { dirty = true; }); resize.observe(host);
    renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); destroy(); fallback(); });
    function pose() {
      const sm = (x) => x * x * (3 - 2 * x), u = sm(Math.min(1, Math.max(0, (time - 2) / move)));
      const p = mobile ? at(u) : { x: scene.points.start.x + (scene.points.end.x - scene.points.start.x) * u, z: scene.points.start.z + (scene.points.end.z - scene.points.start.z) * u };
      if (mobile) { rig.position.set(p.x, 0, p.z); rig.rotation.y = -p.h; }
      else {
        const dx = p.x - scene.points.base.x, dz = p.z - scene.points.base.z;
        rig.rotation.y = -Math.atan2(dz, dx);
        if (arm.upper) {
          const r = Math.min(Math.hypot(dx, dz), scene.envelope.reach * 0.99), a = scene.envelope.reach * 0.55, b = scene.envelope.reach * 0.5, h = 0.3 - 0.45, d = Math.hypot(r, h);
          const cosB = Math.min(1, Math.max(-1, (a * a + b * b - d * d) / (2 * a * b))), cosA = Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d)));
          arm.upper.rotation.z = Math.atan2(h, r) + Math.acos(cosA); arm.fore.rotation.z = -(Math.PI - Math.acos(cosB));
        }
      }
      const carried = time >= 2 && time <= move + 2;
      item.position.set(p.x, carried ? (mobile ? (cls === 'amr' ? 0.48 : 0.9) : 0.35) : 0.15, p.z);
      cargo?.pose(camera, p, carried, cls === 'humanoid', Number(orbit.value), Number(tilt.value));
      box.dataset.time = time.toFixed(2);
      setStep(!check.playable ? 's_blocked' : time < 2 ? 's_start' : time <= move + 2 ? 's_move' : time < end ? 's_end' : 's_done');
    }
    renderer.setAnimationLoop((now) => {
      if (!root.isConnected || !host.isConnected) { cancel(); destroy(); return; }
      if (!playing && !dirty) return;
      if (playing) { time = Math.min(end, time + (now - (last ?? now)) / 1000); last = now; if (time >= end) playing = false; }
      if (dirty) {
        const w = Math.max(1, host.clientWidth), h = Math.round(Math.min(460, Math.max(220, w * 0.62)));
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
        const r = Math.hypot(L, W) * 1.25 + 1.5, a = Number(orbit.value) * Math.PI / 180, e = Number(tilt.value) * Math.PI / 180;
        camera.position.set(L / 2 + r * Math.cos(e) * Math.sin(a), r * Math.sin(e), W / 2 + r * Math.cos(e) * Math.cos(a)); camera.lookAt(L / 2, 0.3, W / 2); dirty = false;
      }
      pose(); renderer.render(scene3, camera);
    });
    function destroy() { if (closed) return; closed = true; cargo?.destroy(); resize.disconnect(); renderer.setAnimationLoop(null); dispose(scene3); renderer.dispose(); renderer.domElement.remove(); }
    return { destroy, state: () => ({ time, playing, end }) };
  }

  draw();
  return { destroy: () => { cancel(); view?.destroy(); }, scene: () => structuredClone(working), language: () => lang, state: () => view?.state?.() };
}
