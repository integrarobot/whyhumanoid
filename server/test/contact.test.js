import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';
import { createResendMailer } from '../src/mailer.js';
import { SUPPORT_EMAIL } from '../src/support.js';

const valid = { name: 'Test visitor', email: 'visitor@example.com', subject: 'Catalogue question', message: 'A synthetic contact form test message.' };
const headers = { origin: 'https://whyhumanoid.com', 'cf-connecting-ip': '192.0.2.1' };
const send = (ctx, body = valid, extra = {}) => ctx.call('POST', '/v1/contact', { body, headers: { ...headers, ...extra } });

test('public contact sends only to Javier and sets the visitor as reply-to, without creating an account', async () => {
  const ctx = await setup();
  const res = await send(ctx, { ...valid, to: 'attacker@example.com' });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('access-control-allow-origin'), headers.origin);
  assert.equal(ctx.mailer.outbox.length, 1);
  const mail = ctx.mailer.outbox[0];
  assert.equal(mail.to, SUPPORT_EMAIL);
  assert.equal(mail.replyTo, valid.email);
  assert.match(mail.subject, /Catalogue question/);
  assert.ok(mail.text.includes(valid.message));
  assert.equal((await ctx.db.prepare('SELECT COUNT(*) AS n FROM accounts').first()).n, 0);
  const counters = (await ctx.db.prepare('SELECT * FROM usage_counters').all()).results;
  assert.ok(counters.every((r) => !JSON.stringify(r).includes('192.0.2.1') && !JSON.stringify(r).includes(valid.email)));
});

test('invalid input, header injection and oversized bodies never send', async () => {
  const ctx = await setup();
  for (const patch of [{ name: '' }, { name: 'x'.repeat(101) }, { subject: 'x\nBcc: other@example.com' }, { email: 'wrong' }, { message: 'short' }, { message: 'x'.repeat(5001) }]) {
    assert.equal((await send(ctx, { ...valid, ...patch })).status, 400);
  }
  assert.equal((await send(ctx, { ...valid, message: 'x'.repeat(25000) })).status, 413);
  assert.equal(ctx.mailer.outbox.length, 0);
});

test('other origins, no origin and non-JSON submissions never send', async () => {
  const ctx = await setup();
  assert.equal((await send(ctx, valid, { origin: 'https://example.com' })).status, 403);
  assert.equal((await send(ctx, valid, { origin: '' })).status, 403);
  assert.equal((await send(ctx, valid, { 'content-type': 'text/plain' })).status, 415);
  assert.equal(ctx.mailer.outbox.length, 0);
});

test('honeypot submissions never send', async () => {
  const ctx = await setup();
  assert.equal((await send(ctx, { ...valid, website: 'spam' })).status, 200);
  assert.equal(ctx.mailer.outbox.length, 0);
});

test('disabled mailer and failed provider do not report success', async () => {
  const ctx = await setup();
  ctx.mailer.configured = false;
  assert.equal((await send(ctx)).status, 503);
  ctx.mailer.configured = true;
  ctx.mailer.send = async () => { throw new Error('provider failed'); };
  assert.equal((await send(ctx)).status, 502);
});

test('contact is limited independently of API keys and recovers in the next hour', async () => {
  const ctx = await setup();
  for (let i = 0; i < 5; i++) assert.equal((await send(ctx)).status, 200);
  const denied = await send(ctx);
  assert.equal(denied.status, 429);
  assert.ok(Number(denied.headers.get('retry-after')) > 0);
  assert.equal((await denied.json()).error, 'contact_rate_limited');
  assert.equal(ctx.mailer.outbox.length, 5);
  ctx.setNow(ctx.now() + 3600);
  assert.equal((await send(ctx)).status, 200);
});

test('Resend receives reply_to only when supplied, with the verified sender preserved', async () => {
  const requests = [];
  const mailer = createResendMailer({ apiKey: 'fixture', from: 'sender@example.com', fetchImpl: async (url, init) => { requests.push(JSON.parse(init.body)); return new Response('{}'); } });
  await mailer.send({ to: SUPPORT_EMAIL, replyTo: valid.email, subject: 'Test', text: 'Message' });
  await mailer.send({ to: SUPPORT_EMAIL, subject: 'Login', text: 'Link' });
  assert.equal(requests[0].from, 'sender@example.com');
  assert.equal(requests[0].reply_to, valid.email);
  assert.equal('reply_to' in requests[1], false);
});
