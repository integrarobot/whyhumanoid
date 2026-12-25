// Code and data compiled into the Worker belong to the same publication as D1 and the site.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../server/src/app.js';
import { fromDisk, KEYS_USED, releaseId, releaseInputs, uncovered } from '../../server/scripts/release-id.mjs';
import { recoverSite, recoverWorker, runImport, runSite, runWorker, watch } from './adapter.mjs';
import { workerEndedPayload, sign } from './coordinator.mjs';
import { book, bundleOf as built, dispatch, keys, page, proposal, reviewImport, reviewSite, reviewWorker, TARGET, WORKER, world } from './fixtures.mjs';
import { sha256 } from './package.mjs';
import { BUNDLED } from './surfaces.mjs';

const NEW = sha256('release 2'), bundleOf = (release, build = 'production') => built(release, build), values = () => book('A reviewed description');
const reserve = (w, id, kind, files, v, more) => w.co.reserve(proposal(w, id, kind, files, v, more));
const bundle = bundleOf(NEW), testBundle = bundleOf(NEW, 'test');
const deploy = (w, step, b = bundleOf(w.co.turn(step.turn).worker, step.environment), worker = w.env[step.environment].worker) => { w.co.approveWorker(step.generation, reviewWorker(w, step, b), keys, w.now + 1); return runWorker(w.co, step.generation, { bundle: b, worker, clock: () => w.now + 5 }); };
const load = (w, step, v) => { const r = reviewImport(w, step, v), row = w.co.approveImport(step.generation, r, keys, w.now + 1), { d1 } = w.env[step.environment];
  return runImport(w.co, step.generation, row, { worker: w.env[step.environment].worker, clock: () => w.now + 5, synthetic: true, d1, send: () => dispatch(w, { environment: step.environment, run: r.run, body: r.body, values: v }) }); };
const site = (w, step, files, v) => { const r = reviewSite(w, step, files, v), { d1, worker } = w.env.production; w.co.approveSite(step.generation, r, keys, w.now + 1);
  return { r, done: runSite(w.co, w.db, step.generation, { ...r, site: w.site, d1, worker }) }; };

test('one turn: Worker, D1 and site of each environment in order, and all confirmed together', async () => {
  const w = await world(), v = values(), files = page({ 'data/manifest.json': '{"v":2}' });
  const plan = reserve(w, 'p1', 'data', files, v, { worker: NEW, imports: [['stocks']] });
  assert.deepEqual(plan.map((s) => `${s.environment} ${s.action}`), ['test worker', 'test dry', 'test apply', 'production worker', 'production dry', 'production apply', 'production site']);
  w.co.approveImport(plan[1].generation, reviewImport(w, plan[1], v), keys, w.now + 1);
  assert.throws(() => w.co.begin(plan[1].generation, w.now + 5), /earlier step/, 'no import before its Worker');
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
  const ok = reviewWorker(w, t, testBundle), clock = () => w.now + 5;
  for (const bad of [{ bundle: sha256('x') }, { run: '7' }, { sha: 'b'.repeat(40) }, { expires: w.now + 601 }, { signature: 'f'.repeat(64) }]) assert.throws(() => w.co.approveWorker(t.generation, { ...ok, ...bad }, keys, w.now + 1), /signature/);
  assert.throws(() => w.co.approveWorker(t.generation, ok, keys, w.now + 600), /not in force/);
  w.co.approveWorker(t.generation, ok, keys, w.now + 1);
  await assert.rejects(runWorker(w.co, t.generation, { bundle: bundleOf(WORKER), worker: w.env.test.worker, clock }), /not the reviewed bundle/);
  await assert.rejects(runWorker(w.co, t.generation, { bundle: testBundle, clock, worker: { ...w.env.test.worker, synthetic: false } }), /closed/);
  await assert.rejects(runWorker(w.co, t.generation, { bundle: testBundle, worker: w.env.test.worker, clock: () => w.now + 30 * 86400 }), /not in force/);
  assert.equal((await w.env.test.worker.observe()).release, WORKER, 'nothing was sent');
});

test('a bundle that reports another release never closes the step', async () => {
  const w = await world(), [t] = reserve(w, 'c1', 'code', page({ 'index.html': '2' }), w.live, { worker: NEW });
  assert.equal(await deploy(w, t, bundleOf(sha256('built from another commit'), 'test')), 'pending');
  assert.equal(await recoverWorker(w.co, t.generation, { worker: w.env.test.worker }), 'pending');
});

test('a lost answer is settled by asking the Worker; without a fence the turn stays taken', async () => {
  const w = await world(), [t, p] = reserve(w, 'c1', 'code', page({ 'index.html': '2' }), w.live, { worker: NEW }), real = w.env.test.worker;
  assert.equal(await deploy(w, t, testBundle, { ...real, deploy: async (...a) => { await real.deploy(...a); throw Error('lost'); } }), 'open');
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
  for (const s of back.slice(0, -1)) await (s.action === 'worker' ? deploy(w, s) : load(w, s, w.live));
  assert.equal((await site(w, back.at(-1), w.files, w.live).done).state, 'published');
});

test('an unapproved Worker found in production freezes everything, and the way back replaces it', async () => {
  for (const wrong of [bundleOf(sha256('stale build')), bundleOf(NEW, 'test'), bundleOf(null)]) {
    const w = await world(), files = page({ 'index.html': '2' }), [t, p] = reserve(w, 'c1', 'code', files, w.live, { worker: NEW }), { worker } = w.env.production;
    await deploy(w, t);
    assert.equal(await deploy(w, p, wrong), 'pending');
    assert.equal(await recoverWorker(w.co, p.generation, { worker, fence: true }), 'frozen');
    assert.throws(() => reserve(w, 'p2', 'data', files, values(), { imports: [['stocks']] }), /holds the turn/);
    const back = reserve(w, 'r1', 'rollback', w.files, w.live, { recovers: 'c1' });
    assert.deepEqual(back.map((x) => `${x.environment} ${x.action}`), ['test worker', 'production worker', 'production site']);
    await deploy(w, back[0]); await deploy(w, back[1]);
    assert.equal((await site(w, back[2], w.files, w.live).done).state, 'published');
  }
});

test('a rejected deployment where nothing can be fenced ends with the signed end of its run', async () => {
  const w = await world(), [t] = reserve(w, 'c1', 'code', page({ 'index.html': '2' }), w.live, { worker: NEW }), worker = { ...w.env.test.worker, fence: undefined }, clock = () => w.now + 5;
  assert.equal(await deploy(w, t, testBundle, { ...worker, deploy: async () => { throw Error('rejected'); } }), 'pending');
  const ended = { release: WORKER, evidence: 'run 101 completed: failure', issued: w.now, expires: w.now + 600 };
  ended.signature = sign(keys.review, workerEndedPayload(w.co.step(t.generation), ended));
  const end = (over) => recoverWorker(w.co, t.generation, { worker, keys, clock, ended: { ...ended, ...over } });
  await assert.rejects(end({ evidence: 'run 102' }), /signature/);
  assert.equal(await end(), 'closed');
  assert.equal(reserve(w, 'c2', 'code', page({ 'index.html': '2' }), w.live, { worker: NEW }).length, 3, 'and it can be tried again');
});

test('the declared Worker is part of what the reviewer signs for the site and for each import', async () => {
  const w = await world(), files = page({ 'index.html': '2' }), [s] = reserve(w, 'c1', 'code', files, w.live), r = reviewSite(w, s, files, w.live);
  assert.throws(() => w.co.approveSite(s.generation, { ...r, ctx: { ...r.ctx, worker: NEW } }, keys, w.now + 1), /not this turn/);
  const x = await world(), [, dry] = reserve(x, 'p1', 'data', page(), values(), { worker: NEW, imports: [['stocks']] });
  const other = { ...x, co: { ...x.co, turn: (id) => ({ ...x.co.turn(id), worker: WORKER }) } };
  assert.throws(() => x.co.approveImport(dry.generation, reviewImport(other, dry, values()), keys, x.now + 1), /signature/);
});

test('a Worker replaced with nobody publishing is seen, and the way back replaces it', async () => {
  const w = await world(), { worker } = w.env.production;
  assert.equal(await watch(w.co, w.site, TARGET, worker), false);
  await worker.deploy(bundleOf(sha256('somebody else')), 99);
  const id = await watch(w.co, w.site, TARGET, worker);
  assert.match(id, /^drift-/);
  assert.deepEqual(reserve(w, 'r1', 'rollback', w.files, w.live, { recovers: id }).map((x) => x.action), ['worker', 'site']);
});

test('a Worker replaced under a frozen turn: no import runs with it, and the recovery deploys the right one', async () => {
  for (const seen of [true, false]) {
    const w = await world(), v = values(), { worker } = w.env.production, plan = reserve(w, 'p1', 'data', page(), v, { imports: [['stocks']] });
    for (const s of plan.slice(0, 4)) await load(w, s, v);
    w.co.cancel('p1');
    await worker.deploy(bundleOf(sha256('somebody else')), 99);
    if (seen) assert.equal(await watch(w.co, w.site, TARGET, worker), false);
    let id = 'p1';
    if (!seen) { // nobody looked: the import itself refuses, and the next recovery knows
      const blind = reserve(w, 'r0', 'rollback', w.files, w.live, { imports: [['stocks']], recovers: id });
      await load(w, blind[0], w.live); await load(w, blind[1], w.live);
      await assert.rejects(load(w, blind[2], w.live), /not the reviewed one/);
      assert.equal(await w.env.production.description(), 'new', 'nothing was imported');
      assert.equal(w.co.cancel('r0'), 'frozen'); id = 'r0';
    }
    const back = reserve(w, 'r1', 'rollback', w.files, w.live, { imports: [['stocks']], recovers: id });
    assert.ok(back.some((s) => s.environment === 'production' && s.action === 'worker'));
    for (const s of back.slice(0, -1)) await (s.action === 'worker' ? deploy(w, s) : load(w, s, w.live));
    assert.equal((await site(w, back.at(-1), w.files, w.live).done).state, 'published');
  }
});

test('a Worker replaced between the promotion and the confirmation can be frozen and recovered', async () => {
  const w = await world(), files = page({ 'index.html': '2' }), { d1, worker } = w.env.production, [s] = reserve(w, 'c1', 'code', files, w.live);
  const promote = w.site.promote; w.site.promote = async (...a) => { await promote(...a); await worker.deploy(bundleOf(sha256('somebody else')), 99); };
  const { r, done } = site(w, s, files, w.live), look = (over) => recoverSite(w.co, w.db, s.generation, { ctx: r.ctx, site: w.site, d1, worker, ...over });
  assert.equal((await done).state, 'pending');
  assert.equal(await look({ fence: true }), 'pending');
  assert.equal(await look({ freeze: true }), 'frozen');
  assert.equal(w.db.prepare('SELECT COUNT(*) AS n FROM confirmed').get().n, 1, 'nothing new is confirmed');
  w.site.promote = promote;
  const back = reserve(w, 'r1', 'rollback', w.files, w.live, { recovers: 'c1' });
  assert.deepEqual(back.map((x) => x.action), ['worker', 'site']);
  await deploy(w, back[0]);
  const now = reviewSite({ ...w, files }, back[1], w.files, w.live);
  w.co.approveSite(back[1].generation, now, keys, w.now + 1);
  assert.equal((await runSite(w.co, w.db, back[1].generation, { ...now, site: w.site, d1, worker })).state, 'published');
});

test('production data changed between the promotion and the confirmation can be frozen and imported again', async () => {
  const w = await world(), files = page({ 'index.html': '2' }), { d1, worker } = w.env.production, [s] = reserve(w, 'c1', 'code', files, w.live);
  const promote = w.site.promote; w.site.promote = async (...a) => { await promote(...a); await d1.prepare("UPDATE premium_rows SET data=replace(data,'fx','fy') WHERE dataset='stocks'").run(); };
  const { r, done } = site(w, s, files, w.live), look = (freeze) => recoverSite(w.co, w.db, s.generation, { ctx: r.ctx, site: w.site, d1, worker, freeze });
  assert.equal((await done).state, 'pending');
  assert.equal(await look(true), 'frozen');
  assert.throws(() => reserve(w, 'r1', 'rollback', w.files, w.live, { recovers: 'c1' }), /stocks/);
  assert.equal(reserve(w, 'r1', 'rollback', w.files, w.live, { imports: [['stocks']], recovers: 'c1' }).length, 5);
});

test('an unapproved Worker is not accepted by naming its release', async () => {
  const w = await world(), { worker } = w.env.production, X = sha256('somebody else');
  await worker.deploy(bundleOf(X), 99);
  const id = await watch(w.co, w.site, TARGET, worker);
  assert.deepEqual(reserve(w, 'c1', 'code', page({ 'index.html': '2' }), w.live, { worker: X, recovers: id }).map((x) => `${x.environment} ${x.action}`), ['test worker', 'production worker', 'production site']);
});

test('the history of steps and turns cannot be replaced', async () => {
  const w = await world(), [s] = reserve(w, 'c1', 'code', page({ 'index.html': '2' }), w.live);
  assert.throws(() => w.db.prepare("INSERT OR REPLACE INTO step(generation,turn,seq,environment,action,scope,state) VALUES(?,'c1',1,'production','site','unchanged','done')").run(s.generation), /step refused/);
  assert.throws(() => w.db.prepare("INSERT OR REPLACE INTO step(generation,turn,seq,environment,action,scope) VALUES(?,'c1',1,'production','site','unchanged')").run(s.generation), /step refused/);
  assert.throws(() => w.db.prepare("INSERT OR REPLACE INTO turn SELECT id,kind,snapshot,manifest,worker,prior,recovers,'open' FROM turn").run(), /turn refused/);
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
  for (const f of ['server/scripts/dashboard-entry.js', 'server/scripts/staging-entry.js', 'server/public/premium.js', 'server/scripts/build-dashboard.mjs', 'server/package-lock.json']) assert.notEqual(releaseId(edited(f, (s) => `${s}\n`)), id, f);
  const links = (f) => edited('tools/permalinks.json', (s) => { const j = JSON.parse(s); f(j); return JSON.stringify(j); });
  assert.equal(releaseId(links((j) => j.news.push('2026-12-31/01'))), id);
  assert.notEqual(releaseId(links((j) => { j.other_robot_atlas['OR-M-NEW'] = ['new']; })), id);
});
test('release id: every way of importing a file counts, and the build notices what it does not cover', () => {
  const entry = 'server/scripts/dashboard-entry.js', forms = ["import {\n a, // the maker's name\n} from './x.js'", "import /*c*/ {a} from /*c*/ './x.js'", 'import(`./x.js`)', "import(/*c*/ './x.js')", "/* h */import './x.js'", "export*from'./x.js'", "import {'a' as b} from \"./x.js\"", "import $a from './x.js'", "require('./x.js')"];
  for (const form of forms) assert.ok(releaseInputs((p) => (p === entry ? Buffer.from(form) : p === 'server/scripts/x.js' ? Buffer.from('1') : disk(p))).has('server/scripts/x.js'), form);
  assert.deepEqual(uncovered({ inputs: { 'server/src/worker.js': {}, 'server/node_modules/zod/a.js': {}, 'server/scripts/.dashboard-assets.js': {}, 'server/src/forgotten.js': {} } }, disk), ['server/src/forgotten.js']);
});
test('release id: the keys taken from a shared file are all the Worker reads of it', () => {
  for (const [file, used] of Object.entries(KEYS_USED)) {
    const readers = [...releaseInputs(disk)].filter(([p, b]) => p.startsWith('server/src/') && /\.m?js$/.test(p) && b.toString().includes(file.split('/').at(-1)));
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
  assert.deepEqual([r.status, r.headers.get('cache-control'), await r.json()], [200, 'no-store', { release: null, build: null }]);
});
