// Schema-only operation for the deployment history tables (1 Dec 2026, Codex request): migration 0007 applied through
// the existing admin-authenticated control path (POST /v1/admin/schema/deployment-history, the same GitHub OIDC or admin
// token check as POST /v1/admin/import), because the D1 REST API is not available to the release identity.
//
// It runs ONLY the reviewed, hardcoded, idempotent statements below: the four CREATE TABLE IF NOT EXISTS statements of
// server/migrations/0007_deployment_history.sql (a test proves they equal the file's statements). Callers send no SQL,
// identifiers or payload. A dry run only reads sqlite_master; a real run creates what is missing and never touches
// existing tables or rows. The receipt names the operation, the migration, each object's status and the time.

export const HISTORY_SCHEMA_OPERATION = 'schema-0007';
export const HISTORY_SCHEMA_MIGRATION = '0007_deployment_history';
export const HISTORY_SCHEMA = Object.freeze([
  Object.freeze({ type: 'table', name: 'deployment_update_publications', sql: 'CREATE TABLE IF NOT EXISTS deployment_update_publications ( update_id TEXT PRIMARY KEY, first_published_at TEXT NOT NULL, import_run TEXT NOT NULL )' }),
  Object.freeze({ type: 'table', name: 'deployment_record_revisions', sql: 'CREATE TABLE IF NOT EXISTS deployment_record_revisions ( record_id TEXT NOT NULL, sha256 TEXT NOT NULL, payload_json TEXT NOT NULL, first_seen_at TEXT NOT NULL, import_run TEXT NOT NULL, PRIMARY KEY (record_id, sha256) )' }),
  Object.freeze({ type: 'table', name: 'deployment_update_record_revisions', sql: 'CREATE TABLE IF NOT EXISTS deployment_update_record_revisions ( update_id TEXT NOT NULL, record_id TEXT NOT NULL, sha256 TEXT NOT NULL, first_seen_at TEXT NOT NULL, import_run TEXT NOT NULL, PRIMARY KEY (update_id, record_id) )' }),
  Object.freeze({ type: 'table', name: 'deployment_update_stale', sql: 'CREATE TABLE IF NOT EXISTS deployment_update_stale ( update_id TEXT PRIMARY KEY, record_id TEXT NOT NULL, detected_at TEXT NOT NULL, import_run TEXT NOT NULL )' }),
]);

// The statements of a migration file, comments removed and whitespace collapsed (for the no-drift test).
export const migrationStatements = (text) => String(text)
  .split('\n').map((l) => l.replace(/--.*$/, '')).join('\n')
  .split(';').map((s) => s.replace(/\s+/g, ' ').replace(/\( /g, '( ').trim()).filter(Boolean);
export const normaliseSql = (sql) => sql.replace(/\s+/g, ' ').replace(/\(\s*/g, '( ').replace(/\s*\)/g, ' )').trim();

// The only accepted request body: { operation: "schema-0007" } with an optional boolean dry_run, nothing else.
export function validSchemaRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  if (body.operation !== HISTORY_SCHEMA_OPERATION) return false;
  if ('dry_run' in body && typeof body.dry_run !== 'boolean') return false;
  return Object.keys(body).every((k) => k === 'operation' || k === 'dry_run');
}

export async function runHistorySchema(db, { dryRun = false, now }) {
  const names = HISTORY_SCHEMA.map((o) => o.name);
  const existing = async () => new Set(((await db.prepare(`SELECT type, name FROM sqlite_master WHERE type IN ('table', 'index') AND name IN (${names.map(() => '?').join(', ')})`).bind(...names).all()).results ?? []).map((r) => `${r.type}|${r.name}`));
  const before = await existing();
  const missing = HISTORY_SCHEMA.filter((o) => !before.has(`${o.type}|${o.name}`));
  if (!dryRun && missing.length) await db.batch(missing.map((o) => db.prepare(o.sql)));
  const after = dryRun ? before : await existing();
  const objects = HISTORY_SCHEMA.map((o) => ({
    type: o.type, name: o.name,
    status: before.has(`${o.type}|${o.name}`) ? 'existed' : dryRun ? 'planned' : after.has(`${o.type}|${o.name}`) ? 'created' : 'failed',
  }));
  return {
    ok: objects.every((o) => o.status !== 'failed'), operation: HISTORY_SCHEMA_OPERATION, dry_run: Boolean(dryRun), migration: HISTORY_SCHEMA_MIGRATION,
    objects, at: new Date(now * 1000).toISOString(),
  };
}
