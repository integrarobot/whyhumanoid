import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { powerElectronicsProblems, queryPowerElectronics, countsOf } from '../src/power-electronics/contract.js';
import { POWER_ELECTRONICS_PATH, readPublicPowerElectronics } from '../src/power-electronics/public.js';
import { ACTUATION_PATH } from '../src/actuation/public.js';
import { TACTILE_PATH } from '../src/tactile/public.js';
import { BATTERY_PATH } from '../src/battery/public.js';
import { FORCE_TORQUE_PATH } from '../src/force-torque/public.js';
import { setup } from './helpers.js';

const raw = (p) => readFileSync(new URL(`../../data/components/${p}.json`, import.meta.url), 'utf8');
const file = (p) => JSON.parse(raw(p));
const current = () => file('power-electronics-motor-control-supply-chain');
const response = (x, init = {}) => new Response(typeof x === 'string' ? x : JSON.stringify(x), { headers: { 'content-type': 'application/json' }, ...init });
const unavailable = (f) => assert.rejects(f, (e) => e.status === 503 && e.code === 'atlas_unavailable');
const parse = (r) => JSON.parse(r.content[0].text);
async function connect(ctx) {
  const c = new Client({ name: 'power-electronics-contract-test', version: '1.0.0' });
  await c.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers)) }) }));
  return c;
}
const ID = 'power-electronics-motor-control-supply-chain';
const API = `/v1/atlases/${ID}`;
const IC = 'CMP-CTL-002'; // STSPIN32G4: identified as U1 on the documented board
const UNUSED = ['CMP-CTL-001', 'CMP-CTL-003'];
const PRIOR = { 'actuation-supply-chain': ACTUATION_PATH, 'tactile-sensing-supply-chain': TACTILE_PATH, 'battery-supply-chain': BATTERY_PATH, 'force-torque-sensing-supply-chain': FORCE_TORQUE_PATH };
const node = (s, id) => s.nodes.find((n) => n.node_id === id);
const rel = (s, id) => s.relations.find((r) => r.relation_id === id);
const inScope = (a) => {
  for (const n of a.nodes) assert.ok(a.branches.some((b) => b.branch_id === n.branch_id), `${n.node_id} returned with its branch`);
  for (const b of a.branches) assert.ok(b.scope_type && b.board_identity && b.rights_note, `${b.branch_id} carries scope, identity and rights`);
};

test('the published snapshot is valid; unfitted, open and alternative items are never installed; the IC holds only its functions', () => {
  const s = current();
  assert.deepEqual(powerElectronicsProblems(s), []);
  assert.deepEqual(s.counts, countsOf(s));
  assert.ok(s.branches.every((b) => node(s, b.entry_node_id).node_type === 'design_root'));
  const off = new Set(s.nodes.filter((n) => ['not_mounted', 'open_by_default', 'alternative_configuration'].includes(n.population)).map((n) => n.node_id));
  assert.equal(off.size, 3);
  for (const r of s.relations) if (off.has(r.from_node_id) || off.has(r.to_node_id)) assert.ok(['predisposed_for', 'configures', 'alternative_to', 'distinct_from'].includes(r.relation_type), r.relation_id);
  for (const r of s.relations.filter((x) => x.from_node_id === 'pesc_n_u1')) assert.ok(['integrates', 'distinct_from'].includes(r.relation_type), r.relation_id);
  for (const c of UNUSED) assert.ok(!JSON.stringify(s).includes(c));
  assert.ok(!JSON.stringify(s).match(/docs\.google|drive\.google|spreadsheets\/d\//));
});

test('the validator rejects unknown fields, enums, ids, dates, URLs, populations, dangling references, wrong ends and installed unfitted items', () => {
  const mutations = [
    (s) => { s.private_notes = 'x'; },
    (s) => { s.ratings = []; },
    (s) => { s.nodes[0].current_rating = '10'; },
    (s) => { s.nodes[0].node_type = 'supplier'; },
    (s) => { s.nodes[0].node_id = 'node_1'; },
    (s) => { s.nodes.push({ ...s.nodes[0] }); },
    (s) => { s.nodes[0].checked_at = '2026-13-01'; },
    (s) => { s.nodes[0].sources[0].url = 'http://example.com/'; },
    (s) => { s.nodes[0].sources[0].url = 'https://user:secret@example.com/'; },
    (s) => { s.nodes[0].sources[0].revision = ''; },
    (s) => { node(s, 'pesc_n_emb_mcu').population = 'fitted'; },
    (s) => { node(s, 'pesc_n_emb_mcu').designators = 'U1'; },
    (s) => { node(s, 'pesc_n_shunts').population = 'installed'; },
    (s) => { node(s, 'pesc_n_q_stage').component_ids = [IC]; },
    (s) => { rel(s, 'pesc_r_board_can').relation_type = 'contains'; },
    (s) => { rel(s, 'pesc_r_board_j2').relation_type = 'contains'; },
    (s) => { rel(s, 'pesc_r_board_three').to_node_id = 'pesc_n_single_shunt'; },
    (s) => { rel(s, 'pesc_r_can_fdcan').relation_type = 'feeds'; },
    (s) => { Object.assign(rel(s, 'pesc_r_u1_mcu'), { relation_type: 'contains', to_node_id: 'pesc_n_q_stage' }); },
    (s) => { rel(s, 'pesc_r_comp_tim1').condition = ''; },
    (s) => { rel(s, 'pesc_r_comp_fw').evidence_status = 'general_dependency'; },
    (s) => { rel(s, 'pesc_r_board_u1').to_node_id = 'pesc_n_missing'; },
    (s) => { rel(s, 'pesc_r_board_u1').evidence_status = 'likely'; },
    (s) => { s.branches[0].scope_type = 'robot_drive'; },
    (s) => { s.branches[0].entry_node_id = 'pesc_n_u1'; },
    (s) => { s.branches[0].rights_url = 'https://drive.google.com/x'; },
    (s) => { s.branches[0].rights_note = ''; },
    (s) => { s.nodes[0].status = 'draft'; },
    (s) => { s.counts.nodes += 1; },
    (s) => { s.nodes[0].name = '<script>'; },
  ];
  for (const mutate of mutations) { const s = current(); mutate(s); assert.ok(powerElectronicsProblems(s).length, mutate.toString()); }
  assert.ok(powerElectronicsProblems(current(), { componentIds: new Set(UNUSED) }).length, 'unpublished component ids fail');
});

test('the reader fails closed on invalid, redirected, oversized or unavailable snapshots', async () => {
  const s = current();
  const calls = [];
  assert.deepEqual(await readPublicPowerElectronics(async (path, init) => { calls.push({ path, init }); return response(s); }), s);
  assert.equal(calls[0].path, POWER_ELECTRONICS_PATH); assert.equal(calls[0].init.redirect, 'manual');
  for (const f of [null, async () => { throw new Error('x'); }, async () => response(s, { status: 404 }), async () => new Response('<html>'), async () => response('{'), async () => response({ ...s, private_notes: 'x' }), async () => response(file('force-torque-sensing-supply-chain'))]) await unavailable(() => readPublicPowerElectronics(f));
  await unavailable(() => readPublicPowerElectronics(async () => new Response(null, { status: 302, headers: { location: 'https://example.com/' } })));
  await unavailable(() => readPublicPowerElectronics(async () => response('x'.repeat(600 * 1024))));
  await unavailable(() => readPublicPowerElectronics(() => new Promise(() => {}), { timeoutMs: 10 }));
});

test('HTTP and a real MCP client serve the same snapshot and filters; the IC query keeps its board-level role; discovery lists the atlas; the four earlier pilots are unchanged', async () => {
  const ctx = await setup();
  const s = current();
  ctx.publicFiles.set(POWER_ELECTRONICS_PATH, raw(ID));
  for (const [id, path] of Object.entries(PRIOR)) ctx.publicFiles.set(path, raw(id));
  const r = await ctx.call('GET', API);
  assert.equal(r.status, 200);
  const whole = await r.json();
  assert.deepEqual(whole, JSON.parse(JSON.stringify(queryPowerElectronics(s))));
  for (const k of ['branches', 'nodes', 'relations']) assert.deepEqual(whole[k], s[k]);
  assert.deepEqual(Object.keys(whole.populations), ['system', 'fitted', 'not_mounted', 'open_by_default', 'embedded_in_ic', 'firmware_dependent', 'alternative_configuration', 'external']);
  inScope(whole);
  const byNode = await (await ctx.call('GET', `${API}?node=pesc_n_emb_comparators`)).json();
  inScope(byNode);
  assert.ok(byNode.relations.some((x) => x.relation_id === 'pesc_r_comp_tim1' && x.relation_type === 'can_stop' && x.condition));
  assert.ok(byNode.relations.some((x) => x.relation_id === 'pesc_r_comp_fw' && x.relation_type === 'enabled_by'));
  // The IC: its node on the board, the board, and the functions it integrates; never the board's other parts.
  const ic = await (await ctx.call('GET', `${API}?component=${IC}`)).json();
  inScope(ic);
  assert.equal(ic.component_role, 'identified_constituent'); assert.equal(ic.context_only, false);
  assert.deepEqual([...new Set(ic.nodes.map((n) => n.node_type))].sort(), ['component_reference', 'design_root', 'embedded_function']);
  assert.ok(ic.relations.every((x) => x.from_node_id === 'pesc_n_u1' || x.to_node_id === 'pesc_n_u1'));
  for (const id of ['pesc_n_q_stage', 'pesc_n_shunts', 'pesc_n_hs1', 'pesc_n_stlink']) assert.ok(!ic.nodes.some((n) => n.node_id === id), id);
  for (const c of UNUSED) {
    const x = await ctx.call('GET', `${API}?component=${c}`);
    assert.equal(x.status, 404); assert.deepEqual(await x.json(), { error: 'unknown_component' });
  }
  assert.equal((await ctx.call('GET', `${API}?node=pesc_n_unknown`)).status, 404);
  assert.equal((await ctx.call('GET', `${API}?component=CMP-ZZZ-999`)).status, 404);
  assert.equal((await ctx.call('GET', `${API}?node=ftsc_n_cfg_bias`)).status, 400);
  assert.equal((await ctx.call('GET', `${API}?node=pesc_n_u1&component=${IC}`)).status, 400);
  assert.equal((await ctx.call('GET', `${API}?node=pesc_n_u1&node=pesc_n_board`)).status, 400);
  assert.equal((await ctx.call('GET', `${API}?q=x`)).status, 400);
  const index = await (await ctx.call('GET', '/v1/atlases')).json();
  const entry = index.atlases.find((a) => a.id === ID);
  assert.deepEqual(entry.collections, ['branches', 'nodes', 'relations']);
  assert.deepEqual(entry.parameters, ['node', 'component']);
  assert.equal(entry.path, API);
  const priorHttp = {};
  for (const id of Object.keys(PRIOR)) {
    assert.ok(index.atlases.some((a) => a.id === id));
    const x = await ctx.call('GET', `/v1/atlases/${id}`);
    assert.equal(x.status, 200);
    priorHttp[id] = await x.json();
    const snap = file(id);
    assert.equal(priorHttp[id].atlas, id);
    for (const k of ['branches', 'nodes', 'relations']) assert.deepEqual(priorHttp[id][k], snap[k]);
  }
  const c = await connect(ctx);
  try {
    const tool = (await c.listTools()).tools.find((t) => t.name === 'get_atlas');
    assert.ok(tool.inputSchema.properties.name.enum.includes(ID));
    assert.match(tool.description, /power-electronics-motor-control-supply-chain/);
    assert.match(tool.inputSchema.properties.node.description, /pesc_n_/);
    assert.match(tool.inputSchema.properties.component.description, /power-electronics-motor-control-supply-chain/);
    assert.equal(tool.inputSchema.additionalProperties, false);
    const call = (args) => c.callTool({ name: 'get_atlas', arguments: { name: ID, ...args } });
    assert.deepEqual(parse(await call({})), whole);
    assert.deepEqual(parse(await call({ node: 'pesc_n_emb_comparators' })), byNode);
    assert.deepEqual(parse(await call({ component: IC })), ic);
    const unknown = await call({ node: 'pesc_n_unknown' });
    assert.equal(unknown.isError, true); assert.deepEqual(parse(unknown), { error: 'unknown_node' });
    const out = await call({ component: UNUSED[0] });
    assert.equal(out.isError, true); assert.deepEqual(parse(out), { error: 'unknown_component' });
    assert.equal((await call({ node: 'pesc_n_u1', component: IC })).isError, true);
    assert.equal((await call({ profile: 'openvla' })).isError, true);
    assert.equal((await call({ program: 'x' })).isError, true);
    assert.equal((await c.callTool({ name: 'get_atlas', arguments: { name: 'manufacturing', node: 'pesc_n_u1' } })).isError, true);
    for (const args of [{ extra: 'x' }, { node: 'pesc_n_u1', extra: 'x' }, { component: IC, extra: 'x' }]) {
      const x = await call(args);
      assert.equal(x.isError, true); assert.ok(!(/"branches"/.test(x.content[0].text)), JSON.stringify(args));
    }
    for (const id of Object.keys(PRIOR)) assert.deepEqual(parse(await c.callTool({ name: 'get_atlas', arguments: { name: id } })), priorHttp[id]);
    assert.ok(parse(await c.callTool({ name: 'list_categories', arguments: {} })).atlases.some((a) => a.id === ID));
    ctx.publicFiles.set(POWER_ELECTRONICS_PATH, JSON.stringify({ ...s, private_notes: 'must never leak' }));
    const failed = await call({});
    assert.equal(failed.isError, true); assert.deepEqual(parse(failed), { error: 'atlas_unavailable' });
    const bad = await ctx.call('GET', API);
    assert.equal(bad.status, 503); assert.ok(!(await bad.text()).includes('must never leak'));
  } finally { await c.close(); }
});
