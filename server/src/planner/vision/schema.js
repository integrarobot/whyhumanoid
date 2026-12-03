// Additive, private evidence store. No media bytes or provider responses are retained.
export const VISION_SCHEMA = [
  { type: 'table', name: 'planner_vision_records', sql: "CREATE TABLE IF NOT EXISTS planner_vision_records ( id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES planner_cases (id), kind TEXT NOT NULL CHECK (kind IN ('media', 'observation', 'scenario')), data_json TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER )" },
  { type: 'index', name: 'planner_vision_case', sql: 'CREATE INDEX IF NOT EXISTS planner_vision_case ON planner_vision_records (case_id, kind, created_at)' },
  { type: 'table', name: 'planner_vision_scopes', sql: 'CREATE TABLE IF NOT EXISTS planner_vision_scopes ( request_id TEXT NOT NULL, request_revision INTEGER NOT NULL, case_id TEXT NOT NULL REFERENCES planner_cases (id), case_revision INTEGER NOT NULL, evidence_json TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (request_id, request_revision) )' },
];
export const validVisionSchemaRequest = b => b && typeof b === 'object' && !Array.isArray(b) && b.operation === 'schema-0012' && (!('dry_run' in b) || typeof b.dry_run === 'boolean') && Object.keys(b).every(k => ['operation', 'dry_run'].includes(k));
export async function runVisionSchema(db, { dryRun = false, now }) {
  const present = async () => new Set((await db.prepare("SELECT name FROM sqlite_master WHERE name IN ('planner_vision_records', 'planner_vision_case', 'planner_vision_scopes')").all()).results.map(r => r.name));
  const before = await present();
  if (!dryRun) for (const o of VISION_SCHEMA) if (!before.has(o.name)) await db.prepare(o.sql).run();
  const after = await present();
  const objects = VISION_SCHEMA.map(o => ({ type: o.type, name: o.name, status: before.has(o.name) ? 'existed' : dryRun ? 'planned' : after.has(o.name) ? 'created' : 'failed' }));
  return { ok: objects.every(o => o.status !== 'failed'), operation: 'schema-0012', migration: '0012_planner_vision', dry_run: dryRun, objects, at: new Date(now * 1000).toISOString() };
}
