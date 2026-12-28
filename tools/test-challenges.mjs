// Robotics challenges (WH-CHALLENGES-20261228): copy contract, the validated G1 batch projection, and the generated
// landing list and lab sections. Browser behaviour is checked by tools/verify-challenges.mjs.
//   node --no-warnings --test tools/test-challenges.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { CHALLENGES, STAGES, UNSURE, fill, byLab, nextChallenge, challengeUrl, canonicalUrl } from '../simulators/assets/challenges/content.js';
import { deliveryProjection, renderChallengeSection, renderChallengeIndex, DELIVERY_BATCH } from './challenges-view.mjs';
import { pairVerdict, thresholdCheck, sameTarget } from '../simulators/assets/challenges/delivery-rules.js';
import * as core from '../simulators/assets/humanoid-skills-core.js';
import { workbenchProfiles } from '../simulators/assets/simulator-workbench-profiles.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const dom = (p) => new JSDOM(read(p)).window.document;
const strings = (v, out = []) => { if (typeof v === 'string') out.push(v); else if (Array.isArray(v)) v.forEach((x) => strings(x, out)); else if (v && typeof v === 'object') Object.values(v).forEach((x) => strings(x, out)); return out; };

test('copy: English house style, no claims about safety, throughput, reliability or ROI', () => {
  const banned = [/—/, /\bcrucial\b/i, /\bguarantee/i, /\bcertif(y|ied)\b/i, /\bROI\b/, /\bproven\b/i, /\bsafe(ty)?\b/i, /\breliab/i, /\bthroughput\b/i, /Why Humanoid\?/];
  for (const s of strings(CHALLENGES)) for (const b of banned) assert.ok(!b.test(s), `${b} in "${s.slice(0, 80)}"`);
  assert.deepEqual(STAGES.map(([id]) => id), ['predict', 'test', 'explain', 'takeaway']);
  assert.equal(UNSURE[1], "I'm not sure");
});

test('copy: every challenge is complete, points at a real lab and has a Challenge tab', () => {
  for (const c of CHALLENGES) {
    for (const f of ['id', 'lab', 'labId', 'title', 'minutes', 'mode', 'summary', 'task', 'rule', 'taskPrompt', 'hint', 'limits']) assert.ok(c[f], `${c.id}.${f}`);
    assert.ok(c.prediction.options.length >= 3 && c.manual.length >= 3 && c.nextTest.length >= 3);
    assert.ok(c.interpretation.question && c.interpretation.correct);
    assert.ok(existsSync(new URL(`simulators/labs/${c.lab}/index.html`, root)), c.lab);
    const profile = workbenchProfiles.find((p) => p.id === c.labId);
    assert.ok(profile.panels.some(([id, label, sel]) => id === 'challenge' && label === 'Challenge' && sel.includes('[data-challenge]')), `${c.labId} Challenge tab`);
    assert.equal(challengeUrl(c), `/simulators/labs/${c.lab}/#challenge`);
    assert.equal(canonicalUrl(c), `https://whyhumanoid.com/simulators/labs/${c.lab}/#challenge`);
    assert.equal(byLab(c.lab), c);
  }
  assert.equal(nextChallenge(CHALLENGES.at(-1).id), null);
  // Only the labs with a challenge get a Challenge tab.
  for (const p of workbenchProfiles) assert.equal(p.panels?.some(([id]) => id === 'challenge') ?? false, CHALLENGES.some((c) => c.labId === p.id), p.id);
});

test('copy: placeholders must be filled, never shown raw', () => {
  assert.throws(() => fill('{attempts} attempts', {}), /needs a value/);
  assert.equal(fill('{a} of {b}', { a: 34, b: 100 }), '34 of 100');
});

test('delivery batch: validated projection with exclusive outcomes and the recorded X pattern', () => {
  const d = deliveryProjection();
  assert.equal(d.seed, 20261218);
  assert.equal(d.rows.length, 100);
  assert.equal(new Set(d.rows.map((r) => r.id)).size, 100);
  assert.deepEqual(d.counts, { attempts: 100, pickups: 93, delivered: 34, missed: 7, pickupOnly: 59, fell: 0 });
  // Missed pickups are not boxes left on the floor (Codex review of 673d88a5): T021 rose 0.4974 m but held 0.387 s.
  assert.deepEqual(d.breakdown, { missedNeverOverLift: 4, missedHeldTooShort: 3, missedOther: 0, pickupOnlyNotUpright: 59, pickupOnlyOutsideZone: 15 });
  const t021 = d.rows.find((r) => r.id === 'T021');
  assert.equal(t021.pickup, false); assert.equal(t021.peak, 0.4974); assert.equal(t021.hold, 0.387);
  assert.equal(d.rows.filter((r) => !r.pickup && r.peak > 0.3).length, 3);
  assert.ok(d.rows.filter((r) => r.pickup).every((r) => r.peak > d.scoring.pickup.liftM && r.hold > d.scoring.pickup.holdS));
  assert.deepEqual(d.scoring.pickup, { liftM: 0.3, holdS: 2 });
  const missed = d.rows.filter((r) => !r.pickup).length, only = d.rows.filter((r) => r.pickup && !r.delivered).length, ok = d.rows.filter((r) => r.delivered).length;
  assert.equal(missed + only + ok, 100, 'each attempt has exactly one outcome');
  assert.ok(d.rows.every((r) => !r.delivered || r.pickup));
  assert.deepEqual(d.bins.map((b) => [b.label, b.delivered, b.attempts]), [['[−10, −5) cm', 25, 26], ['[−5, 0) cm', 9, 22], ['[0, 5) cm', 0, 31], ['[5, 10] cm', 0, 21]]);
  assert.equal(d.scoring.coreVersion, 'humanoid-skills-core/1.0.0');
  assert.deepEqual(d.scoring.target, { centerXm: -1.05, centerYm: -0.7, halfWidthXm: 0.25, halfWidthYm: 0.25, tiltToleranceDeg: 10, dwellS: 0.5 });
  // Minimal: no runner, timings, reasons, file paths or other metadata from the ops file.
  const text = JSON.stringify(d);
  for (const k of ['runner', 'wallMs', 'timing', 'reasons', 'finalBox', 'ops/', 'source', 'modelSha256', 'policySha256']) assert.ok(!text.includes(k), k);
  assert.deepEqual(Object.keys(d.rows[0]).sort(), ['delivered', 'failed', 'fell', 'friction', 'hold', 'id', 'mass', 'peak', 'pickup', 'tilt', 'x', 'y']);
});

test('delivery batch: tampering, version drift and a wrong seed are refused, never bypassed', () => {
  const text = read(DELIVERY_BATCH);
  const p = JSON.parse(read('simulators/assets/humanoid-skills/provenance.json'));
  const data = JSON.parse(text);
  const edited = structuredClone(data); edited.rows[0].delivered = !edited.rows[0].delivered;
  assert.throws(() => deliveryProjection({ text: JSON.stringify(edited), provenance: p }), /digest/);
  assert.throws(() => deliveryProjection({ text, provenance: { ...p, codeSha256: '0'.repeat(64) } }), /code|provenance|hash/i);
  assert.throws(() => deliveryProjection({ text, provenance: { ...p, modelSha256: 'f'.repeat(64) } }), /model|provenance|hash/i);
});

test('five-position preset: same Y, mass and friction; all pick up; only −10 and −5 cm deliver', () => {
  const preset = JSON.parse(read('simulators/assets/humanoid-skills/preset-x-offsets.json'));
  const runs = preset.runs.map((r) => r.run);
  assert.ok(runs.every((r) => r.inputs.offsetYcm === 0 && r.inputs.massKg === 0.6 && r.inputs.friction === 0.6));
  assert.ok(runs.every((r) => r.outcome.pickup.passed));
  assert.deepEqual(runs.filter((r) => r.outcome.delivery.passed).map((r) => r.inputs.offsetXcm), [-10, -5]);
  const bins = deliveryProjection().bins;
  const zero = bins.findIndex((b) => 0 >= b.from && (b.closed ? 0 <= b.to : 0 < b.to));
  assert.equal(zero, 2, 'X = 0 sits in the third bin');
});

test('landing: compact list after the G1 workcell and Asimov, nav link, no challenge code or data loaded', () => {
  const d = dom('simulators/index.html');
  const ids = [...d.querySelectorAll('main section[id]')].map((s) => s.id);
  assert.ok(ids.indexOf('robot-labs') < ids.indexOf('challenges') && ids.indexOf('challenges') < ids.indexOf('skills-lab'), ids.join(','));
  assert.ok(ids.indexOf('workcell-planning') < ids.indexOf('challenges'));
  const nav = [...d.querySelectorAll('nav.simulator-jumps a')].map((a) => a.getAttribute('href'));
  assert.deepEqual(nav.slice(0, 4), ['#workcell-planning', '#robot-labs', '#challenges', '#skills-lab']);
  const links = [...d.querySelectorAll('#challenges a')].map((a) => a.getAttribute('href'));
  assert.deepEqual(links, CHALLENGES.map(challengeUrl));
  const html = read('simulators/index.html');
  assert.ok(!/challenges\/(delivery|gripper|dispatch|flow|content)\.js/.test(html) && !html.includes('data-chl-data'));
  assert.equal(d.querySelector('#challenges').outerHTML.replace(/\s+/g, ' ').length < 4000, true, 'compact');
  assert.equal(renderChallengeIndex().includes('id="challenges"'), true);
});

for (const c of CHALLENGES) {
  test(`lab ${c.lab}: static section inside the lab root, guide link, own assets only`, () => {
    const path = `simulators/labs/${c.lab}/index.html`;
    const d = dom(path), html = read(path);
    const section = d.getElementById('challenge');
    assert.ok(section && section.dataset.challenge === c.id);
    const profile = workbenchProfiles.find((p) => p.id === c.labId);
    assert.ok(section.closest(profile.root.split(' ').at(-1)), 'inside the workbench root, so it becomes the Challenge tab');
    assert.equal(d.querySelectorAll('[data-challenge]').length, 1);
    assert.ok(section.textContent.includes(c.title) && section.textContent.includes('Do it by hand') && section.textContent.includes('Evidence limits'));
    assert.ok(d.querySelector(`#guide-${c.labId} a[href="#challenge"]`)?.textContent === 'Try the challenge');
    assert.match(html, new RegExp(`/simulators/assets/challenges/${c.id}\\.js\\?v=[0-9a-f]{10}`));
    assert.match(html, /\/simulators\/assets\/challenges\/challenge\.css\?v=[0-9a-f]{10}/);
    assert.ok(d.querySelector(`[data-sim-quick="${c.labId}"]`), 'quick start kept');
    assert.ok(!/<script(?![^>]*type="(application\/json|module)")[^>]*>[^<]+<\/script>/.test(section.outerHTML), 'no inline executable script');
  });
}

test('lab humanoid-skills: static results kept; recorded tables and data readable without JavaScript', () => {
  const d = dom('simulators/labs/humanoid-skills/index.html');
  assert.ok(d.getElementById('recorded-results'), 'static G1 results marker kept');
  const data = JSON.parse(d.querySelector('[data-chl-data]').textContent);
  assert.deepEqual(data.counts, deliveryProjection().counts);
  assert.equal(data.rows.length, 100);
  const tables = [...d.querySelectorAll('#challenge table')];
  assert.match(tables[0].textContent, /Missed pickup\s*7 of 100/);
  assert.match(tables[0].textContent, /Accepted delivery\s*34 of 100/);
  assert.equal(tables.at(-1).querySelectorAll('tbody tr').length, 100);
  assert.equal(renderChallengeSection('humanoid-skills').includes('ops/'), false);
});

test('labs without a challenge are untouched by it', () => {
  for (const lab of ['pinocchio', 'pythonrobotics', 'asimov-1', 'humanoid-workcell']) {
    const html = read(`simulators/labs/${lab}/index.html`);
    assert.ok(!html.includes('id="challenge"') && !html.includes('/challenges/') && !html.includes('Try the challenge'), lab);
  }
});

// ---- Pair rule (Codex review of 673d88a5): isolate X; count only the five recordings and unpushed fresh runs. ----
const preset = JSON.parse(read('simulators/assets/humanoid-skills/preset-x-offsets.json'));
const target = core.normalizeTarget({});
const slotOf = (key, x, over = {}) => {
  const r = preset.runs.find((p) => p.run.inputs.offsetXcm === x).run;
  return structuredClone({ key, id: `preset:${x}`, kind: 'recorded', label: `Recorded X ${x}`, inputs: r.inputs, target: r.target, push: r.push ?? null, outcome: r.outcome, ...over });
};
const withInputs = (s, patch) => ({ ...s, inputs: { ...s.inputs, ...patch } });

test('pair rule: the recorded −5/0 pair passes in either order; same-outcome pairs fail as valid experiments', () => {
  assert.equal(pairVerdict(slotOf('a', -5), slotOf('b', 0), target).state, 'pass');
  assert.equal(pairVerdict(slotOf('a', 10), slotOf('b', -10), target).state, 'pass');
  assert.equal(pairVerdict(slotOf('a', -10), slotOf('b', -5), target).state, 'fail');
  assert.equal(pairVerdict(slotOf('a', 0), slotOf('b', 10), target).state, 'fail');
  assert.ok(sameTarget(slotOf('a', 0).target, target));
});

test('pair rule: runs that differ in Y, mass or friction, or share X, are unmatched and never pass', () => {
  for (const [patch, word] of [[{ offsetYcm: 3 }, 'Y offset'], [{ massKg: 0.7 }, 'box mass'], [{ friction: 0.4 }, 'friction']]) {
    const v = pairVerdict(slotOf('a', -5), { ...withInputs(slotOf('b', 0), patch), kind: 'fresh', id: 'fresh:1' }, target);
    assert.equal(v.state, 'unmatched', word); assert.match(v.message, new RegExp(word));
  }
  assert.equal(pairVerdict(slotOf('a', -5), { ...slotOf('b', -5), kind: 'fresh', id: 'fresh:1' }, target).state, 'unmatched');
});

test('pair rule: pushed, imported, recomputed, unlisted, failed and edited-target runs are refused with a reason', () => {
  const pushed = { startS: 3, durationS: 0.2, forceN: 40, directionDeg: 0 };
  const cases = [
    [{ kind: 'fresh', id: 'fresh:1', push: pushed }, /push applied/],
    [{ kind: 'push', id: 'push:push:1' }, /push test/],
    [{ kind: 'push', id: 'push:control:1', push: null }, /push test/],
    [{ kind: 'file', id: 'file:1' }, /loaded from a file/],
    [{ kind: 'recomputed', id: 'batch:3:1' }, /batch attempt recomputed/],
    [{ kind: 'recorded', id: 'file:1' }, /cannot verify|loaded from a file|five recorded/],
    [{ kind: 'mystery', id: 'x' }, /cannot verify/],
    [{ target: { ...target, halfWidthXm: 0.5 } }, /edited target/],
    [{ outcome: { ...slotOf('b', 0).outcome, status: 'cancelled', scored: false } }, /calculation problem/],
  ];
  for (const [over, re] of cases) {
    const v = pairVerdict(slotOf('a', -5), { ...slotOf('b', 0), ...over }, target);
    assert.equal(v.state, 'invalid', JSON.stringify(over).slice(0, 60)); assert.match(v.message, re);
  }
  assert.equal(pairVerdict(slotOf('a', -5), { ...slotOf('b', 0), kind: 'live', outcome: null }, target).state, 'busy');
  assert.equal(pairVerdict(slotOf('a', -5), null, target).state, 'missing');
  // A matched, unpushed fresh run with the default target counts.
  assert.equal(pairVerdict(slotOf('a', -5), { ...slotOf('b', 0), kind: 'fresh', id: 'fresh:2' }, target).state, 'pass');
});

test('Take away threshold: only whole numbers from 1 to 100; anything else blocks the brief', () => {
  for (const ok of ['1', '34', '90', '100', ' 56 ']) assert.equal(thresholdCheck(ok, 100).ok, true, ok);
  for (const bad of ['', '0', '101', '12.5', '-3', '1e2', 'abc', null]) { const t = thresholdCheck(bad, 100); assert.equal(t.ok, false, String(bad)); assert.match(t.message, /whole number from 1 to 100/); }
});

// ---- Gripper rules: read the engine record; never award stale, edited, changed-load or over-limit trials. ----
import { summarize, classify, liftText } from '../simulators/assets/challenges/gripper-rules.js';
import { init as rapierInit, simulate as rapierSim } from '../simulators/assets/rapier/physics.js';
import { byLab as challengeByLab } from '../simulators/assets/challenges/content.js';

test('gripper: the two conditions from the lab code give the brief values; only friction differs', async () => {
  await rapierInit();
  const c = challengeByLab('rapier');
  const [firm, slip] = c.conditions.map(([, , friction]) => summarize(rapierSim({ ...c.fixed, friction })));
  assert.ok(firm.ok && slip.ok);
  assert.equal(firm.cubeLiftMm.toFixed(2), '179.53'); assert.equal(firm.held, true);
  assert.equal(slip.cubeLiftMm.toFixed(2), '-0.07'); assert.equal(slip.held, false);
  for (const s of [firm, slip]) for (const v of [s.fingerRiseLeftMm, s.fingerRiseRightMm]) assert.ok(Math.abs(v - 180) < 1, v);
  assert.equal(liftText(slip.cubeLiftMm), '≈0 mm, slight settling');
  assert.equal(liftText(firm.cubeLiftMm), '179.5 mm');
  assert.ok(firm.windowMinContactN > 0.01 && slip.windowMinContactN <= 0.01);
  assert.deepEqual(classify(slip, c, { slipperyDone: false }), { kind: 'condition', id: 'slippery', label: 'Slippery' });
});

test('gripper: any friction that holds within the limit solves; 0.25 misses; over-limit, changed load and early trials do not count', async () => {
  await rapierInit();
  const c = challengeByLab('rapier');
  const run = (p) => summarize(rapierSim({ ...c.fixed, ...p }));
  for (const f of [0.26, 0.3, 0.35]) assert.equal(classify(run({ friction: f }), c, { slipperyDone: true }).kind, 'solved', String(f));
  assert.equal(classify(run({ friction: 0.25 }), c, { slipperyDone: true }).kind, 'attempt');
  assert.equal(classify(run({ friction: 0.5 }), c, { slipperyDone: true }).kind, 'over');
  assert.equal(classify(run({ friction: 0.3 }), c, { slipperyDone: false }).kind, 'early');
  const heavy = classify(run({ friction: 0.3, mass: 1 }), c, { slipperyDone: true });
  assert.equal(heavy.kind, 'changed'); assert.deepEqual(heavy.changed, ['mass']);
  assert.deepEqual(classify(run({ friction: 0.3, force: 20 }), c, { slipperyDone: true }).changed, ['force']);
});

test('gripper: stale, missing and malformed records are refused, distinguishing a calculation problem from a failed grip', async () => {
  await rapierInit();
  const rec = rapierSim({ mass: 0.5, friction: 0.3, force: 10, offset: 0 });
  assert.equal(summarize(null).stale, true);
  const stale = summarize(rec, { mass: 0.5, friction: 0.31, force: 10, offset: 0 });
  assert.equal(stale.ok, false); assert.equal(stale.stale, true);
  assert.equal(summarize(rec, { mass: 0.5, friction: 0.3, force: 10, offset: 0 }).ok, true);
  for (const broken of [{ ...rec, frames: [] }, { ...rec, held: 'yes' }, { ...rec, end: rec.end + 5 }, { ...rec, params: { ...rec.params, mass: NaN } }, { ...rec, frames: rec.frames.map((f, i) => (i === 10 ? { ...f, lift: NaN } : f)) }]) {
    const s = summarize(broken); assert.equal(s.ok, false); assert.match(s.message, /calculation problem/);
  }
});
