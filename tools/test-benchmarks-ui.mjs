import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { renderAtlas, renderResultsPage, renderResultsIndex, resultPages, sampleResults } from './atlas-view.mjs';
import { checkBenchmarkResults, rowProblems, SUMMARY_MAX_BYTES, SUMMARY_MAX_ROWS } from './check-benchmark-results.mjs';
import { benchmarkGapModel, gapSpec } from './benchmark-gaps-view.mjs';
import { publicCases } from '../server/src/public/cases.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const atlasText = read('data/benchmarks/atlas.json');
const atlas = JSON.parse(atlasText);
const core = createRequire(import.meta.url)('../assets/atlas-core.js');
const DATA_URL = '/data/benchmarks/atlas.json?v=test';
const html = renderAtlas(atlas, { index: 7, total: 10, badge: ' Free', dataUrl: DATA_URL });
const coreScript = read('assets/atlas-core.js');
const script = read('assets/atlas.js');
const rowsFor = (id) => atlas.results.filter((r) => r.benchmark_id === id);
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const settle = async () => { for (let i = 0; i < 8; i += 1) await new Promise((r) => setTimeout(r, 0)); };
// The page with its scripts; fetch serves the public snapshot (or fails) and counts its calls.
// fail: every request fails; failFirst: only the first one; gate: a promise that holds the response until it resolves.
function enhanced(url = 'https://whyhumanoid.com/benchmarks/', width = 1440, { fail = false, failFirst = false, gate = null, markup = html } = {}) {
  const dom = new JSDOM(markup, { runScripts: 'outside-only', url });
  dom.window.matchMedia = (query) => ({ matches: query.includes('min-width:1120px') ? width >= 1120 : false, addListener() {}, removeListener() {} });
  dom.window.HTMLElement.prototype.scrollIntoView = function () { this.dataset.scrolled = 'true'; };
  dom.fetches = [];
  dom.window.fetch = (u) => {
    dom.fetches.push(String(u));
    if (fail || (failFirst && dom.fetches.length === 1)) return Promise.resolve({ ok: false, status: 503 });
    const ok = { ok: true, json: () => Promise.resolve(JSON.parse(atlasText)) };
    return gate ? gate.then(() => ok) : Promise.resolve(ok);
  };
  dom.window.eval(coreScript);
  dom.window.eval(script);
  return dom;
}
const visible = (d) => [...d.querySelectorAll('#obs tbody tr')].filter((r) => !r.hidden);

test('homepage and Atlas figures link to complete results and the exact real-robot observations at the same cutoff', () => {
  const home = new JSDOM(read('index.html'));
  const category = new JSDOM(read('benchmarks/index.html'));
  const index = new JSDOM(read('benchmarks/results/index.html'), { url: 'https://whyhumanoid.com/benchmarks/results/' });
  try {
    const root = core.RESULTS_PATH;
    const cutoff = atlas.snapshot.exported_at.slice(0, 10);
    const physical = new Map(atlas.results.filter((r) => r.environment?.trim().toLowerCase() === 'real robot').map((r) => [r.id, r]));
    const card = home.window.document.querySelector('.benchmark-results-summary');
    const atlasHeader = category.window.document.querySelector('.atlas-head');
    const directory = index.window.document;
    const filtered = directory.getElementById('real-robot-results');
    const path = `${root}#${filtered.id}`;
    const number = (el) => Number(el.textContent.replaceAll(',', ''));
    for (const [href, count] of [[root, atlas.results.length], [path, physical.size]]) {
      assert.equal(number(card.querySelector(`a[href="${href}"] strong`)), count);
      assert.equal(number(atlasHeader.querySelector(`.atlas-counts a[href="${href}"]`)), count);
    }
    for (const node of [card, atlasHeader, directory.querySelector('.results-page'), filtered]) {
      assert.equal(node.querySelector('time').dateTime, cutoff);
    }
    const total = [...directory.querySelectorAll('#by-resource tbody tr td.num:first-of-type')].reduce((sum, cell) => sum + number(cell), 0);
    assert.equal(total, atlas.results.length);
    const canonical = core.locate(atlas);
    const resultLinks = [...filtered.querySelectorAll('.benchmark-result-links li > a')];
    assert.equal(resultLinks.length, physical.size);
    assert.deepEqual(new Set(resultLinks.map((a) => a.hash.slice(1))), new Set(physical.keys()));
    const checkedPages = new Map();
    for (const link of resultLinks) {
      const id = link.hash.slice(1);
      const row = physical.get(id);
      assert.equal(link.getAttribute('href'), `${canonical[id]}#${id}`);
      assert.match(link.parentElement.textContent, /Protocol:.*Environment: Real robot/i);
      if (row.track) assert.ok(link.parentElement.textContent.includes(row.track));
      if (row.source_url) assert.equal(link.parentElement.querySelector('p:last-child a').getAttribute('href'), row.source_url);
      if (!checkedPages.has(canonical[id])) {
        const doc = new JSDOM(read(`${canonical[id].slice(1)}index.html`));
        assert.equal(doc.window.document.querySelector('.results-page time').dateTime, cutoff);
        checkedPages.set(canonical[id], new Set([...doc.window.document.querySelectorAll('tr[data-res]')].map((tr) => tr.id)));
        doc.window.close();
      }
      assert.ok(checkedPages.get(canonical[id]).has(id), `${id} links to its canonical result row`);
    }
  } finally {
    home.window.close();
    category.window.close();
    index.window.close();
  }
});

test('the industrial map has static gaps and links only to documented public evidence', () => {
  const d = new JSDOM(read('benchmarks/index.html')).window.document;
  assert.ok(d.querySelector('.views a[href="#industrial-gaps"]'));
  const map = d.querySelector('#industrial-gaps');
  assert.equal(map.querySelectorAll('[data-gap-row]:not([hidden])').length, 9);
  assert.equal(map.querySelector('form').hidden, true, 'filters are shown only when they can work');
  const links = [...map.querySelectorAll('a[href^="/deployments/"]')].map((a) => a.getAttribute('href'));
  assert.deepEqual([...new Set(links)].sort(), [
    '/deployments/agility-digit-gxo-spanx/', '/deployments/aitu-peacebird-ningbo/',
    '/deployments/figure-bmw-spartanburg-2025/', '/deployments/unitree-g1-idlogistics-griesheim-2026/',
  ]);
  for (const path of links) assert.ok(read(path.slice(1) + 'index.html').includes('rel="canonical"'));
  const laundry = map.querySelector('#gap-laundry-deformation');
  assert.match(laundry.textContent, /Controlled physical test[\s\S]*12\/25/);
  assert.match(laundry.textContent, /Simulation[\s\S]*0\/10/);
  assert.equal(laundry.querySelector('a[href^="/deployments/"]'), null, 'no industrial deployment inferred from laundry benchmarks');
  assert.match(map.querySelector('#gap-sorting-safety').textContent, /Testing or demonstration/);
});

test('industrial filters combine on the same evidence, restore from the URL and clear independently', () => {
  const dom = enhanced('https://whyhumanoid.com/benchmarks/?gap_task=container-handling&gap_robot=unitree-g1&gap_env=operation&set=real#industrial-gaps', 390, { markup: read('benchmarks/index.html') });
  const d = dom.window.document;
  const map = d.querySelector('#industrial-gaps');
  const rows = () => [...map.querySelectorAll('[data-gap-row]:not([hidden])')];
  const select = (name, value) => {
    const field = map.querySelector(`select[name="${name}"]`);
    field.value = value;
    field.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  };
  assert.equal(map.querySelector('form').hidden, false);
  assert.equal(map.querySelector('.gap-empty').hidden, false, 'Digit’s operation cannot make Unitree’s lab result match');
  assert.equal(rows().length, 0);
  select('gap_robot', 'agility-digit');
  assert.equal(rows().length, 2);
  assert.ok(rows().every((row) => row.querySelector('li:not([hidden]) [href="/deployments/agility-digit-gxo-spanx/"]')));
  assert.ok(rows().every((row) => row.querySelector('[data-robot="unitree-g1"]').hidden));
  select('gap_env', 'field');
  select('gap_robot', 'unitree-g1');
  select('gap_task', 'warehouse-sorting');
  assert.equal(rows().length, 2);
  assert.ok(rows().every((row) => row.querySelector('a[href="/deployments/unitree-g1-idlogistics-griesheim-2026/"]')));
  assert.equal(new URL(dom.window.location.href).searchParams.get('gap_task'), 'warehouse-sorting');
  map.querySelector('form').reset();
  assert.equal(rows().length, 9);
  assert.equal(new URL(dom.window.location.href).search, '?set=real');
  assert.deepEqual(dom.fetches, [], 'changing gap filters needs no Atlas payload or private data');
  dom.window.close();
});

test('an industrial evidence reference cannot silently switch robots or cases', () => {
  const cases = publicCases(JSON.parse(read('data/preview/deployments.json')).rows);
  const links = { 'bm-robocolosseum': '/benchmarks/robocolosseum/' };
  const wrongRobot = gapSpec();
  wrongRobot.evidence['g1-sorting'].robot = 'agility-digit';
  assert.throws(() => benchmarkGapModel(atlas, cases, links, wrongRobot), /g1-sorting.*does not match/);
  const missingRecord = gapSpec();
  missingRecord.evidence['figure-bmw'].source = 'https://example.com/unmatched-source';
  assert.throws(() => benchmarkGapModel(atlas, cases, links, missingRecord), /figure-bmw.*does not match/);
});

test('the summary embeds no dataset and no full table, and stays under its size limit', () => {
  assert.ok(Buffer.byteLength(html) < SUMMARY_MAX_BYTES, `${Buffer.byteLength(html)} bytes`);
  assert.doesNotMatch(html, /type="application\/json"|id="atlas-data"/, 'no inline JSON');
  assert.doesNotMatch(html, /<template id="cmp-/, 'no pre-rendered comparisons');
  const d = new JSDOM(html).window.document;
  assert.equal(d.getElementById('atlas').dataset.atlas, DATA_URL, 'the cached public snapshot is named for on-demand loading');
  const rows = d.querySelectorAll('#obs tbody tr');
  assert.equal(rows.length, sampleResults(atlas).length);
  assert.ok(rows.length <= SUMMARY_MAX_ROWS && rows.length < atlas.results.length / 10, `${rows.length} rows up front`);
  // At most three comparability groups per resource, the first observation of each, in source order.
  for (const b of atlas.benchmarks) {
    const shown = [...rows].filter((r) => r.dataset.bm === b.id);
    const groups = core.groupedRows(atlas, b.id);
    assert.equal(shown.length, Math.min(3, groups.length), b.id);
    shown.forEach((tr, i) => assert.equal(tr.id, groups[i].rows[0].id));
  }
  const elements = d.querySelectorAll('body *').length;
  assert.ok(elements < 8000, `${elements} elements in the summary`);
});

test('without JavaScript every resource, its results pages and each selected observation are reachable by links', () => {
  const d = new JSDOM(html).window.document;
  const at = core.locate(atlas);
  for (const b of atlas.benchmarks) {
    if (!atlas.results.some(r => r.benchmark_id === b.id)) {
      assert.equal(d.querySelector(`#${b.id} [data-goto-res]`), null, `${b.name}: no invented results link`);
      assert.ok(d.querySelector(`#${b.id} .res-body`), `${b.name}: its sourced resource description remains readable`);
      continue;
    }
    const path = `/benchmarks/results/${b.id.replace(/^bm-/, '')}/`;
    assert.equal(d.querySelector(`#${b.id} [data-goto-res]`)?.getAttribute('href'), path, `${b.name}: See them opens its results pages`);
    assert.match(d.querySelector(`#${b.id} .res-body`).textContent, /Coverage/);
    assert.ok(d.querySelector(`.res-pages a[href="${path}"]`), `${b.name}: listed among the results pages`);
  }
  for (const tr of d.querySelectorAll('#obs tbody tr')) {
    const r = atlas.results.find((x) => x.id === tr.id);
    assert.equal(tr.querySelector('a.res-link').getAttribute('href'), `${at[r.id]}#${r.id}`, `${r.id}: links its static results page`);
    assert.deepEqual(rowProblems(tr, r, atlas.benchmarks.find((b) => b.id === r.benchmark_id).name, { grouped: false }), []);
  }
  assert.ok(d.querySelector('.views a[href="/benchmarks/results/"]'), 'the views link every observation');
  assert.ok(d.querySelector('.cmp-all a[href="/benchmarks/results/#groups"]'), 'every comparability group is reachable without JavaScript');
  // The default comparison is drawn in the page; it is the same markup the browser builds on demand.
  assert.equal(d.getElementById('cmp-out').innerHTML, core.compareGroup(atlas, atlas.results[0].comparability_group));
});

test('pagination puts every observation on exactly one page, groups whole, pages within their size', () => {
  const pages = resultPages(atlas);
  const ids = pages.flatMap((res) => res.pages.flatMap((p) => p.runs.flatMap((run) => run.rows.map((r) => r.id))));
  assert.equal(ids.length, atlas.results.length);
  assert.deepEqual([...ids].sort(), atlas.results.map((r) => r.id).sort());
  const paths = pages.flatMap((res) => res.pages.map((p) => p.path));
  assert.equal(new Set(paths).size, paths.length);
  assert.deepEqual(core.resultsPaths(atlas), ['/benchmarks/results/', ...paths]);
  for (const res of pages) {
    assert.equal(res.total, rowsFor(res.benchmark_id).length);
    for (const p of res.pages) {
      assert.ok(p.count <= core.PAGE_SIZE && p.count > 0, `${p.path}: ${p.count}`);
      for (const run of p.runs) if (run.size <= core.PAGE_SIZE) assert.equal(run.rows.length, run.size, `${p.path}: ${run.group} is not split`);
    }
  }
  // Every page path is registered append-only and in the sitemap.
  const registry = JSON.parse(read('tools/permalinks.json')).benchmarks;
  const sitemap = read('sitemap.xml');
  for (const path of core.resultsPaths(atlas)) {
    assert.ok(registry.includes(path), `${path} registered`);
    assert.ok(sitemap.includes(`<loc>https://whyhumanoid.com${path}</loc>`), `${path} in the sitemap`);
  }
});

test('the built results pages hold every observation once, field by field identical to the snapshot', () => {
  const r = checkBenchmarkResults();
  assert.deepEqual(r.problems, []);
  assert.equal(r.rows, atlas.counts.observations);
  assert.equal(r.unique, atlas.counts.observations);
  // The check is not blind: a changed value or a lost row fails it.
  const target = atlas.results.find((x) => x.benchmark_id === 'bm-libero');
  const path = core.locate(atlas)[target.id];
  const original = read(`${path.slice(1)}index.html`);
  const page = (p) => { try { return read(`${p.slice(1)}index.html`); } catch { return null; } };
  const swap = (fn) => checkBenchmarkResults({ readPage: (p) => (p === path ? fn(original) : page(p)) }).problems;
  const shown = `<span class="ov">${core.fmtValue(target)}</span>`;
  assert.ok(original.includes(shown));
  assert.ok(swap((h) => h.replace(shown, `<span class="ov">${core.fmtValue({ ...target, value: target.value + 1 })}</span>`)).some((p) => p.includes(target.id)), 'a changed value is caught');
  assert.ok(swap((h) => h.replace(new RegExp(`<tr id="${target.id}"[\\s\\S]*?</tr>`), '')).some((p) => p.includes(`${target.id}: on 0`)), 'a lost row is caught');
});

test('a results page is readable without JavaScript: LIBERO on its fractional scale with conditions and source', () => {
  const res = resultPages(atlas).find((x) => x.benchmark_id === 'bm-libero');
  const fractional = atlas.results.find((r) => r.benchmark_id === 'bm-libero' && r.unit.startsWith('fraction'));
  const p = res.pages.find((q) => q.runs.some((run) => run.rows.includes(fractional)));
  const d = new JSDOM(renderResultsPage(atlas, res, p, {})).window.document;
  const row = d.getElementById(fractional.id);
  assert.ok(row.textContent.includes(`${fractional.value} ${fractional.unit}`), 'its original fractional scale');
  assert.ok(row.querySelector('a[href^="https://arxiv.org/"]'), 'its primary-source link');
  assert.ok(row.textContent.includes(fractional.conditions));
  assert.equal(row.closest('tbody').id, `grp-${fractional.comparability_group}`);
  assert.ok(d.querySelector(`tbody#grp-${fractional.comparability_group} a[href="/benchmarks/?grp=${fractional.comparability_group}#compare"]`), 'its group opens in the Atlas comparison');
  if (res.pages.length > 1) assert.equal(d.querySelectorAll('nav.pager').length, 2, 'numbered pages above and below');
  const idx = new JSDOM(renderResultsIndex(atlas)).window.document;
  assert.equal(idx.querySelectorAll('#groups .rg li').length, atlas.counts.comparability_groups, 'the index lists every comparability group');
});

test('no observation data is fetched until a view needs it, then only once', async () => {
  const dom = enhanced();
  const d = dom.window.document;
  await settle();
  assert.equal(dom.fetches.length, 0, 'no fetch on load');
  d.querySelector('.cap-f[data-cap="whole-body"]').click();
  d.querySelector('.tile[data-bm="bm-libero"]').click();
  await settle();
  assert.equal(dom.fetches.length, 0, 'filters and resource cards need no data');
  const select = d.getElementById('cmp-group');
  select.value = 'aa-robotics-sim-v01-index-score';
  select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  d.querySelector('#panel-paw .dot').click();
  await settle();
  assert.deepEqual(dom.fetches, [DATA_URL], 'one request for the cached public snapshot');
  assert.equal(d.getElementById('res-detail').hidden, false, 'a mark opens its observation');
  dom.window.close();
});

for (const width of [1440, 390]) {
  test(`LIBERO See them opens LIBERO observations rather than Physics-IQ at ${width}px, and the shared URL restores the filter`, async () => {
    const dom = enhanced(undefined, width);
    const d = dom.window.document;
    d.querySelector('.tile[data-bm="bm-libero"]').click();
    const link = d.querySelector('#bm-detail [data-goto-res="bm-libero"]');
    assert.ok(link, 'selected resource offers its actual observations');
    link.click();
    await settle();
    const displayed = visible(d);
    assert.equal(displayed.length, rowsFor('bm-libero').length);
    assert.ok(displayed.every((r) => r.dataset.bm === 'bm-libero'));
    assert.equal(d.querySelector('#obs-bm').value, 'bm-libero');
    assert.equal(new URL(dom.window.location.href).searchParams.get('bm'), 'bm-libero');
    assert.equal(d.querySelector('#observations').dataset.scrolled, 'true');
    assert.match(d.getElementById('obs-note').textContent, new RegExp(`all ${rowsFor('bm-libero').length} observations of LIBERO`));
    const restored = enhanced(dom.window.location.href, width);
    await settle();
    assert.equal(visible(restored.window.document).length, rowsFor('bm-libero').length);
    assert.ok(visible(restored.window.document).every((r) => r.dataset.bm === 'bm-libero'));
    assert.equal(restored.window.document.querySelector('.tile[aria-current="true"]').dataset.bm, 'bm-libero');
    restored.window.close();
    dom.window.close();
  });
}

test('the benchmark select switches to another resource and the first option restores the selection', async () => {
  const dom = enhanced('https://whyhumanoid.com/benchmarks/?bm=bm-libero#observations');
  const d = dom.window.document, select = d.querySelector('#obs-bm');
  await settle();
  select.value = 'bm-humanoidbench';
  select.dispatchEvent(new dom.window.Event('change'));
  await settle();
  assert.equal(visible(d).length, rowsFor('bm-humanoidbench').length);
  assert.ok(visible(d).every((r) => r.dataset.bm === 'bm-humanoidbench'));
  assert.equal(new URL(dom.window.location.href).searchParams.get('bm'), 'bm-humanoidbench');
  // Rows built in the browser are the static rows: same markup, linked to the same results page anchors.
  const r0 = rowsFor('bm-humanoidbench')[0];
  const expected = new JSDOM(`<table><tbody>${core.obsRow(r0, 'HumanoidBench', `${core.locate(atlas)[r0.id]}#${r0.id}`)}</tbody></table>`).window.document.getElementById(r0.id).outerHTML;
  assert.equal(d.getElementById(r0.id).outerHTML, expected);
  select.value = '';
  select.dispatchEvent(new dom.window.Event('change'));
  await settle();
  assert.equal(visible(d).length, sampleResults(atlas).length);
  assert.equal(new URL(dom.window.location.href).searchParams.has('bm'), false);
  dom.window.close();
});

test('deep links: ?res with ?grp, and the former #<result id> table anchors, open the observation', async () => {
  const dom = enhanced('https://whyhumanoid.com/benchmarks/?res=res-physics-verified-1&grp=physics-original-v2v-base#results');
  const d = dom.window.document;
  await settle();
  assert.equal(d.querySelector('#res-detail .d-t')?.textContent, 'Cosmos3-Super · multiframe (v2v)');
  assert.ok(d.getElementById('res-detail').textContent.includes('± 2.2 as published'));
  assert.equal(d.getElementById('cmp-group').value, 'physics-original-v2v-base');
  assert.match(d.getElementById('cmp-out').textContent, /Physics-IQ/);
  const facets = [...d.querySelectorAll('#panel-piq .facet')];
  assert.ok(facets.filter((f) => f.dataset.variant === 'verified').some((f) => !f.hidden) && facets.filter((f) => f.dataset.variant === 'original').every((f) => f.hidden), 'the Verified facet is shown');
  dom.window.close();
  const sampled = new Set(sampleResults(atlas).map((x) => x.id));
  const r = atlas.results.find((x) => x.benchmark_id === 'bm-molmospaces' && !sampled.has(x.id));
  const old = enhanced(`https://whyhumanoid.com/benchmarks/#${r.id}`);
  await settle();
  const od = old.window.document;
  assert.match(od.querySelector('#res-detail .d-t')?.textContent ?? '', new RegExp(reEsc(r.model)));
  assert.ok(od.querySelector(`#res-detail a[href="${core.locate(atlas)[r.id]}#${r.id}"]`), 'the detail links its static results page');
  assert.equal(new URL(old.window.location.href).searchParams.get('res'), r.id);
  old.window.close();
});

test('if the snapshot cannot load, the static page stays and says where every value is', async () => {
  const dom = enhanced(undefined, 1440, { fail: true });
  const d = dom.window.document;
  const before = d.getElementById('cmp-out').innerHTML;
  const select = d.getElementById('cmp-group');
  select.value = 'aa-robotics-sim-v01-index-score';
  select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  await settle();
  assert.equal(d.getElementById('atlas-error').hidden, false);
  assert.ok(d.querySelector('#atlas-error a[href="/benchmarks/results/"]'));
  assert.equal(d.getElementById('cmp-out').innerHTML, before, 'the drawn comparison is kept');
  assert.equal(visible(d).length, sampleResults(atlas).length, 'the selected observations are kept');
  dom.window.close();
});

test('AA-Robotics-Sim v0.1: the two GPT-6.2 Sol configurations are told apart by their configuration field, never merged', async () => {
  const sol = atlas.results.filter((r) => r.benchmark_id === 'bm-aa-robotics-sim' && r.model === 'GPT-6.2 Sol' && r.comparability_group === 'aa-robotics-sim-v01-index-score');
  assert.deepEqual(sol.map((r) => r.model_configuration).sort(), ['max reasoning effort; OpenAI', 'xhigh reasoning effort; OpenAI']);
  const res = resultPages(atlas).find((x) => x.benchmark_id === 'bm-aa-robotics-sim');
  const at = core.locate(atlas);
  for (const r of sol) {
    const p = res.pages.find((q) => q.path === at[r.id]);
    const d = new JSDOM(renderResultsPage(atlas, res, p, {})).window.document;
    const row = d.getElementById(r.id);
    assert.ok(row, `${r.id} is on its static results page`);
    assert.ok(row.querySelector('th').textContent.includes(r.model_configuration), `${r.id}: the configuration is shown with the model`);
    assert.ok(row.textContent.includes(`${r.value} ${r.unit}`), `${r.id}: native value and unit`);
    assert.ok(row.querySelector('a[href^="https://artificialanalysis.ai/articles/aa-robotics-sim"]'), `${r.id}: its source`);
  }
  // In the comparison of that group, each configuration is its own line.
  const group = 'aa-robotics-sim-v01-index-score';
  const linesOf = (root) => [...root.querySelectorAll('.pr[data-model="GPT-6.2 Sol"] .pr-name small')].map((x) => x.textContent).sort();
  const live = enhanced();
  const ld = live.window.document;
  const select = ld.getElementById('cmp-group');
  assert.ok([...select.options].some((o) => o.value === group), 'the group is offered in the Comparison select');
  select.value = group;
  select.dispatchEvent(new live.window.Event('change', { bubbles: true }));
  await settle();
  assert.deepEqual(linesOf(ld.getElementById('cmp-out')), ['max reasoning effort; OpenAI', 'xhigh reasoning effort; OpenAI'], 'both configurations once selected');
  assert.equal(new URL(live.window.location.href).searchParams.get('grp'), group);
  live.window.close();
});

test('a failed load followed by a successful retry clears the error note and shows the data', async () => {
  const dom = enhanced(undefined, 1440, { failFirst: true });
  const d = dom.window.document;
  const select = d.getElementById('cmp-group');
  select.value = 'aa-robotics-sim-v01-index-score';
  select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  await settle();
  assert.equal(d.getElementById('atlas-error').hidden, false, 'the first failure is announced');
  const obs = d.getElementById('obs-bm');
  obs.value = 'bm-libero';
  obs.dispatchEvent(new dom.window.Event('change'));
  await settle();
  assert.equal(dom.fetches.length, 2, 'the next view retries');
  assert.equal(d.getElementById('atlas-error').hidden, true, 'the retry clears the error note');
  assert.equal(visible(d).length, rowsFor('bm-libero').length, 'and shows the data');
  assert.equal(d.querySelector('#obs tbody').hasAttribute('aria-busy'), false);
  dom.window.close();
});

test('going back to the selection while a benchmark is loading leaves the selection shown and not busy', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const dom = enhanced(undefined, 1440, { gate });
  const d = dom.window.document;
  const body = () => d.querySelector('#obs tbody');
  const obs = d.getElementById('obs-bm');
  obs.value = 'bm-molmospaces';
  obs.dispatchEvent(new dom.window.Event('change'));
  await settle();
  assert.equal(body().getAttribute('aria-busy'), 'true', 'busy while the snapshot loads');
  obs.value = '';
  obs.dispatchEvent(new dom.window.Event('change'));
  assert.equal(body().hasAttribute('aria-busy'), false, 'the reset clears the busy state at once');
  release();
  await settle();
  assert.equal(visible(d).length, sampleResults(atlas).length, 'the selection stays after the late response');
  assert.ok(visible(d).every((tr) => sampleResults(atlas).some((r) => r.id === tr.id)));
  assert.equal(body().hasAttribute('aria-busy'), false, 'and is not announced as busy');
  assert.equal(d.getElementById('obs-bm').value, '');
  dom.window.close();
});

// Cloudflare e-mail address obfuscation (Codex production check, 1 Dec 2026): benchmark notation such as "F1@0.75" or a
// locator "policy=…@4.7" was rewritten on the edge into "[email protected]" for readers without JavaScript. Every built
// benchmark page wraps its generated content in the documented email_off markers, and every "@" of that content sits
// inside them, unchanged.
test('benchmark notation with "@" is excluded from edge e-mail obfuscation on every built benchmark page', async () => {
  const { buildPages, EMAIL_OFF, EMAIL_ON } = await import('./build-pages.mjs');
  const { files } = buildPages();
  const pages = [...files.keys()].filter((f) => f.startsWith('benchmarks/') && f.endsWith('index.html'));
  const content = pages.filter((f) => !files.get(f).includes('http-equiv="refresh"'));
  assert.ok(content.length >= 48, `${content.length} benchmark content pages`);
  let notation = 0;
  for (const f of content) {
    const page = files.get(f);
    const body = page.slice(page.indexOf('<body'));
    assert.equal(body.split(EMAIL_OFF).length - 1, 1, `${f}: one opening marker`);
    assert.equal(body.split(EMAIL_ON).length - 1, 1, `${f}: one closing marker`);
    const inside = body.slice(body.indexOf(EMAIL_OFF), body.indexOf(EMAIL_ON));
    const outside = body.slice(0, body.indexOf(EMAIL_OFF)) + body.slice(body.indexOf(EMAIL_ON));
    assert.ok(!/[A-Za-z0-9._%+-]@[A-Za-z0-9-]/.test(outside.replace(/<[^>]*>/g, ' ')), `${f}: no address-like text outside the markers`);
    notation += (inside.match(/[A-Za-z0-9._%+-]@[A-Za-z0-9.-]/g) ?? []).length;
    assert.ok(!/email-protection|__cf_email__|\[email&#160;protected\]|\[email protected\]/.test(page), `${f}: no obfuscation artefacts in the build`);
  }
  assert.ok(notation > 0, 'the notation the edge used to rewrite is present inside the markers');
  // The exact values Codex found rewritten in production stay verbatim in the HTML.
  const wgo = files.get('benchmarks/results/wgo-bench/index.html');
  assert.ok(wgo.includes('F1@0.75'), 'WGO-Bench metric keeps F1@0.75');
  const rc = files.get('benchmarks/results/robocolosseum/index.html');
  const locators = atlas.results.filter((r) => r.benchmark_id === atlas.benchmarks.find((b) => /robocolosseum/i.test(b.name) || /robocolosseum/i.test(b.id))?.id && /@/.test(JSON.stringify(r)));
  for (const r of locators) for (const v of Object.values(r)) if (typeof v === 'string' && v.includes('@')) assert.ok(rc.includes(v.replace(/&/g, '&amp;')) || rc.includes(v), `RoboColosseum keeps ${v}`);
});

test('PAW panel: the six-agent success plot holds only % success rows; pooled verdict counts are a separate labelled block', () => {
  const d = new JSDOM(html).window.document;
  const pawRes = atlas.results.filter((r) => r.benchmark_id === 'bm-paw');
  const success = pawRes.filter((r) => r.unit === '%');
  const counts = pawRes.filter((r) => r.unit !== '%');
  assert.ok(counts.length >= 4, 'the pooled verdict counts are published');
  const plotted = [...d.querySelectorAll('#panel-paw .prs .pr')].map((li) => li.getAttribute('data-model'));
  assert.deepEqual(plotted.sort(), [...new Set(success.map((r) => r.model))].sort(), 'one plot row per leaderboard model, no pooled row');
  assert.equal(plotted.length, 6);
  for (const r of counts) {
    assert.equal(d.querySelectorAll(`#panel-paw .prs [data-res="${r.id}"]`).length, 0, `${r.id} is never a dot or Overall value in the success plot`);
    const btn = d.querySelector(`#panel-paw .paw-verdicts [data-res="${r.id}"]`);
    assert.ok(btn, `${r.id} has its own stable entry in the verdict block`);
    assert.ok(!btn.textContent.includes('%'), `${r.id} is shown as a count, not a percentage`);
  }
  const block = d.querySelector('#panel-paw .paw-verdicts').textContent;
  assert.match(block, /Not success rates and not attributable to any one model/);
  assert.match(block, /3787 episodes with a recorded verdict/);
  // A synthetic pooled % row that is not on a placement track still never creates a seventh model.
  const synthetic = structuredClone(atlas);
  synthetic.results.push({ ...counts[0], id: 'res-paw-synthetic-pooled-pct', unit: '%', value: 50, track: 'Final evaluation / Done declarations' });
  const d2 = new JSDOM(renderAtlas(synthetic, { index: 7, total: 10, badge: ' Free', dataUrl: DATA_URL })).window.document;
  assert.equal(d2.querySelectorAll('#panel-paw .prs .pr').length, 6, 'a row off the placement tracks never becomes a plot row');
  assert.ok(d2.querySelector('#panel-paw .paw-other [data-res="res-paw-synthetic-pooled-pct"]'), 'it stays reachable, outside the chart and outside the count block');
  assert.ok(!d2.querySelector('#panel-paw .paw-verdicts [data-res="res-paw-synthetic-pooled-pct"]'), 'a percentage is never labelled as a count');
});
