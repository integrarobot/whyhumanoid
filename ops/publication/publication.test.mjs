// Synthetic only: real migrations, route, importer and archive code against local databases and models.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PUBLICATION_OPEN, recoverImport, recoverSite, runImport, runSite, watch } from './adapter.mjs';
import { coordinator } from './coordinator.mjs';
import { dispatch, keys, page, proposal, reviewImport, reviewSite, TARGET, tabsOf, book, world } from './fixtures.mjs';
import { allowedChange, archive, checked, fromCommit, manifestOf, sha256, unpack } from './package.mjs';
import { compareTab } from './proposals.mjs';
import { authorityOf, routeProblems, workflows } from './routes.mjs';
import { exclusionProblems, pagesModel } from './sites.mjs';

const dir = mkdtempSync(join(tmpdir(), 'wh-publication-'));
after(() => rmSync(dir, { recursive: true, force: true }));

const doImport = (w, step, values, { lose = false, review = {} } = {}) => {
  const r = reviewImport(w, step, values, review), row = w.co.approveImport(step.generation, r, keys, w.now + 1);
  return runImport(w.co, step.generation, row, { synthetic: true, d1: w.env[step.environment].d1,
    send: () => dispatch(w, { environment: step.environment, run: r.run, body: r.body, values, loseAnswer: lose }) });
};
const doSite = (w, step, files, values, site = w.site) => {
  const r = reviewSite(w, step, files, values);
  w.co.approveSite(step.generation, { run: r.ctx.run, signature: r.grant.signature });
  return { r, done: runSite(w.co, w.db, step.generation, { ...r, site }) };
};
const newBook = () => book('A reviewed description');
const dataTurn = (w, values, files, id = 'p1') => w.co.reserve(proposal(w, id, 'data', files, values, { imports: [['stocks']] }));

test('whole publication: TEST, production, then the site, each step once and only in order', async () => {
  const w = await world(), values = newBook(), files = page({ 'data/a.json': '{"v":2}', 'index.html': 'home 2' });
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
  assert.equal(w.site.serve(TARGET, 'index.html').toString(), 'home', 'the site has not moved yet');
  assert.deepEqual(await doSite(w, again[4], files, values).done, { state: 'published' });
  assert.equal(w.site.serve(TARGET, 'data/a.json').toString(), '{"v":2}');
  assert.equal(w.co.head().digest, sha256(archive(files)));
  assert.equal(await watch(w.co, w.site, TARGET), false);
});

test('an old run, a re-run, a push and another request are refused; nothing is written', async () => {
  const w = await world(), values = newBook(), files = page({ 'data/a.json': '2' });
  const [dry, apply] = dataTurn(w, values, files);
  const r = reviewImport(w, dry, values);
  const row = w.co.approveImport(dry.generation, r, keys, w.now + 1);
  const answers = [];
  await runImport(w.co, dry.generation, row, { synthetic: true, d1: w.env.test.d1, send: async () => {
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
  const w = await world(), values = newBook(), [dry] = dataTurn(w, values, page({ 'data/a.json': '2' }));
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
  const w = await world(), values = newBook(), [dry] = dataTurn(w, values, page({ 'data/a.json': '2' }));
  const r = reviewImport(w, dry, values), row = w.co.approveImport(dry.generation, r, keys, w.now + 1);
  const state = await runImport(w.co, dry.generation, row, { synthetic: true, d1: w.env.test.d1, send: () => dispatch(w, { environment: 'test', run: r.run, body: r.body, values: book('typed a minute later') }) });
  assert.equal(state, 'closed');
  assert.match(w.co.step(dry.generation).receipt, /"ok":false/);
  assert.equal(await w.env.test.description(), 'old');
});

test('a lost D1 answer after the commit is recovered by looking, never by repeating', async () => {
  const w = await world(), values = newBook(), [dry, apply] = dataTurn(w, values, page({ 'data/a.json': '2' }));
  await doImport(w, dry, values);
  assert.equal(await doImport(w, apply, values, { lose: true }), 'open');
  assert.equal(w.co.step(apply.generation).state, 'done');
  assert.match(w.co.step(apply.generation).receipt, /^observed imp/);
  assert.equal((await w.env.test.d1.prepare("SELECT COUNT(*) AS n FROM import_runs WHERE counts LIKE '%\"scoped\"%'").first()).n, 1);
});

test('a lost dry run stays pending, blocks everyone, and closes only through the fence', async () => {
  const w = await world(), values = newBook(), [dry, apply] = dataTurn(w, values, page({ 'data/a.json': '2' }));
  assert.equal(await doImport(w, dry, values, { lose: true }), 'pending');
  await assert.rejects(doImport(w, apply, values), /earlier step/);
  assert.throws(() => w.co.reserve(proposal(w, 'p2', 'editorial', page({ 'news/index.html': '2' }), w.live)), /holds the turn/);
  assert.throws(() => w.co.cancel('p1'), /running/);
  assert.throws(() => w.co.settle(dry.generation, { outcome: 'not_applied', receipt: 'timeout' }), /unknown/);
  assert.equal(await recoverImport(w.co, dry.generation, { d1: w.env.test.d1 }), 'pending');
  assert.equal(await recoverImport(w.co, dry.generation, { d1: w.env.test.d1, fence: true }), 'closed');
});

test('a reservation that never reached D1 is closed with its generation, and cannot arrive late', async () => {
  const w = await world(), values = newBook(), [dry] = dataTurn(w, values, page({ 'data/a.json': '2' })), { d1 } = w.env.test;
  const row = w.co.approveImport(dry.generation, reviewImport(w, dry, values), keys, w.now + 1);
  const cut = { prepare: (q) => { if (q.startsWith('INSERT')) throw Error('cut'); return d1.prepare(q); } };
  await assert.rejects(runImport(w.co, dry.generation, row, { synthetic: true, d1: cut, send() {} }), /cut/);
  assert.equal(await recoverImport(w.co, dry.generation, { d1 }), 'pending');
  assert.equal(await recoverImport(w.co, dry.generation, { d1, fence: true }), 'closed');
  await assert.rejects(d1.prepare('INSERT INTO import_admission(generation,environment,run,sha,body_hash,source_hash,values_hash) VALUES(?,?,?,?,?,?,?)').bind(...Object.values(row)).run(), /reconciled/);
});

test('production data written and the site refused: both routes freeze until a signed recovery ends', async () => {
  const w = await world(), values = newBook(), files = page({ 'data/a.json': '2' }), plan = dataTurn(w, values, files);
  for (const s of plan.slice(0, 4)) await doImport(w, s, values);
  const down = { ...w.site, promote: async () => { throw Error('timeout'); } };
  const { r, done } = doSite(w, plan[4], files, values, down);
  assert.equal((await done).state, 'pending');
  assert.equal(await recoverSite(w.co, w.db, plan[4].generation, { ctx: r.ctx, site: w.site }), 'pending', 'looking alone decides nothing');
  assert.equal(await recoverSite(w.co, w.db, plan[4].generation, { ctx: r.ctx, site: w.site, fence: true }), 'frozen');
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
  const w = await world(), values = newBook(), files = page({ 'data/a.json': '2' }), plan = dataTurn(w, values, files);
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
  await assert.rejects(runSite(w.co, w.db, step.generation, { ...r, site: lossy }), /not approved/);
  assert.equal(await recoverSite(w.co, w.db, step.generation, { ctx: r.ctx, site: w.site, fence: true }), 'published', 'the fence cannot undo what is served');
  assert.equal(sent, 1);
});

test('editorial and code publications need no import, and cannot carry data', async () => {
  const w = await world();
  const run = (id, kind, files) => { const [s] = w.co.reserve(proposal(w, id, kind, files, w.live)); return doSite(w, s, files, w.live).done; };
  await assert.rejects(run('e1', 'editorial', page({ 'news/index.html': '2', 'data/a.json': '9' })), /cannot change 1 file\(s\) \(data\/a\.json\)/);
  w.co.cancel('e1');
  await assert.rejects(run('e2', 'editorial', page({ 'assets/site.css': 'b{}' })), /assets\/site\.css/);
  w.co.cancel('e2');
  await assert.rejects(run('c1', 'code', page({ 'assets/site.css': 'b{}', 'data/a.json': null })), /data\/a\.json/);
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
  dataTurn(w, values, page({ 'data/a.json': '2' }));
  const free = await dispatch(w, { environment: 'production', run: '5', attempt: '3', event: 'push', body: { datasets: ['humanoids'] }, values: w.live });
  assert.equal(free.status, 200, JSON.stringify(free));
});

test('tampered package, unsigned site, wrong base and a closed destination never move the pointer', async () => {
  const w = await world(), files = page({ 'news/index.html': '2' });
  const [step] = w.co.reserve(proposal(w, 'e1', 'editorial', files, w.live)), r = reviewSite(w, step, files, w.live);
  w.co.approveSite(step.generation, { run: r.ctx.run, signature: r.grant.signature });
  const go = (over) => runSite(w.co, w.db, step.generation, { ...r, site: w.site, ...over });
  await assert.rejects(go({ files: page({ 'news/index.html': 'changed' }) }), /not the reserved package/);
  await assert.rejects(go({ site: { ...w.site, synthetic: undefined } }), /closed/);
  assert.equal(PUBLICATION_OPEN, false);
  assert.equal((await go({ grant: { ...r.grant, signature: '0'.repeat(64) } })).state, 'pending');
  assert.equal(w.site.serve(TARGET, 'news/index.html').toString(), 'news 1');
  assert.equal(await recoverSite(w.co, w.db, step.generation, { ctx: r.ctx, site: w.site, fence: true }), 'closed');
});

test('a direct promotion, bypassing the coordinator, is refused; a forced one freezes both routes', async () => {
  const w = await world(), bytes = archive(page({ 'index.html': 'intruder' })), base = w.served();
  const s = await w.site.stage(bytes, sha256(bytes));
  await assert.rejects(w.site.promote(TARGET, s.id, s.id, base, 50, 'f'.repeat(64)), /no approval/);
  assert.equal(await watch(w.co, w.site, TARGET), false);
  w.db.prepare('UPDATE pointer SET version=?,generation=50').run(s.id);
  const id = await watch(w.co, w.site, TARGET);
  assert.match(id, /^drift-/);
  assert.equal(w.co.turn(id).state, 'frozen');
  assert.throws(() => dataTurn(w, newBook(), page({ 'data/a.json': '2' })), /holds the turn/);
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
    'news.html': /roots/, 'news/x.html': null, 'News/index.html': /roots/, 'companies/X/index.html': /ambiguous/, 'companies/x.html': /ambiguous/, 'sitemap.xml/x': /file and folder/ };
  for (const [path, why] of Object.entries(bad)) { const f = [...page(), { path, bytes: Buffer.from('x') }]; if (why) assert.throws(() => checked(f), why, path); else checked(f); }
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
