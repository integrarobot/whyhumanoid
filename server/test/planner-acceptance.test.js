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
// Event summaries must not carry the owner's private note or threshold. Random server ids (item_id, base64url) can
// contain any digit pair, so the numeric check reads every field except a well-formed id; ids are checked for shape.
const EVENT_KEYS = ['revision', 'at', 'actor', 'kind', 'summary', 'item_id'];
function eventLeaks(history) {
  const leaks = [];
  for (const [i, h] of history.entries()) {
    for (const k of Object.keys(h)) if (!EVENT_KEYS.includes(k)) leaks.push(`${i}: unexpected key ${k}`);
    if (h.item_id !== null && !/^itm_[A-Za-z0-9_-]{6,64}$/.test(h.item_id ?? '')) leaks.push(`${i}: item_id is not an id`);
    if (JSON.stringify(h).includes(PRIVATE)) leaks.push(`${i}: private note`); // the whole event, item_id included
    const { item_id, ...rest } = h; // only a validated id is left out of the numeric and threshold checks
    const other = JSON.stringify(rest).split(PRIVATE).join(''); // the note marker itself contains the word THRESHOLD
    if (/(^|[^0-9])95([^0-9]|$)/.test(other) || /at_least|threshold|comparator/i.test(other)) leaks.push(`${i}: threshold`);
  }
  return leaks;
}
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
  const grantId = (await g.json()).grants.find((x) => x.label === `agent ${JSON.stringify(scopes)}` && !x.revoked_at)?.id;
  const client = new Client({ name: 'acceptance-agent', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: { ...Object.fromEntries(new Headers(init.headers).entries()), authorization: `Bearer ${k.api_key}` } }) }));
  return { key: k.api_key, client, grantId };
}

test('event leak check: ids may contain 95; a leaked note, threshold value or threshold field is caught', () => {
  const ok = { revision: 1, at: 1800000000, actor: 'owner', kind: 'acceptance_trial_created', summary: 'Acceptance-trial draft started from a published benchmark result. Not an acceptance.', item_id: 'itm_95AAAM1qbIK2MwBD' };
  assert.deepEqual(eventLeaks([ok, { ...ok, item_id: null }]), []);
  assert.deepEqual(eventLeaks([{ ...ok, summary: `Note: ${PRIVATE}` }]), ['0: private note']);
  assert.deepEqual(eventLeaks([{ ...ok, summary: 'Threshold at least 95 %' }]), ['0: threshold']);
  assert.deepEqual(eventLeaks([{ ...ok, summary: 'value 95' }]), ['0: threshold']);
  assert.deepEqual(eventLeaks([{ ...ok, kind: 'comparator at_least' }]), ['0: threshold']);
  assert.deepEqual(eventLeaks([{ ...ok, threshold: { comparator: 'at_least', value: 95, unit: '%' } }]), ['0: unexpected key threshold', '0: threshold']);
  assert.deepEqual(eventLeaks([{ ...ok, notes: PRIVATE }]), ['0: unexpected key notes', '0: private note']);
  assert.deepEqual(eventLeaks([{ ...ok, item_id: `itm_x ${PRIVATE}` }]), ['0: item_id is not an id', '0: private note']);
  assert.deepEqual(eventLeaks([{ ...ok, item_id: 95 }]), ['0: item_id is not an id']);
  assert.deepEqual(eventLeaks([{ ...ok, item_id: `itm_${PRIVATE}` }]), ['0: private note']); // a well-formed id carrying the note
});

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
  assert.deepEqual(eventLeaks(history), [], 'no threshold or note in events');
  // Another account cannot read it.
  const stranger = await signIn(ctx, 'stranger@example.com');
  assert.equal((await ctx.call('GET', base(o.caseId), { token: stranger.session })).status, 404);
  // Private export.
  const exp = await ctx.call('GET', `${base(o.caseId)}.json`, { token: o.session });
  assert.equal(exp.status, 200);
  assert.match(exp.headers.get('cache-control'), /no-store/);
  const ex = await exp.json();
  assert.equal(ex.schema_version, 'whyhumanoid.acceptance-trial-draft/2');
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
  assert.deepEqual(c.differences, ['result.limitations']);
  // Configuration and protocol context count too (Codex 7 Dec): limitations and sources of the configuration, the
  // protocol's limitations; an unrelated addition elsewhere does not.
  const cfgId = configurations().results.find((r) => r.id === SET_A).configuration_id;
  const protocolId = configurations().results.find((r) => r.id === SET_A).protocol_id;
  for (const [mutate, expected] of [
    [(x) => { x.configurations.find((k) => k.id === cfgId).limitations += ' Synthetic.'; }, ['configuration.limitations']],
    [(x) => { x.configurations.find((k) => k.id === cfgId).source_url = 'https://example.org/synthetic'; }, ['configuration.source_url']],
    [(x) => { x.protocols.find((k) => k.id === protocolId).limitations += ' Synthetic.'; }, ['protocol.limitations']],
    [(x) => { const f = x.configurations.find((k) => k.id === cfgId).factors; const k0 = Object.keys(f).find((k) => f[k].basis === 'not_established'); f[k0].missing_reason += ' Synthetic.'; }, ['configuration.factors']],
  ]) {
    const v = configurations(); mutate(v);
    ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(v));
    const st = await status();
    assert.equal(st.status, 'changed', JSON.stringify(expected));
    assert.deepEqual(st.differences, expected);
  }
  {
    // Another configuration's change leaves this reference unchanged.
    const v = configurations();
    const other = v.configurations.find((k) => k.id !== cfgId && k.protocol_id !== protocolId) ?? v.configurations.find((k) => k.id !== cfgId);
    other.limitations += ' Synthetic.';
    ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(v));
    assert.equal((await status()).status, 'unchanged');
  }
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

test('structured plan fields: every field of the brief is saved, validated and exported; unknown stays absent', async () => {
  const { FIELD_GUIDE } = await import('../src/planner/acceptance/service.js');
  for (const id of ['required_output', 'objects_variations', 'action_sequence', 'target_time', 'human_preparation', 'allowed_interventions', 'recovery', 'damage_rejection_criteria', 'unanswered_questions']) {
    assert.ok(FIELD_GUIDE.some((f) => f.id === id && f.prompt && f.label), id);
  }
  const { ctx, o } = await world();
  const made = await json(await ctx.call('POST', base(o.caseId), { token: o.session, body: { revision: o.revision, task_item_id: o.tasks[0].id, result_id: SET_A } }));
  const t = made.body.trial;
  assert.equal(t.open_fields.length, 14, 'every plan field starts open');
  assert.ok(!('target_time' in t.data), 'no target time until the owner enters one');
  const list = (await json(await ctx.call('GET', base(o.caseId), { token: o.session }))).body;
  assert.deepEqual(list.fields.map((f) => f.id), FIELD_GUIDE.map((f) => f.id), 'the field guide is served with the drafts');
  const bad = async (data) => json(await ctx.call('POST', `${base(o.caseId)}/${t.id}`, { token: o.session, body: { revision: made.body.revision, data } }));
  for (const data of [{ target_time: { value: 0, unit: 'minutes' } }, { target_time: { value: 3, unit: 'days' } }, { target_time: 5 }, { recovery: '   ' }, { action_sequence: 'x'.repeat(4001) }, { unanswered_questions: 7 }, { trials_planned: 0 }]) {
    const r = await bad(data);
    assert.equal(r.status, 422, JSON.stringify(data));
  }
  const full = {
    required_output: 'Bottle upright and capped on the tray.', objects_variations: 'Three bottle sizes; half-full and full.', action_sequence: '1 pick, 2 place, 3 cap, 4 release.',
    target_time: { value: 45, unit: 'seconds' }, measure: 'Accepted bottles per trial', threshold: { comparator: 'at_least', value: 19, unit: 'of 20' }, trials_planned: 20,
    human_preparation: 'Tray reset by an operator between trials.', allowed_interventions: 'None counted as success; any touch fails the trial.', recovery: 'One regrasp allowed.',
    damage_rejection_criteria: 'Spill, crushed bottle or tray contact rejects the trial.', stop_criteria: 'Three consecutive failures.', unanswered_questions: PRIVATE,
    assessor_kind: 'human', attempt_policy: 'first_attempt_only',
  };
  const saved = await bad(full);
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.deepEqual(saved.body.trial.open_fields, []);
  assert.deepEqual(saved.body.trial.data.target_time, { value: 45, unit: 'seconds' });
  const cleared = await json(await ctx.call('POST', `${base(o.caseId)}/${t.id}`, { token: o.session, body: { revision: saved.body.revision, data: { target_time: null } } }));
  assert.ok(!('target_time' in cleared.body.trial.data) && cleared.body.trial.open_fields.includes('target_time'), 'cleared means absent, never zero');
  const history = JSON.stringify((await json(await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: o.session }))).body.history);
  assert.ok(!history.includes(PRIVATE) && !history.includes('Bottle upright'), 'no plan content in events');
  const ex = await (await ctx.call('GET', `${base(o.caseId)}.json`, { token: o.session })).json();
  const d = ex.trials[0];
  assert.equal(d.data.required_output, full.required_output);
  assert.equal(d.data.unanswered_questions, PRIVATE);
  assert.equal(d.task.status, 'unchanged');
  assert.equal(d.evidence.status, 'unchanged');
  assert.ok(ex.fields.length === FIELD_GUIDE.length);
  assert.equal(d.acceptance.established, false);
});

test('task context: frozen with the draft; a changed task is flagged, never rebound silently; a removed task makes the draft read-only', async () => {
  const { ctx, o } = await world();
  const task = o.tasks[0];
  const originalTitle = task.data?.title ?? (await json(await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: o.session }))).body.items.find((i) => i.id === task.id).data.title;
  const made = await json(await ctx.call('POST', base(o.caseId), { token: o.session, body: { revision: o.revision, task_item_id: task.id, result_id: SET_A } }));
  assert.equal(made.body.trial.task.status, 'unchanged');
  assert.equal(made.body.trial.task.frozen.title, originalTitle);
  // A material task edit.
  const edit = await json(await ctx.call('POST', `/v1/planner/cases/${o.caseId}/items/${task.id}`, { token: o.session, body: { revision: made.body.revision, data: { title: 'Renamed synthetic task', accepted_result: 'A different acceptance rule' } } }));
  assert.equal(edit.status, 200, JSON.stringify(edit.body));
  let d = (await json(await ctx.call('GET', base(o.caseId), { token: o.session }))).body.trials[0];
  assert.equal(d.task.status, 'changed');
  assert.ok(d.task.differences.includes('title') && d.task.differences.includes('accepted_result'), JSON.stringify(d.task.differences));
  assert.equal(d.task_title, originalTitle, 'the draft keeps the task it was planned against');
  assert.equal(d.task.current_title, 'Renamed synthetic task');
  assert.equal(d.task.frozen.title, originalTitle);
  assert.equal(d.editable, true);
  // Editing does not rebind; an explicit acknowledgement does, and is recorded.
  let rev = await revisionOf(ctx, o);
  const edited = await json(await ctx.call('POST', `${base(o.caseId)}/${d.id}`, { token: o.session, body: { revision: rev, data: { recovery: 'One regrasp.' } } }));
  assert.equal(edited.body.trial.task.status, 'changed');
  assert.equal((await json(await ctx.call('POST', `${base(o.caseId)}/${d.id}`, { token: o.session, body: { revision: edited.body.revision, acknowledge_task_change: 'yes' } }))).status, 400);
  const ack = await json(await ctx.call('POST', `${base(o.caseId)}/${d.id}`, { token: o.session, body: { revision: edited.body.revision, acknowledge_task_change: true } }));
  assert.equal(ack.status, 200, JSON.stringify(ack.body));
  assert.equal(ack.body.trial.task.status, 'unchanged');
  assert.equal(ack.body.trial.task_title, 'Renamed synthetic task');
  assert.equal(ack.body.trial.data.recovery, 'One regrasp.', 'acknowledging keeps the owner fields');
  const history = (await json(await ctx.call('GET', `/v1/planner/cases/${o.caseId}`, { token: o.session }))).body.history;
  assert.ok(history.some((h) => h.kind === 'acceptance_trial_task_acknowledged') && !JSON.stringify(history).includes('Renamed synthetic task'.toLowerCase().replace('renamed', 'xx')));
  // Remove the task: read, export and removal stay; edits are refused and change nothing.
  rev = await revisionOf(ctx, o);
  assert.equal((await ctx.call('POST', `/v1/planner/cases/${o.caseId}/items/${task.id}/delete`, { token: o.session, body: { revision: rev } })).status, 200);
  d = (await json(await ctx.call('GET', base(o.caseId), { token: o.session }))).body.trials[0];
  assert.equal(d.task.status, 'removed');
  assert.equal(d.task_removed, true);
  assert.equal(d.editable, false);
  assert.equal(d.data.recovery, 'One regrasp.', 'existing values stay readable');
  assert.equal(d.acceptance.established, false);
  rev = await revisionOf(ctx, o);
  for (const body of [{ revision: rev, data: { notes: 'late' } }, { revision: rev, acknowledge_task_change: true }]) {
    const r = await json(await ctx.call('POST', `${base(o.caseId)}/${d.id}`, { token: o.session, body }));
    assert.equal(r.status, 409, JSON.stringify(body));
    assert.equal(r.body.error, 'task_removed');
  }
  assert.equal(await revisionOf(ctx, o), rev, 'a refused edit changes nothing');
  const ex = await (await ctx.call('GET', `${base(o.caseId)}.json`, { token: o.session })).json();
  assert.equal(ex.trials[0].task.status, 'removed');
  assert.equal(ex.trials[0].task.frozen.title, 'Renamed synthetic task');
  const caseExport = await (await ctx.call('GET', `/v1/planner/cases/${o.caseId}/export.json`, { token: o.session })).json();
  assert.equal(caseExport.acceptance_trials.drafts[0].task_context.title, 'Renamed synthetic task');
  assert.equal((await ctx.call('POST', `${base(o.caseId)}/${d.id}/delete`, { token: o.session, body: { revision: rev } })).status, 200);
});

test('agents through actual routes and MCP: stale revision, removed task, read-only and revoked keys', async () => {
  const { ctx, o } = await world();
  const reader = await agent(ctx, o, {});
  const writer = await agent(ctx, o, { write: true });
  const rev = await revisionOf(ctx, o);
  const created = parse(await writer.client.callTool({ name: 'create_acceptance_trial_draft', arguments: { case_id: o.caseId, revision: rev, task_item_id: o.tasks[0].id, result_id: SET_A } }));
  assert.equal(created.saved, true, JSON.stringify(created));
  // Stale revision through MCP and HTTP.
  const staleMcp = await writer.client.callTool({ name: 'update_acceptance_trial_draft', arguments: { case_id: o.caseId, trial_id: created.trial.id, revision: rev, data_json: JSON.stringify({ recovery: 'x' }) } });
  assert.equal(staleMcp.isError, true);
  assert.equal(parse(staleMcp).error, 'revision_conflict');
  const staleHttp = await json(await ctx.call('POST', `${base(o.caseId)}/${created.trial.id}`, { token: writer.key, body: { revision: rev, data: { recovery: 'x' } } }));
  assert.equal(staleHttp.status, 409);
  // Structured fields through MCP.
  const upd = parse(await writer.client.callTool({ name: 'update_acceptance_trial_draft', arguments: { case_id: o.caseId, trial_id: created.trial.id, revision: created.revision, data_json: JSON.stringify({ action_sequence: 'Pick, place, release.', target_time: { value: 2, unit: 'minutes' } }) } }));
  assert.equal(upd.saved, true, JSON.stringify(upd));
  assert.deepEqual(upd.trial.data.target_time, { value: 2, unit: 'minutes' });
  // Read-only key: no write over HTTP or MCP, delete included.
  for (const [method, path, body] of [['POST', `${base(o.caseId)}/${created.trial.id}`, { revision: upd.revision, data: { notes: 'x' } }], ['POST', `${base(o.caseId)}/${created.trial.id}/delete`, { revision: upd.revision }]]) {
    assert.equal((await ctx.call(method, path, { token: reader.key, body })).status, 403);
  }
  assert.equal(await revisionOf(ctx, o), upd.revision);
  // Removed task: the writer's MCP edit is refused; reading still works for the reader.
  assert.equal((await ctx.call('POST', `/v1/planner/cases/${o.caseId}/items/${o.tasks[0].id}/delete`, { token: o.session, body: { revision: upd.revision } })).status, 200);
  const late = await writer.client.callTool({ name: 'update_acceptance_trial_draft', arguments: { case_id: o.caseId, trial_id: created.trial.id, revision: await revisionOf(ctx, o), data_json: JSON.stringify({ notes: 'late' }) } });
  assert.equal(late.isError, true);
  assert.equal(parse(late).error, 'task_removed');
  const read = parse(await reader.client.callTool({ name: 'get_acceptance_trial_drafts', arguments: { case_id: o.caseId } }));
  assert.equal(read.trials[0].task.status, 'removed');
  assert.equal(read.trials[0].data.action_sequence, 'Pick, place, release.');
  // Revoked grants: no read, no write.
  for (const g of [reader, writer]) {
    assert.ok(g.grantId, 'grant id');
    const r = await ctx.call('POST', `/v1/planner/cases/${o.caseId}/grants/${g.grantId}/revoke`, { token: o.session, body: {} });
    assert.equal(r.status, 200, await r.text());
  }
  assert.notEqual((await ctx.call('GET', base(o.caseId), { token: reader.key })).status, 200);
  const revokedRead = await reader.client.callTool({ name: 'get_acceptance_trial_drafts', arguments: { case_id: o.caseId } }).catch((e) => ({ isError: true, thrown: String(e) }));
  assert.equal(revokedRead.isError, true, JSON.stringify(revokedRead).slice(0, 300));
  const revokedDelete = await ctx.call('POST', `${base(o.caseId)}/${created.trial.id}/delete`, { token: writer.key, body: { revision: await revisionOf(ctx, o) } });
  assert.notEqual(revokedDelete.status, 200);
  assert.equal((await json(await ctx.call('GET', base(o.caseId), { token: o.session }))).body.trials.length, 1, 'nothing removed by a revoked key');
});

test('criterion versions (WH-AGENTIC3): every semantic change, clearing included, makes a new version with history; notes do not', async () => {
  const { ctx, o } = await world();
  const made = await json(await ctx.call('POST', base(o.caseId), { token: o.session, body: { revision: o.revision, task_item_id: o.tasks[0].id, result_id: SET_A } }));
  const id = made.body.trial.id;
  assert.equal(made.body.trial.criterion.version, 0);
  assert.ok(!('_criterion' in made.body.trial.data), 'the version record is never part of the owner data');
  let rev = made.body.revision;
  const put = async (data, token = o.session) => { const r = await json(await ctx.call('POST', `${base(o.caseId)}/${id}`, { token, body: { revision: rev, data } })); if (r.status === 200) rev = r.body.revision; return r; };
  const steps = [
    [{ threshold: { comparator: 'at_least', value: 90, unit: '%' } }, 1, ['threshold']],
    [{ notes: 'not part of the criterion' }, 1, null],
    [{ attempt_policy: 'first_attempt_only', assessor_kind: 'human' }, 2, ['assessor_kind', 'attempt_policy']],
    [{ conditions: 'Night shift lighting' }, 3, ['conditions']],
    [{ required_output: 'Tote placed in bay' }, 4, ['required_output']],
    [{ threshold: null }, 5, ['threshold']],
    [{ attempt_policy: 'retries_allowed', max_retries: 2, retry_scope: 'per_trial' }, 6, ['attempt_policy', 'max_retries', 'retry_scope']],
  ];
  for (const [data, version, changed] of steps) {
    const r = await put(data);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.trial.criterion.version, version, JSON.stringify(data));
    if (changed) assert.deepEqual(r.body.trial.criterion.changed, changed);
  }
  const t = (await json(await ctx.call('GET', base(o.caseId), { token: o.session }))).body.trials[0];
  assert.equal(t.criterion.history.length, 5);
  assert.deepEqual(t.criterion.history.map((h) => h.version), [1, 2, 3, 4, 5]);
  assert.deepEqual(t.criterion.history[0].fields, { threshold: { comparator: 'at_least', value: 90, unit: '%' } });
  assert.equal(t.criterion.history[4].fields.threshold, undefined, 'version 5 had the threshold cleared');
  assert.equal(t.criterion.legacy_unversioned, false);
  // First attempt only with a retry budget is refused, and so is a client-sent version record.
  assert.equal((await put({ attempt_policy: 'first_attempt_only' })).status, 422);
  for (const data of [{ _criterion: { version: 99, history: [] } }]) {
    const r = await put(data);
    assert.equal(r.status, 422);
  }
  const forged = await json(await ctx.call('POST', base(o.caseId), { token: o.session, body: { revision: rev, task_item_id: o.tasks[1]?.id ?? o.tasks[0].id, result_id: RC_C, data: { _criterion: { version: 7 } } } }));
  assert.notEqual(forged.status, 201);
  // The source comparison never says comparable: the SET source result has no documented verification method yet.
  assert.equal(t.criterion.source.comparable_to_source, null);
  // A read-only key never writes and never moves the version.
  const reader = await agent(ctx, o, {});
  rev = await revisionOf(ctx, o);
  assert.equal((await put({ threshold: { comparator: 'at_least', value: 1, unit: '%' } }, reader.key)).status, 403);
  assert.equal((await json(await ctx.call('GET', base(o.caseId), { token: o.session }))).body.trials[0].criterion.version, 6);
  // A wrong owner and a stale revision fail without writes.
  const stranger = await signIn(ctx, 'stranger2@example.com');
  assert.equal((await ctx.call('POST', `${base(o.caseId)}/${id}`, { token: stranger.session, body: { revision: rev, data: { threshold: null } } })).status, 404);
  assert.equal((await ctx.call('POST', `${base(o.caseId)}/${id}`, { token: o.session, body: { revision: rev - 1, data: { conditions: 'stale' } } })).status, 409);
  assert.equal((await json(await ctx.call('GET', base(o.caseId), { token: o.session }))).body.trials[0].criterion.version, 6);
  // Delete is soft: the stored criterion history stays with the removed row.
  assert.equal((await ctx.call('POST', `${base(o.caseId)}/${id}/delete`, { token: o.session, body: { revision: rev } })).status, 200);
  const kept = await ctx.db.prepare('SELECT data_json, deleted_at FROM planner_acceptance_trials WHERE id = ?').bind(id).first();
  assert.ok(kept.deleted_at);
  assert.equal(JSON.parse(kept.data_json)._criterion.version, 6);
  assert.equal(JSON.parse(kept.data_json)._criterion.history.length, 5);
  // A deleted draft cannot be edited.
  assert.equal((await ctx.call('POST', `${base(o.caseId)}/${id}`, { token: o.session, body: { revision: rev + 1, data: { conditions: 'after delete' } } })).status, 404);
});

test('criterion versions: a draft saved before versioning reads as version 1 and its first change keeps that version in history', async () => {
  const { ctx, o } = await world();
  const made = await json(await ctx.call('POST', base(o.caseId), { token: o.session, body: { revision: o.revision, task_item_id: o.tasks[0].id, result_id: SET_A } }));
  const id = made.body.trial.id;
  await ctx.db.prepare('UPDATE planner_acceptance_trials SET data_json = ? WHERE id = ?').bind(JSON.stringify({ threshold: { comparator: 'at_least', value: 80, unit: '%' }, notes: 'legacy' }), id).run();
  const legacy = (await json(await ctx.call('GET', base(o.caseId), { token: o.session }))).body.trials[0];
  assert.equal(legacy.criterion.version, 1);
  assert.equal(legacy.criterion.legacy_unversioned, true);
  assert.deepEqual(legacy.criterion.history, []);
  const r = await json(await ctx.call('POST', `${base(o.caseId)}/${id}`, { token: o.session, body: { revision: made.body.revision, data: { threshold: { comparator: 'at_least', value: 85, unit: '%' } } } }));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.trial.criterion.version, 2);
  assert.equal(r.body.trial.criterion.legacy_unversioned, false);
  assert.deepEqual(r.body.trial.criterion.history[0].fields, { threshold: { comparator: 'at_least', value: 80, unit: '%' } });
  assert.equal(r.body.trial.data.notes, 'legacy');
});
