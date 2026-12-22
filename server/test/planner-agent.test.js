// Deployment Planner after delivery: economic scenarios, declared pilot progress, decisions, exports, and read-only
// agent access through explicit per-case grants (HTTP and the real MCP client). Synthetic data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { setupLegacyDiagnostic as setup, signIn, sendWebhook, operatorSignIn, subscriptionEvent, T0 } from './helpers.js';
import { FIXTURES, deliveredCase, ownerWithCase, getCase, write } from './planner-fixtures.js';
import E from '../../assets/economics-core.js';

async function mcp(ctx, token) {
  const fetchImpl = async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: { ...Object.fromEntries(new Headers(init.headers).entries()), authorization: `Bearer ${token}` } });
  const client = new Client({ name: 'planner-test-agent', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: fetchImpl }));
  return client;
}
const parse = (r) => JSON.parse(r.content[0].text);
const delivered = async (ctx, email = 'planner-owner@example.com', fixture = FIXTURES.agriculture) => deliveredCase(ctx, email, fixture, { sendWebhook, T0, operatorSignIn });

test('scenarios use the reviewed economics core; unknown stays unknown; pilot progress is declared; decisions are dated', async () => {
  const ctx = await setup();
  const o = await delivered(ctx);
  const file = E.emptyFile('EUR');
  file.task.name = 'Crate handling';
  file.task.demand.value = 200000;
  file.baseline.hours_per_unit.value = 0.01;
  file.baseline.labour_rate.value = 22;
  let r = await write(ctx, o, '/items', { kind: 'scenario', data: { title: 'Cobot cell, observed rate unknown', economics: file } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const out = r.body.item.economics_results;
  assert.match(out.label, /Not measured ROI/);
  const net = out.results[0].outputs.annual_net_cash;
  assert.equal(net.status, 'not_estimable');
  assert.ok(net.missing.includes('scenario.capacity.accepted_per_hour'), 'a missing rate is listed, never taken as zero');
  r = await write(ctx, o, '/items', { kind: 'scenario', data: { title: 'Broken', economics: { ...file, currency: 'euros' } } });
  assert.equal(r.status, 422);
  // Pilot: the professional one is already there (single); progress is recorded as declared.
  const pilot = (await getCase(ctx, o)).body.items.find((i) => i.kind === 'pilot');
  assert.equal((await write(ctx, o, '/items', { kind: 'pilot', data: { scope: 'Second pilot' } })).status, 409);
  r = await write(ctx, o, `/items/${pilot.id}`, { status: 'running', data: { ...pilot.data, progress: [{ date: '2027-02-10', measure: 'Crates per hour', value: '110', note: 'Counted by the shift lead' }] } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.item.data.progress[0], { date: '2027-02-10', measure: 'Crates per hour', value: '110', note: 'Counted by the shift lead' });
  assert.equal((await write(ctx, o, `/items/${pilot.id}`, { data: { ...pilot.data, progress: [{ date: 'soon', measure: 'x' }] } })).status, 422);
  r = await write(ctx, o, '/items', { kind: 'decision', data: { title: 'Extend the pilot two weeks', decided_on: '2027-03-01', rationale: 'Dust stopped the cell twice.', decided_by: 'Managing director' } });
  assert.equal(r.status, 201);
  const v = (await getCase(ctx, o)).body;
  assert.ok(v.history.some((e) => e.kind === 'decision_added' && /Extend the pilot/.test(e.summary)));
});

test('exports: versioned JSON and formula-safe CSV for the owner only, after delivery', async () => {
  const ctx = await setup();
  const early = await ownerWithCase(ctx, 'early@example.com', FIXTURES.noRobots);
  assert.equal((await ctx.call('GET', `/v1/planner/cases/${early.caseId}/export.json`, { token: early.session })).status, 403);
  const o = await delivered(ctx);
  assert.equal((await write(ctx, o, '/items', { kind: 'action', data: { title: '=HYPERLINK("https://example.com","click")', owner_label: '+34 team', details: '@sum\tvalue' }, due_on: '2026-12-01' })).status, 201);
  const j = await ctx.call('GET', `/v1/planner/cases/${o.caseId}/export.json`, { token: o.session });
  assert.equal(j.status, 200);
  assert.equal(j.headers.get('cache-control'), 'private, no-store');
  const doc = await j.json();
  assert.equal(doc.schema_version, 'whyhumanoid.deployment-plan/1');
  assert.equal(doc.releases.length, 1);
  assert.equal(doc.releases[0].content.summary.length > 0, true);
  assert.ok(doc.items.some((i) => i.origin === 'professional') && doc.items.some((i) => i.origin === 'owner'));
  const a = await ctx.call('GET', `/v1/planner/cases/${o.caseId}/export/actions.csv`, { token: o.session });
  assert.equal(a.headers.get('content-type'), 'text/csv; charset=utf-8');
  const text = await a.text();
  assert.match(text, /^"Type","Title","Status","Due","Overdue"/);
  assert.ok(text.includes(`"'=HYPERLINK(""https://example.com"",""click"")"`));
  assert.ok(text.includes(`"'+34 team"`));
  assert.ok(text.includes(`"'@sum\tvalue"`));
  assert.ok(/"Action","'=HYPERLINK[^\n]*"To do","2026-12-01","yes"/.test(text), 'overdue is computed');
  assert.doesNotMatch(text, /(^|,)"[=+@-]/m, 'no cell starts with a formula character');
  const req = await (await ctx.call('GET', `/v1/planner/cases/${o.caseId}/export/requirements.csv`, { token: o.session })).text();
  assert.match(req, /"No fruit damage","Mandatory","Open"/);
  const other = await signIn(ctx, 'nosy@example.com');
  for (const p of ['export.json', 'export/actions.csv', 'export/requirements.csv']) assert.equal((await ctx.call('GET', `/v1/planner/cases/${o.caseId}/${p}`, { token: other.session })).status, 404);
});

test('agents read a case only through an explicit grant; catalogue keys inherit nothing; revocation is immediate', async () => {
  const ctx = await setup();
  const o = await delivered(ctx);
  // No catalogue subscription: the Planner right alone lets the owner create a key.
  const made = await ctx.call('POST', '/v1/api-keys', { token: o.session, body: { label: 'planning agent' } });
  assert.equal(made.status, 201);
  const key = (await made.json()).api_key;
  const keyId = (await (await ctx.call('GET', '/v1/api-keys', { token: o.session })).json()).keys[0].id;
  // Before the grant: no case, no planner tools, catalogue at public values only.
  assert.equal((await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: key })).status, 404);
  assert.deepEqual((await (await ctx.call('GET', '/v1/planner/cases', { token: key })).json()).cases, []);
  let client = await mcp(ctx, key);
  assert.equal((await client.listTools()).tools.some((t) => t.name.startsWith('get_deployment_plan')), false);
  await client.close();
  assert.equal((await ctx.call('GET', '/v1/datasets/container-handling', { token: key })).status, 403, 'a Planner key does not open the subscription tab');
  assert.equal((await ctx.call('GET', '/v1/datasets/deployments', { token: key })).status, 200, 'Deployments is open to every reader since 22 Dec 2026');
  // Grant read access to this case.
  let g = await ctx.call('POST', `/v1/planner/cases/${o.caseId}/grants`, { token: o.session, body: { key_id: keyId } });
  assert.equal(g.status, 201);
  const grant = (await g.json()).grants[0];
  assert.deepEqual([grant.key_id, grant.scope, grant.active], [keyId, 'planner:read', true]);
  assert.equal((await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: key })).status, 200);
  assert.deepEqual((await (await ctx.call('GET', '/v1/planner/cases', { token: key })).json()).cases.map((c) => c.id), [o.caseId]);
  // Read-only: the key cannot write, grant or download the PDF.
  assert.equal((await ctx.call('POST', `/v1/planner/cases/${o.caseId}/items`, { token: key, body: { revision: o.revision, kind: 'action', data: { title: 'Agent write' } } })).status, 403);
  assert.equal((await ctx.call('POST', `/v1/planner/cases/${o.caseId}/grants`, { token: key, body: { key_id: keyId } })).status, 403);
  client = await mcp(ctx, key);
  const tools = (await client.listTools()).tools;
  const plan = tools.find((t) => t.name === 'get_deployment_plan');
  assert.ok(plan && tools.some((t) => t.name === 'get_deployment_plan_gaps'));
  assert.equal(plan.annotations.readOnlyHint, true);
  const p = parse(await client.callTool({ name: 'get_deployment_plan', arguments: { case_id: o.caseId } }));
  assert.equal(p.case.id, o.caseId);
  assert.ok(p.items.some((i) => i.kind === 'action' && i.origin === 'professional'));
  const gaps = parse(await client.callTool({ name: 'get_deployment_plan_gaps', arguments: { case_id: o.caseId } }));
  assert.ok(gaps.gaps.some((x) => x.kind === 'requirement' && /Damage threshold not measured/.test(x.gap)));
  assert.ok(gaps.gaps.some((x) => x.kind === 'option' && x.gap === 'no quote or cost value recorded'));
  // Another account's case is not reachable even with a well-formed id.
  const stranger = await ownerWithCase(ctx, 'stranger@example.com', FIXTURES.healthcare);
  const res = await client.callTool({ name: 'get_deployment_plan', arguments: { case_id: stranger.caseId } });
  assert.equal(res.isError, true);
  await client.close();
  // A subscriber's catalogue key from another account cannot be granted here and sees no case.
  const sub = await signIn(ctx, 'subscriber@example.com');
  await sendWebhook(ctx, subscriptionEvent({ accountId: sub.accountId }));
  const subKey = (await (await ctx.call('POST', '/v1/api-keys', { token: sub.session, body: { label: 'catalogue' } })).json()).api_key;
  assert.equal((await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: subKey })).status, 404);
  const subKeyId = (await (await ctx.call('GET', '/v1/api-keys', { token: sub.session })).json()).keys[0].id;
  assert.equal((await ctx.call('POST', `/v1/planner/cases/${o.caseId}/grants`, { token: o.session, body: { key_id: subKeyId } })).status, 404);
  // Revocation takes effect at the next request, on HTTP and MCP.
  g = await ctx.call('POST', `/v1/planner/cases/${o.caseId}/grants/${grant.id}/revoke`, { token: o.session });
  assert.equal(g.status, 200);
  assert.equal((await g.json()).grants[0].active, false);
  assert.equal((await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: key })).status, 404);
  client = await mcp(ctx, key);
  assert.equal((await client.listTools()).tools.some((t) => t.name.startsWith('get_deployment_plan')), false);
  await client.close();
  const v = (await getCase(ctx, o)).body;
  assert.ok(v.history.some((e) => e.kind === 'agent_access_granted') && v.history.some((e) => e.kind === 'agent_access_revoked'));
});
