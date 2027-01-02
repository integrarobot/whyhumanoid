import { HttpError } from '../../http.js';
import { openView, recent, operate, beginTransfer, connectionSql, digest } from './trace.mjs';
import { requireOk, InspectionFault } from './errors.mjs';

export function primary(db) {
  if (typeof db?.withSession !== 'function') throw new InspectionFault('primary_session');
  const session = db.withSession('first-primary');
  if (typeof session?.prepare !== 'function') throw new InspectionFault('primary_session');
  return session;
}
export async function resolve(db, session, id, rights) {
  requireOk(session.kind === 'session' && /^case_[\w-]{6,64}$/.test(id));
  const { results } = await db.prepare(`SELECT g.id,${connectionSql} AS connection_id
 FROM planner_grants g JOIN credentials k ON k.token_hash=g.credential_id AND k.account_id=g.account_id
 JOIN planner_cases c ON c.id=g.case_id AND c.account_id=g.account_id
 LEFT JOIN mcp_oauth_tokens o ON o.access_hash=k.token_hash
 WHERE g.account_id=? AND g.case_id=? AND g.scope='planner:read' AND g.revoked_at IS NULL AND k.kind='api_key'
 AND k.revoked_at IS NULL AND (k.expires_at IS NULL OR k.expires_at>unixepoch())
 AND (o.access_hash IS NULL OR (o.spent_at IS NULL AND o.grant_id=g.id AND o.case_id=g.case_id)) LIMIT 2`)
    .bind(session.accountId, id).all();
  // Several connections still require a separately designed trusted selection flow.
  requireOk(results.length === 1);
  const { config, isInternalEmail, invited } = rights;
  return { ...session, grantId: results[0].id, connectionId: results[0].connection_id,
    internal: isInternalEmail(config, session.email), invited: invited(config, session.email) };
}
export async function handle(db, session, op, body, rights) {
  requireOk(rights.config?.plannerIntakeEnabled === true);
  if (op !== 'view') requireOk(typeof body.view === 'string');
  const auth = await resolve(db, session, body.id, rights);
  if (op === 'view') return openView(db, auth, body.id);
  if (op === 'recent') return recent(db, auth, body);
  if (body.action === 'original') {
    requireOk(typeof body.digest === 'string' && /^[a-f0-9]{64}$/.test(body.digest));
    if (op === 'consent') {
      const { results } = await db.prepare("SELECT id FROM planner_media WHERE account_id=? AND case_id=? AND sha256=? AND mime='image/png' AND bytes BETWEEN 1 AND 1048576 AND status='complete' LIMIT 2")
        .bind(session.accountId, body.id, body.digest).all();
      requireOk(results.length === 1);
      auth.mediaId = results[0].id;
    } else {
      // Reuse the media ID fixed by this authorization, never reselect by digest.
      requireOk(typeof body.ticket === 'string' && body.ticket.length === 36);
      const row = await db.prepare(`SELECT file_id FROM lab_consent WHERE ticket=? AND session_hash=? AND account_id=?
 AND case_id=? AND nonce=? AND connection_id=? AND action='original' AND digest=?`)
        .bind(await digest(body.ticket), session.tokenHash, session.accountId, body.id, body.view, auth.connectionId, body.digest).first();
      requireOk(row);
      auth.mediaId = row.file_id;
    }
  }
  const receipt = await operate(db, auth, op, body);
  if (op !== 'use' || body.action !== 'original') return receipt;
  // Consent is already consumed. Every later failure requires reconciliation,
  // even a legitimate refresh or a denial at the final live-access check.
  try {
    let bytes;
    try {
      ({ bytes } = await rights.readMedia(db, rights.config, session, body.id, auth.mediaId, Math.floor(Date.now() / 1000)));
    } catch (error) {
      if (error instanceof HttpError && ['upload_incomplete', 'invalid_media', 'media_not_found'].includes(error.code)) throw new InspectionFault('media_unavailable');
      throw error;
    }
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), value => value.toString(16).padStart(2, '0')).join('');
    if (hash !== body.digest) throw new InspectionFault('media_integrity');
    const response = new Response(bytes, { headers: { 'Cache-Control': 'private, no-store', 'Content-Type': 'image/png',
      'Content-Disposition': 'attachment; filename="original.png"', 'X-Content-Type-Options': 'nosniff' } });
    await beginTransfer(db, auth, body);
    return response;
  } catch (error) {
    if (error instanceof InspectionFault) throw error;
    throw new InspectionFault('original_transfer');
  }
}
