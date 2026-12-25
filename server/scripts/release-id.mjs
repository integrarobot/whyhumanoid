#!/usr/bin/env node
// One identity for the code and the data compiled into the Worker: the hash of every repository file reachable from
// server/src/worker.js, plus the locked dependencies. The bundle carries it (GET /v1/release), so anybody can check
// which data the deployed Worker holds without a Cloudflare credential.
//   node server/scripts/release-id.mjs [full commit id]      no commit: the files on disk
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PACKAGE = 'server/package.json', ENTRY = 'server/src/worker.js', LOCK = 'server/package-lock.json';
// Only these keys of a shared file reach the Worker: a new news address must not ask for a deployment.
export const KEYS_USED = { 'tools/permalinks.json': ['other_robot_atlas'] };
const IMPORTS = /(?:^|[\s;}])(?:import|export)\s*(?:[\w*{][^'";]*?\sfrom\s*|[\w*{][^'";]*?\}\s*from\s*)?['"](\.[^'"]+)['"]|\b(?:import|require)\(\s*['"](\.[^'"]+)['"]/g;

export function releaseInputs(read) {
  // package.json maps '#name' to one file for the Worker and another for Node (its "imports").
  const mapped = Object.values(JSON.parse(read(PACKAGE)).imports ?? {}).map((v) => posix.join('server', v.worker ?? v.browser ?? v.default ?? v));
  const files = new Map([[LOCK, read(LOCK)], [PACKAGE, read(PACKAGE)]]), queue = [ENTRY, ...mapped];
  while (queue.length) {
    const path = queue.pop();
    if (files.has(path)) continue;
    const bytes = read(path);
    files.set(path, bytes);
    if (/\.m?js$/.test(path)) for (const m of bytes.toString('utf8').matchAll(IMPORTS)) queue.push(posix.join(posix.dirname(path), m[1] ?? m[2]));
  }
  return files;
}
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
