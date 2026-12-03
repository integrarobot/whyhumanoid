// A private, exact email allowlist plus a persisted, one-time 12-calendar-month gift. No billing or internal rights.
import { parseInternalAccessEmails } from '../access/internal.js';
import { COMMUNITY_SCHEMA_SQL } from './schema.js';
import { HttpError } from '../http.js';
export const parseCommunityEmails = parseInternalAccessEmails;
export const invited = (config, email) => typeof email === 'string' && (config?.communityAccessEmails ?? []).includes(email.trim().toLowerCase()) && parseCommunityEmails(email).length === 1;
export function giftEnd(now) {
  const d = new Date(now * 1000), month = d.getUTCMonth();
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  if (d.getUTCMonth() !== month) d.setUTCDate(0); // 29 February -> 28 February, same UTC time
  return Math.floor(d.getTime() / 1000);
}
const missingSchema = (e) => /no such table:\s*(?:main\.)?community_grants\b/i.test(String(e?.message));
export async function communityState(db, config, account, now) {
  if (!account || !invited(config, account.email)) return { eligible: false, active: false, status: 'not_invited' };
  let row;
  try { row = await db.prepare('SELECT activated_at, expires_at, revoked_at FROM community_grants WHERE account_id = ?').bind(account.accountId).first(); }
  catch (e) { if (missingSchema(e)) return { eligible: true, active: false, status: 'invited' }; throw e; }
  if (!row) return { eligible: true, active: false, status: 'invited' };
  const active = row.revoked_at == null && Number(row.activated_at) <= now && Number(row.expires_at) > now;
  return { eligible: true, active, status: row.revoked_at != null ? 'revoked' : active ? 'active' : 'expired', activated_at: Number(row.activated_at), expires_at: Number(row.expires_at) };
}
export async function activateCommunity(db, config, account, now) {
  const before = await communityState(db, config, account, now);
  if (!before.eligible) throw new HttpError(403, 'community_not_invited');
  // Only an authenticated invited person can initialize this additive, fixed schema.
  // This avoids requiring broader deployment credentials or changing the workbook import workflow.
  if (before.status === 'invited') await db.prepare(COMMUNITY_SCHEMA_SQL).run();
  // Unique account key, immutable dates: simultaneous or repeated activation never restarts the gift.
  await db.prepare('INSERT OR IGNORE INTO community_grants (account_id, activated_at, expires_at) VALUES (?, ?, ?)').bind(account.accountId, now, giftEnd(now)).run();
  return communityState(db, config, account, now);
}
