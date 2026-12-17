// Agent access, tested with the real clients over HTTP (node --no-warnings --test tools/test-agents.mjs; in CI).
// One server: the API (createApp with synthetic data and the test Stripe fixtures) plus the site's public files. The CLI
// runs as a separate process, exactly as a user runs agents/whyhumanoid.mjs; the MCP client is the official SDK.
// Each integration has one real command: subscriber, no subscription, revoked key.
import test from 'node:test';
import './test-evidence-ui.mjs';
import './test-community.mjs';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setup, signIn, sendWebhook, subscriptionEvent } from '../server/test/helpers.js';

const require = createRequire(new URL('../server/package.json', import.meta.url));
// File URLs, not bare paths: the checkout directory may contain spaces or '?' (Codex, 25 Nov 2026).
const { Client } = await import(pathToFileURL(require.resolve('@modelcontextprotocol/sdk/client/index.js')).href);
const { StreamableHTTPClientTransport } = await import(pathToFileURL(require.resolve('@modelcontextprotocol/sdk/client/streamableHttp.js')).href);
const root = new URL('../', import.meta.url);
const CLI = fileURLToPath(new URL('agents/whyhumanoid.mjs', root));

const ctx = await setup();
for (const name of ['reports', 'datasets', 'benchmarks', 'integrators', 'simulators', 'other-robots', 'commercial-offers', 'software']) ctx.publicFiles.set(`/data/${name}/atlas.json`, await readFile(new URL(`data/${name}/atlas.json`, root), 'utf8'));
ctx.publicFiles.set('/data/companies/manufacturing.json', await readFile(new URL('data/companies/manufacturing.json', root), 'utf8'));
ctx.publicFiles.set('/data/capabilities/relations.json', await readFile(new URL('data/capabilities/relations.json', root), 'utf8'));
const server = createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const url = new URL(req.url, 'http://local');
  if (url.pathname.startsWith('/data/')) {
    try { return res.writeHead(200, { 'content-type': 'application/json' }).end(await readFile(new URL(url.pathname.slice(1), root))); } catch { return res.writeHead(404).end(); }
  }
  const headers = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !['host', 'content-length', 'connection'].includes(k)));
  const r = await ctx.call(req.method, url.pathname + url.search, { headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks).toString() });
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

const cli = (args, key) => new Promise((ok) => execFile(process.execPath, [CLI, ...args, '--api', BASE, '--site', BASE], { env: { ...process.env, WHYHUMANOID_API_KEY: key ?? '' } }, (error, stdout, stderr) => ok({ code: error?.code ?? 0, out: stdout, err: stderr })));
async function mcp(key) {
  const client = new Client({ name: 'test-agent', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', BASE), { requestInit: key ? { headers: { authorization: `Bearer ${key}` } } : {} }));
  return client;
}
const json = (r) => JSON.parse(r.content[0].text);
const registryManifest = JSON.parse(readFileSync(new URL('../ops/mcp-registry/server.json', import.meta.url), 'utf8'));
const discoveryManifest = JSON.parse(readFileSync(new URL('../.well-known/mcp.json', import.meta.url), 'utf8'));

const buyer = await signIn(ctx, 'agent-owner@example.com');
await sendWebhook(ctx, subscriptionEvent({ accountId: buyer.accountId }));
const key = (await (await ctx.call('POST', '/v1/api-keys', { token: buyer.session, body: { label: 'cli' } })).json()).api_key;

test('CLI: a subscriber key reads every field of Deployments; without a key, the public fields; help and errors are plain', async () => {
  const full = await cli(['rows', 'deployments', '--limit', '2'], key);
  assert.equal(full.code, 0, full.err);
  const rows = JSON.parse(full.out).rows;
  assert.equal(rows.length, 2);
  assert.ok(Object.keys(rows[0]).includes('task_description'), 'a paid field is there for a subscriber');
  const pub = await cli(['rows', 'deployments', '--limit', '2']);
  assert.equal(pub.code, 0, pub.err);
  assert.ok(!Object.keys(JSON.parse(pub.out).rows[0]).includes('task_description'), 'no paid field without a key');
  const account = JSON.parse((await cli(['account'], key)).out);
  assert.equal(account.access.active, true);
  const help = await cli(['--help']);
  assert.match(help.out, /60 requests a minute and 5,000 a day/);
  const atlas = await cli(['atlas', 'reports']);
  assert.equal(atlas.code, 0, atlas.err);
  assert.ok(JSON.parse(atlas.out).title, 'the Reports atlas is read from the published file');
  const other = await cli(['atlas', 'other-robots']);
  assert.equal(other.code, 0, other.err);
  assert.deepEqual(JSON.parse(other.out), JSON.parse(await readFile(new URL('data/other-robots/atlas.json', root), 'utf8')));
  const offers = await cli(['atlas', 'commercial-offers']);
  assert.equal(offers.code, 0, offers.err);
  assert.equal(JSON.parse(offers.out).content_sha256, JSON.parse(await readFile(new URL('data/commercial-offers/atlas.json', root), 'utf8')).content_sha256);
  const manufacturing = await cli(['atlas', 'manufacturing']);
  assert.equal(manufacturing.code, 0, manufacturing.err);
  assert.deepEqual(JSON.parse(manufacturing.out), JSON.parse(await readFile(new URL('data/companies/manufacturing.json', root), 'utf8')));
  assert.match(help.out, /compare-offers <id,id\[,id,id\]>/);
  const found = JSON.parse((await cli(['offers', '--modality', 'raas'])).out);
  assert.ok(found.offers.length && found.offers.every((o) => o.modality === 'raas'), 'the CLI reads /v1/offers');
  const cmp = JSON.parse((await cli(['compare-offers', 'off_anybotics_anymal_x_purchase,off_anybotics_anymal_x_raas', '--period-months', '36', '--robots', '2'])).out);
  assert.equal(cmp.charge_comparability.comparable, false, 'no public tariff: no subtotal');
  assert.equal(cmp.decision_comparability.comparable, false);
  const bad = await cli(['offers', '--territory', 'Germany']);
  assert.notEqual(bad.code, 0);
  assert.match(bad.err, /invalid_parameter/);
});

test('CLI and MCP: the same reviewed software profile, with exact-id selection and explicit empty results', async () => {
  const http = await (await ctx.call('GET', '/v1/atlases/software?profile=openpi')).json();
  const result = await cli(['atlas', 'software', '--profile', 'openpi']);
  assert.equal(result.code, 0, result.err); assert.deepEqual(JSON.parse(result.out), http);
  assert.deepEqual(http.profiles.map(p => p.id), ['openpi']);
  const c = await mcp();
  try { assert.deepEqual(json(await c.callTool({ name:'get_atlas', arguments:{ name:'software', profile:'openpi' } })), http); }
  finally { await c.close(); }
  const empty = await cli(['atlas', 'software', '--profile', 'missing-fixture']);
  assert.equal(empty.code, 0, empty.err); assert.deepEqual(JSON.parse(empty.out).profiles, []);
});

test('CLI, HTTP and MCP: the same task assessment, accepted values and plain errors, without a key', async () => {
  const args = { op: 'assess_task_feasibility', task: 'rondas de inspección industrial', territory: 'ES' };
  const http = await (await ctx.call('GET', `/v1/capabilities?${new URLSearchParams(args)}`)).json();
  const result = await cli(['capabilities', args.op, '--task', args.task, '--territory', args.territory]);
  assert.equal(result.code, 0, result.err);
  assert.deepEqual(JSON.parse(result.out), http);
  assert.equal(http.feasibility, 'not_established');
  assert.equal(http.detail, 'brief');
  const fullHttp = await (await ctx.call('GET', `/v1/capabilities?${new URLSearchParams({ ...args, detail: 'full' })}`)).json();
  const fullCli = await cli(['capabilities', args.op, '--task', args.task, '--territory', args.territory, '--detail', 'full']);
  assert.equal(fullCli.code, 0, fullCli.err);
  assert.deepEqual(JSON.parse(fullCli.out), fullHttp);
  assert.ok(JSON.stringify(http).length < JSON.stringify(fullHttp).length);
  const c = await mcp();
  try {
    assert.deepEqual(json(await c.callTool({ name: 'robot_capabilities', arguments: args })), http);
    assert.deepEqual(json(await c.callTool({ name: 'robot_capabilities', arguments: { ...args, detail: 'full' } })), fullHttp);
  } finally { await c.close(); }
  const values = await cli(['capabilities']);
  assert.equal(values.code, 0, values.err);
  assert.equal(JSON.parse(values.out).operations.length, 5);
  const bad = await cli(['capabilities', 'assess_task_feasibility', '--task', 'inspection']);
  assert.notEqual(bad.code, 0);
  assert.match(bad.err, /unsupported_task/);
  assert.ok(!bad.err.includes('[object Object]'));
});

// What directories read from tools/list (25 Nov 2026): the seven tools, each with its title and the read-only
// annotations, the same for visitors and subscribers.
test('MCP tools/list: fifteen read-only tools with their titles and annotations, for visitors and subscribers', async () => {
  const expected = {
    list_categories: 'List categories',
    search_catalogue: 'Search the catalogue',
    get_rows: 'Read rows of a table',
    get_atlas: 'Read a published atlas',
    get_relations: 'Read the relations graph',
    account_status: 'Account status',
    query_evidence: 'Query public evidence with semantic controls',
    find_offers: 'Find commercial offers',
    get_offer: 'Read one commercial offer',
    compare_offers: 'Compare commercial offers',
    offer_changes: 'Commercial offer changes',
    robot_capabilities: 'Check robot tasks and agent capabilities',
    get_evaluated_configurations: 'Read evaluated configurations',
    compare_evaluated_results: 'Compare two evaluated results',
    benchmark_evidence_events: 'Benchmark evidence changes',
  };
  for (const credential of [null, key]) {
    const client = await mcp(credential);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((t) => t.name).sort(), Object.keys(expected).sort());
    for (const field of ['name', 'title', 'description', 'inputSchema', 'annotations']) {
      assert.deepEqual(tools.map((t) => t[field]), discoveryManifest._meta['com.whyhumanoid/catalogue'].tools.map((t) => t[field]), `public discovery manifest matches tools/list: ${field}`);
    }
    // mcptry and other directories score argument documentation (26 Nov 2026): every input argument is described.
    assert.equal(client.getServerVersion()?.version, registryManifest.version, 'server version matches ops/mcp-registry/server.json');
    for (const t of tools) {
      for (const [arg, spec] of Object.entries(t.inputSchema?.properties ?? {})) {
        assert.ok(typeof spec.description === 'string' && spec.description.trim().length >= 10, `${t.name}.${arg}: argument description`);
      }
      assert.equal(t.title, expected[t.name], `${t.name}: title`);
      assert.deepEqual(t.annotations, { title: expected[t.name], readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, `${t.name}: annotations`);
      assert.ok(t.description && t.inputSchema?.type === 'object', `${t.name}: description and input schema still listed`);
    }
    await client.close();
  }
});

test('MCP over HTTP with the official client: subscriber, visitor, then the same key revoked', async () => {
  const sub = await mcp(key);
  assert.equal(json(await sub.callTool({ name: 'get_rows', arguments: { table: 'deployments', limit: 1 } })).fields, 'all');
  await sub.close();
  const visitor = await mcp(null);
  assert.equal(json(await visitor.callTool({ name: 'get_rows', arguments: { table: 'deployments', limit: 1 } })).fields, 'public');
  const reports = json(await visitor.callTool({ name: 'get_atlas', arguments: { name: 'reports' } }));
  assert.ok(reports.title);
  const simulations = json(await visitor.callTool({ name: 'get_atlas', arguments: { name: 'simulators' } }));
  assert.ok(simulations.simulators.some((entry) => entry.id === 'sim_mujoco'));
  const cliSimulations = await cli(['atlas', 'simulators']);
  assert.equal(cliSimulations.code, 0);
  assert.deepEqual(JSON.parse(cliSimulations.out), simulations);
  await visitor.close();
  const id = (await (await ctx.call('GET', '/v1/api-keys', { token: buyer.session })).json()).keys[0].id;
  await ctx.call('POST', `/v1/api-keys/${id}/revoke`, { token: buyer.session });
  await assert.rejects(mcp(key));
  const revoked = await cli(['rows', 'deployments'], key);
  assert.equal(revoked.code, 1);
  assert.match(revoked.err, /refused \(unknown, revoked or expired\)/);
});

test('CLI: community gift has full data with no Stripe subscription and loses paid fields exactly at expiry', async () => {
  const email='community-cli@example.com';
  ctx.config.communityAccessEmails=[email];
  const member=await signIn(ctx,email);
  const activated=await ctx.call('POST','/v1/community/activate',{token:member.session,headers:{origin:'https://whyhumanoid.com'},body:{}});
  assert.equal(activated.status,200);
  const gift=await activated.json();
  const made=await ctx.call('POST','/v1/api-keys',{token:member.session,body:{label:'community-fixture'}});
  assert.equal(made.status,201);
  const giftKey=(await made.json()).api_key;
  const full=await cli(['rows','deployments','--limit','1'],giftKey);
  assert.equal(full.code,0,full.err);assert.ok('task_description' in JSON.parse(full.out).rows[0]);
  const account=JSON.parse((await cli(['account'],giftKey)).out);
  assert.equal(account.access.source,'community');assert.equal(account.access.auto_renews,false);
  ctx.setNow(gift.expires_at);
  const expired=JSON.parse((await cli(['account'],giftKey)).out);assert.equal(expired.access.active,false);
  const after=await cli(['rows','deployments','--limit','1'],giftKey);
  assert.notEqual(after.code,0);assert.match(after.err,/needs an active data subscription/);
});
