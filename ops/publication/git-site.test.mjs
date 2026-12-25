// The branch as the site's pointer, on a real Git server process and a disposable local repository. GitHub is not used.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { recoverSite, runSite, watch } from './adapter.mjs';
import { keys, page, proposal, reviewSite, TARGET, world } from './fixtures.mjs';
import { fromGit, releaseId } from '../../server/scripts/release-id.mjs';
import { gitSite } from './git-site.mjs';
import { archive, sha256 } from './package.mjs';
import { exclusionProblems } from './sites.mjs';

const root = mkdtempSync(join(tmpdir(), 'wh-git-site-'));
after(() => rmSync(root, { recursive: true, force: true }));
for (const [k, v] of Object.entries({ GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com', GIT_CONFIG_GLOBAL: '/dev/null' })) process.env[k] = v;
let n = 0;
const CONFIG = 'exclude: [server]\n';
// The rest of the repository, beside the site: what a release identity needs, reduced to stubs.
const REST = { '_config.yml': CONFIG, 'server/package.json': '{}', 'server/package-lock.json': '{}', 'server/src/worker.js': 'export default 1;', 'server/scripts/dashboard-entry.js': "import w from '../src/worker.js';",
  ...Object.fromEntries(['server/scripts/staging-entry.js', 'server/scripts/build-dashboard.mjs', 'server/public/index.html', 'server/public/premium.js'].map((f) => [f, '//'])) };
const SITE_ASSETS = Object.fromEntries(['assets/whyhumanoid-logo.svg', 'assets/service-nav.js', 'assets/service-nav.css'].map((f) => [f, f.endsWith('.svg') ? '<svg xmlns="http://www.w3.org/2000/svg"></svg>' : 'x']));
const files = (over = {}) => page({ ...SITE_ASSETS, ...over });
const digestOf = (f) => sha256(archive(f));
function hosted(base) {
  const dir = join(root, String(++n)), remote = join(dir, 'remote.git'), repo = join(dir, 'clone');
  const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  mkdirSync(repo, { recursive: true });
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]); git('init', '-q', '-b', 'work');
  // A commit with these site files and the rest of the repository, over the given one.
  const commit = (site, on = null, rest = {}, message = 'reviewed') => {
    if (on) { git('fetch', '-q', remote, on); git('checkout', '-q', '--detach', on); }
    git('rm', '-rq', '--ignore-unmatch', '.');
    for (const [path, bytes] of [...site.map((f) => [f.path, f.bytes]), ...Object.entries({ ...REST, ...rest })]) { mkdirSync(dirname(join(repo, path)), { recursive: true }); writeFileSync(join(repo, path), bytes); }
    git('add', '-A', '-f'); git('commit', '-q', '--allow-empty', '-m', message);
    return git('rev-parse', 'HEAD');
  };
  const push = (sha) => git('push', '-q', remote, `${sha}:refs/heads/main`);
  const first = commit(base, commit(base)); push(first);
  const main = () => git('ls-remote', remote, 'refs/heads/main').split('\t')[0], worker = releaseId(fromGit(repo, first));
  const configs = [sha256(CONFIG)];
  let pages = null; // null: Pages has deployed the branch
  const book = new Map(), approval = (g) => 'e'.repeat(60) + String(g).padStart(4, '0');
  const site = (signed = (g) => book.get(g) ?? null) => Object.assign(gitSite({ repo, remote, branch: 'main', signed, deployed: () => pages ?? main(), configs }), { synthetic: true });
  // What the reviewer signs for a generation, without a coordinator.
  const sign = (g, sha, over = {}) => { book.set(g, { sha, approval: approval(g), worker, pending: true, ...over }); return approval(g); };
  return { configs, remote, repo, git, commit, push, first, main, worker, site, sign, approval, lag: (sha) => { pages = sha; } };
}
const [BASE, NEXT, OTHER] = [files(), files({ 'index.html': 'n' }), files({ 'index.html': 'o' })];
const promote = (site, f, prior, g, a) => site.promote(TARGET, digestOf(f), digestOf(f), digestOf(prior), g, a);

test('the branch passes every exclusion probe that a Pages deployment fails', async () => {
  assert.deepEqual(await exclusionProblems(async () => {
    const h = hosted(BASE), site = h.site(), byDigest = new Map([NEXT, OTHER].map((f) => [digestOf(f), f]));
    // Signed for the commit being served at that moment; the second publication is reviewed again once the first is out.
    const grant = (g, digest) => h.sign(g, h.commit(byDigest.get(digest), h.first)), real = site.promote;
    site.promote = async (t, id, digest, prior, g, a) => { if (prior === digestOf(NEXT)) h.sign(g, h.commit(byDigest.get(digest), h.main())); return real(t, id, digest, prior, g, a); };
    return { site, target: 'probe', base: archive(BASE), next: archive(NEXT), other: archive(OTHER), generation: 2, grant };
  }), []);
});

test('nothing leaves the machine before the promotion', async () => {
  const h = hosted(BASE), refs = () => h.git('ls-remote', h.remote);
  h.commit(NEXT, h.first);
  const before = refs();
  await h.site().stage(archive(NEXT), digestOf(NEXT));
  assert.equal(refs(), before);
});

test('the server refuses a push already on its way when the branch moves under it', async () => {
  const h = hosted(BASE), a = h.sign(2, h.commit(NEXT, h.first));
  const moved = h.git('commit-tree', `${h.first}^{tree}`, '-p', h.first, '-m', 'another publication');
  h.git('push', '-q', h.remote, `${moved}:refs/heads/side`);
  // The hook runs after the server has received the push and before it moves the branch.
  const hook = join(h.remote, 'hooks', 'pre-receive');
  mkdirSync(dirname(hook), { recursive: true });
  writeFileSync(hook, `#!/bin/sh\nenv -u GIT_QUARANTINE_PATH git update-ref refs/heads/main ${moved}\n`); chmodSync(hook, 0o755);
  await assert.rejects(promote(h.site(), NEXT, BASE, 2, a), /push/);
  assert.equal(h.main(), moved);
});

test('a push prepared before the fence is refused by the server itself, without the adapter', async () => {
  const h = hosted(BASE), site = h.site(), late = h.commit(NEXT, h.first);
  h.sign(2, late);
  assert.deepEqual(await site.fence(TARGET, 2), { fenced: true, active: digestOf(BASE) });
  const fenced = h.main();
  assert.equal(h.git('rev-parse', `${fenced}^{tree}`), h.git('rev-parse', `${h.first}^{tree}`), 'the fence changes no file');
  assert.throws(() => h.push(late));
  assert.throws(() => h.git('push', '-q', `--force-with-lease=refs/heads/main:${h.first}`, h.remote, `${late}:refs/heads/main`));
  assert.deepEqual(await site.fence(TARGET, 2), { fenced: true, active: digestOf(BASE) }, 'closing it again is safe');
  assert.equal(h.main(), fenced);
});

test('a closed generation stays closed under later commits of other people, even if signed again over them', async () => {
  const h = hosted(BASE), site = h.site();
  h.sign(2, h.commit(NEXT, h.first));
  await site.fence(TARGET, 2);
  h.push(h.commit(BASE, h.main(), { 'server/other.js': '2' }));
  const a = h.sign(2, h.commit(NEXT, h.main(), { 'server/other.js': '2' }));
  await assert.rejects(promote(site, NEXT, BASE, 2, a), /generation closed/);
});

test('only the signed commit is published, with its own Worker, over the current branch and the reviewed configuration', async () => {
  const h = hosted(BASE), site = h.site(), go = () => promote(site, NEXT, BASE, 2, h.approval(2));
  h.sign(2, h.commit(NEXT, h.first, { 'server/src/worker.js': 'export default 2;' }));
  await assert.rejects(go(), /Worker of this turn was not built/);
  h.sign(2, h.commit(OTHER, h.first));
  await assert.rejects(go(), /another package/);
  h.sign(2, h.commit(NEXT, h.first, { '_config.yml': 'exclude: []\n' }));
  await assert.rejects(go(), /_config\.yml/);
  const old = h.commit(NEXT, h.first);
  h.push(h.commit(BASE, h.first, { 'server/other.js': '2' }));
  h.sign(2, old);
  await assert.rejects(go(), /not based on the current one/);
  const sha = h.commit(NEXT, h.main(), { 'server/other.js': '2' });
  h.sign(2, sha);
  await go();
  assert.equal(h.git('rev-parse', `${h.main()}^2`), sha);
});

test('a message that imitates the marks neither closes nor confirms anything', async () => {
  const h = hosted(BASE), site = h.site();
  h.push(h.commit(BASE, h.first, {}, `note\n\nPublication-Generation: 999999\nPublication-Approval: ${'a'.repeat(64)}`));
  h.sign(2, h.commit(NEXT, h.main()));
  h.push(h.commit(BASE, h.main(), {}, `note\n\nPublication-Generation: 2\nPublication-Approval: ${h.approval(2)}`));
  assert.equal((await site.fence(TARGET, 2)).fenced, true);
  const a = h.sign(3, h.commit(NEXT, h.main()));
  await promote(site, NEXT, BASE, 3, a);
});

// A whole turn over Git, with the coordinator's own record of what was signed.
async function turn() {
  const h = hosted(BASE), w = await world({ worker: h.worker }), site = h.site((g) => w.co.signed(g)), { d1, worker } = w.env.production;
  w.files = BASE;
  w.db.prepare('UPDATE head SET digest=?').run(digestOf(BASE));
  const [step] = w.co.reserve(proposal(w, 'e1', 'code', NEXT, w.live, { worker: h.worker })), r = reviewSite(w, step, NEXT, w.live, h.commit(NEXT, h.first));
  w.co.approveSite(step.generation, r, keys, w.now + 1);
  return { h, w, site, step, r, worker, run: () => runSite(w.co, w.db, step.generation, { ...r, site, d1, worker }),
    look: (fence = false) => recoverSite(w.co, w.db, step.generation, { ctx: r.ctx, site, d1, worker, fence }) };
}

test('a whole publication: pending until Pages has deployed it, then confirmed; later changes are seen', async () => {
  const { h, w, site, worker, run, look } = await turn(), see = () => watch(w.co, site, TARGET, worker);
  h.lag(h.first);
  assert.equal((await run()).state, 'pending');
  assert.equal(await look(), 'pending');
  assert.equal(await look(true), 'pending', 'the branch already moved: it cannot be closed as not applied');
  h.lag(null);
  assert.equal(await look(), 'published');
  assert.equal(await see(), false);
  h.push(h.commit(NEXT, h.main(), { 'server/other.js': '2' }));
  assert.equal(await see(), false, 'a commit that does not touch the site is not a difference');
  // Without a branch rule Git accepts this push. It is noticed afterwards, and both routes stop.
  h.push(h.commit(NEXT, h.main(), { '_config.yml': 'exclude: []\n' }));
  assert.match(await see(), /^drift-/);
});

test('a site that Pages never builds: closed once the earlier one is back on top and deployed', async () => {
  const { h, w, run, look } = await turn();
  h.lag(h.first); await run();
  assert.equal(await look(true), 'pending');
  h.push(h.commit(BASE, h.main()));
  assert.equal(await look(true), 'pending', 'the build of the promotion may still end');
  h.lag(null);
  assert.equal(await look(true), 'closed');
  assert.equal(w.co.head().digest, digestOf(BASE));
});

test('a pull merge that leaves the publication on its second parent does not hide it', async () => {
  const { h, run, look } = await turn();
  h.lag(h.first); await run();
  const theirs = h.commit(BASE, h.first, { 'server/other.js': '2' }), merged = h.commit(NEXT, h.main(), { 'server/other.js': '2' });
  h.push(h.git('commit-tree', `${merged}^{tree}`, '-p', theirs, '-p', h.main(), '-m', 'Merge branch main'));
  h.lag(null);
  assert.equal(await look(), 'published');
});

test('a reviewed change of configuration is published and is not a difference', async () => {
  const config = 'exclude: [server, ops]\n', h = hosted(BASE), site = h.site(), a = h.sign(2, h.commit(NEXT, h.first, { '_config.yml': config }));
  await assert.rejects(promote(site, NEXT, BASE, 2, a), /_config/);
  h.configs.push(sha256(config));
  await promote(site, NEXT, BASE, 2, a);
  h.configs.shift(); // the old one is no longer accepted
  assert.equal((await site.observe(TARGET)).active, digestOf(NEXT));
});

test('another commit on top before the confirmation does not hide the publication', async () => {
  const { h, run, look } = await turn(), before = h.first;
  h.lag(before);
  await run();
  h.push(h.commit(NEXT, h.main(), { 'server/other.js': '2' }));
  const tip = h.main();
  assert.equal(await look(true), 'pending');
  assert.equal(h.main(), tip, 'and no fence is written over it');
  h.lag(null);
  assert.equal(await look(), 'published');
});

test('somebody else changes the site before the confirmation: pending until their change is undone', async () => {
  const { h, run, look } = await turn();
  h.lag(h.first); await run();
  h.push(h.commit(OTHER, h.main())); h.lag(null);
  assert.equal(await look(true), 'pending');
  h.push(h.commit(NEXT, h.main()));
  assert.equal(await look(), 'published');
});
