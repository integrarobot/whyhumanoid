#!/usr/bin/env node
// Builds data/deployments/commercial.json from the reviewed public statements in tools/commercial-evidence.json, the
// public Deployments rows and the public programme snapshot. Reads no private export.
//   node --no-warnings tools/commercial-evidence.mjs            write the snapshot
//   node --no-warnings tools/commercial-evidence.mjs --check    fail if it is not the build
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { COMMERCIAL_FILE, buildCommercial } from '../server/src/deployments/commercial.js';
import { PROGRAMS_FILE } from '../server/src/deployments/programs.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
export const readReview = () => read('tools/commercial-evidence.json');
export const buildFromRepository = () => buildCommercial(readReview(), read('data/preview/deployments.json').rows, read(PROGRAMS_FILE));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const snapshot = buildFromRepository();
  const body = `${JSON.stringify(snapshot, null, 1)}\n`;
  if (process.argv.includes('--check')) {
    if (readFileSync(new URL(COMMERCIAL_FILE, root), 'utf8') !== body) { console.error(`${COMMERCIAL_FILE} is not the build: run node --no-warnings tools/commercial-evidence.mjs`); process.exit(1); }
  } else writeFileSync(new URL(COMMERCIAL_FILE, root), body);
  console.log(`Commercial evidence ${process.argv.includes('--check') ? 'is current' : 'written'}: ${snapshot.counts.relationships} relationships, ${snapshot.counts.programmes} programmes, ${snapshot.counts.cases} cases.`);
}
