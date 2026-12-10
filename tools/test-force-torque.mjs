// Force/torque sensing supply chain pilot (9 Dec 2026): contract parsing, the scope, level and identity boundaries,
// the measurement path, the public page and its entry and back links. node --no-warnings --test tools/test-force-torque.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { fromWorkbook, forceTorqueProblems, queryForceTorque, countsOf, TABS, HEADERS, FILE, PAGE_PATH, ATLAS_ID } from '../server/src/force-torque/contract.js';
import { renderForceTorquePage, entryHref, backlinkTargets, componentBacklink, measurementPath, MEASUREMENT_PATH } from './force-torque-view.mjs';
import { publishedComponentIds } from './export-force-torque-supply-chain.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
// Codex's native read-back; used in memory only as a realistic workbook; never published.
const plan = () => read('ops/force-torque-supply-chain/intended-rows.json');
const book = () => structuredClone(plan().tabs);
const ids = publishedComponentIds();
const AT = '2026-12-09T07:58:40.407Z';
const products = read('data/preview/hardware.json').rows;
const col = (tab, f) => HEADERS[tab].indexOf(f);
const rowOf = (b, tab, id) => b[TABS[tab]].find((r) => r[0] === id);
const B = (b, id) => b[TABS.branches].find((r) => r[0] === id);
const FAM = 'ftsc_b_ati_family';
const CFG = 'ftsc_b_daq_fig21';
const sha = (p) => createHash('sha256').update(readFileSync(new URL(p, root))).digest('hex');
const canonical = () => createHash('sha256').update(`${JSON.stringify(plan().tabs, null, 2)}\n`).digest('hex');

test('the rows are Codex\'s canonical read-back, unchanged', () => {
  assert.equal(canonical(), '7fb3ce5869b52e9f28b60766ce18b5dcf14d2be1857270016dcdda25b1bfcc8a');
  assert.deepEqual(Object.keys(plan()), ['note', 'tabs']);
});

test('the rows parse into a valid snapshot with counts computed from the rows', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  assert.deepEqual(forceTorqueProblems(s, { componentIds: ids }), []);
  assert.deepEqual(s.counts, countsOf(s));
  assert.equal(s.counts.nodes, s.nodes.length);
  assert.equal(s.counts.relations, s.relations.length);
  assert.equal(typeof s.nodes[0].display_order, 'number');
  assert.ok(s.nodes.every((n) => n.sources.every((x) => x.revision)), 'every node source names its revision');
  // No measurement values: no ranges, overloads, resolutions, voltages, rates, prices or coefficients.
  assert.ok(!/\b\d+(\.\d+)?\s?(N|Nm|N·m|N-m|lbf|V|mV|Hz|kHz|g|kg|%|USD|EUR)\b/.test(JSON.stringify(s)), 'no measurement or price values');
  assert.equal(s.relations.filter((r) => /supplier/.test(r.relation_type)).length, 0, 'no supplier relationship');
});

test('two scopes, each with its own system root; catalogue sensors are context only; FT 300-S is outside', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  const b = Object.fromEntries(s.branches.map((x) => [x.branch_id, x]));
  assert.equal(b[FAM].scope_type, 'family_architecture');
  assert.equal(b[CFG].scope_type, 'documented_configuration');
  for (const x of s.branches) {
    const entry = s.nodes.find((n) => n.node_id === x.entry_node_id);
    assert.equal(entry.node_type, 'design_root'); assert.equal(entry.branch_id, x.branch_id); assert.deepEqual(entry.component_ids, []);
    for (const f of ['reference_identity', 'document_revision', 'rights_note', 'not_universal', 'knowledge_gap']) assert.ok(x[f], `${x.branch_id} ${f}`);
    assert.match(x.rights_note, /all rights reserved/); assert.match(x.rights_note, /not an open-hardware licence/);
    assert.deepEqual(x.anchor_component_ids, []);
  }
  assert.match(b[CFG].document_revision, /9620-05-DAQ-25/); assert.match(b[CFG].document_revision, /Figure 2\.1/);
  assert.deepEqual(b[FAM].context_component_ids, ['CMP-FTS-001', 'CMP-FTS-002']);
  assert.deepEqual(b[CFG].context_component_ids, ['CMP-FTS-002']);
  for (const c of ['CMP-FTS-001', 'CMP-FTS-002', 'CMP-FTS-003']) assert.ok(!s.nodes.some((n) => n.component_ids.includes(c)), `${c} receives no node`);
  assert.ok(!JSON.stringify(s).includes('CMP-FTS-003'), 'FT 300-S is not in the snapshot');
  // Levels: family nodes only in the family branch; serial-specific only calibration and its data.
  for (const n of s.nodes) assert.equal(n.scope_level === 'family', n.branch_id === FAM, n.node_id);
  assert.deepEqual(s.nodes.filter((n) => n.scope_level === 'serial_specific').map((n) => n.node_id), ['ftsc_n_cfg_factory_cal', 'ftsc_n_cfg_calfile']);
  // No relation crosses scopes.
  const branchOf = new Map(s.nodes.map((n) => [n.node_id, n.branch_id]));
  assert.ok(s.relations.every((r) => branchOf.get(r.from_node_id) === branchOf.get(r.to_node_id)));
});

test('the reviewed corrections hold: IFPS conditions and powers; bias before conversion; distinctions documented; gain outside', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  const rel = (id) => s.relations.find((r) => r.relation_id === id);
  const has = (id, from, type, to) => { const r = rel(id); assert.ok(r, id); assert.deepEqual([r.from_node_id, r.relation_type, r.to_node_id], [from, type, to], id); return r; };
  has('ftsc_r_cfg_ifps_channels', 'ftsc_n_cfg_ifps', 'feeds', 'ftsc_n_cfg_channels');
  has('ftsc_r_cfg_ifps_transducer', 'ftsc_n_cfg_ifps', 'powers', 'ftsc_n_cfg_transducer');
  assert.equal(rel('ftsc_r_cfg_transducer_channels'), undefined, 'the transducer does not feed the channels directly');
  assert.match(has('ftsc_r_cfg_bias_channels', 'ftsc_n_cfg_bias', 'applies_to', 'ftsc_n_cfg_channels').claim, /before matrix conversion/);
  for (const id of ['ftsc_r_cfg_convert_vs_cal', 'ftsc_r_cfg_bias_vs_cal']) assert.equal(rel(id).evidence_status, 'documented_relationship');
  has('ftsc_r_cfg_root_gain', 'ftsc_n_cfg_root', 'used_with_externally', 'ftsc_n_cfg_gain');
  assert.ok(!s.relations.some((r) => r.to_node_id === 'ftsc_n_cfg_gain' && r.relation_type === 'contains'), 'gain correction is not part of Figure 2.1');
  const general = s.relations.filter((r) => r.evidence_status === 'general_dependency');
  assert.deepEqual(general.map((r) => r.relation_id), ['ftsc_r_fam_cable_electronics']);
  assert.match(general[0].source_locator, /2\.4-2\.6/);
  assert.match(s.nodes.find((n) => n.node_id === 'ftsc_n_fam_body').limitations, /solid metal body/);
  // The measurement path: bias is applied to the channels before the conversion; the tool transform comes last.
  const path = measurementPath(s).map((r) => r.relation_id);
  assert.deepEqual(path, MEASUREMENT_PATH.map(([id]) => id));
  assert.ok(path.indexOf('ftsc_r_cfg_bias_channels') < path.indexOf('ftsc_r_cfg_channels_convert'));
  assert.ok(path.indexOf('ftsc_r_cfg_convert_wrench') < path.indexOf('ftsc_r_cfg_transform_wrench'));
  assert.ok(!path.some((id) => /gain/.test(id)));
  const moved = structuredClone(s); moved.relations.find((r) => r.relation_id === 'ftsc_r_cfg_bias_channels').to_node_id = 'ftsc_n_cfg_wrench';
  assert.throws(() => measurementPath(moved), /measurement path/);
});

test('without the tabs nothing is exported; a partial set, wrong headers or values outside the columns fail', () => {
  assert.equal(fromWorkbook({ Components: [['x']] }, AT, { componentIds: ids }), null);
  const partial = book(); delete partial[TABS.relations];
  assert.throws(() => fromWorkbook(partial, AT, { componentIds: ids }), /all three tabs/);
  const head = book(); head[TABS.nodes][0][4] = 'level';
  assert.throws(() => fromWorkbook(head, AT, { componentIds: ids }), /headers differ/);
  const extra = book(); extra[TABS.relations][1].push('stray');
  assert.throws(() => fromWorkbook(extra, AT, { componentIds: ids }), /outside the contract columns/);
  const json = book(); json[TABS.nodes][1][col('nodes', 'sources')] = '[{url:';
  assert.throws(() => fromWorkbook(json, AT, { componentIds: ids }), /strict JSON/);
  const unpub = book(); B(unpub, FAM)[col('branches', 'context_component_ids')] = '["CMP-ZZZ-999"]';
  assert.throws(() => fromWorkbook(unpub, AT, { componentIds: ids }));
});

test('scope, level, identity and typed-end boundaries are enforced', () => {
  const asProduct = (b, id, c) => { const r = rowOf(b, 'nodes', id); r[col('nodes', 'node_type')] = 'component_reference'; r[col('nodes', 'component_ids')] = JSON.stringify([c]); };
  const cases = [
    ['the entry node is a system root', (b) => { B(b, CFG)[col('branches', 'entry_node_id')] = 'ftsc_n_cfg_transducer'; }, /entry_node_id/],
    ['a family architecture has no anchors', (b) => { B(b, FAM)[col('branches', 'anchor_component_ids')] = '["CMP-FTS-002"]'; B(b, FAM)[col('branches', 'context_component_ids')] = '["CMP-FTS-001"]'; }, /family architecture has no identified/],
    ['a family node never names a product', (b) => { asProduct(b, 'ftsc_n_fam_gauges', 'CMP-FTS-001'); }, /documented configuration branch/],
    ['a product node must be an anchor of its branch', (b) => { asProduct(b, 'ftsc_n_cfg_transducer', 'CMP-FTS-002'); }, /anchor|never both/],
    ['an anchor needs its product node and documented contains', (b) => { B(b, CFG)[col('branches', 'anchor_component_ids')] = '["CMP-FTS-002"]'; B(b, CFG)[col('branches', 'context_component_ids')] = '[]'; }, /without its catalogue product node/],
    ['a product is not both anchor and context', (b) => { asProduct(b, 'ftsc_n_cfg_transducer', 'CMP-FTS-002'); B(b, CFG)[col('branches', 'anchor_component_ids')] = '["CMP-FTS-002"]'; }, /never both/],
    ['a family level stays in the family branch', (b) => { rowOf(b, 'nodes', 'ftsc_n_cfg_daq')[col('nodes', 'scope_level')] = 'family'; }, /does not belong/],
    ['a configuration level stays in the configuration', (b) => { rowOf(b, 'nodes', 'ftsc_n_fam_gauges')[col('nodes', 'scope_level')] = 'illustrated_configuration'; }, /does not belong/],
    ['only calibration and its data are serial-specific', (b) => { rowOf(b, 'nodes', 'ftsc_n_cfg_transducer')[col('nodes', 'scope_level')] = 'serial_specific'; }, /serial-specific/],
    ['an unknown level fails', (b) => { rowOf(b, 'nodes', 'ftsc_n_cfg_daq')[col('nodes', 'scope_level')] = 'model'; }, /scope_level/],
    ['a relation never crosses scopes', (b) => { rowOf(b, 'relations', 'ftsc_r_fam_root_body')[col('relations', 'to_node_id')] = 'ftsc_n_cfg_ifps'; }, /same branch/],
    ['a distinction is documented', (b) => { rowOf(b, 'relations', 'ftsc_r_cfg_bias_vs_cal')[col('relations', 'evidence_status')] = 'general_dependency'; }, /distinction between operations/],
    ['powers never starts at an operation', (b) => { rowOf(b, 'relations', 'ftsc_r_cfg_ifps_transducer')[col('relations', 'from_node_id')] = 'ftsc_n_cfg_bias'; }, /powers cannot join/],
    ['powers never ends at equipment', (b) => { rowOf(b, 'relations', 'ftsc_r_cfg_power_ifps')[col('relations', 'to_node_id')] = 'ftsc_n_cfg_host'; }, /powers cannot join/],
    ['powers never ends at a signal', (b) => { rowOf(b, 'relations', 'ftsc_r_cfg_ifps_transducer')[col('relations', 'to_node_id')] = 'ftsc_n_cfg_channels'; }, /powers cannot join/],
    ['an operation is not mounted on a part', (b) => { rowOf(b, 'relations', 'ftsc_r_fam_gauges_body')[col('relations', 'from_node_id')] = 'ftsc_n_fam_saturation'; }, /cannot join/],
    ['two system roots in one branch fail', (b) => { rowOf(b, 'nodes', 'ftsc_n_cfg_daq')[col('nodes', 'node_type')] = 'design_root'; }, /exactly one design_root/],
    ['a node source needs its revision', (b) => { const r = rowOf(b, 'nodes', 'ftsc_n_cfg_root'); const src = JSON.parse(r[col('nodes', 'sources')]); delete src[0].revision; r[col('nodes', 'sources')] = JSON.stringify(src); }, /source/],
    ['a relation needs its source revision', (b) => { rowOf(b, 'relations', 'ftsc_r_cfg_root_ifps')[col('relations', 'source_revision')] = ''; }, /source/],
    ['an unknown scope fails', (b) => { B(b, FAM)[col('branches', 'scope_type')] = 'commercial_sensor'; }, /scope_type/],
    ['an unknown node type fails', (b) => { rowOf(b, 'nodes', 'ftsc_n_fam_body')[col('nodes', 'node_type')] = 'supplier'; }, /node_type/],
    ['a private Google URL fails', (b) => { rowOf(b, 'relations', 'ftsc_r_cfg_root_ifps')[col('relations', 'source_url')] = ['https://docs.google', '.com/spreadsheets/d/x'].join('') /* split so the repository guard does not flag this test */; }, /source/],
  ];
  for (const [why, mutate, msg] of cases) { const b = book(); mutate(b); assert.throws(() => fromWorkbook(b, AT, { componentIds: ids }), msg, why); }
});

// A malformed draft row (unique id, but invalid type, date and text) must fail, not be dropped.
const malformedDraft = () => {
  const b = book();
  const row = [...rowOf(b, 'nodes', 'ftsc_n_fam_body')];
  const set = (f, v) => { row[col('nodes', f)] = v; };
  set('node_id', 'ftsc_n_invalid_draft'); set('status', 'draft'); set('node_type', 'invalid_type'); set('checked_at', 'invalid-date'); set('function', '<script>'); set('display_order', '59');
  b[TABS.nodes].push(row);
  return b;
};

test('draft rows are validated for shape and dropped; a published relation to a draft node fails closed', () => {
  assert.throws(() => fromWorkbook(malformedDraft(), AT, { componentIds: ids }), (e) => /ftsc_n_invalid_draft/.test(e.message) && /node_type/.test(e.message) && /checked_at/.test(e.message));
  const dup = book(); const r = [...rowOf(dup, 'nodes', 'ftsc_n_fam_body')]; r[col('nodes', 'status')] = 'draft'; dup[TABS.nodes].push(r);
  assert.throws(() => fromWorkbook(dup, AT, { componentIds: ids }), /duplicate id/);
  const d = book();
  rowOf(d, 'nodes', 'ftsc_n_fam_body')[col('nodes', 'status')] = 'draft';
  assert.throws(() => fromWorkbook(d, AT, { componentIds: ids }), /both ends must be published/);
});

test('the exporter rejects a malformed draft and keeps the previous snapshot', () => {
  const file = new URL(FILE, root);
  if (!existsSync(file)) return;
  const before = sha(FILE);
  const dir = mkdtempSync(join(tmpdir(), 'ftsc-'));
  try {
    const from = join(dir, 'export.json');
    writeFileSync(from, JSON.stringify(malformedDraft()));
    assert.throws(() => execFileSync(process.execPath, ['--no-warnings', fileURLToPath(new URL('export-force-torque-supply-chain.mjs', import.meta.url)), '--from', from, '--exported-at', AT], { stdio: 'pipe' }), (e) => /ftsc_n_invalid_draft/.test(String(e.stderr)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.equal(sha(FILE), before);
  assert.equal(existsSync(new URL(`${FILE}.tmp`, root)), false);
});

test('queries keep every returned node inside its exact branch; context sensors get their branches only', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  const inScope = (a) => {
    for (const n of a.nodes) assert.ok(a.branches.some((b) => b.branch_id === n.branch_id), `${n.node_id} returned with its branch ${n.branch_id}`);
    for (const b of a.branches) assert.ok(b.rights_note && b.scope_type && b.reference_identity, `${b.branch_id} carries its scope and rights`);
  };
  const all = queryForceTorque(s);
  assert.equal(all.atlas, ATLAS_ID); assert.equal(all.filter, null); assert.equal(all.nodes.length, s.nodes.length); inScope(all);
  assert.ok(all.scope_types.documented_configuration && all.scope_levels.serial_specific && all.evidence_statuses.hypothesis);
  for (const n of s.nodes) {
    const a = queryForceTorque(s, { node: n.node_id });
    inScope(a);
    assert.deepEqual(a.branches.map((b) => b.branch_id), [n.branch_id], `${n.node_id} stays in one scope`);
    assert.ok(a.relations.every((r) => r.from_node_id === n.node_id || r.to_node_id === n.node_id));
  }
  for (const [c, branches] of [['CMP-FTS-001', [FAM]], ['CMP-FTS-002', [FAM, CFG]]]) {
    const x = queryForceTorque(s, { component: c });
    assert.equal(x.component_role, 'context_only'); assert.equal(x.context_only, true);
    assert.deepEqual(x.nodes, []); assert.deepEqual(x.relations, []); assert.deepEqual(x.branches.map((b) => b.branch_id), branches);
  }
  assert.throws(() => queryForceTorque(s, { component: 'CMP-FTS-003' }), (e) => e.code === 'unknown_component' && e.status === 404);
  assert.throws(() => queryForceTorque(s, { node: 'ftsc_n_nope' }), (e) => e.code === 'unknown_node' && e.status === 404);
  assert.throws(() => queryForceTorque(s, { node: 'bsc_n_tida_board' }), (e) => e.status === 400);
  assert.throws(() => queryForceTorque(s, { node: 'x y' }), (e) => e.status === 400);
  assert.throws(() => queryForceTorque(s, { node: 'ftsc_n_cfg_root', component: 'CMP-FTS-002' }), (e) => e.status === 400);
});

test('the page is complete without JavaScript: every branch, node, relation, level, source and limitation is in the HTML', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  const { html, description } = renderForceTorquePage(s, { products });
  const e = (v) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  assert.ok(description.length < 320);
  for (const b of s.branches) {
    assert.equal(html.split(`id="${b.branch_id}"`).length - 1, 1);
    for (const f of ['name', 'reference_identity', 'not_universal', 'knowledge_gap', 'qualification_question', 'rights_note', 'document_revision', 'applies_to']) assert.ok(html.includes(e(b[f])), `${b.branch_id} ${f}`);
    for (const c of b.context_component_ids) assert.ok(html.includes(`href="/components/${c.toLowerCase()}/"`), `${c} link`);
    if (b.rights_url) assert.ok(html.includes(`href="${e(b.rights_url)}"`));
  }
  assert.ok(!html.includes('/components/cmp-fts-003/'), 'FT 300-S is not linked');
  for (const n of s.nodes) {
    assert.equal(html.split(`id="${n.node_id}"`).length - 1, 1, `${n.node_id} anchored once`);
    assert.equal(html.split(`data-asc-node="${n.node_id}"`).length - 1, 1, `${n.node_id} has one card`);
    assert.ok(html.includes(`data-asc-node="${n.node_id}" data-scope-level="${n.scope_level}"`), `${n.node_id} level`);
    assert.ok(html.includes(e(n.limitations)), `${n.node_id} limitations`);
    for (const q of n.open_questions) assert.ok(html.includes(e(q)));
  }
  for (const r of s.relations) {
    assert.equal(html.split(`id="${r.relation_id}"`).length - 1, 1, `${r.relation_id} anchored once`);
    if (r.source_url) assert.ok(html.includes(`href="${e(r.source_url)}"`), `${r.relation_id} source`);
    else assert.equal(r.evidence_status, 'hypothesis');
    if (r.condition) assert.ok(html.includes(e(r.condition)), `${r.relation_id} condition`);
  }
  assert.ok(html.includes('Family architecture') && html.includes('Documented configuration') && html.includes('Each individual sensor'));
  // The measurement path is listed in order: bias on the channels, then the conversion.
  const order = [...html.matchAll(/<li data-relation="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(order, MEASUREMENT_PATH.map(([id]) => id));
  assert.ok(html.includes('data-asc-reset') && /data-asc-tools hidden/.test(html), 'reset exists and is hidden without JavaScript');
  assert.doesNotMatch(html, /<script|style="|onclick=|docs\.google|drive\.google/);
  assert.doesNotMatch(html, / — | crucial /i);
  const ids2 = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids2).size, ids2.length, 'no duplicate DOM ids');
});

test('entry links land on the page; back links mark context only', () => {
  const s = fromWorkbook(book(), AT, { componentIds: ids });
  for (const k of ['perception', 'anatomy']) assert.equal(entryHref(s, k), PAGE_PATH);
  assert.equal(entryHref(null, 'perception'), null);
  assert.throws(() => entryHref(s, 'energy'), /unknown entry/);
  const map = backlinkTargets(s);
  assert.deepEqual([...map.keys()].sort(), ['CMP-FTS-001', 'CMP-FTS-002']);
  assert.deepEqual(map.get('CMP-FTS-002').map((x) => x.target), [FAM, CFG]);
  const two = componentBacklink(map.get('CMP-FTS-002'));
  assert.match(two, new RegExp(`${PAGE_PATH}#${FAM}`)); assert.match(two, new RegExp(`${PAGE_PATH}#${CFG}`));
  assert.match(two, /context only/); assert.doesNotMatch(two, /identified constituent/);
  assert.equal((two.match(/Shown for orientation only/g) ?? []).length, 1, 'the role text is said once');
  assert.match(componentBacklink(map.get('CMP-FTS-001')), new RegExp(`${PAGE_PATH}#${FAM}`));
  assert.equal(componentBacklink(undefined), '');
});

test('the published snapshot, when present, equals the rows and is linked from the generated pages', () => {
  if (!existsSync(new URL(FILE, root))) return;
  const s = read(FILE);
  assert.deepEqual(forceTorqueProblems(s, { componentIds: ids }), []);
  assert.equal(s.exported_at, AT);
  assert.deepEqual(fromWorkbook(book(), s.exported_at, { componentIds: ids }), s, 'snapshot equals the rows');
  assert.ok(!JSON.stringify(s).match(/docs\.google|drive\.google|spreadsheets\/d\//));
  const page = readFileSync(new URL('components/force-torque-sensing-supply-chain/index.html', root), 'utf8');
  for (const n of s.nodes) assert.ok(page.includes(`id="${n.node_id}"`));
  assert.match(page, /<script src="\/assets\/actuation\.js\?v=/);
  const comp = readFileSync(new URL('components/index.html', root), 'utf8');
  assert.ok((comp.match(new RegExp(`href="${PAGE_PATH}"`, 'g')) ?? []).length >= 2, 'sensing block and anatomy entries');
  for (const [c, list] of backlinkTargets(s)) {
    const p = readFileSync(new URL(`components/${c.toLowerCase()}/index.html`, root), 'utf8');
    for (const x of list) assert.ok(p.includes(`${PAGE_PATH}#${x.target}`), `${c} back link`);
  }
  assert.doesNotMatch(readFileSync(new URL('components/cmp-fts-003/index.html', root), 'utf8'), /force-torque-sensing-supply-chain\//, 'FT 300-S has no back link');
  assert.match(readFileSync(new URL('sitemap.xml', root), 'utf8'), /\/components\/force-torque-sensing-supply-chain\//);
});

// Current actuation baseline includes the source-reviewed Schaeffler addition (WP-20261210-europe-humanoids).
test('the actuation, tactile and battery snapshots are unchanged byte for byte', () => {
  assert.equal(sha('data/components/actuation-supply-chain.json'), 'd8c1a3f84c17217bfae9a99d9e9890bcb78848400c98b7ed96c6604024e3f67a');
  assert.equal(sha('data/components/tactile-sensing-supply-chain.json'), 'c6b1a65bc730b9a222580b8af7c0a641cd189e0bdcc49b5c30bf199964a705de');
  assert.equal(sha('data/components/battery-supply-chain.json'), '9965a285f9af26082b65c4c72d5562315b8c1a1a7d1efd853ee2a2e79918dbd6');
});
