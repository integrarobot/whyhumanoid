// A connection survives access-token renewal. Revoking a key visible in an older browser view must therefore
// revoke the whole connection, including any token issued while that view was open. Safe before migration 0015.
export async function oauthConnection(db, hash) {
  if (!await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='mcp_oauth_tokens'").first()) return null;
  return (await db.prepare('SELECT meter_id FROM mcp_oauth_tokens WHERE access_hash=?').bind(hash).first())?.meter_id ?? null;
}
export function revokeConnectionStatements(db, connection, now, guard='1', args=[]) {
  const members='SELECT access_hash FROM mcp_oauth_tokens WHERE meter_id=?';
  return [
    db.prepare(`UPDATE credentials SET revoked_at=COALESCE(revoked_at,?) WHERE token_hash IN (${members}) AND ${guard}`).bind(now,connection,...args),
    db.prepare(`UPDATE planner_grants SET revoked_at=COALESCE(revoked_at,?) WHERE credential_id IN (${members}) AND ${guard}`).bind(now,connection,...args),
    db.prepare(`UPDATE mcp_oauth_tokens SET spent_at=COALESCE(spent_at,?) WHERE meter_id=? AND ${guard}`).bind(now,connection,...args),
  ];
}
