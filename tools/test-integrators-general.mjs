#!/usr/bin/env node
// General robotics providers in Integrators (24 Dec 2026): listed and counted apart from humanoid providers. Run:
//   node --no-warnings --test tools/test-integrators-general.mjs      (also imported by tools/test-integrators.mjs, CI)
// Fictional rows only, in memory (tools/fixtures/integrators-general.mjs); nothing is written.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HUMANOID_CELLS, INTEGRATOR_FIELDS, INTEGRATOR_HEADERS, selectIntegrators, tagsOf } from '../server/src/integrators/catalogue.js';
import { CAPABILITY_HEADERS, PROJECT_HEADERS, buildEvidenceSnapshot, readIntegratorEvidence } from '../server/src/integrators/evidence.js';
import { selectIntegrators as proposeIntegrators } from '../assets/integrator-selection-core.js';
import { buildAtlas } from './export-integrators.mjs';
import { buildEvolution } from './evolution-model.mjs';
import { evolutionSources } from './export-evolution.mjs';
import { qualifyShortlist } from './integrator-shortlist.mjs';
import { COMPARE_CRITERIA, renderIntegratorsCategory } from './integrators-view.mjs';
import { generalEvidenceTabs, generalReview, generalRows, generalSheetRows } from './fixtures/integrators-general.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const before = read('data/integrators/atlas.json');
const rows = read('data/preview/integrators.json').rows;
const committed = read('data/integrators/evidence.json');
const general = generalRows();
const ids = general.map((r) => r.provider_id);

const readGeneral = readIntegratorEvidence(generalEvidenceTabs(), new Set(ids));
const extra = buildEvidenceSnapshot(readGeneral, { exportedAt: committed.exported_at });
const evidence = { ...committed, capabilities: [...committed.capabilities, ...extra.capabilities], projects: [...committed.projects, ...extra.projects] };
evidence.counts = {
  ...committed.counts, capabilities: evidence.capabilities.length, projects: evidence.projects.length,
  providers_with_capabilities: new Set(evidence.capabilities.map((c) => c.provider_id)).size,
  providers_in_projects: new Set(evidence.projects.flatMap((p) => p.participants.map((x) => x.provider_id))).size,
};
const review = read('tools/integrators-review.json');
review.providers = { ...review.providers, ...generalReview() };
const { atlas: after, problems } = buildAtlas({ rows: [...rows, ...general.map((r, i) => ({ _row: 900 + i, ...r }))], evidence, review });
const by = new Map(after.providers.map((p) => [p.id, p]));
const page = (atlas) => renderIntegratorsCategory(atlas, { companyPath: (id) => `/companies/${id.slice(4)}/`, casePath: () => null, index: 4, total: 11, badgeHtml: '' });
const strip = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the three tables keep their 26, 15 and 16 columns', () => {
  assert.deepEqual([INTEGRATOR_HEADERS.length, CAPABILITY_HEADERS.length, PROJECT_HEADERS.length], [26, 15, 16]);
  assert.deepEqual(readGeneral.problems, []);
  assert.deepEqual(problems, []);
});

test('the reader accepts the general status only while no humanoid cell claims anything', () => {
  assert.equal(selectIntegrators([INTEGRATOR_HEADERS, ...generalSheetRows()]).rows.length, 4);
  for (const f of HUMANOID_CELLS) for (const value of ['Unitree G1', '', 'Not established for Unitree G1', 'Not disclosed; Unitree G1']) {
    const sheet = generalSheetRows();
    sheet[0][INTEGRATOR_FIELDS.indexOf(f)] = value;
    assert.throws(() => selectIntegrators([INTEGRATOR_HEADERS, ...sheet]), /general robotics provider|is empty/, `${f}: "${value}"`);
  }
});

test('every earlier record and figure is unchanged; the general part is counted apart', () => {
  const { general: apart, ...counts } = after.counts;
  assert.deepEqual(counts, before.counts);
  assert.deepEqual(apart, { providers: 4, projects: 3, capabilities: 2 });
  assert.deepEqual(after.coverage, before.coverage);
  assert.deepEqual(after.statuses.filter((s) => s.id !== 'general'), before.statuses);
  assert.deepEqual(after.groups.filter((g) => g.status !== 'general'), before.groups);
  assert.deepEqual(after.vocab, before.vocab);
  assert.deepEqual(after.providers.slice(0, before.providers.length), before.providers);
  assert.deepEqual(after.projects.filter((p) => p.scope !== 'general'), before.projects);
  assert.equal(after.source.rows, before.source.rows + 4);
});

test('without general providers the snapshot is the committed one, with no empty class or group', () => {
  const now = buildAtlas();
  assert.deepEqual(now.problems, []);
  assert.deepEqual(now.atlas, before);
  if (!before.counts.general) assert.ok(!before.statuses.some((s) => s.id === 'general') && !before.groups.some((g) => g.status === 'general'));
});

test('integrators, manufacturers, distributors and specialists stay apart, with no humanoid platform', () => {
  assert.deepEqual(by.get('int_fixture_cells').tags.delivery, ['lead']);
  assert.deepEqual(by.get('int_fixture_storage').tags.delivery, ['oem'], 'a manufacturer is not an independent integrator');
  assert.deepEqual(by.get('int_fixture_mes').tags.delivery, ['specialist']);
  assert.deepEqual(by.get('int_fixture_supply').tags.delivery, []);
  assert.deepEqual(by.get('int_fixture_supply').tags.roles, ['distribution']);
  for (const id of ids) {
    const p = by.get(id);
    assert.deepEqual([p.tags.platforms.filter((x) => x !== 'none'), p.tags.capability_platforms, p.links.robots, p.links.makers], [[], [], [], []], id);
    assert.deepEqual(p.tags.capability_territories, [], 'an address or a project is not coverage');
    for (const f of HUMANOID_CELLS) assert.ok(p.unknown.includes(f), `${id} ${f}`);
  }
});

test('the page lists them apart, labels their projects and keeps the earlier totals', () => {
  const html = page(after);
  const list = html.slice(html.indexOf('<ul class="ips" data-list="general">'), html.indexOf('id="if-empty"'));
  for (const id of ids) assert.ok(list.includes(`data-id="${id}"`), id);
  assert.equal((html.match(/<li class="ip" /g) ?? []).length, after.providers.length);
  assert.equal((html.match(/other robots, not a humanoid project/g) ?? []).length, 3);
  assert.match(html, /General robotics providers <span class="dim">\(4\)/);
  assert.ok(strip(html).includes(`${before.counts.humanoid} providers show explicit humanoid work`));
  assert.ok(!/General robotics (?:providers|·|evidence)|data-list="general"/.test(page(before)) || before.counts.general, 'nothing shown while there is none');
});

test('the comparison shows what is unknown for a general provider', () => {
  const html = page(after);
  const at = html.indexOf('<template data-cmp="int_fixture_cells"');
  const tpl = html.slice(at, html.indexOf('</template>', at));
  for (const c of COMPARE_CRITERIA) assert.ok(tpl.includes(`data-c="${c.id}"`), c.id);
  for (const c of ['platforms', 'territory', 'support']) assert.match(tpl.slice(tpl.indexOf(`data-c="${c}"`)).split('</div>')[0], /class="na"[^>]*>Not established/, c);
  assert.match(tpl, /General robotics · no humanoid scope established/);
});

test('they never enter a humanoid shortlist, proposal or chart', async () => {
  const fx = read('tools/fixtures/integrator-shortlist/spain-industrial.json');
  const shortlist = qualifyShortlist({ ...fx.case, task: 'kitting_packing' }, { providers: after.providers, capabilities: evidence.capabilities, projects: evidence.projects });
  assert.ok(!ids.some((id) => JSON.stringify([shortlist.eligible, shortlist.complements, shortlist.to_resolve]).includes(id)), 'no humanoid option, complement or open gate');
  const proposal = await proposeIntegrators({ atlas: after, evidence }, { task: 'palletising', territory: 'spain' });
  assert.ok(!proposal.candidates.some((c) => ids.includes(c.id)));
  assert.match(proposal.excluded.find((x) => x.id === 'int_fixture_cells').reasons[0], /General robotics provider/);
  const src = evolutionSources();
  const chart = (atlas) => buildEvolution({ ...src, integrators: atlas }).charts.find((c) => c.id === 'integrators');
  assert.deepEqual(chart(after), chart(before));
});

test('a maker declared as the same provider keeps its page; without the declaration the build stops', async () => {
  const { publicModel } = await import('./build-pages.mjs');
  const { makersConfigProblems, readMakersConfig } = await import('./other-robots-makers.mjs');
  const cfg = readMakersConfig(root);
  const maker = cfg.makers.find((e) => e.company_id === 'orm_keybotic');
  const provider = { ...by.get('int_fixture_storage'), name: maker.name, display_name: maker.name, url: maker.url };
  const integrators = { ...after, providers: [...before.providers, provider] };
  const declared = (over = {}) => ({ ...cfg, makers: cfg.makers.map((e) => (e === maker ? { ...e, integrator_provider_id: provider.id, ...over } : e)) });
  const usual = publicModel();
  const pm = publicModel(undefined, { integrators, makers: declared() });
  const c = pm.companies.filter((x) => x.name === maker.name);
  assert.equal(c.length, 1, 'one organisation, one page');
  assert.deepEqual([c[0].id, c[0].path, c[0].integrator.id, c[0].orMaker.provider_id], [maker.company_id, `/companies/${maker.slug}/`, provider.id, maker.provider_id]);
  assert.ok(['integrators', 'other-robots'].every((k) => c[0].categories.includes(k)));
  assert.deepEqual(pm.companies.map((x) => x.path).sort(), usual.companies.map((x) => x.path).sort(), 'no address added or lost');
  assert.throws(() => publicModel(undefined, { integrators }), /matches the existing company page/);
  assert.throws(() => publicModel(undefined, { makers: declared() }), /is not in the Integrators atlas/);
  assert.throws(() => publicModel(undefined, { integrators: { ...integrators, providers: [...before.providers, { ...provider, url: 'https://other.example.com/' }] }, makers: declared() }), /another website/);
  assert.match(makersConfigProblems(declared({ integrator_provider_id: 'Keybotic' })).join(), /integrator_provider_id must be/);
});

test('general robotics: negative statements never create platform or service filters', () => {
  const row = { ...general[0], humanoid_platforms: 'Not established for Unitree G1', service_coverage: 'Spain not covered' };
  assert.deepEqual(tagsOf(row).platforms, ['none']);
  assert.deepEqual(tagsOf(row).territories, ['not-established']);
  assert.deepEqual(tagsOf({ ...row, service_coverage: 'Portugal; Spain not covered' }).territories, ['portugal']);
  assert.deepEqual(tagsOf({ ...row, service_coverage: 'Spain' }).territories, ['spain']);
});

test('general robotics: only an allowed statement of coverage gives a territory', () => {
  const read = (v) => tagsOf({ ...general[0], service_coverage: v }).territories;
  for (const v of ['Spain not covered', 'Spain is not covered', 'Does not cover Spain', 'Excluding Spain', 'Outside Spain', 'Portugal, except Spain', 'No presence in Spain', 'Spain unconfirmed',
    'Spain not currently covered', 'Headquarters in Spain; coverage not established', 'Office in Barcelona, Spain', 'One installation in Spain', 'Not established in reviewed sources', '']) assert.deepEqual(read(v), ['not-established'], v);
  assert.deepEqual(read('Spain'), ['spain']);
  assert.deepEqual(read('All of Spain (stated by the provider)'), ['spain']);
  assert.deepEqual(read('Spain and Portugal'), ['spain', 'portugal']);
  assert.deepEqual(read('Spain; France not covered'), ['spain']);
  // The same rule in the linked statements and in the region filter built from them.
  const atlasWith = (territory) => buildAtlas({ rows: [...rows, ...general.map((r, i) => ({ _row: 900 + i, ...r }))], review,
    evidence: { ...evidence, capabilities: evidence.capabilities.map((c) => (c.provider_id === 'int_fixture_cells' ? { ...c, service_territory: territory } : c)) } }).atlas.providers.find((p) => p.id === 'int_fixture_cells').tags;
  assert.deepEqual([atlasWith('Excluding Spain').capability_territories, atlasWith('Excluding Spain').regions], [[], []]);
  assert.deepEqual([atlasWith('Spain').capability_territories, atlasWith('Spain').regions], [['spain'], ['r-europe']]);
});

test('a project shared by a general provider and a listed exception is one general project; with a humanoid provider it needs review', () => {
  const shared = (id) => {
    const target = evidence.projects.find((p) => p.participants.some((x) => x.provider_id === 'int_fixture_cells'));
    const projects = evidence.projects.map((p) => (p === target ? { ...p, participants: [...p.participants, { ...p.participants[0], provider_id: id, role: 'platform partner' }] } : p));
    const counts = { ...evidence.counts, providers_in_projects: new Set(projects.flatMap((p) => p.participants.map((x) => x.provider_id))).size };
    return { id: target.id, ...buildAtlas({ rows: [...rows, ...general.map((r, i) => ({ _row: 900 + i, ...r }))], review, evidence: { ...evidence, counts, projects } }) };
  };
  const listed = before.providers.find((p) => p.status === 'exception' || p.status === 'unconfirmed').id;
  const mixed = shared(listed);
  assert.deepEqual(mixed.problems, []);
  assert.equal(mixed.atlas.projects.filter((p) => p.id === mixed.id && p.scope === 'general').length, 1, 'counted once, apart');
  const { general: apart, ...counts } = mixed.atlas.counts;
  assert.deepEqual(counts, before.counts);
  assert.equal(apart.projects, 3);
  assert.match(shared(before.providers.find((p) => p.status === 'humanoid').id).problems.join(), /joins a general robotics provider and a humanoid provider/);
});
