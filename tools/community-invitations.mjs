#!/usr/bin/env node
// Prepare a private Worker secret for the reviewed community invite flow. Never sends email or changes billing.
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { resolve, dirname, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { parseCommunityEmails } from '../server/src/community/access.js';
export function prepareInvitations(input) {
  const values = input.trim().startsWith('[') ? JSON.parse(input) : input.split(/\r?\n/).filter((v) => v.trim());
  if (!Array.isArray(values) || values.length > 1000) throw new Error('Expected at most 1,000 email addresses.');
  const normalized = values.map((value, i) => {
    if (typeof value !== 'string') throw new Error(`Invalid address on entry ${i + 1}.`);
    const parsed = parseCommunityEmails(value);
    if (parsed.length !== 1 || parsed[0] !== value.trim().toLowerCase()) throw new Error(`Invalid address on entry ${i + 1}.`);
    return parsed[0];
  });
  const emails = [...new Set(normalized)].sort();
  return { secret: { COMMUNITY_ACCESS_EMAILS: emails.join('\n') }, summary: { input_count: values.length, eligible_count: emails.length, duplicates_removed: values.length - emails.length, sha256: createHash('sha256').update(emails.join('\n')).digest('hex') } };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.some((v, i) => i % 2 === 0 && !['--from', '--out'].includes(v)) || args.length % 2) throw new Error('Usage: community-invitations.mjs --from <private file> [--out <new private secret JSON>]');
    const opts = Object.fromEntries(Array.from({ length: args.length / 2 }, (_, i) => [args[2*i], args[2*i+1]]));
    if (!opts['--from']) throw new Error('--from is required.');
    const result = prepareInvitations(readFileSync(opts['--from'], 'utf8'));
    if (opts['--out']) {
      const out = resolve(opts['--out']);
      const repo = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
      const destination = resolve(realpathSync(dirname(out)), out.split(sep).at(-1));
      const rel = relative(repo, destination);
      if (!rel.startsWith('..' + sep) && !isAbsolute(rel)) throw new Error('Secret output must be outside the repository.');
      writeFileSync(destination, JSON.stringify(result.secret) + '\n', { mode: 0o600, flag: 'wx' });
    }
    console.log(JSON.stringify({ ...result.summary, mode: opts['--out'] ? 'prepared_private_secret' : 'dry_run' }));
  } catch (e) { console.error(e instanceof SyntaxError ? 'Invalid JSON input.' : e.message); process.exitCode = 1; }
}
