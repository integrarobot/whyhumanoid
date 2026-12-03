// Schema-only operation for the planning assistant (3 Dec 2026): migration 0011 applied through the existing import
// control path (POST /v1/admin/schema/planner-assistant, the same GitHub OIDC or admin token check as the import),
// following the pattern of schema-0010 (server/src/planner/schema.js).
//
// It runs ONLY the reviewed, hardcoded statements below, which a test proves equal to the statements of
// server/migrations/0011_planner_assistant.sql. Callers send no SQL, identifiers or payload. Tables and the index are
// created only when missing (CREATE ... IF NOT EXISTS). A dry run only reads sqlite_master. Nothing existing changes.

export const ASSISTANT_SCHEMA_OPERATION = 'schema-0011';
export const ASSISTANT_SCHEMA_MIGRATION = '0011_planner_assistant';

const O = (type, name, sql) => Object.freeze({ type, name, sql });
export const ASSISTANT_SCHEMA = Object.freeze([
  O('table', 'planner_assistant_usage', 'CREATE TABLE IF NOT EXISTS planner_assistant_usage ( scope TEXT NOT NULL, day INTEGER NOT NULL, requests INTEGER NOT NULL DEFAULT 0, tokens INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY ( scope, day ) )'),
  O('table', 'planner_assistant_calls', "CREATE TABLE IF NOT EXISTS planner_assistant_calls ( id TEXT PRIMARY KEY, account_id TEXT NOT NULL, case_id TEXT NOT NULL, day INTEGER NOT NULL, reserved_tokens INTEGER NOT NULL, charged_tokens INTEGER, status TEXT NOT NULL CHECK ( status IN ('reserved', 'settled', 'released') ), outcome TEXT, settle_token TEXT, created_at INTEGER NOT NULL, settled_at INTEGER )"),
  O('index', 'planner_assistant_calls_account', 'CREATE INDEX IF NOT EXISTS planner_assistant_calls_account ON planner_assistant_calls (account_id, status, created_at)'),
]);

export function validAssistantSchemaRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  if (body.operation !== ASSISTANT_SCHEMA_OPERATION) return false;
  if ('dry_run' in body && typeof body.dry_run !== 'boolean') return false;
  return Object.keys(body).every((k) => k === 'operation' || k === 'dry_run');
}

async function present(db) {
  const { results } = await db.prepare("SELECT type, name FROM sqlite_master WHERE type IN ('table', 'index') AND name LIKE 'planner_assistant_%'").all();
  return new Set(results.map((r) => `${r.type}|${r.name}`));
}

export async function runAssistantSchema(db, { dryRun = false, now }) {
  const before = await present(db);
  const missing = ASSISTANT_SCHEMA.filter((o) => !before.has(`${o.type}|${o.name}`));
  if (!dryRun && missing.length) await db.batch(missing.map((o) => db.prepare(o.sql)));
  const after = dryRun ? before : await present(db);
  const objects = ASSISTANT_SCHEMA.map((o) => ({
    type: o.type, name: o.name,
    status: before.has(`${o.type}|${o.name}`) ? 'existed' : dryRun ? 'planned' : after.has(`${o.type}|${o.name}`) ? 'created' : 'failed',
  }));
  return { ok: objects.every((o) => o.status !== 'failed'), operation: ASSISTANT_SCHEMA_OPERATION, dry_run: Boolean(dryRun), migration: ASSISTANT_SCHEMA_MIGRATION, objects, at: new Date(now * 1000).toISOString() };
}
