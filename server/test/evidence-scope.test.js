// Evidence-scope clarifications after the client trials (follow-up to #981, 18 Dec 2026): how to read a published offer
// withdrawal, the model ID gap of the reviewed next-generation Stretch announcement, and the scope of Kepler's assembly
// note. All three are additive to existing public read results. Real fixtures only: the synthetic commercial offers, the
// published Other Robots atlas and capability relations, and the generated company search documents.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { setup, fixtureWorkbook } from './helpers.js';
import { buildOffersSnapshot, readOffers } from '../src/offers/atlas.js';
import { OFFERS_PATH } from '../src/offers/public.js';
import { CHANGES_LIMIT, OFFER_CHANGES_INTERPRETATION, getOffer, offerChanges, offerIndex } from '../src/offers/service.js';
import { offerEntries, offerItemOf } from '../src/watchlists/offer-events.js';
import { OTHER_ROBOTS_PATH } from '../src/other-robots/public.js';
import { STRETCH_NEXT_GEN_LAUNCH, stretchDisambiguation } from '../src/search/other-robots.js';
import { ASSEMBLY_SCOPE, ASSEMBLY_SCOPE_SECTION, search } from '../src/search/index.js';
import { syntheticWorkbook } from '../../tools/fixtures/commercial-offers/synthetic.mjs';
import { companySearchDocuments, keplerAssemblyEvidence, publicModel } from '../../tools/build-pages.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const parse = (r) => JSON.parse(r.content[0].text);
async function connect(ctx) {
  const client = new Client({ name: 'evidence-scope-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), {
    fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers)) }),
  }));
  return client;
}

// ---- 1. Public offer_changes: how to read a withdrawal.

const offerSnapshot = () => buildOffersSnapshot(readOffers(syntheticWorkbook()), { exportedAt: '2026-12-02T10:00:00.000Z' });
const RESPONSE_KEYS = ['basis', 'total', 'limit', 'offset', 'changes', 'versions_without_publication_time', 'note', 'interpretation', 'snapshot'];

test('offer_changes carries the same interpretation on every response, including responses with no events', () => {
  const ix = offerIndex(offerSnapshot());
  const calls = [{}, { basis: 'published' }, { offer: 'off_synth_legacy' }, { offer: 'off_synth_raas', basis: 'published' }, { since: '2099-01-01' }, { offset: 100000 }, { limit: 1 }];
  for (const params of calls) {
    const r = offerChanges(ix, params);
    assert.deepEqual(Object.keys(r), RESPONSE_KEYS, JSON.stringify(params));
    assert.deepEqual(r.interpretation, OFFER_CHANGES_INTERPRETATION, JSON.stringify(params));
  }
  assert.equal(offerChanges(ix, { basis: 'published' }).total, 0, 'an empty feed still explains itself');
  assert.equal(offerChanges(ix, { since: '2099-01-01' }).changes.length, 0);
  // Invalid input is still refused before anything is returned.
  assert.throws(() => offerChanges(ix, { since: 'yesterday' }), (e) => e.code === 'invalid_parameter' || /since/.test(e.message));
});

test('the interpretation names only fields every event returns, and matches the events and the watchlist impact', () => {
  const ix = offerIndex(offerSnapshot());
  const all = offerChanges(ix, { limit: CHANGES_LIMIT.max });
  assert.ok(all.changes.length > 1);
  const I = OFFER_CHANGES_INTERPRETATION;
  for (const e of all.changes) for (const f of I.fields_referenced) assert.ok(f in e, `${e.offer_version_id}: ${f}`);
  assert.ok(I.fields_referenced.includes(I.event_key) && I.fields_referenced.includes(I.withdrawal.prior_version_field));
  assert.ok(I.fields_referenced.includes(I.withdrawal.identified_by.field));
  // One event per offer_version_id: the key the interpretation tells clients to deduplicate by is unique.
  const ids = all.changes.map((e) => e.offer_version_id);
  assert.equal(new Set(ids).size, ids.length);
  // The withdrawal is one event that points to the version it replaces; that version is still its own event, unchanged.
  const gone = all.changes.filter((e) => e[I.withdrawal.identified_by.field] === I.withdrawal.identified_by.value);
  assert.deepEqual(gone.map((e) => [e.offer_version_id, e.supersedes]), [['ofv_synth_legacy_v2', 'ofv_synth_legacy_v1']]);
  assert.equal(all.changes.filter((e) => e.offer_id === 'off_synth_legacy').length, getOffer(ix, 'off_synth_legacy').history.length, 'no separate impact event');
  assert.ok(all.changes.some((e) => e.offer_version_id === gone[0].supersedes), 'the prior version stays on record');
  // The watchlist item for the same event already carries the impact: economics and route reopen, technical fit does not.
  const entry = offerEntries(ix).find((x) => x.update_id === 'ofv_synth_legacy_v2');
  const item = offerItemOf({ entry }, { today: '2027-01-15' });
  const actions = Object.fromEntries(item.decision_impact.map((d) => [d.decision, d.action]));
  assert.deepEqual(actions, { economics: 'revisit', commercial_route: 'revisit', technical_fit: 'no_change' });
  assert.equal(I.withdrawal.technical_evidence, 'unchanged_by_withdrawal_alone');
  assert.equal(I.withdrawal.commercial_and_economic_impact, 'same_event');
  assert.equal(item.earlier_evidence, 'retained');
  // Recorded history is not a publication: in the synthetic snapshot nothing has a publication time.
  assert.ok(all.changes.every((e) => e.publication_time_known === false));
  assert.match(I.history, /publication_time_known false is recorded history, not a new publication/);
});

test('the public feed grants nothing and stays within commercial offers', async () => {
  const I = OFFER_CHANGES_INTERPRETATION;
  assert.equal(I.applies_to, 'commercial_offer_versions');
  assert.deepEqual(I.access, { ...I.access, feed: 'public_read_only', watchlist_read: false, watchlist_write: false, plan_edits: false, outbound_notifications: false });
  assert.doesNotMatch(JSON.stringify(I), /deployment|software|benchmark|planner/i, 'no claim about other subject types');
  assert.ok(Object.isFrozen(I) && Object.isFrozen(I.withdrawal) && Object.isFrozen(I.access));
  // Reading the public feed without credentials does not open an account watchlist.
  const ctx = await setup();
  ctx.publicFiles.set(OFFERS_PATH, JSON.stringify(offerSnapshot()));
  assert.equal((await ctx.call('GET', '/v1/offers/changes')).status, 200);
  assert.equal((await ctx.call('GET', '/v1/watchlists')).status, 401);
});

test('HTTP and MCP return the same interpretation as the shared service', async () => {
  const ctx = await setup();
  const snap = offerSnapshot();
  ctx.publicFiles.set(OFFERS_PATH, JSON.stringify(snap));
  const ix = offerIndex(snap);
  const client = await connect(ctx);
  try {
    for (const params of [{}, { basis: 'published' }, { offer: 'off_synth_legacy' }]) {
      const http = await ctx.call('GET', `/v1/offers/changes?${new URLSearchParams(params)}`);
      assert.equal(http.status, 200);
      const body = await http.json();
      assert.deepEqual(body, JSON.parse(JSON.stringify(offerChanges(ix, params))));
      assert.deepEqual(parse(await client.callTool({ name: 'offer_changes', arguments: params })), body);
    }
  } finally { await client.close(); }
});

// ---- 2. The next-generation Stretch announcement has no verified generation model ID.

const BD = 'OR-M-BD-STRETCH';
const HALDENSLEBEN = 'OR-C-OTTO-GROUP-HALDENSLEBEN-STRETCH';
async function atlasCtx() {
  const ctx = await setup({ workbook: fixtureWorkbook() });
  ctx.publicFiles.set(OTHER_ROBOTS_PATH, readFileSync(new URL('../../data/other-robots/atlas.json', import.meta.url), 'utf8'));
  return ctx;
}
const searchHttp = async (ctx, q, category = '') => (await ctx.call('GET', `/v1/search?category=${category}&q=${encodeURIComponent(q)}`)).json();

test('the gap is tied to the reviewed mapping, which links no catalogue model to the launch', () => {
  const cap = read('data/capabilities/relations.json').capabilities.find((c) => c.id === 'cap-stretch-next-gen-upgrades');
  assert.deepEqual(cap.robot_scope.refs, [...STRETCH_NEXT_GEN_LAUNCH.model_refs]);
  assert.equal(STRETCH_NEXT_GEN_LAUNCH.model_refs.length, 0);
});

test('Stretch searches carry an explicit model ID gap on the announcement, without changing models or results', async () => {
  const ctx = await atlasCtx(), client = await connect(ctx);
  try {
    for (const q of ['Stretch Gen 2', 'next-generation Stretch', 'Boston Dynamics Stretch', 'Stretch Hello Robot', 'STRETCH segunda generación']) {
      const r = await searchHttp(ctx, q);
      const d = r.identity_disambiguation;
      assert.ok(d, q);
      const gap = d.announcements[0].model_id_gap;
      assert.deepEqual(gap, {
        status: 'no_verified_generation_model_id', generation_model_id: null, scope: 'this_reviewed_announcement_mapping',
        checked_at: STRETCH_NEXT_GEN_LAUNCH.source.checked_at, linked_model_ids: [], same_maker_model_ids_not_linked: [BD],
        source_role: 'launch_announcement_not_model_evidence', note: gap.note,
      }, q);
      assert.match(gap.note, /links no catalogue model ID to the announced generation/);
      // The listed record keeps its own version: no generation is written onto it.
      assert.deepEqual(d.makers.find((g) => g.manufacturer === 'Boston Dynamics').models, [{ model_id: BD, manufacturer: 'Boston Dynamics', name: 'Stretch', version: null }]);
      assert.ok(!JSON.stringify(r.results).includes('model_id_gap'), 'results are not annotated');
      assert.deepEqual(parse(await client.callTool({ name: 'search_catalogue', arguments: { query: q } })), r, `${q}: MCP`);
    }
    // The existing exact-version gap is unchanged beside it, and a site case gains no generation.
    const g2 = await searchHttp(ctx, 'Stretch Gen 2');
    assert.equal(g2.identity_gap.status, 'exact_version_not_recorded');
    const halden = (await searchHttp(ctx, 'Haldensleben')).results.find((x) => x.id === HALDENSLEBEN);
    assert.equal(halden.identity.models[0].version, null);
    assert.equal((await searchHttp(ctx, 'stretch wrapping', 'other-robots')).identity_disambiguation, undefined);
  } finally { await client.close(); }
});

test('the gap describes this announcement only: it is derived from the models given and never sets a version', () => {
  const bd = { model_id: BD, manufacturer: 'Boston Dynamics', name: 'Stretch', version: null };
  const versioned = stretchDisambiguation([{ ...bd, version: 'Fictional 9' }], 'boston dynamics stretch');
  assert.equal(versioned.makers[0].models[0].version, 'Fictional 9', 'a record keeps its own version');
  assert.match(versioned.announcements[0].note, /stated only by that record's own version/);
  assert.equal(versioned.announcements[0].model_id_gap.generation_model_id, null);
  const other = { model_id: 'OR-M-FICTIONAL', manufacturer: 'Fictional Maker', name: 'Stretch X', version: null };
  const noBd = stretchDisambiguation([other], 'stretch next gen');
  assert.deepEqual(noBd.announcements[0].model_id_gap.same_maker_model_ids_not_linked, [], 'another maker is never listed');
  assert.equal(stretchDisambiguation([bd], 'stretch'), null, 'no notice, no gap');
});

// ---- 3. Kepler's assembly note: an adjacent scope, the note itself verbatim.

const model = publicModel();
const kepler = model.companies.find((c) => c.path === '/companies/kepler/');
const evidence = keplerAssemblyEvidence(kepler);
const documents = companySearchDocuments(model);
const keplerDoc = documents.find((d) => d.link === '/companies/kepler/');
const hitAt = (r, link) => r.results.find((x) => x.category === 'companies' && x.link === link);

test('company hits with the validated assembly evidence carry assembly_scope right after it; no other result does', async () => {
  const { db } = await setup();
  assert.equal(evidence.section, ASSEMBLY_SCOPE_SECTION);
  for (const scope of ['preview', 'full']) for (const q of ['Kepler Astra', 'Kepler Astra cycle time', 'Astra Kepler', 'Kepler']) {
    const r = await search(db, { scope, q, companyDocuments: documents });
    const hit = hitAt(r, '/companies/kepler/');
    assert.deepEqual(hit.assembly_evidence, evidence, `${scope}: ${q}: verbatim`);
    assert.deepEqual(hit.assembly_scope, ASSEMBLY_SCOPE, `${scope}: ${q}`);
    const keys = Object.keys(hit);
    assert.equal(keys.indexOf('assembly_scope'), keys.indexOf('assembly_evidence') + 1, 'adjacent');
    for (const other of r.results.filter((x) => x !== hit)) assert(!('assembly_scope' in other), other.link);
  }
  for (const q of ['Astra', 'GPT-6.3 Astra', 'assembly', 'workstation', 'Unitree']) {
    assert(!(await search(db, { scope: 'preview', q, companyDocuments: documents })).results.some((x) => 'assembly_scope' in x), q);
  }
  const ctx = await setup({ companyDocuments: documents });
  const body = await (await ctx.call('GET', `/v1/search?q=${encodeURIComponent('Kepler Astra')}`)).json();
  assert.deepEqual(hitAt(body, '/companies/kepler/').assembly_scope, ASSEMBLY_SCOPE);
});

test('the scope restates no fact of the note and only qualifies it', () => {
  assert.deepEqual(Object.keys(ASSEMBLY_SCOPE), ['qualifies', 'basis', 'exact_robot_version', 'ai_model_role_in_execution', 'exclusive_cause', 'note']);
  assert.deepEqual([ASSEMBLY_SCOPE.exact_robot_version, ASSEMBLY_SCOPE.ai_model_role_in_execution, ASSEMBLY_SCOPE.exclusive_cause], ['unknown', 'unclear', 'not_established']);
  const text = JSON.stringify(ASSEMBLY_SCOPE);
  assert.doesNotMatch(text, /\d|seconds|\brings?\b|workstation|GPT|Astra|Kepler|SAIC|deploy|production/i);
  for (const sentence of evidence.note.split(/(?<=\.)\s+/).filter((s) => s.length > 20)) assert(!text.includes(sentence), sentence);
  assert.ok(Object.isFrozen(ASSEMBLY_SCOPE));
});

test('malformed, foreign or revised evidence never gets the scope', async () => {
  const { db } = await setup();
  const q = 'Kepler Astra';
  for (const doc of [
    { ...keplerDoc, assembly_evidence: { ...evidence, video_url: 'http://example.com/video' } },
    { ...keplerDoc, assembly_evidence: { ...evidence, note: '' } },
    { ...keplerDoc, assembly_haystack: undefined },
  ]) assert(!(await search(db, { scope: 'preview', q, companyDocuments: [doc] })).results.some((x) => 'assembly_evidence' in x || 'assembly_scope' in x));
  // Valid evidence of another profile is served as before, without Kepler's qualification.
  const foreign = { ...keplerDoc, link: '/companies/other/', assembly_evidence: { ...evidence, section: '/companies/other/#assembly-demonstration' } };
  const f = hitAt(await search(db, { scope: 'preview', q, companyDocuments: [foreign] }), '/companies/other/');
  assert.deepEqual(f.assembly_evidence, foreign.assembly_evidence);
  assert.equal(f.assembly_scope, undefined);
  // A revised note that no longer says the robot was unidentified loses the qualification, never the note.
  const revised = { ...keplerDoc, assembly_evidence: { ...evidence, note: evidence.note.replace('did not identify the exact robot version', 'named a robot') } };
  assert.notEqual(revised.assembly_evidence.note, evidence.note);
  const rv = hitAt(await search(db, { scope: 'preview', q, companyDocuments: [revised] }), '/companies/kepler/');
  assert.equal(rv.assembly_evidence.note, revised.assembly_evidence.note);
  assert.equal(rv.assembly_scope, undefined);
});
