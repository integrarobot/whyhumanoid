import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { forceTorqueProblems, queryForceTorque, countsOf } from '../src/force-torque/contract.js';
import { FORCE_TORQUE_PATH, readPublicForceTorque } from '../src/force-torque/public.js';
import { ACTUATION_PATH } from '../src/actuation/public.js';
import { TACTILE_PATH } from '../src/tactile/public.js';
import { BATTERY_PATH } from '../src/battery/public.js';
import { setup } from './helpers.js';

const raw = (p) => readFileSync(new URL(`../../data/components/${p}.json`, import.meta.url), 'utf8');
const file = (p) => JSON.parse(raw(p));
const current = () => file('force-torque-sensing-supply-chain');
const response = (x, init = {}) => new Response(typeof x === 'string' ? x : JSON.stringify(x), { headers: { 'content-type': 'application/json' }, ...init });
const unavailable = (f) => assert.rejects(f, (e) => e.status === 503 && e.code === 'atlas_unavailable');
const parse = (r) => JSON.parse(r.content[0].text);
async function connect(ctx) {
  const c = new Client({ name: 'force-torque-contract-test', version: '1.0.0' });
  await c.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers)) }) }));
  return c;
}
const ID = 'force-torque-sensing-supply-chain';
const API = `/v1/atlases/${ID}`;
const FAMILY_ONLY = 'CMP-FTS-001'; // Mini45: context of the family architecture
const BOTH = 'CMP-FTS-002'; // Mini58 (SI-700-30): context of the family and of the configuration
const OUTSIDE = 'CMP-FTS-003'; // Robotiq FT 300-S: outside the pilot
const PRIOR = { 'actuation-supply-chain': ACTUATION_PATH, 'tactile-sensing-supply-chain': TACTILE_PATH, 'battery-supply-chain': BATTERY_PATH };
const node = (s, id) => s.nodes.find((n) => n.node_id === id);
const branchOfNode = (s, id) => s.branches.find((b) => b.branch_id === node(s, id).branch_id);
// Every returned node comes with its exact branch, and every branch with its scope, identity and rights.
const inScope = (a) => {
  for (const n of a.nodes) assert.ok(a.branches.some((b) => b.branch_id === n.branch_id), `${n.node_id} returned with its branch`);
  for (const b of a.branches) assert.ok(b.scope_type && b.reference_identity && b.rights_note, `${b.branch_id} carries scope, identity and rights`);
};

test('the published snapshot is valid; scopes and levels never mix and context products receive nothing', () => {
  const s = current();
  assert.deepEqual(forceTorqueProblems(s), []);
  assert.deepEqual(s.counts, countsOf(s));
  const branchOf = new Map(s.nodes.map((n) => [n.node_id, n.branch_id]));
  assert.ok(s.relations.every((r) => branchOf.get(r.from_node_id) === branchOf.get(r.to_node_id)));
  for (const b of s.branches) for (const c of b.context_component_ids) assert.ok(!s.nodes.some((n) => n.component_ids.includes(c)));
  assert.ok(s.branches.every((b) => node(s, b.entry_node_id).node_type === 'design_root'));
  for (const n of s.nodes) assert.equal(n.scope_level === 'family', branchOfNode(s, n.node_id).scope_type === 'family_architecture', n.node_id);
  for (const n of s.nodes.filter((x) => x.scope_level === 'serial_specific')) assert.ok(['process', 'data_artifact'].includes(n.node_type), n.node_id);
  assert.ok(!s.branches.some((b) => b.anchor_component_ids.includes(OUTSIDE) || b.context_component_ids.includes(OUTSIDE)));
  assert.ok(!JSON.stringify(s).match(/docs\.google|drive\.google|spreadsheets\/d\//));
});

test('the validator rejects unknown fields, enums, ids, dates, URLs, levels, dangling references, wrong ends and crossed scopes', () => {
  const fam = (s) => s.branches.find((b) => b.scope_type === 'family_architecture');
  const cfg = (s) => s.branches.find((b) => b.scope_type === 'documented_configuration');
  const rel = (s, id) => s.relations.find((r) => r.relation_id === id);
  const mutations = [
    (s) => { s.private_notes = 'x'; },
    (s) => { s.metrics = []; },
    (s) => { s.nodes[0].coefficients = [1, 0, 0]; },
    (s) => { s.nodes[0].node_type = 'supplier'; },
    (s) => { s.nodes[0].node_id = 'node_1'; },
    (s) => { s.nodes.push({ ...s.nodes[0] }); },
    (s) => { s.nodes[0].checked_at = '2026-13-01'; },
    (s) => { s.nodes[0].sources[0].url = 'http://example.com/'; },
    (s) => { s.nodes[0].sources[0].url = 'https://user:secret@example.com/'; },
    (s) => { s.nodes[0].sources[0].revision = ''; },
    (s) => { node(s, 'ftsc_n_fam_body').scope_level = 'illustrated_configuration'; },
    (s) => { node(s, 'ftsc_n_cfg_ifps').scope_level = 'family'; },
    (s) => { node(s, 'ftsc_n_cfg_ifps').scope_level = 'serial_specific'; },
    (s) => { node(s, 'ftsc_n_cfg_convert').component_ids = [BOTH]; },
    (s) => { fam(s).anchor_component_ids = [BOTH]; fam(s).context_component_ids = [FAMILY_ONLY]; },
    (s) => { cfg(s).anchor_component_ids = [BOTH]; },
    (s) => { rel(s, 'ftsc_r_cfg_root_ifps').to_node_id = 'ftsc_n_missing'; },
    (s) => { rel(s, 'ftsc_r_cfg_root_ifps').evidence_status = 'likely'; },
    (s) => { s.branches[0].scope_type = 'commercial_sensor'; },
    (s) => { cfg(s).entry_node_id = 'ftsc_n_cfg_transducer'; },
    (s) => { rel(s, 'ftsc_r_fam_root_body').to_node_id = 'ftsc_n_cfg_ifps'; },
    (s) => { rel(s, 'ftsc_r_cfg_bias_vs_cal').evidence_status = 'general_dependency'; },
    (s) => { rel(s, 'ftsc_r_cfg_bias_vs_cal').source_url = ''; },
    (s) => { s.branches[0].rights_url = 'https://drive.google.com/x'; },
    (s) => { s.branches[0].rights_note = ''; },
    (s) => { s.nodes[0].status = 'draft'; },
    (s) => { s.counts.nodes += 1; },
    (s) => { s.nodes[0].name = '<script>'; },
  ];
  for (const mutate of mutations) { const s = current(); mutate(s); assert.ok(forceTorqueProblems(s).length, mutate.toString()); }
  assert.ok(forceTorqueProblems(current(), { componentIds: new Set([FAMILY_ONLY]) }).length, 'unpublished component ids fail');
});

test('powers: a functional block may power a part (IFPS-1 powers the small transducer); other ends still fail', () => {
  const s = current();
  const r = s.relations.find((x) => x.relation_id === 'ftsc_r_cfg_ifps_transducer');
  assert.equal(r.relation_type, 'powers');
  assert.equal(node(s, r.from_node_id).node_type, 'subassembly');
  assert.equal(node(s, r.to_node_id).node_type, 'part');
  assert.deepEqual(forceTorqueProblems(s), []);
  // Targets are unchanged: still a part, a block or a catalogue product, never equipment, a signal or an operation;
  // a source is still a part, a block or equipment, never an operation, a signal or software.
  for (const [from, to] of [['ftsc_n_cfg_ifps', 'ftsc_n_cfg_host'], ['ftsc_n_cfg_ifps', 'ftsc_n_cfg_channels'], ['ftsc_n_cfg_ifps', 'ftsc_n_cfg_bias'], ['ftsc_n_cfg_bias', 'ftsc_n_cfg_transducer'], ['ftsc_n_cfg_channels', 'ftsc_n_cfg_transducer'], ['ftsc_n_cfg_software', 'ftsc_n_cfg_transducer']]) {
    const x = current();
    Object.assign(x.relations.find((y) => y.relation_id === 'ftsc_r_cfg_ifps_transducer'), { from_node_id: from, to_node_id: to });
    assert.ok(forceTorqueProblems(x).some((p) => /powers/.test(p)), `${from} powers ${to} is rejected`);
  }
});

test('the reader fails closed on invalid, redirected, oversized or unavailable snapshots', async () => {
  const s = current();
  const calls = [];
  assert.deepEqual(await readPublicForceTorque(async (path, init) => { calls.push({ path, init }); return response(s); }), s);
  assert.equal(calls[0].path, FORCE_TORQUE_PATH); assert.equal(calls[0].init.redirect, 'manual');
  for (const f of [null, async () => { throw new Error('x'); }, async () => response(s, { status: 404 }), async () => new Response('<html>'), async () => response('{'), async () => response({ ...s, private_notes: 'x' }), async () => response(file('battery-supply-chain'))]) await unavailable(() => readPublicForceTorque(f));
  await unavailable(() => readPublicForceTorque(async () => new Response(null, { status: 302, headers: { location: 'https://example.com/' } })));
  await unavailable(() => readPublicForceTorque(async () => response('x'.repeat(600 * 1024))));
  await unavailable(() => readPublicForceTorque(() => new Promise(() => {}), { timeoutMs: 10 }));
});

test('HTTP and a real MCP client serve the same snapshot and filters, in scope; discovery lists the atlas; the three earlier pilots are unchanged', async () => {
  const ctx = await setup();
  const s = current();
  ctx.publicFiles.set(FORCE_TORQUE_PATH, raw(ID));
  for (const [id, path] of Object.entries(PRIOR)) ctx.publicFiles.set(path, raw(id));
  const r = await ctx.call('GET', API);
  assert.equal(r.status, 200);
  const whole = await r.json();
  assert.deepEqual(whole, JSON.parse(JSON.stringify(queryForceTorque(s))));
  for (const k of ['branches', 'nodes', 'relations']) assert.deepEqual(whole[k], s[k]);
  assert.deepEqual(Object.keys(whole.scope_levels), ['family', 'illustrated_configuration', 'serial_specific']);
  inScope(whole);
  const byNode = await (await ctx.call('GET', `${API}?node=ftsc_n_cfg_bias`)).json();
  inScope(byNode);
  assert.deepEqual(byNode.branches.map((b) => b.branch_id), ['ftsc_b_daq_fig21']);
  assert.ok(byNode.relations.some((x) => x.relation_id === 'ftsc_r_cfg_bias_channels' && x.relation_type === 'applies_to' && x.to_node_id === 'ftsc_n_cfg_channels'));
  const fam = await (await ctx.call('GET', `${API}?node=ftsc_n_fam_cable`)).json();
  inScope(fam);
  assert.deepEqual(fam.branches.map((b) => b.branch_id), ['ftsc_b_ati_family']);
  // Context products: their branches only, never a node or a relation.
  const both = await (await ctx.call('GET', `${API}?component=${BOTH}`)).json();
  assert.equal(both.component_role, 'context_only'); assert.equal(both.context_only, true);
  assert.deepEqual(both.nodes, []); assert.deepEqual(both.relations, []);
  assert.deepEqual(both.branches.map((b) => b.branch_id), ['ftsc_b_ati_family', 'ftsc_b_daq_fig21']);
  const one = await (await ctx.call('GET', `${API}?component=${FAMILY_ONLY}`)).json();
  assert.equal(one.component_role, 'context_only'); assert.deepEqual(one.nodes, []); assert.deepEqual(one.relations, []);
  assert.deepEqual(one.branches.map((b) => b.branch_id), ['ftsc_b_ati_family']);
  const outside = await ctx.call('GET', `${API}?component=${OUTSIDE}`);
  assert.equal(outside.status, 404); assert.deepEqual(await outside.json(), { error: 'unknown_component' });
  assert.equal((await ctx.call('GET', `${API}?node=ftsc_n_unknown`)).status, 404);
  assert.equal((await ctx.call('GET', `${API}?component=CMP-ZZZ-999`)).status, 404);
  assert.equal((await ctx.call('GET', `${API}?node=bsc_n_bms_ic`)).status, 400);
  assert.equal((await ctx.call('GET', `${API}?node=ftsc_n_cfg_bias&component=${BOTH}`)).status, 400);
  assert.equal((await ctx.call('GET', `${API}?node=ftsc_n_cfg_bias&node=ftsc_n_cfg_convert`)).status, 400);
  assert.equal((await ctx.call('GET', `${API}?q=x`)).status, 400);
  const index = await (await ctx.call('GET', '/v1/atlases')).json();
  const entry = index.atlases.find((a) => a.id === ID);
  assert.deepEqual(entry.collections, ['branches', 'nodes', 'relations']);
  assert.deepEqual(entry.parameters, ['node', 'component']);
  assert.equal(entry.path, API);
  // The three earlier pilots answer exactly as their own snapshots do.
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
    assert.match(tool.description, /force-torque-sensing-supply-chain/);
    assert.match(tool.inputSchema.properties.node.description, /ftsc_n_/);
    assert.match(tool.inputSchema.properties.component.description, /force-torque-sensing-supply-chain/);
    assert.equal(tool.inputSchema.additionalProperties, false);
    const call = (args) => c.callTool({ name: 'get_atlas', arguments: { name: ID, ...args } });
    assert.deepEqual(parse(await call({})), whole);
    assert.deepEqual(parse(await call({ node: 'ftsc_n_cfg_bias' })), byNode);
    assert.deepEqual(parse(await call({ component: BOTH })), both);
    assert.deepEqual(parse(await call({ component: FAMILY_ONLY })), one);
    const unknown = await call({ node: 'ftsc_n_unknown' });
    assert.equal(unknown.isError, true); assert.deepEqual(parse(unknown), { error: 'unknown_node' });
    const out = await call({ component: OUTSIDE });
    assert.equal(out.isError, true); assert.deepEqual(parse(out), { error: 'unknown_component' });
    assert.equal((await call({ node: 'ftsc_n_cfg_bias', component: BOTH })).isError, true);
    assert.equal((await call({ profile: 'openvla' })).isError, true);
    assert.equal((await call({ program: 'x' })).isError, true);
    assert.equal((await c.callTool({ name: 'get_atlas', arguments: { name: 'manufacturing', node: 'ftsc_n_cfg_bias' } })).isError, true);
    // Unknown arguments are rejected, never stripped, with or without a filter.
    for (const args of [{ extra: 'x' }, { node: 'ftsc_n_cfg_bias', extra: 'x' }, { component: BOTH, extra: 'x' }]) {
      const x = await call(args);
      assert.equal(x.isError, true); assert.ok(!(/"branches"/.test(x.content[0].text)), JSON.stringify(args));
    }
    for (const id of Object.keys(PRIOR)) assert.deepEqual(parse(await c.callTool({ name: 'get_atlas', arguments: { name: id } })), priorHttp[id]);
    assert.ok(parse(await c.callTool({ name: 'list_categories', arguments: {} })).atlases.some((a) => a.id === ID));
    ctx.publicFiles.set(FORCE_TORQUE_PATH, JSON.stringify({ ...s, private_notes: 'must never leak' }));
    const failed = await call({});
    assert.equal(failed.isError, true); assert.deepEqual(parse(failed), { error: 'atlas_unavailable' });
    const bad = await ctx.call('GET', API);
    assert.equal(bad.status, 503); assert.ok(!(await bad.text()).includes('must never leak'));
  } finally { await c.close(); }
});
