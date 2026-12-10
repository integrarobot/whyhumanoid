// Battery supply chain pilot (9 Dec 2026): contract parsing, the scope and identity boundaries, the public page and its
// entry and back links. node --no-warnings --test tools/test-battery.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { fromWorkbook, batteryProblems, queryBattery, countsOf, TABS, HEADERS, FILE, PAGE_PATH } from '../server/src/battery/contract.js';
import { renderBatteryPage, entryHref, backlinkTargets, componentBacklink } from './battery-view.mjs';
import { publishedComponentIds } from './export-battery-supply-chain.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
// The write plan, equal to Codex's native read-back; used in memory only as a realistic workbook; never published.
const plan = () => read('ops/battery-supply-chain/intended-rows.json');
const book = () => structuredClone(plan().tabs);
const ids = publishedComponentIds();
const AT = '2026-12-09T05:49:13.000Z';
const products = read('data/preview/hardware.json').rows;
const col = (tab, f) => HEADERS[tab].indexOf(f);
const rowOf = (b, tab, id) => b[TABS[tab]].find((r) => r[0] === id);
const ARCH = 'bsc_b_pack_architecture';
const TIDA = 'bsc_b_tida_010208';
const sha = (p) => createHash('sha256').update(readFileSync(new URL(p, root))).digest('hex');

test('the rows parse into a valid snapshot with counts computed from the rows', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  assert.deepEqual(batteryProblems(s, { componentIds: ids }), []);
  assert.deepEqual(s.counts, countsOf(s));
  assert.equal(s.counts.nodes, s.nodes.length);
  assert.equal(s.counts.relations, s.relations.length);
  assert.equal(typeof s.nodes[0].display_order, 'number');
  assert.ok(s.nodes.every((n) => n.sources.every((x) => x.revision)), 'every node source names its revision');
  assert.ok(!/\b\d+(\.\d+)?\s?(mAh|Ah|Wh|V|A|°C)\b/.test(JSON.stringify(s)), 'no electrical or thermal values');
});

test('two scopes, each with its own design root; the catalogue IC is a constituent, never the root, and never a container', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  const b = Object.fromEntries(s.branches.map((x) => [x.branch_id, x]));
  assert.equal(b[ARCH].scope_type, 'illustrative_architecture');
  assert.equal(b[TIDA].scope_type, 'reference_design');
  for (const x of s.branches) {
    const entry = s.nodes.find((n) => n.node_id === x.entry_node_id);
    assert.equal(entry.node_type, 'design_root'); assert.equal(entry.branch_id, x.branch_id); assert.deepEqual(entry.component_ids, []);
    for (const f of ['reference_identity', 'design_revision', 'rights_note', 'not_universal', 'knowledge_gap']) assert.ok(x[f], `${x.branch_id} ${f}`);
  }
  assert.deepEqual(b[ARCH].anchor_component_ids, []);
  assert.deepEqual(b[TIDA].anchor_component_ids, ['CMP-PWR-002']);
  assert.match(b[TIDA].design_revision, /TIDM789 rev E1/); assert.match(b[TIDA].design_revision, /TIDM788 rev E1/);
  assert.match(b[TIDA].rights_note, /not an open-hardware licence/);
  // CMP-PWR-001/003/007/008/016 are context only: no node names them, in any branch.
  for (const c of ['CMP-PWR-001', 'CMP-PWR-003', 'CMP-PWR-007', 'CMP-PWR-008', 'CMP-PWR-016']) {
    assert.ok(b[ARCH].context_component_ids.includes(c), `${c} context`);
    assert.ok(!s.nodes.some((n) => n.component_ids.includes(c)), `${c} receives no node`);
  }
  // The illustrative branch names no product and lists no BOM designators.
  for (const n of s.nodes.filter((x) => x.branch_id === ARCH)) { assert.deepEqual(n.component_ids, []); assert.equal(n.designators, ''); }
  // The IC is contained by its board and contains nothing.
  const ic = s.nodes.find((n) => n.component_ids.includes('CMP-PWR-002'));
  assert.equal(ic.node_type, 'component_reference'); assert.equal(ic.branch_id, TIDA);
  assert.ok(s.relations.some((r) => r.relation_type === 'contains' && r.from_node_id === 'bsc_n_tida_board' && r.to_node_id === ic.node_id && r.evidence_status === 'documented_relationship'));
  assert.ok(!s.relations.some((r) => r.relation_type === 'contains' && r.from_node_id === ic.node_id));
  // No relation crosses scopes.
  const branchOf = new Map(s.nodes.map((n) => [n.node_id, n.branch_id]));
  assert.ok(s.relations.every((r) => branchOf.get(r.from_node_id) === branchOf.get(r.to_node_id)));
  // CAN is a documented absence; the secondary protection is external.
  assert.ok(s.relations.some((r) => r.relation_type === 'does_not_provide' && r.to_node_id === 'bsc_n_tida_can' && r.evidence_status === 'documented_relationship'));
  assert.ok(s.relations.some((r) => r.relation_type === 'used_with_externally' && r.to_node_id === 'bsc_n_tida_secondary'));
  assert.equal(s.relations.filter((r) => /supplier/.test(r.relation_type)).length, 0, 'no supplier relationship');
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
  const unpub = book(); rowOf(unpub, 'nodes', 'bsc_n_tida_bq76952')[col('nodes', 'component_ids')] = '["CMP-ZZZ-999"]';
  assert.throws(() => fromWorkbook(unpub, AT, { componentIds: ids }));
});

test('scope, identity and typed-end boundaries are enforced', () => {
  const B = (b, id) => b[TABS.branches].find((r) => r[0] === id);
  const cases = [
    ['the entry node is never a catalogue product', (b) => { B(b, TIDA)[col('branches', 'entry_node_id')] = 'bsc_n_tida_bq76952'; }, /design_root/],
    ['a catalogue product never contains a part', (b) => { const r = rowOf(b, 'relations', 'bsc_r_tida_has_mcu'); r[col('relations', 'from_node_id')] = 'bsc_n_tida_bq76952'; }, /cannot join/],
    ['an illustrative architecture has no anchors', (b) => { B(b, ARCH)[col('branches', 'anchor_component_ids')] = '["CMP-PWR-001"]'; }, /illustrative architecture has no identified/],
    ['a generic node never names a product', (b) => { const r = rowOf(b, 'nodes', 'bsc_n_arch_cells'); r[col('nodes', 'node_type')] = 'component_reference'; r[col('nodes', 'component_ids')] = '["CMP-PWR-001"]'; }, /only to a reference design/],
    ['a generic node lists no BOM designators', (b) => { rowOf(b, 'nodes', 'bsc_n_arch_cells')[col('nodes', 'designators')] = 'C1'; }, /BOM designators/],
    ['a product node must be an anchor of its branch', (b) => { rowOf(b, 'nodes', 'bsc_n_tida_bq76952')[col('nodes', 'component_ids')] = '["CMP-PWR-016"]'; }, /anchor_component_ids/],
    ['a product is not both anchor and context', (b) => { B(b, TIDA)[col('branches', 'context_component_ids')] = '["CMP-PWR-002"]'; }, /never both/],
    ['an anchor needs its documented contains', (b) => { rowOf(b, 'relations', 'bsc_r_tida_has_bq76952')[col('relations', 'evidence_status')] = 'general_dependency'; }, /documented contains/],
    ['a relation never crosses scopes', (b) => { rowOf(b, 'relations', 'bsc_r_arch_pack_groups')[col('relations', 'to_node_id')] = 'bsc_n_tida_highside'; }, /same branch/],
    ['a documented absence is documented', (b) => { rowOf(b, 'relations', 'bsc_r_tida_no_can')[col('relations', 'evidence_status')] = 'general_dependency'; }, /documented absence/],
    ['two design roots in one branch fail', (b) => { rowOf(b, 'nodes', 'bsc_n_tida_mcu')[col('nodes', 'node_type')] = 'design_root'; }, /exactly one design_root/],
    ['a node source needs its revision', (b) => { const r = rowOf(b, 'nodes', 'bsc_n_tida_board'); const src = JSON.parse(r[col('nodes', 'sources')]); delete src[0].revision; r[col('nodes', 'sources')] = JSON.stringify(src); }, /source/],
    ['a relation needs its source revision', (b) => { rowOf(b, 'relations', 'bsc_r_tida_has_mcu')[col('relations', 'source_revision')] = ''; }, /source/],
    ['an unknown scope fails', (b) => { B(b, ARCH)[col('branches', 'scope_type')] = 'commercial_pack'; }, /scope_type/],
    ['an unknown node type fails', (b) => { rowOf(b, 'nodes', 'bsc_n_arch_cells')[col('nodes', 'node_type')] = 'supplier'; }, /node_type/],
    ['a private Google URL fails', (b) => { rowOf(b, 'relations', 'bsc_r_tida_has_mcu')[col('relations', 'source_url')] = ['https://docs.google', '.com/spreadsheets/d/x'].join('') /* split so the repository guard does not flag this test */; }, /source/],
  ];
  for (const [why, mutate, msg] of cases) { const b = book(); mutate(b); assert.throws(() => fromWorkbook(b, AT, { componentIds: ids }), msg, why); }
});

// A malformed draft row (unique id, but invalid type, date and text) must fail, not be dropped.
const malformedDraft = () => {
  const b = book();
  const row = [...rowOf(b, 'nodes', 'bsc_n_arch_cells')];
  const set = (f, v) => { row[col('nodes', f)] = v; };
  set('node_id', 'bsc_n_invalid_draft'); set('status', 'draft'); set('node_type', 'invalid_type'); set('checked_at', 'invalid-date'); set('function', '<script>'); set('display_order', '59');
  b[TABS.nodes].push(row);
  return b;
};

test('draft rows are validated for shape and dropped; a published relation to a draft node fails closed', () => {
  assert.throws(() => fromWorkbook(malformedDraft(), AT, { componentIds: ids }), (e) => /bsc_n_invalid_draft/.test(e.message) && /node_type/.test(e.message) && /checked_at/.test(e.message));
  const dup = book(); const r = [...rowOf(dup, 'nodes', 'bsc_n_arch_cells')]; r[col('nodes', 'status')] = 'draft'; dup[TABS.nodes].push(r);
  assert.throws(() => fromWorkbook(dup, AT, { componentIds: ids }), /duplicate id/);
  const d = book();
  rowOf(d, 'nodes', 'bsc_n_arch_cells')[col('nodes', 'status')] = 'draft';
  assert.throws(() => fromWorkbook(d, AT, { componentIds: ids }), /both ends must be published/);
});

test('the exporter rejects a malformed draft and keeps the previous snapshot', () => {
  const file = new URL(FILE, root);
  if (!existsSync(file)) return;
  const before = sha(FILE);
  const dir = mkdtempSync(join(tmpdir(), 'bsc-'));
  try {
    const from = join(dir, 'export.json');
    writeFileSync(from, JSON.stringify(malformedDraft()));
    assert.throws(() => execFileSync(process.execPath, ['--no-warnings', fileURLToPath(new URL('export-battery-supply-chain.mjs', import.meta.url)), '--from', from, '--exported-at', AT], { stdio: 'pipe' }), (e) => /bsc_n_invalid_draft/.test(String(e.stderr)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.equal(sha(FILE), before);
  assert.equal(existsSync(new URL(`${FILE}.tmp`, root)), false);
});

test('queries keep every returned node inside its exact branch; an anchor gets its board role, a context product its branch only', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  const inScope = (a) => {
    for (const n of a.nodes) assert.ok(a.branches.some((b) => b.branch_id === n.branch_id), `${n.node_id} returned with its branch ${n.branch_id}`);
    for (const b of a.branches) assert.ok(b.rights_note && b.scope_type && b.reference_identity, `${b.branch_id} carries its scope and rights`);
  };
  const all = queryBattery(s);
  assert.equal(all.atlas, 'battery-supply-chain'); assert.equal(all.filter, null); assert.equal(all.nodes.length, s.nodes.length); inScope(all);
  assert.ok(all.scope_types.reference_design && all.evidence_statuses.hypothesis);
  // Every node, from both scopes: its own branch, only.
  for (const n of s.nodes) {
    const a = queryBattery(s, { node: n.node_id });
    inScope(a);
    assert.deepEqual(a.branches.map((b) => b.branch_id), [n.branch_id], `${n.node_id} stays in one scope`);
    assert.ok(a.relations.every((r) => r.from_node_id === n.node_id || r.to_node_id === n.node_id));
  }
  // The identified IC: its node and board-level relations, never the rest of the BOM as its parts.
  const ic = queryBattery(s, { component: 'CMP-PWR-002' });
  inScope(ic);
  assert.equal(ic.component_role, 'identified_constituent'); assert.equal(ic.context_only, false);
  assert.deepEqual(ic.branches.map((b) => b.branch_id), [TIDA]);
  assert.ok(ic.relations.length && ic.relations.every((r) => r.from_node_id === 'bsc_n_tida_bq76952' || r.to_node_id === 'bsc_n_tida_bq76952'));
  assert.ok(!ic.relations.some((r) => r.relation_type === 'contains' && r.from_node_id === 'bsc_n_tida_bq76952'), 'the IC contains nothing');
  for (const absent of ['bsc_n_tida_fuse', 'bsc_n_tida_can_xcvr', 'bsc_n_tida_secondary', 'bsc_n_tida_bench']) assert.ok(!ic.nodes.some((n) => n.node_id === absent), `${absent} is not returned as part of the IC`);
  // A generic architecture node.
  const g = queryBattery(s, { node: 'bsc_n_arch_groups' });
  inScope(g); assert.deepEqual(g.branches.map((b) => b.branch_id), [ARCH]);
  // Context products: their branch only, no nodes or relations.
  for (const c of ['CMP-PWR-001', 'CMP-PWR-003', 'CMP-PWR-007', 'CMP-PWR-008', 'CMP-PWR-016']) {
    const x = queryBattery(s, { component: c });
    assert.equal(x.component_role, 'context_only'); assert.equal(x.context_only, true);
    assert.deepEqual(x.nodes, []); assert.deepEqual(x.relations, []); assert.deepEqual(x.branches.map((b) => b.branch_id), [ARCH]);
  }
  assert.throws(() => queryBattery(s, { node: 'bsc_n_nope' }), (e) => e.code === 'unknown_node' && e.status === 404);
  assert.throws(() => queryBattery(s, { component: 'CMP-ACT-001' }), (e) => e.code === 'unknown_component' && e.status === 404);
  assert.throws(() => queryBattery(s, { node: 'tsc_n_print' }), (e) => e.status === 400);
  assert.throws(() => queryBattery(s, { node: 'x y' }), (e) => e.status === 400);
  assert.throws(() => queryBattery(s, { node: 'bsc_n_tida_board', component: 'CMP-PWR-002' }), (e) => e.status === 400);
});

test('the page is complete without JavaScript: every branch, node, relation, source and limitation is in the HTML', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  const { html, description } = renderBatteryPage(s, { products });
  const e = (v) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  assert.ok(description.length < 320);
  for (const b of s.branches) {
    assert.equal(html.split(`id="${b.branch_id}"`).length - 1, 1);
    for (const f of ['name', 'reference_identity', 'not_universal', 'knowledge_gap', 'qualification_question', 'rights_note', 'design_revision']) assert.ok(html.includes(e(b[f])), `${b.branch_id} ${f}`);
    for (const c of [...b.anchor_component_ids, ...b.context_component_ids]) assert.ok(html.includes(`href="/components/${c.toLowerCase()}/"`), `${c} link`);
  }
  for (const n of s.nodes) {
    assert.equal(html.split(`id="${n.node_id}"`).length - 1, 1, `${n.node_id} anchored once`);
    assert.equal(html.split(`data-asc-node="${n.node_id}"`).length - 1, 1, `${n.node_id} has one card`);
    assert.ok(html.includes(e(n.limitations)), `${n.node_id} limitations`);
    if (n.designators) assert.ok(html.includes(e(n.designators)), `${n.node_id} designators`);
  }
  for (const r of s.relations) {
    assert.equal(html.split(`id="${r.relation_id}"`).length - 1, 1, `${r.relation_id} anchored once`);
    if (r.source_url) assert.ok(html.includes(`href="${e(r.source_url)}"`), `${r.relation_id} source`);
    else assert.equal(r.evidence_status, 'hypothesis');
  }
  assert.ok(html.includes('Illustrative architecture') && html.includes('Documented reference design'));
  assert.ok(html.includes('data-asc-reset') && /data-asc-tools hidden/.test(html), 'reset exists and is hidden without JavaScript');
  assert.doesNotMatch(html, /<script|style="|onclick=|docs\.google|drive\.google/);
  assert.doesNotMatch(html, / — | crucial /i);
  const ids2 = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids2).size, ids2.length, 'no duplicate DOM ids');
});

test('entry links land on the page; back links explain an identified constituent apart from context', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  for (const k of ['energy', 'anatomy']) assert.equal(entryHref(s, k), PAGE_PATH);
  assert.equal(entryHref(null, 'energy'), null);
  assert.throws(() => entryHref(s, 'motor'), /unknown entry/);
  const map = backlinkTargets(s);
  assert.deepEqual([...map.keys()].sort(), ['CMP-PWR-001', 'CMP-PWR-002', 'CMP-PWR-003', 'CMP-PWR-007', 'CMP-PWR-008', 'CMP-PWR-016']);
  assert.match(componentBacklink(map.get('CMP-PWR-002')), new RegExp(`${PAGE_PATH}#bsc_n_tida_bq76952`));
  assert.match(componentBacklink(map.get('CMP-PWR-002')), /identified constituent/);
  assert.match(componentBacklink(map.get('CMP-PWR-001')), new RegExp(`${PAGE_PATH}#${ARCH}`));
  assert.match(componentBacklink(map.get('CMP-PWR-001')), /context only/);
  assert.equal(componentBacklink(undefined), '');
});

test('the published snapshot, when present, equals the rows and is linked from the generated pages', () => {
  if (!existsSync(new URL(FILE, root))) return;
  const s = read(FILE);
  assert.deepEqual(batteryProblems(s, { componentIds: ids }), []);
  assert.deepEqual(fromWorkbook(book(), s.exported_at, { componentIds: ids }), s, 'snapshot equals the rows');
  assert.ok(!JSON.stringify(s).match(/docs\.google|drive\.google|spreadsheets\/d\//));
  const page = readFileSync(new URL('components/battery-supply-chain/index.html', root), 'utf8');
  for (const n of s.nodes) assert.ok(page.includes(`id="${n.node_id}"`));
  assert.match(page, /<script src="\/assets\/actuation\.js\?v=/);
  const comp = readFileSync(new URL('components/index.html', root), 'utf8');
  assert.ok((comp.match(new RegExp(`href="${PAGE_PATH}"`, 'g')) ?? []).length >= 2, 'energy block and anatomy energy entries');
  for (const [c, list] of backlinkTargets(s)) {
    const p = readFileSync(new URL(`components/${c.toLowerCase()}/index.html`, root), 'utf8');
    for (const x of list) assert.ok(p.includes(`${PAGE_PATH}#${x.target}`), `${c} back link`);
  }
  for (const c of ['cmp-pwr-004', 'cmp-pwr-009', 'cmp-pwr-010']) assert.doesNotMatch(readFileSync(new URL(`components/${c}/index.html`, root), 'utf8'), /battery-supply-chain\//, `${c} has no back link`);
  assert.match(readFileSync(new URL('sitemap.xml', root), 'utf8'), /\/components\/battery-supply-chain\//);
});

// Current actuation baseline includes the source-reviewed Schaeffler addition (WP-20261210-europe-humanoids).
test('the actuation and tactile snapshots are unchanged byte for byte', () => {
  assert.equal(sha('data/components/actuation-supply-chain.json'), 'd8c1a3f84c17217bfae9a99d9e9890bcb78848400c98b7ed96c6604024e3f67a');
  assert.equal(sha('data/components/tactile-sensing-supply-chain.json'), 'c6b1a65bc730b9a222580b8af7c0a641cd189e0bdcc49b5c30bf199964a705de');
});
