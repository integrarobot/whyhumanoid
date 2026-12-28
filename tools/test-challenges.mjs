// Robotics challenges (WH-CHALLENGES-20261228): copy contract, the validated G1 batch projection, and the generated
// landing list and lab sections. Browser behaviour is checked by tools/verify-challenges.mjs.
//   node --no-warnings --test tools/test-challenges.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { CHALLENGES, STAGES, UNSURE, fill, byLab, nextChallenge, challengeUrl, canonicalUrl } from '../simulators/assets/challenges/content.js';
import { deliveryProjection, renderChallengeSection, renderChallengeIndex, DELIVERY_BATCH } from './challenges-view.mjs';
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
  assert.deepEqual(d.counts, { attempts: 100, pickups: 93, delivered: 34, missed: 7, pickupOnly: 59 });
  const missed = d.rows.filter((r) => !r.pickup).length, only = d.rows.filter((r) => r.pickup && !r.delivered).length, ok = d.rows.filter((r) => r.delivered).length;
  assert.equal(missed + only + ok, 100, 'each attempt has exactly one outcome');
  assert.ok(d.rows.every((r) => !r.delivered || r.pickup));
  assert.deepEqual(d.bins.map((b) => [b.label, b.delivered, b.attempts]), [['[−10, −5) cm', 25, 26], ['[−5, 0) cm', 9, 22], ['[0, 5) cm', 0, 31], ['[5, 10] cm', 0, 21]]);
  assert.equal(d.scoring.coreVersion, 'humanoid-skills-core/1.0.0');
  assert.deepEqual(d.scoring.target, { centerXm: -1.05, centerYm: -0.7, halfWidthXm: 0.25, halfWidthYm: 0.25, tiltToleranceDeg: 10, dwellS: 0.5 });
  // Minimal: no runner, timings, reasons, file paths or other metadata from the ops file.
  const text = JSON.stringify(d);
  for (const k of ['runner', 'wallMs', 'timing', 'reasons', 'finalBox', 'ops/', 'source', 'modelSha256', 'policySha256']) assert.ok(!text.includes(k), k);
  assert.deepEqual(Object.keys(d.rows[0]).sort(), ['delivered', 'friction', 'id', 'mass', 'pickup', 'tilt', 'x', 'y']);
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
