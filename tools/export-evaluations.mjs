#!/usr/bin/env node
// Evaluated configurations snapshot (WH-EVAL3-20261207, ops/evaluated-configurations/README.md). Reads the three
// optional master tabs (Benchmark Protocols, Evaluated Configurations, Configuration Comparisons) from a PRIVATE
// workbook export or from a receipt holding only those tabs, validates them against the published Robotics Evaluation
// Atlas (data/benchmarks/atlas.json) with server/src/benchmarks/configurations.js, and writes the public projection
// data/benchmarks/configurations.json. It never reads a number from these tabs: result values come from the atlas.
//
//   node --no-warnings tools/export-evaluations.mjs --from <export or tabs receipt> --exported-at <ISO>
//   node tools/export-evaluations.mjs --check                  validates the committed snapshot against the atlas
//   node tools/export-evaluations.mjs --check --from <export>  also re-reads the published rows against a fresh export

import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildConfigurations, configurationProblems, configurationSnapshotProblems, readConfigurationTabs } from '../server/src/benchmarks/configurations.js';

const root = new URL('../', import.meta.url);
const FILE = new URL('data/benchmarks/configurations.json', root);
const ATLAS = new URL('data/benchmarks/atlas.json', root);
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);

export function snapshotFromValues(input, atlas, { exportedAt, builtAt }) {
  // A workbook export or tabs receipt (tab name -> rows), or a native read-back that holds them under `tabs`.
  const values = input && typeof input === 'object' && input.tabs && !Array.isArray(input.tabs) ? input.tabs : input;
  const tabs = readConfigurationTabs(values);
  const problems = configurationProblems(tabs, atlas);
  if (problems.length) throw new Error(`configuration validation failed:\n- ${problems.join('\n- ')}`);
  const snap = buildConfigurations(tabs, atlas, { exportedAt, builtAt });
  const shape = configurationSnapshotProblems(snap);
  if (shape.length) throw new Error(`snapshot shape:\n- ${shape.join('\n- ')}`);
  return snap;
}

// The committed snapshot must still match the published atlas: every copied result field equals the atlas row.
export function atlasDrift(snapshot, atlas) {
  const byId = new Map(atlas.results.map((r) => [r.id, r]));
  const out = [];
  for (const r of snapshot.results) {
    const a = byId.get(r.id);
    if (!a) { out.push(`result ${r.id}: no longer in the atlas (re-export to withdraw it)`); continue; }
    for (const [k, v] of Object.entries(r)) if (!['id', 'protocol_id', 'configuration_id', 'measure_kind'].includes(k) && JSON.stringify(a[k] ?? null) !== JSON.stringify(v)) out.push(`result ${r.id}: ${k} differs from the atlas`);
  }
  return out;
}

// Run as a program, whatever path alias started it (symlinks, /var vs /private/var, reserved URL characters).
const isMain = () => { try { return Boolean(process.argv[1]) && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (isMain()) {
  const atlas = JSON.parse(readFileSync(ATLAS, 'utf8'));
  const from = arg('--from');
  if (process.argv.includes('--check')) {
    const snap = JSON.parse(readFileSync(FILE, 'utf8'));
    const problems = [...configurationSnapshotProblems(snap), ...atlasDrift(snap, atlas)];
    if (from) {
      const fresh = snapshotFromValues(JSON.parse(readFileSync(from, 'utf8')), atlas, { exportedAt: null, builtAt: null });
      for (const k of ['protocols', 'configurations', 'comparisons', 'results']) if (JSON.stringify(fresh[k]) !== JSON.stringify(snap[k])) problems.push(`${k} differ from the workbook export`);
    }
    if (problems.length) { console.error(`Evaluated configurations check FAILED:\n- ${problems.join('\n- ')}`); process.exit(1); }
    console.log(`Evaluated configurations: ${snap.counts.protocols} protocols, ${snap.counts.configurations} configurations, ${snap.counts.comparisons} comparisons, ${snap.counts.results} results${from ? '; equal to the workbook export' : ''}.`);
  } else if (from) {
    const exportedAt = arg('--exported-at');
    if (!exportedAt || Number.isNaN(Date.parse(exportedAt))) { console.error('--exported-at <ISO time of the workbook export or re-read> is required'); process.exit(2); }
    const snap = snapshotFromValues(JSON.parse(readFileSync(from, 'utf8')), atlas, { exportedAt: new Date(exportedAt).toISOString(), builtAt: new Date().toISOString() });
    writeFileSync(FILE, `${JSON.stringify(snap, null, 1)}\n`);
    console.log(`Wrote data/benchmarks/configurations.json: ${snap.counts.protocols} protocols, ${snap.counts.configurations} configurations, ${snap.counts.comparisons} comparisons, ${snap.counts.results} results (${snap.counts.results_with_configuration} with a configuration).`);
  } else {
    console.error('usage: node tools/export-evaluations.mjs --from <export> --exported-at <ISO> | --check [--from <export>]');
    process.exit(2);
  }
}
