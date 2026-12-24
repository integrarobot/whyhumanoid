// Actuation supply chain pilot (8 Dec 2026): contract parsing, the public page and its entry links.
// node --no-warnings --test tools/test-actuation.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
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

// Codex review 06: a malformed draft row (unique id, but invalid type, date and text) must fail, not be dropped.
const malformedDraft = () => {
  const b = book();
  const row = [...b[TABS.nodes][1]];
  const set = (f, v) => { row[HEADERS.nodes.indexOf(f)] = v; };
  set('node_id', 'asc_n_invalid_draft'); set('status', 'draft'); set('node_type', 'invalid_type'); set('checked_at', 'invalid-date'); set('function', '<script>');
  b[TABS.nodes].push(row);
  return b;
};

test('draft rows are validated for shape: a malformed draft fails the export', () => {
  assert.throws(() => fromWorkbook(malformedDraft(), AT, { componentIds: ids }), (e) => /asc_n_invalid_draft: unknown node_type/.test(e.message) && /asc_n_invalid_draft: invalid checked_at/.test(e.message) && /asc_n_invalid_draft: invalid function/.test(e.message));
  const dup = book(); const row = [...dup[TABS.nodes][1]]; row[HEADERS.nodes.indexOf('status')] = 'draft'; dup[TABS.nodes].push(row);
  assert.throws(() => fromWorkbook(dup, AT, { componentIds: ids }), /duplicate id/);
  const badSource = book(); const r2 = [...badSource[TABS.nodes][1]];
  r2[0] = 'asc_n_draft_source'; r2[HEADERS.nodes.indexOf('status')] = 'draft'; r2[HEADERS.nodes.indexOf('sources')] = '[{"url":"http://example.com/"}]';
  badSource[TABS.nodes].push(r2);
  assert.throws(() => fromWorkbook(badSource, AT, { componentIds: ids }), /asc_n_draft_source: each source needs exactly/);
  // A well-formed draft may name a product that is not yet published and is left out of the public rows.
  const ok = book(); const r3 = [...ok[TABS.nodes][1]];
  r3[0] = 'asc_n_valid_draft'; r3[HEADERS.nodes.indexOf('status')] = 'draft'; r3[HEADERS.nodes.indexOf('component_ids')] = '["CMP-ZZZ-999"]';
  ok[TABS.nodes].push(r3);
  const s = fromWorkbook(ok, AT, { componentIds: ids });
  assert.equal(s.nodes.some((n) => n.node_id === 'asc_n_valid_draft'), false);
  assert.equal(JSON.stringify(s), JSON.stringify(fromWorkbook(book(), AT, { componentIds: ids })));
});

test('the exporter rejects a malformed draft and keeps the previous snapshot', () => {
  const file = new URL(FILE, root);
  if (!existsSync(file)) return;
  const hash = () => createHash('sha256').update(readFileSync(file)).digest('hex');
  const before = hash();
  const dir = mkdtempSync(join(tmpdir(), 'asc-'));
  try {
    const from = join(dir, 'export.json');
    writeFileSync(from, JSON.stringify(malformedDraft()));
    assert.throws(() => execFileSync(process.execPath, ['--no-warnings', fileURLToPath(new URL('export-actuation-supply-chain.mjs', import.meta.url)), '--from', from, '--exported-at', AT], { stdio: 'pipe' }), (e) => /asc_n_invalid_draft/.test(String(e.stderr)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.equal(hash(), before);
  assert.equal(existsSync(new URL(`${FILE}.tmp`, root)), false);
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
  assert.match(html, /generic family, process and equipment nodes are counted separately from the \d+ product records/);
  assert.doesNotMatch(html, /families are not Components products/);
});

test('the page leads on to the fictional machining example and the diversification report, after both branches', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  const { html } = renderActuationPage(s, { products });
  for (const [href, label] of [['/app/#industrial/example-machining', 'Explore a machining example'], ['/industrial-diversification/#example', 'Assess what your factory could supply']]) assert.equal(html.split(`<a href="${href}">${label}</a>`).length, 2, label);
  const next = html.indexOf('id="asc-next"');
  for (const b of s.branches) assert.ok(html.indexOf(`id="${b.branch_id}"`) < next && html.includes(`<a href="#${b.branch_id}">`), b.branch_id);
  assert.ok(next < html.indexOf('id="asc-method"'));
  assert.match(html.slice(next), /fictional machining plant.*illustrative figures; neither shows orders or that a part is viable/);
  assert.ok(readFileSync(new URL('industrial-diversification/index.html', root), 'utf8').includes('<section id="example"'));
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
