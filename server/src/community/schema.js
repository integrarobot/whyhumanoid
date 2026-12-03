// Additive schema-only operation through the existing authenticated import workflow. No caller-supplied SQL.
export const COMMUNITY_SCHEMA_OPERATION = 'schema-0012';
export const COMMUNITY_SCHEMA_SQL = 'CREATE TABLE IF NOT EXISTS community_grants ( account_id TEXT PRIMARY KEY REFERENCES accounts(id), activated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL CHECK (expires_at > activated_at), revoked_at INTEGER )';
export function validCommunitySchemaRequest(body) {
  return Boolean(body && typeof body === 'object' && !Array.isArray(body) && body.operation === COMMUNITY_SCHEMA_OPERATION && (!('dry_run' in body) || typeof body.dry_run === 'boolean') && Object.keys(body).every((k) => ['operation', 'dry_run'].includes(k)));
}
export async function runCommunitySchema(db, { dryRun = false, now }) {
  const existed = Boolean(await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'community_grants'").first());
  if (!existed && !dryRun) await db.prepare(COMMUNITY_SCHEMA_SQL).run();
  return { ok: true, operation: COMMUNITY_SCHEMA_OPERATION, dry_run: Boolean(dryRun), migration: '0012_community_access', objects: [{ type: 'table', name: 'community_grants', status: existed ? 'existed' : dryRun ? 'planned' : 'created' }], at: new Date(now * 1000).toISOString() };
}
