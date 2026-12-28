// Humanoid Skills Lab page (WH-HSL-20261218). Recorded comparison first; fresh runs, batches and the push test
// run in workers that are terminated after each job. Scoring and file checks come from humanoid-skills-core.js,
// shared with the Node runner and the tests; the zone and footprint drawn here use the same functions.
import * as core from '../humanoid-skills-core.js';


const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const signed = (v, d = 0) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}`;
const FRAME_S = 1 / core.SAMPLE_HZ, LAST_T = (core.TRACE_SAMPLES - 1) * FRAME_S;
const WORKER_URL = new URL('./worker.js', import.meta.url);
const ASSETS = new URL('./', import.meta.url);

async function init(root) {
  const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
  const status = $('[data-hsl-status]'), message = $('[data-hsl-message]'), stage = $('[data-hsl-stage]'), canvas = $('[data-hsl-canvas]');
  const timeline = $('[data-hsl-timeline]'), timeOut = $('[data-hsl-time]'), playButton = $('[data-hsl-play]'), bigPlay = $('[data-hsl-big-play]');
  const say = (text) => { status.textContent = text; };
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const reducedBox = $('[data-hsl-reduced]'); reducedBox.checked = reducedQuery.matches;
  const workers = new Set();
  const spawn = () => { const w = new Worker(WORKER_URL, { type: 'module' }); workers.add(w); return w; };
  const retire = (w) => { w.terminate(); workers.delete(w); };
  addEventListener('pagehide', () => workers.forEach((w) => w.terminate()));

  // --- page provenance: what this page runs. Every file is checked against it. ---
  let pageProv;
  try {
    const p = await (await fetch(new URL('provenance.json', ASSETS))).json();
    pageProv = { modelSha256: p.modelSha256, policySha256: p.policySha256, engineSha256: p.engineSha256, codeSha256: p.codeSha256, engineVersion: core.ENGINE_VERSION, source: p.source };
    $('[data-hsl-provenance]').textContent = `Model ${p.modelSha256.slice(0, 12)}…, policy ${p.policySha256.slice(0, 12)}…, engine ${p.engineSha256.slice(0, 12)}… (MuJoCo ${core.ENGINE_VERSION}), code ${p.codeSha256.slice(0, 12)}…, scoring ${core.CORE_VERSION}. Source ${p.source.repository} at ${p.source.commit.slice(0, 12)}.`;
  } catch (error) { say(`The lab cannot read its own provenance file (${error.message}), so it will not load or score any run.`); message.innerHTML = '<p>Provenance unavailable. The recorded results below this lab still apply.</p>'; return; }
  const exportProvenance = (engine) => ({ modelSha256: pageProv.modelSha256, policySha256: pageProv.policySha256, engineSha256: pageProv.engineSha256, codeSha256: pageProv.codeSha256, source: pageProv.source, coreVersion: core.CORE_VERSION, engine: engine ?? { id: 'mujoco', version: core.ENGINE_VERSION }, timestepS: core.TIMESTEP_S, sampleHz: core.SAMPLE_HZ, durationS: core.DURATION_S, command: [0.35, 0, 0], generator: 'simulators/assets/humanoid-skills/worker.js', runtime: `browser (${navigator.userAgent.slice(0, 120)})` });
  const units = { length: 'm', angle: 'deg', time: 's', mass: 'kg', force: 'N', torque: 'N·m', speed: 'm/s', angularSpeed: 'rad/s' };

  // --- inputs ---------------------------------------------------------------
  const numberInput = (name, range, value, step, label, hint) => `<label>${esc(label)} <span class="hsl-unit">(${esc(range.unit)}, ${range.min} to ${range.max})</span><input type="number" data-hsl-in="${name}" min="${range.min}" max="${range.max}" step="${step}" value="${value}">${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
  const inputSteps = { offsetXcm: 0.5, offsetYcm: 0.5, massKg: 0.01, friction: 0.01 };
  $('[data-hsl-inputs]').innerHTML = Object.entries(core.INPUT_RANGES).map(([k, r]) => numberInput(`input.${k}`, r, r.default, inputSteps[k], r.label, r.changes)).join('');
  const targetLabels = { centerXm: 'Zone centre X', centerYm: 'Zone centre Y', halfWidthXm: 'Half width X', halfWidthYm: 'Half width Y', tiltToleranceDeg: 'Tilt tolerance', dwellS: 'Dwell (final window)' };
  $('[data-hsl-target-inputs]').innerHTML = Object.entries(core.TARGET_RANGES).map(([k, r]) => numberInput(`target.${k}`, r, r.default, k.endsWith('Deg') ? 0.5 : 0.01, targetLabels[k])).join('');
  const pushLabels = { forceN: 'Push force', startS: 'Push start', durationS: 'Push duration', recoveryWindowS: 'Recovery window' };
  $('[data-hsl-push-inputs]').innerHTML = Object.entries(core.PUSH_RANGES).map(([k, r]) => numberInput(`push.${k}`, r, r.default, k === 'forceN' ? 1 : 0.01, pushLabels[k])).join('') + '<p class="hsl-small">Force on the pelvis along world +Y (sideways). A fall inside the recovery window after the push ends counts as not recovered.</p>';
  const batchDefaults = { offsetXcm: [-10, 10], offsetYcm: [-5, 5], massKg: [0.4, 1.2], friction: [0.4, 1] };
  $('[data-hsl-ranges]').innerHTML = `<p class="hsl-small">Sampling ranges (uniform, inclusive)</p>` + Object.entries(core.INPUT_RANGES).map(([k, r]) => `<fieldset><legend>${esc(r.label)} (${esc(r.unit)})</legend>${numberInput(`range.${k}.min`, r, batchDefaults[k][0], inputSteps[k], 'Minimum')}${numberInput(`range.${k}.max`, r, batchDefaults[k][1], inputSteps[k], 'Maximum')}</fieldset>`).join('');
  const read = (prefix) => Object.fromEntries($$(`[data-hsl-in^="${prefix}."]`).map((n) => [n.dataset.hslIn.slice(prefix.length + 1), Number(n.value)]));
  const readRanges = () => { const flat = read('range'), out = {}; for (const [k, v] of Object.entries(flat)) { const [name, side] = k.split('.'); (out[name] ??= {})[side] = v; } return out; };
  $('[data-hsl-defaults]').addEventListener('click', () => { for (const [k, r] of Object.entries(core.INPUT_RANGES)) $(`[data-hsl-in="input.${k}"]`).value = r.default; });

  const deepFreeze = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(deepFreeze); Object.freeze(o); } return o; };
  // --- viewer -----------------------------------------------------------------
  const viewer = await createViewer({ canvas, stage, onRender: () => {} }).catch((error) => ({ failed: error.message }));
  if (viewer.failed) { message.hidden = false; message.dataset.kind = 'warning'; message.innerHTML = `<p>3D view unavailable: ${esc(viewer.failed)} Numbers, criteria, batches and files still work, and the recorded results are listed below the lab.</p>`; stage.dataset.swbUnavailable = '3D view unavailable in this browser · numbers and results still work'; }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); message.hidden = false; message.dataset.kind = 'warning'; message.innerHTML = '<p>The graphics context was lost. Reload the page to restore the 3D view; numbers and results stay valid.</p>'; });

  // --- slots and the common clock ---------------------------------------------
  const pickers = { a: $('[data-hsl-pick="a"]'), b: $('[data-hsl-pick="b"]') };
  const library = new Map(); // id -> slot source
  const slots = { a: null, b: null };
  let t = 0, playing = false, speed = 1, last = 0, geometry = null;
  const setSlot = (key, slot, id) => {
    slots[key] = slot;
    syncPicker(key, slot, id);
    $(`[data-hsl-label="${key}"]`).textContent = `${key.toUpperCase()} · ${slot.label}`;
    if (!viewer.failed && geometry) viewer.setRun(key, slot);
    $(`[data-hsl-release="${key}"]`).disabled = slot.outcome?.transport?.releaseAtS == null;
    renderResults(); present();
    root.dispatchEvent(new CustomEvent('hsl:slot', { detail: { key } }));
  };
  function frameOf(slot) { return Math.max(0, Math.min(core.TRACE_SAMPLES - 1, Math.round(t / FRAME_S))); }
  function present() {
    timeline.value = String(t); timeOut.textContent = `${fmt(t)} s`;
    for (const key of ['a', 'b']) {
      const slot = slots[key], dl = $(`[data-hsl-readout="${key}"]`);
      if (!slot) { dl.innerHTML = ''; continue; }
      const state = slotState(slot, frameOf(slot));
      dl.innerHTML = state ? `<div><dt>Phase</dt><dd>${esc(state.phase)}</dd></div><div><dt>Box rise</dt><dd>${fmt(state.riseCm, 1)} cm</dd></div><div><dt>Box tilt</dt><dd>${fmt(state.tilt, 0)}°</dd></div><div><dt>Hand contact</dt><dd>${state.hands}</dd></div><div><dt>Box on floor</dt><dd>${state.floor ? 'yes' : 'no'}</dd></div><div><dt>Zone margin</dt><dd>${fmt(state.margin, 3)} m</dd></div><div><dt>Pelvis height</dt><dd>${fmt(state.pelvis, 2)} m</dd></div><div><dt>Base tilt</dt><dd>${fmt(state.baseTilt, 0)}°</dd></div>` : '<div><dt>State</dt><dd>Computing…</dd></div>';
      if (!viewer.failed && geometry) viewer.pose(key, slot, frameOf(slot), state);
    }
    if (!viewer.failed) viewer.render();
    playButton.textContent = playing ? 'Pause' : 'Play';
    playButton.setAttribute('aria-pressed', String(playing));
  }
  function slotState(slot, f) {
    const tr = slot.trace, live = slot.live;
    const src = tr ? { box: tr.box[f], q: tr.boxQuat[f], base: tr.basePos?.[f], bq: tr.baseQuat?.[f], c: tr.contacts[f], phase: tr.phase[f] } : live ? { box: live.box, q: live.boxQuat, base: live.basePos, bq: live.baseQuat, c: [+live.hand[0], +live.hand[1], +live.floor], phase: 'computing' } : null;
    if (!src) return null;
    const z0 = slot.initialBoxZ ?? src.box[2];
    const zone = core.footprintInZone(core.footprint(src.box, src.q), slot.target);
    return { phase: src.phase, riseCm: (src.box[2] - z0) * 100, tilt: core.tiltDeg(src.q), hands: `${src.c[0] ? 'L' : '–'} ${src.c[1] ? 'R' : '–'}`, hand: !!(src.c[0] || src.c[1]), floor: !!src.c[2], margin: zone.marginM, inside: zone.inside, pelvis: src.base?.[2], baseTilt: src.bq ? core.tiltDeg(src.bq) : NaN, box: src.box, q: src.q };
  }
  function seek(time) { t = Math.max(0, Math.min(LAST_T, Math.round(time / FRAME_S) * FRAME_S)); present(); }
  function tick(now) {
    if (!playing) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    t += dt * speed;
    if (t >= LAST_T) { t = LAST_T; playing = false; }
    present();
    if (playing) requestAnimationFrame(tick);
  }
  const play = () => { if (playing) return; if (t >= LAST_T) t = 0; playing = true; last = performance.now(); bigPlay.hidden = true; requestAnimationFrame(tick); present(); };
  const pausePlayback = () => { playing = false; present(); };
  playButton.addEventListener('click', () => (playing ? pausePlayback() : play()));
  bigPlay.addEventListener('click', play);
  $('[data-hsl-step]').addEventListener('click', () => { pausePlayback(); seek(t + FRAME_S); });
  $('[data-hsl-reset]').addEventListener('click', () => { pausePlayback(); seek(0); viewer.camera?.fit(); });
  $('[data-hsl-speed]').addEventListener('change', (e) => { speed = Number(e.target.value); });
  timeline.addEventListener('input', () => { const wanted = Number(timeline.value); pausePlayback(); seek(wanted); }); // read before present() rewrites the slider
  for (const key of ['a', 'b']) $(`[data-hsl-release="${key}"]`).addEventListener('click', () => { const r = slots[key]?.outcome?.transport?.releaseAtS; if (r != null) { pausePlayback(); seek(r); say(`Run ${key.toUpperCase()} releases the box at ${fmt(r, 3)} s (nearest frame ${fmt(Math.round(r / FRAME_S) * FRAME_S)} s).`); } });
  stage.addEventListener('keydown', (e) => {
    if (e.target !== stage) return;
    // Space and ArrowRight belong to the shared workbench (Run and Step); only the backward step is added here.
    if (e.key === 'ArrowLeft' && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); pausePlayback(); seek(t - FRAME_S); }
  });
  for (const box of $$('[data-hsl-overlay]')) box.addEventListener('change', () => { viewer.overlays?.(Object.fromEntries($$('[data-hsl-overlay]').map((b) => [b.dataset.hslOverlay, b.checked]))); present(); });
  reducedBox.addEventListener('change', () => { if (reducedBox.checked) pausePlayback(); });
  root.simulatorController = { get ready() { return Boolean(slots.a || slots.b); }, get running() { return playing; }, play, pause: pausePlayback, step: () => { pausePlayback(); seek(t + FRAME_S); }, reset: () => { pausePlayback(); seek(0); }, setSpeed: (v) => { speed = Number(v) || 1; }, getRecord: () => slots.a?.record ?? null,
    // Read-only view of either comparison slot, for guided exercises: a frozen copy, never the live slot.
    getSlot: (key) => { const s = slots[key]; if (!s || !['a', 'b'].includes(key)) return null; return deepFreeze(structuredClone({ key, id: pickers[key].value, kind: s.kind, label: s.label, inputs: s.inputs ?? null, target: s.target ?? null, push: s.record?.run?.push ?? null, outcome: s.outcome ?? null })); } };
  if (!viewer.failed) { stage.simulatorCamera = viewer.camera; canvas.simulatorCamera = viewer.camera; }

  // --- results ----------------------------------------------------------------
  function criterionRow(name, c, key) {
    const verdict = c.passed ? 'Passed' : 'Failed';
    const detail = c.passed ? esc(c.evidence ?? (c.value !== undefined ? `${c.value}` : '')) : `${c.value !== undefined ? `value ${esc(typeof c.value === 'object' ? JSON.stringify(c.value) : c.value)}${c.threshold !== undefined ? `, limit ${esc(typeof c.threshold === 'object' ? JSON.stringify(c.threshold) : c.threshold)}` : ''}` : ''}${c.evidence ? ` ${esc(c.evidence)}` : ''}`;
    const jump = !c.passed && Number.isFinite(c.time) ? ` <button type="button" data-hsl-jump="${c.time}" data-hsl-slot-key="${key}">Jump to ${fmt(c.time)} s</button>` : '';
    return `<tr class="${c.passed ? 'pass' : 'fail'}"><th scope="row">${esc(c.label ?? name)}</th><td>${verdict}</td><td>${detail}${jump}</td></tr>`;
  }
  function renderResults() {
    $('[data-hsl-criteria]').innerHTML = ['a', 'b'].map((key) => {
      const s = slots[key]; if (!s) return '';
      const o = s.outcome;
      if (!o) return `<section><h3>Run ${key.toUpperCase()} · ${esc(s.label)}</h3><p>Computing. Results appear when every step has been scored.</p></section>`;
      if (!o.scored) return `<section><h3>Run ${key.toUpperCase()} · ${esc(s.label)}</h3><p><strong>${esc(o.status)}</strong>: ${esc(o.reason)} Not scored and not counted.</p></section>`;
      const pickupNames = { liftOver30cm: 'Lift above 0.30 m', handContact: 'Hand contact', holdOver30cmFor2s: 'Held above 0.30 m for more than 2 s', robotStayedUpright: 'Robot stayed upright', motorEffortWithinCaps: 'Motor effort within caps' };
      const pick = Object.entries(o.pickup.criteria).map(([k, c]) => criterionRow(k, { ...c, label: pickupNames[k], evidence: c.evidence ?? (c.joints?.length ? `Joints: ${c.joints.join(', ')}` : undefined) }, key)).join('');
      const del = o.delivery.evaluated ? Object.entries(o.delivery.criteria).map(([k, c]) => criterionRow(k, c, key)).join('') : `<tr><td colspan="3">Not evaluated: ${esc(o.delivery.notEvaluatedBecause)}</td></tr>`;
      const reasons = o.reasons.length ? `<ul>${o.reasons.map((r) => `<li>${esc(r.stage)}: ${esc(r.criterion)}${Number.isFinite(r.time) ? ` at ${fmt(r.time, 3)} s <button type="button" data-hsl-jump="${r.time}" data-hsl-slot-key="${key}">Jump</button>` : ''}${r.evidence ? `. ${esc(r.evidence)}` : ''}</li>`).join('')}</ul>` : '<p>No failed criteria.</p>';
      return `<section><h3>Run ${key.toUpperCase()} · ${esc(s.label)}</h3>
        <p class="hsl-verdict">Pickup <strong>${o.pickup.passed ? 'passed' : 'failed'}</strong> · Delivery <strong>${o.delivery.evaluated ? (o.delivery.passed ? 'passed' : 'failed') : 'not evaluated'}</strong>${o.fall.fell ? ` · Fell at ${fmt(o.fall.atS, 3)} s (${esc(o.fall.evidence)})` : ''}</p>
        <table class="hsl-table"><caption>Pickup</caption><tbody>${pick}</tbody></table>
        <p>Transport ${fmt(o.transport.distanceM, 3)} m · release ${o.transport.releaseAtS == null ? 'none' : `${fmt(o.transport.releaseAtS, 3)} s, box tilt ${fmt(o.transport.tiltAtReleaseDeg, 1)}° at release`} · hold met ${o.transport.holdMetAtS == null ? 'never' : `${fmt(o.transport.holdMetAtS, 3)} s`}</p>
        <table class="hsl-table"><caption>Delivery over the final ${esc(o.target.dwellS)} s (zone centre ${esc(o.target.centerXm)}, ${esc(o.target.centerYm)} m; half widths ${esc(o.target.halfWidthXm)} × ${esc(o.target.halfWidthYm)} m)</caption><tbody>${del}</tbody></table>
        <h4>Reasons</h4>${reasons}</section>`;
    }).join('') || '<p>Load a run to see its criteria.</p>';
  }
  $('[data-hsl-criteria]').addEventListener('click', (e) => { const b = e.target.closest('[data-hsl-jump]'); if (b) { pausePlayback(); seek(Number(b.dataset.hslJump)); stage.focus(); } });

  // --- recorded preset (shown first) -------------------------------------------
  // The A/B selectors always name what is on screen: a slot set from Push, Recompute, a file or a fresh run gets its own
  // entry; a run still computing (or one that ended without a record) gets a transient entry that is not reusable.
  function syncPicker(key, slot, id) {
    const sel = pickers[key];
    for (const o of [...sel.options]) if (o.dataset.transient && o.value !== id) o.remove();
    if (!id) { id = `transient:${key}`; let o = [...sel.options].find((x) => x.value === id); if (!o) { o = new Option('', id); o.dataset.transient = '1'; sel.add(o); } o.textContent = slot.label; }
    else if (!library.has(id) && ![...sel.options].some((o) => o.value === id)) addToLibrary(id, { label: slot.label, make: () => slot });
    sel.value = id;
  }
  function addToLibrary(id, entry) { library.set(id, entry); for (const [key, sel] of Object.entries(pickers)) { if (![...sel.options].some((o) => o.value === id)) sel.add(new Option(entry.label, id)); } }
  const slotFromRecord = (record, label, kind) => ({ label, kind, record, outcome: record.run.outcome, target: record.run.target, trace: record.trace, inputs: record.run.inputs, initialBoxZ: record.trace.box[0][2], poses: null });
  let poseQueue = Promise.resolve();
  function requestPoses(entries) {
    // Replay poses for recorded runs come from their recorded joint positions, rebuilt in a worker.
    poseQueue = poseQueue.then(() => new Promise((resolve) => {
      const w = spawn();
      w.onmessage = ({ data }) => {
        if (data.type === 'loading') say(`Rebuilding replay poses · ${data.text}`);
        if (data.type === 'geometry' && !geometry) { geometry = data.geometry; if (!viewer.failed) viewer.setGeometry(geometry); for (const k of ['a', 'b']) if (slots[k]) viewer.setRun?.(k, slots[k]); }
        if (data.type === 'poses') { const e = entries.find((x) => x.key === data.key); if (e) { e.slot.poses = data.poses; e.slot.geoms = data.geoms; } present(); }
        if (data.type === 'error') { say(`Replay poses could not be rebuilt: ${data.message}. Numbers and criteria still apply.`); message.hidden = false; message.dataset.kind = 'warning'; message.innerHTML = `<p>The 3D replay could not be rebuilt (${esc(data.message)}). Numbers, criteria and the recorded results below the lab still apply.</p>`; retire(w); resolve(false); }
        if (data.type === 'done') { retire(w); resolve(true); }
      };
      w.onerror = (e) => { say(`The replay worker failed: ${e.message ?? 'unknown error'}.`); retire(w); resolve(false); };
      w.postMessage({ type: 'poses', traces: entries.map((e) => ({ key: e.key, qpos: e.slot.trace.qpos })) });
    }));
    return poseQueue;
  }
  let preset;
  try {
    const res = await fetch(new URL('preset-x-offsets.json', ASSETS));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    preset = await res.json();
    if (preset.schema !== 'whyhumanoid.humanoid-skills.preset' || !Array.isArray(preset.runs) || preset.runs.length !== 5) throw new core.ExportError('The preset file is not the five-position preset.');
    for (const r of preset.runs) core.readExport(r, { provenance: pageProv });
  } catch (error) {
    say(`The recorded comparison could not be loaded: ${error.message}. It is not shown. Fresh runs are still available.`);
    message.innerHTML = `<p>The recorded comparison is unavailable (${esc(error.message)}). The table below the lab lists the recorded results generated with this page.</p>`;
    preset = null;
  }
  if (preset) {
    for (const r of preset.runs) addToLibrary(`preset:${r.run.inputs.offsetXcm}`, { label: `Recorded · ${r.label}`, make: () => slotFromRecord(r, `Recorded · ${r.label}`, 'recorded') });
    const a = library.get('preset:-5').make(), b = library.get('preset:0').make();
    setSlot('a', a, 'preset:-5'); setSlot('b', b, 'preset:0');
    say('Recorded comparison · X −5 cm (A) and X 0 cm (B) · both pick up; only A arrives upright. Press Play.');
    if (!viewer.failed) message.hidden = true;
    bigPlay.hidden = false;
    void requestPoses([{ key: 'a', slot: a }, { key: 'b', slot: b }]).then((ok) => { if (ok && slots.a === a) say('Recorded comparison ready · press Play, or drag to orbit. Fresh runs are in the Fresh run tab.'); });
  }
  for (const key of ['a', 'b']) pickers[key].addEventListener('change', () => { const id = pickers[key].value, e = library.get(id); if (!e) return; const s = e.make(); setSlot(key, s, id); if (s.trace && !s.poses) void requestPoses([{ key, slot: s }]); });

  // --- fresh run ----------------------------------------------------------------
  let freshCount = 0;
  function runInWorker({ inputs, target, push = null, trace = true, live = true, poses = true, onProgress = () => {}, onReady = () => {} }) {
    const w = spawn();
    let finished = false;
    const promise = new Promise((resolve) => {
      const out = { status: 'error', reason: 'The worker stopped.' };
      w.onmessage = ({ data }) => {
        if (data.type === 'loading') onProgress({ loading: data.text });
        else if (data.type === 'ready') { out.engine = data.engine; onReady(data); }
        else if (data.type === 'progress') onProgress(data);
        else if (data.type === 'result') { Object.assign(out, { status: data.result.outcome.status, result: data.result, provenance: data.provenance, timing: data.timing }); if (!poses || !trace || data.result.outcome.status !== 'complete') { finished = true; retire(w); resolve(out); } }
        else if (data.type === 'poses') { out.poses = data.poses; out.geoms = data.geoms; }
        else if (data.type === 'error') { finished = true; out.status = 'error'; out.reason = data.message; retire(w); resolve(out); }
        else if (data.type === 'done') { finished = true; retire(w); resolve(out); }
      };
      w.onerror = (e) => { if (finished) return; finished = true; retire(w); resolve({ status: 'error', reason: e.message ?? 'The worker failed to start.' }); };
      w.postMessage({ type: 'run', inputs, target, push, trace, live, poses });
    });
    return { promise, cancel: () => w.postMessage({ type: 'cancel' }), kill: () => { if (!finished) { finished = true; retire(w); } } };
  }
  function exportFromResult(out, kind, label) {
    const r = out.result;
    return core.sealExport({ schema: core.RUN_SCHEMA, schemaVersion: core.SCHEMA_VERSION, kind, label, recordedAt: new Date().toISOString(), provenance: exportProvenance(out.provenance.engine), units, run: { status: r.outcome.status, inputs: r.inputs, target: r.target, push: r.push, outcome: r.outcome, timing: out.timing }, trace: r.trace });
  }
  const runButton = $('[data-hsl-run]'), cancelButton = $('[data-hsl-cancel]'), progress = $('[data-hsl-progress]'), progressText = $('[data-hsl-progress-text]');
  let freshJob = null;
  runButton.addEventListener('click', async () => {
    let inputs, target;
    try { inputs = core.normalizeInputs(read('input')); target = core.normalizeTarget(read('target')); } catch (error) { say(error.message); progressText.textContent = error.message; return; }
    const label = `Fresh · X ${signed(inputs.offsetXcm, 1)} cm, Y ${signed(inputs.offsetYcm, 1)} cm, ${inputs.massKg} kg, μ ${inputs.friction}`;
    const live = { label: `${label} · computing`, kind: 'live', outcome: null, target, trace: null, live: null, initialBoxZ: null };
    pausePlayback(); setSlot('b', live);
    runButton.disabled = true; cancelButton.disabled = false; progress.value = 0; progressText.textContent = 'Loading the engine and model…';
    const started = performance.now();
    freshJob = runInWorker({ inputs, target, onReady: (d) => { if (!geometry && d.geometry) { geometry = d.geometry; if (!viewer.failed) viewer.setGeometry(geometry); } if (!viewer.failed && geometry) viewer.setRun('b', live); }, onProgress: (d) => {
      if (d.loading) { progressText.textContent = `Loading · ${d.loading}`; return; }
      progress.value = d.step; const elapsed = (performance.now() - started) / 1000;
      progressText.textContent = `${d.step} of ${d.totalSteps} steps · ${fmt(d.time)} s simulated · ${fmt(elapsed, 0)} s elapsed`;
      if (d.live) { live.live = d.live; live.initialBoxZ ??= d.live.box[2]; live.poses = null; live.livePoses = d.live.poses; if (slots.b === live) { t = Math.min(LAST_T, d.time); present(); } }
    } });
    const out = await freshJob.promise; freshJob = null;
    runButton.disabled = false; cancelButton.disabled = true;
    if (out.status !== 'complete') {
      const why = out.result?.outcome?.reason ?? out.reason;
      progressText.textContent = `${out.status}: ${why}`; say(`Fresh run ${out.status}: ${why} It is not scored, not exported and not counted.`);
      setSlot('b', { ...live, label: `${label} · ${out.status}`, outcome: out.result?.outcome ?? { status: out.status, scored: false, reason: why }, live: live.live });
      return;
    }
    const record = exportFromResult(out, 'fresh-browser-run', label);
    try { core.readExport(JSON.stringify(record), { provenance: pageProv }); } catch (error) { say(`The fresh run failed its own readback: ${error.message}`); return; }
    const id = `fresh:${++freshCount}`, slot = { ...slotFromRecord(record, label, 'fresh'), poses: out.poses ?? null };
    addToLibrary(id, { label, make: () => slot });
    setSlot('b', slot, id); seek(0);
    progressText.textContent = `Complete · ${core.FULL_STEPS} steps in ${fmt(out.timing.simulateMs / 1000, 1)} s plus ${fmt(out.timing.loadMs / 1000, 1)} s loading`;
    say(`Fresh run complete · pickup ${record.run.outcome.pickup.passed ? 'passed' : 'failed'}, delivery ${record.run.outcome.delivery.evaluated ? (record.run.outcome.delivery.passed ? 'passed' : 'failed') : 'not evaluated'}. Now shown as a replay of its own recorded frames.`);
  });
  cancelButton.addEventListener('click', () => { freshJob?.cancel(); cancelButton.disabled = true; progressText.textContent = 'Cancelling…'; });

  // --- seeded batch -----------------------------------------------------------------
  const batch = { plan: null, rows: new Map(), target: null, running: false, jobs: new Map(), started: 0, wallMs: 0 };
  const batchStatus = $('[data-hsl-batch-status]'), tbody = $('[data-hsl-batch-table] tbody');
  const batchButtons = { run: $('[data-hsl-batch-run]'), quick: $('[data-hsl-quick]'), cancel: $('[data-hsl-batch-cancel]'), resume: $('[data-hsl-batch-resume]'), sample: $('[data-hsl-sample]') };
  function makePlan(count) {
    const seed = Number($('[data-hsl-seed]').value);
    return core.sampleBatch({ seed, count, ranges: readRanges() });
  }
  function compactRow(index, inputs, out, wallMs) {
    const o = out.result?.outcome;
    if (!o) return { index, inputs, status: out.status, scored: false, reason: out.reason ?? null, wallMs };
    return { index, inputs, engine: out.provenance?.engine ?? out.engine ?? null, status: o.status, scored: !!o.scored, pickup: o.pickup?.passed ?? null, delivered: o.delivery?.passed ?? null, deliveryEvaluated: o.delivery?.evaluated ?? null, fell: o.fall?.fell ?? null, reasons: o.reasons ?? [], peakRiseM: o.pickup?.criteria.liftOver30cm.value ?? null, holdS: o.pickup?.criteria.holdOver30cmFor2s.value ?? null, finalTiltDeg: o.final?.tiltDeg ?? null, finalBox: o.final?.boxPosition ?? null, transportM: o.transport?.distanceM ?? null, releaseAtS: o.transport?.releaseAtS ?? null, reason: o.reason ?? null, wallMs, timing: out.timing ?? null };
  }
  function renderBatch() {
    if (!batch.plan) return;
    const rows = [...batch.rows.values()], c = core.batchCounts(rows, batch.plan.count);
    const measured = rows.filter((r) => r.status === 'complete' && r.wallMs);
    const per = measured.length ? measured.reduce((s, r) => s + r.wallMs, 0) / measured.length : null;
    const workersN = Math.max(1, Math.min(4, Number($('[data-hsl-workers]').value) || 1));
    const eta = per && batch.running && c.toRun ? `About ${fmt((per * c.toRun) / workersN / 60000, 1)} min left, estimated from ${measured.length} measured run${measured.length === 1 ? '' : 's'} in this browser.` : '';
    $('[data-hsl-batch-summary]').innerHTML = `<p>${esc(progressSentence(c, batch.jobs.size))}</p><p>Results count only the ${c.scored} completed run${c.scored === 1 ? '' : 's'}: pickup passed in ${c.pickupPassed} of ${c.scored}; delivery evaluated in ${c.deliveryEvaluated}, delivered in ${c.delivered} of ${c.scored}; fell in ${c.fell} of ${c.scored}. ${eta}</p>${Object.keys(c.failureReasons).length ? `<p>Failure reasons among scored runs: ${Object.entries(c.failureReasons).map(([k, v]) => `${esc(k)} ${v}`).join(', ')}.</p>` : ''}`;
    tbody.innerHTML = batch.plan.cases.map(({ index, inputs }) => {
      const r = batch.rows.get(index), running = batch.jobs.has(index);
      const st = r ? r.status : running ? 'running' : 'pending';
      const yn = (v) => (v === true ? 'passed' : v === false ? 'failed' : '—');
      const del = r?.scored ? (r.deliveryEvaluated ? yn(r.delivered) : 'not evaluated') : '—';
      return `<tr class="${r?.scored ? (r.delivered ? 'pass' : 'fail') : ''}"><td>${index}</td><td>${inputs.offsetXcm}</td><td>${inputs.offsetYcm}</td><td>${inputs.massKg}</td><td>${inputs.friction}</td><td>${esc(st)}${r && !r.scored && r.reason ? `: ${esc(r.reason)}` : ''}</td><td>${r?.scored ? yn(r.pickup) : '—'}</td><td>${del}</td><td>${r?.scored ? esc(r.reasons.map((x) => x.criterion).join(', ') || 'none') : '—'}</td><td>${r?.status === 'complete' ? `<button type="button" data-hsl-replay="${index}">Recompute in 3D</button>` : ''}</td></tr>`;
    }).join('');
  }
  // Plain-language state of a batch. Cancelled runs did not finish and are run again on resume; they are never results.
  function progressSentence(c, running = 0) {
    const parts = [`${c.complete} of ${c.requested} run${c.requested === 1 ? '' : 's'} completed`];
    if (c.cancelled) parts.push(`${c.cancelled} cancelled`);
    const failed = c.aborted + c.invalid + c.error;
    if (failed) parts.push(`${failed} failed to finish (${[c.aborted && `${c.aborted} aborted`, c.invalid && `${c.invalid} invalid or incomplete`, c.error && `${c.error} error${c.error === 1 ? '' : 's'}`].filter(Boolean).join(', ')}) and are kept as they are`);
    if (running) parts.push(`${running} running now`);
    const toRun = c.toRun - running;
    parts.push(toRun ? `${toRun} still to run` : 'nothing left to run');
    return `${parts.join(', ')}.${c.allRun ? ' This batch is complete.' : ' This batch is not complete.'}`;
  }
  batchButtons.sample.addEventListener('click', () => { try { if (batch.running) return; batch.plan = makePlan(Math.round(Number($('[data-hsl-count]').value))); batch.rows.clear(); batch.target = core.normalizeTarget(read('target')); renderBatch(); batchStatus.textContent = `Seed ${batch.plan.seed}: ${batch.plan.count} sampled inputs, nothing run yet.`; } catch (error) { batchStatus.textContent = error.message; } });
  async function runBatch(fresh) {
    if (batch.running) return;
    try {
      if (fresh) { batch.plan = makePlan(fresh === 'quick' ? 3 : Math.round(Number($('[data-hsl-count]').value))); batch.rows.clear(); batch.target = core.normalizeTarget(read('target')); batch.wallMs = 0; }
    } catch (error) { batchStatus.textContent = error.message; return; }
    for (const [i, r] of batch.rows) if (r.status === 'cancelled') batch.rows.delete(i);
    const queue = batch.plan.cases.filter((c) => !batch.rows.has(c.index));
    if (!queue.length) { batchStatus.textContent = 'Every run in this batch has finished.'; return; }
    batch.running = true; batch.cancelled = false; batch.started = performance.now();
    batchButtons.run.disabled = batchButtons.quick.disabled = batchButtons.resume.disabled = true; batchButtons.cancel.disabled = false;
    const concurrency = Math.max(1, Math.min(4, Math.round(Number($('[data-hsl-workers]').value)) || 1));
    batchStatus.textContent = `Running ${queue.length} run${queue.length === 1 ? '' : 's'} with ${concurrency} worker${concurrency === 1 ? '' : 's'} · seed ${batch.plan.seed}.`;
    renderBatch();
    await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
      while (queue.length && !batch.cancelled) {
        const c = queue.shift(), started = performance.now();
        const job = runInWorker({ inputs: c.inputs, target: batch.target, trace: false, live: false, poses: false });
        batch.jobs.set(c.index, job); renderBatch();
        const out = await job.promise;
        batch.jobs.delete(c.index);
        batch.rows.set(c.index, compactRow(c.index, c.inputs, batch.cancelled && out.status !== 'complete' ? { status: 'cancelled', reason: 'Cancelled by the user.' } : out, Math.round(performance.now() - started)));
        renderBatch();
      }
    }));
    batch.wallMs += performance.now() - batch.started;
    batch.running = false; batchButtons.run.disabled = batchButtons.quick.disabled = false; batchButtons.cancel.disabled = true;
    const c = core.batchCounts([...batch.rows.values()], batch.plan.count);
    batchButtons.resume.disabled = c.allRun;
    batchStatus.textContent = batch.cancelled ? `Cancelled. ${progressSentence(c)} Resume runs the rest with the original seed, inputs and target.` : c.allRun ? `Batch complete in ${fmt(batch.wallMs / 60000, 1)} min of wall time.` : `Stopped. ${progressSentence(c)}`;
    renderBatch();
  }
  batchButtons.run.addEventListener('click', () => runBatch('full'));
  batchButtons.quick.addEventListener('click', () => runBatch('quick'));
  batchButtons.resume.addEventListener('click', () => runBatch(false));
  batchButtons.cancel.addEventListener('click', () => { batch.cancelled = true; for (const job of batch.jobs.values()) job.cancel(); batchStatus.textContent = 'Cancelling the running workers…'; });
  tbody.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-hsl-replay]'); if (!b) return;
    const index = Number(b.dataset.hslReplay), row = batch.rows.get(index); if (!row) return;
    b.disabled = true; b.textContent = 'Recomputing…';
    say(`Recomputing batch run #${index} with the same inputs and target to replay it in 3D. A fresh computation, not a stored replay.`);
    const out = await runInWorker({ inputs: row.inputs, target: batch.target, live: false, onProgress: (d) => { if (d.step) b.textContent = `Recomputing ${Math.round((100 * d.step) / d.totalSteps)}%`; } }).promise;
    b.disabled = false; b.textContent = 'Recompute in 3D';
    if (out.status !== 'complete') { say(`Recomputation ${out.status}: ${out.reason ?? out.result?.outcome?.reason}`); return; }
    const label = `Batch #${index} recomputed`, record = exportFromResult(out, 'recomputed-batch-run', label);
    const same = compactRow(index, row.inputs, out, 0);
    const match = ['pickup', 'delivered', 'deliveryEvaluated', 'fell'].every((k) => same[k] === row[k]) && JSON.stringify(same.reasons) === JSON.stringify(row.reasons);
    const slot = { ...slotFromRecord(record, label, 'recomputed'), poses: out.poses ?? null };
    const rid = `batch:${index}:${Date.now()}`; addToLibrary(rid, { label, make: () => slot });
    setSlot('b', slot, rid); seek(0);
    say(match ? `Batch run #${index} recomputed in Run B; its result matches the batch row.` : `Batch run #${index} recomputed in Run B, but its result differs from the batch row. Both are kept as they are.`);
  });

  // --- push test ---------------------------------------------------------------------
  const pushStatus = $('[data-hsl-push-status]'), pushRun = $('[data-hsl-push-run]'), pushCancel = $('[data-hsl-push-cancel]');
  let pushJobs = [];
  pushRun.addEventListener('click', async () => {
    let inputs, target, push;
    try { inputs = core.normalizeInputs(read('input')); target = core.normalizeTarget(read('target')); push = core.normalizePush(read('push')); } catch (error) { pushStatus.textContent = error.message; return; }
    pushRun.disabled = true; pushCancel.disabled = false;
    pushStatus.textContent = 'Running the control run and the pushed run in two workers…';
    const progressOf = { control: 0, push: 0 };
    const onProgress = (k) => (d) => { if (d.step) { progressOf[k] = d.step; pushStatus.textContent = `Control ${Math.round(progressOf.control / 99)}% · Push ${Math.round(progressOf.push / 99)}%`; } };
    pushJobs = [runInWorker({ inputs, target, live: false, onProgress: onProgress('control') }), runInWorker({ inputs, target, push, live: false, onProgress: onProgress('push') })];
    const [control, pushed] = await Promise.all(pushJobs.map((j) => j.promise)); pushJobs = [];
    pushRun.disabled = false; pushCancel.disabled = true;
    if (control.status !== 'complete' || pushed.status !== 'complete') { pushStatus.textContent = `Not completed: control ${control.status}, push ${pushed.status}. Nothing is scored.`; return; }
    const lc = 'Push test · control (no push)', lp = `Push test · ${push.forceN} N for ${push.durationS} s at ${push.startS} s`;
    const rc = exportFromResult(control, 'push-control-run', lc), rp = exportFromResult(pushed, 'push-run', lp);
    const sc = { ...slotFromRecord(rc, lc, 'push'), poses: control.poses ?? null }, sp = { ...slotFromRecord(rp, lp, 'push'), poses: pushed.poses ?? null };
    const stamp = Date.now(); addToLibrary(`push:control:${stamp}`, { label: lc, make: () => sc }); addToLibrary(`push:push:${stamp}`, { label: lp, make: () => sp });
    setSlot('a', sc, `push:control:${stamp}`); setSlot('b', sp, `push:push:${stamp}`); seek(Math.max(0, push.startS - 0.5));
    const p = pushed.result.push, o = pushed.result.outcome;
    pushStatus.textContent = `Push applied for ${p.appliedSteps} steps (${fmt(p.appliedFromS, 3)}–${fmt(p.appliedToS, 3)} s). ${p.fallWithinRecovery ? `The robot fell within the ${push.recoveryWindowS} s recovery window.` : `No fall within the ${push.recoveryWindowS} s recovery window.`} Pushed run: pickup ${o.pickup.passed ? 'passed' : 'failed'}, delivery ${o.delivery.evaluated ? (o.delivery.passed ? 'passed' : 'failed') : 'not evaluated'}. Control: pickup ${control.result.outcome.pickup.passed ? 'passed' : 'failed'}, delivery ${control.result.outcome.delivery.evaluated ? (control.result.outcome.delivery.passed ? 'passed' : 'failed') : 'not evaluated'}.`;
  });
  pushCancel.addEventListener('click', () => { pushJobs.forEach((j) => j.cancel()); pushStatus.textContent = 'Cancelling…'; });

  // --- files ---------------------------------------------------------------------------
  const fileStatus = $('[data-hsl-file-status]');
  const download = (name, body) => { const url = URL.createObjectURL(new Blob([JSON.stringify(body)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  function downloadSlot(key) {
    const s = slots[key];
    if (!s?.record) { fileStatus.textContent = `Run ${key.toUpperCase()} has no complete, scored record to export.`; return; }
    try { core.readExport(JSON.stringify(s.record), { provenance: pageProv }); } catch (error) { fileStatus.textContent = `Not exported: ${error.message}`; return; }
    download(`humanoid-skills-run-${key}-${s.kind}.json`, s.record); fileStatus.textContent = `Run ${key.toUpperCase()} exported and checked.`;
  }
  $('[data-hsl-export]').addEventListener('click', () => downloadSlot('a'));
  for (const b of $$('[data-hsl-download]')) b.addEventListener('click', () => {
    if (b.dataset.hslDownload !== 'batch') return downloadSlot(b.dataset.hslDownload);
    if (!batch.plan || !batch.rows.size) { fileStatus.textContent = 'No batch rows to export yet.'; return; }
    const rows = [...batch.rows.values()].sort((x, y) => x.index - y.index);
    const engine = rows.find((r) => r.engine)?.engine ?? null;
    const counts = core.batchCounts(rows, batch.plan.count);
    const sealed = core.sealExport({ schema: core.BATCH_SCHEMA, schemaVersion: core.SCHEMA_VERSION, kind: 'seeded-batch', provenance: exportProvenance(engine), seed: batch.plan.seed, ranges: batch.plan.ranges, target: batch.target, requested: batch.plan.count, rows, counts, wallMs: Math.round(batch.wallMs), finishedAt: counts.allRun ? new Date().toISOString() : null });
    try { core.readExport(JSON.stringify(sealed), { expect: core.BATCH_SCHEMA, provenance: pageProv }); } catch (error) { fileStatus.textContent = `Not exported: ${error.message}`; return; }
    download(`humanoid-skills-batch-seed-${batch.plan.seed}.json`, sealed);
    fileStatus.textContent = counts.allRun ? `Complete batch exported and checked. ${progressSentence(counts)}` : `Partial batch exported and checked. ${progressSentence(counts)} The file keeps the seed, inputs and target, so it can be loaded and resumed.`;
  });
  $('[data-hsl-load]').addEventListener('change', async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const text = await file.text(); e.target.value = '';
    let schema; try { schema = JSON.parse(text)?.schema; } catch { fileStatus.textContent = 'Not loaded: the file is not valid JSON.'; return; }
    try {
      if (schema === core.BATCH_SCHEMA) {
        const data = core.readExport(text, { expect: core.BATCH_SCHEMA, provenance: pageProv });
        if (batch.running) { fileStatus.textContent = 'Not loaded: a batch is running.'; return; }
        batch.plan = core.sampleBatch({ seed: data.seed, count: data.requested, ranges: data.ranges }); batch.target = core.normalizeTarget(data.target); batch.rows = new Map(data.rows.map((r) => [r.index, r])); batch.wallMs = data.wallMs ?? 0;
        $('[data-hsl-seed]').value = data.seed; $('[data-hsl-count]').value = data.requested;
        const c = core.batchCounts(data.rows, data.requested);
        batchButtons.resume.disabled = c.allRun; renderBatch();
        fileStatus.textContent = `Batch loaded and checked. ${progressSentence(c)}${c.allRun ? '' : ' Resume runs the rest with its original seed, inputs and target.'}`;
        batchStatus.textContent = `Loaded from file · seed ${data.seed}. ${progressSentence(c)}`;
        return;
      }
      const data = core.readExport(text, { provenance: pageProv });
      const label = `File · ${data.label ?? file.name}`, slot = slotFromRecord(data, label, 'file');
      const fid = `file:${Date.now()}`; addToLibrary(fid, { label, make: () => slot });
      setSlot('b', slot, fid); seek(0); void requestPoses([{ key: 'b', slot }]);
      fileStatus.textContent = `Run loaded into Run B after every check. It is a replay of the file, not a new computation.`;
    } catch (error) { fileStatus.textContent = `Not loaded: ${error.message}`; }
  });
}

// --- 3D: two scenes, one camera, one canvas -------------------------------------------
async function createViewer({ canvas, stage }) {
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('WebGL is not available in this browser.');
  const THREE = await import('../vendor/three/three.module.min.js');
  const { attachSimulatorCamera } = await import('../simulator-camera.js');
  const core = await import('../humanoid-skills-core.js');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setClearColor(0x0d0e10);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.03, 100); camera.up.set(0, 0, 1);
  let render = () => {};
  const cam = attachSimulatorCamera(camera, canvas, { target: [-0.55, -0.35, 0.55], position: [1.7, -3.1, 1.9], changed: () => render() });
  const overlays = { zone: true, footprint: true, contacts: true };
  const views = ['a', 'b'].map(() => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffeed9, 0x4c505a, 2.4));
    const light = new THREE.DirectionalLight(0xffecd4, 3); light.position.set(1, -3, 5); scene.add(light);
    const grid = new THREE.GridHelper(12, 48, 0x4a4741, 0x282b2e); grid.rotation.x = Math.PI / 2; grid.position.z = -0.004; scene.add(grid);
    const zone = new THREE.LineLoop(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3)), new THREE.LineBasicMaterial({ color: 0xe6b578 }));
    const foot = new THREE.LineLoop(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(24), 3)), new THREE.LineBasicMaterial({ color: 0x7fd18b }));
    zone.frustumCulled = foot.frustumCulled = false; scene.add(zone, foot);
    return { scene, zone, foot, meshes: new Map(), box: null };
  });
  const shared = new Map();
  function setGeometry(geoms) {
    for (const v of views) { for (const m of v.meshes.values()) { v.scene.remove(m); m.material.dispose(); } v.meshes.clear(); }
    for (const g of geoms) {
      if (g.hidden || g.type === 'plane') continue;
      let geo;
      if (g.type === 'mesh') { geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(g.vertices, 3)); if (g.faces) geo.setIndex(g.faces); geo.computeVertexNormals(); }
      else if (g.type === 'box') geo = new THREE.BoxGeometry(...g.size.map((s) => s * 2));
      else if (g.type === 'sphere') geo = new THREE.SphereGeometry(g.size[0], 14, 10);
      else if (g.type === 'ellipsoid') { geo = new THREE.SphereGeometry(1, 14, 10); geo.scale(...g.size); }
      else if (g.type === 'capsule') { geo = new THREE.CapsuleGeometry(g.size[0], 2 * g.size[1], 5, 12); geo.rotateX(Math.PI / 2); }
      else if (g.type === 'cylinder') { geo = new THREE.CylinderGeometry(g.size[0], g.size[0], 2 * g.size[1], 16); geo.rotateX(Math.PI / 2); }
      else continue;
      shared.set(g.id, geo);
      views.forEach((v) => {
        const rgba = g.rgba ?? [0.68, 0.7, 0.73, 1];
        const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: new THREE.Color(...rgba.slice(0, 3)), roughness: 0.65, metalness: 0.15, transparent: rgba[3] < 1, opacity: rgba[3] }));
        mesh.userData.index = geoms.indexOf(g); v.scene.add(mesh); v.meshes.set(g.id, mesh); if (g.name === 'obj') v.box = mesh;
      });
    }
    render();
  }
  function setRun(key, slot) {
    const v = views[key === 'a' ? 0 : 1], r = core.zoneRect(slot.target), p = v.zone.geometry.attributes.position;
    p.array.set([r.minX, r.minY, 0.003, r.maxX, r.minY, 0.003, r.maxX, r.maxY, 0.003, r.minX, r.maxY, 0.003]); p.needsUpdate = true;
  }
  function hull(points) {
    const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [], upper = [];
    for (const q of pts) { while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), q) <= 0) lower.pop(); lower.push(q); }
    for (const q of pts.reverse()) { while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), q) <= 0) upper.pop(); upper.push(q); }
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  }
  function pose(key, slot, frame, state) {
    const v = views[key === 'a' ? 0 : 1];
    const poses = slot.poses ?? slot.livePoses, perFrame = slot.poses ? frame : 0;
    v.zone.visible = overlays.zone;
    const perGeom = poses ? poses.length / 7 / (slot.poses ? core.TRACE_SAMPLES : 1) : 0;
    if (poses) for (const mesh of v.meshes.values()) { const o = (perFrame * perGeom + mesh.userData.index) * 7; if (o + 6 < poses.length) { mesh.position.set(poses[o], poses[o + 1], poses[o + 2]); mesh.quaternion.set(poses[o + 3], poses[o + 4], poses[o + 5], poses[o + 6]); } }
    for (const mesh of v.meshes.values()) mesh.visible = Boolean(poses);
    if (state && overlays.footprint) {
      const h = hull(core.footprint(state.box, state.q)), p = v.foot.geometry.attributes.position;
      p.array.fill(0); h.slice(0, 8).forEach(([x, y], i) => p.array.set([x, y, 0.004], i * 3)); v.foot.geometry.setDrawRange(0, Math.min(8, h.length)); p.needsUpdate = true;
      v.foot.material.color.set(state.inside ? 0x7fd18b : 0xe0675a); v.foot.visible = true;
    } else v.foot.visible = false;
    if (v.box) v.box.material.emissive?.set(overlays.contacts && state?.hand ? 0x6a4a10 : 0x000000);
  }
  render = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false);
    const stacked = w < 640, vw = stacked ? w : w / 2, vh = stacked ? h / 2 : h;
    renderer.setScissorTest(true);
    views.forEach((v, i) => {
      const x = stacked ? 0 : i * vw, y = stacked ? (1 - i) * vh : 0;
      camera.aspect = vw / vh; camera.updateProjectionMatrix();
      renderer.setViewport(x, y, vw, vh); renderer.setScissor(x, y, vw, vh); renderer.render(v.scene, camera);
    });
    stage.dataset.layout = stacked ? 'stacked' : 'side';
  };
  new ResizeObserver(() => render()).observe(canvas);
  return { camera: cam, setGeometry, setRun, pose, render: () => render(), overlays: (o) => Object.assign(overlays, o) };
}

const root = document.querySelector('[data-skills-lab]');
if (root) init(root).catch((error) => { const s = root.querySelector('[data-hsl-status]'); if (s) s.textContent = `The lab could not start: ${error.message}`; });
