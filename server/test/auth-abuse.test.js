// Sign-in abuse controls (security CY-03, 1 Dec 2026): a first-party JSON request from the site's Origin, then atomic
// network, network+address, address and service budgets, all before any token is created or email sent. Synthetic
// addresses and the in-memory test mailer only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOGIN_LIMITS } from '../src/abuse.js';
import { USAGE_LIMITS } from '../src/usage.js';
import { T0, fromSite, setup } from './helpers.js';

const real = { limits: LOGIN_LIMITS };
const ask = (ctx, email, { ip = '198.51.100.7', headers = {}, body } = {}) =>
  ctx.call('POST', '/v1/auth/magic-link', { body: body ?? { email }, headers: { ...fromSite, 'cf-connecting-ip': ip, ...headers } });
const tokens = async (ctx) => Number((await ctx.db.prepare('SELECT COUNT(*) AS n FROM login_tokens').first()).n);

test('the real limits: anti-abuse budgets are separate from the unchanged API-key fair-use quota', () => {
  assert.deepEqual({ ...real.limits }, { perIp: 10, perIpRecipient: 3, perRecipient: 3, global: 500 });
  assert.equal(USAGE_LIMITS.perMinute, 60);
  assert.equal(USAGE_LIMITS.perDay, 5000);
});

test('only the site, only JSON: foreign or missing Origin, text/plain, forms and multipart are refused before anything is stored or sent', async () => {
  const ctx = await setup({ loginLimits: real.limits });
  const cases = [
    [{ origin: 'https://evil.example' }, 403, 'origin_not_allowed'],
    [{ origin: 'null' }, 403, 'origin_not_allowed'],
    [{ 'content-type': 'text/plain' }, 415, 'json_required'],
    [{ 'content-type': 'application/x-www-form-urlencoded' }, 415, 'json_required'],
    [{ 'content-type': 'multipart/form-data; boundary=x' }, 415, 'json_required'],
  ];
  for (const [headers, status, code] of cases) {
    const r = await ask(ctx, 'a@example.com', { headers });
    assert.equal(r.status, status, JSON.stringify(headers));
    assert.equal((await r.json()).error, code);
  }
  const noOrigin = await ctx.call('POST', '/v1/auth/magic-link', { body: { email: 'a@example.com' }, headers: { 'cf-connecting-ip': '198.51.100.7' } });
  assert.equal(noOrigin.status, 403);
  assert.equal((await ask(ctx, null, { body: '{"email":' })).status, 400);
  assert.equal(ctx.mailer.outbox.length, 0);
  assert.equal(await tokens(ctx), 0);
  // The legitimate first-party request still works, with the same answer as before.
  const ok = await ask(ctx, 'buyer@example.com');
  assert.equal(ok.status, 202);
  assert.deepEqual(await ok.json(), { sent: true });
  assert.equal(ctx.mailer.outbox.length, 1);
  // Redeem is first-party JSON too.
  const token = /#login=(\S+)/.exec(ctx.mailer.outbox[0].text)[1];
  assert.equal((await ctx.call('POST', '/v1/auth/redeem', { body: { token }, headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await ctx.call('POST', '/v1/auth/redeem', { body: JSON.stringify({ token }), headers: { ...fromSite, 'content-type': 'text/plain' } })).status, 415);
  assert.equal((await ctx.call('POST', '/v1/auth/redeem', { body: { token }, headers: fromSite })).status, 200, 'the link still works after refused attempts');
});

test('one network: twelve distinct addresses stop at ten, with a sign-in message (not the API-key one), before any token or email', async () => {
  const ctx = await setup({ loginLimits: real.limits });
  const statuses = [];
  for (let i = 0; i < 12; i++) statuses.push((await ask(ctx, `user${i}@example.com`)).status);
  assert.deepEqual(statuses, [...Array(10).fill(202), 429, 429]);
  assert.equal(ctx.mailer.outbox.length, 10);
  assert.equal(await tokens(ctx), 10);
  const r = await ask(ctx, 'another@example.com');
  const body = await r.json();
  assert.equal(body.error, 'login_rate_limited');
  assert.match(body.detail, /sign-in requests from this network/);
  assert.doesNotMatch(body.detail, /API key|60 requests/);
  assert.ok(Number(r.headers.get('retry-after')) > 0 && Number(r.headers.get('retry-after')) <= 3600);
  // Invalid addresses spend the network budget too (no free probing).
  assert.equal((await ask(ctx, 'not-an-email', { ip: '198.51.100.8' })).status, 400);
  // Another network is unaffected; the next hour starts afresh.
  assert.equal((await ask(ctx, 'other@example.com', { ip: '203.0.113.9' })).status, 202);
  ctx.setNow(T0 + 3600);
  assert.equal((await ask(ctx, 'later@example.com')).status, 202);
});

test('one network and address: a fourth request in the hour is refused', async () => {
  const ctx = await setup({ loginLimits: real.limits });
  const s = [];
  for (let i = 0; i < 4; i++) s.push((await ask(ctx, 'same@example.com')).status);
  assert.deepEqual(s, [202, 202, 202, 429]);
  assert.equal(ctx.mailer.outbox.length, 3);
});

test('one address from many networks: capped silently (same answer) per 15-minute window', async () => {
  const ctx = await setup({ loginLimits: real.limits });
  const answers = [];
  for (let i = 0; i < 14; i++) {
    const r = await ask(ctx, 'victim@example.com', { ip: `192.0.2.${i + 1}` });
    answers.push([r.status, JSON.stringify(await r.json())]);
  }
  assert.ok(answers.every(([st, b]) => st === 202 && b === '{"sent":true}'), 'the same answer whether sent or not: nothing to learn about other requests');
  assert.equal(ctx.mailer.outbox.filter((m) => m.to === 'victim@example.com').length, 3, 'at most three emails a window to one address');
  assert.equal(await tokens(ctx), 3, 'no token is created when the email is not sent');
});

// Codex review (1 Dec 2026): a flood must never leave the owner without a usable link. Recipient windows are fixed and
// as long as the link lifetime, so the latest link sent in a window is still valid when the window ends.
test('no dead period: under a flood at every window start, the owner always has a valid link or can get one, for two hours', async () => {
  const ctx = await setup({ loginLimits: real.limits });
  const W = 900;
  const start = Math.ceil(T0 / W) * W; // a window boundary
  let attackerIp = 1;
  const flood = async () => { for (let i = 0; i < 6; i++) await ask(ctx, 'owner@example.com', { ip: `192.0.2.${(attackerIp++ % 250) + 1}` }); };
  const links = () => ctx.mailer.outbox.filter((m) => m.to === 'owner@example.com').map((m) => /#login=(\S+)/.exec(m.text)[1]);
  let checked = 0;
  for (let t = start; t < start + 2 * 3600; t += 60) {
    ctx.setNow(t);
    if ((t - start) % W === 0) await flood(); // the attacker spends the window's budget as soon as it opens
    // The owner, from their own network, asks for a link; whatever the answer, the newest link in the inbox must work.
    const before = links().length;
    const ownIp = `203.0.113.${((t - start) / 60) % 250 + 1}`;
    assert.equal((await ask(ctx, 'owner@example.com', { ip: ownIp })).status, 202);
    const newest = links().at(-1);
    assert.ok(newest, 'a link exists');
    const probe = await ctx.db.prepare('SELECT expires_at, used_at FROM login_tokens WHERE created_at <= ? ORDER BY created_at DESC LIMIT 1').bind(t).first();
    assert.ok(probe.expires_at > t && probe.used_at === null, `at +${t - start}s the newest link is still valid (${links().length - before} sent now)`);
    checked++;
  }
  assert.equal(checked, 120);
  // At the very end of a capped window the latest link redeems; one second later a new link is sent.
  const W2 = start + 2 * 3600;
  ctx.setNow(W2);
  await flood();
  ctx.setNow(W2 + W - 1);
  const latest = links().at(-1);
  assert.equal((await ctx.call('POST', '/v1/auth/redeem', { body: { token: latest }, headers: fromSite })).status, 200, 'the last link of a capped window works at its end');
  assert.equal((await ctx.call('POST', '/v1/auth/redeem', { body: { token: latest }, headers: fromSite })).status, 401, 'still once only');
  ctx.setNow(W2 + W);
  const n = links().length;
  await ask(ctx, 'owner@example.com', { ip: '198.51.100.99' });
  assert.equal(links().length, n + 1, 'a new link as soon as the window turns');
  // Links keep their fixed 15-minute lifetime.
  const row = await ctx.db.prepare('SELECT created_at, expires_at FROM login_tokens ORDER BY created_at DESC LIMIT 1').first();
  assert.equal(row.expires_at - row.created_at, 900);
});

test('the service budget caps all sign-in emails in the hour', async () => {
  const ctx = await setup({ loginLimits: { ...real.limits, global: 3 } });
  const s = [];
  for (let i = 0; i < 5; i++) s.push((await ask(ctx, `g${i}@example.com`, { ip: `203.0.113.${i + 1}` })).status);
  assert.deepEqual(s, [202, 202, 202, 429, 429]);
  assert.equal(ctx.mailer.outbox.length, 3);
});

test('counters hold no raw address or IP, and are atomic per key', async () => {
  const ctx = await setup({ loginLimits: real.limits });
  await Promise.all(Array.from({ length: 6 }, (_, i) => ask(ctx, `p${i}@example.com`, { ip: '198.51.100.50' })));
  const rows = (await ctx.db.prepare("SELECT credential, window, count FROM usage_counters WHERE window LIKE 'login:%'").all()).results;
  const text = JSON.stringify(rows);
  assert.ok(!/example\.com|198\.51\.100/.test(text));
  const ipRow = rows.find((r) => r.credential.startsWith('login:ip:'));
  assert.equal(Number(ipRow.count), 6, 'concurrent requests all counted');
});
