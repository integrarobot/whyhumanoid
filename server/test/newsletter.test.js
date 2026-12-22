// Why Humanoid? Daily signup (2 Dec 2026): double opt-in with a memory mailer and memory or fake providers. Synthetic
// example.com addresses and fake provider ids only; nothing reaches a real address or provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setup, T0 } from './helpers.js';
import { CONSENT_TEXT, CONSENT_TEXT_SHA256, CONSENT_VERSION, NEWSLETTER_LIST } from '../src/newsletter/consent.js';
import { createMemoryNewsletterProvider, createResendContactsProvider } from '../src/newsletter/provider.js';
import { DEFAULT_CONFIRMATION_DAILY_CAP, LEASE_SECONDS, purgeExpiredPending, retryNewsletterSync, syncSubscriber } from '../src/newsletter/service.js';
import { configFromEnv } from '../src/worker.js';
import { sha256Hex } from '../src/crypto.js';

const SITE = { origin: 'https://whyhumanoid.com', 'cf-connecting-ip': '192.0.2.10' };
const EMAIL = 'reader@example.com';
const HASH = createHash('sha256').update(EMAIL).digest('hex');
const signup = (ctx, body = {}, headers = {}) => ctx.call('POST', '/v1/newsletter/subscribe', {
  body: { email: EMAIL, consent: true, consent_version: CONSENT_VERSION, ...body },
  headers: { ...SITE, ...headers },
});
const confirm = (ctx, token, headers = {}) => ctx.call('POST', '/v1/newsletter/confirm', { body: { token }, headers: { ...SITE, ...headers } });
const tokenOf = (mail) => /\/news\/confirm\/#t=(nl_[A-Za-z0-9_-]{43})\n/.exec(mail.text)?.[1];
const row = (ctx, email = EMAIL) => ctx.db.prepare('SELECT * FROM newsletter_subscribers WHERE email = ? AND list = ?').bind(email, NEWSLETTER_LIST).first();
const events = async (ctx) => (await ctx.db.prepare('SELECT event, consent_version, email_sha256, at FROM newsletter_consent_events ORDER BY id').all()).results;
const form = (fields) => new URLSearchParams({ email: EMAIL, consent: 'yes', consent_version: CONSENT_VERSION, website: '', ...fields }).toString();
const ops = (provider) => provider.calls.map(([op]) => op);

test('the consent text, its version and its SHA-256 belong together', () => {
  assert.equal(createHash('sha256').update(CONSENT_TEXT).digest('hex'), CONSENT_TEXT_SHA256);
  assert.match(CONSENT_VERSION, /^\d{4}-\d{2}-\d{2}\.\d+$/);
  assert.doesNotMatch(CONSENT_TEXT, /\u2014|crucial/i);
});

test('happy path: pending record, one email with a fragment link, confirmation, provider opt-in, honest answers', async () => {
  const provider = createMemoryNewsletterProvider();
  const ctx = await setup({ newsletterProvider: provider });
  const res = await signup(ctx, { email: '  Reader@Example.com ' });
  assert.equal(res.status, 202);
  assert.deepEqual(await res.json(), { ok: true, status: 'check_inbox' });
  assert.match(res.headers.get('cache-control'), /no-store/);
  assert.match(res.headers.get('cache-control'), /private/);
  assert.equal(ctx.mailer.outbox.length, 1);
  const mail = ctx.mailer.outbox[0];
  assert.equal(mail.to, EMAIL);
  assert.equal(mail.subject, 'Confirm your Why Humanoid? Daily subscription');
  assert.match(mail.text, /https:\/\/whyhumanoid\.com\/news\/confirm\/#t=nl_/);
  assert.match(mail.text, /expires in 48 hours/);
  const token = tokenOf(mail);
  assert.ok(token);
  const pending = await row(ctx);
  assert.equal(pending.status, 'pending');
  assert.equal(pending.consent_version, CONSENT_VERSION);
  assert.equal(pending.consent_text_sha256, CONSENT_TEXT_SHA256);
  assert.equal(pending.source, 'news_page');
  assert.equal(pending.requested_at, T0);
  assert.equal(pending.token_expires_at, T0 + 48 * 3600);
  assert.equal(pending.provider_status, 'not_synced');
  assert.equal(provider.calls.length, 0, 'nothing reaches the provider before confirmation');

  const ok = await confirm(ctx, token);
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.status, 'confirmed');
  assert.equal(body.delivery, 'list_pending', 'the answer does not claim a provider outcome it has not waited for');
  assert.match(ok.headers.get('cache-control'), /no-store/);
  const confirmed = await row(ctx);
  assert.equal(confirmed.status, 'confirmed');
  assert.equal(confirmed.confirmed_at, T0);
  assert.equal(confirmed.token_sha256, null);
  assert.equal(confirmed.confirmed_token_sha256, await sha256Hex(token));
  assert.equal(confirmed.confirmed_token_expires_at, T0 + 48 * 3600);
  assert.equal(confirmed.provider_status, 'synced');
  assert.equal(confirmed.provider_contact_id, 'contact_fx_1');
  assert.equal(confirmed.provider_write_attempted_at, T0, 'the create was marked before it was sent');
  const c = provider.contacts.get(EMAIL);
  assert.equal(c.unsubscribed, false);
  assert.equal(c.topics.get(provider.topicId), 'opt_in');
  assert.deepEqual(ops(provider), ['lookup', 'create']);
  const ev = await events(ctx);
  assert.deepEqual(ev.map((e) => e.event), ['requested', 'confirmed', 'provider_synced']);
  assert.ok(ev.every((e) => e.email_sha256 === HASH));
  assert.equal(ctx.mailer.outbox.length, 2);
  assert.equal(ctx.mailer.outbox[1].to, EMAIL);
  assert.ok(ctx.mailer.outbox[1].text.includes('https://whyhumanoid.com/assets/humanoid-robots-the-opportunity.pdf'));
  assert.ok(!mail.text.includes('.pdf'));
  assert.ok(!ctx.mailer.outbox[1].text.includes(token));
});

test('the token is stored only as its SHA-256, and no address or IP is in the counters or the events', async () => {
  const ctx = await setup();
  await signup(ctx);
  const token = tokenOf(ctx.mailer.outbox[0]);
  const r = await row(ctx);
  assert.equal(r.token_sha256, await sha256Hex(token));
  const dump = JSON.stringify([
    (await ctx.db.prepare('SELECT * FROM newsletter_subscribers').all()).results,
    (await ctx.db.prepare('SELECT * FROM newsletter_consent_events').all()).results,
    (await ctx.db.prepare("SELECT * FROM usage_counters WHERE window LIKE 'newsletter:%'").all()).results,
  ]);
  assert.ok(!dump.includes(token), 'no token in clear');
  const others = JSON.stringify([(await ctx.db.prepare('SELECT * FROM newsletter_consent_events').all()).results, (await ctx.db.prepare('SELECT * FROM usage_counters').all()).results]);
  assert.ok(!others.includes(EMAIL) && !others.includes('192.0.2.10'));
});

test('an expired link fails generically; the stale pending row and its consent events are deleted', async () => {
  const ctx = await setup();
  await signup(ctx);
  const token = tokenOf(ctx.mailer.outbox[0]);
  ctx.setNow(T0 + 48 * 3600 + 1);
  const res = await confirm(ctx, token);
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'link_invalid_or_expired' });
  assert.equal((await row(ctx)).status, 'pending');
  await signup(ctx, { email: 'other@example.com' });
  assert.equal(await row(ctx), null, 'expired pending row removed');
  const left = await events(ctx);
  assert.ok(left.every((e) => e.email_sha256 !== HASH), 'the unconfirmed request leaves no consent event');
  assert.equal(left.length, 1, 'the other address keeps its own request event');
  for (const t of ['', 'nl_short', `nl_${'A'.repeat(43)}`, 42]) assert.equal((await confirm(ctx, t)).status, 400);
});

test('retention: events of never-confirmed requests go with their expired row; confirmed consent events stay; a newer request keeps its own', async () => {
  const ctx = await setup({ newsletterProvider: createMemoryNewsletterProvider() });
  // A confirmed subscriber.
  await signup(ctx, { email: 'kept@example.com' });
  await confirm(ctx, tokenOf(ctx.mailer.outbox[0]));
  // Two unconfirmed requests for another address; the second replaces the first.
  await signup(ctx, { email: 'gone@example.com' }, { 'cf-connecting-ip': '192.0.2.50' });
  ctx.setNow(T0 + 60);
  await signup(ctx, { email: 'gone@example.com' }, { 'cf-connecting-ip': '192.0.2.51' });
  const gone = createHash('sha256').update('gone@example.com').digest('hex');
  const kept = createHash('sha256').update('kept@example.com').digest('hex');
  assert.equal((await events(ctx)).filter((e) => e.email_sha256 === gone).length, 2);
  assert.equal(await purgeExpiredPending(ctx.db, T0 + 48 * 3600 + 30), 0, 'not yet expired: nothing deleted');
  assert.equal(await purgeExpiredPending(ctx.db, T0 + 48 * 3600 + 61), 1);
  const left = await events(ctx);
  assert.equal(left.filter((e) => e.email_sha256 === gone).length, 0);
  assert.deepEqual(left.filter((e) => e.email_sha256 === kept).map((e) => e.event), ['requested', 'confirmed', 'provider_synced'], 'proof of consent kept');
  // A request made after a row expired keeps its own events when the old row is purged.
  await signup(ctx, { email: 'late@example.com' }, { 'cf-connecting-ip': '192.0.2.52' });
  const late = createHash('sha256').update('late@example.com').digest('hex');
  await ctx.db.prepare("UPDATE newsletter_subscribers SET token_expires_at = ? WHERE email = 'late@example.com'").bind(T0).run();
  await ctx.db.prepare("INSERT INTO newsletter_consent_events (email_sha256, list, event, consent_version, at) VALUES (?, 'daily_en', 'requested', ?, ?)").bind(late, CONSENT_VERSION, T0 + 99_999_999).run();
  await purgeExpiredPending(ctx.db, T0 + 49 * 3600);
  assert.deepEqual((await events(ctx)).filter((e) => e.email_sha256 === late).map((e) => e.at), [T0 + 99_999_999]);
});

test('posting a used link again answers already_confirmed (no email, no state change) until its original expiry', async () => {
  const provider = createMemoryNewsletterProvider();
  const ctx = await setup({ newsletterProvider: provider });
  await signup(ctx);
  const first = tokenOf(ctx.mailer.outbox[0]);
  await signup(ctx);
  const second = tokenOf(ctx.mailer.outbox[1]);
  assert.notEqual(first, second);
  assert.equal((await confirm(ctx, first)).status, 400, 'the replaced link no longer works');
  const [a, b] = await Promise.all([confirm(ctx, second), confirm(ctx, second)]);
  const bodies = [await a.json(), await b.json()].map((x) => x.status).sort();
  assert.deepEqual(bodies, ['already_confirmed', 'confirmed'], 'exactly one confirmation; the other is told the truth');
  assert.equal(provider.calls.filter(([op]) => op === 'create').length, 1);
  const before = JSON.stringify(await row(ctx));
  const again = await confirm(ctx, second);
  assert.equal(again.status, 200);
  assert.deepEqual(await again.json(), { ok: true, status: 'already_confirmed', message: 'This subscription is already confirmed. No further action is needed.' });
  assert.equal(JSON.stringify(await row(ctx)), before);
  assert.equal(ctx.mailer.outbox.length, 3, 'two requests and one guide');
  // After the original 48 hours the hash is forgotten and the link is simply invalid.
  ctx.setNow(T0 + 48 * 3600 + 1);
  assert.equal((await confirm(ctx, second)).status, 400);
  await retryNewsletterSync({ db: ctx.db, provider, now: ctx.now() });
  assert.equal((await row(ctx)).confirmed_token_sha256, null);
});

test('confirm answers right after the D1 confirmation; the provider sync runs in the background', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const provider = createMemoryNewsletterProvider();
  const lookup = provider.lookup.bind(provider);
  provider.lookup = async (email) => { await gate; return lookup(email); };
  const jobs = [];
  const ctx = await setup({ newsletterProvider: provider, waitUntil: (p) => jobs.push(p) });
  await signup(ctx);
  const res = await confirm(ctx, tokenOf(ctx.mailer.outbox[0]));
  assert.equal(res.status, 200, 'answered while the provider is still waiting');
  assert.equal((await res.json()).delivery, 'list_pending');
  assert.equal((await row(ctx)).status, 'confirmed');
  assert.equal((await row(ctx)).provider_status, 'not_synced');
  assert.equal(jobs.length, 2);
  release();
  await Promise.all(jobs);
  assert.equal((await row(ctx)).provider_status, 'synced');
});

test('a confirmed address is never downgraded and the answer does not reveal its state', async () => {
  const ctx = await setup({ newsletterProvider: createMemoryNewsletterProvider() });
  await signup(ctx);
  await confirm(ctx, tokenOf(ctx.mailer.outbox[0]));
  const res = await signup(ctx);
  assert.equal(res.status, 202);
  assert.deepEqual(await res.json(), { ok: true, status: 'check_inbox' });
  const r = await row(ctx);
  assert.equal(r.status, 'confirmed');
  assert.equal(r.token_sha256, null);
  assert.equal(ctx.mailer.outbox.length, 3);
  assert.equal(tokenOf(ctx.mailer.outbox[2]), undefined, 'no new link for a confirmed address');
  assert.match(ctx.mailer.outbox[2].text, /already confirmed/);
});

test('an address that unsubscribed at the provider is only read, also after a new signup, confirmation and retries', async () => {
  const provider = createMemoryNewsletterProvider();
  provider.contacts.set(EMAIL, { id: 'contact_fx_old', unsubscribed: true, segments: new Set(), topics: new Map() });
  const ctx = await setup({ newsletterProvider: provider });
  await signup(ctx);
  assert.equal((await confirm(ctx, tokenOf(ctx.mailer.outbox[0]))).status, 200);
  assert.equal((await row(ctx)).provider_status, 'provider_unsubscribed');
  assert.equal((await row(ctx)).provider_write_attempted_at, null);
  ctx.setNow(T0 + 7200);
  assert.deepEqual(await retryNewsletterSync({ db: ctx.db, provider, now: ctx.now() }), { attempted: 0, synced: 0, busy: 0, purged: 0 });
  assert.deepEqual(ops(provider), ['lookup']);
  assert.equal(provider.contacts.get(EMAIL).unsubscribed, true);
});

test('a failed lookup is sync_failed with a short code; the scheduled retry then runs the full path', async () => {
  const provider = createMemoryNewsletterProvider({ fail: 'http_503' });
  const ctx = await setup({ newsletterProvider: provider });
  await signup(ctx);
  assert.equal((await confirm(ctx, tokenOf(ctx.mailer.outbox[0]))).status, 200);
  let r = await row(ctx);
  assert.equal(r.status, 'confirmed');
  assert.equal(r.provider_status, 'sync_failed');
  assert.equal(r.provider_error, 'http_503');
  assert.equal(r.provider_write_attempted_at, null, 'nothing that could subscribe was attempted');
  assert.equal((await retryNewsletterSync({ db: ctx.db, provider, now: T0 + 60 })).attempted, 0, 'too soon');
  provider.fail = null;
  const sent = ctx.mailer.outbox.length;
  assert.deepEqual(await retryNewsletterSync({ db: ctx.db, provider, now: T0 + 3600 }), { attempted: 1, synced: 1, busy: 0, purged: 0 });
  r = await row(ctx);
  assert.equal(r.provider_status, 'synced');
  assert.equal(r.provider_error, null);
  assert.equal(ctx.mailer.outbox.length, sent, 'the retry never sends email');
  assert.deepEqual((await events(ctx)).map((e) => e.event), ['requested', 'confirmed', 'provider_sync_failed', 'provider_synced']);
});

test('without a provider the confirmation is recorded as not_configured and says so; a later configured retry adds it', async () => {
  const ctx = await setup();
  await signup(ctx);
  const res = await confirm(ctx, tokenOf(ctx.mailer.outbox[0]));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.delivery, 'list_not_connected');
  assert.match(body.message, /not connected yet/);
  assert.equal((await row(ctx)).provider_status, 'not_configured');
  assert.deepEqual(await retryNewsletterSync({ db: ctx.db, provider: { configured: false }, now: T0 + 3600 }), { attempted: 0, synced: 0, busy: 0, purged: 0 });
  const provider = createMemoryNewsletterProvider();
  assert.deepEqual(await retryNewsletterSync({ db: ctx.db, provider, now: T0 + 3600 }), { attempted: 1, synced: 1, busy: 0, purged: 0 });
});

test('the service-wide daily cap defaults to 40 signup emails and is configurable from the environment', async () => {
  assert.equal(DEFAULT_CONFIRMATION_DAILY_CAP, 40);
  assert.equal(configFromEnv({}).newsletterConfirmationDailyCap, undefined);
  assert.equal(configFromEnv({ NEWSLETTER_CONFIRMATION_DAILY_CAP: '25' }).newsletterConfirmationDailyCap, 25);
  for (const bad of ['', 'many', '-3', '1e3']) assert.equal(configFromEnv({ NEWSLETTER_CONFIRMATION_DAILY_CAP: bad }).newsletterConfirmationDailyCap, undefined);
  const ctx = await setup();
  for (let i = 0; i < 40; i++) assert.equal((await signup(ctx, { email: `r${i}@example.com` }, { 'cf-connecting-ip': `192.0.2.${100 + Math.floor(i / 10)}` })).status, 202);
  const over = await signup(ctx, { email: 'r40@example.com' }, { 'cf-connecting-ip': '192.0.2.120' });
  assert.equal(over.status, 429);
  assert.equal(ctx.mailer.outbox.length, 40);
  const small = await setup({ newsletterConfirmationDailyCap: 1 });
  assert.equal((await signup(small)).status, 202);
  assert.equal((await signup(small, { email: 'x@example.com' })).status, 429);
});

test('consent is required, with the current version; the address must be valid', async () => {
  const ctx = await setup();
  for (const [patch, code] of [[{ consent: false }, 'consent_required'], [{ consent: 'true' }, 'consent_required'], [{ consent_version: '2026-01-01.1' }, 'consent_outdated'], [{ consent_version: undefined }, 'consent_outdated'], [{ email: 'not-an-address' }, 'invalid_email']]) {
    const res = await signup(ctx, patch);
    assert.equal(res.status, 400, JSON.stringify(patch));
    assert.equal((await res.json()).error, code);
  }
  assert.equal(ctx.mailer.outbox.length, 0);
  assert.equal(await row(ctx), null);
});

test('the honeypot answers like a success and stores or sends nothing', async () => {
  const ctx = await setup();
  const res = await signup(ctx, { website: 'https://spam.example.com' });
  assert.equal(res.status, 202);
  assert.equal(ctx.mailer.outbox.length, 0);
  assert.equal(await row(ctx), null);
  const f = await ctx.call('POST', '/v1/newsletter/subscribe', { body: form({ website: 'spam' }), headers: { ...SITE, 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(f.status, 303);
  assert.equal(ctx.mailer.outbox.length, 0);
});

test('budgets: per network (429), per address (silent, earlier link still works), global override (429)', async () => {
  const ctx = await setup({ newsletterLimits: { perIp: 3, perAddress: 2, global: 4 } });
  // Per address: the third request is answered the same, sends nothing and keeps the second link valid.
  await signup(ctx);
  await signup(ctx, {}, { 'cf-connecting-ip': '192.0.2.11' });
  const silent = await signup(ctx, {}, { 'cf-connecting-ip': '192.0.2.12' });
  assert.equal(silent.status, 202);
  assert.equal(ctx.mailer.outbox.length, 2);
  // Per network: the fourth request from 192.0.2.10 is refused.
  await signup(ctx, { email: 'a@example.com' });
  await signup(ctx, { email: 'b@example.com' });
  const net = await signup(ctx, { email: 'c@example.com' });
  assert.equal(net.status, 429);
  const netBody = await net.json();
  assert.equal(netBody.error, 'newsletter_rate_limited');
  assert.equal(netBody.detail, undefined, 'not the API key fair-use message');
  assert.ok(Number(net.headers.get('retry-after')) > 0);
  // Global: 4 emails a day for the whole service in this test.
  await signup(ctx, { email: 'd@example.com' }, { 'cf-connecting-ip': '192.0.2.20' });
  const all = await signup(ctx, { email: 'e@example.com' }, { 'cf-connecting-ip': '192.0.2.21' });
  assert.equal(all.status, 429);
  assert.equal(ctx.mailer.outbox.length, 4);
  assert.equal((await confirm(ctx, tokenOf(ctx.mailer.outbox[1]))).status, 200, 'the latest link to the capped address works');
});

test('confirmation attempts are limited per network', async () => {
  const ctx = await setup({ newsletterLimits: { confirmPerIp: 2 } });
  assert.equal((await confirm(ctx, 'nl_x')).status, 400);
  assert.equal((await confirm(ctx, 'nl_x')).status, 400);
  assert.equal((await confirm(ctx, 'nl_x')).status, 429);
});

test('the no-JavaScript form: 303 to the check-your-inbox page, errors as a short static page', async () => {
  const ctx = await setup();
  const post = (body, headers) => ctx.call('POST', '/v1/newsletter/subscribe', { body, headers: { 'content-type': 'application/x-www-form-urlencoded', 'cf-connecting-ip': '192.0.2.30', ...headers } });
  const ok = await post(form({}), { origin: 'https://whyhumanoid.com' });
  assert.equal(ok.status, 303);
  assert.equal(ok.headers.get('location'), '/news/check-your-inbox/');
  assert.equal((await row(ctx)).source, 'news_page_form');
  assert.ok(tokenOf(ctx.mailer.outbox[0]));
  // Same-origin form navigation under Referrer-Policy: no-referrer arrives with Origin: null and Sec-Fetch-Site.
  const viaFetchMetadata = await ctx.app(new Request('https://whyhumanoid.com/v1/newsletter/subscribe', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'null', 'sec-fetch-site': 'same-origin', 'cf-connecting-ip': '192.0.2.31' }, body: form({ email: 'form@example.com' }) }));
  assert.equal(viaFetchMetadata.status, 303);
  const missing = await post(form({ consent: '' }), { origin: 'https://whyhumanoid.com' });
  assert.equal(missing.status, 400);
  assert.match(missing.headers.get('content-type'), /^text\/html/);
  const page = await missing.text();
  assert.match(page, /Please tick the consent box/);
  assert.match(page, /noindex/);
  assert.doesNotMatch(page, /reader@example\.com|<script/);
  const bad = await post(form({ email: '<b>x</b>' }), { origin: 'https://whyhumanoid.com' });
  assert.equal(bad.status, 400);
  assert.doesNotMatch(await bad.text(), /<b>x<\/b>/, 'nothing from the request is reflected');
});

test('origin checks: other origins, a missing origin and cross-site form posts never write or send', async () => {
  const ctx = await setup();
  assert.equal((await signup(ctx, {}, { origin: 'https://evil.example.com' })).status, 403);
  assert.equal((await signup(ctx, {}, { origin: '' })).status, 403);
  assert.equal((await confirm(ctx, 'nl_x', { origin: 'https://evil.example.com' })).status, 403);
  const formPost = (headers, url = 'https://api.test/v1/newsletter/subscribe') => ctx.app(new Request(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers }, body: form({}) }));
  assert.equal((await formPost({ origin: 'https://evil.example.com', 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await formPost({ origin: 'null', 'sec-fetch-site': 'cross-site' }, 'https://whyhumanoid.com/v1/newsletter/subscribe')).status, 403);
  assert.equal((await formPost({ origin: 'null', 'sec-fetch-site': 'same-origin' })).status, 403, 'same-origin only on an allowed origin');
  assert.equal((await signup(ctx, {}, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await signup(ctx, { padding: 'x'.repeat(3000) })).status, 413);
  assert.equal(ctx.mailer.outbox.length, 0);
  assert.equal((await ctx.db.prepare('SELECT COUNT(*) AS n FROM newsletter_subscribers').first()).n, 0);
});

test('a mailer that is off or fails never reports success', async () => {
  const ctx = await setup();
  ctx.mailer.configured = false;
  assert.equal((await signup(ctx)).status, 503);
  ctx.mailer.configured = true;
  ctx.mailer.send = async () => { throw new Error('provider failed'); };
  const res = await signup(ctx, {}, { 'cf-connecting-ip': '192.0.2.40' });
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error, 'newsletter_delivery_failed');
});

// ---- The Resend adapter and the sync rules, against a fake faithful to what Codex observed at Resend (2 Dec 2026) ----
// POST /contacts always answers 201 and is an upsert: `unsubscribed` defaults to false and overwrites an existing
// contact (resetting a global opt-out); segments and topics merge. Topics are kept per contact; GET
// /contacts/{id}/topics lists only the topics the contact has a subscription for (the real topics default to opt_out).
// `drop` makes the next create or topic PATCH apply its write and then lose the answer (it hangs until the client
// times out). Every call waits a little so concurrent writers interleave. Fake ids only.
const KEY = 're_fake_key';
const SEG = 'seg_fake_0001';
const TOPIC = 'topic_fake_0001';
function resendFake({ delayMs = 5, getStatus = null } = {}) {
  const contacts = new Map();
  const log = [];
  const drop = new Set();
  let seq = 0;
  const wait = (ms, signal) => new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(signal.reason); });
  });
  const byId = (id) => [...contacts.values()].find((c) => c.id === id);
  const fake = {
    contacts,
    log,
    drop,
    getStatus,
    writes: () => log.filter((r) => r.method !== 'GET'),
    posts: () => log.filter((r) => r.method === 'POST' && r.path === '/contacts').length,
    topicOf: (email) => contacts.get(email)?.topics.get(TOPIC),
    optOutOfTopic: (email) => contacts.get(email).topics.set(TOPIC, 'opt_out'),
    async fetchImpl(url, init) {
      const u = new URL(url);
      assert.equal(u.origin, 'https://api.resend.com');
      assert.doesNotMatch(u.pathname, /audiences/, 'never the deprecated audiences endpoints');
      assert.equal(init.headers.authorization, `Bearer ${KEY}`);
      const path = decodeURIComponent(u.pathname);
      log.push({ method: init.method, path, search: u.search, rawBody: init.body, body: init.body === undefined ? undefined : JSON.parse(init.body) });
      await wait(delayMs, init.signal);
      const m = /^\/contacts\/([^/]+)(?:\/(segments|topics)(?:\/(.+))?)?$/.exec(path);
      if (init.method === 'GET' && m && !m[2]) {
        if (fake.getStatus) return Response.json({ message: 'synthetic detail that must not be stored' }, { status: fake.getStatus });
        const c = contacts.get(m[1]) ?? byId(m[1]);
        return c ? Response.json({ object: 'contact', id: c.id, email: c.email, unsubscribed: c.unsubscribed }) : Response.json({ name: 'not_found' }, { status: 404 });
      }
      if (init.method === 'POST' && path === '/contacts') {
        const body = JSON.parse(init.body);
        const c = contacts.get(body.email) ?? { id: `ct_fake_${++seq}`, email: body.email, segments: new Set(), topics: new Map() };
        c.unsubscribed = body.unsubscribed ?? false; // the upsert resets a global opt-out
        for (const s of body.segments ?? []) c.segments.add(s.id);
        for (const t of body.topics ?? []) c.topics.set(t.id, t.subscription);
        contacts.set(body.email, c);
        if (drop.delete('create')) await wait(60_000, init.signal);
        return Response.json({ object: 'contact', id: c.id }, { status: 201 });
      }
      const c = m && byId(m[1]);
      if (!c) return Response.json({ name: 'not_found' }, { status: 404 });
      if (init.method === 'POST' && m[2] === 'segments') { c.segments.add(m[3]); return Response.json({ id: c.id }); }
      if (init.method === 'PATCH' && m[2] === 'topics') {
        for (const t of JSON.parse(init.body)) c.topics.set(t.id, t.subscription);
        if (drop.delete('patch')) await wait(60_000, init.signal);
        return Response.json({ id: c.id });
      }
      if (init.method === 'GET' && m[2] === 'topics') return Response.json({ object: 'list', has_more: false, data: [...c.topics].map(([id, subscription]) => ({ id, name: 'Synthetic topic', description: null, subscription })) });
      return new Response('{}', { status: 400 });
    },
  };
  return fake;
}
const resend = (fake, timeoutMs = 2000) => createResendContactsProvider({ apiKey: KEY, segmentId: SEG, topicId: TOPIC, fetchImpl: (u, i) => fake.fetchImpl(u, i), timeoutMs });
const existing = (fake, unsubscribed = false, topics = []) => fake.contacts.set(EMAIL, { id: 'ct_fake_old', email: EMAIL, unsubscribed, segments: new Set(), topics: new Map(topics) });
const confirmedRow = (ctx, email = EMAIL) => ctx.db.prepare(`INSERT INTO newsletter_subscribers
    (email, list, status, consent_version, consent_text_sha256, source, requested_at, confirmed_at, provider_status, updated_at)
    VALUES (?, 'daily_en', 'confirmed', ?, ?, 'news_page', ?, ?, 'not_synced', ?)`).bind(email, CONSENT_VERSION, CONSENT_TEXT_SHA256, T0, T0, T0).run();
const sync = (ctx, provider, now = T0) => syncSubscriber({ db: ctx.db, provider, email: EMAIL, list: NEWSLETTER_LIST, now });
const calls = (fake) => fake.log.map(({ method, path, search, body }) => ({ method, path: path + search, body }));
const waitConfirmed = async (ctx) => { for (;;) { if ((await row(ctx))?.status === 'confirmed') return; await new Promise((r) => setTimeout(r, 1)); } };

test('Resend adapter, new contact: GET then one create with segment and opted-in topic', async () => {
  const fake = resendFake();
  const ctx = await setup();
  await confirmedRow(ctx);
  assert.equal(await sync(ctx, resend(fake)), 'synced');
  assert.deepEqual(calls(fake), [
    { method: 'GET', path: `/contacts/${EMAIL}`, body: undefined },
    { method: 'POST', path: '/contacts', body: { email: EMAIL, unsubscribed: false, segments: [{ id: SEG }], topics: [{ id: TOPIC, subscription: 'opt_in' }] } },
  ]);
  assert.equal((await row(ctx)).provider_contact_id, 'ct_fake_1');
});

test('Resend adapter, existing contact: segment with no body, then the topic PATCH with a root array body', async () => {
  const fake = resendFake();
  existing(fake, false, [['topic_other_list', 'opt_out']]);
  const ctx = await setup();
  await confirmedRow(ctx);
  assert.equal(await sync(ctx, resend(fake)), 'synced');
  assert.deepEqual(calls(fake), [
    { method: 'GET', path: `/contacts/${EMAIL}`, body: undefined },
    { method: 'POST', path: `/contacts/ct_fake_old/segments/${SEG}`, body: undefined },
    { method: 'PATCH', path: '/contacts/ct_fake_old/topics', body: [{ id: TOPIC, subscription: 'opt_in' }] },
  ]);
  assert.equal(fake.log[2].rawBody, JSON.stringify([{ id: TOPIC, subscription: 'opt_in' }]), 'a top-level JSON array');
  assert.equal(fake.contacts.get(EMAIL).topics.get('topic_other_list'), 'opt_out', 'other lists untouched');
  assert.ok(fake.writes().every((r) => !JSON.stringify(r.body ?? {}).includes('unsubscribed')));
});

test('Resend adapter, topic readback: GET /contacts/{id}/topics; opt_in only when listed as opt_in', async () => {
  for (const [topics, expected] of [[[[TOPIC, 'opt_in']], 'opt_in'], [[[TOPIC, 'opt_out']], 'not_opted_in'], [[], 'not_opted_in'], [[['topic_other_list', 'opt_in']], 'not_opted_in']]) {
    const fake = resendFake();
    existing(fake, false, topics);
    assert.deepEqual(await resend(fake).readTopic('ct_fake_old'), { status: expected });
    assert.deepEqual(calls(fake), [{ method: 'GET', path: '/contacts/ct_fake_old/topics?limit=100', body: undefined }]);
  }
});

test('Resend adapter: failures are short codes; without key, segment or topic nothing is called', async () => {
  for (const status of [400, 429, 500, 503]) {
    const fake = resendFake({ getStatus: status });
    assert.deepEqual(await resend(fake).lookup(EMAIL), { status: 'error', error: `http_${status}` });
  }
  const offline = createResendContactsProvider({ apiKey: KEY, segmentId: SEG, topicId: TOPIC, fetchImpl: async () => { throw new TypeError('network'); } });
  assert.deepEqual(await offline.lookup(EMAIL), { status: 'error', error: 'network' });
  assert.deepEqual(await offline.create(EMAIL), { status: 'unknown', error: 'network' });
  assert.deepEqual(await offline.optInTopic('ct'), { status: 'unknown', error: 'network' });
  const rejecting = createResendContactsProvider({ apiKey: KEY, segmentId: SEG, topicId: TOPIC, fetchImpl: async () => Response.json({}, { status: 422 }) });
  assert.deepEqual(await rejecting.create(EMAIL), { status: 'rejected', error: 'http_422' });
  let called = false;
  for (const cfg of [{ apiKey: '', segmentId: SEG, topicId: TOPIC }, { apiKey: KEY, segmentId: '', topicId: TOPIC }, { apiKey: KEY, segmentId: SEG, topicId: undefined }]) {
    const p = createResendContactsProvider({ ...cfg, fetchImpl: async () => { called = true; return new Response('{}'); } });
    assert.equal(p.configured, false);
  }
  assert.equal(called, false);
});

test('a global opt-out gets no POST and no PATCH, from confirmation, concurrent retries and later attempts', async () => {
  const fake = resendFake();
  existing(fake, true, [['topic_other_list', 'opt_out']]);
  const provider = resend(fake);
  const ctx = await setup({ newsletterProvider: provider });
  await signup(ctx);
  await Promise.all([confirm(ctx, tokenOf(ctx.mailer.outbox[0])), (async () => { await waitConfirmed(ctx); return retryNewsletterSync({ db: ctx.db, provider, now: T0 }); })()]);
  assert.equal(await sync(ctx, provider, T0 + 7200), 'provider_unsubscribed');
  assert.deepEqual(fake.writes(), [], 'no write of any kind');
  assert.equal(fake.contacts.get(EMAIL).unsubscribed, true);
  assert.equal((await row(ctx)).provider_status, 'provider_unsubscribed');
});

test('a non-404 lookup error never leads to a write', async () => {
  for (const status of [400, 401, 403, 429, 500, 503]) {
    const fake = resendFake({ getStatus: status });
    const ctx = await setup();
    await confirmedRow(ctx);
    assert.equal(await sync(ctx, resend(fake)), 'sync_failed');
    assert.deepEqual(fake.writes(), [], `GET ${status}: nothing written`);
    const r = await row(ctx);
    assert.equal(r.provider_error, `http_${status}`);
    assert.equal(r.provider_write_attempted_at, null);
  }
});

test('parallel writers for one address make exactly one create; the lease is released; a later writer calls nothing', async () => {
  const fake = resendFake();
  const provider = resend(fake);
  const ctx = await setup({ newsletterProvider: provider });
  await confirmedRow(ctx);
  const [a, retry, b] = await Promise.all([sync(ctx, provider), retryNewsletterSync({ db: ctx.db, provider, now: T0 }), sync(ctx, provider)]);
  assert.equal(fake.posts(), 1);
  assert.equal([a, b].filter((x) => x === 'busy').length + retry.busy, 2, 'the other writers found the address busy');
  assert.equal((await row(ctx)).provider_status, 'synced');
  assert.equal((await ctx.db.prepare('SELECT COUNT(*) AS n FROM newsletter_provider_leases').first()).n, 0, 'lease released');
  const before = fake.log.length;
  assert.equal(await sync(ctx, provider, T0 + 1), 'synced');
  assert.equal(fake.log.length, before);
});

test('lost create answer, then the person opts out of the topic: the retry only reads and the opt-out stays', async () => {
  const fake = resendFake();
  fake.drop.add('create');
  const provider = resend(fake, 300);
  const ctx = await setup();
  await confirmedRow(ctx);
  assert.equal(await sync(ctx, provider), 'create_unconfirmed');
  let r = await row(ctx);
  assert.equal(r.provider_error, 'timeout');
  assert.equal(r.provider_write_attempted_at, T0);
  assert.equal(fake.topicOf(EMAIL), 'opt_in', 'the provider did apply the create');
  fake.optOutOfTopic(EMAIL);
  fake.log.length = 0;
  assert.equal(await sync(ctx, provider, T0 + 3600), 'provider_topic_not_opted_in');
  assert.deepEqual(fake.log.map((x) => `${x.method} ${x.path}${x.search}`), [`GET /contacts/${EMAIL}`, 'GET /contacts/ct_fake_1/topics?limit=100']);
  assert.equal(fake.topicOf(EMAIL), 'opt_out');
  // Final: never retried, never reactivated.
  fake.log.length = 0;
  assert.equal((await retryNewsletterSync({ db: ctx.db, provider, now: T0 + 7200 })).attempted, 0);
  assert.equal(await sync(ctx, provider, T0 + 7200), 'provider_topic_not_opted_in');
  assert.deepEqual(fake.log, []);
  r = await row(ctx);
  assert.equal(r.provider_status, 'provider_topic_not_opted_in');
});

test('lost topic PATCH answer, then the person opts out of the topic: the retry only reads and the opt-out stays', async () => {
  const fake = resendFake();
  existing(fake);
  fake.drop.add('patch');
  const provider = resend(fake, 300);
  const ctx = await setup();
  await confirmedRow(ctx);
  assert.equal(await sync(ctx, provider), 'topic_unconfirmed');
  assert.equal((await row(ctx)).provider_write_attempted_at, T0, 'marked before the PATCH');
  assert.equal(fake.topicOf(EMAIL), 'opt_in', 'the PATCH was applied');
  fake.optOutOfTopic(EMAIL);
  fake.log.length = 0;
  assert.equal(await sync(ctx, provider, T0 + 3600), 'provider_topic_not_opted_in');
  assert.deepEqual(fake.writes(), [], 'no second PATCH');
  assert.equal(fake.topicOf(EMAIL), 'opt_out');
});

test('lost topic PATCH answer, readback opt_in: synced with no further write', async () => {
  const fake = resendFake();
  existing(fake);
  fake.drop.add('patch');
  const provider = resend(fake, 300);
  const ctx = await setup();
  await confirmedRow(ctx);
  assert.equal(await sync(ctx, provider), 'topic_unconfirmed');
  fake.log.length = 0;
  assert.equal(await sync(ctx, provider, T0 + 3600), 'synced');
  assert.deepEqual(fake.log.map((x) => x.method), ['GET', 'GET']);
  assert.deepEqual((await events(ctx)).map((e) => e.event), ['provider_topic_unconfirmed', 'provider_synced']);
});

test('lost create answer, readback opt_in: synced with no second POST', async () => {
  const fake = resendFake();
  fake.drop.add('create');
  const provider = resend(fake, 300);
  const ctx = await setup({ newsletterProvider: provider });
  await signup(ctx);
  await confirm(ctx, tokenOf(ctx.mailer.outbox[0]));
  assert.equal((await row(ctx)).provider_status, 'create_unconfirmed');
  fake.log.length = 0;
  assert.deepEqual(await retryNewsletterSync({ db: ctx.db, provider, now: T0 + 3600 }), { attempted: 1, synced: 1, busy: 0, purged: 0 });
  assert.deepEqual(fake.log.map((x) => `${x.method} ${x.path}${x.search}`), [`GET /contacts/${EMAIL}`, 'GET /contacts/ct_fake_1/topics?limit=100']);
  assert.equal(fake.posts(), 0);
  assert.equal((await row(ctx)).provider_contact_id, 'ct_fake_1');
});

test('a global opt-out after a lost create answer: the retry reads it and writes nothing', async () => {
  const fake = resendFake();
  fake.drop.add('create');
  const provider = resend(fake, 300);
  const ctx = await setup();
  await confirmedRow(ctx);
  await sync(ctx, provider);
  fake.contacts.get(EMAIL).unsubscribed = true;
  fake.log.length = 0;
  assert.equal(await sync(ctx, provider, T0 + 3600), 'provider_unsubscribed');
  assert.deepEqual(fake.log.map((x) => x.method), ['GET']);
  assert.equal(fake.contacts.get(EMAIL).unsubscribed, true);
});

for (const kind of ['create', 'patch']) {
  test(`concurrent confirmation and retries with a lost ${kind} answer, then a topic opt-out: one write in total and the opt-out stays`, async () => {
    const fake = resendFake({ delayMs: 10 });
    if (kind === 'patch') existing(fake);
    fake.drop.add(kind);
    const provider = resend(fake, 400);
    const ctx = await setup({ newsletterProvider: provider });
    await signup(ctx);
    const token = tokenOf(ctx.mailer.outbox[0]);
    const retries = (async () => { await waitConfirmed(ctx); return Promise.all([retryNewsletterSync({ db: ctx.db, provider, now: T0 }), retryNewsletterSync({ db: ctx.db, provider, now: T0 })]); })();
    const [a, b, r] = await Promise.all([confirm(ctx, token), confirm(ctx, token), retries]);
    assert.deepEqual([(await a.json()).status, (await b.json()).status].sort(), ['already_confirmed', 'confirmed']);
    assert.ok(r.reduce((n, x) => n + x.busy, 0) >= 1, 'the retries ran while the confirmation held the lease');
    const consentWrites = () => fake.writes().filter((w) => w.path === '/contacts' || w.path.endsWith('/topics')).length;
    assert.equal(consentWrites(), 1, 'one create or topic write in total');
    assert.equal((await row(ctx)).provider_status, kind === 'create' ? 'create_unconfirmed' : 'topic_unconfirmed');
    fake.optOutOfTopic(EMAIL);
    await Promise.all([retryNewsletterSync({ db: ctx.db, provider, now: T0 + 3600 }), retryNewsletterSync({ db: ctx.db, provider, now: T0 + 3600 }), sync(ctx, provider, T0 + 3600)]);
    assert.equal(consentWrites(), 1, 'still one: retries only read');
    assert.equal(fake.topicOf(EMAIL), 'opt_out');
    assert.equal((await row(ctx)).provider_status, 'provider_topic_not_opted_in');
  });
}

test('a held lease means busy: nothing is called and the row waits for the retry; an expired lease is taken over', async () => {
  const fake = resendFake();
  const provider = resend(fake);
  const ctx = await setup();
  await confirmedRow(ctx);
  await ctx.db.prepare('INSERT INTO newsletter_provider_leases (email_sha256, owner, expires_at) VALUES (?, ?, ?)').bind(HASH, 'lease_other', T0 + LEASE_SECONDS).run();
  assert.equal(await sync(ctx, provider), 'busy');
  assert.equal(fake.log.length, 0);
  assert.equal((await row(ctx)).provider_status, 'not_synced');
  assert.equal(await sync(ctx, provider, T0 + LEASE_SECONDS + 1), 'synced');
  assert.equal(fake.posts(), 1);
});

test('the memory provider never resets a topic by itself: a lost-answer state is reconciled by reading', async () => {
  const provider = createMemoryNewsletterProvider();
  provider.contacts.set(EMAIL, { id: 'contact_fx_old', unsubscribed: false, segments: new Set(), topics: new Map([[provider.topicId, 'opt_out']]) });
  const ctx = await setup();
  await confirmedRow(ctx);
  await ctx.db.prepare("UPDATE newsletter_subscribers SET provider_status = 'topic_unconfirmed', provider_write_attempted_at = ?").bind(T0).run();
  assert.equal(await sync(ctx, provider, T0 + 3600), 'provider_topic_not_opted_in');
  assert.deepEqual(ops(provider), ['lookup', 'readTopic']);
  assert.equal(provider.contacts.get(EMAIL).topics.get(provider.topicId), 'opt_out');
});

test('guide delivery retries with the same idempotency key and does not repeat on a second click', async () => {
  const ctx = await setup({ newsletterProvider: createMemoryNewsletterProvider() });
  await signup(ctx);
  const token = tokenOf(ctx.mailer.outbox[0]);
  const keys = [];
  const send = ctx.mailer.send.bind(ctx.mailer);
  ctx.mailer.send = async (message) => {
    keys.push(message.idempotencyKey);
    if (keys.length === 1) throw new Error('temporary failure');
    return send(message);
  };
  assert.equal((await confirm(ctx, token)).status, 200);
  assert.equal((await confirm(ctx, token)).status, 200);
  assert.equal(keys.length, 2);
  assert.ok(keys[0] && keys[0] === keys[1]);
  assert.equal(ctx.mailer.outbox.length, 2);
  assert.equal((await row(ctx)).provider_status, 'synced');
});
