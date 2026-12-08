// Agent roles, operating dependencies, outcome verification and derived metrics (WH-AGENTIC3-20261208). Synthetic master
// rows on a synthetic benchmark (never published), the Codex regression probes on the reader and over HTTP and MCP, and
// version 1 and version 2 snapshot compatibility of the same runtime.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {
  CONFIG_CONTRACT, CONFIG_CONTRACT_V1, CONFIGURATION_HEADERS, CONFIGURATION_TAB, FACTOR_KEYS, PROTOCOL_HEADERS, PROTOCOL_TAB,
  buildConfigurations, compareResults, configurationProblems, configurationSnapshotProblems, readConfigurationTabs, upgradeSnapshot,
} from '../src/benchmarks/configurations.js';
import {
  DEPENDENCY_KEYS, DERIVED_HEADERS, DERIVED_TAB, OPERATIONS_HEADERS, OPERATIONS_TAB, PHASE_KEYS, ROLE_KEYS, VERIFICATION_HEADERS, VERIFICATION_KEYS, VERIFICATION_TAB,
} from '../src/benchmarks/operations.js';
import { CONFIGURATIONS_PATH, EVENTS_PATH, evidenceReference, queryEvaluations, readEvaluations } from '../src/benchmarks/public.js';
import { sendWebhook, setup, subscriptionEvent } from './helpers.js';
import { FIXTURES, ownerWithCase } from './planner-fixtures.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const realAtlas = read('data/benchmarks/atlas.json');
const readback = read('ops/evaluated-configurations/pilot/2026-12-07-configuration-tabs.master-readback.json');
const V1 = JSON.parse(readFileSync(new URL('./fixtures/evaluated-configurations-v1-21a703ad.json', import.meta.url), 'utf8'));
const V2 = read('data/benchmarks/configurations.json');
const response = (x, init = {}) => new Response(typeof x === 'string' ? x : JSON.stringify(x), { headers: { 'content-type': 'application/json' }, ...init });
const unavailable = (f) => assert.rejects(f, (e) => e.status === 503 && e.code === 'atlas_unavailable');
const parse = (r) => JSON.parse(r.content[0].text);

// ---- Synthetic benchmark ------------------------------------------------------------------------------------------------

const SRC = 'https://example.org/synthetic-benchmark';
const VERSION = 'SYN-1; export 2026-12-01';
const atlasRow = (id, over) => ({
  result_id: id, id, benchmark_id: 'bm-syn', benchmark_version: VERSION, model: 'Synthetic pool', model_configuration: 'Synthetic harness', track: 'Overall',
  environment: 'Real robot', embodiment: 'Synthetic arm', task_scope: 't01-t04', metric: 'Episodes', unit: 'episodes', direction: 'higher', uncertainty: null,
  training_data: null, conditions: 'Synthetic', comparability_group: `syn-${id}`, result_date: '2026-12-01', date_meaning: 'Synthetic', source_url: SRC,
  source_locator: 'Synthetic table', checked_at: '2026-12-02', evidence_status: 'Synthetic', limitations: 'Synthetic test row; never published.', value: 0, n_evals: 40, ...over,
});
const CELLS = { 'res-syn-done-ok': 10, 'res-syn-done-bad': 5, 'res-syn-fail-ok': 3, 'res-syn-fail-bad': 22 };
function synAtlas() {
  const a = structuredClone(realAtlas);
  a.benchmarks.push({ ...structuredClone(a.benchmarks[0]), benchmark_id: 'bm-syn', id: 'bm-syn', name: 'Synthetic benchmark' });
  a.results.push(
    atlasRow('res-syn-a-success', { model: 'Agent A', metric: 'Success', unit: '%', value: 60, n_evals: 100, comparability_group: 'syn-success' }),
    atlasRow('res-syn-b-success', { model: 'Agent B', metric: 'Success', unit: '%', value: 70, n_evals: 100, comparability_group: 'syn-success' }),
    ...Object.entries(CELLS).map(([id, value]) => atlasRow(id, { value })),
  );
  return a;
}

const stated = (value, locator = 'Synthetic section') => ({ basis: 'source_stated', value, locator });
const unknown = (why = 'The source does not say.') => ({ basis: 'not_established', value: null, missing_reason: why });
const factors = (model) => Object.fromEntries(FACTOR_KEYS.map((k) => [k, k === 'model_policy' ? stated(model) : k === 'task_objects' ? stated('Four synthetic tasks') : unknown()]));
const roles = (over = {}) => Object.fromEntries(ROLE_KEYS.map((k) => [k, over[k] ?? Object.fromEntries(PHASE_KEYS.map((ph) => [ph, { ...unknown(), performs: null }]))]));
const deps = (over = {}) => Object.fromEntries(DEPENDENCY_KEYS.map((k) => [k, over[k] ?? unknown()]));
const vfields = (over = {}) => Object.fromEntries(VERIFICATION_KEYS.map((k) => [k, over[k] ?? (k === 'assessor' || k === 'attempt_policy' ? { ...unknown(), kind: null } : unknown())]));
const J = JSON.stringify;
const row = (headers, o) => headers.map((h) => o[h.toLowerCase()] ?? '');
const common = { source_url: SRC, source_locator: 'Synthetic section', checked_at: '2026-12-02', limitations: 'Synthetic test row; never published.', status: 'published' };

const protocolRow = {
  protocol_id: 'bp-syn', benchmark_id: 'bm-syn', name: 'Synthetic protocol', version: '1', benchmark_versions: J([VERSION]), lineage_relation: 'original',
  lineage_note: 'Synthetic', measures: J([{ metric: 'Success', kind: 'success_rate', unit: '%', denominator: '100 episodes' }, { metric: 'Episodes', kind: 'count', unit: 'episodes', denominator: 'Not stated' }]),
  comparison_factors: J(['task_objects']), ...common,
};
const cfgRow = (id, model, results) => ({ configuration_id: id, protocol_id: 'bp-syn', label: model, factors: J(factors(model)), result_ids: J(results), run_date_note: 'The source does not state when the runs took place.', ...common });
const opsRow = (id, r = roles(), d = deps()) => ({ configuration_id: id, roles: J(r), dependencies: J(d), ...common });
const vmRow = (id, results, f = vfields()) => ({ verification_id: id, protocol_id: 'bp-syn', result_ids: J(results), scope: 'Synthetic scope', fields: J(f), ...common });
const POOL = Object.keys(CELLS);
const dmRow = (over = {}) => ({
  derived_id: 'dm-syn-false-done', protocol_id: 'bp-syn', verification_id: 'vm-syn-pool', label: 'False done share', formula: 'share',
  numerator_result_ids: J(['res-syn-done-bad']), denominator_result_ids: J(['res-syn-done-ok', 'res-syn-done-bad']), partition_result_ids: J(POOL),
  population: 'Synthetic verdicts pooled over two agents', population_size: '40', partition_basis: 'source_joint_distribution', partition_locator: 'Synthetic confusion table', ...common, ...over,
});
const retries = { attempt_policy: { ...stated('Up to 8 retries per subtask'), kind: 'retries_within_rollout' }, retry_budget: stated('8 per subtask') };
const firstAttempt = { attempt_policy: { ...stated('One attempt per episode'), kind: 'first_attempt' }, retry_budget: { basis: 'not_applicable', value: null, missing_reason: 'No retries.' } };

// The synthetic workbook values: the reviewed pilot tabs plus the synthetic rows.
function values({ ops = [opsRow('cfg-syn-a', roles({ code_generation: { development: { ...stated('Writes the task program'), performs: true }, runtime: { ...unknown(), performs: null } } }))], vms = [vmRow('vm-syn-a', ['res-syn-a-success'], vfields(retries)), vmRow('vm-syn-b', ['res-syn-b-success'], vfields(firstAttempt)), vmRow('vm-syn-pool', POOL)], dms = [dmRow()] } = {}) {
  const v = structuredClone(readback);
  v[PROTOCOL_TAB].push(row(PROTOCOL_HEADERS, protocolRow));
  v[CONFIGURATION_TAB].push(row(CONFIGURATION_HEADERS, cfgRow('cfg-syn-a', 'Agent A', ['res-syn-a-success'])), row(CONFIGURATION_HEADERS, cfgRow('cfg-syn-b', 'Agent B', ['res-syn-b-success'])));
  v[OPERATIONS_TAB] = [OPERATIONS_HEADERS, ...ops.map((o) => row(OPERATIONS_HEADERS, o))];
  v[VERIFICATION_TAB] = [VERIFICATION_HEADERS, ...vms.map((m) => row(VERIFICATION_HEADERS, m))];
  v[DERIVED_TAB] = [DERIVED_HEADERS, ...dms.map((d) => row(DERIVED_HEADERS, d))];
  return v;
}
const problemsOf = (opts) => configurationProblems(readConfigurationTabs(values(opts)), synAtlas());
const build = (opts) => buildConfigurations(readConfigurationTabs(values(opts)), synAtlas(), { exportedAt: '2026-12-08T09:00:00.000Z', builtAt: '2026-12-08T09:00:00.000Z' });

async function connect(ctx) {
  const c = new Client({ name: 'operations-test', version: '1.0.0' });
  await c.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers)) }) }));
  return c;
}

// ---- Master contract ----------------------------------------------------------------------------------------------------

test('synthetic rows validate and build a valid version 2 snapshot; the derived share is computed from the partition', () => {
  assert.deepEqual(problemsOf(), []);
  const s = build();
  assert.equal(s.contract, CONFIG_CONTRACT);
  assert.deepEqual(configurationSnapshotProblems(s), []);
  const d = s.derived_metrics.find((x) => x.id === 'dm-syn-false-done');
  assert.equal(d.status, 'computed');
  assert.equal(d.numerator, 5);
  assert.equal(d.denominator, 15);
  assert.equal(d.value, 33.33);
  // Never the whole population as denominator.
  assert.notEqual(d.denominator, d.population_size);
  // Pooled counts are owned by no configuration.
  for (const id of POOL) assert.equal(s.results.find((r) => r.id === id).configuration_id, null);
  assert.ok(s.configurations.find((c) => c.id === 'cfg-syn-a').operations);
  assert.equal(s.configurations.find((c) => c.id === 'cfg-syn-b').operations, null);
});

test('roles: nothing is inferred; unknown stays unknown; a stated role needs performs and a locator', () => {
  const s = build();
  const ops = s.configurations.find((c) => c.id === 'cfg-syn-a').operations;
  assert.equal(ops.roles.code_generation.development.performs, true);
  assert.equal(ops.roles.code_generation.runtime.basis, 'not_established');
  assert.equal(ops.roles.code_generation.runtime.performs, null);
  // Generated code in development does not make any dependency stated.
  for (const k of DEPENDENCY_KEYS) assert.equal(ops.dependencies[k].basis, 'not_established');
  const bad = (r, d) => problemsOf({ ops: [opsRow('cfg-syn-a', r, d)] });
  assert.ok(bad(roles({ action_production: { development: { ...unknown(), performs: false }, runtime: { ...unknown(), performs: null } } })).some((p) => /performs must be null/.test(p)));
  assert.ok(bad(roles({ action_production: { development: { basis: 'source_stated', value: 'x', locator: 'y' }, runtime: { ...unknown(), performs: null } } })).some((p) => /performs must be true or false/.test(p)));
  assert.ok(bad(roles(), deps({ network_offline: { basis: 'not_established', value: 'offline', missing_reason: 'guess' } })).some((p) => /never a guess or zero/.test(p)));
  const missing = roles(); delete missing.policy_training;
  assert.ok(bad(missing).some((p) => /role policy_training needs development and runtime/.test(p)));
  assert.ok(bad({ ...roles(), teleoperation: {} }).some((p) => /unknown role/.test(p)));
  const fewer = deps(); delete fewer.tested_variation;
  assert.ok(bad(roles(), fewer).some((p) => /dependency tested_variation/.test(p)));
  // One published operations row per configuration, and only for a published configuration.
  assert.ok(problemsOf({ ops: [opsRow('cfg-syn-a'), opsRow('cfg-syn-a')] }).some((p) => /at most one published operations row/.test(p)));
  assert.ok(problemsOf({ ops: [opsRow('cfg-syn-zzz')] }).some((p) => /is not a configuration/.test(p)));
});

test('verification: attempt policy and retry budget agree; one published method per result; results of its own protocol', () => {
  const bad = (vms) => problemsOf({ vms, dms: [] });
  assert.ok(bad([vmRow('vm-x', ['res-syn-a-success'], vfields({ attempt_policy: firstAttempt.attempt_policy, retry_budget: stated('8') }))]).some((p) => /first-attempt policy has no retry budget/.test(p)));
  assert.ok(bad([vmRow('vm-x', ['res-syn-a-success'], vfields({ attempt_policy: retries.attempt_policy, retry_budget: firstAttempt.retry_budget }))]).some((p) => /retry policy needs its retry budget/.test(p)));
  assert.ok(bad([vmRow('vm-x', ['res-syn-a-success']), vmRow('vm-y', ['res-syn-a-success'])]).some((p) => /one published method per result/.test(p)));
  assert.ok(bad([vmRow('vm-x', ['res-robodojo-rc-tier1-astra-codex-20261122-mean'])]).some((p) => /not a result of protocol bp-syn/.test(p)));
  assert.ok(bad([vmRow('vm-x', ['res-syn-a-success'], vfields({ assessor: { ...stated('A judge'), kind: 'oracle' } }))]).some((p) => /kind must be one of/.test(p)));
  assert.ok(bad([vmRow('vm-x', ['res-syn-a-success'], { ...vfields(), extra: unknown() })]).some((p) => /unknown verification field/.test(p)));
});

test('derived metrics: the partition is reviewed, complete, of one protocol, version and unit, and never mixes owners', () => {
  const has = (over, re) => { const ps = problemsOf({ dms: [dmRow(over)] }); assert.ok(ps.some((p) => re.test(p)), `${re} in ${ps.join(' | ')}`); };
  has({ population_size: '41' }, /add up to 40, not the population size 41/);
  has({ partition_basis: 'distinct_ids' }, /PARTITION_BASIS must be one of/);
  has({ partition_locator: '' }, /PARTITION_LOCATOR is required/);
  has({ numerator_result_ids: J(['res-syn-fail-ok']) }, /numerator must be a subset of the denominator/);
  has({ denominator_result_ids: J(['res-syn-done-bad']) }, /denominator must include counts outside the numerator/);
  has({ partition_result_ids: J(['res-syn-done-ok', 'res-syn-done-bad']) }, /add up to 15/);
  // A percentage of another kind is not a count, and an agent's own result is not a pooled cell.
  has({ partition_result_ids: J([...POOL, 'res-syn-a-success']) }, /is not a count/);
  has({ partition_result_ids: J([...POOL, 'res-syn-a-success']) }, /different configurations/);
  // An input of another protocol (Codex probe 1, on the master side).
  has({ partition_result_ids: J([...POOL, 'res-robodojo-rc-tier1-astra-codex-20261122-mean']) }, /belongs to another protocol/);
  // Inputs must be covered by the derived metric's method.
  { const ps = problemsOf({ vms: [vmRow('vm-syn-pool', POOL.slice(0, 3))], dms: [dmRow()] }); assert.ok(ps.some((p) => /not covered by its verification method/.test(p))); }
  // Each cell keeps its own atlas comparability group: the group contract is not weakened.
  const s = build();
  assert.equal(new Set(POOL.map((id) => s.results.find((r) => r.id === id).comparability_group)).size, POOL.length);
});

// ---- Served snapshot: Codex probes ---------------------------------------------------------------------------------------

test('Codex probe 1: a tampered derived metric is refused by the reader, over HTTP and over MCP', async () => {
  const good = build();
  const tampers = [
    (s) => { const d = s.derived_metrics[0]; d.value = 5; },
    (s) => { const d = s.derived_metrics[0]; d.denominator = 40; d.value = 12.5; },
    (s) => { const d = s.derived_metrics[0]; d.partition_result_ids.push('res-robodojo-rc-tier1-astra-codex-20261122-mean'); d.population_size += 0; },
    (s) => { const d = s.derived_metrics[0]; d.numerator_result_ids = ['res-robodojo-rc-tier1-astra-inspect-20261122-mean']; d.denominator_result_ids = ['res-robodojo-rc-tier1-astra-inspect-20261122-mean', 'res-robodojo-rc-tier1-astra-codex-20261122-mean']; d.partition_result_ids = [...d.denominator_result_ids]; },
    (s) => { s.derived_metrics[0].partition_basis_label = 'Distinct ids'; },
    (s) => { s.verification_methods.find((m) => m.id === 'vm-syn-pool').result_ids.pop(); },
    // Codex 7533022055: a first-attempt policy with stated retries, or a retry policy marked not applicable.
    (s) => { const f = s.verification_methods.find((m) => m.id === 'vm-syn-b').fields; f.retry_budget = { label: f.retry_budget.label, basis: 'source_stated', value: 'Up to 8 retries', locator: 'Synthetic section' }; },
    (s) => { const f = s.verification_methods.find((m) => m.id === 'vm-syn-a').fields; f.retry_budget = { label: f.retry_budget.label, basis: 'not_applicable', value: null, missing_reason: 'None.' }; },
  ];
  for (const t of tampers) { const s = structuredClone(good); t(s); assert.ok(configurationSnapshotProblems(s).length, t.toString()); await unavailable(() => readEvaluations(async () => response(s))); }
  const ctx = await setup();
  const s = structuredClone(good); tampers[0](s);
  ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(s));
  ctx.publicFiles.set(EVENTS_PATH, JSON.stringify(read('data/benchmarks/evidence-events.json')));
  assert.equal((await ctx.call('GET', '/v1/atlases/evaluated-configurations')).status, 503);
  const mcp = await connect(ctx);
  const r = await mcp.callTool({ name: 'get_evaluated_configurations', arguments: {} });
  assert.equal(r.isError, true);
  await mcp.close();
});

test('Codex probe 2: one shared method with unknown fields establishes only what it states', () => {
  const s = build({ vms: [vmRow('vm-syn-both', ['res-syn-a-success', 'res-syn-b-success']), vmRow('vm-syn-pool', POOL)] });
  const c = compareResults(s, 'res-syn-a-success', 'res-syn-b-success');
  assert.equal(c.verification.status, 'not_established');
  assert.equal(c.verification.same_method_id, 'vm-syn-both');
  assert.deepEqual(c.verification.unknown, ['assessor', 'attempt_policy', 'retry_budget', 'metric_denominator']);
  assert.notEqual(c.status, 'comparable_within_scope');
  assert.equal(c.status, 'comparable_measure_verification_unknown');
  // Fully stated shared method: same_method and comparable within scope.
  const all = vfields({ assessor: { ...stated('Human rater'), kind: 'human' }, ...firstAttempt, metric_denominator: stated('Successes over 100 episodes') });
  const t = build({ vms: [vmRow('vm-syn-both', ['res-syn-a-success', 'res-syn-b-success'], all), vmRow('vm-syn-pool', POOL)] });
  const k = compareResults(t, 'res-syn-a-success', 'res-syn-b-success');
  assert.equal(k.verification.status, 'same_method');
  assert.equal(k.status, 'comparable_within_scope');
  assert.equal(k.causal_attribution, null);
});

test('a differing verifier, retry policy or denominator blocks the comparison and says why', () => {
  const s = build();
  const c = compareResults(s, 'res-syn-a-success', 'res-syn-b-success');
  assert.equal(c.verification.status, 'differs');
  assert.equal(c.status, 'not_comparable');
  assert.ok(c.reasons.some((r) => /Different verification/.test(r) && /First attempt or retries/.test(r)));
  // pass@8-style retries are never first-attempt success.
  assert.equal(c.verification.a.attempt_policy.kind, 'retries_within_rollout');
  assert.equal(c.verification.b.attempt_policy.kind, 'first_attempt');
  // No method on either side: not established, never a match.
  const n = compareResults(build({ vms: [vmRow('vm-syn-pool', POOL)] }), 'res-syn-a-success', 'res-syn-b-success');
  assert.equal(n.verification.status, 'not_established');
  assert.equal(n.status, 'comparable_measure_verification_unknown');
});

test('queries: a pooled derived metric travels with its inputs, never with an agent configuration', () => {
  const s = build();
  const a = queryEvaluations(s, { configuration: 'cfg-syn-a' });
  assert.deepEqual(a.derived_metrics, []);
  assert.deepEqual(a.verification_methods.map((m) => m.id), ['vm-syn-a']);
  const cell = queryEvaluations(s, { result: 'res-syn-done-bad' });
  assert.deepEqual(cell.derived_metrics.map((d) => d.id), ['dm-syn-false-done']);
  const ref = evidenceReference(s, 'res-syn-a-success').context;
  assert.equal(ref.operations.roles.code_generation.development.performs, true);
  assert.equal(Object.hasOwn(ref.configuration, 'operations'), false);
  assert.equal(ref.verification.id, 'vm-syn-a');
  assert.equal(ref.verification.result_ids, undefined);
  assert.equal(ref.derived, undefined);
  assert.ok(evidenceReference(s, 'res-syn-done-bad').context.derived.some((d) => d.id === 'dm-syn-false-done'));
  // A result with nothing documented carries no empty operations, verification or derived parts.
  const plain = evidenceReference(s, 'res-robodojo-rc-tier1-astra-codex-20261122-mean').context;
  for (const k of ['operations', 'verification', 'derived']) assert.equal(Object.hasOwn(plain, k), false, k);
});

test('withdrawn or missing inputs make a derived metric not computable, never zero', () => {
  // The export refuses a published method or derived metric whose input left the atlas: the master is corrected first.
  const a = synAtlas();
  a.results = a.results.filter((r) => r.id !== 'res-syn-fail-ok');
  const ps = configurationProblems(readConfigurationTabs(values()), a);
  assert.ok(ps.some((p) => /vm-syn-pool: result res-syn-fail-ok is not in the published atlas/.test(p)));
  assert.ok(ps.some((p) => /dm-syn-false-done: result res-syn-fail-ok is not in the published atlas/.test(p)));
  // A served snapshot without that input is still readable, and the share is not computable, never zero or rescaled.
  const s = build();
  s.results = s.results.filter((r) => r.id !== 'res-syn-fail-ok');
  s.counts.results -= 1;
  s.verification_methods.find((m) => m.id === 'vm-syn-pool').result_ids = POOL.filter((id) => id !== 'res-syn-fail-ok');
  Object.assign(s.derived_metrics[0], { status: 'not_computable', value: null, numerator: null, denominator: null, reason: 'Input not published: res-syn-fail-ok.' });
  assert.deepEqual(configurationSnapshotProblems(s), []);
  const lie = structuredClone(s); Object.assign(lie.derived_metrics[0], { status: 'computed', value: 33.33, numerator: 5, denominator: 15, reason: null });
  assert.ok(configurationSnapshotProblems(lie).some((p) => /not the value recomputed/.test(p)));
  // A zero denominator is not computable either.
  const z = synAtlas();
  for (const r of z.results) if (r.id === 'res-syn-done-ok' || r.id === 'res-syn-done-bad') r.value = 0;
  for (const r of z.results) if (r.id === 'res-syn-fail-bad') r.value = 37;
  const t = buildConfigurations(readConfigurationTabs(values()), z, {});
  assert.equal(t.derived_metrics[0].status, 'not_computable');
  assert.equal(t.derived_metrics[0].value, null);
  assert.match(t.derived_metrics[0].reason, /denominator is zero/);
});

// ---- Version 1 and version 2 compatibility -------------------------------------------------------------------------------

test('the new runtime reads the real version 1 snapshot and the version 2 snapshot, over HTTP, MCP and compare', async () => {
  assert.equal(V1.contract, CONFIG_CONTRACT_V1);
  assert.deepEqual(configurationSnapshotProblems(V1), []);
  assert.deepEqual(configurationSnapshotProblems(V2), []);
  const up = upgradeSnapshot(V1);
  assert.equal(up.contract, CONFIG_CONTRACT);
  assert.deepEqual(up.verification_methods, []);
  assert.deepEqual(up.derived_metrics, []);
  assert.ok(up.configurations.every((c) => c.operations === null));
  const pair = ['res-robodojo-rc-tier1-astra-inspect-20261122-mean', 'res-robodojo-rc-tier1-astra-codex-20261122-mean'];
  const answers = [];
  for (const snap of [V1, V2]) {
    const ctx = await setup();
    ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(snap));
    ctx.publicFiles.set(EVENTS_PATH, JSON.stringify(read('data/benchmarks/evidence-events.json')));
    const all = await ctx.call('GET', '/v1/atlases/evaluated-configurations');
    assert.equal(all.status, 200);
    const body = await all.json();
    assert.equal(body.contract, CONFIG_CONTRACT);
    assert.equal(body.results.length, snap.results.length);
    const cmp = await (await ctx.call('GET', `/v1/evaluations/compare?a=${pair[0]}&b=${pair[1]}`)).json();
    assert.equal(cmp.status, 'source_contrast');
    const mcp = await connect(ctx);
    const viaMcp = parse(await mcp.callTool({ name: 'compare_evaluated_results', arguments: { a: pair[0], b: pair[1] } }));
    assert.equal(viaMcp.status, cmp.status);
    await mcp.close();
    answers.push(cmp);
  }
  // The same pair gets the same verdict and reasons from either snapshot.
  assert.equal(answers[0].status, answers[1].status);
  assert.deepEqual(answers[0].reasons, answers[1].reasons);
  // A version 1 snapshot with a version 2 field, or the reverse, is refused.
  const mixed = structuredClone(V1); mixed.verification_methods = [];
  assert.ok(configurationSnapshotProblems(mixed).length);
  const old = structuredClone(V2); old.contract = CONFIG_CONTRACT_V1;
  assert.ok(configurationSnapshotProblems(old).length);
});

// ---- The native-write pilot payload (proposal; Codex writes the master) ----------------------------------------------

test('native read-back: the written rows validate against the contract and give the confirmed figures', async () => {
  const { addFromReceipt } = await import('../../tools/export-benchmarks.mjs');
  const payload = read('ops/agentic-operations/pilot/2026-12-08-native-readback.json');
  assert.equal(payload.receipt.status, 'native_written_and_fully_read_back');
  // Added by id once: the published atlas already holds these rows, and a second addition is refused.
  assert.throws(() => addFromReceipt(realAtlas, payload, { receiptName: 'again', builtAt: '2026-12-08T09:00:00.000Z' }), /already published/);
  const atlas = realAtlas;
  for (const row of payload.results) assert.ok(atlas.results.some((r) => r.id === row[0]), row[0]);
  assert.equal(atlas.results.filter((r) => r.benchmark_id === 'bm-paw').length, 28);
  const v = payload.tabs;
  const tabs = readConfigurationTabs(v);
  assert.deepEqual(configurationProblems(tabs, atlas), []);
  const s = buildConfigurations(tabs, atlas, { exportedAt: '2026-12-08T09:00:00.000Z', builtAt: '2026-12-08T09:00:00.000Z' });
  assert.deepEqual(configurationSnapshotProblems(s), []);
  const d = s.derived_metrics.find((x) => x.id === 'dm-paw-agentic-false-done-share');
  assert.deepEqual([d.status, d.numerator, d.denominator, d.value, d.population_size], ['computed', 226, 1917, 11.79, 3787]);
  // The pooled counts belong to no agent, and no agent query returns them.
  for (const id of d.partition_result_ids) assert.equal(s.results.find((r) => r.id === id).configuration_id, null);
  assert.deepEqual(queryEvaluations(s, { configuration: 'cfg-paw-agentic-claude-fable-5-2' }).derived_metrics, []);
  // Two PAW agents: same measure and required factors; verification not established, so never comparable within scope.
  const paw = compareResults(s, 'res-paw-agentic-d10-1-1', 'res-paw-agentic-d10-6-1');
  assert.equal(paw.status, 'comparable_measure_verification_unknown');
  assert.equal(paw.causal_attribution, null);
  // RC: still a source contrast, with the verification reason; mean score never full success.
  const rc = compareResults(s, 'res-robodojo-rc-tier1-astra-inspect-20261122-mean', 'res-robodojo-rc-tier1-astra-codex-20261122-mean');
  assert.equal(rc.status, 'source_contrast');
  assert.equal(rc.verification.status, 'not_established');
  assert.equal(s.results.find((r) => r.id === 'res-robodojo-rc-tier1-astra-codex-20261122-mean').measure_kind, 'mean_score');
  // ENPIRE pass@8 is retries within a rollout, never first attempt; evaluations unknown stays null.
  const e = s.verification_methods.find((m) => m.id === 'vm-enpire-pass-at-8');
  assert.equal(e.fields.attempt_policy.kind, 'retries_within_rollout');
  assert.equal(e.fields.metric_denominator.basis, 'not_established');
  assert.equal(s.results.find((r) => r.id === 'res-enpire-pass-at-8').n_evals, null);
  // Codex source review of 9aeb40d: PAW outcomes are rated by people; runtime orchestration is a stated design with
  // unknown per-episode occurrence; runtime code generation stays unknown; pooled counts do not borrow FR3.
  const done = s.verification_methods.find((m) => m.id === 'vm-paw-agentic-done-verdicts');
  assert.equal(done.fields.assessor.kind, 'human');
  assert.equal(done.fields.attempt_policy.basis, 'not_established');
  const pawOps = s.configurations.find((c) => c.id === 'cfg-paw-agentic-gpt-6-astra').operations;
  assert.equal(pawOps.roles.online_orchestration.runtime.performs, true);
  assert.match(pawOps.roles.online_orchestration.runtime.value, /not established/);
  assert.equal(pawOps.roles.code_generation.runtime.basis, 'not_established');
  for (const id of d.partition_result_ids) assert.match(atlas.results.find((r) => r.id === id).embodiment, /exact model not stated/);
  assert.equal(e.fields.assessor.basis, 'not_established');
  // The static page renders roles, verification and the derived share from the same snapshot.
  const { renderConfigurations } = await import('../../tools/configurations-view.mjs');
  const html = renderConfigurations(s);
  for (const x of ['What the agent does, and what the run depends on', 'How the outcome was verified', 'Metrics computed from source counts', '11.79 %', '226 of 1917', 'not attributed to any configuration', 'Population, N = 3787']) assert.ok(html.includes(x), x);
  // The derived share names its own verification method next to the ratio: who decided failure, over what, attempts unknown.
  const derived = html.slice(html.indexOf('id="dm-paw-agentic-false-done-share"'));
  const block = derived.slice(0, derived.indexOf('</article>'));
  for (const x of ['Outcome verification', 'vm-paw-agentic-done-verdicts', 'Human assessor: A teleoperator rates each trial', '3787 of 5400', 'First attempt or retries: not established', 'How the outcome was verified']) assert.ok(block.includes(x), `derived block: ${x}`);
  assert.ok(!/226 of 5400(?!\))/.test(html.replace('never 226 of 5400', '')), 'never 226 of 5400 as a value');
  // Original RoboDojo is untouched.
  assert.deepEqual(s.configurations.filter((c) => c.protocol_id === 'bp-robodojo').map((c) => c.operations), s.configurations.filter((c) => c.protocol_id === 'bp-robodojo').map(() => null));
  // Public content only.
  assert.doesNotMatch(JSON.stringify(payload), /docs\.google|drive\.google|spreadsheets\/d|@[a-z0-9-]+\.[a-z]/i);
});

test('Codex 7533022055: a frozen derived share changes when any partition input changes, not only its own result', async () => {
  const snap = build();
  const ctx = await setup({ plannerIntakeEnabled: true });
  ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(snap));
  const o = await ownerWithCase(ctx, 'derived-context@example.com', FIXTURES.healthcare);
  await sendWebhook(ctx, subscriptionEvent({ accountId: o.accountId }));
  const base = `/v1/planner/cases/${o.caseId}/acceptance-trials`;
  const made = await ctx.call('POST', base, { token: o.session, body: { revision: o.revision, task_item_id: o.tasks[0].id, result_id: 'res-syn-done-bad' } });
  assert.equal(made.status, 201, await made.clone().text());
  const t = (await made.json()).trial;
  assert.equal(t.evidence.status, 'unchanged');
  assert.deepEqual(t.evidence.reference.context.derived[0].inputs.map((x) => x.id), POOL);
  const status = async () => (await (await ctx.call('GET', base, { token: o.session })).json()).trials[0].evidence;
  // Another denominator input's source changes; the computed share does not.
  const moved = structuredClone(snap);
  moved.results.find((r) => r.id === 'res-syn-done-ok').source_url = 'https://example.org/synthetic-benchmark-v2';
  assert.deepEqual(configurationSnapshotProblems(moved), []);
  ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(moved));
  let e = await status();
  assert.equal(e.status, 'changed');
  assert.ok(e.differences.includes('derived.dm-syn-false-done.inputs.res-syn-done-ok.source_url'), JSON.stringify(e.differences));
  // The verifier of the inputs changes: reported on the verification part.
  const vm = structuredClone(snap);
  vm.verification_methods.find((m) => m.id === 'vm-syn-pool').fields.signal = { label: vm.verification_methods.find((m) => m.id === 'vm-syn-pool').fields.signal.label, basis: 'source_stated', value: 'Video review', locator: 'Synthetic section' };
  assert.deepEqual(configurationSnapshotProblems(vm), []);
  ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(vm));
  e = await status();
  assert.equal(e.status, 'changed');
  assert.ok(e.differences.includes('verification.fields'), JSON.stringify(e.differences));
  // Back to the frozen state: unchanged again.
  ctx.publicFiles.set(CONFIGURATIONS_PATH, JSON.stringify(snap));
  assert.equal((await status()).status, 'unchanged');
});

test('published snapshot: built from the native read-back, with the confirmed figures and no inference', async () => {
  const readback = read('ops/agentic-operations/pilot/2026-12-08-native-readback.json');
  assert.equal(readback.receipt.status, 'native_written_and_fully_read_back');
  const snap = read('data/benchmarks/configurations.json');
  assert.equal(snap.contract, 'evaluated-configurations/2');
  const atlas = read('data/benchmarks/atlas.json');
  for (const row of readback.results) assert.ok(atlas.results.some((r) => r.id === row[0]), `${row[0]} is in the atlas`);
  const dm = snap.derived_metrics.find((d) => d.id === 'dm-paw-agentic-false-done-share');
  assert.deepEqual([dm.value, dm.numerator, dm.denominator, dm.status], [11.79, 226, 1917, 'computed']);
  assert.ok(!snap.configurations.some((c) => c.id.startsWith('cfg-paw-agentic') && c.result_ids.some((r) => r.startsWith('res-paw-agentic-verdict'))), 'pooled counts belong to no agent');
  const vm = (id) => snap.verification_methods.find((m) => m.id === id);
  assert.equal(vm('vm-paw-agentic-done-verdicts').fields.assessor.kind, 'human');
  assert.equal(vm('vm-enpire-pass-at-8').fields.assessor.basis, 'not_established');
  assert.equal(vm('vm-enpire-pass-at-8').fields.attempt_policy.kind, 'retries_within_rollout');
  const enpire = snap.configurations.find((c) => c.id === 'cfg-enpire-pass-at-8');
  assert.equal(enpire.operations.roles.code_generation.development.performs, true);
  assert.equal(enpire.operations.roles.code_generation.runtime.basis, 'not_established');
  assert.equal(enpire.operations.dependencies.frontier_model_at_runtime.basis, 'not_established');
  assert.equal(snap.configurations.find((c) => c.id === 'cfg-set-astra-codex').operations, null);
  assert.deepEqual(configurationSnapshotProblems(snap), []);
  const rebuilt = buildConfigurations(readConfigurationTabs(readback.tabs), atlas, { exportedAt: snap.snapshot.exported_at, builtAt: snap.snapshot.built_at });
  for (const k of ['protocols', 'configurations', 'comparisons', 'results', 'verification_methods', 'derived_metrics']) assert.deepEqual(rebuilt[k], snap[k], k);
});
