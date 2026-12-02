// Schema-only operation for the Deployment Planner (2 Dec 2026): migration 0010 applied through the existing import
// control path (POST /v1/admin/schema/deployment-planner, the same GitHub OIDC or admin token check as the import),
// following the pattern of schema-0007 (server/src/deployments/schema.js).
//
// It runs ONLY the reviewed, hardcoded statements below, which a test proves equal to the statements of
// server/migrations/0010_deployment_planner.sql. Callers send no SQL, identifiers or payload. Tables, indexes and
// triggers are created only when missing (CREATE ... IF NOT EXISTS); the two report_requests columns are added only when
// the stored table definition lacks them. A dry run only reads sqlite_master. Nothing existing is altered or deleted.

export const PLANNER_SCHEMA_OPERATION = 'schema-0010';
export const PLANNER_SCHEMA_MIGRATION = '0010_deployment_planner';

const O = (type, name, sql, extra = {}) => Object.freeze({ type, name, sql, ...extra });
export const PLANNER_SCHEMA = Object.freeze([
  O('table', 'planner_cases', "CREATE TABLE IF NOT EXISTS planner_cases ( id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts (id), name TEXT NOT NULL, objective TEXT NOT NULL DEFAULT '', phase TEXT NOT NULL CHECK (phase IN ('exploring', 'diagnostic_requested', 'diagnostic_in_progress', 'planning', 'pilot', 'scaling', 'paused')), revision INTEGER NOT NULL DEFAULT 0, write_token TEXT, context_json TEXT NOT NULL DEFAULT '{}', context_updated_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, archived_at INTEGER )"),
  O('index', 'planner_cases_account', 'CREATE INDEX IF NOT EXISTS planner_cases_account ON planner_cases (account_id, updated_at)'),
  O('table', 'planner_items', "CREATE TABLE IF NOT EXISTS planner_items ( id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES planner_cases (id), kind TEXT NOT NULL CHECK (kind IN ('task', 'requirement', 'action', 'milestone', 'option', 'assumption', 'scenario', 'pilot', 'decision', 'question')), data_json TEXT NOT NULL, status TEXT, due_on TEXT, position INTEGER NOT NULL DEFAULT 0, origin TEXT NOT NULL CHECK (origin IN ('owner', 'professional', 'operator')), release_id TEXT, source_key TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER )"),
  O('index', 'planner_items_case', 'CREATE INDEX IF NOT EXISTS planner_items_case ON planner_items (case_id, kind, position)'),
  O('index', 'planner_items_seed', 'CREATE UNIQUE INDEX IF NOT EXISTS planner_items_seed ON planner_items (release_id, source_key) WHERE release_id IS NOT NULL'),
  O('table', 'planner_events', "CREATE TABLE IF NOT EXISTS planner_events ( id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES planner_cases (id), revision INTEGER NOT NULL, at INTEGER NOT NULL, actor TEXT NOT NULL CHECK (actor IN ('owner', 'operator', 'system')), kind TEXT NOT NULL, summary TEXT NOT NULL, item_id TEXT )"),
  O('index', 'planner_events_case', 'CREATE INDEX IF NOT EXISTS planner_events_case ON planner_events (case_id, at)'),
  O('table', 'planner_releases', "CREATE TABLE IF NOT EXISTS planner_releases ( id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES planner_cases (id), request_id TEXT, order_id TEXT NOT NULL, approved_revision INTEGER, scope_json TEXT NOT NULL, content_json TEXT NOT NULL DEFAULT '{}', content_sha256 TEXT, draft_revision INTEGER NOT NULL DEFAULT 0, pdf_sha256 TEXT, pdf_name TEXT, pdf_bytes INTEGER, status TEXT NOT NULL CHECK (status IN ('draft', 'issued')), source TEXT NOT NULL CHECK (source IN ('diagnostic_order', 'migration')), authored_by TEXT NOT NULL, delivery_token TEXT, delivery_note TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, issued_at INTEGER, delivered_at INTEGER, seeded_at INTEGER )"),
  O('index', 'planner_releases_case', 'CREATE INDEX IF NOT EXISTS planner_releases_case ON planner_releases (case_id, created_at)'),
  O('index', 'planner_releases_order', 'CREATE UNIQUE INDEX IF NOT EXISTS planner_releases_order ON planner_releases (order_id)'),
  O('trigger', 'planner_releases_issued_update', "CREATE TRIGGER IF NOT EXISTS planner_releases_issued_update BEFORE UPDATE ON planner_releases WHEN OLD.status = 'issued' BEGIN SELECT RAISE(ABORT, 'planner_release_issued'); END"),
  O('trigger', 'planner_releases_issued_delete', "CREATE TRIGGER IF NOT EXISTS planner_releases_issued_delete BEFORE DELETE ON planner_releases WHEN OLD.status = 'issued' BEGIN SELECT RAISE(ABORT, 'planner_release_issued'); END"),
  O('table', 'planner_release_files', 'CREATE TABLE IF NOT EXISTS planner_release_files ( release_id TEXT NOT NULL REFERENCES planner_releases (id), seq INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (release_id, seq) )'),
  O('trigger', 'planner_release_files_issued_insert', "CREATE TRIGGER IF NOT EXISTS planner_release_files_issued_insert BEFORE INSERT ON planner_release_files WHEN (SELECT status FROM planner_releases WHERE id = NEW.release_id) = 'issued' BEGIN SELECT RAISE(ABORT, 'planner_release_issued'); END"),
  O('trigger', 'planner_release_files_issued_delete', "CREATE TRIGGER IF NOT EXISTS planner_release_files_issued_delete BEFORE DELETE ON planner_release_files WHEN (SELECT status FROM planner_releases WHERE id = OLD.release_id) = 'issued' BEGIN SELECT RAISE(ABORT, 'planner_release_issued'); END"),
  O('trigger', 'planner_release_files_issued_update', "CREATE TRIGGER IF NOT EXISTS planner_release_files_issued_update BEFORE UPDATE ON planner_release_files WHEN (SELECT status FROM planner_releases WHERE id = OLD.release_id) = 'issued' BEGIN SELECT RAISE(ABORT, 'planner_release_issued'); END"),
  O('table', 'planner_entitlements', "CREATE TABLE IF NOT EXISTS planner_entitlements ( id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES planner_cases (id), account_id TEXT NOT NULL REFERENCES accounts (id), order_id TEXT NOT NULL UNIQUE, source TEXT NOT NULL CHECK (source IN ('diagnostic_order', 'migration')), status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'revoked')), release_id TEXT, term_ends_at INTEGER, created_at INTEGER NOT NULL, activated_at INTEGER )"),
  O('index', 'planner_entitlements_case', 'CREATE INDEX IF NOT EXISTS planner_entitlements_case ON planner_entitlements (case_id, status)'),
  O('table', 'planner_grants', "CREATE TABLE IF NOT EXISTS planner_grants ( id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES planner_cases (id), account_id TEXT NOT NULL REFERENCES accounts (id), credential_id TEXT NOT NULL, scope TEXT NOT NULL CHECK (scope IN ('planner:read')), created_at INTEGER NOT NULL, revoked_at INTEGER )"),
  O('index', 'planner_grants_active', 'CREATE UNIQUE INDEX IF NOT EXISTS planner_grants_active ON planner_grants (case_id, credential_id) WHERE revoked_at IS NULL'),
  O('index', 'planner_grants_credential', 'CREATE INDEX IF NOT EXISTS planner_grants_credential ON planner_grants (credential_id)'),
  O('column', 'report_requests.case_id', 'ALTER TABLE report_requests ADD COLUMN case_id TEXT REFERENCES planner_cases (id)', { table: 'report_requests', column: 'case_id' }),
  O('column', 'report_requests.case_revision', 'ALTER TABLE report_requests ADD COLUMN case_revision INTEGER', { table: 'report_requests', column: 'case_revision' }),
  O('index', 'report_requests_case', 'CREATE INDEX IF NOT EXISTS report_requests_case ON report_requests (case_id)'),
]);

// The statements of a migration file with triggers kept whole (their bodies hold semicolons), comments removed and
// whitespace collapsed, for the no-drift test.
export function migrationStatements(text) {
  const clean = String(text).split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
  const out = [];
  let rest = clean;
  const trigger = /CREATE TRIGGER[\s\S]*?\bEND\s*;/;
  while (rest.trim()) {
    const t = trigger.exec(rest);
    const head = t ? rest.slice(0, t.index) : rest;
    out.push(...head.split(';'));
    if (!t) break;
    out.push(t[0].replace(/;\s*$/, ''));
    rest = rest.slice(t.index + t[0].length);
  }
  return out.map(normaliseSql).filter(Boolean);
}
export const normaliseSql = (sql) => sql.replace(/\s+/g, ' ').replace(/\(\s*/g, '( ').replace(/\s*\)/g, ' )').replace(/;\s*END$/, '; END').trim();

export function validPlannerSchemaRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  if (body.operation !== PLANNER_SCHEMA_OPERATION) return false;
  if ('dry_run' in body && typeof body.dry_run !== 'boolean') return false;
  return Object.keys(body).every((k) => k === 'operation' || k === 'dry_run');
}

async function present(db) {
  const { results } = await db.prepare("SELECT type, name, sql FROM sqlite_master WHERE type IN ('table', 'index', 'trigger') AND (name LIKE 'planner_%' OR name IN ('report_requests', 'report_requests_case'))").all();
  const have = new Set(results.map((r) => `${r.type}|${r.name}`));
  const requests = results.find((r) => r.type === 'table' && r.name === 'report_requests')?.sql ?? '';
  for (const o of PLANNER_SCHEMA) if (o.type === 'column' && new RegExp(`\\b${o.column}\\b`).test(requests)) have.add(`column|${o.name}`);
  return have;
}

export async function runPlannerSchema(db, { dryRun = false, now }) {
  const before = await present(db);
  const missing = PLANNER_SCHEMA.filter((o) => !before.has(`${o.type}|${o.name}`));
  if (!dryRun && missing.length) await db.batch(missing.map((o) => db.prepare(o.sql)));
  const after = dryRun ? before : await present(db);
  const objects = PLANNER_SCHEMA.map((o) => ({
    type: o.type, name: o.name,
    status: before.has(`${o.type}|${o.name}`) ? 'existed' : dryRun ? 'planned' : after.has(`${o.type}|${o.name}`) ? 'created' : 'failed',
  }));
  return { ok: objects.every((o) => o.status !== 'failed'), operation: PLANNER_SCHEMA_OPERATION, dry_run: Boolean(dryRun), migration: PLANNER_SCHEMA_MIGRATION, objects, at: new Date(now * 1000).toISOString() };
}
