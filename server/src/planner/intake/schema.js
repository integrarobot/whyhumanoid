import { OAUTH_SCHEMA } from './oauth.js';
// Additive private intake and OAuth store, alongside visual evidence (0012) community access (0013) and report automation (0014).
const table = (name, sql) => ({ type: 'table', name, sql });
export const INTAKE_SCHEMA = [
  table('planner_agent_scopes', "CREATE TABLE IF NOT EXISTS planner_agent_scopes ( grant_id TEXT NOT NULL REFERENCES planner_grants(id), scope TEXT NOT NULL CHECK(scope IN ('write','media','request')), PRIMARY KEY(grant_id, scope) )"),
  table('planner_intake_ops', 'CREATE TABLE IF NOT EXISTS planner_intake_ops ( case_id TEXT NOT NULL REFERENCES planner_cases(id), operation_id TEXT NOT NULL, credential_id TEXT NOT NULL, request_hash TEXT NOT NULL, result_json TEXT NOT NULL, source_note TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(case_id, operation_id) )'),
  table('planner_media', "CREATE TABLE IF NOT EXISTS planner_media ( id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES planner_cases(id), operation_id TEXT NOT NULL, account_id TEXT NOT NULL, credential_id TEXT NOT NULL, filename TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL, sha256 TEXT NOT NULL, task_ref TEXT NOT NULL, source_note TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('uploading','complete')), created_at INTEGER NOT NULL, completed_at INTEGER, UNIQUE(case_id, operation_id) )"),
  ...OAUTH_SCHEMA,
  table('planner_media_chunks', 'CREATE TABLE IF NOT EXISTS planner_media_chunks ( media_id TEXT NOT NULL REFERENCES planner_media(id), seq INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(media_id, seq) )'),
];
export const validIntakeSchemaRequest = b => b && typeof b === 'object' && !Array.isArray(b) && b.operation === 'schema-0015' && (!('dry_run' in b) || typeof b.dry_run === 'boolean') && Object.keys(b).every(k => ['operation','dry_run'].includes(k));
export async function runIntakeSchema(db, { dryRun = false, now }) {
  const names = new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE 'planner_%' OR name LIKE 'mcp_oauth_%')").all()).results.map(x=>x.name));
  const missing=INTAKE_SCHEMA.filter(x=>!names.has(x.name));
  if (!dryRun && missing.length) await db.batch(missing.map(x=>db.prepare(x.sql)));
  return { ok:true, operation:'schema-0015', migration:'0015_planner_agent_intake', dry_run:dryRun, objects:INTAKE_SCHEMA.map(x=>({type:x.type,name:x.name,status:names.has(x.name)?'existed':dryRun?'planned':'created'})), at:new Date(now*1000).toISOString() };
}
