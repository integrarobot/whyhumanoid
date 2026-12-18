// Client-trial fixes (18 Dec 2026): Stretch identity disambiguation and compact case evidence in search results.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { setup, fixtureWorkbook, signIn, sendWebhook, subscriptionEvent } from './helpers.js';
import { contentHash, snapshotContent } from '../src/other-robots/atlas.js';
import { EVIDENCE_ORIGIN } from '../src/other-robots/contract.js';
import { OTHER_ROBOTS_PATH } from '../src/other-robots/public.js';
import {
  CASE_SOURCE_LIMIT, LINKED_EVIDENCE_MAX_CHARS, STRETCH_NEXT_GEN_LAUNCH, linkedCaseEvidence, namesCaseSiteOrId, stretchDisambiguation,
} from '../src/search/other-robots.js';

const atlas = () => JSON.parse(readFileSync(new URL('../../data/other-robots/atlas.json', import.meta.url), 'utf8'));
const relations = () => JSON.parse(readFileSync(new URL('../../data/capabilities/relations.json', import.meta.url), 'utf8'));
const parse = (r) => JSON.parse(r.content[0].text);
const BD = 'OR-M-BD-STRETCH';
const HELLO3 = 'OR-M-HELLO-STRETCH-3';
const HELLO4 = 'OR-M-HELLO-STRETCH-4';
const HALDENSLEBEN = 'OR-C-OTTO-GROUP-HALDENSLEBEN-STRETCH';
const FALSET = 'OR-C-FERMATOR-FALSET-MIR1200';
const MILWAUKIE = 'OR-C-BOBS-RED-MILL-UR20';
const SENGKANG = 'OR-C-SKH-MIR250-HOSPITAL-LOGISTICS';
const MAUSER = 'OR-C-MAUSER-OTTO-1500';

async function fixture(snapshot = atlas()) {
  const ctx = await setup({ workbook: fixtureWorkbook() });
  ctx.publicFiles.set(OTHER_ROBOTS_PATH, JSON.stringify(snapshot));
  return ctx;
}
async function get(ctx, q, { category = '', token } = {}) {
  const r = await ctx.call('GET', `/v1/search?category=${category}&q=${encodeURIComponent(q)}`, { token });
  assert.equal(r.status, 200, q);
  return r.json();
}
async function connect(ctx) {
  const client = new Client({ name: 'client-evidence-regression', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), {
    fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers)) }),
  }));
  return client;
}
const caseOf = (id) => atlas().cases.find((c) => c.case_id === id);
const expectedEvidence = (c) => ({
  reported_date: c.reported_date ?? null,
  evidence_origin: c.evidence_origin,
  evidence_origin_label: EVIDENCE_ORIGIN[c.evidence_origin],
  sources: c.sources.slice(0, CASE_SOURCE_LIMIT).map((s) => ({ url: s.url, title: s.title, publisher: s.publisher, published_at: s.published_at ?? null })),
  sources_recorded: c.sources.length,
});

// ---- The reviewed launch citation.

test('the next-generation Stretch launch citation is the reviewed source and claim of data/capabilities/relations.json', () => {
  const file = relations();
  const source = file.sources.find((s) => s.id === 'bd-stretch-next-gen');
  assert.ok(source, 'reviewed source present');
  const cite = STRETCH_NEXT_GEN_LAUNCH.source;
  for (const k of ['url', 'title', 'publisher', 'published_at', 'checked_at']) assert.equal(cite[k], source[k], k);
  assert.equal(STRETCH_NEXT_GEN_LAUNCH.date, source.published_at);
  const cap = file.capabilities.find((c) => c.id === 'cap-stretch-next-gen-upgrades');
  assert.equal(cap.robot_scope.manufacturer, STRETCH_NEXT_GEN_LAUNCH.manufacturer);
  assert.deepEqual(cap.robot_scope.names, [...STRETCH_NEXT_GEN_LAUNCH.names_in_source]);
  assert.deepEqual(cap.robot_scope.refs, [], 'the launch is linked to no catalogue model');
  const claim = cap.claims.find((c) => c.source_id === source.id);
  assert.deepEqual(claim.as_of, { date: STRETCH_NEXT_GEN_LAUNCH.date, basis: STRETCH_NEXT_GEN_LAUNCH.date_basis });
  // The installed-site evidence states no generation, which is what the notice repeats.
  const site = file.capabilities.find((c) => c.id === 'cap-stretch-container-unloading');
  assert.match(site.robot_scope.note, /does not state a hardware generation/);
});

// ---- Stretch disambiguation through HTTP and MCP.

test('Stretch searches get separate makers, exact live IDs and the launch kept apart, without changing results', async () => {
  const ctx = await fixture(), client = await connect(ctx);
  try {
    for (const q of ['Stretch Hello Robot', 'stretch HELLO robot', 'Hello Robot Stretch 3', 'Boston Dynamics Stretch', 'Stretch', 'Stretch 4',
      'Stretch Gen 2', 'stretch gen2', 'second-generation Stretch', 'STRETCH segunda generación', 'next-generation Stretch', 'Boston Dynamics Stretch 3']) {
      const r = await get(ctx, q);
      const d = r.identity_disambiguation;
      assert.ok(d, q);
      assert.deepEqual(d.makers.map((g) => g.manufacturer).sort(), ['Boston Dynamics', 'Hello Robot'], q);
      const bd = d.makers.find((g) => g.manufacturer === 'Boston Dynamics').models;
      const hello = d.makers.find((g) => g.manufacturer === 'Hello Robot').models;
      assert.deepEqual(bd, [{ model_id: BD, manufacturer: 'Boston Dynamics', name: 'Stretch', version: null }], 'no invented generation');
      assert.deepEqual(hello.map((m) => m.model_id).sort(), [HELLO3, HELLO4]);
      assert.equal(d.announcements.length, 1);
      const a = d.announcements[0];
      assert.equal(a.manufacturer, 'Boston Dynamics');
      assert.equal(a.date, '2026-11-03');
      assert.equal(a.source.url, STRETCH_NEXT_GEN_LAUNCH.source.url);
      assert.match(a.note, /unrelated to Hello Robot Stretch 3 \(OR-M-HELLO-STRETCH-3\), Hello Robot Stretch 4 \(OR-M-HELLO-STRETCH-4\)/);
      assert.match(a.note, /states no generation/);
      assert.match(a.note, /generation of an installed unit needs evidence from that site/);
      // Additive only: no result is the announcement, no model gains a version, no other maker appears.
      assert.ok(!r.results.some((x) => /next.generation|gen 2/i.test(x.title)), q);
      for (const x of r.results.filter((x) => x.category === 'other-robots' && x.record_type === 'model')) {
        assert.ok([BD, HELLO3, HELLO4].includes(x.id), `${q}: ${x.id}`);
      }
      assert.ok(!d.makers.some((g) => g.models.some((m) => !m.name.startsWith('Stretch'))));
      assert.deepEqual(parse(await client.callTool({ name: 'search_catalogue', arguments: { query: q } })), r, `${q}: MCP`);
    }
    // The identity gap is preserved exactly beside the notice.
    const gap = await get(ctx, 'Stretch Gen 2');
    assert.equal(gap.total, 0);
    assert.equal(gap.identity_gap.status, 'exact_version_not_recorded');
    assert.deepEqual(new Set(gap.identity_gap.known_models.map((m) => m.model_id)), new Set([BD, HELLO3, HELLO4]));
    // Same results as before for the existing maker-qualified searches.
    const hello = await get(ctx, 'Hello Robot Stretch 3', { category: 'other-robots' });
    assert.ok(!hello.results.some((x) => x.id === BD || x.id === HALDENSLEBEN));
    const bd = await get(ctx, 'Boston Dynamics Stretch', { category: 'other-robots' });
    assert.ok(!bd.results.some((x) => x.id === HELLO3 || x.id === HELLO4));
  } finally { await client.close(); }
});

test('the Stretch notice is hidden for unrelated queries, another category and an unread atlas, and is the same for subscribers', async () => {
  const ctx = await fixture();
  const wrapping = await get(ctx, 'stretch wrapping', { category: 'other-robots' });
  assert.ok(wrapping.results.some((x) => x.id === MAUSER), 'the verb in another case still finds it');
  assert.equal(wrapping.identity_disambiguation, undefined, 'stretch-wrapping is not the Stretch robot');
  for (const q of ['Spot', 'palletizing', 'Haldensleben', 'Hello Robot', 'stretchable']) assert.equal((await get(ctx, q)).identity_disambiguation, undefined, q);
  assert.equal((await get(ctx, 'Stretch', { category: 'humanoids' })).identity_disambiguation, undefined);
  const account = await signIn(ctx);
  await sendWebhook(ctx, subscriptionEvent({ accountId: account.accountId }));
  assert.deepEqual((await get(ctx, 'Stretch Hello Robot', { token: account.session })).identity_disambiguation, (await get(ctx, 'Stretch Hello Robot')).identity_disambiguation);
  ctx.publicFiles.delete(OTHER_ROBOTS_PATH);
  const unread = await get(ctx, 'Stretch Hello Robot');
  assert.equal(unread.incomplete, true);
  assert.equal(unread.identity_disambiguation, undefined);
});

test('the notice is derived from the models given, never assumed', () => {
  const bd = { model_id: BD, manufacturer: 'Boston Dynamics', name: 'Stretch', version: null };
  const only = stretchDisambiguation([bd], 'boston dynamics stretch');
  assert.deepEqual(only.makers.map((g) => g.manufacturer), ['Boston Dynamics']);
  assert.doesNotMatch(JSON.stringify(only), /Hello Robot|unrelated/);
  assert.ok(stretchDisambiguation([bd], 'stretch', { matches: [{ record_type: 'model', row_id: BD }] }), 'a found Stretch model');
  assert.equal(stretchDisambiguation([bd], 'stretch'), null, 'nothing found, no maker, no generation');
  const versioned = stretchDisambiguation([{ ...bd, version: 'Fictional 9' }], 'boston dynamics stretch');
  assert.doesNotMatch(versioned.announcements[0].note, /states no generation/);
  assert.match(versioned.announcements[0].note, /stated only by that record's own version/);
  const other = { model_id: 'OR-M-FICTIONAL', manufacturer: 'Fictional Maker', name: 'Stretch X', version: null };
  const noBd = stretchDisambiguation([other], 'stretch next gen');
  assert.match(noBd.announcements[0].note, /holds no Boston Dynamics Stretch model record/);
  assert.match(noBd.announcements[0].note, /unrelated to Fictional Maker Stretch X \(OR-M-FICTIONAL\)/);
  assert.equal(stretchDisambiguation([{ ...bd, name: 'Spot' }], 'boston dynamics stretch'), null, 'no Stretch model, no notice');
  assert.equal(stretchDisambiguation([bd], 'stretch wrapping', { matches: [] }), null, 'no maker, generation or Stretch result');
  assert.ok(stretchDisambiguation([bd], 'stretch wrapping', { matches: [{ record_type: 'case', identity: { model_ids: [BD] } }] }));
  assert.equal(stretchDisambiguation([bd], 'boston dynamics'), null, 'the name itself must be asked about');
});

// ---- Case evidence.

test('four published sites carry exact dates, origin and sources, plus their whole description and limitations', async () => {
  const ctx = await fixture(), client = await connect(ctx);
  try {
    for (const [q, id] of [
      ['Haldensleben', HALDENSLEBEN], ['HALDENSLEBEN', HALDENSLEBEN], ['Hermes Haldensleben Alemania', HALDENSLEBEN],
      ['Falset', FALSET], ['falset España', FALSET],
      ['Milwaukie', MILWAUKIE], ['milwaukie oregon', MILWAUKIE],
      ['Sengkang General Hospital', SENGKANG], ['Sengkang General Hospital Singapur', SENGKANG],
      [HALDENSLEBEN, HALDENSLEBEN],
    ]) {
      for (const category of ['other-robots', '']) {
        const r = await get(ctx, q, { category });
        const cases = r.results.filter((x) => x.category === 'other-robots' && x.record_type === 'case');
        assert.deepEqual(cases.map((x) => x.id), [id], `${q} [${category}]`);
        const hit = cases[0], c = caseOf(id);
        assert.equal(hit.link, `/other-robots/cases/#${id}`, 'official link unchanged');
        assert.deepEqual(hit.case_evidence, expectedEvidence(c), q);
        assert.deepEqual(hit.linked_evidence, {
          case_id: id, link: hit.link, scope: hit.linked_evidence.scope, status: 'complete',
          description: c.description, limitations: c.limitations,
        }, `${q}: unabridged`);
        assert.match(hit.linked_evidence.scope, /not evidence about another site, unit, model or generation/);
        assert.equal(r.other_robots_snapshot.content_sha256, atlas().content_sha256, 'snapshot unchanged');
      }
      assert.deepEqual(parse(await client.callTool({ name: 'search_catalogue', arguments: { query: q, category: 'other-robots' } })), await get(ctx, q, { category: 'other-robots' }));
    }
  } finally { await client.close(); }
});

test('absent dates stay null and identity is never widened by evidence', async () => {
  const ctx = await fixture();
  const milwaukie = (await get(ctx, 'Milwaukie')).results.find((x) => x.id === MILWAUKIE);
  assert.equal(milwaukie.case_evidence.reported_date, null);
  assert.equal(milwaukie.case_evidence.sources[0].published_at, null);
  const falset = (await get(ctx, 'Falset')).results.find((x) => x.id === FALSET);
  assert.equal(falset.case_evidence.sources[0].published_at, null, 'the first source has no date; it is not borrowed from the second');
  assert.equal(falset.case_evidence.sources[1].published_at, '2026-05-28');
  const halden = (await get(ctx, 'Haldensleben')).results.find((x) => x.id === HALDENSLEBEN);
  assert.equal(halden.case_evidence.reported_date, '2026-12-17');
  assert.equal(halden.case_evidence.evidence_origin, 'operator');
  assert.deepEqual(halden.identity.model_ids, [BD]);
  assert.equal(halden.identity.models[0].version, null, 'no generation inferred for installed robots');
  assert.doesNotMatch(JSON.stringify(halden.case_evidence), /Gen 2|next.generation/i);
  // A case without a reviewed model gains none from its evidence.
  const sengkang = (await get(ctx, 'Sengkang General Hospital')).results.find((x) => x.id === SENGKANG);
  assert.deepEqual(sengkang.identity.model_ids, []);
});

test('broad, operator-only and multi-case searches get compact evidence only, never whole texts', async () => {
  const ctx = await fixture();
  for (const q of ['Stretch', 'palletizing', 'Fermator', 'Mauser', 'stretch wrapping']) {
    const r = await get(ctx, q, { category: 'other-robots' });
    for (const x of r.results.filter((x) => x.record_type === 'case')) {
      assert.equal(x.linked_evidence, undefined, `${q}: ${x.id}`);
      assert.ok(x.case_evidence.sources.length <= CASE_SOURCE_LIMIT);
      assert.ok(JSON.stringify(x.case_evidence).length < 2500, `${q}: compact`);
    }
  }
  const page = await (await ctx.call('GET', '/v1/search?category=other-robots')).json();
  assert.ok(page.results.length);
  assert.ok(!page.results.some((x) => x.linked_evidence), 'no query, no whole texts');
  assert.ok(!page.results.some((x) => x.record_type === 'model' && x.case_evidence), 'models carry no case evidence');
  // Pure helpers: a site or id must be named, not just any word of the case.
  const doc = { case_keys: { id: 'or c otto group haldensleben stretch', site: 'haldensleben' } };
  assert.ok(namesCaseSiteOrId(doc, 'haldensleben'));
  assert.ok(!namesCaseSiteOrId(doc, 'otto group'));
  assert.ok(namesCaseSiteOrId({ case_keys: { id: 'x', site: 'falset plant tarragona catalonia' } }, 'falset espana'));
  assert.ok(!namesCaseSiteOrId({ case_keys: { id: 'x', site: 'falset plant tarragona catalonia' } }, 'plant robots'));
  assert.ok(!namesCaseSiteOrId({ case_keys: { id: 'or c x', site: '' } }, 'germany'));
});

test('a description and limitations over the size bound are omitted together with an explicit notice', async () => {
  const snapshot = atlas();
  const record = snapshot.cases.find((c) => c.case_id === HALDENSLEBEN);
  record.description += ' Fictional oversize sentinel.' + ' Fictional padding.'.repeat(Math.ceil(LINKED_EVIDENCE_MAX_CHARS / 18));
  snapshot.content_sha256 = contentHash(snapshotContent(snapshot));
  const ctx = await fixture(snapshot);
  const hit = (await get(ctx, 'Haldensleben', { category: 'other-robots' })).results.find((x) => x.id === HALDENSLEBEN);
  assert.equal(hit.linked_evidence.status, 'omitted_over_size_bound');
  assert.equal(hit.linked_evidence.max_characters, LINKED_EVIDENCE_MAX_CHARS);
  assert.ok(hit.linked_evidence.characters > LINKED_EVIDENCE_MAX_CHARS);
  assert.ok(!('description' in hit.linked_evidence) && !('limitations' in hit.linked_evidence));
  assert.match(hit.linked_evidence.note, /both are omitted rather than shortened/);
  assert.doesNotMatch(JSON.stringify(hit.linked_evidence), /Fictional padding|Human exception handling/);
  assert.deepEqual(hit.case_evidence, expectedEvidence(record), 'compact evidence still served');
  // The pure helper agrees at the boundary.
  const exact = { row_id: 'X', link: '/x/', case_text: { description: 'a'.repeat(LINKED_EVIDENCE_MAX_CHARS - 1), limitations: 'b' } };
  assert.equal(linkedCaseEvidence(exact).status, 'complete');
  exact.case_text.limitations = 'bb';
  assert.equal(linkedCaseEvidence(exact).status, 'omitted_over_size_bound');
});
