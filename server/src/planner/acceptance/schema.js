// Schema operation schema-0018 (WH-EVAL3): the hardcoded statements of migration 0018, additive and idempotent.
const object = (type, name, sql) => ({ type, name, sql });
export const ACCEPTANCE_SCHEMA = [
  object('table', 'planner_acceptance_trials', "CREATE TABLE IF NOT EXISTS planner_acceptance_trials ( id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES planner_cases (id), task_item_id TEXT NOT NULL, result_id TEXT NOT NULL, evidence_json TEXT NOT NULL, evidence_fp TEXT NOT NULL, task_json TEXT, data_json TEXT NOT NULL DEFAULT '{}', created_by TEXT NOT NULL CHECK (created_by IN ('owner', 'agent')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER )"),
  object('index', 'planner_acceptance_trials_task', 'CREATE UNIQUE INDEX IF NOT EXISTS planner_acceptance_trials_task ON planner_acceptance_trials (case_id, task_item_id) WHERE deleted_at IS NULL'),
];
export const validAcceptanceSchemaRequest = (b) => b && typeof b === 'object' && !Array.isArray(b) && b.operation === 'schema-0018' && (!('dry_run' in b) || typeof b.dry_run === 'boolean') && Object.keys(b).every((k) => ['operation', 'dry_run'].includes(k));
export async function runAcceptanceSchema(db, { dryRun = false, now }) {
  const names = new Set(((await db.prepare("SELECT name FROM sqlite_master WHERE name LIKE 'planner_acceptance_trials%'").all()).results ?? []).map((x) => x.name));
  const missing = ACCEPTANCE_SCHEMA.filter((x) => !names.has(x.name));
  if (!dryRun && missing.length) await db.batch(missing.map((x) => db.prepare(x.sql)));
  return { ok: true, operation: 'schema-0018', migration: '0018_planner_acceptance_trials', dry_run: dryRun, objects: ACCEPTANCE_SCHEMA.map((x) => ({ type: x.type, name: x.name, status: names.has(x.name) ? 'existed' : dryRun ? 'planned' : 'created' })), at: new Date(now * 1000).toISOString() };
}
