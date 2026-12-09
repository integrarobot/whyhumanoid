import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { batteryProblems, queryBattery, countsOf } from '../src/battery/contract.js';
import { BATTERY_PATH, readPublicBattery } from '../src/battery/public.js';
import { ACTUATION_PATH } from '../src/actuation/public.js';
import { TACTILE_PATH } from '../src/tactile/public.js';
import { setup } from './helpers.js';

const file = (p) => JSON.parse(readFileSync(new URL(`../../data/components/${p}.json`, import.meta.url)));
const current = () => file('battery-supply-chain');
const response = (x, init = {}) => new Response(typeof x === 'string' ? x : JSON.stringify(x), { headers: { 'content-type': 'application/json' }, ...init });
const unavailable = (f) => assert.rejects(f, (e) => e.status === 503 && e.code === 'atlas_unavailable');
const parse = (r) => JSON.parse(r.content[0].text);
async function connect(ctx) {
  const c = new Client({ name: 'battery-contract-test', version: '1.0.0' });
  await c.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers)) }) }));
  return c;
}
const API = '/v1/atlases/battery-supply-chain';
const IC = 'CMP-PWR-002';
const CONTEXT = 'CMP-PWR-001';
// Every returned node comes with its exact branch, and every branch with its scope, identity and rights.
const inScope = (a) => {
  for (const n of a.nodes) assert.ok(a.branches.some((b) => b.branch_id === n.branch_id), `${n.node_id} returned with its branch`);
  for (const b of a.branches) assert.ok(b.scope_type && b.reference_identity && b.rights_note, `${b.branch_id} carries scope, identity and rights`);
};

test('the published snapshot is valid; scopes never mix and context products receive nothing', () => {
  const s = current();
  assert.deepEqual(batteryProblems(s), []);
  assert.deepEqual(s.counts, countsOf(s));
  const branchOf = new Map(s.nodes.map((n) => [n.node_id, n.branch_id]));
  assert.ok(s.relations.every((r) => branchOf.get(r.from_node_id) === branchOf.get(r.to_node_id)));
  for (const b of s.branches) for (const c of b.context_component_ids) assert.ok(!s.nodes.some((n) => n.component_ids.includes(c)));
  assert.ok(s.branches.every((b) => s.nodes.find((n) => n.node_id === b.entry_node_id).node_type === 'design_root'));
  assert.ok(!JSON.stringify(s).match(/docs\.google|drive\.google|spreadsheets\/d\//));
});

test('the validator rejects unknown fields, enums, ids, dates, URLs, dangling references, wrong ends and crossed scopes', () => {
  const ic = (s) => s.nodes.find((n) => n.node_type === 'component_reference');
  const arch = (s) => s.branches.find((b) => b.scope_type === 'illustrative_architecture');
  const mutations = [
    (s) => { s.private_notes = 'x'; },
    (s) => { s.metrics = []; },
    (s) => { s.nodes[0].node_type = 'supplier'; },
    (s) => { s.nodes[0].node_id = 'node_1'; },
    (s) => { s.nodes.push({ ...s.nodes[0] }); },
    (s) => { s.nodes[0].checked_at = '2026-13-01'; },
    (s) => { s.nodes[0].sources[0].url = 'http://example.com/'; },
    (s) => { s.nodes[0].sources[0].url = 'https://user:secret@example.com/'; },
    (s) => { s.nodes[0].sources[0].revision = ''; },
    (s) => { s.nodes.find((n) => n.node_type === 'process').component_ids = [IC]; },
    (s) => { s.relations[0].to_node_id = 'bsc_n_missing'; },
    (s) => { s.relations[0].evidence_status = 'likely'; },
    (s) => { s.branches[0].scope_type = 'commercial_pack'; },
    (s) => { s.branches.find((b) => b.scope_type === 'reference_design').entry_node_id = ic(s).node_id; },
    (s) => { arch(s).anchor_component_ids = [CONTEXT]; },
    (s) => { const a = arch(s); s.nodes.find((n) => n.branch_id === a.branch_id && n.node_type === 'part').designators = 'C1'; },
    (s) => { const r = s.relations.find((x) => x.relation_type === 'contains' && x.to_node_id !== ic(s).node_id && s.nodes.find((n) => n.node_id === x.from_node_id).branch_id === ic(s).branch_id); r.from_node_id = ic(s).node_id; },
    (s) => { const a = arch(s); const n = s.nodes.find((x) => x.branch_id !== a.branch_id && x.node_type === 'part'); s.relations.find((r) => s.nodes.find((x) => x.node_id === r.from_node_id).branch_id === a.branch_id).to_node_id = n.node_id; },
    (s) => { s.relations.find((r) => r.relation_type === 'does_not_provide').evidence_status = 'hypothesis'; },
    (s) => { s.branches[0].rights_url = 'https://drive.google.com/x'; },
    (s) => { s.nodes[0].status = 'draft'; },
    (s) => { s.counts.nodes += 1; },
    (s) => { s.nodes[0].name = '<script>'; },
  ];
  for (const mutate of mutations) { const s = current(); mutate(s); assert.ok(batteryProblems(s).length, mutate.toString()); }
  assert.ok(batteryProblems(current(), { componentIds: new Set([IC]) }).length, 'unpublished component ids fail');
});

test('the reader fails closed on invalid, redirected, oversized or unavailable snapshots', async () => {
  const s = current();
  const calls = [];
  assert.deepEqual(await readPublicBattery(async (path, init) => { calls.push({ path, init }); return response(s); }), s);
  assert.equal(calls[0].path, BATTERY_PATH); assert.equal(calls[0].init.redirect, 'manual');
  for (const f of [null, async () => { throw new Error('x'); }, async () => response(s, { status: 404 }), async () => new Response('<html>'), async () => response('{'), async () => response({ ...s, private_notes: 'x' }), async () => response(file('tactile-sensing-supply-chain'))]) await unavailable(() => readPublicBattery(f));
  await unavailable(() => readPublicBattery(async () => new Response(null, { status: 302, headers: { location: 'https://example.com/' } })));
  await unavailable(() => readPublicBattery(async () => response('x'.repeat(600 * 1024))));
  await unavailable(() => readPublicBattery(() => new Promise(() => {}), { timeoutMs: 10 }));
});

test('HTTP and a real MCP client serve the same snapshot and filters, in scope; discovery lists the atlas; actuation and tactile are unchanged', async () => {
  const ctx = await setup();
  const s = current();
  ctx.publicFiles.set(BATTERY_PATH, JSON.stringify(s));
  ctx.publicFiles.set(ACTUATION_PATH, JSON.stringify(file('actuation-supply-chain')));
  ctx.publicFiles.set(TACTILE_PATH, JSON.stringify(file('tactile-sensing-supply-chain')));
  const r = await ctx.call('GET', API);
  assert.equal(r.status, 200);
  const whole = await r.json();
  assert.deepEqual(whole, JSON.parse(JSON.stringify(queryBattery(s))));
  for (const k of ['branches', 'nodes', 'relations']) assert.deepEqual(whole[k], s[k]);
  inScope(whole);
  const icNode = s.nodes.find((n) => n.component_ids.includes(IC));
  const generic = s.nodes.find((n) => s.branches.find((b) => b.branch_id === n.branch_id).scope_type === 'illustrative_architecture' && n.node_type !== 'design_root');
  const byNode = await (await ctx.call('GET', `${API}?node=${generic.node_id}`)).json();
  inScope(byNode); assert.deepEqual(byNode.branches.map((b) => b.branch_id), [generic.branch_id]);
  const byComp = await (await ctx.call('GET', `${API}?component=${IC}`)).json();
  inScope(byComp);
  assert.equal(byComp.component_role, 'identified_constituent'); assert.equal(byComp.context_only, false);
  assert.deepEqual(byComp.branches.map((b) => b.branch_id), [icNode.branch_id]);
  assert.ok(byComp.relations.every((x) => x.from_node_id === icNode.node_id || x.to_node_id === icNode.node_id));
  assert.ok(!byComp.relations.some((x) => x.relation_type === 'contains' && x.from_node_id === icNode.node_id));
  const context = await (await ctx.call('GET', `${API}?component=${CONTEXT}`)).json();
  assert.equal(context.component_role, 'context_only'); assert.equal(context.context_only, true);
  assert.deepEqual(context.nodes, []); assert.deepEqual(context.relations, []); assert.equal(context.branches.length, 1);
  assert.equal((await ctx.call('GET', `${API}?node=bsc_n_unknown`)).status, 404);
  assert.equal((await ctx.call('GET', `${API}?component=CMP-ZZZ-999`)).status, 404);
  assert.equal((await ctx.call('GET', `${API}?node=tsc_n_print`)).status, 400);
  assert.equal((await ctx.call('GET', `${API}?node=${generic.node_id}&component=${IC}`)).status, 400);
  assert.equal((await ctx.call('GET', `${API}?node=${generic.node_id}&node=${icNode.node_id}`)).status, 400);
  assert.equal((await ctx.call('GET', `${API}?q=x`)).status, 400);
  const index = await (await ctx.call('GET', '/v1/atlases')).json();
  const entry = index.atlases.find((a) => a.id === 'battery-supply-chain');
  assert.deepEqual(entry.collections, ['branches', 'nodes', 'relations']);
  assert.deepEqual(entry.parameters, ['node', 'component']);
  assert.equal(entry.path, API);
  for (const id of ['actuation-supply-chain', 'tactile-sensing-supply-chain']) {
    assert.ok(index.atlases.some((a) => a.id === id));
    const x = await ctx.call('GET', `/v1/atlases/${id}`);
    assert.equal(x.status, 200); assert.equal((await x.json()).atlas, id);
  }
  const c = await connect(ctx);
  try {
    const tool = (await c.listTools()).tools.find((t) => t.name === 'get_atlas');
    assert.ok(tool.inputSchema.properties.name.enum.includes('battery-supply-chain'));
    assert.match(tool.description, /battery-supply-chain/);
    assert.match(tool.inputSchema.properties.node.description, /bsc_n_/);
    assert.equal(tool.inputSchema.additionalProperties, false);
    const call = (args) => c.callTool({ name: 'get_atlas', arguments: { name: 'battery-supply-chain', ...args } });
    assert.deepEqual(parse(await call({})), whole);
    assert.deepEqual(parse(await call({ node: generic.node_id })), byNode);
    assert.deepEqual(parse(await call({ component: IC })), byComp);
    assert.deepEqual(parse(await call({ component: CONTEXT })), context);
    const unknown = await call({ node: 'bsc_n_unknown' });
    assert.equal(unknown.isError, true); assert.deepEqual(parse(unknown), { error: 'unknown_node' });
    assert.equal((await call({ node: generic.node_id, component: IC })).isError, true);
    assert.equal((await call({ profile: 'openvla' })).isError, true);
    assert.equal((await call({ program: 'x' })).isError, true);
    assert.equal((await c.callTool({ name: 'get_atlas', arguments: { name: 'manufacturing', node: generic.node_id } })).isError, true);
    // Unknown arguments are rejected, never stripped, with or without a filter.
    for (const args of [{ extra: 'x' }, { node: generic.node_id, extra: 'x' }, { component: CONTEXT, extra: 'x' }]) {
      const x = await call(args);
      assert.equal(x.isError, true); assert.ok(!(/"branches"/.test(x.content[0].text)), JSON.stringify(args));
    }
    assert.equal((await c.callTool({ name: 'get_atlas', arguments: { name: 'actuation-supply-chain', node: 'asc_n_gear_cutting' } })).isError, undefined);
    assert.equal((await c.callTool({ name: 'get_atlas', arguments: { name: 'tactile-sensing-supply-chain', node: 'tsc_n_print' } })).isError, undefined);
    assert.ok(parse(await c.callTool({ name: 'list_categories', arguments: {} })).atlases.some((a) => a.id === 'battery-supply-chain'));
    ctx.publicFiles.set(BATTERY_PATH, JSON.stringify({ ...s, private_notes: 'must never leak' }));
    const failed = await call({});
    assert.equal(failed.isError, true); assert.deepEqual(parse(failed), { error: 'atlas_unavailable' });
    const bad = await ctx.call('GET', API);
    assert.equal(bad.status, 503); assert.ok(!(await bad.text()).includes('must never leak'));
  } finally { await c.close(); }
});
