import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { actuationProblems, queryActuation, countsOf } from '../src/actuation/contract.js';
import { ACTUATION_PATH, readPublicActuation } from '../src/actuation/public.js';
import { setup } from './helpers.js';

const current = () => JSON.parse(readFileSync(new URL('../../data/components/actuation-supply-chain.json', import.meta.url)));
const response = (x, init = {}) => new Response(typeof x === 'string' ? x : JSON.stringify(x), { headers: { 'content-type': 'application/json' }, ...init });
const unavailable = (f) => assert.rejects(f, (e) => e.status === 503 && e.code === 'atlas_unavailable');
const parse = (r) => JSON.parse(r.content[0].text);
async function connect(ctx) {
  const c = new Client({ name: 'actuation-contract-test', version: '1.0.0' });
  await c.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers)) }) }));
  return c;
}

test('the published snapshot is valid, keeps the three evidence statuses apart and asserts no supply', () => {
  const s = current();
  assert.deepEqual(actuationProblems(s), []);
  assert.deepEqual(s.counts, countsOf(s));
  const ev = new Set(s.relations.map((r) => r.evidence_status));
  for (const k of ['documented_relationship', 'general_dependency', 'hypothesis']) assert.ok(ev.has(k), k);
  assert.ok(s.relations.filter((r) => r.evidence_status === 'hypothesis').every((r) => r.relation_type !== 'documented_supplier_of'));
  assert.ok(s.nodes.filter((n) => ['process', 'equipment', 'part_family'].includes(n.node_type)).every((n) => n.component_ids.length === 0));
  const m = s.metrics.find((x) => x.metric_id === 'asc_m_iea_china_sintered_2024');
  assert.equal(m.value, 94); assert.equal(m.period, '2024'); assert.match(m.limitations, /not a robot-specific/);
  assert.ok(!JSON.stringify(s).match(/docs\.google|drive\.google|spreadsheets\/d\//));
});

test('the validator rejects unknown ids, enums, dates, URLs, dangling references, zero unknowns and supply hypotheses', () => {
  const mutations = [
    (s) => { s.private_notes = 'x'; },
    (s) => { s.nodes[0].node_type = 'supplier'; },
    (s) => { s.nodes[0].node_id = 'node_1'; },
    (s) => { s.nodes.push({ ...s.nodes[0] }); },
    (s) => { s.nodes[0].checked_at = '2026-13-01'; },
    (s) => { s.nodes[0].sources[0].url = 'http://example.com/'; },
    (s) => { s.nodes[0].sources[0].url = 'https://docs.google.com/spreadsheets/d/synthetic'; },
    (s) => { s.nodes[0].component_ids = ['CMP-XYZ-1']; },
    (s) => { s.nodes.find((n) => n.node_type === 'process').component_ids = ['CMP-ACT-001']; },
    (s) => { s.relations[0].to_node_id = 'asc_n_missing'; },
    (s) => { s.relations[0].evidence_status = 'likely'; },
    (s) => { const r = s.relations.find((x) => x.evidence_status === 'hypothesis'); r.relation_type = 'documented_supplier_of'; },
    (s) => { const r = s.relations.find((x) => x.evidence_status === 'general_dependency'); r.relation_type = 'documented_supplier_of'; },
    (s) => { const r = s.relations.find((x) => x.evidence_status === 'general_dependency'); r.source_url = ''; },
    (s) => { s.metrics[0].value = null; },
    (s) => { s.metrics[0].value = 0; s.metrics[0].qualifier = 'not_disclosed'; },
    (s) => { s.metrics[0].metric_kind = 'risk_score'; },
    (s) => { s.branches[0].entry_node_id = 'asc_n_gleason_80ps'; },
    (s) => { s.nodes[0].status = 'draft'; },
    (s) => { s.counts.nodes += 1; },
    (s) => { s.nodes[0].name = '<script>'; },
  ];
  for (const mutate of mutations) { const s = current(); mutate(s); assert.ok(actuationProblems(s).length, mutate.toString()); }
  assert.ok(actuationProblems(current(), { componentIds: new Set(['CMP-ACT-001']) }).length, 'unpublished component ids fail');
});

test('queries return a node or component neighbourhood and reject unknown or combined filters', () => {
  const s = current();
  const all = queryActuation(s);
  assert.equal(all.atlas, 'actuation-supply-chain'); assert.equal(all.nodes.length, s.nodes.length); assert.equal(all.filter, null);
  const n = queryActuation(s, { node: 'asc_n_gear_cutting' });
  assert.ok(n.nodes.some((x) => x.node_id === 'asc_n_gleason_80ps'));
  assert.ok(n.relations.every((r) => r.from_node_id === 'asc_n_gear_cutting' || r.to_node_id === 'asc_n_gear_cutting'));
  const c = queryActuation(s, { component: 'CMP-RED-001' });
  assert.deepEqual(c.filter, { component: 'CMP-RED-001' });
  assert.ok(c.relations.some((r) => r.evidence_status === 'hypothesis'));
  assert.throws(() => queryActuation(s, { node: 'asc_n_nope' }), (e) => e.code === 'unknown_node' && e.status === 404);
  assert.throws(() => queryActuation(s, { component: 'CMP-ZZZ-999' }), (e) => e.code === 'unknown_component' && e.status === 404);
  assert.throws(() => queryActuation(s, { node: 'x y' }), (e) => e.status === 400);
  assert.throws(() => queryActuation(s, { node: 'asc_n_gear_cutting', component: 'CMP-RED-001' }), (e) => e.status === 400);
});

test('the reader fails closed on invalid, redirected, oversized or unavailable snapshots', async () => {
  const s = current();
  const calls = [];
  assert.deepEqual(await readPublicActuation(async (path, init) => { calls.push({ path, init }); return response(s); }), s);
  assert.equal(calls[0].path, ACTUATION_PATH); assert.equal(calls[0].init.redirect, 'manual');
  for (const f of [null, async () => { throw new Error('x'); }, async () => response(s, { status: 404 }), async () => new Response('<html>'), async () => response('{'), async () => response({ ...s, private_notes: 'x' })]) await unavailable(() => readPublicActuation(f));
  await unavailable(() => readPublicActuation(async () => new Response(null, { status: 302, headers: { location: 'https://example.com/' } })));
  await unavailable(() => readPublicActuation(() => new Promise(() => {}), { timeoutMs: 10 }));
});

test('HTTP and a real MCP client serve the same snapshot and filters; discovery lists the atlas', async () => {
  const ctx = await setup();
  const s = current();
  ctx.publicFiles.set(ACTUATION_PATH, JSON.stringify(s));
  const r = await ctx.call('GET', '/v1/atlases/actuation-supply-chain');
  assert.equal(r.status, 200);
  const whole = await r.json();
  assert.deepEqual(whole, JSON.parse(JSON.stringify(queryActuation(s))));
  for (const k of ['branches', 'nodes', 'relations', 'metrics']) assert.deepEqual(whole[k], s[k]);
  const byNode = await (await ctx.call('GET', '/v1/atlases/actuation-supply-chain?node=asc_n_gear_cutting')).json();
  const byComp = await (await ctx.call('GET', '/v1/atlases/actuation-supply-chain?component=CMP-ACT-001')).json();
  assert.equal((await ctx.call('GET', '/v1/atlases/actuation-supply-chain?node=asc_n_unknown')).status, 404);
  assert.equal((await ctx.call('GET', '/v1/atlases/actuation-supply-chain?component=CMP-ZZZ-999')).status, 404);
  assert.equal((await ctx.call('GET', '/v1/atlases/actuation-supply-chain?node=asc_n_gear_cutting&component=CMP-ACT-001')).status, 400);
  assert.equal((await ctx.call('GET', '/v1/atlases/actuation-supply-chain?q=x')).status, 400);
  const index = await (await ctx.call('GET', '/v1/atlases')).json();
  const entry = index.atlases.find((a) => a.id === 'actuation-supply-chain');
  assert.deepEqual(entry.collections, ['branches', 'nodes', 'relations', 'metrics']);
  assert.deepEqual(entry.parameters, ['node', 'component']);
  const c = await connect(ctx);
  try {
    const tool = (await c.listTools()).tools.find((t) => t.name === 'get_atlas');
    assert.ok(tool.inputSchema.properties.name.enum.includes('actuation-supply-chain'));
    assert.ok(tool.inputSchema.properties.node && tool.inputSchema.properties.component);
    assert.match(tool.description, /general dependency/);
    assert.deepEqual(parse(await c.callTool({ name: 'get_atlas', arguments: { name: 'actuation-supply-chain' } })), whole);
    assert.deepEqual(parse(await c.callTool({ name: 'get_atlas', arguments: { name: 'actuation-supply-chain', node: 'asc_n_gear_cutting' } })), byNode);
    assert.deepEqual(parse(await c.callTool({ name: 'get_atlas', arguments: { name: 'actuation-supply-chain', component: 'CMP-ACT-001' } })), byComp);
    const unknown = await c.callTool({ name: 'get_atlas', arguments: { name: 'actuation-supply-chain', node: 'asc_n_unknown' } });
    assert.equal(unknown.isError, true); assert.deepEqual(parse(unknown), { error: 'unknown_node' });
    const wrong = await c.callTool({ name: 'get_atlas', arguments: { name: 'manufacturing', node: 'asc_n_gear_cutting' } });
    assert.equal(wrong.isError, true);
    assert.ok(parse(await c.callTool({ name: 'list_categories', arguments: {} })).atlases.some((a) => a.id === 'actuation-supply-chain'));
    ctx.publicFiles.set(ACTUATION_PATH, JSON.stringify({ ...s, private_notes: 'must never leak' }));
    const failed = await c.callTool({ name: 'get_atlas', arguments: { name: 'actuation-supply-chain' } });
    assert.equal(failed.isError, true); assert.deepEqual(parse(failed), { error: 'atlas_unavailable' });
    const bad = await ctx.call('GET', '/v1/atlases/actuation-supply-chain');
    assert.equal(bad.status, 503); assert.ok(!(await bad.text()).includes('must never leak'));
  } finally { await c.close(); }
});
