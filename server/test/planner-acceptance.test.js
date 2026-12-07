// Planner acceptance-trial drafts (WH-EVAL3, 7 Dec 2026): one per case and task, evidence resolved and frozen by the
// server, status unchanged/changed/withdrawn/unavailable, owner-only thresholds, revision guard, read-only keys never
// write, HTTP and MCP parity, private export. Planner data is synthetic; evidence is the committed public snapshot,
// changed only in memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { setup, signIn, sendWebhook, subscriptionEvent } from './helpers.js';
import { FIXTURES, ownerWithCase } from './planner-fixtures.js';
import { CONFIGURATIONS_PATH } from '../src/benchmarks/public.js';
import { ACCEPTANCE_SCHEMA, runAcceptanceSchema } from '../src/planner/acceptance/schema.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const configurations = () => read('data/benchmarks/configurations.json');
const SET_A = 'res-set-bottle-astra-20261125-success';
const RC_C = 'res-robodojo-rc-tier1-astra-codex-20261122-mean';
const PRIVATE = 'PRIVATE_THRESHOLD_NOTE_7f3a';
const base = (id) => `/v1/planner/cases/${id}/acceptance-trials`;
const json = async (r) => ({ status: r.status, body: await r.json() });
const parse = (r) => JSON.parse(r.content[0].text);

async function world(options = {}) {
  const ctx = await setup({ plannerIntakeEnabled: true, ...options });
  ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(configurations()));
  const o = await ownerWithCase(ctx, 'trials@example.com', FIXTURES.healthcare);
  await sendWebhook(ctx, subscriptionEvent({ accountId: o.accountId }));
  return { ctx, o };
}
const revisionOf = async (ctx, o, id = o.caseId) => (await json(await ctx.call('GET', `/v1/planner/cases/${id}`, { token: o.session }))).body.case.revision;
async function agent(ctx, o, scopes) {
  const k = await (await ctx.call('POST', '/v1/api-keys', { token: o.session, body: { label: `agent ${JSON.stringify(scopes)}` } })).json();
  const keys = (await (await ctx.call('GET', '/v1/api-keys', { token: o.session })).json()).keys;
  const keyId = keys.find((x) => x.label === `agent ${JSON.stringify(scopes)}`).id;
  const g = await ctx.call('POST', `/v1/planner/cases/${o.caseId}/grants`, { token: o.session, body: { key_id: keyId, ...scopes } });
  assert.equal(g.status, 201, await g.clone().text());
  const client = new Client({ name: 'acceptance-agent', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: { ...Object.fromEntries(new Headers(init.headers).entries()), authorization: `Bearer ${k.api_key}` } }) }));
  return { key: k.api_key, client };
}

test('schema-0018 is additive and idempotent, dry run first', async () => {
  const ctx = await setup();
  const dry = await runAcceptanceSchema(ctx.db, { dryRun: true, now: ctx.now() });
  assert.deepEqual(dry.objects.map((x) => x.status), ['existed', 'existed'], 'the test database applied migration 0018');
  assert.equal(ACCEPTANCE_SCHEMA.every((x) => /^CREATE (TABLE|UNIQUE INDEX) IF NOT EXISTS/.test(x.sql)), true);
  const sql = readFileSync(new URL('../migrations/0018_planner_acceptance_trials.sql', import.meta.url), 'utf8');
  assert.doesNotMatch(sql, /\b(DROP|ALTER|DELETE|UPDATE)\b/);
  const bad = await ctx.call('POST', '/v1/admin/schema/planner-acceptance-trials', { body: { operation: 'schema-0018', sql: 'x' } });
  assert.notEqual(bad.status, 200);
});

test('owner: one draft per case and task, evidence resolved and frozen by the server, thresholds only from the owner', async () => {
  const { ctx, o } = await world();
  const task = o.tasks[0].id;
  // Injected evidence fields are refused; nothing is saved.
  const injected = await json(await ctx.call('POST', base(o.caseId), { token: o.session, body: { revision: o.revision, task_item_id: task, result_id: SET_A, evidence: { value: 100 } } }));
  assert.equal(injected.status, 400);
  const unknown = await json(await ctx.call('POST', base(o.caseId), { token: o.session, body: { revision: o.revision, task_item_id: task, result_id: 'res-not-published' } }));
  assert.equal(unknown.status, 404);
  assert.equal(unknown.body.error, 'result_not_found');
  const made = await json(await ctx.call('POST', base(o.caseId), { token: o.session, body: { revision: o.revision, task_item_id: task, result_id: SET_A } }));
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const t = made.body.trial;
  assert.equal(t.status, 'draft');
  assert.equal(t.acceptance.established, false);
  assert.match(t.acceptance.note, /does not accept or validate/);
  assert.equal(t.evidence.status, 'unchanged');
  assert.equal(t.evidence.reference.result_id, SET_A);
  assert.equal(t.evidence.reference.benchmark_id, 'bm-six-easy-tasks');
  assert.deepEqual(t.data, {}, 'no field is filled from the source');
  assert.ok(!('threshold' in t.data));
  assert.ok(t.suggestions.every((s) => s.provenance.result_id === SET_A && s.note), 'every suggested default carries its provenance');
  assert.ok(!t.suggestions.some((s) => s.field === 'threshold'), 'a source result is never a threshold');
  // One per case and task.
  const dup = await json(await ctx.call('POST', base(o.caseId), { token: o.session, body: { revision: made.body.revision, task_item_id: task, result_id: RC_C } }));
  assert.equal(dup.status, 409);
  assert.equal(dup.body.error, 'acceptance_trial_exists');
  // Owner fields: thresholds and notes, validated.
  const badField = await json(await ctx.call('POST', `${base(o.caseId)}/${t.id}`, { token: o.session, body: { revision: made.body.revision, data: { threshold: { comparator: 'better', value: 1 } } } }));
  assert.equal(badField.status, 422);
  const noEvidenceEdit = await json(await ctx.call('POST', `${base(o.caseId)}/${t.id}`, { token: o.session, body: { revision: made.body.revision, evidence: {} } }));
  assert.equal(noEvidenceEdit.status, 400);
  const edited = await json(await ctx.call('POST', `${base(o.caseId)}/${t.id}`, { token: o.session, body: { revision: made.body.revision, data: { threshold: { comparator: 'at_least', value: 95, unit: '%' }, trials_planned: 40, notes: PRIVATE } } }));
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  assert.deepEqual(edited.body.trial.data.threshold, { comparator: 'at_least', value: 95, unit: '%' });
  // Stale revision is a conflict.
  const stale = await json(await ctx.call('POST', `${base(o.caseId)}/${t.id}`, { token: o.session, body: { revision: made.body.revision, data: { notes: 'x' } } }));
  assert.equal(stale.status, 409);
  // A task of another case is not found; an unknown result is not found; nothing is saved.
  const other = await ownerWithCase(ctx, 'trials@example.com', FIXTURES.noRobots);
  const cross = await json(await ctx.call('POST', base(o.caseId), { token: o.session, body: { revision: edited.body.revision, task_item_id: other.tasks[0].id, result_id: SET_A } }));
  assert.equal(cross.status, 404);
  assert.equal(cross.body.error, 'task_not_found');
  // Private content stays out of the case's event summaries.
  const history = (await json(await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: o.session }))).body.history;
  assert.ok(history.some((h) => h.kind === 'acceptance_trial_created'));
  assert.ok(!JSON.stringify(history).includes(PRIVATE) && !JSON.stringify(history).includes('95'), 'no threshold or note in events');
  // Another account cannot read it.
  const stranger = await signIn(ctx, 'stranger@example.com');
  assert.equal((await ctx.call('GET', base(o.caseId), { token: stranger.session })).status, 404);
  // Private export.
  const exp = await ctx.call('GET', `${base(o.caseId)}.json`, { token: o.session });
  assert.equal(exp.status, 200);
  assert.match(exp.headers.get('cache-control'), /no-store/);
  const ex = await exp.json();
  assert.equal(ex.schema_version, 'whyhumanoid.acceptance-trial-draft/1');
  assert.equal(ex.trials[0].data.notes, PRIVATE);
  // The full case export carries the drafts with their frozen reference.
  const full = await json(await ctx.call('GET', `/v1/planner/cases/${o.caseId}/export.json`, { token: o.session }));
  assert.equal(full.status, 200);
  assert.equal(full.body.acceptance_trials.available, true);
  assert.equal(full.body.acceptance_trials.drafts[0].result_id, SET_A);
  assert.equal(full.body.acceptance_trials.drafts[0].evidence_reference.result_id, SET_A);
  assert.equal(full.body.acceptance_trials.drafts[0].data.notes, PRIVATE);
  // Delete, then the task can start again.
  const rev = await revisionOf(ctx, o);
  assert.equal((await ctx.call('POST', `${base(o.caseId)}/${t.id}/delete`, { token: o.session, body: { revision: rev } })).status, 200);
  const again = await json(await ctx.call('POST', base(o.caseId), { token: o.session, body: { revision: rev + 1, task_item_id: task, result_id: RC_C } }));
  assert.equal(again.status, 201);
  assert.equal(again.body.trial.evidence.reference.measure_kind, 'mean_score');
});

test('evidence status: changed, withdrawn and unavailable (a loader failure is never unchanged)', async () => {
  const { ctx, o } = await world();
  const made = await json(await ctx.call('POST', base(o.caseId), { token: o.session, body: { revision: o.revision, task_item_id: o.tasks[0].id, result_id: SET_A } }));
  const status = async () => (await json(await ctx.call('GET', base(o.caseId), { token: o.session }))).body.trials[0].evidence;
  const changed = configurations();
  changed.results.find((r) => r.id === SET_A).limitations += ' Synthetic correction.';
  ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(changed));
  const c = await status();
  assert.equal(c.status, 'changed');
  assert.deepEqual(c.differences, ['limitations']);
  assert.equal(c.reference.limitations, made.body.trial.evidence.reference.limitations, 'the frozen reference does not move');
  const withdrawn = configurations();
  withdrawn.results = withdrawn.results.filter((r) => r.id !== SET_A);
  const cfg = withdrawn.configurations.find((x) => x.result_ids.includes(SET_A));
  cfg.result_ids = cfg.result_ids.filter((x) => x !== SET_A);
  withdrawn.counts.results -= 1; withdrawn.counts.results_with_configuration -= 1;
  ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(withdrawn));
  assert.equal((await status()).status, 'withdrawn');
  ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify({ ...configurations(), private_notes: 'x' }));
  assert.equal((await status()).status, 'unavailable');
  ctx.publicFiles.delete(CONFIGURATIONS_PATH);
  assert.equal((await status()).status, 'unavailable');
  // With no readable evidence, a new draft cannot be resolved and nothing is saved.
  const second = await json(await ctx.call('POST', `/v1/planner/cases/${o.caseId}/items`, { token: o.session, body: { revision: await revisionOf(ctx, o), kind: 'task', data: { title: 'Second synthetic task' } } }));
  assert.equal(second.status, 201);
  const rev = await revisionOf(ctx, o);
  const none = await json(await ctx.call('POST', base(o.caseId), { token: o.session, body: { revision: rev, task_item_id: second.body.item.id, result_id: SET_A } }));
  assert.equal(none.status, 503);
  assert.equal(await revisionOf(ctx, o), rev);
});

test('agents: planner:read reads but never writes; the write scope writes through HTTP and MCP with the same answers', async () => {
  const { ctx, o } = await world();
  const reader = await agent(ctx, o, {});
  const writer = await agent(ctx, o, { write: true });
  const readTools = (await reader.client.listTools()).tools.map((t) => t.name);
  assert.ok(readTools.includes('get_acceptance_trial_drafts'));
  assert.ok(!readTools.includes('create_acceptance_trial_draft'), 'read-only keys do not see write tools');
  const rev = await revisionOf(ctx, o);
  const refused = await json(await ctx.call('POST', base(o.caseId), { token: reader.key, body: { revision: rev, task_item_id: o.tasks[0].id, result_id: SET_A } }));
  assert.equal(refused.status, 403);
  assert.equal(await revisionOf(ctx, o), rev);
  const created = parse(await writer.client.callTool({ name: 'create_acceptance_trial_draft', arguments: { case_id: o.caseId, revision: rev, task_item_id: o.tasks[0].id, result_id: SET_A, data_json: JSON.stringify({ objective: 'Synthetic objective' }) } }));
  assert.equal(created.saved, true, JSON.stringify(created));
  assert.equal(created.trial.created_by, 'agent');
  const injected = await writer.client.callTool({ name: 'update_acceptance_trial_draft', arguments: { case_id: o.caseId, trial_id: created.trial.id, revision: created.revision, data_json: JSON.stringify({ evidence: { value: 1 } }) } });
  assert.equal(injected.isError, true);
  const viaMcp = parse(await reader.client.callTool({ name: 'get_acceptance_trial_drafts', arguments: { case_id: o.caseId } }));
  const viaHttp = (await json(await ctx.call('GET', base(o.caseId), { token: reader.key }))).body;
  assert.deepEqual(viaMcp, viaHttp);
  assert.equal(viaMcp.trials[0].data.objective, 'Synthetic objective');
  const history = (await json(await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: o.session }))).body.history;
  assert.ok(history.some((h) => /agent draft/.test(h.summary)));
});

test('without the Planner right, drafts are refused (no new paid tier, no charge)', async () => {
  const ctx = await setup({ plannerIntakeEnabled: true });
  ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(configurations()));
  const o = await ownerWithCase(ctx, 'free-trials@example.com', FIXTURES.healthcare);
  const r = await json(await ctx.call('POST', base(o.caseId), { token: o.session, body: { revision: o.revision, task_item_id: o.tasks[0].id, result_id: SET_A } }));
  assert.equal(r.status, 403);
  assert.equal(r.body.error, 'planner_entitlement_required');
});
