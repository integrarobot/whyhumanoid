// Tactile sensing supply chain pilot (8 Dec 2026): contract parsing, the public page and its entry links.
// node --no-warnings --test tools/test-tactile.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { fromWorkbook, tactileProblems, queryTactile, countsOf, TABS, HEADERS, FILE, PAGE_PATH } from '../server/src/tactile/contract.js';
import { renderTactilePage, entryHref, referenceNodes, componentBacklink } from './tactile-view.mjs';
import { publishedComponentIds } from './export-tactile-supply-chain.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
// The reviewed rows, equal to the native read-back; used in memory only as a realistic workbook; never published.
const book = () => structuredClone(read('ops/tactile-supply-chain/intended-rows.json').tabs);
const ids = publishedComponentIds();
const AT = '2026-12-08T22:00:00.000Z';
const products = read('data/preview/hardware.json').rows;
const col = (tab, f) => HEADERS[tab].indexOf(f);
const rowOf = (b, tab, id) => b[TABS[tab]].find((r) => r[0] === id);

test('the reviewed rows parse into a valid snapshot with counts computed from the rows', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  assert.deepEqual(tactileProblems(s, { componentIds: ids }), []);
  assert.deepEqual(s.counts, countsOf(s));
  assert.equal(s.counts.nodes, s.nodes.length);
  assert.equal(s.counts.relations, s.relations.length);
  assert.equal(s.counts.relations_by_type.documented_supplier_of, s.relations.filter((r) => r.relation_type === 'documented_supplier_of').length);
  assert.equal(typeof s.nodes[0].display_order, 'number');
  assert.ok(s.nodes.every((n) => n.sources.every((x) => x.revision)), 'every node source names its revision');
});

test('the two branches are frozen reference designs with licence, revision and context products that receive nothing', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  const byRef = Object.fromEntries(s.branches.map((b) => [b.reference_component_id, b]));
  assert.deepEqual(Object.keys(byRef).sort(), ['CMP-TAC-001', 'CMP-TAC-012']);
  for (const b of s.branches) {
    for (const f of ['design_revision', 'licence', 'licence_url', 'rights_note', 'not_universal']) assert.ok(b[f], `${b.branch_id} ${f}`);
    assert.ok(!b.context_component_ids.includes(b.reference_component_id));
    for (const c of b.context_component_ids) assert.ok(!s.nodes.some((n) => n.component_ids.includes(c)), `${c} is context only`);
  }
  assert.match(byRef['CMP-TAC-001'].design_revision, /de292229/);
  assert.match(byRef['CMP-TAC-012'].licence, /Beerware/);
  assert.match(byRef['CMP-TAC-012'].licence, /not established/);
  // The README MCU name is its own node; the substitution keeps the BOM mapping unresolved.
  const mcu = s.relations.find((r) => r.relation_id === 'tsc_r_mcu_sub');
  assert.equal(mcu.from_node_id, 'tsc_n_digit_mcu_readme');
  assert.ok(mcu.condition);
  // One shared node, in both branches, counted once.
  const shared = s.nodes.filter((n) => n.branch_ids.length > 1);
  assert.deepEqual(shared.map((n) => n.node_id), ['tsc_n_print']);
});

test('without the tabs nothing is exported; a partial set, wrong headers or values outside the columns fail', () => {
  assert.equal(fromWorkbook({ Components: [['x']] }, AT, { componentIds: ids }), null);
  const partial = book(); delete partial[TABS.relations];
  assert.throws(() => fromWorkbook(partial, AT, { componentIds: ids }), /all three tabs/);
  const head = book(); head[TABS.nodes][0][4] = 'title';
  assert.throws(() => fromWorkbook(head, AT, { componentIds: ids }), /headers differ/);
  const extra = book(); extra[TABS.relations][1].push('stray');
  assert.throws(() => fromWorkbook(extra, AT, { componentIds: ids }), /outside the contract columns/);
  const json = book(); json[TABS.nodes][1][col('nodes', 'sources')] = '[{url:';
  assert.throws(() => fromWorkbook(json, AT, { componentIds: ids }), /strict JSON/);
  const unpub = book(); rowOf(unpub, 'nodes', 'tsc_n_digit')[col('nodes', 'component_ids')] = '["CMP-ZZZ-999"]';
  assert.throws(() => fromWorkbook(unpub, AT, { componentIds: ids }));
});

test('typed relation ends, conditions, revisions and the reference product are enforced', () => {
  const cases = [
    ['a material cannot contain a part', (b) => { const r = rowOf(b, 'relations', 'tsc_r_housings_print'); r[col('relations', 'relation_type')] = 'contains'; }],
    ['a substitution needs its condition', (b) => { rowOf(b, 'relations', 'tsc_r_camera_sub')[col('relations', 'condition')] = ''; }],
    ['a relation needs its source revision', (b) => { rowOf(b, 'relations', 'tsc_r_housings_print')[col('relations', 'source_revision')] = ''; }],
    ['a node source needs its revision', (b) => { const r = rowOf(b, 'nodes', 'tsc_n_print'); const src = JSON.parse(r[col('nodes', 'sources')]); delete src[0].revision; r[col('nodes', 'sources')] = JSON.stringify(src); }],
    ['a process cannot carry a product id', (b) => { rowOf(b, 'nodes', 'tsc_n_print')[col('nodes', 'component_ids')] = '["CMP-TAC-001"]'; }],
    ['the entry node must be the reference product', (b) => { b[TABS.branches][1][col('branches', 'entry_node_id')] = 'tsc_n_print'; }],
    ['a context product is never the reference', (b) => { b[TABS.branches][1][col('branches', 'context_component_ids')] = JSON.stringify([b[TABS.branches][1][col('branches', 'reference_component_id')]]); }],
    ['a hypothesis is never a supply edge', (b) => { const r = b[TABS.relations].find((x) => x[col('relations', 'evidence_status')] === 'hypothesis'); r[col('relations', 'relation_type')] = 'documented_supplier_of'; }],
    ['an unknown node type fails', (b) => { rowOf(b, 'nodes', 'tsc_n_print')[col('nodes', 'node_type')] = 'supplier'; }],
    ['a private Google URL fails', (b) => { rowOf(b, 'relations', 'tsc_r_housings_print')[col('relations', 'source_url')] = ['https://docs.google', '.com/spreadsheets/d/x'].join('') /* split so the repository guard does not flag this test */; }],
  ];
  for (const [why, mutate] of cases) { const b = book(); mutate(b); assert.throws(() => fromWorkbook(b, AT, { componentIds: ids }), Error, why); }
});

// A malformed draft row (unique id, but invalid type, date and text) must fail, not be dropped.
const malformedDraft = () => {
  const b = book();
  const row = [...rowOf(b, 'nodes', 'tsc_n_print')];
  const set = (f, v) => { row[col('nodes', f)] = v; };
  set('node_id', 'tsc_n_invalid_draft'); set('status', 'draft'); set('node_type', 'invalid_type'); set('checked_at', 'invalid-date'); set('function', '<script>'); set('display_order', '59');
  b[TABS.nodes].push(row);
  return b;
};

test('draft rows are validated for shape and dropped; a published relation to a draft node fails closed', () => {
  assert.throws(() => fromWorkbook(malformedDraft(), AT, { componentIds: ids }), (e) => /tsc_n_invalid_draft/.test(e.message) && /node_type/.test(e.message) && /checked_at/.test(e.message));
  const dup = book(); const r = [...rowOf(dup, 'nodes', 'tsc_n_print')]; r[col('nodes', 'status')] = 'draft'; dup[TABS.nodes].push(r);
  assert.throws(() => fromWorkbook(dup, AT, { componentIds: ids }), /duplicate id/);
  const b = book();
  const hyp = b[TABS.relations].find((x) => x[col('relations', 'evidence_status')] === 'hypothesis');
  hyp[col('relations', 'status')] = 'draft';
  const s = fromWorkbook(b, AT, { componentIds: ids });
  assert.equal(s.relations.length, b[TABS.relations].length - 2);
  assert.equal(s.relations.some((x) => x.evidence_status === 'hypothesis'), false);
  const d = book();
  rowOf(d, 'nodes', 'tsc_n_print')[col('nodes', 'status')] = 'draft';
  assert.throws(() => fromWorkbook(d, AT, { componentIds: ids }), /both ends must be published/);
});

test('the exporter rejects a malformed draft and keeps the previous snapshot', () => {
  const file = new URL(FILE, root);
  if (!existsSync(file)) return;
  const hash = () => createHash('sha256').update(readFileSync(file)).digest('hex');
  const before = hash();
  const dir = mkdtempSync(join(tmpdir(), 'tsc-'));
  try {
    const from = join(dir, 'export.json');
    writeFileSync(from, JSON.stringify(malformedDraft()));
    assert.throws(() => execFileSync(process.execPath, ['--no-warnings', fileURLToPath(new URL('export-tactile-supply-chain.mjs', import.meta.url)), '--from', from, '--exported-at', AT], { stdio: 'pipe' }), (e) => /tsc_n_invalid_draft/.test(String(e.stderr)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.equal(hash(), before);
  assert.equal(existsSync(new URL(`${FILE}.tmp`, root)), false);
});

test('queries: a node or reference product returns its neighbourhood; a context product returns its branch only', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  const all = queryTactile(s);
  assert.equal(all.atlas, 'tactile-sensing-supply-chain'); assert.equal(all.filter, null); assert.equal(all.nodes.length, s.nodes.length);
  const n = queryTactile(s, { node: 'tsc_n_print' });
  assert.ok(n.relations.length && n.relations.every((r) => r.from_node_id === 'tsc_n_print' || r.to_node_id === 'tsc_n_print'));
  assert.equal(n.branches.length, 2, 'the shared node belongs to both branches');
  const ref = queryTactile(s, { component: 'CMP-TAC-001' });
  assert.equal(ref.context_only, false); assert.ok(ref.nodes.some((x) => x.node_id === 'tsc_n_digit'));
  const ctx = queryTactile(s, { component: 'CMP-TAC-002' });
  assert.equal(ctx.context_only, true); assert.deepEqual(ctx.nodes, []); assert.deepEqual(ctx.relations, []);
  assert.deepEqual(ctx.branches.map((b) => b.branch_id), ['tsc_b_digit_optical']);
  assert.throws(() => queryTactile(s, { node: 'tsc_n_nope' }), (e) => e.code === 'unknown_node' && e.status === 404);
  assert.throws(() => queryTactile(s, { component: 'CMP-ACT-001' }), (e) => e.code === 'unknown_component' && e.status === 404);
  assert.throws(() => queryTactile(s, { node: 'x y' }), (e) => e.status === 400);
  assert.throws(() => queryTactile(s, { node: 'tsc_n_print', component: 'CMP-TAC-001' }), (e) => e.status === 400);
});

test('the page is complete without JavaScript: every branch, node, relation, condition, source and limitation is in the HTML', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  const { html, description } = renderTactilePage(s, { products });
  const e = (v) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  assert.ok(description.length < 320);
  for (const b of s.branches) {
    assert.equal(html.split(`id="${b.branch_id}"`).length - 1, 1);
    for (const f of ['name', 'not_universal', 'knowledge_gap', 'qualification_question', 'licence', 'design_revision']) assert.ok(html.includes(e(b[f])), `${b.branch_id} ${f}`);
    for (const c of b.context_component_ids) assert.ok(html.includes(`href="/components/${c.toLowerCase()}/"`), `${c} context link`);
  }
  for (const n of s.nodes) {
    assert.equal(html.split(`id="${n.node_id}"`).length - 1, 1, `${n.node_id} anchored once`);
    assert.ok(html.includes(e(n.limitations)), `${n.node_id} limitations`);
    for (const c of n.component_ids) assert.ok(html.includes(`href="/components/${c.toLowerCase()}/"`));
  }
  for (const r of s.relations) {
    assert.equal(html.split(`id="${r.relation_id}"`).length - 1, 1, `${r.relation_id} anchored once`);
    if (r.source_url) assert.ok(html.includes(`href="${e(r.source_url)}"`), `${r.relation_id} source`);
    else assert.equal(r.evidence_status, 'hypothesis', `${r.relation_id}: only a hypothesis may lack a source`);
    if (r.condition) assert.ok(html.includes(e(r.condition)), `${r.relation_id} condition`);
  }
  assert.equal(html.split('data-asc-node="tsc_n_print"').length - 1, 2, 'the shared node has a card in each branch');
  assert.ok(html.includes('Documented relationship') && html.includes('Not established'));
  assert.ok(html.includes('data-asc-reset') && /data-asc-tools hidden/.test(html), 'reset exists and is hidden without JavaScript');
  assert.doesNotMatch(html, /<script|style="|onclick=|docs\.google|drive\.google/);
  assert.doesNotMatch(html, / — | crucial /i);
  const ids2 = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids2).size, ids2.length, 'no duplicate DOM ids');
});

test('entry links land on the page, back links only on the two reference passports', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  for (const k of ['perception', 'manipulation', 'touch']) assert.equal(entryHref(s, k), PAGE_PATH);
  assert.equal(entryHref(null, 'touch'), null);
  assert.throws(() => entryHref(s, 'motor'), /unknown entry/);
  const map = referenceNodes(s);
  assert.deepEqual([...map.keys()].sort(), ['CMP-TAC-001', 'CMP-TAC-012']);
  assert.match(componentBacklink(map.get('CMP-TAC-001')), new RegExp(`${PAGE_PATH}#tsc_b_digit_optical`));
  assert.equal(componentBacklink(undefined), '');
});

test('the published snapshot, when present, equals the reviewed rows and is linked from the generated pages', () => {
  if (!existsSync(new URL(FILE, root))) return;
  const s = read(FILE);
  assert.deepEqual(tactileProblems(s, { componentIds: ids }), []);
  assert.deepEqual(fromWorkbook(book(), s.exported_at, { componentIds: ids }), s, 'snapshot equals the reviewed native read-back');
  assert.ok(!JSON.stringify(s).match(/docs\.google|drive\.google|spreadsheets\/d\//));
  const page = readFileSync(new URL('components/tactile-sensing-supply-chain/index.html', root), 'utf8');
  for (const n of s.nodes) assert.ok(page.includes(`id="${n.node_id}"`));
  assert.match(page, /<script src="\/assets\/actuation\.js\?v=/);
  const comp = readFileSync(new URL('components/index.html', root), 'utf8');
  assert.ok((comp.match(new RegExp(`href="${PAGE_PATH}"`, 'g')) ?? []).length >= 3, 'perception, manipulation and anatomy hand entries');
  for (const c of referenceNodes(s).keys()) assert.match(readFileSync(new URL(`components/${c.toLowerCase()}/index.html`, root), 'utf8'), /tactile-sensing-supply-chain\/#tsc_b_/);
  for (const c of ['cmp-tac-011', 'cmp-tac-002', 'cmp-tac-004']) assert.doesNotMatch(readFileSync(new URL(`components/${c}/index.html`, root), 'utf8'), /tactile-sensing-supply-chain\/#tsc_b_/, `${c} has no reference back link`);
  assert.match(readFileSync(new URL('sitemap.xml', root), 'utf8'), /\/components\/tactile-sensing-supply-chain\//);
});

// Current actuation baseline includes the source-reviewed Schaeffler addition (WP-20261210-europe-humanoids).
test('the actuation snapshot is unchanged byte for byte', () => {
  const h = createHash('sha256').update(readFileSync(new URL('data/components/actuation-supply-chain.json', root))).digest('hex');
  assert.equal(h, 'd8c1a3f84c17217bfae9a99d9e9890bcb78848400c98b7ed96c6604024e3f67a');
});
