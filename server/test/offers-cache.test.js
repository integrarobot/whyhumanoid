// The validated-bytes cache of the commercial offers snapshot (server/src/offers/public.js): every upstream check runs
// on every call, only identical bytes reuse an earlier full validation, failures are never cached, and the cached
// snapshot cannot be altered by a caller. Uses the SYNTHETIC fixture and the published snapshot; nothing is logged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildOffersSnapshot, contentHash, readOffers, snapshotContent } from '../src/offers/atlas.js';
import { MAX_ATLAS_BYTES, OFFERS_PATH, createOffersCache, readPublicOffers, sharedOffersValidations } from '../src/offers/public.js';
import { compareOffers, currentVersion, findOffers, getOffer, offerChanges, offerIndex } from '../src/offers/service.js';
import { syntheticWorkbook } from '../../tools/fixtures/commercial-offers/synthetic.mjs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { setup } from './helpers.js';

const snapshot = (exportedAt = '2026-12-02T10:00:00.000Z') => buildOffersSnapshot(readOffers(syntheticWorkbook()), { exportedAt });
const respond = (body, init = {}) => new Response(body, { status: 200, headers: { 'content-type': 'application/json' }, ...init });
const bytesOf = (v) => (typeof v === 'string' ? v : JSON.stringify(v));
const unavailable = (e) => e.status === 503 && e.message === 'atlas_unavailable';
const read = (cache, body, init) => readPublicOffers(async () => respond(body, init), { cache });

test('cache: a miss validates in full, the same bytes are a hit, other bytes are validated again', async () => {
  const cache = createOffersCache();
  const a = snapshot();
  const first = await read(cache, bytesOf(a));
  assert.deepEqual(first, a);
  assert.equal(cache.validations, 1);
  assert.equal(await read(cache, bytesOf(a)), first, 'identical bytes return the validated snapshot');
  assert.equal(cache.validations, 1);
  const b = snapshot('2026-12-03T10:00:00.000Z');
  assert.notEqual(b.content_sha256 + b.exported_at, a.content_sha256 + a.exported_at);
  assert.deepEqual(await read(cache, bytesOf(b)), b);
  assert.equal(cache.validations, 2, 'changed bytes are validated in full');
  // Same canonical content, different bytes: the key is the raw-byte digest, not content_sha256.
  const pretty = JSON.stringify(b, null, 2);
  assert.deepEqual(await read(cache, pretty), b);
  assert.equal(cache.validations, 3);
  assert.deepEqual(await read(cache, bytesOf(a)), a, 'returning to earlier bytes validates them again (one entry only)');
  assert.equal(cache.validations, 4);
});

test('cache: corrupt bytes fail closed every time and never displace or reuse the valid entry', async () => {
  const cache = createOffersCache();
  const a = snapshot();
  const good = await read(cache, bytesOf(a));
  const corrupt = [
    bytesOf({ ...a, content_sha256: '0'.repeat(64) }),
    bytesOf({ ...a, private_notes: 'private fixture' }),
    (() => { const x = snapshot(); x.offers[0].review_state = 'draft'; x.content_sha256 = contentHash(snapshotContent(x)); return bytesOf(x); })(),
    bytesOf(a).slice(0, -1),
    new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]),
  ];
  for (const body of corrupt) {
    const before = cache.validations;
    await assert.rejects(() => read(cache, body), unavailable);
    await assert.rejects(() => read(cache, body), unavailable);
    assert.equal(cache.validations, before + 2, 'a failure is never cached');
  }
  const n = cache.validations;
  assert.equal(await read(cache, bytesOf(a)), good, 'the valid entry is still reused for its own bytes');
  assert.equal(cache.validations, n);
});

test('cache: status, redirect, MIME, size and deadline checks run before any hit; nothing stale is served', async () => {
  const cache = createOffersCache();
  const a = bytesOf(snapshot());
  await read(cache, a);
  const failures = [
    () => read(cache, a, { status: 404 }),
    () => read(cache, a, { status: 500 }),
    () => readPublicOffers(async () => new Response(null, { status: 301, headers: { location: 'https://elsewhere.test/', 'content-type': 'application/json' } }), { cache }),
    () => read(cache, a, { headers: { 'content-type': 'text/html' } }),
    () => read(cache, a, { headers: { 'content-type': 'application/json', 'content-length': String(MAX_ATLAS_BYTES + 1) } }),
    () => read(cache, a, { headers: { 'content-type': 'application/json', 'content-length': 'abc' } }),
    () => read(cache, `${a}${' '.repeat(MAX_ATLAS_BYTES)}`),
    () => readPublicOffers(async () => { throw new Error('network'); }, { cache }),
    () => readPublicOffers(async () => new Promise(() => {}), { cache, timeoutMs: 30 }),
    () => readPublicOffers(async () => respond(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(a.slice(0, 10))); } })), { cache, timeoutMs: 30 }),
    () => readPublicOffers(null, { cache }),
  ];
  for (const f of failures) await assert.rejects(f, unavailable);
  assert.equal(cache.validations, 1, 'none of these reached validation or the cached entry');
});

test('cache: concurrent identical calls share one validation; mixed bytes each get their own snapshot', async () => {
  const cache = createOffersCache();
  const a = snapshot();
  const b = snapshot('2026-12-03T10:00:00.000Z');
  const same = await Promise.all(Array.from({ length: 6 }, () => read(cache, bytesOf(a))));
  assert.equal(cache.validations, 1);
  assert.ok(same.every((s) => s === same[0]));
  const fresh = createOffersCache();
  const mixed = await Promise.all([a, b, a, b, a].map((s) => read(fresh, bytesOf(s))));
  assert.deepEqual(mixed.map((s) => s.exported_at), [a, b, a, b, a].map((s) => s.exported_at), 'every request receives the data of its own bytes');
  // After the race, whichever entry is kept, each request still gets its own bytes.
  for (const s of [b, a, b]) assert.equal((await read(fresh, bytesOf(s))).exported_at, s.exported_at);
  // A failing validation shared by concurrent identical calls fails for all of them and is not kept.
  const bad = bytesOf({ ...a, content_sha256: '1'.repeat(64) });
  const results = await Promise.allSettled([read(fresh, bad), read(fresh, bad)]);
  assert.ok(results.every((r) => r.status === 'rejected' && unavailable(r.reason)));
  await assert.rejects(() => read(fresh, bad), unavailable);
});

test('cache: the cached snapshot is deeply frozen; a caller cannot change what the next caller receives', async () => {
  const cache = createOffersCache();
  const a = snapshot();
  const got = await read(cache, bytesOf(a));
  assert.ok(Object.isFrozen(got) && Object.isFrozen(got.offers) && Object.isFrozen(got.offers[0]) && Object.isFrozen(got.charges[0]));
  assert.throws(() => { got.offers[0].title = 'changed'; }, TypeError);
  assert.throws(() => { got.offers.push({}); }, TypeError);
  assert.throws(() => { got.content_sha256 = 'x'; }, TypeError);
  assert.throws(() => { delete got.evidence; }, TypeError);
  assert.deepEqual(await read(cache, bytesOf(a)), a);
});

test('cache: every service function runs over the frozen published snapshot without mutating it', async () => {
  const raw = readFileSync(new URL('../../data/commercial-offers/atlas.json', import.meta.url), 'utf8');
  const cache = createOffersCache();
  const snap = await read(cache, raw);
  assert.equal(snap.content_sha256, JSON.parse(raw).content_sha256);
  const ix = offerIndex(snap);
  const ids = [...ix.offers.keys()];
  findOffers(ix, {});
  findOffers(ix, { territory: 'DE' });
  for (const id of ids) getOffer(ix, id);
  for (const v of snap.offers) getOffer(ix, v.offer_version_id);
  for (let i = 0; i + 1 < ids.length; i += 2) compareOffers(ix, { offers: [ids[i], ids[i + 1]], period_months: 12, robots: 2 });
  offerChanges(ix, {});
  offerChanges(ix, { basis: 'published' });
  assert.equal(JSON.stringify(snap), JSON.stringify(JSON.parse(raw)), 'unchanged');
});

test('cache: separate caches are independent', async () => {
  const one = createOffersCache();
  const two = createOffersCache();
  const a = bytesOf(snapshot());
  await read(one, a);
  await read(two, a);
  await read(one, a);
  assert.equal(one.validations, 1);
  assert.equal(two.validations, 1);
});

test('Worker: HTTP and MCP calls with unchanged bytes reuse one validation; a change or removal takes effect at once', async () => {
  const ctx = await setup();
  const a = snapshot();
  ctx.publicFiles.set(OFFERS_PATH, JSON.stringify(a));
  const start = sharedOffersValidations();
  for (let i = 0; i < 3; i++) assert.equal((await ctx.call('GET', '/v1/offers')).status, 200);
  assert.equal(sharedOffersValidations(), start + 1);
  // The official MCP client on the same Worker: a real tools/call over the unchanged bytes reuses that validation.
  const client = new Client({ name: 'offers-cache-test', version: '1.0.0' });
  let status = null;
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => {
    const r = await ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers)) });
    if (init.method === 'POST' && String(init.body).includes('"tools/call"')) status = r.status;
    return r;
  } }));
  try {
    const result = await client.callTool({ name: 'find_offers', arguments: {} });
    assert.equal(status, 200);
    assert.notEqual(result.isError, true);
    const found = JSON.parse(result.content[0].text);
    assert.deepEqual(found, findOffers(offerIndex(a), {}));
    // Expected current total: offers whose current (latest) version is not withdrawn; the fixture has 7 offers, one withdrawn.
    const ix = offerIndex(a);
    const current = [...ix.offers.keys()].filter((id) => currentVersion(ix, id).offer_status !== 'withdrawn');
    assert.equal(found.total, current.length);
    assert.deepEqual([found.total, found.excluded.withdrawn], [6, 1]);
  } finally { await client.close(); }
  assert.equal(sharedOffersValidations(), start + 1, 'the MCP call reused the validation');
  const b = snapshot('2026-12-03T10:00:00.000Z');
  ctx.publicFiles.set(OFFERS_PATH, JSON.stringify(b));
  assert.equal((await (await ctx.call('GET', '/v1/atlases/commercial-offers')).json()).exported_at, b.exported_at);
  assert.equal(sharedOffersValidations(), start + 2);
  ctx.publicFiles.delete(OFFERS_PATH);
  assert.equal((await ctx.call('GET', '/v1/offers')).status, 503, 'no stale snapshot once the resource is gone');
});
