// Internal hardware (1 Dec 2026): the Robot Hardware Facts contract (scope, status, part and relation links,
// provenance, dates), the reproducible export, the robot section on every page and the reciprocal Components link.
// Bad rows are synthetic, in memory; nothing here writes data or pages.
// Run: node --no-warnings --test tools/test-robot-hardware.mjs   (CI runs it from tools/)

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { HEADERS, TAB, hardwareFactProblems, readHardwareFacts, validDay, validPartialDate } from '../server/src/robots/hardware-facts.js';
import { buildFactsSnapshot, factsFromExport, factsSnapshotProblems, readFactsSnapshot, references } from './export-robot-hardware.mjs';
import { renderRobotHardware } from './robot-hardware-view.mjs';

const root = new URL('../', import.meta.url);
const file = (p) => readFileSync(new URL(p, root), 'utf8');
const catalogue = JSON.parse(file('data/humanoids-catalogue.json')).records;
const pages = JSON.parse(file('data/pages.json'));
const G1 = catalogue.find((r) => r.id === 138);
const H1 = catalogue.find((r) => r.id === 93);

// Synthetic references: the real catalogue, plus one synthetic product and relation for the link rules.
const refs = () => {
  const r = references();
  r.components.set('CMP-ACT-901', { name: 'Example Actuator', main_source_url: 'https://parts.example.com/actuator', sources: '' });
  r.relations.set('CRR-901', { relation_id: 'CRR-901', robot_model_id: '138', component_id: 'CMP-ACT-901', configuration_kind: 'factory_default', robot_version: 'G1 example version', joint_or_subsystem: 'Knees' });
  return r;
};
const row = (o = {}) => ({ fact_id: 'RHF-901', robot_model_id: '138', robot_recorded: G1.Robot, robot_version: 'G1 example version', configuration_kind: 'factory_default', subsystem: 'Joints', hardware_aspect: 'motor', fact_status: 'documented', statement: 'Joint motor: an example motor type.', named_part: '', component_id: '', relation_id: '', evidence_type: 'maker_declaration', source_url: 'https://robot.example.com/spec', source_locator: 'Parameter table', source_date: '', checked_at: '2026-12-01', limitations: 'Example scope only.', review_status: 'published', ...o });
const exportOf = (rows) => ({ [TAB]: [HEADERS, ...rows.map((r) => HEADERS.map((h) => r[h] ?? ''))] });
const problemsOf = (rows, r = refs()) => { const x = readHardwareFacts(exportOf(rows)); return [...x.problems, ...hardwareFactProblems(x.rows, r)]; };
const rejects = (rows, re) => { const p = problemsOf(rows); assert.ok(p.some((m) => re.test(m)), `expected ${re} in:\n${p.join('\n')}`); };
const linked = { subsystem: 'Knees', hardware_aspect: 'actuator', named_part: 'Example Actuator', component_id: 'CMP-ACT-901', relation_id: 'CRR-901' };

test('a valid set passes, exports reproducibly, and an absent tab is valid and empty', () => {
  const rows = [row(), row({ fact_id: 'RHF-902', ...linked }), row({ fact_id: 'RHF-903', hardware_aspect: 'encoder', fact_status: 'not_documented', evidence_type: '', statement: 'The page names no encoder.' })];
  assert.deepEqual(problemsOf(rows), []);
  const a = factsFromExport(exportOf(rows), { exportedAt: '2026-12-01T00:00:00.000Z', refs: refs() });
  assert.equal(JSON.stringify(a), JSON.stringify(factsFromExport(exportOf(rows), { exportedAt: '2026-12-01T00:00:00.000Z', refs: refs() })));
  assert.deepEqual(factsSnapshotProblems(a, refs()), [], 'the snapshot is exactly what its own rows produce');
  const empty = factsFromExport({ Humanoids: [['Lab']] }, { exportedAt: '2026-12-01T00:00:00.000Z', refs: refs() });
  assert.equal(empty.source.present, false);
  assert.equal(empty.facts.length, 0);
});

test('scope: no fact drifts to another model or generation, and a relation must match version and subsystem', () => {
  rejects([row({ robot_recorded: 'G1 EDU' })], /is not the catalogue Robot cell/);
  rejects([row({ robot_model_id: '93', robot_recorded: G1.Robot })], new RegExp(`is not the catalogue Robot cell "${H1.Robot}"`));
  rejects([row({ robot_model_id: '99999' })], /no robot 99999/);
  rejects([row({ ...linked, robot_version: 'G1 older generation' })], /robot_version "G1 older generation" differs from relation CRR-901/);
  rejects([row({ ...linked, subsystem: 'Neck' })], /subsystem "Neck" differs from relation CRR-901/);
  rejects([row({ ...linked, configuration_kind: 'research_custom' })], /configuration_kind research_custom differs from relation CRR-901/);
  rejects([row({ ...linked, robot_model_id: '93', robot_recorded: H1.Robot })], /relation CRR-901 is CMP-ACT-901 on robot 138/);
});

test('a part link needs the exact product name and its relation; technology stays technology', () => {
  rejects([row({ ...linked, named_part: 'Example Actuator Pro' })], /is not the name of CMP-ACT-901/);
  rejects([row({ ...linked, relation_id: '' })], /needs the relation_id/);
  rejects([row({ ...linked, component_id: 'CMP-ACT-999' })], /no published Components product CMP-ACT-999/);
  rejects([row({ relation_id: 'CRR-901' })], /relation_id without the component_id/);
  rejects([row({ ...linked, source_url: 'https://parts.example.com/actuator' })], /the part's own product or listing page/);
  rejects([row({ source_url: 'https://www.emag.com/blog/en/humanoid-robots-why-actuators-are-the-mechanical-bottleneck/' })], /technology overview/);
  // A part named by the source without a Components product is text only.
  assert.deepEqual(problemsOf([row({ named_part: 'Example Motor X1' })]), []);
});

test('unknown and not applicable are not documentation; vocabularies and statuses are closed', () => {
  rejects([row({ fact_status: 'not_documented' })], /carries no evidence_type/);
  rejects([row({ fact_status: 'not_documented', evidence_type: '', named_part: 'X' })], /names no part, component or relation/);
  rejects([row({ fact_status: 'unknown' })], /fact_status "unknown" is not in the vocabulary/);
  rejects([row({ hardware_aspect: 'strain_wave_gear' })], /hardware_aspect "strain_wave_gear" is not in the vocabulary/);
  rejects([row({ evidence_type: 'verified' })], /needs an evidence_type of the vocabulary/);
  rejects([row({ configuration_kind: 'standard' })], /configuration_kind "standard" is not in the vocabulary/);
  rejects([row({ review_status: 'approved' })], /review_status "approved" is not in the vocabulary/);
  // Unverified and internal rows stay in the workbook, unchecked and unpublished.
  const rows = [row(), row({ fact_id: 'RHF-904', review_status: 'unverified', robot_recorded: 'anything' })];
  assert.deepEqual(problemsOf(rows), []);
  assert.equal(buildFactsSnapshot(readHardwareFacts(exportOf(rows)).rows, { exportedAt: '2026-12-01T00:00:00.000Z', present: true }).facts.length, 1);
});

test('provenance, dates, URLs, markup and shape are strict, and never throw', () => {
  for (const f of ['source_url', 'source_locator', 'checked_at', 'limitations', 'statement', 'subsystem']) rejects([row({ [f]: '' })], new RegExp(`${f} is required`));
  rejects([row({ source_url: 'http://robot.example.com/spec' })], /source_url must be one https link/);
  rejects([row({ source_url: 'javascript:alert(1)' })], /source_url must be one https link/);
  rejects([row({ source_url: 'https://user:pw@robot.example.com/' })], /source_url must be one https link/);
  rejects([row({ checked_at: '2026-99-01' })], /checked_at must be YYYY-MM-DD/);
  rejects([row({ checked_at: '2026-02-30' })], /checked_at must be YYYY-MM-DD/);
  rejects([row({ source_date: '2026-13' })], /source_date must be a real/);
  rejects([row({ statement: '<script>alert(1)</script>' })], /statement must be plain text/);
  rejects([row({ statement: 'x'.repeat(401) })], /longer than 400 characters/);
  rejects([row({ limitations: `see https://docs.${'google'}.com/spreadsheets/d/abc` })], /private link/);
  rejects([row(), row()], /duplicate fact_id/);
  rejects([row(), row({ fact_id: 'RHF-905' })], /the same fact as RHF-901/);
  assert.equal(validDay('2026-99-01'), false);
  assert.equal(validPartialDate('2024-02-29'), true);
  const x = exportOf([row()]);
  x[TAB][1].push('extra');
  assert.ok(readHardwareFacts(x).problems.some((m) => /values beyond the 19 contract columns/.test(m)));
  const y = exportOf([row()]);
  y[TAB][0] = [...HEADERS, 'notes'];
  assert.ok(readHardwareFacts(y).problems.some((m) => /header must be exactly/.test(m)));
});

test('rendering escapes text and states an explicit gap without facts', () => {
  const html = renderRobotHardware([{ ...row(), robot_model_id: 138, statement: '<img src=x onerror=alert(1)>', named_part: '<b>X</b>' }]);
  assert.doesNotMatch(html, /<img|<b>X/);
  assert.match(renderRobotHardware([]), /not documented in Why Humanoid\? yet[\s\S]*href="\/components\/"/);
});

test('every robot page: one Internal hardware section, sourced facts or a gap, valid links, one #components anchor', () => {
  const snap = readFactsSnapshot();
  assert.deepEqual(factsSnapshotProblems(snap), []);
  const byRobot = new Set(snap.facts.map((f) => f.robot_model_id));
  const internal = new Set([...Object.values(pages.robots), ...Object.values(pages.companies)]);
  for (const rec of catalogue) {
    const path = pages.robots[String(rec.id)];
    const d = new JSDOM(file(`${path.slice(1)}index.html`)).window.document;
    assert.equal(d.querySelectorAll('#hardware').length, 1, `${path}: one section`);
    assert.ok(d.querySelectorAll('#components').length <= 1, `${path}: at most one #components`);
    const ids = [...d.querySelectorAll('[id]')].map((e) => e.id);
    assert.equal(new Set(ids).size, ids.length, `${path}: no duplicate ids`);
    const sec = d.getElementById('hardware');
    if (byRobot.has(rec.id)) assert.ok(sec.querySelector('.hw-fact'), `${path}: sourced facts`);
    else if (d.getElementById("technical-radar")) assert.match(sec.textContent, /A complete parts list for the installed configuration is unavailable here/, `${path}: explicit gap for a partially documented configuration`);
    else assert.match(sec.textContent, /not documented in Why Humanoid\? yet/, `${path}: explicit gap`);
    for (const a of sec.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href');
      if (href.startsWith('/')) assert.ok(internal.has(href.replace(/#.*$/, '')) || existsSync(new URL(`${href.replace(/#.*$/, '').slice(1)}index.html`, root)), `${path}: internal link ${href}`);
      else assert.match(href, /^https:\/\//, `${path}: ${href}`);
    }
  }
  // CRR-001 (research modification on the G1) keeps its anchor inside the section, labelled as research.
  const g1 = new JSDOM(file(`${pages.robots['138'].slice(1)}index.html`)).window.document;
  assert.equal(g1.getElementById('CRR-001')?.closest('#components')?.closest('#hardware')?.id, 'hardware');
  assert.match(g1.getElementById('CRR-001').textContent, /Research team modification/);
});

test('reciprocity: a fact that names a catalogue part links the same relation on the component page', () => {
  const snap = readFactsSnapshot();
  for (const f of snap.facts.filter((x) => x.component_id)) {
    const d = new JSDOM(file(`components/${f.component_id.toLowerCase()}/index.html`)).window.document;
    const rel = d.getElementById(f.relation_id);
    assert.ok(rel, `${f.component_id}: relation ${f.relation_id} listed`);
    assert.ok(rel.querySelector(`a[href="${pages.robots[String(f.robot_model_id)]}#${f.fact_id}"]`), `${f.component_id}: links ${f.fact_id}`);
    const r = new JSDOM(file(`${pages.robots[String(f.robot_model_id)].slice(1)}index.html`)).window.document;
    assert.ok(r.getElementById(f.fact_id).querySelector(`a[href="/components/${f.component_id.toLowerCase()}/"]`));
  }
});
