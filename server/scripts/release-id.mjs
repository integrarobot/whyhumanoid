#!/usr/bin/env node
// One identity for the code and the data compiled into the Worker: the hash of every repository file that takes part in
// its bundles, plus the locked dependencies. The bundle carries it (GET /v1/release), so anybody can check which data the
// deployed Worker holds without a Cloudflare credential. It names the sources, not the bytes: the reviewer signs those.
//   node server/scripts/release-id.mjs [full commit id]      no commit: the files on disk
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PACKAGE = 'server/package.json';
// The two bundles (production and TEST), what builds them, what the build reads, and the locked dependencies.
const ROOTS = ['server/scripts/dashboard-entry.js', 'server/scripts/staging-entry.js', 'server/scripts/build-dashboard.mjs', 'server/package-lock.json',
  'server/public/index.html', 'server/public/premium.js', 'assets/whyhumanoid-logo.svg', 'assets/service-nav.js', 'assets/service-nav.css'];
const GENERATED = 'server/scripts/.dashboard-assets.js'; // written by the build from the files above
// Only these keys of a shared file reach the Worker: a new news address must not ask for a deployment.
export const KEYS_USED = { 'tools/permalinks.json': ['other_robot_atlas'] };
// Any quoted relative path to a module or data file counts, whatever the syntax around it: one too many is harmless, one
// missing is not. The build also compares this list with what esbuild really bundled, and fails if something is missing.
const PATHS = /['"`](\.{1,2}\/[^'"`\n$]+?\.(?:[cm]?[jt]s|json|ttf))['"`]/g;

export function releaseInputs(read) {
  // package.json maps '#name' to one file for the Worker and another for Node (its "imports").
  const mapped = Object.values(JSON.parse(read(PACKAGE)).imports ?? {}).map((v) => posix.join('server', v.worker ?? v.browser ?? v.default ?? v));
  const files = new Map([[PACKAGE, read(PACKAGE)]]), queue = [...ROOTS, ...mapped];
  while (queue.length) {
    const path = queue.pop();
    if (files.has(path) || path === GENERATED) continue;
    const bytes = read(path);
    files.set(path, bytes);
    if (/\.[cm]?[jt]s$/.test(path) && path !== 'server/public/premium.js') for (const m of bytes.toString('utf8').matchAll(PATHS)) queue.push(posix.join(posix.dirname(path), m[1]));
  }
  return files;
}
// The files esbuild put in a bundle (its metafile, paths from the repository root) that the identity does not cover.
export const uncovered = (metafile, read) => { const known = releaseInputs(read); return Object.keys(metafile.inputs).filter((p) => !p.includes('node_modules/') && p !== GENERATED && !known.has(p)); };
export function releaseId(read) {
  const sha = (b) => createHash('sha256').update(b).digest('hex');
  const rows = [...releaseInputs(read)].sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, bytes]) => {
    if (!KEYS_USED[path]) return [path, sha(bytes)];
    const all = JSON.parse(bytes);
    return [path, sha(JSON.stringify(KEYS_USED[path].map((k) => [k, all[k] ?? null])))];
  });
  return sha(JSON.stringify(rows));
}
export const fromDisk = (root) => (path) => readFileSync(posix.join(root, path));
export const fromGit = (root, commit) => (path) => execFileSync('git', ['-C', root, 'cat-file', 'blob', `${commit}:${path}`], { maxBuffer: 1e9 });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = fileURLToPath(new URL('../../', import.meta.url)), commit = process.argv[2];
  if (commit && !/^[0-9a-f]{40}$/.test(commit)) throw Error('a full commit id is required');
  console.log(releaseId(commit ? fromGit(root, commit) : fromDisk(root)));
}
