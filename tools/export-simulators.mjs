#!/usr/bin/env node
// Generate the public simulator atlas from the native master's Simulators tab.
// node tools/export-simulators.mjs --from <workbook.json> [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { buildEcosystem, loadEcosystemSource, serializeAtlas, workbenchAdapterIds } from './simulators-ecosystem.mjs';

const headers = ['RECORD_KIND', 'SIMULATOR_ID', 'SLUG', 'NAME', 'TYPE', 'PROVIDERS', 'SUMMARY',
  'RUN_MODE', 'EXPERIENCE_URL', 'REVIEWED_AT', 'PROFILE_JSON', 'FORMER_SOFTWARE_JSON'];
const modes = new Set(['Runs in browser', 'Recorded engine output', 'Provider access']);
const root = new URL('../', import.meta.url);

const input = process.argv[process.argv.indexOf('--from') + 1];
if (!process.argv.includes('--from') || !input) throw new Error('Provide --from <workbook.json>');
const { Simulators: rows } = JSON.parse(readFileSync(input, 'utf8'));
if (JSON.stringify(rows?.[0]) !== JSON.stringify(headers)) throw new Error('Unexpected Simulators header.');

const simulators = [];
const resources = [];
const ids = new Set();
const dates = new Set();
for (const [index, row] of rows.slice(1).entries()) {
  if (!row.some(Boolean)) continue;
  const [kind, id, slug, name, type, providers, summary, mode, path, date, profileText] = row;
  if (!id || ids.has(id) || !name || !summary || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`Invalid or duplicated Simulators record at row ${index + 2}`);
  }
  ids.add(id);
  dates.add(date);
  if (kind === 'resource' && new URL(path).protocol === 'https:') {
    resources.push({ id, name, summary, url: path });
    continue;
  }
  if (kind !== 'simulator' || !modes.has(mode) || (path && !path.startsWith('/simulators/'))) {
    throw new Error(`Unknown simulator record or run mode at row ${index + 2}`);
  }
  const profile = JSON.parse(profileText);
  if (profile.id !== id || profile.slug !== slug || profile.name !== name || profile.type !== type
      || profile.providers.join(' · ') !== providers || profile.functioning.text !== summary) {
    throw new Error(`Profile and visible columns disagree at row ${index + 2}`);
  }
  simulators.push({ ...profile, availability: { mode, path: path || null }, reviewedAt: date });
}
if (!simulators.length) throw new Error('The atlas must include a simulator.');
const base = { schemaVersion: 1, reviewedAt: [...dates].sort().at(-1), simulators, resources };
// The reviewed ecosystem layer (roles, relations, experiences, pathways, recipes) travels with the master records.
const ecosystem = buildEcosystem(base, loadEcosystemSource(), { workbenchIds: await workbenchAdapterIds(), requirePages: !process.argv.includes('--allow-missing-pages') });
const out = serializeAtlas({ ...base, ecosystem });
const atlas = new URL('data/simulators/atlas.json', root);
if (process.argv.includes('--check')) {
  if (readFileSync(atlas, 'utf8') !== out) throw new Error('The atlas does not match the master.');
} else writeFileSync(atlas, out);
console.log(`${simulators.length} simulator profiles and ${resources.length} resources verified against the master.`);
