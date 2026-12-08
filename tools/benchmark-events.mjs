#!/usr/bin/env node
// Benchmark evidence events (WH-EVAL3-20261207). Maintains data/benchmarks/evidence-events.json from the public
// snapshots data/benchmarks/atlas.json and data/benchmarks/configurations.json (server/src/benchmarks/events.js).
//
//   node tools/benchmark-events.mjs init --baseline-atlas <atlas before the batch> --established-at <ISO> --batch <id>
//        the first file: the baseline atlas and the configuration records of its benchmarks are history; whatever the
//        current snapshots add is recorded as product-update batch <id> (unsealed)
//   node tools/benchmark-events.mjs record --previous-atlas <file> --previous-configurations <file> --batch <id>
//        after regenerating a snapshot: append the batch's milestones (unsealed)
//   node tools/benchmark-events.mjs seal --batch <id> --published-at <ISO> --pages-run <run id> --commit <sha>
//        after the Pages publication of that batch was verified: its publication receipt (once)
//   node tools/benchmark-events.mjs --check      the file is valid and its state equals the published snapshots

import { readFileSync, writeFileSync } from 'node:fs';
import { eventsProblems, initialEvents, recordBatch, sealBatch } from '../server/src/benchmarks/events.js';

const root = new URL('../', import.meta.url);
const FILE = new URL('data/benchmarks/evidence-events.json', root);
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const need = (n) => { const v = arg(n); if (!v) { console.error(`${n} is required`); process.exit(2); } return v; };
const write = (f) => writeFileSync(FILE, `${JSON.stringify(f, null, 1)}\n`);
const current = () => ({ atlas: read(new URL('data/benchmarks/atlas.json', root)), configurations: read(new URL('data/benchmarks/configurations.json', root)) });
const cmd = process.argv[2];

if (cmd === 'init') {
  const next = current();
  const baseAtlas = read(need('--baseline-atlas'));
  const at = new Date(need('--established-at')).toISOString();
  const known = new Set(baseAtlas.benchmarks.map((b) => b.id));
  // Configuration records of benchmarks that were already published are backfill: history.
  const c = next.configurations;
  const protocols = c.protocols.filter((p) => known.has(p.benchmark_id));
  const pIds = new Set(protocols.map((p) => p.id));
  const baseCfg = { ...c, protocols, configurations: c.configurations.filter((x) => pIds.has(x.protocol_id)), comparisons: c.comparisons.filter((x) => pIds.has(x.protocol_id)), results: c.results.filter((r) => pIds.has(r.protocol_id) && baseAtlas.results.some((a) => a.id === r.id)) };
  let file = initialEvents({ atlas: baseAtlas, configurations: baseCfg, establishedAt: at });
  file = recordBatch(file, { prev: { atlas: baseAtlas, configurations: baseCfg }, next, batchId: need('--batch'), detectedAt: at });
  write(file);
  console.log(`Baseline: ${file.milestones.filter((m) => m.origin === 'historical_baseline').length} historical milestones. Batch: ${file.milestones.filter((m) => m.origin === 'product_update').length} product-update milestones (unsealed).`);
} else if (cmd === 'record') {
  const file = read(FILE);
  const out = recordBatch(file, { prev: { atlas: read(need('--previous-atlas')), configurations: read(need('--previous-configurations')) }, next: current(), batchId: need('--batch'), detectedAt: new Date().toISOString() });
  write(out);
  console.log(`Recorded ${out.milestones.length - file.milestones.length} milestones (unsealed).`);
} else if (cmd === 'seal') {
  const out = sealBatch(read(FILE), { batchId: need('--batch'), publishedAt: need('--published-at'), pagesRun: need('--pages-run'), commit: need('--commit') });
  write(out);
  console.log(`Sealed batch ${arg('--batch')}.`);
} else if (process.argv.includes('--check')) {
  const problems = eventsProblems(read(FILE), current());
  if (problems.length) { console.error(`Evidence events check FAILED:\n- ${problems.join('\n- ')}`); process.exit(1); }
  const f = read(FILE);
  console.log(`Evidence events: ${f.milestones.length} milestones (${f.milestones.filter((m) => m.first_published_at).length} with a publication receipt); state equals the published snapshots.`);
} else {
  console.error('usage: node tools/benchmark-events.mjs init|record|seal … | --check');
  process.exit(2);
}
