// One immutable set of public inputs per build, shared by every catalogue counter and chart.
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { publicCases } from '../server/src/public/cases.js';
import { buildEvolution } from './evolution-model.mjs';
import { evolutionSources } from './export-evolution.mjs';
import { remainingSoftware, simulatorsAtlas } from './simulators-view.mjs';
const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
let frozen;
export function humanoidSummary(data) {
  const excluded = new Set([...(data.not_robots ?? []), ...(data.uncertain ?? [])]);
  const models = data.models.filter((m) => !excluded.has(m.id));
  return { records: models.length, countries: new Set(models.flatMap((m) => m.c)).size,
    height_mass: models.filter((m) => m.h && m.w).length,
    funding: models.filter((m) => m.chk.funding === 'checked').length,
    specs: models.filter((m) => m.chk.specs === 'reviewed').length,
    checked_up_to: models.map((m) => m.chk.date).filter(Boolean).sort().at(-1) ?? null };
}
export function publication() {
  if (frozen) return frozen;
  const sources = evolutionSources();
  const evolution = buildEvolution(sources);
  const index = read('data/preview/index.json');
  const tabs = new Map(index.tabs.map((t) => [t.id, t]));
  const count = (id) => tabs.get(id)?.canonical_entries ?? tabs.get(id)?.entries_total ?? 0;
  const cases = publicCases(sources.deployments.rows);
  const dated = cases.filter((c) => c.status.dated);
  const chart = evolution.charts.find((c) => c.id === 'humanoids');
  const inputs = { ...sources, software: read('data/software/atlas.json'), simulators: simulatorsAtlas(), index,
    otherRobots: read('data/other-robots/atlas.json'), offers: read('data/commercial-offers/atlas.json') };
  const input_hashes = Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, hash(v)]));
  const counts = { humanoids: chart.coverage.total, deployments: cases.length, components: sources.hardware.rows.length,
    integrators: sources.integrators.providers.length, software: remainingSoftware(inputs.software).counts.entries,
    simulators: inputs.simulators.simulators.length, datasets: sources.datasets.counts.resources,
    benchmarks: sources.benchmarks.counts.resources, investment: count('stocks'), 'other-robots': count('other-robots'),
    reports: sources.reports.reports.length };
  const manifest = { version: 1, release_id: hash({ input_hashes, counts, evolution }), input_hashes, counts,
    deployments: { cases: cases.length, records: sources.deployments.rows.length, dated_cases: dated.length,
      undated_cases: cases.length - dated.length, status: Object.fromEntries(['op','pilot','ann','unc'].map((k) => [k, dated.filter((c) => c.status.key === k).length])) },
    introductions: chart.final };
  frozen = { manifest, counts, cases, evolution, introductions: chart.final };
  return frozen;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = new URL('data/public/release.json', root);
  const content = JSON.stringify(publication().manifest, null, 1) + '\n';
  if (process.argv.includes('--check')) {
    if (readFileSync(path, 'utf8') !== content) throw new Error('Public release is stale; rebuild every surface from the current inputs.');
    console.log('Public release inputs and canonical metrics agree.');
  } else writeFileSync(path, content);
}
