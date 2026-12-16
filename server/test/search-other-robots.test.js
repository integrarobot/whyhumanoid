import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { setup, fixtureWorkbook, signIn, sendWebhook, subscriptionEvent } from './helpers.js';
import { DATASETS_BY_ID } from '../src/datasets.js';
import { contentHash, snapshotContent } from '../src/other-robots/atlas.js';
import { OTHER_ROBOTS_PATH } from '../src/other-robots/public.js';
import { createRegistry, runTool } from '../src/planner/assistant/tools.js';

const atlas = () => JSON.parse(readFileSync(new URL('../../data/other-robots/atlas.json', import.meta.url), 'utf8'));
const parse = (r) => JSON.parse(r.content[0].text);
const BD = 'OR-M-BD-STRETCH';
const HELLO3 = 'OR-M-HELLO-STRETCH-3';
const HELLO4 = 'OR-M-HELLO-STRETCH-4';
const DHL = 'OR-C-DHL-STRETCH-UNLOADING';
const HERMES = 'OR-C-OTTO-GROUP-HALDENSLEBEN-STRETCH';
const HOME = 'OR-C-STRETCH3-ACCESSIBLE-TELEOP-HOME';

async function fixture() {
  const workbook = fixtureWorkbook();
  workbook[DATASETS_BY_ID.get('other-robots').tab] = [
    DATASETS_BY_ID.get('other-robots').headers,
    ['Hello robot', 'https://hello-robot.com/', 'Maker of Stretch research robots. Fictional legacyonlysentinel.'],
    ['Fictional legacy specialist', 'https://example.com/', 'Fictional directory fixture'],
  ];
  const ctx = await setup({ workbook });
  ctx.publicFiles.set(OTHER_ROBOTS_PATH, JSON.stringify(atlas()));
  return ctx;
}

async function connect(ctx, token) {
  const client = new Client({ name: 'stretch-search-regression', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), {
    fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, {
      body: init.body,
      headers: { ...Object.fromEntries(new Headers(init.headers)), ...(token ? { authorization: 'Bearer ' + token } : {}) },
    }),
  }));
  return client;
}

async function http(ctx, query, token) {
  const r = await ctx.call('GET', '/v1/search?category=other-robots&q=' + encodeURIComponent(query), { token });
  assert.equal(r.status, 200);
  return r.json();
}
const ids = (r) => new Set(r.results.map((x) => x.id));
const index = async (ctx) => (await ctx.db.prepare('SELECT scope, dataset, row_id, haystack FROM search_docs ORDER BY scope, dataset, row_id').all()).results;

test('HTTP and real MCP search find canonical Stretch models and only their own cases, without rebuilding D1', async () => {
  const ctx = await fixture(), before = await index(ctx), client = await connect(ctx);
  try {
    for (const query of ['Boston Dynamics Stretch', 'Hello Robot Stretch 3', 'Stretch']) {
      const actual = await http(ctx, query);
      const mcp = parse(await client.callTool({ name: 'search_catalogue', arguments: { query, category: 'other-robots' } }));
      assert.deepEqual(mcp, actual, query);
      const found = ids(actual);
      if (query === 'Boston Dynamics Stretch') {
        for (const id of [BD, DHL, HERMES]) assert.ok(found.has(id), id);
        for (const id of [HELLO3, HELLO4, HOME]) assert.ok(!found.has(id), id);
        const model = actual.results.find((x) => x.id === BD);
        assert.equal(model.title, 'Boston Dynamics Stretch');
        assert.equal(model.link, '/other-robots/models/bd-stretch/');
        assert.equal(model.identity.version, null, 'no invented Stretch generation');
        assert.deepEqual(actual.results.find((x) => x.id === DHL).identity.model_ids, [BD]);
        assert.equal(actual.results.find((x) => x.id === DHL).case_status, 'operation');
      } else if (query === 'Hello Robot Stretch 3') {
        for (const id of [HELLO3, HOME]) assert.ok(found.has(id), id);
        for (const id of [BD, DHL, HERMES, HELLO4]) assert.ok(!found.has(id), id);
        assert.equal(actual.results.find((x) => x.id === HOME).case_status, 'research');
        assert.deepEqual(actual.results.find((x) => x.id === HOME).identity.model_ids, [HELLO3]);
      } else {
        for (const id of [BD, HELLO3, HELLO4]) assert.ok(found.has(id), id);
        assert.equal(actual.results.filter((x) => x.record_type === 'model').length, 3);
        assert.ok(!actual.results.some((x) => x.title === 'Hello robot'), 'canonical models replace their covered legacy listing');
      }
      assert.equal(found.size, actual.results.length, 'one result per stable ID');
    }
    const global = await (await ctx.call('GET', '/v1/search?q=Boston%20Dynamics%20Stretch')).json();
    assert.ok(ids(global).has(BD), 'unfiltered global search also reads the public atlas');
    const legacy = await http(ctx, 'Fictional legacy specialist');
    assert.ok(legacy.results.some((x) => x.title === 'Fictional legacy specialist'));
    assert.ok((await http(ctx, 'legacyonlysentinel')).results.some((x) => x.title === 'Hello robot'), 'a legacy-only value remains searchable');
    const rows = parse(await client.callTool({ name: 'get_rows', arguments: { table: 'other-robots' } }));
    assert.ok(rows.rows.some((r) => r.name === 'Hello robot'), 'legacy rows and their IDs remain available');
    assert.deepEqual(await index(ctx), before, 'read-time projection makes no index or catalogue writes');
  } finally { await client.close(); }
});

test('unloading and palletizing stay distinct, and a model number never transfers another generation’s cases', async () => {
  const ctx = await fixture();
  const unloaded = ids(await http(ctx, 'Boston Dynamics Stretch unloading'));
  assert.ok(unloaded.has(DHL));
  assert.ok(unloaded.has(HERMES));
  const palletizing = atlas().cases.find((c) => c.title.includes("Bob's Red Mill"));
  assert.ok(palletizing, 'a real palletizing counterexample is present in the published snapshot');
  assert.ok(!unloaded.has(palletizing.case_id));
  const stacked = ids(await http(ctx, 'palletizing'));
  assert.ok(stacked.has(palletizing.case_id));
  assert.ok(!stacked.has(DHL));
  assert.ok(!stacked.has(HERMES));
  assert.equal((await http(ctx, 'Boston Dynamics Stretch palletizing')).total, 0);
  assert.equal((await http(ctx, 'Boston Dynamics Stretch 3')).total, 0);
  assert.ok(!ids(await http(ctx, 'Hello Robot Stretch 4')).has(HOME));
});

test('a later validated atlas is searchable immediately, with no import and the same public/subscriber result', async () => {
  const ctx = await fixture(), before = await index(ctx);
  await http(ctx, 'Boston Dynamics Stretch');
  const newer = atlas();
  newer.models.find((m) => m.model_id === BD).limitations += ' Fictional freshness sentinel for this local regression test.';
  newer.content_sha256 = contentHash(snapshotContent(newer));
  ctx.publicFiles.set(OTHER_ROBOTS_PATH, JSON.stringify(newer));
  const result = await http(ctx, 'Fictional freshness sentinel');
  assert.ok(ids(result).has(BD));
  assert.equal(result.other_robots_snapshot.content_sha256, newer.content_sha256);
  const account = await signIn(ctx);
  await sendWebhook(ctx, subscriptionEvent({ accountId: account.accountId }));
  const full = await http(ctx, 'Boston Dynamics Stretch', account.session);
  const preview = await http(ctx, 'Boston Dynamics Stretch');
  assert.equal(full.scope, 'full');
  assert.deepEqual(full.results, preview.results);
  assert.deepEqual(full.facets, preview.facets);
  assert.equal(full.total, preview.total);
  assert.deepEqual(await index(ctx), before);
});

test('missing or invalid atlas is disclosed as incomplete search, without exposing its contents', async () => {
  const ctx = await fixture(), client = await connect(ctx);
  let atlasReads = 0;
  ctx.publicFiles.has = (path) => {
    if (path === OTHER_ROBOTS_PATH) atlasReads++;
    return Map.prototype.has.call(ctx.publicFiles, path);
  };
  try {
    for (const body of [null, JSON.stringify({ ...atlas(), private_notes: 'private fictional sentinel' })]) {
      if (body === null) ctx.publicFiles.delete(OTHER_ROBOTS_PATH);
      else ctx.publicFiles.set(OTHER_ROBOTS_PATH, body);
      const response = await ctx.call('GET', '/v1/search?category=other-robots&q=Stretch');
      assert.equal(response.status, 200);
      assert.match(response.headers.get('cache-control'), /no-store/, 'a retry must not reuse a cached incomplete response');
      const result = await response.json();
      assert.equal(result.incomplete, true);
      assert.deepEqual(result.unavailable_sources, [{ category: 'other-robots', error: 'atlas_unavailable' }]);
      assert.doesNotMatch(JSON.stringify(result), /private fictional sentinel|private_notes/);
      const mcp = parse(await client.callTool({ name: 'search_catalogue', arguments: { query: 'Stretch', category: 'other-robots' } }));
      assert.deepEqual(mcp, result);
    }
    const before = atlasReads;
    const unrelated = await ctx.call('GET', '/v1/search?category=companies&q=Fictional');
    assert.match(unrelated.headers.get('cache-control'), /public/);
    assert.equal((await unrelated.json()).incomplete, undefined);
    const mcp = parse(await client.callTool({ name: 'search_catalogue', arguments: { query: 'Fictional', category: 'companies' } }));
    assert.equal(mcp.incomplete, undefined);
    assert.equal(atlasReads, before, 'a search constrained to another category never fetches the unavailable atlas');
  } finally { await client.close(); }
});

test('Planner global-search consumer preserves exact identities, case phase and unavailable-source disclosure', async () => {
  const fixtureCtx = await fixture();
  const ctx = { db: fixtureCtx.db, scope: 'preview', registry: createRegistry(),
    siteOrigin: 'https://whyhumanoid.com', appUrl: 'https://whyhumanoid.com/app/',
    fetchPublic: async (path) => new Response(fixtureCtx.publicFiles.get(path) ?? '', { status: fixtureCtx.publicFiles.has(path) ? 200 : 404, headers: { 'content-type': 'application/json' } }),
  };
  const query = JSON.stringify({ query: 'Boston Dynamics Stretch', category: 'other-robots' });
  const found = JSON.parse(await runTool('search_catalogue', query, ctx));
  assert.equal(found.results.find((x) => x.record_type === 'model').identity.model_id, BD);
  const cases = found.results.filter((x) => x.record_type === 'case');
  assert.ok(cases.length);
  assert.ok(cases.every((x) => x.case_status === 'operation' && x.identity.model_ids.length === 1 && x.identity.model_ids[0] === BD));
  fixtureCtx.publicFiles.delete(OTHER_ROBOTS_PATH);
  const unavailable = JSON.parse(await runTool('search_catalogue', query, ctx));
  assert.equal(unavailable.incomplete, true);
  assert.deepEqual(unavailable.unavailable_sources, [{ category: 'other-robots', error: 'atlas_unavailable' }]);
});

test('Planner discovery is exercised separately: its model finder reads the atlas, not the old search index', async () => {
  const current = atlas();
  const ctx = {
    db: { prepare() { throw new Error('model finder must not read the global index'); } },
    fetchPublic: async (path) => { assert.equal(path, OTHER_ROBOTS_PATH); return new Response(JSON.stringify(current), { headers: { 'content-type': 'application/json' } }); },
    siteOrigin: 'https://whyhumanoid.com', appUrl: 'https://whyhumanoid.com/app/', scope: 'preview', registry: createRegistry(),
  };
  const bd = JSON.parse(await runTool('find_other_robots', JSON.stringify({ query: 'Boston Dynamics Stretch', task: '' }), ctx));
  assert.deepEqual(bd.models.map((m) => [m.manufacturer, m.name]), [['Boston Dynamics', 'Stretch']]);
  const hello = JSON.parse(await runTool('find_other_robots', JSON.stringify({ query: 'Hello Robot Stretch 3', task: '' }), ctx));
  assert.deepEqual(hello.models.map((m) => [m.manufacturer, m.name]), [['Hello Robot', 'Stretch 3']]);
  assert.ok(!hello.cases.some((c) => /DHL|Hermes|unloading/.test(c.title)));
  const generic = JSON.parse(await runTool('find_other_robots', JSON.stringify({ query: 'Stretch', task: '' }), ctx));
  assert.deepEqual(new Set(generic.models.map((m) => m.manufacturer)), new Set(['Boston Dynamics', 'Hello Robot']));
});
