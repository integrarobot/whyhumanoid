#!/usr/bin/env node
// Builds dist/worker.dashboard.js: the whole backend plus the premium app in one ES module, for deploying through
// the Cloudflare dashboard editor (no Wrangler token needed). Usage: node scripts/build-dashboard.mjs <esbuild path>
// With --staging it builds dist/worker.staging.js instead, for the TEST Worker only: the backend plus the public site
// of a pinned commit (scripts/staging-entry.js, variable STAGING_SITE_COMMIT).
// The test deployment was built with esbuild 0.27.7 and stripe 23.1.0; the same versions reproduce the same bytes.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fromDisk, releaseId } from './release-id.mjs';
import { applyBrand } from '../../tools/brand-view.mjs';

const here = new URL('./', import.meta.url);
// Filesystem paths, not URL paths: a checkout under "Why Humanoid?" or any folder with spaces or non-ASCII letters
// would otherwise reach esbuild percent-encoded (Why%20Humanoid%3F) and fail (27 Nov 2026).
const path = (p) => fileURLToPath(new URL(p, here));
const read = (p) => readFileSync(new URL(p, here), 'utf8');
// The legacy API-host dashboard has no static asset server; its shared navigation uses the public site.
const dashboardHtml = applyBrand(read('../public/index.html'), { app: true })
  .replaceAll('src="/assets/', 'src="https://whyhumanoid.com/assets/')
  .replaceAll('href="/assets/', 'href="https://whyhumanoid.com/assets/')
  .replaceAll('href="/planner/', 'href="https://whyhumanoid.com/planner/')
  .replaceAll('href="/reports/', 'href="https://whyhumanoid.com/reports/');
writeFileSync(
  new URL('.dashboard-assets.js', here),
  `export const indexHtml = ${JSON.stringify(dashboardHtml)};\nexport const premiumJs = ${JSON.stringify(read('../public/premium.js'))};\n`,
);
mkdirSync(new URL('../dist/', here), { recursive: true });
const staging = process.argv.includes('--staging');
const esbuild = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'esbuild';
const out = staging ? 'worker.staging.js' : 'worker.dashboard.js';
execFileSync(esbuild, [
  path(staging ? 'staging-entry.js' : 'dashboard-entry.js'),
  '--bundle', '--format=esm', '--platform=browser', '--conditions=worker,browser', '--minify', '--loader:.ttf=binary',
  `--define:WH_RELEASE=${JSON.stringify(releaseId(fromDisk(path('../../'))))}`,
  `--outfile=${path(`../dist/${out}`)}`, '--log-level=warning',
], { stdio: 'inherit' });
console.log(`built dist/${out}`);
