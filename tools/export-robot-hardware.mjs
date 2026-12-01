#!/usr/bin/env node
// Robot Hardware Facts, public snapshot (Javier, 1 Dec 2026). Reads the optional tab "Robot Hardware Facts" of a PRIVATE
// workbook export (kept outside Git: an object mapping exact tab names to arrays of rows, header row first), validates
// it with server/src/robots/hardware-facts.js against the published Humanoids catalogue, the published Components
// products and the published Component Robot Relations, and writes data/robots/hardware-facts.json. The master is the
// only source of these rows. A workbook without the tab is valid: the snapshot is then empty and robot pages say that
// internal hardware is not documented yet.
//
// Order: when the same export adds Components products or relations, publish them first (export-database --only
// hardware --add-ids, export-component-links --add-ids), then this snapshot, then build-pages.
//
//   node --no-warnings tools/export-robot-hardware.mjs --from <export.json> --exported-at <ISO time of the export>
//   node --no-warnings tools/export-robot-hardware.mjs --check                  (CI: the committed snapshot is valid)
//   node --no-warnings tools/export-robot-hardware.mjs --check --from <export>  (also: the workbook matches it)

import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HEADERS, TAB, hardwareFactProblems, publicFacts, readHardwareFacts } from '../server/src/robots/hardware-facts.js';

const root = new URL('../', import.meta.url);
export const FACTS_FILE = 'data/robots/hardware-facts.json';
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const json = (v) => `${JSON.stringify(v, null, 1)}\n`;
const NOTE = 'Sourced statements about the internal hardware of humanoid robots (actuators, motors, transmissions, encoders, bearings), each scoped to one robot, version, configuration and subsystem, with its source, locator and review date. A checked source is not an independent engineering test, and a fact about one robot or version does not apply to another. Free.';

export const references = () => {
  const relations = existsSync(new URL('data/components/robot-relations.json', root)) ? read('data/components/robot-relations.json').relations : [];
  return {
    robots: new Map(read('data/humanoids-catalogue.json').records.map((r) => [String(r.id), { Robot: r.Robot, Lab: r.Lab }])),
    components: new Map(read('data/preview/hardware.json').rows.map((r) => [r.component_id, { name: r.name, main_source_url: r.main_source_url, sources: r.sources }])),
    relations: new Map(relations.map((r) => [r.relation_id, r])),
  };
};

export function buildFactsSnapshot(rows, { exportedAt, present }) {
  const facts = publicFacts(rows);
  return {
    title: 'Robot Hardware Facts', version: 1, note: NOTE, exported_at: exportedAt,
    source: { tab: TAB, present },
    counts: { facts: facts.length, robots: new Set(facts.map((f) => f.robot_model_id)).size, linked_components: new Set(facts.map((f) => f.component_id).filter(Boolean)).size },
    facts,
  };
}

export function factsFromExport(values, { exportedAt, refs = references() }) {
  const r = readHardwareFacts(values);
  const problems = [...r.problems, ...(r.rows ? hardwareFactProblems(r.rows, refs) : [])];
  if (problems.length) throw new Error(`Robot Hardware Facts is not valid:\n- ${problems.join('\n- ')}`);
  return buildFactsSnapshot(r.rows, { exportedAt, present: Boolean(r.rows) });
}

export function readFactsSnapshot() {
  const url = new URL(FACTS_FILE, root);
  return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null;
}

// Re-validate a committed snapshot under the same rules (CI), and that it is exactly what its own rows produce.
export function factsSnapshotProblems(snap, refs = references()) {
  if (!snap || snap.version !== 1 || !Array.isArray(snap.facts) || !snap.source) return ['snapshot shape is not version 1'];
  if (Number.isNaN(Date.parse(snap.exported_at))) return ['exported_at is not a date'];
  const rows = snap.facts.map((f, i) => ({ sheet_row: i + 2, ...Object.fromEntries(HEADERS.map((h) => [h, h === 'review_status' ? 'published' : f[h] === undefined || f[h] === null ? '' : String(f[h])])) }));
  const problems = hardwareFactProblems(rows, refs);
  const again = buildFactsSnapshot(rows, { exportedAt: snap.exported_at, present: snap.source.present });
  if (json(again) !== json(snap)) problems.push('snapshot differs from the one its own rows produce (hand edits or extra fields)');
  if (!snap.source.present && snap.facts.length) problems.push('facts listed although the tab was absent');
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const from = arg('--from');
  const summary = (s) => `${s.counts.facts} facts for ${s.counts.robots} robots, ${s.counts.linked_components} linked Components products (tab present: ${s.source.present ? 'yes' : 'no'})`;
  try {
    if (process.argv.includes('--check')) {
      const snap = readFactsSnapshot();
      if (!snap) throw new Error(`${FACTS_FILE} is missing. Run --from <export> --exported-at <ISO>`);
      const problems = factsSnapshotProblems(snap);
      if (problems.length) throw new Error(`${FACTS_FILE} check FAILED:\n- ${problems.join('\n- ')}`);
      if (from) {
        const fresh = factsFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: snap.exported_at });
        if (json(fresh) !== json(snap)) throw new Error(`The workbook's ${TAB} differs from ${FACTS_FILE}: run --from with this export.`);
      }
      console.log(`${FACTS_FILE} is valid: ${summary(snap)}.`);
    } else if (from) {
      const exportedAt = arg('--exported-at');
      if (!exportedAt || Number.isNaN(Date.parse(exportedAt))) { console.error('--exported-at <ISO time of the workbook export> is required'); process.exit(2); }
      const snap = factsFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: new Date(exportedAt).toISOString() });
      mkdirSync(new URL('data/robots/', root), { recursive: true });
      writeFileSync(new URL(FACTS_FILE, root), json(snap));
      console.log(`Wrote ${FACTS_FILE}: ${summary(snap)}. Next: node tools/build-pages.mjs.`);
    } else {
      console.error('usage: node --no-warnings tools/export-robot-hardware.mjs --from <export.json> --exported-at <ISO> | --check [--from <export.json>]');
      process.exit(2);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
