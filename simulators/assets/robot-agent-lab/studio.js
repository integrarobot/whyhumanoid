// Robot Agent Lab: Compare agents, Create a task and Evaluate a deployment (WH-RAL-20261229). Browser glue over the
// shared modules. Nothing heavy runs on load: the suite worker starts on request and is terminated on cancel.
import { csv, comparePaired, makeTask, checkTask, verifyEpisode, runStrategy, MAX_IMPORT_BYTES, ContractError } from './contract.js';
import * as grip from './grip.js';
import { buildBrief } from './brief.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const mm = (n) => `${n < 0 && n > -0.5 ? '≈0' : n.toFixed(2)} mm`;
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const SUITE = new URL('./fixtures/grip-suite-v1.json', import.meta.url);
const CLAUDE = new URL('./fixtures/grip-claude-bridge.json', import.meta.url);
const G1_DECISIONS = new URL('./fixtures/g1-decisions.json', import.meta.url);
const DISPATCH_REF = new URL('./fixtures/dispatch-reference.json', import.meta.url);

export function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const button = (label, fn, attrs = '') => { const b = el(`<button type="button" ${attrs}>${esc(label)}</button>`); b.addEventListener('click', fn); return b; };
async function readFile(file) {
  if (file.size > MAX_IMPORT_BYTES) throw new ContractError('too_large', `${file.name} is ${file.size} bytes; the limit is ${MAX_IMPORT_BYTES}.`);
  return { text: await file.text(), bytes: file.size };
}
const outcomeText = (o) => (o ? `${o.success ? `held at ${o.bestSuccessfulForceN} N` : 'no hold'} · ${o.attemptsUsed} attempt${o.attemptsUsed === 1 ? '' : 's'} (${o.forcesTriedN.join(', ')} N)` : 'missing');

// ---------------------------------------------------------------- Compare agents
function mountCompare(host, { engine, engineProblem }) {
  host.innerHTML = `<h3>Run the suite in this browser</h3>
<p>Recomputes all 30 cases: 16 sweep trials and both strategies per case, about 690 trials, off the page thread. It takes roughly half a minute on a laptop. Results are compared with the recorded file case by case.</p>
<div class="ral-row"><button type="button" data-suite-run>Run 30 cases</button><button type="button" data-suite-cancel disabled>Cancel</button><progress data-suite-progress max="1" value="0" aria-label="Suite progress"></progress></div>
<p class="ral-note" data-suite-status role="status">Not started.</p><div class="ral-row" data-suite-files></div>
<h3>Compare imported episodes</h3>
<p>Choose episode files for strategy A and strategy B, for example from the bridge or from Try it yourself. Each file is verified and every attempt recomputed before pairing; cases present for only one side stay listed as incomplete.</p>
<div class="ral-row"><label>Strategy A episodes<input type="file" accept=".json,application/json" multiple data-imp-a></label><label>Strategy B episodes<input type="file" accept=".json,application/json" multiple data-imp-b></label><button type="button" data-imp-run>Verify and compare</button></div>
<div data-imp-out aria-live="polite"></div><div class="ral-row" data-imp-files></div>`;
  host.hidden = false;
  const $ = (s) => host.querySelector(s);
  const run = $('[data-suite-run]'), cancel = $('[data-suite-cancel]'), bar = $('[data-suite-progress]'), status = $('[data-suite-status]'), files = $('[data-suite-files]');
  let worker = null, token = 0;
  const stop = (text) => { worker?.terminate(); worker = null; token++; run.disabled = false; cancel.disabled = true; if (text) status.textContent = text; };
  run.addEventListener('click', async () => {
    const problem = engineProblem(); if (problem) { status.textContent = `Live physics unavailable: ${problem}`; return; }
    stop(); const my = ++token; files.replaceChildren();
    run.disabled = true; cancel.disabled = false; bar.value = 0; status.textContent = 'Loading the engine…';
    const recorded = fetch(SUITE).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    worker = new Worker(new URL('./suite-worker.js', import.meta.url), { type: 'module' });
    worker.onerror = (e) => { if (my === token) stop(`Live physics unavailable: ${e.message || 'the worker failed to load'}.`); };
    worker.onmessage = async ({ data }) => {
      if (my !== token) return;
      if (data.type === 'progress') { bar.max = data.total; bar.value = data.done; status.textContent = `${data.done} of ${data.total} trials · ${data.caseId}`; return; }
      if (data.type === 'error') { stop(`Stopped: ${data.error}`); return; }
      const fresh = data.results, rec = await recorded;
      if (my !== token) return;
      stop();
      const same = rec ? fresh.cases.filter((c, k) => JSON.stringify(strip(c)) === JSON.stringify(strip(rec.cases[k] ?? {}))).length : null;
      status.textContent = `Done in ${(data.wallMs / 1000).toFixed(1)} s of wall time for ${fresh.cases.length} cases. ${same === null ? 'The recorded file could not load for comparison.' : `${same} of ${fresh.cases.length} cases match the recorded results exactly.`} Feasible ${fresh.summary.feasible.cases}, infeasible ${fresh.summary.infeasible.cases}, incomplete pairs ${fresh.summary.incompletePairs.length}.`;
      files.replaceChildren(
        button('Suite results JSON', () => download('whyhumanoid-robot-agent-lab-grip-suite-v1.json', 'application/json', JSON.stringify(fresh, null, 2))),
        button('Suite CSV', () => download('whyhumanoid-robot-agent-lab-grip-suite-v1.csv', 'text/csv;charset=utf-8', suiteCsv(fresh))));
    };
    worker.postMessage({ type: 'run' });
  });
  cancel.addEventListener('click', () => stop(`Cancelled at ${bar.value} of ${bar.max} trials. Nothing partial was kept.`));
  addEventListener('pagehide', () => stop());

  $('[data-imp-run]').addEventListener('click', async () => {
    const out = $('[data-imp-out]'), dl = $('[data-imp-files]'); dl.replaceChildren();
    const A = [...$('[data-imp-a]').files], B = [...$('[data-imp-b]').files];
    if (!A.length || !B.length) { out.innerHTML = '<p class="ral-fail">Choose at least one file for each side.</p>'; return; }
    out.innerHTML = '<p>Verifying and recomputing…</p>';
    const verify = async (list) => Promise.all(list.map(async (f) => {
      try { const { text, bytes } = await readFile(f); const r = await verifyEpisode(text, { adapters: { grip: grip.adapter }, engines: { grip: engine }, bytes }); return { name: f.name, ...r }; }
      catch (error) { return { name: f.name, status: 'invalid', problems: [error.message] }; }
    }));
    const [va, vb] = [await verify(A), await verify(B)];
    const ok = (v) => v.filter((r) => r.status !== 'invalid').map((r) => r.episode);
    const cmp = comparePaired(grip.adapter, ok(va), ok(vb));
    const fileRows = [...va.map((r) => ['A', r]), ...vb.map((r) => ['B', r])].map(([side, r]) => `<tr><th scope="row">${side}</th><td>${esc(r.name)}</td><td class="${r.status === 'invalid' ? 'ral-fail' : 'ral-pass'}">${esc(r.status)}</td><td>${esc(r.episode ? `${r.episode.actor.name} · ${r.episode.actor.type} · ${r.episode.actor.identity}` : '')}</td><td>${esc((r.problems ?? []).join('; ') || 'none')}</td></tr>`).join('');
    out.innerHTML = `<div class="ral-scroll"><table class="ral-table"><caption>Files</caption><thead><tr><th scope="col">Side</th><th scope="col">File</th><th scope="col">Status</th><th scope="col">Actor (self-reported unless built in)</th><th scope="col">Problems</th></tr></thead><tbody>${fileRows}</tbody></table></div>
<div class="ral-scroll"><table class="ral-table"><caption>Paired by task revision: ${cmp.rows.length - cmp.incomplete.length} complete, ${cmp.incomplete.length} incomplete</caption><thead><tr><th scope="col">Task</th><th scope="col">A</th><th scope="col">B</th><th scope="col">Attempts B−A</th><th scope="col">Success</th><th scope="col">Best force B−A</th></tr></thead><tbody>${cmp.rows.map((r) => `<tr><th scope="row">${esc(r.caseId ?? r.taskId)}</th><td>${esc(outcomeText(r.a))}</td><td>${esc(outcomeText(r.b))}</td><td>${r.complete ? r.difference.attemptsUsed : 'incomplete'}</td><td>${r.complete ? esc(r.difference.success) : 'incomplete'}</td><td>${r.complete ? (r.difference.bestSuccessfulForceN ?? 'n/a') : 'incomplete'}</td></tr>`).join('')}</tbody></table></div>`;
    dl.replaceChildren(button('Comparison JSON', () => download('whyhumanoid-robot-agent-lab-comparison.json', 'application/json', JSON.stringify({ ...cmp, files: [...va, ...vb].map((r) => ({ name: r.name, status: r.status, problems: r.problems })) }, null, 2))),
      button('Comparison CSV', () => download('whyhumanoid-robot-agent-lab-comparison.csv', 'text/csv;charset=utf-8', csv(['task', 'case', 'a', 'b', 'complete', 'attempts_b_minus_a', 'success', 'best_force_b_minus_a'], cmp.rows.map((r) => [r.taskId, r.caseId, outcomeText(r.a), outcomeText(r.b), r.complete, r.difference?.attemptsUsed ?? '', r.difference?.success ?? '', r.difference?.bestSuccessfulForceN ?? ''])))));
  });
}
const strip = (c) => { const x = structuredClone(c); for (const s of Object.values(x.strategies ?? {})) delete s.engineWallMs; return x; };
export const suiteCsv = (r) => csv(['case', 'stratum', 'mass_kg', 'offset_mm', 'friction', 'lowest_feasible_n', 'monotone', ...r.suite.strategies.flatMap((s) => [`${s}_forces`, `${s}_held`, `${s}_best_n`, `${s}_gap_n`]), 'best_force_difference_n'],
  r.cases.map((c) => [c.caseId, c.stratum, c.inputs?.massKg, c.inputs?.offsetMm, c.inputs?.friction, c.lowestFeasibleN ?? 'none', c.monotone, ...r.suite.strategies.flatMap((s) => { const x = c.strategies[s]; return x.missing ? ['missing', '', '', ''] : [x.forces.join(' '), x.success, x.bestForceN ?? '', x.gapToLowestFeasibleN ?? '']; }), c.paired?.bestForceBminusA ?? (c.complete ? '' : 'incomplete')]));

// ---------------------------------------------------------------- Create a task
const FIELDS = [
  ['title', 'Title', 'text', '', { maxlength: 80 }],
  ['massKg', 'Cube mass', 'number', 'kg', { min: 0.1, max: 2, step: 0.001 }],
  ['offsetMm', 'Grasp offset', 'number', 'mm', { min: 0, max: 80, step: 1 }],
  ['friction', 'Friction', 'number', 'coefficient', { min: 0.05, max: 1, step: 0.01 }],
  ['seed', 'Seed', 'number', 'whole number', { min: 0, max: 4294967295, step: 1 }],
  ['forceMin', 'Lowest force', 'number', 'N', { min: 1, max: 30, step: 1 }],
  ['forceMax', 'Highest force', 'number', 'N', { min: 1, max: 30, step: 1 }],
  ['attempts', 'Attempts', 'number', 'per episode', { min: 1, max: 10, step: 1 }],
  ['liftMm', 'Required lift', 'number', 'mm', { min: 10, max: 175, step: 0.1 }],
  ['contactN', 'Minimum contact', 'number', 'N per jaw', { min: 0.001, max: 5, step: 0.001 }],
];
function mountCreate(host, { engine, engineProblem, onTask }) {
  const R = grip.REFERENCE;
  host.innerHTML = `<form class="ral-editor" data-editor novalidate>
<fieldset><legend>Inputs</legend><div class="ral-row">${FIELDS.slice(0, 3).map(field).join('')}</div>
<div class="ral-row"><label>Friction source<select name="frictionMode"><option value="fixed">Fixed value, hidden from the actor</option><option value="seeded">Drawn from the seed (0.10 to 0.60), hidden</option></select></label>${field(FIELDS[3])}${field(FIELDS[4])}<button type="button" data-new-seed>New seed</button></div></fieldset>
<fieldset><legend>Decision and budget</legend><div class="ral-row">${FIELDS.slice(5, 8).map(field).join('')}</div></fieldset>
<fieldset><legend>Acceptance</legend><div class="ral-row">${FIELDS.slice(8).map(field).join('')}<label>Hold window<select name="windowS"><option value="0.25">0.25 s</option><option value="0.5" selected>0.5 s</option><option value="1">1 s</option></select></label></div></fieldset>
</form>
<p class="ral-note" data-editor-status role="status"></p>
<details open><summary>Preview: the exact test</summary><pre class="ral-pre" data-editor-preview tabindex="0"></pre></details>
<div class="ral-row"><button type="button" data-editor-run>Run fixed 10 N and interval search</button><button type="button" data-editor-save>Save task JSON</button><label>Load task JSON<input type="file" accept=".json,application/json" data-editor-load></label><button type="button" data-editor-reset>Reference case</button></div>
<div data-editor-results aria-live="polite"></div><div class="ral-row" data-editor-files></div>`;
  host.hidden = false;
  const $ = (s) => host.querySelector(s), form = $('[data-editor]');
  const status = $('[data-editor-status]'), preview = $('[data-editor-preview]'), results = $('[data-editor-results]'), files = $('[data-editor-files]');
  let task = null, runFor = null, runToken = 0;
  const set = (spec) => {
    for (const [name] of FIELDS) form.elements[name].value = spec[name] ?? '';
    form.elements.windowS.value = String(spec.windowS); form.elements.frictionMode.value = spec.frictionMode ?? 'fixed';
    form.elements.seed.value = spec.seed ?? ''; update();
  };
  const read = () => {
    const v = (n) => form.elements[n].value.trim(), num = (n) => (v(n) === '' ? NaN : Number(v(n)));
    const seeded = form.elements.frictionMode.value === 'seeded';
    const seed = v('seed') === '' ? null : num('seed');
    form.elements.friction.disabled = seeded;
    const spec = { title: v('title'), caseId: 'custom', seed, massKg: num('massKg'), offsetMm: num('offsetMm'), forceMin: num('forceMin'), forceMax: num('forceMax'), attempts: num('attempts'), liftMm: num('liftMm'), contactN: num('contactN'), windowS: Number(form.elements.windowS.value) };
    spec.friction = seeded ? (Number.isInteger(seed) ? grip.sampleFriction(seed) : NaN) : num('friction');
    if (seeded && !Number.isInteger(seed)) throw new ContractError('invalid_task', 'Seed: a whole number is needed to draw the friction.');
    return spec;
  };
  function update() {
    try {
      task = makeTask(grip.adapter, read());
      status.textContent = `Valid. Task revision ${task.id}.${runFor && runFor !== task.id ? ' The results below belong to an earlier revision and are stale.' : ''}`;
      status.className = 'ral-note';
      preview.textContent = JSON.stringify(previewOf(task), null, 2);
      onTask?.(task);
    } catch (error) {
      task = null; onTask?.(null); status.textContent = `Not a valid task: ${error.message}`; status.className = 'ral-note ral-fail'; preview.textContent = '';
    }
    const stale = runFor && (!task || runFor !== task.id);
    results.classList.toggle('ral-stale', Boolean(stale));
    for (const b of files.querySelectorAll('button')) b.disabled = Boolean(stale);
    $('[data-editor-run]').disabled = !task; $('[data-editor-save]').disabled = !task;
  }
  form.addEventListener('input', update); form.addEventListener('change', update);
  $('[data-new-seed]').addEventListener('click', () => { form.elements.seed.value = String(crypto.getRandomValues(new Uint32Array(1))[0]); form.elements.frictionMode.value = 'seeded'; update(); });
  $('[data-editor-reset]').addEventListener('click', () => set({ ...R }));
  $('[data-editor-save]').addEventListener('click', () => task && download(`whyhumanoid-robot-agent-lab-${task.id}.json`, 'application/json', JSON.stringify(task, null, 2)));
  $('[data-editor-load]').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const { text } = await readFile(f);
      let parsed; try { parsed = JSON.parse(text); } catch { throw new ContractError('invalid_json', 'The file is not valid JSON.'); }
      const t = checkTask(grip.adapter, parsed);
      set({ title: t.title, seed: t.seed, massKg: t.params.massKg, offsetMm: t.params.offsetMm, friction: t.hidden.friction, frictionMode: t.seed !== null && grip.sampleFriction(t.seed) === t.hidden.friction ? 'seeded' : 'fixed', forceMin: t.actionSpace.fields[0].min, forceMax: t.actionSpace.fields[0].max, attempts: t.budget.attempts, liftMm: t.acceptance.liftMm, contactN: t.acceptance.contactN, windowS: t.acceptance.windowS });
      status.textContent = `Loaded revision ${t.id} from ${f.name}.${t.id === task?.id ? '' : ' It did not rebuild to the same revision.'}`;
    } catch (error) { status.textContent = `Not loaded: ${error.message}`; status.className = 'ral-note ral-fail'; }
    e.target.value = '';
  });
  $('[data-editor-run]').addEventListener('click', async () => {
    const problem = engineProblem(); if (problem) { results.innerHTML = `<p class="ral-fail">Live physics unavailable: ${esc(problem)}</p>`; return; }
    if (!task) return;
    const t = task, my = ++runToken; files.replaceChildren(); results.innerHTML = '<p>Running both strategies…</p>';
    try {
      const eps = [];
      for (const s of [grip.fixedForce(10), grip.intervalSearch()]) eps.push(await runStrategy({ adapter: grip.adapter, task: t, strategy: s, engine }));
      if (my !== runToken) return;
      runFor = t.id;
      results.innerHTML = `<div class="ral-scroll"><table class="ral-table"><caption>Fresh results for revision ${esc(t.id)}. Friction ${t.hidden.friction}, revealed after both episodes.</caption><thead><tr><th scope="col">Strategy</th><th scope="col">Attempts</th><th scope="col">Outcome</th></tr></thead><tbody>${eps.map((ep) => `<tr><th scope="row">${esc(ep.actor.name)}</th><td>${ep.attempts.map((a) => `${a.action.forceN} N: ${mm(a.measurements.minLiftMm)} ${a.verdict.pass ? '✓' : '✗'}`).join('; ')}</td><td>${esc(outcomeText(ep.outcome))}</td></tr>`).join('')}</tbody></table></div>`;
      files.replaceChildren(...eps.map((ep) => button(`${ep.actor.name} episode JSON`, () => download(`whyhumanoid-robot-agent-lab-${ep.id}.json`, 'application/json', JSON.stringify(ep, null, 2)))));
      update();
    } catch (error) { if (my === runToken) results.innerHTML = `<p class="ral-fail">Not run: ${esc(error.message)}</p>`; }
  });
  set({ ...R });
}
function field([name, label, type, unit, a]) {
  const attrs = Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ');
  return `<label>${esc(label)}<input name="${name}" type="${type}" ${attrs}${type === 'number' ? ' inputmode="decimal"' : ''}>${unit ? `<span>${esc(unit)}</span>` : ''}</label>`;
}
const previewOf = (t) => ({
  revision: t.id, template: `${t.template} ${t.templateVersion}`, title: t.title,
  actorSees: { massKg: t.params.massKg, offsetMm: t.params.offsetMm, actionSpace: t.actionSpace.fields[0], attempts: t.budget.attempts, acceptance: t.acceptance.rule },
  hiddenUntilTheEnd: { friction: t.hidden.friction, seed: t.seed },
  trial: `${t.engine.durationS} s at ${Math.round(1 / t.engine.dtS)} Hz, fresh reset per attempt; ${t.engine.controller}`,
  engine: t.engine.build,
});

// ---------------------------------------------------------------- Evaluate a deployment
function mountEvaluate(host, { fixture, editorTask, sessionEpisode }) {
  host.innerHTML = `<div class="ral-row"><label>Evidence to attach<select data-brief-source>
<option value="codex">Codex's recorded decisions, reference case</option>
<option value="claude">Claude through the bridge, hidden case</option>
<option value="session" disabled>Your finished session (none yet)</option>
<option value="suite">The 30-case suite, both strategies</option>
<option value="editor">Your edited task, no evidence</option>
<option value="none">Reference task, no evidence</option>
<option value="g1">G1 delivery check: both inspectors on the moved zone</option>
<option value="dispatch">Pallet dispatch: both strategies on the reference</option></select></label>
<button type="button" data-brief-copy>Copy for Planner</button><button type="button" data-brief-txt>Download brief</button><button type="button" data-brief-json>Download structured results</button></div>
<p class="ral-note" data-brief-status role="status">The text stays in this browser until you copy or download it.</p>
<label class="ral-block">Brief, plain text<textarea data-brief-text readonly rows="16" spellcheck="false"></textarea></label>`;
  host.hidden = false;
  const $ = (s) => host.querySelector(s), sel = $('[data-brief-source]'), text = $('[data-brief-text]'), status = $('[data-brief-status]');
  let current = null, revision = 0;
  const actions = host.querySelectorAll('[data-brief-copy], [data-brief-txt], [data-brief-json]');
  const enable = (ready) => { for (const button of actions) button.disabled = !ready; };
  const assets = { suite: SUITE, claude: CLAUDE, g1: G1_DECISIONS, dispatch: DISPATCH_REF };
  const loaded = new Map();
  const getJson = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))));
  const build = async () => {
    const v = sel.value, request = ++revision;
    const active = () => revision === request && sel.value === v;
    current = null; text.value = ''; enable(false);
    status.textContent = 'Preparing the selected brief…';
    try {
      if (assets[v] && !loaded.has(v)) {
        const data = await getJson(assets[v]);
        if (!active()) return;
        loaded.set(v, data);
      }
      const data = loaded.get(v);
      if (v === 'editor' && !editorTask()) throw new Error('enter a valid task in Create first');
      const reference = makeTask(grip.adapter, grip.REFERENCE);
      const pick = {
        codex: () => [fixture?.episodes?.codex.task ?? reference, { kind: 'session', episode: fixture?.episodes?.codex }],
        claude: () => [data.task, { kind: 'session', episode: data }],
        session: () => [sessionEpisode().task, { kind: 'session', episode: sessionEpisode() }],
        suite: () => [reference, { kind: 'suite', suite: data }],
        editor: () => [editorTask(), { kind: 'none' }],
        none: () => [reference, { kind: 'none' }],
        g1: () => { const e = data.paired.shifted.episodes; return [e.pickupOnly.task, { kind: 'episodes', episodes: [e.pickupOnly, e.evidenceAware] }]; },
        dispatch: () => [data.task, { kind: 'episodes', episodes: [data.episodes.fixed, data.episodes.queue] }],
      }[v];
      const [t, ev] = pick();
      if (ev.kind === 'session' && !ev.episode) throw new Error('that episode is not available');
      current = { ...buildBrief(t, ev), source: v }; text.value = current.text; enable(true);
      status.textContent = 'The text stays in this browser until you copy or download it.';
    } catch (error) {
      if (!active()) return;
      status.textContent = `The brief could not be built: ${error.message}.`;
    }
  };
  const ready = () => current && current.source === sel.value;
  sel.addEventListener('change', build);
  $('[data-brief-copy]').addEventListener('click', async () => {
    if (!ready()) return;
    const copied = current;
    try {
      await navigator.clipboard.writeText(copied.text);
      if (copied !== current) return;
      status.textContent = 'Copied. Paste it into your Planner case requirements; nothing was sent from this page.'; }
    catch { if (copied !== current) return; text.focus(); text.select(); status.textContent = 'This browser did not allow copying. The text is selected: press Ctrl+C or ⌘C.'; }
  });
  $('[data-brief-txt]').addEventListener('click', () => ready() && download('whyhumanoid-robot-agent-lab-supplier-brief.txt', 'text/plain;charset=utf-8', current.text));
  $('[data-brief-json]').addEventListener('click', () => ready() && download('whyhumanoid-robot-agent-lab-supplier-brief.json', 'application/json', JSON.stringify(current.structured, null, 2)));
  build();
  return {
    sessionReady() { const o = sel.querySelector('option[value="session"]'); o.disabled = false; o.textContent = 'Your finished session'; if (sel.value === 'session') build(); },
    refreshEditor() { if (sel.value === 'editor') build(); },
  };
}

export function mountStudio({ fixture, engine, engineProblem, root }) {
  let editorTask = null, session = null;
  const ev = document.querySelector('[data-ral-evaluate-live]');
  const cmp = document.querySelector('[data-ral-compare-live]');
  const cre = document.querySelector('[data-ral-create-live]');
  let evaluate = null;
  if (cmp) mountCompare(cmp, { engine, engineProblem });
  if (cre) { mountCreate(cre, { engine, engineProblem, onTask: (t) => { editorTask = t; evaluate?.refreshEditor(); } }); cre.parentElement.querySelector('.ral-js-only')?.remove(); }
  if (ev) evaluate = mountEvaluate(ev, { fixture, editorTask: () => editorTask, sessionEpisode: () => session });
  root.addEventListener('ral:session', (e) => { session = e.detail; evaluate?.sessionReady(); });
}
