import { HttpError } from './http.js';
import { newId, randomToken, sha256Hex } from './crypto.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const SESSION_PREFIX = 'whs_';
export const API_KEY_PREFIX = 'whk_';
const LOGIN_PREFIX = 'whl_';

export function normaliseEmail(value) {
  const email = String(value ?? '').trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) throw new HttpError(400, 'invalid_email');
  return email;
}

// Creates a one-time login token. The caller emails the link; only the hash is stored.
export async function createLoginToken(db, email, now, { ttlSeconds, maxPerHour }) {
  const recent = await db
    .prepare('SELECT COUNT(*) AS n FROM login_tokens WHERE email = ? AND created_at > ?')
    .bind(email, now - 3600)
    .first();
  if (Number(recent?.n ?? 0) >= maxPerHour) throw new HttpError(429, 'too_many_login_requests');
  const token = randomToken(LOGIN_PREFIX);
  await db
    .prepare('INSERT INTO login_tokens (token_hash, email, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256Hex(token), email, now, now + ttlSeconds)
    .run();
  return token;
}

// Redeems a login token once, creates the account if needed and issues a session.
export async function redeemLoginToken(db, token, now, { sessionTtlSeconds }) {
  if (typeof token !== 'string' || !token.startsWith(LOGIN_PREFIX)) throw new HttpError(400, 'invalid_token');
  const hash = await sha256Hex(token);
  const claimed = await db
    .prepare('UPDATE login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?')
    .bind(now, hash, now)
    .run();
  if (!claimed?.meta?.changes) throw new HttpError(401, 'invalid_or_expired_token');
  const { email } = await db.prepare('SELECT email FROM login_tokens WHERE token_hash = ?').bind(hash).first();
  const account = await findOrCreateAccount(db, email, now);
  const session = await issueCredential(db, account.id, 'session', now, { expiresAt: now + sessionTtlSeconds });
  return { account, session };
}

export async function findOrCreateAccount(db, email, now) {
  const existing = await db.prepare('SELECT id, email FROM accounts WHERE email = ?').bind(email).first();
  if (existing) return existing;
  const id = newId('acct');
  await db
    .prepare('INSERT OR IGNORE INTO accounts (id, email, created_at) VALUES (?, ?, ?)')
    .bind(id, email, now)
    .run();
  return db.prepare('SELECT id, email FROM accounts WHERE email = ?').bind(email).first();
}

export async function issueCredential(db, accountId, kind, now, { expiresAt = null, label = null } = {}) {
  const token = randomToken(kind === 'session' ? SESSION_PREFIX : API_KEY_PREFIX);
  await db
    .prepare(
      'INSERT INTO credentials (token_hash, account_id, kind, label, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(await sha256Hex(token), accountId, kind, label, now, expiresAt)
    .run();
  return { token, kind, expiresAt };
}

// Resolves the bearer credential on every request. Returns null when absent, unknown, revoked or expired.
// Browser sessions (security CY-06, 1 Dec 2026): an HttpOnly, Secure, SameSite=Lax host-only cookie on the site's own
// origin (whyhumanoid.com/v1/* routes to this Worker), so no script can read the token. Agent API keys stay Bearer.
export const SESSION_COOKIE = '__Host-wh_session';
// SIGNED_IN_HINT holds no secret ("1"): it only lets public pages skip asking for paid rows when nobody is signed in.
// It is never a credential; the server reads only the HttpOnly cookie.
export const SIGNED_IN_HINT = '__Host-wh_signed_in';
const age = (s) => Math.max(0, Math.floor(s));
export const sessionCookie = (token, maxAgeSeconds) => [
  `${SESSION_COOKIE}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age(maxAgeSeconds)}`,
  `${SIGNED_IN_HINT}=1; Path=/; Secure; SameSite=Lax; Max-Age=${age(maxAgeSeconds)}`,
];
export const clearSessionCookie = () => [
  `${SESSION_COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`,
  `${SIGNED_IN_HINT}=; Path=/; Secure; SameSite=Lax; Max-Age=0`,
];
export function cookieToken(request) {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === SESSION_COOKIE) return part.slice(i + 1).trim() || null;
  }
  return null;
}

// The credential of a request: a Bearer header first (agents, API keys); else, when cookie is allowed, the browser
// session cookie, which only ever authenticates a session (never an API key). via says which one was used.
export async function authenticate(request, db, now, { cookie = false } = {}) {
  const header = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  const token = match ? match[1] : cookie ? cookieToken(request) : null;
  if (!token) return null;
  const via = match ? 'bearer' : 'cookie';
  const hash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT c.account_id, c.kind, c.expires_at, c.revoked_at, c.created_at, a.email
         FROM credentials c JOIN accounts a ON a.id = c.account_id
        WHERE c.token_hash = ?`,
    )
    .bind(hash)
    .first();
  if (!row || row.revoked_at || (row.expires_at && Number(row.expires_at) <= now)) return null;
  if (via === 'cookie' && row.kind !== 'session') return null;
  await db.prepare('UPDATE credentials SET last_used_at = ? WHERE token_hash = ?').bind(now, hash).run();
  return { accountId: row.account_id, email: row.email, kind: row.kind, tokenHash: hash, via, expiresAt: row.expires_at == null ? null : Number(row.expires_at), createdAt: Number(row.created_at) };
}

export async function revokeCredential(db, tokenHash, now) {
  await db.prepare('UPDATE credentials SET revoked_at = ? WHERE token_hash = ?').bind(now, tokenHash).run();
}
