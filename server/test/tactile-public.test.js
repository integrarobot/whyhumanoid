import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { tactileProblems, queryTactile, countsOf } from '../src/tactile/contract.js';
import { TACTILE_PATH, readPublicTactile } from '../src/tactile/public.js';
import { ACTUATION_PATH } from '../src/actuation/public.js';
import { setup } from './helpers.js';

const current = () => JSON.parse(readFileSync(new URL('../../data/components/tactile-sensing-supply-chain.json', import.meta.url)));
const actuation = () => JSON.parse(readFileSync(new URL('../../data/components/actuation-supply-chain.json', import.meta.url)));
const response = (x, init = {}) => new Response(typeof x === 'string' ? x : JSON.stringify(x), { headers: { 'content-type': 'application/json' }, ...init });
const unavailable = (f) => assert.rejects(f, (e) => e.status === 503 && e.code === 'atlas_unavailable');
const parse = (r) => JSON.parse(r.content[0].text);
async function connect(ctx) {
  const c = new Client({ name: 'tactile-contract-test', version: '1.0.0' });
  await c.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers)) }) }));
  return c;
}
const API = '/v1/atlases/tactile-sensing-supply-chain';

test('the published snapshot is valid, has no supply hypothesis and keeps context products without parts', () => {
  const s = current();
  assert.deepEqual(tactileProblems(s), []);
  assert.deepEqual(s.counts, countsOf(s));
  assert.ok(s.relations.filter((r) => r.evidence_status === 'hypothesis').every((r) => r.relation_type !== 'documented_supplier_of'));
  assert.ok(s.relations.filter((r) => r.relation_type === 'documented_supplier_of').every((r) => r.evidence_status === 'documented_relationship'));
  for (const b of s.branches) for (const c of b.context_component_ids) assert.ok(!s.nodes.some((n) => n.component_ids.includes(c)));
  assert.ok(!JSON.stringify(s).match(/docs\.google|drive\.google|spreadsheets\/d\//));
});

test('the validator rejects unknown fields, enums, ids, dates, URLs, dangling references and wrong typed ends', () => {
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
    (s) => { s.nodes.find((n) => n.node_type === 'process').component_ids = ['CMP-TAC-001']; },
    (s) => { s.relations[0].to_node_id = 'tsc_n_missing'; },
    (s) => { s.relations[0].evidence_status = 'likely'; },
    (s) => { s.relations.find((r) => r.relation_type === 'substitutes_with').condition = ''; },
    (s) => { s.relations.find((r) => r.relation_type === 'made_by_process').relation_type = 'contains'; },
    (s) => { const r = s.relations.find((x) => x.evidence_status === 'hypothesis'); r.relation_type = 'documented_supplier_of'; },
    (s) => { s.branches[0].entry_node_id = 'tsc_n_print'; },
    (s) => { s.branches[0].context_component_ids = [s.branches[0].reference_component_id]; },
    (s) => { s.branches[0].licence_url = 'https://drive.google.com/x'; },
    (s) => { s.nodes[0].status = 'draft'; },
    (s) => { s.counts.nodes += 1; },
    (s) => { s.nodes[0].name = '<script>'; },
  ];
  for (const mutate of mutations) { const s = current(); mutate(s); assert.ok(tactileProblems(s).length, mutate.toString()); }
  assert.ok(tactileProblems(current(), { componentIds: new Set(['CMP-TAC-001']) }).length, 'unpublished component ids fail');
});

test('the reader fails closed on invalid, redirected, oversized or unavailable snapshots', async () => {
  const s = current();
  const calls = [];
  assert.deepEqual(await readPublicTactile(async (path, init) => { calls.push({ path, init }); return response(s); }), s);
  assert.equal(calls[0].path, TACTILE_PATH); assert.equal(calls[0].init.redirect, 'manual');
  for (const f of [null, async () => { throw new Error('x'); }, async () => response(s, { status: 404 }), async () => new Response('<html>'), async () => response('{'), async () => response({ ...s, private_notes: 'x' }), async () => response(actuation())]) await unavailable(() => readPublicTactile(f));
  await unavailable(() => readPublicTactile(async () => new Response(null, { status: 302, headers: { location: 'https://example.com/' } })));
  await unavailable(() => readPublicTactile(async () => response('x'.repeat(600 * 1024))));
  await unavailable(() => readPublicTactile(() => new Promise(() => {}), { timeoutMs: 10 }));
});

test('HTTP and a real MCP client serve the same snapshot and filters; discovery lists the atlas; actuation is unchanged', async () => {
  const ctx = await setup();
  const s = current();
  ctx.publicFiles.set(TACTILE_PATH, JSON.stringify(s));
  ctx.publicFiles.set(ACTUATION_PATH, JSON.stringify(actuation()));
  const r = await ctx.call('GET', API);
  assert.equal(r.status, 200);
  const whole = await r.json();
  assert.deepEqual(whole, JSON.parse(JSON.stringify(queryTactile(s))));
  for (const k of ['branches', 'nodes', 'relations']) assert.deepEqual(whole[k], s[k]);
  const byNode = await (await ctx.call('GET', `${API}?node=tsc_n_print`)).json();
  assert.equal(byNode.branches.length, 2);
  const byComp = await (await ctx.call('GET', `${API}?component=CMP-TAC-012`)).json();
  assert.equal(byComp.context_only, false);
  const context = await (await ctx.call('GET', `${API}?component=CMP-TAC-002`)).json();
  assert.equal(context.context_only, true); assert.deepEqual(context.nodes, []); assert.deepEqual(context.relations, []);
  assert.equal((await ctx.call('GET', `${API}?node=tsc_n_unknown`)).status, 404);
  assert.equal((await ctx.call('GET', `${API}?component=CMP-ZZZ-999`)).status, 404);
  assert.equal((await ctx.call('GET', `${API}?node=asc_n_gear_cutting`)).status, 400);
  assert.equal((await ctx.call('GET', `${API}?node=tsc_n_print&component=CMP-TAC-001`)).status, 400);
  assert.equal((await ctx.call('GET', `${API}?node=tsc_n_print&node=tsc_n_digit`)).status, 400);
  assert.equal((await ctx.call('GET', `${API}?q=x`)).status, 400);
  const index = await (await ctx.call('GET', '/v1/atlases')).json();
  const entry = index.atlases.find((a) => a.id === 'tactile-sensing-supply-chain');
  assert.deepEqual(entry.collections, ['branches', 'nodes', 'relations']);
  assert.deepEqual(entry.parameters, ['node', 'component']);
  assert.equal(entry.path, API);
  assert.ok(index.atlases.some((a) => a.id === 'actuation-supply-chain'));
  const act = await ctx.call('GET', '/v1/atlases/actuation-supply-chain');
  assert.equal(act.status, 200); assert.equal((await act.json()).atlas, 'actuation-supply-chain');
  const c = await connect(ctx);
  try {
    const tool = (await c.listTools()).tools.find((t) => t.name === 'get_atlas');
    assert.ok(tool.inputSchema.properties.name.enum.includes('tactile-sensing-supply-chain'));
    assert.match(tool.description, /tactile-sensing-supply-chain/);
    assert.match(tool.inputSchema.properties.node.description, /tsc_n_/);
    assert.deepEqual(parse(await c.callTool({ name: 'get_atlas', arguments: { name: 'tactile-sensing-supply-chain' } })), whole);
    assert.deepEqual(parse(await c.callTool({ name: 'get_atlas', arguments: { name: 'tactile-sensing-supply-chain', node: 'tsc_n_print' } })), byNode);
    assert.deepEqual(parse(await c.callTool({ name: 'get_atlas', arguments: { name: 'tactile-sensing-supply-chain', component: 'CMP-TAC-012' } })), byComp);
    assert.deepEqual(parse(await c.callTool({ name: 'get_atlas', arguments: { name: 'tactile-sensing-supply-chain', component: 'CMP-TAC-002' } })), context);
    const unknown = await c.callTool({ name: 'get_atlas', arguments: { name: 'tactile-sensing-supply-chain', node: 'tsc_n_unknown' } });
    assert.equal(unknown.isError, true); assert.deepEqual(parse(unknown), { error: 'unknown_node' });
    const both = await c.callTool({ name: 'get_atlas', arguments: { name: 'tactile-sensing-supply-chain', node: 'tsc_n_print', component: 'CMP-TAC-001' } });
    assert.equal(both.isError, true);
    const prof = await c.callTool({ name: 'get_atlas', arguments: { name: 'tactile-sensing-supply-chain', profile: 'openvla' } });
    assert.equal(prof.isError, true);
    const wrong = await c.callTool({ name: 'get_atlas', arguments: { name: 'manufacturing', node: 'tsc_n_print' } });
    assert.equal(wrong.isError, true);
    // Unknown arguments are rejected, never stripped: the advertised inputSchema says additionalProperties:false.
    const extra = await c.callTool({ name: 'get_atlas', arguments: { name: 'tactile-sensing-supply-chain', extra: 'x' } });
    assert.equal(extra.isError, true); assert.match(extra.content[0].text, /extra|unrecognized/i); assert.ok(!(/"branches"/.test(extra.content[0].text)));
    const extraNode = await c.callTool({ name: 'get_atlas', arguments: { name: 'tactile-sensing-supply-chain', node: 'tsc_n_print', extra: 'x' } });
    assert.equal(extraNode.isError, true);
    assert.equal((await c.callTool({ name: 'get_atlas', arguments: { name: 'actuation-supply-chain', node: 'asc_n_gear_cutting' } })).isError, undefined);
    assert.ok(parse(await c.callTool({ name: 'list_categories', arguments: {} })).atlases.some((a) => a.id === 'tactile-sensing-supply-chain'));
    ctx.publicFiles.set(TACTILE_PATH, JSON.stringify({ ...s, private_notes: 'must never leak' }));
    const failed = await c.callTool({ name: 'get_atlas', arguments: { name: 'tactile-sensing-supply-chain' } });
    assert.equal(failed.isError, true); assert.deepEqual(parse(failed), { error: 'atlas_unavailable' });
    const bad = await ctx.call('GET', API);
    assert.equal(bad.status, 503); assert.ok(!(await bad.text()).includes('must never leak'));
  } finally { await c.close(); }
});
