#!/usr/bin/env node
// Integrators linked evidence and the three-integrator shortlist (Javier, 1 Dec 2026). Run in CI:
//   node --no-warnings --test tools/test-integrator-evidence.mjs
// Covers: the strict reader of the two optional tabs (exact headers, ids, references, vocabularies, sources, dates,
// private content), backward compatibility without the tabs, the public snapshot and its --check, the merge into the
// atlas (reviewed projects keep their ids; a linked dossier is never a second project; a headquarters is never a
// region), the pages (task and delivery filters, comparison of up to three, dossiers, capability sources), and the
// shortlist gates on six synthetic fixtures (unknown coverage, shared projects, conflicting roles, insufficient
// candidates, prerequisites, agreed scope change).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  CAPABILITIES_TAB, CAPABILITY_HEADERS, PROJECTS_TAB, PROJECT_HEADERS, buildEvidenceSnapshot, evidenceSnapshotProblems,
  contextualKind, deliveryKindOf, readIntegratorEvidence, tasksOf, urlProblem,
} from '../server/src/integrators/evidence.js';
import { INTEGRATOR_HEADERS, regionsOf, serviceTagsOf, tagsOf, territoriesOfStatement } from '../server/src/integrators/catalogue.js';
import { evidenceFromExport, publishedProviderIds } from './export-integrator-evidence.mjs';
import { buildAtlas } from './export-integrators.mjs';
import { checkReferences, renderIntegratorProfile, renderIntegratorsCategory, COMPARE_CRITERIA } from './integrators-view.mjs';
import { OTHER_CLASS_NOTE, loadFixture, qualifyShortlist, tabFromObjects, worksheetDraft } from './integrator-shortlist.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const ids = publishedProviderIds();

const cap = (over = {}) => ({
  'CAPABILITY ID': 'cap_test_one', 'PROVIDER ID': 'int_innov8', SERVICE: 'integration', TASK: 'part_handling', PLATFORM: 'Unitree G1',
  'SERVICE TERRITORY': 'Spain; France', DELIVERY: 'lead_integration', INTERFACES: 'ROS 2', SUPPORT: 'On-site support stated',
  'EVIDENCE STAGE': 'customer_documented', STATEMENT: 'Led on-site integration of a part-handling proof of concept.',
  'SOURCE URL': 'https://example.com/source', 'SOURCE LOCATOR': 'Page 2, section Results', 'CHECKED AT': '2026-11-30',
  LIMITATIONS: 'Proof of concept; not production.', ...over,
});
const proj = (over = {}) => ({
  'PROJECT ID': 'proj_test_one', NAME: 'Test project at a plant', CUSTOMER: 'Test Customer', SITE: 'Test plant', COUNTRY: 'Spain',
  PLATFORMS: 'Unitree G1', TASK: 'part_handling', STAGE: 'pilot',
  PARTICIPANTS: JSON.stringify([{ provider_id: 'int_innov8', role: 'lead_integrator' }, { provider_id: 'int_bleu', role: 'specialist_software' }]),
  DATES: '2026-03 start\n2026-05-15 review', RESULTS: 'Figures as each source states them.', CONDITIONS: 'One shift.',
  'SOURCE URLS': 'https://example.com/a\nhttps://example.com/b', 'SOURCE LOCATORS': 'Page 1\nTable 2', 'CHECKED AT': '2026-11-30',
  LIMITATIONS: 'Pilot scale.', ...over,
});
const values = (caps = [cap()], projs = [proj()]) => ({ [CAPABILITIES_TAB]: tabFromObjects(CAPABILITY_HEADERS, caps), [PROJECTS_TAB]: tabFromObjects(PROJECT_HEADERS, projs) });
const problemsOf = (v) => readIntegratorEvidence(v, ids).problems;
const expectProblem = (v, re) => { const p = problemsOf(v); assert.ok(p.some((x) => re.test(x)), `expected ${re} in:\n${p.join('\n')}`); };

test('the two tabs read cleanly and missing tabs keep current imports valid', () => {
  assert.deepEqual(problemsOf(values()), []);
  const none = readIntegratorEvidence({}, ids);
  assert.deepEqual(none.problems, []);
  assert.deepEqual(none.present, { capabilities: false, projects: false });
  assert.equal(none.capabilities.length + none.projects.length, 0);
  const onlyCaps = readIntegratorEvidence({ [CAPABILITIES_TAB]: tabFromObjects(CAPABILITY_HEADERS, [cap()]) }, ids);
  assert.deepEqual(onlyCaps.problems, []);
  assert.equal(onlyCaps.present.projects, false);
});

test('headers must be exactly version 1', () => {
  const v = values();
  v[CAPABILITIES_TAB][0] = [...CAPABILITY_HEADERS.slice(0, -1), 'NOTES'];
  expectProblem(v, /header row must be exactly/);
  const w = values();
  w[PROJECTS_TAB][0] = PROJECT_HEADERS.slice(1);
  expectProblem(w, /Integrator Projects: the header row/);
});

test('ids are stable lowercase and unique; references point to Integrators providers', () => {
  expectProblem(values([cap({ 'CAPABILITY ID': 'Cap-One' })]), /cap_<lowercase_words>/);
  expectProblem(values([cap(), cap()]), /repeats row/);
  expectProblem(values([cap({ 'PROVIDER ID': 'int_nobody' })]), /not a provider in Integrators/);
  expectProblem(values(undefined, [proj({ 'PROJECT ID': 'project_one' })]), /proj_<lowercase_words>/);
  expectProblem(values(undefined, [proj(), proj()]), /PROJECT ID proj_test_one repeats/);
  expectProblem(values(undefined, [proj({ PARTICIPANTS: JSON.stringify([{ provider_id: 'int_ghost', role: 'lead_integrator' }]) })]), /participant int_ghost is not a provider/);
});

test('a shared project is one row: a second row for the same project is refused', () => {
  expectProblem(values(undefined, [proj(), proj({ 'PROJECT ID': 'proj_test_two', NAME: 'Test  project at a plant!' })]), /NAME repeats .*one row with several PARTICIPANTS/);
  expectProblem(values(undefined, [proj(), proj({ 'PROJECT ID': 'proj_test_two', NAME: 'Another name' })]), /same customer, site and task/);
});

test('participants: JSON array of {provider_id, role}, each provider once', () => {
  expectProblem(values(undefined, [proj({ PARTICIPANTS: 'int_innov8' })]), /not valid JSON/);
  expectProblem(values(undefined, [proj({ PARTICIPANTS: '[]' })]), /non-empty JSON array/);
  expectProblem(values(undefined, [proj({ PARTICIPANTS: JSON.stringify([{ provider_id: 'int_innov8', role: '' }]) })]), /role must be a non-empty text/);
  expectProblem(values(undefined, [proj({ PARTICIPANTS: JSON.stringify([{ provider_id: 'int_innov8', role: 'lead_integrator', email: 'x' }]) })]), /exactly provider_id and role/);
  expectProblem(values(undefined, [proj({ PARTICIPANTS: JSON.stringify([{ provider_id: 'int_innov8', role: 'lead_integrator' }, { provider_id: 'int_innov8', role: 'specialist_safety' }]) })]), /names int_innov8 twice/);
});

test('the two closed vocabularies: unknown evidence or project stages fail', () => {
  expectProblem(values([cap({ 'EVIDENCE STAGE': 'verified' })]), /EVIDENCE STAGE "verified"/);
  expectProblem(values(undefined, [proj({ STAGE: 'production' })]), /STAGE "production"/);
  expectProblem(values([cap({ SERVICE: '' })]), /SERVICE is empty/);
  // SERVICE, TASK, DELIVERY, roles and DATES are the sources' words, shown in full.
  assert.deepEqual(problemsOf(values([cap({ SERVICE: 'OEM-led robot and application engineering', TASK: 'Not established in reviewed sources', DELIVERY: 'RaaS pilot agreement' })], [proj({ DATES: 'Undated case on reviewed page' })])), []);
});

test('support tag: RMA only as a word, never inside "performance"', () => {
  const performance = { service: 'Programming and performance preparation', statement: 'Prepared a show.', support: '', delivery: 'demonstration' };
  assert.ok(!serviceTagsOf(performance).includes('support'), 'a performance role with no support statement is not support');
  assert.ok(!tagsOf({ services: 'Programming and performance preparation', support: '', delivery_model: '', teleoperation_and_data: '', roles: '', sectors: '', humanoid_platforms: '', service_coverage: '' }).services.includes('support'));
  assert.ok(serviceTagsOf({ service: 'RMA', statement: 'Returns handled under RMA.', support: '', delivery: '' }).includes('support'), 'standalone RMA stays support');
  assert.ok(tagsOf({ services: '', support: 'RMA and spares', delivery_model: '', teleoperation_and_data: '', roles: '', sectors: '', humanoid_platforms: '', service_coverage: '' }).services.includes('support'));
  const atlas = JSON.parse(read('data/integrators/atlas.json'));
  const tekio = atlas.providers.find((p) => p.id === 'int_tekio')?.capabilities.find((c) => c.service === 'Programming and performance preparation');
  // In the reviewed data its SUPPORT cell states support, so the tag comes from that statement, not from "performance".
  if (tekio) assert.ok(tekio.services.includes('support') && /\bsupport\b/i.test(tekio.support) && !serviceTagsOf({ ...tekio, support: '' }).includes('support'), 'Tekio: support only from its support statement');
});

test('tags read from the sources’ words with fixed vocabularies; unmatched or negated words are not tagged', () => {
  assert.equal(deliveryKindOf('OEM-led robot, orchestration and deployment'), 'oem');
  assert.equal(deliveryKindOf('Software and training-tool integration with system-integrator partner'), 'specialist');
  assert.equal(deliveryKindOf('Cloud, simulation and data infrastructure specialist'), 'specialist');
  assert.equal(deliveryKindOf('System integrator'), 'lead');
  assert.equal(deliveryKindOf('Joint implementation and robot deployment'), null);
  assert.equal(deliveryKindOf('Not established in reviewed sources'), null);
  assert.deepEqual(tasksOf('Transfer totes between existing warehouse automation'), ['tote_handling', 'transport']);
  assert.deepEqual(tasksOf('Factory demonstration; task not described in retrieved text'), []);
  assert.deepEqual(tasksOf('Not established in reviewed sources'), []);
});

test('sources: https, no credentials, no keys, no private hosts; one locator per source; ISO check dates', () => {
  for (const [u, re] of [['http://example.com/x', /not https/], ['https://user:pw@example.com/x', /credentials/], ['https://example.com/x?token=abc', /key or token/], [`https://${['docs', 'google', 'com'].join('.')}/document/x`, /private document host/], ['not a url', /not a valid address/]]) {
    expectProblem(values([cap({ 'SOURCE URL': u })]), re);
  }
  assert.equal(urlProblem('https://www.example.com/page#section'), null);
  expectProblem(values([cap({ 'SOURCE URL': '' })]), /no source address/);
  expectProblem(values([cap({ 'SOURCE LOCATOR': '' })]), /no source locator/);
  assert.deepEqual(problemsOf(values(undefined, [proj({ 'SOURCE LOCATORS': 'Pages 1-2 of both' })])), [], 'one locator may cover every source');
  expectProblem(values(undefined, [proj({ 'SOURCE URLS': 'https://example.com/a\nhttps://example.com/b\nhttps://example.com/c', 'SOURCE LOCATORS': 'Page 1\nTable 2' })]), /3 source address\(es\) but 2 locators/);
  expectProblem(values([cap({ 'CHECKED AT': '30/11/2026' })]), /not an ISO date/);
  expectProblem(values([cap({ 'CHECKED AT': '2026-02-30' })]), /not an ISO date/);
  assert.equal(urlProblem('https://www.piagroup.com/en/news/2026-11-26-humanoid-robots-make-their-way-onto-the-factory-floor/'), null);
  assert.deepEqual(problemsOf(values([cap({ 'SOURCE URL': 'https://www.capgemini.com/wp-content/uploads/2025/11/11_04_Orano-Capgemini-AI-Robotics-Lab-story.pdf' })])), [], 'a long slug is not a document id');
});

test('statement, limitations and the rest of the required fields', () => {
  expectProblem(values([cap({ STATEMENT: '' })]), /STATEMENT is empty/);
  expectProblem(values([cap({ LIMITATIONS: '' })]), /LIMITATIONS is empty/);
  expectProblem(values(undefined, [proj({ NAME: '' })]), /NAME is empty/);
  expectProblem(values(undefined, [proj({ LIMITATIONS: '' })]), /LIMITATIONS is empty/);
});

test('participant roles and every source locator are checked for private content, raw and in the snapshot', () => {
  expectProblem(values(undefined, [proj({ PARTICIPANTS: JSON.stringify([{ provider_id: 'int_innov8', role: 'Lead, contact ops@example.com' }]) })]), /PARTICIPANTS role of int_innov8 contains an email address/);
  expectProblem(values(undefined, [proj({ 'SOURCE LOCATORS': 'Page 1, call +34 600 123 456\nTable 2' })]), /phone number/);
  expectProblem(values([cap({ 'SOURCE LOCATOR': 'Ask sales@example.com' })]), /email address/);
  const snap = buildEvidenceSnapshot(readIntegratorEvidence(values(), ids), { exportedAt: '2026-12-01T00:00:00.000Z' });
  const bad = structuredClone(snap);
  bad.projects[0].participants[0].role = 'Lead (ops@example.com)';
  bad.projects[0].sources[1].locator = 'Table 2, +34 600 123 456';
  bad.capabilities[0].source.locator = 'Section 3, sales@example.com';
  const p = evidenceSnapshotProblems(bad, ids);
  assert.ok(p.some((x) => /participant role of int_innov8 contains an email address/.test(x)), p.join('\n'));
  assert.ok(p.some((x) => /project proj_test_one: source locator contains a phone number/.test(x)), p.join('\n'));
  assert.ok(p.some((x) => /capability cap_test_one: source locator contains an email address/.test(x)), p.join('\n'));
});

test('no personal contacts, private briefs or workbook ids in any cell', () => {
  expectProblem(values([cap({ SUPPORT: 'Write to sales@example.com' })]), /email address/);
  expectProblem(values(undefined, [proj({ CONDITIONS: 'Call +34 600 123 456' })]), /phone number/);
  // Built at run time so no document-id-shaped literal sits in Git (tools/check-public.mjs, rule 1).
  const fakeId = ['1Ab', 'CdEf', 'GhIj', 'KlMn', 'OpQr', 'StUv', 'WxYz', '0123', '4567', '89ab', 'cdEF'].join('');
  expectProblem(values(undefined, [proj({ RESULTS: `See document ${fakeId}` })]), /workbook or document identifier/);
  expectProblem(values(undefined, [proj({ RESULTS: `See ${['spreadsheets', 'd'].join('/')}/x` })]), /workbook or document identifier/);
  assert.deepEqual(problemsOf(values(undefined, [proj({ RESULTS: '206/207 parts; 99.5% over 60 min; 2,000 000 cycles' })])), []);
});

test('OEM context: the reviewed Roles cell turns integration into OEM-led delivery; specialist stays; unknown stays unknown', () => {
  const oemRoles = 'OEM-led integration and deployment; software and AI';
  assert.deepEqual(contextualKind('lead', oemRoles).kind, 'oem');
  assert.deepEqual(contextualKind('specialist', oemRoles).kind, 'specialist');
  assert.deepEqual(contextualKind(null, oemRoles, { participant: true }).kind, 'oem');
  assert.equal(contextualKind(null, oemRoles).kind, null, 'a statement with no kind stays unknown');
  assert.equal(contextualKind('lead', 'System integrator').kind, 'lead', 'no OEM context: integration stays lead');
  assert.equal(contextualKind(null, 'System integrator', { participant: true }).kind, null);
  assert.match(contextualKind('lead', oemRoles).basis, /Roles cell states OEM-led/);
  // On the published atlas (the reviewed data of 1 Dec 2026).
  const atlas = JSON.parse(read('data/integrators/atlas.json'));
  if (!atlas.counts.linked_projects) return;
  const kindIn = (proj, prov) => atlas.projects.find((x) => x.id === proj)?.dossier.participants.find((x) => x.provider_id === prov)?.kind;
  assert.equal(kindIn('proj_agibot_longcheer_nanchang', 'int_agibot'), 'oem', 'AgiBot at Longcheer: OEM-led, not an SI lead');
  assert.equal(kindIn('proj_pia_siemens_amberg', 'int_agibot'), 'specialist', 'AgiBot supplying PIA stays specialist');
  assert.equal(kindIn('proj_pia_siemens_amberg', 'int_pia_automation'), 'lead', 'PIA, a system integrator, stays lead');
  assert.equal(kindIn('proj_huawei_topstar_solution', 'int_topstar'), 'oem');
  assert.equal(kindIn('proj_robotera_china_post', 'int_robotera'), 'oem');
  const by = new Map(atlas.providers.map((p) => [p.id, p]));
  for (const id of ['int_agibot', 'int_topstar', 'int_robotera']) assert.ok(!by.get(id).tags.delivery.includes('lead'), `${id}: never an independent SI lead`);
  for (const p of atlas.providers) if (/\boem[- ]led\b/i.test(p.fields.roles)) assert.ok(!p.tags.delivery.includes('lead') && p.tags.delivery.includes('oem'), `${p.id}: OEM context`);
});

test('announced work: tasks planned, not documented; raw evidence stages preserved', () => {
  const atlas = JSON.parse(read('data/integrators/atlas.json'));
  if (!atlas.counts.linked_projects) return;
  const by = new Map(atlas.providers.map((p) => [p.id, p]));
  const top = by.get('int_topstar');
  assert.deepEqual(top.tags.tasks, [], 'Topstar has only an announced solution');
  assert.ok(top.tags.tasks_planned.includes('tote_handling'));
  const huawei = by.get('int_huawei_cloud');
  assert.ok(!huawei.tags.tasks.includes('tote_handling') && huawei.tags.tasks_planned.includes('tote_handling'));
  const capTop = top.capabilities.find((c) => c.project_id === 'proj_huawei_topstar_solution' && c.evidence_stage !== 'offered');
  assert.equal(capTop.task_status, 'planned');
  const raw = JSON.parse(read('data/integrators/evidence.json')).capabilities.find((c) => c.id === capTop.id);
  assert.equal(capTop.evidence_stage, raw.evidence_stage, 'the source stage is kept as recorded');
  const page = read('integrators/index.html');
  assert.match(page, /Tasks announced or planned/);
  assert.match(page, /<dt>Delivery role stated<\/dt>/);
  assert.doesNotMatch(page, /<dt>Delivery role<\/dt>|Delivery documented/);
});

test('public counters and copy agree with the merged atlas', () => {
  const atlas = JSON.parse(read('data/integrators/atlas.json'));
  const page = read('integrators/index.html');
  const n = atlas.counts;
  assert.equal(n.named_projects, atlas.projects.length);
  const overlap = atlas.projects.filter((p) => p.type !== 'linked' && p.dossier).length;
  assert.equal(n.reviewed_projects + n.linked_projects - overlap, n.named_projects);
  if (overlap) assert.match(page, new RegExp(`${overlap} project.*in both sets.*counted once`));
  assert.equal(n.dossier_stages.reduce((a, x) => a + x.count, 0), n.linked_projects);
  assert.equal(atlas.projects.filter((p) => /Novares/.test(p.name)).length, 1, 'a shared project once');
  assert.match(page, new RegExp(`<dt>Named projects and collaborations</dt><dd>${n.named_projects}<`));
  assert.match(page, new RegExp(`${n.named_projects} named projects and collaborations, each listed once`));
  if (n.linked_projects) assert.match(page, new RegExp(`${n.reviewed_projects} from our reviewed reading and ${n.linked_projects} project dossiers`));
  const g = atlas.groups.find((x) => x.id === 'corroborated_project');
  assert.match(page, new RegExp(`In the reviewed evidence grouping of providers, ${g.count} are grouped as`));
  assert.doesNotMatch(page, /Named customer projects|airport programme|customer projects or pilots, as the Novares/);
  assert.equal((page.match(/<li class="pj" /g) ?? []).length, n.named_projects);
  assert.match(page, new RegExp(`<dt>Publish a price</dt><dd>${n.priced}<`));
  if (n.priced) assert.doesNotMatch(page, /No record publishes a humanoid project price/);
});

test('public snapshot: allowlisted fields, references to current providers, and the committed file is valid', () => {
  const snap = buildEvidenceSnapshot(readIntegratorEvidence(values(), ids), { exportedAt: '2026-12-01T00:00:00.000Z' });
  assert.deepEqual(evidenceSnapshotProblems(snap, ids), []);
  assert.equal(snap.projects[0].sources[1].locator, 'Table 2');
  assert.deepEqual(snap.projects[0].unknown, []);
  const tampered = structuredClone(snap);
  tampered.capabilities[0].contact = 'x';
  tampered.projects[0].participants.push({ provider_id: 'int_gone', role: 'operator' });
  const p = evidenceSnapshotProblems(tampered, ids);
  assert.ok(p.some((x) => /outside the allowlist: contact/.test(x)));
  assert.ok(p.some((x) => /int_gone is not in Integrators/.test(x)));
  const committed = JSON.parse(read('data/integrators/evidence.json'));
  assert.deepEqual(evidenceSnapshotProblems(committed, ids), []);
  assert.equal(committed.version, 1);
});

test('the exporter checks the Integrators tab of the export against the published providers', () => {
  const rows = JSON.parse(read('data/preview/integrators.json')).rows;
  const fields = INTEGRATOR_HEADERS.map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_'));
  const tab = [INTEGRATOR_HEADERS, ...rows.map((r) => fields.map((f) => r[f] ?? ''))];
  const ok = evidenceFromExport({ Integrators: tab, ...values() }, { exportedAt: '2026-12-01T00:00:00.000Z' });
  assert.equal(ok.counts.capabilities, 1);
  const missing = [tab[0], ...tab.slice(1).filter((r) => r[3] !== 'int_ca3')];
  assert.throws(() => evidenceFromExport({ Integrators: missing, ...values() }, { exportedAt: 'x' }), /int_ca3 is published but no longer in the Integrators tab/);
  assert.throws(() => evidenceFromExport(values([cap({ 'EVIDENCE STAGE': 'nope' })]), { exportedAt: 'x' }), /not valid/);
  const empty = evidenceFromExport({}, { exportedAt: '2026-12-01T00:00:00.000Z' });
  assert.equal(empty.counts.capabilities + empty.counts.projects, 0);
});

// A synthetic snapshot on real provider ids, for the merge and the pages. Never written to disk.
const synthetic = (projs = [proj()], caps = [
  cap(),
  cap({ 'CAPABILITY ID': 'cap_test_bleu', 'PROVIDER ID': 'int_bleu', SERVICE: 'software', DELIVERY: 'specialist', 'SERVICE TERRITORY': 'France', 'EVIDENCE STAGE': 'partner_documented' }),
  cap({ 'CAPABILITY ID': 'cap_test_tompkins', 'PROVIDER ID': 'int_tompkins', SERVICE: 'integration', TASK: 'tote_handling', DELIVERY: 'oem_led', 'SERVICE TERRITORY': 'United States', PLATFORM: 'Agility Robotics Digit', 'EVIDENCE STAGE': 'partner_documented' }),
  cap({ 'CAPABILITY ID': 'cap_test_gmo', 'PROVIDER ID': 'int_gmo_air', SERVICE: 'integration', TASK: 'inspection', 'SERVICE TERRITORY': 'China not established; Japan', PLATFORM: 'Unitree G1', 'EVIDENCE STAGE': 'offered' }),
]) => buildEvidenceSnapshot(readIntegratorEvidence(values(caps, projs), ids), { exportedAt: '2026-12-01T00:00:00.000Z' });
// Synthetic evidence has its own project ids; production dossier links belong only to the production snapshot.
const review = () => ({ ...JSON.parse(read('tools/integrators-review.json')), project_links: {} });

test('merge: capabilities, tasks, delivery kinds and regions, without inference from a headquarters', () => {
  const { atlas, problems } = buildAtlas({ evidence: synthetic(), review: review() });
  assert.deepEqual(problems, []);
  const by = new Map(atlas.providers.map((p) => [p.id, p]));
  assert.deepEqual(by.get('int_innov8').tags.tasks, ['part_handling']);
  assert.deepEqual(by.get('int_innov8').tags.delivery, ['lead']);
  assert.deepEqual(by.get('int_bleu').tags.delivery, ['specialist']);
  assert.deepEqual(by.get('int_tompkins').tags.delivery, ['oem']);
  assert.ok(by.get('int_tompkins').tags.regions.includes('r-usa'));
  assert.ok(!by.get('int_gmo_air').tags.regions.includes('r-china'), 'a negated clause is not coverage');
  assert.ok(!by.get('int_ricoh_usa').tags.regions.includes('r-usa'), '"North America" does not place a provider in the United States');
  assert.ok(!by.get('int_mera').tags.regions.includes('r-usa') && by.get('int_mera').tags.regions.includes('r-europe'), '"worldwide" is not a region');
  for (const p of atlas.providers) assert.ok(!(p.tags.regions ?? []).length || [...p.tags.territories, ...p.tags.capability_territories].length, `${p.id}: a region needs a stated territory`);
  assert.equal(by.get('int_innov8').capabilities[0].source.locator, 'Page 2, section Results');
  assert.equal(atlas.counts.capabilities, 4);
  assert.deepEqual(regionsOf(territoriesOfStatement('Shenzhen headquarters; service territory not established')), []);
});

test('merge: a reviewed project keeps its id; the same project in the tab is linked, never listed twice', () => {
  const novares = proj({ 'PROJECT ID': 'proj_novares_sesena', NAME: 'Novares Lens/Seseña humanoid proof of concept', CUSTOMER: 'Novares' });
  // Not linked: refused as a duplicate of the reviewed project.
  const unlinked = buildAtlas({ evidence: synthetic([novares]), review: review() });
  assert.ok(unlinked.problems.some((x) => /link it in project_links instead of listing it twice/.test(x)));
  // Linked: one project, the reviewed id and anchor, with the dossier.
  const r = review();
  r.project_links = { 'novares-sesena': 'proj_novares_sesena' };
  const { atlas, problems } = buildAtlas({ evidence: synthetic([novares]), review: r });
  assert.deepEqual(problems, []);
  const list = atlas.projects.filter((p) => /Novares/.test(p.name));
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'novares-sesena');
  assert.equal(list[0].dossier.evidence_id, 'proj_novares_sesena');
  assert.equal(atlas.counts.corroborated_projects, 4, 'reviewed counts unchanged');
  // Two links to one dossier, or a reviewed participant missing from PARTICIPANTS, are refused.
  const twice = review();
  twice.project_links = { 'novares-sesena': 'proj_novares_sesena', 'orano-hoxo': 'proj_novares_sesena' };
  assert.ok(buildAtlas({ evidence: synthetic([novares]), review: twice }).problems.some((x) => /linked to both/.test(x)));
  const onlyInnov8 = proj({ 'PROJECT ID': 'proj_novares_sesena', NAME: 'Novares Lens/Seseña humanoid proof of concept', PARTICIPANTS: JSON.stringify([{ provider_id: 'int_innov8', role: 'lead_integrator' }]) });
  assert.ok(buildAtlas({ evidence: synthetic([onlyInnov8]), review: r }).problems.some((x) => /int_bleu is a reviewed participant but not in proj_novares_sesena/.test(x)));
});

test('pages: task and delivery filters, regions, comparison of up to three, dossiers and capability sources', () => {
  const { atlas } = buildAtlas({ evidence: synthetic(), review: review() });
  const companyPath = (id) => `/companies/${id.replace(/^int_/, '').replace(/_/g, '-')}/`;
  const links = { companyPath, casePath: () => null, robotPath: () => null, makerPath: () => null };
  const html = renderIntegratorsCategory(atlas, { ...links, index: 4, total: 11, badgeHtml: '' });
  for (const f of ['q', 'role', 'service', 'task', 'delivery', 'platform', 'sector', 'territory', 'evidence', 'counted']) assert.match(html, new RegExp(`name="${f}"`), f);
  assert.match(html, /<option value="r-usa">/);
  assert.match(html, /<option value="r-china">/, 'China is named by catalogue coverage cells');
  assert.equal((html.match(/<template data-cmp="int_/g) ?? []).length, atlas.providers.length);
  assert.equal((html.match(/class="ip-cmp-in"/g) ?? []).length, atlas.providers.length);
  for (const c of COMPARE_CRITERIA) assert.equal((html.match(new RegExp(`data-c="${c.id}"`, 'g')) ?? []).length, atlas.providers.length);
  assert.match(html, /There is no score and no ranking/);
  assert.match(html, /Project dossier: participants, site, stage, results and sources/);
  assert.match(html, /data-delivery="oem"/);
  const p = atlas.providers.find((x) => x.id === 'int_innov8');
  const prof = renderIntegratorProfile(p, atlas, links);
  assert.match(prof, /Capabilities from linked sources/);
  assert.match(prof, /Page 2, section Results/);
  assert.match(prof, /checked 2026-11-30/);
  assert.match(prof, /Project dossiers/);
  assert.match(prof, /specialist_software <span class="dim">\(read as Specialist\)/);
  assert.match(prof, /Reported by/);
  assert.doesNotMatch(html + prof, /--pink|docs\.google\.com/);
});

test('the published category page is complete without JavaScript and carries the comparison', () => {
  const atlas = JSON.parse(read('data/integrators/atlas.json'));
  const page = read('integrators/index.html');
  assert.match(page, /id="compare-selected"/);
  assert.match(page, /Comparing needs JavaScript/);
  assert.equal((page.match(/<template data-cmp="int_/g) ?? []).length, atlas.providers.length);
  assert.match(page, /<label class="ip-cmp" hidden>/, 'compare boxes appear only with JavaScript');
  assert.match(page, /id="cmp-tray" hidden/);
  assert.equal((page.match(/<tr data-id="int_/g) ?? []).length, atlas.providers.length, 'the services table stays');
  assert.doesNotMatch(read('assets/integrators.css'), /pink/);
  const js = read('assets/integrators.js');
  assert.match(js, /const MAX = 3;/);
  assert.match(js, /aria-label': `Remove/);
});

// ---- the shortlist on synthetic fixtures
const FIX = 'tools/fixtures/integrator-shortlist/';
const fixtures = readdirSync(new URL(FIX, root)).filter((f) => f.endsWith('.json')).map((f) => ({ file: f, fx: JSON.parse(read(FIX + f)) }));
const run = (fx) => { const inputs = loadFixture(fx); assert.deepEqual(inputs.problems, [], 'fixture evidence reads with the production reader'); return qualifyShortlist(fx.case, inputs); };

test('six synthetic fixtures: Spain industrial, USA logistics, China industrial and three contrasts', () => {
  assert.equal(fixtures.length, 6);
  for (const { file, fx } of fixtures) {
    assert.equal(fx.synthetic, true, file);
    assert.equal(fx.case.synthetic, true, file);
    for (const p of fx.providers) assert.match(p.provider_id, /^int_synth_/, `${file}: synthetic provider ids only`);
    for (const c of fx.capabilities) assert.match(c['SOURCE URL'], /^https:\/\/example\.com\//, `${file}: synthetic sources only`);
  }
  const regions = new Set(fixtures.map(({ fx }) => fx.case.site.territory));
  for (const t of ['spain', 'united-states', 'china']) assert.ok(regions.has(t), t);
});

for (const { file, fx } of fixtures) {
  test(`fixture ${file}: gates, eligibility and confidence as expected`, () => {
    const r = run(fx);
    const e = fx.expect;
    assert.equal(r.status, e.status);
    assert.deepEqual(r.eligible.map((x) => x.provider_id).sort(), [...e.eligible].sort());
    for (const [id, level] of Object.entries(e.confidence ?? {})) {
      const x = r.eligible.find((y) => y.provider_id === id);
      assert.equal(x.confidence.level, level, `${id} confidence`);
      assert.ok(x.confidence.reasons.length, `${id}: the confidence is explained`);
    }
    if (e.complements) assert.deepEqual(r.complements.map((x) => x.provider_id).sort(), [...e.complements].sort());
    for (const [id, gate] of e.to_resolve ?? []) assert.ok(r.to_resolve.some((x) => x.provider_id === id && x.gate === gate), `${id} ${gate} to resolve`);
    for (const id of e.excluded ?? []) assert.ok(![...r.eligible, ...r.complements, ...r.to_resolve].some((x) => x.provider_id === id), `${id} never an option`);
    for (const id of e.not_listed ?? []) assert.ok(![...r.eligible, ...r.complements].some((x) => x.provider_id === id), `${id} not listed`);
    if (e.mode) assert.equal(r.mode, e.mode);
    if (e.documented_projects) assert.deepEqual(r.documented_projects.sort(), e.documented_projects);
    if (e.shared_projects) assert.deepEqual(r.shared_projects, e.shared_projects);
    // No score anywhere: only gates, levels and reasons.
    assert.doesNotMatch(JSON.stringify(r), /"(score|rank|points|total)"/i);
    for (const x of r.eligible) {
      assert.ok(x.cases.length || x.case_gap, 'a documented case or an explicit gap');
      assert.ok(x.commercial_unknowns.includes('Availability and lead time not established without supplier contact'));
    }
    assert.match(r.supplier_contact, /separate phase/);
    assert.match(worksheetDraft(r), /## Reviewer choice/);
  });
}

test('unknown coverage: a headquarters, a documented case, a region or "worldwide" never pass the territory gate', () => {
  const cn = run(fixtures.find((f) => f.file === 'china-industrial.json').fx);
  assert.match(cn.to_resolve.find((x) => x.provider_id === 'int_synth_omega').note, /a case, not service eligibility/);
  const es = run(fixtures.find((f) => f.file === 'spain-industrial.json').fx);
  assert.match(es.to_resolve.find((x) => x.provider_id === 'int_synth_epsilon').note, /Madrid, Spain \(headquarters\)\) is not coverage/);
  assert.match(es.to_resolve.find((x) => x.provider_id === 'int_synth_gamma').note, /regional or worldwide/);
  const us = run(fixtures.find((f) => f.file === 'usa-logistics.json').fx);
  assert.match(us.to_resolve.find((x) => x.provider_id === 'int_synth_mu').note, /north-america/);
  const pt = run(fixtures.find((f) => f.file === 'contrast-coverage-budget.json').fx);
  assert.ok(pt.to_resolve.some((x) => x.provider_id === 'int_synth_hh' && x.gate === 'territory'), '"Portugal not established" is not coverage');
});

test('a platform on a roadmap or only evaluated is not compatibility', () => {
  const es = run(fixtures.find((f) => f.file === 'spain-industrial.json').fx);
  const t = es.to_resolve.find((x) => x.provider_id === 'int_synth_theta' && x.gate === 'platform');
  assert.ok(t, 'theta is held at the platform gate');
  assert.match(t.note, /roadmap/);
});

test('duplicated projects: a shared project is counted once and flagged', () => {
  const es = run(fixtures.find((f) => f.file === 'spain-industrial.json').fx);
  assert.equal(es.documented_projects.filter((x) => x === 'proj_synth_es_pilot').length, 1);
  assert.match(es.eligible.find((x) => x.provider_id === 'int_synth_alpha').confidence.reasons.join(' '), /counted once/);
  const us = run(fixtures.find((f) => f.file === 'usa-logistics.json').fx);
  assert.deepEqual(us.shared_projects, ['proj_synth_us_dc']);
});

test('conflicting roles: an offer to lead contradicted by a documented specialist role is resolved first', () => {
  const us = run(fixtures.find((f) => f.file === 'usa-logistics.json').fx);
  const k = us.to_resolve.find((x) => x.provider_id === 'int_synth_kappa');
  assert.equal(k.result, 'conflict');
  assert.match(k.note, /specialist under another lead/);
  assert.ok(!us.eligible.some((x) => x.provider_id === 'int_synth_kappa'));
});

test('insufficient candidates: resolve before payment, or a changed scope agreed in writing', () => {
  const cn = run(fixtures.find((f) => f.file === 'china-industrial.json').fx);
  assert.equal(cn.status, 'insufficient');
  assert.match(cn.action, /resolve before payment/);
  assert.match(cn.action, /Never fill the list with ineligible providers/);
  const pt = fixtures.find((f) => f.file === 'contrast-coverage-budget.json').fx;
  assert.equal(run(pt).status, 'scope_change_agreed');
  const notAgreed = structuredClone(pt);
  notAgreed.case.agreed_scope_change.agreed_in_writing = false;
  assert.equal(run(notAgreed).status, 'insufficient');
});

test('disclosures and specialists: sponsorship is recorded apart; specialists complement a lead', () => {
  const es = run(fixtures.find((f) => f.file === 'spain-industrial.json').fx);
  const beta = es.eligible.find((x) => x.provider_id === 'int_synth_beta');
  assert.equal(beta.disclosures[0].kind, 'sponsorship', 'recorded, and still eligible on the evidence');
  assert.ok(es.complements.some((x) => x.provider_id === 'int_synth_delta'));
  const pp = run(fixtures.find((f) => f.file === 'contrast-postpone-prerequisites.json').fx);
  assert.match(pp.mode_note, /do not trigger a robot purchase/);
});

test('announced partner-documented work is never a delivered case or high confidence', () => {
  const fx = structuredClone(fixtures.find((f) => f.file === 'usa-logistics.json').fx);
  // A partner-documented statement whose only project is announced.
  fx.providers.push({ provider_id: 'int_synth_plan', name: 'Synthetic Plan Systems', roles: 'System integration', service_coverage: 'United States', humanoid_platforms: '', catalog_status: 'Humanoid-specific provider' });
  fx.capabilities.push({ ...fx.capabilities[0], 'CAPABILITY ID': 'cap_synth_plan_integration', 'PROVIDER ID': 'int_synth_plan', 'SOURCE URL': 'https://example.com/synthetic/proj_synth_plan', 'EVIDENCE STAGE': 'partner_documented', DELIVERY: 'lead_integration', 'SERVICE TERRITORY': 'United States' });
  fx.capabilities.push({ ...fx.capabilities[1], 'CAPABILITY ID': 'cap_synth_plan_support', 'PROVIDER ID': 'int_synth_plan', 'SOURCE URL': 'https://example.com/synthetic/proj_synth_plan', 'EVIDENCE STAGE': 'partner_documented', DELIVERY: 'lead_integration', 'SERVICE TERRITORY': 'United States' });
  fx.projects.push({ ...fx.projects[1], 'PROJECT ID': 'proj_synth_plan', NAME: 'Synthetic announced tote programme', STAGE: 'announced', 'SOURCE URLS': 'https://example.com/synthetic/proj_synth_plan', PARTICIPANTS: JSON.stringify([{ provider_id: 'int_synth_plan', role: 'lead_integrator' }]) });
  const r = run(fx);
  const x = r.eligible.find((y) => y.provider_id === 'int_synth_plan');
  assert.ok(x, 'eligible on role offered or announced, territory and services');
  assert.equal(x.gates.role.strength, 'offered');
  assert.equal(x.cases.length, 0, 'an announced project is not a documented case');
  assert.equal(x.confidence.level, 'low');
  assert.match(x.confidence.reasons.join(' '), /Announced or planned only, not counted as delivered: .*Partner-documented, as recorded/);
});

test('OEM-led delivery is an option but never presented as an independent system integrator', () => {
  const us = run(fixtures.find((f) => f.file === 'usa-logistics.json').fx);
  const lambda = us.eligible.find((x) => x.provider_id === 'int_synth_lambda');
  assert.equal(lambda.gates.role.delivery, 'oem');
  assert.match(lambda.gates.role.note, /OEM-led delivery, not an independent system integrator/);
  const fx = structuredClone(fixtures.find((f) => f.file === 'usa-logistics.json').fx);
  fx.providers.find((p) => p.provider_id === 'int_synth_omicron').roles = 'OEM-led integration and deployment';
  const omicron = run(fx).eligible.find((x) => x.provider_id === 'int_synth_omicron');
  assert.equal(omicron.gates.role.delivery, 'oem', 'integration by an OEM reads as OEM-led');
});

test('another robot class: the helper routes to a separately sourced search and excludes nobody', () => {
  const fx = structuredClone(fixtures.find((f) => f.file === 'spain-industrial.json').fx);
  fx.case.robot_class = 'amr';
  const r = run(fx);
  assert.equal(r.status, 'manual_search_required');
  assert.equal(r.eligible.length + r.complements.length + r.to_resolve.length, 0);
  assert.equal(r.action, OTHER_CLASS_NOTE);
  assert.match(r.action, /separately sourced manual or wider search, before payment/);
  assert.match(r.action, /Humanoid scope unconfirmed in this directory is not a reason to exclude/);
  fx.case.robot_class = 'spaceship';
  assert.throws(() => run(fx), /robot_class must be one of/);
});

test('territory: capability coverage counts when its free-text SERVICE maps to a needed service, not otherwise', () => {
  const fx = structuredClone(fixtures.find((f) => f.file === 'spain-industrial.json').fx);
  const base = fx.capabilities[0];
  const unknownCoverage = 'Not established in reviewed sources';
  fx.providers.push(
    { provider_id: 'int_synth_freetext', name: 'Synthetic Free Text', roles: 'Robotics engineering', service_coverage: unknownCoverage, humanoid_platforms: 'Unitree G1', catalog_status: 'Humanoid-specific provider' },
    { provider_id: 'int_synth_unrelated', name: 'Synthetic Unrelated', roles: 'Robotics engineering', service_coverage: unknownCoverage, humanoid_platforms: 'Unitree G1', catalog_status: 'Humanoid-specific provider' },
  );
  fx.capabilities.push(
    // Free-text SERVICE that reads as integration, with the site country named in the capability.
    { ...base, 'CAPABILITY ID': 'cap_synth_freetext_project', 'PROVIDER ID': 'int_synth_freetext', SERVICE: 'Joint task programming and robot integration', DELIVERY: 'trial', STATEMENT: 'Programmed and integrated a humanoid for part transfer.', 'SERVICE TERRITORY': 'Spain', 'EVIDENCE STAGE': 'provider_documented', 'SOURCE URL': 'https://example.com/synthetic/freetext' },
    // Coverage only from an unrelated service; the integration statement names no territory.
    { ...base, 'CAPABILITY ID': 'cap_synth_unrelated_show', 'PROVIDER ID': 'int_synth_unrelated', SERVICE: 'Event choreography for shows', TASK: 'Prepare event choreography', DELIVERY: 'demonstration', STATEMENT: 'Prepared a show.', 'SERVICE TERRITORY': 'Spain', 'EVIDENCE STAGE': 'provider_documented', 'SOURCE URL': 'https://example.com/synthetic/unrelated-show' },
    { ...base, 'CAPABILITY ID': 'cap_synth_unrelated_integration', 'PROVIDER ID': 'int_synth_unrelated', SERVICE: 'Robot integration', DELIVERY: 'pilot', STATEMENT: 'Integrated a humanoid cell.', 'SERVICE TERRITORY': '', 'EVIDENCE STAGE': 'provider_documented', 'SOURCE URL': 'https://example.com/synthetic/unrelated-integration' },
  );
  const r = run(fx);
  const free = r.eligible.find((x) => x.provider_id === 'int_synth_freetext');
  assert.ok(free, 'eligible through the capability coverage');
  assert.equal(free.gates.territory.result, 'pass');
  assert.equal(free.gates.territory.strength, 'capability');
  assert.match(free.gates.territory.note, /cap_synth_freetext_project/);
  assert.ok(!r.eligible.some((x) => x.provider_id === 'int_synth_unrelated'), 'an unrelated service supplies no coverage');
  assert.ok(r.to_resolve.some((x) => x.provider_id === 'int_synth_unrelated' && x.gate === 'territory'));
});

test('cases are validated before any gate', () => {
  const fx = structuredClone(fixtures[0].fx);
  fx.case.site.territory = 'europe';
  assert.throws(() => run(fx), /must be a country/);
  const fy = structuredClone(fixtures[0].fx);
  delete fy.case.reviewer;
  assert.throws(() => run(fy), /reviewer/);
});

test('report procedure: the three-integrator section, the worksheet template and the unchanged deadline', () => {
  const agente = read('ops/agente-robot-integration.md');
  for (const re of [/## Integration options: three providers/, /Eligibility gates/, /one preferred/i, /high, medium or low/i, /No regional quotas/i, /fewer than three/i, /before payment/i, /separate phase/i, /postpone or stop/i, /conflicts of interest and sponsorship/i, /source cut-off/i]) assert.match(agente, re);
  const ops = read('ops/informes-a-medida.md');
  assert.match(ops, /Integration options in the Robot integration diagnostic/);
  assert.match(ops, /24 hours of confirmed payment|payment confirmation plus 24 hours/);
  assert.match(agente, /another robot class/i);
  assert.match(agente, /humanoid Integrators directory only/);
  const ws = read('ops/integrator-shortlist/worksheet-template.md');
  assert.match(ws, /Robot class recommended/);
  assert.match(ws, /separately sourced/);
  for (const re of [/Scope and role/, /Task/, /Site service coverage and source/, /Platform compatibility/, /Relevant documented cases/, /Support/, /Dependencies/, /Commercial unknowns/, /Sources and date/, /Next step/, /Confidence/, /Conflicts of interest and sponsorship/]) assert.match(ws, re);
  assert.doesNotMatch(ws, /@[a-z0-9-]+\.[a-z]{2,}/i, 'no contact details in the template');
});

test('Public accounts are source-checked references, never client ratings', () => {
  const records = JSON.parse(read('tools/integrator-references.json'));
  const providers = JSON.parse(read('data/integrators/atlas.json')).providers;
  checkReferences(records, providers);
  const bravo = records.filter((x) => x.provider === 'int_bravo');
  assert.deepEqual(bravo.map((x) => [x.kind, x.sources.length]), [['participant', 3], ['collaboration', 2]]);
  const html = read('companies/bravo/index.html');
  const section = html.slice(html.indexOf('<section aria-labelledby="public-references">'), html.indexOf('<h3>Sources for this profile'));
  assert.equal((section.match(/<article /g) ?? []).length, 2);
  assert.match(section, /Provider accounts/);
  assert.match(section, /No verified client reviews are published/);
  assert.match(section, /Publication date uncertain/);
  assert.doesNotMatch(section, /★|aggregateRating|ratingValue|<form|<input|<script|verified purchase|five stars/i);
  for (const r of bravo) for (const s of r.sources) {
    assert.equal(html.split(s.url).length, 2);
    assert.ok(section.includes(s.author.replaceAll('&', '&amp;')));
    if (s.published) assert.ok(section.includes('datetime="' + s.published + '"'));
  }
  const other = read('companies/intec/index.html');
  assert.ok(other.includes('id="client-reviews"') && !other.includes(bravo[0].sources[0].url));
  for (const edit of [
    (r) => { r.kind = 'verified'; }, (r) => { r.status = 'hold'; },
    (r) => { r.provider = 'unknown'; }, (r) => { r.rating = 5; },
    (r) => { r.checked = '2026-02-30'; }, (r, s) => { s.published = '2027-01-01'; },
    (r, s) => { s.author = ''; }, (r, s) => { s.relationship = ''; },
    (r, s) => { s.url = 'javascript:void(0)'; }, (r, s) => { s.url += '?tracking=true'; },
    (r, s) => { r.sources.push({ ...s, url: s.url.replace(/-[^-]+$/, '-copy') }); },
    (r, s) => { s.email = 'test@example.invalid'; },
  ]) {
    const r = structuredClone(bravo[0]);
    edit(r, r.sources[0]);
    assert.throws(() => checkReferences([r], providers));
  }
  assert.throws(() => checkReferences([bravo[0], bravo[0]], providers));
});
