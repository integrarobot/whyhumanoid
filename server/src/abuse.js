// Anti-abuse budgets for unauthenticated, costly actions (security CY-03, 1 Dec 2026): sending a sign-in email.
// These are separate from the API-key fair-use quota (src/usage.js: 60 a minute, 5,000 a day per key), which is
// unchanged. Counters live in the expiring usage_counters table under their own "login:" namespace, are incremented
// atomically (INSERT ... ON CONFLICT ... RETURNING) BEFORE any token is created or email sent, and hold no raw
// address or IP: keys are SHA-256 of the hour and the value, so they cannot link visits across hours.
import { HttpError } from './http.js';
import { sha256Hex } from './crypto.js';

export const LOGIN_LIMITS = Object.freeze({
  perIp: 10, // sign-in requests per network per hour, whatever the addresses
  perIpRecipient: 3, // per network and address per hour
  perRecipient: 10, // emails to one address per hour from all networks (caps mail bombing; silent when reached)
  global: 500, // sign-in emails per hour for the whole service (caps sending cost)
});

async function bump(db, key, now) {
  const hour = Math.floor(now / 3600);
  const expires = (hour + 1) * 3600;
  const row = await db.prepare(`INSERT INTO usage_counters (credential, window, count, expires_at) VALUES (?, ?, 1, ?)
    ON CONFLICT (credential, window) DO UPDATE SET count = count + 1 RETURNING count`)
    .bind(key, `login:${hour}`, expires).first();
  return { count: Number(row.count), retryAfter: expires - now };
}
const hashed = async (now, kind, value) => `login:${kind}:${await sha256Hex(`${Math.floor(now / 3600)}:${kind}:${value}`)}`;
const limited = (retryAfter) => Object.assign(new HttpError(429, 'login_rate_limited'), { retryAfter });

// The network budget, checked before the address is even validated.
export async function loginNetworkBudget(db, ip, now, limits = LOGIN_LIMITS) {
  const r = await bump(db, await hashed(now, 'ip', ip || 'unknown'), now);
  if (r.count > limits.perIp) throw limited(r.retryAfter);
}

// The address budgets, for a valid address. Returns false when the email must silently not be sent: the answer stays
// the same 202, so nobody can learn whether someone else is requesting links for that address, and a flood from
// many networks cannot do more than cap that address's emails for the hour.
export async function loginRecipientBudget(db, ip, email, now, limits = LOGIN_LIMITS) {
  const pair = await bump(db, await hashed(now, 'ip-recipient', `${ip || 'unknown'}|${email}`), now);
  if (pair.count > limits.perIpRecipient) throw limited(pair.retryAfter);
  const recipient = await bump(db, await hashed(now, 'recipient', email), now);
  if (recipient.count > limits.perRecipient) return false;
  const all = await bump(db, 'login:global', now);
  if (all.count > limits.global) throw limited(all.retryAfter);
  await db.prepare('DELETE FROM usage_counters WHERE window LIKE ? AND expires_at < ?').bind('login:%', now).run();
  return true;
}
