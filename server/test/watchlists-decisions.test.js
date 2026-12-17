// Watchlists over commercial offers and reviewed software events, with their impact on assessment decisions (WH-AGENTS
// P2). Offers and Deployments rows are the synthetic fixtures. Software events are the committed first revisions, sealed
// only in memory, and the Model Hardware Standard profile is added or removed in memory, so these tests stay valid after
// the real profile and its receipt are published.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { sendWebhook, setup, signIn, subscriptionEvent } from './helpers.js';
import { runImport } from '../src/import/run.js';
import { buildOffersSnapshot, readOffers } from '../src/offers/atlas.js';
import { OFFERS_PATH } from '../src/offers/public.js';
import { offerIndex } from '../src/offers/service.js';
import { SOFTWARE_PATH } from '../src/catalogue/software-public.js';
import { SOFTWARE_EVENTS_PATH, sealSoftwareEvent, softwareEventsProblems } from '../src/watchlists/software-events.js';
import { offerEntries, offerItemOf } from '../src/watchlists/offer-events.js';
import { syntheticRecords, syntheticWorkbook } from '../../tools/fixtures/commercial-offers/synthetic.mjs';
import { BASE, more, moreRec, relationsConfig, workbook } from './watchlist-fixtures.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const ROBOTSKILLS = 'unitree-robotskills';
const MHS = 'model-hardware-standard';
const committed = read('data/software/decision-events.json');
const unsealed = { ...committed, events: committed.events.filter((e) => e.revision === 1).map((e) => ({ ...e, first_published_at: null, receipt: null })) };
const published = read('data/software/atlas.json');
const without = { ...published, profiles: published.profiles.filter((p) => p.id !== MHS) };
const withMhs = { ...without, profiles: [...without.profiles, { ...structuredClone(without.profiles.find((p) => p.id === ROBOTSKILLS)), id: MHS, name: 'Model Hardware Standard (MHS)' }] };
const seal = (file, publishedAt) => sealSoftwareEvent(file, { eventId: `se_${MHS}_r1`, publishedAt, pagesRun: '1234567890', commit: 'a'.repeat(40) });

const snapshotOf = (records) => buildOffersSnapshot(readOffers(syntheticWorkbook(records)), { exportedAt: '2027-02-01T00:00:00.000Z' });
// The next immutable version of a synthetic offer: the previous rows copied under new ids, with the given differences.
function addVersion(records, offerId, patch = {}, chargePatch = {}) {
  const prev = records.offers.filter((o) => o.offer_id === offerId).at(-1);
  const from = prev.offer_version_id;
  const n = Number(/_v(\d+)$/.exec(from)[1]) + 1;
  const id = from.replace(/_v\d+$/, `_v${n}`);
  const next = (x) => `${x}_v${n}`;
  const of = (k) => records[k].filter((r) => r.offer_version_id === from);
  const charges = of('charges').map((c) => ({ ...c, charge_id: next(c.charge_id), offer_version_id: id, covers_responsibility_ids: c.covers_responsibility_ids.map(next), ...(chargePatch[c.charge_id] ?? {}) }));
  const responsibilities = of('responsibilities').map((r) => ({ ...r, responsibility_id: next(r.responsibility_id), offer_version_id: id }));
  const evidence = of('evidence').map((e) => ({ ...e, evidence_id: next(e.evidence_id), offer_version_id: id, subject_id: e.subject_type === 'offer' ? id : next(e.subject_id) }));
  records.offers.push({ ...prev, offer_version_id: id, first_published_at: null, ...patch });
  records.charges.push(...charges);
  records.responsibilities.push(...responsibilities);
  records.evidence.push(...evidence);
  return records;
}

const setOffers = (ctx, records) => ctx.publicFiles.set(OFFERS_PATH, JSON.stringify(snapshotOf(records)));
const setSoftware = (ctx, events, atlas = withMhs) => { ctx.publicFiles.set(SOFTWARE_PATH, JSON.stringify(atlas)); ctx.publicFiles.set(SOFTWARE_EVENTS_PATH, JSON.stringify(events)); };
async function world({ records = syntheticRecords(), events = unsealed, atlas = withMhs } = {}) {
  const ctx = await setup();
  const r = await runImport(ctx.db, workbook(), ctx.now(), { relationsConfig });
  assert.equal(r.ok, true, r.error);
  setOffers(ctx, records);
  setSoftware(ctx, events, atlas);
  return ctx;
}
const isoOf = (ctx) => new Date(ctx.now() * 1000).toISOString();
const advance = (ctx, s = 60) => ctx.setNow(ctx.now() + s);
const body = async (res) => ({ status: res.status, body: await res.json() });
const create = (ctx, token, criteria, over = {}) => ctx.call('POST', '/v1/watchlists', { token, body: { name: 'List', criteria, ...over } }).then(body);
const changes = (ctx, token, id, q = '') => ctx.call('GET', `/v1/watchlists/${id}/changes${q}`, { token }).then(body);
const review = (ctx, token, id, t) => ctx.call('POST', `/v1/watchlists/${id}/review`, { token, body: { review_token: t } }).then(body);
const offer = (value) => ({ type: 'commercial_offer', value });
const software = (value) => ({ type: 'software_profile', value });
const deployment = { type: 'deployment', value: 'dep_fxalpha' };
const actions = (item) => Object.fromEntries(item.decision_impact.map((d) => [d.decision, d.action]));

test('a withdrawn offer is new once, reopens the economics and keeps the earlier version and its technical evidence', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  const w = (await create(ctx, session, [offer('off_synth_purchase')])).body.watchlist;
  assert.deepEqual([w.counts.matched, w.counts.since_review], [1, 0]);
  const before = (await changes(ctx, session, w.id, '?view=history')).body.items[0];
  assert.equal(before.publication.state, 'recorded_only', 'no publication time is invented');
  assert.equal(before.dates.first_published_at, null);
  assert.equal(before.dates.recorded_at, '2026-12-02');
  advance(ctx);
  const at = isoOf(ctx);
  setOffers(ctx, addVersion(syntheticRecords(), 'off_synth_purchase', { offer_status: 'withdrawn', first_published_at: at }));
  const since = (await changes(ctx, session, w.id)).body;
  assert.equal(since.items.length, 1);
  const item = since.items[0];
  assert.deepEqual([item.change.id, item.regressive, item.new_since_review], ['withdrawn', true, true]);
  assert.deepEqual(item.publication.state, 'published');
  assert.equal(item.dates.first_published_at, at);
  assert.deepEqual(actions(item), { economics: 'revisit', commercial_route: 'revisit', technical_fit: 'no_change' });
  assert.match(item.impact_note, /Nothing is approved, no saved plan is changed/);
  assert.ok(item.missing_evidence.length && item.next_check.trigger);
  const history = (await changes(ctx, session, w.id, '?view=history')).body.items;
  const v1 = history.find((i) => i.event_id === 'ofv_synth_purchase_v1');
  assert.deepEqual(v1.sources, before.sources, 'earlier evidence is kept as it was');
  assert.deepEqual([v1.current_version.is_this, v1.current_version.offer_status], [false, 'withdrawn']);
  // Replay: reading again creates nothing, and the same review twice moves nothing.
  assert.deepEqual((await changes(ctx, session, w.id)).body.items, since.items);
  assert.equal((await review(ctx, session, w.id, since.review_token)).body.reviewed, true);
  const again = (await review(ctx, session, w.id, since.review_token)).body;
  assert.deepEqual([again.reviewed, again.already_reviewed], [false, true]);
  assert.deepEqual((await changes(ctx, session, w.id)).body.items, []);
});

test('a price change reopens only the economics; a technical term also reopens the technical fit', () => {
  const item = (records, id) => { const ix = offerIndex(snapshotOf(records)); return offerItemOf({ entry: offerEntries(ix).find((e) => e.update_id === id) }, { today: '2027-01-15' }); };
  const price = item(addVersion(syntheticRecords(), 'off_synth_raas', {}, { och_raas_month: { amount: 1800 } }), 'ofv_synth_raas_v2');
  assert.deepEqual(actions(price), { economics: 'revisit', technical_fit: 'no_change' });
  assert.deepEqual(price.changes.map((c) => [c.field, c.prior.map((x) => x.amount), c.new.map((x) => x.amount)]), [['charges', [1500], [1800]]]);
  const site = item(addVersion(syntheticRecords(), 'off_synth_raas', { site_requirements: ['Level floor'] }), 'ofv_synth_raas_v2');
  assert.deepEqual(actions(site), { technical_fit: 'revisit', economics: 'revisit' });
  const same = item(addVersion(syntheticRecords(), 'off_synth_raas'), 'ofv_synth_raas_v2');
  assert.deepEqual(actions(same), { commercial_route: 'no_change' });
});

test('publication states: published, recorded only and unknown stay apart', () => {
  const snap = structuredClone(snapshotOf(syntheticRecords()));
  const state = (over) => { Object.assign(snap.offers.find((o) => o.offer_version_id === 'ofv_synth_raas_v1'), over); const e = offerEntries(offerIndex(snap)).find((x) => x.offer_id === 'off_synth_raas'); return [e.origin, offerItemOf({ entry: e }, { today: '2027-01-15' }).publication.state]; };
  assert.deepEqual(state({}), ['recorded_only', 'recorded_only']);
  assert.deepEqual(state({ recorded_at: null }), ['recorded_only', 'unknown']);
  assert.deepEqual(state({ first_published_at: '2026-12-03T10:00:00Z' }), ['product_update', 'published']);
});

test('software events: withheld without a published profile, history without a receipt, new once after the seal', async () => {
  const ctx = await world({ atlas: without });
  const { session } = await signIn(ctx);
  assert.equal((await create(ctx, session, [software(MHS)])).body.error, 'unknown_target');
  setSoftware(ctx, unsealed);
  const w = (await create(ctx, session, [software(MHS), software(ROBOTSKILLS)])).body.watchlist;
  assert.deepEqual([w.counts.matched, w.counts.since_review], [2, 0]);
  const history = (await changes(ctx, session, w.id, '?view=history')).body.items;
  const by = (id) => history.find((i) => i.profile_id === id);
  assert.equal(by(ROBOTSKILLS).publication.state, 'baseline');
  const mhs = by(MHS);
  assert.deepEqual([mhs.publication.state, mhs.dates.first_published_at], ['not_published', null]);
  assert.ok(mhs.dates.source_publication_dates.includes('2026-12-16'), 'the source date is shown as a source date');
  assert.ok(mhs.sources.some((s) => s.url === 'https://www.anthropic.com/news/model-hardware-standard-arm'));
  assert.match(mhs.new_claim.text, /still a research preview.*planned, not completed/);
  assert.deepEqual([actions(mhs).integration, actions(mhs).availability, actions(mhs).economics], ['hold', 'hold', 'no_change']);
  assert.ok(mhs.prior_claim.text && mhs.missing_evidence.length && mhs.next_check.trigger);
  advance(ctx);
  const at = isoOf(ctx);
  setSoftware(ctx, seal(unsealed, at));
  const since = (await changes(ctx, session, w.id)).body;
  assert.deepEqual(since.items.map((i) => [i.profile_id, i.dates.first_published_at, i.new_since_review]), [[MHS, at, true]]);
  assert.deepEqual((await changes(ctx, session, w.id)).body.items, since.items);
  await review(ctx, session, w.id, since.review_token);
  assert.deepEqual((await changes(ctx, session, w.id)).body.items, []);
});

test('the event contract: committed file valid; invented receipts, gaps in revisions and missing evidence refused', () => {
  assert.deepEqual(softwareEventsProblems(committed), []);
  const broken = (edit) => { const f = structuredClone(unsealed); edit(Object.fromEntries(f.events.map((e) => [e.profile_id, e])), f); return softwareEventsProblems(f); };
  const receipt = { pages_run: '1234567890', commit: 'a'.repeat(40), kind: 'github_pages_publication' };
  for (const edit of [
    (e) => { e[MHS].first_published_at = '2026-12-17T10:00:00Z'; },
    (e) => { e[ROBOTSKILLS].first_published_at = '2026-12-17T10:00:00Z'; e[ROBOTSKILLS].receipt = receipt; },
    (e) => { e[MHS].missing_evidence = []; },
    (e) => { e[MHS].new_claim.source_ids = ['nowhere']; },
    (e) => { e[MHS].revision = 2; e[MHS].event_id = `se_${MHS}_r2`; },
    (e) => { e[MHS].impact[0].action = 'approve'; },
    (e) => { e[MHS].private_notes = 'x'; },
    (e, f) => { f.events.push(structuredClone(e[MHS])); },
  ]) assert.ok(broken(edit).length, String(edit));
  const sealed = seal(unsealed, '2026-12-18T10:00:00Z');
  assert.throws(() => seal(sealed, '2026-12-19T10:00:00Z'), /already sealed/);
  assert.throws(() => sealSoftwareEvent(unsealed, { eventId: `se_${ROBOTSKILLS}_r1`, publishedAt: '2026-12-18T10:00:00Z', pagesRun: '1234567890', commit: 'a'.repeat(40) }), /not a product update/);
});

test('mixed lists: "any" shares one ledger; "all" is refused across sources and for two offers or two profiles', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  for (const criteria of [[deployment, offer('off_synth_raas')], [software(MHS), offer('off_synth_raas')], [offer('off_synth_purchase'), offer('off_synth_raas')], [software(MHS), software(ROBOTSKILLS)]]) {
    const r = await create(ctx, session, criteria, { match: 'all' });
    assert.deepEqual([r.status, r.body.error], [400, 'incompatible_criteria']);
  }
  assert.equal((await create(ctx, session, [offer('off_synth_raas')], { match: 'all' })).status, 201);
  const w = (await create(ctx, session, [deployment, software(MHS), offer('off_synth_purchase')])).body.watchlist;
  advance(ctx);
  setSoftware(ctx, seal(unsealed, isoOf(ctx)));
  await changes(ctx, session, w.id);
  advance(ctx);
  setOffers(ctx, addVersion(syntheticRecords(), 'off_synth_purchase', { offer_status: 'withdrawn', first_published_at: isoOf(ctx) }));
  await changes(ctx, session, w.id);
  advance(ctx);
  assert.equal((await runImport(ctx.db, workbook({ updates: [...BASE, ...more([4])], rec: moreRec([4]) }), ctx.now(), { relationsConfig })).ok, true);
  const p1 = (await changes(ctx, session, w.id, '?limit=2')).body;
  assert.equal(p1.counts.since_review, 3);
  assert.deepEqual(p1.items.map((i) => i.source), ['software-decision-events', 'commercial-offer-changes']);
  await review(ctx, session, w.id, p1.review_token);
  assert.deepEqual((await changes(ctx, session, w.id)).body.items.map((i) => i.event_id), ['du_a00000000004'], 'the unread page stays unread');
});

test('following an offer late never turns a publication from before the last review into a new one', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  const w = (await create(ctx, session, [deployment])).body.watchlist;
  advance(ctx);
  setOffers(ctx, addVersion(syntheticRecords(), 'off_synth_purchase', { offer_status: 'withdrawn', first_published_at: isoOf(ctx) }));
  assert.deepEqual((await changes(ctx, session, w.id)).body.items, [], 'an offer the list does not follow');
  advance(ctx);
  assert.equal((await runImport(ctx.db, workbook({ updates: [...BASE, ...more([4])], rec: moreRec([4]) }), ctx.now(), { relationsConfig })).ok, true);
  const since = (await changes(ctx, session, w.id)).body;
  assert.deepEqual(since.items.map((i) => i.event_id), ['du_a00000000004']);
  await review(ctx, session, w.id, since.review_token);
  advance(ctx);
  const edited = await body(await ctx.call('PATCH', `/v1/watchlists/${w.id}`, { token: session, body: { criteria: [deployment, offer('off_synth_purchase')] } }));
  assert.equal(edited.status, 200);
  assert.equal(edited.body.watchlist.counts.since_review, 0);
  const past = (await changes(ctx, session, w.id, '?view=history&limit=50')).body.items.find((i) => i.event_id === 'ofv_synth_purchase_v2');
  assert.equal(past.new_since_review, false);
});

test('a failed source is a 503 for the lists that need it, never "no changes"; other lists and their cursors keep working', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  const id = async (c) => (await create(ctx, session, [c])).body.watchlist.id;
  const lists = { offer: await id(offer('off_synth_raas')), software: await id(software(MHS)), deployment: await id(deployment) };
  const cursor = (await changes(ctx, session, lists.deployment, '?view=history&limit=1')).body.next_cursor;
  assert.ok(cursor);
  const failures = [
    ['offer', 'commercial_offers_unavailable', 'commercial_offer', () => ctx.publicFiles.set(OFFERS_PATH, JSON.stringify({ ...snapshotOf(syntheticRecords()), private_notes: 'must never leak' }))],
    ['software', 'software_events_unavailable', 'software_profile', () => ctx.publicFiles.set(SOFTWARE_EVENTS_PATH, JSON.stringify({ ...unsealed, private_notes: 'must never leak' }))],
    ['software', 'software_events_unavailable', 'software_profile', () => ctx.publicFiles.delete(SOFTWARE_EVENTS_PATH)],
    ['software', 'software_events_unavailable', 'software_profile', () => ctx.publicFiles.delete(SOFTWARE_PATH)],
  ];
  for (const [family, code, type, breakIt] of failures) {
    setOffers(ctx, syntheticRecords());
    setSoftware(ctx, unsealed);
    breakIt();
    const bad = await changes(ctx, session, lists[family]);
    assert.deepEqual([bad.status, bad.body.error], [503, code]);
    assert.ok(!JSON.stringify(bad.body).includes('must never leak'));
    const all = (await body(await ctx.call('GET', '/v1/watchlists', { token: session }))).body.watchlists;
    const counts = (k) => all.find((x) => x.id === lists[k]).counts;
    assert.deepEqual(counts(family), { matched: null, since_review: null, unavailable: code });
    assert.equal(counts(family === 'offer' ? 'software' : 'offer').unavailable, undefined);
    assert.equal((await ctx.call('GET', `/v1/watchlists/targets?type=${type}`, { token: session })).status, 503);
    assert.equal((await changes(ctx, session, lists.deployment, `?view=history&limit=1&cursor=${cursor}`)).status, 200, 'an unrelated source never breaks a Deployments cursor');
  }
});

test('private access: another account, an ungranted key and a read-only key stay within their limits', async () => {
  const ctx = await world();
  const owner = await signIn(ctx);
  const other = await signIn(ctx, 'other@example.com');
  await sendWebhook(ctx, subscriptionEvent({ id: 'evt_wld', accountId: owner.accountId, customer: 'cus_wld', subscriptionId: 'sub_wld' }));
  const w = (await create(ctx, owner.session, [offer('off_synth_purchase'), software(MHS)])).body.watchlist;
  assert.equal((await changes(ctx, other.session, w.id)).status, 404);
  assert.equal((await ctx.call('GET', `/v1/watchlists/${w.id}/changes`)).status, 401);
  advance(ctx);
  setOffers(ctx, addVersion(syntheticRecords(), 'off_synth_purchase', { offer_status: 'withdrawn', first_published_at: isoOf(ctx) }));
  const token = (await changes(ctx, owner.session, w.id)).body.review_token;
  assert.equal((await review(ctx, other.session, w.id, token)).status, 404);
  const key = (await (await ctx.call('POST', '/v1/api-keys', { token: owner.session, body: { label: 'agent' } })).json()).api_key;
  assert.equal((await changes(ctx, key, w.id)).status, 403);
  const keyId = (await (await ctx.call('GET', '/v1/api-keys', { token: owner.session })).json()).keys.find((k) => k.label === 'agent').id;
  await ctx.call('POST', `/v1/watchlists/agents/${keyId}`, { token: owner.session, body: { access: 'read' } });
  assert.equal((await changes(ctx, key, w.id)).status, 200);
  assert.equal((await review(ctx, key, w.id, token)).status, 403);
  assert.equal((await changes(ctx, owner.session, w.id)).body.items.length, 1, 'a refused review moves nothing');
});

test('MCP parity: an agent reads the same items and impact as the web', async () => {
  const ctx = await world();
  const { session, accountId } = await signIn(ctx);
  await sendWebhook(ctx, subscriptionEvent({ id: 'evt_wlm', accountId, customer: 'cus_wlm', subscriptionId: 'sub_wlm' }));
  const key = (await (await ctx.call('POST', '/v1/api-keys', { token: session, body: { label: 'agent' } })).json()).api_key;
  const keyId = (await (await ctx.call('GET', '/v1/api-keys', { token: session })).json()).keys.find((k) => k.label === 'agent').id;
  await ctx.call('POST', `/v1/watchlists/agents/${keyId}`, { token: session, body: { access: 'write' } });
  const c = new Client({ name: 'wl-decisions', version: '1' });
  await c.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: { ...Object.fromEntries(new Headers(init.headers)), authorization: `Bearer ${key}` } }) }));
  try {
    const call = async (name, args) => { const r = await c.callTool({ name, arguments: args }); const v = JSON.parse(r.content[0].text); assert.ok(!r.isError, JSON.stringify(v)); return v; };
    assert.deepEqual((await call('find_watch_targets', { type: 'software_profile', query: MHS })).targets.map((t) => t.id), [MHS]);
    assert.deepEqual((await call('find_watch_targets', { type: 'commercial_offer', query: 'off_synth_legacy' })).targets.map((t) => t.id), ['off_synth_legacy']);
    const w = (await call('create_watchlist', { name: 'Assessment', criteria: [software(MHS), offer('off_synth_legacy')] })).watchlist;
    const viaMcp = await call('get_watchlist_changes', { watchlist_id: w.id, view: 'history' });
    const viaHttp = (await changes(ctx, session, w.id, '?view=history')).body;
    assert.deepEqual(viaMcp.items, viaHttp.items);
    assert.equal(viaMcp.items.length, 3);
    const gone = viaMcp.items.find((i) => i.event_id === 'ofv_synth_legacy_v2');
    assert.deepEqual([gone.change.id, actions(gone).economics], ['withdrawn', 'revisit']);
  } finally { await c.close(); }
});
