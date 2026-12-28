// Challenge 2, "Can the gripper move without the box?" (Rapier 3D, live physics in this browser). Reads the lab's
// own calculated record through its controller after each recalculation; it never runs or changes physics, and the
// hold verdict is the engine record's own `held` flag. Shared lab behaviour (Pinocchio, PythonRobotics) is untouched.
import { byLab } from './content.js?v=1.0.0';
import { mountChallenge, esc, num, csv } from './flow.js?v=1.0.0';
import { summarize, classify, liftText } from './gripper-rules.js?v=1.0.0';

const challenge = byLab('rapier');
const lab = document.querySelector('[data-browser-lab="rapier"]');
const section = document.getElementById('challenge');
const controller = () => lab?.simulatorController;
const field = (name) => lab?.querySelector(`.bl-input input[name="${name}"]`);
const liveParams = () => Object.fromEntries(['mass', 'friction', 'force', 'offset'].map((k) => [k, Number(field(k)?.value)]));
const raw = (v, d = 3) => (Number.isFinite(v) ? v.toFixed(d).replace(/^-/, '−') : 'n/a'); // signed, for exports

const state = { trials: {}, solution: null, attempts: 0, latest: null, note: null };
let api = null;
const rise = (s) => (s.fingerRiseLeftMm + s.fingerRiseRightMm) / 2;
const contactOk = (s) => s.windowMinContactN > 0.01;

function trialRow(label, s) {
  return `<tr><th scope="row">${esc(label)}</th><td>${num(s.params.friction, 2)}</td><td>${num(rise(s), 1)} mm</td><td>${esc(liftText(s.cubeLiftMm))}</td><td>${contactOk(s) ? 'Yes' : 'No'} (lowest ${num(s.windowMinContactN, 2)} N)</td><td>${s.held ? 'Held' : 'Not held'}</td></tr>`;
}
function table() {
  const rows = [...challenge.conditions.map(([id, label]) => state.trials[id] && trialRow(label, state.trials[id])), state.solution && trialRow('Your solution', state.solution)].filter(Boolean);
  if (!rows.length) return '<p class="chl-note">No trial calculated in this challenge yet.</p>';
  return `<table class="chl-table chl-compact"><caption>Same load ${challenge.fixed.mass} kg, ${challenge.fixed.force} N per finger, offset ${challenge.fixed.offset} mm. Calculated in this browser.</caption><thead><tr><th scope="col">Trial</th><th scope="col">Friction</th><th scope="col">Finger rise</th><th scope="col">Cube lift at end</th><th scope="col">Both contacts &gt; 0.01 N, last 0.5 s</th><th scope="col">Result</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

let el = null, ctx = null;
function render() {
  if (!el) return;
  el.querySelector('[data-chl-table]').innerHTML = table();
  const latest = state.latest;
  el.querySelector('[data-chl-latest]').innerHTML = latest ? `<p><strong>Last trial</strong> · friction ${num(latest.params.friction, 2)}, mass ${num(latest.params.mass, 2)} kg, force ${num(latest.params.force, 0)} N, offset ${num(latest.params.offset, 0)} mm · fingers rose ${num(latest.fingerRiseLeftMm, 1)} and ${num(latest.fingerRiseRightMm, 1)} mm · cube ${esc(liftText(latest.cubeLiftMm))} · ${latest.held ? 'held' : 'not held'}</p>` : '';
  const fb = el.querySelector('[data-chl-task-feedback]');
  fb.innerHTML = state.note ? `<p><strong>${esc(state.note.title)}</strong> ${esc(state.note.text)}</p>${state.solution && state.note.kind !== 'solved' ? '<p>Your earlier valid solution is kept.</p>' : ''}` : '';
  fb.dataset.result = state.note?.kind ?? '';
  el.querySelector('[data-chl-hint]').hidden = !(state.attempts > 0 && !state.solution);
  el.querySelector('[data-chl-reference]').hidden = !(state.trials.firm && state.trials.slippery);
  el.querySelector('[data-chl-back]').classList.toggle('chl-primary', state.note?.kind === 'changed');
  const f = field('friction'), proxy = el.querySelector('[data-chl-friction]');
  if (f && proxy && document.activeElement !== proxy) proxy.value = f.value;
  if (proxy) el.querySelector('[data-chl-friction-value]').textContent = num(Number(proxy.value), 2);
}

/** Called after every recalculation of the lab (its result line changes); reads the record, never the text. */
function onResult() {
  if (!api?.state.prediction || !el) return;
  const ctl = controller();
  if (!ctl || !ctl.getRecord) { ctx.fail('The Rapier lab is not running in this browser, so no trial can be checked.'); return; }
  const s = summarize(ctl.getRecord(), liveParams());
  if (!s.ok) {
    state.latest = null;
    state.note = s.stale ? { kind: 'stale', title: 'Waiting.', text: s.message } : { kind: 'invalid', title: 'Cannot use this trial.', text: s.message };
    if (!s.stale) ctx.fail(s.message);
    render(); ctx.update(); return;
  }
  ctx.clearError();
  state.latest = s;
  const c = classify(s, challenge, { slipperyDone: Boolean(state.trials.slippery) });
  if (c.kind === 'condition') {
    state.trials[c.id] = s;
    state.note = { kind: 'condition', title: `${c.label} recorded.`, text: `Fingers rose ${num(rise(s), 1)} mm; cube ${liftText(s.cubeLiftMm)}; ${s.held ? 'held' : 'not held'}.` };
  } else if (c.kind === 'solved') {
    state.solution = s;
    state.note = { kind: 'solved', title: 'Hold restored.', text: `At friction ${num(s.params.friction, 2)} the cube ended ${liftText(s.cubeLiftMm)} up with both contacts above 0.01 N for the last 0.5 s, and the engine reports a hold.` };
  } else if (c.kind === 'attempt') {
    state.attempts += 1;
    state.note = { kind: 'attempt', title: 'Not held yet.', text: `At friction ${num(s.params.friction, 2)} the fingers rose ${num(rise(s), 1)} mm but the cube ${liftText(s.cubeLiftMm)}. Try again with a different friction, at most ${challenge.frictionMax}.` };
  } else {
    state.note = { kind: c.kind, title: c.kind === 'changed' ? 'Task not answered.' : 'Does not count.', text: c.kind === 'changed' ? `${c.message} Use "Back to the slippery settings".` : c.message };
  }
  ctx.say(`${state.note.title} ${state.note.text}`);
  render(); ctx.update();
}

const interpretationOptions = () => {
  const firm = state.trials.firm, slip = state.trials.slippery, sol = state.solution;
  return [
    ['finger', 'The fingers rose about 180 mm', `Not on its own. In the slippery trial the fingers rose ${num(rise(slip), 1)} mm and the cube ${liftText(slip.cubeLiftMm)}: finger travel shows that the gripper moved, not the part.`],
    ['peak', 'The highest point the cube reached at any moment', 'A part can rise and slide back out of the grip. The hold is judged at the end of the lift, over the last 0.5 s, not at a peak.'],
    ['lift-contact', 'Cube lift at the end, with contact force on both fingers over the last 0.5 s', `Cube lift shows the part itself travelled, and sustained contact on both fingers shows it travelled in the grip. With firm grip the cube ended ${liftText(firm.cubeLiftMm)} up; in your solution, ${liftText(sol.cubeLiftMm)} with the lowest contact ${num(sol.windowMinContactN, 2)} N. Finger rise was about the same in every trial.`],
    ['force', `The squeeze force of ${challenge.fixed.force} N per finger`, `The force was the same ${challenge.fixed.force} N in every trial, including the one that dropped the cube. A setting is an input, not evidence that the part moved.`],
  ];
};

const adapter = {
  exploreTab: 'task',
  values: () => ({}),
  progress: () => ({ comparison: Boolean(state.trials.firm && state.trials.slippery), task: state.solution != null }),
  renderTest(node, context) {
    el = node; ctx = context;
    const f = field('friction');
    node.innerHTML = `<h4>1 · Compare two conditions</h4>
<p>Only friction changes, from ${challenge.conditions[0][2]} to ${challenge.conditions[1][2]}. Each button sets the lab and calculates a fresh trial.</p>
<div class="chl-toggle" role="group" aria-label="Run a condition">${challenge.conditions.map(([id, label]) => `<button type="button" data-chl-run="${id}">Run ${esc(label)}</button>`).join('')}</div>
<div data-chl-table></div>
<h4>2 · Restore the hold</h4><p>${esc(challenge.taskPrompt)} Start from the Slippery trial.</p>
<div class="chl-friction"><label for="chl-gripper-friction">Friction</label> <input id="chl-gripper-friction" type="range" min="${f?.min ?? 0}" max="${f?.max ?? 1}" step="${f?.step ?? 0.01}" value="${f?.value ?? 0.65}" data-chl-friction> <output for="chl-gripper-friction" data-chl-friction-value></output>
<button type="button" data-chl-back>Back to the slippery settings</button></div>
<p class="chl-note">Release the slider (or press an arrow key) to calculate a trial. Mass, force and offset stay as the task sets them; changing them in the Task tab leaves the task unsolved.</p>
<div data-chl-latest></div><div class="chl-feedback" data-chl-task-feedback aria-live="polite"></div><p class="chl-hint" data-chl-hint hidden>Hint: ${esc(challenge.hint)}</p>
<details class="chl-def" data-chl-reference hidden><summary>Build-time reference for the two conditions</summary></details>`;
    // The page's no-JavaScript reference table is kept out of view until both conditions have been run here, so it
    // never answers the prediction; it is never counted as a trial.
    if (ctx.evidence) node.querySelector('[data-chl-reference]').append(ctx.evidence);
    const preset = (i) => lab.querySelector(`[data-preset="${i}"]`);
    for (const b of node.querySelectorAll('[data-chl-run]')) b.addEventListener('click', () => {
      const i = challenge.conditions.findIndex(([id]) => id === b.dataset.chlRun);
      const btn = preset(i);
      if (!btn || !controller()?.getRecord) { ctx.fail('Rapier could not start in this browser (WebAssembly is needed), so no trial can be calculated or checked.'); return; }
      btn.click();
    });
    node.querySelector('[data-chl-back]').addEventListener('click', () => preset(1)?.click());
    const proxy = node.querySelector('[data-chl-friction]');
    proxy.addEventListener('input', () => { const real = field('friction'); if (!real) return; real.value = proxy.value; real.dispatchEvent(new Event('input')); node.querySelector('[data-chl-friction-value]').textContent = num(Number(proxy.value), 2); });
    proxy.addEventListener('change', () => { const real = field('friction'); if (!real) return; real.value = proxy.value; real.dispatchEvent(new Event('change')); });
    field('friction')?.addEventListener('input', () => { if (document.activeElement !== proxy) render(); });
    const result = lab.querySelector('[data-result]');
    if (result) new MutationObserver(onResult).observe(result, { childList: true, characterData: true, subtree: true });
    // An engine that failed to start is reported, with the route back to the lab.
    const status = lab.querySelector('[data-status]');
    // The engine module may also fail before the lab can report it, so readiness is watched for a bounded time.
    const engineDown = 'Rapier could not start in this browser (WebAssembly is needed), so no trial can be calculated or checked.';
    const checkEngine = () => { if (/Cannot run this experiment/.test(status?.textContent ?? '')) ctx.fail(engineDown); };
    if (status) new MutationObserver(checkEngine).observe(status, { childList: true, characterData: true, subtree: true });
    const started = Date.now();
    const watch = setInterval(() => {
      if (controller()?.getRecord) { clearInterval(watch); return; }
      if (Date.now() - started > 20000 || controller()?.ready === false) { clearInterval(watch); ctx.fail(engineDown); }
    }, 500);
    checkEngine(); render();
  },
  reveal(prediction) {
    const slip = state.trials.slippery, firm = state.trials.firm;
    const lift = slip.cubeLiftMm, bucket = Math.abs(lift) < 45 ? 'about-0' : lift < 135 ? 'about-90' : 'about-180';
    const verdict = prediction?.id === 'unsure' ? 'You were not sure, which is a fair starting point.' : prediction?.id === bucket ? 'Your prediction matched.' : 'Your prediction did not match, and that is fine: it is the point of the exercise.';
    return `<p>You predicted <strong>${esc(prediction?.label ?? 'nothing')}</strong>. Measured on the slippery surface: the fingers rose <strong>${num(rise(slip), 1)} mm</strong> and the cube <strong>${esc(liftText(lift))}</strong>. With firm grip the fingers rose ${num(rise(firm), 1)} mm and the cube ${esc(liftText(firm.cubeLiftMm))}. ${verdict}</p>
<p>The gripper did its motion both times. Only the trial with enough friction moved the part, and the result line alone would not tell you why.</p>`;
  },
  interpretation: interpretationOptions,
  summary() {
    const firm = state.trials.firm, slip = state.trials.slippery, sol = state.solution;
    return [
      `Firm grip (friction ${num(firm.params.friction, 2)}): fingers ${num(rise(firm), 1)} mm, cube ${esc(liftText(firm.cubeLiftMm))}, ${firm.held ? 'held' : 'not held'}.`,
      `Slippery (friction ${num(slip.params.friction, 2)}): fingers ${num(rise(slip), 1)} mm, cube ${esc(liftText(slip.cubeLiftMm))}, ${slip.held ? 'held' : 'not held'}.`,
      `Your solution: friction ${num(sol.params.friction, 2)}, cube ${esc(liftText(sol.cubeLiftMm))}, lowest contact ${num(sol.windowMinContactN, 2)} N over the last 0.5 s, held.`,
      'On site, measure part travel and slips out of all attempts, not finger travel.',
    ];
  },
  brief() {
    const firm = state.trials.firm, slip = state.trials.slippery, sol = state.solution;
    const line = (label, s) => `${label}: mass ${s.params.mass} kg, friction ${s.params.friction}, force ${s.params.force} N per finger, offset ${s.params.offset} mm`;
    const res = (label, s) => `${label}: finger rise ${raw(s.fingerRiseLeftMm)} mm (left) and ${raw(s.fingerRiseRightMm)} mm (right); cube lift at end ${raw(s.cubeLiftMm)} mm (signed); peak ${raw(s.peakLiftMm)} mm; lowest cube lift over the last ${s.windowS} s ${raw(s.windowMinLiftMm)} mm; lowest finger contact over the last ${s.windowS} s ${raw(s.windowMinContactN)} N; ${s.held ? 'held' : 'not held'}`;
    return {
      mode: 'Live physics calculated in this browser for this brief. No recorded data was used.',
      engine: `${firm.engine} (WebAssembly), time step ${num(firm.dtS * 1000, 3)} ms, ${num(firm.durationS, 1)} s per trial; hold verdict read from the engine record`,
      rule: challenge.rule,
      compared: [line('Firm grip', firm), line('Slippery', slip), line('Your solution', sol)],
      results: [res('Firm grip', firm), res('Slippery', slip), res('Your solution', sol), 'Finger rise is the final minus the initial height of each finger. Cube lift is the cube height at the end above its starting height.'],
      predictionResult: `Measured: on the slippery surface the cube ended at ${raw(slip.cubeLiftMm)} mm while the fingers rose about ${raw(rise(slip), 1)} mm.`,
      limits: challenge.limits,
      nextTest: [...challenge.nextTest, 'Ask for part travel and sustained contact, not gripper travel, as the pass condition.'],
    };
  },
  downloads: () => [{ id: 'csv', label: 'Download the three trials (CSV)', filename: 'whyhumanoid-challenge-gripper-trials.csv', type: 'text/csv;charset=utf-8',
    content: () => csv(['trial', 'mass_kg', 'friction', 'force_n_per_finger', 'offset_mm', 'finger_rise_left_mm', 'finger_rise_right_mm', 'cube_lift_end_mm', 'peak_lift_mm', 'min_contact_last_0_5s_n', 'held'],
      [['firm_grip', state.trials.firm], ['slippery', state.trials.slippery], ['your_solution', state.solution]].map(([id, s]) => [id, s.params.mass, s.params.friction, s.params.force, s.params.offset, s.fingerRiseLeftMm, s.fingerRiseRightMm, s.cubeLiftMm, s.peakLiftMm, s.windowMinContactN, s.held ? 'held' : 'not_held'])) }],
  reset() { state.trials = {}; state.solution = null; state.attempts = 0; state.latest = null; state.note = null; render(); },
};

if (section && lab && challenge) {
  api = mountChallenge({ challenge, adapter });
  // Exposed for automated checks only: the same state the page shows.
  section.challengeState = () => ({ trials: state.trials, solution: state.solution, attempts: state.attempts, note: state.note, flow: { stage: api.state.stage, prediction: api.state.prediction, correct: api.state.correct, completed: api.memory.completed } });
}
