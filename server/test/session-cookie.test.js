// Browser sessions in an HttpOnly cookie on the site's own origin (security CY-06, 1 Dec 2026). The test API answers at
// https://api.test, so here that origin plays the part of whyhumanoid.com with /v1/* routed to the Worker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { OPERATOR_EMAIL, T0, fromSite, sendWebhook, setup, signIn, subscriptionEvent } from './helpers.js';
import { SESSION_COOKIE } from '../src/auth.js';
import { DATASETS_BY_ID } from '../src/datasets.js';
import { fixtureWorkbook } from './helpers.js';

// Deployments with a word only in a paid field (task description), as in search.test.js.
function paidWordWorkbook() {
  const values = fixtureWorkbook({ rowsPerTab: 12 });
  const spec = DATASETS_BY_ID.get('deployments');
  const row = (i) => ({ record_id: `fx_rec_${i}`, organization_name: `Acme ${i}`, organization_country: 'Germany', manufacturer: 'Example Labs 1', robot_model: 'Strider 5', country: 'Germany', sector: 'automotive_manufacturing', task_category: 'material_handling', operational_status: 'pilot', task_description: i > 3 ? 'quorvexword confidential workflow' : 'Move totes', site_name: `Plant ${i}`, evidence_level: 'E2' });
  values[spec.tab] = [spec.headers, ...Array.from({ length: 6 }, (_, k) => spec.headers.map((h) => row(k + 1)[h] ?? `fx_${h}_${k + 1}`))];
  return values;
}

const SELF = 'https://api.test';
const same = { origin: SELF };
async function site() {
  const ctx = await setup();
  ctx.config.allowedOrigins.push(SELF);
  return ctx;
}
const cookieOf = (res) => /__Host-wh_session=([^;]*)/.exec(res.headers.get('set-cookie') ?? '')?.[1] ?? null;
const withCookie = (v, extra = {}) => ({ cookie: `${SESSION_COOKIE}=${v}`, ...extra });
async function cookieSignIn(ctx, email = 'buyer@example.com') {
  assert.equal((await ctx.call('POST', '/v1/auth/magic-link', { body: { email }, headers: same })).status, 202);
  const token = /#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
  const res = await ctx.call('POST', '/v1/auth/redeem', { body: { token }, headers: same });
  return { res, body: await res.json(), cookie: cookieOf(res) };
}

test('same-origin sign-in sets an HttpOnly, Secure, SameSite=Lax host cookie and returns no token to scripts', async () => {
  const ctx = await site();
  const { res, body, cookie } = await cookieSignIn(ctx);
  assert.equal(res.status, 200);
  const [set, hint] = res.headers.getSetCookie();
  assert.match(set, /^__Host-wh_session=whs_[^;]+; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=\d+$/);
  assert.match(hint, /^__Host-wh_signed_in=1; Path=\/; Secure; SameSite=Lax; Max-Age=\d+$/, 'a readable hint with no secret');
  assert.equal((await ctx.call('GET', '/v1/me', { headers: { cookie: '__Host-wh_signed_in=1' } })).status, 401, 'the hint is never a credential');
  assert.equal(Number(/Max-Age=(\d+)/.exec(set)[1]), ctx.config.sessionTtlSeconds);
  assert.ok(cookie && !JSON.stringify(body).includes(cookie), 'the token is never in the body');
  assert.deepEqual(Object.keys(body).sort(), ['email', 'expires_at', 'session']);
  assert.equal(body.session, 'cookie');
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
  const me = await ctx.call('GET', '/v1/me', { headers: withCookie(cookie) });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).credential, 'session');
  // The earlier cross-origin answer (an app still calling workers.dev) is unchanged.
  const legacy = await signIn(ctx, 'legacy@example.com');
  assert.match(legacy.session, /^whs_/);
});

test('the cookie authenticates a session only, never an API key; agents keep Bearer keys', async () => {
  const ctx = await site();
  const { session, accountId } = await signIn(ctx);
  await sendWebhook(ctx, subscriptionEvent({ accountId }));
  const key = (await (await ctx.call('POST', '/v1/api-keys', { token: session, body: { label: 'agent' } })).json()).api_key;
  assert.equal((await ctx.call('GET', '/v1/me', { headers: withCookie(key) })).status, 401, 'an API key in the cookie is refused');
  assert.equal((await ctx.call('GET', '/v1/datasets/deployments', { token: key })).status, 200, 'Bearer API key unchanged');
});

test('CSRF: a cookie-authenticated change needs the site origin and JSON', async () => {
  const ctx = await site();
  const { cookie } = await cookieSignIn(ctx);
  const post = (headers, body = { label: 'k' }) => ctx.call('POST', '/v1/api-keys', { body, headers: withCookie(cookie, headers) });
  assert.equal((await post({ origin: 'https://evil.example' })).status, 403);
  assert.equal((await post({ origin: 'https://whyhumanoid.com' })).status, 403, 'another allowed origin is not this origin');
  assert.equal((await ctx.call('POST', '/v1/api-keys', { headers: withCookie(cookie) })).status, 403, 'no Origin');
  assert.equal((await post({ ...same, 'content-type': 'text/plain' }, JSON.stringify({ label: 'k' }))).status, 415);
  assert.equal((await post({ ...same, 'content-type': 'text/plain', 'content-length': '13' }, JSON.stringify({ label: 'k' }))).status, 415, 'a declared body must be JSON');
  const ok = await post(same);
  assert.ok([200, 201, 403].includes(ok.status), `same origin and JSON pass the CSRF check (${ok.status})`);
  assert.notEqual((await ok.json()).error, 'origin_not_allowed');
  // Reads are not changes.
  assert.equal((await ctx.call('GET', '/v1/me', { headers: withCookie(cookie, { origin: 'https://evil.example' }) })).status, 200);
});

test('logout revokes the session and clears the cookie', async () => {
  const ctx = await site();
  const { cookie } = await cookieSignIn(ctx);
  // As a browser sends it: an empty POST with Content-Length: 0 and an empty body stream.
  const out = await ctx.call('POST', '/v1/auth/logout', { body: '', headers: withCookie(cookie, { ...same, 'content-length': '0', 'content-type': '' }) });
  assert.equal(out.status, 200);
  assert.deepEqual(out.headers.getSetCookie(), ['__Host-wh_session=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0', '__Host-wh_signed_in=; Path=/; Secure; SameSite=Lax; Max-Age=0']);
  assert.equal((await ctx.call('GET', '/v1/me', { headers: withCookie(cookie) })).status, 401);
});

test('migration: an old localStorage session becomes the cookie once, keeps its expiry, and the old token stops working', async () => {
  const ctx = await site();
  const { session } = await signIn(ctx); // the earlier flow: token in the body
  ctx.setNow(T0 + 3600);
  assert.equal((await ctx.call('POST', '/v1/auth/session/migrate', { token: session, headers: { origin: 'https://evil.example' } })).status, 403);
  const res = await ctx.call('POST', '/v1/auth/session/migrate', { token: session, headers: same });
  assert.equal(res.status, 200);
  const body = await res.json();
  const cookie = cookieOf(res);
  assert.ok(cookie && cookie !== session && !JSON.stringify(body).includes(cookie));
  assert.equal(body.expires_at, T0 + ctx.config.sessionTtlSeconds, 'same expiry as the old session');
  assert.equal(Number(/Max-Age=(\d+)/.exec(res.headers.getSetCookie()[0])[1]), ctx.config.sessionTtlSeconds - 3600);
  assert.equal((await ctx.call('GET', '/v1/me', { token: session })).status, 401, 'the readable copy is revoked');
  assert.equal((await ctx.call('GET', '/v1/me', { headers: withCookie(cookie) })).status, 200);
  assert.equal((await ctx.call('POST', '/v1/auth/session/migrate', { token: session, headers: same })).status, 401, 'once only');
  assert.equal((await ctx.call('POST', '/v1/auth/session/migrate', { headers: withCookie(cookie, same) })).status, 401, 'a cookie is not migrated again');
  // An API key is not a browser session.
  const ctx2 = await site();
  const s2 = await signIn(ctx2);
  await sendWebhook(ctx2, subscriptionEvent({ accountId: s2.accountId }));
  const key = (await (await ctx2.call('POST', '/v1/api-keys', { token: s2.session, body: { label: 'a' } })).json()).api_key;
  assert.equal((await ctx2.call('POST', '/v1/auth/session/migrate', { token: key, headers: same })).status, 403);
});

test('MCP never reads the browser cookie; CORS never allows credentials', async () => {
  const ctx = await site();
  const { cookie } = await cookieSignIn(ctx);
  const fetchImpl = async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: { ...Object.fromEntries(new Headers(init.headers).entries()), ...withCookie(cookie, same) } });
  const client = new Client({ name: 'cookie-test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: fetchImpl }));
  const status = JSON.parse((await client.callTool({ name: 'account_status', arguments: {} })).content[0].text);
  assert.equal(status.authenticated, false, 'a cookie is not an MCP credential');
  await client.close();
  for (const origin of ['https://whyhumanoid.com', SELF, 'https://evil.example']) {
    const r = await ctx.call('GET', '/v1/datasets', { headers: { origin } });
    assert.equal(r.headers.get('access-control-allow-credentials'), null);
  }
});

test('operators: the cookie is the identity, but the queue also needs a passkey (security CY-07)', async () => {
  const ctx = await site();
  const { cookie } = await cookieSignIn(ctx, OPERATOR_EMAIL);
  const r = await ctx.call('GET', '/v1/ops/orders', { headers: withCookie(cookie) });
  assert.equal(r.status, 403);
  assert.equal((await r.json()).error, 'operator_mfa_unavailable', 'no enrollment secret configured: closed');
  const buyer = await cookieSignIn(ctx, 'someone@example.com');
  assert.equal((await ctx.call('GET', '/v1/ops/orders', { headers: withCookie(buyer.cookie) })).status, 403);
});

// Codex review of 78018290 (1 Dec 2026): every optional-credential gate counts the browser cookie, not only Bearer.
test('search scope: a subscriber cookie selects account scope while published deployments remain open; cancelled, expired, invalid and absent cookies stay public', async () => {
  const ctx = await setup({ workbook: paidWordWorkbook() });
  ctx.config.allowedOrigins.push(SELF);
  const { cookie, body } = await cookieSignIn(ctx, 'subscriber@example.com');
  const accountId = (await ctx.db.prepare('SELECT id FROM accounts WHERE email = ?').bind(body.email).first()).id;
  const search = async (headers) => { const r = await ctx.call('GET', '/v1/search?q=quorvexword', { headers }); return { r, b: await r.json() }; };
  // Not yet subscribed: public scope even with a valid cookie.
  assert.equal((await search(withCookie(cookie))).b.scope, 'preview');
  await sendWebhook(ctx, subscriptionEvent({ accountId }));
  const active = await search(withCookie(cookie));
  assert.equal(active.b.scope, 'full', 'an active subscription by cookie searches every field');
  assert.ok(active.b.total >= 3, `the paid-only word is found by cookie (${active.b.total})`);
  const bearer = await ctx.call('GET', '/v1/search?q=quorvexword', { token: cookie });
  assert.deepEqual([(await bearer.json()).total, 'full'], [active.b.total, active.b.scope], 'the same credential as Bearer: same scope and results');
  assert.equal(active.r.headers.get('cache-control'), 'private, no-store');
  // The same credential as Bearer gives the same scope.
  const visitor = await search({});
  assert.equal(visitor.b.scope, 'preview');
  assert.equal(visitor.b.total, active.b.total, 'visitors find published deployment details');
  assert.match(visitor.r.headers.get('vary') ?? '', /Cookie/, 'a public answer varies on the cookie too');
  assert.equal((await search(withCookie('whs_not_a_session'))).b.scope, 'preview', 'an invalid cookie is a visitor, never an error');
  assert.equal((await search(withCookie('whs_not_a_session'))).r.status, 200);
  // The paid period ends: public again.
  await sendWebhook(ctx, subscriptionEvent({ accountId, id: 'evt_end', type: 'customer.subscription.deleted', created: T0 + 10, status: 'canceled', periodEnd: T0 - 1 }));
  const ended = await search(withCookie(cookie));
  assert.deepEqual([ended.b.scope, ended.b.total], ['preview', active.b.total], 'cancellation keeps published deployment details');
  // An expired session cookie: public scope, no error.
  const late = await site();
  const s2 = await cookieSignIn(late, 'late@example.com');
  late.setNow(T0 + late.config.sessionTtlSeconds + 1);
  const exp = await late.call('GET', '/v1/search?q=quorvexword', { headers: withCookie(s2.cookie) });
  assert.equal(exp.status, 200);
  assert.equal((await exp.json()).scope, 'preview');
});

test('migration is atomic: concurrent requests with the same old session give exactly one new session', async () => {
  for (let round = 0; round < 5; round++) {
    const ctx = await site();
    const { session } = await signIn(ctx);
    const results = await Promise.all(Array.from({ length: 6 }, () => ctx.call('POST', '/v1/auth/session/migrate', { token: session, headers: same })));
    const ok = results.filter((r) => r.status === 200);
    assert.equal(ok.length, 1, `round ${round}: ${results.map((r) => r.status).join(',')}`);
    assert.ok(results.every((r) => r.status === 200 || r.status === 401));
    const live = await ctx.db.prepare("SELECT COUNT(*) AS n FROM credentials WHERE kind = 'session' AND revoked_at IS NULL").first();
    assert.equal(Number(live.n), 1, 'one live session: the new one');
  }
});
