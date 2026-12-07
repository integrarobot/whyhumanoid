// Watchlists and relevant change summaries (WH-WATCHLISTS-20261207). Synthetic rows only (fx_ ids, example.com).
// PRIVATE_FIXTURE marks subscriber-only values: they must never reach a public-scope response.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { T0, createTestDb, fixtureWorkbook, sendWebhook, setup, signIn, subscriptionEvent, fromSite } from './helpers.js';
import { runImport } from '../src/import/run.js';
import { runScopedImport } from '../src/import/scoped.js';
import { DEPLOYMENT_HEADERS, recordHash } from '../src/deployments/records.js';
import { UPDATES_TAB, UPDATE_HEADERS } from '../src/deployments/updates.js';
import { robotSlug } from '../src/relations/graph.js';
import { WATCHLIST_SCHEMA, runWatchlistSchema, validWatchlistSchemaRequest } from '../src/watchlists/schema.js';
import { migrationStatements, normaliseSql } from '../src/deployments/schema.js';

const MARK = 'PRIVATE_FIXTURE';
const REC = {
  fx_rec_a1: { dep: 'dep_fx_alpha', src: 'fx_src_a1', date: '2024-03', org: 'Example Org Alpha', model: 'Strider' },
  fx_rec_a2: { dep: 'dep_fx_alpha', src: 'fx_src_a2', date: '2024-03-15', org: 'Example Org Alpha', model: 'Strider' },
  fx_rec_a3: { dep: 'dep_fx_alpha', src: 'fx_src_a3', date: '2025-01-10', org: 'Example Org Alpha', model: 'Strider' },
  fx_rec_b1: { dep: 'dep_fx_beta', src: 'fx_src_b1', date: '2025', org: 'Example Org Beta', model: 'Lifter', country: 'Japan', sector: 'logistics' },
  fx_rec_b2: { dep: 'dep_fx_beta', src: 'fx_src_b2', date: '2025-06-01', org: 'Example Org Beta', model: 'Lifter', country: 'Japan', sector: 'logistics' },
  fx_rec_g1: { dep: 'dep_fx_gamma', src: 'fx_src_g1', date: '2025-02-02', org: 'Example Org Gamma', model: 'Walker', country: 'Spain' },
};
const depRow = (id, over = {}, rec = REC) => {
  const r = rec[id];
  const v = {
    record_id: id, organization_id: `fx_org_${r.dep.slice(7)}`, organization_name: r.org, organization_role: 'customer_operator', organization_country: 'Germany',
    deployment_id: r.dep, manufacturer: 'Example Robotics', robot_model: r.model, robot_version: 'Not disclosed', site_name: `${MARK}_SITE`, city: 'Example City',
    country: r.country ?? 'Germany', sector: r.sector ?? 'automotive_manufacturing', operational_status: 'pilot', task_category: 'material_handling',
    task_description: `${MARK}_TASK`, claim_text: `${MARK}_CLAIM_${id}`, verification_status: 'vendor_reported', source_id: r.src,
    source_title: `Synthetic source ${id}`, source_url: `https://news.example.com/${id}`, source_publisher: 'Example News', publication_date: r.date,
    open_questions_notes: `${MARK}_OPEN_${id}`, ...over,
  };
  return DEPLOYMENT_HEADERS.map((h) => v[h] ?? '');
};
const J = (x) => JSON.stringify(x);
const upd = (o) => ({
  change_types: '["additional_evidence"]', previous_record_ids: '[]', event_date: '', event_date_basis: 'not_established_for_this_group',
  summary: `${MARK}_SUMMARY_${o.update_id}`, limitations: `${MARK}_LIMITATIONS_${o.update_id}`, origin: 'historical_backfill', review_state: 'reviewed',
  recorded_at: '2026-12-01T10:00:00Z', supersedes_update_id: '', correction_reason: '', prior_revisions: '', ...o,
});
// Base history: backfill for alpha (a1+a2) and beta (b1); product updates for alpha (a3) and beta (b2); gamma backfill.
const BASE = [
  upd({ update_id: 'du_a00000000001', deployment_id: 'dep_fx_alpha', record_ids: J(['fx_rec_a1', 'fx_rec_a2']), source_ids: J(['fx_src_a1', 'fx_src_a2']), source_publication_dates: J(['2024-03', '2024-03-15']) }),
  upd({ update_id: 'du_a00000000002', deployment_id: 'dep_fx_alpha', change_types: J(['reported_results']), record_ids: J(['fx_rec_a3']), previous_record_ids: J(['fx_rec_a1', 'fx_rec_a2']), source_ids: J(['fx_src_a3']), source_publication_dates: J(['2025-01-10']), event_date: '2025-01', event_date_basis: 'stated_in_source', origin: 'product_update' }),
  upd({ update_id: 'du_b00000000001', deployment_id: 'dep_fx_beta', change_types: J(['documented_stage_change']), record_ids: J(['fx_rec_b1']), source_ids: J(['fx_src_b1']), source_publication_dates: J(['2025']) }),
  upd({ update_id: 'du_b00000000002', deployment_id: 'dep_fx_beta', change_types: J(['new_task_or_expansion']), record_ids: J(['fx_rec_b2']), previous_record_ids: J(['fx_rec_b1']), source_ids: J(['fx_src_b2']), source_publication_dates: J(['2025-06-01']), origin: 'product_update' }),
  upd({ update_id: 'du_c00000000001', deployment_id: 'dep_fx_gamma', record_ids: J(['fx_rec_g1']), source_ids: J(['fx_src_g1']), source_publication_dates: J(['2025-02-02']) }),
];
const tab = (rows) => [[...UPDATE_HEADERS], ...rows.map((o) => UPDATE_HEADERS.map((h) => o[h] ?? ''))];
const workbook = ({ updates = BASE, rec = REC, over = {} } = {}) => {
  const v = fixtureWorkbook();
  v.Deployments = [[...DEPLOYMENT_HEADERS], ...Object.keys(rec).map((id) => depRow(id, over[id] ?? {}, rec))];
  if (updates) v[UPDATES_TAB] = tab(updates);
  return v;
};
const catalogue = [
  { id: 101, Lab: 'Example Robotics', Robot: 'Strider' },
  { id: 102, Lab: 'Example Robotics', Robot: 'Lifter' },
  { id: 103, Lab: 'Example Robotics', Robot: 'Walker' },
].map((r) => ({ ...r, lab: r.Lab, robot: r.Robot, slug: robotSlug(r.id, r.Lab, r.Robot) }));
const relationsConfig = { aliases: { makers: {}, robots: {} }, catalogue };
// Three more product updates on alpha, for pagination (records a4..a6 each in one new milestone).
const MORE = { ...REC, fx_rec_a4: { ...REC.fx_rec_a3, src: 'fx_src_a4', date: '2026-01-05' }, fx_rec_a5: { ...REC.fx_rec_a3, src: 'fx_src_a5', date: '2026-02-05' }, fx_rec_a6: { ...REC.fx_rec_a3, src: 'fx_src_a6', date: '2026-03-05' } };
const more = (ids) => ids.map((n) => upd({ update_id: `du_a0000000000${n}`, deployment_id: 'dep_fx_alpha', record_ids: J([`fx_rec_a${n}`]), source_ids: J([`fx_src_a${n}`]), source_publication_dates: J([MORE[`fx_rec_a${n}`].date]), origin: 'product_update' }));
const moreRec = (ids) => Object.fromEntries(Object.entries(MORE).filter(([k]) => !/^fx_rec_a[4-6]$/.test(k) || ids.includes(Number(k.slice(-1)))));

const companyId = 'mfr_example_robotics';
async function world() {
  const ctx = await setup();
  const r = await runImport(ctx.db, workbook(), ctx.now(), { relationsConfig });
  assert.equal(r.ok, true, r.error);
  return ctx;
}
async function subscriber(ctx, email = 'buyer@example.com', n = 1) {
  const s = await signIn(ctx, email);
  await sendWebhook(ctx, subscriptionEvent({ id: `evt_${n}`, accountId: s.accountId, customer: `cus_${n}`, subscriptionId: `sub_${n}` }));
  return s;
}
const body = async (res) => ({ status: res.status, body: await res.json() });
const create = (ctx, token, b) => ctx.call('POST', '/v1/watchlists', { token, body: b }).then(body);
const changes = (ctx, token, id, q = '') => ctx.call('GET', `/v1/watchlists/${id}/changes${q}`, { token }).then(body);
const keyFor = async (ctx, session, label = 'agent') => {
  const key = (await (await ctx.call('POST', '/v1/api-keys', { token: session, body: { label } })).json()).api_key;
  const list = (await (await ctx.call('GET', '/v1/api-keys', { token: session })).json()).keys;
  return { key, id: list.find((k) => k.label === label).id };
};
const advance = (ctx, s = 60) => ctx.setNow(ctx.now() + s);
async function publish(ctx, ids) {
  advance(ctx);
  const r = await runImport(ctx.db, workbook({ updates: [...BASE, ...more(ids)], rec: moreRec(ids) }), ctx.now(), { relationsConfig });
  assert.equal(r.ok, true, r.error);
}

test('migration 0017: the schema operation runs exactly the file statements, dry run first, idempotent', async () => {
  const file = migrationStatements(readFileSync(new URL('../migrations/0017_watchlists.sql', import.meta.url), 'utf8'));
  assert.deepEqual(file.map(normaliseSql), WATCHLIST_SCHEMA.map((o) => normaliseSql(o.sql)));
  assert.equal(validWatchlistSchemaRequest({ operation: 'schema-0017', dry_run: true }), true);
  assert.equal(validWatchlistSchemaRequest({ operation: 'schema-0017', sql: 'DROP TABLE x' }), false);
  const db = createTestDb();
  for (const t of ['watchlist_agent_grants', 'watch_event_ledger', 'watchlists']) await db.prepare(`DROP TABLE ${t}`).run();
  await db.prepare('DROP INDEX IF EXISTS watchlists_account').run();
  const dry = await runWatchlistSchema(db, { dryRun: true, now: T0 });
  assert.deepEqual(dry.objects.map((o) => o.status), ['planned', 'planned', 'planned', 'planned']);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'watchlists'").first()).n, 0, 'a dry run writes nothing');
  assert.deepEqual((await runWatchlistSchema(db, { now: T0 })).objects.map((o) => o.status), ['created', 'created', 'created', 'created']);
  assert.deepEqual((await runWatchlistSchema(db, { now: T0 })).objects.map((o) => o.status), ['existed', 'existed', 'existed', 'existed']);
  const ctx = await setup({ adminToken: 'fixture-admin-token' });
  assert.equal((await ctx.call('POST', '/v1/admin/schema/watchlists', { body: { operation: 'schema-0017' } })).status, 401);
  const ok = await ctx.call('POST', '/v1/admin/schema/watchlists', { body: { operation: 'schema-0017', dry_run: true }, headers: { 'x-admin-token': 'fixture-admin-token' } });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).migration, '0017_watchlists');
});

test('a server without the 0017 tables answers watchlists_unavailable, and grants read as none', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  for (const t of ['watchlist_agent_grants', 'watch_event_ledger', 'watchlists']) await ctx.db.prepare(`DROP TABLE ${t}`).run();
  const res = await ctx.call('GET', '/v1/watchlists', { token: session });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'watchlists_unavailable');
});

test('authentication and explicit grants: none by default, read stays read, write is separate, revocation applies to the next call', async () => {
  const ctx = await world();
  assert.equal((await ctx.call('GET', '/v1/watchlists')).status, 401);
  assert.equal((await ctx.call('GET', '/v1/watchlists', { token: 'whk_not_a_key' })).status, 401);
  const { session } = await subscriber(ctx);
  const { key, id } = await keyFor(ctx, session);
  // An existing catalogue key gains nothing implicitly.
  const denied = await ctx.call('GET', '/v1/watchlists', { token: key });
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).error, 'watchlist_access_not_granted');
  assert.equal((await ctx.call('GET', '/v1/datasets/deployments', { token: key })).status, 200, 'catalogue access is unchanged');
  // Grants are set by the browser session only.
  assert.equal((await ctx.call('POST', `/v1/watchlists/agents/${id}`, { token: key, body: { access: 'write' } })).status, 403);
  assert.equal((await ctx.call('POST', `/v1/watchlists/agents/${id}`, { token: session, body: { access: 'admin' } })).status, 400);
  const read = await body(await ctx.call('POST', `/v1/watchlists/agents/${id}`, { token: session, body: { access: 'read' } }));
  assert.equal(read.body.keys.find((k) => k.id === id).watchlists, 'read');
  assert.equal((await ctx.call('GET', '/v1/watchlists', { token: key })).status, 200);
  const w = await create(ctx, key, { name: 'Agent list', criteria: [{ type: 'company', value: companyId }] });
  assert.equal(w.status, 403);
  assert.equal(w.body.error, 'watchlist_write_not_granted');
  await ctx.call('POST', `/v1/watchlists/agents/${id}`, { token: session, body: { access: 'write' } });
  const made = await create(ctx, key, { name: 'Agent list', criteria: [{ type: 'company', value: companyId }] });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  // Down to none: refused on the next call. A revoked key is unauthenticated.
  await ctx.call('POST', `/v1/watchlists/agents/${id}`, { token: session, body: { access: 'none' } });
  assert.equal((await ctx.call('GET', '/v1/watchlists', { token: key })).status, 403);
  await ctx.call('POST', `/v1/watchlists/agents/${id}`, { token: session, body: { access: 'read' } });
  await ctx.call('POST', `/v1/api-keys/${id}/revoke`, { token: session });
  assert.equal((await ctx.call('GET', '/v1/watchlists', { token: key })).status, 401);
  // An expired session is refused.
  const s2 = await signIn(ctx, 'later@example.com');
  ctx.setNow(ctx.now() + 31 * 24 * 3600);
  assert.equal((await ctx.call('GET', '/v1/watchlists', { token: s2.session })).status, 401);
});

test('ownership: another account never sees, edits, reviews or deletes a list, and cannot grant its keys', async () => {
  const ctx = await world();
  const a = await signIn(ctx, 'a@example.com');
  const b = await subscriber(ctx, 'b@example.com', 2);
  const made = await create(ctx, a.session, { name: 'Mine', criteria: [{ type: 'deployment', value: 'dep_fx_alpha' }] });
  assert.equal(made.status, 201);
  const id = made.body.watchlist.id;
  assert.deepEqual((await body(await ctx.call('GET', '/v1/watchlists', { token: b.session }))).body.watchlists, []);
  for (const [method, path, payload] of [['GET', `/v1/watchlists/${id}`], ['GET', `/v1/watchlists/${id}/changes`], ['PATCH', `/v1/watchlists/${id}`, { name: 'x' }], ['POST', `/v1/watchlists/${id}/review`, { review_token: 'wr1.1.1' }], ['DELETE', `/v1/watchlists/${id}`]]) {
    const res = await ctx.call(method, path, { token: b.session, body: payload });
    assert.equal(res.status, 404, `${method} ${path}`);
  }
  const bKey = await keyFor(ctx, b.session);
  assert.equal((await ctx.call('POST', `/v1/watchlists/agents/${bKey.id}`, { token: a.session, body: { access: 'write' } })).status, 404);
  assert.equal((await ctx.call('GET', `/v1/watchlists/${id}`, { token: a.session })).status, 200, 'still there for its owner');
});

test('validation: unsupported predicates, regions, unknown targets, markup, sizes and the per-account limit are refused, never broadened', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  const cases = [
    [{ name: 'x', criteria: [{ type: 'region', value: 'Europe' }] }, 'unsupported_predicate'],
    [{ name: 'x', criteria: [{ type: 'country', value: 'Europe' }] }, 'unsupported_predicate'],
    [{ name: 'x', criteria: [{ type: 'country', value: 'Atlantis' }] }, 'unknown_target'],
    [{ name: 'x', criteria: [{ type: 'robot', value: '999' }] }, 'unknown_target'],
    [{ name: 'x', criteria: [{ type: 'company', value: 'Example' }] }, 'unknown_target'],
    [{ name: 'x', criteria: [] }, 'invalid_criteria'],
    [{ name: '<b>x</b>', criteria: [{ type: 'sector', value: 'logistics' }] }, 'invalid_name'],
    [{ name: 'x', match: 'most', criteria: [{ type: 'sector', value: 'logistics' }] }, 'invalid_match'],
    [{ name: 'x', criteria: [{ type: 'sector', value: 'logistics', weight: 2 }] }, 'invalid_criteria'],
    [{ name: 'x', criteria: [{ type: 'sector', value: 'logistics' }], owner: 'someone' }, 'invalid_watchlist'],
  ];
  for (const [b, code] of cases) {
    const r = await create(ctx, session, b);
    assert.equal(r.status, 400, JSON.stringify(b));
    assert.equal(r.body.error, code, JSON.stringify(b));
    assert.ok(r.body.detail, 'a reason is given');
  }
  const targets = await body(await ctx.call('GET', '/v1/watchlists/targets?type=country', { token: session }));
  assert.deepEqual(targets.body.targets.map((t) => t.id), ['Germany', 'Japan', 'Spain']);
  assert.equal((await ctx.call('GET', '/v1/watchlists/targets?type=region', { token: session })).status, 400);
  for (let i = 0; i < 20; i += 1) assert.equal((await create(ctx, session, { name: `L${i}`, criteria: [{ type: 'sector', value: 'logistics' }] })).status, 201);
  const over = await create(ctx, session, { name: 'L21', criteria: [{ type: 'sector', value: 'logistics' }] });
  assert.equal(over.status, 409);
  assert.equal(over.body.error, 'watchlist_limit_reached');
});

test('deterministic matching: identities, AND/OR, one item per milestone with every reason, family/maker-only never a model', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  const hist = async (b) => {
    const w = await create(ctx, session, b);
    assert.equal(w.status, 201, JSON.stringify(w.body));
    return (await changes(ctx, session, w.body.watchlist.id, '?view=history&limit=50')).body;
  };
  const ids = (h) => h.items.map((i) => i.event_id).sort();
  assert.deepEqual(ids(await hist({ name: 'maker', criteria: [{ type: 'company', value: companyId }] })), ['du_a00000000001', 'du_a00000000002', 'du_b00000000001', 'du_b00000000002', 'du_c00000000001']);
  assert.deepEqual(ids(await hist({ name: 'org', criteria: [{ type: 'company', value: 'fx_org_beta' }] })), ['du_b00000000001', 'du_b00000000002']);
  assert.deepEqual(ids(await hist({ name: 'robot', criteria: [{ type: 'robot', value: '102' }] })), ['du_b00000000001', 'du_b00000000002']);
  assert.deepEqual(ids(await hist({ name: 'or', criteria: [{ type: 'country', value: 'Japan' }, { type: 'country', value: 'Spain' }] })), ['du_b00000000001', 'du_b00000000002', 'du_c00000000001']);
  assert.deepEqual(ids(await hist({ name: 'and', match: 'all', criteria: [{ type: 'country', value: 'Japan' }, { type: 'robot', value: '101' }] })), []);
  assert.deepEqual(ids(await hist({ name: 'and2', match: 'all', criteria: [{ type: 'sector', value: 'logistics' }, { type: 'robot', value: '102' }] })), ['du_b00000000001', 'du_b00000000002']);
  const dup = await hist({ name: 'dup', criteria: [{ type: 'deployment', value: 'dep_fx_beta' }, { type: 'country', value: 'japan' }, { type: 'deployment', value: 'dep_fx_beta' }] });
  assert.equal(dup.items.length, 2, 'two distinct milestones, each once');
  assert.deepEqual(dup.items[0].matched_because.map((r) => r.type), ['deployment', 'country']);
  assert.equal(dup.items[0].case_url, 'https://whyhumanoid.com/deployments/fx-beta/');
  assert.deepEqual(ids(await hist({ name: 'walker', criteria: [{ type: 'robot', value: '103' }] })), ['du_c00000000001']);
  // A record naming a model that is not in the catalogue links to its maker only, never to a robot model.
  const ctx2 = await setup();
  assert.equal((await runImport(ctx2.db, workbook({ over: { fx_rec_g1: { robot_model: 'Unlisted Prototype' } } }), ctx2.now(), { relationsConfig })).ok, true);
  const s2 = (await signIn(ctx2)).session;
  const w2 = (await create(ctx2, s2, { name: 'walker', criteria: [{ type: 'robot', value: '103' }] })).body.watchlist;
  assert.deepEqual((await changes(ctx2, s2, w2.id, '?view=history')).body.items, []);
  const w3 = (await create(ctx2, s2, { name: 'maker', criteria: [{ type: 'company', value: companyId }] })).body.watchlist;
  assert.ok((await changes(ctx2, s2, w3.id, '?view=history&limit=50')).body.items.some((i) => i.event_id === 'du_c00000000001' && i.matched_because[0].via === 'maker'));
});

test('baseline: existing history is history, never new; empty since_review is honest; reads never review; history is browsable', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  const w = (await create(ctx, session, { name: 'Alpha', criteria: [{ type: 'deployment', value: 'dep_fx_alpha' }] })).body.watchlist;
  assert.equal(w.counts.since_review, 0);
  assert.equal(w.counts.matched, 2);
  assert.match(w.review.policy.baseline, /already published becomes history/);
  const since = await changes(ctx, session, w.id);
  assert.equal(since.status, 200);
  assert.deepEqual(since.body.items, []);
  assert.equal(since.body.review_token, null);
  assert.match(since.body.empty_message, /No matching published changes since your last review/);
  assert.match(since.body.coverage.not_tracked, /not tracked/);
  const hist = (await changes(ctx, session, w.id, '?view=history')).body;
  assert.deepEqual(hist.items.map((i) => i.event_id), ['du_a00000000002', 'du_a00000000001'], 'newest source date first');
  const backfill = hist.items[1];
  assert.equal(backfill.origin, 'historical_backfill');
  assert.equal(backfill.new_since_review, false);
  assert.match(backfill.dates.first_published_note, /not a new event/);
  assert.equal(backfill.evidence[0].source_url, 'https://news.example.com/fx_rec_a1');
  assert.equal(backfill.before_after.established, false);
  const empty = (await changes(ctx, session, w.id, '?view=history&from=2020&to=2020')).body;
  assert.match(empty.empty_message, /No matching published changes in this window \(source dates 2020 to 2020\)/);
  const again = await changes(ctx, session, w.id);
  assert.deepEqual(again.body.items, [], 'repeated reads create no alert');
  assert.equal((await ctx.db.prepare('SELECT reviewed_at FROM watchlists WHERE id = ?').bind(w.id).first()).reviewed_at, null, 'reading reviews nothing');
});

test('new publications, pagination, review tokens and concurrent clients: nothing unseen is ever marked', async () => {
  const ctx = await world();
  const { session } = await subscriber(ctx);
  const { key, id: keyId } = await keyFor(ctx, session);
  await ctx.call('POST', `/v1/watchlists/agents/${keyId}`, { token: session, body: { access: 'write' } });
  const w = (await create(ctx, session, { name: 'Alpha', criteria: [{ type: 'deployment', value: 'dep_fx_alpha' }] })).body.watchlist;
  await publish(ctx, [4, 5]);
  const p1 = (await changes(ctx, key, w.id, '?limit=1')).body;
  assert.deepEqual(p1.items.map((i) => [i.event_id, i.new_since_review]), [['du_a00000000004', true]]);
  assert.equal(p1.counts.since_review, 2);
  assert.ok(p1.next_cursor && p1.review_token);
  // Same reads, same answer.
  assert.deepEqual((await changes(ctx, session, w.id, '?limit=1')).body.items, p1.items);
  // A third publication arrives after the agent read page 1.
  await publish(ctx, [4, 5, 6]);
  const marked = await body(await ctx.call('POST', `/v1/watchlists/${w.id}/review`, { token: key, body: { review_token: p1.review_token } }));
  assert.equal(marked.status, 200, JSON.stringify(marked.body));
  assert.equal(marked.body.reviewed, true);
  assert.match(marked.body.watchlist.review.reviewed_by, /^Agent API key [0-9a-f]{12}$/);
  const left = (await changes(ctx, session, w.id)).body;
  assert.deepEqual(left.items.map((i) => i.event_id), ['du_a00000000005', 'du_a00000000006'], 'the off-page and the later item stay unread for the web');
  // Page 2 of the earlier read continues from its cursor.
  const p2 = (await changes(ctx, key, w.id, `?limit=1&cursor=${p1.next_cursor}`)).body;
  assert.deepEqual(p2.items.map((i) => i.event_id), ['du_a00000000005']);
  // Replaying the older token never moves the boundary back; marking again is idempotent.
  const replay = await body(await ctx.call('POST', `/v1/watchlists/${w.id}/review`, { token: session, body: { review_token: p1.review_token } }));
  assert.equal(replay.body.already_reviewed, true);
  assert.equal(replay.body.watchlist.counts.since_review, 2);
  // A forged token beyond the ledger is refused.
  assert.equal((await ctx.call('POST', `/v1/watchlists/${w.id}/review`, { token: session, body: { review_token: `wr2.1.99999.${'a'.repeat(32)}` } })).status, 400);
  const last = (await changes(ctx, session, w.id, '?limit=50')).body;
  await ctx.call('POST', `/v1/watchlists/${w.id}/review`, { token: session, body: { review_token: last.review_token } });
  assert.deepEqual((await changes(ctx, session, w.id)).body.items, []);
  // A second, independent list keeps its own boundary.
  const w2 = (await create(ctx, session, { name: 'Later', criteria: [{ type: 'company', value: companyId }] })).body.watchlist;
  assert.equal(w2.counts.since_review, 0, 'a new list starts at the current baseline');
  assert.equal(w2.counts.matched, 8);
});

test('review proofs are signed for one account, list, revision and page: forged, altered, cross-list and unissued tokens are refused', async () => {
  const ctx = await world();
  const { session, accountId } = await signIn(ctx);
  const a = (await create(ctx, session, { name: 'A', criteria: [{ type: 'deployment', value: 'dep_fx_alpha' }] })).body.watchlist;
  const b = (await create(ctx, session, { name: 'B', criteria: [{ type: 'company', value: companyId }] })).body.watchlist;
  await publish(ctx, [4, 5, 6]);
  const review = (id, token) => ctx.call('POST', `/v1/watchlists/${id}/review`, { token: session, body: { review_token: token } }).then(body);
  const seqOf = async (id) => Number((await ctx.db.prepare('SELECT reviewed_seq FROM watchlists WHERE id = ?').bind(id).first()).reviewed_seq);
  await changes(ctx, session, b.id); // the ledger records new publications when they are first served
  const before = await seqOf(b.id);
  const max = Number((await ctx.db.prepare('SELECT MAX(seq) AS m FROM watch_event_ledger').first()).m);
  assert.ok(max > before);
  // Never-read, in-range values in every form: the old plain form, a made-up signature, and a list inserted directly.
  for (const forged of [`wr1.1.${max}`, `wr2.1.${max}.${'0'.repeat(32)}`, `wr2.1.${max}.${'f'.repeat(32)}`]) {
    const r = await review(b.id, forged);
    assert.equal(r.status, 400, forged);
    assert.equal(r.body.error, 'invalid_review_token');
  }
  await ctx.db.prepare("INSERT INTO watchlists (id, account_id, name, match_mode, criteria_json, revision, baseline_seq, reviewed_seq, reviewed_at, reviewed_by, created_at, updated_at, proof_key) VALUES ('wl_fxdirect01', ?, 'Direct', 'any', ?, 1, 0, 0, NULL, NULL, ?, ?, 'fx-proof-key')")
    .bind(accountId, JSON.stringify([{ type: 'deployment', value: 'dep_fx_alpha', label: 'x' }]), ctx.now(), ctx.now()).run();
  assert.equal((await review('wl_fxdirect01', `wr1.1.${max}`)).status, 400);
  assert.equal(await seqOf('wl_fxdirect01'), 0);
  // A genuine token of list A (same account, same revision) does not review list B.
  const pa = (await changes(ctx, session, a.id, '?limit=1')).body;
  assert.match(pa.review_token, /^wr2\.1\.\d+\.[0-9a-f]{32}$/);
  const cross = await review(b.id, pa.review_token);
  assert.equal(cross.status, 400);
  assert.equal(await seqOf(b.id), before, 'nothing on list B moved');
  // Altering the page cutoff or the revision of a genuine token breaks its signature.
  const [, rev, seq, sig] = pa.review_token.split('.');
  assert.equal((await review(a.id, `wr2.${rev}.${Number(seq) + 2}.${sig}`)).status, 400);
  assert.equal((await review(a.id, `wr2.${Number(rev) + 1}.${seq}.${sig}`)).status, 400);
  assert.equal(await seqOf(a.id), Number((await ctx.db.prepare('SELECT baseline_seq FROM watchlists WHERE id = ?').bind(a.id).first()).baseline_seq));
  // The genuine token works, and retrying it is idempotent.
  const ok = await review(a.id, pa.review_token);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.reviewed, true);
  const again = await review(a.id, pa.review_token);
  assert.equal(again.status, 200);
  assert.equal(again.body.already_reviewed, true);
  assert.equal(again.body.watchlist.counts.since_review, 2, 'off-page items stay unread');
  // A deleted and recreated list never accepts the old list's token.
  await ctx.call('DELETE', `/v1/watchlists/${b.id}`, { token: session });
  const pb = (await create(ctx, session, { name: 'B2', criteria: [{ type: 'deployment', value: 'dep_fx_alpha' }] })).body.watchlist;
  assert.equal((await review(pb.id, pa.review_token)).status, 400);
});

test('cursors are signed and fully checked: malformed, altered, cross-list and stale-snapshot cursors are bounded refusals, never 500', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  const a = (await create(ctx, session, { name: 'A', criteria: [{ type: 'company', value: companyId }] })).body.watchlist;
  const b = (await create(ctx, session, { name: 'B', criteria: [{ type: 'company', value: companyId }] })).body.watchlist;
  const page = (await changes(ctx, session, a.id, '?view=history&limit=1')).body;
  assert.match(page.next_cursor, /^[A-Za-z0-9_-]+\.[0-9a-f]{32}$/);
  assert.equal((await changes(ctx, session, a.id, `?view=history&limit=1&cursor=${page.next_cursor}`)).status, 200);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const [payload, sig] = page.next_cursor.split('.');
  const state = JSON.parse(Buffer.from(payload, 'base64url').toString());
  const tries = [
    b64({ v: 'history', r: 1, f: null, t: null, k: null }),
    b64({ v: 'history', r: 1, f: null, t: null }),
    `${b64({ v: 'history', r: 1, f: null, t: null, k: null })}.${sig}`,
    `${b64({ ...state, k: null })}.${sig}`,
    `${b64({ ...state, k: { ...state.k, id: 'du_zzzzzzzzzzzz' } })}.${sig}`,
    `${payload}.${'0'.repeat(32)}`,
    `${payload}x.${sig}`,
    'not-a-cursor',
    `${'A'.repeat(700)}`,
  ];
  for (const c of tries) {
    const r = await changes(ctx, session, a.id, `?view=history&limit=1&cursor=${encodeURIComponent(c)}`);
    assert.equal(r.status, 400, c);
    assert.equal(r.body.error, 'invalid_cursor', c);
  }
  // Another list with the same revision and criteria cannot use A's cursor; nor can another view or window.
  assert.equal((await changes(ctx, session, b.id, `?view=history&limit=1&cursor=${page.next_cursor}`)).status, 400);
  assert.equal((await changes(ctx, session, a.id, `?view=history&from=2024&limit=1&cursor=${page.next_cursor}`)).status, 400);
  assert.equal((await changes(ctx, session, a.id, `?limit=1&cursor=${page.next_cursor}`)).status, 400);
  // A new import changes the published history: an earlier history cursor is refused rather than mixing snapshots.
  await publish(ctx, [4]);
  const moved = await changes(ctx, session, a.id, `?view=history&limit=1&cursor=${page.next_cursor}`);
  assert.equal(moved.status, 409);
  assert.equal(moved.body.error, 'snapshot_changed');
});

test('filter edits: the rule revision invalidates tokens and cursors, keeps the boundary; a rename changes nothing else', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  const w = (await create(ctx, session, { name: 'Alpha', criteria: [{ type: 'deployment', value: 'dep_fx_alpha' }] })).body.watchlist;
  await publish(ctx, [4, 5]);
  const page = (await changes(ctx, session, w.id, '?limit=1')).body;
  const renamed = await body(await ctx.call('PATCH', `/v1/watchlists/${w.id}`, { token: session, body: { name: 'Alpha renamed', revision: 1 } }));
  assert.equal(renamed.body.watchlist.revision, 1);
  assert.equal(renamed.body.watchlist.name, 'Alpha renamed');
  const conflict = await ctx.call('PATCH', `/v1/watchlists/${w.id}`, { token: session, body: { name: 'x', revision: 7 } });
  assert.equal(conflict.status, 409);
  const edited = await body(await ctx.call('PATCH', `/v1/watchlists/${w.id}`, { token: session, body: { criteria: [{ type: 'deployment', value: 'dep_fx_alpha' }, { type: 'country', value: 'Japan' }] } }));
  assert.equal(edited.body.watchlist.revision, 2);
  const stale = await ctx.call('POST', `/v1/watchlists/${w.id}/review`, { token: session, body: { review_token: page.review_token } });
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).error, 'review_token_stale');
  assert.equal((await changes(ctx, session, w.id, `?limit=1&cursor=${page.next_cursor}`)).status, 409);
  // Beta's product update was published before the list's boundary: history, not new. Alpha's two stay unread.
  const now = (await changes(ctx, session, w.id, '?limit=50')).body;
  assert.deepEqual(now.items.map((i) => i.event_id), ['du_a00000000004', 'du_a00000000005']);
  assert.ok((await changes(ctx, session, w.id, '?view=history&limit=50')).body.items.some((i) => i.event_id === 'du_b00000000002'));
});

test('redaction: public scope never carries a paid value; subscribers see summaries, limitations and open questions', async () => {
  const ctx = await world();
  const visitor = await signIn(ctx, 'free@example.com');
  const sub = await subscriber(ctx, 'paid@example.com', 3);
  const b = { name: 'All', criteria: [{ type: 'company', value: companyId }] };
  const free = await create(ctx, visitor.session, b);
  const paid = await create(ctx, sub.session, b);
  const pub = (await changes(ctx, visitor.session, free.body.watchlist.id, '?view=history&limit=50')).body;
  assert.equal(pub.scope, 'public');
  assert.ok(!JSON.stringify(pub).includes(MARK), 'no paid value in a public summary');
  assert.equal(pub.items[0].summary, undefined);
  assert.match(pub.items[0].subscriber_detail, /subscription/);
  const full = (await changes(ctx, sub.session, paid.body.watchlist.id, '?view=history&limit=50')).body;
  assert.equal(full.scope, 'full');
  const a2 = full.items.find((i) => i.event_id === 'du_a00000000002');
  assert.equal(a2.summary, `${MARK}_SUMMARY_du_a00000000002`);
  assert.equal(a2.dates.event_date, '2025-01');
  assert.equal(a2.evidence[0].open_questions, `${MARK}_OPEN_fx_rec_a3`);
  assert.deepEqual(a2.before_after.previous_record_ids, ['fx_rec_a1', 'fx_rec_a2']);
  assert.deepEqual(full.items.map((i) => i.event_id), pub.items.map((i) => i.event_id), 'the same matches for every reader');
  // The list names and criteria never appear in public files or public routes.
  const preview = await (await ctx.call('GET', '/v1/datasets/deployment-updates/preview')).text();
  assert.ok(!preview.includes(free.body.watchlist.id));
});

test('review-held and withdrawn evidence leave the summary at once; corrections and closures are flagged; deletion is safe', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  const w = (await create(ctx, session, { name: 'Alpha', criteria: [{ type: 'deployment', value: 'dep_fx_alpha' }] })).body.watchlist;
  const other = (await create(ctx, session, { name: 'Beta', criteria: [{ type: 'deployment', value: 'dep_fx_beta' }] })).body.watchlist;
  const before = await recordHash(depRow('fx_rec_a3'));
  advance(ctx);
  const corrected = workbook({ updates: null, over: { fx_rec_a3: { claim_text: 'Corrected synthetic claim', operational_status: 'paused' } } });
  const dep = await runScopedImport(ctx.db, corrected, ctx.now(), { datasets: ['deployments', 'entities', 'evidence-links'] });
  assert.equal(dep.ok, true, dep.error);
  const held = (await changes(ctx, session, w.id, '?view=history&limit=50')).body;
  assert.deepEqual(held.items.map((i) => i.event_id), ['du_a00000000001'], 'the milestone under review is not served');
  // Correction: the old milestone withdrawn, a new product update supersedes it and reports a pause.
  advance(ctx);
  const correction = [
    ...BASE.map((u) => (u.update_id === 'du_a00000000002' ? { ...u, review_state: 'withdrawn' } : u)),
    upd({ update_id: 'du_a00000000009', deployment_id: 'dep_fx_alpha', change_types: J(['catalogue_correction', 'reported_pause_or_closure']), record_ids: J(['fx_rec_a3']), previous_record_ids: J(['fx_rec_a1', 'fx_rec_a2']), source_ids: J(['fx_src_a3']), source_publication_dates: J(['2025-01-10']), supersedes_update_id: 'du_a00000000002', correction_reason: 'The claim was corrected in the catalogue.', prior_revisions: J([{ record_id: 'fx_rec_a3', sha256: before }]), origin: 'product_update' }),
  ];
  const fixed = await runScopedImport(ctx.db, workbook({ updates: correction, over: { fx_rec_a3: { claim_text: 'Corrected synthetic claim', operational_status: 'paused' } } }), ctx.now(), { datasets: ['deployment-updates'] });
  assert.equal(fixed.ok, true, fixed.error);
  const since = (await changes(ctx, session, w.id)).body;
  assert.deepEqual(since.items.map((i) => i.event_id), ['du_a00000000009']);
  const item = since.items[0];
  assert.equal(item.correction, true);
  assert.equal(item.regressive, true);
  assert.equal(item.evidence[0].operational_status, 'paused');
  assert.match(item.what_changed, /corrected catalogue records/);
  assert.match(item.what_changed, /pause or a closure/);
  assert.ok(!(await changes(ctx, session, w.id, '?view=history&limit=50')).body.items.some((i) => i.event_id === 'du_a00000000002'), 'withdrawn never served');
  // Delete one list: the other and the catalogue are untouched; the deleted one is gone.
  const del = await ctx.call('DELETE', `/v1/watchlists/${w.id}`, { token: session });
  assert.equal(del.status, 200);
  assert.equal((await ctx.call('GET', `/v1/watchlists/${w.id}`, { token: session })).status, 404);
  assert.equal((await ctx.call('DELETE', `/v1/watchlists/${w.id}`, { token: session })).status, 404);
  assert.equal((await ctx.call('GET', `/v1/watchlists/${other.id}`, { token: session })).status, 200);
  assert.ok((await ctx.db.prepare("SELECT COUNT(*) AS n FROM premium_rows WHERE dataset = 'deployment-updates'").first()).n > 0);
});

test('browser cookie: writes need the site origin and JSON (CSRF), reads work', async () => {
  const ctx = await world();
  const SELF = 'https://api.test';
  ctx.config.allowedOrigins.push(SELF);
  await ctx.call('POST', '/v1/auth/magic-link', { body: { email: 'web@example.com' }, headers: { origin: SELF } });
  const token = /#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
  const redeemed = await ctx.call('POST', '/v1/auth/redeem', { body: { token }, headers: { origin: SELF } });
  const cookie = /__Host-wh_session=([^;]*)/.exec(redeemed.headers.get('set-cookie'))[1];
  const c = { cookie: `__Host-wh_session=${cookie}` };
  const b = { name: 'Web', criteria: [{ type: 'sector', value: 'logistics' }] };
  assert.equal((await ctx.call('POST', '/v1/watchlists', { body: b, headers: c })).status, 403, 'no origin');
  assert.equal((await ctx.call('POST', '/v1/watchlists', { body: b, headers: { ...c, origin: 'https://evil.example' } })).status, 403);
  const ok = await ctx.call('POST', '/v1/watchlists', { body: b, headers: { ...c, origin: SELF } });
  assert.equal(ok.status, 201);
  const w = (await ok.json()).watchlist;
  assert.equal((await ctx.call('GET', '/v1/watchlists', { headers: c })).status, 200);
  assert.equal((await ctx.call('DELETE', `/v1/watchlists/${w.id}`, { headers: c })).status, 403, 'cookie delete needs the origin');
  assert.equal((await ctx.call('DELETE', `/v1/watchlists/${w.id}`, { headers: { ...c, origin: SELF } })).status, 200);
  assert.ok(fromSite);
});

async function mcp(ctx, token, path = '/mcp') {
  const client = new Client({ name: 'watch-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`https://api.test${path}`), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: { ...Object.fromEntries(new Headers(init.headers).entries()), ...(token ? { authorization: `Bearer ${token}` } : {}) } }) }));
  return client;
}
const parse = (r) => JSON.parse(r.content[0].text);
const WATCH_TOOLS = ['create_watchlist', 'delete_watchlist', 'find_watch_targets', 'get_watchlist_changes', 'list_watchlists', 'mark_watchlist_reviewed', 'update_watchlist'];

test('MCP parity: web list read by an agent, edited by the agent, reviewed and deleted; read grants expose read tools only', async () => {
  const ctx = await world();
  const { session } = await subscriber(ctx);
  const { key, id: keyId } = await keyFor(ctx, session);
  const names = async (client) => (await client.listTools()).tools.map((t) => t.name).filter((n) => WATCH_TOOLS.includes(n)).sort();
  let client = await mcp(ctx, key);
  assert.deepEqual(await names(client), [], 'no grant, no watchlist tools');
  await client.close();
  await ctx.call('POST', `/v1/watchlists/agents/${keyId}`, { token: session, body: { access: 'read' } });
  client = await mcp(ctx, key);
  assert.deepEqual(await names(client), ['find_watch_targets', 'get_watchlist_changes', 'list_watchlists']);
  await client.close();
  await ctx.call('POST', `/v1/watchlists/agents/${keyId}`, { token: session, body: { access: 'write' } });
  // Web creates.
  const w = (await create(ctx, session, { name: 'From the web', criteria: [{ type: 'deployment', value: 'dep_fx_alpha' }] })).body.watchlist;
  await publish(ctx, [4]);
  client = await mcp(ctx, key);
  try {
    assert.deepEqual(await names(client), WATCH_TOOLS);
    const listed = parse(await client.callTool({ name: 'list_watchlists', arguments: {} }));
    assert.equal(listed.watchlists[0].id, w.id);
    assert.equal(listed.watchlists[0].counts.since_review, 1);
    const viaMcp = parse(await client.callTool({ name: 'get_watchlist_changes', arguments: { watchlist_id: w.id } }));
    const viaHttp = (await changes(ctx, session, w.id)).body;
    assert.deepEqual({ ...viaMcp, generated_at: null }, { ...viaHttp, generated_at: null }, 'the same summary and review token');
    const edited = parse(await client.callTool({ name: 'update_watchlist', arguments: { watchlist_id: w.id, name: 'Edited by agent', revision: 1 } }));
    assert.equal(edited.watchlist.name, 'Edited by agent');
    assert.equal((await body(await ctx.call('GET', `/v1/watchlists/${w.id}`, { token: session }))).body.watchlist.name, 'Edited by agent');
    const bad = await client.callTool({ name: 'create_watchlist', arguments: { name: 'x', criteria: [{ type: 'country', value: 'Europe' }] } });
    assert.equal(bad.isError, true);
    assert.equal(parse(bad).error, 'unsupported_predicate');
    const reviewed = parse(await client.callTool({ name: 'mark_watchlist_reviewed', arguments: { watchlist_id: w.id, review_token: viaHttp.review_token } }));
    assert.equal(reviewed.reviewed, true);
    assert.deepEqual((await changes(ctx, session, w.id)).body.items, [], 'the web sees the agent review');
    const gone = parse(await client.callTool({ name: 'delete_watchlist', arguments: { watchlist_id: w.id } }));
    assert.equal(gone.deleted, true);
    assert.equal((await ctx.call('GET', `/v1/watchlists/${w.id}`, { token: session })).status, 404);
  } finally { await client.close(); }
  // A visitor connection has no watchlist tools at all.
  const anon = await mcp(ctx, null);
  assert.deepEqual(await names(anon), []);
  await anon.close();
});
