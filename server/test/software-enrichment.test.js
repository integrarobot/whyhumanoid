// The live import (server/src/import/run.js) with the two accepted forms of the Software tab (30 Nov 2026): the legacy
// lists A:F and the lists plus the enrichment block H:W. Synthetic rows only; the full fixture of the workbook block is
// exercised in tools/test-software.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { T0, createTestDb, fixtureWorkbook } from './helpers.js';
import { runImport } from '../src/import/run.js';
import { ENRICHMENT_HEADERS, LIST_HEADERS, SOFTWARE_HEADERS } from '../src/catalogue/software-enrichment.js';

const rowsOf = async (db, dataset) =>
  (await db.prepare('SELECT row_id, sheet_row, preview_rank, data FROM premium_rows WHERE dataset = ? ORDER BY position').bind(dataset).all())
    .results.map((r) => ({ id: r.row_id, sheet_row: r.sheet_row, preview_rank: r.preview_rank, ...JSON.parse(r.data) }));
const legacy = () => {
  const values = fixtureWorkbook();
  values.Software = values.Software.map((r, i) => (i === 0 ? [...LIST_HEADERS] : r.slice(0, LIST_HEADERS.length)));
  return values;
};
const basis = (extra = {}) => JSON.stringify({ kind: 'catalogue-description', excerpt: 'Synthetic software 1', reason: 'Synthetic.', canonical: true, published_key_at_review: 'software:1', access_tags: [], ...extra });
const enrichmentRow = (over = {}) => {
  const r = { ENRICHMENT_ID: 'swe_0123456789abcdef', CATALOGUE_LIST: 'software', CATALOGUE_NAME: 'Example software 1', CATALOGUE_URL: 'https://software-1.example.com/', TASK_IDS: '["simulation"]', RESOURCE_TYPE: 'simulator', CLASSIFICATION_BASIS_JSON: basis(), REVIEWED_AT: '2026-11-30', ...over };
  return ENRICHMENT_HEADERS.map((h) => r[h] ?? '');
};
const enriched = (rows) => {
  const values = fixtureWorkbook();
  assert.deepEqual(values.Software[0], SOFTWARE_HEADERS);
  rows.forEach((cells, i) => { values.Software[i + 1].splice(7, 16, ...cells); });
  return values;
};

test('Software: the legacy A:F form and the enriched A:W form import the same entries', async () => {
  const a = createTestDb();
  const b = createTestDb();
  const ra = await runImport(a, legacy(), T0);
  const rb = await runImport(b, enriched([enrichmentRow()]), T0);
  assert.equal(ra.ok, true, ra.error);
  assert.equal(rb.ok, true, rb.error);
  const noId = (rows) => rows.map(({ id, ...r }) => r);
  assert.deepEqual(noId(await rowsOf(b, 'software')), noId(await rowsOf(a, 'software')));
  assert.ok((await rowsOf(a, 'software')).length > 0);
  // Moving the same workbook from A:F to A:W keeps every stable id.
  const before = await rowsOf(a, 'software');
  assert.equal((await runImport(a, enriched([enrichmentRow()]), T0 + 60)).ok, true);
  assert.deepEqual(await rowsOf(a, 'software'), before);
});

test('Software: a broken enrichment block stops the import before any write', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, legacy(), T0)).ok, true);
  const before = await rowsOf(db, 'software');
  for (const [cells, re] of [
    [enrichmentRow({ TASK_IDS: '["simulation"' }), /TASK_IDS is not valid JSON/],
    [enrichmentRow({ CATALOGUE_NAME: 'Example software 99' }), /matches no catalogue entry/],
    [enrichmentRow({ RESOURCE_TYPE: 'robot' }), /RESOURCE_TYPE "robot"/],
    [enrichmentRow({ RESOURCE_TYPE: 'constructor' }), /RESOURCE_TYPE "constructor"/],
    [enrichmentRow({ TASK_IDS: 'null' }), /TASK_IDS must be a JSON array/],
    [enrichmentRow({ CLASSIFICATION_BASIS_JSON: basis({ excerpt: 'A description that is not in the catalogue' }) }), /excerpt no longer occurs/],
  ]) {
    const result = await runImport(db, enriched([cells]), T0 + 60);
    assert.equal(result.ok, false);
    assert.match(result.error, re);
    assert.deepEqual(await rowsOf(db, 'software'), before);
  }
  const drift = enriched([enrichmentRow()]);
  drift.Software[0][8] = 'LIST';
  const result = await runImport(db, drift, T0 + 120);
  assert.equal(result.ok, false);
  assert.match(result.error, /header drift/);
});
