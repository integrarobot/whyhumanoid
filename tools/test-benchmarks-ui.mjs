import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { renderAtlas } from './atlas-view.mjs';

const atlas = JSON.parse(readFileSync(new URL('../data/benchmarks/atlas.json', import.meta.url), 'utf8'));
const html = renderAtlas(atlas, { index: 7, total: 10, badge: ' Free' });
const script = readFileSync(new URL('../assets/atlas.js', import.meta.url), 'utf8');
const rowsFor = (id) => atlas.results.filter((r) => r.benchmark_id === id);
function enhanced(url = 'https://whyhumanoid.com/benchmarks/', width = 1440) {
  const dom = new JSDOM(html, { runScripts: 'outside-only', url });
  dom.window.matchMedia = (query) => ({ matches: query.includes('min-width:1120px') ? width >= 1120 : false, addListener() {}, removeListener() {} });
  dom.window.HTMLElement.prototype.scrollIntoView = function () { this.dataset.scrolled = 'true'; };
  dom.window.eval(script);
  return dom;
}
const visible = (d) => [...d.querySelectorAll('#obs tbody tr')].filter((r) => !r.hidden);

test('without JavaScript every observation, condition and source remains readable, with native units and resource coverage', () => {
  const dom = new JSDOM(html);
  const d = dom.window.document;
  assert.equal(d.querySelectorAll('#obs tbody tr').length, atlas.counts.observations);
  assert.equal(d.querySelectorAll('#obs tbody tr[hidden]').length, 0);
  for (const b of atlas.benchmarks) {
    const link = d.querySelector(`#${b.id} [data-goto-res]`);
    assert.equal(link?.getAttribute('href'), `?bm=${b.id}#observations`, `${b.name}: fallback link targets its observations`);
    assert.match(d.querySelector(`#${b.id} .res-body`).textContent, /Coverage/);
  }
  const fractional = atlas.results.find((r) => r.benchmark_id === 'bm-libero' && r.unit.startsWith('fraction'));
  assert.ok(d.getElementById(fractional.id).textContent.includes(`${fractional.value} ${fractional.unit}`), 'LIBERO is readable on its original fractional scale');
  assert.ok(d.getElementById(fractional.id).querySelector('a[href^="https://arxiv.org/"]'), 'its primary-source link is in the static table');
  assert.ok(d.getElementById(fractional.id).textContent.includes(fractional.conditions));
  dom.window.close();
});

for (const width of [1440, 390]) {
  test(`LIBERO See them opens LIBERO observations rather than Physics-IQ at ${width}px, and the shared URL restores the filter`, () => {
    const dom = enhanced(undefined, width);
    const d = dom.window.document;
    d.querySelector('.tile[data-bm="bm-libero"]').click();
    const link = d.querySelector('#bm-detail [data-goto-res="bm-libero"]');
    assert.ok(link, 'selected resource offers its actual observations');
    link.click();
    const displayed = visible(d);
    assert.equal(displayed.length, rowsFor('bm-libero').length);
    assert.ok(displayed.every((r) => r.dataset.bm === 'bm-libero'));
    assert.equal(d.querySelector('#obs-bm').value, 'bm-libero');
    assert.equal(new URL(dom.window.location.href).searchParams.get('bm'), 'bm-libero');
    assert.equal(d.querySelector('#observations').dataset.scrolled, 'true');
    const restored = enhanced(dom.window.location.href, width);
    assert.equal(visible(restored.window.document).length, rowsFor('bm-libero').length);
    assert.ok(visible(restored.window.document).every((r) => r.dataset.bm === 'bm-libero'));
    assert.equal(restored.window.document.querySelector('.tile[aria-current="true"]').dataset.bm, 'bm-libero');
    restored.window.close();
    dom.window.close();
  });
}

test('the benchmark select switches to another new resource and All restores the complete static table', () => {
  const dom = enhanced('https://whyhumanoid.com/benchmarks/?bm=bm-libero#observations');
  const d = dom.window.document, select = d.querySelector('#obs-bm');
  select.value = 'bm-humanoidbench';
  select.dispatchEvent(new dom.window.Event('change'));
  assert.equal(visible(d).length, rowsFor('bm-humanoidbench').length);
  assert.ok(visible(d).every((r) => r.dataset.bm === 'bm-humanoidbench'));
  assert.equal(new URL(dom.window.location.href).searchParams.get('bm'), 'bm-humanoidbench');
  select.value = '';
  select.dispatchEvent(new dom.window.Event('change'));
  assert.equal(visible(d).length, atlas.counts.observations);
  assert.equal(new URL(dom.window.location.href).searchParams.has('bm'), false);
  dom.window.close();
});

test('AA-Robotics-Sim v0.1: the two GPT-6.2 Sol configurations are told apart by their configuration field, never merged', () => {
  const dom = new JSDOM(html);
  const d = dom.window.document;
  const sol = atlas.results.filter((r) => r.benchmark_id === 'bm-aa-robotics-sim' && r.model === 'GPT-6.2 Sol' && r.comparability_group === 'aa-robotics-sim-v01-index-score');
  assert.deepEqual(sol.map((r) => r.model_configuration).sort(), ['max reasoning effort; OpenAI', 'xhigh reasoning effort; OpenAI']);
  for (const r of sol) {
    const row = d.getElementById(r.id);
    assert.ok(row, `${r.id} is in the static table`);
    assert.ok(row.querySelector('th').textContent.includes(r.model_configuration), `${r.id}: the configuration is shown with the model`);
    assert.ok(row.textContent.includes(`${r.value} ${r.unit}`), `${r.id}: native value and unit`);
    assert.ok(row.querySelector('a[href^="https://artificialanalysis.ai/articles/aa-robotics-sim"]'), `${r.id}: its source`);
  }
  // In the comparison of that group (its <template>, shown by the Comparison select), each configuration is its own line.
  const group = 'aa-robotics-sim-v01-index-score';
  const linesOf = (root) => [...root.querySelectorAll('.pr[data-model="GPT-6.2 Sol"] .pr-name small')].map((x) => x.textContent).sort();
  assert.deepEqual(linesOf(d.getElementById(`cmp-${group}`).content), ['max reasoning effort; OpenAI', 'xhigh reasoning effort; OpenAI'], 'both configurations in the static comparison');
  dom.window.close();
  const live = enhanced();
  const ld = live.window.document;
  const select = ld.getElementById('cmp-group');
  assert.ok([...select.options].some((o) => o.value === group), 'the group is offered in the Comparison select');
  select.value = group;
  select.dispatchEvent(new live.window.Event('change', { bubbles: true }));
  assert.deepEqual(linesOf(ld.getElementById('cmp-out')), ['max reasoning effort; OpenAI', 'xhigh reasoning effort; OpenAI'], 'both configurations once selected');
  live.window.close();
});
