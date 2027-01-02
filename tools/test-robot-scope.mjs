import './test-digit-field.mjs';
// Deployments by robot type (16 Dec 2026). node --no-warnings --test tools/test-robot-scope.mjs
// Uses the repository snapshots and, for the Veho pilot, a synthetic atlas case in memory that is never published.
import test from 'node:test';
import './deployment-graphics/tests.mjs';
import assert from 'node:assert/strict';
import { buildRobotScope, classTableProblems, filterRobotScope, robotScopeProblems } from '../server/src/deployments/robot-scope.js';
import { buildFromRepository, robotScopeInputs } from './export-robot-scope.mjs';
import { renderRobotScopePage, renderRobotScopeSection, caseRobotTypeHtml } from './robot-scope-view.mjs';
import { otherRobotsModel, renderLanding, renderModelPage } from './other-robots-view.mjs';
import { publicCases } from '../server/src/public/cases.js';

test('a customer-assistance source term uses the existing interaction filter without inventing hardware or a new task key', () => {
  const inputs = robotScopeInputs();
  const cases = publicCases([{
    record_id: 'fx_rec_assistance', deployment_id: 'fx_dep_assistance',
    organization_id: 'org_test_assistance', organization_name: 'Fictional Test Shop', organization_role: 'customer_operator',
    organization_country: 'Spain', country: 'Spain', sector: 'Retail',
    manufacturer: 'Not confirmed', robot_model: 'Test humanoid; hardware unidentified', robot_version: 'Not confirmed',
    task_category: 'customer_assistance', operational_status: 'unresolved', verification_status: 'partner_reported',
    source_title: 'Fictional developer-reported demonstration', source_url: 'https://example.com/test-assistance',
    source_publisher: 'Fictional developer', publication_date: '2026-12-01',
  }]);
  const options = {
    ...inputs, cases, graphRecords: [], robotPages: new Map(), atlas: { ...inputs.atlas, cases: [] },
    classes: { contract: 'whyhumanoid/deployment-robot-classes@1', entries: [{
      manufacturer: '', model: 'Test humanoid; hardware unidentified', class: 'humanoid', family: 'humanoid',
      other_robots_model_id: null, basis: 'Fictional recorded description only; hardware remains unidentified.', review_state: 'reviewed',
    }] },
  };
  const result = buildRobotScope(options);
  assert.deepEqual(robotScopeProblems(result), []);
  const entry = filterRobotScope(result, { scope: 'humanoid', task: 'interact' }).entries.find((e) => e.entry_id === 'fx_dep_assistance');
  assert(entry);
  assert.deepEqual(entry.tasks, [{ key: 'interact', label: 'Guide and interact', match: 'crosswalk' }]);
  assert.equal(entry.status.key, 'unc');
  assert(entry.robots.every((r) => r.page === null && r.other_robots_model_id === null));
  assert.deepEqual(cases[0].tasks, ['Customer assistance']);
  for (const [task, expected] of [
    ['Production automation', []], ['Inventory scanning', ['inspect']], ['Industrial inspection', ['inspect']],
    ['Last mile delivery', ['deliver']], ['Crop treatment', ['cultivate']], ['Vineyard weeding', ['cultivate']],
    ...['Metal finishing', 'Fruit harvesting', 'Meal preparation', 'Overhead drilling', 'Surgical assistance'].map((t) => [t, ['manipulate']]),
  ]) {
    const sample = { ...options, cases: structuredClone(cases) };
    sample.cases[0].tasks = [task];
    const snapshot = buildRobotScope(sample);
    assert.deepEqual(robotScopeProblems(snapshot), []);
    const found = snapshot.entries.find((e) => e.entry_id === 'fx_dep_assistance');
    assert.deepEqual(found.tasks.map((t) => t.key), expected);
    assert.deepEqual(sample.cases[0].tasks, [task]);
  }
  const unknown = { ...options, cases: structuredClone(cases) };
  unknown.cases[0].tasks = ['Unmapped fictional task'];
  assert(robotScopeProblems(buildRobotScope(unknown)).some((message) => message.includes('Invalid task')));
});

// A synthetic case shaped like the Veho pilot (WP-20261216-veho-spot-delivery-01), for tests only.
const synthetic = {
  case_id: 'OR-C-TEST-SPOT-DELIVERY', title: 'Test operator: Spot parcel delivery pilot', operator: 'Test operator', site: null, country: 'United States',
  model_ids: ['OR-M-BD-SPOT'], families: ['drones-delivery'], task: 'deliver', sector: 'logistics', status: 'pilot', control_mode: null,
  evidence_origin: 'maker', reported_date: '2026-12-15', existing_deployment_url: null, description: 'Synthetic test case.',
  humanoid_coexistence: { kind: 'none_reported', note: 'No humanoid reported in the sources.', humanoid_path: null },
  sources: [{ url: 'https://example.com/test', title: 'Test', publisher: 'Test', published_at: '2026-12-15', locator: 'test', checked_at: '2026-12-16', claim_scope: 'test' }],
  limitations: 'Synthetic test case.',
};
const withSynthetic = () => {
  const inputs = robotScopeInputs();
  inputs.atlas = { ...inputs.atlas, cases: [...inputs.atlas.cases, synthetic] };
  return inputs;
};

test('the class table is valid and every entry still matches a recorded robot', () => {
  const inputs = robotScopeInputs();
  assert.deepEqual(classTableProblems(inputs.classes, { orModelIds: new Set(inputs.atlas.models.map((m) => m.model_id)) }), []);
  const s = buildFromRepository();
  assert.deepEqual(s.unused_classes, []);
  assert.deepEqual(robotScopeProblems(s), []);
});

test('All robots counts each case once; Humanoids and Other robots overlap only through cases in both', () => {
  const s = buildFromRepository();
  const { all, humanoid, other, both, not_established: none } = s.counts;
  assert.equal(humanoid + other - both + none, all);
  assert.equal(s.counts.deployment_cases + s.counts.other_robots_cases, all);
  // GXO: a humanoid Deployments case whose Other Robots case documents the AMRs alongside.
  const gxo = s.entries.find((e) => e.path === '/deployments/agility-digit-gxo-spanx/');
  assert.deepEqual(gxo.scopes, ['humanoid', 'other']);
  assert.equal(gxo.other_robots_cases[0].case_id, 'OR-C-GXO-SPANX-DIGIT-AMR');
  assert(!s.entries.some((e) => e.entry_id === 'OR-C-GXO-SPANX-DIGIT-AMR'));
});

test('a class needs a documented basis or a reviewed reading; a maker alone never decides it', () => {
  const s = buildFromRepository();
  // Midea MIRO: reviewed programme family industrial_robot, not a humanoid by name.
  assert.deepEqual(s.entries.find((e) => e.path === '/deployments/midea-jingzhou-2025/').scopes, ['other']);
  // A maker-only record stays without a type.
  const maker = s.entries.find((e) => e.path === '/deployments/robotera-sf-chengdu/');
  assert.deepEqual(maker.scopes, []);
  for (const e of s.entries) for (const b of e.class_basis) assert.equal(b.evidence, b.basis === 'reviewed_class' ? 'reading' : 'documented');
  // An unknown recorded robot is not guessed even if its name resembles a classified one.
  const inputs = robotScopeInputs();
  const s2 = buildRobotScope({ ...inputs, classes: { ...inputs.classes, entries: [] } });
  assert(s2.counts.not_established > s.counts.not_established);
});

test('Deliver finds the delivery pilot and its linked Spot model, as a pilot, without changing Spot', () => {
  const inputs = withSynthetic();
  const s = buildRobotScope(inputs);
  const deliver = filterRobotScope(s, { scope: 'other', task: 'deliver' });
  const e = deliver.entries.find((x) => x.entry_id === synthetic.case_id);
  assert(e, 'the delivery pilot is in Other robots under Deliver');
  assert.equal(e.status.key, 'pilot');
  assert.equal(e.status.as_recorded, 'Pilot');
  assert.deepEqual(e.robots.map((r) => r.other_robots_model_id), ['OR-M-BD-SPOT']);
  assert.equal(e.robots[0].page, '/other-robots/models/bd-spot/');
  assert.deepEqual(e.families, ['legged-inspection', 'drones-delivery']);
  // The Spot model keeps its own tasks and availability; Deliver comes from the case and is labelled so.
  const spot = inputs.atlas.models.find((m) => m.model_id === 'OR-M-BD-SPOT');
  assert.deepEqual(spot.tasks, ['inspect']);
  const m = otherRobotsModel(inputs.atlas, { registry: {} });
  assert.deepEqual(m.caseTasksOf('OR-M-BD-SPOT'), ['deliver']);
  const landing = renderLanding(m, { legacyCounts: { total: 0, other: 0, edu: 0 }, head: '' });
  const card = landing.match(/<li class="orx-card"[^>]*data-tasks="([^"]*)"[^>]*>\s*<p class="orx-card-k">Boston Dynamics<\/p>\s*<h3 class="orx-card-t"><a href="[^"]*">Spot<\/a>/);
  assert(card && card[1].split(' ').includes('deliver'), 'Spot is findable under Deliver');
  assert.match(landing, /Deliver · in a case/);
  const page = renderModelPage(m, m.modelsById.get('OR-M-BD-SPOT'));
  assert.match(page, /Tasks in documented cases/);
  assert.match(page, /not a maker task, capability or availability/);
  assert.doesNotMatch(page, /<dt>Availability<\/dt><dd>[^<]*Deliver/);
});

test('pages: three entries, filters hidden without JavaScript, links both ways, provenance stated', () => {
  const s = buildFromRepository();
  const section = renderRobotScopeSection(s);
  for (const p of ['/deployments/all-robots/', '/deployments/humanoids/', '/deployments/other-robots/']) assert(section.includes(`href="${p}"`));
  assert.match(section, /cover the \d+ Deployments cases only/);
  const other = renderRobotScopePage(s, 'other');
  assert.match(other, /<form class="dc-filters" id="rs-filters" hidden/);
  for (const name of ['task', 'family', 'sector', 'country', 'status']) assert(other.includes(`<select name="${name}">`));
  assert.equal((other.match(/<li class="dc rs-item"/g) ?? []).length, s.counts.other);
  assert(other.includes('href="/other-robots/cases/#OR-C-WALMART-ZIPLINE-HOME-DELIVERY"'));
  assert.match(other, /Where these cases come from/);
  const gf = s.entries.find((e) => e.path === '/deployments/bd-spot-gf-inspection-program/');
  const line = caseRobotTypeHtml(gf);
  assert(line.includes('/deployments/other-robots/#bd-spot-gf-inspection-program'));
  assert(line.includes('/other-robots/models/bd-spot/'));
  assert(line.includes('/other-robots/cases/#OR-C-GF-SPOT-INSPECTION'));
});

test('a family-level relation keeps the humanoid class but never links a generation page (GXO/SPANX names Digit only)', () => {
  const inputs = robotScopeInputs();
  const s = buildRobotScope(inputs);
  const gxo = s.entries.find((e) => e.path === '/deployments/agility-digit-gxo-spanx/');
  assert(gxo.scopes.includes('humanoid'));
  assert(gxo.class_basis.some((b) => b.basis === 'catalogue_family' && b.evidence === 'documented'));
  assert(!gxo.class_basis.some((b) => b.basis === 'catalogue_relation'));
  assert(!gxo.robots.some((r) => r.page?.startsWith('/humanoids/')), 'no Digit generation page is attributed');
  // Every humanoid page any entry links comes from a model-level relation of one of its own records.
  const byRecord = new Map(inputs.graphRecords.map((g) => [g.record_id, g]));
  for (const c of inputs.cases) {
    const e = s.entries.find((x) => x.entry_id === c.id);
    const allowed = new Set(c.record_ids.map((id) => byRecord.get(id)).filter((g) => g?.level === 'model').map((g) => inputs.robotPages.get(g.robot)?.path));
    for (const r of e.robots) if (r.page?.startsWith('/humanoids/')) assert(allowed.has(r.page), `${e.path} links ${r.page} without a model-level relation`);
  }
});

test('the reader rejects extra or mistyped fields in every nested structure', () => {
  const s = buildFromRepository();
  const at = (fn) => { const x = structuredClone(s); fn(x); return robotScopeProblems(x); };
  const withRobot = s.entries.findIndex((e) => e.robots.length && e.class_basis.length && e.tasks.length && e.deployment_case);
  const withOr = s.entries.findIndex((e) => e.other_robots_cases.length);
  const mutations = {
    'robots[0].private_notes': (x) => { x.entries[withRobot].robots[0].private_notes = 'x'; },
    'robots[0].page type': (x) => { x.entries[withRobot].robots[0].page = 5; },
    'class_basis[0] extra': (x) => { x.entries[withRobot].class_basis[0].note = 'x'; },
    'tasks[0] extra': (x) => { x.entries[withRobot].tasks[0].note = 'x'; },
    'status extra': (x) => { x.entries[withRobot].status.note = 'x'; },
    'deployment_case extra': (x) => { x.entries[withRobot].deployment_case.site = 'x'; },
    'deployment_case records type': (x) => { x.entries[withRobot].deployment_case.records = '3'; },
    'other_robots_cases extra': (x) => { x.entries[withOr].other_robots_cases[0].notes = 'x'; },
    'organisations object': (x) => { x.entries[withRobot].organisations = [{ name: 'x' }]; },
    'sources extra': (x) => { x.sources[0].internal = 'x'; },
    'sources missing': (x) => { x.sources.pop(); },
    'counts extra': (x) => { x.counts.extra = 1; },
    'unused_classes object': (x) => { x.unused_classes = [{}]; },
    'first_date free text': (x) => { x.entries[withRobot].first_date = 'soon'; },
  };
  for (const [name, fn] of Object.entries(mutations)) assert.notDeepEqual(at(fn), [], name);
});

// Card review (16 Dec 2026): short reviewed titles, names as recorded with their own statuses, every original name,
// version and source in a details element, search text unchanged, and no claim that robots of two types work together.
test('cards: reviewed short titles, names as recorded, latest recorded status and full detail without JavaScript', async () => {
  const { readFileSync } = await import('node:fs');
  const { publicCases } = await import('../server/src/public/cases.js');
  const { cardTitleProblems, CARD_TITLE_MAX } = await import('./robot-scope-view.mjs');
  const s = buildFromRepository();
  const titles = JSON.parse(readFileSync(new URL('./robot-scope-card-titles.json', import.meta.url), 'utf8'));
  assert.deepEqual(cardTitleProblems(s, titles), []);
  // A title that says more than the records, or a long card without a reviewed title, is refused.
  const bad = structuredClone(titles);
  bad.titles['/deployments/jrwest-multifunctional-railway-machinery/'] = { title: 'JR-West · Humanoid fleet', excerpts: ['JR-West', 'humanoid fleet'] };
  assert(cardTitleProblems(s, bad).some((p) => p.includes('humanoid fleet')));
  delete bad.titles['/deployments/ant-guoda-shanghai-trial/'];
  assert(cardTitleProblems(s, bad).some((p) => p.startsWith('/deployments/ant-guoda-shanghai-trial/: title of')));
  assert(s.entries.every((e) => e.title.length <= CARD_TITLE_MAX || titles.titles[e.path]));

  const rows = JSON.parse(readFileSync(new URL('../data/preview/deployments.json', import.meta.url), 'utf8')).rows;
  const ctx = { titles, cases: new Map(publicCases(rows).map((c) => [c.id, c])) };
  const page = renderRobotScopePage(s, 'all', ctx);
  const card = (id) => { const i = page.indexOf(`id="${id}"`); return page.slice(i, page.indexOf('</li><li class="dc rs-item"', i) + 5); };
  const jr = card('jrwest-multifunctional-railway-machinery');
  assert.match(jr, /<h3 class="dc-h rs-h"><a href="\/deployments\/jrwest-multifunctional-railway-machinery\/">JR-West · Railway work robots and heavy machinery<\/a><\/h3>/);
  assert.match(jr, /<p class="rs-org">Nishinihon Electric System \(JR-West Group\); West Japan Railway Company \(JR-West\)<\/p>/);
  assert.match(jr, /Latest recorded status/);
  // The summary lists the names plainly; type, evidence and status by name are in the details.
  const summary = jr.slice(0, jr.indexOf('<details'));
  assert.match(summary, /<ul class="rs-names"><li>Multifunctional railway heavy machinery<\/li><li>ZIZAI multifunctional railway heavy machinery<\/li><li>Single-arm heavy-duty railway work robot<\/li><li>Mass-production humanoid railway work robot<\/li><\/ul>/);
  assert.doesNotMatch(summary.replace(/data-text="[^"]*"/, ''), /no type|Man-Machine Synergy/);
  assert.match(summary, /Records cover different robot types and stages; joint operation is not established\./);
  assert.match(summary, /Humanoid and Other robot <span class="dim">\(inferred from recorded names\)<\/span>/);
  assert.match(summary, /<dt>Known families<\/dt>/);
  assert.doesNotMatch(summary, /Announced|vendor, unconfirmed/);
  const detail = jr.slice(jr.indexOf('<details'));
  assert.match(detail, /<b>Mass-production humanoid railway work robot<\/b> <span class="dim">by<\/span> JR-West; Man-Machine Synergy Effectors; Nippon Signal \(joint development\)<br><span class="dim">Type:<\/span> Humanoid \(reading\) · <span class="dim">Family:<\/span> Humanoids · <span class="dim">Status in its records:<\/span> Announced \(planned or agreed\)/);
  assert.match(detail, /4 names: Humanoid for 1 name, Other robot for 1 name, no type of its own for 2 names/);
    // Every original version and source stays, inside a details element that works without JavaScript.
  assert.match(jr, /<details class="dc-more rs-detail"><summary>All names, versions, sources and robot type \(5 records\)/);
  for (const v of ['Original introduced in July 2024; not the new 2026 models', 'Heavy-work single-arm type announced October 2026', 'Mass-production humanoid type announced October 2026', 'JAF Mate']) assert(jr.includes(v), v);
  // The maker string is shown once, not before each model.
  assert.equal(jr.replace(/data-text="[^"]*"/, '').split('JR-West; Man-Machine Synergy Effectors; Nippon Signal (joint development)').length - 1, 4 + 5);
  // Search still finds the case by any name as recorded, including the contract title.
  const e = s.entries.find((x) => x.path === '/deployments/jrwest-multifunctional-railway-machinery/');
  const text = jr.match(/data-text="([^"]*)"/)[1];
  for (const q of ['zizai', 'nippon signal', 'man-machine synergy effectors', 'nishinihon']) assert(text.includes(q), q);
  assert(text.includes(e.title.toLowerCase().replace(/&/g, '&amp;').replace(/'/g, '&#39;').slice(0, 60)));
  // Only public values reach a card: never a paid Deployments field.
  for (const f of ['site', 'task_description', 'metrics', 'claim_text', 'notes']) assert(!jr.includes(`data-${f}`));
});
