// Actuation supply chain pilot (8 Dec 2026): contract parsing, the public page and its entry links.
// node --no-warnings --test tools/test-actuation.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fromWorkbook, actuationProblems, TABS, HEADERS, FILE, PAGE_PATH } from '../server/src/actuation/contract.js';
import { renderActuationPage, entryHref, componentNodes, componentBacklink } from './actuation-view.mjs';
import { publishedComponentIds } from './export-actuation-supply-chain.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
// The reviewed write plan, used in memory only as a realistic workbook; never published.
const book = () => structuredClone(read('ops/actuation-supply-chain/intended-rows.json').tabs);
const ids = publishedComponentIds();
const AT = '2026-12-08T20:00:00.000Z';
const products = read('data/preview/hardware.json').rows;

test('the reviewed rows parse into a valid snapshot with counts computed from the rows', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  assert.deepEqual(actuationProblems(s, { componentIds: ids }), []);
  assert.equal(s.counts.nodes, s.nodes.length);
  assert.equal(s.counts.relations, s.relations.length);
  assert.equal(typeof s.nodes[0].display_order, 'number');
  assert.ok(Array.isArray(s.nodes[0].sources));
});

test('without the tabs nothing is exported; a partial set, wrong headers or values outside the columns fail', () => {
  assert.equal(fromWorkbook({ Components: [['x']] }, AT, { componentIds: ids }), null);
  const partial = book(); delete partial[TABS.metrics];
  assert.throws(() => fromWorkbook(partial, AT, { componentIds: ids }), /all four tabs/);
  const head = book(); head[TABS.nodes][0][4] = 'title';
  assert.throws(() => fromWorkbook(head, AT, { componentIds: ids }), /headers differ/);
  const extra = book(); extra[TABS.relations][1].push('stray');
  assert.throws(() => fromWorkbook(extra, AT, { componentIds: ids }), /outside the contract columns/);
  const json = book(); json[TABS.nodes][1][HEADERS.nodes.indexOf('sources')] = '[{url:';
  assert.throws(() => fromWorkbook(json, AT, { componentIds: ids }), /strict JSON/);
  const unpub = book(); unpub[TABS.nodes][1][HEADERS.nodes.indexOf('component_ids')] = '["CMP-ZZZ-999"]';
  assert.throws(() => fromWorkbook(unpub, AT, { componentIds: ids }), /not a published Components product/);
});

test('draft rows are dropped, and a published relation to a draft node fails closed', () => {
  const b = book();
  const rel = b[TABS.relations];
  const hyp = rel.findIndex((r) => r[HEADERS.relations.indexOf('evidence_status')] === 'hypothesis');
  rel[hyp][HEADERS.relations.indexOf('status')] = 'draft';
  const s = fromWorkbook(b, AT, { componentIds: ids });
  assert.equal(s.relations.length, rel.length - 2);
  const d = book();
  const target = d[TABS.nodes].findIndex((r) => r[0] === 'asc_n_gleason_175gms_nano');
  d[TABS.nodes][target][HEADERS.nodes.indexOf('status')] = 'draft';
  assert.throws(() => fromWorkbook(d, AT, { componentIds: ids }), /both ends must be published/);
});

test('unknown is null, never zero; a supply edge needs documentation', () => {
  const b = book();
  const m = b[TABS.metrics][1];
  m[HEADERS.metrics.indexOf('value')] = '';
  assert.throws(() => fromWorkbook(b, AT, { componentIds: ids }), /never zero/);
  m[HEADERS.metrics.indexOf('qualifier')] = 'not_disclosed';
  assert.equal(fromWorkbook(b, AT, { componentIds: ids }).metrics[0].value, null);
  const c = book();
  const r = c[TABS.relations].find((x) => x[HEADERS.relations.indexOf('evidence_status')] === 'general_dependency');
  r[HEADERS.relations.indexOf('relation_type')] = 'documented_supplier_of';
  assert.throws(() => fromWorkbook(c, AT, { componentIds: ids }), /supplier relationship must be documented/);
});

test('the page is complete without JavaScript: every branch, node, relation, source and limitation is in the HTML', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  const { html, description } = renderActuationPage(s, { products });
  assert.ok(description.length < 320);
  for (const b of s.branches) for (const f of ['name', 'not_universal', 'knowledge_gap', 'qualification_question']) assert.ok(html.includes(b[f].replaceAll("'", '&#39;')), `${b.branch_id} ${f}`);
  for (const b of s.branches) assert.ok(html.includes(`id="${b.branch_id}"`));
  for (const n of s.nodes) {
    assert.equal(html.split(`id="${n.node_id}"`).length - 1, 1, `${n.node_id} anchored once`);
    assert.ok(html.includes(n.limitations.replaceAll("'", '&#39;')), `${n.node_id} limitations`);
    for (const c of n.component_ids) assert.ok(html.includes(`href="/components/${c.toLowerCase()}/"`));
  }
  for (const r of s.relations) {
    assert.equal(html.split(`id="${r.relation_id}"`).length - 1, 1, `${r.relation_id} anchored once`);
    if (r.source_url) assert.ok(html.includes(`href="${r.source_url}"`));
  }
  assert.ok(html.includes('Documented relationship') && html.includes('General technical dependency') && html.includes('Not established'));
  assert.ok(html.includes('data-asc-reset') && html.includes('hidden'), 'reset exists and is hidden without JavaScript');
  assert.doesNotMatch(html, /<script|style="|onclick=|docs\.google|drive\.google/);
  assert.doesNotMatch(html, / — | crucial /i);
  assert.match(html, /not counted among the \d+ products/);
});

test('entry links land on the right branch and fail when a named branch is missing', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  assert.equal(entryHref(s, 'motion'), PAGE_PATH);
  assert.equal(entryHref(s, 'materials'), `${PAGE_PATH}#asc_b_pm_motor`);
  assert.equal(entryHref(s, 'motor'), `${PAGE_PATH}#asc_b_pm_motor`);
  assert.equal(entryHref(s, 'reducer'), `${PAGE_PATH}#asc_b_geared_transmission`);
  assert.equal(entryHref(null, 'motor'), null);
  assert.throws(() => entryHref({ ...s, branches: s.branches.slice(0, 1) }, 'reducer'), /not a published branch/);
  const map = componentNodes(s);
  assert.deepEqual([...map.keys()].sort(), ['CMP-ACT-001', 'CMP-DRV-003', 'CMP-MAT-008', 'CMP-RED-001']);
  assert.match(componentBacklink(map.get('CMP-MAT-008')), /material family/);
  assert.equal(componentBacklink(undefined), '');
});

test('the published snapshot, when present, is valid against the published catalogue and is linked from the generated pages', () => {
  if (!existsSync(new URL(FILE, root))) return;
  const s = read(FILE);
  assert.deepEqual(actuationProblems(s, { componentIds: ids }), []);
  const page = readFileSync(new URL('components/actuation-supply-chain/index.html', root), 'utf8');
  for (const n of s.nodes) assert.ok(page.includes(`id="${n.node_id}"`));
  assert.match(page, /<script src="\/assets\/actuation\.js\?v=/);
  const comp = readFileSync(new URL('components/index.html', root), 'utf8');
  assert.ok(comp.includes(`href="${PAGE_PATH}"`) && comp.includes(`href="${PAGE_PATH}#asc_b_pm_motor"`) && comp.includes(`href="${PAGE_PATH}#asc_b_geared_transmission"`));
  for (const c of componentNodes(s).keys()) assert.match(readFileSync(new URL(`components/${c.toLowerCase()}/index.html`, root), 'utf8'), /asc-backlink/);
  assert.match(readFileSync(new URL('sitemap.xml', root), 'utf8'), /\/components\/actuation-supply-chain\//);
});
