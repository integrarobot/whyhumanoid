#!/usr/bin/env node
// Robot Commercial Links, public snapshot (Javier, 1 Dec 2026). Reads the optional tab "Robot Commercial Links" of a
// PRIVATE workbook export (kept outside Git: an object mapping exact tab names to arrays of rows, header row first),
// validates it with server/src/robots/commercial-links.js against the published Humanoids catalogue and the
// Integrators atlas, and writes data/robots/commercial-links.json. The master is the only source of these rows.
// A workbook without the tab is valid: the snapshot is then empty and robot pages show the master-derived routes only.
//
//   node --no-warnings tools/export-robot-links.mjs --from <export.json> --exported-at <ISO time of the export>
//   node --no-warnings tools/export-robot-links.mjs --check                  (CI: the committed snapshot is valid)
//   node --no-warnings tools/export-robot-links.mjs --check --from <export>  (also: the workbook matches it)

import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HEADERS, PRICE_HEADER, TAB, commercialProblems, publicLinks, readCommercialLinks } from '../server/src/robots/commercial-links.js';
import { PLATFORMS } from '../server/src/integrators/catalogue.js';

const root = new URL('../', import.meta.url);
export const LINKS_FILE = 'data/robots/commercial-links.json';
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const json = (v) => `${JSON.stringify(v, null, 1)}\n`;
const NOTE = 'Reviewed routes to makers, providers and marketplace listings, each with its availability, scope, source and review date. A route is not an endorsement, a ranking or a confirmation of stock, price or delivery; a reservation is not a delivery. Free.';

const urlsIn = (v) => String(v ?? '').match(/https:\/\/[^\s|;,]+/g) ?? [];
// What the validator checks rows against: the published catalogue, the Integrators atlas and its reviewed mapping.
export function references() {
  const catalogue = read('data/humanoids-catalogue.json').records;
  const review = read('tools/integrators-review.json');
  const byLabRobot = new Map(catalogue.map((r) => [`${r.Lab}|${r.Robot}`, r.id]));
  return {
    catalogue: new Map(catalogue.map((r) => [String(r.id), { Robot: r.Robot, Lab: r.Lab, Web: r.Web, sources: urlsIn(r['Sources / checked']) }])),
    otherModels: new Map((existsSync(new URL('data/other-robots/atlas.json', root)) ? read('data/other-robots/atlas.json').models : [])
      .filter((r) => !r.canonical_catalogue_url).map((r) => [r.model_id, { Robot: r.name }])),
    providers: new Map(read('data/integrators/atlas.json').providers.map((p) => [p.id, {
      status: p.status, url: p.url, sources: p.sources ?? [], roles: p.tags.roles ?? [], confirmed: p.tags.capability_platforms ?? [],
      citedRobots: p.links.robots.filter((x) => x.excerpt).map((x) => x.id),
    }])),
    platformRobot: new Map((review.robot_links ?? []).filter((l) => l.platform && byLabRobot.has(`${l.lab}|${l.robot}`)).map((l) => [l.platform, byLabRobot.get(`${l.lab}|${l.robot}`)])),
    platforms: PLATFORMS.map((p) => ({ id: p.id, maker: p.maker })),
  };
}

export function buildLinksSnapshot(rows, { exportedAt, present }) {
  const links = publicLinks(rows ?? []);
  return {
    title: 'Robot Commercial Links', version: 1, note: NOTE, exported_at: exportedAt,
    source: { tab: TAB, present },
    counts: { links: links.length, robots: new Set(links.map((l) => l.robot_id)).size, providers: new Set(links.map((l) => l.provider_id).filter(Boolean)).size },
    links,
  };
}

// The snapshot from an export. Throws with every problem listed.
export function linksFromExport(values, { exportedAt, refs = references() }) {
  const read_ = readCommercialLinks(values);
  const problems = [...read_.problems, ...(read_.rows ? commercialProblems(read_.rows, refs) : [])];
  if (problems.length) throw new Error(`Robot Commercial Links is not valid:\n- ${problems.join('\n- ')}`);
  return buildLinksSnapshot(read_.rows, { exportedAt, present: Boolean(read_.rows) });
}

export function readLinksSnapshot() {
  const url = new URL(LINKS_FILE, root);
  return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null;
}

// Re-validate a committed snapshot under the same rules (CI), and that it is exactly what its own rows produce.
export function linksSnapshotProblems(snap, refs = references()) {
  if (!snap || snap.version !== 1 || !Array.isArray(snap.links) || !snap.source) return ['snapshot shape is not version 1'];
  if (Number.isNaN(Date.parse(snap.exported_at))) return ['exported_at is not a date'];
  const rows = snap.links.map((l, i) => ({ sheet_row: i + 2, ...Object.fromEntries([...HEADERS, PRICE_HEADER].map((h) => { const f = h.toLowerCase().replace(/[^a-z0-9]+/g, '_'); return [f, l[f] === undefined || l[f] === null ? '' : String(l[f])]; })) }));
  const problems = commercialProblems(rows, refs);
  const again = buildLinksSnapshot(rows, { exportedAt: snap.exported_at, present: snap.source.present });
  if (json(again) !== json(snap)) problems.push('snapshot differs from the one its own rows produce (hand edits or extra fields)');
  if (!snap.source.present && snap.links.length) problems.push('links listed although the tab was absent');
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const from = arg('--from');
  const summary = (s) => `${s.counts.links} routes for ${s.counts.robots} robots, ${s.counts.providers} providers (tab present: ${s.source.present ? 'yes' : 'no'})`;
  try {
    if (process.argv.includes('--check')) {
      const snap = readLinksSnapshot();
      if (!snap) throw new Error(`${LINKS_FILE} is missing. Run --from <export> --exported-at <ISO>`);
      const problems = linksSnapshotProblems(snap);
      if (problems.length) throw new Error(`${LINKS_FILE} check FAILED:\n- ${problems.join('\n- ')}`);
      if (from) {
        const fresh = linksFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: snap.exported_at });
        if (json(fresh) !== json(snap)) throw new Error(`The workbook's ${TAB} differs from ${LINKS_FILE}: run --from with this export.`);
      }
      console.log(`${LINKS_FILE} is valid: ${summary(snap)}.`);
    } else if (from) {
      const exportedAt = arg('--exported-at');
      if (!exportedAt || Number.isNaN(Date.parse(exportedAt))) { console.error('--exported-at <ISO time of the workbook export> is required'); process.exit(2); }
      const snap = linksFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: new Date(exportedAt).toISOString() });
      mkdirSync(new URL('data/robots/', root), { recursive: true });
      writeFileSync(new URL(LINKS_FILE, root), json(snap));
      console.log(`Wrote ${LINKS_FILE}: ${summary(snap)}. Next: node tools/build-pages.mjs.`);
    } else {
      console.error('usage: node --no-warnings tools/export-robot-links.mjs --from <export.json> --exported-at <ISO> | --check [--from <export.json>]');
      process.exit(2);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
