// Dataset providers in the global search and the MCP search tool (16 Dec 2026, WH-20261216-ROCKNWOOL-GLOBAL-SEARCH),
// from the published Robot Learning Data Atlas (data/datasets/atlas.json, data_supply.providers). Real public provider
// records; synthetic database rows otherwise.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { T0, setup, signIn } from './helpers.js';
import { upsertStripeEntitlement } from '../src/entitlements.js';
import { providerSearchDocs } from '../src/data-atlas/search.js';
import { snapshotProblems } from '../src/data-atlas/atlas.js';
import { search } from '../src/search/index.js';

const atlas = JSON.parse(readFileSync(new URL('../../data/datasets/atlas.json', import.meta.url), 'utf8'));
const PROVIDERS = atlas.data_supply.providers;
const RW = PROVIDERS.find((p) => p.provider_id === 'dsp-rocknwool');

async function ctxWithSubscriber() {
  const ctx = await setup();
  const { session, accountId } = await signIn(ctx);
  await upsertStripeEntitlement(ctx.db, { accountId, subscriptionId: 'sub_fx', status: 'active', currentPeriodEnd: T0 + 365 * 86400, cancelAtPeriodEnd: false, eventCreated: T0, now: T0 });
  const get = async (qs, token) => { const r = await ctx.call('GET', `/v1/search?${qs}`, { token }); assert.equal(r.status, 200); return r.json(); };
  return { ctx, session, get };
}
const rw = (body) => body.results.filter((r) => r.id === 'dsp-rocknwool');

test('the published atlas is a valid provider projection and the documents index each published provider once', () => {
  assert.ok(RW, 'dsp-rocknwool is published');
  assert.deepEqual(snapshotProblems(atlas), []);
  const docs = providerSearchDocs();
  assert.equal(docs.length, PROVIDERS.filter((p) => p.status === 'published').length);
  assert.equal(new Set(docs.map((d) => d.row_id)).size, docs.length);
  for (const d of docs) {
    assert.equal(d.dataset, 'datasets');
    assert.match(d.link, /^\/datasets\/providers\/[a-z0-9-]+\/$/);
    assert.ok(existsSync(new URL(`../..${d.link}index.html`, import.meta.url)), `${d.link}: page exists`);
    assert.equal(d.tags, '||', 'no vocabulary tags');
  }
});

test('ROCKnWOOL is found once by name, domain and exact id, first, with its canonical link and whole caveats', async () => {
  const { get } = await ctxWithSubscriber();
  for (const q of ['ROCKnWOOL', 'rocknwool', 'RockNWool', 'rocknwool.com', 'dsp-rocknwool']) {
    const body = await get(`q=${encodeURIComponent(q)}`);
    assert.equal(rw(body).length, 1, `${q}: exactly one result`);
    const top = body.results[0];
    assert.equal(top.id, 'dsp-rocknwool', `${q}: first`);
    assert.equal(top.category, 'datasets');
    assert.equal(top.category_title, 'Datasets');
    assert.equal(top.kind, 'dataset_provider');
    assert.equal(top.link, '/datasets/providers/rocknwool/');
    assert.equal(top.title, 'ROCKnWOOL');
    assert.equal(top.subtitle, 'Data provider · rocknwool.com');
    assert.equal(top.provider.evidence_label, 'Provider claims, not independently verified');
    // Machine output keeps the published record's evidence status, review date, limitations and sources unchanged.
    const p = top.provider;
    assert.equal(p.evidence_status, 'provider_claim');
    assert.equal(p.reviewed_at, RW.reviewed_at);
    assert.equal(p.limitations, RW.limitations);
    assert.deepEqual(p.sources, RW.sources);
    assert.equal(p.website_url, RW.website_url);
    assert.ok(body.categories.some((c) => c.id === 'datasets' && c.count >= 1));
  }
  const p = (await get('q=ROCKnWOOL')).results[0].provider;
  // The four areas not yet verified and the supplier-reported figures stay whole.
  assert.match(p.limitations, /Not yet verified: underlying raw and annotated samples, and timing and occlusion accuracy; actual batch QA, rejection criteria and results; consent and usage or training rights for any sample or batch; an independent customer reference or downstream robot-training results\./);
  assert.match(p.limitations, /The 318 labelled steps \(steps, not unique tasks\) over a 46-minute source session are provider-reported and were not counted\./);
  // No dataset metric is invented for a provider.
  assert.ok(!('metrics' in p) && !('quantities' in p));
});

test('a provider claim found by a word of its record shows where it matched, without upgrading it', async () => {
  const { get } = await ctxWithSubscriber();
  const body = await get('q=billing&category=datasets');
  const hit = rw(body)[0];
  assert.ok(hit, 'found by its pricing claim');
  assert.equal(hit.snippet.field, 'pricing');
  assert.match(hit.snippet.text, /Supplier-reported billing per accepted hour/);
  assert.ok(hit.snippet.marks.length > 0);
});

test('category Datasets lists providers after resources; counts and pages include them; other categories do not', async () => {
  const { get } = await ctxWithSubscriber();
  const first = await get('category=datasets');
  const last = await get(`category=datasets&page=${first.pages}`);
  const docs = providerSearchDocs();
  assert.equal(first.categories.find((c) => c.id === 'datasets').count, first.total);
  assert.equal(first.pages, Math.ceil(first.total / 20));
  // The provider list can straddle a page boundary. Check the full ordered result and the last page.
  const all = [...first.results];
  for (let page = 2; page < first.pages; page += 1) all.push(...(await get(`category=datasets&page=${page}`)).results);
  if (first.pages > 1) all.push(...last.results);
  assert.equal(all.length, first.total);
  assert.equal(last.results.length, first.total - (first.pages - 1) * 20);
  const ids = all.map((r) => r.id);
  const providers = docs.map((d) => d.row_id);
  assert.deepEqual(ids.slice(-providers.length), providers, 'providers close the category, in atlas order');
  for (const id of providers) assert.equal(ids.filter((v) => v === id).length, 1, id);
  // Another category or a tag filter never lists a provider.
  assert.equal(rw(await get('q=rocknwool&category=reports')).length, 0);
  assert.equal((await get('q=rocknwool&category=reports')).total, 0);
  const tagged = await get('q=rocknwool&tags=sector:logistics');
  assert.equal(rw(tagged).length, 0);
  // A region word is never matched against collection geography (potential capture, not coverage).
  assert.equal(rw(await get('q=rocknwool+Europe')).length, 0);
  // A country named in the text matches as text, and the snippet keeps the record's own caveat.
  const mexico = rw(await get('q=Mexico&category=datasets'))[0];
  assert.equal(mexico.snippet.field, 'collection_geography');
  assert.match(RW.collection_geography, /not confirmed availability/);
});

test('unrelated queries do not fabricate a provider', async () => {
  const { get } = await ctxWithSubscriber();
  for (const q of ['Goldman Sachs', 'zzqx nonexistent', 'Optimus', 'BMW']) {
    const body = await get(`q=${encodeURIComponent(q)}`);
    assert.ok(!body.results.some((r) => r.kind === 'dataset_provider'), q);
  }
});

test('a visitor and a subscriber get identical provider results, counts and pages', async () => {
  const { session, get } = await ctxWithSubscriber();
  for (const qs of ['q=rocknwool', 'q=egocentric+video&category=datasets', 'category=datasets', 'q=dsp-rocknwool']) {
    const visitor = await get(qs);
    const subscriber = await get(qs, session);
    assert.equal(visitor.scope, 'preview');
    assert.equal(subscriber.scope, 'full');
    const pick = (b) => b.results.filter((r) => r.kind === 'dataset_provider');
    assert.deepEqual(pick(visitor), pick(subscriber), qs);
  }
});

test('a database row that ever held a provider id is not listed twice', async () => {
  const { ctx } = await ctxWithSubscriber();
  await ctx.db.prepare("INSERT INTO search_docs (scope, dataset, row_id, position, title, subtitle, names, haystack, tags, link) VALUES ('preview', 'datasets', 'dsp-rocknwool', 0, 'ROCKnWOOL', '', '|rocknwool|', ' rocknwool ', '||', 'datasets/dsp-rocknwool')").run();
  const body = await search(ctx.db, { scope: 'preview', q: 'rocknwool' });
  assert.equal(rw(body).length, 1);
  assert.equal(rw(body)[0].link, '/datasets/providers/rocknwool/');
});

test('MCP search_catalogue finds ROCKnWOOL once with its caveats and sources; get_atlas is unchanged', async () => {
  const ctx = await setup();
  const fetchImpl = async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers).entries()) });
  const client = new Client({ name: 'test-agent', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: fetchImpl }));
  for (const [query, category] of [['ROCKnWOOL', undefined], ['rocknwool.com', 'datasets'], ['dsp-rocknwool', undefined]]) {
    const out = JSON.parse((await client.callTool({ name: 'search_catalogue', arguments: { query, ...(category ? { category } : {}) } })).content[0].text);
    const hits = out.results.filter((r) => r.id === 'dsp-rocknwool');
    assert.equal(hits.length, 1, query);
    assert.equal(out.results[0].id, 'dsp-rocknwool', query);
    assert.equal(hits[0].link, '/datasets/providers/rocknwool/');
    assert.equal(hits[0].provider.evidence_status, 'provider_claim');
    assert.equal(hits[0].provider.limitations, RW.limitations);
    assert.equal(hits[0].provider.sources.length, RW.sources.length);
  }
  assert.ok((await client.listTools()).tools.some((t) => t.name === 'get_atlas'));
  await client.close();
});
