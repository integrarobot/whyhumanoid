#!/usr/bin/env node
// Other Robots atlas, public snapshot (Javier, 1 Dec 2026). Reads the six optional native tabs of a PRIVATE workbook
// export (kept outside Git: an object mapping exact tab titles to arrays of rows, header row first), validates them with
// server/src/other-robots/atlas.js (contract: ops/other-robots/master-contract.md) and writes the free public snapshot
// data/other-robots/atlas.json with the published rows only. The master is the only source: this tool never fills,
// infers or merges values from elsewhere, and never writes test rows.
//
// Site references must resolve: every path is a current page of sitemap.xml; a canonical /other-robots/<slug>/ is a
// legacy entry of the Other Robots list; an existing integrator is a provider of the Integrators atlas; a LEGACY NAME
// names exactly one legacy entry. Without the six tabs the export refuses to write and the published snapshot stays.
//
//   node --no-warnings tools/export-other-robots.mjs --from <export.json> --exported-at <ISO time of the export>
//   node --no-warnings tools/export-other-robots.mjs --check                  (CI: the committed snapshot is valid)
//   node --no-warnings tools/export-other-robots.mjs --check --from <export>  (also: the workbook matches it)

import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildOtherRobotsSnapshot, otherRobotsProblems, placeNames, readOtherRobots, snapshotProblems } from '../server/src/other-robots/atlas.js';
import * as geo from '../server/src/search/geo.js';
import * as vocabulary from '../server/src/search/vocabulary.js';
import { declaredMakerRoutes, readMakersConfig } from './other-robots-makers.mjs';

const root = new URL('../', import.meta.url);
export const OTHER_ROBOTS_FILE = 'data/other-robots/atlas.json';
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const json = (v) => `${JSON.stringify(v, null, 1)}\n`;
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));

// What the snapshot may point to on the site, from the committed build.
export function siteReferences() {
  const sitemap = readFileSync(new URL('sitemap.xml', root), 'utf8');
  const pages = new Set([...sitemap.matchAll(/<loc>https:\/\/whyhumanoid\.com(\/[^<]*)<\/loc>/g)].map((m) => m[1]));
  // Company pages declared by the reviewed maker file (tools/other-robots-makers.json) are valid targets before they
  // are published; the file is validated first and its manufacturer chain is enforced when the pages are built.
  for (const route of declaredMakerRoutes(readMakersConfig(root))) pages.add(route);
  const pagesJson = read('data/pages.json');
  const integrators = new Set(Object.entries(pagesJson.companies).filter(([k]) => k.startsWith('int_')).map(([, v]) => v));
  const legacy = read('data/preview/other-robots.json').rows;
  return { pages, integrators, legacy, places: placeNames(geo, vocabulary) };
}

// Problems of site references (paths, legacy entries, integrators); the contract rules are in the validator.
export function referenceProblems(tabs, refs) {
  const out = [];
  const pub = (k) => (tabs[k] ?? []).filter((r) => r.review_status === 'published');
  const page = (p) => refs.pages.has(String(p).replace(/#.*$/, ''));
  const legacyPaths = new Set([...refs.pages].filter((p) => /^\/other-robots\/[a-z0-9-]+\/$/.test(p)));
  const canonicalTaken = new Map();
  for (const r of pub('models')) {
    const at = `Other Robot Models ${r.model_id}`;
    if (r.canonical_catalogue_url) {
      if (!page(r.canonical_catalogue_url)) out.push(`${at}: CANONICAL CATALOGUE URL ${r.canonical_catalogue_url} is not a current page`);
      else if (r.canonical_catalogue_url.startsWith('/other-robots/') && !legacyPaths.has(r.canonical_catalogue_url)) out.push(`${at}: CANONICAL CATALOGUE URL ${r.canonical_catalogue_url} is not a legacy Other Robots entry`);
      if (canonicalTaken.has(r.canonical_catalogue_url)) out.push(`${at}: CANONICAL CATALOGUE URL ${r.canonical_catalogue_url} is already the page of ${canonicalTaken.get(r.canonical_catalogue_url)}`);
      canonicalTaken.set(r.canonical_catalogue_url, r.model_id);
    }
    if (r.legacy_name) {
      const n = refs.legacy.filter((e) => e.name === r.legacy_name).length;
      if (n === 0) out.push(`${at}: LEGACY NAME "${r.legacy_name}" is not the exact name of a legacy Other Robots entry`);
      if (n > 1) out.push(`${at}: LEGACY NAME "${r.legacy_name}" names ${n} legacy entries; leave it empty or set CANONICAL CATALOGUE URL`);
    }
  }
  for (const r of pub('cases')) {
    const at = `Other Robot Cases ${r.case_id}`;
    if (r.existing_deployment_url && !page(r.existing_deployment_url)) out.push(`${at}: EXISTING DEPLOYMENT URL ${r.existing_deployment_url} is not a current Deployments case`);
    if (r.humanoid_coexistence?.humanoid_path && !page(r.humanoid_coexistence.humanoid_path)) out.push(`${at}: humanoid_path ${r.humanoid_coexistence.humanoid_path} is not a current humanoid page`);
  }
  for (const r of pub('providers')) {
    if (r.existing_integrator_url && !refs.integrators.has(r.existing_integrator_url)) out.push(`Other Robot Providers ${r.provider_id}: EXISTING INTEGRATOR URL ${r.existing_integrator_url} is not a provider profile of the Integrators atlas`);
  }
  for (const r of pub('links')) {
    if (String(r.to_id_or_url ?? '').startsWith('/') && !page(r.to_id_or_url)) out.push(`Other Robot Links ${r.link_id}: ${r.to_id_or_url} is not a current page`);
  }
  for (const r of pub('scenarios')) {
    for (const s of r.steps ?? []) if (s?.actor?.kind === 'humanoid' && s.actor.ref && !page(s.actor.ref)) out.push(`Other Robot Scenarios ${r.scenario_id}: humanoid ${s.actor.ref} is not a current page`);
  }
  return out;
}

// The snapshot from an export. Throws with every problem listed.
export function otherRobotsFromExport(values, { exportedAt, refs = siteReferences() }) {
  const tabs = readOtherRobots(values);
  const problems = [...tabs.problems];
  if (!problems.length) problems.push(...otherRobotsProblems(tabs, { countries: refs.places }), ...referenceProblems(tabs, refs));
  if (problems.length) throw new Error(`Other Robots atlas is not valid:\n- ${problems.join('\n- ')}`);
  return buildOtherRobotsSnapshot(tabs, { exportedAt });
}

export function readOtherRobotsSnapshot() {
  const url = new URL(OTHER_ROBOTS_FILE, root);
  return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null;
}
export function checkOtherRobotsSnapshot(snap, refs = siteReferences()) {
  const problems = snapshotProblems(snap, { countries: refs.places });
  if (problems.length) return problems;
  const tabs = Object.fromEntries(['families', 'models', 'cases', 'providers', 'links', 'scenarios'].map((k) => [k, snap[k].map((r) => ({ ...r, review_status: 'published' }))]));
  return referenceProblems(tabs, refs);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const from = arg('--from');
  const summary = (s) => Object.entries(s.counts).map(([k, n]) => `${n} ${k}`).join(', ');
  try {
    if (process.argv.includes('--check')) {
      const snap = readOtherRobotsSnapshot();
      if (!snap) {
        if (from) throw new Error(`${OTHER_ROBOTS_FILE} is missing. Run --from <export> --exported-at <ISO>`);
        // Before the first reviewed export the section keeps its legacy layout: nothing to check.
        console.log(`${OTHER_ROBOTS_FILE} is not published yet: Other Robots keeps its legacy list.`);
        process.exit(0);
      }
      const problems = checkOtherRobotsSnapshot(snap);
      if (problems.length) throw new Error(`${OTHER_ROBOTS_FILE} check FAILED:\n- ${problems.join('\n- ')}`);
      if (from) {
        const fresh = otherRobotsFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: snap.exported_at });
        if (json(fresh) !== json(snap)) throw new Error(`The workbook's Other Robot tabs differ from ${OTHER_ROBOTS_FILE}: run --from with this export.`);
      }
      console.log(`${OTHER_ROBOTS_FILE} is valid: ${summary(snap)}; content ${snap.content_sha256}.`);
    } else if (from) {
      const exportedAt = arg('--exported-at');
      if (!exportedAt || Number.isNaN(Date.parse(exportedAt))) { console.error('--exported-at <ISO time of the workbook export> is required'); process.exit(2); }
      const snap = otherRobotsFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: new Date(exportedAt).toISOString() });
      mkdirSync(new URL('data/other-robots/', root), { recursive: true });
      writeFileSync(new URL(OTHER_ROBOTS_FILE, root), json(snap));
      console.log(`Wrote ${OTHER_ROBOTS_FILE}: ${summary(snap)}; content ${snap.content_sha256}. Next: node tools/build-pages.mjs.`);
    } else {
      console.error('usage: node --no-warnings tools/export-other-robots.mjs --from <export.json> --exported-at <ISO> | --check [--from <export.json>]');
      process.exit(2);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
