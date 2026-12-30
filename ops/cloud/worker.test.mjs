// The release sequence and the live adapter against a local imitation of the Cloudflare and GitHub APIs. The real pinned
// Wrangler does the uploads and activations, so its requests, output record and exit codes are the real ones; only the
// server is ours. No credential exists here and nothing leaves the machine. This is not evidence of a live release.
// Needs `npm ci --ignore-scripts` in ops/cloud/tool.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { authorize, prepare, release, sameService } from './release.mjs';
import { createAdapter, createGitHub, probeOrigin } from './cloudflare.mjs';
import { LIVE_RELEASE_OPEN, main } from './live.mjs';

// Each case has its own server and folder, so they run a few at a time.
const cases = [];
const test = (name, run) => cases.push([name, run]);

const root = fileURLToPath(new URL('../../', import.meta.url));
const reviewed = JSON.parse(readFileSync(new URL('./inventory.json', import.meta.url), 'utf8'));
const hash = (text) => createHash('sha256').update(text).digest('hex');
const SHA = 'a'.repeat(40), RUN = '4242', ACCOUNT = '0'.repeat(32), TOKEN = 'CANARY-token', SECRET = 'CANARY-variable';
const id = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const [OLD, NEW, FOREIGN, SECOND] = [id(1), id(2), id(3), id(4)];
const PROOF = { reviewer: 'fixture', date: '2026-12-24', evidence: 'fixture' };

/** One imitation of both services. `f` changes a single thing per test. */
async function world(t, env = 'test', f = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'wh-release-'));
  const inventory = structuredClone(reviewed);
  for (const name of ['test', 'production']) {
    inventory[name].accountSha256 = hash(ACCOUNT);
    const body = `export default {fetch(){return new Response("${name}")}}`;
    mkdirSync(join(dir, 'dist'), { recursive: true });
    writeFileSync(join(dir, 'dist', inventory[name].bundle.file), body);
    inventory[name].bundle = { file: inventory[name].bundle.file, bytes: body.length, sha256: hash(body) };
  }
  for (const name of Object.keys(inventory.proofs)) inventory.proofs[name] = PROOF;
  mkdirSync(join(dir, 'deploy'));
  writeFileSync(join(dir, 'deploy/prebuilt.toml'), readFileSync(join(root, 'server/deploy/prebuilt.toml')));

  const state = { test: OLD, production: OLD, uploads: 0, activations: [], bodies: [], requests: [], probes: 0, versions: [], settingsReads: 0, main: SHA };
  const envOf = (worker) => (worker === inventory.test.worker ? 'test' : 'production');
  const version = (worker, v) => {
    const name = envOf(worker), e = inventory[name];
    const bindings = [
      { type: 'd1', name: 'DB', id: f.db ?? e.db },
      { type: 'plain_text', name: 'IMPORT_ENVIRONMENT', text: f.importEnvironment ?? e.importEnvironment },
      { type: 'plain_text', name: 'STRIPE_MODE', text: e.stripeMode },
      { type: 'plain_text', name: 'ALLOWED_ORIGINS', text: `https://whyhumanoid.com,${f.origin ?? e.origin}` },
      { type: 'plain_text', name: 'PRIVATE', text: v === NEW && f.varDrift ? 'changed' : SECRET },
      { type: 'secret_text', name: 'STRIPE_SECRET_KEY' },
      ...(f.extraBinding ? [{ type: 'kv_namespace', name: 'OTHER', namespace_id: 'x' }] : []),
    ];
    if (v === NEW && f.lostSecret) bindings.splice(5, 1);
    return { id: v, metadata: { created_on: '2026-12-24T00:00:00Z' }, annotations: {}, resources: { bindings, script: { etag: 'e' }, script_runtime: { ...inventory.runtime, ...(f.runtime ?? {}) } } };
  };
  const cloudflare = (req, path, body, worker) => {
    const name = envOf(worker);
    if (path === `/workers/services/${worker}`) return { default_environment: { environment: 'production', script: { tag: 't', tags: f.tags ?? [], last_deployed_from: f.fromDash ? 'api' : 'wrangler' } } };
    if (path.endsWith('/secrets')) return [{ name: 'STRIPE_SECRET_KEY', type: 'secret_text' }];
    if (path.endsWith('/versions') && req.method === 'POST') {
      state.uploads += 1; state.bodies.push(body.toString('latin1'));
      if (f.race) state[name] = FOREIGN;
      if (f.upload === 'refused') return null;
      const created = [NEW, SECOND][state.uploads - 1] ?? id(5);
      const metadata = JSON.parse(body.toString().match(/name="metadata"\r\n\r\n(.*?)\r\n--/s)[1]);
      state.versions.unshift({ id: created, metadata: {}, annotations: metadata.annotations });
      if (f.upload === 'always-lost' || (f.upload === 'lost-once' && state.uploads === 1)) return null;
      return { ...version(worker, created), startup_time_ms: 1, metadata: { has_preview: false } };
    }
    if (path.endsWith('/versions')) return { items: state.versions };
    if (path.endsWith('/schedules')) return { schedules: (f.schedules ?? inventory.schedules).map((cron) => ({ cron })) };
    if (path.includes('/versions/')) return version(worker, path.split('/').pop());
    if (path.endsWith('/deployments') && req.method === 'POST') {
      const wanted = JSON.parse(body).versions; state.activations.push(wanted[0].version_id);
      const first = state.activations.length === 1;
      if (first && f.activation === 'refused') return null;
      if (!first && f.rollbackRefused) return null;
      state[name] = wanted[0].version_id;
      if (first && f.activation === 'lost-answer') return null;
      return { id: id(9) };
    }
    if (path.endsWith('/deployments')) return { deployments: [{ id: id(8), versions: f.split ? [{ version_id: OLD, percentage: 50 }, { version_id: NEW, percentage: 50 }] : [{ version_id: state[name], percentage: 100 }] }] };
    if (req.method === 'PATCH') state.settings = JSON.parse(body);
    if (path.endsWith('/script-settings')) {
      if (req.method === 'GET') state.settingsReads += 1;
      return { tags: f.tagsChangeWhen?.(state) ? ['other'] : f.tags ?? [], logpush: false };
    }
    if (path.endsWith('/subdomain')) return {};
    return null;
  };
  const github = (path) => {
    if (path === '/commits/main') return { sha: state.main };
    if (path.startsWith('/actions/workflows/ci.yml')) return { workflow_runs: [{ head_sha: SHA, status: 'completed', conclusion: f.ci ?? 'success' }] };
    if (path.startsWith('/actions/workflows/import-workbook.yml')) return { total_count: new URLSearchParams(path.split('?')[1]).get('status') === f.importing ? 1 : 0 };
    if (path.includes('/artifacts?')) { const name = path.split('name=')[1]; return { artifacts: f.notStored ? [] : [{ name, expired: false, size_in_bytes: 300 }] }; }
    if (path.endsWith('/deployment-branch-policies')) return { branch_policies: [{ name: f.branch ?? 'main', type: 'branch' }] };
    if (path.startsWith('/environments/')) return {
      can_admins_bypass: f.bypass ?? false, deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
      protection_rules: [{ type: 'required_reviewers', prevent_self_review: f.selfReviewAllowed !== true, reviewers: [{ type: 'User', reviewer: { login: f.reviewerRule ?? 'integrarobot' } }] }],
    };
    if (path.endsWith('/approvals')) return f.unapproved ? [] : [{ state: 'approved', user: { login: f.approver ?? 'integrarobot' }, environments: [{ name: 'worker-test' }, { name: 'worker-production' }] }];
    if (path === `/actions/runs/${RUN}`) return { triggering_actor: { login: f.initiator ?? 'release-operator' } };
    return null;
  };
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c)).on('end', () => {
      const url = new URL(req.url, 'http://local');
      state.requests.push(`${req.method} ${url.pathname}`);
      const isGitHub = url.pathname.startsWith('/repos/');
      const answer = isGitHub ? github(url.pathname.replace('/repos/integrarobot/whyhumanoid', '') + url.search)
        : cloudflare(req, url.pathname.replace(`/accounts/${ACCOUNT}`, ''), Buffer.concat(chunks), url.pathname.split('/')[5]);
      res.setHeader('content-type', 'application/json');
      if (answer === null) { res.statusCode = 500; res.end(JSON.stringify({ success: false, errors: [{ code: 1, message: SECRET }], messages: [], result: null })); return; }
      res.end(JSON.stringify(isGitHub ? answer : { success: true, errors: [], messages: [], result: answer }));
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.closeAllConnections(); server.close(); rmSync(dir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const receiptFile = join(dir, 'receipts.ndjson');
  const api = createAdapter({
    inventory, accountId: ACCOUNT, tokens: { release: TOKEN, testRead: TOKEN }, root, receiptFile, apiBase: base, wranglerBase: base,
    github: createGitHub({ base, token: TOKEN, repository: reviewed.repository, runId: RUN }), configPath: join(dir, 'deploy/prebuilt.toml'), bundleDir: join(dir, 'dist'),
    attempts: 2, pause: 5, log: () => {},
    probe: async (name) => {
      state.probes += 1;
      if (f.thirdAfterRollback && state.activations.length === 2) state[name] = FOREIGN;
      if (f.thirdWhileHealthy && state[name] === NEW) { state[name] = FOREIGN; return { tools: ['get_rows'], counts: { deployments: 857 } }; }
      if (f.neverRestored && state.activations.length === 2) throw Error('unhealthy');
      if (f.unhealthy && state[name] === NEW) throw Error('unhealthy');
      if (f.foreignDuringProbe && state[name] === NEW) { state[name] = FOREIGN; throw Error('unhealthy'); }
      return { tools: f.lostTool && state[name] === NEW ? [] : ['get_rows'], counts: { deployments: f.lostRows && state[name] === NEW ? 1 : 857 } };
    },
  });
  const receipts = () => (existsSync(receiptFile) ? readFileSync(receiptFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);
  const testReceipt = { env: 'test', sha: SHA, runId: RUN, status: 'verified', next: OLD };
  return { api, state, receipts, inventory, testReceipt,
    run: async (extra = {}) => release(api, env, { sha: SHA, runId: RUN, intent: await prepare(api, env, { sha: SHA, runId: RUN }), ...(env === 'production' ? { testReceipt } : {}), ...extra }) };
}
const statuses = (w) => w.receipts().map((r) => r.status);

test('the shipped release is closed: it reads nothing and starts nothing', async () => {
  assert.equal(LIVE_RELEASE_OPEN, false);
  const lines = [];
  const untouchable = new Proxy({}, { get(_, key) { throw Error(`read ${String(key)}`); } });
  assert.equal(await main('production', 'release', { variables: untouchable, log: (l) => lines.push(l) }), 3);
  assert.match(lines.join(), /DISABLED/);
  assert.ok(Object.values(reviewed.proofs).every((proof) => proof === null), 'nothing is proved yet');
});

test('each missing or vague proof blocks a release on its own', async (t) => {
  for (const name of Object.keys(reviewed.proofs)) for (const value of [null, true, { ...PROOF, evidence: '' }, { ...PROOF, date: 'soon' }]) {
    const w = await world(t);
    w.inventory.proofs[name] = value;
    await assert.rejects(w.run(), new RegExp(`blocked: no reviewed proof of ${name}`));
    assert.equal(w.state.uploads, 0);
  }
});

test('real Wrangler: upload without traffic, activation, receipts with no secret', async (t) => {
  const w = await world(t);
  assert.equal((await w.run()).status, 'verified');
  assert.equal(w.state.test, NEW);
  assert.deepEqual(w.state.activations, [NEW]);
  assert.equal(w.state.production, OLD);
  assert.deepEqual(statuses(w), ['prepared', 'verified']);
  assert.equal(w.receipts()[0].previous, OLD);
  assert.ok(!JSON.stringify(w.receipts()).includes('CANARY'));
  const [sent] = w.state.bodies;
  assert.ok(sent.includes('new Response("test")'), 'the reviewed bytes are what Wrangler sends');
  assert.ok(sent.includes(reviewed.test.db) && !sent.includes(reviewed.production.db));
  const metadata = JSON.parse(sent.match(/name="metadata"\r\n\r\n(.*?)\r\n--/s)[1]);
  assert.deepEqual(metadata.keep_bindings?.toSorted(), ['json', 'plain_text', 'secret_key', 'secret_text'], 'variables and secrets are kept');
  assert.deepEqual(w.state.requests.filter((r) => !r.startsWith('GET')).map((r) => r.split('/').pop()), ['versions', 'deployments']);
});

test('production needs the TEST receipt of the same run, and TEST still running it', async (t) => {
  const w = await world(t, 'production');
  for (const change of [{ testReceipt: undefined }, ...[{ runId: '1' }, { sha: 'b'.repeat(40) }, { env: 'production' }, { status: 'rolled-back' }, { next: FOREIGN }].map((c) => ({ testReceipt: { ...w.testReceipt, ...c } }))]) {
    await assert.rejects(w.run(change));
  }
  assert.equal(w.state.uploads, 0);
  assert.equal((await w.run()).status, 'verified');
  assert.deepEqual([w.state.test, w.state.production], [OLD, NEW]);
});

// Refusals before anything is uploaded, each for its own reason.
for (const [name, [f, reason]] of Object.entries({
  'a database of another environment': [{ db: reviewed.production.db }, /mismatch: db/],
  'an extra binding': [{ extraBinding: true }, /mismatch: bindings/],
  'a preview origin': [{ origin: 'https://1234abcd-whyhumanoid-premium-test.javier-198.workers.dev' }, /mismatch: origin/],
  'production import mode': [{ importEnvironment: 'production' }, /mismatch: importEnvironment/],
  'another runtime': [{ runtime: { compatibility_date: '2026-12-01' } }, /runtime differs/],
  'traffic split between versions': [{ split: true }, /exactly one version/],
  'red CI': [{ ci: 'failure' }, /CI is not green/],
  'an import in progress': [{ importing: 'in_progress' }, /import is running/],
  'an import queued': [{ importing: 'queued' }, /import is running/],
  'an import waiting for approval, however old': [{ importing: 'waiting' }, /import is running/],
  'an import pending': [{ importing: 'pending' }, /import is running/],
  'no approval': [{ unapproved: true }, /has not approved/],
  'approval by someone else': [{ approver: 'other' }, /has not approved/],
  'approval of your own run': [{ initiator: 'integrarobot' }, /self-approved/],
  'self-review allowed': [{ selfReviewAllowed: true }, /self-review is off/],
  'administrator bypass': [{ bypass: true }, /can bypass/],
  'another reviewer rule': [{ reviewerRule: 'other' }, /must be the owner/],
  'another branch': [{ branch: '*' }, /only the branch main/],
})) test(`isolation and authorization: refuses ${name}`, async (t) => {
  const w = await world(t, 'test', f);
  await assert.rejects(w.run(), reason);
  assert.deepEqual([w.state.uploads, w.state.activations.length, w.receipts().length], [0, 0, 0]);
});

test('refuses a moved main, a foreign account and changed bytes', async (t) => {
  const w = await world(t);
  w.state.main = 'b'.repeat(40);
  await assert.rejects(w.run(), /main moved/);
  w.state.main = SHA;
  w.inventory.test.accountSha256 = hash('another');
  await assert.rejects(w.run(), /accountSha256/);
  w.inventory.test.accountSha256 = hash(ACCOUNT);
  w.inventory.test.bundle.sha256 = hash('another');
  await assert.rejects(w.run(), /not the reviewed one/);
  assert.equal(w.state.uploads, 0);
});

test('refuses a Worker whose tags Wrangler would rewrite, and schedules that differ', async (t) => {
  for (const [f, reason] of [[{ tags: ['cf:service=x', 'mine'] }, /would rewrite the tags/], [{ schedules: ['0 0 * * *'] }, /schedules differ/]]) {
    const w = await world(t, 'test', f);
    await assert.rejects(w.run(), reason);
    assert.equal(w.state.uploads, 0);
  }
});

test('the intent must be stored, of this run, and still describe the active version', async (t) => {
  const missing = await world(t, 'test', { notStored: true });
  await assert.rejects(missing.run(), /not stored/);
  const w = await world(t);
  const intent = await prepare(w.api, 'test', { sha: SHA, runId: RUN });
  assert.ok(!JSON.stringify(intent).includes('CANARY'));
  for (const change of [{ runId: '1' }, { env: 'production' }, { sha: 'b'.repeat(40) }, { bundle: 'x' }, { previous: FOREIGN }]) await assert.rejects(w.run({ intent: { ...intent, ...change } }));
  await assert.rejects(w.run({ intent: undefined }), /no intent/);
  assert.equal(missing.state.uploads + w.state.uploads, 0);
});

// Real Wrangler: it repeats a failed upload by itself.
for (const [mode, uploads, found] of [['lost-once', 2, [NEW, SECOND]], ['always-lost', 3, [NEW, SECOND, id(5)]], ['refused', 3, []]]) test(`upload ${mode}: marked versions are recorded and none is activated`, async (t) => {
  const w = await world(t, 'test', { upload: mode });
  await assert.rejects(w.run(), /upload not confirmed/);
  assert.deepEqual([w.state.uploads, w.state.activations.length, w.state.test], [uploads, 0, OLD]);
  const [receipt] = w.receipts();
  assert.deepEqual([receipt.status, receipt.previous, receipt.candidates], ['upload-uncertain', OLD, found]);
  if (found.length) await assert.rejects(w.run(), /already uploaded/);
});

test('settings that change on their own: stopped, recorded, never called rolled back', async (t) => {
  const afterUpload = await world(t, 'test', { tagsChangeWhen: (s) => s.uploads > 0 });
  await assert.rejects(afterUpload.run(), /settings changed/);
  assert.deepEqual([statuses(afterUpload), afterUpload.state.test], [['settings-drift'], OLD]);
  const afterActivation = await world(t, 'test', { tagsChangeWhen: (s) => s.activations.length > 0 });
  await assert.rejects(afterActivation.run(), /after the activation/);
  assert.deepEqual([statuses(afterActivation), afterActivation.state.activations], [['prepared', 'settings-drift'], [NEW]]);
  const afterRollback = await world(t, 'test', { unhealthy: true, tagsChangeWhen: (s) => s.activations.length > 1 });
  await assert.rejects(afterRollback.run(), /the settings were not/);
  assert.deepEqual(statuses(afterRollback), ['prepared', 'settings-drift']);
});

// Uploaded, never activated.
for (const [name, f, pattern] of [['a changed variable', { varDrift: true }, /profile drift/], ['a lost secret', { lostSecret: true }, /profile drift/], ['another release meanwhile', { race: true }, /active version changed/]]) {
  test(`stops before traffic on ${name}`, async (t) => {
    const w = await world(t, 'test', f);
    await assert.rejects(w.run(), pattern);
    assert.deepEqual([w.state.uploads, w.state.activations.length], [1, 0]);
  });
}

test('strict Wrangler refuses a Worker last changed outside Wrangler: no upload, no activation', async (t) => {
  const w = await world(t, 'test', { fromDash: true });
  await assert.rejects(w.run(), /upload not confirmed/);
  assert.deepEqual([w.state.uploads, w.state.activations.length], [0, 0]);
});

for (const f of [{ unhealthy: true }, { lostRows: true }, { lostTool: true }]) test(`rolls back to the recorded version on ${Object.keys(f)}`, async (t) => {
  const w = await world(t, 'test', f);
  assert.equal((await w.run()).status, 'rolled-back');
  assert.equal(w.state.test, OLD);
  assert.deepEqual(w.state.activations, [NEW, OLD]);
  assert.deepEqual(statuses(w), ['prepared', 'rolled-back']);
  assert.deepEqual(w.receipts().at(-1).notReverted, ['tags', 'schedules', 'd1']);
});

test('a third version activated during the rollback probe: drift, and nothing else is deployed', async (t) => {
  const w = await world(t, 'test', { unhealthy: true, thirdAfterRollback: true });
  await assert.rejects(w.run(), /another version is active/);
  assert.equal(w.state.test, FOREIGN);
  assert.deepEqual(w.state.activations, [NEW, OLD]);
  assert.deepEqual(statuses(w), ['prepared', 'drift']);
});

test('a third version activated during a healthy probe is not confirmed as ours', async (t) => {
  const w = await world(t, 'test', { thirdWhileHealthy: true });
  await assert.rejects(w.run(), /drift/);
  assert.deepEqual([w.state.test, w.state.activations, statuses(w)], [FOREIGN, [NEW], ['prepared', 'drift']]);
});

test('rolled back but the service does not answer as before: not called restored', async (t) => {
  const w = await world(t, 'test', { unhealthy: true, neverRestored: true });
  await assert.rejects(w.run(), /does not answer as before/);
  assert.deepEqual([w.state.test, statuses(w)], [OLD, ['prepared', 'rollback-unverified']]);
});

test('activation applied but its answer lost: the live state decides', async (t) => {
  const w = await world(t, 'test', { activation: 'lost-answer' });
  assert.equal((await w.run()).status, 'verified');
  assert.deepEqual(w.state.activations, [NEW], 'never sent twice');
});

test('activation refused: recorded as uncertain and not retried', async (t) => {
  const w = await world(t, 'test', { activation: 'refused' });
  await assert.rejects(w.run(), /not observed/);
  assert.equal(w.state.test, OLD);
  assert.equal(w.state.activations.length, 1);
  assert.deepEqual(statuses(w), ['prepared', 'uncertain']);
});

test('a rollback that fails is reported as such', async (t) => {
  const w = await world(t, 'test', { unhealthy: true, rollbackRefused: true });
  await assert.rejects(w.run(), /did not take effect/);
  assert.deepEqual(statuses(w), ['prepared', 'rollback-unverified']);
});

test('never undoes a version somebody else activated', async (t) => {
  const w = await world(t, 'test', { foreignDuringProbe: true });
  await assert.rejects(w.run(), /drift/);
  assert.equal(w.state.test, FOREIGN);
  assert.deepEqual(statuses(w), ['prepared', 'drift']);
});

test('inventory: distinct environments, exact origins, and the same resources as server/deploy/prebuilt.toml', () => {
  const toml = readFileSync(join(root, 'server/deploy/prebuilt.toml'), 'utf8');
  assert.ok(toml.includes(`compatibility_date = "${reviewed.runtime.compatibility_date}"`));
  for (const name of ['test', 'production']) {
    const section = toml.split(`[env.${name}]`)[1].split('[env.')[0];
    for (const value of [`"${reviewed[name].worker}"`, reviewed[name].db, reviewed[name].bundle.file]) assert.ok(section.includes(value));
  }
  const shared = structuredClone(reviewed);
  for (const name of Object.keys(shared.proofs)) shared.proofs[name] = PROOF;
  Object.assign(shared.test, { db: reviewed.production.db });
  assert.throws(() => authorize({ env: 'test' }, shared, {}), /share db/);
});

test('probe: needs a closed private route and the same totals over HTTP and MCP', async (t) => {
  const f = { private: 401, mcpTotal: 5 };
  const server = http.createServer((req, res) => {
    let body = ''; req.on('data', (c) => { body += c; }).on('end', () => {
      const send = (value, code = 200) => { res.statusCode = code; res.end(JSON.stringify(value)); };
      const path = req.url.split('?')[0];
      if (path === '/health') return send({ ok: true });
      if (path === '/v1/reports/services') return send({ services: [{}] });
      if (path === '/v1/billing/plan') return send({ plan: {} });
      if (path === '/v1/planner/cases') return send({}, f.private);
      if (path.startsWith('/v1/datasets/')) return send({ total: 5 });
      const { method, params } = JSON.parse(body);
      if (method === 'tools/list') return send({ result: { tools: [{ name: 'get_rows' }] } });
      return send({ result: { content: [{ text: JSON.stringify(params.name === 'get_rows' ? { total: f.mcpTotal } : { providers: [1], evidence: { capabilities: 2, projects: 3 } }) }] } });
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const seen = await probeOrigin(origin);
  assert.deepEqual(seen.counts, { humanoids: 5, deployments: 5, integrators: 5, integratorAtlas: [1, 2, 3] });
  assert.ok(sameService(seen, { ...seen, tools: ['get_rows', 'new_tool'] }));
  f.private = 200; await assert.rejects(probeOrigin(origin), /not refused/);
  f.private = 401; f.mcpTotal = 4; await assert.rejects(probeOrigin(origin), /differ/);
});

describe('Worker release', { concurrency: 4 }, () => { for (const [name, run] of cases) it(name, run); });
