// Safety & Standards (1 Dec 2026): the strict reader and validator of the two master tabs, the reproducible export, the
// published snapshot and the generated pages (section on /deployments/, hub, Agility profile, Digit 5 and Agility pages).
// Bad evidence is built in memory from synthetic rows; nothing here writes data or pages.
// Run: node --no-warnings --test tools/test-safety.mjs   (CI runs it from tools/)

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { EVIDENCE_HEADERS, EVIDENCE_TAB, STANDARD_HEADERS, STANDARD_TAB, readSafety, safetyProblems, snapshotProblems } from '../server/src/safety/catalogue.js';
import { checkSafetySnapshot, safetyFromExport } from './export-safety.mjs';
import { renderSafetyProfile, robotSafetyHtml, companySafetyHtml } from './safety-view.mjs';

const root = new URL('../', import.meta.url);
const file = (p) => readFileSync(new URL(p, root), 'utf8');
const doc = (p) => new JSDOM(file(p)).window.document;
const snap = JSON.parse(file('data/safety/atlas.json'));
const DIGIT5 = '/humanoids/agility-digit-5-in-development-6/';
const AGILITY = '/companies/agility-robotics/';
const PAGES = { robots: new Set([DIGIT5]), companies: new Set([AGILITY]) };

// A synthetic export with the contract headers: two standards and three evidence rows, one per scope.
const field = (h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_');
const std = (o = {}) => ({ standard_id: 'std_test_1', reference: 'TEST 1:2025', title: 'Test standard', edition: '1', status: 'published', stage: '60.60', application: 'Tests', scope: 'Test scope', exclusions: 'Not real', official_url: 'https://example.org/std/1', source_locator: 'Overview', reviewed_at: '2026-12-01', supersedes_id: '', replaced_by_id: '', notes: '', ...o });
const ev = (o = {}) => ({ evidence_id: 'safe_test_a', profile_id: 'safety_testco', maker: 'TestCo', robot_model: 'Bot (generation not identified in source)', model_scope: 'unspecified_generation', hardware_software: '', evidence_type: 'manufacturer_claim', safety_function: 'Stopping', claim: 'TestCo lists a stop.', standard_ids: '[]', assessor: '', document_url: 'https://example.org/a', source_title: 'Source A', source_locator: 'Section 1', source_date: '', reviewed_at: '2026-12-01', site_scope: '', task_scope: '', conditions: 'Not established.', document_status: 'source_page_only', certificate_id: '', valid_until: '', related_robot_path: '', related_company_path: '', ...o });
const toRows = (headers, list) => [headers, ...list.map((r) => headers.map((h) => r[field(h)]))];
const exportOf = (standards, evidence) => ({ [STANDARD_TAB]: toRows(STANDARD_HEADERS, standards), [EVIDENCE_TAB]: toRows(EVIDENCE_HEADERS, evidence) });
const GOOD = () => exportOf([std(), std({ standard_id: 'std_test_2', reference: 'TEST 2:2026', status: 'committee_draft', stage: '30.60' })], [
  ev({ evidence_id: 'safe_test_site', evidence_type: 'manufacturer_reported_assessment', site_scope: 'One unnamed site', document_status: 'report_not_provided', related_company_path: AGILITY }),
  ev(),
  ev({ evidence_id: 'safe_test_named', robot_model: 'Bot 2', model_scope: 'named_model', evidence_type: 'development_target', source_date: '2026-10-22', related_robot_path: DIGIT5, related_company_path: AGILITY, standard_ids: '["std_test_2"]' }),
]);
const problemsOf = (x) => { const r = readSafety(x); return [...r.problems, ...(r.standards ? safetyProblems(r.standards, r.evidence) : [])]; };
const rejects = (mutate, pattern) => {
  const x = GOOD();
  mutate(x);
  const p = problemsOf(x);
  assert.ok(p.some((m) => pattern.test(m)), `expected ${pattern} in:\n${p.join('\n')}`);
};
const setCell = (x, tab, row, header, value) => { const headers = tab === STANDARD_TAB ? STANDARD_HEADERS : EVIDENCE_HEADERS; x[tab][row][headers.indexOf(header)] = value; };

test('a valid synthetic export passes and exports reproducibly', () => {
  assert.deepEqual(problemsOf(GOOD()), []);
  const a = safetyFromExport(GOOD(), { exportedAt: '2026-12-01T00:00:00.000Z', pages: PAGES });
  const b = safetyFromExport(GOOD(), { exportedAt: '2026-12-01T00:00:00.000Z', pages: PAGES });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.deepEqual(snapshotProblems(a), []);
  assert.deepEqual(a.evidence[2].standard_ids, ['std_test_2']);
  assert.equal(a.profiles[0].slug, 'testco');
  assert.ok(!JSON.stringify(a).includes('sheet_row'), 'no workbook row numbers in the snapshot');
});

test('invalid or duplicate ids, unknown statuses and broken references fail', () => {
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'EVIDENCE ID', 'Safe-Bad'), /invalid EVIDENCE ID/);
  rejects((x) => setCell(x, EVIDENCE_TAB, 2, 'EVIDENCE ID', 'safe_test_site'), /duplicate EVIDENCE ID/);
  rejects((x) => setCell(x, STANDARD_TAB, 2, 'STANDARD ID', 'std_test_1'), /duplicate STANDARD ID/);
  rejects((x) => setCell(x, STANDARD_TAB, 1, 'STANDARD ID', 'iso_1'), /invalid STANDARD ID/);
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'PROFILE ID', 'agility'), /invalid PROFILE ID/);
  rejects((x) => setCell(x, STANDARD_TAB, 1, 'STATUS', 'approved'), /unknown STATUS/);
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'EVIDENCE TYPE', 'verified'), /unknown EVIDENCE TYPE/);
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'DOCUMENT STATUS', 'certified'), /unknown DOCUMENT STATUS/);
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'MODEL SCOPE', 'digit_4'), /unknown MODEL SCOPE/);
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'STANDARD IDS', '["std_missing"]'), /unknown standard "std_missing"/);
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'STANDARD IDS', 'ISO 10218'), /JSON list/);
  rejects((x) => setCell(x, STANDARD_TAB, 1, 'REPLACED BY ID', 'std_nowhere'), /REPLACED BY ID/);
  rejects((x) => setCell(x, STANDARD_TAB, 1, 'STAGE', '60'), /STAGE/);
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'MAKER', 'OtherCo'), /mixes makers/);
});

test('unsafe URLs and missing provenance fail', () => {
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'DOCUMENT URL', 'http://example.org/a'), /DOCUMENT URL must be https/);
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'DOCUMENT URL', 'https://user:pw@example.org/a'), /DOCUMENT URL must be https/);
  rejects((x) => setCell(x, STANDARD_TAB, 1, 'OFFICIAL URL', 'javascript:alert(1)'), /OFFICIAL URL must be https/);
  for (const h of ['DOCUMENT URL', 'SOURCE TITLE', 'SOURCE LOCATOR', 'REVIEWED AT', 'CONDITIONS', 'CLAIM']) rejects((x) => setCell(x, EVIDENCE_TAB, 1, h, ''), new RegExp(`${h} is required`));
  for (const h of ['OFFICIAL URL', 'SOURCE LOCATOR', 'REVIEWED AT', 'SCOPE', 'EXCLUSIONS']) rejects((x) => setCell(x, STANDARD_TAB, 1, h, ''), new RegExp(`${h} is required`));
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'REVIEWED AT', '2026-02-30'), /REVIEWED AT must be YYYY-MM-DD/);
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'SOURCE DATE', '22 Oct 2026'), /SOURCE DATE must be YYYY-MM-DD/);
});

test('a blank assessor, certificate or validity is never a certificate', () => {
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'EVIDENCE TYPE', 'third_party_certificate'), /a certificate needs ASSESSOR/);
  rejects((x) => { setCell(x, EVIDENCE_TAB, 1, 'EVIDENCE TYPE', 'third_party_certificate'); setCell(x, EVIDENCE_TAB, 1, 'ASSESSOR', 'Lab'); setCell(x, EVIDENCE_TAB, 1, 'CERTIFICATE ID', 'C-1'); }, /a certificate needs VALID UNTIL/);
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'DOCUMENT STATUS', 'certificate_listed'), /a certificate needs CERTIFICATE ID/);
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'CERTIFICATE ID', 'C-1'), /CERTIFICATE ID given without a certificate/);
  rejects((x) => setCell(x, EVIDENCE_TAB, 1, 'EVIDENCE TYPE', 'third_party_test_report'), /third-party test report needs ASSESSOR/);
});

test('scope rules: an unidentified generation never links to a robot page; links must be current pages', () => {
  rejects((x) => setCell(x, EVIDENCE_TAB, 2, 'RELATED ROBOT PATH', DIGIT5), /generation is not identified cannot be linked/);
  rejects((x) => setCell(x, EVIDENCE_TAB, 3, 'RELATED ROBOT PATH', '/robots/digit/'), /RELATED ROBOT PATH must look like/);
  const x = GOOD();
  setCell(x, EVIDENCE_TAB, 3, 'RELATED ROBOT PATH', '/humanoids/agility-digit-4-1/');
  assert.throws(() => safetyFromExport(x, { exportedAt: '2026-12-01T00:00:00.000Z', pages: PAGES }), /not a current robot page/);
});

test('the reader needs the exact headers and titles; absent tabs refuse to export; archive copies are not read', () => {
  const x = GOOD();
  x[EVIDENCE_TAB][0] = [...EVIDENCE_HEADERS.slice(0, -1)];
  assert.ok(problemsOf(x).some((m) => /header must be exactly/.test(m)));
  const y = GOOD();
  y[EVIDENCE_TAB][1].push('extra');
  assert.ok(problemsOf(y).some((m) => /beyond the 24 contract columns/.test(m)));
  const z = GOOD();
  z[`${EVIDENCE_TAB} (archive)`] = [['junk']];
  assert.deepEqual(problemsOf(z), [], 'an archive tab with another title is ignored');
  const absent = { Humanoids: [['Robot']] };
  assert.equal(readSafety(absent).standards, null);
  assert.throws(() => safetyFromExport(absent, { exportedAt: '2026-12-01T00:00:00.000Z', pages: PAGES }), /tab is absent/);
});

const AGILITY_EVIDENCE = ['safe_agility_field_nrtl', 'safe_digit5_certification', 'safe_digit5_detection', 'safe_digit5_island', 'safe_digit5_network', 'safe_digit5_proximity', 'safe_digit_cat1', 'safe_digit_estops', 'safe_digit_fsoe', 'safe_digit_plc'];
const NEW_EVIDENCE = [
  ['safe_agibot_a2_ultra_marks', 'safety_agibot', 'manufacturer_claim', 'AGIBOT', ''],
  ['safe_agibot_a3_ultra_tuv', 'safety_agibot', 'manufacturer_reported_assessment', 'AGIBOT', 'TÜV Rheinland'],
  ['safe_aimoga_mornine_ce', 'safety_aimoga', 'manufacturer_reported_assessment', 'AiMOGA Robotics', 'TÜV Rheinland'],
  ['safe_oversonic_robee_ce', 'safety_oversonic', 'manufacturer_claim', 'Oversonic Robotics', ''],
  ['safe_unitree_g1_ipa', 'safety_unitree', 'third_party_test_report', 'Unitree Robotics', 'Fraunhofer IPA'],
];
const NEW_PROFILES = [['agibot', '/companies/agibot/'], ['aimoga', '/companies/aimoga/'], ['oversonic', '/companies/oversonic/'], ['unitree', '/companies/unitree/']];
test('the published snapshot is valid, matches its records and holds only the reviewed public pack', () => {
  assert.deepEqual(checkSafetySnapshot(snap), []);
  assert.deepEqual(snap.standards.map((s) => s.standard_id), ['std_iso_10218_1_2025', 'std_iso_10218_2_2025', 'std_iso_25785_1_cd', 'std_iso_12100_2010', 'std_iso_13849_1_2023']);
  // The ten Agility records, and the five of four more makers reviewed on 15 Dec 2026.
  assert.deepEqual(snap.evidence.filter((e) => e.profile_id === 'safety_agility').map((e) => e.evidence_id).sort(), AGILITY_EVIDENCE);
  assert.deepEqual(snap.evidence.filter((e) => e.profile_id !== 'safety_agility').map((e) => [e.evidence_id, e.profile_id, e.evidence_type, e.maker, e.assessor ?? '']).sort(), NEW_EVIDENCE);
  // A maker's claim or report names no certificate the source does not give.
  for (const e of snap.evidence.filter((x) => x.profile_id !== 'safety_agility')) assert.ok(e.conditions && !e.certificate_id, e.evidence_id);
  assert.equal(snap.evidence.length, AGILITY_EVIDENCE.length + NEW_EVIDENCE.length);
  assert.deepEqual(snap.profiles.map((p) => [p.slug, p.company_path]), [['agility', AGILITY], ...NEW_PROFILES]);
  const nrtl = snap.evidence.find((e) => e.evidence_id === 'safe_agility_field_nrtl');
  assert.deepEqual(nrtl.standard_ids, [], 'no edition attached to the field evaluation');
  assert.equal(nrtl.related_robot_path, '', 'the field evaluation is not attached to a robot page');
  assert.equal(snap.standards.find((s) => s.standard_id === 'std_iso_25785_1_cd').status, 'committee_draft');
  for (const e of snap.evidence.filter((x) => x.model_scope === 'unspecified_generation')) assert.equal(e.related_robot_path, '');
  const raw = file('data/safety/atlas.json');
  assert.doesNotMatch(raw, /docs\.google|drive\.google|spreadsheets|sheet_row|example\.org/, 'no workbook identifiers or fixture data');
  assert.doesNotMatch(raw, /OSHA|independently verified/i);
});

test('the Agility profile separates the three scopes, with the development notice first', () => {
  const d = doc('deployments/safety/agility/index.html');
  const groups = [...d.querySelectorAll('section.safe[id]')].filter((s) => s.id !== 'reading');
  assert.deepEqual(groups.map((s) => s.id), ['site-assessments', 'unidentified-digit', 'model-digit-5']);
  assert.deepEqual(groups.map((s) => [...s.querySelectorAll('.safe-ev')].map((a) => a.id)), [
    ['safe_agility_field_nrtl'],
    ['safe_digit_cat1', 'safe_digit_plc', 'safe_digit_estops', 'safe_digit_fsoe'],
    ['safe_digit5_detection', 'safe_digit5_island', 'safe_digit5_network', 'safe_digit5_proximity', 'safe_digit5_certification'],
  ]);
  const nrtl = d.getElementById('safe_agility_field_nrtl');
  assert.match(nrtl.querySelector('.safe-badge').textContent, /^Assessment reported by Agility/);
  assert.match(nrtl.textContent, /No standard edition is cited in this record/);
  assert.match(nrtl.textContent, /Assessor\s*Not named in the source/);
  assert.match(nrtl.textContent, /Certificate\s*None listed/);
  const d5 = d.getElementById('model-digit-5');
  const notice = d5.querySelector('.safe-dev');
  assert.ok(notice && notice.compareDocumentPosition(d5.querySelector('.safe-ev')) & 4, 'the in-development notice precedes the Digit 5 records');
  assert.match(notice.textContent, /still in development/);
  assert.match(d.getElementById('safe_digit5_network').textContent, /Date in the source: 22 October 2026/);
  assert.match(d.getElementById('safe_digit_plc').textContent, /not evidence that the whole robot or every safety function achieves PLd/);
  assert.ok(!d.getElementById('unidentified-digit').querySelector(`a[href="${DIGIT5}"]`), 'features of an unidentified generation never link to Digit 5');
  const text = d.body.textContent;
  assert.doesNotMatch(text, /OSHA|Beyond the Workcell|safety score|ranked (first|#)|\b\d+\s*\/\s*(5|10|100)\b/i);
  for (const el of d.querySelectorAll('h1, h2, h3, h4, .safe-badge')) assert.doesNotMatch(el.textContent, /verified|certified|approved|compliant/i, 'no label suggests approval');
  assert.match(text, /not independently verified/);
  for (const a of d.querySelectorAll('.safe-src a')) assert.match(a.href, /^https:\/\//);
  assert.equal(d.querySelectorAll('script[src*="safety"]').length, 0, 'no script: readable without JavaScript');
});

test('Digit 5 lists only its named-model records; Agility links the profile; others show nothing', () => {
  const r = doc(`${DIGIT5.slice(1)}index.html`).getElementById('safety');
  assert.ok(r);
  assert.equal(r.querySelectorAll('.safe-robot-list li').length, 5);
  assert.doesNotMatch(r.textContent, /NRTL|Category 1|PLC|FSoE|teach pendant/);
  assert.match(r.textContent, /still in development/);
  assert.ok(r.querySelector('a[href="/deployments/safety/agility/#model-digit-5"]'));
  const c = doc(`${AGILITY.slice(1)}index.html`).getElementById('safety');
  assert.ok(c.querySelector('a[href="/deployments/safety/agility/"]'));
  assert.deepEqual([...c.querySelectorAll('li a')].map((a) => a.getAttribute('href')), ['/deployments/safety/agility/#site-assessments', '/deployments/safety/agility/#unidentified-digit', '/deployments/safety/agility/#model-digit-5']);
  assert.equal(robotSafetyHtml(snap, '/humanoids/figure-03-1/'), '');
  assert.equal(companySafetyHtml(snap, '/companies/figure-ai/'), '');
  assert.equal(doc('companies/figure-ai/index.html').getElementById('safety'), null);
});

test('Deployments: #safety sits between AGENTE and economics; the ROI guide and cases are intact', () => {
  const d = doc('deployments/index.html');
  const order = ['agente', 'safety', 'economics', 'cases'].map((id) => d.getElementById(id));
  assert.ok(order.every(Boolean));
  for (let i = 1; i < order.length; i++) assert.ok(order[i - 1].compareDocumentPosition(order[i]) & 4, `${order[i - 1].id} before ${order[i].id}`);
  assert.deepEqual([...d.querySelectorAll('.dc-jump a')].map((a) => a.getAttribute('href')), ['#robot-type', '#buyers', '#programmes', '#deployment-data', '#what-changed', '#commercial-alerts', '#deal-model', '#cases', '#agente', '#safety', '#economics', '#adoption', '#offer', '#document-a-deployment']);
  assert.equal(d.querySelector('#document-a-deployment a').getAttribute('href'), '/deployments/document-a-deployment/', 'the documentation entry resolves to its dedicated service');
  for (const a of d.querySelectorAll('.dc-jump a')) assert.equal(d.querySelectorAll(a.getAttribute('href')).length, 1, a.getAttribute('href'));
  const guide = d.querySelector('.econ-guide');
  assert.equal(guide.querySelectorAll(':scope > article').length, 5);
  assert.ok(guide.querySelector(':scope > details#economics-calculator'));
  assert.ok(d.querySelector('#safety a[href="/deployments/safety/agility/"]'));
  assert.ok(d.querySelector('#safety a[href="/deployments/safety/#guide"]'));
  assert.ok(d.querySelector('link[href^="/assets/safety.css"]'));
});

test('hub: thirteen guide points, the site risk assessment, five sourced standards, profile card, sitemap and registry', () => {
  const d = doc('deployments/safety/index.html');
  assert.equal(d.querySelectorAll('.safe-guide > li').length, 13);
  assert.match(d.querySelector('.safe-must').textContent, /site risk assessment remains necessary/i);
  const stds = [...d.querySelectorAll('.safe-std')];
  assert.equal(stds.length, 5);
  for (const s of stds) assert.match(s.querySelector('.safe-src a').href, /^https:\/\/www\.iso\.org\/standard\//);
  assert.match(d.getElementById('std_iso_25785_1_cd').textContent, /Committee draft, under development/);
  assert.match(d.getElementById('std_iso_10218_1_2025').textContent, /Does not by itself cover mobile-platform mobility hazards/);
  assert.ok(d.querySelector('a[href="/deployments/#economics"]') && d.querySelector('a[href="/deployments/#agente-tests"]'));
  assert.ok(d.querySelector('.safe-card[href="/deployments/safety/agility/"]'));
  assert.equal(d.querySelectorAll('h1').length, 1);
  const sitemap = file('sitemap.xml');
  assert.match(sitemap, /<loc>https:\/\/whyhumanoid\.com\/deployments\/safety\/<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/whyhumanoid\.com\/deployments\/safety\/agility\/<\/loc>/);
  const added = NEW_PROFILES.map(([slug]) => `/deployments/safety/${slug}/`);
  for (const path of added) {
    assert.ok(d.querySelector(`.safe-card[href="${path}"]`), path);
    assert.ok(sitemap.includes(`<loc>https://whyhumanoid.com${path}</loc>`), path);
  }
  assert.deepEqual(JSON.parse(file('tools/permalinks.json')).safety, ['/deployments/safety/', '/deployments/safety/agility/', ...added]);
});

test('the four maker profiles of 15 Dec 2026 show their own records with limits, and no label suggests approval', () => {
  for (const [slug, company] of NEW_PROFILES) {
    const d = doc(`deployments/safety/${slug}/index.html`);
    const own = NEW_EVIDENCE.filter(([, profile]) => profile === `safety_${slug}`).map(([id]) => id);
    assert.deepEqual([...d.querySelectorAll('.safe-ev')].map((x) => x.id).sort(), [...own].sort(), slug);
    for (const id of own) assert.ok(d.getElementById(id).textContent.includes(snap.evidence.find((e) => e.evidence_id === id).conditions), `${id}: its conditions stay next to the claim`);
    for (const el of d.querySelectorAll('h1, h2, h3, h4, .safe-badge')) assert.doesNotMatch(el.textContent, /verified|certified|approved|compliant/i, `${slug}: ${el.textContent}`);
    for (const a of d.querySelectorAll('.safe-src a')) assert.match(a.href, /^https:\/\//);
    assert.ok(doc(`${company.slice(1)}index.html`).getElementById('safety').querySelector(`a[href="/deployments/safety/${slug}/"]`), `${company} links its profile`);
  }
});

test('stopping case: beside Stopping and recovery, six evidence questions, a versioned primary source and its limits', () => {
  const d = doc('deployments/safety/index.html');
  const guide = d.getElementById('guide');
  const stop = d.getElementById('guide-stop');
  const kase = d.getElementById('stopping-case');
  const qs = d.getElementById('stopping-evidence');
  assert.ok(guide.contains(kase) && guide.contains(qs), 'case and questions sit in the guide');
  assert.ok(stop.querySelector('a[href="#stopping-case"]') && stop.querySelector('a[href="#stopping-evidence"]'), 'the stop item links both');
  assert.ok(d.querySelector('.safe-jump a[href="#stopping-case"]') && d.querySelector('.safe-jump a[href="#stopping-evidence"]'), 'local navigation links both');
  assert.equal(qs.querySelectorAll('ol > li').length, 6);
  const src = kase.querySelector('.safe-case-src a');
  assert.equal(src.href, 'https://arxiv.org/abs/2611.15928v1', 'versioned arXiv link');
  const t = kase.textContent;
  // Limits stay next to the figures: sample size, standing condition, restraint, configuration and what is not shown.
  assert.match(t, /15 trials per controller/);
  assert.match(t, /14 of 15/);
  assert.match(t, /standing push trials/);
  assert.match(t, /safety line/);
  assert.match(t, /not industrial safety reliability/);
  assert.match(t, /did not measure fall damage/);
  assert.match(t, /stop hierarchy was not implemented/);
  assert.doesNotMatch(t, /4\.68|600 J|certif/i, 'no human timing figure, energy figure or certification language');
  assert.match(qs.textContent, /not instructions to conduct hazardous tests/);
  const ids = [...d.querySelectorAll('[id]')].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
  // The case is guide copy: the five standards and the evidence records are untouched.
  assert.equal(d.querySelectorAll('.safe-std').length, 5);
  assert.equal(JSON.parse(file('data/safety/atlas.json')).evidence.length, AGILITY_EVIDENCE.length + NEW_EVIDENCE.length);
});

test('the profile renderer keeps a named model free of other scopes for any maker', () => {
  const s = safetyFromExport(GOOD(), { exportedAt: '2026-12-01T00:00:00.000Z', pages: PAGES });
  const v = renderSafetyProfile(s, s.profiles[0]);
  const d = new JSDOM(v.html).window.document;
  assert.deepEqual([...d.querySelectorAll('section.safe[id]')].map((x) => x.id), ['site-assessments', 'unidentified-bot', 'model-bot-2', 'reading']);
  assert.match(d.querySelector('.safe-badge').textContent, /Assessment reported by TestCo/);
  const named = robotSafetyHtml(s, DIGIT5);
  assert.match(named, /TestCo lists a stop/);
  assert.equal((named.match(/<li>/g) ?? []).length, 1);
});

test('review 1: a certificate needs its type and listed status together, plus assessor, id and validity', () => {
  const full = { assessor: 'Test Lab', certificate_id: 'C-1', valid_until: '2027-12-31' };
  const one = (o) => problemsOf(exportOf([std()], [ev({ ...full, ...o })]));
  assert.deepEqual(one({ evidence_type: 'third_party_certificate', document_status: 'certificate_listed' }), [], 'a complete certificate passes');
  assert.ok(one({ evidence_type: 'manufacturer_claim', document_status: 'certificate_listed' }).some((m) => /certificate_listed requires EVIDENCE TYPE third_party_certificate/.test(m)));
  assert.ok(one({ evidence_type: 'third_party_certificate', document_status: 'source_page_only' }).some((m) => /third_party_certificate requires DOCUMENT STATUS certificate_listed/.test(m)));
  assert.ok(one({ evidence_type: 'third_party_certificate', document_status: 'certificate_listed', valid_until: '' }).some((m) => /a certificate needs VALID UNTIL/.test(m)));
  assert.ok(problemsOf(exportOf([std()], [ev({ valid_until: '2027-12-31' })])).some((m) => /VALID UNTIL given without a certificate/.test(m)));
});

test('review 2: model-scoped reports and certificates stay with their model; site assessments group by site', () => {
  const x = exportOf([std()], [
    ev({ evidence_id: 'safe_t_site1', evidence_type: 'manufacturer_reported_assessment', site_scope: 'Site one', document_status: 'report_not_provided' }),
    ev({ evidence_id: 'safe_t_site2', evidence_type: 'third_party_test_report', assessor: 'Test Lab', site_scope: 'Site two', document_status: 'report_available' }),
    ev({ evidence_id: 'safe_t_cert', robot_model: 'Bot 2', model_scope: 'named_model', evidence_type: 'third_party_certificate', document_status: 'certificate_listed', assessor: 'Test Lab', certificate_id: 'C-9', valid_until: '2027-12-31', related_robot_path: DIGIT5 }),
    ev({ evidence_id: 'safe_t_report', robot_model: 'Bot 2', model_scope: 'named_model', evidence_type: 'third_party_test_report', document_status: 'report_available', assessor: 'Test Lab', related_robot_path: DIGIT5 }),
  ]);
  const s = safetyFromExport(x, { exportedAt: '2026-12-01T00:00:00.000Z', pages: PAGES });
  const d = new JSDOM(renderSafetyProfile(s, s.profiles[0]).html).window.document;
  const sections = [...d.querySelectorAll('section.safe[id]')].filter((n) => n.id !== 'reading');
  assert.deepEqual(sections.map((n) => [n.id, [...n.querySelectorAll('.safe-ev')].map((a) => a.id)]), [
    ['site-assessments', ['safe_t_site1']], ['site-assessments-2', ['safe_t_site2']], ['model-bot-2', ['safe_t_cert', 'safe_t_report']],
  ]);
  const model = d.getElementById('model-bot-2');
  assert.equal(model.querySelector('h2').textContent, 'Bot 2', 'a named-model group with a certificate is not titled as development statements');
  assert.doesNotMatch(model.textContent, /Site assessment|its own site/);
  assert.equal(model.querySelectorAll('.safe-badge').length, 0);
  assert.match(d.getElementById('safe_t_cert').textContent, /Certificate\s*C-9, valid until 31 December 2027/);
  assert.equal(d.querySelector('#site-assessments-2 h2').textContent, 'Site assessment: Site two', 'a third-party site report is not labelled as reported by the maker');
  const robot = robotSafetyHtml(s, DIGIT5);
  assert.match(robot, /C-9|Third-party certificate/);
  assert.doesNotMatch(robot, /still in development/, 'no development notice without a development target');
});

test('review 3 and 4: careful development wording; under_publication is a known status', () => {
  for (const p of ['deployments/safety/agility/index.html', `${DIGIT5.slice(1)}index.html`]) {
    const t = file(p);
    assert.match(t, /These design statements do not establish delivery, validation under the conditions of your site or completed certification\./);
    assert.doesNotMatch(t, /not delivered, tested or certified/);
  }
  assert.match(doc('deployments/index.html').querySelector('#safety .safe-head p:last-child').textContent, /^Safety depends on the task, site and configuration\./);
  assert.deepEqual(problemsOf(exportOf([std({ status: 'under_publication', stage: '60.00' })], [ev()])), []);
  assert.doesNotMatch(snap.note, /\btabs?\b|workbook|\bmaster\b/i, 'the reader-facing note does not describe the bookkeeping');
  assert.deepEqual(snap.source.tabs, [STANDARD_TAB, EVIDENCE_TAB]);
});
