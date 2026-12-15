import { createPhysicalViewport } from './physical-viewport.js?v=3.0.0';

const VERSION = '1.1.0';
const BASE = new URL('./', import.meta.url);
const format = { mass: (v) => `${v.toFixed(1)} kg`, friction: (v) => v.toFixed(2), speed: (v) => `${v.toFixed(2)} m/s`, gripForce: (v) => `${v.toFixed(0)} N`, kp: (v) => v.toFixed(0), kd: (v) => v.toFixed(1), objectOffsetX: (v) => `${v.toFixed(2)} m`, objectOffsetY: (v) => `${v.toFixed(2)} m` };
const fallbackG1 = { id: 'g1_box', name: 'Unitree G1 · rigid-hand research configuration', availability: 'source-description-ready', manifestUrl: '/simulators/assets/physical-models/g1_box/manifest.json', sourceUrl: 'https://github.com/learnsyslab/g1-mocap-free-box-locomanipulation', license: 'BSD-3-Clause model · Apache-2.0 controller', runtimes: { mujoco: 'source-description-ready', bullet: 'source-description-ready' }, sourceMissing: [], limitations: ['Research configuration with rigid hands; no actuated fingers.'] };
const number = (x, unit = '', digits = 2) => Number.isFinite(x) ? `${x.toFixed(digits)}${unit ? ` ${unit}` : ''}` : '—';
async function json(path, optional = false) { const r = await fetch(new URL(path, BASE), { cache: 'no-store' }); if (!r.ok) { if (optional) return null; throw new Error(`The physical catalogue could not be loaded (${r.status}).`); } return r.json(); }
function safeLink(url, label) { try { const u = new URL(url, location.href); if (u.protocol !== 'https:' && u.origin !== location.origin) return document.createTextNode(label); const a = document.createElement('a'); a.href = u.href; a.textContent = label; return a; } catch { return document.createTextNode(label); } }

export function initPhysicalLab(root) {
  if (!root || root.physicalLab) return root?.physicalLab;
  const q = (name) => root.querySelector(`[data-phy-${name}]`), fields = [...root.querySelectorAll('[data-phy-input]')];
  let index = null, availability = null, models = [], engine = 'mujoco', selected = 'g1_box', state = 'idle', worker = null, generation = 0;
  let viewport = null, taskReady = false, probeReady = false, dirty = false, frame = null, record = null, lastKind = 'probe', autoplay = null;
  let replayAnimation = 0, replayClock = 0, replayStart = 0, replayIndex = 0, fixture = null, inspectingTrace = false;
  let pendingFrame = null, renderAnimation = 0, lastRenderClock = 0;
  const settings = () => Object.fromEntries(fields.filter((el) => !el.disabled).map((el) => [el.dataset.phyInput, Number(el.value)]));
  const config = () => ({ laboratoryVersion: VERSION, engine, modelId: selected, task: q('task').value, settings: settings() });
  let playbackSpeed=1;
  root.simulatorController={setSpeed(value){playbackSpeed=value;worker?.postMessage({type:'playback-speed',session:generation,speed:value});if(state==='replaying')replay(true);}};
  const model = () => models.find((m) => m.id === selected);
  const candidateFixture = () => availability?.fixtures?.find((f) => f.verified === true && f.engine === engine && f.modelId === selected && f.task === q('task').value) ?? null;
  function status(text, next = state) { state = next; root.dataset.phyState = next; q('status').textContent = text; controls(); }
  function controls() {
    const loading = state === 'loading', running = state === 'running', have = !!record?.metadata, blocked = state === 'blocked' || state === 'error';
    q('run').disabled = loading || running || dirty || blocked || !taskReady;
    q('probe').disabled = loading || running || dirty || blocked || !probeReady;
    q('pause').disabled = !['running', 'paused', 'replaying'].includes(state) || (dirty && state === 'paused' && !inspectingTrace);
    q('pause').textContent = state === 'paused' ? inspectingTrace ? 'Play measured trace' : 'Resume' : 'Pause';
    q('step').disabled = loading || running || dirty || blocked || !probeReady || state === 'complete';
    q('replay').disabled = running || loading || !(record?.frames?.length > 1);
    q('timeline').disabled = running || loading || !(record?.frames?.length > 1);
    q('export').disabled = !have;
    q('apply').hidden = !dirty;
  }
  function describeAvailability() {
    const activeRuntime = ['mujoco', 'bullet'].includes(engine);
    const movablePickup = activeRuntime && !!candidateFixture() && q('task').value === 'pickup';
    q('pickup-position').hidden = !movablePickup;
    for (const field of fields.filter((el) => /^objectOffset/.test(el.dataset.phyInput))) field.disabled = !movablePickup;
    for (const field of fields.filter((el) => el.dataset.phyInput === 'speed')) field.disabled = !(activeRuntime && !!candidateFixture() && q('task').value === 'transport');
    for (const field of fields.filter((el) => el.dataset.phyInput === 'gripForce')) field.disabled = !(activeRuntime && !!candidateFixture() && (q('task').value === 'transport' || selected !== 'g1_box' || engine === 'bullet'));
    const m = model(), f = candidateFixture(), runtime = ['mujoco', 'bullet'].includes(engine), info = availability?.engineRecords?.find((e) => (e.engine ?? e.id ?? e.slug) === engine), compatible = runtime && m?.availability === 'source-description-ready' && m.runtimes?.[engine] === 'source-description-ready';
    q('engine-note').textContent = engine === 'mujoco' ? 'Fresh MuJoCo computation in your browser' : engine === 'bullet' ? 'Fresh Bullet / Ammo computation in your browser' : `${info?.name ?? engine} · task runtime not connected`;
    q('model-note').textContent = m?.variant ?? m?.limitations?.[0] ?? 'Source physical geometry, masses and inertias';
    q('task-note').textContent = f ? `Physical controller execution checked. ${f.successConfirmed ? 'Task success has been observed in a checked run.' : 'Task success is not confirmed; this attempt can fail.'}` : 'No verified task controller for this engine and model. Dynamics inspection may still be available.';
    const box = q('availability'); box.dataset.level = compatible ? 'ready' : 'blocked';
    box.textContent = !runtime ? `${info?.name ?? engine}: ${info?.reason ?? info?.scope ?? 'The native engine is not connected to this task laboratory.'} No substitute engine runs for this selection.` : !compatible ? `${m?.name ?? selected}: ${m?.sourceMissing?.join(' ') || 'This engine cannot preserve every required model constraint yet.'}` : f ? 'A source physical model and checked controller execution are available. Every new run measures its own outcome.' : 'Physical model available · dynamics probe only. Task execution stays closed until compatible controller execution is checked.';
    if (!runtime && (info?.sourceUrl ?? info?.primaryUrl)) box.append(document.createTextNode(' '), safeLink(info.sourceUrl ?? info.primaryUrl, 'Official runtime and access'));
    const fixtureNote = q('fixture-note'); fixtureNote.replaceChildren();
    if (f) {
      fixtureNote.append(document.createTextNode(`Checked fixture: ${engine === 'mujoco' ? 'MuJoCo' : 'Bullet'} · ${q('task').selectedOptions[0].textContent}. ${f.scope ?? 'Success is evaluated from this run’s physical state.'}`));
      if (f.expectedOutcome) fixtureNote.append(document.createTextNode(` Recorded outcome: ${f.expectedOutcome}.`));
      const current = settings(), modified = Object.entries(f.settings ?? {}).some(([k, v]) => k !== 'duration' && current[k] !== undefined && Math.abs(current[k] - v) > 1e-8) || Math.abs(current.objectOffsetX ?? 0) > 1e-8 || Math.abs(current.objectOffsetY ?? 0) > 1e-8;
      if (modified) fixtureNote.append(document.createTextNode(' Your conditions differ from the checked fixture; this is a new experiment.'));
    } else fixtureNote.textContent = 'No task fixture has been verified for this exact engine, model and task. A dynamics probe does not establish task success.';
    return compatible;
  }
  function sourceDetails(metadata) {
    const m = model(), source = metadata.model?.source;
    const sourceURL = typeof source === 'object' ? source.url ?? m?.sourceUrl : typeof source === 'string' ? source : m?.sourceUrl;
    const revision = metadata.model?.sourceVersion ?? source?.commit ?? m?.sourceVersion;
    q('source-links').replaceChildren();
    const entries = [[sourceURL, 'Model source'], [m?.licenseUrl, m?.license ?? 'Model licence'], [metadata.controllerSource?.url ?? metadata.controllerSource?.policyUrl ?? metadata.policy?.source?.url ?? (typeof metadata.policy?.source === 'string' ? metadata.policy.source : null), 'Controller source']].filter(([url]) => url);
    if (selected === 'g1_box') entries.push(['/simulators/assets/physical-models/g1_box/THIRD-PARTY-NOTICES.md', 'Model and controller notices']);
    else if (candidateFixture()) entries.push(['/simulators/assets/physical-unitree-control/THIRD-PARTY-NOTICES.md', 'Controller notices']);
    entries.forEach(([url, label], i) => { if (i) q('source-links').append(document.createTextNode(' · ')); q('source-links').append(safeLink(url, label)); });
    if (revision) q('source-links').append(document.createTextNode(` · revision ${revision.slice(0, 12)}`));
    const physical = metadata.physics ?? metadata.robot ?? 'Source link masses, full inertias, frame transforms, joint limits and collision geometry are used by the selected engine.';
    const contact = metadata.grasp ?? metadata.contact ?? 'No task grasp is attached during a dynamics probe.';
    const controller = typeof metadata.controllerSource === 'string' ? metadata.controllerSource : metadata.controller;
    const modelConfiguration = metadata.modelConfiguration ?? (typeof metadata.configuration === 'string' ? metadata.configuration : null);
    const gapNotes = [...new Set((metadata.conversionGaps ?? []).map((gap) => typeof gap === 'string' ? gap : gap.consequence).filter(Boolean))];
    q('method').textContent = [modelConfiguration, controller, physical, contact, metadata.transfer, metadata.depth, metadata.conversion?.contacts, metadata.collisionProfile?.reason, ...gapNotes, metadata.scope].filter((v) => typeof v === 'string' && v).join(' ');
  }
  function taskDefaults() {
    const pickup = q('task').value === 'pickup', defaults = candidateFixture()?.settings ?? { mass: pickup ? .6 : 2, friction: .6, speed: .35, gripForce: 80 };
    for (const field of fields) {
      const key = field.dataset.phyInput, value = defaults[key] ?? (/^objectOffset/.test(key) ? 0 : null);
      if (value === null) continue;
      field.value = String(value); root.querySelector(`[data-phy-value="${key}"]`).textContent = format[key](Number(field.value));
    }
    q('object-note').textContent = pickup ? 'Pickup requires measured hand contact. Source task controllers use an explicitly ideal contact-activated grip; finger closure is not simulated.' : 'Transport uses an ideal compliant handle connector. It reacts on the robot and suitcase; finger closure is not modelled.';
  }
  function updateFrame(next, phase) {
    frame = next; viewport?.update(next);
    q('time').textContent = `${next.time.toFixed(2)} s`;
    q('timeline-value').textContent = `${next.time.toFixed(2)} s`;
    q('phase').textContent = phase?.label ?? (state === 'replaying' ? 'Recorded engine state' : 'Initial conditions');
    q('phase').title = phase?.detail ?? '';
    const values = { mass: number(next.robot.massKg, 'kg', 2), height: number(next.robot.basePosition[2], 'm'), tilt: number(next.baseTiltDeg, '°', 1), travel: number(next.object.travelM, 'm'), lift: number(next.object.liftM, 'm'), contacts: Number.isFinite(next.contacts) ? String(next.contacts) : '—', hand: Number.isFinite(next.handContacts) ? String(next.handContacts) : '—', torque: number(next.maximumTorqueNm, 'N·m', 1) };
    for (const [key, value] of Object.entries(values)) root.querySelector(`[data-phy-metric="${key}"]`).textContent = value;
  }
  function drawChart() {
    const canvas = q('chart'), ctx = canvas.getContext('2d'); if (!ctx) return;
    const width = canvas.clientWidth || 500, height = canvas.clientHeight || 150, ratio = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== width * ratio || canvas.height !== height * ratio) { canvas.width = width * ratio; canvas.height = height * ratio; }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, width, height);
    const data = record?.measurements ?? [], last = data.at(-1)?.time ?? 0, max = Math.max(.5, ...data.map((f) => Math.max(f.object.liftM, f.object.travelM))), left = 44, right = width - 12, top = 14, bottom = height - 24, seconds = Math.max(record?.duration ?? 3, last);
    ctx.strokeStyle = '#363735'; ctx.beginPath(); ctx.moveTo(left, top); ctx.lineTo(left, bottom); ctx.lineTo(right, bottom); ctx.stroke(); ctx.fillStyle = '#aaa194'; ctx.font = '11px monospace'; ctx.fillText(`${max.toFixed(1)} m`, 2, top + 5); ctx.fillText('0 s', left, bottom + 17); ctx.fillText(`${seconds.toFixed(1)} s`, Math.max(left, right - 45), bottom + 17);
    for (const [key, color] of [['liftM', '#e2b875'], ['travelM', '#79b7ae']]) { ctx.strokeStyle = color; ctx.beginPath(); data.forEach((f, i) => { const x = left + f.time / seconds * (right - left), y = bottom - Math.max(0, f.object[key]) / max * (bottom - top); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke(); }
    if (frame) { const x = left + frame.time / seconds * (right - left); ctx.strokeStyle = '#ddd0b6'; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke(); }
  }
  function endReplay() { cancelAnimationFrame(replayAnimation); replayAnimation = 0; }
  function flushFrame() { cancelAnimationFrame(renderAnimation); renderAnimation = 0; if (pendingFrame) { const data = pendingFrame; pendingFrame = null; updateFrame(data.frame, data.phase); q('timeline').max = String(record.frames.length - 1); q('timeline').value = q('timeline').max; q('summary').textContent = `${record.measurements.length.toLocaleString('en')} measured samples · ${number(record.metadata.integrationTimestep * 1000, 'ms')} integration step · source effort caps ${data.summary.torqueLimitViolations.length ? 'exceeded' : 'checked'} · ${data.summary.fallAtS === null ? 'no fall detected' : `fall at ${data.summary.fallAtS.toFixed(2)} s`}.`; drawChart(); controls(); } }
  function scheduleFrame() { if (renderAnimation) return; function render(clock) { if (clock - lastRenderClock < 50) { renderAnimation = requestAnimationFrame(render); return; } lastRenderClock = clock; flushFrame(); } renderAnimation = requestAnimationFrame(render); }
  function terminate() { endReplay(); cancelAnimationFrame(renderAnimation); renderAnimation = 0; pendingFrame = null; worker?.terminate(); worker = null; generation++; }
  function fail(message) { terminate(); taskReady = false; probeReady = false; q('error').hidden = false; q('error').textContent = message; status('Physical laboratory unavailable · choose another model or reset', 'error'); }
  function resetResult() { q('outcome').removeAttribute('data-passed'); q('outcome').textContent = 'No task result yet. A dynamics probe does not evaluate task completion.'; q('summary').textContent = 'Measurements will appear here.'; }
  function start(kind) { lastKind = kind; restart({ autoplay: kind }); }
  async function restart(options = {}) {
    terminate(); const mine = generation; autoplay = options.autoplay ?? null; dirty = false; fixture = null; inspectingTrace = false; taskReady = false; probeReady = false; record = null; frame = null; viewport?.setup([]); resetResult(); q('error').hidden = true; q('timeline').max = '1'; q('timeline').value = '0';
    root.querySelectorAll('[data-phy-metric]').forEach((el) => { el.textContent = '—'; }); q('time').textContent = '0.00 s'; q('timeline-value').textContent = '0.00 s'; q('phase').textContent = 'No physical world loaded'; q('method').textContent = 'No physical world is loaded for this selection. The availability message identifies its source and runtime requirements.'; q('source-links').replaceChildren(); if (model()?.sourceUrl) q('source-links').append(safeLink(model().sourceUrl, 'Model source')); drawChart();
    if (!describeAvailability()) { status('Physical model unavailable', 'blocked'); return; }
    const worldConfiguration = config();
    status('Loading source geometry and physical engine…', 'loading');
    const current = new Worker(new URL(`./physical-worker.js?v=${VERSION}-workbench-3`, import.meta.url)); worker = current;
    current.onerror = (event) => { if (mine === generation) fail(`The physical engine could not continue: ${event.message || 'runtime or memory limit'}. Some source models require more browser memory. Try a smaller model or reset.`); };
    current.onmessage = ({ data }) => {
      if (mine !== generation || current !== worker || data.session !== mine) return;
      if (data.type === 'progress') q('status').textContent = data.message;
      else if (data.type === 'error') fail(data.message);
      else if (data.type === 'ready') {
        try { viewport.setup(data.geometry); } catch (error) { fail(`The physical geometry could not be rendered: ${error.message}`); return; }
        taskReady = data.taskReady; probeReady = data.probeReady; fixture = data.fixture;
        record = { schemaVersion: 1, laboratoryVersion: VERSION, configuration: worldConfiguration, metadata: data.metadata, fixture, duration: data.duration, runKind: null, frames: [data.frame], measurements: [], outcome: null };
        sourceDetails(data.metadata); updateFrame(data.frame); status(dirty ? 'Settings changed · apply and reset' : `${engine === 'mujoco' ? 'MuJoCo' : 'Bullet'} · physical model ready`, 'ready'); drawChart();
        if (autoplay && !dirty && (autoplay === 'probe' ? probeReady : taskReady)) { record.runKind = autoplay; lastKind = autoplay; current.postMessage({ type: 'run', session: mine, kind: autoplay }); }
        autoplay = null;
      } else if (data.type === 'running') { record.runKind = data.kind; record.duration = data.duration; lastKind = data.kind; status(data.kind === 'task' ? 'Running physical task' : 'Running joint PD dynamics probe', 'running'); q('outcome').textContent = data.kind === 'task' ? 'The outcome will be checked against measured lift, travel, physical contacts and robot stability.' : 'Dynamics probe: motor torques and contacts are integrated; task completion is not evaluated.'; }
      else if (data.type === 'frame') {
        if (!record) return;
        if (data.frame.time > record.frames.at(-1).time + 1e-8) record.frames.push(data.frame);
        record.measurements.push(...(data.measurements ?? [])); record.summary = data.summary;
        pendingFrame = data; if (data.final) flushFrame(); else scheduleFrame();
      } else if (data.type === 'paused') { if (state !== 'replaying') { flushFrame(); status(dirty ? 'Settings changed · apply and reset' : inspectingTrace ? 'Inspecting measured motion · no new physics' : 'Physical simulation paused', 'paused'); } }
      else if (data.type === 'complete') { flushFrame(); record.outcome = data.outcome; record.summary = data.summary; q('outcome').textContent = data.outcome.text; if (data.outcome.passed !== null) q('outcome').dataset.passed = String(data.outcome.passed); status(data.outcome.kind === 'task' ? 'Physical task complete · measured outcome below' : 'Dynamics probe complete', 'complete'); }
    };
    current.postMessage({ type: 'init', session: mine, configuration: worldConfiguration, playbackSpeed });
  }
  function replay(fromCurrent = false) {
    if (!(record?.frames?.length > 1)) return;
    worker?.postMessage({ type: 'pause', session: generation }); endReplay(); inspectingTrace = true; replayClock = 0; replayIndex = fromCurrent ? Number(q('timeline').value) : 0; replayStart = record.frames[replayIndex]?.time ?? 0; status('Replaying measured motion · no new physics', 'replaying');
    function tick(clock) { if (state !== 'replaying') return; replayClock ||= clock; const time = replayStart + (clock - replayClock) / 1000 * playbackSpeed; while (replayIndex + 1 < record.frames.length && record.frames[replayIndex + 1].time <= time) replayIndex++; updateFrame(record.frames[replayIndex], { label: 'Recorded engine state', detail: 'Replay changes the view only. No robot state is imposed on a running engine.' }); q('timeline').value = String(replayIndex); drawChart(); if (replayIndex === record.frames.length - 1) status('Measured replay ended', 'complete'); else replayAnimation = requestAnimationFrame(tick); }
    replayAnimation = requestAnimationFrame(tick);
  }
  function exportExperiment() { if (!record) return; const payload = { ...record, exportedAt: new Date().toISOString(), execution: record.runKind ? 'Measured fresh computation; exported poses are replay data' : 'Initial physical configuration only; no task result', integrationTimestep: record.metadata.integrationTimestep, measurementPeriodSeconds: .02, replaySampling: 'Poses sampled for display, not a new physics run' }; const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = `whyhumanoid-physical-${engine}-${selected}-${q('task').value}-${record.runKind ?? 'initial'}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  function renderRegistry() {
    q('engine-catalogue').replaceChildren();
    const other = (availability?.engineRecords ?? []).filter((e) => !['mujoco', 'bullet'].includes(e.engine ?? e.id ?? e.slug));
    if (other.length) { const label = document.createElement('p'); label.className = 'phy-label'; label.textContent = 'Other simulator runtimes'; const group = document.createElement('div'); group.className = 'phy-engine-buttons'; group.setAttribute('role', 'group'); group.setAttribute('aria-label', 'Other simulator runtimes'); for (const e of other) { const id = e.engine ?? e.id ?? e.slug; if (!id) continue; const button = document.createElement('button'); button.type = 'button'; button.dataset.phyEngine = id; button.textContent = e.name ?? id; button.setAttribute('aria-pressed', String(id === engine)); button.addEventListener('click', () => { engine = id; root.querySelectorAll('[data-phy-engine]').forEach((b) => b.setAttribute('aria-pressed', String(b === button))); restart(); }); group.append(button); } q('engine-catalogue').append(label, group); }
    q('source-gaps').replaceChildren(); const list = document.createElement('ul'); for (const m of models.filter((m) => m.availability !== 'source-description-ready')) { const li = document.createElement('li'); li.append(document.createTextNode(`${m.name}: ${m.sourceMissing?.join(' ') || m.limitations?.join(' ') || 'Physical execution is not available.'} `)); if (m.sourceUrl) li.append(safeLink(m.sourceUrl, 'Source')); list.append(li); } q('source-gaps').append(list);
    q('other-engines').replaceChildren(); const engines = availability?.engineRecords ?? []; if (engines.length) { const ul = document.createElement('ul'); for (const e of engines) { const li = document.createElement('li'); li.textContent = `${e.name ?? e.engine ?? e.id}: ${e.reason ?? e.scope ?? e.status}. `; if (e.sourceUrl ?? e.primaryUrl) li.append(safeLink(e.sourceUrl ?? e.primaryUrl, 'Official source')); ul.append(li); } q('other-engines').append(ul); } else { const p = document.createElement('p'); p.textContent = 'Other simulator profiles describe native access. Their engines are not connected to this physical task laboratory.'; q('other-engines').append(p); }
  }
  fields.forEach((input) => input.addEventListener('input', () => { const v = Number(input.value); root.querySelector(`[data-phy-value="${input.dataset.phyInput}"]`).textContent = format[input.dataset.phyInput](v); dirty = true; if (state === 'running') worker?.postMessage({ type: 'pause', session: generation }); describeAvailability(); controls(); }));
  root.querySelectorAll('[data-phy-engine]').forEach((button) => button.addEventListener('click', () => { engine = button.dataset.phyEngine; root.querySelectorAll('[data-phy-engine]').forEach((b) => b.setAttribute('aria-pressed', String(b === button))); taskDefaults(); restart(); }));
  q('model').addEventListener('change', () => { selected = q('model').value; taskDefaults(); restart(); });
  q('task').addEventListener('change', () => { taskDefaults(); restart(); });
  q('run').addEventListener('click', () => start('task')); q('probe').addEventListener('click', () => start('probe')); q('apply').addEventListener('click', () => restart()); q('reset').addEventListener('click', () => restart());
  q('pause').addEventListener('click', () => { if (state === 'replaying') { endReplay(); status('Measured replay paused', 'paused'); } else if (state === 'running') worker?.postMessage({ type: 'pause', session: generation }); else if (state === 'paused' && inspectingTrace) replay(true); else if (state === 'paused' && !dirty) worker?.postMessage({ type: 'run', session: generation, kind: lastKind }); });
  q('step').addEventListener('click', () => { if (inspectingTrace && record?.frames?.length) { const target = frame.time + .05; let i = Number(q('timeline').value); while (i + 1 < record.frames.length && record.frames[i + 1].time < target) i++; if (i + 1 < record.frames.length) i++; q('timeline').value = String(i); updateFrame(record.frames[i], { label: 'Recorded engine state' }); drawChart(); } else { if (record && !record.runKind) { record.runKind = 'probe'; record.duration = 3; lastKind = 'probe'; } worker?.postMessage({ type: 'step', session: generation, kind: record?.runKind ?? 'probe' }); } }); q('replay').addEventListener('click', () => replay()); q('export').addEventListener('click', exportExperiment);
  q('timeline').addEventListener('input', () => { endReplay(); inspectingTrace = true; worker?.postMessage({ type: 'pause', session: generation }); const i = Number(q('timeline').value); if (record?.frames[i]) { updateFrame(record.frames[i], { label: 'Recorded engine state' }); status('Inspecting measured motion · no new physics', 'paused'); drawChart(); } });
  root.querySelectorAll('[data-phy-camera]').forEach((b) => b.addEventListener('click', () => { viewport?.camera(b.dataset.phyCamera); root.querySelectorAll('[data-phy-camera]').forEach((other) => other.setAttribute('aria-pressed', String(other === b))); })); root.querySelectorAll('[data-phy-zoom]').forEach((b) => b.addEventListener('click', () => viewport?.zoom(b.dataset.phyZoom === 'in' ? .82 : 1.22)));
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'running') worker?.postMessage({ type: 'pause', session: generation }); }); window.addEventListener('resize', drawChart);
  root.physicalLab = { getConfiguration: config, getRecord: () => record, getCurrentFrame: () => frame, get state() { return state; }, reset: restart, dispose() { terminate(); viewport?.dispose(); } };
  root.physicalLab.ready = (async () => { try { viewport = createPhysicalViewport(q('view')); [index, availability] = await Promise.all([json('./physical-models/index.json'), json('./physical-models/task-availability.json', true)]); models = [...index.models, ...(index.additionalModels ?? [])]; if (!models.some((m) => m.id === 'g1_box')) models.unshift(fallbackG1); q('model').replaceChildren(...models.map((m) => { const o = document.createElement('option'); o.value = m.id; o.textContent = `${m.name}${m.availability === 'source-description-ready' ? '' : ' · unavailable'}`; return o; })); const params = new URLSearchParams(location.search), wanted = params.get('physical_model'); if (wanted && models.some((m) => m.id === wanted)) selected = wanted; const requestedEngine = params.get('physical_engine') ?? params.get('engine'), wantedEngine = requestedEngine === 'pybullet' ? 'bullet' : requestedEngine; if (availability?.engineRecords?.some((e) => (e.engine ?? e.id ?? e.slug) === wantedEngine)) engine = wantedEngine; const wantedTask = params.get('physical_task'); if (['transport', 'pickup'].includes(wantedTask)) q('task').value = wantedTask; taskDefaults(); q('model').value = selected; root.querySelectorAll('[data-phy-engine]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.phyEngine === engine))); renderRegistry(); await restart(); } catch (error) { fail(error.message); } })();
  return root.physicalLab;
}
for (const root of document.querySelectorAll('[data-physical-lab]')) initPhysicalLab(root);
