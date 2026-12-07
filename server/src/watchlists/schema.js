// Schema-only operation for watchlists (WH-WATCHLISTS-20261207): the hardcoded, idempotent statements of migration
// 0017, on the import's authentication (POST /v1/admin/schema/watchlists), like the other schema operations. Callers
// send only { operation: "schema-0017", dry_run? }. A dry run only reads sqlite_master; a real run creates what is
// missing and never touches existing tables or rows. A test proves these statements equal the migration file.

export const WATCHLIST_SCHEMA_OPERATION = 'schema-0017';
export const WATCHLIST_SCHEMA_MIGRATION = '0017_watchlists';
export const WATCHLIST_SCHEMA = Object.freeze([
  { type: 'table', name: 'watchlists', sql: "CREATE TABLE IF NOT EXISTS watchlists ( id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), name TEXT NOT NULL, match_mode TEXT NOT NULL CHECK (match_mode IN ('any', 'all')), criteria_json TEXT NOT NULL, revision INTEGER NOT NULL, baseline_seq INTEGER NOT NULL, reviewed_seq INTEGER NOT NULL, reviewed_at INTEGER, reviewed_by TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, proof_key TEXT NOT NULL )" },
  { type: 'index', name: 'watchlists_account', sql: 'CREATE INDEX IF NOT EXISTS watchlists_account ON watchlists (account_id, created_at)' },
  { type: 'table', name: 'watch_event_ledger', sql: 'CREATE TABLE IF NOT EXISTS watch_event_ledger ( seq INTEGER PRIMARY KEY AUTOINCREMENT, update_id TEXT NOT NULL UNIQUE, first_published_at TEXT NOT NULL, observed_at INTEGER NOT NULL )' },
  { type: 'table', name: 'watchlist_agent_grants', sql: "CREATE TABLE IF NOT EXISTS watchlist_agent_grants ( credential_id TEXT PRIMARY KEY REFERENCES credentials(token_hash), account_id TEXT NOT NULL REFERENCES accounts(id), access TEXT NOT NULL CHECK (access IN ('read', 'write')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL )" },
].map(Object.freeze));

export function validWatchlistSchemaRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  if (body.operation !== WATCHLIST_SCHEMA_OPERATION) return false;
  if ('dry_run' in body && typeof body.dry_run !== 'boolean') return false;
  return Object.keys(body).every((k) => k === 'operation' || k === 'dry_run');
}

export async function runWatchlistSchema(db, { dryRun = false, now }) {
  const names = WATCHLIST_SCHEMA.map((o) => o.name);
  const existing = async () => new Set(((await db.prepare(`SELECT type, name FROM sqlite_master WHERE type IN ('table', 'index') AND name IN (${names.map(() => '?').join(', ')})`).bind(...names).all()).results ?? []).map((r) => `${r.type}|${r.name}`));
  const before = await existing();
  const missing = WATCHLIST_SCHEMA.filter((o) => !before.has(`${o.type}|${o.name}`));
  if (!dryRun && missing.length) await db.batch(missing.map((o) => db.prepare(o.sql)));
  const after = dryRun ? before : await existing();
  const objects = WATCHLIST_SCHEMA.map((o) => ({
    type: o.type, name: o.name,
    status: before.has(`${o.type}|${o.name}`) ? 'existed' : dryRun ? 'planned' : after.has(`${o.type}|${o.name}`) ? 'created' : 'failed',
  }));
  return { ok: objects.every((o) => o.status !== 'failed'), operation: WATCHLIST_SCHEMA_OPERATION, dry_run: Boolean(dryRun), migration: WATCHLIST_SCHEMA_MIGRATION, objects, at: new Date(now * 1000).toISOString() };
}
