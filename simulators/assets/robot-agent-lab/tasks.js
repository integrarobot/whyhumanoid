// Robot Agent Lab, tasks B and C in the browser (WH-RAL-20261229): inspect a recorded G1 run step by step, choose AMR
// cycles for the pallet dispatch, and the two extra templates of Create a task. The G1 evidence store and the
// palletizing model are small; MuJoCo loads only if a visitor asks for a fresh run of a new G1 test.
import { createEpisode, makeTask, checkTask, runStrategy, idFor, ContractError } from './contract.js';
import * as g1 from './g1.js';
import * as dispatch from './dispatch.js';
import { evidenceFromRun } from './g1-evidence.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const button = (label, fn, attrs = '') => { const b = el(`<button type="button" ${attrs}>${esc(label)}</button>`); b.addEventListener('click', fn); return b; };
function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const CASES = new URL('./fixtures/g1-delivery.json', import.meta.url);
const HSL_WORKER = new URL('../humanoid-skills/worker.js', import.meta.url);
const HSL_PROVENANCE = new URL('../humanoid-skills/provenance.json', import.meta.url);
const LABEL = { release: 'Reveal the release', 'final-pose': 'Reveal the final pose', footprint: 'Measure the footprint', stability: 'Measure stability' };
const human = { type: 'human', name: 'You', version: 'browser', identity: 'self-reported' };
const n = (v, d = 3) => (v === null || v === undefined ? 'not reached' : Number(v).toFixed(d));

export function evidenceLine(request, e) {
  if (request === 'pickup') return `Pickup: peak rise ${n(e.peakRiseM)} m at ${n(e.peakRiseAtS)} s, longest hold above 0.3 m ${n(e.longestHoldAbove30cmS)} s, fall ${e.fallAtS === null ? 'none' : `${n(e.fallAtS)} s`}, torque caps ${e.torqueCapExceeded.length ? 'exceeded' : 'respected'}.`;
  if (request === 'release') return `Release: hands off at ${n(e.releaseAtS)} s (hold reached ${n(e.holdReachedAtS)} s), tilt at release ${n(e.tiltAtReleaseDeg, 1)}°, carried ${n(e.transportM)} m.`;
  if (request === 'final-pose') return `Final pose: box at (${e.boxPositionM.map((v) => v.toFixed(3)).join(', ')}) m, tilt ${n(e.tiltDeg, 1)}°, hand contact ${e.handContact ? 'yes' : 'no'}.`;
  if (request === 'footprint') return `Footprint, ${e.sampled}: smallest margin ${e.smallestMarginM.toFixed(4)} m at ${e.smallestMarginAtS.toFixed(2)} s (negative: a corner outside the zone).`;
  return `Stability, ${e.sampled}: max tilt ${n(e.maxTiltDeg, 1)}°, max speeds ${e.maxLinearSpeedMps.toFixed(4)} m/s and ${e.maxAngularSpeedRadps.toFixed(4)} rad/s, floor contact ${e.floorContactSamples}, hand contact ${e.handContactSamples}.`;
}

// ---------------------------------------------------------------- G1 inspection, Try it yourself
function mountDelivery(host, ctx) {
  host.innerHTML = `<h3>Inspect a run yourself</h3>
<p>Choose a recorded run, reveal evidence in order and report. The verdict appears only after your report. Your decisions stay in this browser.</p>
<div class="ral-row"><label>Run<select data-g1-case></select></label><button type="button" data-g1-start>Start inspection</button><button type="button" data-g1-reset disabled>Clear inspection</button></div>
<ol class="ral-log" data-g1-log aria-live="polite"></ol>
<div class="ral-row" data-g1-requests></div><div class="ral-row" data-g1-report></div>
<p class="ral-note" data-g1-status role="status">Not started.</p><div class="ral-row" data-g1-files></div>`;
  host.hidden = false;
  const $ = (s) => host.querySelector(s), sel = $('[data-g1-case]'), log = $('[data-g1-log]'), req = $('[data-g1-requests]'), rep = $('[data-g1-report]'), status = $('[data-g1-status]'), files = $('[data-g1-files]');
  for (const [id, c] of Object.entries(ctx.store)) sel.append(new Option(c.title, id));
  let ep = null;
  const reset = () => { ep?.cancel(); ep = null; log.replaceChildren(); req.replaceChildren(); rep.replaceChildren(); files.replaceChildren(); status.textContent = 'Not started.'; $('[data-g1-reset]').disabled = true; $('[data-g1-start]').disabled = false; sel.disabled = false; };
  const line = (text, cls = '') => log.append(el(`<li class="${cls}">${esc(text)}</li>`));
  const render = () => {
    req.replaceChildren(); rep.replaceChildren();
    if (!ep || ep.ended) return;
    const obs = ep.observe();
    for (const r of obs.allowedNow) req.append(button(LABEL[r], async () => {
      try { const { attempt } = await ep.act({ request: r }, { index: ep.record().attempts.length }); line(evidenceLine(r, attempt.measurements.evidence)); render(); }
      catch (error) { status.textContent = error.message; }
    }));
    status.textContent = `${obs.budget.attemptsLeft} evidence requests left. Report when ready.`;
    for (const d of g1.DECISIONS) rep.append(button(d === 'accept' ? 'Report: accept' : d === 'reject' ? 'Report: reject' : 'Report: unresolved', () => finish(d)));
  };
  const finish = (decision) => {
    const rec = ep.finish({ decision }), o = rec.outcome, t = rec.revealed;
    line(`Your report: ${decision}. Graded by the full-step evaluator: ${t.delivered ? 'delivered' : `not delivered (${t.reasons.map((x) => `${x.stage} ${x.criterion} at ${x.time} s`).join('; ')})`}. Outcome: ${o.classification}.`, o.classification.startsWith('correct') ? 'ral-pass' : 'ral-fail');
    status.textContent = `Episode ${rec.id}: ${o.classification}, ${o.requestsUsed} requests.`;
    req.replaceChildren(); rep.replaceChildren();
    files.replaceChildren(button('Download episode JSON', () => download(`whyhumanoid-robot-agent-lab-${rec.task.caseId}-episode.json`, 'application/json', JSON.stringify(rec, null, 2))));
    document.dispatchEvent(new CustomEvent('ral:g1-episode', { detail: rec }));
  };
  $('[data-g1-start]').addEventListener('click', () => {
    reset();
    const c = ctx.store[sel.value];
    const task = makeTask(ctx.adapter, g1.taskSpec(sel.value, c.title, c, ctx.build));
    ep = createEpisode({ adapter: ctx.adapter, task, actor: human, engine: ctx.engine });
    line(`Task ${task.id}. ${evidenceLine('pickup', task.params.pickup)}`);
    $('[data-g1-reset]').disabled = false; $('[data-g1-start]').disabled = true; sel.disabled = true;
    render();
  });
  $('[data-g1-reset]').addEventListener('click', reset);
}

// ---------------------------------------------------------------- Pallet dispatch, Try it yourself
export function strip(m) {
  const W = 605, cell = W / 121, rows = [];
  // One mark per second; blocked seconds are taller blocks and events are labelled, so the strip never relies on colour.
  for (let t = 0; t <= 120; t++) if (m.blockedSeconds?.includes(t)) rows.push(`<rect class="ral-blocked" x="${(t * cell).toFixed(1)}" y="4" width="${cell.toFixed(2)}" height="28"/>`);
  for (const e of m.events) {
    rows.push(`<line class="ral-ev-full" x1="${(e.fullAt * cell).toFixed(1)}" x2="${(e.fullAt * cell).toFixed(1)}" y1="6" y2="30"/>`);
    if (e.arriveAt !== null) rows.push(`<text class="ral-svg-label" x="${(e.arriveAt * cell).toFixed(1)}" y="44" text-anchor="middle">D</text>`);
  }
  return `<svg viewBox="0 0 ${W} 50" class="ral-strip" role="img" aria-label="Seconds 0 to 120: ${m.blockedS} blocked seconds (tall blocks), a line where each pallet is full and D where it reaches dispatch"><rect class="ral-strip-bg" x="0" y="10" width="${W}" height="16"/>${rows.join('')}</svg>`;
}
function mountDispatch(host) {
  const task = makeTask(dispatch.adapter, dispatch.REFERENCE), engine = dispatch.modelEngine(), f = task.actionSpace.fields[0];
  host.innerHTML = `<h3>Try it yourself</h3>
<p>Same start and budget as the rules: stacking ${task.params.secondsPerBox} s per box, ${task.budget.attempts} attempts, each a fresh 120 s run. Free exploration with the sliders of the <a href="/simulators/labs/palletizing-flow/">Palletizing flow lab</a> stays separate from this scored session.</p>
<div class="ral-row"><label>AMR cycle <span>${f.min} to ${f.max} s, whole seconds</span><input type="number" min="${f.min}" max="${f.max}" step="1" value="42" data-dx-cycle></label><button type="button" data-dx-run>Run attempt</button><button type="button" data-dx-reset>New dispatch session</button></div>
<p class="ral-note" data-dx-status role="status"></p><div data-dx-out aria-live="polite"></div><div class="ral-row" data-dx-files></div>`;
  host.hidden = false;
  const $ = (s) => host.querySelector(s), out = $('[data-dx-out]'), status = $('[data-dx-status]'), input = $('[data-dx-cycle]');
  let ep;
  const fresh = () => { ep = createEpisode({ adapter: dispatch.adapter, task, actor: human, engine }); out.replaceChildren(); $('[data-dx-files]').replaceChildren(); $('[data-dx-run]').disabled = false; status.textContent = `Task ${task.id}. ${task.budget.attempts} attempts left. Target: ${task.acceptance.rule}`; };
  fresh();
  $('[data-dx-reset]').addEventListener('click', () => { ep.cancel(); fresh(); });
  $('[data-dx-run]').addEventListener('click', async () => {
    const v = Number(input.value);
    input.setAttribute('aria-invalid', String(!(Number.isInteger(v) && v >= f.min && v <= f.max)));
    try {
      const k = ep.record().attempts.length;
      const { attempt, record } = await ep.act({ amrCycleS: v }, { index: k });
      const m = attempt.measurements, blockedSeconds = record.frames.filter((s) => s.t < 120 && s.blocked).map((s) => s.t);
      out.append(el(`<div class="ral-attempt"><p><strong>Attempt ${k + 1}: ${v} s.</strong> ${m.completed} completed, ${m.inTransit} in transit, ${m.waitingAtPosition} waiting at the position, ${m.delivered} delivered; blocked ${m.blockedS} s${m.firstBlockedAtS === null ? '' : ` from ${m.firstBlockedAtS} s`}. <span class="${attempt.verdict.pass ? 'ral-pass' : 'ral-fail'}">${attempt.verdict.pass ? '✓ Met' : '✗ Not met'}</span></p>${strip({ ...m, blockedSeconds })}</div>`));
      const left = task.budget.attempts - k - 1;
      if (attempt.verdict.pass || !left) end(); else status.textContent = `${left} attempt${left === 1 ? '' : 's'} left. ${attempt.verdict.reason}`;
    } catch (error) { status.textContent = error.message; }
  });
  const end = () => {
    const rec = ep.finish();
    $('[data-dx-run]').disabled = true;
    status.textContent = `Session ended: ${rec.outcome.success ? `met on attempt ${rec.outcome.firstSuccessAttempt}` : 'target not met'}. Episode ${rec.id}.`;
    $('[data-dx-files]').replaceChildren(button('Download episode JSON', () => download('whyhumanoid-robot-agent-lab-dispatch-episode.json', 'application/json', JSON.stringify(rec, null, 2))));
  };
}

// ---------------------------------------------------------------- Create a task: the two extra templates
const DX_FIELDS = [['title', 'Title', 'text', ''], ['secondsPerBox', 'Stacking', 'number', 's per box', 2, 12], ['amrMin', 'Shortest AMR cycle', 'number', 's', 10, 80], ['amrMax', 'Longest AMR cycle', 'number', 's', 10, 80], ['attempts', 'Attempts', 'number', 'per episode', 1, 5], ['minDelivered', 'Pallets needed', 'number', 'at dispatch by 120 s', 1, 10], ['maxBlockedS', 'Allowed blocking', 'number', 's', 0, 60]];
const G1_INPUTS = [['offsetXcm', 'Box offset X', 'cm', -10, 10, 0.01], ['offsetYcm', 'Box offset Y', 'cm', -10, 10, 0.01], ['massKg', 'Box mass', 'kg', 0.2, 2, 0.001], ['friction', 'Floor and box friction', 'coefficient', 0.2, 1.2, 0.001]];
const G1_TARGET = [['centerXm', 'Zone centre X', 'm', -2, 0.5, 0.01], ['centerYm', 'Zone centre Y', 'm', -1.5, 0.5, 0.01], ['halfWidthXm', 'Half width X', 'm', 0.1, 0.6, 0.01], ['halfWidthYm', 'Half width Y', 'm', 0.1, 0.6, 0.01], ['tiltToleranceDeg', 'Tilt tolerance', '°', 2, 30, 0.1], ['dwellS', 'Final window', 's', 0.2, 2, 0.1]];
const numField = ([name, label, unit, min, max, step]) => `<label>${esc(label)} <span>${esc(unit)}, ${min} to ${max}</span><input type="number" name="${name}" min="${min}" max="${max}" step="${step}" required></label>`;

function mountTemplates(host, ctx) {
  const box = el(`<div class="ral-templates"><h3>Other templates</h3>
<div class="ral-row"><label>Template<select data-tpl><option value="dispatch">Pallet dispatch (palletizing model)</option><option value="g1">G1 delivery check (MuJoCo)</option></select></label></div>
<div data-tpl-form></div><p class="ral-note" data-tpl-status role="status"></p>
<details open><summary>Preview: the exact test</summary><pre class="ral-pre" data-tpl-preview tabindex="0"></pre></details>
<div class="ral-row" data-tpl-actions></div><div data-tpl-results aria-live="polite"></div><div class="ral-row" data-tpl-files></div></div>`);
  host.append(box);
  const $ = (s) => box.querySelector(s), formHost = $('[data-tpl-form]'), status = $('[data-tpl-status]'), preview = $('[data-tpl-preview]'), actions = $('[data-tpl-actions]'), results = $('[data-tpl-results]'), files = $('[data-tpl-files]');
  let current = null, runFor = null, worker = null, token = 0;
  const stopWorker = () => { token++; worker?.terminate(); worker = null; };
  addEventListener('pagehide', stopWorker);
  const markStale = (id) => {
    const stale = runFor && runFor !== id;
    results.classList.toggle('ral-stale', Boolean(stale));
    files.querySelectorAll('button').forEach((b) => { b.disabled = Boolean(stale); });
    if (stale) status.textContent += ' The results below belong to an earlier revision and are stale.';
  };
  const save = (obj, name) => download(name, 'application/json', JSON.stringify(obj, null, 2));
  const loadInput = (label, onLoad) => { const l = el(`<label>${esc(label)}<input type="file" accept=".json,application/json"></label>`); l.querySelector('input').addEventListener('change', async (e) => { const file = e.target.files[0]; if (!file) return; try { onLoad(JSON.parse(await file.text())); } catch (error) { status.textContent = `Not loaded: ${error.message}`; } e.target.value = ''; }); return l; };

  function dispatchForm() {
    formHost.innerHTML = `<form class="ral-editor" novalidate><div class="ral-row">${DX_FIELDS.map(([name, label, type, unit, min, max]) => type === 'text' ? `<label>${label}<input name="${name}" maxlength="80"></label>` : `<label>${label} <span>${esc(unit)}, ${min} to ${max}</span><input type="number" name="${name}" min="${min}" max="${max}" step="1"></label>`).join('')}</div><p class="ral-note">Fixed by the model: one position, one AMR, 4 boxes per pallet, 120 s.</p></form>`;
    const form = formHost.querySelector('form');
    const set = (spec) => { for (const [k] of DX_FIELDS) form.elements[k].value = spec[k] ?? ''; update(); };
    const read = () => Object.fromEntries(DX_FIELDS.map(([k, , type]) => [k, type === 'text' ? form.elements[k].value.trim() : (form.elements[k].value === '' ? NaN : Number(form.elements[k].value))]));
    const update = () => {
      try { current = makeTask(dispatch.adapter, read()); status.textContent = `Valid. Task revision ${current.id}.`; preview.textContent = JSON.stringify({ revision: current.id, actorSees: current.observation.visible, params: current.params, actionSpace: current.actionSpace, budget: current.budget, acceptance: current.acceptance, engine: current.engine }, null, 2); form.querySelectorAll('input').forEach((i) => i.setAttribute('aria-invalid', 'false')); }
      catch (error) { current = null; status.textContent = `Not a valid task: ${error.message}`; preview.textContent = ''; }
      markStale(current?.id);
    };
    form.addEventListener('input', update);
    actions.replaceChildren(
      button('Run fixed baseline and queue observation', async () => {
        if (!current) return;
        const engine = dispatch.modelEngine(), t = current;
        const eps = [await runStrategy({ adapter: dispatch.adapter, task: t, strategy: dispatch.fixedBaseline(), engine }), await runStrategy({ adapter: dispatch.adapter, task: t, strategy: dispatch.queueObserver(), engine })];
        runFor = t.id;
        results.classList.remove('ral-stale');
        results.innerHTML = `<p>Results for revision <code>${esc(t.id)}</code>:</p><ul>${eps.map((e) => `<li>${esc(e.actor.name)}: ${e.attempts.map((a) => `${a.action.amrCycleS} s → ${a.measurements.delivered} delivered, ${a.measurements.blockedS} s blocked ${a.verdict.pass ? '✓' : '✗'}`).join('; ')}</li>`).join('')}</ul>`;
        files.replaceChildren(button('Download both episodes', () => save(eps, 'whyhumanoid-robot-agent-lab-dispatch-episodes.json')));
        update();
      }),
      button('Save dispatch task JSON', () => current && save(current, `whyhumanoid-robot-agent-lab-task-${current.id}.json`)),
      loadInput('Load dispatch task JSON', (obj) => { const t = checkTask(dispatch.adapter, obj); set({ title: t.title, secondsPerBox: t.params.secondsPerBox, amrMin: t.actionSpace.fields[0].min, amrMax: t.actionSpace.fields[0].max, attempts: t.budget.attempts, minDelivered: t.acceptance.minDelivered, maxBlockedS: t.acceptance.maxBlockedS }); status.textContent = `Loaded task revision ${t.id}.`; }),
      button('Dispatch reference case', () => set(dispatch.REFERENCE)));
    set(dispatch.REFERENCE);
  }

  function g1Form() {
    const orig = ctx.store['g1-paired-original'];
    formHost.innerHTML = `<form class="ral-editor" novalidate><div class="ral-row"><label>Title<input name="title" maxlength="80"></label></div>
<fieldset><legend>Run inputs</legend><div class="ral-row">${G1_INPUTS.map(numField).join('')}</div></fieldset>
<fieldset><legend>Delivery zone and acceptance</legend><div class="ral-row">${G1_TARGET.map(numField).join('')}</div></fieldset>
<p class="ral-note">The policy and the grader are fixed: the unchanged Humanoid Skills G1 policy, graded at every 1 ms step. A new combination needs a fresh MuJoCo run in this browser, about a minute; nothing runs until you ask.</p></form>`;
    const form = formHost.querySelector('form');
    const fields = [...G1_INPUTS, ...G1_TARGET].map((x) => x[0]);
    const set = (spec) => { form.elements.title.value = spec.title ?? ''; for (const [k] of G1_INPUTS) form.elements[k].value = spec.inputs[k]; for (const [k] of G1_TARGET) form.elements[k].value = spec.target[k]; update(); };
    const read = () => {
      const num = (k) => (form.elements[k].value === '' ? NaN : Number(form.elements[k].value));
      const check = ([k, label, unit, min, max]) => { const v = num(k); const ok = Number.isFinite(v) && v >= min && v <= max; form.elements[k].setAttribute('aria-invalid', String(!ok)); if (!ok) throw new ContractError('out_of_range', `${label} must be from ${min} to ${max} ${unit}.`); return v; };
      const title = form.elements.title.value.trim(); if (!title) throw new ContractError('invalid_task', 'Title: a short text.');
      return { title, inputs: Object.fromEntries(G1_INPUTS.map((f) => [f[0], check(f)])), target: Object.fromEntries(G1_TARGET.map((f) => [f[0], check(f)])) };
    };
    let spec = null;
    const known = () => Object.entries(ctx.store).find(([, c]) => JSON.stringify(c.inputs) === JSON.stringify(spec.inputs) && JSON.stringify(c.target) === JSON.stringify(spec.target));
    const update = () => {
      try {
        spec = read();
        const specId = idFor('g1spec', { inputs: spec.inputs, target: spec.target, build: ctx.build });
        const k = known();
        current = { specId, recorded: k?.[0] ?? null };
        status.textContent = `Valid. Test revision ${specId}. ${k ? `A recorded run exists (${k[1].title}).` : 'No recorded run: run it fresh to inspect it.'}`;
        preview.textContent = JSON.stringify({ revision: specId, template: g1.ID, templateVersion: g1.VERSION, inputs: spec.inputs, target: spec.target, actorSees: ['inputs', 'target', 'thresholds', 'pickup measurements', 'requested evidence'], hiddenUntilTheReport: ['release', 'final pose', 'footprint', 'stability', 'graded verdict'], budget: '4 evidence requests, then a report', grader: 'full-step evaluator, every 1 ms step', engine: ctx.build }, null, 2);
      } catch (error) { current = null; status.textContent = `Not a valid test: ${error.message}`; preview.textContent = ''; }
      markStale(current?.specId);
    };
    form.addEventListener('input', () => { stopWorker(); update(); });
    const score = async (caseId, c, specId) => {
      const task = makeTask(ctx.adapter, g1.taskSpec(caseId, c.title, c, ctx.build));
      const eps = [await runStrategy({ adapter: ctx.adapter, task, strategy: g1.pickupOnly(), engine: ctx.engine }), await runStrategy({ adapter: ctx.adapter, task, strategy: g1.evidenceAware(), engine: ctx.engine })];
      runFor = specId; results.classList.remove('ral-stale');
      const truth = c.evidence.truth;
      results.innerHTML = `<p>Test revision <code>${esc(specId)}</code>, task <code>${esc(task.id)}</code>. Full-step evaluator: ${truth.delivered ? 'delivered' : `not delivered (${truth.reasons.map((r) => `${r.stage} ${r.criterion} at ${r.time} s`).join('; ')})`}.</p><ul>${eps.map((e) => `<li>${esc(e.actor.name)}: ${e.outcome.requests.length} requests, reported ${esc(e.outcome.decision)}, ${esc(e.outcome.classification)}</li>`).join('')}</ul>`;
      files.replaceChildren(button('Download both episodes', () => save(eps, `whyhumanoid-robot-agent-lab-${caseId}-episodes.json`)));
      update();
    };
    const runBtn = button('Run fresh MuJoCo and both inspectors', () => {
      if (!current) return;
      if (current.recorded) { score(current.recorded, ctx.store[current.recorded], current.specId); return; }
      stopWorker(); const my = token, specId = current.specId, s = spec;
      status.textContent = 'Loading MuJoCo and the G1 model…';
      cancelBtn.disabled = false; runBtn.disabled = true;
      try { worker = new Worker(HSL_WORKER, { type: 'module' }); } catch (error) { status.textContent = `Live physics unavailable: ${error.message}. The recorded runs above remain.`; runBtn.disabled = false; cancelBtn.disabled = true; return; }
      worker.onerror = (e) => { if (my !== token) return; stopWorker(); runBtn.disabled = false; cancelBtn.disabled = true; status.textContent = `Live physics unavailable: ${e.message || 'the engine failed to load'}. The recorded runs above remain.`; };
      worker.onmessage = async ({ data }) => {
        if (my !== token) return;
        if (data.type === 'loading') status.textContent = `Loading: ${data.text}`;
        else if (data.type === 'progress') status.textContent = `Simulated ${data.time.toFixed(2)} of 9.90 s (${data.step} of ${data.totalSteps} steps).`;
        else if (data.type === 'error') { stopWorker(); runBtn.disabled = false; cancelBtn.disabled = true; status.textContent = `Stopped: ${data.error ?? data.message}`; }
        else if (data.type === 'result') {
          stopWorker(); runBtn.disabled = false; cancelBtn.disabled = true;
          try {
            const evidence = evidenceFromRun(data.result);
            const caseId = `g1-fresh-${specId.slice(-12)}`;
            ctx.store[caseId] = { inputs: data.result.inputs, target: data.result.target, evidence, title: `${s.title} (fresh run)` };
            await score(caseId, ctx.store[caseId], specId);
            status.textContent += ` Fresh run: ${(data.timing.loadMs / 1000).toFixed(1)} s loading, ${(data.timing.simulateMs / 1000).toFixed(1)} s simulating (wall time; 9.9 s simulated).`;
          } catch (error) { status.textContent = `Unscored: ${error.message}`; }
        }
      };
      worker.postMessage({ type: 'run', inputs: s.inputs, target: s.target, trace: true, live: false, poses: false });
    });
    const cancelBtn = button('Cancel run', () => { stopWorker(); runBtn.disabled = false; cancelBtn.disabled = true; status.textContent = 'Cancelled. Nothing partial was kept.'; }, 'disabled');
    actions.replaceChildren(runBtn, cancelBtn,
      button('Save G1 test JSON', () => current && spec && save({ schema: 'whyhumanoid.robot-agent-lab', schemaVersion: '1.0.0', kind: 'g1-test', revision: current.specId, template: g1.ID, templateVersion: g1.VERSION, title: spec.title, inputs: spec.inputs, target: spec.target, engineBuild: ctx.build }, `whyhumanoid-robot-agent-lab-g1-test-${current.specId}.json`)),
      loadInput('Load G1 test JSON', (obj) => { if (obj?.kind !== 'g1-test' || obj.template !== g1.ID || obj.templateVersion !== g1.VERSION) throw new ContractError('version_mismatch', 'Not a G1 test of this template version.'); set(obj); if (current?.specId !== obj.revision && obj.engineBuild === ctx.build) throw new ContractError('stale_task', 'The revision does not match its inputs.'); status.textContent = `Loaded test revision ${current.specId}.`; }),
      button('Moved-zone case', () => set({ title: 'G1 delivery, zone moved to x = -0.85 m', inputs: orig.inputs, target: ctx.store['g1-paired-shifted'].target })));
    set({ title: 'G1 delivery, default zone', inputs: orig.inputs, target: orig.target });
  }
  if (!ctx.store['g1-paired-original']) $('[data-tpl] option[value=g1]').remove();
  const pick = () => { stopWorker(); runFor = null; results.replaceChildren(); files.replaceChildren(); ($('[data-tpl]').value === 'g1' ? g1Form : dispatchForm)(); };
  $('[data-tpl]').addEventListener('change', pick);
  pick();
}

export async function mountTasks() {
  const dHost = document.querySelector('[data-ral-delivery-live]'), xHost = document.querySelector('[data-ral-dispatch-live]'), cHost = document.querySelector('[data-ral-create-live]');
  if (xHost) mountDispatch(xHost);
  let ctx = null;
  try {
    const res = await fetch(CASES); if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const cases = await res.json();
    const store = {};
    for (const [k, c] of Object.entries(cases.cases)) store[`g1-paired-${k}`] = { inputs: c.inputs, target: c.target, evidence: c.evidence, title: k === 'original' ? 'G1 delivery, default zone' : 'G1 delivery, zone moved to x = -0.85 m' };
    const build = cases.provenance.engineBuild;
    // The page states the provenance it was built with; a changed Humanoid Skills build makes the recorded runs stale.
    const prov = await fetch(HSL_PROVENANCE).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (prov && prov.codeSha256 !== cases.provenance.codeSha256) throw new Error('the recorded runs belong to another Humanoid Skills build');
    ctx = { store, build, adapter: g1.boundAdapter(store), engine: g1.evidenceEngine(build) };
  } catch (error) {
    if (dHost) { dHost.hidden = false; dHost.innerHTML = `<p class="ral-note">The recorded G1 runs could not load (${esc(error.message)}). The tables above remain.</p>`; }
  }
  if (ctx && dHost) mountDelivery(dHost, ctx);
  if (cHost) mountTemplates(cHost, ctx ?? { store: {}, build: 'unavailable', adapter: g1.adapter, engine: g1.evidenceEngine('unavailable') });
}
