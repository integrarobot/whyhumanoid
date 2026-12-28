// Challenge 1, "What counts as a delivery?" (Unitree G1, recorded MuJoCo simulations). Reads the build-time validated
// projection of the seeded acceptance batch and the lab's two comparison slots through their read-only interface.
// It never runs physics and never changes scoring.
import { byLab, challengeUrl } from './content.js?v=1.0.0';
import { mountChallenge, esc, num, csv } from './flow.js?v=1.0.0';

const challenge = byLab('humanoid-skills');
const lab = document.querySelector('[data-skills-lab]');
const section = document.getElementById('challenge');
const dataNode = section?.querySelector('[data-chl-data]');

function readProjection() {
  const d = JSON.parse(dataNode?.textContent ?? 'null');
  if (!d || d.schema !== 'whyhumanoid.challenge.delivery-batch' || d.version !== 1 || !Array.isArray(d.rows)) throw new Error('the recorded batch is missing from this page');
  const rows = d.rows;
  const ids = new Set(rows.map((r) => r.id));
  if (ids.size !== rows.length || rows.length !== d.counts.attempts) throw new Error('the recorded batch has repeated or missing attempts');
  for (const r of rows) {
    if (![r.x, r.y, r.mass, r.friction, r.tilt].every(Number.isFinite) || typeof r.pickup !== 'boolean' || typeof r.delivered !== 'boolean') throw new Error(`attempt ${r.id} is incomplete`);
    if (r.delivered && !r.pickup) throw new Error(`attempt ${r.id} delivers without a pickup`);
  }
  const pickups = rows.filter((r) => r.pickup).length, delivered = rows.filter((r) => r.delivered).length;
  if (pickups !== d.counts.pickups || delivered !== d.counts.delivered) throw new Error('the batch counts disagree with its rows');
  return { ...d, measured: { attempts: rows.length, pickups, delivered, missed: rows.length - pickups, pickupOnly: pickups - delivered } };
}

let data = null, dataError = null;
try { data = readProjection(); } catch (error) { dataError = error.message; }
const m = data?.measured;

const state = { mode: 'pickup', seen: new Set(), pair: null, attempts: 0, lastCheck: null, chosen: { a: false, b: false }, threshold: 90 };
const controller = () => lab?.simulatorController;
const sameTarget = (t) => t && data && Object.keys(data.scoring.target).every((k) => Math.abs(Number(t[k]) - data.scoring.target[k]) < 1e-9);
const close = (a, b) => Math.abs(a - b) < 1e-9;
const raw = (v) => String(v).replace(/^-/, '−'); // full recorded precision, typographic minus
const x = (s) => `X ${num(s.inputs.offsetXcm, s.inputs.offsetXcm % 1 ? 1 : 0)} cm`;

function snapshot(s) {
  const o = s.outcome;
  const failed = Object.entries(o.delivery?.criteria ?? {}).filter(([, c]) => !c.passed).map(([, c]) => c.label);
  const window = Object.values(o.delivery?.criteria ?? {})[0]?.windowStartS ?? null;
  return { key: s.key, id: s.id, kind: s.kind, label: s.label, inputs: s.inputs, pickup: o.pickup.passed, delivered: o.delivery.passed === true, evaluated: o.delivery.evaluated === true,
    releaseS: o.transport?.releaseAtS ?? null, releaseTiltDeg: o.transport?.tiltAtReleaseDeg ?? null, finalTiltDeg: o.final?.tiltDeg ?? null, failed, windowStartS: window, durationS: o.durationS ?? null };
}

/** The pair rule, from numeric records only. 'fail' is a valid experiment that does not meet the goal. */
function checkPair() {
  const ctl = controller();
  if (!ctl?.getSlot) return { state: 'busy', message: 'The recorded runs are still loading.' };
  const a = ctl.getSlot('a'), b = ctl.getSlot('b');
  if (!a || !b) return { state: 'missing', message: 'Choose a run for A and for B.' };
  for (const s of [a, b]) {
    const K = s.key.toUpperCase();
    if (!s.outcome) return { state: 'busy', message: `Run ${K} is still computing. Wait for it to finish, or cancel it in the Fresh run tab.` };
    if (s.outcome.status !== 'complete' || s.outcome.scored !== true) return { state: 'invalid', message: `Run ${K} did not finish (${s.outcome.status}), so it has no score. That is a calculation problem, not a failed delivery. Choose another run.` };
    if (!sameTarget(s.target)) return { state: 'invalid', message: `Run ${K} was scored against an edited target zone. This challenge uses the default 50 × 50 cm zone; reset it in the Target tab and run again, or choose a recorded run.` };
  }
  const sa = snapshot(a), sb = snapshot(b);
  if (!close(a.inputs.massKg, b.inputs.massKg) || !close(a.inputs.friction, b.inputs.friction)) return { state: 'fail', message: 'These runs differ in box mass or friction, not only in starting position. Compare two runs that differ only in where the box starts.', a: sa, b: sb };
  if (close(a.inputs.offsetXcm, b.inputs.offsetXcm) && close(a.inputs.offsetYcm, b.inputs.offsetYcm)) return { state: 'fail', message: 'A and B start from the same position. Choose two different starting positions.', a: sa, b: sb };
  const missed = [sa, sb].filter((s) => !s.pickup);
  if (missed.length) return { state: 'fail', message: `Run ${missed.map((s) => s.key.toUpperCase()).join(' and ')} did not pick up the box. The task needs two pickups.`, a: sa, b: sb };
  if (sa.delivered === sb.delivered) return { state: 'fail', message: sa.delivered ? 'Both deliveries were accepted. Find a pair where only one is.' : 'Neither delivery was accepted. Find a pair where one is.', a: sa, b: sb };
  return { state: 'pass', message: `Both runs picked up the box, but only run ${(sa.delivered ? sa : sb).key.toUpperCase()} delivered it.`, a: sa, b: sb };
}

const marksSvg = (mode) => {
  const ordered = [...data.rows].sort((p, q) => p.x - q.x || p.id.localeCompare(q.id));
  const W = 26, H = 15;
  const cells = ordered.map((r, i) => {
    const pass = mode === 'pickup' ? r.pickup : r.delivered;
    const cx = (i % 10) * W + 2, cy = Math.floor(i / 10) * H + 2;
    return `<g class="chl-mark-cell" data-pass="${pass}"><title>${r.id}: X ${num(r.x, 2)} cm, ${mode === 'pickup' ? (r.pickup ? 'picked up' : 'missed pickup') : (r.delivered ? 'accepted delivery' : 'not accepted')}</title><rect x="${cx}" y="${cy}" width="${W - 6}" height="${H - 5}" rx="2"/>${pass ? '' : `<path d="M${cx + 6} ${cy + 2}l${W - 18} ${H - 9}M${cx + W - 12} ${cy + 2}l${-(W - 18)} ${H - 9}"/>`}</g>`;
  }).join('');
  const passCount = mode === 'pickup' ? m.pickups : m.delivered;
  return `<svg class="chl-marks" viewBox="0 0 ${W * 10} ${H * 10 + 2}" role="img" aria-label="${mode === 'pickup' ? 'Pickups' : 'Accepted deliveries'}: ${passCount} of ${m.attempts} attempts, ordered by starting X offset">${cells}</svg>`;
};

function renderMarks(el) {
  const passCount = state.mode === 'pickup' ? m.pickups : m.delivered;
  el.querySelector('[data-chl-marks]').innerHTML = `${marksSvg(state.mode)}
<p class="chl-count"><strong>${state.mode === 'pickup' ? 'Pickups' : 'Accepted deliveries'}: ${passCount} of ${m.attempts} attempts</strong></p>
<p class="chl-legend"><span class="chl-key" data-pass="true"></span> ${state.mode === 'pickup' ? 'picked up' : 'accepted delivery'} · <span class="chl-key" data-pass="false"></span> ${state.mode === 'pickup' ? 'missed pickup' : 'not accepted'}. Ordered by starting X offset, −10 cm first.</p>`;
  for (const b of el.querySelectorAll('[data-chl-mode]')) b.setAttribute('aria-pressed', String(b.dataset.chlMode === state.mode));
  const breakdown = el.querySelector('[data-chl-breakdown]');
  breakdown.hidden = !state.seen.has('delivery');
  breakdown.querySelector('[data-chl-breakdown-text]').innerHTML = `<p>Each attempt has exactly one outcome: ${m.missed} missed pickups + ${m.pickupOnly} pickups without an accepted delivery + ${m.delivered} accepted deliveries = ${m.attempts}.</p>
<p>Deliveries by starting X offset: ${data.bins.map((b) => `${b.label} ${b.delivered} of ${b.attempts}`).join('; ')}. Box mass, Y offset and friction also varied, so this pattern is an association in this sample, not a universal cutoff.</p>`;
}

function slotLine(s) {
  if (!s) return '';
  const fresh = s.kind === 'fresh' ? ' <span class="chl-tag">fresh simulation</span>' : ' <span class="chl-tag">recorded</span>';
  return `<div class="chl-slot"><p><strong>${s.key.toUpperCase()}</strong> · ${esc(x(s))}, Y ${num(s.inputs.offsetYcm, 1)} cm, ${num(s.inputs.massKg, 2)} kg, friction ${num(s.inputs.friction, 2)}${fresh}</p>
<p>Pickup ${s.pickup ? 'passed' : 'failed'} · release ${s.releaseS == null ? 'none' : `at ${num(s.releaseS, 2)} s, tilt ${num(s.releaseTiltDeg, 1)}°`} · final tilt ${num(s.finalTiltDeg, 1)}° · delivery ${s.delivered ? 'accepted' : `not accepted${s.failed.length ? ` (${esc(s.failed.join(', '))})` : ''}`}</p></div>`;
}

function syncProxies(el) {
  const ctl = controller();
  for (const key of ['a', 'b']) {
    const real = lab.querySelector(`[data-hsl-pick="${key}"]`), proxy = el.querySelector(`[data-chl-pick="${key}"]`);
    if (!real || !proxy) continue;
    const keep = state.chosen[key] ? real.value : '';
    proxy.replaceChildren(new Option('Choose a run', ''), ...[...real.options].map((o) => new Option(o.textContent, o.value)));
    proxy.value = keep;
    const s = ctl?.getSlot?.(key);
    const busy = s?.kind === 'live' && !s.outcome;
    proxy.disabled = busy || !ctl?.getSlot;
    el.querySelector(`[data-chl-busy="${key}"]`).textContent = busy ? `${key.toUpperCase()} is computing a fresh run. Wait for it, or cancel it in the Fresh run tab.` : '';
  }
  el.querySelector('[data-chl-check]').disabled = !(state.chosen.a && state.chosen.b) || !ctl?.getSlot;
  const now = ctl?.getSlot ? [ctl.getSlot('a'), ctl.getSlot('b')] : [];
  el.querySelector('[data-chl-current]').innerHTML = now.every((s) => s?.outcome?.scored) ? now.map((s) => slotLine(snapshot(s))).join('') : '';
}

const adapter = {
  exploreTab: 'compare',
  values: () => (m ? { attempts: m.attempts, pickups: m.pickups } : { attempts: '…', pickups: '…' }),
  progress: () => ({ comparison: state.seen.has('pickup') && state.seen.has('delivery'), task: state.pair != null }),
  renderTest(el, ctx) {
    if (!data) { ctx.fail(`${dataError}. The tables below the lab still list the recorded results.`); return; }
    el.innerHTML = `<h4>1 · Pickup or delivery?</h4>
<div class="chl-toggle" role="group" aria-label="Show on the same marks"><button type="button" data-chl-mode="pickup" aria-pressed="true">Pickup</button><button type="button" data-chl-mode="delivery" aria-pressed="false">Accepted delivery</button></div>
<div data-chl-marks></div><div class="chl-breakdown" data-chl-breakdown hidden><div data-chl-breakdown-text></div></div>
<h4>2 · Find a pair</h4><p>${esc(challenge.taskPrompt)} Use the five recorded starting positions (or a fresh run of your own) and read the release and final tilt of each.</p>
<div class="chl-pair"><label>Run A <select data-chl-pick="a"></select></label><label>Run B <select data-chl-pick="b"></select></label></div>
<p class="chl-busy" data-chl-busy="a"></p><p class="chl-busy" data-chl-busy="b"></p>
<div data-chl-current></div>
<button type="button" class="chl-primary" data-chl-check disabled>Check this pair</button>
<div class="chl-feedback" data-chl-pair-feedback></div><p class="chl-hint" data-chl-hint hidden>Hint: ${esc(challenge.hint)}</p>
<p class="chl-note">The delivery checks use the full scoring window: the whole box footprint inside the default zone, tilt at most 10° and every final check over the last 0.5 s. Optional: <button type="button" class="chl-link" data-chl-fresh>open the Fresh run tab</button> to compute your own start. It runs only when you press Run simulation, can be cancelled, and is labelled as fresh.</p>`;
    renderMarks(el); state.seen.add('pickup');
    for (const b of el.querySelectorAll('[data-chl-mode]')) b.addEventListener('click', () => {
      state.mode = b.dataset.chlMode; state.seen.add(state.mode); renderMarks(el); ctx.update();
      if (state.mode === 'delivery') ctx.say(`Same ${m.attempts} attempts: ${m.delivered} accepted deliveries, against ${m.pickups} pickups.`);
    });
    // The recorded tables (also the page's no-JavaScript evidence) appear once both views have been seen.
    if (ctx.evidence) el.querySelector('[data-chl-breakdown]').append(ctx.evidence);
    el.querySelector('[data-chl-fresh]').addEventListener('click', () => ctx.showPanel('fresh'));
    for (const key of ['a', 'b']) el.querySelector(`[data-chl-pick="${key}"]`).addEventListener('change', (e) => {
      const real = lab.querySelector(`[data-hsl-pick="${key}"]`);
      if (!e.target.value) { state.chosen[key] = false; syncProxies(el); return; }
      state.chosen[key] = true; real.value = e.target.value; real.dispatchEvent(new Event('change'));
      syncProxies(el);
    });
    for (const key of ['a', 'b']) lab.querySelector(`[data-hsl-pick="${key}"]`)?.addEventListener('change', (e) => { if (e.isTrusted) { state.chosen[key] = true; syncProxies(el); } });
    lab.addEventListener('hsl:slot', () => syncProxies(el));
    el.querySelector('[data-chl-check]').addEventListener('click', () => {
      const r = checkPair(); state.lastCheck = r;
      const fb = el.querySelector('[data-chl-pair-feedback]');
      fb.dataset.result = r.state;
      if (r.state === 'fail') state.attempts += 1;
      if (r.state === 'pass') state.pair = { a: r.a, b: r.b };
      fb.innerHTML = `<p><strong>${{ pass: 'Pair found.', fail: 'Not this pair.', invalid: 'Cannot check this pair.', busy: 'Not ready.', missing: 'Choose two runs.' }[r.state]}</strong> ${esc(r.message)}</p>${state.pair && r.state !== 'pass' ? '<p>Your earlier valid pair is kept.</p>' : ''}`;
      el.querySelector('[data-chl-hint]').hidden = !(state.attempts > 0 && !state.pair);
      ctx.say(r.message); ctx.update();
    });
    // The controller appears after the recorded runs load.
    let tries = 0;
    const wait = () => { if (controller()?.getSlot) syncProxies(el); else if (tries++ < 600) setTimeout(wait, 100); };
    wait(); syncProxies(el);
  },
  reveal(prediction) {
    const ok = { 'under-50': m.delivered < 50, '50-79': m.delivered >= 50 && m.delivered <= 79, '80-93': m.delivered >= 80 && m.delivered <= 93 }[prediction?.id];
    const verdict = prediction?.id === 'unsure' ? 'You were not sure, which is a fair starting point.' : ok ? 'Your prediction matched.' : 'Your prediction did not match, and that is fine: it is the point of the exercise.';
    return `<p>You predicted <strong>${esc(prediction?.label ?? 'nothing')}</strong>. Measured: <strong>${m.delivered} accepted deliveries out of ${m.attempts} attempts</strong>, from ${m.pickups} pickups. ${verdict}</p>
<p>${m.pickupOnly} boxes were lifted but not accepted: most were released already tilted and ended on their side or outside the zone. A pickup measures that the box left the floor; a delivery measures what the station can accept.</p>`;
  },
  interpretation() {
    const best = [...data.bins].sort((p, q) => q.delivered / q.attempts - p.delivered / p.attempts)[0];
    return [
      ['pickups', `${m.pickups} pickups out of ${m.attempts} attempts`, `A pickup only shows that the box left the floor. ${m.pickupOnly} of these pickups ended in a delivery the station would reject, so this count overstates the job.`],
      ['deliveries', `${m.delivered} accepted deliveries out of ${m.attempts} attempts`, `This counts what the station accepts over every attempt, including the ${m.missed} missed pickups. ${m.pickups} pickups answers "how often did the box leave the floor?" and ${m.delivered} out of ${m.pickups} answers "how often did a pickup end well?"; neither is the job.`],
      ['of-pickups', `${m.delivered} accepted deliveries out of ${m.pickups} pickups`, `This answers a different question: how often a successful pickup ends in an accepted delivery. It drops the ${m.missed} attempts where the robot missed the box, which still cost time on the line.`],
      ['best-bin', `${best.delivered} accepted deliveries out of ${best.attempts} attempts with X in ${best.label}`, 'That is one favourable slice of the sample. A supplier test needs the full, representative distribution of starts, not the best range.'],
    ];
  },
  summary() {
    const p = state.pair;
    return [
      `${m.delivered} accepted deliveries out of ${m.attempts} attempts (${m.pickups} pickups, ${m.missed} missed pickups).`,
      p ? `Your pair: ${esc(x(p.a))} ${p.a.delivered ? 'delivered' : 'not delivered'} (final tilt ${num(p.a.finalTiltDeg, 1)}°) and ${esc(x(p.b))} ${p.b.delivered ? 'delivered' : 'not delivered'} (final tilt ${num(p.b.finalTiltDeg, 1)}°), both after a pickup.` : 'No valid pair yet.',
      `On site, measure: ${esc(challenge.nextTest.join(' ').toLowerCase().replace(/\.$/, ''))}.`,
    ];
  },
  renderTakeaway(el) {
    el.innerHTML = `<label class="chl-threshold">Illustrative minimum accepted deliveries out of ${m.attempts} (an editable assumption) <input type="number" min="1" max="${m.attempts}" step="1" value="${state.threshold}" data-chl-threshold></label><p data-chl-gap></p>`;
    const input = el.querySelector('[data-chl-threshold]'), out = el.querySelector('[data-chl-gap]');
    const show = () => {
      const v = Number(input.value);
      if (!Number.isInteger(v) || v < 1 || v > m.attempts) { out.textContent = `Enter a whole number from 1 to ${m.attempts}.`; return; }
      state.threshold = v;
      out.textContent = m.delivered >= v ? `Your illustrative threshold of ${v} is met: ${m.delivered} accepted deliveries out of ${m.attempts}.` : `Gap: ${v - m.delivered} accepted deliveries short of your illustrative threshold of ${v} out of ${m.attempts}.`;
      out.textContent += ' A business target never changes the recorded outcomes.';
    };
    input.addEventListener('input', show); show();
  },
  brief() {
    const p = state.pair, s = data.scoring;
    const r = data.ranges;
    const pairLine = (q) => `${q.key.toUpperCase()}: ${q.kind === 'fresh' ? 'fresh simulation in this browser' : 'recorded'} · X ${raw(q.inputs.offsetXcm)} cm, Y ${raw(q.inputs.offsetYcm)} cm, mass ${q.inputs.massKg} kg, friction ${q.inputs.friction}`;
    const pairResult = (q) => `${q.key.toUpperCase()}: pickup ${q.pickup ? 'passed' : 'failed'}; release ${q.releaseS == null ? 'none' : `at ${num(q.releaseS, 3)} s with tilt ${num(q.releaseTiltDeg, 2)}°`}; final tilt ${num(q.finalTiltDeg, 2)}°; delivery ${q.delivered ? 'accepted' : `not accepted${q.failed.length ? ` (failed: ${q.failed.join(', ')})` : ''}`}`;
    const threshold = Number.isInteger(state.threshold) ? state.threshold : 90;
    return {
      mode: `Recorded MuJoCo simulations: a seeded batch of ${m.attempts} attempts and the five-position recording.${[p?.a, p?.b].some((q) => q?.kind === 'fresh') ? ' One pair run was a fresh simulation computed in this browser.' : ' No new physics was run for this brief.'}`,
      engine: `MuJoCo ${s.engine.version} (WebAssembly); scoring ${s.coreVersion}; batch seed ${data.seed}; code SHA-256 ${s.codeSha256}; Unitree G1 model with the published box policy`,
      rule: challenge.rule,
      compared: [
        `Batch: ${m.attempts} seeded starts, X ${raw(r.offsetXcm.min)} to ${raw(r.offsetXcm.max)} cm, Y ${raw(r.offsetYcm.min)} to ${raw(r.offsetYcm.max)} cm, mass ${r.massKg.min} to ${r.massKg.max} kg, friction ${r.friction.min} to ${r.friction.max}`,
        `Target: ${Math.round(s.target.halfWidthXm * 200)} × ${Math.round(s.target.halfWidthYm * 200)} cm zone centred at (${raw(s.target.centerXm)} m, ${raw(s.target.centerYm)} m), tilt at most ${s.target.tiltToleranceDeg}°, final window ${s.target.dwellS} s`,
        ...(p ? [pairLine(p.a), pairLine(p.b)] : []),
      ],
      results: [
        `Pickups: ${m.pickups} of ${m.attempts} attempts`,
        `Accepted deliveries: ${m.delivered} of ${m.attempts} attempts`,
        `Outcomes (each attempt has one): ${m.missed} missed pickups, ${m.pickupOnly} pickups without an accepted delivery, ${m.delivered} accepted deliveries`,
        `Accepted deliveries among pickups: ${m.delivered} of ${m.pickups} (a different question from deliveries per attempt)`,
        `Accepted deliveries by starting X offset: ${data.bins.map((b) => `${b.label} ${b.delivered} of ${b.attempts}`).join('; ')}. Mass, Y and friction also varied: an association in this sample, not a universal cutoff`,
        ...(p ? [pairResult(p.a), pairResult(p.b)] : []),
        'Per-attempt rows: download the CSV from the same page',
      ],
      predictionResult: `Measured: ${m.delivered} accepted deliveries out of ${m.attempts} attempts.`,
      assumptions: [`Minimum accepted deliveries: ${threshold} out of ${m.attempts}. ${m.delivered >= threshold ? 'Met in this recording.' : `Gap: ${threshold - m.delivered}.`}`],
      limits: challenge.limits,
      nextTest: [...challenge.nextTest, 'Ask for accepted units out of all attempts, with the same acceptance rule written into the test.'],
    };
  },
  downloads: () => [{ id: 'csv', label: 'Download the 100 attempts (CSV)', filename: `whyhumanoid-challenge-delivery-seed${data.seed}.csv`, type: 'text/csv;charset=utf-8',
    content: () => csv(['trial_id', 'x_cm', 'y_cm', 'mass_kg', 'friction', 'pickup', 'delivery', 'final_tilt_deg'], data.rows.map((r) => [r.id, r.x, r.y, r.mass, r.friction, r.pickup ? 'pass' : 'fail', r.delivered ? 'accepted' : 'not_accepted', r.tilt])) }],
  reset() { state.mode = 'pickup'; state.seen = new Set(['pickup']); state.pair = null; state.attempts = 0; state.lastCheck = null; state.chosen = { a: false, b: false }; state.threshold = 90;
    const el = document.querySelector('[data-chl-test]'); if (el) { const fb = el.querySelector('[data-chl-pair-feedback]'); fb.replaceChildren(); delete fb.dataset.result; el.querySelector('[data-chl-hint]').hidden = true; renderMarks(el); syncProxies(el); } },
};

if (section && lab && challenge) {
  const api = mountChallenge({ challenge, adapter });
  // Exposed for automated checks only: numbers the page shows, read from the same state.
  section.challengeState = () => ({ mode: state.mode, seen: [...state.seen], pair: state.pair, attempts: state.attempts, threshold: state.threshold, measured: m, flow: { stage: api.state.stage, prediction: api.state.prediction, correct: api.state.correct, completed: api.memory.completed } });
}
export { challengeUrl };
