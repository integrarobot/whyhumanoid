// Import admission (ops/publication/README.md): off by default, per dataset when on, and held by the database itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { configFromEnv, importFromWorkbook } from '../src/worker.js';
import { createTestDb, T0 } from './helpers.js';
import { ATLAS, installAdmission } from './admission-fixtures.js';

// What an older Worker does: the whole import in one batch, with no knowledge of reservations.
const oldWorker = (db, counts, id = 'old') => db.batch([
  db.prepare("INSERT INTO import_runs(id,started_at,status) VALUES(?,1,'running')").bind(id),
  db.prepare("UPDATE import_runs SET status='succeeded', counts=? WHERE id=?").bind(counts, id),
]);
const scoped = (...d) => JSON.stringify({ scoped: d, rows: 3 });
const grant = (db, generation, run, state, scope = '["deployments"]', action = 'apply') => db.prepare(`INSERT INTO import_admission
  (generation,environment,scope,action,run,sha,body_hash,source_hash,values_hash${state ? ',state' : ''}) VALUES(?,'test',?,?,?,'a','b','c','d'${state ? `,'${state}'` : ''})`).bind(generation, scope, action, run).run();
const step = (db, state) => db.prepare('UPDATE import_admission SET state=? WHERE generation=(SELECT MAX(generation) FROM import_admission)').bind(state).run();

test('the migration alone changes nothing: every scope and the full import still commit', async () => {
  const db = createTestDb();
  await installAdmission(db, []);
  await oldWorker(db, scoped('deployments'), 'a');
  await oldWorker(db, scoped('stocks'), 'b');
  await oldWorker(db, JSON.stringify({ deployments: 9 }), 'c');
  await db.prepare("INSERT INTO import_runs(id,started_at,status) VALUES('d',1,'succeeded')").run();
});

test('with the Atlas guarded, other scopes commit; Atlas, mixed, full and unreadable imports do not', async () => {
  const db = createTestDb();
  await installAdmission(db);
  await oldWorker(db, scoped('stocks'), 'free');
  await oldWorker(db, scoped('hardware', 'component-links'), 'free2');
  for (const d of ATLAS) await assert.rejects(oldWorker(db, scoped(d)), /stale import/);
  await assert.rejects(oldWorker(db, scoped('stocks', 'deployments')), /stale import/);
  await assert.rejects(oldWorker(db, JSON.stringify({ deployments: 9 })), /stale import/, 'a full import');
  await assert.rejects(oldWorker(db, null), /stale import/);
  await assert.rejects(oldWorker(db, '{'));
  await assert.rejects(db.prepare("INSERT INTO import_runs(id,started_at,status) VALUES('x',1,'succeeded')").run(), /reservation/);
  assert.deepEqual((await db.prepare('SELECT id FROM import_runs ORDER BY id').all()).results.map((r) => r.id), ['free', 'free2']);
});

test('a reservation only moves forward: no replay, no skipped receipt, no deleted or edited history', async () => {
  const db = createTestDb();
  await installAdmission(db);
  await assert.rejects(grant(db, 4, '1', 'pending'), /reconciled/);
  await grant(db, 4, '1');
  await step(db, 'pending');
  for (const bad of ['ready', 'reconciled']) await assert.rejects(step(db, bad), /refused/);
  await assert.rejects(db.prepare('DELETE FROM import_admission').run(), /kept/);
  await assert.rejects(db.prepare("UPDATE import_admission SET values_hash='z'").run(), /immutable/);
  await assert.rejects(db.prepare('UPDATE import_admission SET generation=9').run(), /immutable/);
  await step(db, 'hold');
  await assert.rejects(step(db, 'pending'), /refused/);
  await step(db, 'reconciled');
  await assert.rejects(grant(db, 4, '2'), /reconciled/);
  await assert.rejects(grant(db, 5, '1'), /reconciled/, 'one run, one reservation');
  await assert.rejects(db.prepare(`INSERT OR REPLACE INTO import_admission
    (generation,environment,scope,action,run,sha,body_hash,source_hash,values_hash) VALUES(5,'test','[]','apply','1','a','b','c','d')`).run(), /reconciled/);
  await grant(db, 5, '2');
});

test('hold fences a batch still in flight: it can no longer commit', async () => {
  const db = createTestDb();
  await installAdmission(db);
  await grant(db, 4, '1');
  await step(db, 'pending');
  await step(db, 'hold');
  await assert.rejects(db.batch([
    db.prepare("INSERT INTO import_runs(id,started_at,status) VALUES('late',1,'running')"),
    db.prepare("UPDATE import_admission SET import_id='late' WHERE generation=4 AND state='pending' AND import_id IS NULL"),
    db.prepare("UPDATE import_runs SET status='succeeded', counts=? WHERE id='late'").bind(scoped('deployments')),
  ]), /stale import/);
  assert.equal(await db.prepare("SELECT id FROM import_runs WHERE id='late'").first(), null);
});

test('admission is off unless IMPORT_ADMISSION is exactly "on"', () => {
  for (const v of [undefined, '', 'true', 'ON', '1']) assert.equal(configFromEnv({ IMPORT_ADMISSION: v }).guardWorkbook, false);
  assert.equal(configFromEnv({ IMPORT_ADMISSION: 'on' }).guardWorkbook, true);
});

test('with admission on, the route refuses the Atlas and the full import without a reservation, and serves the rest', async () => {
  const db = createTestDb();
  await installAdmission(db);
  const calls = [];
  const app = (guardWorkbook) => createApp({
    db, config: { allowedOrigins: [], adminToken: 'admin-fixture', guardWorkbook, workbookId: 'book', importEnvironment: 'test' },
    gateway: {}, mailer: {}, clock: () => T0, log: { error() {}, warn() {} },
    importNow: async (_token, _relations, s) => { calls.push(s?.datasets ?? 'full'); return { ok: true, warnings: [] }; },
  });
  const post = async (on, body) => (await app(on)(new Request('https://api.test/v1/admin/import', {
    method: 'POST', body: JSON.stringify(body),
    headers: { 'x-admin-token': 'admin-fixture', 'x-google-access-token': 'fixture', 'content-type': 'application/json' } }))).status;
  assert.equal(await post(true, { datasets: ['stocks'], dry_run: true }), 200);
  assert.equal(await post(true, { datasets: ['deployments'], dry_run: true }), 403);
  assert.equal(await post(true, { datasets: ['stocks', 'deployment-updates'] }), 403);
  assert.equal(await post(true, {}), 403);
  assert.deepEqual(calls, [['stocks']]);
  assert.equal(await post(false, { datasets: ['deployments'], dry_run: true }), 200, 'off: as before');
  await db.prepare('DELETE FROM import_guard_scopes').run();
  assert.equal(await post(true, { datasets: ['deployments'], dry_run: true }), 200, 'rollback: no guarded dataset');
});

test('an admitted import needs a full-length key; a missing one never falls back to an unchecked import', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ valueRanges: [{ values: [['x']] }] }));
  const env = { WORKBOOK_ID: 'fixture', IMPORT_ENVIRONMENT: 'test', DB: { prepare() { throw Error('no write expected'); } } };
  for (const key of [undefined, 'short']) {
    const r = await importFromWorkbook({ ...env, IMPORT_MAC_KEY: key }, T0, 'fixture', null, { datasets: ['stocks'], generation: 3, expectedValues: '[]' });
    assert.equal(r.error, 'missing_snapshot');
  }
});

test('switched off, the route never asks for the new tables; switched on without them, it refuses instead of importing', async () => {
  for (const [guardWorkbook, status, runs] of [[false, 200, 1], [undefined, 200, 1], [true, 500, 0]]) {
    let calls = 0;
    const app = createApp({ db: createTestDb(), config: { allowedOrigins: [], adminToken: 'admin-fixture', guardWorkbook }, gateway: {}, mailer: {}, clock: () => T0,
      log: { error() {}, warn() {} }, importNow: async () => { calls++; return { ok: true, warnings: [] }; } });
    const res = await app(new Request('https://api.test/v1/admin/import', { method: 'POST', headers: { 'x-admin-token': 'admin-fixture', 'content-type': 'application/json' }, body: '{"datasets":["deployments"]}' }));
    assert.deepEqual([res.status, calls], [status, runs]);
  }
});
