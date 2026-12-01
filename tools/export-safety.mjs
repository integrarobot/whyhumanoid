#!/usr/bin/env node
// Safety & Standards, public snapshot (Javier, 1 Dec 2026). Reads the two optional tabs "Safety Standards" and
// "Safety Evidence" of a PRIVATE workbook export (kept outside Git: an object mapping exact tab names to arrays of rows,
// header row first), validates them with server/src/safety/catalogue.js and writes the public, free snapshot
// data/safety/atlas.json. The master is the only source: this tool never fills, infers or merges values from elsewhere.
//
// Linked pages must exist: a RELATED ROBOT PATH or RELATED COMPANY PATH has to be a current page in data/pages.json.
// Without the two tabs the export refuses to write (the published snapshot stays as it is); nothing else in the site,
// the Worker import or the API reads these tabs, so a workbook without them stays valid everywhere else.
//
//   node --no-warnings tools/export-safety.mjs --from <export.json> --exported-at <ISO time of the export>
//   node --no-warnings tools/export-safety.mjs --check                  (CI: the committed snapshot is valid)
//   node --no-warnings tools/export-safety.mjs --check --from <export>  (also: the workbook matches it)

import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildSafetySnapshot, readSafety, safetyProblems, snapshotProblems } from '../server/src/safety/catalogue.js';

const root = new URL('../', import.meta.url);
export const SAFETY_FILE = 'data/safety/atlas.json';
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const json = (v) => `${JSON.stringify(v, null, 1)}\n`;

export const currentPages = () => {
  const p = JSON.parse(readFileSync(new URL('data/pages.json', root), 'utf8'));
  return { robots: new Set(Object.values(p.robots)), companies: new Set(Object.values(p.companies)) };
};
function linkProblems(evidence, pages) {
  const out = [];
  for (const e of evidence) {
    if (e.related_robot_path && !pages.robots.has(e.related_robot_path)) out.push(`${e.evidence_id}: RELATED ROBOT PATH ${e.related_robot_path} is not a current robot page`);
    if (e.related_company_path && !pages.companies.has(e.related_company_path)) out.push(`${e.evidence_id}: RELATED COMPANY PATH ${e.related_company_path} is not a current company page`);
  }
  return out;
}

// The snapshot from an export. Throws with every problem listed.
export function safetyFromExport(values, { exportedAt, pages = currentPages() }) {
  const read = readSafety(values);
  const problems = [...read.problems];
  if (read.standards && read.evidence) problems.push(...safetyProblems(read.standards, read.evidence), ...linkProblems(read.evidence, pages));
  if (problems.length) throw new Error(`Safety & Standards is not valid:\n- ${problems.join('\n- ')}`);
  return buildSafetySnapshot(read.standards, read.evidence, { exportedAt });
}

export function readSafetySnapshot() {
  const url = new URL(SAFETY_FILE, root);
  return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null;
}
export function checkSafetySnapshot(snap, pages = currentPages()) {
  return [...snapshotProblems(snap), ...(snap?.evidence ? linkProblems(snap.evidence, pages) : [])];
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const from = arg('--from');
  const summary = (s) => `${s.counts.standards} standards, ${s.counts.evidence} evidence records in ${s.counts.profiles} profile${s.counts.profiles === 1 ? '' : 's'}`;
  try {
    if (process.argv.includes('--check')) {
      const snap = readSafetySnapshot();
      if (!snap) throw new Error(`${SAFETY_FILE} is missing. Run --from <export> --exported-at <ISO>`);
      const problems = checkSafetySnapshot(snap);
      if (problems.length) throw new Error(`${SAFETY_FILE} check FAILED:\n- ${problems.join('\n- ')}`);
      if (from) {
        const fresh = safetyFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: snap.exported_at });
        if (json(fresh) !== json(snap)) throw new Error(`The workbook's Safety Standards or Safety Evidence differ from ${SAFETY_FILE}: run --from with this export.`);
      }
      console.log(`${SAFETY_FILE} is valid: ${summary(snap)}.`);
    } else if (from) {
      const exportedAt = arg('--exported-at');
      if (!exportedAt || Number.isNaN(Date.parse(exportedAt))) { console.error('--exported-at <ISO time of the workbook export> is required'); process.exit(2); }
      const snap = safetyFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: new Date(exportedAt).toISOString() });
      mkdirSync(new URL('data/safety/', root), { recursive: true });
      writeFileSync(new URL(SAFETY_FILE, root), json(snap));
      console.log(`Wrote ${SAFETY_FILE}: ${summary(snap)}. Next: node tools/build-pages.mjs.`);
    } else {
      console.error('usage: node --no-warnings tools/export-safety.mjs --from <export.json> --exported-at <ISO> | --check [--from <export.json>]');
      process.exit(2);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
