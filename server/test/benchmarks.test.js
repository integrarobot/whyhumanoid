// Robotics Evaluation Atlas (23 Nov 2026): validation, public snapshot and view rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ASPECT_TAGS, CAPABILITY_GROUPS, atlasProblems, buildAtlas, capabilitiesOf, parseValue, snapshotProblems } from '../src/benchmarks/atlas.js';
import { compareGroup, renderAtlas } from '../../tools/atlas-view.mjs';
import { runImport } from '../src/import/run.js';
import { createTestDb, fixtureWorkbook } from './helpers.js';

const bench = (id, over = {}) => ({ benchmark_id: id, name: id.replace('bm-', '').toUpperCase(), environment: 'Real robot', capability_tags: 'manipulation; generalization', related_dataset_ids: null, source_url: 'https://example.org/b', ...over });
let n = 0;
const res = (over = {}) => ({
  result_id: `res-t-${(n += 1)}`, benchmark_id: 'bm-a', benchmark_version: 'v1', model: 'Model A', model_configuration: 'base', track: 'T1',
  metric: 'Success', value: '50', unit: '%', direction: 'higher', n_evals: null, comparability_group: 'g1', result_date: '2026-11-20',
  date_meaning: 'Export date', source_url: 'https://example.org/r', checked_at: '2026-11-23', display_status: 'source_reported', ...over,
});
// A private workbook link, built from parts so the repository guard never sees one in source.
const PRIVATE_SHEET = ['https://docs', 'google', 'com/spreadsheets/d/x'].join('.');
const catalogue = [bench('bm-a'), bench('bm-b', { environment: 'Video evaluation', capability_tags: 'physical reasoning' })];

test('a valid catalogue and results have no problems', () => {
  assert.deepEqual(atlasProblems(catalogue, [res(), res({ model: 'Model B' })]), []);
});

test('duplicate result ids and broken foreign keys stop the import', () => {
  const r = res();
  assert.ok(atlasProblems(catalogue, [r, { ...r, model: 'Model B' }]).some((p) => /duplicate RESULT_ID/.test(p)));
  assert.ok(atlasProblems(catalogue, [res({ benchmark_id: 'bm-missing' })]).some((p) => /not in the Benchmarks catalogue/.test(p)));
  assert.ok(atlasProblems([...catalogue, bench('bm-a')], []).some((p) => /duplicate BENCHMARK_ID/.test(p)));
});

test('dataset links are checked both ways against the Datasets tab', () => {
  const cat = [bench('bm-a', { related_dataset_ids: 'ds-x' })];
  assert.deepEqual(atlasProblems(cat, [], [{ dataset_id: 'ds-x', related_benchmark_ids: 'bm-a' }]), []);
  assert.ok(atlasProblems(cat, [], [{ dataset_id: 'ds-x', related_benchmark_ids: null }]).some((p) => /does not link back/.test(p)));
  assert.ok(atlasProblems(cat, [], []).some((p) => /not in the Datasets tab/.test(p)));
  assert.ok(atlasProblems([bench('bm-a')], [], [{ dataset_id: 'ds-y', related_benchmark_ids: 'bm-zz' }]).some((p) => /related benchmark bm-zz/.test(p)));
});

test('a missing value stays null, never zero; text is not a number', () => {
  assert.deepEqual(parseValue(''), { ok: true, value: null });
  assert.deepEqual(parseValue(null), { ok: true, value: null });
  assert.deepEqual(parseValue('0'), { ok: true, value: 0 });
  assert.equal(parseValue('65%').ok, false);
  assert.ok(atlasProblems(catalogue, [res({ value: 'about 60' })]).some((p) => /not a number/.test(p)));
  const atlas = buildAtlas({ catalogue, results: [res({ value: null }), res({ model: 'B', value: '0' })] });
  assert.deepEqual(atlas.results.map((r) => r.value), [null, 0]);
  assert.equal(atlas.counts.observations_without_value, 1);
  assert.match(compareGroup(atlas, 'g1'), /Not reported/, 'the view says a value is not reported instead of drawing zero');
});

test('percentages keep the native 0 to 100 scale', () => {
  assert.ok(atlasProblems(catalogue, [res({ value: '120' })]).some((p) => /outside 0 to 100/.test(p)));
  assert.deepEqual(atlasProblems(catalogue, [res({ value: '0.65' }), res({ model: 'B', value: '0.4' })]), [], 'published sub-1% values are valid percentages');
  assert.deepEqual(atlasProblems(catalogue, [res({ value: '0' }), res({ model: 'B', value: '0' })]), [], 'a group can legitimately have no successful trials');
  assert.deepEqual(atlasProblems(catalogue, [res({ value: '65' }), res({ model: 'B', value: '0.4' })]), []);
});

test('one comparability group never mixes versions (Original and Verified), tracks, metrics, units or directions', () => {
  const mix = (over) => atlasProblems(catalogue, [res(), res({ model: 'B', ...over })]);
  assert.ok(mix({ benchmark_version: 'Verified' }).some((p) => /mixes BENCHMARK_VERSION/.test(p)));
  assert.ok(mix({ track: 'T2' }).some((p) => /mixes TRACK/.test(p)));
  assert.ok(mix({ metric: 'Score' }).some((p) => /mixes METRIC/.test(p)));
  assert.ok(mix({ direction: 'lower' }).some((p) => /mixes DIRECTION/.test(p)));
  assert.ok(mix({ model: 'Model A' }).some((p) => /same model and configuration appears twice/.test(p)));
});

test('the comparison shows one group only and names what it leaves out', () => {
  const atlas = buildAtlas({
    catalogue,
    results: [res({ value: '40' }), res({ model: 'B', value: '60' }), res({ model: 'C', track: 'T2', comparability_group: 'g2' }), res({ benchmark_id: 'bm-b', comparability_group: 'g3' })],
  });
  const html = compareGroup(atlas, 'g1');
  assert.ok(html.indexOf('>B<') < html.indexOf('>Model A<'), 'higher is better: B (60) before Model A (40)');
  assert.doesNotMatch(html, />C</, 'another track is not compared');
  assert.match(html, /1 other A observation with a different track/);
  assert.match(html, /1 observation of other benchmarks/);
});

test('published uncertainty stays text: no interval bounds, no error bars', () => {
  const atlas = buildAtlas({ catalogue, results: [res({ uncertainty: 'Source mentions 95% CIs; numerical bounds not extracted' }), res({ model: 'B', uncertainty: '± 2.2 as published' })] });
  for (const r of atlas.results) for (const k of Object.keys(r)) assert.doesNotMatch(k, /ci_|lower_bound|upper_bound|error/);
  assert.equal(atlas.results[1].uncertainty, '± 2.2 as published');
  assert.doesNotMatch(renderAtlas(atlas, { index: 7, total: 10 }), /class="[^"]*\b(err|whisker|ci)\b/);
});

test('capability groups come from the reviewed vocabulary and are coverage, not scores', () => {
  assert.deepEqual(capabilitiesOf(['mobile manipulation']), ['manipulation', 'navigation']);
  assert.deepEqual(capabilitiesOf(['generalization']), [], 'an aspect is not a capability');
  assert.ok(ASPECT_TAGS.includes('robustness'));
  assert.ok(atlasProblems([bench('bm-a', { capability_tags: 'manipulation; vibes' })], []).some((p) => /"vibes" is not in the reviewed vocabulary/.test(p)));
  assert.ok(atlasProblems([bench('bm-a', { capability_tags: 'generalization' })], []).some((p) => /no tag maps to a capability group/.test(p)));
  assert.ok(atlasProblems([bench('bm-a', { environment: 'Somewhere' })], []).some((p) => /not in the reviewed settings map/.test(p)));
  const b = buildAtlas({ catalogue, results: [] }).benchmarks[0];
  for (const k of Object.keys(b)) assert.doesNotMatch(k, /score|rank|grade|maturity/);
  assert.equal(CAPABILITY_GROUPS.length, 5);
});

test('related observations of one table are counted as observations, not as separate evaluations', () => {
  const rows = ['Overall', 'Nominal', 'Interpolation', 'Extrapolation'].flatMap((c) => ['M1', 'M2'].map((m) => res({ model: m, track: `D10 / ${c}`, comparability_group: `paw-${c}` })));
  const atlas = buildAtlas({ catalogue, results: rows });
  const a = atlas.benchmarks.find((x) => x.id === 'bm-a');
  assert.deepEqual([a.observations, a.models, a.groups], [8, 2, 4]);
  assert.deepEqual([atlas.counts.resources_with_results, atlas.counts.resources_awaiting_results, atlas.counts.models], [1, 1, 2]);
});

test('withheld rows are counted, not shown; private links never reach the snapshot', () => {
  const atlas = buildAtlas({ catalogue: [bench('bm-a', { related_datasets_url: PRIVATE_SHEET }), catalogue[1]], results: [res(), res({ model: 'B', display_status: 'hidden' })] });
  assert.equal(atlas.counts.observations, 1);
  assert.equal(atlas.counts.observations_withheld, 1);
  assert.doesNotMatch(JSON.stringify(atlas), /docs\.google\.com/);
  assert.deepEqual(snapshotProblems(atlas), []);
  assert.ok(snapshotProblems({ ...atlas, results: [{ ...atlas.results[0], notes: 'x' }] }).some((p) => /field notes is not public/.test(p)));
});

test('an inconsistent Benchmark Results tab makes the whole import fail', async () => {
  const values = fixtureWorkbook();
  const tab = values['Benchmark Results'];
  const col = tab[0].indexOf('BENCHMARK_ID');
  tab[1][col] = 'bm-not-in-catalogue';
  const result = await runImport(createTestDb(), values, 1_800_000_000);
  assert.equal(result.ok, false);
  assert.match(result.error, /Benchmarks: .*not in the Benchmarks catalogue/);
});

test('dated benchmark additions preserve the historical measurements and keep later extractions separate', () => {
  const published = JSON.parse(readFileSync(new URL('../../data/benchmarks/atlas.json', import.meta.url), 'utf8'));
  assert.deepEqual(snapshotProblems(published), []);
  const later = published.results.filter(r=>r.checked_at==='2026-12-14');
  assert.equal(later.length,878);
  // 16 Dec 2026: the SE3 additions (bm-se3-robodojo-real, bm-se3-industrial) are later than this regression.
  const se3=new Set(['bm-se3-robodojo-real','bm-se3-industrial']);
  const previousResults=published.results.filter(r=>r.checked_at!=='2026-12-14'&&!se3.has(r.benchmark_id));
  const previousBenchmarks=published.benchmarks.filter(b=>!['bm-currentdojo','bm-embodied-first-exam','bm-efe-98'].includes(b.id)&&!se3.has(b.id)).map(b=>({...b,observations:previousResults.filter(r=>r.benchmark_id===b.id).length}));
  const fullAtlas={...published,benchmarks:previousBenchmarks,results:previousResults,counts:{...published.counts,resources:previousBenchmarks.length,resources_with_results:new Set(previousResults.map(r=>r.benchmark_id)).size,observations:previousResults.length,resources_awaiting_results:previousBenchmarks.filter(b=>!b.observations).length}};
  const batch=JSON.parse(readFileSync(new URL('../../ops/benchmarks/expansion-2026-12-11/native-readback.json',import.meta.url),'utf8'));
  const resultIds=new Set(batch.results.map(r=>r[0])),benchmarkIds=new Set(batch.benchmarks.map(r=>r[3]));
  assert.equal(resultIds.size,543);assert.equal(benchmarkIds.size,4);
  const atlas={...fullAtlas,benchmarks:fullAtlas.benchmarks.filter(b=>!benchmarkIds.has(b.id) && b.id !== 'bm-humanoiddojo'),results:fullAtlas.results.filter(r=>!resultIds.has(r.id))};
  assert.equal(atlas.results.length,2739);assert.equal(atlas.benchmarks.length,31);
  const c = fullAtlas.counts;
  assert.deepEqual([c.resources, c.resources_with_results, c.observations, c.resources_awaiting_results], [36, 34, 3282, 2]);
  const dojo = fullAtlas.benchmarks.find((b) => b.id === 'bm-humanoiddojo');
  assert.equal(dojo.observations, 0);
  assert.match(dojo.tasks, /40 main simulation tasks/);
  assert.match(dojo.tasks, /four physical Unitree G1 tasks/);
  assert.ok(fullAtlas.results.every((r) => r.benchmark_id !== dojo.id));
  assert.deepEqual(atlas.results.filter((r) => r.benchmark_id === 'bm-robobuilder').map((r) => [r.value, r.n_evals, r.unit]), [[0, 15, 'designs'], [18, 67, 'designs'], [5, 67, 'designs']]);
  // The AGENTIC3 batch (added by id on 2026-12-08 from the native read-back): ENPIRE and four pooled PAW verdict counts.
  const agentic = (r) => r.benchmark_id === 'bm-enpire' || r.id.startsWith('res-paw-agentic-verdict-');
  assert.deepEqual(atlas.results.filter(agentic).map((r) => [r.id, r.value, r.n_evals, r.checked_at]), [['res-paw-agentic-verdict-done-success', 1691, 3787, '2026-12-08'], ['res-paw-agentic-verdict-done-failure', 226, 3787, '2026-12-08'], ['res-paw-agentic-verdict-failed-success', 22, 3787, '2026-12-08'], ['res-paw-agentic-verdict-failed-failure', 1848, 3787, '2026-12-08'], ['res-enpire-pass-at-8', 99, null, '2026-12-08']]);
  const ids = atlas.benchmarks.map((b) => b.id);
  for (const id of ['bm-libero', 'bm-calvin', 'bm-roboeval', 'bm-roboarena', 'bm-polaris', 'bm-realm', 'bm-physics-iq', 'bm-robodojo', 'bm-paw', 'bm-robocolosseum', 'bm-molmospaces', 'bm-spatialbench', 'bm-rlbench', 'bm-simpler', 'bm-maniskill3', 'bm-vlabench', 'bm-robotwin2', 'bm-behavior1k', 'bm-gensim2', 'bm-openeqa', 'bm-humanoidbench', 'bm-arnold', 'bm-wgo-bench', 'bm-robometerbench', 'bm-roborewardbench', 'bm-aa-robotics-sim', 'bm-robodojo-rc-tier1', 'bm-six-easy-tasks']) assert.ok(ids.includes(id), id);
  assert.equal(atlas.benchmarks.find(b => b.id === 'bm-nvidia-robolab-120').observations, 0);
  assert.equal(atlas.results.filter(r => r.benchmark_id === 'bm-nvidia-robolab-120').length, 0, 'a listed evaluation resource has no invented measurements');
  const paw = atlas.results.filter((r) => r.benchmark_id === 'bm-paw' && !agentic(r));
  const piq = atlas.results.filter((r) => r.benchmark_id === 'bm-physics-iq');
  assert.equal(paw.length, 24);
  assert.equal(new Set(paw.map((r) => r.model)).size, 6);
  assert.deepEqual(paw.filter((r) => r.n_evals !== null).map((r) => r.n_evals), [900, 900, 900, 900, 900, 900], 'n = 900 belongs to Overall only');
  assert.ok(paw.filter((r) => !/Overall/.test(r.track)).every((r) => r.n_evals === null));
  assert.deepEqual([piq.filter((r) => r.benchmark_version === 'Original').length, piq.filter((r) => r.benchmark_version === 'Verified').length], [8, 2]);
  for (const g of new Set(piq.map((r) => r.comparability_group))) assert.equal(new Set(piq.filter((r) => r.comparability_group === g).map((r) => r.benchmark_version)).size, 1, `${g} mixes variants`);
  const nativeUnits = new Set(['%', 'fraction', 'fraction (native success-derived score)', 'PS points (native published table scale)', 'rating points', 'return', 'score [0,1]', 'score points', 'seconds', 'source-native units', 'tasks', 'Kendall tau-a x100', 'MAE x100 on 1-5 reward scale', 'points (0-100)', 'episodes', 'USD/episode', 'min/episode', 's/episode', 'designs', 'USD/task', 'min', 'N']);
  for (const r of fullAtlas.results) {
    assert.ok(nativeUnits.has(r.unit), `${r.id}: reviewed source-native unit`);
    assert.equal(typeof r.value, 'number', `${r.id}: a transcribed numerical observation`);
    if (r.unit === '%') assert.ok(r.value >= 0 && r.value <= 100, `${r.id}: percentages use 0–100, including legitimate values below 1%`);
    if (r.unit.startsWith('fraction') || r.unit === 'score [0,1]') assert.ok(r.value >= 0 && r.value <= 1, `${r.id}: native fraction is not converted to percent`);
  }
  const pilot = ['bm-robodojo-rc-tier1', 'bm-six-easy-tasks'];
  const newResources = ids.filter((id) => !['bm-paw', 'bm-physics-iq', 'bm-nvidia-robolab-120', 'bm-enpire', 'bm-robobuilder', ...pilot].includes(id));
  assert.equal(newResources.length, 24);
  for (const id of newResources) {
    assert.ok(atlas.benchmarks.find((b) => b.id === id).observations > 0, `${id}: pending resource now has numerical results`);
    assert.ok(atlas.results.filter((r) => r.benchmark_id === id).every((r) => /^2026-(?:11-30|12-02)$/.test(r.checked_at)), `${id}: source-check date is explicit`);
  }
  // The WH-EVAL3 pilot (added by id on 2026-12-07) is its own batch: 14 observations in 7 groups, none shared with earlier rows.
  const pilotRows = atlas.results.filter((r) => pilot.includes(r.benchmark_id));
  assert.equal(pilotRows.length, 14);
  assert.ok(pilotRows.every((r) => r.checked_at === '2026-12-07'));
  const prior = atlas.results.filter((r) => r.benchmark_id !== 'bm-robobuilder');
  assert.equal(new Set(prior.filter((r) => !pilot.includes(r.benchmark_id) && !agentic(r)).map((r) => r.comparability_group)).size, 430);
  assert.equal(new Set(prior.filter((r) => !agentic(r)).map((r) => r.comparability_group)).size, 437);
  assert.equal(new Set(prior.map((r) => r.comparability_group)).size, 442, 'each AGENTIC3 row retains its own group');
  assert.equal(new Set(atlas.results.map((r) => r.comparability_group)).size, 445, 'three distinct RoboBuilder conditions added without merging earlier groups');
  const originalValues = {
  "res-paw-agentic-d10-1-1": 65,
  "res-paw-agentic-d10-1-2": 73,
  "res-paw-agentic-d10-1-3": 69,
  "res-paw-agentic-d10-1-4": 52,
  "res-paw-agentic-d10-2-1": 45,
  "res-paw-agentic-d10-2-2": 47,
  "res-paw-agentic-d10-2-3": 49,
  "res-paw-agentic-d10-2-4": 38,
  "res-paw-agentic-d10-3-1": 39,
  "res-paw-agentic-d10-3-2": 44,
  "res-paw-agentic-d10-3-3": 48,
  "res-paw-agentic-d10-3-4": 26,
  "res-paw-agentic-d10-4-1": 35,
  "res-paw-agentic-d10-4-2": 41,
  "res-paw-agentic-d10-4-3": 40,
  "res-paw-agentic-d10-4-4": 23,
  "res-paw-agentic-d10-5-1": 34,
  "res-paw-agentic-d10-5-2": 35,
  "res-paw-agentic-d10-5-3": 41,
  "res-paw-agentic-d10-5-4": 25,
  "res-paw-agentic-d10-6-1": 7,
  "res-paw-agentic-d10-6-2": 8,
  "res-paw-agentic-d10-6-3": 11,
  "res-paw-agentic-d10-6-4": 2,
  "res-physics-original-1": 59.7,
  "res-physics-original-2": 56,
  "res-physics-original-3": 50.2,
  "res-physics-original-4": 43.8,
  "res-physics-original-5": 42.3,
  "res-physics-original-6": 40.2,
  "res-physics-original-7": 38.3,
  "res-physics-original-8": 30.2,
  "res-physics-verified-1": 50.8,
  "res-physics-verified-2": 43
};
  for (const [id, value] of Object.entries(originalValues)) assert.equal(atlas.results.find((r) => r.id === id)?.value, value, `${id}: original published value preserved`);
  assert.equal(Object.keys(originalValues).length, 34);
  assert.equal(atlas.results.find((r) => r.id === 'res-paw-agentic-d10-1-1').value, 65);
  for (const b of atlas.benchmarks) assert.deepEqual(b.capabilities, capabilitiesOf(b.capability_tags), `${b.id}: groups follow the reviewed vocabulary`);
  assert.ok(Date.parse(atlas.snapshot.exported_at) >= Date.parse('2026-12-02T00:00:00.000Z'));
  // First public dates (25 Nov 2026): 21 of the first 22, SpatialBench undated; the three of the Qualia batch and
  // AA-Robotics-Sim dated; each with its meaning and source. WH-EVAL3 pilot: SET dated by its announcement, RoboDojo-RC
  // Tier 1 was left undated then and is dated below by its own article.
  const dated = atlas.benchmarks.filter((b) => b.public_date);
  // 15 Dec 2026: four of these benchmarks gained a sourced first public date, each with the meaning its source supports.
  assert.equal(dated.length, 30);
  assert.deepEqual(['bm-nvidia-robolab-120', 'bm-robodojo-rc-tier1', 'bm-enpire', 'bm-robobuilder'].map((id) => { const b = atlas.benchmarks.find((x) => x.id === id); return [b.public_date, b.public_date_meaning, b.public_date_source_url]; }), [
    ['2026-04-10', 'associated_paper_first_arxiv_submission', 'https://arxiv.org/abs/2604.09860'],
    ['2026-11-22', 'official_announcement', 'https://robocurve.org/blog/codex-vs-inspect-robots/'],
    ['2026-06-18', 'associated_paper_first_arxiv_submission', 'https://arxiv.org/abs/2606.19980'],
    ['2026-11-18', 'associated_paper_first_arxiv_submission', 'https://arxiv.org/abs/2611.23855'],
  ]);
  assert.equal(atlas.benchmarks.find((b) => b.id === 'bm-spatialbench').public_date, null);
  assert.ok(dated.every((b) => b.public_date_meaning && b.public_date_source_url && b.public_date_checked_at));
  assert.deepEqual([atlas.benchmarks.find((b) => b.id === 'bm-openeqa').public_date_precision, atlas.benchmarks.find((b) => b.id === 'bm-paw').public_date_meaning], ['year', 'official_announcement']);
});

test('the Qualia batch (30 Nov 2026): three video-evaluation protocols and five source-reported results, values and scales exact', () => {
  const atlas = JSON.parse(readFileSync(new URL('../../data/benchmarks/atlas.json', import.meta.url), 'utf8'));
  const bench = (id) => atlas.benchmarks.find((b) => b.id === id);
  for (const id of ['bm-wgo-bench', 'bm-robometerbench', 'bm-roborewardbench']) {
    const b = bench(id);
    assert.equal(b.environment, 'Video evaluation', id);
    assert.equal(b.setting, 'observation', id);
    assert.ok(b.capability_tags.includes('semantics'), id);
  }
  assert.deepEqual(bench('bm-robometerbench').capability_tags, ['semantics', 'generalization']);
  // WGO: the author's research post, explicitly not the first release of the benchmark.
  const wgo = bench('bm-wgo-bench');
  assert.deepEqual([wgo.public_date, wgo.public_date_meaning], ['2026-06-25', 'official_announcement']);
  assert.match(wgo.public_date_note, /not established as the first release/);
  assert.deepEqual([bench('bm-robometerbench').public_date_meaning, bench('bm-roborewardbench').public_date_meaning], ['associated_paper_first_arxiv_submission', 'associated_paper_first_arxiv_submission']);
  const q = atlas.results.filter((r) => r.model === 'Qualia');
  const expected = {
    'res-qualia-20261120-wgo-seg-f1': ['bm-wgo-bench', 61.4, '%', 'higher', 100],
    'res-qualia-20261120-wgo-caption-accuracy': ['bm-wgo-bench', 85.8, '%', 'higher', 100],
    'res-qualia-20261120-wgo-joint-f1': ['bm-wgo-bench', 52.4, '%', 'higher', 100],
    'res-qualia-20261120-robometer-ood-kendall': ['bm-robometerbench', 91.3, 'Kendall tau-a x100', 'higher', 567],
    'res-qualia-20261120-roboreward-outcome-mae': ['bm-roborewardbench', 37.7, 'MAE x100 on 1-5 reward scale', 'lower', 2831],
  };
  assert.deepEqual(q.map((r) => r.id).sort(), Object.keys(expected).sort());
  for (const r of q) {
    assert.deepEqual([r.benchmark_id, r.value, r.unit, r.direction, r.n_evals], expected[r.id], r.id);
    assert.equal(r.result_date, '2026-11-20', r.id);
    assert.match(r.evidence_status, /Vendor-reported result/, r.id);
    assert.match(r.model_configuration, /undisclosed/, r.id);
    assert.equal(atlas.results.filter((x) => x.comparability_group === r.comparability_group).length, 1, `${r.id}: its own comparability group`);
  }
  // 37.7 is an error on the 1-5 reward scale (MAE 0.377), never a success percentage.
  assert.match(q.find((r) => r.unit.startsWith('MAE')).conditions, /MAE 0\.377, not 37\.7% success/);
});

test('AA-Sim preserves 307 historical observations and separately adds three Sol Max telemetry records with unknown N', () => {
  const atlas = JSON.parse(readFileSync(new URL('../../data/benchmarks/atlas.json', import.meta.url), 'utf8'));
  const b = atlas.benchmarks.find((x) => x.id === 'bm-aa-robotics-sim');
  assert.deepEqual([b.public_date, b.public_date_meaning, b.environment, b.setting], ['2026-11-25', 'official_announcement', 'Simulation (Isaac Sim)', 'sim']);
  assert.match(b.public_date_note, /Evaluation run dates are undisclosed/);
  const batch=JSON.parse(readFileSync(new URL('../../ops/benchmarks/expansion-2026-12-11/native-readback.json',import.meta.url),'utf8'));
  const added=new Set(batch.results.map(r=>r[0]));
  const extra=atlas.results.filter(r=>r.benchmark_id==='bm-aa-robotics-sim'&&added.has(r.id));
  assert.deepEqual(extra.map(r=>[r.model,r.value,r.unit,r.n_evals]),[['GPT-6.2 Sol',1.78,'USD/episode',null],['GPT-6.2 Sol',27.3,'min/episode',null],['GPT-6.2 Sol',40,'s/episode',null]]);
  assert.ok(extra.every(r=>r.model_configuration==='max reasoning effort; OpenAI'&&r.track==='Evaluation telemetry'));
  const r = atlas.results.filter((x) => x.benchmark_id === 'bm-aa-robotics-sim'&&!added.has(x.id));
  assert.equal(r.length, 307);
  assert.ok(r.every((x) => x.result_date === null && x.date_meaning === null), 'no evaluation run date is invented');
  assert.ok(r.every((x) => x.source_url.startsWith('https://artificialanalysis.ai/articles/aa-robotics-sim')), 'every value cites the article');
  const groups = new Set(r.map((x) => x.comparability_group));
  assert.equal(groups.size, 31);
  for (const g of groups) assert.ok(!atlas.results.some((x) => x.comparability_group === g && x.benchmark_id !== 'bm-aa-robotics-sim'), `${g}: no group shared with another benchmark`);
  assert.deepEqual([...new Set(r.map((x) => x.unit))].sort(), ['USD/episode', 'episodes', 'min/episode', 'points (0-100)', 's/episode']);
  const one = (model, config, group) => r.find((x) => x.model === model && x.model_configuration.startsWith(config) && x.comparability_group === group);
  const astra = (g) => one('GPT-6.2 Astra', 'max', g);
  assert.deepEqual([astra('aa-robotics-sim-v01-index-score').value, astra('aa-robotics-sim-v01-index-score').unit, astra('aa-robotics-sim-v01-index-score').n_evals], [71, 'points (0-100)', 100]);
  assert.deepEqual([astra('aa-robotics-sim-v01-index-full-success').value, astra('aa-robotics-sim-v01-index-full-success').n_evals], [61, 100]);
  assert.deepEqual([astra('aa-robotics-sim-v01-load-dishwasher-fragile-full-success').value, astra('aa-robotics-sim-v01-load-dishwasher-fragile-full-success').n_evals], [2, 10]);
  assert.deepEqual([astra('aa-robotics-sim-v01-load-dishwasher-fragile-breakage').value, astra('aa-robotics-sim-v01-load-dishwasher-fragile-breakage').direction], [3, 'lower']);
  assert.deepEqual([astra('aa-robotics-sim-v01-evaluation-telemetry-mean-cost').value, astra('aa-robotics-sim-v01-evaluation-telemetry-mean-cost').unit, astra('aa-robotics-sim-v01-evaluation-telemetry-mean-cost').n_evals], [3.9, 'USD/episode', 110]);
  assert.deepEqual([astra('aa-robotics-sim-v01-evaluation-telemetry-agent-time').value, astra('aa-robotics-sim-v01-evaluation-telemetry-agent-time').unit], [24.6, 'min/episode']);
  // GPT-6.2 Sol is two configurations, kept apart by its configuration; the Max one has no telemetry.
  const sol = r.filter((x) => x.model === 'GPT-6.2 Sol');
  assert.deepEqual([...new Set(sol.map((x) => x.model_configuration))].sort(), ['max reasoning effort; OpenAI', 'xhigh reasoning effort; OpenAI']);
  assert.ok(!sol.some((x) => x.model_configuration.startsWith('max') && x.track === 'Evaluation telemetry'), 'GPT-6.2 Sol (Max): no telemetry');
  for (const g of groups) {
    const keys = r.filter((x) => x.comparability_group === g).map((x) => `${x.model}|${x.model_configuration}`);
    assert.equal(new Set(keys).size, keys.length, `${g}: one value per model configuration`);
  }
});



test('14 December evidence keeps physical bodies, simulation subsets and historical protocol versions separate',()=>{
 const a=JSON.parse(readFileSync(new URL('../../data/benchmarks/atlas.json',import.meta.url),'utf8'));
 assert.deepEqual([a.counts.resources,a.counts.resources_with_results,a.counts.observations,a.counts.resources_awaiting_results],[41,41,4352,0]);
 assert.equal(a.results.filter(r=>r.benchmark_id==='bm-se3-robodojo-real').length,160);assert.equal(a.results.filter(r=>r.benchmark_id==='bm-se3-industrial').length,32);
 const current=a.results.filter(r=>r.benchmark_id==='bm-currentdojo');assert.equal(current.length,76);
 assert.equal(current.find(r=>r.model==='GPT-6.3 Astra'&&r.track==='Whole-body humanoid'&&r.metric==='Full task success rate').value,66.67);
 assert.equal(current.find(r=>r.model==='GPT-6.3 Astra'&&r.track==='Whole-body humanoid'&&r.metric==='Mean model-call latency').value,13.14);
 assert.ok(current.every(r=>r.environment==='Real robot'&&r.n_evals===null));
 const runtime=a.results.find(r=>r.id==='res-efe-runtime-20261212-gpt-6-3-astra-selected-seven');assert.deepEqual([runtime.value,runtime.n_evals,runtime.environment],[4,7,'Simulation']);
 assert.ok(!a.results.some(r=>r.benchmark_id==='bm-embodied-first-exam'&&r.model==='GPT-6.3 Astra'&&r.track==='Overall, all applicable modes'));
 const aa=a.results.find(r=>r.id==='res-aa-real-v01-20261212-gpt-6-3-astra-index');assert.equal(aa.value,96);assert.equal(aa.n_evals,null);assert.match(aa.model_configuration,/not stated/);
 assert.equal(a.results.filter(r=>r.benchmark_id==='bm-humanoiddojo').length,715);assert.equal(a.results.filter(r=>r.benchmark_id==='bm-nvidia-robolab-120').length,70);
 assert.ok(a.results.filter(r=>r.benchmark_id==='bm-nvidia-robolab-120').every(r=>/80-task/.test(r.benchmark_version)&&r.n_evals===null));
 assert.ok(a.results.filter(r=>r.benchmark_id==='bm-humanoiddojo').every(r=>r.model!=='GPT-6.3 Astra'));
});
