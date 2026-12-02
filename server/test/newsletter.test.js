// Why Humanoid? Daily signup (2 Dec 2026): double opt-in with a memory mailer and a memory provider. Synthetic
// example.com addresses only; nothing reaches a real address or provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setup, T0 } from './helpers.js';
import { CONSENT_TEXT, CONSENT_TEXT_SHA256, CONSENT_VERSION, NEWSLETTER_LIST } from '../src/newsletter/consent.js';
import { createMemoryNewsletterProvider, createResendContactsProvider } from '../src/newsletter/provider.js';
import { LEASE_SECONDS, retryNewsletterSync, syncSubscriber } from '../src/newsletter/service.js';
import { sha256Hex } from '../src/crypto.js';

const SITE = { origin: 'https://whyhumanoid.com', 'cf-connecting-ip': '192.0.2.10' };
const EMAIL = 'reader@example.com';
const signup = (ctx, body = {}, headers = {}) => ctx.call('POST', '/v1/newsletter/subscribe', {
  body: { email: EMAIL, consent: true, consent_version: CONSENT_VERSION, ...body },
  headers: { ...SITE, ...headers },
});
const confirm = (ctx, token, headers = {}) => ctx.call('POST', '/v1/newsletter/confirm', { body: { token }, headers: { ...SITE, ...headers } });
const tokenOf = (mail) => /\/news\/confirm\/#t=(nl_[A-Za-z0-9_-]{43})\n/.exec(mail.text)?.[1];
const row = (ctx, email = EMAIL) => ctx.db.prepare('SELECT * FROM newsletter_subscribers WHERE email = ? AND list = ?').bind(email, NEWSLETTER_LIST).first();
const events = async (ctx) => (await ctx.db.prepare('SELECT event, consent_version, email_sha256 FROM newsletter_consent_events ORDER BY id').all()).results;
const form = (fields) => new URLSearchParams({ email: EMAIL, consent: 'yes', consent_version: CONSENT_VERSION, website: '', ...fields }).toString();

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
  assert.equal(body.delivery, 'list_connected');
  assert.match(ok.headers.get('cache-control'), /no-store/);
  const confirmed = await row(ctx);
  assert.equal(confirmed.status, 'confirmed');
  assert.equal(confirmed.confirmed_at, T0);
  assert.equal(confirmed.token_sha256, null);
  assert.equal(confirmed.provider_status, 'synced');
  assert.equal(confirmed.provider_contact_id, 'contact_fx_1');
  assert.deepEqual(provider.contacts.get(EMAIL), { id: 'contact_fx_1', unsubscribed: false, segment: true, topic: 'opt_in' });
  const ev = await events(ctx);
  assert.deepEqual(ev.map((e) => e.event), ['requested', 'confirmed', 'provider_synced']);
  assert.ok(ev.every((e) => e.email_sha256 === createHash('sha256').update(EMAIL).digest('hex')));
  assert.equal(ctx.mailer.outbox.length, 1, 'confirmation sends no further email');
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

test('an expired link fails generically and the stale pending row is deleted lazily', async () => {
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
  // Malformed and unknown tokens get the same answer.
  for (const t of ['', 'nl_short', `nl_${'A'.repeat(43)}`, 42]) assert.equal((await confirm(ctx, t)).status, 400);
});

test('a second confirmation of the same link fails; a new request replaces the earlier link', async () => {
  const provider = createMemoryNewsletterProvider();
  const ctx = await setup({ newsletterProvider: provider });
  await signup(ctx);
  const first = tokenOf(ctx.mailer.outbox[0]);
  await signup(ctx);
  const second = tokenOf(ctx.mailer.outbox[1]);
  assert.notEqual(first, second);
  assert.equal((await confirm(ctx, first)).status, 400, 'the replaced link no longer works');
  const [a, b] = await Promise.all([confirm(ctx, second), confirm(ctx, second)]);
  assert.deepEqual([a.status, b.status].sort(), [200, 400], 'exactly one confirmation wins');
  assert.equal(provider.calls.length, 1);
  assert.equal((await confirm(ctx, second)).status, 400);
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
  assert.equal(ctx.mailer.outbox.length, 2);
  assert.equal(tokenOf(ctx.mailer.outbox[1]), undefined, 'no new link for a confirmed address');
  assert.match(ctx.mailer.outbox[1].text, /already confirmed/);
});

test('an address that unsubscribed at the provider is left untouched, also after a new signup and confirmation', async () => {
  const provider = createMemoryNewsletterProvider();
  provider.contacts.set(EMAIL, { id: 'contact_fx_old', unsubscribed: true });
  const ctx = await setup({ newsletterProvider: provider });
  await signup(ctx);
  const res = await confirm(ctx, tokenOf(ctx.mailer.outbox[0]));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.delivery, 'unsubscribed_at_provider');
  assert.deepEqual(provider.contacts.get(EMAIL), { id: 'contact_fx_old', unsubscribed: true }, 'never re-subscribed');
  assert.equal((await row(ctx)).provider_status, 'provider_unsubscribed');
  // Never retried.
  ctx.setNow(T0 + 7200);
  assert.deepEqual(await retryNewsletterSync({ db: ctx.db, provider, now: ctx.now() }), { attempted: 0, synced: 0, busy: 0 });
  assert.deepEqual(provider.contacts.get(EMAIL), { id: 'contact_fx_old', unsubscribed: true });
});

test('a provider failure is recorded as sync_failed with a short code, then the scheduled retry adds the subscriber', async () => {
  const provider = createMemoryNewsletterProvider({ fail: 'http_503' });
  const ctx = await setup({ newsletterProvider: provider });
  await signup(ctx);
  const res = await confirm(ctx, tokenOf(ctx.mailer.outbox[0]));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).delivery, 'retry_pending');
  let r = await row(ctx);
  assert.equal(r.status, 'confirmed');
  assert.equal(r.provider_status, 'sync_failed');
  assert.equal(r.provider_error, 'http_503');
  // Too soon: not retried.
  assert.equal((await retryNewsletterSync({ db: ctx.db, provider, now: T0 + 60 })).attempted, 0);
  provider.fail = null;
  const sent = ctx.mailer.outbox.length;
  assert.deepEqual(await retryNewsletterSync({ db: ctx.db, provider, now: T0 + 3600 }), { attempted: 1, synced: 1, busy: 0 });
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
  assert.deepEqual(await retryNewsletterSync({ db: ctx.db, provider: { configured: false }, now: T0 + 3600 }), { attempted: 0, synced: 0, busy: 0 });
  const provider = createMemoryNewsletterProvider();
  assert.deepEqual(await retryNewsletterSync({ db: ctx.db, provider, now: T0 + 3600 }), { attempted: 1, synced: 1, busy: 0 });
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

test('budgets: per network (429), per address (silent, earlier link still works), global (429)', async () => {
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

// The Resend Contacts adapter against a fake of the contract verified on 2 Dec 2026 (provider.js). Fake ids only.
const KEY = 're_fake_key';
const SEG = 'seg_fake_0001';
const TOPIC = 'topic_fake_0001';
function fakeResend(contacts = new Map(), { status = null } = {}) {
  const requests = [];
  const fetchImpl = async (url, init) => {
    const u = new URL(url);
    assert.equal(u.origin, 'https://api.resend.com');
    assert.doesNotMatch(u.pathname, /audiences/, 'never the deprecated audiences endpoints');
    requests.push({ method: init.method, path: decodeURIComponent(u.pathname), rawBody: init.body, body: init.body === undefined ? undefined : JSON.parse(init.body), auth: init.headers.authorization });
    if (status) return new Response('{"message":"provider detail that must not be stored"}', { status });
    const m = /^\/contacts\/([^/]+)(?:\/(segments|topics)(?:\/(.+))?)?$/.exec(decodeURIComponent(u.pathname));
    if (init.method === 'GET' && m && !m[2]) {
      const c = [...contacts.values()].find((x) => x.email === m[1] || x.id === m[1]);
      return c ? Response.json(c) : Response.json({ statusCode: 404, name: 'not_found' }, { status: 404 });
    }
    if (init.method === 'POST' && u.pathname === '/contacts') {
      const body = JSON.parse(init.body);
      const c = { id: `ct_${contacts.size + 1}`, email: body.email, unsubscribed: body.unsubscribed };
      contacts.set(body.email, c);
      return Response.json({ object: 'contact', id: c.id }, { status: 201 });
    }
    if (m && m[2]) return Response.json({ id: m[1] });
    return new Response('{}', { status: 400 });
  };
  return { requests, fetchImpl };
}
const resend = (fake, extra = {}) => createResendContactsProvider({ apiKey: KEY, segmentId: SEG, topicId: TOPIC, fetchImpl: fake.fetchImpl, ...extra });

test('Resend adapter: a new contact is looked up, then created opted in with its segment and topic', async () => {
  const fake = fakeResend();
  assert.deepEqual(await resend(fake).sync(EMAIL), { status: 'synced', contactId: 'ct_1' });
  assert.deepEqual(fake.requests.map(({ method, path, body }) => ({ method, path, body })), [
    { method: 'GET', path: `/contacts/${EMAIL}`, body: undefined },
    { method: 'POST', path: '/contacts', body: { email: EMAIL, unsubscribed: false, segments: [{ id: SEG }], topics: [{ id: TOPIC, subscription: 'opt_in' }] } },
  ]);
  assert.ok(fake.requests.every((r) => r.auth === `Bearer ${KEY}`));
});

test('Resend adapter: an existing subscribed contact joins the segment and opts in to the topic with a root array body', async () => {
  const fake = fakeResend(new Map([[EMAIL, { id: 'ct_9', email: EMAIL, unsubscribed: false }]]));
  assert.deepEqual(await resend(fake).sync(EMAIL), { status: 'synced', contactId: 'ct_9' });
  assert.deepEqual(fake.requests.map(({ method, path, body }) => ({ method, path, body })), [
    { method: 'GET', path: `/contacts/${EMAIL}`, body: undefined },
    { method: 'POST', path: `/contacts/ct_9/segments/${SEG}`, body: undefined },
    { method: 'PATCH', path: '/contacts/ct_9/topics', body: [{ id: TOPIC, subscription: 'opt_in' }] },
  ]);
  assert.equal(fake.requests[2].rawBody, JSON.stringify([{ id: TOPIC, subscription: 'opt_in' }]), 'the PATCH body is a top-level JSON array');
  assert.ok(Array.isArray(JSON.parse(fake.requests[2].rawBody)));
  assert.ok(fake.requests.every((r) => !JSON.stringify(r.body ?? {}).includes('unsubscribed')), 'an existing contact is never sent unsubscribed');
});

test('Resend adapter: a contact with the global opt-out is only read, never a POST or PATCH', async () => {
  const fake = fakeResend(new Map([[EMAIL, { id: 'ct_7', email: EMAIL, unsubscribed: true }]]));
  assert.deepEqual(await resend(fake).sync(EMAIL), { status: 'provider_unsubscribed', contactId: 'ct_7' });
  assert.deepEqual(fake.requests.map(({ method, path }) => `${method} ${path}`), [`GET /contacts/${EMAIL}`]);
});

test('Resend adapter: failures are short codes; without key, segment or topic nothing is called', async () => {
  for (const status of [429, 500, 503]) {
    assert.deepEqual(await resend(fakeResend(new Map(), { status })).sync(EMAIL), { status: 'sync_failed', error: `http_${status}` });
  }
  const offline = createResendContactsProvider({ apiKey: KEY, segmentId: SEG, topicId: TOPIC, fetchImpl: async () => { throw new TypeError('network'); } });
  assert.deepEqual(await offline.sync(EMAIL), { status: 'sync_failed', error: 'network' });
  const slow = createResendContactsProvider({ apiKey: KEY, segmentId: SEG, topicId: TOPIC, timeoutMs: 10, fetchImpl: (url, init) => new Promise((resolve, reject) => { const t = setTimeout(() => resolve(new Response('{}')), 2000); init.signal.addEventListener('abort', () => { clearTimeout(t); reject(init.signal.reason); }); }) });
  assert.deepEqual(await slow.sync(EMAIL), { status: 'sync_failed', error: 'timeout' });
  let called = false;
  for (const cfg of [{ apiKey: '', segmentId: SEG, topicId: TOPIC }, { apiKey: KEY, segmentId: '', topicId: TOPIC }, { apiKey: KEY, segmentId: SEG, topicId: undefined }]) {
    const p = createResendContactsProvider({ ...cfg, fetchImpl: async () => { called = true; return new Response('{}'); } });
    assert.equal(p.configured, false);
    assert.deepEqual(await p.sync(EMAIL), { status: 'not_configured' });
  }
  assert.equal(called, false);
});

// ---- Regression (Codex's live probe, 2 Dec 2026): POST /contacts is an upsert. ----
// This fake implements Resend's observed semantics with global state: POST /contacts always answers 201, `unsubscribed`
// defaults to false and overwrites an existing contact (resetting a global opt-out), segments and topics merge. Every
// call waits a little so concurrent writers really interleave. Fake ids only.
function upsertResend({ delayMs = 5, getStatus = null, postHangsAfterCreate = false } = {}) {
  const contacts = new Map();
  const log = [];
  let seq = 0;
  const wait = (ms, signal) => new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(signal.reason); });
  });
  const fake = {
    contacts,
    log,
    getStatus,
    postHangsAfterCreate,
    posts: () => log.filter((r) => r.method === 'POST' && r.path === '/contacts').length,
    writesTo: (email) => log.filter((r) => r.method !== 'GET' && (r.path === '/contacts' ? r.body?.email === email : r.path.includes(`/contacts/${contacts.get(email)?.id}/`))),
    async fetchImpl(url, init) {
      const u = new URL(url);
      const path = decodeURIComponent(u.pathname);
      const body = init.body === undefined ? undefined : JSON.parse(init.body);
      log.push({ method: init.method, path, body });
      await wait(delayMs, init.signal);
      const m = /^\/contacts\/([^/]+)(?:\/(segments|topics)(?:\/(.+))?)?$/.exec(path);
      if (init.method === 'GET' && m && !m[2]) {
        if (fake.getStatus) return Response.json({ message: 'synthetic' }, { status: fake.getStatus });
        const c = [...contacts.values()].find((x) => x.email === m[1] || x.id === m[1]);
        return c ? Response.json({ object: 'contact', id: c.id, email: c.email, unsubscribed: c.unsubscribed }) : Response.json({ name: 'not_found' }, { status: 404 });
      }
      if (init.method === 'POST' && path === '/contacts') {
        const existing = contacts.get(body.email);
        const c = existing ?? { id: `ct_fake_${++seq}`, email: body.email, segments: new Set(), topics: new Map() };
        c.unsubscribed = body.unsubscribed ?? false; // the upsert resets a global opt-out
        for (const s of body.segments ?? []) c.segments.add(s.id);
        for (const t of body.topics ?? []) c.topics.set(t.id, t.subscription);
        contacts.set(body.email, c);
        if (fake.postHangsAfterCreate) { fake.postHangsAfterCreate = false; await wait(60_000, init.signal); }
        return Response.json({ object: 'contact', id: c.id }, { status: 201 });
      }
      const c = m && [...contacts.values()].find((x) => x.id === m[1]);
      if (!c) return Response.json({ name: 'not_found' }, { status: 404 });
      if (init.method === 'POST' && m[2] === 'segments') { c.segments.add(m[3]); return Response.json({ id: c.id }); }
      if (init.method === 'PATCH' && m[2] === 'topics') { for (const t of body) c.topics.set(t.id, t.subscription); return Response.json({ id: c.id }); }
      return new Response('{}', { status: 400 });
    },
  };
  return fake;
}
const upsertProvider = (fake, timeoutMs = 200) => createResendContactsProvider({ apiKey: KEY, segmentId: SEG, topicId: TOPIC, fetchImpl: fake.fetchImpl, timeoutMs });
const confirmedRow = (ctx, email = EMAIL, provider_status = 'not_synced') => ctx.db.prepare(`INSERT INTO newsletter_subscribers
    (email, list, status, consent_version, consent_text_sha256, source, requested_at, confirmed_at, provider_status, updated_at)
    VALUES (?, 'daily_en', 'confirmed', ?, ?, 'news_page', ?, ?, ?, ?)`).bind(email, CONSENT_VERSION, CONSENT_TEXT_SHA256, T0, T0, provider_status, T0).run();

test('upsert fake: parallel writers for one address make exactly one POST; the lease is released afterwards', async () => {
  const fake = upsertResend();
  const provider = upsertProvider(fake);
  const ctx = await setup({ newsletterProvider: provider });
  await confirmedRow(ctx);
  const results = await Promise.all([
    syncSubscriber({ db: ctx.db, provider, email: EMAIL, list: NEWSLETTER_LIST, now: T0 }),
    retryNewsletterSync({ db: ctx.db, provider, now: T0 }),
    syncSubscriber({ db: ctx.db, provider, email: EMAIL, list: NEWSLETTER_LIST, now: T0 }),
  ]);
  assert.equal(fake.posts(), 1, 'one create, whatever the interleaving');
  assert.equal(results.filter((r) => r === 'busy').length + (results[1].busy ?? 0), 2, 'the other writers found the address busy');
  assert.equal((await row(ctx)).provider_status, 'synced');
  assert.equal((await ctx.db.prepare('SELECT COUNT(*) AS n FROM newsletter_provider_leases').first()).n, 0, 'lease released');
  // A later writer reads the finished state under the lease and calls nothing.
  const before = fake.log.length;
  assert.equal(await syncSubscriber({ db: ctx.db, provider, email: EMAIL, list: NEWSLETTER_LIST, now: T0 + 1 }), 'synced');
  assert.equal(fake.log.length, before);
});

test('upsert fake: parallel confirmations and retries for one address make one POST, and an opt-out right after the create is never reset', async () => {
  const fake = upsertResend({ delayMs: 20 });
  const provider = createResendContactsProvider({ apiKey: KEY, segmentId: SEG, topicId: TOPIC, fetchImpl: (u, i) => fake.fetchImpl(u, i), timeoutMs: 500 });
  const ctx = await setup({ newsletterProvider: provider });
  await signup(ctx);
  const token = tokenOf(ctx.mailer.outbox[0]);
  // The person opts out at the provider as soon as the contact exists.
  const original = fake.fetchImpl;
  fake.fetchImpl = async (url, init) => {
    const r = await original(url, init);
    if (init.method === 'POST' && new URL(url).pathname === '/contacts') fake.contacts.get(EMAIL).unsubscribed = true;
    return r;
  };
  const confirmed = async () => { for (;;) { if ((await row(ctx))?.status === 'confirmed') return; await new Promise((r) => setTimeout(r, 1)); } };
  const retriesDuringSync = (async () => { await confirmed(); return Promise.all([retryNewsletterSync({ db: ctx.db, provider, now: T0 }), retryNewsletterSync({ db: ctx.db, provider, now: T0 })]); })();
  const [a, b, retries] = await Promise.all([confirm(ctx, token), confirm(ctx, token), retriesDuringSync]);
  assert.deepEqual([a.status, b.status].sort(), [200, 400], 'one confirmation wins');
  assert.ok(retries.reduce((n, x) => n + x.busy, 0) >= 1, 'the retries ran while the confirmation held the lease');
  assert.equal(fake.posts(), 1, 'exactly one create');
  assert.equal(fake.contacts.get(EMAIL).unsubscribed, true, 'the opt-out stays');
  // Later attempts read the opt-out or the finished row and never write.
  const before = fake.log.filter((x) => x.method !== 'GET').length;
  await ctx.db.prepare("UPDATE newsletter_subscribers SET provider_status = 'sync_failed', provider_checked_at = ?").bind(T0).run();
  await retryNewsletterSync({ db: ctx.db, provider, now: T0 + 3600 });
  assert.equal(fake.log.filter((x) => x.method !== 'GET').length, before);
  assert.equal((await row(ctx)).provider_status, 'provider_unsubscribed');
  assert.equal(fake.contacts.get(EMAIL).unsubscribed, true);
});

test('upsert fake: an existing global opt-out gets no POST and no PATCH, also from concurrent and later attempts', async () => {
  const fake = upsertResend();
  fake.contacts.set(EMAIL, { id: 'ct_fake_old', email: EMAIL, unsubscribed: true, segments: new Set(), topics: new Map([['topic_other_list', 'opt_out']]) });
  const provider = upsertProvider(fake);
  const ctx = await setup({ newsletterProvider: provider });
  await signup(ctx);
  const [res] = await Promise.all([confirm(ctx, tokenOf(ctx.mailer.outbox[0])), retryNewsletterSync({ db: ctx.db, provider, now: T0 })]);
  assert.equal((await res.json()).delivery, 'unsubscribed_at_provider');
  assert.equal(await syncSubscriber({ db: ctx.db, provider, email: EMAIL, list: NEWSLETTER_LIST, now: T0 + 7200 }), 'provider_unsubscribed');
  assert.deepEqual(fake.log.filter((r) => r.method !== 'GET'), [], 'no write of any kind');
  const c = fake.contacts.get(EMAIL);
  assert.equal(c.unsubscribed, true);
  assert.deepEqual([...c.topics], [['topic_other_list', 'opt_out']], 'other lists untouched');
});

test('upsert fake: an ambiguous create (POST times out after the contact was created) is reconciled by a GET, never a second POST', async () => {
  const fake = upsertResend({ postHangsAfterCreate: true });
  const provider = upsertProvider(fake, 50);
  const ctx = await setup({ newsletterProvider: provider });
  await signup(ctx);
  const res = await confirm(ctx, tokenOf(ctx.mailer.outbox[0]));
  assert.equal((await res.json()).delivery, 'retry_pending');
  let r = await row(ctx);
  assert.equal(r.provider_status, 'create_unconfirmed');
  assert.equal(r.provider_error, 'timeout');
  assert.equal(fake.posts(), 1);
  assert.equal(fake.contacts.get(EMAIL).unsubscribed, false, 'the provider did create it');
  fake.log.length = 0;
  assert.deepEqual(await retryNewsletterSync({ db: ctx.db, provider, now: T0 + 3600 }), { attempted: 1, synced: 1, busy: 0 });
  assert.deepEqual(fake.log.map((x) => `${x.method} ${x.path}`), [`GET /contacts/${EMAIL}`, `POST /contacts/ct_fake_1/segments/${SEG}`, 'PATCH /contacts/ct_fake_1/topics']);
  r = await row(ctx);
  assert.equal(r.provider_status, 'synced');
  assert.equal(r.provider_contact_id, 'ct_fake_1');
  assert.deepEqual((await events(ctx)).map((e) => e.event), ['requested', 'confirmed', 'provider_create_unconfirmed', 'provider_synced']);
});

test('upsert fake: if the person opts out after an ambiguous create, the reconciling GET leaves the opt-out alone', async () => {
  const fake = upsertResend({ postHangsAfterCreate: true });
  const provider = upsertProvider(fake, 50);
  const ctx = await setup({ newsletterProvider: provider });
  await signup(ctx);
  await confirm(ctx, tokenOf(ctx.mailer.outbox[0]));
  fake.contacts.get(EMAIL).unsubscribed = true;
  fake.log.length = 0;
  await retryNewsletterSync({ db: ctx.db, provider, now: T0 + 3600 });
  assert.deepEqual(fake.log.map((x) => x.method), ['GET']);
  assert.equal(fake.contacts.get(EMAIL).unsubscribed, true);
  assert.equal((await row(ctx)).provider_status, 'provider_unsubscribed');
});

test('upsert fake: a non-404 GET error never leads to a POST', async () => {
  for (const status of [400, 401, 403, 429, 500, 503]) {
    const fake = upsertResend({ getStatus: status });
    const provider = upsertProvider(fake);
    const ctx = await setup({ newsletterProvider: provider });
    await confirmedRow(ctx);
    assert.equal(await syncSubscriber({ db: ctx.db, provider, email: EMAIL, list: NEWSLETTER_LIST, now: T0 }), 'sync_failed');
    assert.deepEqual(fake.log.map((x) => x.method), ['GET'], `GET ${status}: nothing written`);
    assert.equal((await row(ctx)).provider_error, `http_${status}`);
  }
  const offline = createResendContactsProvider({ apiKey: KEY, segmentId: SEG, topicId: TOPIC, fetchImpl: async (url, init) => { if (init.method !== 'GET') throw new Error('no write expected'); throw new TypeError('network'); } });
  assert.deepEqual(await offline.sync(EMAIL), { status: 'sync_failed', error: 'network' });
});

test('a held lease means busy: nothing is called and the row waits for the retry; an expired lease is taken over', async () => {
  const fake = upsertResend();
  const provider = upsertProvider(fake);
  const ctx = await setup({ newsletterProvider: provider });
  await confirmedRow(ctx);
  const key = createHash('sha256').update(EMAIL).digest('hex');
  await ctx.db.prepare('INSERT INTO newsletter_provider_leases (email_sha256, owner, expires_at) VALUES (?, ?, ?)').bind(key, 'lease_other', T0 + LEASE_SECONDS).run();
  assert.equal(await syncSubscriber({ db: ctx.db, provider, email: EMAIL, list: NEWSLETTER_LIST, now: T0 }), 'busy');
  assert.equal(fake.log.length, 0);
  assert.equal((await row(ctx)).provider_status, 'not_synced');
  assert.equal(await syncSubscriber({ db: ctx.db, provider, email: EMAIL, list: NEWSLETTER_LIST, now: T0 + LEASE_SECONDS + 1 }), 'synced');
  assert.equal(fake.posts(), 1);
});
