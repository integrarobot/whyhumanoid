// Watchlists over benchmark evidence events (WH-EVAL3, 7 Dec 2026). Deployments rows are the synthetic watchlist
// fixtures; benchmark events are the committed public snapshots, sealed or changed only in memory for these tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { sendWebhook, setup, signIn, subscriptionEvent } from './helpers.js';
import { runImport } from '../src/import/run.js';
import { EVENTS_PATH } from '../src/benchmarks/public.js';
import { recordBatch, sealBatch } from '../src/benchmarks/events.js';
import { buildConfigurations, readConfigurationTabs } from '../src/benchmarks/configurations.js';
import { BASE, more, moreRec, relationsConfig, workbook } from './watchlist-fixtures.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const atlas = read('data/benchmarks/atlas.json');
const configurations = read('data/benchmarks/configurations.json');
// The committed file carries the pilot's genuine Pages receipt (sealed 8 Dec 2026); these scenarios start from its
// unsealed form so that list creation, late seals and corrections can be replayed in order.
const committed = read('data/benchmarks/evidence-events.json');
const unsealed = { ...committed, milestones: committed.milestones.map((m) => (m.origin === 'product_update' ? { ...m, first_published_at: null, receipt: null } : m)) };
const PILOT = 'eval3-pilot-2026-12-07';
const sealed = (file = unsealed, batchId = PILOT, publishedAt = '2026-12-08T10:00:00Z') => sealBatch(file, { batchId, publishedAt, pagesRun: '1234567890', commit: 'a'.repeat(40) });
const isoOf = (ctx, d = 0) => new Date((ctx.now() + d) * 1000).toISOString();
const TASK_RC = Object.keys(unsealed.catalogue.tasks).find((k) => k.startsWith('bm-robodojo-rc-tier1|'));

async function world(events = unsealed) {
  const ctx = await setup();
  const r = await runImport(ctx.db, workbook(), ctx.now(), { relationsConfig });
  assert.equal(r.ok, true, r.error);
  ctx.publicFiles.set(EVENTS_PATH, JSON.stringify(events));
  return ctx;
}
const body = async (res) => ({ status: res.status, body: await res.json() });
const create = (ctx, token, b) => ctx.call('POST', '/v1/watchlists', { token, body: b }).then(body);
const changes = (ctx, token, id, q = '') => ctx.call('GET', `/v1/watchlists/${id}/changes${q}`, { token }).then(body);
const advance = (ctx, s = 60) => ctx.setNow(ctx.now() + s);

test('targets: benchmarks, protocols, configurations and tasks come from the published events catalogue', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  const t = async (type, q = '') => (await body(await ctx.call('GET', `/v1/watchlists/targets?type=${type}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { token: session }))).body;
  assert.ok((await t('benchmark')).targets.some((b) => b.id === 'bm-robodojo-rc-tier1'));
  assert.ok((await t('benchmark', 'robodojo')).targets.some((b) => b.id === 'bm-robodojo'), 'original RoboDojo stays its own target');
  assert.deepEqual((await t('benchmark_protocol', 'tier 1')).targets.map((p) => p.id), ['bp-robodojo-rc-tier1']);
  assert.ok((await t('evaluated_configuration')).targets.some((c) => c.id === 'cfg-set-astra-codex'));
  const tasks = await t('evaluation_task', 'robodojo-rc');
  assert.ok(tasks.targets.length <= 50);
  assert.ok(tasks.targets.some((x) => x.id === TASK_RC));
  const bad = await create(ctx, session, { name: 'x', criteria: [{ type: 'benchmark', value: 'bm-not-published' }] });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error, 'unknown_target');
});

test('baseline and the unsealed pilot are history; the sealed pilot is new once, in the shared ledger', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  const w = (await create(ctx, session, { name: 'Bench', criteria: [{ type: 'benchmark', value: 'bm-robodojo-rc-tier1' }, { type: 'benchmark', value: 'bm-six-easy-tasks' }, { type: 'benchmark', value: 'bm-robodojo' }] })).body.watchlist;
  assert.equal(w.counts.since_review, 0);
  const before = (await changes(ctx, session, w.id)).body;
  assert.deepEqual(before.items, []);
  assert.equal(before.coverage.benchmark_evidence, 'available');
  const hist = (await changes(ctx, session, w.id, '?view=history')).body;
  const ids = hist.items.map((i) => i.benchmark_id).sort();
  // RC appears three times: its pilot milestone, the AGENTIC3 revision (operations documented) and the description
  // revision of 15 Dec 2026, which the other two benchmarks also have. All unsealed here, so all history.
  assert.deepEqual(ids, ['bm-robodojo', 'bm-robodojo', 'bm-robodojo-rc-tier1', 'bm-robodojo-rc-tier1', 'bm-robodojo-rc-tier1', 'bm-six-easy-tasks', 'bm-six-easy-tasks']);
  const base = hist.items.find((i) => i.benchmark_id === 'bm-robodojo' && i.origin === 'historical_backfill');
  assert.equal(base.origin, 'historical_backfill');
  assert.match(base.dates.first_published_note, /not a new event/);
  const pending = hist.items.find((i) => i.benchmark_id === 'bm-six-easy-tasks');
  assert.equal(pending.dates.first_published_at, null);
  assert.match(pending.dates.first_published_note, /no publication receipt/);
  // The publication receipt is sealed: both pilot milestones become new, once.
  advance(ctx);
  const publishedAt = isoOf(ctx);
  ctx.publicFiles.set(EVENTS_PATH, JSON.stringify(sealed(unsealed, PILOT, publishedAt)));
  const since = (await changes(ctx, session, w.id)).body;
  assert.deepEqual(since.items.map((i) => i.benchmark_id).sort(), ['bm-robodojo-rc-tier1', 'bm-six-easy-tasks']);
  const set = since.items.find((i) => i.benchmark_id === 'bm-six-easy-tasks');
  assert.equal(set.change_class.id, 'coverage_expansion');
  assert.equal(set.new_since_review, true);
  assert.equal(set.dates.first_published_at, publishedAt);
  assert.match(set.evidence_status, /not replicated/);
  assert.ok(set.observations.length >= 6 && set.observations.every((o) => !('fp' in o)));
  assert.deepEqual(set.matched_because.map((m) => m.via), ['benchmark']);
  assert.ok(!since.items.some((i) => i.benchmark_id === 'bm-robodojo'), 'the original RoboDojo baseline is never new');
  // Repeated reads create nothing new; review with the page token clears it.
  assert.deepEqual((await changes(ctx, session, w.id)).body.items.map((i) => i.event_id), since.items.map((i) => i.event_id));
  const r = await body(await ctx.call('POST', `/v1/watchlists/${w.id}/review`, { token: session, body: { review_token: since.review_token } }));
  assert.equal(r.status, 200);
  assert.deepEqual((await changes(ctx, session, w.id)).body.items, []);
  // A list created after the seal starts at the current baseline.
  const w2 = (await create(ctx, session, { name: 'Later', criteria: [{ type: 'evaluation_task', value: TASK_RC }] })).body.watchlist;
  assert.equal(w2.counts.since_review, 0);
  assert.equal(w2.counts.matched, 2, 'the RC pilot and the AGENTIC3 revision');
});

test('protocol, configuration and task criteria match exactly; lineage is not inheritance', async () => {
  const ctx = await world(sealed());
  const { session } = await signIn(ctx);
  const one = async (c) => {
    const w = (await create(ctx, session, { name: c.type, criteria: [c] })).body.watchlist;
    return (await changes(ctx, session, w.id, '?view=history')).body.items.map((i) => i.benchmark_id);
  };
  assert.deepEqual(await one({ type: 'benchmark_protocol', value: 'bp-robodojo-rc-tier1' }), ['bm-robodojo-rc-tier1', 'bm-robodojo-rc-tier1'], 'the pilot and the AGENTIC3 revision');
  assert.deepEqual(await one({ type: 'benchmark_protocol', value: 'bp-robodojo' }), ['bm-robodojo'], 'following the original never pulls in its adaptation');
  assert.deepEqual(await one({ type: 'evaluated_configuration', value: 'cfg-set-astra-codex' }), ['bm-six-easy-tasks']);
  assert.deepEqual(await one({ type: 'evaluation_task', value: TASK_RC }), ['bm-robodojo-rc-tier1', 'bm-robodojo-rc-tier1']);
});

test('mixed lists: "any" pages Deployments and benchmark changes through one ledger; "all" across families is refused', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  const all = await create(ctx, session, { name: 'Both', match: 'all', criteria: [{ type: 'deployment', value: 'dep_fxalpha' }, { type: 'benchmark', value: 'bm-six-easy-tasks' }] });
  assert.equal(all.status, 400);
  assert.equal(all.body.error, 'incompatible_criteria');
  const w = (await create(ctx, session, { name: 'Both', criteria: [{ type: 'deployment', value: 'dep_fxalpha' }, { type: 'benchmark', value: 'bm-six-easy-tasks' }] })).body.watchlist;
  const edit = await body(await ctx.call('PATCH', `/v1/watchlists/${w.id}`, { token: session, body: { match: 'all' } }));
  assert.equal(edit.status, 400);
  assert.equal(edit.body.error, 'incompatible_criteria');
  // A Deployments publication, then the benchmark seal, then another Deployments publication.
  advance(ctx);
  assert.equal((await runImport(ctx.db, workbook({ updates: [...BASE, ...more([4])], rec: moreRec([4]) }), ctx.now(), { relationsConfig })).ok, true);
  await changes(ctx, session, w.id); // the ledger sees du_4 first
  advance(ctx);
  const s1 = sealed(unsealed, PILOT, isoOf(ctx));
  ctx.publicFiles.set(EVENTS_PATH, JSON.stringify(s1));
  await changes(ctx, session, w.id);
  advance(ctx);
  assert.equal((await runImport(ctx.db, workbook({ updates: [...BASE, ...more([4, 5])], rec: moreRec([4, 5]) }), ctx.now(), { relationsConfig })).ok, true);
  const p1 = (await changes(ctx, session, w.id, '?limit=2')).body;
  assert.equal(p1.counts.since_review, 3);
  assert.deepEqual(p1.items.map((i) => i.event_id.slice(0, 3)), ['du_', 'be_'], 'ledger order across sources');
  // Reviewing page 1 leaves the later Deployments change unread.
  await ctx.call('POST', `/v1/watchlists/${w.id}/review`, { token: session, body: { review_token: p1.review_token } });
  assert.deepEqual((await changes(ctx, session, w.id)).body.items.map((i) => i.event_id), ['du_a00000000005']);
  // History pages across both sources with a signed cursor and no overlap.
  const h1 = (await changes(ctx, session, w.id, '?view=history&limit=2')).body;
  const h2 = (await changes(ctx, session, w.id, `?view=history&limit=50&cursor=${h1.next_cursor}`)).body;
  const seen = [...h1.items, ...h2.items].map((i) => i.event_id);
  assert.equal(new Set(seen).size, seen.length);
  assert.ok(seen.some((x) => x.startsWith('du_')) && seen.some((x) => x.startsWith('be_')));
  // A changed evidence state invalidates history cursors (never a page mixing two snapshots).
  const next = structuredClone(s1);
  next.state.results = { ...next.state.results, 'res-synthetic': '0000000000000000' };
  ctx.publicFiles.set(EVENTS_PATH, JSON.stringify(next));
  const stale = await changes(ctx, session, w.id, `?view=history&limit=2&cursor=${h1.next_cursor}`);
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error, 'snapshot_changed');
});

test('withdrawn evidence leaves the summary on the next read; the withdrawal is its own new event', async () => {
  const s1 = sealed();
  const ctx = await world(s1);
  const { session } = await signIn(ctx);
  const w = (await create(ctx, session, { name: 'SET', criteria: [{ type: 'evaluated_configuration', value: 'cfg-set-astra-codex' }] })).body.watchlist;
  const t = readConfigurationTabs(read('ops/agentic-operations/pilot/2026-12-08-native-readback.json').tabs);
  const row = t.configurations.find((c) => c.configuration_id === 'cfg-set-astra-codex');
  row.status = 'withdrawn';
  const hidden = new Set(JSON.parse(row.result_ids));
  const atlas2 = { ...atlas, results: atlas.results.filter((r) => !hidden.has(r.id)) };
  const cfg2 = buildConfigurations(t, atlas2, {});
  advance(ctx);
  const s2 = sealed(recordBatch(s1, { prev: { atlas, configurations }, next: { atlas: atlas2, configurations: cfg2 }, batchId: 'synthetic-withdrawal', detectedAt: '2026-12-09T00:00:00Z' }), 'synthetic-withdrawal', isoOf(ctx));
  ctx.publicFiles.set(EVENTS_PATH, JSON.stringify(s2));
  const hist = (await changes(ctx, session, w.id, '?view=history')).body;
  for (const id of hidden) assert.ok(!hist.items.some((i) => i.observations?.some((o) => o.result_id === id)), `${id} is no longer served`);
  const since = (await changes(ctx, session, w.id)).body;
  assert.deepEqual(since.items.map((i) => i.change_class.id), ['withdrawal']);
  assert.equal(since.items[0].regressive, true);
});

test('late seal (Codex regression): a first publication before list creation stays history even when its receipt arrives later', async () => {
  const ctx = await world();
  const { session } = await signIn(ctx);
  const created = ctx.now();
  const w = (await create(ctx, session, { name: 'SET', criteria: [{ type: 'benchmark', value: 'bm-six-easy-tasks' }] })).body.watchlist;
  advance(ctx, 120);
  // Pages published one minute before the list was created; the receipt (seal) only becomes visible now.
  const s1 = sealed(unsealed, PILOT, new Date((created - 60) * 1000).toISOString());
  ctx.publicFiles.set(EVENTS_PATH, JSON.stringify(s1));
  const since = (await changes(ctx, session, w.id)).body;
  assert.deepEqual(since.items, []);
  assert.equal(since.counts.since_review, 0);
  const lists = (await body(await ctx.call('GET', '/v1/watchlists', { token: session }))).body.watchlists;
  assert.equal(lists.find((x) => x.id === w.id).counts.since_review, 0);
  const hist = (await changes(ctx, session, w.id, '?view=history')).body.items.find((i) => i.batch_id === PILOT || i.dates.first_published_at);
  assert.equal(hist.new_since_review, false);
  // A genuinely later publication stays unread, whatever the review time.
  const t = readConfigurationTabs(read('ops/agentic-operations/pilot/2026-12-08-native-readback.json').tabs);
  t.configurations.find((c) => c.configuration_id === 'cfg-set-astra-codex').limitations += ' Synthetic later note.';
  const cfg2 = buildConfigurations(t, atlas, {});
  advance(ctx);
  const s2 = sealed(recordBatch(s1, { prev: { atlas, configurations }, next: { atlas, configurations: cfg2 }, batchId: 'synthetic-later', detectedAt: isoOf(ctx) }), 'synthetic-later', isoOf(ctx));
  ctx.publicFiles.set(EVENTS_PATH, JSON.stringify(s2));
  const later = (await changes(ctx, session, w.id)).body;
  assert.equal(later.items.length, 1);
  assert.equal(later.items[0].new_since_review, true);
});

test('configuration-only correction (Codex regression): protocol and task followers receive it with its documented source date', async () => {
  const s1 = sealed();
  const ctx = await world(s1);
  const { session } = await signIn(ctx);
  const bottle = Object.keys(s1.catalogue.tasks).find((k) => k.startsWith('bm-six-easy-tasks|') && /bottle/i.test(k));
  assert.ok(bottle, 'a SET bottle task exists');
  const lists = {};
  for (const [name, c] of [['cfg', { type: 'evaluated_configuration', value: 'cfg-set-astra-codex' }], ['protocol', { type: 'benchmark_protocol', value: 'bp-six-easy-tasks' }], ['task', { type: 'evaluation_task', value: bottle }], ['rc', { type: 'benchmark_protocol', value: 'bp-robodojo-rc-tier1' }]]) {
    lists[name] = (await create(ctx, session, { name, criteria: [c] })).body.watchlist.id;
  }
  const t = readConfigurationTabs(read('ops/agentic-operations/pilot/2026-12-08-native-readback.json').tabs);
  const row = t.configurations.find((c) => c.configuration_id === 'cfg-set-astra-codex');
  const f = JSON.parse(row.factors);
  f.tools_controller = { ...f.tools_controller, value: `${f.tools_controller.value ?? 'Controller'} (corrected)` };
  if (f.tools_controller.basis !== 'source_stated') f.tools_controller = { basis: 'source_stated', value: 'Corrected controller', locator: 'Synthetic locator' };
  row.factors = JSON.stringify(f);
  row.source_publication_date = '2026-12-01';
  const cfg2 = buildConfigurations(t, atlas, {});
  advance(ctx);
  const file = recordBatch(s1, { prev: { atlas, configurations }, next: { atlas, configurations: cfg2 }, batchId: 'synthetic-controller', detectedAt: isoOf(ctx) });
  const m = file.milestones.find((x) => x.batch.id === 'synthetic-controller');
  assert.deepEqual(m.configuration_ids, ['cfg-set-astra-codex']);
  assert.deepEqual(m.protocol_ids, ['bp-six-easy-tasks']);
  assert.ok(m.task_keys.includes(bottle));
  assert.ok(m.task_keys.every((k) => k.startsWith('bm-six-easy-tasks|')), 'no unrelated task');
  assert.deepEqual(m.source_publication_dates, ['2026-12-01']);
  assert.deepEqual(m.observations, [], 'no observation value changed');
  ctx.publicFiles.set(EVENTS_PATH, JSON.stringify(sealed(file, 'synthetic-controller', isoOf(ctx))));
  const got = async (id) => (await changes(ctx, session, id)).body.items.map((i) => i.event_id);
  for (const name of ['cfg', 'protocol', 'task']) assert.deepEqual(await got(lists[name]), [m.event_id], `${name} follower receives the correction`);
  assert.deepEqual(await got(lists.rc), [], 'the adaptation of another benchmark is not inherited');
});

test('when benchmark evidence cannot be read, benchmark lists refuse (503) and Deployments-only lists keep working', async () => {
  const ctx = await world(sealed());
  const { session } = await signIn(ctx);
  const b = (await create(ctx, session, { name: 'Bench', criteria: [{ type: 'benchmark', value: 'bm-six-easy-tasks' }] })).body.watchlist;
  const d = (await create(ctx, session, { name: 'Dep', criteria: [{ type: 'deployment', value: 'dep_fxalpha' }] })).body.watchlist;
  ctx.publicFiles.set(EVENTS_PATH, JSON.stringify({ ...sealed(), private_notes: 'must never leak' }));
  const bad = await changes(ctx, session, b.id);
  assert.equal(bad.status, 503);
  assert.equal(bad.body.error, 'benchmark_evidence_unavailable');
  assert.ok(!JSON.stringify(bad.body).includes('must never leak'));
  assert.equal((await changes(ctx, session, d.id)).status, 200);
  const lists = (await body(await ctx.call('GET', '/v1/watchlists', { token: session }))).body.watchlists;
  assert.equal(lists.find((x) => x.id === b.id).counts.unavailable, 'benchmark_evidence_unavailable');
  assert.equal(lists.find((x) => x.id === b.id).counts.matched, null, 'unknown is not zero');
  assert.equal((await body(await ctx.call('GET', '/v1/watchlists/targets?type=benchmark', { token: session }))).status, 503);
  ctx.publicFiles.delete(EVENTS_PATH);
  assert.equal((await changes(ctx, session, b.id)).status, 503);
});

test('MCP parity: an agent with a write grant creates, reads and reviews a benchmark list like the web', async () => {
  const ctx = await world(sealed());
  const { session, accountId } = await signIn(ctx);
  await sendWebhook(ctx, subscriptionEvent({ id: 'evt_wlb', accountId, customer: 'cus_wlb', subscriptionId: 'sub_wlb' }));
  const key = (await (await ctx.call('POST', '/v1/api-keys', { token: session, body: { label: 'agent' } })).json()).api_key;
  const keyId = (await (await ctx.call('GET', '/v1/api-keys', { token: session })).json()).keys.find((k) => k.label === 'agent').id;
  await ctx.call('POST', `/v1/watchlists/agents/${keyId}`, { token: session, body: { access: 'write' } });
  const c = new Client({ name: 'wl-bench', version: '1' });
  await c.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: { ...Object.fromEntries(new Headers(init.headers)), authorization: `Bearer ${key}` } }) }));
  try {
    const parse = (r) => JSON.parse(r.content[0].text);
    const raw = await c.callTool({ name: 'find_watch_targets', arguments: { type: 'benchmark_protocol', query: 'six' } });
    const targets = parse(raw);
    assert.ok(!raw.isError, JSON.stringify(targets));
    assert.deepEqual(targets.targets.map((t) => t.id), ['bp-six-easy-tasks']);
    const mixed = await c.callTool({ name: 'create_watchlist', arguments: { name: 'x', match: 'all', criteria: [{ type: 'deployment', value: 'dep_fxalpha' }, { type: 'benchmark_protocol', value: 'bp-six-easy-tasks' }] } });
    assert.equal(mixed.isError, true);
    assert.equal(parse(mixed).error, 'incompatible_criteria');
    const w = parse(await c.callTool({ name: 'create_watchlist', arguments: { name: 'SET', criteria: [{ type: 'benchmark_protocol', value: 'bp-six-easy-tasks' }] } })).watchlist;
    const viaMcp = parse(await c.callTool({ name: 'get_watchlist_changes', arguments: { watchlist_id: w.id, view: 'history' } }));
    const viaHttp = (await changes(ctx, session, w.id, '?view=history')).body;
    assert.deepEqual(viaMcp.items, viaHttp.items);
    assert.equal(viaMcp.items[0].source, 'benchmark-evidence-events');
  } finally { await c.close(); }
});
