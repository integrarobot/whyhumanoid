// Evaluated configurations and benchmark evidence events over HTTP and a real MCP client (WH-EVAL3, 7 Dec 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { CONFIGURATIONS_PATH, EVENTS_PATH, readEvaluations, readEvidenceEvents } from '../src/benchmarks/public.js';
import { setup } from './helpers.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const configurations = () => read('data/benchmarks/configurations.json');
const events = () => read('data/benchmarks/evidence-events.json');
const response = (x, init = {}) => new Response(typeof x === 'string' ? x : JSON.stringify(x), { headers: { 'content-type': 'application/json' }, ...init });
const unavailable = (f) => assert.rejects(f, (e) => e.status === 503 && e.code === 'atlas_unavailable');
const parse = (r) => JSON.parse(r.content[0].text);
const RC_I = 'res-robodojo-rc-tier1-astra-inspect-20261122-mean';
const RC_C = 'res-robodojo-rc-tier1-astra-codex-20261122-mean';
const SET_A = 'res-set-bottle-astra-20261125-success';

async function connect(ctx, token) {
  const c = new Client({ name: 'evaluations-test', version: '1.0.0' });
  await c.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: { ...Object.fromEntries(new Headers(init.headers)), ...(token ? { authorization: `Bearer ${token}` } : {}) } }) }));
  return c;
}

test('readers return the validated snapshots and fail closed on private fields, malformed data or upstream errors', async () => {
  const calls = [];
  assert.deepEqual(await readEvaluations(async (path, init) => { calls.push({ path, init }); return response(configurations()); }), configurations());
  assert.equal(calls[0].path, CONFIGURATIONS_PATH);
  assert.equal(calls[0].init.redirect, 'manual');
  assert.deepEqual(await readEvidenceEvents(async () => response(events())), events());
  const bad = [
    (s) => { s.private_notes = 'must never leak'; },
    (s) => { s.results[0].value = '66'; },
    (s) => { s.configurations[0].factors.reasoning_settings.value = 'high'; },
    (s) => { s.configurations[0].factors.robot_embodiment = { basis: 'source_stated', value: null }; },
  ];
  for (const mutate of bad) { const s = configurations(); mutate(s); await unavailable(() => readEvaluations(async () => response(s))); }
  for (const f of [null, async () => { throw new Error('x'); }, async () => response(configurations(), { status: 404 }), async () => new Response('<html>'), async () => new Response(null, { status: 302, headers: { location: 'https://example.com' } })]) await unavailable(() => readEvaluations(f));
  const e = events(); e.milestones[0].private = 1;
  await unavailable(() => readEvidenceEvents(async () => response(e)));
});

test('HTTP and a real MCP client return the same answers; discovery lists both atlases; bad input is bounded', async () => {
  const ctx = await setup();
  ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(configurations()));
  ctx.publicFiles.set(EVENTS_PATH, JSON.stringify(events()));
  const index = await (await ctx.call('GET', '/v1/atlases')).json();
  assert.deepEqual(index.atlases.find((a) => a.id === 'evaluated-configurations').collections, ['protocols', 'configurations', 'comparisons', 'results']);
  assert.ok(index.atlases.some((a) => a.id === 'benchmark-evidence-events'));

  const all = await (await ctx.call('GET', '/v1/atlases/evaluated-configurations')).json();
  assert.equal(all.results.length, configurations().results.length);
  const byCfg = await ctx.call('GET', '/v1/atlases/evaluated-configurations?configuration=cfg-set-astra-codex');
  assert.equal(byCfg.status, 200);
  const cfg = await byCfg.json();
  assert.equal(cfg.results.length, 6);
  const cmp = await (await ctx.call('GET', `/v1/evaluations/compare?a=${RC_I}&b=${RC_C}`)).json();
  assert.equal(cmp.status, 'source_contrast');
  assert.equal(cmp.causal_attribution, null);
  const ev = await (await ctx.call('GET', '/v1/atlases/benchmark-evidence-events?benchmark=bm-robodojo-rc-tier1')).json();
  assert.ok(ev.milestones.length >= 1);

  assert.equal((await ctx.call('GET', '/v1/atlases/evaluated-configurations?protocol=bp-robodojo&result=' + RC_I)).status, 400);
  assert.equal((await ctx.call('GET', '/v1/atlases/evaluated-configurations?sql=1')).status, 400);
  assert.equal((await ctx.call('GET', '/v1/atlases/evaluated-configurations?configuration=cfg-missing')).status, 404);
  assert.equal((await ctx.call('GET', `/v1/evaluations/compare?a=${RC_I}&b=res-missing`)).status, 404);
  assert.equal((await ctx.call('GET', `/v1/evaluations/compare?a=${RC_I}&b=${RC_C}&rank=1`)).status, 400);
  assert.equal((await ctx.call('GET', '/v1/atlases/benchmark-evidence-events?since=2026')).status, 400);
  assert.equal((await ctx.call('GET', '/v1/atlases/evaluated-configurations', { token: 'bad-fixture-token' })).status, 401);

  const c = await connect(ctx);
  try {
    const names = (await c.listTools()).tools.map((t) => t.name);
    for (const n of ['get_evaluated_configurations', 'compare_evaluated_results', 'benchmark_evidence_events']) assert.ok(names.includes(n), n);
    const atlasTool = (await c.listTools()).tools.find((t) => t.name === 'get_atlas');
    assert.ok(atlasTool.inputSchema.properties.name.enum.includes('evaluated-configurations'));
    assert.ok(atlasTool.inputSchema.properties.name.enum.includes('benchmark-evidence-events'));
    assert.deepEqual(parse(await c.callTool({ name: 'get_evaluated_configurations', arguments: { configuration: 'cfg-set-astra-codex' } })), cfg);
    assert.deepEqual(parse(await c.callTool({ name: 'get_atlas', arguments: { name: 'evaluated-configurations' } })), all);
    assert.deepEqual(parse(await c.callTool({ name: 'compare_evaluated_results', arguments: { a: RC_I, b: RC_C } })), cmp);
    assert.deepEqual(parse(await c.callTool({ name: 'benchmark_evidence_events', arguments: { benchmark: 'bm-robodojo-rc-tier1' } })), ev);
    const incompatible = parse(await c.callTool({ name: 'compare_evaluated_results', arguments: { a: RC_C, b: SET_A } }));
    assert.equal(incompatible.status, 'not_comparable');
    const two = await c.callTool({ name: 'get_evaluated_configurations', arguments: { protocol: 'bp-robodojo', result: RC_I } });
    assert.equal(two.isError, true);
    assert.equal(parse(two).error, 'one_filter_only');
    ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify({ ...configurations(), private_notes: 'must never leak' }));
    const failed = await c.callTool({ name: 'compare_evaluated_results', arguments: { a: RC_I, b: RC_C } });
    assert.equal(failed.isError, true);
    assert.deepEqual(parse(failed), { error: 'atlas_unavailable' });
    const http = await ctx.call('GET', '/v1/atlases/evaluated-configurations');
    assert.equal(http.status, 503);
    assert.ok(!(await http.text()).includes('must never leak'));
  } finally { await c.close(); }
});
