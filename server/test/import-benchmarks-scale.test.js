// A benchmark-scoped import at production scale (8 Dec 2026). The id-scoped import of bm-paw and bm-enpire over the
// full corpus exceeded the Worker's CPU budget: it rebuilt and compared the search documents of every untouched result
// and re-serialised every untouched row. The corpus here is the published public Benchmarks atlas (no premium rows),
// laid out in the workbook's column order after the synthetic fixture rows, with the AGENTIC3 rows appended as the
// native master holds them. The fix must leave the outcome identical to the full import while working only on the
// selected rows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { T0, createTestDb, fixtureWorkbook } from './helpers.js';
import { DATASETS_BY_ID } from '../src/datasets.js';
import { runImport } from '../src/import/run.js';
import { BENCHMARK_DATASETS, runScopedImport } from '../src/import/scoped.js';

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const atlas = json('../../data/benchmarks/atlas.json');
const readback = json('../../ops/agentic-operations/pilot/2026-12-08-native-readback.json');
const bm = DATASETS_BY_ID.get('benchmarks');
const rs = DATASETS_BY_ID.get('benchmark-results');
const SELECTED = ['bm-paw', 'bm-enpire'];

// The public atlas drops a few workbook-only columns; they are blank here (dataset links stay out of this corpus) and
// every published result is source_reported by construction.
const cell = (v) => (v === null || v === undefined ? '' : Array.isArray(v) ? v.join('; ') : String(v));
const WORKBOOK_ONLY = new Set(['related_dataset_ids', 'related_datasets_url', 'previous_catalogue_description']);
const bmRow = (b) => bm.fields.map((f) => (WORKBOOK_ONLY.has(f) ? '' : cell(b[f])));
const resRow = (r) => rs.fields.map((f) => (f === 'display_status' ? 'source_reported' : cell(r[f])));

const newResults = new Set(readback.results.map((r) => r[0]));
const newBenchmarks = new Set(readback.benchmarks.map((r) => r[bm.fields.indexOf('benchmark_id')]));
const fixture = fixtureWorkbook({ rowsPerTab: 12 });
const priorBm = atlas.benchmarks.filter((b) => !newBenchmarks.has(b.benchmark_id)).map(bmRow);
const priorRes = atlas.results.filter((r) => !newResults.has(r.result_id)).map(resRow);
const addedBm = atlas.benchmarks.filter((b) => newBenchmarks.has(b.benchmark_id)).map(bmRow);
const addedRes = atlas.results.filter((r) => newResults.has(r.result_id)).map(resRow);
const tabs = (b, r) => ({ [bm.tab]: [...fixture[bm.tab], ...b], [rs.tab]: [...fixture[rs.tab], ...r] });
const prior = tabs(priorBm, priorRes);
const next = tabs([...priorBm, ...addedBm], [...priorRes, ...addedRes]);

const table = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
const rowsState = (db, dataset) => table(db, 'SELECT row_id, position, sheet_row, preview_rank, visibility, data, preview_data FROM premium_rows WHERE dataset = ? ORDER BY row_id', dataset);
const docsState = (db, dataset) => table(db, 'SELECT scope, row_id, position, title, subtitle, names, haystack, tags, link FROM search_docs WHERE dataset = ? ORDER BY scope, row_id', dataset);
const outside = async (db) => ({
  rows: await table(db, "SELECT * FROM premium_rows WHERE dataset NOT IN ('benchmarks', 'benchmark-results') ORDER BY dataset, row_id"),
  docs: await table(db, "SELECT * FROM search_docs WHERE dataset NOT IN ('benchmarks', 'benchmark-results') ORDER BY scope, dataset, row_id"),
  graphs: await table(db, 'SELECT * FROM relation_graphs ORDER BY scope'),
  identities: await table(db, 'SELECT * FROM identity_registry ORDER BY namespace, natural_key'),
});
// Untouched benchmark rows and their documents, every stored column except the snapshot every row of the tab carries.
const untouched = async (db, selection) => {
  const out = {};
  for (const id of BENCHMARK_DATASETS) {
    out[id] = {
      rows: (await rowsState(db, id)).filter((r) => !selection.has(r.row_id)),
      docs: (await table(db, 'SELECT * FROM search_docs WHERE dataset = ? ORDER BY scope, row_id', id)).filter((d) => !selection.has(d.row_id)),
    };
  }
  return out;
};
const report = ({ ok, changes, identities, search, relations, estimated_rows_written, statements, warnings, review }) => ({ ok, changes, identities, search, relations, estimated_rows_written, statements, warnings, review });

test('the AGENTIC3 benchmark-scoped import works only on its selection at full corpus scale and matches the full import', async () => {
  assert.ok(priorRes.length >= 2731, `full corpus: ${priorRes.length} prior results`);
  assert.deepEqual([...newBenchmarks], ['bm-enpire']);
  assert.equal(addedRes.length, 5);

  const db = createTestDb();
  assert.equal((await runImport(db, fixture, T0, {})).ok, true);
  const seeded = await runScopedImport(db, prior, T0 + 30, { datasets: BENCHMARK_DATASETS });
  assert.equal(seeded.ok, true, seeded.error);
  const outsideBefore = await outside(db);
  const pawStored = (await rowsState(db, 'benchmark-results')).filter((r) => JSON.parse(r.data).benchmark_id === 'bm-paw').map((r) => r.row_id);
  assert.ok(pawStored.length > 0, 'bm-paw already holds results, replaced in place');
  const selection = new Set([...SELECTED, ...pawStored, ...newResults]);
  const untouchedBefore = await untouched(db, selection);

  const opts = { datasets: BENCHMARK_DATASETS, benchmarkIds: SELECTED };
  const dry = await runScopedImport(db, next, T0 + 60, { ...opts, dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  const total = { benchmarks: priorBm.length + 12 + 1, 'benchmark-results': priorRes.length + 12 + 5 };
  assert.deepEqual(dry.changes.benchmarks, { added: 1, changed: 0, removed: 0, unchanged: total.benchmarks - 1 });
  assert.deepEqual(dry.changes['benchmark-results'], { added: 5, changed: 0, removed: 0, unchanged: total['benchmark-results'] - 5 });
  // Bounded work: search documents are built and compared for the selected rows only, in both scopes, never for the
  // thousands of untouched results (whose documents a full rebuild would reproduce byte for byte, checked below).
  const selectedRows = SELECTED.length + pawStored.length + 5;
  assert.equal(dry.search.upserted + dry.search.unchanged + dry.search.deleted, 2 * selectedRows);
  assert.deepEqual(dry.search, { upserted: 2 * (1 + 5), deleted: 0, unchanged: 2 * (selectedRows - 6) });
  // Statements: the new rows, their documents, one snapshot update per tab and the run record.
  assert.equal(dry.statements, 6 + 12 + 2 + 2);

  const applied = await runScopedImport(db, next, T0 + 60, opts);
  assert.equal(applied.ok, true, applied.error);
  assert.deepEqual(report(applied), report(dry), 'a dry run plans exactly what the import applies');

  assert.deepEqual(await outside(db), outsideBefore, 'every other dataset, document, graph and identity is untouched');
  assert.deepEqual(await untouched(db, selection), untouchedBefore, 'every unselected benchmark, result and document keeps its position, values and text');
  for (const id of BENCHMARK_DATASETS) {
    assert.deepEqual((await table(db, 'SELECT DISTINCT snapshot_id FROM premium_rows WHERE dataset = ?', id)).map((r) => r.snapshot_id), [new Date((T0 + 60) * 1000).toISOString()], id);
  }

  // The outcome equals a full import of the same workbook: rows and every search document of both tables.
  const full = createTestDb();
  assert.equal((await runImport(full, { ...fixture, ...next }, T0 + 60, {})).ok, true);
  for (const id of BENCHMARK_DATASETS) {
    assert.deepEqual(await rowsState(db, id), await rowsState(full, id), id);
    assert.deepEqual(await docsState(db, id), await docsState(full, id), id);
  }

  // Repeating the import changes nothing but the snapshot.
  const again = await runScopedImport(db, next, T0 + 90, { ...opts, dryRun: true });
  assert.equal(again.ok, true, again.error);
  assert.deepEqual(again.changes.benchmarks, { added: 0, changed: 0, removed: 0, unchanged: total.benchmarks });
  assert.deepEqual(again.changes['benchmark-results'], { added: 0, changed: 0, removed: 0, unchanged: total['benchmark-results'] });
  assert.deepEqual(again.search, { upserted: 0, deleted: 0, unchanged: 2 * selectedRows });
});

test('integrity checks still see the whole corpus: a selected result cannot take an unselected id or break a group', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, fixture, T0, {})).ok, true);
  assert.equal((await runScopedImport(db, prior, T0 + 30, { datasets: BENCHMARK_DATASETS })).ok, true);
  const before = await rowsState(db, 'benchmark-results');
  const id = rs.fields.indexOf('result_id');
  const bench = rs.fields.indexOf('benchmark_id');
  // A new ENPIRE row reusing the id of a result served under another benchmark is refused.
  const foreign = priorRes.find((r) => r[bench] !== 'bm-paw')[id];
  const clash = next[rs.tab].map((r) => (r[id] === addedRes.find((x) => x[bench] === 'bm-enpire')[id] ? r.map((v, i) => (i === id ? foreign : v)) : r));
  const refused = await runScopedImport(db, { ...next, [rs.tab]: clash }, T0 + 60, { datasets: BENCHMARK_DATASETS, benchmarkIds: SELECTED, dryRun: true });
  assert.equal(refused.ok, false);
  assert.match(refused.error, new RegExp(foreign));
  // A selected benchmark missing from the workbook's catalogue stops the import before anything is planned.
  const orphan = { ...next, [bm.tab]: next[bm.tab].filter((r) => r[bm.fields.indexOf('benchmark_id')] !== 'bm-enpire') };
  const missing = await runScopedImport(db, orphan, T0 + 60, { datasets: BENCHMARK_DATASETS, benchmarkIds: SELECTED, dryRun: true });
  assert.equal(missing.ok, false);
  assert.match(missing.error, /bm-enpire/);
  // A selected result whose comparability group contradicts the unselected rows of that group fails the whole-corpus
  // atlas validation (benchmarks/atlas.js), exactly as before the change.
  const enpire = addedRes.find((x) => x[bench] === 'bm-enpire')[id];
  const group = rs.fields.indexOf('comparability_group');
  const otherGroup = priorRes.find((r) => r[bench] !== 'bm-enpire' && r[group])[group];
  const mixed = next[rs.tab].map((r) => (r[id] === enpire ? r.map((v, i) => (i === group ? otherGroup : v)) : r));
  const crossed = await runScopedImport(db, { ...next, [rs.tab]: mixed }, T0 + 60, { datasets: BENCHMARK_DATASETS, benchmarkIds: SELECTED, dryRun: true });
  assert.equal(crossed.ok, false, 'a comparability group spanning two benchmarks is refused');
  assert.deepEqual(await rowsState(db, 'benchmark-results'), before, 'refused imports write nothing');
});
