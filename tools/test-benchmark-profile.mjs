// Benchmark profiles (30 Nov 2026): the AA-Robotics-Sim pilot read from the public Atlas, the generated page, its
// integration (Atlas link, sitemap, registry) and a synthetic second benchmark that proves the template is reusable and
// keeps absent data distinct from zero.
// Run: node --no-warnings --test tools/test-benchmark-profile.mjs   (CI runs it from tools/)

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { benchmarkProfilePath, configKey, profileModel, readProfileSpecs, renderBenchmarkProfile } from './benchmark-profile-view.mjs';
import {modelEvidencePaths} from './benchmark-evidence-view.mjs';
import { addFromReceipt } from './export-benchmarks.mjs';

const root = new URL('../', import.meta.url);
const file = (p) => readFileSync(new URL(p, root), 'utf8');
const atlas = JSON.parse(file('data/benchmarks/atlas.json'));
const atlasCore = createRequire(import.meta.url)('../assets/atlas-core.js');
const located = atlasCore.locate(atlas);
const specs = readProfileSpecs();
const robo = specs.find((s) => s.benchmark_id === 'bm-robobuilder');
const aa = specs.find((s) => s.benchmark_id === 'bm-aa-robotics-sim');
const PATH = '/benchmarks/aa-robotics-sim/';
const G1_PATH = '/benchmarks/robocolosseum/';
const page = () => new JSDOM(file('benchmarks/aa-robotics-sim/index.html')).window.document;

test('RoboBuilder separates physical cohorts, cites the same-design pair and resolves data quantities by version', () => {
  const m = profileModel(atlas, robo);
  assert.deepEqual(m.problems, []);
  assert.equal(m.used.size, 3);
  assert.deepEqual(m.stages.map((s) => [s.observation.value, s.observation.n_evals, s.observation.unit]), [[0, 15, 'designs'], [18, 67, 'designs'], [5, 67, 'designs']]);
  assert.equal(new Set(m.stages.map((s) => s.observation.comparability_group)).size, 3);
  const d = new JSDOM(file('benchmarks/robobuilder/index.html')).window.document;
  assert.match(d.querySelector('.kicker').textContent, /Robot co-design · Sim-to-real/);
  assert.ok(d.getElementById('paired-example').compareDocumentPosition(d.getElementById('protocol')) & 4);
  assert.equal(d.querySelectorAll('#paired-example .bp-card').length, 2);
  assert.match(d.getElementById('paired-example').textContent, /same.*design|Same design/i);
  assert.match(d.getElementById('paired-example').textContent, /new design on the same course/);
  assert.ok(d.querySelector('#paired-example a[href="https://ghadinehme.com/robobuilder.github.io/#loop"]'));
  const pairLinks = [...d.querySelectorAll('#paired-example .bp-card a')];
  assert.equal(pairLinks.length, 2);
  assert.match(pairLinks[0].href, /55b80cf4a125ba760c37f1a4894f7ce37fb64ce1\/runs\/opus-5.5\/cross\/bumps_L2\/sims\/022\/overview.mp4$/);
  assert.match(pairLinks[1].href, /55b80cf4a125ba760c37f1a4894f7ce37fb64ce1\/real\/benchmark\/L2\/bumps\/opus-5.5\/try_0.mp4$/);
  assert.equal(d.querySelectorAll('video, iframe').length, 0, 'media linked, never copied or embedded');
  assert.deepEqual([...d.querySelectorAll('#evidence-stages a[data-res]')].map((a) => a.textContent), ['0', '18', '5']);
  assert.match(d.getElementById('paired-data').textContent, /16,427 simulations/);
  assert.match(d.getElementById('paired-data').textContent, /16,850 simulation rows/);
  assert.match(d.getElementById('paired-data').textContent, /461 videos/);
  assert.match(d.getElementById('paired-data').textContent, /417 physical-try rows/);
  assert.match(d.getElementById('paired-data').textContent, /416 videos/);
  assert.match(d.body.textContent, /same-course recovery|Same-course recovery/);
  assert.match(d.body.textContent, /not generalization/);
  assert.match(d.getElementById('protocol').textContent, /one filmed Sonnet Light design, excluded/);
  assert.equal(m.quantities.length, 8);
  assert.equal(m.quantities.filter((q) => q.observation.release_status === 'paper_scope').length, 3);
  assert.ok(d.querySelector('a[href="/datasets/#ds-robobuilder"]'));
  for (const path of ['datasets/index.html', 'simulators/index.html', 'benchmarks/index.html']) {
    assert.ok(new JSDOM(file(path)).window.document.querySelector('a[href="/benchmarks/robobuilder/"]'), path);
  }
});

test('stage references cannot cross benchmarks; an unknown observation stays distinct from observed zero', () => {
  const broken = structuredClone(robo);
  broken.evidence_stages[0].result_ref = atlas.results.find((r) => r.benchmark_id !== robo.benchmark_id).id;
  assert.throws(() => renderBenchmarkProfile(atlas, broken), /missing stage observation/);
  broken.evidence_stages = robo.evidence_stages;
  broken.data_evidence = { ...robo.data_evidence, dataset_id: 'ds-droid' };
  assert.throws(() => renderBenchmarkProfile(atlas, broken), /missing or unrelated data observation/);
  const absent = structuredClone(atlas);
  absent.results.find((r) => r.id === robo.evidence_stages[0].result_ref).value = null;
  const d = new JSDOM(renderBenchmarkProfile(absent, robo).html).window.document;
  assert.match(d.querySelector('#evidence-stages .bp-v').textContent, /Not reported/);
});

test('by-id publication can introduce a reciprocal dataset link without changing prior observations', () => {
  const receipt = JSON.parse(file('ops/benchmarks/robobuilder/2026-12-09-native-readback.json'));
  const prior = structuredClone(atlas);
  prior.benchmarks = prior.benchmarks.filter((b) => b.id !== robo.benchmark_id);
  prior.results = prior.results.filter((r) => r.benchmark_id !== robo.benchmark_id);
  const out = addFromReceipt(prior, receipt, { receiptName: 'fixture.json', builtAt: '2026-12-09T00:00:00Z' });
  assert.deepEqual(out.results.filter((r) => r.benchmark_id !== robo.benchmark_id), prior.results);
  assert.equal(out.benchmarks.find((b) => b.id === robo.benchmark_id).related_datasets[0].id, 'ds-robobuilder');
  const oneWay = structuredClone(receipt);
  oneWay.datasets[0][oneWay.datasets_headers.indexOf('RELATED_BENCHMARK_IDS')] = '';
  assert.throws(() => addFromReceipt(prior, oneWay, { receiptName: 'fixture.json', builtAt: '2026-12-09T00:00:00Z' }), /link|related|Datasets/i);
});

test('the profile spec selects observations and holds no result values', () => {
  assert.equal(specs.length, 3);
  assert.equal(benchmarkProfilePath(aa.slug), PATH);
  const walk = (v, at) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${at}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { assert.ok(!['value', 'n_evals', 'result_id'].includes(k), `${at}.${k}: no result values in the spec`); walk(x, `${at}.${k}`); }
  };
  for (const spec of specs) walk(spec, spec.slug);
  const m = profileModel(atlas, aa);
  assert.deepEqual(m.problems, []);
  assert.deepEqual(m.gaps, []);
  assert.equal(m.tasks.length, 10);
  assert.equal(m.columns.length, 10);
  assert.equal(m.sections.flatMap((s) => s.rows).length, 10, 'every task placed once');
  assert.deepEqual(m.sections.map((s) => s.label), ['Embodied reasoning', 'Pick and place', 'Assembly and tool use', 'Mobility']);
});

test('AA-Robotics-Sim values come from the Atlas, with configuration in the identity', () => {
  const m = profileModel(atlas, aa);
  const sol = m.columns.filter((c) => c.model === 'GPT-6.2 Sol');
  assert.deepEqual(sol.map((c) => c.setting).sort(), ['max reasoning effort', 'xhigh reasoning effort'], 'two GPT-6.2 Sol settings, two columns');
  const top = m.columns[0];
  assert.equal(top.model, 'GPT-6.2 Astra');
  assert.equal(m.headline.score.map.get(top.key).value, 71);
  assert.equal(m.headline.success.map.get(top.key).value, 61);
  assert.equal(m.headline.success.map.get(top.key).n_evals, 100);
  const nav = m.tasks.find((t) => t.label === 'Warehouse navigation');
  const laundry = m.tasks.find((t) => t.label === 'Laundry');
  for (const c of m.columns) {
    assert.equal(nav.success.map.get(c.key).value, 10, `${c.model}: navigation 10/10`);
    assert.equal(laundry.success.map.get(c.key).value, 0, `${c.model}: laundry 0/10 is an observation`);
  }
  assert.equal(m.outcomes.success.map.get(top.key).value, 2);
  assert.equal(m.outcomes.incident.map.get(top.key).value, 3);
  assert.equal(m.outcomes.incident.map.get(top.key).n_evals, 10);
});

test('the generated page: every number is an Atlas observation of the right group and configuration', () => {
  const d = page();
  assert.equal(d.querySelector('link[rel=canonical]').href, `https://whyhumanoid.com${PATH}`);
  assert.equal(d.querySelector('meta[name=robots]'), null, 'indexed');
  assert.equal(d.querySelectorAll('h1').length, 1);
  for (const id of ['protocol', 'matrix', 'outcomes', 'coverage']) assert.ok(d.getElementById(id), id);
  const byId = new Map(atlas.results.map((r) => [r.id, r]));
  const links = [...d.querySelectorAll('a[data-res]')];
  assert.ok(links.length >= 10 * 10 * 2 + 10 * 2 + 10 * 2, 'matrix, index and outcome cells');
  for (const a of links) {
    const r = byId.get(a.getAttribute('data-res'));
    assert.ok(r, `${a.getAttribute('data-res')} is an Atlas observation`);
    assert.equal(r.benchmark_id, 'bm-aa-robotics-sim');
    // Every value links its observation on the static results page that holds it, readable without JavaScript.
    assert.equal(a.getAttribute('href'), `${located[r.id]}#${r.id}`);
    const shown = Number(a.textContent.split('/')[0]);
    assert.equal(shown, r.value, `${r.id}: shown ${a.textContent} is the Atlas value`);
    if (r.unit === 'episodes') assert.ok(a.textContent.endsWith(`/${r.n_evals}`), `${r.id}: denominator`);
  }
  // Matrix: native tables, ten task rows and ten configuration columns in each view, the same column order as the model.
  const m = profileModel(atlas, aa);
  for (const view of ['score', 'success']) {
    const t = d.querySelector(`[data-bp-view="${view}"] table`);
    assert.ok(t.querySelector('caption'));
    assert.equal(t.querySelectorAll('tbody th[scope=row]').length, 10);
    assert.equal(t.querySelectorAll('thead th[scope=col]').length, 12, 'task, ten configurations, source');
    for (const tr of t.querySelectorAll('tbody tr:not(.bp-group)')) {
      const cells = [...tr.querySelectorAll('td.num')];
      assert.equal(cells.length, 10);
      cells.forEach((td, i) => { const a = td.querySelector('a[data-res]'); assert.ok(a, 'every cell observed'); assert.equal(configKey(byId.get(a.getAttribute('data-res'))), m.columns[i].key, 'cell in its configuration column'); });
    }
  }
  // Without JavaScript both views are on the page and the switch is hidden.
  assert.equal(d.querySelector('.bp-switch').hidden, true);
  assert.equal(d.querySelectorAll('[data-bp-view]:not([hidden])').length, 2);
  // Protocol: simulation label, announcement versus undisclosed run dates, the two headline measures apart.
  const text = d.getElementById('protocol').textContent;
  assert.match(text, /Environment\. Simulation \(Isaac Sim\)/);
  assert.match(text, /25 November 2026 \(official announcement\)/);
  assert.ok(text.includes(`Not disclosed: none of the ${atlas.results.filter(r=>r.benchmark_id==='bm-aa-robotics-sim').length} observations carries a run date`));
  assert.match(d.querySelector('.bp-cards').textContent, /71\.0 points \(0-100\)[\s\S]*61\/100/);
  // Outcomes: completed, not completed (derived), incident, each with denominator; outside the index.
  const astra = [...d.querySelectorAll('.bp-outcomes tbody tr')].find((tr) => tr.querySelector('th').textContent.startsWith('GPT-6.2 Astra'));
  assert.deepEqual([...astra.querySelectorAll('td.num')].map((td) => td.textContent.trim()), ['2/10', '8/10', '3/10']);
  assert.match(d.getElementById('outcomes').textContent, /outside the main benchmark index/);
  assert.match(d.getElementById('outcomes').textContent, /subset of not-completed episodes/);
  assert.match(d.querySelector('.bp-outcomes thead').textContent, /Not completed \(derived\)/);
  assert.doesNotMatch(d.body.textContent, /Every number below is a source-reported|It can happen in a completed/);
  assert.equal(d.querySelectorAll('.bp-outcomes tbody td.bp-src a[href^="https://artificialanalysis.ai/"]').length, 10, 'a source for each configuration');
});

test('integration: the Atlas links the profile, the sitemap and the registry list it, nothing else changed in the Atlas', () => {
  const atlasPage = new JSDOM(file('benchmarks/index.html')).window.document;
  const links = [...atlasPage.querySelectorAll('a.bp-link')];
  assert.deepEqual(links.map((a) => a.getAttribute('href')).sort(), [PATH, G1_PATH, '/benchmarks/robobuilder/'].sort());
  assert.equal(atlasPage.querySelector('#bm-aa-robotics-sim .bp-link').getAttribute('href'), PATH);
  assert.equal(atlasPage.querySelector('#bm-robocolosseum .bp-link').getAttribute('href'), G1_PATH);
  assert.equal(atlasPage.querySelector('.bp-featured-link').getAttribute('href'), G1_PATH);
  assert.ok(file('sitemap.xml').includes(`<loc>https://whyhumanoid.com${PATH}</loc>`));
  // The registry holds the profiles, since 1 Dec 2026 the Atlas results pages and, since 7 Dec 2026 (WH-EVAL3), the
  // evaluated-configurations page, nothing else.
  assert.deepEqual(JSON.parse(file('tools/permalinks.json')).benchmarks.sort(), [PATH, G1_PATH, '/benchmarks/robobuilder/', '/benchmarks/configurations/', ...atlasCore.resultsPaths(atlas), ...modelEvidencePaths()].sort());
  // The Atlas keeps its observation views, filters, comparison and deep links; every observation is on a results page.
  assert.ok(atlasPage.querySelectorAll('#obs tbody tr').length > 0);
  for (const id of ['obs-bm', 'cmp-group', 'results', 'compare', 'observations', 'resources']) assert.ok(atlasPage.getElementById(id), id);
  // Each value link of the profile resolves to a built results page that holds its row.
  const targets = new Set([...page().querySelectorAll('a[data-res]')].map((a) => a.getAttribute('href')));
  for (const href of targets) {
    const [path, id] = href.split('#');
    assert.ok(existsSync(new URL(`${path.slice(1)}index.html`, root)), `${path} is built`);
    assert.ok(file(`${path.slice(1)}index.html`).includes(`<tr id="${id}"`), `${href} has its row`);
  }
  for (const a of page().querySelectorAll('a[href^="/benchmarks/results/"]:not([data-res])')) assert.equal(a.getAttribute('href'), '/benchmarks/results/aa-robotics-sim/');
});

test('RoboColosseum resolves all physical G1 cells and cites the featured result', () => {
  const spec = specs.find((s) => s.slug === 'robocolosseum');
  const m = profileModel(atlas, spec);
  assert.deepEqual(m.problems, []);
  assert.deepEqual(m.gaps, []);
  assert.equal(m.tasks.length, 5);
  assert.equal(m.columns.length, 6);
  assert.equal(m.used.size, 60);
  const { success, progress } = m.featured;
  assert.equal(success.model, 'UnifoLM-WLA-1.0');
  assert.equal(success.value, 12);
  assert.equal(success.n_evals, 25);
  assert.equal(progress.value, 72.8);
  const page = new JSDOM(file('benchmarks/robocolosseum/index.html')).window.document;
  assert.match(page.querySelector('#featured-result').textContent, /12\/25/);
  assert.equal(page.querySelector('#featured-result a[data-res]').getAttribute('href'), `${located[success.id]}#${success.id}`);
  assert.ok(page.querySelector('#featured-result a[href="#protocol"]'));
  assert.ok([...page.querySelectorAll('#featured-result a')].some((a) => a.href === success.source_url));
  assert.ok(file('sitemap.xml').includes(`<loc>https://whyhumanoid.com${G1_PATH}</loc>`));
  const wrongTask = structuredClone(spec);
  wrongTask.featured.progress_id = spec.featured.success_id.replace('load-clothes', 'fold-towel').replace(/success$/, 'progress');
  assert.match(profileModel(atlas, wrongTask).problems.join(), /same task and configuration/);
});

// ---------- a second, synthetic benchmark through the same template ----------
const obs = (o) => ({ benchmark_id: 'bm-synthetic', benchmark_version: 'Synthetic v1', track: o.track, metric: o.metric, unit: o.unit, direction: 'higher', uncertainty: null, conditions: 'Synthetic fixture.', task_scope: o.scope ?? `${o.track}; four episodes.`, comparability_group: o.group, result_date: null, source_url: 'https://example.org/synthetic', source_locator: `${o.track} table`, checked_at: '2026-11-30', id: `res-syn-${o.group}-${o.model}-${o.cfg}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-'), model: o.model, model_configuration: o.cfg, value: o.value, n_evals: o.n ?? 4 });
const C = [['Model A', 'low effort; Lab'], ['Model A', 'high effort; Lab'], ['Model B', 'default; Other lab']];
function synthetic() {
  const results = [];
  const add = (group, track, metric, unit, values, extra = {}) => C.forEach(([model, cfg], i) => { if (values[i] !== undefined) results.push(obs({ group, track, metric, unit, model, cfg, value: values[i], ...extra })); });
  add('syn-index', 'Core', 'Index', 'points (0-100)', [50, 75, 25], { n: 8, scope: 'Two tasks, four episodes each.' });
  add('syn-index-success', 'Core', 'Full successes', 'episodes', [2, 5, 0], { n: 8, scope: 'Two tasks, four episodes each.' });
  add('syn-grip-score', 'Grip', 'Mean task score', 'points (0-100)', [40, 80, 0]);
  add('syn-grip-success', 'Grip', 'Full successes', 'episodes', [1, 3, 0]);
  add('syn-walk-score', 'Walk', 'Mean task score', 'points (0-100)', [60, undefined, 50]); // Model A high effort: not reported
  add('syn-walk-success', 'Walk', 'Full successes', 'episodes', [2, undefined, 0]);
  add('syn-bonus-success', 'Bonus', 'Full successes', 'episodes', [1, 0, 2], { scope: 'Bonus run. Outside the index.' });
  add('syn-bonus-incident', 'Bonus', 'Episodes with a collision', 'episodes', [0, 1, undefined]); // Model B: not reported
  const at = structuredClone(atlas);
  at.benchmarks.push({ ...structuredClone(atlas.benchmarks[0]), id: 'bm-synthetic', benchmark_id: 'bm-synthetic', name: 'Synthetic Bench', source_url: 'https://example.org/synthetic', url: 'https://example.org/synthetic', public_date: null, checked_at: '2026-11-30' });
  at.results.push(...results);
  return at;
}
const synSpec = {
  benchmark_id: 'bm-synthetic', slug: 'synthetic-bench', version: 'Synthetic v1', summary: 'A synthetic benchmark for the template test.',
  protocol: { points: [{ label: 'Setup', text: 'Synthetic.', source_locator: 'Fixture' }], headline: { score_group: 'syn-index', success_group: 'syn-index-success' } },
  matrix: { tasks: [{ score_group: 'syn-grip-score', success_group: 'syn-grip-success' }, { score_group: 'syn-walk-score', success_group: 'syn-walk-success' }, { score_group: 'syn-carry-score', success_group: 'syn-carry-success', label: 'Carry' }] },
  outcomes: { success_group: 'syn-bonus-success', incident_group: 'syn-bonus-incident', incident_label: 'Collision', explanation: 'A synthetic bonus run, outside the index.', source_locator: 'Fixture' },
};

test('a second benchmark renders through the same template; absent stays distinct from zero', () => {
  const at = synthetic();
  const m = profileModel(at, synSpec);
  assert.deepEqual(m.problems, []);
  assert.deepEqual(m.gaps.map((g) => g.group), ['syn-carry-score', 'syn-carry-success'], 'a selected group the Atlas lacks is a coverage gap');
  assert.deepEqual(m.columns.map((c) => `${c.model} ${c.setting}`), ['Model A high effort', 'Model A low effort', 'Model B default'], 'ordered by the headline index, configuration in the identity');
  const { html } = renderBenchmarkProfile(at, synSpec);
  const d = new JSDOM(`<main>${html}</main>`).window.document;
  const row = (view, label) => [...d.querySelectorAll(`[data-bp-view="${view}"] tbody tr`)].find((tr) => tr.querySelector('th')?.textContent === label);
  const cells = (tr) => [...tr.querySelectorAll('td.num')].map((td) => td.textContent.replace(/\s+/g, ' ').trim());
  assert.deepEqual(cells(row('score', 'Grip')), ['80n=4', '40n=4', '0n=4'], 'a zero is an observed value');
  assert.deepEqual(cells(row('score', 'Walk')), ['Not reported', '60n=4', '50n=4'], 'an absent observation reads Not reported');
  assert.deepEqual(cells(row('success', 'Walk')), ['Not reported', '2/4', '0/4']);
  assert.deepEqual(cells(row('score', 'Carry')), ['Not reported', 'Not reported', 'Not reported'], 'a task with no observations stays listed');
  const out = [...d.querySelectorAll('.bp-outcomes tbody tr')].map((tr) => cells(tr));
  assert.deepEqual(out, [['0/4', '4/4', '1/4'], ['1/4', '3/4', '0/4'], ['2/4', '2/4', 'Not reported']], 'completed, not completed, incident; missing incident evidence is not zero');
  assert.match(d.getElementById('coverage').textContent, /Selected but not in the Atlas: syn-carry-score, syn-carry-success/);
  assert.doesNotMatch(html, /AA-Robotics-Sim|artificialanalysis/, 'nothing of the pilot leaks into another profile');
});

test('the validator refuses what a reader could not follow', () => {
  const at = synthetic();
  const dup = structuredClone(at);
  dup.results.push({ ...dup.results.find((r) => r.comparability_group === 'syn-grip-score'), id: 'res-syn-dup' });
  assert.match(profileModel(dup, synSpec).problems.join('\n'), /two observations for Model A/);
  assert.match(profileModel(at, { ...synSpec, matrix: { tasks: [{ score_group: 'aa-robotics-sim-v01-piano-score' }] } }).problems.join('\n'), /belongs to another benchmark/);
  assert.match(profileModel(at, { ...synSpec, benchmark_id: 'bm-missing' }).problems.join('\n'), /not in the Atlas/);
  assert.match(profileModel(at, { ...synSpec, slug: 'Bad Slug' }).problems.join('\n'), /invalid slug/);
  assert.throws(() => renderBenchmarkProfile(dup, synSpec), /two observations/);
});


test('native physical environment, score scales, direction and varying sample sizes are preserved', () => {
  const at = synthetic();
  const bm = at.benchmarks.find((b) => b.id === 'bm-synthetic');
  Object.assign(bm, { setting: 'real', environment: 'Real robot', embodiment: 'Physical test arm' });
  for (const r of at.results.filter((r) => r.benchmark_id === 'bm-synthetic')) {
    r.n_evals = r.track === 'Walk' ? 7 : r.track === 'Core' ? 8 : 4;
    if (r.unit !== 'episodes') { r.unit = 'seconds'; r.direction = 'lower'; }
  }
  const d = new JSDOM(renderBenchmarkProfile(at, synSpec).html).window.document;
  assert.match(d.querySelector('.bp-sim').textContent, /Environment\. Real robot · Physical test arm/);
  assert.doesNotMatch(d.body.textContent, /Simulation\.|simulated stack|same 100 episodes|episodes scored 100|0 to 100|held-out evaluation episodes/);
  assert.match(d.querySelector('.bp-cards').textContent, /25 seconds/);
  assert.match(d.querySelector('.bp-cards-cap').textContent, /lowest Index/);
  assert.match(d.querySelector('.bp-index thead').textContent, /Index \(seconds\)/);
  assert.match(d.getElementById('cap-score').textContent, /seconds/);
  assert.match(d.getElementById('matrix').textContent, /n=7/);
  assert.match(d.getElementById('matrix').textContent, /n=4/);
  // An unreported sample size is labelled, never turned into a fixed denominator.
  at.results.find((r) => r.comparability_group === 'syn-index').n_evals = null;
  assert.match(new JSDOM(renderBenchmarkProfile(at, synSpec).html).window.document.querySelector('.bp-index').textContent, /n=not reported/);
});

test('both outcome groups absent render missing evidence, including an outcome-only profile', () => {
  const at = synthetic();
  at.results = at.results.filter((r) => !['syn-bonus-success', 'syn-bonus-incident'].includes(r.comparability_group));
  for (const spec of [synSpec, { ...synSpec, protocol: undefined, matrix: undefined }]) {
    const { html, model } = renderBenchmarkProfile(at, spec);
    const text = new JSDOM(html).window.document.getElementById('outcomes').textContent;
    assert.match(text, /Not reported/);
    assert.match(text, /Missing evidence is not zero/);
    assert.ok(model.gaps.some((g) => g.group === 'syn-bonus-success'));
    assert.ok(model.gaps.some((g) => g.group === 'syn-bonus-incident'));
  }
});
