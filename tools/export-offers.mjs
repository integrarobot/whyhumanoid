#!/usr/bin/env node
// Commercial offers atlas, public snapshot (Javier, 2 Dec 2026). Reads the four optional native tabs of a PRIVATE
// workbook export (kept outside Git: an object mapping exact tab titles to arrays of rows, header row first), validates
// them with server/src/offers/atlas.js (contract 1.0.0: ops/commercial-offers/master-contract.md) and writes the free
// public snapshot data/commercial-offers/atlas.json with every non-draft version and its charges, responsibilities and
// evidence. The master is the only source: this tool never fills, infers or merges values, and never writes test rows.
//
// References must resolve against the committed public data: other_provider:OR-P-* and other_robot_model:OR-M-* in
// the Other Robots atlas, integrator:int_* in the Integrators atlas, humanoid:<id> in the catalogue, rcl_* in the robot
// commercial links, deployment_case:<slug> as a current /deployments/<slug>/ page. Versions already in the committed
// snapshot are immutable (contract.js, immutabilityProblems). Without the four tabs nothing is written.
//
//   node --no-warnings tools/export-offers.mjs --from <export.json> --exported-at <ISO time of the export>
//   node --no-warnings tools/export-offers.mjs --check                  (CI: the committed snapshot is valid)
//   node --no-warnings tools/export-offers.mjs --check --from <export>  (also: the workbook matches it)
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildOffersSnapshot, immutabilityProblems, offersProblems, readOffers, snapshotProblems } from '../server/src/offers/atlas.js';

const root = new URL('../', import.meta.url);
export const OFFERS_FILE = 'data/commercial-offers/atlas.json';
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
export const json = (v) => `${JSON.stringify(v, null, 1)}\n`;
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));

// What offers may reference, from the committed public data.
export function offerReferences() {
  const other = read('data/other-robots/atlas.json');
  const integ = read('data/integrators/atlas.json');
  const sitemap = readFileSync(new URL('sitemap.xml', root), 'utf8');
  return {
    otherProviders: new Map(other.providers.map((p) => [p.provider_id, { name: p.name, url: p.official_url }])),
    otherModels: new Set(other.models.map((m) => m.model_id)),
    otherCases: new Set(other.cases.map((c) => c.case_id)),
    integrators: new Map(integ.providers.map((p) => [p.id, { names: [...new Set([p.name, p.display_name].filter(Boolean))], url: p.url }])),
    humanoids: new Set(Object.keys(read('data/pages.json').robots).map(Number)),
    commercialLinks: new Set(read('data/robots/commercial-links.json').links.map((l) => l.link_id)),
    deploymentCases: new Set([...sitemap.matchAll(/<loc>https:\/\/whyhumanoid\.com\/deployments\/([a-z0-9-]+)\/<\/loc>/g)].map((m) => m[1])),
  };
}

export function readOffersSnapshot() {
  const url = new URL(OFFERS_FILE, root);
  return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null;
}

// The snapshot from an export, checked against the references and the committed snapshot. Throws with every problem.
export function offersFromExport(values, { exportedAt, refs = offerReferences(), previous = readOffersSnapshot() }) {
  const tabs = readOffers(values);
  if (tabs.absent) throw new Error('The four commercial offer tabs are absent from this export: nothing to write.');
  const problems = [...tabs.problems];
  if (!problems.length) problems.push(...offersProblems(tabs, { refs, exportedAt }));
  if (problems.length) throw new Error(`Commercial offers are not valid:\n- ${problems.join('\n- ')}`);
  const snap = buildOffersSnapshot(tabs, { exportedAt });
  const changed = immutabilityProblems(previous, snap);
  if (changed.length) throw new Error(`Commercial offers change published versions:\n- ${changed.join('\n- ')}`);
  return snap;
}

export function checkOffersSnapshot(snap, refs = offerReferences()) {
  return snapshotProblems(snap, { refs });
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const from = arg('--from');
  const summary = (s) => Object.entries(s.counts).map(([k, n]) => `${n} ${k}`).join(', ');
  try {
    if (process.argv.includes('--check')) {
      const snap = readOffersSnapshot();
      if (!snap) {
        if (from) throw new Error(`${OFFERS_FILE} is missing. Run --from <export> --exported-at <ISO>`);
        console.log(`${OFFERS_FILE} is not published yet: /offers/ and the offer tools stay unavailable.`);
        process.exit(0);
      }
      const problems = checkOffersSnapshot(snap);
      if (problems.length) throw new Error(`${OFFERS_FILE} check FAILED:\n- ${problems.join('\n- ')}`);
      if (from) {
        const fresh = offersFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: snap.exported_at, previous: snap });
        if (json(fresh) !== json(snap)) throw new Error(`The workbook's offer tabs differ from ${OFFERS_FILE}: run --from with this export.`);
      }
      console.log(`${OFFERS_FILE} is valid: ${summary(snap)}; content ${snap.content_sha256}.`);
    } else if (from) {
      const exportedAt = arg('--exported-at');
      if (!exportedAt || Number.isNaN(Date.parse(exportedAt))) { console.error('--exported-at <ISO time of the workbook export> is required'); process.exit(2); }
      const snap = offersFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: new Date(exportedAt).toISOString() });
      mkdirSync(new URL('data/commercial-offers/', root), { recursive: true });
      writeFileSync(new URL(OFFERS_FILE, root), json(snap));
      console.log(`Wrote ${OFFERS_FILE}: ${summary(snap)}; content ${snap.content_sha256}. Next: node tools/build-pages.mjs.`);
    } else {
      console.error('usage: node --no-warnings tools/export-offers.mjs --from <export.json> --exported-at <ISO> | --check [--from <export.json>]');
      process.exit(2);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
