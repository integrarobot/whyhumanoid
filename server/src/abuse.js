// Anti-abuse budgets for unauthenticated, costly actions (security CY-03, 1 Dec 2026): sending a sign-in email.
// These are separate from the API-key fair-use quota (src/usage.js: 60 a minute, 5,000 a day per key), which is
// unchanged. Counters live in the expiring usage_counters table under their own "login:" namespace and are incremented
// atomically (INSERT ... ON CONFLICT ... RETURNING) BEFORE any token is created or email sent. Keys are SHA-256 of the
// window and the value (IP or address), so the stored keys change every window and hold no value in clear; this is
// not anonymity: anyone who already knows an IP or address and the window can recompute its key.
import { HttpError } from './http.js';
import { sha256Hex } from './crypto.js';

export const LOGIN_LIMITS = Object.freeze({
  perIp: 10, // sign-in requests per network per hour, whatever the addresses
  perIpRecipient: 3, // per network and address per hour
  // Emails to one address from all networks per recipient window (caps mail bombing; silent when reached). The window
  // equals the 15-minute link lifetime and windows are fixed, so every link sent in a window is still valid when that
  // window ends: while an address is capped, the latest link already sent to it still works, and a new one can be
  // requested as soon as the window turns. Nobody can leave an address without a usable link for longer than that.
  perRecipient: 3,
  global: 500, // sign-in emails per hour for the whole service (caps sending cost)
});
export const HOUR = 3600;

async function bump(db, key, now, windowSeconds = HOUR) {
  const slot = Math.floor(now / windowSeconds);
  const expires = (slot + 1) * windowSeconds;
  const row = await db.prepare(`INSERT INTO usage_counters (credential, window, count, expires_at) VALUES (?, ?, 1, ?)
    ON CONFLICT (credential, window) DO UPDATE SET count = count + 1 RETURNING count`)
    .bind(key, `login:${windowSeconds}:${slot}`, expires).first();
  return { count: Number(row.count), retryAfter: expires - now };
}
const hashed = async (now, kind, value, windowSeconds = HOUR) => `login:${kind}:${await sha256Hex(`${windowSeconds}:${Math.floor(now / windowSeconds)}:${kind}:${value}`)}`;
const limited = (retryAfter) => Object.assign(new HttpError(429, 'login_rate_limited'), { retryAfter });

// The network budget, checked before the address is even validated.
export async function loginNetworkBudget(db, ip, now, limits = LOGIN_LIMITS) {
  const r = await bump(db, await hashed(now, 'ip', ip || 'unknown'), now);
  if (r.count > limits.perIp) throw limited(r.retryAfter);
}

// The address budgets, for a valid address. Returns false when the email must silently not be sent: the answer stays
// the same 202, so nobody can learn whether someone else is requesting links for that address; a flood from many
// networks only caps that address's emails for the current recipient window, during which its latest link still works.
// recipientWindow must not exceed the link lifetime (the route passes it), so the guarantee above holds.
export async function loginRecipientBudget(db, ip, email, now, limits = LOGIN_LIMITS, recipientWindow = 900) {
  const pair = await bump(db, await hashed(now, 'ip-recipient', `${ip || 'unknown'}|${email}`), now);
  if (pair.count > limits.perIpRecipient) throw limited(pair.retryAfter);
  const recipient = await bump(db, await hashed(now, 'recipient', email, recipientWindow), now, recipientWindow);
  if (recipient.count > limits.perRecipient) return false;
  const all = await bump(db, 'login:global', now);
  if (all.count > limits.global) throw limited(all.retryAfter);
  await db.prepare('DELETE FROM usage_counters WHERE window LIKE ? AND expires_at < ?').bind('login:%', now).run();
  return true;
}
