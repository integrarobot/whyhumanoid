// Robotics challenges (WH-CHALLENGES-20261228): the /simulators/#challenges list, the no-JavaScript section of each
// challenge lab and the validated public projection of the G1 acceptance batch. Copy comes from
// simulators/assets/challenges/content.js, which the browser flow also reads.
import { readFileSync } from 'node:fs';
import { CHALLENGES, byLab, challengeUrl, fill } from '../simulators/assets/challenges/content.js';
import * as core from '../simulators/assets/humanoid-skills-core.js';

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
  if (data.seed !== DELIVERY_SEED) fail(`seed ${data.seed}, expected ${DELIVERY_SEED}`);
  if (data.requested !== 100 || data.rows.length !== 100) fail('100 rows expected');
  const indexes = new Set(data.rows.map((r) => r.index));
  if (indexes.size !== 100) fail('row indexes repeat');
  for (const r of data.rows) {
    if (r.status !== 'complete' || r.scored !== true) fail(`row ${r.index} is not a complete scored run`);
    if (r.delivered && !r.pickup) fail(`row ${r.index} delivers without a pickup`);
    if (r.deliveryEvaluated !== r.pickup) fail(`row ${r.index}: delivery evaluated without a pickup, or the reverse`);
    if (!Number.isFinite(r.finalTiltDeg)) fail(`row ${r.index} has no final tilt`);
  }
  const counts = core.batchCounts(data.rows, data.requested);
  if (counts.pickupPassed !== data.counts.pickupPassed || counts.delivered !== data.counts.delivered) fail('counts disagree with rows');
  const rows = [...data.rows].sort((a, b) => a.index - b.index).map((r) => ({
    id: `T${String(r.index + 1).padStart(3, '0')}`, x: r.inputs.offsetXcm, y: r.inputs.offsetYcm, mass: r.inputs.massKg, friction: r.inputs.friction,
    pickup: r.pickup, delivered: r.delivered, tilt: r.finalTiltDeg,
  }));
  const attempts = rows.length, pickups = rows.filter((r) => r.pickup).length, delivered = rows.filter((r) => r.delivered).length;
  const bins = DELIVERY_BINS.map((b) => { const inside = rows.filter((r) => inBin(r.x, b)); return { label: binLabel(b), from: b[0], to: b[1], closed: b[2], attempts: inside.length, delivered: inside.filter((r) => r.delivered).length }; });
  if (bins.reduce((s, b) => s + b.attempts, 0) !== attempts) fail('X bins do not cover every attempt');
  const projection = {
    schema: 'whyhumanoid.challenge.delivery-batch', version: 1, seed: data.seed,
    scoring: { coreVersion: p.coreVersion, engine: data.provenance.engine, codeSha256: data.provenance.codeSha256, target: core.normalizeTarget({}) },
    ranges: data.ranges,
    counts: { attempts, pickups, delivered, missed: attempts - pickups, pickupOnly: pickups - delivered },
    bins, rows,
  };
  if (!custom) projectionCache = projection;
  return projection;
}

export const deliveryValues = () => { const c = deliveryProjection().counts; return { attempts: c.attempts, pickups: c.pickups }; };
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
  const data = { schema: d.schema, version: d.version, seed: d.seed, scoring: d.scoring, ranges: d.ranges, counts: d.counts, bins: d.bins, rows: d.rows };
  return `<div class="chl-evidence" data-chl-evidence>
<table class="chl-table"><caption>Outcomes of ${c.attempts} recorded attempts (seed ${d.seed}). Each attempt has exactly one outcome.</caption><thead><tr><th scope="col">Outcome</th><th scope="col">Attempts</th></tr></thead><tbody>${outcome.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v} of ${c.attempts}</td></tr>`).join('')}</tbody></table>
<table class="chl-table"><caption>Accepted deliveries by starting X offset. Mass, Y offset and friction also varied.</caption><thead><tr><th scope="col">X offset</th><th scope="col">Accepted deliveries</th></tr></thead><tbody>${d.bins.map((b) => `<tr><th scope="row">${b.label}</th><td>${b.delivered} of ${b.attempts}</td></tr>`).join('')}</tbody></table>
<details class="chl-rows"><summary>All ${c.attempts} attempts</summary><table class="chl-table"><thead><tr><th scope="col">Trial</th><th scope="col">X (cm)</th><th scope="col">Y (cm)</th><th scope="col">Mass (kg)</th><th scope="col">Friction</th><th scope="col">Pickup</th><th scope="col">Delivery</th><th scope="col">Final tilt</th></tr></thead><tbody>${d.rows.map((r) => `<tr><th scope="row">${r.id}</th><td>${minus(r.x, 2)}</td><td>${minus(r.y, 2)}</td><td>${r.mass.toFixed(2)}</td><td>${r.friction.toFixed(3)}</td><td>${r.pickup ? 'Pass' : 'Fail'}</td><td>${r.delivered ? 'Accepted' : 'Not accepted'}</td><td>${tilt(r.tilt)}</td></tr>`).join('')}</tbody></table></details>
<script type="application/json" data-chl-data>${JSON.stringify(data).replace(/</g, '\\u003c')}</script></div>`;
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
<h3>Do it by hand</h3><ol>${c.manual.map((s) => `<li>${escape(s)}</li>`).join('')}</ol>
<p class="chl-noscript">The guided version, with checks and downloads, runs in the Challenge tab of the lab when JavaScript is on. Without it, follow the steps above.</p>
<h3>Evidence limits</h3><p>${escape(c.limits)}</p>
<h3>Next physical test</h3><ul>${c.nextTest.map((s) => `<li>${escape(s)}</li>`).join('')}</ul></div>
${c.id === 'delivery' ? deliveryEvidence() : ''}</section>`;
}

export const challengeHead = (lab) => {
  const c = byLab(lab);
  return c ? `\n<link rel="stylesheet" href="/simulators/assets/challenges/challenge.css">\n<script type="module" src="/simulators/assets/challenges/${c.id}.js"></script>` : '';
};
export const challengeFor = (lab) => byLab(lab);
