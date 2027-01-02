// Robotics challenges (WH-CHALLENGES-20261228): the /simulators/#challenges list, the no-JavaScript section of each
// challenge lab and the validated public projection of the G1 acceptance batch. Copy comes from
// simulators/assets/challenges/content.js, which the browser flow also reads.
import { readFileSync } from 'node:fs';
import { CHALLENGES, byLab, challengeUrl, fill } from '../simulators/assets/challenges/content.js';
import * as core from '../simulators/assets/humanoid-skills-core.js';
import { init as rapierInit, simulate as rapierSimulate } from '../simulators/assets/rapier/physics.js';
import { summarize, liftText } from '../simulators/assets/challenges/gripper-rules.js';
import { summarize as dispatchSummary } from '../simulators/assets/challenges/dispatch-rules.js';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const minus = (v, d = 0) => { let s = Number(v).toFixed(d); if (/^-0(\.0+)?$/.test(s)) s = s.slice(1); return s.replace(/^-/, '−'); };

export const DELIVERY_BATCH = 'ops/simulators/humanoid-skills/batches/acceptance-seed20261218-code-44921a4a.json';
export const DELIVERY_SEED = 20261218;
const PROVENANCE = 'simulators/assets/humanoid-skills/provenance.json';
export const DELIVERY_BINS = [[-10, -5, false], [-5, 0, false], [0, 5, false], [5, 10, true]]; // [from, to, closed at "to"]
const inBin = (x, [from, to, closed]) => x >= from && (closed ? x <= to : x < to);
const binLabel = ([from, to, closed]) => `[${minus(from)}, ${minus(to)}${closed ? ']' : ')'} cm`;

let projectionCache;
/**
 * Validates the checked-in acceptance batch the same way the lab reads exports (digest, provenance hashes, engine
 * version, re-sampled seeds and counts) and returns the minimal public projection: one row per attempt.
 */
export function deliveryProjection({ text = null, provenance = null } = {}) {
  const custom = text != null || provenance != null;
  if (projectionCache && !custom) return projectionCache;
  const p = provenance ?? JSON.parse(read(PROVENANCE));
  const expected = { modelSha256: p.modelSha256, policySha256: p.policySha256, engineSha256: p.engineSha256, codeSha256: p.codeSha256, engineVersion: core.ENGINE_VERSION };
  const data = core.readExport(text ?? read(DELIVERY_BATCH), { expect: core.BATCH_SCHEMA, provenance: expected });
  const fail = (m) => { throw new Error(`Delivery challenge batch: ${m}`); };
  const T = core.THRESHOLDS;
  if (data.seed !== DELIVERY_SEED) fail(`seed ${data.seed}, expected ${DELIVERY_SEED}`);
  if (data.requested !== 100 || data.rows.length !== 100) fail('100 rows expected');
  const indexes = new Set(data.rows.map((r) => r.index));
  if (indexes.size !== 100) fail('row indexes repeat');
  for (const r of data.rows) {
    if (r.status !== 'complete' || r.scored !== true) fail(`row ${r.index} is not a complete scored run`);
    if (r.delivered && !r.pickup) fail(`row ${r.index} delivers without a pickup`);
    if (r.deliveryEvaluated !== r.pickup) fail(`row ${r.index}: delivery evaluated without a pickup, or the reverse`);
    if (![r.finalTiltDeg, r.peakRiseM, r.holdS].every(Number.isFinite)) fail(`row ${r.index} has no final tilt, peak rise or hold time`);
    if (typeof r.fell !== 'boolean' || !Array.isArray(r.reasons)) fail(`row ${r.index} has no fall flag or reasons`);
    // The pickup verdict must follow from the recorded peak and hold against the core thresholds (fall and effort
    // are the other two conditions, read from the reasons). Nothing here re-scores a run.
    const failedPickup = new Set(r.reasons.filter((x) => x.stage === 'pickup').map((x) => x.criterion));
    if (r.pickup !== (failedPickup.size === 0)) fail(`row ${r.index}: pickup disagrees with its reasons`);
    if (r.pickup && !(r.peakRiseM > T.pickupLiftM && r.holdS > T.pickupHoldS)) fail(`row ${r.index}: pickup without the lift and hold`);
    if (failedPickup.has('liftOver30cm') !== !(r.peakRiseM > T.pickupLiftM)) fail(`row ${r.index}: peak rise disagrees with the lift criterion`);
    if (failedPickup.has('holdOver30cmFor2s') !== !(r.holdS > T.pickupHoldS)) fail(`row ${r.index}: hold time disagrees with the hold criterion`);
  }
  const counts = core.batchCounts(data.rows, data.requested);
  if (counts.pickupPassed !== data.counts.pickupPassed || counts.delivered !== data.counts.delivered) fail('counts disagree with rows');
  const rows = [...data.rows].sort((a, b) => a.index - b.index).map((r) => ({
    id: `T${String(r.index + 1).padStart(3, '0')}`, x: r.inputs.offsetXcm, y: r.inputs.offsetYcm, mass: r.inputs.massKg, friction: r.inputs.friction,
    pickup: r.pickup, delivered: r.delivered, tilt: r.finalTiltDeg, peak: r.peakRiseM, hold: r.holdS, fell: r.fell,
    failed: r.reasons.filter((x) => x.stage === 'delivery').map((x) => x.criterion).sort(),
  }));
  const attempts = rows.length, pickups = rows.filter((r) => r.pickup).length, delivered = rows.filter((r) => r.delivered).length;
  const bins = DELIVERY_BINS.map((b) => { const inside = rows.filter((r) => inBin(r.x, b)); return { label: binLabel(b), from: b[0], to: b[1], closed: b[2], attempts: inside.length, delivered: inside.filter((r) => r.delivered).length }; });
  if (bins.reduce((s, b) => s + b.attempts, 0) !== attempts) fail('X bins do not cover every attempt');
  const projection = {
    schema: 'whyhumanoid.challenge.delivery-batch', version: 1, seed: data.seed,
    scoring: { coreVersion: p.coreVersion, engine: data.provenance.engine, codeSha256: data.provenance.codeSha256, target: core.normalizeTarget({}),
      pickup: { liftM: T.pickupLiftM, holdS: T.pickupHoldS } },
    ranges: data.ranges,
    counts: { attempts, pickups, delivered, missed: attempts - pickups, pickupOnly: pickups - delivered, fell: rows.filter((r) => r.fell).length },
    breakdown: {
      missedNeverOverLift: rows.filter((r) => !r.pickup && !(r.peak > T.pickupLiftM)).length,
      missedHeldTooShort: rows.filter((r) => !r.pickup && r.peak > T.pickupLiftM && !(r.hold > T.pickupHoldS)).length,
      missedOther: rows.filter((r) => !r.pickup && r.peak > T.pickupLiftM && r.hold > T.pickupHoldS).length,
      pickupOnlyNotUpright: rows.filter((r) => r.pickup && !r.delivered && r.failed.includes('upright')).length,
      pickupOnlyOutsideZone: rows.filter((r) => r.pickup && !r.delivered && r.failed.includes('inZone')).length,
    },
    bins, rows,
  };
  if (!custom) projectionCache = projection;
  return projection;
}

export const deliveryValues = () => { const d = deliveryProjection(); return { attempts: d.counts.attempts, pickups: d.counts.pickups, liftCm: Math.round(d.scoring.pickup.liftM * 100), holdS: d.scoring.pickup.holdS }; };
const valuesFor = (c) => (c.id === 'delivery' ? deliveryValues() : {});

// ---- /simulators/#challenges ----
export function renderChallengeIndex() {
  return `<section class="sim-challenges" id="challenges" aria-labelledby="challenges-title"><p class="eyebrow">Guided experiments</p><h2 id="challenges-title">Robotics challenges</h2>
<p>${['No', 'One short experiment', 'Two short experiments', 'Three short experiments'][CHALLENGES.length] ?? `${CHALLENGES.length} short experiments`} inside the public labs, about 3 to 5 minutes each. Predict, test, explain the difference, and leave with a measurable test to ask a supplier for. Free exploration stays open the whole time.</p>
<ol class="sim-challenge-list">${CHALLENGES.map((c) => `<li><a href="${challengeUrl(c)}">${escape(c.title)}</a><span class="sim-challenge-meta">${escape(c.labName)} · ${escape(c.mode)}</span><span class="sim-challenge-summary">${escape(c.summary)}</span></li>`).join('')}</ol></section>`;
}

// ---- Lab pages ----
function deliveryEvidence() {
  const d = deliveryProjection(), c = d.counts;
  const tilt = (v) => `${minus(v, 1)}°`;
  const outcome = [['Missed pickup', c.missed], ['Picked up, delivery not accepted', c.pickupOnly], ['Accepted delivery', c.delivered]];
  const bd = d.breakdown, v = deliveryValues();
  const missedRows = [[`Rose more than ${v.liftCm} cm, not held with hand contact for more than ${v.holdS} s`, bd.missedHeldTooShort], [`Never rose more than ${v.liftCm} cm`, bd.missedNeverOverLift], ['Fall or motor effort over its cap', bd.missedOther]];
  const data = { schema: d.schema, version: d.version, seed: d.seed, scoring: d.scoring, ranges: d.ranges, counts: d.counts, breakdown: d.breakdown, bins: d.bins, rows: d.rows };
  return `<div class="chl-evidence" data-chl-evidence>
<table class="chl-table"><caption>Outcomes of ${c.attempts} recorded attempts (seed ${d.seed}). Each attempt has exactly one outcome.</caption><thead><tr><th scope="col">Outcome</th><th scope="col">Attempts</th></tr></thead><tbody>${outcome.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v} of ${c.attempts}</td></tr>`).join('')}</tbody></table>
<table class="chl-table"><caption>Why the ${c.missed} missed pickups missed. A missed pickup is not a box that stayed on the floor.</caption><thead><tr><th scope="col">Missed pickup</th><th scope="col">Attempts</th></tr></thead><tbody>${missedRows.map(([k, n]) => `<tr><th scope="row">${k}</th><td>${n} of ${c.missed}</td></tr>`).join('')}</tbody></table>
<table class="chl-table"><caption>Accepted deliveries by starting X offset. Mass, Y offset and friction also varied.</caption><thead><tr><th scope="col">X offset</th><th scope="col">Accepted deliveries</th></tr></thead><tbody>${d.bins.map((b) => `<tr><th scope="row">${b.label}</th><td>${b.delivered} of ${b.attempts}</td></tr>`).join('')}</tbody></table>
<details class="chl-rows"><summary>All ${c.attempts} attempts</summary><table class="chl-table"><thead><tr><th scope="col">Trial</th><th scope="col">X (cm)</th><th scope="col">Y (cm)</th><th scope="col">Mass (kg)</th><th scope="col">Friction</th><th scope="col">Pickup</th><th scope="col">Delivery</th><th scope="col">Final tilt</th><th scope="col">Peak rise (m)</th><th scope="col">Longest hold (s)</th></tr></thead><tbody>${d.rows.map((r) => `<tr><th scope="row">${r.id}</th><td>${minus(r.x, 2)}</td><td>${minus(r.y, 2)}</td><td>${r.mass.toFixed(2)}</td><td>${r.friction.toFixed(3)}</td><td>${r.pickup ? 'Pass' : 'Fail'}</td><td>${r.delivered ? 'Accepted' : 'Not accepted'}</td><td>${tilt(r.tilt)}</td><td>${r.peak.toFixed(4)}</td><td>${r.hold.toFixed(3)}</td></tr>`).join('')}</tbody></table></details>
<script type="application/json" data-chl-data>${JSON.stringify(data).replace(/</g, '\\u003c')}</script></div>`;
}

// The gripper lab needs JavaScript. Its no-JavaScript section shows the two comparison conditions calculated at
// build time with the lab's own Rapier code and the same summary the browser uses; the challenge itself only counts
// trials calculated in the visitor's browser.
const RAPIER_VERSION = await rapierInit();
let gripperCache;
export function gripperReference() {
  if (gripperCache) return gripperCache;
  const c = byLab('rapier');
  gripperCache = { version: RAPIER_VERSION, rows: c.conditions.map(([id, label, friction]) => {
    const s = summarize(rapierSimulate({ ...c.fixed, friction }));
    if (!s.ok) throw new Error(`Gripper reference ${id}: ${s.message}`);
    return { id, label, ...s };
  }) };
  return gripperCache;
}
function gripperEvidence() {
  const r = gripperReference(), c = byLab('rapier');
  const rise = (s) => (s.fingerRiseLeftMm + s.fingerRiseRightMm) / 2;
  return `<div class="chl-evidence" data-chl-evidence><table class="chl-table"><caption>Reference: the two conditions calculated with the lab's own Rapier ${escape(r.version)} code when this page was built (mass ${c.fixed.mass} kg, ${c.fixed.force} N per finger, offset ${c.fixed.offset} mm). The challenge counts only trials calculated in your browser.</caption><thead><tr><th scope="col">Condition</th><th scope="col">Friction</th><th scope="col">Finger rise</th><th scope="col">Cube lift at end</th><th scope="col">Both contacts &gt; 0.01 N, last 0.5 s</th><th scope="col">Result</th></tr></thead><tbody>${r.rows.map((s) => `<tr><th scope="row">${escape(s.label)}</th><td>${s.params.friction.toFixed(2)}</td><td>${rise(s).toFixed(1)} mm</td><td>${escape(liftText(s.cubeLiftMm))}</td><td>${s.windowMinContactN > 0.01 ? 'Yes' : 'No'}</td><td>${s.held ? 'Held' : 'Not held'}</td></tr>`).join('')}</tbody></table></div>`;
}

// The palletizing model lives inside the lab script. Its simulate() function is read from that file at build time and
// run unchanged with the lab's own presets; the summary is the same one the browser applies to getRecord().
let dispatchCache;
export function dispatchReference() {
  if (dispatchCache) return dispatchCache;
  const src = readFileSync(new URL('../simulators/assets/palletizing-flow.js', import.meta.url), 'utf8');
  const start = src.indexOf('const horizon = 120;'), fn = src.indexOf('function simulate(');
  const end = src.indexOf('\n}\n', fn);
  if (start < 0 || fn < start || end < 0 || src.indexOf('function simulate(', fn + 1) >= 0) throw new Error('Palletizing reference: simulate() not found once in the lab script.');
  const simulate = new Function(`${src.slice(start, end + 2)}\nreturn simulate;`)();
  const c = byLab('palletizing-flow');
  dispatchCache = c.conditions.map(([id, label, a, b]) => {
    const r = simulate(a, b);
    const s = dispatchSummary({ schema: 'whyhumanoid-palletizing-flow-v1', settings: { secondsPerBox: a, amrCycleSeconds: b, horizonSeconds: 120, boxesPerPallet: 4 }, scenario: r });
    if (!s.ok) throw new Error(`Palletizing reference ${id}: ${s.message}`);
    return { id, label, ...s };
  });
  return dispatchCache;
}
function dispatchEvidence() {
  return `<div class="chl-evidence" data-chl-evidence><table class="chl-table"><caption>Reference: the lab's three options calculated with its own model when this page was built, read at 120 s. Illustrative model, invented timings.</caption><thead><tr><th scope="col">Option</th><th scope="col">Stacking per box</th><th scope="col">AMR cycle</th><th scope="col">Full pallets</th><th scope="col">At dispatch</th><th scope="col">Blocked</th></tr></thead><tbody>${dispatchReference().map((s) => `<tr><th scope="row">${escape(s.label)}</th><td>${s.secondsPerBox} s</td><td>${s.amrCycleS} s</td><td>${s.full}</td><td>${s.delivered}</td><td>${s.blockedS} s</td></tr>`).join('')}</tbody></table></div>`;
}

export function renderChallengeSection(lab) {
  const c = byLab(lab);
  if (!c) return '';
  const v = valuesFor(c);
  return `<section class="chl-section" id="challenge" data-challenge="${c.id}" aria-labelledby="challenge-static-title"><div class="chl-static" data-chl-static>
<p class="chl-eyebrow">Robotics challenge · ${escape(c.minutes)} · ${escape(c.mode)}</p>
<h2 id="challenge-static-title">${escape(c.title)}</h2>
<p><strong>Question:</strong> ${escape(fill(c.prediction.question, v))}</p>
<p>${escape(fill(c.task, v))}</p>
<p><strong>Acceptance rule:</strong> ${escape(c.rule)}</p>
${(c.definitions ?? []).map((def) => `<p><strong>${escape(def.summary)}</strong> ${escape(fill(def.text, v))}</p>`).join('')}
<h3>Do it by hand</h3><ol>${c.manual.map((s) => `<li>${escape(s)}</li>`).join('')}</ol>
<p class="chl-noscript">The guided version, with checks and downloads, runs in the Challenge tab of the lab when JavaScript is on. Without it, follow the steps above.</p>
<h3>Evidence limits</h3><p>${escape(c.limits)}</p>
<h3>Next physical test</h3><ul>${c.nextTest.map((s) => `<li>${escape(s)}</li>`).join('')}</ul></div>
${c.id === 'delivery' ? deliveryEvidence() : c.id === 'gripper' ? gripperEvidence() : c.id === 'dispatch' ? dispatchEvidence() : ''}</section>`;
}

export const challengeHead = (lab) => {
  const c = byLab(lab);
  return c ? `\n<link rel="stylesheet" href="/simulators/assets/challenges/challenge.css">\n<script type="module" src="/simulators/assets/challenges/${c.id}.js"></script>` : '';
};
export const challengeFor = (lab) => byLab(lab);
