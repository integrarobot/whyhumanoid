// Synthetic only: real migrations, route, importer and archive code against local databases and models.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PUBLICATION_OPEN, recoverImport, recoverSite, runImport, runSite, readBack, watch } from './adapter.mjs';
import { coordinator } from './coordinator.mjs';
import { dispatch, keys, page, proposal, reviewImport, reviewSite, TARGET, tabsOf, book, world } from './fixtures.mjs';
import { allowedChange, archive, checked, fromCommit, manifestOf, sha256, unpack } from './package.mjs';
import { compareTab } from './proposals.mjs';
import { authorityOf, routeProblems, workflows } from './routes.mjs';
import { exclusionProblems, pagesModel } from './sites.mjs';
import { month, trialFits } from './estimate.mjs';
import { codeSurfaces, routesIn, unclassified } from './surfaces.mjs';
import { notPublic, REVIEWED } from './policy.mjs';

const dir = mkdtempSync(join(tmpdir(), 'wh-publication-'));
after(() => rmSync(dir, { recursive: true, force: true }));

const doImport = (w, step, values, { lose = false, review = {} } = {}) => {
  const r = reviewImport(w, step, values, review), row = w.co.approveImport(step.generation, r, keys, w.now + 1);
  return runImport(w.co, step.generation, row, { worker: w.env[step.environment].worker, clock: () => w.now + 5, synthetic: true, d1: w.env[step.environment].d1,
    send: () => dispatch(w, { environment: step.environment, run: r.run, body: r.body, values, loseAnswer: lose }) });
};
const doSite = (w, step, files, values, site = w.site) => {
  const r = reviewSite(w, step, files, values);
  w.co.approveSite(step.generation, r, keys, w.now + 1);
  return { r, done: runSite(w.co, w.db, step.generation, { ...r, site, d1: w.env.production.d1, worker: w.env.production.worker }) };
};
const newBook = () => book('A reviewed description');
const dataTurn = (w, values, files, id = 'p1') => w.co.reserve(proposal(w, id, 'data', files, values, { imports: [['stocks']] }));

test('whole publication: TEST, production, then the site, each step once and only in order', async () => {
  const w = await world(), values = newBook(), files = page({ 'data/manifest.json': '{"v":2}', 'index.html': 'home 2' });
  const plan = dataTurn(w, values, files);
  assert.deepEqual(plan.map((s) => [s.environment, s.action]), [['test', 'dry'], ['test', 'apply'], ['production', 'dry'], ['production', 'apply'], ['production', 'site']]);
  await assert.rejects(doImport(w, plan[1], values), /earlier step/, 'apply before its dry run');
  // That approval was spent on the refused start, not the step: it stays approved and runs in its turn below.
  assert.equal(await doImport(w, plan[0], values), 'open');
  assert.equal(await w.env.test.description(), 'old');
  const spent = w.co.step(plan[1].generation);
  assert.equal(spent.state, 'approved');
  w.co.cancel('p1');
  const again = dataTurn(w, values, files, 'p2');
  for (const s of again.slice(0, 4)) assert.equal(await doImport(w, s, values), 'open');
  assert.equal(await w.env.production.description(), 'new');
  assert.equal(w.site.serve(TARGET, 'index.html').toString(), '<!doctype html>home', 'the site has not moved yet');
  assert.deepEqual(await doSite(w, again[4], files, values).done, { state: 'published' });
  assert.equal(w.site.serve(TARGET, 'data/manifest.json').toString(), '{"v":2}');
  assert.equal(w.co.head().digest, sha256(archive(files)));
  assert.equal(await watch(w.co, w.site, TARGET, w.env.production.worker), false);
});

test('an old run, a re-run, a push and another request are refused; nothing is written', async () => {
  const w = await world(), values = newBook(), files = page({ 'data/manifest.json': '2' });
  const [dry, apply] = dataTurn(w, values, files);
  const r = reviewImport(w, dry, values);
  const row = w.co.approveImport(dry.generation, r, keys, w.now + 1);
  const answers = [];
  await runImport(w.co, dry.generation, row, { worker: w.env.test.worker, clock: () => w.now + 5, synthetic: true, d1: w.env.test.d1, send: async () => {
    const ask = async (over) => answers.push((await dispatch(w, { environment: 'test', run: r.run, body: r.body, values, ...over })).status);
    await ask({ run: '7' }); await ask({ attempt: '2' }); await ask({ event: 'push' }); await ask({ sha: 'b'.repeat(40) });
    await ask({ body: { datasets: ['stocks'], dry_run: false } }); await ask({ body: { datasets: ['stocks', 'humanoids'], dry_run: true } }); await ask({ body: {} });
    await ask({}); await ask({});
  } });
  assert.deepEqual(answers, [409, 403, 403, 409, 409, 409, 403, 200, 409]);
  await doImport(w, apply, values);
  assert.equal(await w.env.test.description(), 'new');
  assert.equal((await dispatch(w, { environment: 'test', run: r.run, body: r.body, values: book('old values') })).status, 409);
  assert.equal(await w.env.test.description(), 'new');
});

test('unsigned, forged, expired, other tabs, other workbook or a run already used: no reservation reaches D1', async () => {
  const w = await world(), values = newBook(), [dry] = dataTurn(w, values, page({ 'data/manifest.json': '2' }));
  const good = reviewImport(w, dry, values);
  const ask = (over, now = w.now + 1) => () => w.co.approveImport(dry.generation, { ...good, ...over }, keys, now);
  assert.throws(ask({ signature: undefined }), /signature/);
  assert.throws(ask({ signature: '0'.repeat(64) }), /signature/);
  assert.throws(ask({ workbook: 'other' }), /signature/);
  assert.throws(ask({ run: '999' }), /signature/);
  assert.throws(ask({ sha: 'c'.repeat(40) }), /signature/);
  assert.throws(ask({}, w.now + 600), /in force/);
  assert.throws(ask({ tabs: [[good.tabs[0][0], [...good.tabs[0][1], ['extra']]]] }), /differ/);
  assert.throws(ask({ index: good.index.slice(1) }), /reserved snapshot/);
  assert.throws(ask({ body: { datasets: ['stocks'], dry_run: false } }), /does not match/);
  assert.equal((await w.env.test.d1.prepare('SELECT COUNT(*) AS n FROM import_admission').first()).n, 0);
  assert.equal(w.co.step(dry.generation).state, 'planned');
});

test('the workbook edited after the approval stops the import and frees the turn', async () => {
  const w = await world(), values = newBook(), [dry] = dataTurn(w, values, page({ 'data/manifest.json': '2' }));
  const r = reviewImport(w, dry, values), row = w.co.approveImport(dry.generation, r, keys, w.now + 1);
  const state = await runImport(w.co, dry.generation, row, { worker: w.env.test.worker, clock: () => w.now + 5, synthetic: true, d1: w.env.test.d1, send: () => dispatch(w, { environment: 'test', run: r.run, body: r.body, values: book('typed a minute later') }) });
  assert.equal(state, 'closed');
  assert.match(w.co.step(dry.generation).receipt, /"ok":false/);
  assert.equal(await w.env.test.description(), 'old');
});

test('a lost D1 answer after the commit is recovered by looking, never by repeating', async () => {
  const w = await world(), values = newBook(), [dry, apply] = dataTurn(w, values, page({ 'data/manifest.json': '2' }));
  await doImport(w, dry, values);
  assert.equal(await doImport(w, apply, values, { lose: true }), 'open');
  assert.equal(w.co.step(apply.generation).state, 'done');
  assert.match(w.co.step(apply.generation).receipt, /^observed imp/);
  assert.equal((await w.env.test.d1.prepare("SELECT COUNT(*) AS n FROM import_runs WHERE counts LIKE '%\"scoped\"%'").first()).n, 1);
});

test('a lost dry run stays pending, blocks everyone, and closes only through the fence', async () => {
  const w = await world(), values = newBook(), [dry, apply] = dataTurn(w, values, page({ 'data/manifest.json': '2' }));
  assert.equal(await doImport(w, dry, values, { lose: true }), 'pending');
  await assert.rejects(doImport(w, apply, values), /earlier step/);
  assert.throws(() => w.co.reserve(proposal(w, 'p2', 'editorial', page({ 'news/index.html': '2' }), w.live)), /holds the turn/);
  assert.throws(() => w.co.cancel('p1'), /running/);
  assert.throws(() => w.co.settle(dry.generation, { outcome: 'not_applied', receipt: 'timeout' }), /unknown/);
  assert.equal(await recoverImport(w.co, dry.generation, { d1: w.env.test.d1 }), 'pending');
  assert.equal(await recoverImport(w.co, dry.generation, { d1: w.env.test.d1, fence: true }), 'closed');
});

test('a reservation that never reached D1 is closed with its generation, and cannot arrive late', async () => {
  const w = await world(), values = newBook(), [dry] = dataTurn(w, values, page({ 'data/manifest.json': '2' })), { d1 } = w.env.test;
  const row = w.co.approveImport(dry.generation, reviewImport(w, dry, values), keys, w.now + 1);
  const cut = { prepare: (q) => { if (q.startsWith('INSERT')) throw Error('cut'); return d1.prepare(q); } };
  await assert.rejects(runImport(w.co, dry.generation, row, { worker: w.env.test.worker, clock: () => w.now + 5, synthetic: true, d1: cut, send() {} }), /cut/);
  assert.equal(await recoverImport(w.co, dry.generation, { d1 }), 'pending');
  assert.equal(await recoverImport(w.co, dry.generation, { d1, fence: true }), 'closed');
  await assert.rejects(d1.prepare('INSERT INTO import_admission(generation,environment,scope,action,run,sha,body_hash,source_hash,values_hash) VALUES(?,?,?,?,?,?,?,?,?)').bind(...Object.values(row)).run(), /reconciled/);
});

test('production data written and the site refused: both routes freeze until a signed recovery ends', async () => {
  const w = await world(), values = newBook(), files = page({ 'data/manifest.json': '2' }), plan = dataTurn(w, values, files);
  for (const s of plan.slice(0, 4)) await doImport(w, s, values);
  const down = { ...w.site, promote: async () => { throw Error('timeout'); } };
  const { r, done } = doSite(w, plan[4], files, values, down);
  assert.equal((await done).state, 'pending');
  assert.equal(await recoverSite(w.co, w.db, plan[4].generation, { ctx: r.ctx, d1: w.env.production.d1, worker: w.env.production.worker, site: w.site }), 'pending', 'looking alone decides nothing');
  assert.equal(await recoverSite(w.co, w.db, plan[4].generation, { ctx: r.ctx, d1: w.env.production.d1, worker: w.env.production.worker, site: w.site, fence: true }), 'frozen');
  // The promotion that was on its way arrives now.
  await assert.rejects(w.site.promote(TARGET, r.ctx.prior, r.ctx.prior, r.ctx.prior, plan[4].generation, r.ctx.approval), /refused/);
  assert.throws(() => w.co.reserve(proposal(w, 'p2', 'editorial', page({ 'news/index.html': '2' }), w.live)), /holds the turn/);
  const back = w.co.reserve(proposal(w, 'r1', 'rollback', w.files, w.live, { imports: [['stocks']], recovers: 'p1' }));
  assert.ok(back[0].generation > plan[4].generation, 'a rollback is a new generation');
  for (const s of back.slice(0, 4)) assert.equal(await doImport(w, s, w.live), 'open');
  assert.deepEqual(await doSite(w, back[4], w.files, w.live).done, { state: 'published' });
  assert.equal(await w.env.production.description(), 'old');
  assert.equal(w.co.turn('p1').state, 'recovered');
  assert.equal(w.co.reserve(proposal(w, 'p3', 'editorial', page({ 'news/index.html': '3' }), w.live)).length, 1);
});

test('a recovery that stops half way stays frozen', async () => {
  const w = await world(), values = newBook(), files = page({ 'data/manifest.json': '2' }), plan = dataTurn(w, values, files);
  for (const s of plan.slice(0, 4)) await doImport(w, s, values);
  assert.equal(w.co.cancel('p1'), 'frozen');
  w.co.reserve(proposal(w, 'r1', 'rollback', w.files, w.live, { imports: [['stocks']], recovers: 'p1' }));
  assert.equal(w.co.cancel('r1'), 'frozen');
});

test('a lost site answer after promotion: one promotion, recovered by observation', async () => {
  const w = await world(), files = page({ 'news/index.html': 'news 2' });
  const [step] = w.co.reserve(proposal(w, 'e1', 'editorial', files, w.live));
  let sent = 0;
  const lossy = { ...w.site, promote: async (...a) => { sent++; await w.site.promote(...a); throw Error('connection lost'); } };
  const { r, done } = doSite(w, step, files, w.live, lossy);
  assert.equal((await done).state, 'pending');
  await assert.rejects(runSite(w.co, w.db, step.generation, { ...r, site: lossy, d1: w.env.production.d1, worker: w.env.production.worker }), /not approved/);
  assert.equal(await recoverSite(w.co, w.db, step.generation, { ctx: r.ctx, d1: w.env.production.d1, worker: w.env.production.worker, site: w.site, fence: true }), 'published', 'the fence cannot undo what is served');
  assert.equal(sent, 1);
});

test('editorial and code publications need no import, and cannot carry data', async () => {
  const w = await world();
  const run = (id, kind, files) => { const [s] = w.co.reserve(proposal(w, id, kind, files, w.live)); return doSite(w, s, files, w.live).done; };
  await assert.rejects(run('e1', 'editorial', page({ 'news/index.html': '2', 'data/manifest.json': '9' })), /cannot change 1 file\(s\) \(data\/manifest\.json\)/);
  w.co.cancel('e1');
  await assert.rejects(run('e2', 'editorial', page({ 'assets/site.css': 'b{}' })), /assets\/site\.css/);
  w.co.cancel('e2');
  await assert.rejects(run('c1', 'code', page({ 'assets/site.css': 'b{}', 'data/manifest.json': null })), /data\/manifest\.json/);
  w.co.cancel('c1');
  assert.throws(() => w.co.reserve(proposal(w, 'e3', 'editorial', page(), newBook())), /snapshot must not change/);
  assert.throws(() => w.co.reserve(proposal(w, 'e3', 'editorial', page(), w.live, { imports: [['stocks']] })), /only data/);
  let files = page({ 'news/index.html': '2', 'companies/x/index.html': 'x2', 'sitemap.xml': '<y/>' });
  assert.deepEqual(await run('e4', 'editorial', files), { state: 'published' });
  w.files = files; files = page({ 'news/index.html': '2', 'companies/x/index.html': 'x2', 'sitemap.xml': '<y/>', 'assets/site.css': 'b{}' });
  assert.deepEqual(await run('c2', 'code', files), { state: 'published' });
  assert.equal(allowedChange('code', manifestOf(page()), manifestOf(page({ 'data/public/release.json': '{}' }))).length, 1);
});

test('a scope nobody guards keeps publishing during a reservation', async () => {
  const w = await world(), values = newBook();
  dataTurn(w, values, page({ 'data/manifest.json': '2' }));
  const free = await dispatch(w, { environment: 'production', run: '5', attempt: '3', event: 'push', body: { datasets: ['humanoids'] }, values: w.live });
  assert.equal(free.status, 200, JSON.stringify(free));
});

test('tampered package, unsigned site, wrong base and a closed destination never move the pointer', async () => {
  const w = await world(), files = page({ 'news/index.html': '2' });
  const [step] = w.co.reserve(proposal(w, 'e1', 'editorial', files, w.live)), r = reviewSite(w, step, files, w.live);
  w.co.approveSite(step.generation, r, keys, w.now + 1);
  const go = (over) => runSite(w.co, w.db, step.generation, { ...r, site: w.site, d1: w.env.production.d1, worker: w.env.production.worker, ...over });
  await assert.rejects(go({ files: page({ 'news/index.html': 'changed' }) }), /not the reserved package/);
  await assert.rejects(go({ site: { ...w.site, synthetic: undefined } }), /closed/);
  assert.equal(PUBLICATION_OPEN, false);
  assert.equal((await go({ grant: { ...r.grant, signature: '0'.repeat(64) } })).state, 'pending');
  assert.equal(w.site.serve(TARGET, 'news/index.html').toString(), '<!doctype html>news 1');
  assert.equal(await recoverSite(w.co, w.db, step.generation, { ctx: r.ctx, d1: w.env.production.d1, worker: w.env.production.worker, site: w.site, fence: true }), 'closed');
});

test('a direct promotion, bypassing the coordinator, is refused; a forced one freezes both routes', async () => {
  const w = await world(), bytes = archive(page({ 'index.html': 'intruder' })), base = w.served();
  const s = await w.site.stage(bytes, sha256(bytes));
  await assert.rejects(w.site.promote(TARGET, s.id, s.id, base, 50, 'f'.repeat(64)), /no approval/);
  assert.equal(await watch(w.co, w.site, TARGET, w.env.production.worker), false);
  w.db.prepare('UPDATE pointer SET version=?,generation=50').run(s.id);
  const id = await watch(w.co, w.site, TARGET, w.env.production.worker);
  assert.match(id, /^drift-/);
  assert.equal(w.co.turn(id).state, 'frozen');
  assert.throws(() => dataTurn(w, newBook(), page({ 'data/manifest.json': '2' })), /holds the turn/);
});

test('the turn survives the process: a restart finds the same pending step', async () => {
  const file = join(dir, 'turn.sqlite'), w = await world({ file }), files = page({ 'news/index.html': '2' });
  const [step] = w.co.reserve(proposal(w, 'e1', 'editorial', files, w.live));
  const { r, done } = doSite(w, step, files, w.live, { ...w.site, promote: async () => { throw Error('killed'); } });
  await done;
  w.db.close();
  const db = new DatabaseSync(file), co = coordinator(db, { target: TARGET });
  assert.equal(co.step(step.generation).state, 'pending');
  assert.throws(() => co.reserve(proposal(w, 'e2', 'editorial', files, w.live)), /holds the turn/);
  for (const sql of ["UPDATE step SET state='approved'", 'DELETE FROM step', "UPDATE turn SET manifest='x'", 'DELETE FROM turn', "UPDATE publication SET state='ready'"]) assert.throws(() => db.exec(sql), undefined, sql);
  assert.ok(r); db.close();
});

test('two processes ask for the turn: one gets it', async () => {
  const file = join(dir, 'two.sqlite'), w = await world({ file });
  const other = coordinator(new DatabaseSync(file), { target: TARGET }), files = page({ 'news/index.html': '2' });
  const got = [w.co, other].map((c, i) => { try { c.reserve(proposal(w, `e${i}`, 'editorial', files, w.live)); return true; } catch { return false; } });
  assert.deepEqual(got, [true, false]);
});

// --- Exclusion, tried against the provider instead of read from a flag ---
const probe = (site) => async () => {
  const w = await world(), base = archive(w.files);
  const admitted = new Set();
  const { pointerSite, pointerSchema } = await import('./sites.mjs');
  const db = new DatabaseSync(':memory:'); db.exec(pointerSchema);
  const pointer = pointerSite(db, (...a) => admitted.has(a.join()));
  pointer.baseline('probe', base, 1);
  return { site: site === 'pages' ? pagesModel(base) : pointer, target: 'probe', base, next: archive(page({ 'index.html': 'n' })), other: archive(page({ 'index.html': 'o' })), generation: 2,
    grant: (g, digest) => { const a = 'e'.repeat(63) + g; admitted.add(['probe', g, a, digest].join()); return a; } };
};
test('exclusion: the transactional pointer passes every probe', async () => assert.deepEqual(await exclusionProblems(probe('pointer')), []));
test('exclusion: the GitHub Pages model fails four of five, so it stays on HOLD', async () => {
  assert.deepEqual(await exclusionProblems(probe('pages')), ['one winner of two simultaneous promotions', 'an old promotion cannot come back', 'a promotion without approval is refused', 'a closed generation cannot arrive late']);
});

// --- Package ---
test('package: same bytes for any input order, exact round trip, long paths', () => {
  const files = page({ [`robots/${'long-name-'.repeat(11)}x/index.html`]: 'deep' });
  const tar = archive(files);
  assert.equal(sha256(tar), sha256(archive([...files].reverse())));
  assert.deepEqual(manifestOf(unpack(tar)), manifestOf(files));
  writeFileSync(join(dir, 'a.tar'), tar);
  assert.deepEqual(execFileSync('tar', ['-tf', join(dir, 'a.tar')]).toString().trim().split('\n').sort(), files.map((f) => f.path).sort(), 'a standard tar reads it');
  assert.throws(() => unpack(Buffer.concat([tar, Buffer.from('x')])), /canonical/);
  assert.throws(() => unpack(tar.subarray(0, 700)), /damaged|canonical|refused/);
});
test('package: private, hidden, duplicate, escaping and ambiguous files are refused', () => {
  const bad = { 'server/x.js': /roots/, 'knowledge/a.json': /roots/, 'data/.env': /hidden/, 'news/_draft.html': /hidden/, '../x': /unsafe/, 'news//x': /unsafe/, 'news/a b': /unsafe/,
    'news.html': /roots/, 'news/x.html': null, 'News/index.html': /roots/, 'companies/X/index.html': /ambiguous/, 'companies/x.html': /ambiguous/, 'sitemap.xml/x.html': /file and folder/ };
  for (const [path, why] of Object.entries(bad)) { const f = [...page(), { path, bytes: Buffer.from('<!doctype html>x') }]; if (why) assert.throws(() => checked(f), why, path); else checked(f); }
  assert.throws(() => checked([...page(), page()[0]]), /duplicate/);
  assert.throws(() => checked(page({ 'index.html': null })), /no index/);
});
test('package: read from a commit, ignoring the working tree; links refused', () => {
  const git = (...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a]).toString().trim();
  git('init', '-q'); writeFileSync(join(dir, 'index.html'), 'committed'); writeFileSync(join(dir, 'AGENTS.md'), 'private');
  git('add', 'index.html', 'AGENTS.md'); git('commit', '-qm', 'a');
  writeFileSync(join(dir, 'index.html'), 'dirty');
  assert.deepEqual(fromCommit(dir, git('rev-parse', 'HEAD')).map((f) => [f.path, f.bytes.toString()]), [['index.html', 'committed']]);
  symlinkSync('/etc/hostname', join(dir, 'robots.txt')); git('add', 'robots.txt'); git('commit', '-qm', 'b');
  assert.throws(() => fromCommit(dir, git('rev-parse', 'HEAD')), /link/);
  assert.throws(() => fromCommit(dir, 'HEAD'), /full commit/);
});

// --- Workbook as inbox ---
test('proposals: edits after the freeze wait; conflicts, deletions, duplicates and header changes stop', () => {
  const H = ['id', 'v', 'n'], t = (...r) => [H, ...r], base = t(['a', 'x', 0], ['b', 'y', false]);
  const c = (snapshot, live) => compareTab({ base, snapshot, live }, 'id');
  const fixed = t(['a', 'x2', 0], ['b', 'y', false], ['c', 'new', 1]);
  assert.deepEqual(c(fixed, fixed), { ready: true, stop: [], added: ['c'], changed: ['a'], inbox: [] });
  assert.deepEqual(c(fixed, t(['a', 'x2', 0], ['b', 'later', false], ['c', 'new', 1], ['d', 'q', 1])).inbox, ['b', 'd']);
  assert.deepEqual(c(fixed, t(['a', 'x3', 0], ['b', 'y', false], ['c', 'new', 1])).stop, ['conflict a']);
  assert.deepEqual(c(t(['a', 'x', 0]), base).stop, ['deleted b']);
  assert.match(c(t(['a', 'x', 0], ['a', 'z', 0], ['b', 'y', false]), base).stop.join(), /duplicate id a/);
  assert.match(compareTab({ base, snapshot: [['id', 'n', 'v']], live: base }, 'id').stop.join(), /headers changed/);
  assert.deepEqual(c(t(['a', 'x', '0'], ['b', 'y', false]), base).changed, ['a'], 'a typed value is not its text');
});

// --- Other routes ---
test('no workflow gains publishing authority without review', () => {
  assert.deepEqual(routeProblems(workflows(new URL('../../.github/workflows', import.meta.url).pathname)), []);
  const bad = { 'pages write': 'permissions:\n  pages: write', 'pages deployment': 'uses: actions/deploy-pages@v4', 'site push': 'run: git push origin HEAD:main', 'worker deployment': 'run: npx wrangler deploy --env production', 'direct database': 'run: npx wrangler d1 execute DB', import: 'curl https://x/v1/admin/import' };
  for (const [a, text] of Object.entries(bad)) assert.deepEqual(routeProblems([{ name: 'new.yml', text }]), [`new.yml: ${a}`]);
  assert.deepEqual(authorityOf('# npx wrangler deploy'), []);
});

// --- Reservations and scopes ---
const two = { guarded: ['stocks', 'software'] };
const twoBook = () => { const v = newBook(), k = Object.keys(v).find((t) => t === 'Software'); const rows = v[k].map((r) => [...r]); const last = rows.findLast((r) => r.length > 1 && r[0]); const at = last.findIndex((c, i) => i > 1 && String(c).length > 3 && !/^http/.test(c)); last[at] = 'A reviewed software text'; return { ...v, [k]: rows }; };

test('rollback after two production scopes needs both, one by one or through a second failed recovery', async () => {
  const w = await world(two), values = twoBook(), prod = w.env.production.d1, start = await readBack(prod, two.guarded);
  const plan = w.co.reserve(proposal(w, 'p1', 'data', page(), values, { imports: [['stocks'], ['software']] }));
  for (const s of plan.slice(0, -1)) assert.equal(await doImport(w, s, values), 'open');
  const changed = await readBack(prod, two.guarded);
  for (const d of two.guarded) assert.notEqual(changed[d], start[d], `${d} really changed`);
  w.co.cancel('p1');
  const back = (id, imports, recovers) => w.co.reserve(proposal(w, id, 'rollback', w.files, w.live, { imports, recovers }));
  assert.throws(() => back('r1', [['stocks']], 'p1'), /software/);
  assert.throws(() => back('r1', [['software']], 'p1'), /stocks/);
  assert.throws(() => w.co.reserve(proposal(w, 'c1', 'code', w.files, w.live, { recovers: 'p1' })), /software, stocks/);
  // The first recovery stops with one scope returned. The next one still owes the other.
  const r1 = back('r1', [['stocks'], ['software']], 'p1').filter((s) => s.scope === '["stocks"]');
  const order = w.co.steps('r1');
  for (const s of order.slice(0, 6)) await doImport(w, s, w.live);
  assert.equal(r1.length, 4);
  assert.equal(w.co.cancel('r1'), 'frozen');
  assert.throws(() => back('r2', [], 'r1'), /software/);
  const last = back('r2', [['software']], 'r1');
  for (const s of last.slice(0, -1)) await doImport(w, s, w.live);
  assert.deepEqual(await readBack(prod, two.guarded), start, 'production rows are the ones before the failed publication');
  assert.deepEqual(await doSite(w, last.at(-1), w.files, w.live).done, { state: 'published' });
});

test('a rollback goes only to a confirmed snapshot and package', async () => {
  const w = await world();
  assert.throws(() => w.co.reserve(proposal(w, 'r1', 'rollback', w.files, newBook(), { imports: [['stocks']] })), /confirmed snapshot/);
  const other = page({ 'index.html': 'never published' });
  const [step] = w.co.reserve(proposal(w, 'r1', 'rollback', other, w.live));
  await assert.rejects(async () => doSite(w, step, other, w.live).done, /confirmed package/);
});

test('production data changed behind the turn: the site is not promoted, and after promotion the turn is not released', async () => {
  const touch = (w) => w.env.production.d1.prepare("UPDATE premium_rows SET data=replace(data,'{','{\"x\":1,') WHERE dataset='stocks'").run();
  const w = await world(), files = page({ 'news/index.html': '2' });
  const [step] = w.co.reserve(proposal(w, 'e1', 'editorial', files, w.live));
  await touch(w);
  await assert.rejects(doSite(w, step, files, w.live).done, /production data/);
  assert.equal(w.site.serve(TARGET, 'news/index.html').toString(), '<!doctype html>news 1');
  const v = await world(), [late] = v.co.reserve(proposal(v, 'e1', 'editorial', files, v.live));
  const site = { ...v.site, promote: async (...a) => { await v.site.promote(...a); await touch(v); } };
  const { r, done } = doSite(v, late, files, v.live, site);
  assert.match((await done).reason, /not released/);
  assert.equal(await recoverSite(v.co, v.db, late.generation, { ctx: r.ctx, site: v.site, d1: v.env.production.d1, worker: v.env.production.worker, fence: true }), 'pending');
  assert.equal(v.co.turn('e1').state, 'open');
  assert.throws(() => v.co.settle(late.generation, { outcome: 'applied', receipt: 'x', rows: {} }), /production data/);
  assert.equal(v.co.step(late.generation).observed, null, 'a wrong observation is not stored');
});

test('data that changed in the snapshot must be imported, and only guarded scopes can be', async () => {
  const w = await world(two), values = twoBook();
  assert.throws(() => w.co.reserve(proposal(w, 'p1', 'data', page(), values, { imports: [['stocks']] })), /software/);
  assert.throws(() => w.co.reserve(proposal(w, 'p1', 'data', page(), values, { imports: [['stocks'], ['software'], ['humanoids']] })), /humanoids is not a guarded/);
  assert.throws(() => w.co.reserve(proposal(w, 'p1', 'data', page(), values, { imports: [['stocks', 'software'], ['stocks']] })), /invalid imports/);
  assert.throws(() => w.co.reserve(proposal(w, 'p1', 'data', page(), values, { imports: [['stocks'], ['software']], index: [] })), /index/);
});

test('an approval covers the whole scope and the same request in every step', async () => {
  const w = await world(), values = newBook(), [dry, apply] = dataTurn(w, values, page());
  const ask = (step, extra) => { const r = reviewImport(w, step, values); return () => w.co.approveImport(step.generation, { ...r, body: { ...r.body, ...extra } }, keys, w.now + 1); };
  assert.throws(ask(dry, { component_ids: ['CMP-ACT-001'] }), /limited to some ids/);
  assert.throws(ask(dry, { humanoid_ids: ['1'] }), /limited to some ids/);
  await doImport(w, dry, values);
  assert.throws(ask(apply, { relations_config: { other: true } }), /differs from an earlier step/);
});

test('D1 checks the scope and the kind of the reservation, whatever the Worker does', async () => {
  const w = await world(two), { d1 } = w.env.test, commit = (scope, action, ran) => async () => {
    const g = ((await d1.prepare('SELECT MAX(generation) AS g FROM import_admission').first()).g ?? 0) + 1, id = `run${g}`;
    await d1.prepare("INSERT INTO import_admission(generation,environment,scope,action,run,sha,body_hash,source_hash,values_hash) VALUES(?,'test',?,?,?,'a','b','c','d')").bind(g, scope, action, `${g}`).run();
    await d1.prepare("UPDATE import_admission SET state='pending' WHERE generation=?").bind(g).run();
    try {
      await d1.batch([d1.prepare("INSERT INTO import_runs(id,started_at,status) VALUES(?,1,'running')").bind(id),
        d1.prepare('UPDATE import_admission SET import_id=? WHERE generation=?').bind(id, g),
        d1.prepare("UPDATE import_runs SET status='succeeded',counts=? WHERE id=?").bind(JSON.stringify({ scoped: ran }), id)]);
    } catch (e) { await d1.batch([d1.prepare("UPDATE import_admission SET state='hold' WHERE generation=?").bind(g), d1.prepare("UPDATE import_admission SET state='reconciled' WHERE generation=?").bind(g)]); throw e; }
  };
  await assert.rejects(commit('["stocks"]', 'apply', ['software']), /stale import/);
  await assert.rejects(commit('["stocks"]', 'apply', ['stocks', 'software']), /stale import/);
  await assert.rejects(commit('["stocks"]', 'dry', ['stocks']), /stale import|refused/);
  await commit('["stocks"]', 'apply', ['stocks'])();
});

// --- Cuts between every two writes of the reconciliation ---
test('a cut before or after each write of a recovery leaves a state that looking again finishes', async () => {
  for (const at of ['note', 'after note', 'D1', 'settle']) {
    const w = await world(), values = newBook(), [dry] = dataTurn(w, values, page()), { d1 } = w.env.test;
    await assert.rejects((async () => {
      const r = reviewImport(w, dry, values), row = w.co.approveImport(dry.generation, r, keys, w.now + 1);
      const die = () => { throw Error('killed'); };
      const co = { ...w.co, ...(at === 'note' ? { note: die } : at === 'after note' ? { note: (...a) => { w.co.note(...a); die(); } } : at === 'settle' ? { settle: die } : {}) };
      const db = at === 'D1' ? { prepare: (q) => (q.includes("state='reconciled'") ? die() : d1.prepare(q)) } : d1;
      return runImport(co, dry.generation, row, { worker: w.env.test.worker, clock: () => w.now + 5, synthetic: true, d1: db, send: () => dispatch(w, { environment: 'test', run: r.run, body: r.body, values }) });
    })(), /killed/, at);
    assert.equal(await recoverImport(w.co, dry.generation, { d1, fence: true }), 'open', at);
    assert.equal((await d1.prepare('SELECT state FROM import_admission').first()).state, 'reconciled', at);
  }
});
test('the same cut on the site, after the promotion is confirmed', async () => {
  const w = await world(), files = page({ 'news/index.html': '2' }), [step] = w.co.reserve(proposal(w, 'e1', 'editorial', files, w.live));
  const r = reviewSite(w, step, files, w.live), d1 = w.env.production.d1;
  w.co.approveSite(step.generation, r, keys, w.now + 1);
  await assert.rejects(runSite({ ...w.co, settle() { throw Error('killed'); } }, w.db, step.generation, { ...r, site: w.site, worker: w.env.production.worker, d1 }), /killed/);
  assert.equal(await recoverSite(w.co, w.db, step.generation, { ctx: r.ctx, site: w.site, worker: w.env.production.worker, d1, fence: true }), 'published');
  assert.equal(await recoverSite(w.co, w.db, step.generation, { ctx: r.ctx, site: w.site, worker: w.env.production.worker, d1, fence: true }), 'published');
});
test('the site signature is checked before anything is admitted', async () => {
  const w = await world(), files = page({ 'news/index.html': '2' }), [step] = w.co.reserve(proposal(w, 'e1', 'editorial', files, w.live));
  const r = reviewSite(w, step, files, w.live), ask = (over, now = w.now + 1) => () => w.co.approveSite(step.generation, { ...r, ...over }, keys, now);
  assert.throws(ask({ grant: { ...r.grant, signature: '0'.repeat(64) } }), /signature/);
  assert.throws(ask({ digest: 'a'.repeat(64) }), /signature/);
  assert.throws(ask({ ctx: { ...r.ctx, sha: 'b'.repeat(40) } }), /signature/);
  assert.throws(ask({ ctx: { ...r.ctx, prior: 'b'.repeat(64) } }), /not this turn/);
  assert.throws(ask({ tabs: r.tabs.slice(1) }), /snapshot/);
  assert.throws(ask({ tabs: [...r.tabs].reverse() }), /snapshot/);
  assert.throws(ask({}, w.now + 600), /in force/);
  assert.equal(w.db.prepare('SELECT COUNT(*) AS n FROM publication').get().n, 0);
});

// --- Public policy ---
test('policy: format, content and a reviewed origin, each one enough to refuse', () => {
  const zip = (name) => Buffer.concat([Buffer.from('504b0304', 'hex'), Buffer.alloc(26), Buffer.from(name)]);
  const listed = Object.entries(REVIEWED.origins).flatMap(([, f]) => f), pinned = Object.keys(REVIEWED.sha256);
  const pdf = listed.find((f) => f.endsWith('.pdf')), csv = listed.find((f) => f.endsWith('.csv')), archiveFile = pinned.find((f) => f.endsWith('.zip'));
  const cases = [
    ['data/private.xlsx', zip('xl/workbook.xml'), /origin/], ['data/customers.json', Buffer.from('{}'), /origin/], ['assets/private.pdf', Buffer.from('%PDF-1.7'), /origin/],
    ['deployments/export.csv', Buffer.from('a,b'), /origin/], ['simulators/assets/new.bin', Buffer.from('x'), /origin/], ['assets/notes.docx', zip('word/document.xml'), /origin/],
    ['assets/photo.png', zip('xl/workbook.xml'), /office/], ['assets/photo.png', Buffer.from('d0cf11e0a1b11ae1', 'hex'), /office/], ['assets/photo.webp', Buffer.from('not an image'), /not webp/],
    [pdf, Buffer.from('plain'), /not pdf/], [csv, zip('xl/worksheets'), /not text/], [archiveFile, zip('other.txt'), /reviewed bytes/],
    ['data/manifest.json', Buffer.from('not json'), /not json/], ['news/a/index.html', Buffer.from('PK'), /not html/],
    ['news/a/index.html', Buffer.from('<!doctype html>https://docs.google.com/' + 'spreadsheets/d/x'), /private marker/], ['assets/a.js', Buffer.from('const k="sk_' + 'live_x"'), /private marker/],
  ];
  for (const [path, bytes, why] of cases) assert.match(notPublic(path, bytes) ?? 'accepted', why, path);
  for (const [path, bytes] of [['news/a/index.html', '<!doctype html>'], ['data/investment/etf-overlap/2026-12-31.json', '{}'], ['robots/x/index.md', '# x']]) assert.equal(notPublic(path, Buffer.from(bytes)), null, path);
  assert.equal(new Set(listed).size, listed.length, 'one origin per file');
});

test('Atlas: Deployments, its relations, dossiers and search go out and come back through the same turn', async () => {
  const atlas = ['deployments', 'entities', 'evidence-links'], w = await world({ guarded: atlas }), prod = w.env.production.d1, start = await readBack(prod, atlas);
  assert.ok(start['@graph']);
  const values = structuredClone(w.live), tab = values.Deployments, col = tab.findIndex((r) => r.includes('deployment_id')), at = tab[col].indexOf('organization_name');
  tab[col + 1][at] = 'Reviewed Organisation';
  tab[col + 1][tab[col].indexOf('manufacturer')] = 'Agility Robotics';
  tab[col + 1][tab[col].indexOf('robot_model')] = 'Digit';
  const plan = w.co.reserve(proposal(w, 'p1', 'data', page(), values, { imports: [atlas] }));
  for (const s of plan.slice(0, -1)) assert.equal(await doImport(w, s, values), 'open');
  const changed = await readBack(prod, atlas);
  assert.notEqual(changed.deployments, start.deployments);
  assert.notEqual(changed['@graph'], start['@graph']);
  // A relation graph changed behind the turn stops the site even with every row intact.
  await prod.prepare("UPDATE relation_graphs SET data=data||' ' WHERE scope='full'").run();
  await assert.rejects(doSite(w, plan.at(-1), page(), values).done, /production data/);
  w.co.cancel('p1');
  const back = w.co.reserve(proposal(w, 'r1', 'rollback', w.files, w.live, { imports: [atlas], recovers: 'p1' }));
  for (const s of back.slice(0, -1)) await doImport(w, s, w.live);
  assert.equal((await readBack(prod, atlas)).deployments, start.deployments);
  assert.deepEqual(await doSite(w, back.at(-1), w.files, w.live).done, { state: 'published' });
});

// --- Atlas surfaces and the trial estimate ---
test('every route, MCP tool, CLI command and file inside the Worker is classified, and a new one is noticed', () => {
  const code = codeSurfaces('.', 'HEAD');
  assert.deepEqual(unclassified(code), []);
  assert.ok(code.routes.length > 80 && code.tools.length > 30 && code.commands.length > 10 && code.bundled.length > 8, 'the reader finds them');
  const more = { routes: routesIn("['GET', /^\\/v1\\/atlases\\/new-atlas$/, async"), tools: ['new_tool'], commands: ['new'], bundled: ['data/new.json'] };
  assert.deepEqual(unclassified(more), ['route /v1/atlases/new-atlas', 'tool new_tool', 'command new', 'bundled data/new.json']);
});
test('estimate: the trial fits the free allowance, and cost grows only past what is included', () => {
  assert.equal(trialFits(), true);
  assert.equal(month({ views: 0, publications: 0, changed: 0, keptGB: 0 }).total, 5);
  assert.equal(month({ views: 11e6, publications: 0, changed: 0, keptGB: 0, cpuMs: 0, doMs: 0 }).cost.requests, 0.3);
});
