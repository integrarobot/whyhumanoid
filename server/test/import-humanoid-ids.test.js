// Id-selected Humanoids import (7 Dec 2026, Optimus history; server/src/import/scoped.js, validHumanoidIds). Synthetic
// rows only. Only the selected catalogue rows come from the workbook, replaced in place; every other stored row, search
// document, identity, graph and dataset stays exactly as D1 holds it, whatever else the workbook's Humanoids tab says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { T0, createTestDb, fixtureWorkbook } from './helpers.js';
import { DATASETS_BY_ID } from '../src/datasets.js';
import { runImport } from '../src/import/run.js';
import { runScopedImport, validScopedDatasets } from '../src/import/scoped.js';
import { createApp } from '../src/app.js';
import { importFromWorkbook } from '../src/worker.js';

const spec = DATASETS_BY_ID.get('humanoids');
const H = spec.headers;
const FIELD = 'Height (cm)';
const table = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
const humRows = (db) => table(db, "SELECT row_id, position, sheet_row, preview_rank, visibility, data, preview_data, snapshot_id FROM premium_rows WHERE dataset = 'humanoids' ORDER BY position");
const humDocs = (db) => table(db, "SELECT scope, row_id, position, title, subtitle, names, haystack, tags, link FROM search_docs WHERE dataset = 'humanoids' ORDER BY scope, row_id");
const registry = (db) => table(db, "SELECT namespace, natural_key, id, aliases, first_seen, last_seen FROM identity_registry WHERE namespace = 'humanoids' ORDER BY natural_key");
const outside = async (db) => ({
  rows: await table(db, "SELECT dataset, row_id, position, sheet_row, preview_rank, visibility, data, preview_data, snapshot_id FROM premium_rows WHERE dataset <> 'humanoids' ORDER BY dataset, row_id"),
  docs: await table(db, "SELECT scope, dataset, row_id, position, title, subtitle, names, haystack, tags, link FROM search_docs WHERE dataset <> 'humanoids' ORDER BY scope, dataset, row_id"),
  graphs: await table(db, 'SELECT * FROM relation_graphs ORDER BY scope'),
  config: await table(db, 'SELECT * FROM relation_config'),
  identities: await table(db, "SELECT * FROM identity_registry WHERE namespace <> 'humanoids' ORDER BY namespace, natural_key"),
});
const everything = async (db) => ({ rows: await humRows(db), docs: await humDocs(db), registry: await registry(db), outside: await outside(db), runs: await table(db, 'SELECT id, status FROM import_runs ORDER BY id') });
const content = (r) => ({ row_id: r.row_id, position: r.position, sheet_row: r.sheet_row, preview_rank: r.preview_rank, visibility: r.visibility, data: r.data, preview_data: r.preview_data });

// A served database, and the catalogue id of robot i (its page is its natural key).
async function seeded() {
  const db = createTestDb();
  assert.equal((await runImport(db, fixtureWorkbook({ rowsPerTab: 12 }), T0)).ok, true);
  const reg = await registry(db);
  const idOf = (i) => reg.find((r) => r.natural_key === `web|example.com/robots/${i}`).id;
  return { db, idOf };
}
// The workbook with edits: rows keyed by robot number, each a map of header to value; null deletes the row; 'new' adds one.
function workbook(edits = {}) {
  const values = fixtureWorkbook({ rowsPerTab: 12 });
  let tab = values[spec.tab].map((r) => [...r]);
  const numberOf = (r) => { const m = /^Example Robot (\d+)$/.exec(r[H.indexOf('Robot')] ?? ''); return m ? Number(m[1]) : null; };
  tab = tab.flatMap((r) => {
    const n = numberOf(r);
    if (n === null || !(n in edits)) return [r];
    if (edits[n] === null) return [];
    return [r.map((v, i) => (H[i] in edits[n] ? edits[n][H[i]] : v))];
  });
  if (edits.new) tab.splice(2, 0, H.map((f) => ({ Lab: 'Example Labs 77', Robot: 'Example Robot 77', Web: 'https://example.com/robots/77' }[f] ?? `fx ${f} 77`)));
  return { ...values, [spec.tab]: tab };
}
// The selected robot changes; around it the workbook also edits, deletes, inserts and duplicates other rows.
const noisy = () => workbook({ 5: { [FIELD]: '173 (selected, reviewed)' }, 3: { [FIELD]: 'unselected change' }, 8: null, new: true });

test('humanoid_ids: only the selected row is replaced in place; every unselected row, document, identity and dataset is kept byte for byte', async () => {
  const { db, idOf } = await seeded();
  const target = idOf(5);
  const before = await everything(db);
  const result = await runScopedImport(db, noisy(), T0 + 60, { datasets: ['humanoids'], humanoidIds: [target] });
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(result.changes.humanoids, { added: 0, changed: 1, removed: 0, unchanged: before.rows.length - 1 });
  assert.deepEqual(result.identities, { inserted: 0, updated: 1 });
  assert.deepEqual(result.humanoid_ids, [target]);
  assert.equal(result.humanoid_rows.length, 1);
  assert.equal(result.humanoid_rows[0].id, target);
  assert.ok(result.humanoid_rows[0].fields_changed.includes(FIELD), JSON.stringify(result.humanoid_rows));

  const after = await everything(db);
  assert.deepEqual(after.outside, before.outside, 'other datasets, their documents, graphs, relations config and identities untouched');
  assert.equal(after.rows.length, before.rows.length, 'no row added (robot 77) or removed (robot 8)');
  for (const [i, r] of before.rows.entries()) {
    const a = after.rows[i];
    assert.equal(a.row_id, r.row_id, 'order kept');
    if (r.row_id === target) {
      assert.deepEqual([a.position, a.preview_rank, a.visibility], [r.position, r.preview_rank, r.visibility], 'selected keeps its id, position and rank');
      assert.equal(JSON.parse(a.data)[FIELD], '173 (selected, reviewed)');
    } else {
      assert.deepEqual(content(a), content(r), `${r.row_id} keeps its stored bytes (including robot 3's unselected edit not applied)`);
    }
  }
  assert.deepEqual([...new Set(after.rows.map((r) => r.snapshot_id))], [new Date((T0 + 60) * 1000).toISOString()], 'one snapshot for the whole tab, as the evidence service requires');
  const docsBefore = before.docs.filter((d) => d.row_id !== target);
  assert.deepEqual(after.docs.filter((d) => d.row_id !== target), docsBefore, 'unselected search documents untouched');
  assert.ok(after.docs.filter((d) => d.row_id === target).length === before.docs.filter((d) => d.row_id === target).length);
  for (const [i, r] of before.registry.entries()) {
    if (r.id === target) assert.deepEqual({ ...after.registry[i], last_seen: null }, { ...r, last_seen: null });
    else assert.deepEqual(after.registry[i], r, `${r.natural_key}: registry untouched`);
  }
  assert.equal(after.registry.find((r) => r.id === target).last_seen, T0 + 60);
  const [run] = await table(db, 'SELECT status, counts FROM import_runs ORDER BY started_at DESC LIMIT 1');
  assert.equal(run.status, 'succeeded');
});

test('humanoid_ids: the dry run reports the same plan and writes nothing; an unchanged selection rewrites no row or document', async () => {
  const { db, idOf } = await seeded();
  const target = idOf(5);
  const before = await everything(db);
  const dry = await runScopedImport(db, noisy(), T0 + 60, { datasets: ['humanoids'], humanoidIds: [target], dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.equal(dry.dryRun, true);
  assert.deepEqual(dry.changes.humanoids, { added: 0, changed: 1, removed: 0, unchanged: before.rows.length - 1 });
  assert.deepEqual(dry.identities, { inserted: 0, updated: 1 });
  assert.ok(dry.estimated_rows_written < 60, `estimate ${dry.estimated_rows_written}`);
  assert.deepEqual(await everything(db), before, 'a dry run writes nothing, not even import_runs or last_seen');
  const same = await runScopedImport(db, workbook({ 3: { [FIELD]: 'unselected change' } }), T0 + 60, { datasets: ['humanoids'], humanoidIds: [target] });
  assert.equal(same.ok, true, same.error);
  assert.deepEqual(same.changes.humanoids, { added: 0, changed: 0, removed: 0, unchanged: before.rows.length });
  assert.deepEqual(same.search, { upserted: 0, deleted: 0, unchanged: 2 });
  assert.deepEqual(same.humanoid_rows[0].fields_changed, []);
});

test('humanoid_ids: unknown, wrong-category, unserved, missing or ambiguous ids stop the import with zero writes', async () => {
  const { db, idOf } = await seeded();
  const target = idOf(5);
  const [otherNs] = await table(db, "SELECT id FROM identity_registry WHERE namespace <> 'humanoids' AND id LIKE '%' LIMIT 1");
  const before = await everything(db);
  const cases = [
    [noisy(), ['hum_AAAAAAAAAAAAAAAA'], /hum_AAAAAAAAAAAAAAAA is not a registered Humanoids id/],
    [workbook({ 5: null }), [target], /is not in the workbook's Humanoids tab; an id-selected import never removes a row/],
    [workbook({ 6: { Web: 'https://example.com/robots/5' } }), [target], /natural key repeats/],
    [noisy(), [target, idOf(8)], /not in the workbook's Humanoids tab/],
  ];
  for (const [values, humanoidIds, message] of cases) {
    const r = await runScopedImport(db, values, T0 + 60, { datasets: ['humanoids'], humanoidIds });
    assert.equal(r.ok, false, JSON.stringify(humanoidIds));
    assert.match(r.error, message);
  }
  // A registered id that D1 no longer serves is never added back.
  await db.prepare("DELETE FROM premium_rows WHERE dataset = 'humanoids' AND row_id = ?").bind(idOf(9)).run();
  const unserved = await runScopedImport(db, noisy(), T0 + 60, { datasets: ['humanoids'], humanoidIds: [idOf(9)], dryRun: true });
  assert.match(unserved.error, /is not served in Humanoids; an id-selected import never adds a row/);
  await db.prepare("DELETE FROM import_runs WHERE status = 'failed'").run();
  // Malformed or wrong-category ids are refused before any read.
  for (const humanoidIds of [[], [''], ['hum_short'], [target, target], [otherNs?.id ?? 'int_fx1'], ['pending_humanoids_r0'], ['pending_humanoids_r5x'], ['pending_software_r5'], ['CMP-RED-003'], 'hum_AAAAAAAAAAAAAAAA', [1], Array.from({ length: 21 }, (_, i) => `hum_${String(i).padStart(16, 'A')}`)]) {
    assert.equal(validScopedDatasets(['humanoids'], null, null, humanoidIds), false, JSON.stringify(humanoidIds));
    assert.equal((await runScopedImport(db, noisy(), T0 + 60, { datasets: ['humanoids'], humanoidIds })).error, 'invalid_scope');
  }
  const kept = await everything(db);
  assert.deepEqual(kept.outside, before.outside);
  assert.deepEqual(kept.registry, before.registry, 'no identity written by a refused import');
  assert.deepEqual(kept.rows, before.rows.filter((r) => r.row_id !== idOf(9)), 'only the test deletion above changed the rows');
});

test('humanoid_ids: only with the Humanoids tab alone; existing scopes and the route without ids are unchanged', async () => {
  const id = 'hum_1duoLD2yt48taF5T';
  assert.equal(validScopedDatasets(['humanoids'], null, null, [id]), true);
  assert.equal(validScopedDatasets(['humanoids'], null, null, ['hum_a-b_cdefghijklmn']), true, 'base64url ids are catalogue ids');
  assert.equal(validScopedDatasets(['stocks', 'humanoids'], null, null, [id]), false, 'never with another tab');
  assert.equal(validScopedDatasets(['humanoids', 'software', 'other-robots', 'deployments', 'entities', 'evidence-links'], null, null, [id]), false);
  assert.equal(validScopedDatasets(['hardware'], ['CMP-RED-003'], null, [id]), false);
  assert.equal(validScopedDatasets(['humanoids'], ['CMP-RED-003'], null, [id]), false);
  assert.equal(validScopedDatasets(['benchmarks', 'benchmark-results'], null, ['bm-a'], [id]), false);
  for (const datasets of [['humanoids'], ['stocks', 'humanoids'], ['stocks', 'humanoids', 'integrators']]) {
    assert.equal(validScopedDatasets(datasets), true, `${datasets} without ids: as before`);
    assert.equal(validScopedDatasets(datasets, null, null, null), true);
  }
});

test('humanoid_ids: the admin route validates the list, passes it on and the Worker refuses a bad selection before any read', async (t) => {
  const db = createTestDb();
  const calls = [];
  const app = createApp({ db, config: { allowedOrigins: [], adminToken: 'admin-fixture' }, gateway: {}, mailer: {}, importNow: async (tk, r, scoped) => { calls.push(scoped); return { ok: true, warnings: [], scope: scoped?.datasets, changes: {}, snapshotId: 's', humanoid_rows: [{ id: 'hum_1duoLD2yt48taF5T', fields_changed: [FIELD] }] }; }, clock: () => T0, log: { error() {}, warn() {} } });
  const post = (body) => app(new Request('https://api.test/v1/admin/import', { method: 'POST', headers: { 'x-admin-token': 'admin-fixture', 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  for (const [body, error] of [[{ humanoid_ids: ['hum_1duoLD2yt48taF5T'] }, 'humanoid_ids_require_scope'], [{ datasets: ['humanoids'], humanoid_ids: [] }, 'invalid_humanoid_ids'], [{ datasets: ['humanoids'], humanoid_ids: null }, 'invalid_humanoid_ids'], [{ datasets: ['humanoids'], humanoid_ids: 'hum_1duoLD2yt48taF5T' }, 'invalid_humanoid_ids'], [{ datasets: ['humanoids'], humanoid_ids: [''] }, 'invalid_humanoid_ids']]) {
    const res = await post(body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal((await res.json()).error, error);
  }
  assert.deepEqual(calls, []);
  const res = await post({ datasets: ['humanoids'], dry_run: true, humanoid_ids: ['hum_1duoLD2yt48taF5T'] });
  assert.equal(res.status, 200);
  assert.deepEqual(calls, [{ datasets: ['humanoids'], dryRun: true, componentIds: null, benchmarkIds: null, humanoidIds: ['hum_1duoLD2yt48taF5T'] }]);
  const out = await res.json();
  assert.deepEqual([out.humanoid_ids, out.humanoid_rows[0].fields_changed], [['hum_1duoLD2yt48taF5T'], [FIELD]]);
  await post({ datasets: ['stocks', 'humanoids'], dry_run: true });
  assert.ok(!('humanoidIds' in calls[1]), 'a scope without ids sends no selection');

  const googleCalls = [];
  t.mock.method(globalThis, 'fetch', async (url) => { googleCalls.push(String(url)); throw new Error('invalid selection reached Google Sheets'); });
  const noDb = { prepare() { throw new Error('invalid selection accessed D1'); }, batch() { throw new Error('invalid selection wrote D1'); } };
  for (const scoped of [{ datasets: ['humanoids'], humanoidIds: [] }, { datasets: ['stocks', 'humanoids'], humanoidIds: ['hum_1duoLD2yt48taF5T'] }, { datasets: ['humanoids'], humanoidIds: ['sw_1duoLD2yt48taF5T'] }]) {
    const result = await importFromWorkbook({ WORKBOOK_ID: 'synthetic-workbook', DB: noDb }, T0, 'synthetic-access-token', null, { ...scoped, dryRun: true });
    assert.deepEqual([result.ok, result.error], [false, 'invalid_scope']);
  }
  assert.deepEqual(googleCalls, []);
});

test('humanoid_ids: the workflow requires ids for humanoids-ids, refuses them elsewhere and never falls back to a full import', () => {
  const lines = readFileSync(new URL('../../.github/workflows/import-workbook.yml', import.meta.url), 'utf8').split('\n');
  const at = lines.indexOf('      - name: Relations config from this commit');
  const runAt = lines.indexOf('        run: |', at);
  const script = [];
  for (const line of lines.slice(runAt + 1)) {
    if (line.trim() && !line.startsWith('          ')) break;
    script.push(line.slice(10));
  }
  const body = script.join('\n');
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
  for (const dry of ['true', 'false']) {
    const ok = run({ SCOPE: 'humanoids-ids', DRY_RUN: dry, HUMANOID_IDS: ' hum_1duoLD2yt48taF5T ' });
    assert.equal(ok.status, 0, ok.stdout);
    assert.deepEqual([ok.body.datasets, ok.body.dry_run, ok.body.humanoid_ids], [['humanoids'], dry === 'true', ['hum_1duoLD2yt48taF5T']]);
    assert.ok(!('component_ids' in ok.body) && !('benchmark_ids' in ok.body));
  }
  const pendingOk = run({ SCOPE: 'humanoids-ids', DRY_RUN: 'true', HUMANOID_IDS: 'pending_humanoids_r58,hum_1duoLD2yt48taF5T' });
  assert.deepEqual(pendingOk.body?.humanoid_ids, ['pending_humanoids_r58', 'hum_1duoLD2yt48taF5T'], pendingOk.stdout);
  const newOk = run({ SCOPE: 'humanoids-ids', DRY_RUN: 'true', HUMANOID_IDS: 'web|example.com/robots/91, web|example.org' });
  assert.deepEqual(newOk.body?.humanoid_ids, ['web|example.com/robots/91', 'web|example.org'], newOk.stdout);
  for (const HUMANOID_IDS of ['', 'web|', 'web|a|b', 'https://example.com/robots/91', ' , ', 'pending_humanoids_r0', 'pending_software_r58', 'hum_1duoLD2yt48taF5T,hum_1duoLD2yt48taF5T', 'hum_short', 'sw_1duoLD2yt48taF5T', 'hum_1duoLD2yt48taF5T;rm -rf /', Array.from({ length: 21 }, (_, i) => `hum_${String(i).padStart(16, 'A')}`).join(',')]) {
    const r = run({ SCOPE: 'humanoids-ids', DRY_RUN: 'true', HUMANOID_IDS });
    assert.equal(r.status, 1, `"${HUMANOID_IDS}" must stop`);
    assert.equal(r.body?.humanoid_ids, undefined);
  }
  for (const r of [run({ SCOPE: 'humanoids-ids', DRY_RUN: 'false' }), run({ SCOPE: 'humanoids-ids', DRY_RUN: 'false', HUMANOID_IDS: '' })]) {
    assert.equal(r.status, 1, 'a missing selector never becomes an import of the whole tab');
  }
  for (const SCOPE of ['all', 'stocks-humanoids', 'stocks-humanoids-integrators', 'newsletter-catalogue', 'components']) {
    assert.equal(run({ SCOPE, DRY_RUN: 'false', HUMANOID_IDS: 'hum_1duoLD2yt48taF5T' }).status, 1, `${SCOPE} refuses humanoid ids`);
  }
  const old = run({ SCOPE: 'stocks-humanoids', DRY_RUN: 'true' });
  assert.equal(old.status, 0, old.stdout);
  assert.ok(!('humanoid_ids' in old.body), 'stocks-humanoids is unchanged');
  assert.equal(run({ SCOPE: 'humanoids', DRY_RUN: 'true' }).status, 1, 'there is still no whole-tab humanoids scope in the workflow');
});

test('humanoid_ids: the import step sends nothing to a Worker that does not read the selector (probe first)', () => {
  const lines = readFileSync(new URL('../../.github/workflows/import-workbook.yml', import.meta.url), 'utf8').split('\n');
  const at = lines.indexOf('      - name: Import into Cloudflare D1');
  const runAt = lines.indexOf('        run: |', at);
  const script = [];
  for (const line of lines.slice(runAt + 1)) {
    if (line.trim() && !line.startsWith('          ')) break;
    script.push(line.slice(10));
  }
  // A stub curl: the OIDC request gets a token; an import request is logged and answered as a Worker that reads
  // humanoid_ids (new) or one that ignores it (old) would answer.
  const curl = `#!/usr/bin/env bash
out=; data=; url=
while [ $# -gt 0 ]; do case "$1" in --output) out="$2"; shift 2;; --data) data="\${2#@}"; shift 2;; --header|--write-out|--max-time|--request) shift 2;; -*) shift;; *) url="$1"; shift;; esac; done
if [ -z "$out" ]; then echo '{"value":"synthetic-oidc"}'; exit 0; fi
printf '%s %s\\n' "$url" "$(cat "$data")" >> calls.log
if [ "$STUB" = new ] && jq -e '.humanoid_ids == []' "$data" > /dev/null; then echo '{"ok":false,"error":"invalid_humanoid_ids"}' > "$out"; printf 400; exit 0; fi
echo '{"ok":true,"dry_run":true}' > "$out"; printf 200
`;
  const run = (STUB, body) => {
    const dir = mkdtempSync(join(tmpdir(), 'wf-import-'));
    mkdirSync(join(dir, 'bin'));
    writeFileSync(join(dir, 'bin', 'curl'), curl, { mode: 0o755 });
    writeFileSync(join(dir, 'relations-body.json'), JSON.stringify(body));
    const res = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script.join('\n')], { cwd: dir, encoding: 'utf8', env: {
      PATH: `${join(dir, 'bin')}:${process.env.PATH}`, STUB, TARGET: 'test', OPERATION: 'import', GOOGLE_ACCESS_TOKEN: 'synthetic-google', PLANNER_PREVIEW: 'false', INTAKE_PREVIEW: 'false',
      ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'synthetic', ACTIONS_ID_TOKEN_REQUEST_URL: 'https://token.invalid/?x=1' } });
    const calls = existsSync(join(dir, 'calls.log')) ? readFileSync(join(dir, 'calls.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l.slice(l.indexOf(' ') + 1))) : [];
    rmSync(dir, { recursive: true, force: true });
    return { status: res.status, stdout: res.stdout, calls };
  };
  const body = { datasets: ['humanoids'], dry_run: false, humanoid_ids: ['hum_1duoLD2yt48taF5T'] };
  const fresh = run('new', body);
  assert.equal(fresh.status, 0, fresh.stdout);
  assert.deepEqual(fresh.calls, [{ ...body, humanoid_ids: [], dry_run: true }, body], 'probe (empty selector, dry run), then the request as asked');
  const stale = run('old', body);
  assert.equal(stale.status, 1);
  assert.match(stale.stdout, /does not read humanoid_ids/);
  assert.deepEqual(stale.calls, [{ ...body, humanoid_ids: [], dry_run: true }], 'an older Worker receives only the dry-run probe, never the apply');
  const other = run('old', { datasets: ['stocks', 'humanoids'], dry_run: true });
  assert.equal(other.status, 0, other.stdout);
  assert.equal(other.calls.length, 1, 'other scopes send one request, without a probe');
});

// A served row without an identity of its own (15 Dec 2026): robots 3 and 4 share one page and robot 6 has none.
const SHARED = { 3: { Web: 'https://example.com/shared' }, 4: { Web: 'https://example.com/shared' }, 6: { Web: '' } };
async function unresolvedSeed() {
  const db = createTestDb();
  assert.equal((await runImport(db, workbook(SHARED), T0)).ok, true);
  const served = await humRows(db);
  const idOf = (n) => served.find((r) => JSON.parse(r.data).Robot === `Example Robot ${n}`).row_id;
  return { db, idOf };
}
const withShared = (edits = {}) => workbook(Object.fromEntries([...new Set([...Object.keys(SHARED), ...Object.keys(edits)])].map((n) => [n, edits[n] === null ? null : n === 'new' ? edits.new : { ...SHARED[n], ...edits[n] }])));

test('humanoid_ids: a served unresolved row is refreshed in place, stays unresolved and writes no identity', async () => {
  const { db, idOf } = await unresolvedSeed();
  const ids = [idOf(3), idOf(6)];
  for (const id of ids) assert.match(id, /^pending_humanoids_r\d+$/);
  const before = await everything(db);
  const values = withShared({ 3: { [FIELD]: '173 (reviewed)' }, 4: { [FIELD]: 'unselected change' }, 6: { [FIELD]: '160 (reviewed)' } });
  const dry = await runScopedImport(db, values, T0 + 60, { datasets: ['humanoids'], humanoidIds: ids, dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.deepEqual(await everything(db), before, 'a dry run writes nothing');
  const r = await runScopedImport(db, values, T0 + 60, { datasets: ['humanoids'], humanoidIds: ids });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.changes.humanoids, { added: 0, changed: 2, removed: 0, unchanged: before.rows.length - 2 });
  assert.deepEqual(r.identities, { inserted: 0, updated: 0 });
  const after = await everything(db);
  assert.deepEqual(after.registry, before.registry);
  assert.deepEqual(after.outside, before.outside);
  assert.deepEqual(after.rows.map((x) => [x.row_id, x.position]), before.rows.map((x) => [x.row_id, x.position]));
  for (const [i, b] of before.rows.entries()) {
    if (!ids.includes(b.row_id)) { assert.deepEqual(content(after.rows[i]), content(b)); continue; }
    const d = JSON.parse(after.rows[i].data);
    assert.match(d[FIELD], /reviewed/);
    assert.equal(d.identity_status, 'unresolved');
  }
});

test('humanoid_ids: an unresolved row is refused when it moved, was renamed, repeats, is not served or has the page of another id', async () => {
  const { db, idOf } = await unresolvedSeed();
  const id = idOf(3);
  const before = await everything(db);
  const cases = [
    [withShared({ new: true }), id, /no longer holds .*never matched by position alone/],
    [withShared({ 3: { Robot: 'Renamed Robot' } }), id, /no longer holds/],
    [withShared({ 9: { Lab: 'Example Labs 3', Robot: 'Example Robot 3' } }), id, /repeats; identity unresolved/],
    [withShared({ 3: { Web: 'https://example.com/robots/5' }, 5: { Web: 'https://example.com/robots/moved' } }), id, /already identifies another Humanoids id/],
    [withShared(), 'pending_humanoids_r999', /not served in Humanoids; an id-selected import never adds a row/],
  ];
  for (const [values, hid, message] of cases) {
    const r = await runScopedImport(db, values, T0 + 60, { datasets: ['humanoids'], humanoidIds: [hid] });
    assert.equal(r.ok, false, String(message));
    assert.match(r.error, message);
  }
  const after = await everything(db);
  assert.deepEqual([after.rows, after.docs, after.registry, after.outside], [before.rows, before.docs, before.registry, before.outside]);
  // A new page of its own does not allocate an identity here: the row is refreshed under the id it is served with.
  const own = await runScopedImport(db, withShared({ 3: { Web: 'https://example.com/robots/own-page' } }), T0 + 60, { datasets: ['humanoids'], humanoidIds: [id] });
  assert.equal(own.ok, true, own.error);
  assert.deepEqual(own.identities, { inserted: 0, updated: 0 });
  assert.deepEqual(await registry(db), before.registry);
  assert.equal(JSON.parse((await humRows(db)).find((r) => r.row_id === id).data).identity_status, 'unresolved');
});

test('humanoid_ids: a robot whose page changed keeps its id and the registry key follows the page; any doubt is refused', async () => {
  const { db, idOf } = await seeded();
  const id = idOf(5);
  const before = await everything(db);
  const moved = { 5: { Web: 'https://example.com/robots/five-new-page', [FIELD]: '173 (reviewed)' } };
  const refused = [
    [workbook({ 5: { Web: '' } }), /missing, shared or already identifies another id/],
    [workbook({ 5: { Web: 'https://example.com/robots/6' } }), /missing, shared or already identifies another id/],
    [workbook({ 5: { Web: 'https://example.com/robots/6' }, 6: null }), /missing, shared or already identifies another id/],
    [workbook({ ...moved, 9: { Lab: 'Example Labs 5', Robot: 'Example Robot 5' } }), /repeats; identity unresolved/],
    [workbook({ 5: { Web: 'https://example.com/robots/five-new-page', Robot: 'Renamed Robot' } }), /not in the workbook's Humanoids tab/],
  ];
  for (const [values, message] of refused) {
    const r = await runScopedImport(db, values, T0 + 60, { datasets: ['humanoids'], humanoidIds: [id] });
    assert.equal(r.ok, false, String(message));
    assert.match(r.error, message);
  }
  assert.deepEqual((await everything(db)).rows, before.rows);
  assert.deepEqual(await registry(db), before.registry);
  const r = await runScopedImport(db, workbook(moved), T0 + 60, { datasets: ['humanoids'], humanoidIds: [id] });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.changes.humanoids, { added: 0, changed: 1, removed: 0, unchanged: before.rows.length - 1 });
  assert.deepEqual(r.identities, { inserted: 0, updated: 1 });
  assert.equal(r.humanoid_rows[0].page_changed, true);
  const reg = await registry(db);
  assert.equal(reg.length, before.registry.length);
  assert.equal(reg.find((x) => x.id === id).natural_key, 'web|example.com/robots/five-new-page');
  assert.equal(reg.find((x) => x.id === id).first_seen, before.registry.find((x) => x.id === id).first_seen);
  assert.deepEqual(reg.filter((x) => x.id !== id), before.registry.filter((x) => x.id !== id));
  assert.deepEqual((await humRows(db)).map((x) => [x.row_id, x.position]), before.rows.map((x) => [x.row_id, x.position]));
  // A later full import recognises the robot by its new page and gives it the same id.
  const full = await runImport(db, workbook(moved), T0 + 120);
  assert.equal(full.ok, true, full.error);
  assert.equal((await humRows(db)).find((x) => JSON.parse(x.data).Robot === 'Example Robot 5').row_id, id);
});

// Appending new robots (15 Dec 2026): selected by their page, after every served row, with nothing else touched.
const extra = (n, over = {}) => H.map((f) => ({ Lab: `Example Labs ${n}`, Robot: `Example Robot ${n}`, Web: `https://example.com/robots/${n}`, ...over }[f] ?? `fx ${f} ${n}`));
const withRows = (values, ...rows) => ({ ...values, [spec.tab]: [...values[spec.tab], ...rows] });
const pageOf = (n) => `web|example.com/robots/${n}`;

test('humanoid_ids: a new robot selected by its page is appended alone; provisional ids, edits, deletions and other new rows stay out', async () => {
  const db = createTestDb();
  // Robot 4 is served without a page, so under a provisional id; the workbook now gives it a page of its own.
  assert.equal((await runImport(db, workbook({ 4: { Web: '' } }), T0)).ok, true);
  const before = await everything(db);
  const pending = before.rows.find((r) => JSON.parse(r.data).Robot === 'Example Robot 4').row_id;
  assert.match(pending, /^pending_humanoids_r\d+$/);
  const values = withRows(noisy(), extra(91), extra(92), extra(93));
  const full = await runScopedImport(db, values, T0 + 60, { datasets: ['humanoids'], dryRun: true });
  assert.ok(full.changes.humanoids.removed >= 1, 'a whole-tab import would replace the provisional id');
  const options = { datasets: ['humanoids'], humanoidIds: [pageOf(92), pageOf(91)] };
  const dry = await runScopedImport(db, values, T0 + 60, { ...options, dryRun: true });
  assert.equal(dry.ok, true, dry.error);
  assert.deepEqual(await everything(db), before, 'a dry run writes nothing');
  const done = await runScopedImport(db, values, T0 + 60, options);
  assert.equal(done.ok, true, done.error);
  for (const r of [dry, done]) {
    assert.deepEqual(r.changes.humanoids, { added: 2, changed: 0, removed: 0, unchanged: before.rows.length });
    assert.deepEqual(r.identities, { inserted: 2, updated: 0 });
    assert.deepEqual(r.search, { upserted: 4, deleted: 0, unchanged: 0 });
    assert.deepEqual(r.humanoid_rows.map((x) => [x.added, x.natural_key, x.robot]), [[true, pageOf(91), 'Example Robot 91'], [true, pageOf(92), 'Example Robot 92']], 'sheet order');
  }
  // The apply does what the dry run said (only the random ids differ), and the estimate counts the two robots, their
  // identities and four search documents, the run and one snapshot stamp per served row: the cost stays bounded.
  const plan = ({ changes, identities, search, estimated_rows_written, humanoid_ids, humanoid_rows }) => ({ changes, identities, search, estimated_rows_written, humanoid_ids, rows: humanoid_rows.map(({ id, ...r }) => r) });
  assert.deepEqual(plan(dry), plan(done));
  assert.equal(done.estimated_rows_written, 2 * 4 + 2 * 3 + 4 * 4 + 2 + before.rows.length);
  const after = await everything(db);
  assert.deepEqual(after.outside, before.outside);
  assert.deepEqual(after.rows.slice(0, before.rows.length).map(content), before.rows.map(content), 'every served row keeps its id, place and bytes');
  const added = after.rows.slice(before.rows.length);
  assert.deepEqual(added.map((r) => JSON.parse(r.data).Robot), ['Example Robot 91', 'Example Robot 92']);
  assert.deepEqual(added.map((r) => r.position), [1, 2].map((n) => Math.max(...before.rows.map((r) => r.position)) + n));
  for (const r of added) { assert.match(r.row_id, /^hum_[A-Za-z0-9_-]{16}$/); assert.equal(JSON.parse(r.data).identity_status, 'resolved'); }
  const ids = new Set(added.map((r) => r.row_id));
  assert.deepEqual(after.docs.filter((d) => !ids.has(d.row_id)), before.docs);
  assert.deepEqual(after.registry.filter((r) => !ids.has(r.id)), before.registry, 'no earlier identity written, not even last_seen');
  assert.deepEqual(after.registry.filter((r) => ids.has(r.id)).map((r) => r.natural_key).sort(), [pageOf(91), pageOf(92)]);
  const again = await runScopedImport(db, values, T0 + 120, options);
  assert.match(again.error, /already identifies a Humanoids row/);
});

test('humanoid_ids: five selected robots are the only additions; served rows that share a page or hold a provisional id lend it to no one', async () => {
  const db = createTestDb();
  // Robots 6 and 7 share a page (both provisional) and robot 4 has none.
  const shared = { 4: { Web: '' }, 6: { Web: 'https://example.com/robots/6' }, 7: { Web: 'https://example.com/robots/6' } };
  assert.equal((await runImport(db, workbook(shared), T0)).ok, true);
  const before = await everything(db);
  for (const n of [4, 6, 7]) assert.match(before.rows.find((r) => JSON.parse(r.data).Robot === `Example Robot ${n}`).row_id, /^pending_humanoids_r\d+$/);
  // The workbook now gives robots 4 and 7 a page of their own, and robot 94 repeats the page that 6 is served with.
  const now = { 4: { Web: 'https://example.com/robots/4' }, 6: { Web: 'https://example.com/robots/6-own' }, 7: { Web: 'https://example.com/robots/7' } };
  const values = withRows(workbook(now), ...[81, 82, 83, 84, 85, 86].map((n) => extra(n)), extra(94, { Web: 'https://example.com/robots/6' }));
  for (const [page, message] of [['web|example.com/robots/6', /already identifies a Humanoids row/], [pageOf(4), /already served or repeats/], [pageOf(7), /already served or repeats/]]) {
    const r = await runScopedImport(db, values, T0 + 60, { datasets: ['humanoids'], humanoidIds: [pageOf(81), page], dryRun: true });
    assert.equal(r.ok, false); assert.match(r.error, message);
  }
  const r = await runScopedImport(db, values, T0 + 60, { datasets: ['humanoids'], humanoidIds: [81, 82, 83, 84, 85].map(pageOf) });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.changes.humanoids, { added: 5, changed: 0, removed: 0, unchanged: before.rows.length });
  const after = await everything(db);
  assert.deepEqual(after.rows.slice(0, before.rows.length).map(content), before.rows.map(content));
  assert.deepEqual(after.rows.slice(before.rows.length).map((x) => JSON.parse(x.data).Robot), [81, 82, 83, 84, 85].map((n) => `Example Robot ${n}`), '86 and 94 stay out');
  const had = new Set(before.registry.map((x) => x.id));
  assert.deepEqual(after.registry.filter((x) => had.has(x.id)), before.registry);
  assert.deepEqual(after.docs.filter((d) => before.rows.some((x) => x.row_id === d.row_id)), before.docs);
});

test('humanoid_ids: an addition is refused when its page or name is missing, repeated or already served, and nothing is written', async () => {
  const { db, idOf } = await seeded();
  const before = await everything(db);
  const cases = [
    [noisy(), [pageOf(91)], /no row of the workbook's Humanoids tab has that page/],
    [withRows(noisy(), extra(91), extra(92, { Web: 'https://example.com/robots/91/' })), [pageOf(91)], /the page repeats in 2 rows/],
    [noisy(), [pageOf(5)], /already identifies a Humanoids row/],
    [withRows(noisy(), extra(91, { Lab: 'Example Labs 5', Robot: 'Example Robot 5' })), [pageOf(91)], /already served or repeats/],
    [withRows(noisy(), extra(91), extra(92, { Lab: 'Example Labs 91', Robot: 'Example Robot 91' })), [pageOf(91)], /already served or repeats/],
    [withRows(noisy(), extra(91, { Robot: '' })), [pageOf(91)], /no Lab or no Robot/],
    [withRows(noisy(), extra(91)), [pageOf(91), pageOf(92)], /nothing is added/],
    [withRows(noisy(), extra(91)), [pageOf(91), 'hum_AAAAAAAAAAAAAAAA'], /not a registered Humanoids id/],
  ];
  for (const [values, humanoidIds, message] of cases) {
    const r = await runScopedImport(db, values, T0 + 60, { datasets: ['humanoids'], humanoidIds });
    assert.equal(r.ok, false, String(message));
    assert.match(r.error, message);
  }
  await db.prepare("DELETE FROM import_runs WHERE status = 'failed'").run();
  assert.deepEqual(await everything(db), before);
  for (const humanoidIds of [['web|'], ['web|a b'], ['web|a,b'], ['web|a|b'], ['example.com/robots/91'], [pageOf(91), pageOf(91)]]) assert.equal(validScopedDatasets(['humanoids'], null, null, humanoidIds), false, JSON.stringify(humanoidIds));
  const pages = (n) => Array.from({ length: n }, (_, i) => pageOf(100 + i));
  assert.deepEqual([20, 21].map((n) => validScopedDatasets(['humanoids'], null, null, pages(n))), [true, false], 'at most 20 rows per import');
  assert.equal(validScopedDatasets(['stocks', 'humanoids'], null, null, [pageOf(91)]), false, 'never with another tab');
  const mixed = await runScopedImport(db, withRows(noisy(), extra(91)), T0 + 60, { datasets: ['humanoids'], humanoidIds: [pageOf(91), idOf(5)] });
  assert.deepEqual(mixed.changes.humanoids, { added: 1, changed: 1, removed: 0, unchanged: before.rows.length - 1 });
  assert.deepEqual(mixed.identities, { inserted: 1, updated: 1 });
});
