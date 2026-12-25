// The five findings of the independent review of 7ac76f46. Each test fails there: copy this file into that tree to see it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { recoverImport, runImport, runSite } from './adapter.mjs';
import { book, dispatch, keys, page, proposal, reviewImport, reviewSite, tabsOf, TARGET, world } from './fixtures.mjs';
import { snapshotIndex } from './coordinator.mjs';
import { archive, checked, sha256 } from './package.mjs';

const A = () => book('A reviewed description');
const reserve = (w, id, kind, files, values, more) => w.co.reserve(proposal(w, id, kind, files, values, { index: snapshotIndex(tabsOf(values)), ...more }));
const doImport = (w, step, values, co = w.co) => {
  const r = reviewImport(w, step, values), row = w.co.approveImport(step.generation, r, keys, w.now + 1), { d1 } = w.env[step.environment];
  return runImport(co, step.generation, row, { worker: w.env[step.environment].worker, clock: () => w.now + 5, synthetic: true, d1, send: () => dispatch(w, { environment: step.environment, run: r.run, body: r.body, values }) });
};
const doSite = async (w, step, files, values) => {
  const r = reviewSite(w, step, files, values), bytes = archive(files);
  w.co.approveSite(step.generation, { ...r, run: r.ctx.run, signature: r.grant.signature, digest: sha256(bytes), size: bytes.length }, keys, w.now + 1);
  return runSite(w.co, w.db, step.generation, { ...r, site: w.site, d1: w.env.production.d1, worker: w.env.production.worker });
};

test('1. the site approval must be signed over the reserved snapshot, not over another valid one', async () => {
  const w = await world(), files = page({ 'news/index.html': '<!doctype html>B' });
  const [step] = reserve(w, 'p1', 'editorial', files, w.live);
  await assert.rejects(doSite(w, step, files, book('another reading, validly signed')), /snapshot/);
  assert.notEqual(w.site.serve(TARGET, 'news/index.html').toString(), '<!doctype html>B');
  assert.equal(w.co.step(step.generation).state, 'planned', 'nothing was admitted');
});

test('2. a cut after D1 is reconciled and before the coordinator settles is finished by looking again', async () => {
  const w = await world(), values = A(), [dry, apply] = reserve(w, 'p1', 'data', page(), values, { imports: [['stocks']] });
  const cut = { ...w.co, settle() { throw Error('process killed'); } };
  for (const step of [dry, apply]) {
    await assert.rejects(doImport(w, step, values, cut), /process killed/);
    assert.equal(w.co.step(step.generation).state, 'pending');
    const { d1 } = w.env.test;
    assert.equal((await d1.prepare('SELECT state FROM import_admission WHERE generation=?').bind(step.generation).first()).state, 'reconciled');
    assert.equal(await recoverImport(w.co, step.generation, { d1 }), 'open');
    assert.equal(w.co.step(step.generation).state, 'done');
    assert.equal(await recoverImport(w.co, step.generation, { d1 }), 'open', 'and again, with the same answer');
  }
});

test('3. a rollback without imports cannot publish the old site over the new production data', async () => {
  const w = await world(), values = A(), plan = reserve(w, 'p1', 'data', page(), values, { imports: [['stocks']] });
  for (const s of plan.slice(0, 4)) await doImport(w, s, values);
  assert.equal(w.co.cancel('p1'), 'frozen');
  assert.throws(() => reserve(w, 'r1', 'rollback', w.files, w.live, { imports: [], recovers: 'p1' }), /stocks/);
  assert.equal(w.co.turn('p1').state, 'frozen', 'the turn is still taken');
});

test('4. a private workbook in a public folder is not public', () => {
  const bytes = Buffer.from('504b0304', 'hex');
  assert.throws(() => checked([...page(), { path: 'data/private.xlsx', bytes }]), /refused/);
});

test('5. the repository tracks no symbolic link', () => {
  const links = execFileSync('git', ['ls-files', '-s'], { cwd: new URL('../../', import.meta.url), maxBuffer: 1e8 }).toString().split('\n').filter((l) => l.startsWith('120000'));
  assert.deepEqual(links, []);
});
