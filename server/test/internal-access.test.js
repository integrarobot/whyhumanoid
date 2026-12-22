// Internal access (3 Dec 2026): full access for the exact addresses of INTERNAL_ACCESS_EMAILS, decided in one place
// (server/src/entitlements.js, accessOf) for browser sessions, API keys, MCP, search, full rows, relations, task plans,
// the owner's own Planner cases and the assistant's catalogue scope. Nothing is bought, ordered, released or renewed, and
// ownership, operator passkeys, validation and fair-use limits stay as they are. Synthetic example.com addresses only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { T0, sendWebhook, setup, signIn, subscriptionEvent } from './helpers.js';
import { FIXTURES, ownerWithCase, getCase, write } from './planner-fixtures.js';
import { isInternalEmail, parseInternalAccessEmails } from '../src/access/internal.js';
import { configFromEnv } from '../src/worker.js';
import { DATASETS_BY_ID } from '../src/datasets.js';
import { PUBLIC_FIELDS } from '../src/access/fields.js';
import { createScriptedProvider, mockAnswer, mockToolCall } from '../src/planner/assistant/provider.js';
import { ASSISTANT_DEFAULTS } from '../src/planner/assistant/budget.js';

const OWNER = 'owner@example.com';
const ROOT = new URL('../../', import.meta.url);
const DAY = 86400;
// Since 22 Dec 2026 Deployments is open; the tab still behind the subscription probes the entitlement.
const PROBE = '/v1/datasets/container-handling';

async function mcp(ctx, token) {
  const fetchImpl = async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: { ...Object.fromEntries(new Headers(init.headers).entries()), ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  const client = new Client({ name: 'internal-access-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: fetchImpl }));
  return client;
}
const parse = (r) => JSON.parse(r.content[0].text);
const me = async (ctx, token) => (await (await ctx.call('GET', '/v1/me', { token })).json()).access;
const status = async (ctx, method, path, token, body) => (await ctx.call(method, path, { token, body })).status;
const counts = async (ctx) => Object.fromEntries(await Promise.all(['entitlements', 'report_orders', 'report_requests', 'planner_entitlements', 'planner_releases', 'notification_outbox'].map(async (t) => [t, Number((await ctx.db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first()).n)])));
// The paid fields of a Deployments row: present only in a full read.
const PAID_DEPLOYMENT_FIELD = DATASETS_BY_ID.get('deployments').headers.find((f) => !PUBLIC_FIELDS.deployments.includes(f));

test('the configured list keeps exact addresses only: normalised, deduplicated, no wildcard, domain or pattern', () => {
  assert.deepEqual(parseInternalAccessEmails(' Owner@Example.com ,owner@example.com;second@example.org\nthird+tag@sub.example.net'), ['owner@example.com', 'second@example.org', 'third+tag@sub.example.net']);
  for (const raw of ['*@example.com', '@example.com', 'example.com', 'owner@*', 'owner@example', '*', '.*', 'owner@example.com*', 'owner@@example.com', 'ówner@example.com', '"a b"@example.com', 'owner@.example.com', 'owner..x@example.com', '']) {
    assert.deepEqual(parseInternalAccessEmails(raw), [], raw);
  }
  assert.deepEqual(parseInternalAccessEmails(undefined), []);
  assert.deepEqual(parseInternalAccessEmails('*@example.com, owner@example.com'), ['owner@example.com'], 'a bad entry is dropped, the exact one kept');
  // The Worker reads the secret; without it nothing is granted.
  assert.deepEqual(configFromEnv({}).internalAccessEmails, []);
  assert.deepEqual(configFromEnv({ INTERNAL_ACCESS_EMAILS: ' OWNER@example.com , *@example.com ' }).internalAccessEmails, [OWNER]);
  // Matching: the signed-in address, trimmed and lower-cased, equal to one entry. Similar addresses never match.
  const config = { internalAccessEmails: [OWNER] };
  assert.equal(isInternalEmail(config, 'Owner@Example.COM '), true);
  for (const other of ['owner@example.co', 'owner@example.com.evil.test', 'xowner@example.com', 'owner+x@example.com', 'owner@sub.example.com', 'owner@example.org', 'owner', '']) {
    assert.equal(isInternalEmail(config, other), false, other);
  }
  assert.equal(isInternalEmail({ internalAccessEmails: ['*'] }, '*'), false, 'a raw pattern in the list never matches');
  assert.equal(isInternalEmail({}, OWNER), false);
  assert.equal(isInternalEmail({ internalAccessEmails: [] }, OWNER), false);
});

test('unconfigured: the owner address is an ordinary account (no full rows, keys, relations, task plan or plan management)', async () => {
  const ctx = await setup();
  const o = await ownerWithCase(ctx, OWNER);
  assert.deepEqual(await me(ctx, o.session), { active: false, status: 'none', source: 'none' });
  // Deployments and the relations graph are open to every account since 22 Dec 2026; the subscription tab is not.
  assert.equal(await status(ctx, 'GET', PROBE, o.session), 403);
  assert.equal(await status(ctx, 'POST', '/v1/agent/task-plan', o.session, { task_id: 'task_fx_x' }), 403);
  assert.equal(await status(ctx, 'POST', '/v1/api-keys', o.session, { label: 'x' }), 403);
  assert.equal((await write(ctx, o, '/items', { kind: 'action', data: { title: 'Plan step' } })).status, 403);
  assert.equal((await getCase(ctx, o)).body.planner.active, false);
  assert.equal(await status(ctx, 'GET', `/v1/planner/cases/${o.caseId}/export.json`, o.session), 403);
});

test('configured: the exact owner has full access by session, API key and MCP, with no Stripe, order or renewal', async () => {
  const ctx = await setup({ internalAccessEmails: [OWNER] });
  const before = await counts(ctx);
  // Sign-in with any capitalisation lands on the same normalised address.
  assert.equal((await ctx.call('POST', '/v1/auth/magic-link', { body: { email: ' Owner@Example.com ' }, headers: { origin: 'https://whyhumanoid.com' } })).status, 202);
  assert.equal(ctx.mailer.outbox.at(-1).to, OWNER);
  const o = await signIn(ctx, OWNER);
  // Account screen: internal access, no period, renewal or price.
  const a = await me(ctx, o.session);
  assert.deepEqual(a, { active: true, status: 'internal', source: 'internal' });
  // No subscription is sold to it, and nothing reaches Stripe.
  const co = await ctx.call('POST', '/v1/billing/checkout', { token: o.session, body: {} });
  assert.equal(co.status, 409);
  assert.equal((await co.json()).error, 'internal_access');
  assert.equal(ctx.checkoutCalls.length, 0);
  // Full rows, private and never cached publicly.
  const rows = await ctx.call('GET', '/v1/datasets/deployments?limit=3', { token: o.session });
  assert.equal(rows.status, 200);
  assert.match(rows.headers.get('cache-control'), /private/);
  const body = await rows.json();
  assert.ok(body.rows.length && PAID_DEPLOYMENT_FIELD in body.rows[0], 'paid fields are present');
  // Search in full scope (private, not the public cache of the preview scope).
  const s = await ctx.call('GET', '/v1/search?q=fx', { token: o.session });
  assert.equal(s.status, 200);
  assert.match(s.headers.get('cache-control'), /private, no-store/);
  // Task plan: past the access check (an unknown task is answered, not refused).
  assert.equal(await status(ctx, 'POST', '/v1/agent/task-plan', o.session, { task_id: 'task_fx_unknown' }), 200);
  // API key: created and full.
  const made = await ctx.call('POST', '/v1/api-keys', { token: o.session, body: { label: 'owner agent' } });
  assert.equal(made.status, 201);
  const key = (await made.json()).api_key;
  const viaKey = await (await ctx.call('GET', '/v1/datasets/deployments?limit=2', { token: key })).json();
  assert.ok(PAID_DEPLOYMENT_FIELD in viaKey.rows[0]);
  assert.deepEqual(await me(ctx, key), { active: true, status: 'internal', source: 'internal' });
  // MCP with the key: every field, and the status says internal access, not a subscription.
  const client = await mcp(ctx, key);
  const dep = parse(await client.callTool({ name: 'get_rows', arguments: { table: 'deployments', limit: 2 } }));
  assert.equal(dep.fields, 'all');
  const st = parse(await client.callTool({ name: 'account_status', arguments: {} }));
  assert.deepEqual([st.full_access, st.access, st.subscription_active], [true, 'internal', false]);
  assert.match(client.getInstructions(), /full catalogue \(internal access\)/);
  await client.close();
  // Nothing was bought, ordered, released, entitled or emailed beyond the sign-in link.
  assert.deepEqual(await counts(ctx), before);
  assert.equal(ctx.mailer.outbox.length, 2, 'only the two sign-in links');
});

test('relations: since 22 Dec 2026 the full graph is the same public answer for internal, ordinary and anonymous readers', async () => {
  const ctx = await setup({ internalAccessEmails: [OWNER] });
  // A stored full graph (synthetic): only the access decision in front of it is under test here.
  await ctx.db.prepare("INSERT INTO relation_graphs (scope, snapshot_id, data, coverage, config_version, created_at) VALUES ('full', 'snap_fx', ?, '{}', 'fx', ?)")
    .bind(JSON.stringify({ scope: 'full', records: [{ record_id: 'fx_rec_1' }], robots: [], companies: [] }), T0).run();
  const o = await signIn(ctx, OWNER);
  const plain = await signIn(ctx, 'reader@example.com');
  const bodies = [];
  for (const token of [o.session, plain.session, undefined]) {
    const res = await ctx.call('GET', '/v1/relations', { token });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('cache-control'), /^public/);
    bodies.push(await res.json());
  }
  assert.equal(bodies[0].records[0].record_id, 'fx_rec_1');
  assert.deepEqual(bodies[1], bodies[0]);
  assert.deepEqual(bodies[2], bodies[0]);
});

test('own Planner cases: every locked part opens without a diagnostic, order, release or delivery', async () => {
  const ctx = await setup({ internalAccessEmails: [OWNER] });
  const o = await ownerWithCase(ctx, OWNER);
  const before = await counts(ctx);
  const view = (await getCase(ctx, o)).body;
  assert.deepEqual([view.planner.status, view.planner.active, view.planner.source, view.planner.term], ['active', true, 'internal', 'none']);
  // Plan management: actions, milestones, options, assumptions, the pilot and decisions.
  for (const [kind, data, extra] of [
    ['action', { title: 'Measure crate weights', owner_label: 'Shed supervisor' }, { due_on: '2027-01-15' }],
    ['milestone', { title: 'Pilot go or no-go' }, { due_on: '2027-04-01' }],
    ['option', { title: 'Palletising cell', approach: 'cobot' }, {}],
    ['assumption', { title: 'Two shifts', value: '16 hours a day', basis: 'user_assumption' }, {}],
    ['pilot', { scope: 'One line, four weeks' }, {}],
    ['decision', { title: 'Start with one line', decided_on: '2027-01-10', rationale: 'Smallest useful scope' }, {}],
  ]) {
    const r = await write(ctx, o, '/items', { kind, data, ...extra });
    assert.equal(r.status, 201, `${kind}: ${JSON.stringify(r.body)}`);
  }
  const action = (await getCase(ctx, o)).body.items.find((i) => i.kind === 'action');
  assert.equal((await write(ctx, o, `/items/${action.id}`, { status: 'in_progress' })).status, 200);
  // Validation still applies.
  assert.equal((await write(ctx, o, '/items', { kind: 'action', data: { title: 'x', invented: 'y' } })).status, 422);
  // The list, exports and gaps.
  const list = (await (await ctx.call('GET', '/v1/planner/cases', { token: o.session })).json()).cases;
  assert.equal(list[0].planner, 'active');
  assert.equal(list[0].overview.actions.total, 1);
  assert.equal(await status(ctx, 'GET', `/v1/planner/cases/${o.caseId}/export.json`, o.session), 200);
  assert.equal(await status(ctx, 'GET', `/v1/planner/cases/${o.caseId}/export/actions.csv`, o.session), 200);
  assert.equal(await status(ctx, 'GET', `/v1/planner/cases/${o.caseId}/gaps`, o.session), 200);
  // Agent access to the case: an explicit read grant to one of the owner's keys, then the MCP plan tools.
  const key = (await (await ctx.call('POST', '/v1/api-keys', { token: o.session, body: { label: 'planner' } })).json()).api_key;
  const keyId = (await (await ctx.call('GET', '/v1/api-keys', { token: o.session })).json()).keys[0].id;
  assert.equal(await status(ctx, 'GET', `/v1/planner/cases/${o.caseId}`, key), 404, 'a key still needs the explicit grant');
  assert.equal(await status(ctx, 'POST', `/v1/planner/cases/${o.caseId}/grants`, o.session, { key_id: keyId }), 201);
  const client = await mcp(ctx, key);
  const plan = parse(await client.callTool({ name: 'get_deployment_plan', arguments: { case_id: o.caseId } }));
  assert.equal(plan.planner.source, 'internal');
  assert.ok(plan.items.some((i) => i.kind === 'action'));
  await client.close();
  // The key reads, never writes.
  assert.equal(await status(ctx, 'POST', `/v1/planner/cases/${o.caseId}/items`, key, { revision: o.revision, kind: 'action', data: { title: 'Agent write' } }), 403);
  // No order, request, Planner right, release, subscription or email was created for any of it.
  const after = await counts(ctx);
  assert.deepEqual(after, before);
});

test('ownership is unchanged: internal access opens only the owner\'s own cases, and other accounts stay as they were', async () => {
  const ctx = await setup({ internalAccessEmails: [OWNER] });
  const owner = await ownerWithCase(ctx, OWNER);
  const other = await ownerWithCase(ctx, 'customer@example.com', FIXTURES.healthcare);
  // The internal owner cannot read or write another account's case.
  for (const [method, path, body] of [
    ['GET', `/v1/planner/cases/${other.caseId}`],
    ['GET', `/v1/planner/cases/${other.caseId}/export.json`],
    ['POST', `/v1/planner/cases/${other.caseId}/items`, { revision: other.revision, kind: 'action', data: { title: 'Injected' } }],
  ]) assert.equal(await status(ctx, method, path, owner.session, body), 404, `${method} ${path}`);
  // The other account cannot read the internal owner's case, and its own case stays free-only.
  assert.equal(await status(ctx, 'GET', `/v1/planner/cases/${owner.caseId}`, other.session), 404);
  assert.equal((await write(ctx, other, '/items', { kind: 'action', data: { title: 'Locked' } })).status, 403);
  assert.equal((await getCase(ctx, other)).body.planner.active, false);
  assert.deepEqual(await me(ctx, other.session), { active: false, status: 'none', source: 'none' });
  // Similar addresses stay ordinary accounts.
  for (const email of ['owner@example.co', 'xowner@example.com', 'owner+x@example.com', 'owner@sub.example.com']) {
    const s = await signIn(ctx, email);
    assert.equal((await me(ctx, s.session)).active, false, email);
    assert.equal(await status(ctx, 'GET', PROBE, s.session), 403, email);
  }
  // Internal access is not operator access: the queue still needs OPERATOR_EMAILS and a passkey.
  assert.equal(await status(ctx, 'GET', '/v1/ops/orders', owner.session), 403);
});

test('revoking the configuration ends internal access at once; stored records stay and lock again', async () => {
  const ctx = await setup({ internalAccessEmails: [OWNER] });
  const o = await ownerWithCase(ctx, OWNER);
  assert.equal((await write(ctx, o, '/items', { kind: 'action', data: { title: 'Kept record' } })).status, 201);
  const key = (await (await ctx.call('POST', '/v1/api-keys', { token: o.session, body: { label: 'agent' } })).json()).api_key;
  assert.equal(await status(ctx, 'GET', PROBE, key), 200);
  // The address leaves the secret (the next request reads the new configuration).
  ctx.config.internalAccessEmails = [];
  assert.deepEqual(await me(ctx, o.session), { active: false, status: 'none', source: 'none' });
  assert.equal(await status(ctx, 'GET', PROBE, o.session), 403);
  assert.equal(await status(ctx, 'GET', PROBE, key), 403);
  const client = await mcp(ctx, key);
  assert.equal(parse(await client.callTool({ name: 'get_rows', arguments: { table: 'container-handling', limit: 1 } })).fields, 'none');
  // Deployments stays complete for the now ordinary key: it is open to everyone (22 Dec 2026).
  assert.equal(parse(await client.callTool({ name: 'get_rows', arguments: { table: 'deployments', limit: 1 } })).fields, 'all');
  await client.close();
  const view = (await getCase(ctx, o)).body;
  assert.equal(view.planner.active, false);
  assert.equal(view.items.some((i) => i.kind === 'action'), false, 'locked records are hidden again');
  assert.equal(Number((await ctx.db.prepare("SELECT COUNT(*) AS n FROM planner_items WHERE kind = 'action' AND deleted_at IS NULL").first()).n), 1, 'and kept');
  assert.equal((await write(ctx, o, '/items', { kind: 'action', data: { title: 'After revocation' } })).status, 403);
  assert.equal(await status(ctx, 'POST', '/v1/api-keys', o.session, { label: 'another' }), 403);
  // A malformed configuration grants nothing either.
  ctx.config.internalAccessEmails = ['*@example.com', '@example.com'];
  assert.equal((await me(ctx, o.session)).active, false);
});

test('subscribers are unchanged: active, cancelled-at-period-end and expired subscriptions behave as before', async () => {
  const ctx = await setup({ internalAccessEmails: [OWNER] });
  const sub = await signIn(ctx, 'subscriber@example.com');
  await sendWebhook(ctx, subscriptionEvent({ accountId: sub.accountId, periodEnd: T0 + 30 * DAY, cancelAtPeriodEnd: true }));
  assert.deepEqual(await me(ctx, sub.session), { active: true, status: 'active', source: 'subscription', current_period_end: T0 + 30 * DAY, cancel_at_period_end: true });
  assert.equal(await status(ctx, 'GET', PROBE, sub.session), 200);
  assert.equal((await (await ctx.call('POST', '/v1/billing/checkout', { token: sub.session, body: {} })).json()).error, 'already_subscribed');
  ctx.setNow(T0 + 31 * DAY);
  const again = await signIn(ctx, 'subscriber@example.com');
  assert.deepEqual(await me(ctx, again.session), { active: false, status: 'active', source: 'none', current_period_end: T0 + 30 * DAY, cancel_at_period_end: true });
  assert.equal(await status(ctx, 'GET', PROBE, again.session), 403);
  // An internal account that also holds a subscription keeps it described apart (billing stays truthful).
  const o = await signIn(ctx, OWNER);
  await sendWebhook(ctx, subscriptionEvent({ id: 'evt_owner_sub', accountId: o.accountId, customer: 'cus_owner', subscriptionId: 'sub_owner', created: T0 + 31 * DAY, periodEnd: T0 + 400 * DAY }));
  const a = await me(ctx, o.session);
  assert.deepEqual([a.active, a.source, a.subscription.status, a.subscription.source], [true, 'internal', 'active', 'subscription']);
});

test('fair use and the assistant: quotas and consent still apply; the catalogue scope says internal access', async () => {
  const seen = [];
  const provider = createScriptedProvider((body, n) => {
    if (n % 2 === 1) return mockToolCall('search_catalogue', { query: 'Example', category: 'deployments' });
    seen.push(JSON.parse(body.input.find((i) => i.type === 'function_call_output').output));
    return mockAnswer({ answer: 'Measure the crates first.', points: [], proposals: [], missing_information: [] });
  });
  const ctx = await setup({ internalAccessEmails: [OWNER], plannerAssistant: { ...ASSISTANT_DEFAULTS, enabled: true, accountDailyRequests: 2 }, assistantProvider: provider });
  ctx.publicFiles.set('/data/other-robots/atlas.json', readFileSync(new URL('data/other-robots/atlas.json', ROOT), 'utf8'));
  ctx.publicFiles.set('/data/commercial-offers/atlas.json', readFileSync(new URL('data/commercial-offers/atlas.json', ROOT), 'utf8'));
  const o = await ownerWithCase(ctx, OWNER);
  const ask = (body = {}) => ctx.call('POST', `/v1/planner/cases/${o.caseId}/assistant`, { token: o.session, body: { question: 'What is missing?', section: 'tasks', consent: true, ...body } });
  // Billable requests still need explicit consent.
  assert.equal((await ask({ consent: false })).status, 400);
  assert.equal(provider.calls.length, 0);
  const r = await ask();
  assert.equal(r.status, 200);
  assert.equal((await r.json()).catalogue_scope, 'internal');
  assert.equal(seen[0].scope, 'all fields (internal access)');
  // The account's daily request ceiling (2 provider calls, used by the tool round) holds for internal access too.
  const limited = await ask();
  assert.equal(limited.status, 429);
  assert.equal((await limited.json()).error, 'assistant_limit_reached');
  // API keys keep the per-key fair-use limit: 60 requests a minute.
  const key = (await (await ctx.call('POST', '/v1/api-keys', { token: o.session, body: { label: 'agent' } })).json()).api_key;
  let last = 200;
  for (let i = 0; i < 61; i += 1) last = await status(ctx, 'GET', '/v1/datasets/humanoids?limit=1', key);
  assert.equal(last, 429);
});
