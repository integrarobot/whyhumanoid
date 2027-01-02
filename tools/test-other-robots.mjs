// Other Robots atlas (Javier, 1 Dec 2026): contract, validator and exporter tests on synthetic rows held in memory
// (tools/fixtures/other-robots/synthetic.mjs). Nothing here is written to data/ or published.
//   node --no-warnings --test tools/test-other-robots.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEADERS, TABS, buildOtherRobotsSnapshot, otherRobotsProblems, placeNames, readOtherRobots, snapshotProblems } from '../server/src/other-robots/atlas.js';
import * as geo from '../server/src/search/geo.js';
import * as vocabulary from '../server/src/search/vocabulary.js';
import { otherRobotsFromExport, referenceProblems } from './export-other-robots.mjs';
import { SRC, syntheticRefs, syntheticRows, workbookOf } from './fixtures/other-robots/synthetic.mjs';

const places = placeNames(geo, vocabulary);
const refs = syntheticRefs(places);
const J = (v) => JSON.stringify(v);
const problemsOf = (rows) => {
  const tabs = readOtherRobots(workbookOf(rows));
  return [...tabs.problems, ...otherRobotsProblems(tabs, { countries: places }), ...referenceProblems(tabs, refs)];
};
const edit = (fn) => { const rows = syntheticRows(); fn(rows); return problemsOf(rows); };
const has = (list, re) => assert.ok(list.some((m) => re.test(m)), `expected a problem matching ${re}, got:\n${list.join('\n')}`);

test('the synthetic package is valid and exports only published rows', () => {
  assert.deepEqual(problemsOf(syntheticRows()), []);
  const snap = otherRobotsFromExport(workbookOf(syntheticRows()), { exportedAt: '2026-12-01T12:00:00.000Z', refs });
  assert.deepEqual(snap.counts, { families: 6, models: 2, cases: 3, providers: 1, links: 1, scenarios: 1 });
  assert.ok(!snap.models.some((m) => m.model_id === 'OR-M-003'), 'an unverified model is not published');
  assert.ok(!JSON.stringify(snap).includes('sheet_row') && !JSON.stringify(snap).includes('review_status'));
  assert.match(snap.content_sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(snapshotProblems(snap, { countries: places }), []);
});

test('a hand-edited snapshot fails its own check', () => {
  const snap = otherRobotsFromExport(workbookOf(syntheticRows()), { exportedAt: '2026-12-01T12:00:00.000Z', refs });
  const bad = structuredClone(snap);
  bad.models[0].name = 'Edited by hand';
  has(snapshotProblems(bad, { countries: places }), /differs from the one its own records produce/);
  const extra = structuredClone(snap);
  extra.models[0].price = 1;
  has(snapshotProblems(extra, { countries: places }), /fields differ from the contract/);
});

test('headers, tab titles and the six tabs are exact', () => {
  const wb = workbookOf(syntheticRows());
  wb[TABS.models][0] = [...HEADERS.models.slice(0, -1), 'STATUS'];
  has(readOtherRobots(wb).problems, /Other Robot Models: header must be exactly/);
  const missing = workbookOf(syntheticRows());
  delete missing[TABS.scenarios];
  has(readOtherRobots(missing).problems, /Other Robot Scenarios tab is absent/);
  const extra = workbookOf(syntheticRows());
  extra[TABS.links][1].push('stray');
  has(readOtherRobots(extra).problems, /values beyond the 9 contract columns/);
});

test('duplicate ids, malformed ids and unknown vocabulary fail', () => {
  has(edit((r) => r.models.push({ ...r.models[1] })), /duplicate id OR-M-002/);
  has(edit((r) => { r.models[1]['MODEL ID'] = 'OR-M-x'; }), /malformed id "OR-M-x"/);
  has(edit((r) => { r.models[1].TASKS = J(['guide']); }), /unknown TASKS value "guide"/);
  has(edit((r) => { r.models[1].FAMILIES = J(['humanoids']); }), /unknown FAMILIES value "humanoids"/);
  has(edit((r) => { r.cases[1].STATUS = 'deployed'; }), /unknown STATUS "deployed"/);
  has(edit((r) => { r.providers[0].ROLES = J(['reseller']); }), /unknown ROLES value "reseller"/);
  has(edit((r) => r.families.pop()), /family drones-delivery is missing or not published/);
});

test('lists are strict JSON; unknown is empty, never a default', () => {
  has(edit((r) => { r.models[1].TASKS = 'manipulate'; }), /TASKS is not strict JSON/);
  has(edit((r) => { r.models[1].TASKS = J({ a: 1 }); }), /TASKS must be a JSON array/);
  has(edit((r) => { r.models[1].TASKS = '[]'; }), /TASKS needs at least 1 value/);
  // An empty cell is null, and the snapshot keeps it null (no zero, no default).
  const snap = otherRobotsFromExport(workbookOf(syntheticRows()), { exportedAt: '2026-12-01T12:00:00.000Z', refs });
  const arm = snap.models.find((m) => m.model_id === 'OR-M-002');
  assert.equal(arm.availability, null);
  assert.equal(arm.control_mode, null);
  assert.equal(arm.capabilities, null);
});

test('malformed nested shapes give located problems, never a crash (Codex regression, 1 Dec 2026)', () => {
  const nested = [
    (r) => { r.models[0]['HUMANOID RELATIONSHIP'] = J({ kind: 'coexistence_documented', note: 'x', case_ids: { bad: true } }); },
    (r) => { r.models[0]['HUMANOID RELATIONSHIP'] = J({ kind: 'alternative_for_task', note: 'x', case_ids: 'OR-C-001' }); },
    (r) => { r.models[0]['COMMERCIAL TERMS'] = J([null, 7, { terms: { a: 1 }, as_of: 2026, source_url: 5 }]); },
    (r) => { r.models[0].SOURCES = J([{ ...SRC, title: { a: 1 }, published_at: 2025, checked_at: 20261201 }]); },
    (r) => { r.cases[0]['HUMANOID COEXISTENCE'] = J({ kind: 'documented', note: ['x'], humanoid_path: { a: 1 } }); },
    (r) => { r.providers[0]['PROJECT EVIDENCE'] = J([[], { text: 1 }]); },
    (r) => { r.scenarios[0].STEPS = J([null, [], { task: 1, actor: [] }, { task: 't', actor: { kind: 'person', label: { a: 1 }, extra: 1 }, handoff: {} }]); },
    (r) => { r.scenarios[0]['RELATED IDS'] = J([{ a: 1 }, 3]); },
  ];
  for (const [i, fn] of nested.entries()) {
    let out;
    assert.doesNotThrow(() => { out = edit(fn); }, `case ${i + 1} crashed`);
    assert.ok(out.length > 0, `case ${i + 1} reported nothing`);
    assert.ok(out.every((m) => /^Other Robot \w+ row \d+/.test(m) || /^Other Robot \w+ OR-/.test(m)), `case ${i + 1} has a problem without a locator:\n${out.join('\n')}`);
  }
  has(edit(nested[0]), /OR-M-001\): HUMANOID RELATIONSHIP case_ids must be a JSON list/);
  has(edit(nested[3]), /source 1: title is required/);
  has(edit(nested[3]), /source 1: published_at must be a real/);
  has(edit(nested[6]), /STEP 4: actor label is required/);
  has(edit(nested[6]), /STEP 4: handoff is empty; use null/);
});

test('documented coexistence needs a case that documents it for this model (Codex regression, 1 Dec 2026)', () => {
  // The case exists and is in operation, but reports no humanoid.
  has(edit((r) => { r.cases[0]['HUMANOID COEXISTENCE'] = J({ kind: 'none_reported', note: null, humanoid_path: null }); }), /case OR-C-001 does not document coexistence with a humanoid \(its kind is none_reported\)/);
  // The case documents a humanoid, but for another model.
  has(edit((r) => { r.models[1]['HUMANOID RELATIONSHIP'] = J({ kind: 'coexistence_documented', note: 'x', case_ids: ['OR-C-001'] }); }), /OR-M-002\): HUMANOID RELATIONSHIP case OR-C-001 does not name this model/);
  // Announced or research arrangements do not upgrade a relationship.
  for (const status of ['announced', 'research']) has(edit((r) => { r.cases[0].STATUS = status; }), new RegExp(`case OR-C-001 is ${status}; documented coexistence needs a pilot or an operation`));
  // A conceptual case never documents coexistence either.
  has(edit((r) => { r.cases[0]['HUMANOID COEXISTENCE'] = J({ kind: 'conceptual', note: 'Could work together.' }); }), /does not document coexistence/);
  // An unpublished case does not count.
  has(edit((r) => { r.cases[0]['REVIEW STATUS'] = 'unverified'; }), /case OR-C-001 is not a published case/);
  // Without case ids the label is refused.
  has(edit((r) => { r.models[0]['HUMANOID RELATIONSHIP'] = J({ kind: 'coexistence_documented', note: 'x' }); }), /coexistence_documented needs case_ids/);
});

test('references resolve: models, cases, pages, integrators, legacy names', () => {
  has(edit((r) => { r.cases[1]['MODEL IDS'] = J(['OR-M-003']); }), /MODEL IDS: OR-M-003 is not a published model/);
  has(edit((r) => { r.providers[0].PLATFORMS = J(['OR-M-404']); }), /PLATFORMS: OR-M-404 is not a published model/);
  has(edit((r) => { r.links[0]['TO ID OR URL'] = 'OR-P-404'; }), /TO ID OR-P-404 is not a published record/);
  has(edit((r) => { r.links[0]['TO ID OR URL'] = '/humanoids/missing/'; r.links[0].RELATION = 'related_page'; }), /\/humanoids\/missing\/ is not a current page/);
  has(edit((r) => { r.cases[0]['HUMANOID COEXISTENCE'] = J({ kind: 'documented', note: 'x', humanoid_path: '/humanoids/gone/' }); }), /humanoid_path \/humanoids\/gone\/ is not a current humanoid page/);
  has(edit((r) => { r.providers[0]['EXISTING INTEGRATOR URL'] = '/companies/not-an-integrator/'; }), /is not a provider profile of the Integrators atlas/);
  has(edit((r) => { r.models[1]['LEGACY NAME'] = 'Nobody'; }), /LEGACY NAME "Nobody" is not the exact name/);
  has(edit((r) => { r.models[1]['LEGACY NAME'] = 'Twice'; }), /names 2 legacy entries/);
  has(edit((r) => { r.models[1]['CANONICAL CATALOGUE URL'] = '/companies/example-integrator/'; }), /must be a site path \/humanoids\/<slug>\/ or \/other-robots\/<slug>\//);
  has(edit((r) => { r.models[1]['CANONICAL CATALOGUE URL'] = '/humanoids/example/'; r.models[0]['CANONICAL CATALOGUE URL'] = '/humanoids/example/'; }), /is already the page of OR-M-001/);
  assert.deepEqual(edit((r) => { r.models[1]['CANONICAL CATALOGUE URL'] = '/other-robots/legacy-entry/'; r.models[1]['LEGACY NAME'] = 'Legacy Entry'; }), []);
});

test('a Deployments case is linked, never copied; territory never comes from headquarters', () => {
  has(edit((r) => { r.cases[1]['EXISTING DEPLOYMENT URL'] = '/deployments/example-case/'; }), /leaves SITE and DESCRIPTION empty/);
  assert.deepEqual(edit((r) => { Object.assign(r.cases[1], { 'EXISTING DEPLOYMENT URL': '/deployments/example-case/', DESCRIPTION: '' }); }), []);
  has(edit((r) => { r.cases[1].DESCRIPTION = ''; }), /DESCRIPTION is required/);
  has(edit((r) => { r.providers[0]['TERRITORY BASIS'] = 'not_established'; }), /SERVICE TERRITORIES must be empty/);
  has(edit((r) => { r.providers[0]['SERVICE TERRITORIES'] = '[]'; }), /SERVICE TERRITORIES is required unless/);
  has(edit((r) => { r.providers[0]['TERRITORY BASIS'] = 'headquarters'; }), /unknown TERRITORY BASIS "headquarters"/);
  has(edit((r) => { r.providers[0]['SERVICE TERRITORIES'] = J(['Atlantis']); }), /"Atlantis" is not a reviewed country or region name/);
  assert.deepEqual(edit((r) => { r.providers[0]['SERVICE TERRITORIES'] = J(['Europe', 'United States']); }), []);
});

test('sources, URLs, dates and markup', () => {
  has(edit((r) => { r.models[1].SOURCES = '[]'; }), /SOURCES needs at least one source/);
  has(edit((r) => { r.models[1].SOURCES = J([{ ...SRC, url: 'http://example.org/' }]); }), /url must be https/);
  has(edit((r) => { r.models[1].SOURCES = J([{ ...SRC, url: 'https://example.org/?utm_source=x' }]); }), /url must be https without credentials or referral/);
  has(edit((r) => { r.models[1].SOURCES = J([{ ...SRC, checked_at: '2026-02-30' }]); }), /checked_at must be a real YYYY-MM-DD/);
  has(edit((r) => { r.models[1].SOURCES = J([{ ...SRC, extra: 1 }]); }), /unknown key extra/);
  has(edit((r) => { r.cases[1]['REPORTED DATE'] = '2025-13'; }), /REPORTED DATE must be a real/);
  has(edit((r) => { r.models[1].NAME = 'Arm <script>x</script>'; }), /NAME contains markup/);
  has(edit((r) => { r.models[1].LIMITATIONS = 'See [here](https://x.y)'; }), /LIMITATIONS contains markup/);
  has(edit((r) => { r.models[0]['COMMERCIAL TERMS'] = J([{ terms: 'Lease', source_url: 'https://example.org/t' }]); }), /as_of must be a real date \(terms are dated\)/);
});

test('scenarios: conceptual by default, documented only with a real case', () => {
  has(edit((r) => { r.scenarios[0].STATUS = 'documented'; r.scenarios[0]['RELATED IDS'] = J(['OR-M-001']); }), /a documented scenario needs a related case in pilot or operation/);
  assert.deepEqual(edit((r) => { r.scenarios[0].STATUS = 'documented'; r.scenarios[0]['RELATED IDS'] = J(['OR-C-001']); r.scenarios[0].SOURCES = J([SRC]); }), []);
  has(edit((r) => { r.scenarios[0].STEPS = J([{ task: 't', actor: { kind: 'robot_model', label: 'X', ref: 'OR-M-003' } }]); }), /actor ref OR-M-003 is not a published model/);
  has(edit((r) => { r.scenarios[0].READINESS = J(['future_proof']); }), /unknown READINESS value "future_proof"/);
  has(edit((r) => { r.scenarios[0].EXCEPTIONS = '[]'; }), /EXCEPTIONS needs at least 1 value/);
});

test('case scope: exact models and/or reviewed families; a family-only case is never model evidence (Codex, 1 Dec 2026)', async () => {
  const { caseFamilies } = await import('../server/src/other-robots/atlas.js');
  // OR-C-003 names no exact model: it is valid through its family and an existing Deployments case.
  assert.deepEqual(problemsOf(syntheticRows()), []);
  has(edit((r) => { r.cases[2].FAMILIES = '[]'; }), /OR-C-003\): MODEL IDS or FAMILIES needs at least one value/);
  has(edit((r) => { r.cases[2].FAMILIES = J(['warehouses']); }), /unknown FAMILIES value "warehouses"/);
  // Families resolve from the explicit list plus the linked models.
  const snap = otherRobotsFromExport(workbookOf(syntheticRows()), { exportedAt: '2026-12-01T12:00:00.000Z', refs });
  const models = new Map(snap.models.map((m) => [m.model_id, m]));
  assert.deepEqual(caseFamilies(snap.cases.find((c) => c.case_id === 'OR-C-002'), models), ['arms-workcells', 'mobile-manipulators']);
  assert.deepEqual(caseFamilies(snap.cases.find((c) => c.case_id === 'OR-C-003'), models), ['transport-logistics']);
  assert.deepEqual(snap.cases.find((c) => c.case_id === 'OR-C-003').model_ids, []);
  // A model cannot claim documented coexistence through a family-only case, even one in its family.
  has(edit((r) => { r.models[0]['HUMANOID RELATIONSHIP'] = J({ kind: 'coexistence_documented', note: 'x', case_ids: ['OR-C-003'] }); }), /case OR-C-003 does not name this model/);
});

test('documented coexistence without an exact catalogue generation keeps the path null and says what was reported', () => {
  has(edit((r) => { r.cases[2]['HUMANOID COEXISTENCE'] = J({ kind: 'documented', note: 'x', humanoid_path: null }); }), /needs the exact humanoid_path, or reported_humanoid/);
  has(edit((r) => { r.cases[2]['HUMANOID COEXISTENCE'] = J({ kind: 'documented', note: '', humanoid_path: null, reported_humanoid: 'Gen 4' }); }), /documented coexistence needs a note/);
  has(edit((r) => { r.cases[2]['HUMANOID COEXISTENCE'] = J({ kind: 'documented', note: 'x', humanoid_path: null, reported_humanoid: '' }); }), /reported_humanoid is empty; use null/);
  // An exact path must still be a current humanoid page.
  has(edit((r) => { r.cases[2]['HUMANOID COEXISTENCE'] = J({ kind: 'documented', note: 'x', humanoid_path: '/humanoids/nearby-generation/' }); }), /is not a current humanoid page/);
});

test('underwater ROVs (1 Dec 2026): a later family is optional until a record names it; its vocabulary is reviewed', () => {
  // The current package has no underwater family row and stays valid.
  assert.deepEqual(problemsOf(syntheticRows()), []);
  // A model in the underwater family needs that family's reviewed row.
  const rov = (r) => r.models.push({ 'MODEL ID': 'OR-M-ROV', NAME: 'Synthetic ROV', MANUFACTURER: 'Example Subsea', FAMILIES: J(['underwater-robots']), ARCHITECTURE: 'underwater_rov', ENVIRONMENTS: J(['underwater']), 'CONTROL MODE': 'teleoperated', TASKS: J(['inspect']), 'HUMANOID RELATIONSHIP': J({ kind: 'none_stated' }), SOURCES: J([SRC]), LIMITATIONS: 'Synthetic.' });
  has(edit(rov), /family underwater-robots is named by a published record but is missing or not published/);
  assert.deepEqual(edit((r) => { rov(r); r.families.push({ 'FAMILY ID': 'underwater-robots', TITLE: 'Underwater Robots', OVERVIEW: 'Synthetic.', 'USE CASES': J(['Synthetic']), 'HUMANOID QUESTION': 'Synthetic.', REQUIREMENTS: '[]', LIMITATIONS: 'Synthetic.' }); }), []);
  has(edit((r) => { rov(r); r.models.at(-1).ARCHITECTURE = 'submarine'; }), /unknown ARCHITECTURE "submarine"/);
});

test('task interact (1 Dec 2026): added after the six earlier tasks, whose ids and links stay valid', async () => {
  const { TASKS } = await import('../server/src/other-robots/atlas.js');
  const { homeTasks } = await import('./other-robots-view.mjs');
  assert.deepEqual(Object.keys(TASKS), ['transport', 'manipulate', 'clean', 'inspect', 'deliver', 'learn', 'interact', 'cultivate']);
  assert.equal(TASKS.interact, 'Guide and interact');
  const six = ['transport', 'manipulate', 'clean', 'inspect', 'deliver', 'learn'];
  // Without a published record naming it, the new task is not offered; the six earlier tasks always are.
  const before = homeTasks({ models: [], cases: [], providers: [] });
  assert.deepEqual(before.map((x) => x.key), six);
  for (const t of six) assert.equal(before.find((x) => x.key === t).href, `/other-robots/?task=${t}#results`);
  const tiles = homeTasks({ models: [{ tasks: ['interact'] }], cases: [], providers: [] });
  assert.deepEqual(tiles.map((x) => x.key), [...six, 'interact']);
  const interact = tiles.find((x) => x.key === 'interact');
  assert.equal(interact.href, '/other-robots/?task=interact#results');
  assert.equal(interact.models, 1);
  assert.equal(interact.label, 'Guide and interact');
  assert.ok(interact.text && !/undefined/.test(interact.text));
  // A model can name it, and an unknown task still fails.
  const ok = edit((r) => { r.models[1].TASKS = J(['interact']); });
  assert.ok(!ok.some((x) => /TASKS/.test(x)), ok.join('\n'));
  has(edit((r) => { r.models[1].TASKS = J(['greet']); }), /unknown TASKS value "greet"/);
});


test('rendering follows the published data: a published ROV family and an interact model appear with their counts', async () => {
  const { otherRobotsModel, renderLanding } = await import('./other-robots-view.mjs');
  const fam = { 'FAMILY ID': 'underwater-robots', TITLE: 'Underwater Robots', OVERVIEW: 'Synthetic.', 'USE CASES': J(['Synthetic']), 'HUMANOID QUESTION': 'Synthetic.', REQUIREMENTS: '[]', LIMITATIONS: 'Synthetic.' };
  const render = (fn) => {
    const rows = syntheticRows(); fn(rows);
    const snap = otherRobotsFromExport(workbookOf(rows), { exportedAt: '2026-12-01T12:00:00.000Z', refs });
    return renderLanding(otherRobotsModel(snap), { legacyCounts: {}, head: '' });
  };
  const base = render(() => {});
  assert.match(base, /<h2>Six families<\/h2>/);
  assert.ok(!base.includes('underwater-robots') && !base.includes('data-orf-pick="interact"') && !base.includes('value="interact"'));
  const html = render((r) => {
    r.families.push(fam);
    r.models.push({ ...r.models[1], 'MODEL ID': 'OR-M-ROV', NAME: 'Synthetic ROV', FAMILIES: J(['underwater-robots']), ARCHITECTURE: 'underwater_rov', ENVIRONMENTS: J(['underwater']), TASKS: J(['inspect']) });
    r.models.push({ ...r.models[1], 'MODEL ID': 'OR-M-GUIDE', NAME: 'Synthetic guide', TASKS: J(['interact']) });
  });
  assert.match(html, /<h2>Seven families<\/h2>/);
  assert.match(html, /<option value="underwater-robots">Underwater Robots<\/option>/);
  assert.match(html, /data-orf-pick="interact"><svg class="nav-ico orx-ti"[^>]*aria-hidden="true" focusable="false">(?:(?!<\/svg>).)+<\/svg><span class="orx-task-t">Guide and interact<\/span><span class="orx-task-d">[^<]+<\/span><span class="orx-task-n">1 model · 0 cases<\/span>/);
  assert.match(html, /<option value="interact">Guide and interact<\/option>/);
});

// ---- Legacy entry pages (Javier, 1 Dec 2026, thin legacy pages): sourced summaries of explicitly related models.
const LEGACY_REFS = (places) => ({
  ...syntheticRefs(places),
  pages: new Set([...syntheticRefs(places).pages, '/other-robots/brand/', '/other-robots/same-robot/', '/other-robots/unrelated/']),
  legacy: [...syntheticRefs(places).legacy, { name: 'Brand', list: 'other_robot' }, { name: 'Same Robot', list: 'other_robot' }, { name: 'Unrelated', list: 'edubot' }],
});
const LEGACY_PAGES = [
  { path: '/other-robots/legacy-entry/', name: 'Legacy Entry', list: 'other_robot' },
  { path: '/other-robots/brand/', name: 'Brand', list: 'other_robot' },
  { path: '/other-robots/same-robot/', name: 'Same Robot', list: 'other_robot' },
  { path: '/other-robots/unrelated/', name: 'Unrelated', list: 'edubot' },
];
async function legacyFixture(fn = () => {}) {
  const { otherRobotsModel } = await import('./other-robots-view.mjs');
  const rows = syntheticRows();
  // By exact LEGACY NAME.
  Object.assign(rows.models[0], { 'LEGACY NAME': 'Brand', NAME: 'Mover "&\'', REQUIREMENTS: J(['Marked routes & a dock']) });
  // Same maker name as a legacy entry, but no LEGACY NAME and no reviewed link: never related (no maker/host inference).
  Object.assign(rows.models[1], { MANUFACTURER: 'Unrelated', 'OFFICIAL URL': 'https://unrelated.example.org/' });
  // A model that IS a legacy entry: its profile is that page, never a second identity or a related summary.
  rows.models.push({ ...rows.models[0], 'MODEL ID': 'OR-M-004', NAME: 'Same Robot', 'LEGACY NAME': 'Same Robot', 'CANONICAL CATALOGUE URL': '/other-robots/same-robot/', 'HUMANOID RELATIONSHIP': J({ kind: 'none_stated' }) });
  // By a reviewed related_page link only.
  rows.links.push({ 'LINK ID': 'OR-L-002', 'FROM ID': 'OR-M-002', RELATION: 'related_page', 'TO ID OR URL': '/other-robots/legacy-entry/', LABEL: 'Legacy company-level entry for the maker', 'EVIDENCE STATUS': 'documented', SOURCES: J([SRC]), LIMITATIONS: 'Synthetic.' });
  fn(rows);
  const refs = LEGACY_REFS(places);
  const snap = otherRobotsFromExport(workbookOf(rows), { exportedAt: '2026-12-01T12:00:00.000Z', refs });
  // The validator refuses markup in cells; the renderer must still escape whatever a snapshot holds.
  const mover = snap.models.find((x) => x.model_id === 'OR-M-001');
  Object.assign(mover, { name: 'Mover <b>"&\'', capabilities: ['Carries <script>alert(1)</script> totes (maker statement)'], limitations: 'Synthetic limit <i>.' });
  return otherRobotsModel(snap, { legacy: LEGACY_PAGES });
}

test('legacy pages: only an exact LEGACY NAME or a reviewed related_page link relates a model; never maker or host', async () => {
  const { legacyRelatedModels, renderLegacyRelated } = await import('./other-robots-view.mjs');
  const m = await legacyFixture();
  const ids = (p) => legacyRelatedModels(m, p).map((r) => r.x.model_id);
  assert.deepEqual(ids('/other-robots/brand/'), ['OR-M-001']);
  assert.deepEqual(ids('/other-robots/legacy-entry/'), ['OR-M-002']);
  assert.deepEqual(ids('/other-robots/unrelated/'), [], 'same maker name and website host do not relate a model');
  assert.deepEqual(ids('/other-robots/same-robot/'), [], 'the model that IS the entry is not listed again as related');
  assert.equal(renderLegacyRelated(m, '/other-robots/unrelated/'), '');
  assert.equal(renderLegacyRelated(m, '/other-robots/nowhere/'), '');
  const same = m.models.find((x) => x.model_id === 'OR-M-004');
  assert.equal(same.kind, 'legacy');
  assert.equal(same.path, '/other-robots/same-robot/', 'a model with a canonical legacy page has that single address');
  // A LEGACY NAME that differs only in case is not an exact name: the exporter refuses it.
  has(problemsOf((() => { const r = syntheticRows(); r.models[1]['LEGACY NAME'] = 'legacy entry'; return r; })()), /LEGACY NAME "legacy entry" is not the exact name/);
});

test('legacy pages: summaries render only published fields, escaped, with sources, and link the single model page', async () => {
  const { renderLegacyRelated } = await import('./other-robots-view.mjs');
  const m = await legacyFixture();
  const html = renderLegacyRelated(m, '/other-robots/brand/');
  const x = m.models.find((y) => y.model_id === 'OR-M-001');
  assert.match(html, /<section class="orx-sec" id="researched-models"><h2>Researched models<\/h2>/);
  assert.match(html, /One researched model relates to it\./);
  assert.ok(html.includes('Mover &lt;b&gt;&quot;&amp;&#39;') && !html.includes('<b>"&'), 'name escaped');
  assert.ok(html.includes('Carries &lt;script&gt;alert(1)&lt;/script&gt; totes (maker statement)') && !/<script/i.test(html), 'capabilities escaped');
  assert.ok(html.includes('Marked routes &amp; a dock'));
  assert.ok(html.includes('Synthetic limit &lt;i&gt;.'));
  assert.equal((html.match(new RegExp(`href="${x.path}"`, 'g')) ?? []).length, 2, 'heading and "Full profile" link go to the canonical model page');
  for (const s of x.sources) { assert.ok(html.includes(`href="${s.url}"`), 'every source linked'); assert.ok(html.includes('checked 1 December 2026'), 'check date shown'); }
  assert.ok(html.includes(`Mover &lt;b&gt;&quot;&amp;&#39; relates to this entry. <a href="${x.path}">Full Mover &lt;b&gt;&quot;&amp;&#39; profile</a>`));
  assert.match(html, /<dt>Cases and providers in this atlas<\/dt>/, 'counts are scoped to this atlas: none linked is not none in the world');
  const byLink = renderLegacyRelated(m, '/other-robots/legacy-entry/');
  assert.doesNotMatch(html + byLink, /Why it is here|earlier-list entry|reviewed link|LEGACY NAME|related_page/, 'no database mechanism in visitor text');
  assert.doesNotMatch(byLink, /only report this relation/, 'a documented relation needs no qualification');
  // Unknown stays unknown: OR-M-002 has no control mode and no capabilities in the fixture.
  assert.match(byLink, /<dt>Control<\/dt><dd><span class="na">Not stated in the sources<\/span><\/dd>/);
  assert.match(byLink, /No capability recorded/);
  // Nothing beyond the template and the record's own values: no undefined or null text.
  assert.doesNotMatch(html + byLink, /undefined|null|NaN/);
});

test('legacy pages: growth is not capped; several related models are counted and ordered stably', async () => {
  const { legacyRelatedModels, renderLegacyRelated } = await import('./other-robots-view.mjs');
  const m = await legacyFixture((rows) => {
    for (const [i, name] of ['Zeta', 'Alpha', 'Mid'].entries()) rows.models.push({ ...rows.models[0], 'MODEL ID': `OR-M-1${i}0`, NAME: name, 'LEGACY NAME': 'Brand', 'HUMANOID RELATIONSHIP': J({ kind: 'none_stated' }) });
  });
  assert.deepEqual(legacyRelatedModels(m, '/other-robots/brand/').map((r) => r.x.name), ['Alpha', 'Mid', 'Mover <b>"&\'', 'Zeta']);
  assert.match(renderLegacyRelated(m, '/other-robots/brand/'), /Four researched models relate to it\./);
});

test('legacy pages: a relation its sources only announce keeps that qualification, never implied compatibility', async () => {
  const { renderLegacyRelated } = await import('./other-robots-view.mjs');
  const m = await legacyFixture((rows) => { rows.links.find((l) => l['LINK ID'] === 'OR-L-002')['EVIDENCE STATUS'] = 'announced'; });
  const html = renderLegacyRelated(m, '/other-robots/legacy-entry/');
  assert.match(html, /Its sources only report this relation as announced; it is not documented\./);
  assert.doesNotMatch(html, /compatib/i);
});

test('built site: every legacy page shows exactly its explicitly related models; addresses and identities are single', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const { otherRobotsModel, legacyRelatedModels } = await import('./other-robots-view.mjs');
  const root = new URL('../', import.meta.url);
  const read = (p) => readFileSync(new URL(p, root), 'utf8');
  const snap = JSON.parse(read('data/other-robots/atlas.json'));
  const { publicModel } = await import('./build-pages.mjs');
  const preview = JSON.parse(read('data/preview/other-robots.json')).rows;
  const registry = JSON.parse(read('tools/permalinks.json'));
  const entries = publicModel().otherRobots;
  assert.equal(entries.length, preview.length, 'every legacy entry keeps its page');
  const legacy = entries.map((r) => r.path);
  const m = otherRobotsModel(snap, { registry: registry.other_robot_atlas ?? {}, legacy: entries.map((r) => ({ path: r.path, name: r.name, list: r.list })) });
  const sitemap = read('sitemap.xml');
  let enriched = 0;
  for (const path of legacy) {
    const html = read(`${path.slice(1)}index.html`);
    assert.ok(html.includes(`<link rel="canonical" href="https://whyhumanoid.com${path}">`), `${path}: self canonical kept`);
    const expected = legacyRelatedModels(m, path).map((r) => r.x.model_id);
    const shown = [...html.matchAll(/data-or-model="([^"]+)"/g)].map((x) => x[1]);
    assert.deepEqual(shown, expected, `${path}: related models`);
    if (expected.length) { enriched++; assert.ok(html.includes('id="researched-models"')); } else assert.ok(!html.includes('id="researched-models"'), `${path}: no related section`);
    const own = m.models.filter((x) => x.kind === 'legacy' && x.path === path);
    assert.ok(own.length <= 1);
    assert.equal(html.includes('id="model-profile"'), own.length === 1, `${path}: own model profile iff the entry is that model`);
  }
  assert.ok(enriched >= 1);
  for (const x of m.models) {
    if (x.kind === 'page') { assert.ok(existsSync(new URL(`${x.path.slice(1)}index.html`, root)), `${x.model_id} page`); assert.ok(sitemap.includes(`https://whyhumanoid.com${x.path}</loc>`)); }
    if (x.kind === 'legacy') assert.ok(!existsSync(new URL(`other-robots/models/${x.model_id.replace(/^OR-M-/, '').toLowerCase()}/index.html`, root)), `${x.model_id}: no second page`);
  }
});

// ---- Maker associations on company pages (Javier, 2 Dec 2026): manufacturer role + one reviewed related_page to an
// existing company page + exact platform ids. Never a maker name, an integrator's platform list or an ambiguous link.
test('maker association: only a manufacturer provider with one reviewed company link attributes its exact platforms', async () => {
  const { readFileSync } = await import('node:fs');
  const { otherRobotsModel, renderMakerModels } = await import('./other-robots-view.mjs');
  const real = JSON.parse(readFileSync(new URL('../data/other-robots/atlas.json', import.meta.url), 'utf8'));
  const clone = () => JSON.parse(JSON.stringify(real));
  const companies = new Set(['/companies/boston-dynamics/', '/companies/unitree/', '/companies/anybotics/', '/companies/acme/', '/companies/other/']);
  const of = (snap, paths = companies) => otherRobotsModel(snap, { companyPaths: paths });
  const ids = (m, c) => m.makerModelsOf(c).map((x) => x.model_id).sort();

  // Real data: Boston Dynamics gets Spot and Stretch; Unitree exactly its provider's platforms, never Qmini.
  const m = of(clone());
  assert.deepEqual(ids(m, '/companies/boston-dynamics/'), ['OR-M-BD-SPOT', 'OR-M-BD-STRETCH']);
  const unitree = real.providers.find((p) => p.provider_id === 'OR-P-UNITREE');
  assert.deepEqual(ids(m, '/companies/unitree/'), [...unitree.platforms].sort());
  assert.ok(!ids(m, '/companies/unitree/').includes('OR-M-UNITREE-QMINI'), 'Qmini is not in the maker selection');
  assert.equal(m.makerCompanyOf('OR-M-UNITREE-QMINI'), null, 'Qmini: no maker link from its manufacturer name alone');
  assert.equal(m.makerCompanyOf('OR-M-BD-SPOT'), '/companies/boston-dynamics/');
  assert.equal(m.makerCompanyOf('OR-M-UNITREE-GO2-W'), '/companies/unitree/');
  // The pre-existing reviewed ANYbotics chain is shown the same way: no exception for or against it.
  // The reviewed source adds the dated ANYmal C and D generations (2 Dec 2026); the original ANYmal X stays.
  assert.deepEqual(ids(m, '/companies/anybotics/'), ['OR-M-ANYBOTICS-ANYMAL-C', 'OR-M-ANYBOTICS-ANYMAL-D', 'OR-M-ANYBOTICS-ANYMAL-X']);
  assert.ok(ids(m, '/companies/anybotics/').includes('OR-M-ANYBOTICS-ANYMAL-X'), 'ANYmal X keeps its maker association');
  assert.equal(m.makerCompanyOf('OR-M-ANYBOTICS-ANYMAL-X'), '/companies/anybotics/');
  // The published atlas, read independently: every manufacturer provider with exactly one documented company link
  // to an existing page (or a reviewed declared route) attributes its platforms, and no other company has a section.
  // Boston Dynamics, Unitree and ANYbotics stay among them.
  const pages = JSON.parse(readFileSync(new URL('../data/pages.json', import.meta.url), 'utf8')).companies;
  const { declaredMakerRoutes, readMakersConfig } = await import('./other-robots-makers.mjs');
  const realPaths = new Set([...Object.values(pages), ...declaredMakerRoutes(readMakersConfig())]);
  const mr = of(clone(), realPaths);
  const expected = new Set(real.providers.filter((p) => p.roles.includes('manufacturer')).map((p) => {
    const to = [...new Set(real.links.filter((l) => l.relation === 'related_page' && l.evidence_status === 'documented' && l.from_id === p.provider_id && /^\/companies\/[a-z0-9-]+\/$/.test(l.to_id_or_url)).map((l) => l.to_id_or_url))];
    return to.length === 1 && realPaths.has(to[0]) && p.platforms.some((id) => mr.modelsById.get(id)?.kind !== 'humanoid' && mr.makerCompanyOf(id) === to[0]) ? to[0] : null;
  }).filter(Boolean));
  assert.deepEqual([...realPaths].filter((c) => mr.makerModelsOf(c).length).sort(), [...expected].sort());
  for (const c of ['/companies/anybotics/', '/companies/boston-dynamics/', '/companies/unitree/']) assert.ok(expected.has(c), c);
  // Without the set of existing company pages nothing is attributed (unresolved company).
  assert.deepEqual(ids(of(clone(), new Set()), '/companies/unitree/'), []);

  // A provider that is not a manufacturer, with a reviewed company link, never attributes its platform list.
  const integ = clone();
  integ.providers.push({ ...unitree, provider_id: 'OR-P-SYNTH-INTEGRATOR', name: 'Synthetic integrator', roles: ['integrator', 'distributor'], platforms: ['OR-M-BD-SPOT', 'OR-M-UNITREE-QMINI'] });
  integ.links.push({ ...real.links.find((l) => l.link_id === 'OR-L-UNITREE-MANUFACTURER-PAGE'), link_id: 'OR-L-SYNTH-1', from_id: 'OR-P-SYNTH-INTEGRATOR', to_id_or_url: '/companies/acme/' });
  const mi = of(integ);
  assert.deepEqual(ids(mi, '/companies/acme/'), [], 'integrator platforms are not attributed to its company');
  assert.equal(mi.makerCompanyOf('OR-M-UNITREE-QMINI'), null);

  // A manufacturer whose company link does not resolve to an existing page attributes nothing.
  const missing = clone();
  missing.links.find((l) => l.link_id === 'OR-L-UNITREE-MANUFACTURER-PAGE').to_id_or_url = '/companies/no-such-company/';
  const mm = of(missing);
  assert.deepEqual(ids(mm, '/companies/unitree/'), []);
  assert.equal(mm.makerCompanyOf('OR-M-UNITREE-GO2'), null);

  // Only a documented company link establishes the maker: conceptual or announced links attribute nothing.
  for (const status of ['conceptual', 'announced']) {
    const weak = clone();
    weak.links.find((l) => l.link_id === 'OR-L-UNITREE-MANUFACTURER-PAGE').evidence_status = status;
    const mw = of(weak);
    assert.deepEqual(ids(mw, '/companies/unitree/'), [], `${status} link: no models`);
    assert.equal(mw.makerCompanyOf('OR-M-UNITREE-GO2'), null, `${status} link: no back-link`);
    assert.deepEqual(ids(mw, '/companies/boston-dynamics/'), ['OR-M-BD-SPOT', 'OR-M-BD-STRETCH'], `${status}: other documented makers unchanged`);
  }

  // Ambiguous: a manufacturer linked to two companies attributes nothing to either.
  const two = clone();
  two.links.push({ ...real.links.find((l) => l.link_id === 'OR-L-UNITREE-MANUFACTURER-PAGE'), link_id: 'OR-L-SYNTH-2', to_id_or_url: '/companies/other/' });
  const mt = of(two);
  assert.deepEqual([ids(mt, '/companies/unitree/'), ids(mt, '/companies/other/')], [[], []]);

  // A model claimed by two different makers belongs to neither; the other models stay.
  const clash = clone();
  clash.providers.find((p) => p.provider_id === 'OR-P-BOSTON-DYNAMICS').platforms.push('OR-M-UNITREE-B2');
  const mc = of(clash);
  assert.equal(mc.makerCompanyOf('OR-M-UNITREE-B2'), null);
  assert.ok(!ids(mc, '/companies/boston-dynamics/').includes('OR-M-UNITREE-B2') && !ids(mc, '/companies/unitree/').includes('OR-M-UNITREE-B2'));
  assert.ok(ids(mc, '/companies/unitree/').includes('OR-M-UNITREE-GO2'));

  // A maker name alone (a model whose manufacturer text matches but is not in platforms) is never attributed.
  const named = clone();
  named.models.push({ ...real.models.find((x) => x.model_id === 'OR-M-BD-SPOT'), model_id: 'OR-M-SYNTH-NAMEONLY', name: 'Name only' });
  assert.ok(!ids(of(named), '/companies/boston-dynamics/').includes('OR-M-SYNTH-NAMEONLY'));

  // Rendering: canonical model addresses, the maker's own wording, no section without models, no quadruped label.
  const html = renderMakerModels(m, '/companies/unitree/', { humanoids: true });
  for (const x of m.makerModelsOf('/companies/unitree/')) assert.ok(html.includes(`href="${x.path}"`), x.model_id);
  assert.match(html, /listed separately from this maker's humanoids/);
  assert.match(html, /contact the manufacturer for a current offer/);
  assert.doesNotMatch(html, /provider record|reviewed/i, 'no implementation wording for visitors');
  assert.doesNotMatch(renderMakerModels(m, '/companies/anybotics/'), /humanoids/, 'no humanoid clause for a maker without humanoids');
  // The section adds no morphology label of its own: any such word comes only from a model's recorded version text.
  const own = m.makerModelsOf('/companies/unitree/').reduce((h, x) => h.split(x.version ?? '\u0000').join(''), html);
  assert.doesNotMatch(own, /quadruped|biped/i, 'no morphology label beyond the recorded architecture');
  assert.equal(renderMakerModels(m, '/companies/acme/'), '');
});

test('built site: maker sections and reciprocal manufacturer links match the reviewed association', async () => {
  const { readFileSync } = await import('node:fs');
  const { otherRobotsModel } = await import('./other-robots-view.mjs');
  const { publicModel } = await import('./build-pages.mjs');
  const root = new URL('../', import.meta.url);
  const read = (p) => readFileSync(new URL(p, root), 'utf8');
  const pm = publicModel();
  const registry = JSON.parse(read('tools/permalinks.json'));
  const m = otherRobotsModel(JSON.parse(read('data/other-robots/atlas.json')), { registry: registry.other_robot_atlas ?? {}, companyPaths: new Set(pm.companies.map((c) => c.path)) });
  let sections = 0;
  for (const c of pm.companies) {
    const html = read(`${c.path.slice(1)}index.html`);
    const want = m.makerModelsOf(c.path);
    const sec = html.match(/<section id="other-robots-from-this-maker"[^>]*>[\s\S]*?<\/section>/)?.[0] ?? null;
    assert.equal(Boolean(sec), want.length > 0, `${c.path}: maker section iff reviewed models`);
    if (!sec) continue;
    sections++;
    assert.deepEqual([...sec.matchAll(/<a href="(\/other-robots\/[^"]+)"><b>/g)].map((x) => x[1]), want.map((x) => x.path), `${c.path}: exact models in order`);
    assert.ok(html.includes(`<p class="co-news-jump"><a href="#other-robots-from-this-maker">Other robots: ${want.length}</a></p>`), `${c.path}: header jump with the count`);
    assert.ok(html.includes('/assets/other-robots.css?v='), `${c.path}: section styles (scroll margin) loaded`);
  }
  assert.equal(sections, pm.companies.filter((c) => m.makerModelsOf(c.path).length).length, 'one section per company with reviewed maker models');
  assert.ok(sections >= 3, 'Boston Dynamics, Unitree and ANYbotics at least');
  for (const [c, id] of [['companies/boston-dynamics/', 'bd-spot'], ['companies/unitree/', 'unitree-go2-w'], ['companies/anybotics/', 'anybotics-anymal-x']]) {
    assert.ok(read(`${c}index.html`).includes(`href="/other-robots/models/${id}/"`), `${c}: lists ${id}`);
    assert.ok(read(`other-robots/models/${id}/index.html`).includes(`<dt>Manufacturer</dt><dd><a href="/${c}">`), `${id}: links back to /${c}`);
  }
  for (const x of m.models) {
    const to = m.makerCompanyOf(x.model_id);
    if (x.kind === 'humanoid') continue;
    const html = read(`${x.path.slice(1)}index.html`);
    const dd = html.match(/<dt>Manufacturer<\/dt><dd>([\s\S]*?)<\/dd>/)?.[1] ?? '';
    if (to) assert.ok(dd.startsWith(`<a href="${to}">`), `${x.model_id}: links its maker's company page`);
    else assert.ok(!dd.includes('/companies/'), `${x.model_id}: no company link without the reviewed association`);
  }
});

// ---- Reviewed maker companies (tools/other-robots-makers.json, Javier, 2 Dec 2026): a manufacturer that exists only
// in Other Robots gets a company page from an explicit entry; collisions and broken chains stop the build.
test('maker companies: the reviewed file is strict and its declared routes are the only addition to site references', async () => {
  const { makersConfigProblems, declaredMakerRoutes, makerChainProblems, readMakersConfig } = await import('./other-robots-makers.mjs');
  assert.deepEqual(makersConfigProblems(readMakersConfig()), [], 'the committed file is valid');
  const entry = (o = {}) => ({ provider_id: 'OR-P-SYNTH-QUAD', company_id: 'orm_synth_quad', slug: 'synth-quad', name: 'Synth Quad', url: 'https://synth-quad.example.org/', source_url: 'https://synth-quad.example.org/about', checked_at: '2026-12-02', ...o });
  const cfg = (...makers) => ({ version: 1, note: 'synthetic', makers });
  assert.deepEqual(makersConfigProblems(cfg(entry())), []);
  assert.deepEqual([...declaredMakerRoutes(cfg(entry()))], ['/companies/synth-quad/']);
  const bad = [
    [{ provider_id: 'synth' }, /provider_id must be/], [{ company_id: 'mfr_synth' }, /company_id must be orm_/], [{ slug: 'Synth Quad' }, /slug must be/],
    [{ url: 'http://synth.example.org/' }, /url must be an https/], [{ url: 'https://user:pw@synth.example.org/' }, /url must be an https/],
    [{ name: '<b>Synth</b>' }, /name must be plain text/], [{ checked_at: '2026-02-31x' }, /checked_at/], [{ aliases: 'Synth' }, /aliases/],
    [{ extra: 1 }, /unknown field extra/], [{ source_url: undefined }, /source_url is required/],
  ];
  for (const [o, re] of bad) { const e = entry(o); for (const k of Object.keys(o)) if (o[k] === undefined) delete e[k]; has(makersConfigProblems(cfg(e)), re); }
  has(makersConfigProblems(cfg(entry(), entry({ company_id: 'orm_other' }))), /provider_id OR-P-SYNTH-QUAD repeats/);
  has(makersConfigProblems(cfg(entry(), entry({ provider_id: 'OR-P-OTHER', company_id: 'orm_other' }))), /slug synth-quad repeats/);
  has(makersConfigProblems({ version: 2, makers: [] }), /version must be 1/);
  assert.throws(() => declaredMakerRoutes(cfg(entry({ slug: 'Bad Slug' }))), /not valid/);

  // The chain the build requires: a manufacturer provider, a published platform, exactly one documented link.
  const snap = (over = {}) => ({
    models: [{ model_id: 'OR-M-SYNTH-QUAD', name: 'SQ-1' }],
    providers: [{ provider_id: 'OR-P-SYNTH-QUAD', name: 'Synth Quad', roles: ['manufacturer'], platforms: ['OR-M-SYNTH-QUAD'], ...over.provider }],
    links: over.links ?? [{ link_id: 'OR-L-SQ', from_id: 'OR-P-SYNTH-QUAD', relation: 'related_page', to_id_or_url: '/companies/synth-quad/', evidence_status: 'documented' }],
  });
  assert.deepEqual(makerChainProblems(cfg(entry()), snap()), []);
  has(makerChainProblems(cfg(entry()), snap({ provider: { roles: ['distributor'] } })), /is not a manufacturer/);
  has(makerChainProblems(cfg(entry()), snap({ provider: { platforms: ['OR-M-NOPE'] } })), /lists no published model/);
  has(makerChainProblems(cfg(entry()), snap({ links: [] })), /needs exactly one documented related_page/);
  for (const status of ['conceptual', 'announced']) has(makerChainProblems(cfg(entry()), snap({ links: [{ link_id: 'L', from_id: 'OR-P-SYNTH-QUAD', relation: 'related_page', to_id_or_url: '/companies/synth-quad/', evidence_status: status }] })), /needs exactly one documented/);
  has(makerChainProblems(cfg(entry()), snap({ links: [{ link_id: 'L', from_id: 'OR-P-SYNTH-QUAD', relation: 'related_page', to_id_or_url: '/companies/elsewhere/', evidence_status: 'documented' }] })), /found \/companies\/elsewhere\//);
  has(makerChainProblems(cfg(entry({ provider_id: 'OR-P-MISSING' })), snap()), /is not in the Other Robots snapshot/);

  // The exporter accepts exactly the declared routes on top of the sitemap.
  const { siteReferences } = await import('./export-other-robots.mjs');
  const refs = siteReferences();
  for (const r of declaredMakerRoutes(readMakersConfig())) assert.ok(refs.pages.has(r), r);
  assert.ok(!refs.pages.has('/companies/synth-quad/'), 'an undeclared route is never accepted');
});

test('maker companies: a declared entry builds one page; a collision with an existing company stops the build', async () => {
  const { readFileSync } = await import('node:fs');
  const { publicModel } = await import('./build-pages.mjs');
  const { readMakersConfig } = await import('./other-robots-makers.mjs');
  const real = JSON.parse(readFileSync(new URL('../data/other-robots/atlas.json', import.meta.url), 'utf8'));
  const orSnapshot = JSON.parse(JSON.stringify(real));
  orSnapshot.models.push({ ...real.models.find((x) => x.model_id === 'OR-M-BD-SPOT'), model_id: 'OR-M-SYNTH-QUAD', name: 'SQ-1', manufacturer: 'Synth Quad' });
  orSnapshot.providers.push({ ...real.providers.find((p) => p.provider_id === 'OR-P-UNITREE'), provider_id: 'OR-P-SYNTH-QUAD', name: 'Synth Quad', platforms: ['OR-M-SYNTH-QUAD'] });
  orSnapshot.links.push({ ...real.links.find((l) => l.link_id === 'OR-L-UNITREE-MANUFACTURER-PAGE'), link_id: 'OR-L-SYNTH-QUAD', from_id: 'OR-P-SYNTH-QUAD', to_id_or_url: '/companies/synth-quad/' });
  const entry = { provider_id: 'OR-P-SYNTH-QUAD', company_id: 'orm_synth_quad', slug: 'synth-quad', name: 'Synth Quad', url: 'https://synth-quad.example.org/', source_url: 'https://synth-quad.example.org/about', checked_at: '2026-12-02' };
  // Extend the real maker set: manufacturing evidence may reference an existing Other Robots maker.
  const realMakers = readMakersConfig().makers;
  const makers = (e = entry) => ({ version: 1, note: 'synthetic', makers: [...realMakers, e] });
  const pm = publicModel(undefined, { makers: makers(), orSnapshot });
  const c = pm.companies.find((x) => x.id === 'orm_synth_quad');
  assert.ok(c && c.path === '/companies/synth-quad/' && c.categories.includes('other-robots') && c.directoryOnly && !c.integrator && !c.robotList.length);
  assert.deepEqual(c.orMaker.models, ['SQ-1']);
  assert.equal(pm.companies.filter((x) => x.slug === 'synth-quad').length, 1);
  // Collisions with existing companies (name, alias, website host, slug) and a broken chain stop the build.
  for (const [o, re] of [[{ name: 'Unitree Robotics' }, /matches the existing company page \/companies\/unitree\//], [{ aliases: ['Boston Dynamics'] }, /\/companies\/boston-dynamics\//], [{ url: 'https://www.unitree.com/products' }, /matches the existing company page \/companies\/unitree\//], [{ slug: 'unitree' }, /needs exactly one documented related_page|matches the existing/]]) {
    assert.throws(() => publicModel(undefined, { makers: makers({ ...entry, ...o }), orSnapshot }), re, JSON.stringify(o));
  }
  const noLink = JSON.parse(JSON.stringify(orSnapshot));
  noLink.links = noLink.links.filter((l) => l.link_id !== 'OR-L-SYNTH-QUAD');
  assert.throws(() => publicModel(undefined, { makers: makers(), orSnapshot: noLink }), /needs exactly one documented related_page/);
  // The committed (empty or reviewed) file builds the published site unchanged.
  assert.ok(publicModel().companies.every((x) => !x.id.startsWith('orm_') || x.orMaker));
});

test('crop care has its own validated task and is offered only for a published matching record', async () => {
  const { otherRobotsModel, renderLanding, homeTasks } = await import('./other-robots-view.mjs');
  const before = homeTasks({ models: [], cases: [], providers: [] });
  assert.ok(!before.some(x => x.key === 'cultivate'));
  const rows = syntheticRows();
  rows.models[1].TASKS = J(['cultivate']);
  rows.models[1].ENVIRONMENTS = J(['agriculture']);
  const snap = otherRobotsFromExport(workbookOf(rows), { exportedAt: '2026-12-17T12:00:00.000Z', refs });
  const model = otherRobotsModel(snap);
  const html = renderLanding(model, { legacyCounts: { other: 0, edu: 0, total: 0 }, head: '' });
  assert.match(html, /data-orf-pick="cultivate"/);
  assert.match(html, /<option value="cultivate">Seed, weed and treat crops<\/option>/);
  assert.match(html, /care for crops/);
  assert.doesNotMatch(html, /undefined/);
  has(edit(r => { r.models[1].TASKS = J(['unverified-harvest-autonomy']); }), /unknown TASKS/);
});

test('Education keeps separate collections, preserves partial evidence and rejects duplicate or unsafe project links', async () => {
  const { renderEducation, normaliseProjects } = await import('./education-view.mjs');
  const { checkEducation } = await import('./education-check.mjs');
  const { readFileSync } = await import("node:fs");
  const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const projects = JSON.parse(read('data/education/projects.json'));
  const archive = JSON.parse(read('data/preview/other-robots.json')).rows.filter(x => x.list === 'edubot');
  assert.deepEqual(checkEducation(projects), []);
  const html = renderEducation({ projects, archive: archive.map(r => ({ ...r, path: '/test/' })) });
  assert.equal((html.match(/data-edu-row /g) ?? []).length, projects.length);
  assert.equal((html.match(/data-edu-arch /g) ?? []).length, archive.length);
  const a = projects.find(r => r.slug === 'acrobot-workshop-bot');
  const example = renderEducation({ projects: [a] });
  for (const token of ['3 of 6 available', 'Partial', 'Unknown', 'ESP32', a.repoCommit, a.url, 'Not stated']) assert.ok(example.includes(token), token);
  assert.throws(() => normaliseProjects([a, a]), /duplicate slug/);
  assert.throws(() => normaliseProjects([{ ...a, repoUrl: 'javascript:alert(1)' }]), /https/);
  assert.ok(checkEducation([{ ...a, summary: 'Excluded editorial text' }]).length);
});

test('archive distinguishes a canonical profile from a related model and an unlinked name', async () => {
  const { archiveLink, archiveNavigation, archiveView } = await import('./other-archive-view.mjs');
  const exact = { list: 'other_robot', name: 'Same name', path: '/other-robots/first/' };
  const maker = { ...exact, path: '/other-robots/maker/' };
  const other = { ...exact, path: '/other-robots/third/' };
  const atlas = {
    models: [{ kind: 'legacy', path: exact.path, name: exact.name, model_id: 'OR-M-EXAMPLE' }],
    links: [{ relation: 'related_page', from_id: 'OR-M-EXAMPLE', to_id_or_url: maker.path }],
  };
  assert.equal(archiveLink(atlas, exact).status, 'profile');
  assert.equal(archiveLink(atlas, maker).status, 'related');
  assert.equal(archiveLink(atlas, other).status, 'entry');
  assert.equal(archiveLink(null, exact).status, 'entry');
  const body = archiveView(atlas, [['other_robot', 'Other robots']], [exact, maker, other],
    (rows, cols) => rows.map(row => cols.at(-1)[1](row)).join(''), []);
  assert.ok(body.includes(exact.path + '#model-profile'));
  assert.ok(body.includes(maker.path + '#researched-models'));
  assert.ok(!body.includes(other.path + '#'));
  assert.ok(!archiveNavigation(atlas, { ...other, name: 'A & "B"' }, '2026-12-22').includes('"B"'));
});

test('model notes keep source scope, dated terms and explicit cases separate', async () => {
  const { modelNotes } = await import('./other-model-notes.mjs');
  const x = { name: 'Test [A]', manufacturer: 'Maker', path: '/other-robots/first/', model_id: 'OR-M-EXAMPLE',
    commercial_terms: [{terms:'Pilot only',as_of:'2026-02-02',source_url:'https://example.org/offer'}],
    sources:[{title:'Guide',url:'https://example.org/data',checked_at:'2026-02-03',claim_scope:'manufacturer claim'}] };
  const doc = modelNotes('https://whyhumanoid.com', {snap:{exported_at:'2026-03-17'},casesOfModel:()=>[]}, x);
  assert.ok(doc.includes('Test \\[A\\]'));
  assert.ok(doc.includes('Pilot only · As of 2026-02-02'));
  assert.ok(doc.includes('https://example.org/offer'));
  assert.ok(doc.includes('manufacturer claim · Checked 2026-02-03'));
  assert.ok(doc.includes('No atlas case explicitly names this model.'));
});

test('model coverage describes recorded fields and does not treat an unknown relationship or empty arrays as evidence', async () => {
  const { modelCoverage, renderCoverage } = await import('./other-robots-view.mjs');
  const cov = modelCoverage({ tasks: ['clean'], requirements: [], commercial_terms: [], architecture: null,
    humanoid_relationship: {kind: 'none_stated'}, version: '2026' });
  assert.deepEqual(cov.stated.map(x => x.key), ['version', 'tasks']);
  assert.ok(cov.missing.some(x => x.key === 'humanoids'));
  assert.equal(cov.missing.length + cov.stated.length, cov.total);
  const html = renderCoverage(cov);
  assert.match(html, /2 of /);
  assert.doesNotMatch(html, /verified model|verified robot|overall score/i);
});

test('Saga Robotics retains its maker address and Thorvald deployment on one page', async () => {
  const { publicModel, pageLinks } = await import('./build-pages.mjs');
  const model = publicModel();
  const links = pageLinks(model).companies;
  const path = '/companies/saga-robotics/';
  assert.equal(links.orm_saga_robotics, path);
  assert.equal(links.mfr_saga_robotics, path);
  assert.equal(model.companies.filter((c) => c.path === path).length, 1);
  const company = model.companyById.get('orm_saga_robotics');
  assert.equal(company, model.companyById.get('mfr_saga_robotics'));
  assert.ok(company.orMaker.models.some((m) => /Thorvald/i.test(m)));
  assert.ok(company.asMaker.length > 0);
});
