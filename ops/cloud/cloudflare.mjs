// Live adapter of the Worker release: reads Cloudflare and GitHub over REST, writes only through the pinned Wrangler.
// Nothing starts it except ops/cloud/live.mjs, which is closed. Errors carry a method, a path and a status, never a
// response body, a header, a variable or a token. Wrangler's own output is discarded because it prints variables.
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function getJson(url, { headers = {}, label, ...rest }) {
  let response;
  try {
    response = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(20000), ...rest });
  } catch { throw Error(`${label}: no answer`); }
  if (!response.ok) throw Error(`${label}: status ${response.status}`);
  try { return await response.json(); } catch { throw Error(`${label}: not JSON`); }
}

/** GitHub evidence: main, its CI, running imports, and who started and approved this run. */
export function createGitHub({ base = 'https://api.github.com', token, repository, runId }) {
  const get = (path) => getJson(`${base}/repos/${repository}${path}`, {
    label: `GitHub ${path.split('?')[0]}`,
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'worker-release' },
  });
  return {
    async mainGreen(sha) {
      if ((await get('/commits/main')).sha !== sha) return false;
      const run = (await get(`/actions/workflows/ci.yml/runs?branch=main&event=push&head_sha=${sha}`)).workflow_runs[0];
      return run?.head_sha === sha && run.status === 'completed' && run.conclusion === 'success';
    },
    /** Asks for each unfinished state, so an old waiting run counts however many came after it. */
    async noImportRunning() {
      for (const status of ['requested', 'queued', 'pending', 'waiting', 'in_progress']) {
        const { total_count: total } = await get(`/actions/workflows/import-workbook.yml/runs?status=${status}&per_page=1`);
        if (!Number.isInteger(total)) throw Error('GitHub import runs: unexpected answer');
        if (total > 0) return false;
      }
      return true;
    },
    async artifactStored(name) {
      const { artifacts } = await get(`/actions/runs/${runId}/artifacts?name=${name}`);
      return artifacts?.length === 1 && artifacts[0].name === name && artifacts[0].expired === false && artifacts[0].size_in_bytes > 0;
    },
    /** Throws unless the environment has the owner as reviewer, no self-review, no bypass, and accepts only main. */
    async protectedEnvironment(name, owner) {
      const environment = await get(`/environments/${name}`);
      const rule = environment.protection_rules?.find((r) => r.type === 'required_reviewers');
      const reviewers = rule?.reviewers?.map((r) => r.reviewer?.login) ?? [];
      const policies = environment.deployment_branch_policy?.custom_branch_policies === true
        ? (await get(`/environments/${name}/deployment-branch-policies`)).branch_policies : [];
      const problems = [];
      if (reviewers.length !== 1 || reviewers[0] !== owner) problems.push('the only required reviewer must be the owner');
      if (rule?.prevent_self_review !== true) problems.push('prevent self-review is off');
      if (environment.can_admins_bypass !== false) problems.push('administrators can bypass the protection');
      if (policies.length !== 1 || policies[0].name !== 'main' || (policies[0].type ?? 'branch') !== 'branch') problems.push('only the branch main may deploy');
      if (problems.length) throw Error(`environment ${name}: ${problems.join('; ')}`);
      return { owner, preventSelfReview: true };
    },
    async review(name, owner) {
      const rules = await this.protectedEnvironment(name, owner);
      const run = await get(`/actions/runs/${runId}`);
      const approvals = await get(`/actions/runs/${runId}/approvals`);
      const mine = approvals.filter((a) => a.environments?.some((e) => e.name === name));
      const approved = mine.length > 0 && mine.every((a) => a.state === 'approved');
      return { ...rules, initiator: run.triggering_actor?.login, reviewer: approved ? mine[0].user?.login : null };
    },
  };
}

/** Answers of the public service, without credentials and without anything private in the result. */
export async function probeOrigin(origin) {
  const json = (path) => getJson(origin + path, { label: `probe ${path}` });
  const rpc = async (id, method, params) => {
    const answer = await getJson(`${origin}/mcp`, {
      label: `probe mcp ${method}`, method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    });
    if (!answer.result || answer.result.isError) throw Error(`probe mcp ${method}: error`);
    return answer.result;
  };
  if ((await json('/health')).ok !== true) throw Error('probe /health');
  if (!((await json('/v1/reports/services')).services?.length > 0)) throw Error('probe /v1/reports/services');
  if (!(await json('/v1/billing/plan')).plan) throw Error('probe /v1/billing/plan');
  const closed = await fetch(`${origin}/v1/planner/cases`, { redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (closed.status !== 401) throw Error('probe: an anonymous Planner request was not refused');
  const tools = (await rpc(1, 'tools/list')).tools.map((t) => t.name).sort();
  const counts = {};
  for (const table of ['humanoids', 'deployments', 'integrators']) {
    const total = (await json(`/v1/datasets/${table}?limit=1`)).total;
    const viaMcp = JSON.parse((await rpc(2, 'tools/call', { name: 'get_rows', arguments: { table, limit: 1 } })).content[0].text).total;
    if (!Number.isInteger(total) || total !== viaMcp) throw Error(`probe: HTTP and MCP differ on ${table}`);
    counts[table] = total;
  }
  const atlas = JSON.parse((await rpc(3, 'tools/call', { name: 'get_atlas', arguments: { name: 'integrators' } })).content[0].text);
  counts.integratorAtlas = [atlas.providers.length, atlas.evidence.capabilities, atlas.evidence.projects];
  if (counts.integratorAtlas.some((n) => !(n > 0))) throw Error('probe: empty Integrators atlas');
  return { tools, counts };
}

/**
 * options: inventory, accountId, tokens {release, testRead}, github (createGitHub), root (checkout), receiptFile.
 * apiBase, wranglerBase, configPath, bundleDir, origins and delays exist for the tests, which use a local server.
 */
export function createAdapter(options) {
  const { inventory, accountId, tokens, github, root, receiptFile, apiBase = 'https://api.cloudflare.com/client/v4', wranglerBase,
    configPath = join(root, 'server/deploy/prebuilt.toml'), bundleDir = join(root, 'server/dist'),
    probe = (env) => probeOrigin(inventory[env].origin), attempts = 10, pause = 3000, log = console.log } = options;
  if (!/^[0-9a-f]{32}$/.test(accountId ?? '')) throw Error('account id missing or malformed');

  const read = async (worker, path, token = tokens.release) => {
    const answer = await getJson(`${apiBase}/accounts/${accountId}/workers/scripts/${worker}${path}`, {
      label: `Cloudflare ${worker}${path.replace(/[0-9a-f-]{36}/, '<version>')}`, headers: { authorization: `Bearer ${token}` },
    });
    if (answer.success !== true || !answer.result) throw Error(`Cloudflare ${worker}: unexpected answer`);
    return answer.result;
  };
  const active = async (env, token) => {
    const versions = (await read(inventory[env].worker, '/deployments', token)).deployments?.[0]?.versions;
    if (versions?.length !== 1 || versions[0].percentage !== 100 || !UUID.test(versions[0].version_id)) throw Error(`${env}: not exactly one version at 100%`);
    return versions[0].version_id;
  };

  // Wrangler gets a closed environment: no inherited variable, its own empty home, and the token only in its environment.
  const wrangler = (env, args) => new Promise((resolve, reject) => {
    const home = mkdtempSync(join(tmpdir(), 'worker-release-'));
    const outputFile = join(home, 'output.ndjson');
    const child = spawn(process.execPath, [join(root, 'ops/cloud/tool/node_modules/wrangler/bin/wrangler.js'), ...args, '--config', configPath, '--env', env], {
      cwd: home, stdio: 'ignore', timeout: 180000,
      env: { PATH: process.env.PATH, HOME: home, CI: 'true', WRANGLER_SEND_METRICS: 'false', WRANGLER_OUTPUT_FILE_PATH: outputFile,
        CLOUDFLARE_API_TOKEN: tokens.release, CLOUDFLARE_ACCOUNT_ID: accountId, ...(wranglerBase ? { CLOUDFLARE_API_BASE_URL: wranglerBase } : {}) },
    });
    const finish = (error, lines) => { rmSync(home, { recursive: true, force: true }); error ? reject(error) : resolve(lines); };
    child.on('error', () => finish(Error('wrangler did not start')));
    child.on('close', (code) => {
      if (code !== 0) return finish(Error(`wrangler ${args.slice(0, 2).join(' ')}: exit ${code}`));
      try { finish(null, readFileSync(outputFile, 'utf8').trim().split('\n').map((line) => JSON.parse(line))); }
      catch { finish(Error('wrangler left no output record')); }
    });
  });

  const marked = async (env, mark) => {
    const { items } = await read(inventory[env].worker, '/versions');
    if (!Array.isArray(items)) throw Error('Cloudflare versions: unexpected answer');
    return items.filter((v) => v.annotations?.['workers/message'] === mark).map((v) => v.id).sort();
  };

  const api = {
    versionsMarked: marked,
    /** The marked versions once two readings in a row agree and hold at least one, or the last reading. */
    async settledMarked(env, mark) {
      let last = null;
      for (let i = 0; i < attempts; i += 1) {
        const seen = await marked(env, mark);
        if (seen.length && last !== null && seen.join() === last.join()) return seen;
        last = seen;
        await wait(pause);
      }
      return last;
    },
    intentStored: (env) => github.artifactStored(`intent-${env}`),
    /** Settings outside versioning: a rollback leaves them as they are. */
    async settings(env) {
      const { schedules } = await read(inventory[env].worker, '/schedules');
      const script = await read(inventory[env].worker, '/script-settings');
      if (!Array.isArray(schedules)) throw Error('Cloudflare schedules: unexpected answer');
      return { schedules: schedules.map((s) => s.cron).sort(), tags: [...(script.tags ?? [])].sort(), rest: sha256(JSON.stringify([script.logpush ?? null, script.observability ?? null, script.tail_consumers ?? null])) };
    },
    activeSingle: (env) => active(env),
    testStillActive: async (version) => {
      if (!tokens.testRead) throw Error('no read token for TEST');
      return await active('test', tokens.testRead) === version;
    },
    async settledActive(env, wanted) {
      let seen = null;
      for (let i = 0; i < attempts; i += 1) {
        try { seen = await active(env); } catch { seen = null; }
        if (seen === wanted) return seen;
        await wait(pause);
      }
      return seen;
    },
    /** Runtime, bindings, variables as hashes and secret names of one version. Values never leave this function. */
    async profile(env, version) {
      const { resources } = await read(inventory[env].worker, `/versions/${version}`);
      const { bindings, script_runtime: runtime } = resources ?? {};
      if (!Array.isArray(bindings) || !runtime) throw Error('Cloudflare version: unexpected answer');
      const by = (type) => bindings.filter((b) => b.type === type);
      const names = (list) => list.map((b) => b.name).sort();
      return {
        runtime: { compatibility_date: runtime.compatibility_date, compatibility_flags: runtime.compatibility_flags ?? [], usage_model: runtime.usage_model },
        bindings: bindings.filter((b) => !['plain_text', 'secret_text'].includes(b.type)).map((b) => `${b.type}:${b.name}:${sha256(JSON.stringify(Object.entries(b).sort()))}`).sort(),
        vars: Object.fromEntries(by('plain_text').sort((a, b) => (a.name < b.name ? -1 : 1)).map((b) => [b.name, sha256(b.text)])),
        secretNames: names(by('secret_text')),
      };
    },
    matchesReviewedRuntime: (profile) => JSON.stringify(profile.runtime) === JSON.stringify(inventory.runtime),
    async evidence(env, version) {
      const { resources } = await read(inventory[env].worker, `/versions/${version}`);
      const text = (name) => resources.bindings.find((b) => b.type === 'plain_text' && b.name === name)?.text;
      const others = resources.bindings.filter((b) => !['plain_text', 'secret_text'].includes(b.type));
      return {
        inventory,
        target: {
          env, worker: inventory[env].worker, accountSha256: sha256(accountId),
          db: others.find((b) => b.type === 'd1' && b.name === 'DB')?.id,
          bindings: others.map((b) => `${b.type}:${b.name}`).sort(),
          origin: (text('ALLOWED_ORIGINS') ?? '').split(',').map((o) => o.trim()).find((o) => o === inventory[env].origin),
          importEnvironment: text('IMPORT_ENVIRONMENT'), stripeMode: text('STRIPE_MODE'),
        },
        review: await github.review(`worker-${env}`, inventory.owner),
      };
    },
    approvedMainGreen: (sha) => github.mainGreen(sha),
    noImportRunning: () => github.noImportRunning(),
    checkBundle(env) {
      const { file, bytes, sha256: expected } = inventory[env].bundle;
      const data = readFileSync(join(bundleDir, file));
      if (data.length !== bytes || sha256(data) !== expected) throw Error('the bundle is not the reviewed one');
    },
    async uploadWithoutTraffic(env, { mark }) {
      api.checkBundle(env);
      const lines = await wrangler(env, ['versions', 'upload', '--keep-vars', '--strict', '--message', mark]);
      // Wrangler's record allows a null version, so exit 0 alone is not proof of an upload.
      const upload = lines.find((line) => line.type === 'version-upload');
      if (upload?.worker_name !== inventory[env].worker || !UUID.test(upload.version_id ?? '')) throw Error('wrangler reported no uploaded version');
      return upload.version_id;
    },
    async activate(env, version) {
      if (!UUID.test(version)) throw Error('malformed version');
      await wrangler(env, ['versions', 'deploy', `${version}@100%`, '--yes']);
    },
    /** A new version takes a moment to reach every location, so a failed probe is repeated before it counts. */
    async probe(env) {
      let last;
      for (let i = 0; i < 4; i += 1) {
        try { return await probe(env); } catch (error) { last = error; await wait(pause); }
      }
      throw last;
    },
    /** Receipts hold ids, hashes, a status and a time. The field list is closed, so nothing else can slip in. */
    record(receipt) {
      const { contract, env, sha, runId, bundle, previous, next, status, at, candidates, notReverted } = receipt;
      const line = JSON.stringify({ contract, env, sha, runId, bundle, previous, next, status, at, candidates, notReverted });
      appendFileSync(receiptFile, `${line}\n`);
      log(line); // the run log keeps it even if this machine disappears
    },
  };
  return api;
}
