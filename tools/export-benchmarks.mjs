#!/usr/bin/env node
// Robotics Evaluation Atlas snapshot (23 Nov 2026). Reads a PRIVATE workbook export (kept outside Git), normalises the
// Benchmarks and Benchmark Results tabs exactly as the backend import does (server/src/datasets.js specs, normalizeTab),
// validates them together (server/src/benchmarks/atlas.js: ids, foreign keys including the Datasets tab both ways,
// numbers, native scales, comparability groups, reviewed vocabulary) and writes the public snapshot:
// data/benchmarks/atlas.json, allowlisted fields only, with the workbook export time kept apart from the source dates.
// Only these two tabs are read for content; other tabs of the export are not published by this tool.
//
//   node --no-warnings tools/export-benchmarks.mjs --from <export.json> --exported-at <ISO time of the workbook export>
//   node tools/export-benchmarks.mjs --check        validates the committed snapshot without the source

import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATASETS_BY_ID, tabValues } from '../server/src/datasets.js';
import { normalizeTab } from '../server/src/import/normalize.js';
import { atlasProblems, buildAtlas, snapshotProblems } from '../server/src/benchmarks/atlas.js';

const root = new URL('../', import.meta.url);
const FILE = new URL('data/benchmarks/atlas.json', root);
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);

// The Datasets tab, read only for its DATASET_ID / RELATED_BENCHMARK_IDS links and the public name and URL of the
// datasets a benchmark names. Its own import contract is unchanged here.
function datasetsTab(values) {
  const rows = values.Datasets;
  if (!rows?.length) return null;
  const h = rows[0].map((x) => String(x ?? '').trim().toLowerCase());
  if (!h.includes('dataset_id')) return null;
  return rows.slice(1).filter((r) => r.some((v) => String(v ?? '').trim())).map((r) => Object.fromEntries(h.map((k, i) => [k, String(r[i] ?? '').trim() || null])));
}

export function atlasFromExport(values, { exportedAt, builtAt }) {
  const rows = (id) => normalizeTab(DATASETS_BY_ID.get(id), tabValues(values, DATASETS_BY_ID.get(id))).rows.filter((r) => r.visibility === 'customer').map((r) => r.data);
  const catalogue = rows('benchmarks');
  const results = rows('benchmark-results');
  const datasets = datasetsTab(values);
  const problems = atlasProblems(catalogue, results, datasets);
  if (problems.length) throw new Error(`atlas validation failed:\n- ${problems.join('\n- ')}`);
  const atlas = buildAtlas({ catalogue, results, datasets: datasets ?? [], exportedAt, builtAt });
  const snap = snapshotProblems(atlas);
  if (snap.length) throw new Error(`snapshot outside the allowlist:\n- ${snap.join('\n- ')}`);
  return { atlas, datasetsChecked: Boolean(datasets) };
}

// ---- Publication by id (WH-EVAL3, 7 Dec 2026) -------------------------------------------------------------------------
// While the workbook holds concurrent rows that are not reviewed for publication (for example another benchmark being
// transcribed), a reviewed batch is published by id: the exact master rows of the batch, as re-read by the writer (a
// receipt with benchmarks_headers, benchmarks, results_headers, results), are added to the committed snapshot. Every
// existing benchmark and result stays as published; an id that already exists is refused (corrections need a full
// export). `--check --from <export>` then re-reads every published id against a fresh workbook export.

// The committed snapshot back as catalogue and result rows (the importer's field names), so the whole set is validated
// together by the same rules as a full export.
function rowsOfSnapshot(atlas) {
  const catalogue = atlas.benchmarks.map((b) => ({
    ...Object.fromEntries(Object.entries(b).filter(([k]) => !['id', 'setting', 'capabilities', 'aspects', 'related_datasets', 'observations', 'models', 'groups', 'capability_tags'].includes(k))),
    capability_tags: b.capability_tags.join('; '),
    related_dataset_ids: b.related_datasets.map((d) => d.id).join('; ') || null,
  }));
  const results = atlas.results.map((r) => ({
    ...Object.fromEntries(Object.entries(r).filter(([k]) => !['id', 'value', 'n_evals'].includes(k))),
    value: r.value === null ? null : String(r.value), n_evals: r.n_evals === null ? null : String(r.n_evals), display_status: 'source_reported',
  }));
  const ds = new Map();
  for (const b of atlas.benchmarks) for (const d of b.related_datasets) {
    const e = ds.get(d.id) ?? { dataset_id: d.id, name: d.name, url: d.url, related_benchmark_ids: [] };
    e.related_benchmark_ids.push(b.id);
    ds.set(d.id, e);
  }
  return { catalogue, results, datasets: [...ds.values()].map((d) => ({ ...d, related_benchmark_ids: d.related_benchmark_ids.join('; ') })) };
}

export function addFromReceipt(atlas, receipt, { receiptName, builtAt }) {
  const values = { Benchmarks: [receipt.benchmarks_headers, ...receipt.benchmarks], 'Benchmark Results': [receipt.results_headers, ...receipt.results] };
  // A newly linked data resource may be published in the same reviewed batch. Read its native receipt through the
  // same normalizer; retain only the reciprocal-link fields consumed by this atlas. Existing links remain immutable.
  if (receipt.datasets_headers) values.Datasets = [receipt.datasets_headers, ...receipt.datasets];
  const rows = (id) => normalizeTab(DATASETS_BY_ID.get(id), tabValues(values, DATASETS_BY_ID.get(id))).rows.filter((r) => r.visibility === 'customer').map((r) => r.data);
  const addCat = rows('benchmarks');
  const addRes = rows('benchmark-results');
  const prior = rowsOfSnapshot(atlas);
  const addDatasets = receipt.datasets_headers ? rows('datasets') : [];
  const datasetClash = addDatasets.filter((d) => prior.datasets.some((p) => p.dataset_id === d.dataset_id));
  if (datasetClash.length) throw new Error(`already linked dataset, refused: ${datasetClash.map((d) => d.dataset_id).join(', ')}`);
  const datasets = [...prior.datasets, ...addDatasets];
  const known = new Set([...prior.catalogue.map((b) => b.benchmark_id), ...prior.results.map((r) => r.result_id)]);
  const clash = [...addCat.map((b) => b.benchmark_id), ...addRes.map((r) => r.result_id)].filter((id) => known.has(id));
  if (clash.length) throw new Error(`already published, refused (a correction needs a full export): ${clash.join(', ')}`);
  // A new result belongs to a benchmark of this receipt or to one already published (new rows only; a change to a
  // published row still needs a full export).
  for (const r of addRes) if (!addCat.some((b) => b.benchmark_id === r.benchmark_id) && !prior.catalogue.some((b) => b.benchmark_id === r.benchmark_id)) throw new Error(`result ${r.result_id} belongs to ${r.benchmark_id}, which is neither in this receipt nor published`);
  const catalogue = [...prior.catalogue, ...addCat];
  const results = [...prior.results, ...addRes];
  const problems = atlasProblems(catalogue, results, datasets);
  if (problems.length) throw new Error(`atlas validation failed:\n- ${problems.join('\n- ')}`);
  const out = buildAtlas({ catalogue, results, datasets, exportedAt: atlas.snapshot.exported_at, builtAt });
  out.snapshot.added_by_id = [...(atlas.snapshot.added_by_id ?? []), { receipt: receiptName, benchmark_ids: addCat.map((b) => b.benchmark_id), results: addRes.length, ...(addRes.some((r) => !addCat.some((b) => b.benchmark_id === r.benchmark_id)) ? { result_ids: addRes.map((r) => r.result_id) } : {}), added_at: builtAt }];
  const snap = snapshotProblems(out);
  if (snap.length) throw new Error(`snapshot outside the allowlist:\n- ${snap.join('\n- ')}`);
  return out;
}

// Every published benchmark and result compared with a fresh full export (rows the snapshot does not publish, such as
// concurrent unreviewed ones, are listed but not differences).
export function recheck(atlas, values) {
  const fresh = atlasFromExport(values, { exportedAt: null, builtAt: null }).atlas;
  const diffs = [];
  const cmp = (kind, mine, theirs, skip) => {
    const map = new Map(theirs.map((x) => [x.id, x]));
    for (const m of mine) {
      const t = map.get(m.id);
      if (!t) { diffs.push(`${kind} ${m.id}: published but not in the workbook`); continue; }
      for (const k of Object.keys(m)) if (!skip.includes(k) && JSON.stringify(m[k]) !== JSON.stringify(t[k])) diffs.push(`${kind} ${m.id}: ${k} differs`);
    }
    return theirs.filter((t) => !mine.some((m) => m.id === t.id)).map((t) => t.id);
  };
  const extraB = cmp('benchmark', atlas.benchmarks, fresh.benchmarks, ['related_datasets', 'observations', 'models', 'groups']);
  const extraR = cmp('result', atlas.results, fresh.results, []);
  return { diffs, unpublished: [...extraB, ...extraR] };
}

// Run as a program, whatever path alias started it (symlinks, /var vs /private/var, reserved URL characters).
const isMain = () => { try { return Boolean(process.argv[1]) && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (isMain()) {
  const from = arg('--from');
  const addFrom = arg('--add-from');
  if (addFrom) {
    const atlas = JSON.parse(readFileSync(FILE, 'utf8'));
    const out = addFromReceipt(atlas, JSON.parse(readFileSync(addFrom, 'utf8')), { receiptName: addFrom.split('/').pop(), builtAt: new Date().toISOString() });
    writeFileSync(FILE, `${JSON.stringify(out, null, 1)}\n`);
    console.log(`Added by id: ${out.snapshot.added_by_id.at(-1).benchmark_ids.join(', ')} (${out.snapshot.added_by_id.at(-1).results} results). ${out.counts.resources} resources, ${out.counts.observations} observations.`);
  } else if (from && process.argv.includes('--check')) {
    const { diffs, unpublished } = recheck(JSON.parse(readFileSync(FILE, 'utf8')), JSON.parse(readFileSync(from, 'utf8')));
    if (unpublished.length) console.log(`In the workbook, not published (not differences): ${unpublished.join(', ')}`);
    if (diffs.length) { console.error(`Atlas re-read FAILED:\n- ${diffs.join('\n- ')}`); process.exit(1); }
    console.log('Every published benchmark and result equals the workbook export.');
  } else if (from) {
    const exportedAt = arg('--exported-at');
    if (!exportedAt || Number.isNaN(Date.parse(exportedAt))) { console.error('--exported-at <ISO time of the workbook export> is required'); process.exit(2); }
    const { atlas, datasetsChecked } = atlasFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: new Date(exportedAt).toISOString(), builtAt: new Date().toISOString() });
    mkdirSync(new URL('data/benchmarks/', root), { recursive: true });
    writeFileSync(FILE, `${JSON.stringify(atlas, null, 1)}\n`);
    const c = atlas.counts;
    console.log(`Wrote data/benchmarks/atlas.json: ${c.resources} resources, ${c.observations} observations from ${c.resources_with_results} resources, ${c.resources_awaiting_results} awaiting extraction; Datasets links ${datasetsChecked ? 'checked both ways' : 'not checked (no DATASET_ID column)'}.`);
  } else if (process.argv.includes('--check')) {
    const problems = snapshotProblems(JSON.parse(readFileSync(FILE, 'utf8')));
    if (problems.length) { console.error(`Atlas snapshot check FAILED:\n- ${problems.join('\n- ')}`); process.exit(1); }
    console.log('Atlas snapshot holds allowlisted fields only and its counts match its rows.');
  } else {
    console.error('usage: node tools/export-benchmarks.mjs --from <export.json> --exported-at <ISO> | --check');
    process.exit(2);
  }
}
