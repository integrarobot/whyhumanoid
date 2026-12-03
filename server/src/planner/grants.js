// Agent access to a Deployment Planner case (2 Dec 2026): an explicit, revocable planner:read grant of one case to one
// of the owner's API keys. A catalogue API key never inherits private access; a grant gives read access to that case
// only (HTTP and MCP), never writes, payments or contact with providers. Revocation is immediate.

import { HttpError } from '../http.js';
import { newId } from '../crypto.js';
import { oauthConnection,revokeConnectionStatements } from './intake/credentials.js';
import { commit } from './service.js';

export async function listGrants(db, account, row, config = null) {
  const { results: grants } = await db.prepare("SELECT g.id, g.credential_id, g.created_at, g.revoked_at, c.label, c.revoked_at AS key_revoked_at FROM planner_grants g LEFT JOIN credentials c ON c.token_hash = g.credential_id WHERE g.case_id = ? AND g.account_id = ? ORDER BY g.created_at DESC").bind(row.id, account.accountId).all();
  const { results: keys } = await db.prepare("SELECT token_hash, label, created_at FROM credentials WHERE account_id = ? AND kind = 'api_key' AND revoked_at IS NULL ORDER BY created_at DESC").bind(account.accountId).all();
  const scopes = config?.plannerIntakeEnabled ? (await db.prepare('SELECT s.grant_id,s.scope FROM planner_agent_scopes s JOIN planner_grants g ON g.id=s.grant_id WHERE g.case_id=?').bind(row.id).all()).results : [];
  return {
    grants: grants.map((g) => ({ id: g.id, key_id: g.credential_id.slice(0, 12), label: g.label, scope: 'planner:read', scopes: scopes.filter(s=>s.grant_id===g.id).map(s=>s.scope), created_at: g.created_at, revoked_at: g.revoked_at ?? g.key_revoked_at ?? null, active: !g.revoked_at && !g.key_revoked_at })),
    keys: keys.map((k) => ({ id: k.token_hash.slice(0, 12), label: k.label, created_at: k.created_at })),
  };
}

export async function createGrant(db, account, row, body, now, config = null) {
  const extra = ['write','media','request'].filter(k=>body[k] === true);
  if(extra.length && !config?.plannerIntakeEnabled) throw new HttpError(503,'planner_intake_unavailable');
  if(['write','media','request'].some(k=>k in body && typeof body[k]!=='boolean')) throw new HttpError(400,'invalid_scope');
  const keyId = typeof body.key_id === 'string' && /^[0-9a-f]{12}$/.test(body.key_id) ? body.key_id : null;
  if (!keyId) throw new HttpError(400, 'key_id_required');
  const key = await db.prepare("SELECT token_hash, label FROM credentials WHERE account_id = ? AND kind = 'api_key' AND revoked_at IS NULL AND substr(token_hash, 1, 12) = ?").bind(account.accountId, keyId).first();
  if (!key) throw new HttpError(404, 'api_key_not_found');
  const id = newId('pg');
  await commit(db, {
    caseId: row.id, accountId: account.accountId, expected: null, now,
    events: [{ kind: 'agent_access_granted', summary: `Read access granted to API key ${keyId}… (${String(key.label ?? '').slice(0, 60)})` }],
    statements: ({ guard, args }) => [db.prepare(`INSERT OR IGNORE INTO planner_grants (id, case_id, account_id, credential_id, scope, created_at) SELECT ?, ?, ?, ?, 'planner:read', ? WHERE ${guard}`).bind(id, row.id, account.accountId, key.token_hash, now, ...args),
      ...(config?.plannerIntakeEnabled && ['write','media','request'].some(k=>k in body) ? [
        db.prepare(`DELETE FROM planner_agent_scopes WHERE grant_id IN (SELECT id FROM planner_grants WHERE case_id=? AND credential_id=? AND revoked_at IS NULL) AND ${guard}`).bind(row.id,key.token_hash,...args),
        ...extra.map(scope=>db.prepare(`INSERT INTO planner_agent_scopes(grant_id,scope) SELECT id,? FROM planner_grants WHERE case_id=? AND credential_id=? AND revoked_at IS NULL AND ${guard}`).bind(scope,row.id,key.token_hash,...args)),
      ] : []),
    ],
  });
  return listGrants(db, account, row, config);
}

export async function revokeGrant(db, account, row, grantId, now, config = null) {
  const g = await db.prepare('SELECT id, credential_id, revoked_at FROM planner_grants WHERE id = ? AND case_id = ? AND account_id = ?').bind(grantId, row.id, account.accountId).first();
  if (!g) throw new HttpError(404, 'grant_not_found');
  const connection=await oauthConnection(db,g.credential_id);
  if(g.revoked_at&&!connection)throw new HttpError(404,'grant_not_found');
  await commit(db, {
    caseId: row.id, accountId: account.accountId, expected: null, now,
    events: [{ kind: 'agent_access_revoked', summary: `Read access revoked for API key ${g.credential_id.slice(0, 12)}…` }],
    statements: ({ guard, args }) => connection ? revokeConnectionStatements(db,connection,now,guard,args) : [db.prepare(`UPDATE planner_grants SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL AND ${guard}`).bind(now, grantId, ...args)],
  });
  return listGrants(db, account, row, config);
}
