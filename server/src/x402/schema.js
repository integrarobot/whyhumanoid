// Schema-only operation for the x402 payments table (1 Dec 2026): migration 0008 applied through the existing
// admin-authenticated control path (POST /v1/admin/schema/x402-payments, the same GitHub OIDC or admin token check as
// POST /v1/admin/import and the 0007 operation), because the D1 REST API is not available to the release identity.
//
// It runs ONLY the reviewed, hardcoded, idempotent statements below: the CREATE ... IF NOT EXISTS statements of
// server/migrations/0008_x402_payments.sql (a test proves they equal the file's statements). Callers send no SQL,
// identifiers or payload. A dry run only reads sqlite_master; a real run creates what is missing and never touches
// existing tables or rows.

export const X402_SCHEMA_OPERATION = 'schema-0008';
export const X402_SCHEMA_MIGRATION = '0008_x402_payments';
export const X402_SCHEMA = Object.freeze([
  Object.freeze({ type: 'table', name: 'x402_payments', sql: "CREATE TABLE IF NOT EXISTS x402_payments ( payment_key TEXT PRIMARY KEY, signature_hash TEXT NOT NULL, request_key TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('settling', 'settled', 'failed', 'unknown')), network TEXT NOT NULL, asset TEXT NOT NULL, amount_atomic TEXT NOT NULL, pay_to TEXT NOT NULL, payer TEXT, nonce TEXT, tx_hash TEXT, error TEXT, answer TEXT, replay_until INTEGER, resolved_by TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL )" }),
  Object.freeze({ type: 'index', name: 'x402_payments_tx', sql: 'CREATE UNIQUE INDEX IF NOT EXISTS x402_payments_tx ON x402_payments (network, tx_hash) WHERE tx_hash IS NOT NULL' }),
  Object.freeze({ type: 'index', name: 'x402_payments_status', sql: 'CREATE INDEX IF NOT EXISTS x402_payments_status ON x402_payments (status, updated_at)' }),
]);

// The only accepted request body: { operation: "schema-0008" } with an optional boolean dry_run, nothing else.
export function validX402SchemaRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  if (body.operation !== X402_SCHEMA_OPERATION) return false;
  if ('dry_run' in body && typeof body.dry_run !== 'boolean') return false;
  return Object.keys(body).every((k) => k === 'operation' || k === 'dry_run');
}

export async function runX402Schema(db, { dryRun = false, now }) {
  const names = X402_SCHEMA.map((o) => o.name);
  const existing = async () => new Set(((await db.prepare(`SELECT type, name FROM sqlite_master WHERE type IN ('table', 'index') AND name IN (${names.map(() => '?').join(', ')})`).bind(...names).all()).results ?? []).map((r) => `${r.type}|${r.name}`));
  const before = await existing();
  const missing = X402_SCHEMA.filter((o) => !before.has(`${o.type}|${o.name}`));
  // In file order: the table before its indexes.
  if (!dryRun && missing.length) await db.batch(missing.map((o) => db.prepare(o.sql)));
  const after = dryRun ? before : await existing();
  const objects = X402_SCHEMA.map((o) => ({
    type: o.type, name: o.name,
    status: before.has(`${o.type}|${o.name}`) ? 'existed' : dryRun ? 'planned' : after.has(`${o.type}|${o.name}`) ? 'created' : 'failed',
  }));
  return {
    ok: objects.every((o) => o.status !== 'failed'), operation: X402_SCHEMA_OPERATION, dry_run: Boolean(dryRun), migration: X402_SCHEMA_MIGRATION,
    objects, at: new Date(now * 1000).toISOString(),
  };
}
