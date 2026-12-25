// The branch as the site's pointer, on a real Git server process and a disposable local repository. GitHub is not used.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { recoverSite, runSite, watch } from './adapter.mjs';
import { keys, page, proposal, reviewSite, TARGET, world } from './fixtures.mjs';
import { gitSite } from './git-site.mjs';
import { archive, sha256 } from './package.mjs';
import { exclusionProblems } from './sites.mjs';

const root = mkdtempSync(join(tmpdir(), 'wh-git-site-'));
after(() => rmSync(root, { recursive: true, force: true }));
for (const [k, v] of Object.entries({ GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com', GIT_CONFIG_GLOBAL: '/dev/null' })) process.env[k] = v;
let n = 0;
function hosted(base) {
  const dir = join(root, String(++n)), remote = join(dir, 'remote.git'), repo = join(dir, 'clone');
  const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  mkdirSync(repo, { recursive: true });
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]); git('init', '-q', '-b', 'work');
  const byDigest = new Map();
  // A reviewed commit: these site files over the given commit, with the rest of the repository beside them.
  const reviewed = (files, on = null, server = 'server 1') => {
    if (on) git('checkout', '-q', '--detach', on);
    git('rm', '-rq', '--ignore-unmatch', '.');
    for (const { path, bytes } of [...files, { path: 'server/x.js', bytes: Buffer.from(server) }]) { mkdirSync(dirname(join(repo, path)), { recursive: true }); writeFileSync(join(repo, path), bytes); }
    git('add', '-A', '-f'); git('commit', '-q', '--allow-empty', '-m', 'reviewed');
    const sha = git('rev-parse', 'HEAD');
    byDigest.set(sha256(archive(files)), sha);
    return sha;
  };
  const start = reviewed(base); const first = reviewed(base, start);
  git('push', '-q', remote, `${first}:refs/heads/main`);
  const main = () => git('ls-remote', remote, 'refs/heads/main').split('\t')[0];
  let pages = null; // null: Pages has deployed the branch
  const site = (admitted) => Object.assign(gitSite({ repo, remote, branch: 'main', release: (d) => byDigest.get(d), deployed: () => pages ?? main(), admitted }), { synthetic: true });
  return { dir, remote, repo, git, reviewed, first, main, site, lag: (sha) => { pages = sha; } };
}
const [BASE, NEXT, OTHER] = [page(), page({ 'index.html': 'n' }), page({ 'index.html': 'o' })];

test('the branch passes every exclusion probe that a Pages deployment fails', async () => {
  assert.deepEqual(await exclusionProblems(async () => {
    const h = hosted(BASE), admitted = new Set(), base = archive(BASE), next = archive(NEXT), other = archive(OTHER);
    h.reviewed(OTHER, h.reviewed(NEXT, h.first));
    const site = h.site((...a) => admitted.has(a.join())), { promote } = site;
    // The second publication is reviewed over the first once that one is out, as a real one is.
    site.promote = async (t, id, digest, prior, ...rest) => { if (digest === sha256(other) && prior === sha256(next)) h.reviewed(OTHER, h.main()); return promote(t, id, digest, prior, ...rest); };
    return { site, target: 'probe', base, next, other, generation: 2, grant: (g, digest) => { const a = 'e'.repeat(63) + g; admitted.add(['probe', g, a, digest].join()); return a; } };
  }), []);
});

test('nothing leaves the machine before the promotion', async () => {
  const h = hosted(BASE), site = h.site(() => true), refs = () => h.git('ls-remote', h.remote);
  h.reviewed(NEXT, h.first);
  const before = refs();
  await site.stage(archive(NEXT), sha256(archive(NEXT)));
  assert.equal(refs(), before);
});

test('the server refuses a push already on its way when the branch moves under it', async () => {
  const h = hosted(BASE), site = h.site(() => true);
  h.reviewed(NEXT, h.first);
  const moved = h.git('commit-tree', `${h.first}^{tree}`, '-p', h.first, '-m', 'another publication');
  h.git('push', '-q', h.remote, `${moved}:refs/heads/side`);
  // The hook runs after the server has received the push and before it moves the branch.
  const hook = join(h.remote, 'hooks', 'pre-receive');
  mkdirSync(dirname(hook), { recursive: true });
  writeFileSync(hook, `#!/bin/sh\nenv -u GIT_QUARANTINE_PATH git update-ref refs/heads/main ${moved}\n`); chmodSync(hook, 0o755);
  await assert.rejects(site.promote(TARGET, sha256(archive(NEXT)), sha256(archive(NEXT)), sha256(archive(BASE)), 2, 'a'));
  assert.equal(h.main(), moved);
});

test('a push prepared before the fence is refused by the server itself, without the adapter', async () => {
  const h = hosted(BASE), site = h.site(() => true), late = h.reviewed(NEXT, h.first);
  assert.deepEqual(await site.fence(TARGET, 2), { fenced: true, active: sha256(archive(BASE)) });
  const fenced = h.main();
  assert.equal(h.git('rev-parse', `${fenced}^{tree}`), h.git('rev-parse', `${h.first}^{tree}`), 'the fence changes no file');
  assert.throws(() => h.git('push', '-q', h.remote, `${late}:refs/heads/main`));
  assert.throws(() => h.git('push', '-q', `--force-with-lease=refs/heads/main:${h.first}`, h.remote, `${late}:refs/heads/main`));
  assert.equal(h.main(), fenced);
  assert.deepEqual(await site.fence(TARGET, 2), { fenced: true, active: sha256(archive(BASE)) }, 'closing it again is safe');
  assert.equal(h.main(), fenced);
});

test('a commit reviewed on an older branch would undo code merged since: refused', async () => {
  const h = hosted(BASE), site = h.site(() => true);
  h.reviewed(NEXT, h.first);
  h.git('push', '-q', h.remote, `${h.reviewed(BASE, h.first, 'server 2')}:refs/heads/main`);
  h.reviewed(NEXT, h.first);
  await assert.rejects(site.promote(TARGET, sha256(archive(NEXT)), sha256(archive(NEXT)), sha256(archive(BASE)), 2, 'a'), /not based on the current one/);
});

test('a whole publication over Git: pending until Pages has deployed it, then confirmed; somebody else\'s push is seen', async () => {
  const w = await world(), h = hosted(w.files), next = page({ 'news/index.html': 'news 2' });
  h.reviewed(next, h.first);
  const site = h.site((target, generation, approval, digest) => Boolean(w.db.prepare("SELECT 1 FROM publication WHERE target=? AND generation=? AND approval=? AND artifact=? AND state='pending'").get(target, generation, approval, digest)));
  const [step] = w.co.reserve(proposal(w, 'e1', 'editorial', next, w.live)), r = reviewSite(w, step, next, w.live), d1 = w.env.production.d1, { worker } = w.env.production;
  w.co.approveSite(step.generation, r, keys, w.now + 1);
  h.lag(h.first);
  assert.equal((await runSite(w.co, w.db, step.generation, { ...r, site, d1, worker })).state, 'pending');
  assert.equal(await recoverSite(w.co, w.db, step.generation, { ctx: r.ctx, site, d1, worker }), 'pending');
  assert.equal(await recoverSite(w.co, w.db, step.generation, { ctx: r.ctx, site, d1, worker, fence: true }), 'pending', 'the branch already moved: it cannot be closed as not applied');
  h.lag(null);
  assert.equal(await recoverSite(w.co, w.db, step.generation, { ctx: r.ctx, site, d1, worker }), 'published');
  assert.equal(await watch(w.co, site, TARGET), false);
  // Without a branch rule Git accepts this push. It is noticed afterwards, and both routes stop.
  h.git('push', '-q', h.remote, `${h.reviewed(OTHER, h.main())}:refs/heads/main`);
  assert.match(await watch(w.co, site, TARGET), /^drift-/);
});
