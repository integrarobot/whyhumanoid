// Operator passkeys (security CY-07, 1 Dec 2026): fail-closed gate, one-time bootstrap per generation, bound one-use
// challenges, user verification, 12-hour assertions and 5-minute step-up, safe passkey management and recovery by
// rotating the enrollment secret. Software authenticators with keys generated per run; no real credential anywhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPERATOR_EMAIL, T0, TEST_ENROLL_CODE, operatorSignIn, setup, signIn } from './helpers.js';
import { createAuthenticator } from './webauthn-authenticator.js';
import { sha256Hex } from '../src/crypto.js';
import { createOperatorMfa } from '../src/operator-mfa.js';

const SELF = 'https://api.test';
const RP_ORIGIN = 'https://whyhumanoid.com';
const OTHER_OP = 'second-operator@example.com';

async function site({ code = TEST_ENROLL_CODE } = {}) {
  const ctx = await setup();
  ctx.config.allowedOrigins.push(SELF);
  ctx.config.operatorEmails.push(OTHER_OP);
  if (code) ctx.config.operatorEnrollCodeSha256 = await sha256Hex(code);
  return ctx;
}
// A cookie session for an address, without any passkey step.
async function cookieSession(ctx, email = OPERATOR_EMAIL) {
  await ctx.call('POST', '/v1/auth/magic-link', { body: { email }, headers: { origin: SELF } });
  const token = /#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
  const res = await ctx.call('POST', '/v1/auth/redeem', { body: { token }, headers: { origin: SELF } });
  const cookie = /__Host-wh_session=([^;]*)/.exec(res.headers.get('set-cookie'))[1];
  return { headers: { cookie: `__Host-wh_session=${cookie}`, origin: SELF } };
}
const post = (ctx, path, h, body) => ctx.call('POST', path, { token: h, body: body ?? {} });
const err = async (r) => [r.status, (await r.clone().json()).error];
const passkeys = async (ctx) => Number((await ctx.db.prepare('SELECT COUNT(*) AS n FROM operator_passkeys WHERE revoked_at IS NULL').first()).n);
async function enroll(ctx, h, auth, code = TEST_ENROLL_CODE) {
  const opts = await (await post(ctx, '/v1/ops/mfa/bootstrap/options', h, { code })).json();
  return post(ctx, '/v1/ops/mfa/bootstrap/verify', h, await auth.register(opts, RP_ORIGIN));
}
async function assertWith(ctx, h, auth, origin = RP_ORIGIN) {
  const opts = await (await post(ctx, '/v1/ops/mfa/assert/options', h)).json();
  return post(ctx, '/v1/ops/mfa/assert/verify', h, await auth.assert(opts, origin));
}

test('fail-closed: no or malformed secret closes the queue; Bearer and the admin token never open it', async () => {
  for (const code of [null, 'not-hex']) {
    const ctx = await site({ code: null });
    if (code) ctx.config.operatorEnrollCodeSha256 = code;
    const h = await cookieSession(ctx);
    assert.deepEqual(await err(await ctx.call('GET', '/v1/ops/orders', { token: h })), [403, 'operator_mfa_unavailable']);
    assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/bootstrap/options', h, { code: TEST_ENROLL_CODE })), [403, 'operator_mfa_unavailable']);
    assert.equal((await (await ctx.call('GET', '/v1/ops/mfa', { token: h })).json()).available, false);
  }
  const ctx = await site();
  ctx.config.adminToken = 'admin-fixture-token';
  const op = await operatorSignIn(ctx);
  assert.equal((await ctx.call('GET', '/v1/ops/orders', { token: op.session })).status, 200);
  assert.equal((await ctx.call('GET', '/v1/ops/orders', { headers: { 'x-admin-token': 'admin-fixture-token' } })).status, 401);
  const bearer = await signIn(ctx, OPERATOR_EMAIL);
  assert.deepEqual(await err(await ctx.call('GET', '/v1/ops/orders', { token: bearer.session })), [403, 'operator_only'], 'the operator session as Bearer is refused');
  const buyer = await cookieSession(ctx, 'buyer@example.com');
  assert.deepEqual(await err(await ctx.call('GET', '/v1/ops/orders', { token: buyer })), [403, 'operator_only']);
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/bootstrap/options', buyer, { code: TEST_ENROLL_CODE })), [403, 'operator_only']);
});

test('bootstrap: only with the code and an operator session, once per generation', async () => {
  const ctx = await site();
  const h = await cookieSession(ctx);
  for (const code of ['wrong-code-0000000000000', '', 'x'.repeat(300)]) assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/bootstrap/options', h, { code })), [403, 'enrollment_code_invalid']);
  const before = await (await ctx.call('GET', '/v1/ops/mfa', { token: h })).json();
  assert.deepEqual([before.available, before.enrolled, before.bootstrap_available], [true, false, true]);
  assert.deepEqual(await err(await ctx.call('GET', '/v1/ops/orders', { token: h })), [403, 'operator_mfa_required'], 'no passkey yet: closed');
  const auth = await createAuthenticator();
  assert.equal((await enroll(ctx, h, auth)).status, 200);
  assert.deepEqual(await err(await ctx.call('GET', '/v1/ops/orders', { token: h })), [403, 'operator_mfa_required'], 'enrollment alone is not an assertion');
  assert.equal((await assertWith(ctx, h, auth)).status, 200);
  assert.equal((await ctx.call('GET', '/v1/ops/orders', { token: h })).status, 200);
  // The grant is spent: the code no longer enrolls anything, for this or another operator.
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/bootstrap/options', h, { code: TEST_ENROLL_CODE })), [409, 'bootstrap_used']);
  const other = await cookieSession(ctx, OTHER_OP);
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/bootstrap/options', other, { code: TEST_ENROLL_CODE })), [409, 'bootstrap_used']);
  assert.equal(await passkeys(ctx), 1);
});

test('concurrent first enrollments cannot both use the bootstrap grant', async () => {
  for (let round = 0; round < 3; round++) {
    const ctx = await site();
    const sessions = await Promise.all([cookieSession(ctx), cookieSession(ctx), cookieSession(ctx, OTHER_OP)]);
    const auths = await Promise.all(sessions.map(() => createAuthenticator()));
    const opts = await Promise.all(sessions.map(async (h) => (await post(ctx, '/v1/ops/mfa/bootstrap/options', h, { code: TEST_ENROLL_CODE })).json()));
    const results = await Promise.all(sessions.map(async (h, i) => post(ctx, '/v1/ops/mfa/bootstrap/verify', h, await auths[i].register(opts[i], RP_ORIGIN))));
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409], `round ${round}`);
    assert.equal(await passkeys(ctx), 1, 'exactly one passkey');
    assert.equal(Number((await ctx.db.prepare('SELECT COUNT(*) AS n FROM operator_bootstrap').first()).n), 1);
  }
});

test('challenges are bound to purpose, account, session and generation, expire in 5 minutes and work once', async () => {
  const ctx = await site();
  const a = await cookieSession(ctx);
  const b = await cookieSession(ctx); // same operator, another session
  const other = await cookieSession(ctx, OTHER_OP);
  const auth = await createAuthenticator();
  const opts = await (await post(ctx, '/v1/ops/mfa/bootstrap/options', a, { code: TEST_ENROLL_CODE })).json();
  const reg = await auth.register(opts, RP_ORIGIN);
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/bootstrap/verify', b, reg)), [403, 'challenge_invalid'], 'another session');
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/bootstrap/verify', other, reg)), [403, 'challenge_invalid'], 'another account');
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/assert/verify', a, reg)), [403, 'challenge_invalid'], 'another purpose');
  // Expired.
  const late = await (await post(ctx, '/v1/ops/mfa/bootstrap/options', a, { code: TEST_ENROLL_CODE })).json();
  ctx.setNow(T0 + 301);
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/bootstrap/verify', a, await auth.register(late, RP_ORIGIN))), [403, 'challenge_invalid']);
  // The original challenge (made at T0) has expired too; a fresh one works once.
  const fresh = await (await post(ctx, '/v1/ops/mfa/bootstrap/options', a, { code: TEST_ENROLL_CODE })).json();
  const r1 = await auth.register(fresh, RP_ORIGIN);
  assert.equal((await post(ctx, '/v1/ops/mfa/bootstrap/verify', a, r1)).status, 200);
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/bootstrap/verify', a, r1)), [403, 'challenge_invalid'], 'replay');
  // Assertion challenges: a response replayed or signed for another session is refused.
  const aopts = await (await post(ctx, '/v1/ops/mfa/assert/options', a)).json();
  const as = await auth.assert(aopts, RP_ORIGIN);
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/assert/verify', b, as)), [403, 'challenge_invalid']);
  assert.equal((await post(ctx, '/v1/ops/mfa/assert/verify', a, as)).status, 200);
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/assert/verify', a, as)), [403, 'challenge_invalid']);
  // An assertion counts only for the session that made it.
  assert.equal((await ctx.call('GET', '/v1/ops/orders', { token: a })).status, 200);
  assert.deepEqual(await err(await ctx.call('GET', '/v1/ops/orders', { token: b })), [403, 'operator_mfa_required']);
});

test('user verification, origin and relying party are enforced', async () => {
  const ctx = await site();
  const h = await cookieSession(ctx);
  assert.deepEqual(await err(await enroll(ctx, h, await createAuthenticator({ uv: false }))), [403, 'passkey_registration_invalid']);
  const wrongOrigin = await (await post(ctx, '/v1/ops/mfa/bootstrap/options', h, { code: TEST_ENROLL_CODE })).json();
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/bootstrap/verify', h, await (await createAuthenticator()).register(wrongOrigin, 'https://evil.example'))), [403, 'passkey_registration_invalid']);
  const wrongRp = await (await post(ctx, '/v1/ops/mfa/bootstrap/options', h, { code: TEST_ENROLL_CODE })).json();
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/bootstrap/verify', h, await (await createAuthenticator()).register({ ...wrongRp, rp: { ...wrongRp.rp, id: 'evil.example' } }, RP_ORIGIN))), [403, 'passkey_registration_invalid']);
  assert.equal(await passkeys(ctx), 0, 'failed registrations add nothing and do not spend the grant');
  const auth = await createAuthenticator();
  assert.equal((await enroll(ctx, h, auth)).status, 200);
  assert.deepEqual(await err(await assertWith(ctx, h, auth, 'https://evil.example')), [403, 'passkey_assertion_invalid']);
  const noUv = await (await post(ctx, '/v1/ops/mfa/assert/options', h)).json();
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/assert/verify', h, await auth.assert(noUv, RP_ORIGIN, { uv: false }))), [403, 'passkey_assertion_invalid'], 'the enrolled key without user verification');
  const stranger = await (await post(ctx, '/v1/ops/mfa/assert/options', h)).json();
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/assert/verify', h, await (await createAuthenticator()).assert(stranger, RP_ORIGIN))), [403, 'passkey_unknown'], 'an unknown key');
  // A counter that does not move forward (a cloned authenticator) is refused.
  assert.equal((await assertWith(ctx, h, auth)).status, 200);
  const back = await (await post(ctx, '/v1/ops/mfa/assert/options', h)).json();
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/assert/verify', h, await auth.assert(back, RP_ORIGIN, { counter: 1 }))), [403, 'passkey_assertion_invalid']);
});

test('12-hour assertions, 5-minute step-up for every change', async () => {
  const ctx = await site();
  const op = await operatorSignIn(ctx);
  const h = op.session;
  ctx.setNow(T0 + 301);
  assert.equal((await ctx.call('GET', '/v1/ops/orders', { token: h })).status, 200, 'reading within 12 h');
  for (const [path, body] of [['/v1/ops/outbox/retry', {}], ['/v1/ops/orders/ord_aaaaaaaa', { status: 'in_progress' }], ['/v1/ops/requests/req_aaaaaaaa/review', { action: 'approve' }], ['/v1/ops/mfa/passkeys/options', {}]]) {
    assert.deepEqual(await err(await post(ctx, path, h, body)), [403, 'operator_step_up_required'], path);
  }
  await h.stepUp();
  assert.equal((await post(ctx, '/v1/ops/outbox/retry', h, {})).status, 200);
  ctx.setNow(T0 + 301 + 12 * 3600 + 1);
  assert.deepEqual(await err(await ctx.call('GET', '/v1/ops/orders', { token: h })), [403, 'operator_mfa_required']);
  // Signing out ends operator access with the session.
  await h.stepUp();
  await ctx.call('POST', '/v1/auth/logout', { token: h });
  assert.equal((await ctx.call('GET', '/v1/ops/orders', { token: h })).status, 401);
});

test('passkey management: a backup needs a fresh assertion; removal never leaves zero and ends earlier assertions', async () => {
  const ctx = await site();
  const op = await operatorSignIn(ctx);
  const h = op.session;
  const backup = await createAuthenticator();
  const opts = await (await post(ctx, '/v1/ops/mfa/passkeys/options', h)).json();
  assert.equal(opts.excludeCredentials.length, 1);
  assert.equal((await post(ctx, '/v1/ops/mfa/passkeys/verify', h, await backup.register(opts, RP_ORIGIN))).status, 200);
  const list = (await (await ctx.call('GET', '/v1/ops/mfa/passkeys', { token: h })).json()).passkeys;
  assert.equal(list.length, 2);
  // Remove the first key: allowed (one remains), and every earlier assertion ends.
  assert.equal((await post(ctx, `/v1/ops/mfa/passkeys/${list[0].id}/remove`, h)).status, 200);
  assert.deepEqual(await err(await ctx.call('GET', '/v1/ops/orders', { token: h })), [403, 'operator_mfa_required']);
  assert.deepEqual(await err(await assertWith(ctx, h, op.authenticator)), [403, 'passkey_unknown'], 'the removed key no longer asserts');
  assert.equal((await assertWith(ctx, h, backup)).status, 200);
  assert.deepEqual(await err(await post(ctx, `/v1/ops/mfa/passkeys/${list[1].id}/remove`, h)), [409, 'passkey_not_removed'], 'never zero keys');
  assert.equal(await passkeys(ctx), 1);
});

test('recovery: a new enrollment secret is a new generation; old passkeys and assertions stop counting', async () => {
  const ctx = await site();
  const op = await operatorSignIn(ctx);
  const h = op.session;
  assert.equal((await ctx.call('GET', '/v1/ops/orders', { token: h })).status, 200);
  const oldPending = await (await post(ctx, '/v1/ops/mfa/assert/options', h)).json();
  const NEW_CODE = 'rotated-enroll-code-test-only-0002';
  ctx.config.operatorEnrollCodeSha256 = await sha256Hex(NEW_CODE);
  assert.deepEqual(await err(await ctx.call('GET', '/v1/ops/orders', { token: h })), [403, 'operator_mfa_required'], 'old assertion ends');
  const status = await (await ctx.call('GET', '/v1/ops/mfa', { token: h })).json();
  assert.deepEqual([status.enrolled, status.bootstrap_available], [false, true]);
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/assert/options', h)), [403, 'operator_mfa_not_enrolled'], 'old passkey no longer listed');
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/bootstrap/options', h, { code: TEST_ENROLL_CODE })), [403, 'enrollment_code_invalid'], 'the old code is dead');
  // Options issued before a rotation cannot complete a registration after it (bound to the generation).
  const NEWER = 'rotated-again-enroll-code-test-0003';
  const pending = await (await post(ctx, '/v1/ops/mfa/bootstrap/options', h, { code: NEW_CODE })).json();
  ctx.config.operatorEnrollCodeSha256 = await sha256Hex(NEWER);
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/bootstrap/verify', h, await (await createAuthenticator()).register(pending, RP_ORIGIN))), [403, 'challenge_invalid']);
  ctx.config.operatorEnrollCodeSha256 = await sha256Hex(NEW_CODE);
  const fresh = await createAuthenticator();
  assert.equal((await enroll(ctx, h, fresh, NEW_CODE)).status, 200);
  assert.equal((await assertWith(ctx, h, fresh)).status, 200);
  assert.equal((await ctx.call('GET', '/v1/ops/orders', { token: h })).status, 200);
  // Switching back to the old secret does not revive the old generation's spent grant.
  ctx.config.operatorEnrollCodeSha256 = await sha256Hex(TEST_ENROLL_CODE);
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/bootstrap/options', h, { code: TEST_ENROLL_CODE })), [409, 'bootstrap_used']);
  assert.deepEqual(await err(await ctx.call('GET', '/v1/ops/orders', { token: h })), [403, 'operator_mfa_required'], 'old session assertion stays revoked after rollback');
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/assert/options', h)), [403, 'operator_mfa_not_enrolled'], 'old key cannot start a fresh assertion after rollback');
  assert.deepEqual(await err(await post(ctx, '/v1/ops/mfa/assert/verify', h, await op.authenticator.assert(oldPending, RP_ORIGIN))), [403, 'challenge_invalid'], 'pending pre-recovery assertion cannot complete after rollback');
  assert.equal(Number((await ctx.db.prepare('SELECT COUNT(*) AS n FROM operator_passkeys WHERE credential_id = ? AND revoked_at IS NOT NULL').bind(op.authenticator.id).first()).n), 1, 'old key has a persistent tombstone');
});

test('completed recovery retires an old assertion even when its verification is in flight', async () => {
  for (let round = 0; round < 3; round++) {
    const ctx = await site(), op = await operatorSignIn(ctx);
    const operator = { accountId: op.accountId, email: OPERATOR_EMAIL, sessionHash: await sha256Hex(op.session.cookie) };
    const previous = createOperatorMfa({ db: ctx.db, config: { ...ctx.config } });
    const pending = await previous.assertOptions(operator, T0);
    const signed = await op.authenticator.assert(pending, RP_ORIGIN);
    const code = `concurrent-recovery-test-code-${round}-0002`;
    const recovered = createOperatorMfa({ db: ctx.db, config: { ...ctx.config, operatorEnrollCodeSha256: await sha256Hex(code) } });
    const fresh = await createAuthenticator();
    const registration = await fresh.register(await recovered.bootstrapOptions(operator, code, T0), RP_ORIGIN);
    const [oldResult, recoveryResult] = await Promise.allSettled([
      previous.assertVerify(operator, signed, T0), recovered.bootstrapVerify(operator, registration, T0),
    ]);
    assert.equal(recoveryResult.status, 'fulfilled');
    assert.equal(recoveryResult.value.enrolled, true);
    if (oldResult.status === 'rejected') assert.equal(oldResult.reason.status, 403);
    // Whichever operation finished first, an old key or a late assertion cannot reopen the queue, even through an
    // instance that still holds the old configuration. Revocation is durable, not a filter on the current secret.
    await assert.rejects(() => previous.require(operator, T0), (e) => e.status === 403);
    await assert.rejects(() => previous.assertOptions(operator, T0), (e) => e.status === 403);
    assert.equal(Number((await ctx.db.prepare(`SELECT COUNT(*) AS n FROM operator_assertions a JOIN operator_passkeys p ON p.credential_id = a.credential_id
      WHERE a.revoked_at IS NULL AND p.revoked_at IS NOT NULL`).first()).n), 0, 'no late active assertion is stored for a retired key');
  }
});

test('completed recovery refuses a backup whose insert is paused after cryptographic verification', { timeout: 5000 }, async () => {
  const ctx = await site(), op = await operatorSignIn(ctx);
  const operator = { accountId: op.accountId, email: OPERATOR_EMAIL, sessionHash: await sha256Hex(op.session.cookie) };
  let signalInsert, releaseInsert;
  const reached = new Promise((resolve) => { signalInsert = resolve; });
  const resume = new Promise((resolve) => { releaseInsert = resolve; });
  const pausedDb = {
    prepare(sql) {
      if (!sql.includes('INSERT OR IGNORE INTO operator_passkeys')) return ctx.db.prepare(sql);
      return { bind(...args) {
        const bound = ctx.db.prepare(sql).bind(...args);
        return { async run() { signalInsert(); await resume; return bound.run(); } };
      } };
    },
    batch: (...args) => ctx.db.batch(...args),
  };
  const previous = createOperatorMfa({ db: pausedDb, config: { ...ctx.config } });
  const backup = await createAuthenticator();
  const response = await backup.register(await previous.registerOptions(operator, T0), RP_ORIGIN);
  const pending = previous.registerVerify(operator, response, T0).then((value) => ({ value }), (error) => ({ error }));
  await reached;
  try {
    const code = 'paused-backup-recovery-test-code-0002';
    const recovered = createOperatorMfa({ db: ctx.db, config: { ...ctx.config, operatorEnrollCodeSha256: await sha256Hex(code) } });
    const fresh = await createAuthenticator();
    await recovered.bootstrapVerify(operator, await fresh.register(await recovered.bootstrapOptions(operator, code, T0), RP_ORIGIN), T0);
  } finally { releaseInsert(); }
  const result = await pending;
  assert.equal(result.error?.status, 409);
  assert.equal(Number((await ctx.db.prepare('SELECT COUNT(*) AS n FROM operator_passkeys WHERE credential_id = ?').bind(backup.id).first()).n), 0);
  await assert.rejects(() => previous.assertOptions(operator, T0), (e) => e.status === 403);
});
