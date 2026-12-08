// Schema-only operation for the deployment history tables (1 Dec 2026, server/src/deployments/schema.js): the hardcoded
// statements of migration 0007 on the import's authenticated control path. Synthetic data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { T0, setup } from './helpers.js';
import { createApp } from '../src/app.js';
import { HISTORY_SCHEMA, migrationStatements, normaliseSql, runHistorySchema } from '../src/deployments/schema.js';

const MIGRATION = readFileSync(new URL('../migrations/0007_deployment_history.sql', import.meta.url), 'utf8');
const NAMES = HISTORY_SCHEMA.map((o) => o.name);

// A D1-like database with migrations 0001-0006 only (production before the release), counting writes.
function oldDb() {
  const sqlite = new DatabaseSync(':memory:');
  for (const m of ['0001_init.sql', '0002_relations.sql', '0003_search.sql', '0004_report_orders.sql', '0005_report_orders_one_pending.sql', '0006_report_requests.sql']) sqlite.exec(readFileSync(new URL(`../migrations/${m}`, import.meta.url), 'utf8'));
  const counter = { batches: 0, writes: 0 };
  const stmt = (sql, params = []) => ({
    bind: (...p) => stmt(sql, p),
    first: async () => sqlite.prepare(sql).get(...params) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...params).map((r) => ({ ...r })) }),
    run: async () => { counter.writes += 1; sqlite.prepare(sql).run(...params); return { meta: {} }; },
    runSync: () => { counter.writes += 1; sqlite.prepare(sql).run(...params); return { meta: {} }; },
  });
  return {
    sqlite, counter,
    prepare: (sql) => stmt(sql),
    async batch(list) { counter.batches += 1; sqlite.exec('BEGIN'); try { const r = list.map((s) => s.runSync()); sqlite.exec('COMMIT'); return r; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } },
  };
}
const tables = (db) => db.sqlite.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (${NAMES.map(() => '?').join(', ')}) ORDER BY name`).all(...NAMES).map((r) => r.name);

test('the hardcoded statements equal the statements of migration 0007 (no drift), and only create tables if missing', () => {
  assert.deepEqual(HISTORY_SCHEMA.map((o) => normaliseSql(o.sql)), migrationStatements(MIGRATION).map(normaliseSql));
  for (const o of HISTORY_SCHEMA) assert.match(o.sql, /^CREATE TABLE IF NOT EXISTS \w+ \(/);
  assert.equal(HISTORY_SCHEMA.length, (MIGRATION.match(/CREATE (TABLE|INDEX)/g) ?? []).length);
});

test('dry run reads only and plans; a real run creates, a rerun says existed; existing rows untouched', async () => {
  const db = oldDb();
  db.sqlite.prepare("INSERT INTO import_runs (id, started_at, status) VALUES ('imp_keep', 1, 'succeeded')").run();
  const dry = await runHistorySchema(db, { dryRun: true, now: T0 });
  assert.equal(db.counter.batches + db.counter.writes, 0, 'a dry run writes nothing');
  assert.deepEqual(tables(db), []);
  assert.deepEqual(dry.objects.map((o) => o.status), ['planned', 'planned', 'planned', 'planned']);
  assert.equal(dry.operation, 'schema-0007');
  assert.equal(dry.migration, '0007_deployment_history');
  const real = await runHistorySchema(db, { now: T0 });
  assert.deepEqual(real.objects.map((o) => o.status), ['created', 'created', 'created', 'created']);
  assert.deepEqual(tables(db), [...NAMES].sort());
  db.sqlite.prepare("INSERT INTO deployment_update_publications VALUES ('du_000000000001', '2026-12-01T00:00:00.000Z', 'imp_x')").run();
  const again = await runHistorySchema(db, { now: T0 + 1 });
  assert.deepEqual(again.objects.map((o) => o.status), ['existed', 'existed', 'existed', 'existed']);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM deployment_update_publications').get().n, 1);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM import_runs WHERE id = 'imp_keep'").get().n, 1);
});

test('the route: import authentication, exactly {operation, dry_run}; mixed, SQL or extra fields refused; receipt returned', async () => {
  const ctx = await setup({ adminToken: 'admin-fixture' });
  const db = oldDb();
  const app = createApp({ db, config: { ...ctx.config, adminToken: 'admin-fixture' }, gateway: ctx.gateway, mailer: ctx.mailer, clock: () => T0, log: { error() {}, warn() {} }, importNow: async () => ({ ok: true, counts: {} }) });
  const call = (body, headers = { 'x-admin-token': 'admin-fixture' }) => app(new Request('https://api.test/v1/admin/schema/deployment-history', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }));
  assert.equal((await call({ operation: 'schema-0007' }, {})).status, 401);
  assert.equal((await call({ operation: 'schema-0007' }, { 'x-admin-token': 'wrong' })).status, 401);
  for (const body of [{}, { operation: 'schema-0008' }, { operation: 'schema-0007', sql: 'DROP TABLE accounts' }, { operation: 'schema-0007', tables: ['accounts'] }, { operation: 'schema-0007', dry_run: 'yes' }, { operation: 'schema-0007', datasets: ['deployment-updates'] }, { operation: 'schema-0007', relations_config: {} }]) {
    const r = await call(body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal((await r.json()).error, 'invalid_schema_request');
  }
  assert.deepEqual(tables(db), [], 'nothing created by a refused request');
  const dry = await call({ operation: 'schema-0007', dry_run: true });
  assert.equal(dry.status, 200);
  const dr = await dry.json();
  assert.deepEqual([dr.dry_run, dr.objects.map((o) => o.status)], [true, ['planned', 'planned', 'planned', 'planned']]);
  assert.equal(db.counter.batches + db.counter.writes, 0);
  const real = await (await call({ operation: 'schema-0007', dry_run: false })).json();
  assert.deepEqual(real, { ok: true, operation: 'schema-0007', dry_run: false, migration: '0007_deployment_history', objects: NAMES.map((name) => ({ type: 'table', name, status: 'created' })), at: new Date(T0 * 1000).toISOString() });
  assert.deepEqual((await (await call({ operation: 'schema-0007' })).json()).objects.map((o) => o.status), ['existed', 'existed', 'existed', 'existed']);
  // The import route refuses a schema operation: never mixed.
  const mixed = await app(new Request('https://api.test/v1/admin/import', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-token': 'admin-fixture' }, body: JSON.stringify({ operation: 'schema-0007', datasets: ['deployment-updates'] }) }));
  assert.equal(mixed.status, 400);
  assert.equal((await mixed.json()).error, 'schema_operation_not_an_import');
});

// The workflow step that builds the request body (as GitHub runs it): the default stays the import; schema-0007 sends
// only {operation, dry_run} and refuses any import input.
test('workflow: the eight listed schema operations build only their own body and refuse mixed inputs; the default import path is unchanged', () => {
  const wf = readFileSync(new URL('../../.github/workflows/import-workbook.yml', import.meta.url), 'utf8');
  assert.match(wf, /operation:\n {8}description: 'import = the workbook import chosen by scope \(default, unchanged\)[^\n]*\n {8}type: choice\n {8}options: \[import, schema-0007, schema-0010, schema-0011, schema-0012, schema-0015, schema-0016, schema-0017, schema-0018\]\n {8}default: import/);
  assert.match(wf, /if: \(inputs\.operation \|\| 'import'\) == 'import'\n {8}id: auth/, 'no Google token for the schema operations');
  // Each schema operation posts to its own route, and the schema branch ends before the import's Google token check.
  const google = wf.indexOf('test -n "$GOOGLE_ACCESS_TOKEN"');
  assert.ok(google > 0);
  for (const route of ['schema-0007) schema_route=deployment-history ;;', 'schema-0010) schema_route=deployment-planner ;;', 'schema-0011) schema_route=planner-assistant ;;', 'schema-0012) schema_route=planner-vision ;;', 'schema-0015) schema_route=planner-agent-intake ;;', 'schema-0016) schema_route=planner-procurement ;;', 'schema-0017) schema_route=watchlists ;;', 'schema-0018) schema_route=planner-acceptance-trials ;;', '/v1/admin/schema/${schema_route}"', 'exit 0\n          fi']) {
    const at = wf.indexOf(route);
    assert.ok(at > 0 && at < google, route);
  }
  const lines = wf.split('\n');
  const at = lines.indexOf('      - name: Relations config from this commit');
  const runAt = lines.indexOf('        run: |', at);
  const script = [];
  for (const line of lines.slice(runAt + 1)) {
    if (line.trim() && !line.startsWith('          ')) break;
    script.push(line.slice(10));
  }
  const run = (env) => {
    const dir = mkdtempSync(join(tmpdir(), 'wf-'));
    mkdirSync(join(dir, 'tools'));
    writeFileSync(join(dir, 'tools', 'relations.mjs'), "console.log(JSON.stringify({ aliases: { makers: {}, robots: {} }, catalogue: [] }));\n");
    const res = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script.join('\n')], { cwd: dir, env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
    const file = join(dir, 'relations-body.json');
    const out = { status: res.status, stdout: res.stdout, body: existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null };
    rmSync(dir, { recursive: true, force: true });
    return out;
  };
  for (const op of ['schema-0007', 'schema-0010', 'schema-0011', 'schema-0012', 'schema-0015', 'schema-0016', 'schema-0017', 'schema-0018']) {
    for (const dry of ['true', 'false']) {
      const r = run({ OPERATION: op, SCOPE: 'all', DRY_RUN: dry });
      assert.equal(r.status, 0, r.stdout);
      assert.deepEqual(r.body, { operation: op, dry_run: dry === 'true' });
    }
    for (const env of [{ SCOPE: 'deployment-updates' }, { SCOPE: 'all', COMPONENT_IDS: 'CMP-RED-003' }, { SCOPE: 'all', BENCHMARK_IDS: 'bm-x' }, { SCOPE: 'all', DRY_RUN: 'yes' }]) {
      const r = run({ OPERATION: op, DRY_RUN: 'false', ...env });
      assert.equal(r.status, 1, JSON.stringify(env));
      assert.equal(r.body, null);
    }
  }
  assert.equal(run({ OPERATION: 'schema-0008', SCOPE: 'all', DRY_RUN: 'false' }).status, 1);
  // Default: the import body exactly as before (no operation field).
  for (const env of [{}, { OPERATION: 'import' }]) {
    const full = run({ ...env, SCOPE: 'all', DRY_RUN: 'false' });
    assert.equal(full.status, 0, full.stdout);
    assert.ok(full.body.relations_config && !('operation' in full.body) && !('datasets' in full.body));
    const scoped = run({ ...env, SCOPE: 'deployment-updates', DRY_RUN: 'true' });
    assert.deepEqual([scoped.body.datasets, scoped.body.dry_run, 'operation' in scoped.body], [['deployment-updates'], true, false]);
  }
});
