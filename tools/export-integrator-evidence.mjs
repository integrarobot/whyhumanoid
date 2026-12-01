#!/usr/bin/env node
// Integrators linked evidence, public snapshot (Javier, 1 Dec 2026). Reads the two optional tabs "Integrator
// Capabilities" and "Integrator Projects" of a PRIVATE workbook export (kept outside Git; the usual convention: an object
// mapping exact tab names to arrays of rows, header row first), validates them with server/src/integrators/evidence.js
// against the provider ids of Integrators, and writes the public, free snapshot data/integrators/evidence.json.
//
// Provider ids are checked against the PUBLISHED catalogue (data/preview/integrators.json) and, when the export holds
// the Integrators tab, against that tab too: a provider that is in the workbook but not yet published must first be
// published with export-database --only integrators, then this snapshot, then export-integrators.mjs.
// A workbook without the two tabs is valid: the snapshot is then empty and the site shows no linked evidence.
//
//   node --no-warnings tools/export-integrator-evidence.mjs --from <export.json> --exported-at <ISO time of the export>
//   node --no-warnings tools/export-integrator-evidence.mjs --check                 (CI: the committed snapshot is valid)
//   node --no-warnings tools/export-integrator-evidence.mjs --check --from <export> (also: the workbook matches it)

import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { INTEGRATOR_HEADERS, selectIntegrators } from '../server/src/integrators/catalogue.js';
import { buildEvidenceSnapshot, evidenceSnapshotProblems, readIntegratorEvidence } from '../server/src/integrators/evidence.js';

const root = new URL('../', import.meta.url);
export const EVIDENCE_FILE = 'data/integrators/evidence.json';
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const json = (v) => `${JSON.stringify(v, null, 1)}\n`;

export const publishedProviderIds = () => new Set(JSON.parse(readFileSync(new URL('data/preview/integrators.json', root), 'utf8')).rows.map((r) => r.provider_id));

// The snapshot from an export. Throws with every problem listed.
export function evidenceFromExport(values, { exportedAt, published = publishedProviderIds() }) {
  const problems = [];
  let ids = published;
  if (values?.Integrators) {
    const header = (values.Integrators[0] ?? []).map((h) => String(h ?? '').trim());
    if (header.join('|') !== INTEGRATOR_HEADERS.join('|')) problems.push('Integrators tab: the header row is not the 26-column contract');
    else {
      const sheet = new Set(selectIntegrators(values.Integrators).rows.map(({ row }) => String(row[3] ?? '').trim()));
      for (const id of sheet) if (!published.has(id)) problems.push(`${id} is in the Integrators tab but not published: run export-database --only integrators with this export first`);
      for (const id of published) if (!sheet.has(id)) problems.push(`${id} is published but no longer in the Integrators tab: provider ids are permanent`);
      ids = new Set([...published].filter((id) => sheet.has(id)));
    }
  }
  const read = readIntegratorEvidence(values, ids);
  problems.push(...read.problems);
  if (problems.length) throw new Error(`Integrators linked evidence is not valid:\n- ${problems.join('\n- ')}`);
  const snap = buildEvidenceSnapshot(read, { exportedAt });
  const after = evidenceSnapshotProblems(snap, ids);
  if (after.length) throw new Error(`snapshot outside the contract:\n- ${after.join('\n- ')}`);
  return snap;
}

export function readEvidenceSnapshot() {
  const url = new URL(EVIDENCE_FILE, root);
  return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const from = arg('--from');
  const summary = (s) => `${s.counts.capabilities} capability statements for ${s.counts.providers_with_capabilities} providers, ${s.counts.projects} projects with ${s.counts.providers_in_projects} participating providers (tabs present: capabilities ${s.source.present.capabilities ? 'yes' : 'no'}, projects ${s.source.present.projects ? 'yes' : 'no'})`;
  try {
    if (process.argv.includes('--check')) {
      const snap = readEvidenceSnapshot();
      if (!snap) throw new Error(`${EVIDENCE_FILE} is missing. Run --from <export> --exported-at <ISO>`);
      const problems = evidenceSnapshotProblems(snap, publishedProviderIds());
      if (problems.length) throw new Error(`${EVIDENCE_FILE} check FAILED:\n- ${problems.join('\n- ')}`);
      if (from) {
        const fresh = evidenceFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: snap.exported_at });
        if (json(fresh) !== json(snap)) throw new Error(`The workbook's Integrator Capabilities or Integrator Projects differ from ${EVIDENCE_FILE}: run --from with this export.`);
      }
      console.log(`${EVIDENCE_FILE} is valid: ${summary(snap)}.`);
    } else if (from) {
      const exportedAt = arg('--exported-at');
      if (!exportedAt || Number.isNaN(Date.parse(exportedAt))) { console.error('--exported-at <ISO time of the workbook export> is required'); process.exit(2); }
      const snap = evidenceFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: new Date(exportedAt).toISOString() });
      mkdirSync(new URL('data/integrators/', root), { recursive: true });
      writeFileSync(new URL(EVIDENCE_FILE, root), json(snap));
      console.log(`Wrote ${EVIDENCE_FILE}: ${summary(snap)}. Next: node tools/export-integrators.mjs, then node tools/build-pages.mjs.`);
    } else {
      console.error('usage: node --no-warnings tools/export-integrator-evidence.mjs --from <export.json> --exported-at <ISO> | --check [--from <export.json>]');
      process.exit(2);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
