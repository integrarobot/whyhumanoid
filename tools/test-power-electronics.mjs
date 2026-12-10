// Power electronics and motor control supply chain pilot (9 Dec 2026): contract parsing, the population and identity
// boundaries (fitted, not mounted, open, inside the IC, firmware-dependent, alternative, outside the board), the IC
// query, the public page and its entry and back links. node --no-warnings --test tools/test-power-electronics.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { fromWorkbook, powerElectronicsProblems, queryPowerElectronics, countsOf, TABS, HEADERS, FILE, PAGE_PATH, ATLAS_ID, POPULATIONS } from '../server/src/power-electronics/contract.js';
import { renderPowerElectronicsPage, entryHref, backlinkTargets, componentBacklink } from './power-electronics-view.mjs';
import { publishedComponentIds } from './export-power-electronics-supply-chain.mjs';
import { PAGE_PATH as ACTUATION_PAGE } from '../server/src/actuation/contract.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
// Codex's native read-back, reproduced by the public-source corrections; used in memory only as a realistic workbook.
const plan = () => read('ops/power-electronics-supply-chain/intended-rows.json');
const book = () => structuredClone(plan().tabs);
const ids = publishedComponentIds();
const AT = '2026-12-09T11:38:14.399Z';
const products = read('data/preview/hardware.json').rows;
const col = (tab, f) => HEADERS[tab].indexOf(f);
const rowOf = (b, tab, id) => b[TABS[tab]].find((r) => r[0] === id);
const BR = 'pesc_b_evspin32g4';
const B = (b) => b[TABS.branches].find((r) => r[0] === BR);
const sha = (p) => createHash('sha256').update(readFileSync(new URL(p, root))).digest('hex');
const canonical = () => createHash('sha256').update(`${JSON.stringify(plan().tabs, null, 2)}\n`).digest('hex');
const snap = () => fromWorkbook(book(), AT, { componentIds: ids });

test('the rows are Codex\'s canonical native read-back, unchanged', () => {
  assert.equal(canonical(), 'f93e4fc79fe886e68d51a191292e4cc2cebe2cccae92760f7f86dce96efc7ac4');
  assert.deepEqual(Object.keys(plan()), ['note', 'tabs']);
  assert.deepEqual(Object.keys(plan().tabs), Object.values(TABS));
});

test('the rows parse into a valid snapshot with counts computed from the rows', () => {
  const s = snap();
  assert.deepEqual(powerElectronicsProblems(s, { componentIds: ids }), []);
  assert.deepEqual(s.counts, countsOf(s));
  assert.deepEqual([s.counts.branches, s.counts.nodes, s.counts.relations], [1, 38, 68]);
  assert.deepEqual(s.counts.relations_by_evidence, { documented_relationship: 66, general_dependency: 2, hypothesis: 0 });
  assert.ok(s.nodes.every((n) => n.sources.every((x) => x.revision && x.locator)), 'every node source names its revision and locator');
  // No ratings, frequencies, temperatures, resistances, capacitances, efficiencies or prices. The only voltage written
  // is the name of the documented 3.3 V rail.
  const text = JSON.stringify(s);
  assert.doesNotMatch(text, /\b\d+(\.\d+)?\s?(A|mA|W|kW|Hz|kHz|MHz|°C|Ω|mΩ|µF|uF|nF|µH|uH|%|USD|EUR)\b/);
  assert.deepEqual([...new Set(text.match(/\b\d+(\.\d+)?\s?(V|mV|kV)\b/g))], ['3.3 V']);
  assert.equal(s.relations.filter((r) => /supplier/.test(r.relation_type)).length, 0, 'no supplier relationship');
});

test('one documented board: its own system root, the 2021 manual and the current datasheet kept apart, CMP-CTL-002 as U1 only', () => {
  const s = snap();
  const [b] = s.branches;
  assert.equal(b.branch_id, BR); assert.equal(b.scope_type, 'documented_board');
  const entry = s.nodes.find((n) => n.node_id === b.entry_node_id);
  assert.equal(entry.node_type, 'design_root'); assert.deepEqual(entry.component_ids, []);
  assert.match(b.document_revision, /UM2850 Rev 1/); assert.match(b.ic_document_revision, /DS13630 Rev 3/);
  assert.match(b.board_identity, /heatsink/); assert.match(b.applies_to, /EVSPIN32G4NH/);
  assert.match(b.rights_note, /all rights reserved/); assert.match(b.rights_note, /not an open-hardware licence/);
  assert.match(b.not_universal, /does not make a safety-rated system/);
  assert.deepEqual(b.anchor_component_ids, ['CMP-CTL-002']); assert.deepEqual(b.context_component_ids, []);
  const products = s.nodes.filter((n) => n.component_ids.length);
  assert.deepEqual(products.map((n) => [n.node_id, n.node_type, n.designators, n.component_ids]), [['pesc_n_u1', 'component_reference', 'U1', ['CMP-CTL-002']]]);
  for (const c of ['CMP-CTL-001', 'CMP-CTL-003']) assert.ok(!JSON.stringify(s).includes(c), `${c} is not used`);
  // The functions inside the IC carry no board designators and are cited to the datasheet or the manual, never as board parts.
  for (const n of s.nodes.filter((x) => x.node_type === 'embedded_function')) {
    assert.equal(n.designators, '', n.node_id);
    assert.ok(['embedded_in_ic', 'firmware_dependent'].includes(n.population), n.node_id);
  }
});

test('populations: unfitted, open and alternative items are never joined as installed', () => {
  const s = snap();
  const pop = Object.fromEntries(s.nodes.map((n) => [n.node_id, n.population]));
  assert.equal(pop.pesc_n_can_footprints, 'not_mounted');
  assert.equal(pop.pesc_n_j2, 'open_by_default');
  assert.equal(pop.pesc_n_single_shunt, 'alternative_configuration');
  assert.equal(pop.pesc_n_emb_comparators, 'firmware_dependent');
  assert.equal(pop.pesc_n_foc_fw, 'firmware_dependent');
  for (const id of ['pesc_n_dc_supply', 'pesc_n_motor', 'pesc_n_host_pc', 'pesc_n_mcsdk']) assert.equal(pop[id], 'external', id);
  const allowed = { not_mounted: ['predisposed_for', 'distinct_from'], open_by_default: ['predisposed_for', 'configures', 'distinct_from'], alternative_configuration: ['alternative_to', 'distinct_from'] };
  for (const r of s.relations) for (const id of [r.from_node_id, r.to_node_id]) if (allowed[pop[id]]) assert.ok(allowed[pop[id]].includes(r.relation_type), `${r.relation_id} joins ${pop[id]} ${id} by ${r.relation_type}`);
  for (const r of s.relations.filter((x) => x.relation_type === 'contains' || x.relation_type === 'configured_as')) for (const id of [r.from_node_id, r.to_node_id]) assert.ok(['fitted', 'system'].includes(pop[id]), `${r.relation_id}`);
  // The comparators can stop the timer only once firmware enables them; the stop is conditioned and documented.
  const stop = s.relations.find((r) => r.relation_id === 'pesc_r_comp_tim1');
  assert.equal(stop.relation_type, 'can_stop'); assert.equal(stop.evidence_status, 'documented_relationship'); assert.ok(stop.condition);
  assert.equal(s.relations.find((r) => r.relation_id === 'pesc_r_comp_fw').relation_type, 'enabled_by');
  // The two general dependencies are the thermal path, with conditions.
  assert.deepEqual(s.relations.filter((r) => r.evidence_status === 'general_dependency').map((r) => r.relation_id), ['pesc_r_hs_q', 'pesc_r_gap_hs']);
});

test('firmware_dependent does not claim that firmware is disabled by default or installed (Codex correction)', () => {
  assert.equal(POPULATIONS.firmware_dependent.text, 'A function or software requiring firmware configuration. An installed binary or active settings are not established unless the cited source says so.');
  assert.doesNotMatch(POPULATIONS.firmware_dependent.text, /disabled|by default|off until|inactive/i);
  const { html } = renderPowerElectronicsPage(snap(), { products });
  assert.ok(html.includes('An installed binary or active settings are not established unless the cited source says so.'));
  assert.doesNotMatch(html, /firmware[^.]{0,80}disabled by default/i);
});

test('without the tabs nothing is exported; a partial set, wrong headers or values outside the columns fail', () => {
  assert.equal(fromWorkbook({ Components: [['x']] }, AT, { componentIds: ids }), null);
  const partial = book(); delete partial[TABS.relations];
  assert.throws(() => fromWorkbook(partial, AT, { componentIds: ids }), /all three tabs/);
  const head = book(); head[TABS.nodes][0][col('nodes', 'population')] = 'fitting';
  assert.throws(() => fromWorkbook(head, AT, { componentIds: ids }), /headers differ/);
  const extra = book(); extra[TABS.relations][1].push('stray');
  assert.throws(() => fromWorkbook(extra, AT, { componentIds: ids }), /outside the contract columns/);
  const json = book(); json[TABS.nodes][1][col('nodes', 'sources')] = '[{url:';
  assert.throws(() => fromWorkbook(json, AT, { componentIds: ids }), /strict JSON/);
  const unpub = book(); B(unpub)[col('branches', 'anchor_component_ids')] = '["CMP-ZZZ-999"]';
  assert.throws(() => fromWorkbook(unpub, AT, { componentIds: ids }));
});

test('population, installation and identity boundaries are enforced', () => {
  const rel = (b, id, f, v) => { rowOf(b, 'relations', id)[col('relations', f)] = v; };
  const node = (b, id, f, v) => { rowOf(b, 'nodes', id)[col('nodes', f)] = v; };
  const cases = [
    ['an unfitted position is not contained', (b) => rel(b, 'pesc_r_board_can', 'relation_type', 'contains'), /not_mounted item can only be joined/],
    ['an open jumper is not contained', (b) => rel(b, 'pesc_r_board_j2', 'relation_type', 'contains'), /open_by_default item can only be joined/],
    ['an unfitted CAN transceiver feeds nothing', (b) => rel(b, 'pesc_r_can_fdcan', 'relation_type', 'feeds'), /not_mounted item can only be joined/],
    ['the alternative configuration is not the configured default', (b) => rel(b, 'pesc_r_board_three', 'to_node_id', 'pesc_n_single_shunt'), /alternative_configuration item can only be joined/],
    ['alternative_to goes from the alternative to the default', (b) => { rel(b, 'pesc_r_single_alt', 'from_node_id', 'pesc_n_three_shunt'); rel(b, 'pesc_r_single_alt', 'to_node_id', 'pesc_n_single_shunt'); }, /alternative/],
    ['contains joins only fitted items', (b) => rel(b, 'pesc_r_board_q', 'to_node_id', 'pesc_n_motor'), /contains|external/],
    ['a function inside the IC is not fitted on the board', (b) => node(b, 'pesc_n_emb_mcu', 'population', 'fitted'), /cannot have population/],
    ['firmware is never a fitted part', (b) => node(b, 'pesc_n_foc_fw', 'population', 'fitted'), /cannot have population/],
    ['an unknown population fails', (b) => node(b, 'pesc_n_shunts', 'population', 'installed'), /population/],
    ['a function inside the IC carries no board designator', (b) => node(b, 'pesc_n_emb_mcu', 'designators', 'U1'), /only a board item carries board designators/],
    ['the IC never contains board parts', (b) => { rel(b, 'pesc_r_u1_mcu', 'relation_type', 'contains'); rel(b, 'pesc_r_u1_mcu', 'to_node_id', 'pesc_n_q_stage'); }, /catalogue product only integrates/],
    ['the IC never drives the power stage itself', (b) => { rel(b, 'pesc_r_u1_driver', 'relation_type', 'drives'); rel(b, 'pesc_r_u1_driver', 'to_node_id', 'pesc_n_q_stage'); }, /catalogue product only integrates|cannot join/],
    ['a stop condition is written out', (b) => rel(b, 'pesc_r_comp_tim1', 'condition', ''), /can_stop needs its condition/],
    ['a firmware dependency is stated by its source', (b) => rel(b, 'pesc_r_comp_fw', 'evidence_status', 'general_dependency'), /enabled_by must be stated by its source/],
    ['a distinction is stated by its source', (b) => rel(b, 'pesc_r_vds_comp', 'evidence_status', 'general_dependency'), /distinct_from must be stated by its source/],
    ['the IC node needs its anchor', (b) => B(b)[col('branches', 'anchor_component_ids')] = '[]', /anchor_component_ids/],
    ['an anchor needs its product node', (b) => B(b)[col('branches', 'anchor_component_ids')] = '["CMP-CTL-002","CMP-CTL-001"]', /CMP-CTL-001 is an anchor without its catalogue product node/],
    ['a product is not both anchor and context', (b) => B(b)[col('branches', 'context_component_ids')] = '["CMP-CTL-002"]', /never both/],
    ['the IC is on the board because the bill of materials lists it', (b) => { b[TABS.relations] = b[TABS.relations].filter((r) => r[0] !== 'pesc_r_board_u1'); }, /documented contains relation from its board/],
    ['the entry is the board, never the IC', (b) => B(b)[col('branches', 'entry_node_id')] = 'pesc_n_u1', /entry_node_id/],
    ['two system roots fail', (b) => { node(b, 'pesc_n_q_stage', 'node_type', 'design_root'); node(b, 'pesc_n_q_stage', 'population', 'system'); node(b, 'pesc_n_q_stage', 'designators', ''); }, /exactly one design_root/],
    ['a node source needs its revision', (b) => { const r = rowOf(b, 'nodes', 'pesc_n_shunts'); const src = JSON.parse(r[col('nodes', 'sources')]); delete src[0].revision; r[col('nodes', 'sources')] = JSON.stringify(src); }, /source/],
    ['a relation needs its source revision', (b) => rel(b, 'pesc_r_board_u1', 'source_revision', ''), /source/],
    ['an unknown scope fails', (b) => B(b)[col('branches', 'scope_type')] = 'robot_drive', /scope_type/],
    ['a private Google URL fails', (b) => rel(b, 'pesc_r_board_u1', 'source_url', ['https://docs.google', '.com/spreadsheets/d/x'].join('')) /* split so the repository guard does not flag this test */, /source/],
  ];
  for (const [why, mutate, msg] of cases) { const b = book(); mutate(b); assert.throws(() => fromWorkbook(b, AT, { componentIds: ids }), msg, why); }
});

// A malformed draft row (unique id, but invalid type, date and text) must fail, not be dropped.
const malformedDraft = () => {
  const b = book();
  const row = [...rowOf(b, 'nodes', 'pesc_n_shunts')];
  const set = (f, v) => { row[col('nodes', f)] = v; };
  set('node_id', 'pesc_n_invalid_draft'); set('status', 'draft'); set('node_type', 'invalid_type'); set('checked_at', 'invalid-date'); set('display_order', '79');
  b[TABS.nodes].push(row);
  return b;
};

test('draft rows are validated for shape and dropped; a published relation to a draft node fails closed', () => {
  assert.throws(() => fromWorkbook(malformedDraft(), AT, { componentIds: ids }), (e) => /pesc_n_invalid_draft/.test(e.message) && /node_type/.test(e.message) && /checked_at/.test(e.message));
  const dup = book(); const r = [...rowOf(dup, 'nodes', 'pesc_n_shunts')]; r[col('nodes', 'status')] = 'draft'; dup[TABS.nodes].push(r);
  assert.throws(() => fromWorkbook(dup, AT, { componentIds: ids }), /duplicate id/);
  const d = book();
  rowOf(d, 'nodes', 'pesc_n_shunts')[col('nodes', 'status')] = 'draft';
  assert.throws(() => fromWorkbook(d, AT, { componentIds: ids }), /both ends must be published/);
  // A well-formed draft node is dropped from the public snapshot.
  const ok = book(); const extra = [...rowOf(ok, 'nodes', 'pesc_n_shunts')];
  extra[col('nodes', 'node_id')] = 'pesc_n_later'; extra[col('nodes', 'status')] = 'draft'; extra[col('nodes', 'display_order')] = '79';
  ok[TABS.nodes].push(extra);
  const s = fromWorkbook(ok, AT, { componentIds: ids });
  assert.ok(!s.nodes.some((n) => n.node_id === 'pesc_n_later')); assert.equal(s.counts.nodes, 38);
});

test('the exporter rejects a malformed draft and keeps the previous snapshot', () => {
  const file = new URL(FILE, root);
  if (!existsSync(file)) return;
  const before = sha(FILE);
  const dir = mkdtempSync(join(tmpdir(), 'pesc-'));
  try {
    const from = join(dir, 'export.json');
    writeFileSync(from, JSON.stringify(malformedDraft()));
    assert.throws(() => execFileSync(process.execPath, ['--no-warnings', fileURLToPath(new URL('export-power-electronics-supply-chain.mjs', import.meta.url)), '--from', from, '--exported-at', AT], { stdio: 'pipe' }), (e) => /pesc_n_invalid_draft/.test(String(e.stderr)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.equal(sha(FILE), before);
  assert.equal(existsSync(new URL(`${FILE}.tmp`, root)), false);
});

test('the IC query returns its board-level role and its own functions, never the board\'s other parts', () => {
  const s = snap();
  const all = queryPowerElectronics(s);
  assert.equal(all.atlas, ATLAS_ID); assert.equal(all.filter, null); assert.equal(all.nodes.length, 38);
  assert.ok(all.populations.not_mounted && all.scope_types.documented_board && all.evidence_statuses.hypothesis);
  const q = queryPowerElectronics(s, { component: 'CMP-CTL-002' });
  assert.equal(q.component_role, 'identified_constituent'); assert.equal(q.context_only, false);
  assert.deepEqual(q.branches.map((b) => b.branch_id), [BR]);
  assert.ok(q.relations.every((r) => r.from_node_id === 'pesc_n_u1' || r.to_node_id === 'pesc_n_u1'));
  assert.deepEqual(q.relations.map((r) => r.relation_type).sort(), ['contains', 'integrates', 'integrates', 'integrates', 'integrates', 'integrates', 'integrates']);
  const types = q.nodes.map((n) => n.node_type);
  assert.deepEqual([...new Set(types)].sort(), ['component_reference', 'design_root', 'embedded_function']);
  assert.equal(q.nodes.length, 8);
  for (const n of ['pesc_n_q_stage', 'pesc_n_shunts', 'pesc_n_hs1', 'pesc_n_stlink', 'pesc_n_can_footprints', 'pesc_n_motor']) assert.ok(!q.nodes.some((x) => x.node_id === n), `${n} is not the IC's`);
  for (const n of s.nodes) {
    const a = queryPowerElectronics(s, { node: n.node_id });
    assert.deepEqual(a.branches.map((b) => b.branch_id), [BR]);
    assert.ok(a.relations.every((r) => r.from_node_id === n.node_id || r.to_node_id === n.node_id));
  }
  // A context product (none in version 1) would receive its branch only.
  const ctx = book(); B(ctx)[col('branches', 'context_component_ids')] = '["CMP-CTL-001"]';
  const c = queryPowerElectronics(fromWorkbook(ctx, AT, { componentIds: ids }), { component: 'CMP-CTL-001' });
  assert.equal(c.component_role, 'context_only'); assert.deepEqual(c.nodes, []); assert.deepEqual(c.relations, []);
  assert.throws(() => queryPowerElectronics(s, { component: 'CMP-CTL-003' }), (e) => e.code === 'unknown_component' && e.status === 404);
  assert.throws(() => queryPowerElectronics(s, { node: 'pesc_n_nope' }), (e) => e.code === 'unknown_node' && e.status === 404);
  assert.throws(() => queryPowerElectronics(s, { node: 'ftsc_n_cfg_root' }), (e) => e.status === 400);
  assert.throws(() => queryPowerElectronics(s, { node: 'x y' }), (e) => e.status === 400);
  assert.throws(() => queryPowerElectronics(s, { node: 'pesc_n_u1', component: 'CMP-CTL-002' }), (e) => e.status === 400);
});

test('the page is complete without JavaScript: every node, population, relation, source and limitation is in the HTML', () => {
  const s = snap();
  const { html, description } = renderPowerElectronicsPage(s, { products });
  const e = (v) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  assert.ok(description.length < 320);
  const [b] = s.branches;
  assert.equal(html.split(`id="${b.branch_id}"`).length - 1, 1);
  for (const f of ['name', 'board_identity', 'document_revision', 'ic_document_revision', 'not_universal', 'knowledge_gap', 'qualification_question', 'rights_note', 'applies_to']) assert.ok(html.includes(e(b[f])), f);
  assert.ok(html.includes('href="/components/cmp-ctl-002/"'));
  for (const c of ['cmp-ctl-001', 'cmp-ctl-003']) assert.ok(!html.includes(`/components/${c}/`), `${c} is not linked`);
  for (const n of s.nodes) {
    assert.equal(html.split(`id="${n.node_id}"`).length - 1, 1, `${n.node_id} anchored once`);
    assert.equal(html.split(`data-asc-node="${n.node_id}"`).length - 1, 1, `${n.node_id} has one card`);
    assert.ok(html.includes(`data-asc-node="${n.node_id}" data-population="${n.population}"`), `${n.node_id} population on its card`);
    assert.ok(html.includes(e(n.limitations)), `${n.node_id} limitations`);
    if (n.designators) assert.ok(html.includes(`<code>${e(n.designators)}</code>`), `${n.node_id} designators`);
    for (const q of n.open_questions) assert.ok(html.includes(e(q)));
  }
  // Items not on the default fitted board are marked on their cards.
  for (const n of s.nodes) assert.equal(new RegExp(`pesc-off" href="#${n.node_id}"`).test(html), ['not_mounted', 'open_by_default', 'alternative_configuration', 'external'].includes(n.population), n.node_id);
  for (const r of s.relations) {
    assert.equal(html.split(`id="${r.relation_id}"`).length - 1, 1, `${r.relation_id} anchored once`);
    assert.ok(html.includes(`href="${e(r.source_url)}"`), `${r.relation_id} source`);
    if (r.condition) assert.ok(html.includes(e(r.condition)), `${r.relation_id} condition`);
  }
  for (const k of Object.keys(POPULATIONS)) assert.ok(html.includes(e(POPULATIONS[k].text)), `${k} legend`);
  assert.ok(html.includes(`href="${ACTUATION_PAGE}"`), 'links the actuation pilot');
  assert.ok(html.includes('data-asc-reset') && /data-asc-tools hidden/.test(html), 'reset exists and is hidden without JavaScript');
  assert.doesNotMatch(html, /<script|style="|onclick=|docs\.google|drive\.google/);
  assert.doesNotMatch(html, / — | crucial /i);
  const ids2 = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids2).size, ids2.length, 'no duplicate DOM ids');
});

test('entry links land on the page; the IC back link names its role and designator', () => {
  const s = snap();
  for (const k of ['motion', 'encoder']) assert.equal(entryHref(s, k), PAGE_PATH);
  assert.equal(entryHref(null, 'motion'), null);
  assert.throws(() => entryHref(s, 'energy'), /unknown entry/);
  const map = backlinkTargets(s);
  assert.deepEqual([...map.keys()], ['CMP-CTL-002']);
  assert.deepEqual(map.get('CMP-CTL-002').map((x) => [x.role, x.target]), [['identified_constituent', 'pesc_n_u1']]);
  const link = componentBacklink(map.get('CMP-CTL-002'));
  assert.match(link, new RegExp(`${PAGE_PATH}#pesc_n_u1`));
  assert.match(link, /identified constituent, U1/); assert.doesNotMatch(link, /context only/);
  assert.match(link, /not parts of this IC/);
  assert.equal(componentBacklink(undefined), '');
});

test('the published snapshot, when present, equals the rows and is linked from the generated pages', () => {
  if (!existsSync(new URL(FILE, root))) return;
  const s = read(FILE);
  assert.deepEqual(powerElectronicsProblems(s, { componentIds: ids }), []);
  assert.equal(s.exported_at, AT);
  assert.deepEqual(fromWorkbook(book(), s.exported_at, { componentIds: ids }), s, 'snapshot equals the rows');
  assert.ok(!JSON.stringify(s).match(/docs\.google|drive\.google|spreadsheets\/d\//));
  const page = readFileSync(new URL('components/power-electronics-motor-control-supply-chain/index.html', root), 'utf8');
  for (const n of s.nodes) assert.ok(page.includes(`id="${n.node_id}"`));
  assert.match(page, /<script src="\/assets\/actuation\.js\?v=/);
  const comp = readFileSync(new URL('components/index.html', root), 'utf8');
  assert.ok((comp.match(new RegExp(`href="${PAGE_PATH}"`, 'g')) ?? []).length >= 2, 'motion block and anatomy encoder entries');
  assert.match(comp, /power electronics and motor control supply chain pilot<\/a>\. An evaluation board as its manual documents it/);
  // The existing scalar anatomy links are kept: motor and reducer to actuation, motion to force/torque.
  assert.match(comp, /Where permanent-magnet motor parts come from/); assert.match(comp, /How a six-axis force\/torque sensor measures contact loads/);
  const ic = readFileSync(new URL('components/cmp-ctl-002/index.html', root), 'utf8');
  assert.ok(ic.includes(`${PAGE_PATH}#pesc_n_u1`), 'CMP-CTL-002 back link');
  for (const c of ['cmp-ctl-001', 'cmp-ctl-003']) assert.doesNotMatch(readFileSync(new URL(`components/${c}/index.html`, root), 'utf8'), /power-electronics-motor-control-supply-chain\//, `${c} has no back link`);
  assert.match(readFileSync(new URL('sitemap.xml', root), 'utf8'), /\/components\/power-electronics-motor-control-supply-chain\//);
});

// Current actuation baseline includes the source-reviewed Schaeffler addition (WP-20261210-europe-humanoids).
test('the four earlier supply chain snapshots are unchanged byte for byte', () => {
  assert.equal(sha('data/components/actuation-supply-chain.json'), 'd8c1a3f84c17217bfae9a99d9e9890bcb78848400c98b7ed96c6604024e3f67a');
  assert.equal(sha('data/components/tactile-sensing-supply-chain.json'), 'c6b1a65bc730b9a222580b8af7c0a641cd189e0bdcc49b5c30bf199964a705de');
  assert.equal(sha('data/components/battery-supply-chain.json'), '9965a285f9af26082b65c4c72d5562315b8c1a1a7d1efd853ee2a2e79918dbd6');
  assert.equal(sha('data/components/force-torque-sensing-supply-chain.json'), '40f2296a272a2227435be22bb5b0ea4e9e5574588d864a44bf58315ad4fbe9f1');
});
