// Software enrichment compatibility (Javier, 30 Nov 2026; two-phase migration agreed with Codex). The Software tab is read
// in exactly two forms: the legacy lists A:F, and A:F plus the enrichment block H:W. These tests rebuild a Software tab
// from the published directory (data/preview/software.json) and the enrichment fixture read from the workbook on
// 30 Nov 2026 (tools/fixtures/software-enrichment-2026-11-30.json), and check that:
//   - both forms give the same 149 list memberships and 146 canonical entries, row for row, as published;
//   - rows filled only in H:W never move the list rows; reordering the enrichment rows changes nothing;
//   - headers outside the two forms, values in the separator columns D and G or outside the form, malformed JSON,
//     duplicate ids, unknown tasks or types, dangling sources and missing or ambiguous identities stop the import;
//   - the ten reviewed profiles regenerate in full, a catalogue entry keeps its own type apart from its profile's, and
//     the comparison stays inside its reviewed group with every cited source resolved.
// Run: node --no-warnings --test tools/test-software.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DATASETS } from '../server/src/datasets.js';
import { normalizeTab } from '../server/src/import/normalize.js';
import { ENRICHMENT_HEADERS, LIST_HEADERS, SOFTWARE_HEADERS, TASK_IDS, enrichmentRowsFromValues, readSoftwareEnrichment } from '../server/src/catalogue/software-enrichment.js';
import { movedSoftware, remainingSoftware, simulatorsAtlas, versionedSimulatorReviews } from './simulators-view.mjs';
import { buildSoftwareAtlas, BASELINE_PROFILE_IDS } from './export-software.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
// Historical tests run on the directory the enrichment fixture was read against (frozen on 30 Nov 2026), so their exact
// counts hold when the live catalogue grows. Live tests below read data/preview/ and derive their counts.
const historic = read('tools/fixtures/software-directory-2026-11-30.json');
const preview = { snapshot: historic.snapshot, rows: historic.rows };
const livePreview = read('data/preview/software.json');
const liveDirectory = { rows: livePreview.rows, reconciliation: read('data/preview/index.json').tabs.find((t) => t.id === 'software').reconciliation };
const fixture = read('tools/fixtures/software-enrichment-2026-11-30.json');
const review = read('tools/software-review.json');
const spec = DATASETS.find((d) => d.id === 'software');
const clone = (v) => JSON.parse(JSON.stringify(v));

// A legacy A:F tab that the importer turns back into a published directory: each row at its list rank, and the heading,
// repeated header and merged rows its reconciliation reports at theirs.
function legacyTab(dir = historic) {
  const preview = dir;
  const { reconciliation } = dir;
  const byRank = new Map();
  for (const r of preview.rows) (byRank.get(r._row) ?? byRank.set(r._row, {}).get(r._row))[r.list] = r;
  // The ranks the published lists skip, in order, are the reported rows, in sheet order; a jump in the sheet row is a
  // blank row of the lists (sheet row 124 on 30 Nov 2026), reproduced as such.
  const reported = [...reconciliation.excluded, ...reconciliation.merged].sort((a, b) => a.sheet_row - b.sheet_row);
  const max = byRank.size + reported.length;
  const skipped = [];
  for (let rank = 1; rank <= max; rank += 1) if (!byRank.has(rank)) skipped.push(rank);
  const atRank = new Map(skipped.map((rank, i) => [rank, reported[i]]));
  const rows = [];
  for (let rank = 1; rank <= max; rank += 1) {
    const at = byRank.get(rank) ?? {};
    const row = ['', '', '', '', '', ''];
    const x = atRank.get(rank);
    while (x && rows.length + 2 < x.sheet_row) rows.push(['', '', '', '', '', '']);
    if (at.software) [row[0], row[1], row[2]] = [at.software.name, at.software.url, at.software.description ?? ''];
    else if (x?.reason?.startsWith('section heading')) row[0] = x.name;
    else if (x?.reason === 'repeated header row') [row[0], row[1]] = [x.name, 'URL'];
    else if (x?.into_name) {
      const into = preview.rows.find((r) => r.list === x.into_list && r.name === x.into_name);
      [row[0], row[1], row[2]] = [x.name, into.url, x.description === 'identical' ? into.description : into.other_descriptions[0]];
    } else if (!at.world_model) throw new Error(`no published row for rank ${rank}`);
    if (at.world_model) [row[4], row[5]] = [at.world_model.name, at.world_model.url];
    rows.push(row);
  }
  return [[...LIST_HEADERS], ...rows];
}
// The same tab in the enriched form: the fixture's rows written into H:W from row 2, after an empty column G.
function enrichedTab(enrichmentRows = fixture.rows, { gapRow = null, dir = historic } = {}) {
  const base = legacyTab(dir);
  const values = [[...SOFTWARE_HEADERS], ...base.slice(1).map((r) => [...r])];
  // Optionally a row filled only in H:W in the middle of the lists (as in the workbook): it must not move any rank.
  if (gapRow !== null) values.splice(gapRow, 0, ['', '', '', '', '', '']);
  enrichmentRows.forEach((cells, i) => {
    const row = (values[i + 1] ??= ['', '', '', '', '', '']);
    while (row.length < 7) row.push('');
    row.splice(7, 16, ...cells);
  });
  return values;
}
const directory = (values) => normalizeTab(spec, values).rows.map((r) => ({ _row: r.previewRank, ...r.data }));
const KEYS = ['_row', 'list', 'name', 'url', 'description', 'group', 'canonical', 'canonical_list', 'canonical_name', 'also_listed_as', 'other_names', 'other_descriptions', 'other_groups'];
const pick = (r) => Object.fromEntries(KEYS.map((k) => [k, r[k] ?? null]));
const enrichmentOf = (values) => readSoftwareEnrichment(enrichmentRowsFromValues(values), directory(values));
const atlasWith = (rows) => buildSoftwareAtlas({ preview, enrichment: { ...fixture, rows }, review });

test('headers: the legacy A:F form and the enriched A:W form, with blank D and G', () => {
  assert.deepEqual(LIST_HEADERS, ['SOFTWARE', 'URL', 'DESCRIPTION', '', 'WORLD MODEL', 'URL']);
  assert.equal(SOFTWARE_HEADERS.length, 23);
  assert.deepEqual(SOFTWARE_HEADERS.slice(0, 7), [...LIST_HEADERS, '']);
  assert.deepEqual(SOFTWARE_HEADERS.slice(7), ENRICHMENT_HEADERS);
  assert.deepEqual(ENRICHMENT_HEADERS, ['ENRICHMENT_ID', 'CATALOGUE_LIST', 'CATALOGUE_NAME', 'CATALOGUE_URL', 'TASK_IDS', 'RESOURCE_TYPE', 'CLASSIFICATION_BASIS_JSON', 'PROFILE_ID', 'PROFILE_NAME', 'PROVIDER', 'VERSION_SCOPE', 'SUMMARY', 'FACTS_JSON', 'ROBOT_RELATIONS_JSON', 'SOURCES_JSON', 'REVIEWED_AT']);
});

test('legacy A:F: the published 149 memberships and 146 canonical entries, row for row', () => {
  const rows = directory(legacyTab());
  assert.equal(rows.length, 149);
  assert.equal(rows.filter((r) => r.canonical !== false).length, 146);
  assert.deepEqual(rows.map(pick), preview.rows.map(pick));
  assert.equal(normalizeTab(spec, legacyTab()).enrichment, undefined);
});

test('enriched A:W: the same directory; rows filled only in H:W do not move any rank', () => {
  const legacy = directory(legacyTab()).map(pick);
  assert.deepEqual(directory(enrichedTab()).map(pick), legacy);
  // Fixture rows run beyond the last list row, and one H:W-only row sits inside the lists, as in the workbook.
  const gap = enrichedTab(fixture.rows, { gapRow: 60 });
  assert.ok(gap.some((r, i) => i > 0 && i < 100 && r.slice(0, 6).every((c) => c === '') && r[7]), 'an H:W-only row inside the lists');
  assert.deepEqual(directory(gap).map(pick), legacy);
  const t = normalizeTab(spec, gap);
  assert.deepEqual(t.enrichment, { rows: 149, profiles: 10, entries_enriched: 149 });
});

test('strict forms: other headers, filled separators and values outside the form stop the import', () => {
  const bad = (mutate, re) => { const v = enrichedTab(); mutate(v); assert.throws(() => normalizeTab(spec, v), re); };
  bad((v) => { v[0][10] = 'CATALOGUE NAME'; }, /header drift/);
  bad((v) => { v[0][6] = 'NOTES'; }, /header drift/);
  bad((v) => { v[0][3] = 'X'; }, /header drift/);
  bad((v) => { v[0].push('EXTRA'); }, /header drift/);
  bad((v) => { v[0] = v[0].slice(0, 15); }, /header drift/);
  bad((v) => { v[5][3] = 'stray'; }, /column D separates the blocks/);
  bad((v) => { v[5][6] = 'stray'; }, /column G separates the blocks/);
  bad((v) => { v[5][23] = 'stray'; }, /outside the A:W form/);
  const legacy = legacyTab();
  legacy[4][8] = 'value in I';
  assert.throws(() => normalizeTab(spec, legacy), /outside the A:F form/);
  const legacyD = legacyTab();
  legacyD[4][3] = 'value in D';
  assert.throws(() => normalizeTab(spec, legacyD), /column D separates the blocks/);
});

test('identity: exact list, name and URL; missing, ambiguous and repeated matches are rejected', () => {
  const rows = clone(fixture.rows);
  const i = rows.findIndex((r) => r[2] === 'Foxglove');
  const rejects = (mutate, re) => { const r = clone(fixture.rows); mutate(r); assert.throws(() => enrichmentOf(enrichedTab(r)), re); };
  rejects((r) => { r[i][2] = 'foxglove'; }, /matches no catalogue entry/);
  rejects((r) => { r[i][3] = 'https://foxglove.dev'; }, /matches no catalogue entry/);
  rejects((r) => { r[i][1] = 'world_model'; }, /matches no catalogue entry/);
  rejects((r) => { r[i][1] = 'robots'; }, /CATALOGUE_LIST/);
  rejects((r) => { r.push([...r[i]]); r.at(-1)[0] = 'swe_0000000000000000'; r.at(-1)[7] = ''; for (const k of [8, 9, 10, 11, 12, 13, 14]) r.at(-1)[k] = ''; const b = JSON.parse(r.at(-1)[6]); for (const k of Object.keys(b)) if (k.startsWith('profile_')) delete b[k]; b.access_tags = []; r.at(-1)[6] = JSON.stringify(b); }, /already has enrichment/);
  // Two catalogue entries with the same list, name and URL: ambiguous, never guessed.
  const entries = directory(legacyTab());
  const dup = [...entries, { ...entries.find((e) => e.name === 'Foxglove') }];
  assert.throws(() => readSoftwareEnrichment(enrichmentRowsFromValues(enrichedTab(rows)), dup), /ambiguous: 2 catalogue entries match/);
  // A world model membership row (non-canonical) is matched as such and cannot carry a profile.
  const lw = rows.findIndex((r) => r[1] === 'world_model' && r[2] === 'Lightwheel');
  assert.equal(JSON.parse(rows[lw][6]).canonical, false);
});

test('validation: malformed JSON, duplicate ids, unknown vocabulary and dangling sources are rejected', () => {
  const at = (name) => fixture.rows.findIndex((r) => r[7] === name);
  const rejects = (mutate, re) => { const r = clone(fixture.rows); mutate(r); assert.throws(() => enrichmentOf(enrichedTab(r)), re); };
  const isaac = at('isaac-sim');
  rejects((r) => { r[isaac][12] = '{"purpose": ['; }, /FACTS_JSON is not valid JSON/);
  rejects((r) => { r[isaac][6] = 'not json'; }, /CLASSIFICATION_BASIS_JSON is not valid JSON/);
  rejects((r) => { r[isaac][14] = '[{"id": "isaac-repo"'; }, /SOURCES_JSON is not valid JSON/);
  rejects((r) => { r[1][0] = r[0][0]; }, /duplicate ENRICHMENT_ID/);
  rejects((r) => { r[0][0] = 'sw_1'; }, /ENRICHMENT_ID/);
  rejects((r) => { r[isaac][4] = '["simulation", "teleportation"]'; }, /unknown task "teleportation"/);
  rejects((r) => { r[isaac][5] = 'robot'; }, /RESOURCE_TYPE "robot"/);
  rejects((r) => { const f = JSON.parse(r[isaac][12]); f.purpose[0].source_ids = ['nowhere']; r[isaac][12] = JSON.stringify(f); }, /cites a source that is not in SOURCES_JSON: "nowhere"/);
  rejects((r) => { const x = JSON.parse(r[isaac][13]); x[0].source_ids = ['ghost']; r[isaac][13] = JSON.stringify(x); }, /robot relation 0 cites a source/);
  rejects((r) => { const x = JSON.parse(r[isaac][13]); x[0].relationship = 'compatible'; r[isaac][13] = JSON.stringify(x); }, /unknown relationship "compatible"/);
  rejects((r) => { const b = JSON.parse(r[isaac][6]); b.profile_classification_source_ids = ['ghost']; r[isaac][6] = JSON.stringify(b); }, /profile classification cites a source/);
  rejects((r) => { const b = JSON.parse(r[isaac][6]); delete b.profile_filter_type; r[isaac][6] = JSON.stringify(b); }, /profile_filter_type/);
  rejects((r) => { const b = JSON.parse(r[isaac][6]); b.access_tags = ['free']; r[isaac][6] = JSON.stringify(b); }, /unknown access tag "free"/);
  rejects((r) => { const f = JSON.parse(r[isaac][12]); delete f.limitations; r[isaac][12] = JSON.stringify(f); }, /section limitations is missing/);
  rejects((r) => { const f = JSON.parse(r[isaac][12]); f.purpose[0].kind = 'verified'; r[isaac][12] = JSON.stringify(f); }, /unknown kind "verified"/);
  rejects((r) => { r[at('genesis')][7] = 'isaac-sim'; }, /duplicate PROFILE_ID isaac-sim/);
  rejects((r) => { r[at('genesis')][7] = 'compare'; }, /not a usable address slug/);
  rejects((r) => { r[0][9] = 'Someone'; }, /PROVIDER is filled but PROFILE_ID is empty/);
  rejects((r) => { r[isaac][15] = '30/11/2026'; }, /REVIEWED_AT/);
});

test('vocabularies are own keys only: inherited names are rejected', () => {
  const at = (name) => fixture.rows.findIndex((r) => r[7] === name);
  const rejects = (mutate, re) => { const r = clone(fixture.rows); mutate(r); assert.throws(() => enrichmentOf(enrichedTab(r)), re); };
  const isaac = at('isaac-sim');
  const basis = (r, f) => { const b = JSON.parse(r[isaac][6]); f(b); r[isaac][6] = JSON.stringify(b); };
  const facts = (r, f) => { const x = JSON.parse(r[isaac][12]); f(x); r[isaac][12] = JSON.stringify(x); };
  for (const key of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    rejects((r) => { r[0][5] = key; }, /RESOURCE_TYPE .* is not in the vocabulary/);
    rejects((r) => basis(r, (b) => { b.access_tags = [key]; }), /unknown access tag/);
    rejects((r) => basis(r, (b) => { b.profile_filter_type = key; }), /profile_filter_type .* is not a reviewed type/);
    rejects((r) => basis(r, (b) => { b.profile_scope_relationship = key; }), /profile_scope_relationship .* is not in the vocabulary/);
    rejects((r) => facts(r, (f) => { f.purpose[0].kind = key; }), /unknown kind/);
    rejects((r) => { const x = JSON.parse(r[isaac][13]); x[0].relationship = key; r[isaac][13] = JSON.stringify(x); }, /unknown relationship/);
  }
  rejects((r) => { r[isaac][12] = r[isaac][12].replace('{"purpose"', '{"constructor": [], "purpose"'); }, /unknown section "constructor"/);
  rejects((r) => { r[isaac][12] = r[isaac][12].replace('{"purpose"', '{"__proto__": [], "purpose"'); }, /unknown section "__proto__"/);
});

test('task lists: an empty array is valid, JSON null or a missing access list is not', () => {
  const rejects = (mutate, re) => { const r = clone(fixture.rows); mutate(r); assert.throws(() => enrichmentOf(enrichedTab(r)), re); };
  rejects((r) => { r[0][4] = 'null'; }, /TASK_IDS must be a JSON array/);
  rejects((r) => { r[0][4] = '"simulation"'; }, /TASK_IDS must be a JSON array/);
  rejects((r) => { const b = JSON.parse(r[0][6]); b.access_tags = null; r[0][6] = JSON.stringify(b); }, /access_tags must be an array/);
  rejects((r) => { const b = JSON.parse(r[0][6]); delete b.access_tags; r[0][6] = JSON.stringify(b); }, /access_tags must be an array/);
  const ok = clone(fixture.rows);
  ok[0][4] = '[]';
  assert.equal(enrichmentOf(enrichedTab(ok)).records[0].task_ids.length, 0);
});

test('source drift: a changed or removed catalogue description stops the import until the classification is reviewed', () => {
  const rows = enrichmentRowsFromValues(enrichedTab());
  const entries = directory(legacyTab());
  assert.ok(readSoftwareEnrichment(rows, entries).records.length === 149);
  const g = entries.findIndex((e) => e.list === 'software' && e.name === 'Gazebo');
  const changed = clone(entries);
  changed[g].description = 'Gazebo: a robot simulator.';
  assert.throws(() => readSoftwareEnrichment(rows, changed), /excerpt no longer occurs in the catalogue description of software "Gazebo"/);
  const removed = clone(entries);
  removed[g].description = null;
  assert.throws(() => readSoftwareEnrichment(rows, removed), /excerpt no longer occurs/);
  // Text added around the excerpt keeps it verbatim: the classification still rests on what it cites.
  const extended = clone(entries);
  extended[g].description = `${extended[g].description} Harmonic is an LTS release.`;
  assert.equal(readSoftwareEnrichment(rows, extended).byEntry.size, 149);
  // An entry classified on no description (empty excerpt) that gains one must be reviewed again.
  const w = entries.findIndex((e) => e.list === 'world_model' && e.name === 'World Labs');
  assert.equal(entries[w].description, null);
  const described = clone(entries);
  described[w].description = 'World Labs: spatial intelligence models.';
  assert.throws(() => readSoftwareEnrichment(rows, described), /now has a description but its classification rests on none/);
});

test('unknown stays unknown: empty tasks and the unknown type are valid values, never filled', () => {
  const atlas = atlasWith(fixture.rows);
  const unknown = atlas.entries.filter((e) => e.resource_type === 'unknown');
  assert.ok(unknown.length > 0);
  for (const e of unknown) assert.equal(e.profile, null);
  const noTask = atlas.entries.filter((e) => e.canonical && !e.task_ids.length && !e.profile_task_ids.length);
  assert.equal(noTask.length, atlas.counts.without_task);
  // World model memberships keep no inferred task from list membership alone.
  for (const e of atlas.entries.filter((x) => x.list === 'world_model')) assert.deepEqual(e.task_ids, []);
  // Without the block, every entry is listed, not reviewed, with no task or type.
  const bare = buildSoftwareAtlas({ preview, enrichment: null, review });
  assert.equal(bare.entries.length, 149);
  assert.ok(bare.entries.every((e) => !e.classified && e.resource_type === null && !e.task_ids.length));
});

test('profiles: the historical ten regenerate in full, and a catalogue entry keeps its own type', () => {
  const atlas = atlasWith(fixture.rows);
  assert.equal(atlas.profiles.length, BASELINE_PROFILE_IDS.length);
  assert.deepEqual(atlas.profiles.map((p) => p.id).sort(), [...BASELINE_PROFILE_IDS].sort());
  assert.deepEqual(atlas.profiles.map((p) => p.id).sort(), ['foxglove', 'gazebo', 'genesis', 'groot', 'isaac-sim', 'lerobot', 'openpi', 'osmo', 'protomotions', 'ros-2']);
  assert.deepEqual(atlas.counts, { memberships: 149, entries: 146, classified: 149, not_classified: 0, with_task: 115, without_task: 31, type_unknown: 50, profiles: 10 });
  // Counts are of entries (identities): the three world-model memberships with no description count with their entry.
  for (const p of atlas.profiles) {
    for (const k of ['purpose', 'best_for', 'requirements', 'availability', 'license', 'evidence', 'limitations']) assert.ok(p.facts[k].length, `${p.id}: ${k}`);
    const ids = new Set(p.sources.map((s) => s.id));
    for (const f of Object.values(p.facts).flat()) for (const s of f.source_ids) assert.ok(ids.has(s), `${p.id}: ${s}`);
    for (const r of p.robot_relations) for (const s of r.source_ids) assert.ok(ids.has(s));
    assert.ok(p.access_tags.length && p.version_scope && p.summary && p.scope_relationship);
    assert.ok(p.sources.every((s) => s.url.startsWith('https://')));
  }
  const pi = atlas.entries.find((e) => e.name === 'Physical Intelligence');
  assert.equal(pi.resource_type, 'company');
  assert.equal(pi.profile_type, 'model');
  assert.equal(pi.url, 'https://www.physicalintelligence.company/');
  const openpi = atlas.profiles.find((p) => p.id === 'openpi');
  assert.equal(openpi.scope_relationship, 'specific-model-release-related-to-catalogue-entry');
  assert.equal(openpi.catalogue.resource_type, 'company');
  // GR00T: the reviewed N1.7 profile keeps the original N1.6 catalogue link.
  const groot = atlas.profiles.find((p) => p.id === 'groot');
  assert.equal(groot.catalogue.url, 'https://research.nvidia.com/labs/gear/gr00t-n1_6/');
  assert.match(groot.version_scope, /N1\.7/);
  // Genesis World (the simulator) is not the Genesis AI company or the Genesis world-model entry.
  const genesis = atlas.profiles.find((p) => p.id === 'genesis');
  assert.equal(genesis.catalogue.url, 'https://genesis-embodied-ai.github.io/');
  for (const e of atlas.entries.filter((x) => x.url === 'https://genesis-ai.company/')) assert.equal(e.profile, null);
  // OSMO orchestrates compute workflows: never a fleet-operations resource.
  const osmo = atlas.entries.find((e) => e.profile === 'osmo');
  assert.ok(!osmo.task_ids.includes('fleet-operations') && !osmo.profile_task_ids.includes('fleet-operations'));
  assert.ok(atlas.entries.find((e) => e.profile === 'foxglove').task_ids.includes('fleet-operations'));
  // Type filters can find the reviewed model through its profile type.
  assert.ok(atlas.types.find((t) => t.id === 'model').count >= 17);
  assert.deepEqual(atlas.tasks.map((t) => t.id), TASK_IDS);
});

test('robot relationships come only from reviewed profiles, never from list membership', () => {
  const atlas = atlasWith(fixture.rows);
  const unitreeGroup = atlas.entries.filter((e) => e.group === 'Software for Unitree');
  assert.ok(unitreeGroup.length > 30);
  for (const e of unitreeGroup.filter((x) => !x.profile)) assert.deepEqual(e.robots, []);
  const lerobot = atlas.entries.find((e) => e.profile === 'lerobot');
  assert.deepEqual(lerobot.robots.map((r) => r.robot), ['SO-101', 'Unitree G1 (29 DoF)', 'Unitree G1 (23 DoF)']);
  assert.deepEqual(lerobot.robots.find((r) => r.robot === 'Unitree G1 (23 DoF)').classes, ['hardware']);
  const isaac = atlas.entries.find((e) => e.profile === 'isaac-sim');
  assert.ok(isaac.robots.every((r) => r.classes.join() === 'virtual'));
});

test('regeneration: reordering the enrichment rows changes nothing; ids are preserved', () => {
  const a = atlasWith(fixture.rows);
  const reversed = atlasWith([...fixture.rows].reverse());
  const shuffled = atlasWith(fixture.rows.map((r, i) => [(i * 7919) % 997, r]).sort((x, y) => x[0] - y[0]).map(([, r]) => r));
  assert.deepEqual(reversed, a);
  assert.deepEqual(shuffled, a);
  assert.deepEqual(a.entries.map((e) => e.key).filter(Boolean).sort(), fixture.rows.map((r) => r[0]).sort());
});

test('comparison: Isaac Sim and Genesis World only, inside the reviewed simulation group, every source resolved', () => {
  const atlas = atlasWith(fixture.rows);
  assert.equal(atlas.comparisons.length, 1);
  const c = atlas.comparisons[0];
  assert.equal(c.id, 'isaac-sim-vs-genesis');
  assert.deepEqual(c.profile_ids, ['isaac-sim', 'genesis']);
  assert.deepEqual(atlas.groups.find((g) => g.id === c.group).profile_ids, ['isaac-sim', 'genesis', 'gazebo']);
  for (const r of c.rows) for (const id of c.profile_ids) {
    assert.ok(r.cells[id].text);
    if (!r.editorial) assert.ok(r.cells[id].cites.length, `${r.criterion}/${id}`);
  }
  assert.ok(c.version_notes.every((n) => n.cites.length === 2));
  assert.doesNotMatch(JSON.stringify(c), /faster|slower|more accurate|winner|best overall/i);
  const outside = clone(review);
  outside.comparisons[0].profile_ids = ['isaac-sim', 'ros-2'];
  assert.throws(() => buildSoftwareAtlas({ preview, enrichment: fixture, review: outside }), /outside the simulation-environment group/);
  const dangling = clone(review);
  dangling.comparisons[0].rows[0].cells['isaac-sim'].cites = [['isaac-sim', 'ghost']];
  assert.throws(() => buildSoftwareAtlas({ preview, enrichment: fixture, review: dangling }), /does not resolve/);
});

test('public content only: no workbook link or identifier in the fixture or the review', () => {
  for (const text of [JSON.stringify(fixture), JSON.stringify(review)]) {
    assert.doesNotMatch(text, /docs\.google\.com|drive\.google\.com|spreadsheets\/d\//);
    assert.doesNotMatch(text, /\b1[A-Za-z0-9_-]{40,}\b/);
  }
});

// ---------- published pages (tools/build-pages.mjs, tools/software-view.mjs), once data/software/ is published ----------
const published = existsSync(new URL('data/software/atlas.json', root));
const html = (p) => readFileSync(new URL(p, root), 'utf8');
const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const rowsOfPage = () => [...html('software/index.html').matchAll(/<tr (data-key="[^"]*"[^>]*)>/g)].map((m) => Object.fromEntries([...m[1].matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, k, v]) => [k, unesc(v)])));

test('pages: the published atlas is the build of the published directory and enrichment', { skip: !published }, () => {
  const atlas = read('data/software/atlas.json');
  assert.deepEqual(atlas, buildSoftwareAtlas({ preview: livePreview, enrichment: read('data/software/enrichment.json'), review }));
  // Live invariants, derived from the live directory: every membership listed, every entry counted once, every
  // baseline profile kept and one profile per reviewed profile row of the enrichment block (eleven since Qualia).
  assert.equal(atlas.counts.memberships, livePreview.rows.length);
  assert.equal(atlas.counts.entries, livePreview.rows.filter((r) => r.canonical !== false).length);
  assert.equal(new Set(atlas.entries.map((e) => e.identity)).size, atlas.counts.entries);
  for (const id of BASELINE_PROFILE_IDS) assert.ok([...atlas.profiles, ...versionedSimulatorReviews().profiles].some((p) => p.id === id), id);
  assert.equal(atlas.profiles.length, new Set(read('data/software/enrichment.json').rows.map((r) => r[7]).filter(Boolean)).size);
});

test('live growth: a new catalogue entry without enrichment stays listed, unclassified and reachable', { skip: !published }, () => {
  const grown = clone(livePreview);
  grown.rows.push({ _row: 999, list: 'software', name: 'Example new simulator', url: 'https://example.com/new-simulator', description: 'A new robot simulator.', group: null, canonical: true, also_listed_as: [], other_names: [], other_descriptions: [], other_groups: [] });
  const baseline = buildSoftwareAtlas({ preview: livePreview, enrichment: read('data/software/enrichment.json'), review });
  const atlas = buildSoftwareAtlas({ preview: grown, enrichment: read('data/software/enrichment.json'), review });
  const e = atlas.entries.find((x) => x.name === 'Example new simulator');
  assert.ok(e && !e.classified && e.no_task && e.resource_type === null && e.key === null);
  assert.equal(atlas.counts.entries, livePreview.rows.filter((r) => r.canonical !== false).length + 1);
  assert.equal(atlas.counts.not_classified, baseline.counts.not_classified + 1);
  assert.equal(atlas.profiles.length, baseline.profiles.length, 'an entry without enrichment adds no profile');
});

test('pages: /software/ holds every remaining entry, task and profile in its HTML, without JavaScript', { skip: !published }, () => {
  const atlas = remainingSoftware(read('data/software/atlas.json'));
  const page = html('software/index.html');
  const rows = rowsOfPage();
  assert.equal(rows.length, atlas.entries.length);
  assert.equal(new Set(rows.map((r) => r.identity)).size, atlas.counts.entries);
  for (const e of atlas.entries) assert.ok(page.includes(esc(e.name)), e.name);
  for (const t of atlas.tasks) assert.ok(page.includes(`?task=${t.id}#explore`) && page.includes(esc(t.definition)), t.id);
  assert.ok(page.includes('?task=none#explore'), 'the no-task group stays reachable');
  assert.ok(page.includes('<a href="/software/#explore"><span class="sw-task-l">All entries</span>'), 'All entries clears the query');
  for (const p of atlas.profiles) assert.ok(page.includes(`href="/software/${p.id}/"`), p.id);
  assert.ok(page.includes('href="/simulators/#comparison"'));
  const simulatorNames = simulatorsAtlas().simulators.map((entry) => entry.slug);
  assert.ok(simulatorNames.includes("mujoco") && simulatorNames.includes("newton"));
  assert.ok(!atlas.entries.some((entry) => entry.group === "Simulators"));
  assert.ok(atlas.entries.some((entry) => entry.name === "Genesis" && entry.list === "world_model"));
  // The filter form only appears with the script; the entries are all there without it.
  assert.match(page, /<form class="if sw-if" id="sf" role="search" aria-label="Filter software entries" hidden>/);
  for (const id of ['sf-q', 'sf-task', 'sf-type', 'sf-access', 'sf-robot', 'sf-evidence']) assert.match(page, new RegExp(`<label class="if-f[^"]*" for="${id}">`), id);
  assert.match(page, /<button type="reset" class="if-clear" id="sf-clear">Reset filters<\/button>/);
  assert.match(page, /id="sf-empty" hidden/);
  // No global count suggests a primary-source review of every entry.
  assert.doesNotMatch(page, /\d+ reviewed entries|verified entries|\b(149|146) reviewed/i);
});

// The page's filter semantics (assets/software.js), on the rows' data attributes: every active filter must match, robot
// and evidence together must hold for one and the same relation, and counts are of distinct entries (identities).
const filterPage = (rows, f) => {
  const has = (r, attr, v) => (r[attr] || '').split(' ').includes(v);
  const shown = rows.filter((r) => Object.entries({ tasks: f.task, types: f.type, access: f.access, robots: f.robot, evidence: f.evidence }).every(([attr, v]) => !v || has(r, attr, v))
    && (!(f.robot && f.evidence) || has(r, 'pairs', `${f.robot}:${f.evidence}`))
    && (!f.q || f.q.toLowerCase().split(' ').every((w) => r.q.includes(w))));
  return { names: new Set(shown.map((r) => r.identity)), rows: shown };
};
const nameOf = (atlas, identity) => atlas.entries.find((e) => e.identity === identity && e.canonical).name;

test('pages: filters compose (all must match) and agree with the atlas', { skip: !published }, () => {
  const atlas = remainingSoftware(read('data/software/atlas.json'));
  const rows = rowsOfPage();
  const ids = (pred) => new Set(atlas.entries.filter(pred).map((e) => e.identity));
  const tasks = (e) => new Set([...e.task_ids, ...e.profile_task_ids]);
  const same = (f, pred) => assert.deepEqual([...filterPage(rows, f).names].sort(), [...ids(pred)].sort(), JSON.stringify(f));
  same({ task: 'simulation' }, (e) => tasks(e).has('simulation'));
  same({ task: 'simulation', type: 'simulator' }, (e) => tasks(e).has('simulation') && (e.resource_type === 'simulator' || e.profile_type === 'simulator'));
  same({ task: 'none' }, (e) => e.no_task);
  same({ type: 'unknown' }, (e) => e.resource_type === 'unknown');
  same({ access: 'model-weights', task: 'robot-learning' }, (e) => e.access_tags.includes('model-weights') && tasks(e).has('robot-learning'));
  same({ access: 'not-reviewed' }, (e) => !e.access_tags.length);
  same({ robot: 'Unitree_G1' }, (e) => e.robots.some((r) => r.robot === 'Unitree G1'));
  same({ robot: 'Unitree_G1', evidence: 'demo' }, (e) => e.robots.some((r) => r.robot === 'Unitree G1' && r.classes.includes('demo')));
  for (const t of atlas.tasks) assert.equal(filterPage(rows, { task: t.id }).names.size, t.count, `task card ${t.id} = filter count`);
  assert.equal(filterPage(rows, { task: 'none' }).names.size, atlas.counts.without_task);
  for (const t of atlas.types) assert.equal(filterPage(rows, { type: t.id }).names.size, t.count, `type ${t.id}`);
  const pi = atlas.entries.find((e) => e.name === 'Physical Intelligence').identity;
  assert.ok(filterPage(rows, { type: 'model' }).names.has(pi), 'the company is found as a model through its profile');
  assert.ok(filterPage(rows, { type: 'company' }).names.has(pi), 'and stays a company');
  assert.deepEqual([...filterPage(rows, { task: 'fleet-operations', robot: 'Unitree_G1' }).names], []);
  assert.ok(!filterPage(rows, { task: 'fleet-operations' }).names.has(atlas.entries.find((e) => e.profile === 'osmo').identity));
});

test('pages: robot and evidence filters must hold for the same relation (Codex review, 30 Nov 2026)', { skip: !published }, () => {
  const atlas = read('data/software/atlas.json');
  const rows = rowsOfPage();
  const names = (f) => [...filterPage(rows, f).names].map((i) => nameOf(atlas, i)).sort();
  // H1-2 is a documented simulation model in ProtoMotions; the physical demonstration there is G1's.
  assert.deepEqual(names({ robot: 'Unitree_H1-2', evidence: 'demo' }), []);
  assert.deepEqual(names({ robot: 'Unitree_H1-2', evidence: 'virtual' }), ['ProtoMotions']);
  // DROID is a published adapted checkpoint in GR00T, not a demonstration.
  assert.deepEqual(names({ robot: 'DROID_platform', evidence: 'demo' }), []);
  assert.deepEqual(names({ robot: 'DROID_platform', evidence: 'checkpoint' }), ['GR00T (NVIDIA)']);
  // SO-101 is a documented hardware integration in LeRobot; the virtual evidence there is G1's.
  assert.deepEqual(names({ robot: 'SO-101', evidence: 'virtual' }), []);
  assert.deepEqual(names({ robot: 'SO-101', evidence: 'hardware' }), ['Lerobot']);
  // Either filter alone keeps its own behaviour.
  assert.deepEqual(names({ robot: 'Unitree_H1-2' }), ['ProtoMotions']);
  assert.ok(names({ evidence: 'demo' }).includes('ProtoMotions'));
});

test('pages: counts are of distinct entries, so a secondary list membership on its own counts once', { skip: !published }, () => {
  const atlas = read('data/software/atlas.json');
  const rows = rowsOfPage();
  for (const name of ['Lightwheel', 'General Intuition', 'Covariant']) {
    // Only the World models membership is unknown; the software entry is typed. One entry is on screen and counted.
    const r = filterPage(rows, { type: 'unknown', q: name.toLowerCase() });
    assert.deepEqual(r.rows.map((x) => x.list), ['world_model'], name);
    assert.equal(r.names.size, 1, `${name}: counted once`);
    // Both rows match a search: still one entry.
    assert.equal(filterPage(rows, { q: name.toLowerCase() }).names.size, 1, `${name}: two rows, one entry`);
  }
  // "No task established" belongs to the entry: Lightwheel has tasks in its software row, so neither row matches.
  assert.equal(filterPage(rows, { task: 'none', q: 'lightwheel' }).rows.length, 0);
});

test('pages: profiles keep every fact, kind, source and scope, including moved simulator reviews', { skip: !published }, () => {
  const atlas = read('data/software/atlas.json');
  for (const p of [...atlas.profiles, ...versionedSimulatorReviews().profiles]) {
    const oldPath = `/software/${p.id}/`;
    const path = movedSoftware.get(oldPath) ?? oldPath;
    const page = html(`${path.slice(1)}index.html`);
    assert.ok(page.includes(`<link rel="canonical" href="https://whyhumanoid.com${path}">`));
    if (path !== oldPath) assert.match(html(`${oldPath.slice(1)}index.html`), /This page has moved/);
    for (const f of Object.values(p.facts).flat()) assert.ok(page.includes(esc(f.text)), `${p.id}: ${f.text.slice(0, 40)}`);
    for (const s of p.sources) assert.ok(page.includes(`id="src-${s.id}"`) && page.includes(`href="${esc(s.url)}"`), `${p.id}: ${s.id}`);
    assert.ok(page.includes(esc(p.version_scope)));
    assert.ok(page.includes(`href="${esc(p.catalogue.url)}"`), `${p.id}: original catalogue link`);
    for (const r of p.robot_relations) assert.ok(page.includes(esc(r.evidence)));
    assert.match(page, path === oldPath ? /installed nothing and ran no shared benchmark/ : /This review relies on documentation/);
  }
  assert.match(html('software/openpi/index.html'), /That entry stays a company; this profile covers a foundation model\./);
  assert.match(html('software/groot/index.html'), /research\.nvidia\.com\/labs\/gear\/gr00t-n1_6\//);
});

test('pages: the comparison shows both profiles cell by cell with sources, Gazebo only as the same group', { skip: !published }, () => {
  const atlas = read('data/software/atlas.json');
  const c = versionedSimulatorReviews().comparisons[0];
  assert.match(html('software/compare/isaac-sim-vs-genesis/index.html'), /This page has moved/);
  const page = html('simulators/compare/isaac-sim-vs-genesis/index.html');
  for (const r of c.rows) for (const id of c.profile_ids) {
    assert.ok(page.includes(esc(r.cells[id].text)), `${r.criterion}/${id}`);
    for (const s of r.cells[id].cites) assert.ok(page.includes(`href="${esc(s.url)}"`));
  }
  for (const n of c.version_notes) assert.ok(page.includes(esc(n.text)));
  assert.ok(page.includes(esc(c.scope)));
  assert.match(page, /Gazebo Harmonic<\/a>, with its own reviewed profile\. It is not part of this comparison/);
  assert.doesNotMatch(page, /<td[^>]*data-label="Gazebo/);
});

// The refresh contract, run as the real command against an export of the live directory and the published block.
async function runExportCli(values, { cwd = new URL('../', import.meta.url), script = 'tools/export-software.mjs', from = null } = {}) {
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(`${tmpdir()}/sw-drift-`);
  try {
    const file = from ?? `${dir}/export.json`;
    if (!from) writeFileSync(file, JSON.stringify({ Software: values }));
    return spawnSync(process.execPath, ['--no-warnings', script, '--check', '--from', file], { cwd, encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('refresh contract: --check --from fails on any unpublished A:F or H:W change, even with the preview unchanged', { skip: !published }, async () => {
  const rows = read('data/software/enrichment.json').rows;
  const tab = (enrichment, edit) => { const v = enrichedTab(enrichment, { dir: liveDirectory }); edit?.(v); return v; };
  assert.equal((await runExportCli(tab(rows))).status, 0);
  // H:W only: a profile summary corrected in the workbook.
  const changed = clone(rows);
  const g = changed.findIndex((r) => r[7] === 'foxglove');
  changed[g][11] = `${changed[g][11]} Corrected.`;
  const r = await runExportCli(tab(changed));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /H:W differs from data\/software\/enrichment\.json \(1 row\)/);
  // A:F: a main description, and an alternative description that only reaches other_descriptions (PyRoki).
  assert.notEqual((await runExportCli(tab(rows, (v) => { v[2][2] = `${v[2][2]} (edited)`; }))).status, 0, 'a changed list description fails');
  const pyroki = await runExportCli(tab(rows, (v) => {
    const i = v.findIndex((row, k) => k > 0 && row[0] === 'PyRoki' && row[2] === livePreview.rows.find((x) => x.name === 'PyRoki').other_descriptions[0]);
    assert.ok(i > 0, 'the merged PyRoki row');
    v[i][2] = `${v[i][2]} Updated.`;
  }));
  assert.notEqual(pyroki.status, 0, 'a changed alternative description fails');
  assert.match(pyroki.stderr, /directory of this export differs from data\/preview\/software\.json/);
});

test('refresh contract: the command runs from a checkout path with spaces and a question mark', { skip: !published }, async () => {
  const { mkdtempSync, mkdirSync, cpSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const base = mkdtempSync(`${tmpdir()}/sw-path-`);
  const repo = `${base}/Why Humanoid? copy`;
  try {
    for (const d of ['tools', 'data/preview', 'data/software', 'server']) mkdirSync(`${repo}/${d}`, { recursive: true });
    cpSync(new URL('../server/src', import.meta.url), `${repo}/server/src`, { recursive: true });
    for (const f of ['tools/export-software.mjs', 'tools/software-review.json', 'data/preview/software.json', 'data/software/atlas.json', 'data/software/enrichment.json']) cpSync(new URL(`../${f}`, import.meta.url), `${repo}/${f}`);
    const missing = await runExportCli(null, { cwd: repo, script: `${repo}/tools/export-software.mjs`, from: `${base}/does-not-exist.json` });
    assert.notEqual(missing.status, 0, 'a missing export is read and fails, not silently skipped');
    const ok = await runExportCli(enrichedTab(read('data/software/enrichment.json').rows, { dir: liveDirectory }), { cwd: repo, script: `${repo}/tools/export-software.mjs` });
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /Software is current with this export/);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

// The eleventh reviewed profile (Qualia, 30 Nov 2026), from its own fixture: added beside the historical ten, which
// regenerate unchanged; dropping a baseline profile or reusing a profile id stops the export.
test('profiles are added, never substituted: an eleventh reviewed profile beside the historical ten', () => {
  const q = read('tools/fixtures/software-qualia-2026-11-30.json');
  const withQualia = { snapshot: historic.snapshot, rows: [...historic.rows, { _row: Math.max(...historic.rows.map((r) => r._row)) + 1, ...q.entry }] };
  const build = (rows) => buildSoftwareAtlas({ preview: withQualia, enrichment: { ...fixture, rows }, review });
  const ten = atlasWith(fixture.rows);
  const eleven = build([...fixture.rows, q.enrichment_row]);
  assert.equal(eleven.profiles.length, 11);
  assert.deepEqual(eleven.profiles.map((p) => p.id).sort(), [...BASELINE_PROFILE_IDS, 'qualia'].sort());
  for (const p of ten.profiles) assert.deepEqual(eleven.profiles.find((x) => x.id === p.id), p, `${p.id} unchanged`);
  assert.deepEqual(eleven.comparisons, ten.comparisons, 'the reviewed comparison is unchanged');
  assert.deepEqual({ ...eleven.counts }, { ...ten.counts, memberships: 150, entries: 147, classified: 150, with_task: 116, profiles: 11 });
  const qualia = eleven.profiles.find((p) => p.id === 'qualia');
  assert.equal(qualia.filter_type ?? qualia.profile_filter_type ?? eleven.entries.find((e) => e.profile === 'qualia').profile_type, 'data-tool');
  assert.deepEqual(qualia.task_ids, ['robot-learning', 'data-collection', 'evaluation-safety']);
  for (const k of ['purpose', 'best_for', 'requirements', 'availability', 'license', 'evidence', 'limitations']) assert.ok(qualia.facts[k].length, `qualia: ${k}`);
  assert.ok(qualia.facts.license.every((f) => f.kind === 'not-verified'), 'licence not established is said as such');
  assert.deepEqual(qualia.robot_relations, [], 'no robot relation without a reviewed source');
  const entry = eleven.entries.find((e) => e.name === 'Qualia');
  assert.equal(entry.group, null, 'inserted before the Unitree heading: no Simulators group inherited');
  // A baseline profile cannot disappear behind a new one.
  const isaac = fixture.rows.findIndex((r) => r[7] === 'isaac-sim');
  assert.throws(() => build([...fixture.rows.filter((_, i) => i !== isaac), q.enrichment_row]), /isaac-sim is missing|comparison group|no profile isaac-sim/);
  // Nor can it be overwritten under the same id.
  const dup = [...q.enrichment_row]; dup[7] = 'genesis';
  assert.throws(() => build([...fixture.rows, dup]), /duplicate PROFILE_ID genesis/);
});

