// Operator passkeys (security CY-07, 1 Dec 2026). The operator queue (/v1/ops/*) needs, together:
//   1. the browser session cookie (CY-06) of an address listed in OPERATOR_EMAILS (no Bearer, no ADMIN_TOKEN);
//   2. a WebAuthn passkey assertion with user verification, made in that same session less than 12 hours ago;
//   3. for changes (order or request decisions, email resends, passkey management), an assertion under 5 minutes.
// Verification: @simplewebauthn/server, relying party and origin fixed from PREMIUM_URL (whyhumanoid.com in production).
//
// First enrollment (bootstrap): the owner holds a random code; the Worker holds only its SHA-256 as the secret
// OPERATOR_ENROLL_CODE_SHA256. That secret defines the "generation". With the code and an operator session, one passkey
// can be enrolled per generation: the claim is a primary key in the same transaction that adds the passkey, so
// concurrent attempts cannot both succeed. Further passkeys need a fresh assertion of an existing one. Recovery is a new
// secret: a new generation, under which every earlier passkey and assertion stops counting. Without the secret, or with
// a malformed one, the queue is closed (fail-closed): there is no other way in.
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { HttpError } from './http.js';
import { newId, sha256Hex } from './crypto.js';

export const ASSERTION_TTL = 12 * 3600;
export const STEP_UP_TTL = 5 * 60;
export const CHALLENGE_TTL = 5 * 60;

const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
const fail = (status, code) => { throw new HttpError(status, code); };

// Constant-time comparison of two equal-length hex strings.
function sameHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// Relying party from the app address: https://whyhumanoid.com/app/ gives whyhumanoid.com and https://whyhumanoid.com.
export function relyingParty(config) {
  try {
    const u = new URL(config.premiumUrl);
    return { rpID: u.hostname, origin: u.origin, rpName: 'Why Humanoid? operators' };
  } catch {
    return null;
  }
}

// The active generation, or null (queue closed) when the secret is absent or not a SHA-256 hex digest.
export async function currentGeneration(config) {
  const h = String(config.operatorEnrollCodeSha256 ?? '').trim().toLowerCase();
  return /^[0-9a-f]{64}$/.test(h) ? sha256Hex(`operator-generation:${h}`) : null;
}

export function createOperatorMfa({ db, config }) {
  const rp = relyingParty(config);

  async function context(now) {
    const generation = await currentGeneration(config);
    if (!generation || !rp) fail(403, 'operator_mfa_unavailable');
    return generation;
  }
  const activeKeys = (accountId, generation) =>
    db.prepare('SELECT credential_id, public_key, counter, transports FROM operator_passkeys WHERE account_id = ? AND generation = ? AND revoked_at IS NULL ORDER BY created_at')
      .bind(accountId, generation).all().then((r) => r.results ?? []);

  async function newChallenge(purpose, operator, generation, now) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const challenge = b64u(bytes);
    await db.prepare('INSERT INTO webauthn_challenges (challenge_hash, purpose, account_id, session_hash, generation, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(await sha256Hex(challenge), purpose, operator.accountId, operator.sessionHash, generation, now, now + CHALLENGE_TTL).run();
    await db.prepare('DELETE FROM webauthn_challenges WHERE expires_at < ?').bind(now - 3600).run();
    return bytes;
  }
  // The challenge the authenticator signed, consumed once and only for its purpose, account, session and generation.
  async function consumeChallenge(response, purpose, operator, generation, now) {
    let challenge;
    try { challenge = JSON.parse(new TextDecoder().decode(fromB64u(response?.response?.clientDataJSON ?? ''))).challenge; } catch { fail(400, 'invalid_webauthn_response'); }
    if (typeof challenge !== 'string' || !challenge) fail(400, 'invalid_webauthn_response');
    const row = await db.prepare(`UPDATE webauthn_challenges SET used_at = ? WHERE challenge_hash = ? AND purpose = ? AND account_id = ? AND session_hash = ?
        AND generation = ? AND used_at IS NULL AND expires_at > ? RETURNING challenge_hash`)
      .bind(now, await sha256Hex(challenge), purpose, operator.accountId, operator.sessionHash, generation, now).first();
    if (!row) fail(403, 'challenge_invalid');
    return challenge;
  }
  async function latestAssertion(operator, generation) {
    return db.prepare(`SELECT a.verified_at FROM operator_assertions a JOIN operator_passkeys p ON p.credential_id = a.credential_id
        WHERE a.session_hash = ? AND a.account_id = ? AND a.generation = ? AND a.revoked_at IS NULL
          AND p.revoked_at IS NULL AND p.generation = ? ORDER BY a.verified_at DESC LIMIT 1`)
      .bind(operator.sessionHash, operator.accountId, generation, generation).first();
  }

  return {
    // The gate for every /v1/ops route after the cookie identity check. fresh: a change, needs an assertion under 5 min.
    async require(operator, now, { fresh = false } = {}) {
      const generation = await context(now);
      const a = await latestAssertion(operator, generation);
      if (!a || Number(a.verified_at) <= now - ASSERTION_TTL) fail(403, 'operator_mfa_required');
      if (fresh && Number(a.verified_at) <= now - STEP_UP_TTL) fail(403, 'operator_step_up_required');
      return { generation, verifiedAt: Number(a.verified_at) };
    },

    async status(operator, now) {
      const generation = await currentGeneration(config);
      if (!generation || !rp) return { available: false, enrolled: false, bootstrap_available: false, assertion: null };
      const keys = await activeKeys(operator.accountId, generation);
      const claimed = await db.prepare('SELECT 1 FROM operator_bootstrap WHERE generation = ?').bind(generation).first();
      const a = await latestAssertion(operator, generation);
      const live = a && Number(a.verified_at) > now - ASSERTION_TTL ? Number(a.verified_at) : null;
      return { available: true, enrolled: keys.length > 0, passkeys: keys.length, bootstrap_available: !claimed, assertion: live ? { verified_at: live, expires_at: live + ASSERTION_TTL, step_up_until: live + STEP_UP_TTL } : null };
    },

    // First enrollment of a generation: the owner's code (compared as SHA-256, constant time) and an operator session.
    async bootstrapOptions(operator, code, now) {
      const generation = await context(now);
      if (typeof code !== 'string' || code.length < 16 || code.length > 200) fail(403, 'enrollment_code_invalid');
      const expected = String(config.operatorEnrollCodeSha256).trim().toLowerCase();
      if (!sameHex(await sha256Hex(code), expected)) fail(403, 'enrollment_code_invalid');
      if (await db.prepare('SELECT 1 FROM operator_bootstrap WHERE generation = ?').bind(generation).first()) fail(409, 'bootstrap_used');
      const challenge = await newChallenge('bootstrap_register', operator, generation, now);
      return generateRegistrationOptions({ rpName: rp.rpName, rpID: rp.rpID, userName: operator.email, userID: new TextEncoder().encode(operator.accountId), challenge, attestationType: 'none', authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' }, timeout: CHALLENGE_TTL * 1000 });
    },
    async bootstrapVerify(operator, response, now) {
      const generation = await context(now);
      const challenge = await consumeChallenge(response, 'bootstrap_register', operator, generation, now);
      const key = await verifyRegistration(response, challenge);
      // Claim the generation and add the passkey in one transaction: a second claim fails on the primary key and
      // rolls back its passkey with it.
      try {
        await db.batch([
          db.prepare('INSERT INTO operator_bootstrap (generation, consumed_at, account_id, credential_id) VALUES (?, ?, ?, ?)').bind(generation, now, operator.accountId, key.id),
          // A completed recovery permanently retires previous generations. Filtering by the configured generation
          // alone would revive their keys and session assertions if the secret were ever rolled back.
          db.prepare('UPDATE operator_passkeys SET revoked_at = ? WHERE generation <> ? AND revoked_at IS NULL').bind(now, generation),
          db.prepare('UPDATE operator_assertions SET revoked_at = ? WHERE generation <> ? AND revoked_at IS NULL').bind(now, generation),
          db.prepare('UPDATE webauthn_challenges SET used_at = ? WHERE generation <> ? AND used_at IS NULL').bind(now, generation),
          db.prepare('INSERT INTO operator_passkeys (credential_id, account_id, public_key, counter, transports, generation, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(key.id, operator.accountId, key.publicKey, key.counter, key.transports, generation, now),
        ]);
      } catch {
        fail(409, 'bootstrap_used');
      }
      return { enrolled: true };
    },

    // Further passkeys (a backup key): an existing passkey's fresh assertion in this session.
    async registerOptions(operator, now) {
      const { generation } = await this.require(operator, now, { fresh: true });
      const keys = await activeKeys(operator.accountId, generation);
      const challenge = await newChallenge('register', operator, generation, now);
      return generateRegistrationOptions({ rpName: rp.rpName, rpID: rp.rpID, userName: operator.email, userID: new TextEncoder().encode(operator.accountId), challenge, attestationType: 'none', excludeCredentials: keys.map((k) => ({ id: k.credential_id })), authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' }, timeout: CHALLENGE_TTL * 1000 });
    },
    async registerVerify(operator, response, now) {
      const { generation } = await this.require(operator, now, { fresh: true });
      const challenge = await consumeChallenge(response, 'register', operator, generation, now);
      const key = await verifyRegistration(response, challenge);
      // Recheck the authorizing assertion in the insert itself. Recovery or key removal may have revoked it while
      // cryptographic verification was in flight; no late backup may survive that revocation under an old generation.
      const r = await db.prepare(`INSERT OR IGNORE INTO operator_passkeys (credential_id, account_id, public_key, counter, transports, generation, created_at)
          SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (
            SELECT 1 FROM operator_assertions a JOIN operator_passkeys p ON p.credential_id = a.credential_id
            WHERE a.session_hash = ? AND a.account_id = ? AND a.generation = ? AND a.revoked_at IS NULL
              AND p.revoked_at IS NULL AND p.generation = ? AND a.verified_at > ?)`)
        .bind(key.id, operator.accountId, key.publicKey, key.counter, key.transports, generation, now,
          operator.sessionHash, operator.accountId, generation, generation, now - STEP_UP_TTL).run();
      if (!r?.meta?.changes) fail(409, 'passkey_not_registered');
      return { enrolled: true };
    },

    // Step-up: an assertion of one of this operator's passkeys of the current generation.
    async assertOptions(operator, now) {
      const generation = await context(now);
      const keys = await activeKeys(operator.accountId, generation);
      if (!keys.length) fail(403, 'operator_mfa_not_enrolled');
      const challenge = await newChallenge('assert', operator, generation, now);
      return generateAuthenticationOptions({ rpID: rp.rpID, challenge, userVerification: 'required', allowCredentials: keys.map((k) => ({ id: k.credential_id, transports: k.transports ? JSON.parse(k.transports) : undefined })), timeout: CHALLENGE_TTL * 1000 });
    },
    async assertVerify(operator, response, now) {
      const generation = await context(now);
      const challenge = await consumeChallenge(response, 'assert', operator, generation, now);
      const key = await db.prepare('SELECT credential_id, public_key, counter, transports FROM operator_passkeys WHERE credential_id = ? AND account_id = ? AND generation = ? AND revoked_at IS NULL')
        .bind(String(response?.id ?? ''), operator.accountId, generation).first();
      if (!key) fail(403, 'passkey_unknown');
      let v;
      try {
        v = await verifyAuthenticationResponse({ response, expectedChallenge: challenge, expectedOrigin: rp.origin, expectedRPID: rp.rpID, requireUserVerification: true,
          credential: { id: key.credential_id, publicKey: fromB64u(key.public_key), counter: Number(key.counter), transports: key.transports ? JSON.parse(key.transports) : undefined } });
      } catch { fail(403, 'passkey_assertion_invalid'); }
      if (!v?.verified || !v.authenticationInfo?.userVerified) fail(403, 'passkey_assertion_invalid');
      // The counter only moves forward (a cloned authenticator would repeat or go back).
      const moved = await db.prepare('UPDATE operator_passkeys SET counter = ?, last_used_at = ? WHERE credential_id = ? AND revoked_at IS NULL AND (counter = 0 AND ? = 0 OR counter < ?)')
        .bind(v.authenticationInfo.newCounter, now, key.credential_id, v.authenticationInfo.newCounter, v.authenticationInfo.newCounter).run();
      if (!moved?.meta?.changes) fail(403, 'passkey_assertion_invalid');
      // Recheck the key in the insertion itself: recovery/removal may have retired it while signature verification
      // was in flight. A late assertion must not be stored as active after that retirement.
      const asserted = await db.prepare(`INSERT INTO operator_assertions (id, session_hash, account_id, credential_id, generation, verified_at)
          SELECT ?, ?, ?, ?, ?, ? FROM operator_passkeys WHERE credential_id = ? AND account_id = ? AND generation = ? AND revoked_at IS NULL`)
        .bind(newId('opa'), operator.sessionHash, operator.accountId, key.credential_id, generation, now, key.credential_id, operator.accountId, generation).run();
      if (!asserted?.meta?.changes) fail(403, 'passkey_assertion_invalid');
      return { verified: true, expires_at: now + ASSERTION_TTL, step_up_until: now + STEP_UP_TTL };
    },

    async list(operator, now) {
      const { generation } = await this.require(operator, now);
      const rows = (await db.prepare('SELECT credential_id, created_at, last_used_at FROM operator_passkeys WHERE account_id = ? AND generation = ? AND revoked_at IS NULL ORDER BY created_at').bind(operator.accountId, generation).all()).results ?? [];
      return rows.map((r) => ({ id: r.credential_id, created_at: Number(r.created_at), last_used_at: r.last_used_at == null ? null : Number(r.last_used_at) }));
    },

    // Removing a passkey needs a fresh assertion, never leaves the operator without one, and ends every earlier
    // assertion of the operator (the next change needs a new one).
    async remove(operator, credentialId, now) {
      const { generation } = await this.require(operator, now, { fresh: true });
      const r = await db.prepare(`UPDATE operator_passkeys SET revoked_at = ? WHERE credential_id = ? AND account_id = ? AND generation = ? AND revoked_at IS NULL
          AND (SELECT COUNT(*) FROM operator_passkeys WHERE account_id = ? AND generation = ? AND revoked_at IS NULL) > 1`)
        .bind(now, String(credentialId), operator.accountId, generation, operator.accountId, generation).run();
      if (!r?.meta?.changes) fail(409, 'passkey_not_removed');
      await db.prepare('UPDATE operator_assertions SET revoked_at = ? WHERE account_id = ? AND revoked_at IS NULL').bind(now, operator.accountId).run();
      return { removed: true };
    },
  };

  async function verifyRegistration(response, challenge) {
    let v;
    try {
      v = await verifyRegistrationResponse({ response, expectedChallenge: challenge, expectedOrigin: rp.origin, expectedRPID: rp.rpID, requireUserVerification: true });
    } catch { fail(403, 'passkey_registration_invalid'); }
    if (!v?.verified || !v.registrationInfo?.userVerified) fail(403, 'passkey_registration_invalid');
    const c = v.registrationInfo.credential;
    return { id: c.id, publicKey: b64u(c.publicKey), counter: c.counter, transports: c.transports?.length ? JSON.stringify(c.transports) : null };
  }
}
