// The record of a full import is written in the same transaction as its rows: a refused import leaves nothing behind.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runImport } from '../src/import/run.js';
import { createTestDb, fixtureWorkbook, T0 } from './helpers.js';
import { installAdmission } from './admission-fixtures.js';

const TABLES = ['import_runs', 'premium_rows', 'search_docs', 'relation_graphs', 'relation_config', 'identity_registry', 'deployment_record_revisions'];
const state = async (db) => Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, (await db.prepare(`SELECT * FROM ${t}`).all()).results])));
const runs = async (db) => (await db.prepare('SELECT status, finished_at, error FROM import_runs ORDER BY started_at').all()).results;

test('a full import refused at commit changes nothing, not even its own record; the next one works', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, fixtureWorkbook(), T0)).ok, true);
  await installAdmission(db);
  const before = await state(db);
  assert.ok(before.premium_rows.length && before.search_docs.length);
  await assert.rejects(runImport(db, fixtureWorkbook(), T0 + 60), /stale import/);
  assert.deepEqual(await state(db), before);
  await db.prepare('DELETE FROM import_guard_scopes').run();
  assert.equal((await runImport(db, fixtureWorkbook(), T0 + 120)).ok, true);
  assert.deepEqual((await runs(db)).map((r) => r.status), ['succeeded', 'succeeded']);
});

test('a full import cut inside its transaction leaves no running record', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, fixtureWorkbook(), T0)).ok, true);
  const before = await state(db);
  const cut = { prepare: (sql) => db.prepare(sql), batch: (list) => db.batch([...list, db.prepare('INSERT INTO import_runs (id) VALUES (NULL)')]) };
  await assert.rejects(runImport(cut, fixtureWorkbook(), T0 + 60));
  assert.deepEqual(await state(db), before);
});

test('a full import that fails validation is recorded once, as failed and finished', async () => {
  const db = createTestDb();
  const result = await runImport(db, {}, T0);
  assert.equal(result.ok, false);
  assert.deepEqual(await runs(db), [{ status: 'failed', finished_at: T0, error: result.error }]);
});
