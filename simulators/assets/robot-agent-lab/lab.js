// Robot Agent Lab page (WH-RAL-20261229). Browser glue only: the contract, task adapters, strategies and replay live
// in DOM-independent modules shared with Node. Recorded runs load first; Rapier loads in a worker only for a fresh run.
import { csv, createEpisode, makeTask } from './contract.js';
import * as grip from './grip.js';
import { expand, indexAt } from './replay.js';
import { describeGrip, workerEngine } from './engines.js';
import { mountPaths } from './paths.js';
import { mountStudio } from './studio.js';
import { mountTasks } from './tasks.js';

const root = document.querySelector('[data-agent-lab]');
const q = (s) => document.querySelector(s);
const FIXTURE = new URL('./fixtures/grip-reference.json', import.meta.url);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const mm = (n) => `${n < 0 && n > -0.5 ? '≈0' : n.toFixed(2)} mm`;
const N = (n) => `${n.toFixed(3)} N`;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const ui = {
  view: q('[data-ral-view]'), canvas: q('[data-ral-canvas]'), mode: q('[data-ral-mode]'), readout: q('[data-ral-readout]'), sceneText: q('[data-ral-scene-text]'),
  status: q('[data-ral-status]'), time: q('[data-ral-time]'), timeline: q('[data-ral-timeline]'),
  forceA: q('[data-ral-force="a"]'), forceB: q('[data-ral-force="b"]'), fresh: q('[data-ral-fresh]'), recorded: q('[data-ral-recorded]'), window: q('[data-ral-window]'), note: q('[data-ral-explore-note]'),
  caseSel: q('[data-ral-case]'), tryForce: q('[data-ral-try-force]'), attempt: q('[data-ral-attempt]'), sessionReset: q('[data-ral-session-reset]'), finish: q('[data-ral-finish]'), tryStatus: q('[data-ral-try-status]'),
  log: q('[data-ral-log]'), downloads: q('[data-ral-downloads]'),
};

const engine = workerEngine(new URL('./grip-worker.js', import.meta.url), describeGrip);
const state = {
  fixture: null, task: null, slots: [], source: 'recorded', t: 0, speed: 1, playing: false, raf: 0, last: 0,
  token: 0, stale: false, engineProblem: typeof WebAssembly === 'object' ? null : 'WebAssembly is not available in this browser.',
  session: null, sessionRecords: [], sessionToken: 0,
};

// ---------------------------------------------------------------- drawing
const ctx = ui.canvas.getContext('2d');
const css = (name, d) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || d;
function draw() {
  const c = ui.canvas, ratio = Math.min(2, devicePixelRatio || 1);
  const w = Math.max(280, c.clientWidth), h = Math.max(200, c.clientHeight);
  if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) { c.width = Math.round(w * ratio); c.height = Math.round(h * ratio); }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.fillStyle = css('--ink', '#0b0b0c'); ctx.fillRect(0, 0, w, h);
  const n = Math.max(1, state.slots.length);
  state.slots.forEach((slot, k) => panel(slot, (w / n) * k, w / n, h));
  if (!state.slots.length) { ctx.fillStyle = '#9aa'; ctx.font = '14px system-ui'; ctx.fillText('Loading…', 16, 24); }
}
function panel(slot, x0, w, h) {
  const frame = slot.record.frames[indexAt(slot.record, state.t)];
  // Side view of the region that matters: floor to 0.31 m high, 0.30 m wide around the cube.
  const top = 26, bottom = 14, scale = Math.min((w - 20) / 0.30, (h - top - bottom) / 0.31);
  const ox = x0 + w / 2, oy = h - bottom;
  const X = (x) => ox + x * scale, Y = (y) => oy - y * scale;
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, 0, w, h); ctx.clip();
  ctx.fillStyle = '#2a3038'; ctx.fillRect(x0, oy, w, bottom);
  // Target line: the cube's lowest face must stay at or above the required lift.
  const need = state.task.acceptance.liftMm / 1000;
  ctx.setLineDash([6, 5]); ctx.strokeStyle = '#d9be5c'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(X(-0.14), Y(need)); ctx.lineTo(X(0.14), Y(need)); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#d9be5c'; ctx.font = '11px system-ui'; ctx.fillText(`${state.task.acceptance.liftMm} mm`, X(0.145) - 2, Y(need) + 4);
  for (const j of [frame.left, frame.right]) { ctx.fillStyle = '#c9d2d7'; ctx.fillRect(X(j.x - 0.009), Y(j.y + 0.035), 0.018 * scale, 0.07 * scale); }
  ctx.fillStyle = '#667788'; ctx.fillRect(X(frame.left.x - 0.009), Y(frame.left.y + 0.05), (frame.right.x - frame.left.x + 0.018) * scale, 0.015 * scale);
  ctx.save(); ctx.translate(X(frame.p.x), Y(frame.p.y)); ctx.rotate(-frame.angle);
  ctx.fillStyle = '#f0a23b'; ctx.fillRect(-0.04 * scale, -0.04 * scale, 0.08 * scale, 0.08 * scale);
  ctx.restore();
  // Lift arrow from the floor to the cube's lowest face.
  ctx.strokeStyle = '#b8b2a6'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(-0.13), oy); ctx.lineTo(X(-0.13), Y(Math.max(0, frame.lift / 1000))); ctx.stroke();
  ctx.fillStyle = '#eae6dd'; ctx.font = '600 13px system-ui'; ctx.fillText(slot.label, x0 + 8, 17);
  ctx.font = '11px system-ui'; ctx.fillStyle = '#b8b2a6'; let ly = Math.min(oy - 4, Y(frame.lift / 1000) + 12); if (Math.abs(ly - 4 - Y(need)) < 9) ly = Y(need) + 15; // keep the label off the target line
  ctx.fillText(`lift ${mm(frame.lift)}`, X(-0.125) + 2, ly);
  if (state.t >= slot.measurements.windowStartS - 1e-9) { ctx.fillStyle = slot.verdict.pass ? '#8cc7a1' : '#de8574'; ctx.font = '600 12px system-ui'; ctx.textAlign = 'right'; ctx.fillText(slot.verdict.pass ? '✓ held' : '✗ not held', x0 + w - 8, 17); ctx.textAlign = 'left'; }
  if (x0 > 0) { ctx.strokeStyle = '#333'; ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0, h); ctx.stroke(); }
  ctx.restore();
}

function readout() {
  if (!state.slots.length) return;
  const i = indexAt(state.slots[0].record, state.t);
  const a = state.task.acceptance;
  const rows = state.slots.map((s) => {
    const f = s.record.frames[i], m = s.measurements;
    return `<section aria-label="${esc(s.label)}"><h3>${esc(s.label)}</h3><dl>
<div><dt>Lift now</dt><dd>${mm(f.lift)}</dd></div>
<div><dt>Contact now</dt><dd>${f.contacts[0].toFixed(2)} / ${f.contacts[1].toFixed(2)} N</dd></div>
<div><dt>Min lift, ${m.windowStartS.toFixed(1)}–3.0 s</dt><dd>${mm(m.minLiftMm)}</dd></div>
<div><dt>Min contact</dt><dd>${Math.min(...m.minContactN).toFixed(3)} N</dd></div>
</dl><span class="ral-verdict ${s.verdict.pass ? 'ral-pass' : 'ral-fail'}">${s.verdict.pass ? '✓ Held' : `✗ Not held from ${m.firstFailure.tS.toFixed(3)} s`}</span></section>`;
  });
  rows.push(`<p class="ral-meta">Needs ≥ ${a.liftMm} mm and &gt; ${a.contactN} N on both jaws at all ${a.windowSamples} samples of the final ${a.windowS} s.</p>`);
  ui.readout.innerHTML = rows.join('');
  ui.sceneText.textContent = state.slots.map((s) => `${s.label}: jaws rose ${s.measurements.jawRiseMm[0].toFixed(1)} mm; cube minimum lift in the hold window ${mm(s.measurements.minLiftMm)}; ${s.verdict.pass ? 'held' : 'not held'}.`).join(' ');
}

function setTime(t) {
  state.t = Math.max(0, Math.min(grip.TRIAL.durationS, t));
  const i = Math.round(state.t / grip.TRIAL.dt);
  ui.timeline.value = String(i);
  ui.time.textContent = `${state.t.toFixed(3)} s simulated · sample ${i} of 720 · playback ${state.speed}×`;
  draw(); readout();
}

// ---------------------------------------------------------------- playback (real time from simulation frames)
function tick(now) {
  if (!state.playing) return;
  const dt = (now - state.last) / 1000; state.last = now;
  setTime(state.t + dt * state.speed);
  if (state.t >= grip.TRIAL.durationS) { pause(); return; }
  state.raf = requestAnimationFrame(tick);
}
function play() {
  if (!state.slots.length) return;
  if (state.t >= grip.TRIAL.durationS) setTime(0);
  if (reduced.matches) { setTime(grip.TRIAL.durationS); announce('Reduced motion: jumped to the end of the trial. Use the timeline to inspect any sample.'); return; }
  state.playing = true; state.last = performance.now(); state.raf = requestAnimationFrame(tick);
}
function pause() { state.playing = false; cancelAnimationFrame(state.raf); }
const announce = (text) => { ui.status.textContent = text; };

ui.view.simulatorController = {
  get ready() { return state.slots.length > 0; }, get running() { return state.playing; },
  play, pause, step() { pause(); setTime(state.t + grip.TRIAL.dt); }, reset() { pause(); setTime(0); },
  setSpeed(v) { state.speed = v; setTime(state.t); },
  getRecord: () => (state.slots.length && !state.stale ? comparisonRecord() : null),
};
// Side projection only: the workbench disables 3D and top views and shows this hint.
ui.view.simulatorCamera = { views: ['side'], hint: 'Side projection · two trials on one simulated clock', fit() { draw(); }, preset() { draw(); }, getState: () => ({ view: 'side' }) };
ui.timeline.addEventListener('input', () => { pause(); setTime(Number(ui.timeline.value) * grip.TRIAL.dt); });
ui.window.addEventListener('click', () => { pause(); setTime(state.slots[0]?.measurements.windowStartS ?? 2.5); announce('Showing the start of the hold window, where the 11 N run first fails.'); });

// ---------------------------------------------------------------- comparison: recorded first, fresh on request
function showSlots(slots, source, wallMs = null) {
  state.slots = slots; state.source = source; state.stale = false;
  ui.mode.textContent = source === 'recorded' ? `Recorded simulation · ${state.fixture.engine.build}` : `Fresh simulation · computed in this browser · ${describeGrip().build}`;
  ui.mode.dataset.source = source;
  ui.timeline.disabled = false;
  ui.note.textContent = source === 'recorded'
    ? 'Recorded run from the fixture; replay never recomputes physics.'
    : `Fresh run: engine wall time ${wallMs} ms for ${slots.length} trials of ${grip.TRIAL.durationS} s simulated each.`;
  setTime(slots[0].measurements.windowStartS);
  renderLog(); renderDownloads();
}
function recordedSlots() {
  return state.fixture.comparison.map((r) => ({ label: r.label, force: r.action.forceN, record: expand(r.recording), measurements: r.measurements, verdict: r.verdict, mode: 'recorded' }));
}
function forcesValid() {
  const vals = [ui.forceA, ui.forceB].map((el) => Number(el.value));
  const ok = vals.every((v) => Number.isInteger(v) && v >= 1 && v <= 16);
  [ui.forceA, ui.forceB].forEach((el, k) => el.setAttribute('aria-invalid', String(!(Number.isInteger(vals[k]) && vals[k] >= 1 && vals[k] <= 16))));
  return ok ? vals : null;
}
for (const el of [ui.forceA, ui.forceB]) el.addEventListener('input', () => {
  state.token++;
  if (!forcesValid()) { ui.fresh.disabled = true; ui.note.textContent = 'Use whole newtons from 1 to 16.'; return; }
  ui.fresh.disabled = Boolean(state.engineProblem);
  if (state.slots.length) { state.stale = true; ui.note.textContent = 'Inputs changed. The scene still shows the previous run; press Run fresh to compute the new settings.'; renderDownloads(); }
});
ui.recorded.addEventListener('click', () => { state.token++; ui.forceA.value = '11'; ui.forceB.value = '12'; forcesValid(); showSlots(recordedSlots(), 'recorded'); announce('Recorded 11 N and 12 N runs on one clock.'); });
ui.fresh.addEventListener('click', async () => {
  const forces = forcesValid(); if (!forces) return;
  const token = ++state.token; pause();
  ui.fresh.disabled = true; announce('Loading Rapier in a worker and computing two fresh trials…');
  try {
    const t0 = performance.now(), slots = [];
    for (const [k, forceN] of forces.entries()) {
      const input = grip.inputs(state.task, { forceN });
      const record = await engine.run(input);
      if (token !== state.token) return; // superseded or cancelled: never overwrite a newer result
      const g = grip.grade(state.task, input, record);
      slots.push({ label: `${'AB'[k]} · ${forceN} N per jaw`, force: forceN, record, measurements: g.measurements, verdict: g.verdict, mode: 'fresh' });
    }
    showSlots(slots, 'fresh', Math.round(performance.now() - t0));
    announce(`Fresh: ${slots.map((s) => `${s.force} N ${s.verdict.pass ? 'held' : 'not held'}`).join(', ')}.`);
  } catch (error) {
    if (error?.name === 'AbortError') return;
    engineUnavailable(error.message);
  } finally { if (token === state.token) ui.fresh.disabled = Boolean(state.engineProblem); }
});
function engineUnavailable(reason) {
  state.engineProblem = reason;
  for (const el of [ui.fresh, ui.attempt]) { el.disabled = true; el.title = `Live physics is unavailable: ${reason}`; }
  ui.note.textContent = `Live physics is unavailable in this browser (${reason}). The recorded runs and their measurements remain.`;
  ui.tryStatus.textContent = 'Scored sessions need live physics, which is unavailable here. Watch the recorded episodes below instead.';
  announce(`Live physics unavailable: ${reason}`);
}

// ---------------------------------------------------------------- scored session: same start, budget and rule for every actor
function sessionTask() {
  if (ui.caseSel.value === 'reference') return state.task;
  // The seed derives the hidden friction, so it is drawn here and revealed only with the friction.
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  return makeTask(grip.adapter, { ...grip.REFERENCE, title: 'Grip a half-kilogram cube (new hidden case)', caseId: 'grip-hidden-case', seed, friction: grip.sampleFriction(seed) });
}
function newSession() {
  state.sessionToken++; state.sessionRecords = [];
  try {
    const task = sessionTask();
    state.session = createEpisode({ adapter: grip.adapter, task, actor: { type: 'human', name: 'Visitor', version: 'this browser', identity: 'self-reported' }, engine });
    ui.tryStatus.textContent = `New scored session on the ${task.seed === null ? 'reference case' : 'new hidden case'}: ${task.params.massKg.toFixed(3)} kg, ${task.params.offsetMm} mm offset, friction hidden until the session ends, ${task.budget.attempts} attempts.`;
    ui.attempt.disabled = Boolean(state.engineProblem); ui.finish.disabled = true; ui.tryForce.disabled = false;
  } catch (error) { state.session = null; ui.tryStatus.textContent = error.message; ui.attempt.disabled = true; }
  renderLog(); renderDownloads();
}
ui.caseSel.addEventListener('change', newSession);
ui.sessionReset.addEventListener('click', () => { state.session?.cancel(); newSession(); });
function endSession() {
  const s = state.session; if (!s || s.ended) return;
  const ep = s.finish({});
  const h = s.reveal(), o = ep.outcome;
  ui.tryStatus.textContent = `Session ended after ${o.attemptsUsed} attempt${o.attemptsUsed === 1 ? '' : 's'}. ${o.success ? `Lowest successful force you tried: ${o.bestSuccessfulForceN} N.` : 'No hold within the budget.'} Hidden friction was ${h.friction} on ${h.appliesTo}${s.task.seed !== null ? ` (seed ${s.task.seed})` : ''}. The lowest force you tried that held is not necessarily the lowest that works.`;
  ui.attempt.disabled = true; ui.finish.disabled = true;
  renderLog(); renderDownloads();
  root.dispatchEvent(new CustomEvent('ral:session', { detail: ep }));
}
ui.finish.addEventListener('click', endSession);
ui.attempt.addEventListener('click', async () => {
  const s = state.session; if (!s || s.ended) return;
  const forceN = Number(ui.tryForce.value);
  const token = state.sessionToken;
  ui.attempt.disabled = true; ui.finish.disabled = true; ui.tryStatus.textContent = `Running attempt ${s.observe().history.length + 1} at ${forceN} N…`;
  try {
    const { attempt, record } = await s.act({ forceN }, { index: s.observe().history.length });
    if (token !== state.sessionToken) return;
    state.sessionRecords.push(record);
    const left = s.observe().budget.attemptsLeft;
    const recs = state.sessionRecords.slice(-2);
    const atts = s.record().attempts.slice(-2);
    showSlots(recs.map((r, k) => ({ label: `Attempt ${atts[k].index + 1} · ${atts[k].action.forceN} N`, force: atts[k].action.forceN, record: r, measurements: atts[k].measurements, verdict: atts[k].verdict, mode: 'fresh' })), 'fresh', attempt.wallMs ?? '–');
    if (left === 0) endSession();
    else {
      ui.tryStatus.textContent = `Attempt ${attempt.index + 1}: ${attempt.verdict.reason} ${left} attempt${left === 1 ? '' : 's'} left. Try another force or press Finish session.`;
      ui.attempt.disabled = false; ui.finish.disabled = false;
    }
  } catch (error) {
    if (token !== state.sessionToken) return;
    ui.tryStatus.textContent = error.code ? `Not run: ${error.message}` : `The engine failed: ${error.message}`;
    if (!error.code) engineUnavailable(error.message); else ui.attempt.disabled = false;
  }
  renderLog(); renderDownloads();
});

// ---------------------------------------------------------------- action log and files
function logRows() {
  const rows = [];
  for (const s of state.slots) if (s.mode === 'recorded' || state.source === 'fresh') rows.push(['Exploration', s.mode === 'recorded' ? 'Recorded' : 'Fresh', `${s.force} N`, mm(s.measurements.minLiftMm), `${N(Math.min(...s.measurements.minContactN))}`, s.verdict.pass ? 'Held' : 'Not held', s.measurements.firstFailure ? `${s.measurements.firstFailure.tS.toFixed(3)} s` : 'none']);
  const ep = state.session?.record();
  for (const a of ep?.attempts ?? []) rows.push([`Session ${a.index + 1}`, 'Fresh', `${a.action.forceN} N`, mm(a.measurements.minLiftMm), N(Math.min(...a.measurements.minContactN)), a.verdict.pass ? 'Held' : 'Not held', a.measurements.firstFailure ? `${a.measurements.firstFailure.tS.toFixed(3)} s` : 'none']);
  return rows;
}
function renderLog() {
  const rows = logRows();
  ui.log.innerHTML = `<table class="ral-table"><caption>Minimums over the hold window; the first failing instant, not the peak</caption><thead><tr><th scope="col">Run</th><th scope="col">Data</th><th scope="col">Force</th><th scope="col">Min lift</th><th scope="col">Min contact</th><th scope="col">Verdict</th><th scope="col">First failure</th></tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, k) => (k ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table>`;
}
function comparisonRecord() {
  return {
    schema: 'whyhumanoid.robot-agent-lab', schemaVersion: '1.0.0', kind: 'exploration', source: state.source,
    engine: state.source === 'recorded' ? state.fixture.engine : describeGrip(), taskId: state.task.id, task: state.task,
    runs: state.slots.map((s) => ({ label: s.label, action: { forceN: s.force }, measurements: s.measurements, verdict: s.verdict })),
    note: 'Free exploration is not a scored episode. Friction in the task is the reference case input.',
  };
}
function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function renderDownloads() {
  const ep = state.session?.ended ? state.session.record() : null;
  const items = [
    ['Exploration JSON', state.slots.length && !state.stale, () => download('whyhumanoid-robot-agent-lab-exploration.json', 'application/json', JSON.stringify(comparisonRecord(), null, 2))],
    ['Session episode JSON', Boolean(ep), () => download(`whyhumanoid-robot-agent-lab-${ep.id}.json`, 'application/json', JSON.stringify(ep, null, 2))],
    ['Attempts CSV', logRows().length > 0, () => download('whyhumanoid-robot-agent-lab-attempts.csv', 'text/csv;charset=utf-8', csv(['run', 'data', 'force', 'min_lift', 'min_contact', 'verdict', 'first_failure'], logRows()))],
  ];
  ui.downloads.replaceChildren(...items.map(([label, ok, fn]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.disabled = !ok; b.title = ok ? '' : 'Nothing current to export yet'; b.addEventListener('click', fn); return b; }));
}

// ---------------------------------------------------------------- deep links: #try opens the scored session
function followHash() {
  const id = location.hash.slice(1);
  const shell = root.querySelector('[data-sim-workbench]');
  if (id === 'try' && shell?.simulatorWorkbench) { shell.simulatorWorkbench.showPanel('try'); shell.scrollIntoView({ block: 'start' }); ui.tryForce.focus({ preventScroll: true }); }
}
addEventListener('hashchange', followHash);
new ResizeObserver(() => draw()).observe(ui.canvas);

// ---------------------------------------------------------------- start
async function start() {
  state.task = makeTask(grip.adapter, grip.REFERENCE);
  if (state.engineProblem) engineUnavailable(state.engineProblem);
  try {
    const res = await fetch(FIXTURE);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.fixture = await res.json();
    if (state.fixture.task.id !== state.task.id || state.fixture.engine.build !== describeGrip().build) throw new Error('the recording belongs to another task revision or engine build');
    showSlots(recordedSlots(), 'recorded');
    announce('Recorded 11 N and 12 N runs, paused at the start of the hold window. Press Run to play from the start.');
  } catch (error) {
    announce(`The recorded runs could not load (${error.message}). The measured example below the lab remains; Run fresh computes new runs if live physics is available.`);
  }
  newSession();
  mountPaths({ fixture: state.fixture, task: state.task, engine, engineProblem: () => state.engineProblem });
  mountStudio({ fixture: state.fixture, engine, engineProblem: () => state.engineProblem, root });
  mountTasks();
  setTimeout(followHash, 0);
}
start();
