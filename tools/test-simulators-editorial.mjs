// Simulators editorial overlay (WH-SIMULATORS-COPY-20261216-01): coverage, real control labels, built links and anchors,
// and the copy audit manifest with the hashes of every protected linked asset.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { editorialLinks, editorialProblems, HIDDEN_NATIVE_LABELS, PROFILE_GUIDE_FIELDS, renderProfileUse } from './simulators-editorial.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const { workbenchProfiles: profiles } = await import(new URL('simulators/assets/simulator-workbench-profiles.js', root));
const atlas = JSON.parse(read('data/simulators/atlas.json'));
const ed = () => JSON.parse(read('tools/simulators/editorial.json'));
const audit = JSON.parse(read('ops/simulators/copy-audit-2026-12-16.json'));
// Retain the December 16 audit and its asset hashes as an immutable baseline.
audit.routes.push(...JSON.parse(read('ops/simulators/copy-audit-2026-12-17.json')).routes);

audit.routes.push(...JSON.parse(read('ops/simulators/copy-audit-2026-12-18.json')).routes);

test('the overlay covers every lab adapter, profile, setup guide and pathway with valid controls', () => {
  assert.deepEqual(editorialProblems(ed(), { atlas, profiles }), []);
});

test('36 profiles have help and the seven added on 2026-12-17 have a complete practical guide', () => {
  const e = ed();
  assert.equal(Object.keys(e.profiles).length, 36);
  for (const slug of ['rapier', 'lerobot', 'pythonrobotics', 'pinocchio', 'rerun', 'differentialequations-jl', 'openmodelica']) {
    const html = renderProfileUse(e, slug);
    for (const [field, label] of PROFILE_GUIDE_FIELDS) {
      assert.ok(e.profiles[slug].guide?.[field], `${slug}: ${field}`);
      assert.ok(html.includes(`<dt>${label}</dt>`), `${slug}: ${label} is rendered`);
    }
  }
  delete e.profiles.rerun.guide.limit;
  assert.match(editorialProblems(e, { atlas, profiles }).join('\n'), /profiles\.rerun: guide\.limit is required/);
});

test('the validator rejects hidden native buttons, invented controls, missing coverage and house-style breaks', () => {
  const broken = (mutate) => { const e = ed(); mutate(e); return editorialProblems(e, { atlas, profiles }).join('\n'); };
  assert.match(broken((e) => { e.labs.palletizing.steps[0] = { text: 'Press Play sequence.', controls: ['Play sequence'] }; }), /hidden native button/);
  assert.match(broken((e) => { e.labs.asimov.steps[0].text += ' Then press Run policy.'; }), /names hidden "Run policy"/);
  assert.match(broken((e) => { e.labs.uaibot.steps[0] = { text: 'Press Teleport arm.', controls: ['Teleport arm'] }; }), /not a label of this lab/);
  assert.match(broken((e) => { delete e.labs.newton; }), /labs: missing newton/);
  assert.match(broken((e) => { delete e.profiles.mujoco; }), /profiles: missing mujoco/);
  assert.match(broken((e) => { delete e.recipes['isaac-lab']; }), /recipes: missing isaac-lab/);
  assert.match(broken((e) => { e.profiles.drake.role = e.profiles.mujoco.role; }), /repeats another profile/);
  assert.match(broken((e) => { e.landing.try = 'A guaranteed result — always.'; }), /house style/);
  assert.ok(HIDDEN_NATIVE_LABELS.includes('Play trace'));
});

test('every internal link of the overlay resolves to a built page and anchor', () => {
  for (const href of editorialLinks(ed())) {
    const [withQuery, hash] = href.split('#');
    const path = withQuery.split('?')[0];
    const file = `${path.replace(/^\//, '')}${path.endsWith('/') ? 'index.html' : ''}`;
    assert.ok(existsSync(new URL(file, root)), `${href}: no built page`);
    if (hash) assert.match(read(file), new RegExp(`id="${hash}"`), `${href}: no anchor`);
  }
});

test('lab guides and quick starts are rendered outside the workbench roots, once each', () => {
  const landing = read('simulators/index.html');
  for (const id of ['g1', 'asimov', 'physical', 'guided', 'calvin', 'ramp', 'newton']) assert.equal(landing.split(`data-sim-guide="${id}"`).length, 2, id);
  for (const [page, id] of [['uaibot', 'uaibot'], ['bambot', 'bambot'], ['reachy', 'reachy'], ['native', 'native'], ['rwm-lite', 'forecast'], ['palletizing-flow', 'palletizing'], ['manipulation-runs', 'manipulation'], ['asimov-1', 'asimov'], ['humanoid-workcell', 'g1']]) {
    const html = read(`simulators/labs/${page}/index.html`);
    assert.equal(html.split(`data-sim-guide="${id}"`).length, 2, page);
    assert.equal(html.includes(`data-sim-quick="${id}"`), page !== 'humanoid-workcell', `${page}: quick start`);
  }
});

test('the audit manifest lists every generated /simulators route and the protected assets keep their bytes', () => {
  const built = new Set(atlas.simulators.map((s) => `/simulators/${s.slug}/`));
  for (const r of audit.routes) assert.ok(existsSync(new URL(`${r.route.slice(1)}index.html`, root)), r.route);
  for (const p of built) assert.ok(audit.routes.some((r) => r.route === p), `${p} missing from the manifest`);
  for (const r of ['/simulators/', '/simulators/recipes/', '/simulators/pathways/', '/simulators/compare/', '/simulators/compare/isaac-sim-vs-genesis/', '/simulators/builder/']) assert.ok(audit.routes.some((x) => x.route === r), r);
  assert.ok(audit.routes.every((r) => r.verdict && r.source.length));
  assert.ok(audit.protectedAssets.some((a) => /robot-simulator-builder-.*\.zip$/.test(a.path)));
  for (const a of audit.protectedAssets) {
    const bytes = readFileSync(new URL(a.path.slice(1), root));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), a.sha256, a.path);
  }
});
