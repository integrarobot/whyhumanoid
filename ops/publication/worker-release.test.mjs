// Code and data compiled into the Worker belong to the same publication as D1 and the site.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../server/src/app.js';
import { fromDisk, KEYS_USED, releaseId, releaseInputs } from '../../server/scripts/release-id.mjs';
import { recoverSite, recoverWorker, runImport, runSite, runWorker } from './adapter.mjs';
import { book, bundleOf, dispatch, keys, page, proposal, reviewImport, reviewSite, reviewWorker, WORKER, world } from './fixtures.mjs';
import { sha256 } from './package.mjs';
import { BUNDLED } from './surfaces.mjs';

const NEW = sha256('release 2'), bundle = bundleOf(NEW), values = () => book('A reviewed description');
const reserve = (w, id, kind, files, v, more) => w.co.reserve(proposal(w, id, kind, files, v, more));
const deploy = (w, step, b = bundle, worker = w.env[step.environment].worker) => { w.co.approveWorker(step.generation, reviewWorker(w, step, b), keys, w.now + 1); return runWorker(w.co, step.generation, { bundle: b, worker }); };
const load = (w, step, v) => { const r = reviewImport(w, step, v), row = w.co.approveImport(step.generation, r, keys, w.now + 1), { d1 } = w.env[step.environment];
  return runImport(w.co, step.generation, row, { synthetic: true, d1, send: () => dispatch(w, { environment: step.environment, run: r.run, body: r.body, values: v }) }); };
const site = (w, step, files, v) => { const r = reviewSite(w, step, files, v), { d1, worker } = w.env.production; w.co.approveSite(step.generation, r, keys, w.now + 1);
  return { r, done: runSite(w.co, w.db, step.generation, { ...r, site: w.site, d1, worker }) }; };

test('one turn: Worker, D1 and site of each environment in order, and all confirmed together', async () => {
  const w = await world(), v = values(), files = page({ 'data/manifest.json': '{"v":2}' });
  const plan = reserve(w, 'p1', 'data', files, v, { worker: NEW, imports: [['stocks']] });
  assert.deepEqual(plan.map((s) => `${s.environment} ${s.action}`), ['test worker', 'test dry', 'test apply', 'production worker', 'production dry', 'production apply', 'production site']);
  w.co.approveImport(plan[1].generation, reviewImport(w, plan[1], v), keys, w.now + 1);
  assert.throws(() => w.co.begin(plan[1].generation), /earlier step/, 'no import before its Worker');
  const x = await world(), [a, b, c, d, e, f, s] = reserve(x, 'p1', 'data', files, v, { worker: NEW, imports: [['stocks']] });
  for (const step of [a, b, c, d, e, f]) assert.equal(await (step.action === 'worker' ? deploy(x, step) : load(x, step, v)), 'open');
  assert.equal((await site(x, s, files, v).done).state, 'published');
  assert.equal(reserve(x, 'p2', 'code', page({ 'data/manifest.json': '{"v":2}', 'index.html': '3' }), v, { worker: NEW }).length, 1, 'the same Worker needs no step');
});

test('the site is not released while production answers with another Worker, before or after the promotion', async () => {
  for (const when of ['before', 'after']) {
    const w = await world(), files = page({ 'index.html': '2' }), { d1, worker } = w.env.production;
    const plan = reserve(w, 'c1', 'code', files, w.live, { worker: NEW });
    await deploy(w, plan[0]); await deploy(w, plan[1]);
    const other = async () => worker.deploy(bundleOf(sha256('somebody else')), 99);
    if (when === 'before') { await other(); await assert.rejects(site(w, plan[2], files, w.live).done, /production data is not/); continue; }
    const promote = w.site.promote; w.site.promote = async (...a2) => { await promote(...a2); await other(); };
    const { r, done } = site(w, plan[2], files, w.live);
    assert.match((await done).reason, /not released/);
    await worker.deploy(bundle, 100);
    assert.equal(await recoverSite(w.co, w.db, plan[2].generation, { ctx: r.ctx, site: w.site, d1, worker }), 'published');
  }
});

test('only the signed bundle, environment and moment are deployed', async () => {
  const w = await world(), [t] = reserve(w, 'c1', 'code', page({ 'index.html': '2' }), w.live, { worker: NEW });
  const ok = reviewWorker(w, t, bundle);
  for (const bad of [{ bundle: sha256('x') }, { run: '7' }, { sha: 'b'.repeat(40) }, { expires: w.now + 601 }, { signature: 'f'.repeat(64) }]) assert.throws(() => w.co.approveWorker(t.generation, { ...ok, ...bad }, keys, w.now + 1), /signature/);
  assert.throws(() => w.co.approveWorker(t.generation, ok, keys, w.now + 600), /not in force/);
  w.co.approveWorker(t.generation, ok, keys, w.now + 1);
  await assert.rejects(runWorker(w.co, t.generation, { bundle: bundleOf(WORKER), worker: w.env.test.worker }), /not the reviewed bundle/);
  await assert.rejects(runWorker(w.co, t.generation, { bundle, worker: { ...w.env.test.worker, synthetic: false } }), /closed/);
});

test('a bundle that reports another release never closes the step', async () => {
  const w = await world(), [t] = reserve(w, 'c1', 'code', page({ 'index.html': '2' }), w.live, { worker: NEW });
  assert.equal(await deploy(w, t, bundleOf(sha256('built from another commit'))), 'pending');
});

test('a lost answer is settled by asking the Worker; without a fence the turn stays taken', async () => {
  const w = await world(), [t, p] = reserve(w, 'c1', 'code', page({ 'index.html': '2' }), w.live, { worker: NEW }), real = w.env.test.worker;
  assert.equal(await deploy(w, t, bundle, { ...real, deploy: async (...a) => { await real.deploy(...a); throw Error('lost'); } }), 'open');
  const prod = w.env.production.worker; let late;
  assert.equal(await deploy(w, p, bundle, { ...prod, deploy: async (...a) => { late = () => prod.deploy(...a); throw Error('lost'); } }), 'pending');
  assert.equal(await recoverWorker(w.co, p.generation, { worker: { ...prod, fence: undefined }, fence: true }), 'pending');
  assert.equal(await recoverWorker(w.co, p.generation, { worker: prod, fence: true }), 'closed');
  await assert.rejects(late(), /closed/);
});

test('a new Worker in production and a refused import freeze both routes; the way back restores Worker and data', async () => {
  const w = await world(), v = values(), files = page();
  const plan = reserve(w, 'p1', 'data', files, v, { worker: NEW, imports: [['stocks']] });
  await deploy(w, plan[0]); await load(w, plan[1], v); await load(w, plan[2], v); await deploy(w, plan[3]);
  assert.equal(w.co.turn('p1').state, 'open');
  w.co.cancel('p1');
  assert.equal(w.co.turn('p1').state, 'frozen');
  assert.throws(() => reserve(w, 'r1', 'rollback', w.files, w.live, { worker: NEW, imports: [['stocks']], recovers: 'p1' }), /confirmed/);
  const back = reserve(w, 'r1', 'rollback', w.files, w.live, { imports: [['stocks']], recovers: 'p1' });
  assert.deepEqual(back.map((s) => s.action), ['worker', 'dry', 'apply', 'worker', 'dry', 'apply', 'site']);
  for (const s of back.slice(0, -1)) await (s.action === 'worker' ? deploy(w, s, bundleOf(WORKER)) : load(w, s, w.live));
  assert.equal((await site(w, back.at(-1), w.files, w.live).done).state, 'published');
});

test('an editorial publication cannot change the Worker', async () => {
  const w = await world();
  assert.throws(() => reserve(w, 'e1', 'editorial', page({ 'news/index.html': '2' }), w.live, { worker: NEW }), /cannot change the Worker/);
});

// --- The identity itself ---
const disk = fromDisk(fileURLToPath(new URL('../../', import.meta.url)));
const edited = (path, change) => (p) => (p === path ? Buffer.from(change(disk(p).toString())) : disk(p));
test('release id: every bundled data file and the code count; a news address does not', () => {
  const id = releaseId(disk), inputs = releaseInputs(disk);
  assert.equal(releaseId(disk), id);
  for (const file of Object.keys(BUNDLED)) assert.ok(inputs.has(file), file);
  assert.notEqual(releaseId(edited('data/companies/search.json', (s) => `${s} `)), id);
  assert.notEqual(releaseId(edited('server/src/integrators/catalogue.js', (s) => `${s}\n`)), id);
  assert.notEqual(releaseId(edited('assets/industrial-planner/fonts.js', (s) => `${s}\n`)), id, 'reached through require');
  assert.notEqual(releaseId(edited('server/src/planner/report-fonts.worker.js', (s) => `${s}\n`)), id, 'reached through package.json imports');
  const links = (f) => edited('tools/permalinks.json', (s) => { const j = JSON.parse(s); f(j); return JSON.stringify(j); });
  assert.equal(releaseId(links((j) => j.news.push('2026-12-31/01'))), id);
  assert.notEqual(releaseId(links((j) => { j.other_robot_atlas['OR-M-NEW'] = ['new']; })), id);
});
test('release id: the keys taken from a shared file are all the Worker reads of it', () => {
  for (const [file, used] of Object.entries(KEYS_USED)) {
    const readers = [...releaseInputs(disk)].filter(([p, b]) => /\.m?js$/.test(p) && b.toString().includes(file.split('/').at(-1)));
    assert.ok(readers.length, file);
    for (const [p, b] of readers) {
      const name = /import (\w+) from '[^']*permalinks\.json'/.exec(b)?.[1];
      assert.ok(name, p);
      const uses = [...b.toString().matchAll(new RegExp(`\\b${name}\\b(?! from)(\\.(\\w+))?`, 'g'))].map((m) => m[2]);
      assert.ok(uses.length && uses.every((k) => used.includes(k)), `${p}: ${uses}`);
    }
  }
});
test('GET /v1/release answers null in a build without an identity', async () => {
  const app = createApp({ db: {}, config: { allowedOrigins: [] }, gateway: {}, mailer: {}, clock: () => 1, log: { error() {}, warn() {} } });
  const r = await app(new Request('https://api.test/v1/release'));
  assert.deepEqual([r.status, r.headers.get('cache-control'), await r.json()], [200, 'no-store', { release: null }]);
});
