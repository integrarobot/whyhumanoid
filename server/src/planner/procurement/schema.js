export const PROCUREMENT_SCHEMA = [{ type: 'table', name: 'planner_procurement', sql: 'CREATE TABLE IF NOT EXISTS planner_procurement (case_id TEXT PRIMARY KEY REFERENCES planner_cases (id), data_json TEXT NOT NULL, updated_at INTEGER NOT NULL)' }];
export const validProcurementSchemaRequest = b => b && typeof b === 'object' && !Array.isArray(b) && b.operation === 'schema-0016' && (!('dry_run' in b) || typeof b.dry_run === 'boolean') && Object.keys(b).every(k => ['operation', 'dry_run'].includes(k));
export async function runProcurementSchema(db, { dryRun = false, now }) {
  const exists = Boolean(await db.prepare("SELECT name FROM sqlite_master WHERE name = 'planner_procurement'").first());
  if (!exists && !dryRun) await db.prepare(PROCUREMENT_SCHEMA[0].sql).run();
  return { ok: true, operation: 'schema-0016', migration: '0016_planner_procurement', dry_run: dryRun, objects: [{ type: 'table', name: 'planner_procurement', status: exists ? 'existed' : dryRun ? 'planned' : 'created' }], at: new Date(now * 1000).toISOString() };
}
