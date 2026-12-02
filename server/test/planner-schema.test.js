// Schema-only operation for the Deployment Planner (server/src/planner/schema.js): the hardcoded statements of
// migration 0010 on the import's authenticated control path, against a database that has migrations 0001-0009 only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { T0, setup } from './helpers.js';
import { createApp } from '../src/app.js';
import { PLANNER_SCHEMA, migrationStatements, normaliseSql, runPlannerSchema } from '../src/planner/schema.js';

const MIGRATION = readFileSync(new URL('../migrations/0010_deployment_planner.sql', import.meta.url), 'utf8');
const BEFORE = ['0001_init.sql', '0002_relations.sql', '0003_search.sql', '0004_report_orders.sql', '0005_report_orders_one_pending.sql', '0006_report_requests.sql', '0007_deployment_history.sql', '0008_operator_passkeys.sql', '0009_newsletter.sql'];

function oldDb() {
  const sqlite = new DatabaseSync(':memory:');
  for (const m of BEFORE) sqlite.exec(readFileSync(new URL(`../migrations/${m}`, import.meta.url), 'utf8'));
  const counter = { writes: 0 };
  const stmt = (sql, params = []) => ({
    bind: (...p) => stmt(sql, p),
    first: async () => sqlite.prepare(sql).get(...params) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...params).map((r) => ({ ...r })) }),
    run: async () => { counter.writes += 1; sqlite.prepare(sql).run(...params); return { meta: {} }; },
    runSync: () => { counter.writes += 1; sqlite.prepare(sql).run(...params); return { meta: {} }; },
  });
  return { sqlite, counter, prepare: (sql) => stmt(sql), async batch(list) { sqlite.exec('BEGIN'); try { const r = list.map((s) => s.runSync()); sqlite.exec('COMMIT'); return r; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } } };
}
const objects = (db) => db.sqlite.prepare("SELECT type, name FROM sqlite_master WHERE name LIKE 'planner_%' OR name = 'report_requests_case' ORDER BY name").all().map((r) => `${r.type}|${r.name}`);

test('the hardcoded statements equal migration 0010 (no drift), in the same order', () => {
  assert.deepEqual(PLANNER_SCHEMA.map((o) => normaliseSql(o.sql)), migrationStatements(MIGRATION));
  for (const o of PLANNER_SCHEMA) assert.match(o.sql, /^(CREATE (TABLE|INDEX|UNIQUE INDEX|TRIGGER) IF NOT EXISTS|ALTER TABLE report_requests ADD COLUMN) /);
});

test('dry run plans and writes nothing; a real run creates everything once; a rerun only reports existed; rows kept', async () => {
  const db = oldDb();
  db.sqlite.prepare("INSERT INTO accounts (id, email, created_at) VALUES ('acc_keep', 'keep@example.com', 1)").run();
  db.sqlite.prepare("INSERT INTO report_requests (id, account_id, service, status, form_version, created_at, updated_at) VALUES ('req_keep01', 'acc_keep', 'humanoid-adoption-assessment', 'draft', 'v', 1, 1)").run();
  const dry = await runPlannerSchema(db, { dryRun: true, now: T0 });
  assert.equal(db.counter.writes, 0);
  assert.ok(dry.objects.every((o) => o.status === 'planned'));
  assert.deepEqual(objects(db), []);
  const real = await runPlannerSchema(db, { now: T0 });
  assert.ok(real.ok && real.objects.every((o) => o.status === 'created'), JSON.stringify(real.objects));
  const again = await runPlannerSchema(db, { now: T0 + 1 });
  assert.ok(again.objects.every((o) => o.status === 'existed'));
  const row = db.sqlite.prepare("SELECT id, case_id, case_revision FROM report_requests WHERE id = 'req_keep01'").get();
  assert.deepEqual({ ...row }, { id: 'req_keep01', case_id: null, case_revision: null });
  // The schema it creates is the migration's: an issued release cannot change.
  db.sqlite.exec("INSERT INTO planner_cases (id, account_id, name, phase, created_at, updated_at) VALUES ('case_keep01', 'acc_keep', 'n', 'exploring', 1, 1)");
  db.sqlite.exec("INSERT INTO planner_releases (id, case_id, order_id, scope_json, status, source, authored_by, created_at, updated_at) VALUES ('rel_keep01', 'case_keep01', 'ord_keep01', '{}', 'issued', 'migration', 'op', 1, 1)");
  assert.throws(() => db.sqlite.exec("UPDATE planner_releases SET content_json = '{\"x\":1}' WHERE id = 'rel_keep01'"), /planner_release_issued/);
  assert.throws(() => db.sqlite.exec("INSERT INTO planner_release_files (release_id, seq, data) VALUES ('rel_keep01', 0, x'00')"), /planner_release_issued/);
});

test('the route: import authentication and exactly {operation, dry_run}', async () => {
  const ctx = await setup({ adminToken: 'admin-fixture' });
  const db = oldDb();
  const app = createApp({ db, config: { ...ctx.config, adminToken: 'admin-fixture' }, gateway: ctx.gateway, mailer: ctx.mailer, clock: () => T0, log: { error() {}, warn() {} } });
  const call = (body, headers = { 'x-admin-token': 'admin-fixture' }) => app(new Request('https://api.test/v1/admin/schema/deployment-planner', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }));
  assert.equal((await call({ operation: 'schema-0010' }, {})).status, 401);
  for (const body of [{}, { operation: 'schema-0007' }, { operation: 'schema-0010', sql: 'DROP TABLE accounts' }, { operation: 'schema-0010', dry_run: 'yes' }]) assert.equal((await call(body)).status, 400, JSON.stringify(body));
  assert.deepEqual(objects(db), []);
  const dry = await (await call({ operation: 'schema-0010', dry_run: true })).json();
  assert.equal(dry.dry_run, true);
  assert.deepEqual(objects(db), []);
  const real = await call({ operation: 'schema-0010' });
  assert.equal(real.status, 200);
  assert.equal((await real.json()).migration, '0010_deployment_planner');
  assert.ok(objects(db).length >= 20);
});
