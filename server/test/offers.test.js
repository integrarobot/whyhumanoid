// Commercial offers through the Worker: the validated public snapshot, the HTTP routes and the real MCP client, with a
// SYNTHETIC snapshot built from tools/fixtures/commercial-offers (never published).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { buildOffersSnapshot, contentHash, readOffers, snapshotContent } from '../src/offers/atlas.js';
import { OFFERS_PATH, readPublicOffers } from '../src/offers/public.js';
import { compareOffers, findOffers, offerIndex } from '../src/offers/service.js';
import { syntheticWorkbook } from '../../tools/fixtures/commercial-offers/synthetic.mjs';
import { setup } from './helpers.js';

const snapshot = () => buildOffersSnapshot(readOffers(syntheticWorkbook()), { exportedAt: '2026-12-02T10:00:00.000Z' });
const response = (v, init = {}) => new Response(typeof v === 'string' ? v : JSON.stringify(v), { headers: { 'content-type': 'application/json' }, ...init });
const parse = (r) => JSON.parse(r.content[0].text);
async function connect(ctx) {
  const client = new Client({ name: 'offers-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers)) }) }));
  return client;
}

test('public snapshot: validated before use; tampering, drafts and private fields fail closed', async () => {
  const snap = snapshot();
  assert.deepEqual(await readPublicOffers(async (path) => { assert.equal(path, OFFERS_PATH); return response(snap); }), snap);
  const mutations = [
    (a) => { a.content_sha256 = '0'.repeat(64); },
    (a) => { a.private_notes = 'private fixture'; },
    (a) => { a.offers[0].review_state = 'draft'; a.content_sha256 = contentHash(snapshotContent(a)); },
    (a) => { a.charges.find((c) => c.price_status === 'not_disclosed').amount = 0; a.content_sha256 = contentHash(snapshotContent(a)); },
    (a) => { a.offers[0].workbook_row = 4; },
  ];
  for (const m of mutations) {
    const a = snapshot();
    m(a);
    await assert.rejects(() => readPublicOffers(async () => response(a)), (e) => e.status === 503 && e.message === 'atlas_unavailable');
  }
});

test('HTTP: find, get, compare and changes over the snapshot, with strict parameters', async () => {
  const ctx = await setup();
  const snap = snapshot();
  ctx.publicFiles.set(OFFERS_PATH, JSON.stringify(snap));
  const get = async (p) => { const r = await ctx.call('GET', p); return { status: r.status, body: await r.json() }; };
  const atlas = await get('/v1/atlases/commercial-offers');
  assert.equal(atlas.status, 200);
  assert.equal(atlas.body.content_sha256, snap.content_sha256);
  assert.ok((await get('/v1/atlases')).body.atlases.some((a) => a.id === 'commercial-offers'));
  const found = await get('/v1/offers?territory=DE&task=task_plant_inspection_rounds_v1');
  assert.equal(found.status, 200);
  assert.deepEqual(found.body, findOffers(offerIndex(snap), { territory: 'DE', task: 'task_plant_inspection_rounds_v1' }));
  assert.ok(!found.body.offers.some((o) => o.offer_id === 'off_synth_draft'), 'a draft never appears');
  assert.equal((await get('/v1/offers?colour=red')).body.error, 'unsupported_parameter');
  assert.equal((await get('/v1/offers?territory=Germany')).status, 400);
  assert.equal((await get('/v1/offers?task=task_plant_inspection_rounds_v1&task=task_x_v1')).body.error, 'repeated_parameter');
  assert.equal((await get('/v1/offers?limit=500')).status, 400);
  const one = await get('/v1/offers/off_synth_legacy');
  assert.equal(one.body.offer.offer_version_id, 'ofv_synth_legacy_v2');
  assert.deepEqual(one.body.history.map((h) => h.offer_version_id), ['ofv_synth_legacy_v1', 'ofv_synth_legacy_v2']);
  assert.equal((await get('/v1/offers/ofv_synth_legacy_v1')).body.current, false);
  assert.equal((await get('/v1/offers/off_synth_draft')).status, 404);
  assert.equal((await get('/v1/offers/off_synth_raas?x=1')).status, 400);
  const cmp = await get('/v1/offers/compare?offers=off_synth_purchase,off_synth_raas&task=task_plant_inspection_rounds_v1&territory=DE&period_months=36&robots=2');
  assert.equal(cmp.status, 200);
  assert.deepEqual(cmp.body, compareOffers(offerIndex(snap), { offers: ['off_synth_purchase', 'off_synth_raas'], task: 'task_plant_inspection_rounds_v1', territory: 'DE', period_months: 36, robots: 2 }));
  assert.deepEqual(cmp.body.offers.map((o) => o.economics.supplier_charges.subtotal), [104000, 110000]);
  assert.ok(cmp.body.offers.every((o) => o.economics.total_customer_cost === null));
  assert.equal(cmp.body.decision_comparability.comparable, false);
  assert.equal((await get('/v1/offers/changes?since=2026-02-31')).status, 400);
  assert.equal((await get('/v1/offers/compare?offers=off_synth_purchase')).status, 400);
  const changes = await get('/v1/offers/changes?basis=published');
  assert.equal(changes.body.total, 0, 'nothing is dated by publication before a verified release');
  assert.equal(changes.body.versions_without_publication_time, snap.offers.length);
  ctx.publicFiles.delete(OFFERS_PATH);
  assert.equal((await get('/v1/offers')).status, 503);
});

test('a reviewed task phrase gives the same answer over HTTP and MCP as the shared service', async () => {
  const ctx = await setup();
  const raw = readFileSync(new URL('../../data/commercial-offers/atlas.json', import.meta.url), 'utf8');
  ctx.publicFiles.set(OFFERS_PATH, raw);
  const ix = offerIndex(JSON.parse(raw));
  const base = { territory: 'ES', as_of: '2026-12-17' };
  const byId = findOffers(ix, { ...base, task: 'task_industrial_inspection_rounds_v1' });
  assert.ok(byId.total > 0);
  const client = await connect(ctx);
  try {
    for (const q of ['rondas de inspección industrial', 'industrial inspection rounds']) for (const parameter of ['q', 'task']) {
      const args = { ...base, [parameter]: q };
      const http = await ctx.call('GET', `/v1/offers?${new URLSearchParams(args)}`);
      assert.equal(http.status, 200);
      const body = await http.json();
      assert.deepEqual(body.offers, byId.offers);
      assert.deepEqual(body, findOffers(ix, args));
      assert.deepEqual(parse(await client.callTool({ name: 'find_offers', arguments: args })), body);
    }
    assert.equal((await ctx.call('GET', '/v1/offers?task=inspection')).status, 400);
    assert.equal(parse(await client.callTool({ name: 'find_offers', arguments: { task: 'inspection' } })).error, 'invalid_parameter');
  } finally { await client.close(); }
});

test('MCP: four offer tools with the same answers as HTTP; invalid input is an error result', async () => {
  const ctx = await setup();
  const snap = snapshot();
  ctx.publicFiles.set(OFFERS_PATH, JSON.stringify(snap));
  const client = await connect(ctx);
  try {
    const names = (await client.listTools()).tools.map((t) => t.name);
    for (const n of ['find_offers', 'get_offer', 'compare_offers', 'offer_changes']) assert.ok(names.includes(n), n);
    const ix = offerIndex(snap);
    assert.deepEqual(parse(await client.callTool({ name: 'find_offers', arguments: { modality: 'raas' } })), findOffers(ix, { modality: 'raas' }));
    const cmp = parse(await client.callTool({ name: 'compare_offers', arguments: { offers: ['off_synth_purchase', 'off_synth_managed'], task: 'task_plant_inspection_rounds_v1', period_months: 12, robots: 2, output_quantity: 1200, output_unit: 'accepted_inspection' } }));
    assert.equal(cmp.decision_comparability.comparable, false);
    assert.ok(cmp.offers.every((o) => o.economics.total_customer_cost === null), 'never a customer total');
    const bad = await client.callTool({ name: 'get_offer', arguments: { id: 'not-an-id' } });
    assert.equal(bad.isError, true);
    assert.equal(parse(bad).error, 'invalid_parameter');
    assert.equal(parse(await client.callTool({ name: 'get_atlas', arguments: { name: 'commercial-offers' } })).content_sha256, snap.content_sha256);
  } finally { await client.close(); }
});
