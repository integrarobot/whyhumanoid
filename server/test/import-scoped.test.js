// Scoped import of the Deployments graph tabs (server/src/import/scoped.js). Synthetic rows only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { T0, createTestDb, fixtureWorkbook } from './helpers.js';
import { DATASETS_BY_ID } from '../src/datasets.js';
import { runImport } from '../src/import/run.js';
import { BENCHMARK_DATASETS, GRAPH_DATASETS, runScopedImport, SCOPED_DATASETS, validScopedDatasets } from '../src/import/scoped.js';
import { createApp } from '../src/app.js';
import { importFromWorkbook } from '../src/worker.js';
import { robotSlug } from '../src/relations/graph.js';
import { PUBLIC_FIELDS } from '../src/access/fields.js';

const catalogue = [
  { id: 1, Lab: 'Example Labs 1', Robot: 'Strider 5 (in development)' },
  { id: 2, Lab: 'Example Labs 2', Robot: 'Lifter' },
].map((r) => ({ ...r, lab: r.Lab, robot: r.Robot, slug: robotSlug(r.id, r.Lab, r.Robot) }));
const config = {
  aliases: {
    makers: { 'Example Labs 1': { id: 'org_example_one', entity_id: 'org_example_one', name: 'Example One Robotics', names: ['Example One Robotics'] } },
    robots: { 1: { model: ['Strider 5'], family: ['Strider'] } },
  },
  catalogue,
};
const spec = DATASETS_BY_ID.get('deployments');
const dep = (i, over = {}) => ({
  record_id: `fx_rec_${i}`, deployment_id: `fx_dep_${Math.ceil(i / 2)}`, organization_id: `org_fx_op_${i}`, organization_name: `Operator ${i}`,
  organization_role: 'customer_operator', organization_country: 'Exampleland', manufacturer: 'Example One Robotics', robot_model: 'Strider 5',
  robot_version: 'Not disclosed', operational_status: 'pilot', source_url: `https://news.example.com/${i}`, ...over,
});
function workbook(rows) {
  const values = fixtureWorkbook({ rowsPerTab: 12 });
  values[spec.tab] = [spec.headers, ...rows.map((r) => spec.headers.map((h) => r[h] ?? `fx_${h}_${r.record_id}`))];
  return values;
}
const base = () => workbook(Array.from({ length: 14 }, (_, k) => dep(k + 1)));
// The reviewed edit: one case enriched, one record withdrawn, one new evidence record, one source added. Withdrawing a
// record moves the sheet row and position of every later record, so those rows are rewritten too (8 here).
const edited = () => {
  const rows = Array.from({ length: 14 }, (_, k) => dep(k + 1)).filter((r) => r.record_id !== 'fx_rec_5');
  rows[1] = { ...rows[1], operational_status: 'production', source_url: 'https://news.example.com/2-update' };
  rows[8] = { ...rows[8], source_url: 'https://news.example.com/9-first-source' };
  rows.push(dep(15, { deployment_id: 'fx_dep_7' }));
  return workbook(rows);
};

const table = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
const rowsState = (db, dataset) => table(db, 'SELECT row_id, position, sheet_row, preview_rank, visibility, data, preview_data FROM premium_rows WHERE dataset = ? ORDER BY row_id', dataset);
const docsState = (db, dataset) => table(db, 'SELECT scope, row_id, position, title, subtitle, names, haystack, tags, link FROM search_docs WHERE dataset = ? ORDER BY scope, row_id', dataset);
const graphs = (db) => table(db, 'SELECT scope, data, coverage FROM relation_graphs ORDER BY scope');
const others = async (db) => ({
  rows: await table(db, "SELECT dataset, row_id, data, snapshot_id FROM premium_rows WHERE dataset NOT IN ('deployments') ORDER BY dataset, row_id"),
  docs: await table(db, "SELECT scope, dataset, row_id, haystack FROM search_docs WHERE dataset NOT IN ('deployments', 'companies') ORDER BY scope, dataset, row_id"),
});

test('identities-only import ignores incoming deployment edits and preserves every other dataset', async () => {
  const db = createTestDb();
  await runImport(db, base(), T0, { relationsConfig: config });
  const untouched = () => table(db, "SELECT dataset, row_id, data, snapshot_id FROM premium_rows WHERE dataset != 'entities' ORDER BY dataset, row_id");
  const before = await untouched(), entityBefore = await rowsState(db, 'entities');
  const values = edited(), entity = DATASETS_BY_ID.get('entities');
  const added = { entity_id: 'org_fixture_engineering_partners', entity_type: 'engineering_and_manufacturing_partner_network', canonical_name: 'Fixture Engineering Partners', reference_url: 'https://engineering.example.com/', reviewed_at: '2026-12-10' };
  values[entity.tab].push(entity.headers.map(h => added[h] ?? ''));
  const dry = await runScopedImport(db, values, T0 + 60, { datasets: ['entities'], relationsConfig: config, dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.deepEqual(Object.keys(dry.changes), ['entities']);
  assert.equal(dry.changes.entities.added, 1);
  assert.deepEqual(await rowsState(db, 'entities'), entityBefore);
  assert.deepEqual(await untouched(), before);
  const applied = await runScopedImport(db, values, T0 + 60, { datasets: ['entities'], relationsConfig: config });
  assert.equal(applied.ok, true, applied.error);
  assert.deepEqual(applied.changes, dry.changes);
  assert.deepEqual(await untouched(), before, 'even conflicting deployment rows in the source are ignored');
});

test('a scoped Deployments import ends exactly where a full import of the same workbook ends, and touches nothing else', async () => {
  const scoped = createTestDb();
  assert.equal((await runImport(scoped, base(), T0, { relationsConfig: config })).ok, true);
  const untouched = await others(scoped);
  const result = await runScopedImport(scoped, edited(), T0 + 60, { datasets: ['deployments'], relationsConfig: config });
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(result.changes.deployments, { added: 1, changed: 10, removed: 1, unchanged: 3 });

  const full = createTestDb();
  assert.equal((await runImport(full, edited(), T0 + 60, { relationsConfig: config })).ok, true);
  assert.deepEqual(await rowsState(scoped, 'deployments'), await rowsState(full, 'deployments'));
  assert.deepEqual(await docsState(scoped, 'deployments'), await docsState(full, 'deployments'));
  assert.deepEqual(await docsState(scoped, 'companies'), await docsState(full, 'companies'));
  assert.deepEqual(await graphs(scoped), await graphs(full));
  assert.deepEqual(await others(scoped), untouched, 'other tabs and their search documents are not rewritten');
  const snaps = await table(scoped, "SELECT DISTINCT snapshot_id FROM premium_rows WHERE dataset = 'deployments'");
  assert.deepEqual(snaps.map((r) => r.snapshot_id), [new Date((T0 + 60) * 1000).toISOString()], 'every Deployments row carries the new snapshot');
  const [run] = await table(scoped, "SELECT status, counts FROM import_runs ORDER BY started_at DESC LIMIT 1");
  assert.equal(run.status, 'succeeded');
  assert.deepEqual(JSON.parse(run.counts).scoped, ['deployments']);
});

test('a dry run writes nothing and estimates the rows D1 would write, far below a full import', async () => {
  const db = createTestDb();
  await runImport(db, base(), T0, { relationsConfig: config });
  const before = { rows: await rowsState(db, 'deployments'), docs: await docsState(db, 'companies'), runs: await table(db, 'SELECT id FROM import_runs'), graphs: await graphs(db) };
  const dry = await runScopedImport(db, edited(), T0 + 60, { datasets: ['deployments'], relationsConfig: config, dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.dryRun, true);
  assert.deepEqual(dry.changes.deployments, { added: 1, changed: 10, removed: 1, unchanged: 3 });
  assert.ok(dry.estimated_rows_written > 0 && dry.estimated_rows_written < 400, `estimate ${dry.estimated_rows_written}`);
  assert.deepEqual({ rows: await rowsState(db, 'deployments'), docs: await docsState(db, 'companies'), runs: await table(db, 'SELECT id FROM import_runs'), graphs: await graphs(db) }, before);
});

test('an unchanged tab rewrites no row and no search document', async () => {
  const db = createTestDb();
  await runImport(db, base(), T0, { relationsConfig: config });
  const result = await runScopedImport(db, base(), T0 + 60, { datasets: ['deployments'], relationsConfig: config });
  assert.equal(result.ok, true);
  assert.deepEqual(result.changes.deployments, { added: 0, changed: 0, removed: 0, unchanged: 14 });
  assert.deepEqual([result.search.upserted, result.search.deleted], [0, 0]);
});

test('only reviewed dataset scopes can be imported; a bad tab or bad config changes nothing', async () => {
  assert.deepEqual(SCOPED_DATASETS, ['deployments', 'entities', 'evidence-links', 'stocks', 'humanoids', 'integrators', 'hardware', 'component-software', 'benchmarks', 'benchmark-results', 'component-classification', 'component-robot-relations', 'software', 'other-robots', 'deployment-updates', 'datasets', 'dataset-metrics', 'deployment-scope']);
  assert.deepEqual(GRAPH_DATASETS, ['deployments', 'entities', 'evidence-links']);
  const db = createTestDb();
  await runImport(db, base(), T0, { relationsConfig: config });
  const before = await rowsState(db, 'deployments');
  assert.equal((await runScopedImport(db, edited(), T0 + 60, { datasets: ['benchmarks'] })).error, 'invalid_scope');
  assert.equal((await runScopedImport(db, edited(), T0 + 60, { datasets: [] })).error, 'invalid_scope');
  const drift = edited();
  drift[spec.tab][0] = drift[spec.tab][0].map((h, i) => (i === 3 ? 'RENAMED_COLUMN' : h));
  const failed = await runScopedImport(db, drift, T0 + 60, { datasets: ['deployments'], relationsConfig: config });
  assert.equal(failed.ok, false);
  assert.deepEqual((await table(db, "SELECT status FROM import_runs WHERE id = ?", failed.runId)).map((r) => r.status), ['failed']);
  assert.equal((await runScopedImport(db, edited(), T0 + 60, { datasets: ['deployments'], relationsConfig: { aliases: {}, catalogue: [] } })).error, 'invalid_relations_config');
  assert.deepEqual(await rowsState(db, 'deployments'), before);
});

test('the admin route passes the scope and dry run to the import and returns the estimate', async () => {
  const calls = [];
  const app = createApp({
    db: createTestDb(),
    config: { allowedOrigins: [], adminToken: 'admin-fixture' },
    gateway: {},
    mailer: {},
    importNow: async (token, relations, scoped) => {
      calls.push(scoped);
      return { ok: true, dryRun: scoped?.dryRun, scope: scoped?.datasets, changes: { deployments: { added: 0, changed: 3, removed: 0, unchanged: 195 } }, estimated_rows_written: 420, snapshotId: 'snap', warnings: [] };
    },
    clock: () => T0,
    log: { error() {}, warn() {} },
  });
  const res = await app(new Request('https://api.test/v1/admin/import', { method: 'POST', headers: { 'x-admin-token': 'admin-fixture', 'content-type': 'application/json' }, body: JSON.stringify({ datasets: ['deployments'], dry_run: true }) }));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(calls, [{ datasets: ['deployments'], dryRun: true, componentIds: null, benchmarkIds: null }]);
  assert.deepEqual([body.scope, body.dry_run, body.estimated_rows_written], [['deployments'], true, 420]);
  await app(new Request('https://api.test/v1/admin/import', { method: 'POST', headers: { 'x-admin-token': 'admin-fixture' } }));
  assert.deepEqual(calls[1], null, 'without datasets the full import runs as before');
});

test('a dry run can never become a full import: every other shape is refused before the import runs', async () => {
  const calls = [];
  const app = createApp({
    db: createTestDb(),
    config: { allowedOrigins: [], adminToken: 'admin-fixture' },
    gateway: {},
    mailer: {},
    importNow: async (token, relations, scoped) => { calls.push(scoped); return { ok: true, warnings: [] }; },
    clock: () => T0,
    log: { error() {}, warn() {} },
  });
  const post = (body) => app(new Request('https://api.test/v1/admin/import', { method: 'POST', headers: { 'x-admin-token': 'admin-fixture', 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  const refused = [
    [{ dry_run: true }, 'dry_run_requires_scope'],
    [{ dry_run: true, datasets: [] }, 'invalid_scope'],
    [{ dry_run: true, datasets: 'deployments' }, 'invalid_scope'],
    [{ datasets: [1] }, 'invalid_scope'],
    [{ datasets: [''] }, 'invalid_scope'],
    [{ datasets: null }, 'invalid_scope'],
    [{ dry_run: 'true', datasets: ['deployments'] }, 'invalid_dry_run'],
    [{ dry_run: 1 }, 'invalid_dry_run'],
  ];
  for (const [body, error] of refused) {
    const res = await post(body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal((await res.json()).error, error, JSON.stringify(body));
  }
  assert.deepEqual(calls, [], 'the import never ran');
  assert.equal((await post({ dry_run: false })).status, 200, 'dry_run false without datasets is the full import, as before');
  assert.deepEqual(calls, [null]);
});

test('the workflow stops a dry run outside the scoped import; the snapshot column is in no index', async () => {
  const { readFileSync } = await import('node:fs');
  const wf = readFileSync(new URL('../../.github/workflows/import-workbook.yml', import.meta.url), 'utf8');
  assert.match(wf, /options: \[all, datasets, benchmarks-datasets, deployments, entities, stocks, stocks-humanoids, integrators, stocks-humanoids-integrators, components, benchmarks, component-links, component-links-products, software, software-other-robots, software-benchmarks, deployment-updates, deployment-scope, newsletter-catalogue, humanoids-ids, datasets-ids\]/);
  assert.ok(wf.indexOf('unknown scope') < wf.indexOf('/v1/admin/import'), 'the guards run before the import request');
  const sql = ['0001_init.sql', '0002_relations.sql', '0003_search.sql', '0004_report_orders.sql', '0005_report_orders_one_pending.sql']
    .map((m) => readFileSync(new URL(`../migrations/${m}`, import.meta.url), 'utf8')).join('\n');
  const indexes = sql.match(/CREATE (UNIQUE )?INDEX[^;]*ON premium_rows[^;]*;/g) ?? [];
  assert.ok(indexes.length >= 2 && indexes.every((i) => !/snapshot_id/.test(i)), 'a snapshot-only update writes the row alone');
});

// Runs the workflow step that builds the import request, as GitHub runs it (bash -eo pipefail), for every scope and
// dry-run value, with a stub relations config. An unknown scope, a malformed dry_run or a dry run of the full import
// stops before writing a request body; every allowed scope produces exactly the body it names.
test('the workflow step that builds the request refuses unknown scopes and never sends a dry run without datasets', async () => {
  const { readFileSync, mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } = await import('node:fs');
  const { spawnSync } = await import('node:child_process');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const lines = readFileSync(new URL('../../.github/workflows/import-workbook.yml', import.meta.url), 'utf8').split('\n');
  const at = lines.indexOf('      - name: Relations config from this commit');
  const runAt = lines.indexOf('        run: |', at);
  const script = [];
  for (const line of lines.slice(runAt + 1)) {
    if (line.trim() && !line.startsWith('          ')) break;
    script.push(line.slice(10));
  }
  const body = script.join('\n');
  assert.ok(!body.includes('${{'), 'inputs reach the script as environment variables only');
  const run = (env) => {
    const dir = mkdtempSync(join(tmpdir(), 'wf-'));
    mkdirSync(join(dir, 'tools'));
    writeFileSync(join(dir, 'tools', 'relations.mjs'), "console.log(JSON.stringify({ aliases: { makers: {}, robots: {} }, catalogue: [] }));\n");
    const res = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', body], { cwd: dir, env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
    const file = join(dir, 'relations-body.json');
    const out = { status: res.status, stdout: res.stdout, body: existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null };
    rmSync(dir, { recursive: true, force: true });
    return out;
  };
  for (const [SCOPE, DRY_RUN] of [['benchmark', 'true'], ['benchmark-results', 'false'], ['deploy', 'true'], ['deploy', 'false'], ['Stocks', 'true'], ['hardware', 'true'], ['Components', 'false'], ['', 'true'], ['all', 'true'], ['stocks', 'yes'], ['stocks;rm -rf /', 'true']]) {
    const r = run({ SCOPE, DRY_RUN });
    assert.equal(r.status, 1, `${SCOPE}/${DRY_RUN} must stop`);
    assert.equal(r.body, null, `${SCOPE}/${DRY_RUN} writes no request body`);
  }
  const full = run({ SCOPE: 'all', DRY_RUN: 'false' });
  assert.equal(full.status, 0, full.stdout);
  assert.ok(!('datasets' in full.body) && !('dry_run' in full.body) && full.body.relations_config);
  const expected = { entities: ['entities'], deployments: ['deployments', 'entities', 'evidence-links'], stocks: ['stocks'], 'stocks-humanoids': ['stocks', 'humanoids'], integrators: ['integrators'], 'stocks-humanoids-integrators': ['stocks', 'humanoids', 'integrators'], components: ['hardware', 'component-software'], benchmarks: ['benchmarks', 'benchmark-results'], 'component-links': ['component-classification', 'component-robot-relations'], software: ['software'], 'software-other-robots': ['software', 'other-robots'], 'software-benchmarks': ['software', 'benchmarks', 'benchmark-results'], 'deployment-updates': ['deployment-updates'] };
  for (const [SCOPE, datasets] of Object.entries(expected)) {
    for (const dry of [true, false]) {
      const r = run({ SCOPE, DRY_RUN: String(dry) });
      assert.equal(r.status, 0, `${SCOPE}/${dry}: ${r.stdout}`);
      assert.deepEqual([r.body.datasets, r.body.dry_run], [datasets, dry], `${SCOPE}/${dry}`);
      assert.ok(!('component_ids' in r.body), `${SCOPE} sends no product ids`);
      assert.equal(run({ SCOPE, DRY_RUN: String(dry), COMPONENT_IDS: 'CMP-RED-003' }).status, 1, `${SCOPE} refuses product ids`);
    }
  }
  // Id-scoped Components (30 Nov 2026): the two link tabs plus only the named products.
  const ids = run({ SCOPE: 'component-links-products', DRY_RUN: 'true', COMPONENT_IDS: 'CMP-SCR-001, CMP-RED-003' });
  assert.equal(ids.status, 0, ids.stdout);
  assert.deepEqual([ids.body.datasets, ids.body.dry_run, ids.body.component_ids], [['hardware', 'component-classification', 'component-robot-relations'], true, ['CMP-SCR-001', 'CMP-RED-003']]);
  for (const COMPONENT_IDS of ['', ' , ', 'CMP-RED-003,CMP-RED-003', 'cmp-red-003', 'CMP-RED-003;rm -rf /', Array.from({ length: 51 }, (_, i) => `CMP-RED-${String(i).padStart(3, '0')}`).join(',')]) {
    const r = run({ SCOPE: 'component-links-products', DRY_RUN: 'false', COMPONENT_IDS });
    assert.equal(r.status, 1, `component ids "${COMPONENT_IDS}" must stop`);
    assert.equal(r.body?.component_ids, undefined);
  }
  // Benchmark-scoped (30 Nov 2026): optional for benchmarks and software-benchmarks only, validated before any request.
  for (const SCOPE of ['software-benchmarks', 'benchmarks']) {
    const sel = run({ SCOPE, DRY_RUN: 'true', BENCHMARK_IDS: 'bm-wgo-bench, bm-robometerbench,bm-roborewardbench' });
    assert.equal(sel.status, 0, sel.stdout);
    assert.deepEqual(sel.body.benchmark_ids, ['bm-wgo-bench', 'bm-robometerbench', 'bm-roborewardbench'], SCOPE);
    assert.ok(!('benchmark_ids' in run({ SCOPE, DRY_RUN: 'true' }).body), `${SCOPE} without ids is the unchanged route`);
    for (const BENCHMARK_IDS of [' , ', 'bm-a,bm-a', 'BM-A', 'wgo-bench', 'bm-a;rm -rf /', Array.from({ length: 51 }, (_, i) => `bm-x${i}`).join(',')]) {
      const r = run({ SCOPE, DRY_RUN: 'false', BENCHMARK_IDS });
      assert.equal(r.status, 1, `${SCOPE}: benchmark ids "${BENCHMARK_IDS}" must stop`);
      assert.equal(r.body?.benchmark_ids, undefined);
    }
  }
  for (const SCOPE of ['software', 'components', 'deployments', 'all', 'component-links']) assert.equal(run({ SCOPE, DRY_RUN: 'false', BENCHMARK_IDS: 'bm-wgo-bench' }).status, 1, `${SCOPE} refuses benchmark ids`);
});

// Scoped import of the Investment tab (stocks) alone, 26 Nov 2026: one listed company added and one corrected.
const stocksSpec = DATASETS_BY_ID.get('stocks');
const withStocks = (values, edit) => {
  const tab = values[stocksSpec.tab].map((r) => [...r]);
  edit(tab, stocksSpec.headers);
  return { ...values, [stocksSpec.tab]: tab };
};
const stocksEdited = () => withStocks(base(), (tab, h) => {
  const row = (name, ticker, isin) => h.map((f) => ({ NAME: name, TICKER: ticker, EXCHANGE: 'Nasdaq', ISIN: isin, GF_SYMBOL: `NASDAQ:${ticker}` }[f] ?? `fx_${f}_${ticker}`));
  tab[2] = tab[2].map((v, i) => (h[i] === 'DESCRIPTION' ? 'A corrected description' : v));
  tab.splice(tab.length - 1, 0, row('Example Listed Robotics', 'EXLR', ''));
});
const everythingButStocks = async (db) => ({
  rows: await table(db, "SELECT dataset, row_id, position, data, preview_data, snapshot_id FROM premium_rows WHERE dataset <> 'stocks' ORDER BY dataset, row_id"),
  docs: await table(db, "SELECT scope, dataset, row_id, position, title, subtitle, names, haystack, tags, link FROM search_docs WHERE dataset <> 'stocks' ORDER BY scope, dataset, row_id"),
  graphs: await table(db, 'SELECT * FROM relation_graphs ORDER BY scope'),
  config: await table(db, 'SELECT * FROM relation_config'),
});

test('a scoped stocks import ends where a full import ends for that tab and leaves every other tab, document and graph as it was', async () => {
  const scoped = createTestDb();
  assert.equal((await runImport(scoped, base(), T0, { relationsConfig: config })).ok, true);
  const untouched = await everythingButStocks(scoped);
  const result = await runScopedImport(scoped, stocksEdited(), T0 + 60, { datasets: ['stocks'], relationsConfig: config });
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(result.changes.stocks, { added: 1, changed: 1, removed: 0, unchanged: 11 });
  assert.equal(result.relations, null, 'no relation graph rebuilt');

  const full = createTestDb();
  assert.equal((await runImport(full, stocksEdited(), T0 + 60, { relationsConfig: config })).ok, true);
  assert.deepEqual(await rowsState(scoped, 'stocks'), await rowsState(full, 'stocks'));
  assert.deepEqual(await docsState(scoped, 'stocks'), await docsState(full, 'stocks'));
  assert.deepEqual(await everythingButStocks(scoped), untouched, 'other tabs, their search documents, the company dossiers and the graphs are not rewritten');
  const snaps = await table(scoped, "SELECT DISTINCT snapshot_id FROM premium_rows WHERE dataset = 'stocks'");
  assert.deepEqual(snaps.map((r) => r.snapshot_id), [new Date((T0 + 60) * 1000).toISOString()]);
  const added = await table(scoped, "SELECT data FROM premium_rows WHERE dataset = 'stocks' AND data LIKE '%EXLR%'");
  assert.equal(added.length, 1);
  assert.equal(JSON.parse(added[0].data).isin, null, 'no ISIN is invented');
  assert.ok((await table(scoped, "SELECT row_id FROM search_docs WHERE dataset = 'stocks' AND scope = 'preview' AND haystack LIKE '% exlr %'")).length === 1, 'the new listing is searchable publicly');
});

test('a scoped stocks dry run writes nothing and estimates a few dozen rows', async () => {
  const db = createTestDb();
  await runImport(db, base(), T0, { relationsConfig: config });
  const before = { stocks: await rowsState(db, 'stocks'), docs: await docsState(db, 'stocks'), rest: await everythingButStocks(db), runs: await table(db, 'SELECT id FROM import_runs') };
  const dry = await runScopedImport(db, stocksEdited(), T0 + 60, { datasets: ['stocks'], dryRun: true });
  assert.equal(dry.ok, true);
  assert.deepEqual(dry.changes, { stocks: { added: 1, changed: 1, removed: 0, unchanged: 11 } });
  assert.ok(dry.estimated_rows_written > 0 && dry.estimated_rows_written < 60, `estimate ${dry.estimated_rows_written}`);
  assert.deepEqual({ stocks: await rowsState(db, 'stocks'), docs: await docsState(db, 'stocks'), rest: await everythingButStocks(db), runs: await table(db, 'SELECT id FROM import_runs') }, before);
});

// Scoped import of Investment and Humanoids (26 Nov 2026): the listing confirmed in both tabs. Humanoids has no id
// column: ids come from identity_registry, planned in the same way as the full import and never written by a dry run.
const humSpec = DATASETS_BY_ID.get('humanoids');
const listedEdit = () => {
  const values = stocksEdited();
  const tab = values[humSpec.tab].map((r) => [...r]);
  const h = humSpec.headers;
  const stockCol = h.indexOf('Stock');
  tab[1] = tab[1].map((v, i) => (i === stockCol ? 'NASDAQ:EXLR; common stock trading since 2026-11-05' : v));
  const fresh = tab[1].map((v, i) => (h[i] === 'Lab' ? 'Example Labs 99' : h[i] === 'Robot' ? 'Example Robot 99' : h[i] === 'Web' ? 'https://example.com/robots/99' : v));
  tab.splice(tab.length - 1, 0, fresh);
  return { ...values, [humSpec.tab]: tab };
};
const registry = (db, ns) => table(db, 'SELECT namespace, natural_key, id, aliases, first_seen, last_seen FROM identity_registry WHERE namespace = ? ORDER BY natural_key', ns);
const outside = async (db) => ({
  rows: await table(db, "SELECT dataset, row_id, position, data, preview_data, snapshot_id FROM premium_rows WHERE dataset NOT IN ('stocks', 'humanoids') ORDER BY dataset, row_id"),
  docs: await table(db, "SELECT scope, dataset, row_id, position, title, subtitle, names, haystack, tags, link FROM search_docs WHERE dataset NOT IN ('stocks', 'humanoids') ORDER BY scope, dataset, row_id"),
  graphs: await table(db, 'SELECT * FROM relation_graphs ORDER BY scope'),
  config: await table(db, 'SELECT * FROM relation_config'),
  identities: await table(db, "SELECT * FROM identity_registry WHERE namespace <> 'humanoids' ORDER BY namespace, natural_key"),
});
const humState = async (db) => ({ rows: await rowsState(db, 'humanoids'), docs: await docsState(db, 'humanoids'), registry: await registry(db, 'humanoids'), stocks: await rowsState(db, 'stocks'), stockDocs: await docsState(db, 'stocks') });

test('a scoped Investment and Humanoids import: same rows, ids and documents as a full import, nothing else touched', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, base(), T0, { relationsConfig: config })).ok, true);
  const idsBefore = new Map((await registry(db, 'humanoids')).map((r) => [r.natural_key, r.id]));
  const untouched = await outside(db);
  const humanoidRows = (await rowsState(db, 'humanoids')).length;
  const result = await runScopedImport(db, listedEdit(), T0 + 60, { datasets: ['stocks', 'humanoids'], relationsConfig: config });
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(result.changes.humanoids, { added: 1, changed: 1, removed: 0, unchanged: humanoidRows - 1 });
  assert.deepEqual(result.identities, { inserted: 1, updated: idsBefore.size });
  assert.equal(result.relations, null);
  assert.deepEqual(await outside(db), untouched, 'other tabs, documents, graphs, relations config and identity namespaces are not rewritten');
  const after = await registry(db, 'humanoids');
  for (const r of after) if (idsBefore.has(r.natural_key)) assert.equal(r.id, idsBefore.get(r.natural_key), `${r.natural_key} keeps its id`);
  assert.equal(after.length, idsBefore.size + 1, 'the new robot gets one new id');
  assert.ok(after.every((r) => r.last_seen === T0 + 60));
  // A full import of the same workbook at the same time finds nothing left to change in these two tabs.
  const scopedState = await humState(db);
  assert.ok(scopedState.docs.some((d) => d.scope === 'full' && /example one robotics/.test(d.haystack)), 'Humanoids documents carry the reviewed maker aliases');
  assert.equal((await runImport(db, listedEdit(), T0 + 60, { relationsConfig: config })).ok, true);
  assert.deepEqual(await humState(db), scopedState);
});

test('a scoped Investment and Humanoids dry run plans the registry writes and writes nothing, not even last_seen', async () => {
  const db = createTestDb();
  await runImport(db, base(), T0, { relationsConfig: config });
  const before = { ...(await humState(db)), rest: await outside(db), runs: await table(db, 'SELECT id FROM import_runs') };
  const dry = await runScopedImport(db, listedEdit(), T0 + 60, { datasets: ['stocks', 'humanoids'], relationsConfig: config, dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.equal(dry.dryRun, true);
  assert.deepEqual(dry.identities, { inserted: 1, updated: before.registry.length });
  assert.deepEqual(dry.changes.stocks, { added: 1, changed: 1, removed: 0, unchanged: 11 });
  assert.ok(dry.estimated_rows_written > 0 && dry.estimated_rows_written < 120, `estimate ${dry.estimated_rows_written}`);
  assert.deepEqual({ ...(await humState(db)), rest: await outside(db), runs: await table(db, 'SELECT id FROM import_runs') }, before);
});

// Scoped import of the Integrators catalogue (27 Nov 2026): one provider's reviewed cells change (as CA3's eight cells
// did). Only that tab's rows and search documents change; graphs, projection, dossiers and other tabs stay as they were.
const intSpec = DATASETS_BY_ID.get('integrators');
const integratorsEdited = (values = base()) => {
  const tab = values[intSpec.tab].map((r) => [...r]);
  const h = intSpec.headers;
  const row = tab.findIndex((r) => r[h.indexOf('PROVIDER ID')] === 'int_fx1');
  tab[row] = tab[row].map((v, i) => ({ DESCRIPTION: 'Synthetic specialist exception, rechecked description.', 'REVIEWED AT': '2026-11-26', LIMITATIONS: 'Synthetic single-seed limitation.' }[h[i]] ?? v));
  return { ...values, [intSpec.tab]: tab };
};
const outsideIntegrators = async (db) => ({
  rows: await table(db, "SELECT dataset, row_id, position, data, preview_data, snapshot_id FROM premium_rows WHERE dataset <> 'integrators' ORDER BY dataset, row_id"),
  docs: await table(db, "SELECT scope, dataset, row_id, position, title, subtitle, names, haystack, tags, link FROM search_docs WHERE dataset <> 'integrators' ORDER BY scope, dataset, row_id"),
  graphs: await table(db, 'SELECT * FROM relation_graphs ORDER BY scope'),
  config: await table(db, 'SELECT * FROM relation_config'),
  identities: await table(db, 'SELECT * FROM identity_registry ORDER BY namespace, natural_key'),
});

test('a scoped Integrators import ends where a full import ends for that tab and touches nothing else', async () => {
  const scoped = createTestDb();
  assert.equal((await runImport(scoped, base(), T0, { relationsConfig: config })).ok, true);
  const untouched = await outsideIntegrators(scoped);
  const rows = (await rowsState(scoped, 'integrators')).length;
  const result = await runScopedImport(scoped, integratorsEdited(), T0 + 60, { datasets: ['integrators'], relationsConfig: config });
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(result.changes.integrators, { added: 0, changed: 1, removed: 0, unchanged: rows - 1 });
  assert.equal(result.relations, null, 'no relation graph rebuilt');
  assert.deepEqual(await outsideIntegrators(scoped), untouched);
  const full = createTestDb();
  assert.equal((await runImport(full, integratorsEdited(), T0 + 60, { relationsConfig: config })).ok, true);
  assert.deepEqual(await rowsState(scoped, 'integrators'), await rowsState(full, 'integrators'));
  assert.deepEqual(await docsState(scoped, 'integrators'), await docsState(full, 'integrators'));
  const ca3 = (await table(scoped, "SELECT data FROM premium_rows WHERE dataset = 'integrators'")).map((r) => JSON.parse(r.data)).filter((d) => d.provider_id === 'int_fx1');
  assert.deepEqual(ca3.map((d) => d.reviewed_at), ['2026-11-26'], 'the rechecked date is served');
  assert.ok((await table(scoped, "SELECT row_id FROM search_docs WHERE dataset = 'integrators' AND scope = 'preview' AND haystack LIKE '%rechecked description%'")).length === 1, 'the public search sees the new text');
});

test('one scoped import covers Investment, Humanoids and Integrators together; its dry run writes nothing', async () => {
  const db = createTestDb();
  await runImport(db, base(), T0, { relationsConfig: config });
  const values = integratorsEdited(listedEdit());
  const before = { all: await table(db, 'SELECT dataset, row_id, data, snapshot_id FROM premium_rows ORDER BY dataset, row_id'), docs: await table(db, 'SELECT * FROM search_docs ORDER BY scope, dataset, row_id'), ids: await table(db, 'SELECT * FROM identity_registry ORDER BY namespace, natural_key'), runs: await table(db, 'SELECT id FROM import_runs') };
  const dry = await runScopedImport(db, values, T0 + 60, { datasets: ['stocks', 'humanoids', 'integrators'], relationsConfig: config, dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.deepEqual(Object.keys(dry.changes).sort(), ['humanoids', 'integrators', 'stocks']);
  assert.equal(dry.changes.integrators.changed, 1);
  assert.ok(dry.estimated_rows_written > 0 && dry.estimated_rows_written < 200, `estimate ${dry.estimated_rows_written}`);
  assert.deepEqual({ all: await table(db, 'SELECT dataset, row_id, data, snapshot_id FROM premium_rows ORDER BY dataset, row_id'), docs: await table(db, 'SELECT * FROM search_docs ORDER BY scope, dataset, row_id'), ids: await table(db, 'SELECT * FROM identity_registry ORDER BY namespace, natural_key'), runs: await table(db, 'SELECT id FROM import_runs') }, before);
  const run = await runScopedImport(db, values, T0 + 60, { datasets: ['stocks', 'humanoids', 'integrators'], relationsConfig: config });
  assert.equal(run.ok, true, run.error);
  const full = createTestDb();
  assert.equal((await runImport(full, values, T0 + 60, { relationsConfig: config })).ok, true);
  for (const d of ['stocks', 'integrators']) assert.deepEqual(await rowsState(db, d), await rowsState(full, d), d);
  // Humanoids ids come from each database's identity registry, so compare the rows without them.
  const noIds = async (x) => (await rowsState(x, 'humanoids')).map(({ row_id, ...r }) => r).sort((a, b) => a.position - b.position);
  assert.deepEqual(await noIds(db), await noIds(full), 'humanoids');
});

// Scoped import of the Components tab (27 Nov 2026): its product table (hardware) and its related software block
// (component-software). One product rechecked (a paid field changes), one product added after the last one, so the
// notes and the software block move down, as when rows are inserted in the workbook's table.
const cmpSpec = DATASETS_BY_ID.get('hardware');
const PAID = cmpSpec.fields.find((f) => !PUBLIC_FIELDS.hardware.includes(f) && !(cmpSpec.withheld ?? []).includes(f) && /^Synthetic /.test(`Synthetic ${f}`) && !['source_workbook', 'sources', 'technical_specifications', 'component_class', 'checked_at', 'evidence_scope', 'review_status', 'no', 'name', 'group', 'component_id', 'family', 'function'].includes(f));
const componentsEdited = (values = base(), { group = null } = {}) => {
  const tab = values[cmpSpec.tab].map((r) => [...r]);
  const f = cmpSpec.fields;
  const end = tab.findIndex((r, i) => i > 0 && r.every((v) => String(v ?? '').trim() === ''));
  tab[2] = tab[2].map((v, i) => (f[i] === PAID ? 'Rechecked paid value ZQX' : v));
  const added = tab[1].map((v, i) => ({ no: String(end), name: 'Example sensor added', component_id: `CMP-TST-${String(end).padStart(3, '0')}`, ...(group ? { group } : {}) }[f[i]] ?? v));
  tab.splice(end, 0, added);
  return { ...values, [cmpSpec.tab]: tab };
};
const outsideComponents = async (db) => ({
  rows: await table(db, "SELECT dataset, row_id, position, data, preview_data, snapshot_id FROM premium_rows WHERE dataset NOT IN ('hardware', 'component-software') ORDER BY dataset, row_id"),
  docs: await table(db, "SELECT scope, dataset, row_id, position, title, subtitle, names, haystack, tags, link FROM search_docs WHERE dataset NOT IN ('hardware', 'component-software') ORDER BY scope, dataset, row_id"),
  graphs: await table(db, 'SELECT * FROM relation_graphs ORDER BY scope'),
  config: await table(db, 'SELECT * FROM relation_config'),
  identities: await table(db, 'SELECT * FROM identity_registry ORDER BY namespace, natural_key'),
});

test('a scoped Components import ends where a full import ends for that tab, keeps paid fields out of the public scope and touches nothing else', async () => {
  assert.ok(PAID, 'a paid Components field exists');
  const scoped = createTestDb();
  assert.equal((await runImport(scoped, base(), T0, { relationsConfig: config })).ok, true);
  const untouched = await outsideComponents(scoped);
  const products = (await rowsState(scoped, 'hardware')).length;
  const result = await runScopedImport(scoped, componentsEdited(), T0 + 60, { datasets: ['hardware', 'component-software'], relationsConfig: config });
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(result.changes.hardware, { added: 1, changed: 1, removed: 0, unchanged: products - 1 });
  assert.equal(result.changes['component-software'].changed, 1, 'the software block moved down: its sheet row is rewritten');
  assert.equal(result.relations, null, 'no relation graph rebuilt');
  assert.deepEqual(await outsideComponents(scoped), untouched);
  const full = createTestDb();
  assert.equal((await runImport(full, componentsEdited(), T0 + 60, { relationsConfig: config })).ok, true);
  for (const d of ['hardware', 'component-software']) {
    assert.deepEqual(await rowsState(scoped, d), await rowsState(full, d), d);
    assert.deepEqual(await docsState(scoped, d), await docsState(full, d), d);
  }
  // The paid value is in the subscriber's data and search, never in the public preview or the public search.
  const marker = '%Rechecked paid value ZQX%';
  assert.equal((await table(scoped, "SELECT row_id FROM premium_rows WHERE dataset = 'hardware' AND data LIKE ?", marker)).length, 1);
  assert.equal((await table(scoped, "SELECT row_id FROM premium_rows WHERE dataset = 'hardware' AND COALESCE(preview_data, data) LIKE ?", marker)).length, 1);
  assert.equal((await table(scoped, "SELECT row_id FROM search_docs WHERE dataset = 'hardware' AND scope = 'preview' AND haystack LIKE ?", marker)).length, 1);
  assert.equal((await table(scoped, "SELECT row_id FROM search_docs WHERE dataset = 'hardware' AND scope = 'preview' AND title = 'Example sensor added'")).length, 1, 'the new product is public at its public fields');
});

test('a Components dry run writes nothing; a product failing the Components contract stops the scoped import and changes nothing', async () => {
  const db = createTestDb();
  await runImport(db, base(), T0, { relationsConfig: config });
  const snap = async () => ({ all: await table(db, 'SELECT dataset, row_id, position, sheet_row, data, preview_data, snapshot_id FROM premium_rows ORDER BY dataset, row_id'), docs: await table(db, 'SELECT * FROM search_docs ORDER BY scope, dataset, row_id'), ids: await table(db, 'SELECT * FROM identity_registry ORDER BY namespace, natural_key'), runs: await table(db, 'SELECT id, status FROM import_runs ORDER BY id') });
  const before = await snap();
  const dry = await runScopedImport(db, componentsEdited(), T0 + 60, { datasets: ['hardware', 'component-software'], relationsConfig: config, dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.equal(dry.dryRun, true);
  assert.deepEqual(Object.keys(dry.changes).sort(), ['component-software', 'hardware']);
  assert.equal(dry.changes.hardware.added, 1);
  assert.ok(dry.estimated_rows_written > 0 && dry.estimated_rows_written < 200, `estimate ${dry.estimated_rows_written}`);
  assert.deepEqual(await snap(), before, 'a dry run writes nothing, not even an import run');
  // A new product outside the reviewed group vocabulary (only componentProblems checks it) is refused, as by the full import.
  const bad = await runScopedImport(db, componentsEdited(base(), { group: 'Mystery group' }), T0 + 60, { datasets: ['hardware', 'component-software'], relationsConfig: config });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /^Components: .*Group "Mystery group" is not in the reviewed vocabulary/);
  assert.equal((await runImport(createTestDb(), componentsEdited(base(), { group: 'Mystery group' }), T0 + 60, { relationsConfig: config })).ok, false, 'the full import refuses the same rows');
  const after = await snap();
  assert.deepEqual({ ...after, runs: after.runs.filter((r) => r.status !== 'failed') }, before, 'only a failed import run is recorded');
  // The product table alone is validated against the software block D1 holds.
  const alone = await runScopedImport(db, componentsEdited(), T0 + 60, { datasets: ['hardware'], relationsConfig: config, dryRun: true });
  assert.equal(alone.ok, true, alone.error);
  assert.deepEqual(Object.keys(alone.changes), ['hardware']);
});

// Benchmarks and their observations form one atomic scope. Datasets is deliberately not read from the workbook:
// links must agree with the Datasets rows already served by D1, while pending changes elsewhere stay untouched.
const bmSpec = DATASETS_BY_ID.get('benchmarks');
const resultSpec = DATASETS_BY_ID.get('benchmark-results');
function editAtlasRow(values, dataset, key, id, changes) {
  const s = DATASETS_BY_ID.get(dataset);
  const at = values[s.tab].findIndex((r) => r[s.fields.indexOf(key)] === id);
  assert.ok(at > 0, `${dataset} fixture row ${id} exists`);
  values[s.tab][at] = values[s.tab][at].map((v, i) => (s.fields[i] in changes ? changes[s.fields[i]] : v));
  return values[s.tab][at];
}
const benchmarkBase = () => {
  const values = base();
  editAtlasRow(values, 'benchmarks', 'benchmark_id', 'bm-example-1', { related_dataset_ids: 'ds-example-1' });
  editAtlasRow(values, 'datasets', 'dataset_id', 'ds-example-1', { related_benchmark_ids: 'bm-example-1' });
  return values;
};
const benchmarksEdited = () => {
  const values = benchmarkBase();
  editAtlasRow(values, 'benchmarks', 'benchmark_id', 'bm-example-1', { name: 'Scoped benchmark revised ZQX', key_finding: 'Rechecked synthetic finding' });
  editAtlasRow(values, 'benchmark-results', 'result_id', 'res-example-1', { model: 'Scoped policy revised ZQX', value: '88' });
  for (const [s, key, oldId, newId, changes] of [
    [bmSpec, 'benchmark_id', 'bm-example-12', 'bm-example-13', { name: 'Scoped benchmark added ZQX', related_dataset_ids: '' }],
    [resultSpec, 'result_id', 'res-example-12', 'res-example-13', { benchmark_id: 'bm-example-13', model: 'Scoped policy added ZQX', comparability_group: 'scoped-new-group', value: '91' }],
  ]) {
    const row = editAtlasRow(values, s.id, key, oldId, { [key]: newId, ...changes });
    // Replacement of the final row exercises both deletion of the old stable id and insertion of the new id.
    assert.equal(row[s.fields.indexOf(key)], newId);
  }
  return values;
};
const benchmarkTabs = (values) => Object.fromEntries(BENCHMARK_DATASETS.map((id) => {
  const s = DATASETS_BY_ID.get(id);
  return [s.tab, values[s.tab]];
}));
const outsideBenchmarks = async (db) => ({
  rows: await table(db, "SELECT * FROM premium_rows WHERE dataset NOT IN ('benchmarks', 'benchmark-results') ORDER BY dataset, row_id"),
  docs: await table(db, "SELECT * FROM search_docs WHERE dataset NOT IN ('benchmarks', 'benchmark-results') ORDER BY scope, dataset, row_id"),
  graphs: await table(db, 'SELECT * FROM relation_graphs ORDER BY scope'),
  config: await table(db, 'SELECT * FROM relation_config'),
  identities: await table(db, 'SELECT * FROM identity_registry ORDER BY namespace, natural_key'),
});
const allTables = async (db) => {
  // Every table of our own: the engines keep internal ones (sqlite_*, _cf_*) that D1 does not let anyone read.
  const names = (await table(db, "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")).map((r) => r.name).filter((n) => !/^(sqlite_|_cf_)/.test(n));
  for (const own of ['import_runs', 'premium_rows', 'search_docs', 'relation_graphs', 'identity_registry', 'accounts']) assert.ok(names.includes(own), `${own} is compared`);
  const state = {};
  for (const name of names) {
    assert.match(name, /^[a-z_]+$/);
    state[name] = (await table(db, `SELECT * FROM ${name}`)).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  return state;
};

test('a joint Benchmarks import equals the full import for both tables and search, preserving every other dataset, identity and graph', async () => {
  const scoped = createTestDb();
  assert.equal((await runImport(scoped, benchmarkBase(), T0, { relationsConfig: config })).ok, true);
  const untouched = await outsideBenchmarks(scoped);
  const result = await runScopedImport(scoped, benchmarkTabs(benchmarksEdited()), T0 + 60, { datasets: BENCHMARK_DATASETS });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.relations, null);
  assert.deepEqual(result.identities, { inserted: 0, updated: 0 });
  for (const id of BENCHMARK_DATASETS) assert.deepEqual(result.changes[id], { added: 1, changed: 1, removed: 1, unchanged: 10 }, id);
  assert.deepEqual(await outsideBenchmarks(scoped), untouched, 'includes Components pending rows, Datasets, company documents, aliases and all identity timestamps');
  const full = createTestDb();
  assert.equal((await runImport(full, benchmarksEdited(), T0 + 60, { relationsConfig: config })).ok, true);
  for (const id of BENCHMARK_DATASETS) {
    assert.deepEqual(await rowsState(scoped, id), await rowsState(full, id), id);
    assert.deepEqual(await docsState(scoped, id), await docsState(full, id), id);
    assert.deepEqual((await table(scoped, 'SELECT DISTINCT snapshot_id FROM premium_rows WHERE dataset = ?', id)).map((r) => r.snapshot_id), [new Date((T0 + 60) * 1000).toISOString()]);
  }
  assert.equal((await table(scoped, "SELECT row_id FROM search_docs WHERE dataset = 'benchmark-results' AND scope = 'preview' AND haystack LIKE '%scoped policy added zqx%'")).length, 1, 'new observations enter public search');
  assert.equal((await table(scoped, "SELECT row_id FROM search_docs WHERE dataset IN ('benchmarks', 'benchmark-results') AND row_id IN ('bm-example-12', 'res-example-12')")).length, 0, 'withdrawn stable ids leave both search scopes');
});

test('a joint Benchmarks dry run uses only incoming benchmark tabs and stored Dataset links, writing no table at all', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, benchmarkBase(), T0, { relationsConfig: config })).ok, true);
  const before = await allTables(db);
  const values = benchmarksEdited();
  // Unimported workbook changes must neither be normalised nor used to validate the current public Dataset links.
  values.Components = [['HEADER DRIFT IN A PENDING TAB']];
  editAtlasRow(values, 'datasets', 'dataset_id', 'ds-example-1', { related_benchmark_ids: 'bm-pending-not-imported' });
  const result = await runScopedImport(db, values, T0 + 60, { datasets: [...BENCHMARK_DATASETS].reverse(), dryRun: true });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.dryRun, true);
  assert.deepEqual(Object.keys(result.changes).sort(), [...BENCHMARK_DATASETS].sort());
  assert.ok(result.estimated_rows_written > 0 && result.estimated_rows_written < 200, `estimate ${result.estimated_rows_written}`);
  assert.deepEqual(await allTables(db), before, 'no rows, search docs, graphs, identity timestamps or import-run audit rows changed');
});

test('partial Benchmarks scopes are rejected before any read or write, including duplicates and mixed scopes', async () => {
  const noDb = { prepare() { throw new Error('partial scope accessed D1'); }, batch() { throw new Error('partial scope wrote D1'); } };
  for (const datasets of [['benchmarks'], ['benchmark-results'], ['benchmarks', 'benchmarks'], ['stocks', 'benchmark-results']]) {
    const result = await runScopedImport(noDb, {}, T0, { datasets, dryRun: true });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'invalid_scope', datasets.join(','));
  }
});

test('the Worker rejects invalid or partial scopes before reading Google Sheets or D1', async (t) => {
  const googleCalls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    googleCalls.push(String(url));
    throw new Error('invalid scope reached Google Sheets');
  });
  const noDb = { prepare() { throw new Error('invalid scope accessed D1'); }, batch() { throw new Error('invalid scope wrote D1'); } };
  for (const datasets of [[], null, 'benchmarks', ['unknown'], ['benchmarks'], ['benchmark-results'], ['benchmarks', 'benchmarks'], ['stocks', 'benchmark-results']]) {
    const result = await importFromWorkbook({ WORKBOOK_ID: 'synthetic-workbook', DB: noDb }, T0, 'synthetic-access-token', null, { datasets, dryRun: true });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'invalid_scope');
  }
  assert.deepEqual(googleCalls, []);
});

test('joint Benchmarks rejects broken foreign keys, duplicate ids and incompatible groups without replacing data or search', async () => {
  const cases = [
    ['foreign key', (v) => editAtlasRow(v, 'benchmark-results', 'result_id', 'res-example-1', { benchmark_id: 'bm-missing' }), /BENCHMARK_ID .* is not in the Benchmarks catalogue/],
    ['duplicate result', (v) => v[resultSpec.tab].push([...v[resultSpec.tab][1]]), /duplicate id "res-example-1"/],
    ['duplicate benchmark', (v) => v[bmSpec.tab].push([...v[bmSpec.tab][1]]), /duplicate id "bm-example-1"/],
    ['incompatible group', (v) => editAtlasRow(v, 'benchmark-results', 'result_id', 'res-example-2', { comparability_group: 'example-group-1' }), /Comparability group example-group-1: mixes/],
    ['dangling dataset', (v) => editAtlasRow(v, 'benchmarks', 'benchmark_id', 'bm-example-1', { related_dataset_ids: 'ds-missing' }), /related dataset ds-missing is not in the Datasets tab/],
    ['missing backlink', (v) => editAtlasRow(v, 'benchmarks', 'benchmark_id', 'bm-example-1', { related_dataset_ids: '' }), /RELATED_DATASET_IDS does not link back to ds-example-1/],
  ];
  for (const [name, mutate, message] of cases) {
    const db = createTestDb();
    assert.equal((await runImport(db, benchmarkBase(), T0, { relationsConfig: config })).ok, true);
    const before = await allTables(db);
    const values = benchmarkBase();
    mutate(values);
    const failedDry = await runScopedImport(db, benchmarkTabs(values), T0 + 60, { datasets: BENCHMARK_DATASETS, dryRun: true });
    assert.equal(failedDry.ok, false, name);
    assert.match(failedDry.error, message, name);
    assert.deepEqual(await allTables(db), before, `${name}: rejected dry run writes nothing`);
    const failed = await runScopedImport(db, benchmarkTabs(values), T0 + 60, { datasets: BENCHMARK_DATASETS });
    assert.equal(failed.ok, false, name);
    assert.match(failed.error, message, name);
    const after = await allTables(db);
    assert.deepEqual({ ...after, import_runs: before.import_runs }, before, `${name}: only the failed-run audit is allowed to change`);
    assert.equal(after.import_runs.length, before.import_runs.length + 1);
    assert.equal(after.import_runs.find((r) => r.id === failed.runId).status, 'failed');
  }
});

// Scoped import of the Software directory (30 Nov 2026, Qualia batch). A new entry is inserted in the middle of the
// software list, in A:C only (as Qualia was, before a section heading), so every later software row moves down while the
// world-model list and the enrichment block H:W stay where they are.
const swSpec = DATASETS_BY_ID.get('software');
const softwareEdited = (values = base(), { at = 3, enrichment = null } = {}) => {
  const tab = values[swSpec.tab].map((r) => [...r]);
  const width = tab[0].length;
  for (let i = 1; i < tab.length; i += 1) while (tab[i].length < width) tab[i].push('');
  const ac = tab.slice(1).map((r) => r.slice(0, 3));
  ac.splice(at - 1, 0, ['Example inserted software', 'https://inserted.example.com/', 'Synthetic inserted software, added by a scoped import']);
  while (tab.length - 1 < ac.length) tab.push(Array(width).fill(''));
  ac.forEach((cells, i) => { tab[i + 1].splice(0, 3, ...cells); });
  if (enrichment) tab[1].splice(7, 16, ...enrichment);
  return { ...values, [swSpec.tab]: tab };
};
const outsideSoftware = async (db) => ({
  rows: await table(db, "SELECT dataset, row_id, position, sheet_row, data, preview_data, snapshot_id FROM premium_rows WHERE dataset <> 'software' ORDER BY dataset, row_id"),
  docs: await table(db, "SELECT scope, dataset, row_id, position, title, subtitle, names, haystack, tags, link FROM search_docs WHERE dataset <> 'software' ORDER BY scope, dataset, row_id"),
  graphs: await table(db, 'SELECT * FROM relation_graphs ORDER BY scope'),
  config: await table(db, 'SELECT * FROM relation_config'),
  identities: await table(db, "SELECT * FROM identity_registry WHERE namespace <> 'software' ORDER BY namespace, natural_key"),
});
const softwareRows = async (db) => (await table(db, "SELECT row_id, position, sheet_row, preview_rank, visibility, data, preview_data FROM premium_rows WHERE dataset = 'software' ORDER BY position"));

test('a scoped Software import ends where a full import ends: one entry added, every identity kept, nothing else touched', async () => {
  const scoped = createTestDb();
  assert.equal((await runImport(scoped, base(), T0, { relationsConfig: config })).ok, true);
  const untouched = await outsideSoftware(scoped);
  const before = await softwareRows(scoped);
  const result = await runScopedImport(scoped, softwareEdited(), T0 + 60, { datasets: ['software'], relationsConfig: config });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.changes.software.added, 1);
  assert.equal(result.changes.software.removed, 0);
  assert.ok(result.changes.software.changed > 0, 'the later software rows moved down');
  assert.equal(result.relations, null, 'no relation graph rebuilt');
  assert.deepEqual(await outsideSoftware(scoped), untouched);
  const after = await softwareRows(scoped);
  const byName = (rows) => new Map(rows.map((r) => { const d = JSON.parse(r.data); return [`${d.list}|${d.name}`, r.row_id]; }));
  const [b, a] = [byName(before), byName(after)];
  for (const [k, id] of b) assert.equal(a.get(k), id, `${k} keeps its id`);
  assert.ok(a.has('software|Example inserted software') && !b.has('software|Example inserted software'));
  // Same rows and search documents as a full import of the same workbook (ids come from each registry: compared apart).
  const full = createTestDb();
  assert.equal((await runImport(full, softwareEdited(), T0 + 60, { relationsConfig: config })).ok, true);
  const noId = (rows) => rows.map(({ row_id, ...r }) => r);
  assert.deepEqual(noId(after), noId(await softwareRows(full)));
  // The document link carries the row id, random per registry: compared apart, as the rows are.
  const docs = async (db) => (await table(db, "SELECT scope, position, title, subtitle, names, haystack, tags, link FROM search_docs WHERE dataset = 'software' ORDER BY scope, position")).map(({ link, ...d }) => ({ ...d, link: link.replace(/sw_[\w-]+$/, 'sw_<id>') }));
  assert.deepEqual(await docs(scoped), await docs(full));
  const links = await table(scoped, "SELECT d.link, r.row_id FROM search_docs d JOIN premium_rows r ON r.dataset = d.dataset AND r.row_id = d.row_id WHERE d.dataset = 'software'");
  assert.ok(links.length && links.every((x) => x.link === `software/${x.row_id}`), 'each document links to its own row');
  assert.equal((await table(scoped, "SELECT row_id FROM search_docs WHERE dataset = 'software' AND scope = 'preview' AND title = 'Example inserted software'")).length, 1, 'public search finds the new entry');
});

test('Software with Benchmarks in one scoped import; its dry run writes nothing; a broken enrichment block stops it', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, base(), T0, { relationsConfig: config })).ok, true);
  const snapshot = async () => ({ rows: await table(db, 'SELECT dataset, row_id, position, data, snapshot_id FROM premium_rows ORDER BY dataset, row_id'), docs: await table(db, 'SELECT * FROM search_docs ORDER BY scope, dataset, row_id'), ids: await table(db, 'SELECT * FROM identity_registry ORDER BY namespace, natural_key'), runs: await table(db, 'SELECT id, status FROM import_runs ORDER BY id') });
  const before = await snapshot();
  const datasets = ['software', 'benchmarks', 'benchmark-results'];
  const dry = await runScopedImport(db, softwareEdited(), T0 + 60, { datasets, relationsConfig: config, dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.deepEqual(Object.keys(dry.changes).sort(), ['benchmark-results', 'benchmarks', 'software']);
  assert.equal(dry.changes.software.added, 1);
  assert.equal(dry.changes.benchmarks.added + dry.changes.benchmarks.changed + dry.changes.benchmarks.removed, 0, 'benchmarks unchanged');
  assert.deepEqual(await snapshot(), before, 'a dry run writes nothing');
  // A row in the enrichment block that names no catalogue entry: the full import's validator stops the scoped one too.
  const bad = Array(16).fill('');
  [bad[0], bad[1], bad[2], bad[3]] = ['swe_0000000000000001', 'software', 'No such entry', 'https://nowhere.example.com/'];
  const failed = await runScopedImport(db, softwareEdited(base(), { enrichment: bad }), T0 + 60, { datasets: ['software'], relationsConfig: config });
  assert.equal(failed.ok, false);
  const { runs: _r, ...beforeData } = before;
  const { runs: _r2, ...afterData } = await snapshot();
  assert.deepEqual(afterData, beforeData, 'nothing changed');
  const run = await runScopedImport(db, softwareEdited(), T0 + 120, { datasets, relationsConfig: config });
  assert.equal(run.ok, true, run.error);
  assert.deepEqual(Object.keys(run.counts).sort(), ['benchmark-results', 'benchmarks', 'software']);
  // Software never joins a partial Benchmarks scope or an unknown one.
  for (const ds of [['software', 'benchmarks'], ['software', 'benchmark-results'], ['software', 'software-benchmarks']]) assert.equal((await runScopedImport(db, softwareEdited(), T0 + 180, { datasets: ds })).error, 'invalid_scope', ds.join(','));
});

// A served pending id is kept (Codex review of the Qualia batch, 30 Nov 2026). Two software rows share one address with
// distinct names (as "Reachy Pollen Robotics" at sheet row 23 and "Reachy" at 128): directoryKey (list and address)
// repeats, so both stay unresolved with pending ids. Inserting a row above the second one (as Qualia did) must keep both
// served ids, matched by a unique (list, name, address), with no identity_registry write and no alias merge.
const REPEAT_URL = 'https://repeat.example.com/app';
const withRepeat = (values, { third = false } = {}) => {
  const tab = values[swSpec.tab].map((r) => [...r]);
  tab[2].splice(0, 3, 'Example repeat A', REPEAT_URL, 'Same address, first name');
  tab[tab.length - 1].splice(0, 3, 'Example repeat B', REPEAT_URL, 'Same address, second name');
  if (third) tab[4].splice(0, 3, 'Example repeat C', REPEAT_URL, 'Same address, third name');
  return { ...values, [swSpec.tab]: tab };
};
const pendingRows = async (db) => (await table(db, "SELECT row_id, sheet_row, data FROM premium_rows WHERE dataset = 'software' AND row_id LIKE 'pending%' ORDER BY position")).map((r) => ({ id: r.row_id, sheet_row: r.sheet_row, name: JSON.parse(r.data).name, status: JSON.parse(r.data).identity_status }));
const registryRows = (db) => table(db, "SELECT namespace, natural_key, id, first_seen FROM identity_registry ORDER BY namespace, natural_key");

test('same address, distinct names: inserting a row above the later one keeps both served pending ids (scoped, full, dry run)', async () => {
  const seed = withRepeat(base());
  const inserted = softwareEdited(withRepeat(base()), { at: 2 });
  const prepare = async () => { const db = createTestDb(); assert.equal((await runImport(db, seed, T0, { relationsConfig: config })).ok, true); return db; };
  const db = await prepare();
  const before = await pendingRows(db);
  assert.deepEqual(before.map((r) => [r.name, r.status]), [['Example repeat A', 'unresolved'], ['Example repeat B', 'unresolved']]);
  assert.ok(before.every((r) => r.id === `pending_software_r${r.sheet_row}_software`), 'served in the sheet-row form');
  const registry = await registryRows(db);
  // Dry run: the plan shows one entry added and none removed, and writes nothing at all.
  const everything = async (x) => ({ rows: await table(x, 'SELECT * FROM premium_rows ORDER BY dataset, row_id'), docs: await table(x, 'SELECT * FROM search_docs ORDER BY scope, dataset, row_id'), ids: await table(x, 'SELECT * FROM identity_registry ORDER BY namespace, natural_key'), runs: await table(x, 'SELECT * FROM import_runs ORDER BY id') });
  const untouched = await everything(db);
  const dry = await runScopedImport(db, inserted, T0 + 60, { datasets: ['software'], relationsConfig: config, dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.deepEqual([dry.changes.software.added, dry.changes.software.removed], [1, 0], 'plan: 1 added, 0 removed');
  assert.deepEqual(await everything(db), untouched, 'the dry run writes nothing');
  // Scoped import: both ids kept although B moved down one row; still unresolved; no registry row added or rewritten.
  const scoped = await runScopedImport(db, inserted, T0 + 60, { datasets: ['software'], relationsConfig: config });
  assert.equal(scoped.ok, true, scoped.error);
  assert.deepEqual([scoped.changes.software.added, scoped.changes.software.removed], [1, 0]);
  const after = await pendingRows(db);
  assert.deepEqual(after.map((r) => [r.id, r.name, r.status]), before.map((r) => [r.id, r.name, r.status]));
  assert.equal(after[1].sheet_row, before[1].sheet_row + 1, 'B did move down one row');
  assert.deepEqual((await registryRows(db)).filter((r) => r.natural_key !== 'software|inserted.example.com'), registry, 'only the inserted entry is registered');
  assert.ok(!(await registryRows(db)).some((r) => r.natural_key === 'software|repeat.example.com/app'), 'the ambiguous address is never registered');
  // Full import of the same workbook on the same database: the same ids and rows as the scoped import.
  const full = await prepare();
  assert.equal((await runImport(full, inserted, T0 + 60, { relationsConfig: config })).ok, true);
  assert.deepEqual(await pendingRows(full), await pendingRows(db), 'scoped and full imports agree');
});

test('kept ids follow a unique (list, name, address); a new repeat or a clash is never given a served id', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, withRepeat(base()), T0, { relationsConfig: config })).ok, true);
  const before = new Map((await pendingRows(db)).map((r) => [r.name, r.id]));
  // A third name at the same address: A and B keep their ids; C, new, takes the sheet-row form.
  const third = await runScopedImport(db, withRepeat(base(), { third: true }), T0 + 60, { datasets: ['software'], relationsConfig: config });
  assert.equal(third.ok, true, third.error);
  const now = await pendingRows(db);
  assert.equal(now.find((r) => r.name === 'Example repeat A').id, before.get('Example repeat A'));
  assert.equal(now.find((r) => r.name === 'Example repeat B').id, before.get('Example repeat B'));
  const c = now.find((r) => r.name === 'Example repeat C');
  assert.equal(c.id, `pending_software_r${c.sheet_row}_software`);
  // A renamed repeat no longer matches: it takes the sheet-row form, never another row's id.
  const renamed = withRepeat(base());
  renamed[swSpec.tab][renamed[swSpec.tab].length - 1][0] = 'Example repeat B renamed';
  const db2 = createTestDb();
  assert.equal((await runImport(db2, withRepeat(base()), T0, { relationsConfig: config })).ok, true);
  const oldB = (await pendingRows(db2)).find((r) => r.name === 'Example repeat B');
  const moved = softwareEdited(renamed, { at: 2 });
  assert.equal((await runScopedImport(db2, moved, T0 + 60, { datasets: ['software'], relationsConfig: config })).ok, true);
  const newB = (await pendingRows(db2)).find((r) => r.name === 'Example repeat B renamed');
  assert.notEqual(newB.id, oldB.id);
  assert.equal(newB.id, `pending_software_r${newB.sheet_row}_software`);
  // The collision case (Codex, 30 Nov 2026): B keeps its old sheet-row id while a new unresolved row now sits on B's
  // old row. The new row gets a fresh suffixed pending id, stays unresolved and is never registered; B keeps its id.
  const db3 = createTestDb();
  assert.equal((await runImport(db3, withRepeat(base()), T0, { relationsConfig: config })).ok, true);
  const keptB = (await pendingRows(db3)).find((r) => r.name === 'Example repeat B');
  const clash = softwareEdited(withRepeat(base()), { at: 2 });
  clash[swSpec.tab][keptB.sheet_row - 1].splice(0, 3, 'Example repeat D', REPEAT_URL, 'Same address, landing on the old row of B');
  const registered = await registryRows(db3);
  for (const mode of ['scoped', 'full']) {
    const x = mode === 'scoped' ? db3 : createTestDb();
    if (mode === 'full') assert.equal((await runImport(x, withRepeat(base()), T0, { relationsConfig: config })).ok, true);
    const r = mode === 'scoped' ? await runScopedImport(x, clash, T0 + 60, { datasets: ['software'], relationsConfig: config }) : await runImport(x, clash, T0 + 60, { relationsConfig: config });
    assert.equal(r.ok, true, r.error);
    const rows = await pendingRows(x);
    const b = rows.find((row) => row.name === 'Example repeat B');
    const d = rows.find((row) => row.name === 'Example repeat D');
    assert.equal(b.id, keptB.id, `${mode}: B keeps ${keptB.id}`);
    assert.equal(d.sheet_row, keptB.sheet_row, `${mode}: D sits on B's old row`);
    assert.equal(d.id, `${keptB.id}_2`, `${mode}: D gets a fresh collision-safe id`);
    assert.equal(d.status, 'unresolved');
    assert.equal(new Set(rows.map((row) => row.id)).size, rows.length, `${mode}: no two rows share an id`);
    assert.ok(!(await registryRows(x)).some((row) => row.natural_key === 'software|repeat.example.com/app'), `${mode}: never registered`);
  }
  assert.deepEqual((await registryRows(db3)).filter((r) => r.natural_key !== 'software|inserted.example.com'), registered, 'no definitive identity created or rewritten');
});

test('pending ids match only the exact (list, name, URL) tuple, and the identity step still reads D1 once per tab', async () => {
  // A URL written differently (trailing slash) is not the same tuple: the row takes the sheet-row form.
  const db = createTestDb();
  assert.equal((await runImport(db, withRepeat(base()), T0, { relationsConfig: config })).ok, true);
  const oldB = (await pendingRows(db)).find((r) => r.name === 'Example repeat B');
  const slash = softwareEdited(withRepeat(base()), { at: 2 });
  const t = slash[swSpec.tab];
  const bRow = t.findIndex((row) => row[0] === 'Example repeat B');
  t[bRow][1] = `${REPEAT_URL}/`;
  assert.equal((await runScopedImport(db, slash, T0 + 60, { datasets: ['software'], relationsConfig: config })).ok, true);
  const newB = (await pendingRows(db)).find((r) => r.name === 'Example repeat B');
  assert.notEqual(newB.id, oldB.id, 'no match from a normalised URL');
  // D1 reads: identity_registry and the served pending rows in one statement per tab, whatever the number of rows.
  const { resolveIdentities } = await import('../src/import/identity.js');
  const counting = (inner) => { const calls = []; return { calls, prepare: (sql) => { calls.push(sql); return inner.prepare(sql); } }; };
  for (const n of [3, 40]) {
    const probe = counting(db);
    const rows = Array.from({ length: n }, (_, i) => ({ sheetRow: i + 2, naturalKey: i % 2 ? `software|dup.example.com/${Math.floor(i / 4)}` : null, data: { list: 'software', name: `Row ${i}`, url: `https://dup.example.com/${Math.floor(i / 4)}` } }));
    await resolveIdentities(probe, 'software', 'sw', rows, T0 + 120);
    // The registry writes are only prepared here (committed later with the rows); the reads are what is counted.
    assert.equal(probe.calls.filter((sql) => /^\s*SELECT/i.test(sql)).length, 1, `${n} rows: one D1 read for the tab, as before`);
    assert.equal(new Set(rows.map((r) => r.id)).size, n, `${n} rows: unique ids`);
  }
});

// Codex review of 61005d0 (30 Nov 2026): an unmatched directory row never recovers a historical id by its position.
test('an unmatched rename or URL change in the same row gets a fresh id; an unchanged second import changes nothing', async () => {
  for (const change of ['name', 'url']) {
    const db = createTestDb();
    assert.equal((await runImport(db, withRepeat(base()), T0, { relationsConfig: config })).ok, true);
    const before = await pendingRows(db);
    const [a, b] = before;
    const edited = withRepeat(base());
    const t = edited[swSpec.tab];
    const row = t.findIndex((r) => r[0] === 'Example repeat B');
    if (change === 'name') t[row][0] = 'Example repeat B renamed';
    else t[row][1] = `${REPEAT_URL}/`; // the same address for directoryKey, not the same written URL
    const r1 = await runScopedImport(db, edited, T0 + 60, { datasets: ['software'], relationsConfig: config });
    assert.equal(r1.ok, true, r1.error);
    const after = await pendingRows(db);
    assert.equal(after.find((x) => x.name === 'Example repeat A').id, a.id, `${change}: A unchanged keeps its id`);
    const moved = after.find((x) => x.sheet_row === b.sheet_row);
    assert.notEqual(moved.id, b.id, `${change}: the changed row does not recover ${b.id} by its position`);
    assert.equal(moved.id, `${b.id}_2`, `${change}: a fresh collision-safe id`);
    assert.equal(moved.status, 'unresolved');
    // Idempotent: the same workbook again keeps every id and changes no row.
    const r2 = await runScopedImport(db, edited, T0 + 120, { datasets: ['software'], relationsConfig: config });
    assert.equal(r2.ok, true, r2.error);
    assert.deepEqual([r2.changes.software.added, r2.changes.software.changed, r2.changes.software.removed], [0, 0, 0], `${change}: nothing changes the second time`);
    assert.deepEqual(await pendingRows(db), after, `${change}: the same ids, including the suffixed one`);
    assert.ok(!(await registryRows(db)).some((x) => x.natural_key === 'software|repeat.example.com/app'), `${change}: never registered`);
  }
});

test('an ambiguous served tuple and an incoming id collision never hand out a reserved id', async () => {
  const { resolveIdentities } = await import('../src/import/identity.js');
  const db = createTestDb();
  // Two served pending rows with the very same (list, name, URL): ambiguous, so neither id can be matched.
  const served = (id, position, sheet) => db.prepare('INSERT INTO premium_rows (dataset, row_id, position, sheet_row, preview_rank, visibility, data, preview_data, snapshot_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind('software', id, position, sheet, position, 'customer', JSON.stringify({ list: 'software', name: 'Twin', url: 'https://twin.example.com/', identity_status: 'unresolved' }), null, 'snap').run();
  await served('pending_software_r5_software', 0, 5);
  await served('pending_software_r9_software', 1, 9);
  const key = 'software|twin.example.com';
  const rows = [
    { sheetRow: 5, naturalKey: key, data: { list: 'software', name: 'Twin', url: 'https://twin.example.com/' } },
    { sheetRow: 6, naturalKey: key, data: { list: 'software', name: 'Twin sibling', url: 'https://twin.example.com/' } },
    // An incoming row that already carries an id (as a row with an id column would): that id is reserved too.
    { sheetRow: 7, id: 'pending_software_r6_software', naturalKey: 'software|other.example.com', data: { list: 'software', name: 'Carries its id', url: 'https://other.example.com/' } },
  ];
  await resolveIdentities(db, 'software', 'sw', rows, T0);
  assert.equal(rows[0].id, 'pending_software_r5_software_2', 'the ambiguous tuple recovers no served id by position');
  assert.equal(rows[1].id, 'pending_software_r6_software_2', 'an id an incoming row carries is never handed out');
  assert.equal(rows[2].id, 'pending_software_r6_software');
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  assert.ok(rows.slice(0, 2).every((r) => r.data.identity_status === 'unresolved'));
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM identity_registry').first()).n, 0, 'no definitive identity');
});

test('pending rows without a directory tuple keep the sheet-row form across unchanged imports (Humanoids, Container handling)', async () => {
  const db = createTestDb();
  const values = base();
  assert.equal((await runImport(db, values, T0, { relationsConfig: config })).ok, true);
  const pendingOf = async () => (await table(db, "SELECT dataset, row_id FROM premium_rows WHERE row_id LIKE 'pending%' AND dataset <> 'software' ORDER BY dataset, row_id")).map((r) => `${r.dataset}:${r.row_id}`);
  const first = await pendingOf();
  assert.ok(first.some((x) => x.startsWith('container-handling:pending_container-handling_r')), 'the fixture has pending rows without a tuple');
  assert.ok(first.every((x) => /_r\d+$/.test(x)), 'sheet-row form, no suffix');
  assert.equal((await runImport(db, values, T0 + 60, { relationsConfig: config })).ok, true);
  assert.deepEqual(await pendingOf(), first, 'a second unchanged full import keeps every id');
  const scoped = await runScopedImport(db, values, T0 + 120, { datasets: ['stocks', 'humanoids'], relationsConfig: config });
  assert.equal(scoped.ok, true, scoped.error);
  assert.deepEqual([scoped.changes.humanoids.added, scoped.changes.humanoids.removed], [0, 0], 'an unchanged scoped Humanoids import adds and removes nothing');
  assert.deepEqual(await pendingOf(), first, 'and keeps every id');
});

// Benchmark-scoped import (30 Nov 2026, Qualia batch, Codex): with benchmark_ids, only those benchmarks and their results
// come from the workbook; every other benchmark and result D1 holds stays as it is, even when the workbook has changed
// them, added new ones (as the separate AA-Robotics batch did) or dropped them. Same overlay for the dry run and the import.
const validScope = validScopedDatasets;
const selectionCase = () => {
  // Workbook after D1: bm-example-1 and its result res-example-1 edited, bm-example-12 replaced by bm-example-13 (new,
  // with res-example-13), and a second new benchmark bm-example-14 (an unrelated batch) taking the row of bm-example-11.
  const values = benchmarksEdited();
  editAtlasRow(values, 'benchmarks', 'benchmark_id', 'bm-example-11', { benchmark_id: 'bm-example-14', name: 'Unrelated batch ZQY', related_dataset_ids: '' });
  editAtlasRow(values, 'benchmark-results', 'result_id', 'res-example-11', { result_id: 'res-example-14', benchmark_id: 'bm-example-14', model: 'Unrelated policy ZQY', comparability_group: 'unrelated-group', value: '12' });
  return values;
};
const bmRows = async (db) => new Map((await table(db, "SELECT dataset, row_id, position, sheet_row, preview_rank, visibility, data, preview_data FROM premium_rows WHERE dataset IN ('benchmarks', 'benchmark-results') ORDER BY dataset, row_id")).map((r) => [`${r.dataset}|${r.row_id}`, r]));
const bmDocs = async (db) => new Map((await table(db, "SELECT scope, dataset, row_id, position, title, subtitle, names, haystack, tags, link FROM search_docs WHERE dataset IN ('benchmarks', 'benchmark-results') ORDER BY scope, dataset, row_id")).map((d) => [`${d.scope}|${d.dataset}|${d.row_id}`, d]));

test('benchmark_ids: only the selected benchmarks and their results come from the workbook; dry run and import agree', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, benchmarkBase(), T0, { relationsConfig: config })).ok, true);
  const rowsBefore = await bmRows(db);
  const docsBefore = await bmDocs(db);
  const outsideBefore = await outsideBenchmarks(db);
  const everything = await allTables(db);
  const opts = { datasets: BENCHMARK_DATASETS, relationsConfig: config, benchmarkIds: ['bm-example-13'] };
  const dry = await runScopedImport(db, selectionCase(), T0 + 60, { ...opts, dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.deepEqual(dry.changes, {
    benchmarks: { added: 1, changed: 0, removed: 0, unchanged: rowsBefore.size - [...rowsBefore.keys()].filter((k) => k.startsWith('benchmark-results|')).length },
    'benchmark-results': { added: 1, changed: 0, removed: 0, unchanged: [...rowsBefore.keys()].filter((k) => k.startsWith('benchmark-results|')).length },
  });
  assert.deepEqual(dry.benchmark_ids, ['bm-example-13']);
  assert.deepEqual(await allTables(db), everything, 'the dry run writes nothing at all');
  const real = await runScopedImport(db, selectionCase(), T0 + 60, opts);
  assert.equal(real.ok, true, real.error);
  assert.deepEqual(real.changes, dry.changes, 'the import does what the dry run planned');
  assert.deepEqual(real.search, dry.search);
  assert.equal(real.estimated_rows_written, dry.estimated_rows_written);
  // Every unselected row and document is exactly as before: the edits to bm-example-1 and res-example-1, the dropped
  // bm-example-12 and the unrelated bm-example-14 never reach D1.
  const rowsAfter = await bmRows(db);
  for (const [k, r] of rowsBefore) assert.deepEqual(rowsAfter.get(k), r, `${k} unchanged`);
  assert.deepEqual([...rowsAfter.keys()].filter((k) => !rowsBefore.has(k)).sort(), ['benchmark-results|res-example-13', 'benchmarks|bm-example-13']);
  for (const id of ['benchmarks|bm-example-14', 'benchmark-results|res-example-14']) assert.ok(!rowsAfter.has(id), `${id} (unselected) not imported`);
  const docsAfter = await bmDocs(db);
  for (const [k, d] of docsBefore) assert.deepEqual(docsAfter.get(k), d, `${k} document unchanged`);
  assert.deepEqual(await outsideBenchmarks(db), outsideBefore, 'every other dataset, identity and graph unchanged');
  // The selected result references its selected benchmark, and the merged atlas still validates.
  const res13 = JSON.parse(rowsAfter.get('benchmark-results|res-example-13').data);
  assert.equal(res13.benchmark_id, 'bm-example-13');
  // The same import again finds nothing to change.
  const again = await runScopedImport(db, selectionCase(), T0 + 120, { ...opts, dryRun: true });
  assert.deepEqual(Object.values(again.changes).map((c) => c.added + c.changed + c.removed), [0, 0]);
});

test('benchmark_ids: an existing benchmark is replaced with exactly its results; a missing id or a broken reference changes nothing', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, benchmarkBase(), T0, { relationsConfig: config })).ok, true);
  const everything = await allTables(db);
  // A requested id absent from the workbook: refused before any write, as a dry run and as an import.
  for (const dryRun of [true, false]) {
    const r = await runScopedImport(db, selectionCase(), T0 + 60, { datasets: BENCHMARK_DATASETS, relationsConfig: config, benchmarkIds: ['bm-example-13', 'bm-not-there'], dryRun });
    assert.equal(r.ok, false);
    assert.match(r.error, /bm-not-there not in the workbook's catalogue/);
    const { import_runs: runsAfter, ...rest } = await allTables(db);
    const { import_runs: runsBefore, ...restBefore } = everything;
    assert.deepEqual(rest, restBefore, `missing id (${dryRun ? 'dry run' : 'import'}): no data written`);
    if (dryRun) assert.deepEqual(runsAfter, runsBefore, 'the dry run does not even log a run');
  }
  // The merged atlas is validated before any write: a selected benchmark with a broken reference stops the import.
  const broken = selectionCase();
  editAtlasRow(broken, 'benchmarks', 'benchmark_id', 'bm-example-13', { related_dataset_ids: 'ds-missing' });
  for (const dryRun of [true, false]) {
    const r = await runScopedImport(db, broken, T0 + 60, { datasets: BENCHMARK_DATASETS, relationsConfig: config, benchmarkIds: ['bm-example-13'], dryRun });
    assert.equal(r.ok, false);
    assert.match(r.error, /^Benchmarks: .*ds-missing/);
    const { import_runs: _a, ...rest } = await allTables(db);
    const { import_runs: _b, ...restBefore } = everything;
    assert.deepEqual(rest, restBefore, 'a broken selection writes no data');
  }
  // Selecting an existing benchmark replaces it and exactly its results; nothing else of the tab changes.
  const sel = await runScopedImport(db, selectionCase(), T0 + 60, { datasets: BENCHMARK_DATASETS, relationsConfig: config, benchmarkIds: ['bm-example-1'] });
  assert.equal(sel.ok, true, sel.error);
  assert.deepEqual([sel.changes.benchmarks.changed, sel.changes.benchmarks.added, sel.changes.benchmarks.removed], [1, 0, 0]);
  assert.deepEqual([sel.changes['benchmark-results'].changed, sel.changes['benchmark-results'].added, sel.changes['benchmark-results'].removed], [1, 0, 0]);
  const name = JSON.parse((await table(db, "SELECT data FROM premium_rows WHERE dataset = 'benchmarks' AND row_id = 'bm-example-1'"))[0].data).name;
  assert.equal(name, 'Scoped benchmark revised ZQX');
  assert.equal((await table(db, "SELECT row_id FROM premium_rows WHERE dataset = 'benchmarks' AND row_id IN ('bm-example-12', 'bm-example-13', 'bm-example-14')")).map((r) => r.row_id).join(), 'bm-example-12', 'unselected: kept, and nothing new');
});

test('benchmark_ids: validated shape, only with both Benchmarks tabs, never with component_ids; the old route is unchanged', async () => {
  const both = ['software', 'benchmarks', 'benchmark-results'];
  assert.equal(validScope(both, null, ['bm-wgo-bench', 'bm-robometerbench', 'bm-roborewardbench']), true);
  assert.equal(validScope(BENCHMARK_DATASETS, null, ['bm-wgo-bench']), true);
  assert.equal(validScope(both, null, null), true, 'without ids: as before');
  assert.equal(validScope(both, null, undefined), true);
  for (const ids of [[], ['bm-a', 'bm-a'], ['BM-A'], ['wgo'], [''], [1], 'bm-a', Array.from({ length: 51 }, (_, i) => `bm-x${i}`)]) assert.equal(validScope(both, null, ids), false, JSON.stringify(ids));
  assert.equal(validScope(['software'], null, ['bm-a']), false, 'not without the Benchmarks tabs');
  assert.equal(validScope(['stocks'], null, ['bm-a']), false);
  assert.equal(validScope(['hardware'], ['CMP-TST-001'], ['bm-a']), false, 'never with component ids');
  const db = createTestDb();
  assert.equal((await runScopedImport(db, benchmarkBase(), T0, { datasets: ['software'], benchmarkIds: ['bm-a'] })).error, 'invalid_scope');
  // The admin route refuses a malformed list and an id list without a scope, before the import runs.
  const calls = [];
  const app = createApp({ db, config: { allowedOrigins: [], adminToken: 'admin-fixture' }, gateway: {}, mailer: {}, importNow: async (t, r, scoped) => { calls.push(scoped); return { ok: true, warnings: [], scope: scoped?.datasets, changes: {}, snapshotId: 's' }; }, clock: () => T0, log: { error() {}, warn() {} } });
  const post = (body) => app(new Request('https://api.test/v1/admin/import', { method: 'POST', headers: { 'x-admin-token': 'admin-fixture', 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  for (const [body, error] of [[{ benchmark_ids: ['bm-a'] }, 'benchmark_ids_require_scope'], [{ datasets: both, benchmark_ids: [] }, 'invalid_benchmark_ids'], [{ datasets: both, benchmark_ids: null }, 'invalid_benchmark_ids'], [{ datasets: both, benchmark_ids: [''] }, 'invalid_benchmark_ids']]) {
    const res = await post(body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal((await res.json()).error, error);
  }
  assert.deepEqual(calls, []);
  const res = await post({ datasets: both, dry_run: true, benchmark_ids: ['bm-wgo-bench'] });
  assert.equal(res.status, 200);
  assert.deepEqual(calls, [{ datasets: both, dryRun: true, componentIds: null, benchmarkIds: ['bm-wgo-bench'] }]);
  assert.deepEqual((await res.json()).benchmark_ids, ['bm-wgo-bench']);
});

// Independent reviewer's checklist (30 Nov 2026).
test('benchmark_ids: a selected result id that D1 serves under an unselected benchmark is refused, with zero writes', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, benchmarkBase(), T0, { relationsConfig: config })).ok, true);
  const everything = await allTables(db);
  const values = selectionCase();
  // res-example-13 (selected, under bm-example-13) is renamed to res-example-2, a result D1 serves under bm-example-2.
  editAtlasRow(values, 'benchmark-results', 'result_id', 'res-example-2', { result_id: 'res-example-2-old' });
  editAtlasRow(values, 'benchmark-results', 'result_id', 'res-example-13', { result_id: 'res-example-2' });
  for (const dryRun of [true, false]) {
    const r = await runScopedImport(db, values, T0 + 60, { datasets: BENCHMARK_DATASETS, relationsConfig: config, benchmarkIds: ['bm-example-13'], dryRun });
    assert.equal(r.ok, false);
    assert.match(r.error, /res-example-2 already served for an unselected benchmark; not replaced/);
    const { import_runs: _a, ...rest } = await allTables(db);
    const { import_runs: _b, ...restBefore } = everything;
    assert.deepEqual(rest, restBefore, `${dryRun ? 'dry run' : 'import'}: the unrelated result is untouched`);
  }
});

test('benchmark_ids: results follow their benchmark_id, never an id prefix; links resolve against the Datasets D1 serves', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, benchmarkBase(), T0, { relationsConfig: config })).ok, true);
  // An unselected result whose id starts like a selected benchmark's results is not taken.
  const values = selectionCase();
  editAtlasRow(values, 'benchmark-results', 'result_id', 'res-example-14', { result_id: 'res-example-13-lookalike' });
  const r = await runScopedImport(db, values, T0 + 60, { datasets: BENCHMARK_DATASETS, relationsConfig: config, benchmarkIds: ['bm-example-13'] });
  assert.equal(r.ok, true, r.error);
  const ids = (await table(db, "SELECT row_id FROM premium_rows WHERE dataset = 'benchmark-results'")).map((x) => x.row_id);
  assert.ok(ids.includes('res-example-13') && !ids.includes('res-example-13-lookalike'));
  // Neither the unselected benchmark nor its results reach search.
  const docs = (await table(db, "SELECT row_id FROM search_docs WHERE dataset IN ('benchmarks', 'benchmark-results')")).map((x) => x.row_id);
  assert.ok(!docs.some((x) => /example-14|lookalike/.test(x)), 'unselected rows are not indexed');
  // A dataset present only in the (newer, unimported) workbook does not satisfy a selected benchmark's link.
  const db2 = createTestDb();
  assert.equal((await runImport(db2, benchmarkBase(), T0, { relationsConfig: config })).ok, true);
  const newer = selectionCase();
  editAtlasRow(newer, 'datasets', 'dataset_id', 'ds-example-2', { dataset_id: 'ds-example-new', related_benchmark_ids: 'bm-example-13' });
  editAtlasRow(newer, 'benchmarks', 'benchmark_id', 'bm-example-13', { related_dataset_ids: 'ds-example-new' });
  const before = await allTables(db2);
  const refused = await runScopedImport(db2, newer, T0 + 60, { datasets: BENCHMARK_DATASETS, relationsConfig: config, benchmarkIds: ['bm-example-13'] });
  assert.equal(refused.ok, false);
  assert.match(refused.error, /ds-example-new/);
  const { import_runs: _a, ...rest } = await allTables(db2);
  const { import_runs: _b, ...restBefore } = before;
  assert.deepEqual(rest, restBefore, 'checked against the Datasets D1 serves; nothing written');
});


test('Other Robots scoped import preserves Components absent from the source and matches full directory normalisation', async () => {
  const db = createTestDb();
  const original = base();
  assert.equal((await runImport(db, original, T0, { relationsConfig: config })).ok, true);
  const before = await table(db, "SELECT * FROM premium_rows WHERE dataset <> 'other-robots' ORDER BY dataset, row_id");
  const beforeDocs = await table(db, "SELECT * FROM search_docs WHERE dataset <> 'other-robots' ORDER BY scope, dataset, row_id");
  const source = structuredClone(original);
  source['Other Robots'].push(['New work robot', 'https://work-robot.example.com/', 'New robot reported by its maker']);
  delete source.Components;
  const beforeAll = await table(db, 'SELECT * FROM premium_rows ORDER BY dataset, row_id');
  const dry = await runScopedImport(db, source, T0 + 60, { datasets: ['other-robots'], dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.equal(dry.changes['other-robots'].added, 1);
  assert.equal(dry.changes['other-robots'].removed, 0);
  assert.deepEqual(await table(db, 'SELECT * FROM premium_rows ORDER BY dataset, row_id'), beforeAll);
  const result = await runScopedImport(db, source, T0 + 60, { datasets: ['other-robots'] });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.changes['other-robots'].added, 1);
  assert.deepEqual(await table(db, "SELECT * FROM premium_rows WHERE dataset <> 'other-robots' ORDER BY dataset, row_id"), before);
  assert.deepEqual(await table(db, "SELECT * FROM search_docs WHERE dataset <> 'other-robots' ORDER BY scope, dataset, row_id"), beforeDocs);
  const full = createTestDb();
  assert.equal((await runImport(full, original, T0, { relationsConfig: config })).ok, true);
  source.Components = original.Components;
  assert.equal((await runImport(full, source, T0 + 60, { relationsConfig: config })).ok, true);
  const directory = async (x) => (await rowsState(x, 'other-robots')).map(({row_id, ...row}) => row).sort((a,b) => a.position - b.position);
  assert.deepEqual(await directory(db), await directory(full), 'independent identity registries yield the same directory values and order');
  const searchable = async (x) => (await docsState(x, 'other-robots')).map(({row_id, link, ...doc}) => doc).sort((a,b) => a.scope.localeCompare(b.scope) || a.position - b.position);
  assert.deepEqual(await searchable(db), await searchable(full));
  const retry = await runScopedImport(db, source, T0 + 120, { datasets: ['other-robots'] });
  assert.equal(retry.ok, true, retry.error);
  assert.deepEqual(retry.changes['other-robots'], { added: 0, changed: 0, removed: 0, unchanged: dry.changes['other-robots'].unchanged + 1 });
});

// Datasets must be imported with their metrics, with all unrelated state preserved.
const dataScope = ['datasets', 'dataset-metrics'];

test('a new benchmark and reciprocal dataset can be imported atomically; dry run and invalid half-scopes write nothing', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, benchmarkBase(), T0, { relationsConfig: config })).ok, true);
  const values = benchmarkBase();
  const append = (id, changes) => {
    const s = DATASETS_BY_ID.get(id);
    values[s.tab].push(values[s.tab][1].map((v, i) => s.fields[i] in changes ? changes[s.fields[i]] : v));
  };
  append('benchmarks', { benchmark_id: 'bm-example-13', name: 'New paired evaluation', related_dataset_ids: 'ds-example-13' });
  append('benchmark-results', { result_id: 'res-example-13', benchmark_id: 'bm-example-13', comparability_group: 'example-new-paired' });
  append('datasets', { dataset_id: 'ds-example-13', name: 'New paired data', related_benchmark_ids: 'bm-example-13' });
  append('dataset-metrics', { metric_id: 'dm-example-13', dataset_id: 'ds-example-13', comparison_group: 'example-new-data' });
  const before = await allTables(db);
  for (const datasets of [BENCHMARK_DATASETS, dataScope]) {
    assert.equal((await runScopedImport(db, values, T0 + 60, { datasets, dryRun: true })).ok, false, 'new reciprocal links cannot be published one half at a time');
  }
  const options = { datasets: [...BENCHMARK_DATASETS, ...dataScope], benchmarkIds: ['bm-example-13'] };
  const dry = await runScopedImport(db, values, T0 + 60, { ...options, dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.deepEqual(await allTables(db), before);
  for (const id of options.datasets) assert.deepEqual(dry.changes[id], { added: 1, changed: 0, removed: 0, unchanged: 12 }, id);
  const applied = await runScopedImport(db, values, T0 + 60, options);
  assert.equal(applied.ok, true, applied.error);
  assert.deepEqual(applied.changes, dry.changes);
  assert.equal(applied.relations, null);
  for (const old of before.premium_rows) {
    // The full unchanged-state checks above cover the dry run; existing row bytes remain identical after apply.
    const now = await db.prepare('SELECT data FROM premium_rows WHERE dataset = ? AND row_id = ?').bind(old.dataset, old.row_id).first();
    assert.equal(now?.data, old.data);
  }
});
const dataTabs = (values) => Object.fromEntries(dataScope.map((id) => {
  const s = DATASETS_BY_ID.get(id); return [s.tab, values[s.tab]];
}));
const dataEdited = () => {
  const values = benchmarkBase();
  editAtlasRow(values, 'datasets', 'dataset_id', 'ds-example-2', { name: 'Revised synthetic dataset' });
  const ds = DATASETS_BY_ID.get('datasets'), ms = DATASETS_BY_ID.get('dataset-metrics');
  const append = (spec, changes) => values[spec.tab].push(values[spec.tab].filter((r) => r.length).at(-1).map((v, i) => changes[spec.fields[i]] ?? v));
  append(ds, { dataset_id: 'ds-example-13', name: 'Added synthetic dataset', related_benchmark_ids: '' });
  append(ms, { metric_id: 'dm-example-13', dataset_id: 'ds-example-13' });
  return values;
};
const outsideData = (db) => Promise.all([
  table(db, "SELECT * FROM premium_rows WHERE dataset NOT IN ('datasets','dataset-metrics') ORDER BY dataset,row_id"),
  table(db, "SELECT * FROM search_docs WHERE dataset NOT IN ('datasets','dataset-metrics') ORDER BY scope,dataset,row_id"),
  table(db, 'SELECT * FROM identity_registry ORDER BY namespace,natural_key'),
  graphs(db),
]);
test('Datasets scope matches the full import, preserves unrelated rows and search, and is idempotent', async () => {
  const db = createTestDb(), full = createTestDb();
  assert.equal((await runImport(db, benchmarkBase(), T0, { relationsConfig: config })).ok, true);
  const before = await outsideData(db);
  const result = await runScopedImport(db, dataTabs(dataEdited()), T0 + 60, { datasets: dataScope });
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(result.changes.datasets, { added: 1, changed: 1, removed: 0, unchanged: 11 });
  assert.deepEqual(result.changes['dataset-metrics'], { added: 1, changed: 0, removed: 0, unchanged: 12 });
  assert.deepEqual(await outsideData(db), before);
  assert.equal((await runImport(full, dataEdited(), T0 + 60, { relationsConfig: config })).ok, true);
  for (const id of dataScope) {
    assert.deepEqual(await rowsState(db, id), await rowsState(full, id));
    assert.deepEqual(await docsState(db, id), await docsState(full, id));
  }
  const repeat = await runScopedImport(db, dataTabs(dataEdited()), T0 + 120, { datasets: dataScope });
  assert.equal(repeat.ok, true, repeat.error);
  assert.equal(repeat.search.upserted, 0);
  assert.equal(repeat.search.deleted, 0);
});
test('Datasets dry run changes no table and partial scopes are rejected before writes', async () => {
  const db = createTestDb();
  await runImport(db, benchmarkBase(), T0, { relationsConfig: config });
  const before = await allTables(db);
  const result = await runScopedImport(db, dataTabs(dataEdited()), T0 + 60, { datasets: dataScope, dryRun: true });
  assert.equal(result.ok, true, result.error);
  assert.ok(result.estimated_rows_written > 0 && result.estimated_rows_written < 300);
  for (const id of dataScope) assert.equal((await runScopedImport(db, {}, T0 + 60, { datasets: [id] })).error, 'invalid_scope');
  assert.deepEqual(await allTables(db), before);
});
test('Datasets scope rejects orphan metrics and invalid or one-way benchmark links', async () => {
  const db = createTestDb();
  await runImport(db, benchmarkBase(), T0, { relationsConfig: config });
  const before = await allTables(db);
  for (const [dataset, field, id, changes] of [
    ['dataset-metrics', 'metric_id', 'dm-example-1', { dataset_id: 'ds-absent' }],
    ['datasets', 'dataset_id', 'ds-example-1', { related_benchmark_ids: '' }],
    ['datasets', 'dataset_id', 'ds-example-2', { related_benchmark_ids: 'bm-absent' }],
  ]) {
    const values = dataEdited(); editAtlasRow(values, dataset, field, id, changes);
    const result = await runScopedImport(db, dataTabs(values), T0 + 60, { datasets: dataScope, dryRun: true });
    assert.equal(result.ok, false);
    assert.match(result.error, /Datasets:|Benchmarks:/);
    assert.deepEqual(await allTables(db), before);
  }
});

test('software-other-robots (7 Dec 2026): the two directory tabs together are a valid scope without ids', async () => {
  const { validScopedDatasets } = await import('../src/import/scoped.js');
  assert.equal(validScopedDatasets(['software', 'other-robots']), true);
  assert.equal(validScopedDatasets(['software', 'other-robots'], ['CMP-RED-003']), false);
});

// Id-selected Datasets (15 Dec 2026): a correction of a served dataset is imported while a new dataset is held back.
test('dataset_ids: only the served datasets named and their metrics change; a held new dataset is never added', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, benchmarkBase(), T0, { relationsConfig: config })).ok, true);
  const values = dataEdited(); // revises ds-example-2, adds ds-example-13 and its metric
  editAtlasRow(values, 'datasets', 'dataset_id', 'ds-example-3', { name: 'Unselected change' });
  const before = await allTables(db), outside = await outsideData(db);
  const options = { datasets: dataScope, datasetIds: ['ds-example-2'] };
  const dry = await runScopedImport(db, values, T0 + 60, { ...options, dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.deepEqual(dry.dataset_ids, ['ds-example-2']);
  assert.deepEqual(dry.changes.datasets, { added: 0, changed: 1, removed: 0, unchanged: 11 });
  assert.deepEqual([dry.changes['dataset-metrics'].added, dry.changes['dataset-metrics'].removed], [0, 0]);
  assert.deepEqual(await allTables(db), before, 'a dry run writes nothing');
  const applied = await runScopedImport(db, values, T0 + 60, options);
  assert.equal(applied.ok, true, applied.error);
  assert.deepEqual(applied.changes, dry.changes);
  assert.deepEqual(await outsideData(db), outside);
  const now = await table(db, "SELECT row_id, position, data FROM premium_rows WHERE dataset = 'datasets' ORDER BY position");
  assert.equal(now.length, 12);
  assert.ok(!now.some((r) => r.row_id === 'ds-example-13'), 'the held dataset is not added');
  assert.equal(JSON.parse(now.find((r) => r.row_id === 'ds-example-2').data).name, 'Revised synthetic dataset');
  for (const r of now.filter((x) => x.row_id !== 'ds-example-2')) assert.equal(r.data, before.premium_rows.find((x) => x.dataset === 'datasets' && x.row_id === r.row_id).data);
  const docs = await table(db, "SELECT row_id FROM search_docs WHERE dataset = 'datasets'");
  assert.ok(!docs.some((d) => d.row_id === 'ds-example-13'));
  const again = await runScopedImport(db, values, T0 + 120, options);
  assert.deepEqual(again.changes.datasets, { added: 0, changed: 0, removed: 0, unchanged: 12 });
});

test('dataset_ids: an unserved or missing dataset, a bad list or another scope stops with nothing written', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, benchmarkBase(), T0, { relationsConfig: config })).ok, true);
  const rows = async () => (await allTables(db)).premium_rows;
  const before = await rows();
  const unserved = await runScopedImport(db, dataEdited(), T0 + 60, { datasets: dataScope, datasetIds: ['ds-example-2', 'ds-example-13'] });
  assert.match(unserved.error, /ds-example-13 not served; an id-selected import never adds a dataset/);
  const gone = await runScopedImport(db, dataEdited(), T0 + 60, { datasets: dataScope, datasetIds: ['ds-not-there'] });
  assert.match(gone.error, /ds-not-there not in the workbook's catalogue; an id-selected import never removes a dataset/);
  const ok = ['ds-a'];
  assert.equal(validScopedDatasets(dataScope, null, null, null, ok), true);
  assert.equal(validScopedDatasets(dataScope), true, 'the datasets scope without ids is unchanged');
  for (const bad of [[], ['ds-a', 'ds-a'], ['bm-a'], [1], 'ds-a', Array.from({ length: 51 }, (_, i) => `ds-${i}`)]) assert.equal(validScopedDatasets(dataScope, null, null, null, bad), false, JSON.stringify(bad));
  for (const datasets of [['software'], [...BENCHMARK_DATASETS, ...dataScope], ['datasets']]) assert.equal(validScopedDatasets(datasets, null, null, null, ok), false, String(datasets));
  assert.equal(validScopedDatasets(dataScope, null, ['bm-a'], null, ok), false);
  assert.equal((await runScopedImport(db, dataEdited(), T0 + 60, { datasets: ['software'], datasetIds: ok })).error, 'invalid_scope');
  assert.deepEqual(await rows(), before);
});

test('dataset_ids: the admin route validates the list and passes it on', async () => {
  const calls = [];
  const app = createApp({ db: createTestDb(), config: { allowedOrigins: [], adminToken: 'admin-fixture' }, gateway: {}, mailer: {}, importNow: async (tk, r, scoped) => { calls.push(scoped); return { ok: true, warnings: [], scope: scoped.datasets, changes: {}, snapshotId: 's', dryRun: true }; }, now: () => T0 });
  const post = (body) => app(new Request('https://api.test/v1/admin/import', { method: 'POST', headers: { 'x-admin-token': 'admin-fixture', 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  for (const [body, error] of [[{ dataset_ids: ['ds-a'] }, 'dataset_ids_require_scope'], [{ datasets: dataScope, dataset_ids: [] }, 'invalid_dataset_ids'], [{ datasets: dataScope, dataset_ids: 'ds-a' }, 'invalid_dataset_ids']]) {
    const res = await post(body);
    assert.deepEqual([res.status, (await res.json()).error], [400, error]);
  }
  assert.deepEqual(calls, []);
  const out = await (await post({ datasets: dataScope, dry_run: true, dataset_ids: ['ds-a'] })).json();
  assert.deepEqual(out.dataset_ids, ['ds-a']);
  assert.deepEqual(calls, [{ datasets: dataScope, dryRun: true, componentIds: null, benchmarkIds: null, datasetIds: ['ds-a'] }]);
});

test('dataset_ids: the workflow requires them for datasets-ids, refuses them elsewhere and probes the Worker before importing', () => {
  const lines = readFileSync(new URL('../../.github/workflows/import-workbook.yml', import.meta.url), 'utf8').split('\n');
  const step = (name) => {
    const runAt = lines.indexOf('        run: |', lines.indexOf(`      - name: ${name}`)), out = [];
    for (const line of lines.slice(runAt + 1)) { if (line.trim() && !line.startsWith('          ')) break; out.push(line.slice(10)); }
    return out.join('\n');
  };
  const inDir = (fn) => { const dir = mkdtempSync(join(tmpdir(), 'wf-ds-')); try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); } };
  const config = (env) => inDir((dir) => {
    mkdirSync(join(dir, 'tools'));
    writeFileSync(join(dir, 'tools', 'relations.mjs'), "console.log(JSON.stringify({ aliases: {}, catalogue: [] }));\n");
    const res = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', step('Relations config from this commit')], { cwd: dir, env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
    const file = join(dir, 'relations-body.json');
    return { status: res.status, stdout: res.stdout, body: existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null };
  });
  const ok = config({ SCOPE: 'datasets-ids', DRY_RUN: 'true', DATASET_IDS: ' ds-a, ds-b-2 ' });
  assert.equal(ok.status, 0, ok.stdout);
  assert.deepEqual([ok.body.datasets, ok.body.dry_run, ok.body.dataset_ids], [dataScope, true, ['ds-a', 'ds-b-2']]);
  for (const DATASET_IDS of ['', ' , ', 'ds-a,ds-a', 'bm-a', 'ds-a;rm -rf /']) assert.equal(config({ SCOPE: 'datasets-ids', DRY_RUN: 'false', DATASET_IDS }).status, 1, `"${DATASET_IDS}" must stop`);
  assert.equal(config({ SCOPE: 'datasets-ids', DRY_RUN: 'false' }).status, 1, 'a missing selector never becomes an import of both tabs');
  for (const SCOPE of ['all', 'datasets', 'benchmarks', 'humanoids-ids']) assert.equal(config({ SCOPE, DRY_RUN: 'false', DATASET_IDS: 'ds-a' }).status, 1, `${SCOPE} refuses dataset ids`);
  const plain = config({ SCOPE: 'datasets', DRY_RUN: 'true' });
  assert.ok(plain.status === 0 && !('dataset_ids' in plain.body), 'the datasets scope is unchanged');

  const curl = `#!/usr/bin/env bash
out=; data=
while [ $# -gt 0 ]; do case "$1" in --output) out="$2"; shift 2;; --data) data="\${2#@}"; shift 2;; --header|--write-out|--max-time|--request) shift 2;; *) shift;; esac; done
if [ -z "$out" ]; then echo '{"value":"synthetic-oidc"}'; exit 0; fi
cat "$data" >> calls.log
if [ "$STUB" = new ] && jq -e '.dataset_ids == []' "$data" > /dev/null; then echo '{"ok":false,"error":"invalid_dataset_ids"}' > "$out"; printf 400; exit 0; fi
echo '{"ok":true}' > "$out"; printf 200
`;
  const body = { datasets: dataScope, dry_run: false, dataset_ids: ['ds-a'] };
  const send = (STUB) => inDir((dir) => {
    mkdirSync(join(dir, 'bin'));
    writeFileSync(join(dir, 'bin', 'curl'), curl, { mode: 0o755 });
    writeFileSync(join(dir, 'relations-body.json'), `${JSON.stringify(body)}\n`);
    const res = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', step('Import into Cloudflare D1')], { cwd: dir, encoding: 'utf8', env: { PATH: `${join(dir, 'bin')}:${process.env.PATH}`, STUB, TARGET: 'test', OPERATION: 'import', GOOGLE_ACCESS_TOKEN: 'synthetic', PLANNER_PREVIEW: 'false', INTAKE_PREVIEW: 'false', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'synthetic', ACTIONS_ID_TOKEN_REQUEST_URL: 'https://token.invalid/?x=1' } });
    return { status: res.status, stdout: res.stdout, calls: readFileSync(join(dir, 'calls.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) };
  });
  const probe = { ...body, dataset_ids: [], dry_run: true };
  const fresh = send('new');
  assert.equal(fresh.status, 0, fresh.stdout);
  assert.deepEqual(fresh.calls, [probe, body]);
  const stale = send('old');
  assert.equal(stale.status, 1);
  assert.match(stale.stdout, /does not read dataset_ids/);
  assert.deepEqual(stale.calls, [probe], 'an older Worker never receives the import');
});

import { hmacSha256Hex } from '../src/crypto.js';
import { installAdmission } from './admission-fixtures.js';
const MAC='fixture-key-of-at-least-32-characters';
test('Worker checks every tab against the generation before the real scoped batch',async t=>{
  const db=createTestDb();
  assert.equal((await runImport(db,base(),T0,{relationsConfig:config})).ok,true);
  await installAdmission(db);
  const tabs=GRAPH_DATASETS.map(id=>DATASETS_BY_ID.get(id).tab);
  const values=edited();
  const env={WORKBOOK_ID:'fixture',IMPORT_ENVIRONMENT:'test',IMPORT_MAC_KEY:MAC,DB:db};
  const tags=await Promise.all(tabs.map(tab=>hmacSha256Hex(MAC,JSON.stringify(['test',2,tab,values[tab]]))));
  const scope={datasets:GRAPH_DATASETS,dryRun:false,generation:2,expectedValues:JSON.stringify(tags)};
  await db.prepare("INSERT INTO import_admission VALUES(2,'test',?,'apply','901','x','x','x',?,'ready',NULL,NULL)").bind(JSON.stringify(GRAPH_DATASETS), scope.expectedValues).run();
  await db.prepare("UPDATE import_admission SET state='pending'").run();
  let changed=-1;
  t.mock.method(globalThis,'fetch',async()=>Response.json({valueRanges:tabs.map((tab,i)=>({values:i===changed?[]:values[tab]}))}));
  const run=()=>importFromWorkbook(env,T0+1,'fixture',config,scope);
  for (changed=0;changed<tabs.length;changed++) assert.equal((await run()).error,'workbook_snapshot_mismatch');
  const result=await run();
  assert.equal(result.ok,true,result.error);
  assert.deepEqual(await db.prepare('SELECT state,import_id FROM import_admission').first(),{state:'committed',import_id:result.runId});
});
test('the real importer beside the guard: another scope commits, the Atlas without a reservation writes nothing', async () => {
  const db = createTestDb();
  assert.equal((await runImport(db, base(), T0, { relationsConfig: config })).ok, true);
  await installAdmission(db);
  const free = await runScopedImport(db, base(), T0 + 1, { datasets: ['stocks'] });
  assert.equal(free.ok, true, free.error);
  assert.equal((await db.prepare('SELECT status FROM import_runs WHERE id=?').bind(free.runId).first()).status, 'succeeded');
  const rows = () => db.prepare("SELECT dataset,row_id,data FROM premium_rows ORDER BY dataset,row_id").all().then((r) => r.results);
  const before = await rows();
  await assert.rejects(runScopedImport(db, edited(), T0 + 2, { datasets: GRAPH_DATASETS, relationsConfig: config }), /stale import/);
  await assert.rejects(runImport(db, edited(), T0 + 3, { relationsConfig: config }), /stale import/, 'a full import in flight');
  assert.deepEqual(await rows(), before);
});
