// Challenge 3, "Which change gets more pallets to dispatch?" (palletizing flow, illustrative process model). Reads the
// lab's own record through its controller at the 120 s horizon after each recalculation; playback position and
// speed never change a result. The lab's code, presets, controls and timings are untouched.
import { byLab } from './content.js?v=1.0.0';
import { mountChallenge, esc, csv } from './flow.js?v=1.0.0';
import { summarize, classify } from './dispatch-rules.js?v=1.0.0';

const challenge = byLab('palletizing-flow');
const page = document.querySelector('.simulator-palletizing-flow');
const lab = page?.querySelector('[data-palletizing-lab]');
const section = document.getElementById('challenge');
const $ = (id) => page?.querySelector('#' + id);
const controller = () => lab?.simulatorController;
const liveSettings = () => ({ secondsPerBox: Number($('stack')?.value), amrCycleSeconds: Number($('move')?.value) });

const state = { runs: {}, solution: null, attempts: 0, latest: null, note: null };
let api = null, el = null, ctx = null;
const comparisonDone = () => challenge.conditions.every(([id]) => state.runs[id]);
const rowOf = (label, s) => `<tr><th scope="row">${esc(label)}</th><td>${s.secondsPerBox} s</td><td>${s.amrCycleS} s</td><td>${s.full}</td><td class="key">${s.delivered}</td><td>${s.blockedS} s</td></tr>`;

function table() {
  const rows = [...challenge.conditions.map(([id, label]) => state.runs[id] && rowOf(label, state.runs[id])), state.solution && rowOf('Your AMR cycle', state.solution)].filter(Boolean);
  if (!rows.length) return '<p class="chl-note">No option run in this challenge yet.</p>';
  return `<table class="chl-table chl-compact"><caption>Each option against the same baseline, read at ${challenge.horizonS} s. Illustrative model, invented timings.</caption><thead><tr><th scope="col">Option</th><th scope="col">Stacking per box</th><th scope="col">AMR cycle</th><th scope="col">Full pallets</th><th scope="col">At dispatch</th><th scope="col">Blocked</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

function render() {
  if (!el) return;
  el.querySelector('[data-chl-table]').innerHTML = table();
  const fb = el.querySelector('[data-chl-task-feedback]');
  fb.innerHTML = state.note ? `<p><strong>${esc(state.note.title)}</strong> ${esc(state.note.text)}</p>${state.solution && state.note.kind !== 'solved' ? '<p>Your earlier valid solution is kept.</p>' : ''}` : '';
  fb.dataset.result = state.note?.kind ?? '';
  el.querySelector('[data-chl-hint]').hidden = !(state.attempts > 0 && !state.solution);
  el.querySelector('[data-chl-reference]').hidden = !comparisonDone();
  const blockedButtons = el.querySelectorAll('[data-chl-blocked-at]');
  for (const b of blockedButtons) { const s = state.runs[b.dataset.chlBlockedAt]; b.hidden = !(s && s.firstBlockedS != null); if (s?.firstBlockedS != null) b.textContent = `Show ${b.dataset.label}: first blocked second (${s.firstBlockedS} s)`; }
  const move = $('move'), proxy = el.querySelector('[data-chl-amr]');
  if (move && proxy && document.activeElement !== proxy) proxy.value = move.value;
  if (proxy) el.querySelector('[data-chl-amr-value]').textContent = `${proxy.value} s`;
  const keep = el.querySelector('[data-chl-stack-note]');
  keep.hidden = Number($('stack')?.value) === challenge.fixed.secondsPerBox;
}

/** Runs after the lab has recalculated (its own handlers first); reads the record, never the visible text. */
function onRecalculated(trigger) {
  if (!api?.state.prediction || !el) return;
  const ctl = controller();
  if (!ctl?.getRecord) { ctx.fail('The palletizing lab is not running in this browser, so no option can be checked.'); return; }
  const s = summarize(ctl.getRecord(), liveSettings());
  if (!s.ok) {
    state.note = s.stale ? { kind: 'stale', title: 'Waiting.', text: s.message } : { kind: 'invalid', title: 'Cannot use this scenario.', text: s.message };
    if (!s.stale) ctx.fail(s.message);
    render(); ctx.update(); return;
  }
  ctx.clearError();
  state.latest = s;
  const c = classify(s, challenge, { trigger, comparisonDone: comparisonDone() });
  if (c.kind === 'condition') {
    state.runs[c.id] = s;
    state.note = { kind: 'condition', title: `${c.label} recorded.`, text: `${s.full} full pallets, ${s.delivered} at dispatch, ${s.blockedS} s blocked.` };
  } else if (c.kind === 'solved') {
    state.solution = s;
    state.note = { kind: 'solved', title: 'Target met.', text: `With a ${s.amrCycleS} s AMR cycle, ${s.delivered} pallets reached dispatch and no full pallet waited.` };
  } else if (c.kind === 'attempt') {
    state.attempts += 1;
    state.note = { kind: 'attempt', title: 'Not yet.', text: `AMR cycle ${s.amrCycleS} s: ${c.message}` };
  } else if (c.kind === 'other') {
    return;
  } else {
    state.note = { kind: c.kind, title: c.kind === 'changed' ? 'Task not answered.' : 'Not counted yet.', text: c.kind === 'changed' ? `${c.message} Use "Back to Baseline".` : c.message };
  }
  ctx.say(`${state.note.title} ${state.note.text}`);
  render(); ctx.update();
}
// The lab's listeners run before ours on the same events only if they were added first; a task keeps the order safe.
const after = (trigger) => () => setTimeout(() => onRecalculated(trigger), 0);

const adapter = {
  exploreTab: 'task',
  values: () => ({}),
  progress: () => ({ comparison: comparisonDone(), task: state.solution != null }),
  renderTest(node, context) {
    el = node; ctx = context;
    const move = $('move');
    node.innerHTML = `<h4>1 · Compare three options</h4><p>${esc(challenge.comparisonPrompt)} Each button sets the lab from the baseline, so the changes never add up.</p>
<div class="chl-toggle" role="group" aria-label="Run an option">${challenge.conditions.map(([id, label]) => `<button type="button" data-chl-run="${id}">Run ${esc(label)}</button>`).join('')}</div>
<div data-chl-table></div>
<p class="chl-actions">${challenge.conditions.map(([id, label]) => `<button type="button" data-chl-blocked-at="${id}" data-label="${esc(label)}" hidden></button>`).join('')}</p>
<h4>2 · Choose an AMR cycle</h4><p>${esc(challenge.taskPrompt)}</p>
<div class="chl-friction"><label for="chl-dispatch-amr">AMR cycle</label> <input id="chl-dispatch-amr" type="range" min="${move?.min ?? 10}" max="${move?.max ?? 80}" step="1" value="${move?.value ?? 42}" data-chl-amr> <output for="chl-dispatch-amr" data-chl-amr-value></output>
<button type="button" data-chl-back>Back to Baseline</button></div>
<p class="chl-note" data-chl-stack-note hidden>Stacking is not at ${challenge.fixed.secondsPerBox} s per box. Use "Back to Baseline" first.</p>
<div class="chl-feedback" data-chl-task-feedback aria-live="polite"></div><p class="chl-hint" data-chl-hint hidden>Hint: ${esc(challenge.hint)}</p>
<details class="chl-def" data-chl-reference hidden><summary>Build-time reference for the three options</summary></details>`;
    if (ctx.evidence) node.querySelector('[data-chl-reference]').append(ctx.evidence);
    const preset = (id) => page.querySelector(`[data-preset="${id}"]`);
    for (const b of node.querySelectorAll('[data-chl-run]')) b.addEventListener('click', () => {
      if (!preset(b.dataset.chlRun) || !controller()?.getRecord) { ctx.fail('The palletizing lab controls are not available in this browser.'); return; }
      preset(b.dataset.chlRun).click();
    });
    node.querySelector('[data-chl-back]').addEventListener('click', () => preset('baseline')?.click());
    // Stepping to a blocked interval uses the lab's own transport; it changes the view, never the result.
    for (const b of node.querySelectorAll('[data-chl-blocked-at]')) b.addEventListener('click', () => {
      const s = state.runs[b.dataset.chlBlockedAt]; const ctl = controller();
      if (!s || s.firstBlockedS == null || !ctl) return;
      preset(b.dataset.chlBlockedAt)?.click();
      setTimeout(() => {
        ctl.reset(); for (let i = 0; i < s.firstBlockedS; i++) ctl.step();
        ctx.say(`${b.dataset.label} at ${s.firstBlockedS} s: a full pallet is waiting for the AMR, so the robot cannot start the next pallet.`);
      }, 0);
    });
    const proxy = node.querySelector('[data-chl-amr]');
    proxy.addEventListener('input', () => { const real = $('move'); if (!real) return; real.value = proxy.value; real.dispatchEvent(new Event('input')); render(); });
    for (const p of page.querySelectorAll('[data-preset]')) p.addEventListener('click', after('preset'));
    for (const id of ['stack', 'move']) $(id)?.addEventListener('input', after('choice'));
    $('compare')?.addEventListener('click', after('choice'));
    render();
  },
  reveal(prediction) {
    const b = state.runs.baseline, st = state.runs.stack, mv = state.runs.move;
    const best = mv.delivered > st.delivered ? 'move' : st.delivered > mv.delivered ? 'stack' : 'same';
    const verdict = prediction?.id === 'unsure' ? 'You were not sure, which is a fair starting point.' : prediction?.id === best ? 'Your prediction matched.' : 'Your prediction did not match, and that is fine: it is the point of the exercise.';
    return `<p>You predicted <strong>${esc(prediction?.label ?? 'nothing')}</strong>. At ${challenge.horizonS} s, Baseline sent <strong>${b.delivered}</strong> pallets to dispatch, Stack faster <strong>${st.delivered}</strong> and Move pallets faster <strong>${mv.delivered}</strong>. ${verdict}</p>
<p>Stacking faster filled ${st.full} pallets instead of ${b.full}, yet dispatch stayed at ${st.delivered}, and blocked time rose from ${b.blockedS} s to ${st.blockedS} s.</p>`;
  },
  interpretation() {
    const b = state.runs.baseline, st = state.runs.stack;
    return [
      ['robot-slower', 'The robot stacked more slowly than its setting', `No. The model stacks exactly at its setting: ${st.secondsPerBox} s per box filled ${st.full} pallets instead of ${b.full}. The robot was not the limit.`],
      ['more-full', 'More full pallets should mean more deliveries, so it is noise', `It is not noise: this model has no randomness. ${st.full} pallets were filled but only ${st.delivered} arrived at dispatch. A full pallet is not a delivery.`],
      ['waits-for-amr', 'Full pallets waited at the only loading position for the AMR', `The AMR round trip set the pace. Each full pallet waited for it, so faster stacking only added waiting: blocked time rose from ${b.blockedS} s to ${st.blockedS} s (+${st.blockedS - b.blockedS} s) while dispatch stayed at ${st.delivered}.`],
      ['horizon', 'Two minutes is too short to see any change', `The same two minutes showed a change when the AMR cycle was shortened: ${state.runs.move.delivered} pallets instead of ${b.delivered}.`],
    ];
  },
  summary() {
    const b = state.runs.baseline, st = state.runs.stack, mv = state.runs.move, so = state.solution;
    return [
      `Baseline (${b.secondsPerBox} s per box, ${b.amrCycleS} s AMR cycle): ${b.full} full, ${b.delivered} at dispatch, ${b.blockedS} s blocked.`,
      `Stack faster (${st.secondsPerBox} s per box): ${st.full} full, ${st.delivered} at dispatch, ${st.blockedS} s blocked.`,
      `Move pallets faster (${mv.amrCycleS} s AMR cycle): ${mv.full} full, ${mv.delivered} at dispatch, ${mv.blockedS} s blocked.`,
      `Your AMR cycle, ${so.amrCycleS} s with stacking at ${so.secondsPerBox} s per box: ${so.delivered} at dispatch, ${so.blockedS} s blocked.`,
      'On site, count arrivals at dispatch and time how long full pallets wait, before buying a faster robot.',
    ];
  },
  brief() {
    const sets = [...challenge.conditions.map(([id, label]) => [label, state.runs[id]]), ['Your AMR cycle', state.solution]];
    return {
      mode: 'Illustrative process model with invented timings, calculated in this browser. One loading position, one AMR, four boxes per pallet, read at 120 s; the playback speed does not change the result.',
      engine: 'whyhumanoid palletizing flow model (whyhumanoid-palletizing-flow-v1), 1 s steps',
      rule: [challenge.rule, `Target (editable assumption, not a recommendation): at least ${challenge.target.pallets} pallets at dispatch in ${challenge.horizonS} s with ${challenge.target.blockedS} s blocked, stacking kept at ${challenge.fixed.secondsPerBox} s per box.`],
      compared: sets.map(([label, s]) => `${label}: stacking ${s.secondsPerBox} s per box, AMR cycle ${s.amrCycleS} s, ${s.boxesPerPallet} boxes per pallet, ${s.horizonS} s horizon`),
      results: [...sets.map(([label, s]) => `${label}: ${s.full} full pallets, ${s.delivered} pallets at dispatch out of ${s.full} filled, ${s.blockedS} s blocked out of ${s.horizonS} s${s.firstBlockedS != null ? ` (first blocked at ${s.firstBlockedS} s)` : ''}`), 'At dispatch counts pallets that arrived within the horizon. Blocked is the time a full pallet waited at the loading position.'],
      predictionResult: `Measured: Stack faster sent ${state.runs.stack.delivered} pallets to dispatch, Move pallets faster ${state.runs.move.delivered}.`,
      limits: challenge.limits,
      nextTest: [...challenge.nextTest, 'Use the field sheet in the downloads: one row per pallet.'],
    };
  },
  downloads: () => [
    { id: 'csv', label: 'Download the scenarios (CSV)', filename: 'whyhumanoid-challenge-dispatch-scenarios.csv', type: 'text/csv;charset=utf-8',
      content: () => csv(['scenario', 'seconds_per_box', 'amr_cycle_s', 'boxes_per_pallet', 'horizon_s', 'full_pallets', 'pallets_at_dispatch', 'blocked_s', 'first_blocked_s'],
        [...challenge.conditions.map(([id]) => [id, state.runs[id]]), ['your_amr_cycle', state.solution]].map(([id, s]) => [id, s.secondsPerBox, s.amrCycleS, s.boxesPerPallet, s.horizonS, s.full, s.delivered, s.blockedS, s.firstBlockedS ?? ''])) },
    { id: 'field', label: 'Download the field sheet (CSV)', filename: 'whyhumanoid-challenge-dispatch-field-sheet.csv', type: 'text/csv;charset=utf-8',
      content: () => csv(['pallet_no', 'first_box_time', 'pallet_full_time', 'amr_pickup_time', 'dispatch_arrival_time', 'full_pallet_wait_s', 'amr_round_trip_s', 'shift', 'notes'], Array.from({ length: 12 }, (_, i) => [i + 1, '', '', '', '', '', '', '', ''])) },
  ],
  reset() { state.runs = {}; state.solution = null; state.attempts = 0; state.latest = null; state.note = null; render(); },
};

if (section && lab && challenge) {
  api = mountChallenge({ challenge, adapter });
  section.challengeState = () => ({ runs: state.runs, solution: state.solution, attempts: state.attempts, note: state.note, flow: { stage: api.state.stage, prediction: api.state.prediction, correct: api.state.correct, completed: api.memory.completed } });
}
