// Additive schema only. No existing orders, requests, subscriptions or catalogue rows are modified.
export const REPORT_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS report_automation_jobs (id TEXT PRIMARY KEY, request_id TEXT NOT NULL, revision INTEGER NOT NULL, order_id TEXT UNIQUE, kind TEXT NOT NULL CHECK(kind IN ('intake','report')), stage TEXT NOT NULL, payload_json TEXT NOT NULL DEFAULT '{}', scope_hash TEXT, accepted_at INTEGER, lease_token TEXT, lease_until INTEGER NOT NULL DEFAULT 0, next_attempt_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, calls INTEGER NOT NULL DEFAULT 0, reserved_tokens INTEGER NOT NULL DEFAULT 0, last_error TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE(kind,request_id,revision))`,
  `CREATE INDEX IF NOT EXISTS report_automation_due ON report_automation_jobs(stage,next_attempt_at,lease_until)`,
  `CREATE TABLE IF NOT EXISTS report_automation_evidence (job_id TEXT NOT NULL, source_id TEXT NOT NULL, url TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, checked_at INTEGER NOT NULL, PRIMARY KEY(job_id,source_id))`,
];
export const validReportSchemaRequest = b => b && b.operation === 'schema-0014' && Object.keys(b).every(k=>['operation','dry_run'].includes(k)) && (!('dry_run' in b) || typeof b.dry_run==='boolean');
export async function runReportSchema(db,{dryRun=false,now}) {
  const present=await db.prepare("SELECT name FROM sqlite_master WHERE name LIKE 'report_automation_%'").all();
  if(!dryRun) await db.batch(REPORT_SCHEMA.map(sql=>db.prepare(sql)));
  return {ok:true,operation:'schema-0014',dry_run:dryRun,existing:present.results.map(x=>x.name),at:now};
}
