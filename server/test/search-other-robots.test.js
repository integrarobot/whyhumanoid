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

test('a case is found by its published site, by HTTP and MCP, in its category and in the global search', async () => {
  const ctx = await fixture(), client = await connect(ctx);
  try {
    for (const [query, id] of [
      ['Haldensleben', HERMES],
      ['Falset', 'OR-C-FERMATOR-FALSET-MIR1200'],
      ['Milwaukie', 'OR-C-BOBS-RED-MILL-UR20'],
      ['Sengkang General Hospital', 'OR-C-SKH-MIR250-HOSPITAL-LOGISTICS'],
    ]) {
      const actual = await http(ctx, query);
      const hit = actual.results.find((x) => x.id === id);
      assert.ok(hit, query);
      assert.equal(hit.record_type, 'case');
      assert.equal(hit.link, `/other-robots/cases/#${id}`);
      assert.equal(actual.identity_gap, undefined);
      assert.deepEqual(parse(await client.callTool({ name: 'search_catalogue', arguments: { query, category: 'other-robots' } })), actual, query);
      const global = await (await ctx.call('GET', '/v1/search?q=' + encodeURIComponent(query))).json();
      assert.ok(ids(global).has(id), `${query}: global`);
    }
    // The only field that names this town is the site.
    assert.equal((await http(ctx, 'Milwaukie')).results[0].snippet.field, 'site');
    // A case without a reviewed model names none, although its text mentions one.
    const sengkang = (await http(ctx, 'Sengkang')).results.find((x) => x.record_type === 'case');
    assert.deepEqual(sengkang.identity.model_ids, []);
  } finally { await client.close(); }
});

test('counts and pages cover the atlas and the legacy directory once each', async () => {
  const ctx = await fixture();
  const get = async (page) => (await ctx.call('GET', `/v1/search?category=other-robots&page=${page}`)).json();
  const first = await get(1), seen = [];
  for (let page = 1; page <= first.pages; page += 1) seen.push(...(await get(page)).results.map((x) => x.id));
  assert.equal(seen.length, first.total);
  assert.equal(new Set(seen).size, seen.length);
  assert.equal(first.categories.find((c) => c.id === 'other-robots').count, first.total);
  for (const x of [...atlas().models.map((m) => m.model_id), ...atlas().cases.map((c) => c.case_id)]) assert.ok(seen.includes(x), x);
});

// A humanoid whose text mentions "stretch" and whose own name is another robot's "Gen 2", and a paid field that names
// the requested version: the two ways a version could be answered wrongly or leaked.
async function versionFixture() {
  const workbook = fixtureWorkbook();
  const humanoids = DATASETS_BY_ID.get('humanoids');
  const optimus = { Lab: 'Tesla', Robot: 'Optimus Gen 2', Web: 'https://example.com/optimus', 'Buyer checks': 'Fictional: check how far the arms stretch' };
  workbook[humanoids.tab].push(humanoids.headers.map((h) => optimus[h] ?? 'Not disclosed'));
  const deployments = DATASETS_BY_ID.get('deployments');
  workbook[deployments.tab][1][deployments.headers.indexOf('task_description')] = 'Fictional paidsentinel: Stretch Gen 2 trial';
  const ctx = await setup({ workbook });
  ctx.publicFiles.set(OTHER_ROBOTS_PATH, JSON.stringify(atlas()));
  const get = async (q, { category = '', token } = {}) => {
    const r = await ctx.call('GET', `/v1/search?category=${category}&q=${encodeURIComponent(q)}`, { token });
    assert.equal(r.status, 200);
    return r.json();
  };
  return { ctx, get };
}
const OPTIMUS = 'Optimus Gen 2 by Tesla';
const titles = (r) => r.results.map((x) => x.title);

test('an unrecorded exact version is a stated gap, never another robot, maker or version', async () => {
  const { ctx, get } = await versionFixture();
  for (const query of ['Stretch Gen 2', 'stretch gen2', 'Stretch generation 2', 'second-generation Stretch', 'Stretch 2nd generation', 'Stretch segunda generación', 'Stretch 2']) {
    const r = await get(query);
    assert.ok(r.results.every(x => x.category === 'deployments'), query);
    assert.ok(r.total <= 1, 'only a textual mention may be present');
    assert.equal(r.identity_gap.status, 'exact_version_not_recorded', query);
    assert.deepEqual(new Set(r.identity_gap.known_models.map((m) => m.model_id)), new Set([BD, HELLO3, HELLO4]), query);
    assert.equal(r.identity_gap.known_models.find((m) => m.model_id === BD).version, null, 'no inferred generation');
  }
  // A named maker keeps the gap to its own robots, and a model number is not read as a generation.
  const bd = await get('Boston Dynamics Stretch 3');
  assert.equal(bd.total, 0);
  assert.deepEqual(bd.identity_gap.known_models.map((m) => m.model_id), [BD]);
  assert.equal((await get('Hello Robot Stretch Gen 3')).total, 0);
  // This case's limitations mention "X10 Gen 2" precisely to say that it is not evidence for it.
  const x10 = await get('Skydio X10 Gen 2', { category: 'other-robots' });
  assert.equal(x10.total, 0);
  assert.deepEqual(x10.identity_gap.known_models.map((m) => m.model_id), ['OR-M-SKYDIO-X10']);
  // MCP and the Planner state the same gap.
  const client = await connect(ctx);
  try {
    const mcp = parse(await client.callTool({ name: 'search_catalogue', arguments: { query: 'Stretch Gen 2' } }));
    assert.deepEqual(mcp, await get('Stretch Gen 2'));
  } finally { await client.close(); }
  const planner = JSON.parse(await runTool('search_catalogue', JSON.stringify({ query: 'Stretch Gen 2', category: '' }), {
    db: ctx.db, scope: 'preview', registry: createRegistry(), siteOrigin: 'https://whyhumanoid.com', appUrl: 'https://whyhumanoid.com/app/',
    fetchPublic: async (path) => new Response(ctx.publicFiles.get(path), { headers: { 'content-type': 'application/json' } }),
  }));
  assert.equal(planner.identity_gap.requested, 'stretch gen 2');
});

test('recorded exact versions are still found, and unrelated words never turn one into a gap', async () => {
  const { get } = await versionFixture();
  for (const query of ['Optimus Gen 2', 'Tesla Optimus Gen 2', 'Tesla Gen 2', 'Gen 2 Optimus', 'second generation Optimus']) {
    const r = await get(query);
    assert.ok(titles(r).includes(OPTIMUS), query);
    assert.equal(r.identity_gap, undefined, query);
  }
  assert.ok(!titles(await get('Optimus Gen 9')).includes(OPTIMUS));
  assert.equal((await get('Optimus Gen 9')).identity_gap.requested, 'optimus gen 9');
  for (const [query, id] of [['Proxie Gen 2', 'OR-M-COBOT-PROXIE-GEN2'], ['CyberDog second generation', 'OR-M-XIAOMI-CYBERDOG2'], ['Serve Gen 3', 'OR-M-SERVE-GEN3'], ['CyberDog 2', 'OR-M-XIAOMI-CYBERDOG2'], ['Stretch 4', HELLO4]]) {
    const r = await get(query, { category: 'other-robots' });
    assert.deepEqual(r.results.filter((x) => x.record_type === 'model').map((x) => x.id), [id], query);
    assert.equal(r.identity_gap, undefined, query);
  }
  const gap = (await get('Proxie Gen 3')).identity_gap;
  assert.deepEqual(gap.known_models.map((m) => m.model_id), ['OR-M-COBOT-PROXIE-GEN2']);
  const none = await get('Proxie Gen 2 fictionalabsentword');
  assert.equal(none.total, 0);
  assert.equal(none.identity_gap, undefined, 'the version is recorded; only the other word is missing');
});

test('version search respects access, an unread atlas and an unrelated category', async () => {
  const { ctx, get } = await versionFixture();
  const account = await signIn(ctx);
  await sendWebhook(ctx, subscriptionEvent({ accountId: account.accountId }));
  const preview = await get('Stretch Gen 2'), full = await get('Stretch Gen 2', { token: account.session });
  assert.deepEqual(preview.results.map(x => x.category), ['deployments']);
  assert.match(JSON.stringify(preview), /paidsentinel/);
  assert.deepEqual(full.results.map((x) => x.category), ['deployments'], 'the exact phrase of a deployment field is a mention');
  assert.deepEqual(full.identity_gap, preview.identity_gap, 'a mention does not identify a record');

  // Not looked up: no false match, no gap claimed and nothing fetched.
  ctx.publicFiles.delete(OTHER_ROBOTS_PATH);
  const unrelated = await get('Stretch Gen 2', { category: 'humanoids' });
  assert.deepEqual([unrelated.total, unrelated.identity_gap, unrelated.incomplete], [0, undefined, undefined]);
  const unavailable = await get('Stretch Gen 2');
  assert.equal(unavailable.incomplete, true);
  assert.equal(unavailable.identity_gap, undefined, 'an unread source cannot establish a gap');
  assert.ok(!titles(unavailable).includes(OPTIMUS));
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
