// The dashboard bundle build (scripts/build-dashboard.mjs) from a checkout whose path has spaces, non-ASCII letters
// and a question mark, as "Why Humanoid?" does (27 Nov 2026). esbuild must receive real filesystem paths, never the
// percent-encoded URL path. A stand-in esbuild records its arguments, so the test needs no network or toolchain.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, chmodSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromDisk, releaseId, releaseInputs } from '../scripts/release-id.mjs';

test('the bundle build passes real paths to esbuild from a folder named "Why Humanoid? Ñandú"', () => {
  const base = mkdtempSync(join(tmpdir(), 'wh-'));
  const root = join(base, 'Why Humanoid? Ñandú', 'server');
  try {
    const repo = fileURLToPath(new URL('../../', import.meta.url));
    for (const p of releaseInputs(fromDisk(repo)).keys()) cpSync(join(repo, p), join(root, '..', p), { recursive: true });
    const fake = join(base, 'fake esbuild.mjs');
    writeFileSync(fake, `#!/usr/bin/env node
import { existsSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname } from 'node:path';
const [entry, ...rest] = process.argv.slice(2);
const out = rest.find((a) => a.startsWith('--outfile=')).slice(10);
appendFileSync(${JSON.stringify(join(base, 'args.json'))}, JSON.stringify({ entry, out, define: rest.find((a) => a.startsWith('--define:')) }) + '\\n');
if (!existsSync(entry) || !existsSync(dirname(out))) process.exit(3);
writeFileSync(out, 'bundle of ' + entry);
writeFileSync(rest.find((a) => a.startsWith('--metafile=')).slice(11), JSON.stringify({ inputs: process.env.EXTRA_INPUT ? { [process.env.EXTRA_INPUT]: {} } : { 'server/src/worker.js': {}, 'server/node_modules/stripe/x.js': {} } }));
`);
    chmodSync(fake, 0o755);
    for (const flag of [[], ['--staging']]) execFileSync(process.execPath, [join(root, 'scripts', 'build-dashboard.mjs'), fake, ...flag], { stdio: 'pipe' });
    const calls = readFileSync(join(base, 'args.json'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(calls.length, 2);
    for (const { entry, out } of calls) {
      assert.ok(entry.includes('Why Humanoid? Ñandú') && out.includes('Why Humanoid? Ñandú'), `${entry} | ${out}`);
      assert.doesNotMatch(entry + out, /%20|%3F|%C3/);
    }
    assert.ok(existsSync(join(root, 'dist', 'worker.dashboard.js')) && existsSync(join(root, 'dist', 'worker.staging.js')));
    assert.deepEqual(calls.map((c) => JSON.parse(JSON.parse(c.define.slice('--define:WH_RELEASE='.length)))), ['production', 'test'].map((build) => ({ release: releaseId(fromDisk(repo)), build })), 'each bundle carries the identity of its sources and its environment');
    assert.throws(() => execFileSync(process.execPath, [join(root, 'scripts', 'build-dashboard.mjs'), fake], { stdio: 'pipe', env: { ...process.env, EXTRA_INPUT: 'server/src/forgotten.js' } }), /does not cover server\/src\/forgotten\.js/);
    assert.ok(!existsSync(join(root, 'dist', 'worker.dashboard.js')), 'and no bundle is left');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
