// Robot tasks and agent capabilities (17 Dec 2026): evidence contract, the pilot journeys, unsupported requests, history
// against product updates, dependence on the published snapshots, and HTTP/MCP parity with the official client.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { capabilityProblems } from '../src/capabilities/contract.js';
import { CAPABILITIES_PATH, capabilityAnswer } from '../src/capabilities/public.js';
import { CapabilityInputError, OPERATIONS, answer, linkState, plan } from '../src/capabilities/service.js';
import { setup } from './helpers.js';

const OFFERS = '/data/commercial-offers/atlas.json';
const ROBOTS = '/data/other-robots/atlas.json';
const SOFTWARE = '/data/software/atlas.json';
const text = (path) => readFileSync(new URL(`../..${path}`, import.meta.url), 'utf8');
const published = Object.fromEntries([CAPABILITIES_PATH, OFFERS, ROBOTS, SOFTWARE].map((p) => [p, text(p)]));
const relations = () => JSON.parse(published[CAPABILITIES_PATH]);
// Published files, with replacements; null removes one.
const site = (changes = {}, reads = []) => async (path) => {
  reads.push(path);
  const body = Object.hasOwn(changes, path) ? changes[path] : published[path];
  return body == null ? new Response('not found', { status: 404 }) : new Response(typeof body === 'string' ? body : JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
};
// The detailed assertions read the full answers; the default is brief and has its own test.
const ask = (op, params, fetcher = site()) => capabilityAnswer(fetcher, op, OPERATIONS[op]?.params.includes('detail') ? { detail: 'full', ...params } : params);
const refused = (op, params, code) => assert.rejects(ask(op, params), (e) => e instanceof CapabilityInputError && e.code === code, `${op} ${JSON.stringify(params)}: ${code}`);
const capability = (file, id) => file.capabilities.find((c) => c.id === id);
const parse = (r) => JSON.parse(r.content[0].text);

test('contract: the published file is valid; unsupported evidence, identity and unknown fields are refused', () => {
  assert.deepEqual(capabilityProblems(relations()), []);
  const mutations = [
    (f) => { f.extra = true; },
    (f) => { f.sources[0].url = 'http://example.com/'; },
    (f) => { f.sources[0].url = 'https://docs.google.com/document/example'; },
    (f) => { f.sources[0].locator = ''; },
    (f) => { capability(f, 'cap-orbit-agent-missions').claims[0].as_of.date = '2026-11-15'; },
    (f) => { capability(f, 'cap-orbit-agent-missions').claims[0].source_id = 'missing-source'; },
    (f) => { capability(f, 'cap-orbit-agent-missions').actions[0].claim_ids = []; },
    (f) => { capability(f, 'cap-orbit-agent-missions').permission.status = 'stated'; },
    (f) => { capability(f, 'cap-mhs-multi-cobot').robot_scope.names = ['UR20']; },
    (f) => { capability(f, 'cap-anymal-x-inspection-rounds').robot_scope.refs = ['other_robot_model:OR-M-BD-SPOT']; },
    (f) => { capability(f, 'cap-spot-inspection-rounds').refs[0].pending = true; },
    (f) => { capability(f, 'cap-spot-inspection-rounds').unknowns = []; },
    (f) => { f.tasks[0].next_checks[0].closes = ['unk-mhs-safety']; },
    (f) => { f.updates = [{ id: 'upd-fixture', kind: 'new_evidence', capability_ids: ['cap-mhs-multi-cobot'], claim_ids: [], summary: 'Fixture.', first_published_at: '2026-12-20' }]; },
    (f) => { f.capabilities = null; },
  ];
  mutations.forEach((mutate, i) => { const f = relations(); mutate(f); assert.ok(capabilityProblems(f).length, `mutation ${i}`); });
  for (const x of [null, [], 'text', 1]) assert.ok(capabilityProblems(x).length);
});

test('Spain inspection: two robots and four offers, with territory, acceptance and total cost left open', async () => {
  const r = await ask('assess_task_feasibility', { task: 'Rondas de inspección industrial', territory: 'es' });
  assert.equal(r.request.resolved_task, 'task_industrial_inspection_rounds_v1');
  assert.equal(r.request.territory, 'ES');
  assert.equal(r.feasibility, 'not_established');
  assert.equal(r.total_customer_cost, null);
  assert.deepEqual(r.offers.map((o) => o.id).sort(), ['off_anybotics_anymal_x_purchase', 'off_anybotics_anymal_x_raas', 'off_boston_dynamics_spot_lease', 'off_boston_dynamics_spot_purchase']);
  assert.ok(r.offers.every((o) => o.territory_match === 'not_established' && o.gaps.length));
  assert.equal(r.gaps.filter((g) => g.code === 'territory_not_established').length, 4);
  assert.deepEqual([...new Set(r.candidates.flatMap((c) => c.robot_scope.names))].sort(), ['ANYmal X', 'Spot']);
  for (const id of ['unk-spot-acceptance-cost', 'unk-anymal-acceptance-cost', 'unk-orbit-permission', 'unk-orbit-version', 'unk-orbit-lease']) assert.ok(r.gaps.some((g) => g.unknown_id === id), id);
  assert.ok(r.requirements.length && r.validation.length && r.next_checks.length);
  const english = await ask('assess_task_feasibility', { task: 'industrial inspection rounds', territory: 'ES' });
  const byId = await ask('assess_task_feasibility', { task: 'task_industrial_inspection_rounds_v1', territory: 'ES' });
  assert.deepEqual(english.candidates, byId.candidates);
  assert.deepEqual(r.candidates, byId.candidates);
});

test('Spain inspection narrowed to one robot keeps only its entries and next checks', async () => {
  const r = await ask('assess_task_feasibility', { task: 'industrial inspection rounds', robot: 'ANYmal X' });
  assert.deepEqual(r.candidates.map((c) => c.id), ['cap-anymal-x-inspection-rounds']);
  assert.ok(r.next_checks.every((c) => c.closes.every((u) => u.startsWith('unk-anymal-'))));
  const other = await ask('assess_task_feasibility', { task: 'container unloading', robot: 'Spot' });
  assert.equal(other.candidates.length, 0);
  assert.ok(other.gaps.some((g) => g.code === 'robot_not_documented_for_task'));
});

test('Orbit is documented for Spot only: actions and observations stay apart and nothing passes to ANYmal', async () => {
  const spot = await ask('check_agent_compatibility', { interface: 'orbit', robot: 'Spot' });
  assert.equal(spot.status, 'documented_by_provider');
  assert.equal(spot.compatibility_established, false);
  const [c] = spot.checks;
  assert.ok(c.actions.length && c.observations.length);
  assert.equal(c.permission.status, 'not_established');
  assert.equal(c.enabled_version.status, 'not_established');
  assert.ok(c.records.some((l) => l.role === 'offer_inclusion_unknown'));
  const anymal = await ask('check_agent_compatibility', { interface: 'orbit', robot: 'other_robot_model:OR-M-ANYBOTICS-ANYMAL-X' });
  assert.equal(anymal.status, 'not_documented');
  assert.deepEqual(anymal.gaps.map((g) => g.code), ['robot_outside_documented_scope']);
  assert.equal((await ask('check_agent_compatibility', { interface: 'spot-sdk-gemini', robot: 'Spot' })).status, 'experimental_only');
});

test('MHS: a proof of concept without a robot model; its profile resolves once the software atlas publishes it', async () => {
  const r = await ask('check_agent_compatibility', { interface: 'mhs', robot: 'other_robot_model:OR-M-UR20' });
  assert.equal(r.status, 'model_not_identified_by_source');
  const c = capability(relations(), 'cap-mhs-multi-cobot');
  assert.deepEqual([...c.robot_scope.refs, ...c.robot_scope.names], []);
  for (const topic of ['availability', 'version', 'reliability', 'safety', 'licence']) assert.ok(c.unknowns.some((u) => u.topic === topic), topic);
  assert.equal(c.claims.find((k) => k.id === 'clm-mhs-open-source-plan').kind, 'plan');
  const ref = c.refs[0];
  assert.equal(ref.pending, false);
  assert.equal(linkState({ software: { profiles: [] } }, ref).state, 'missing');
  assert.equal(linkState({ software: { profiles: [] } }, { ...ref, pending: true }).state, 'pending_publication');
  const profile = { id: 'model-hardware-standard', name: 'MHS fixture', provider: 'Fixture', version_scope: 'Fixture', reviewed_at: ref.reviewed, sources: [], facts: { requirements: [], license: [], limitations: [] } };
  assert.equal(linkState({ software: { profiles: [profile] } }, ref).state, 'resolved');
  assert.equal(linkState({ software: { profiles: [{ ...profile, reviewed_at: '2027-01-01' }] } }, ref).state, 'changed_since_review');
});

test('MHS by manufacturer: the exact maker of a scope without models is a question about the maker, never one of its models', async () => {
  for (const robot of ['Universal Robots', 'universal robots', 'Universal Robots cobots', 'cobots de Universal Robots']) {
    const r = await ask('check_agent_compatibility', { interface: 'mhs', robot });
    assert.equal(r.status, 'model_not_identified_by_source', robot);
    assert.equal(r.compatibility_established, false);
    assert.deepEqual(r.robot, { ref: null, name: null, manufacturer: 'Universal Robots', query_level: 'manufacturer' });
    assert.match(r.checks[0].documented_scope_note, /does not transfer to any specific model/);
    assert.ok(r.gaps.some((g) => g.unknown_id === 'unk-mhs-robot-models'));
  }
  assert.equal((await ask('check_agent_compatibility', { interface: 'orbit', robot: 'Universal Robots' })).status, 'not_documented');
  // Not a maker of a scope without models, not an exact phrase, or not a compatibility check.
  for (const robot of ['Boston Dynamics', 'Universal', 'Universal Robots UR5e', 'cobots']) await refused('check_agent_compatibility', { interface: 'mhs', robot }, 'unsupported_robot');
  await refused('find_capabilities', { robot: 'Universal Robots' }, 'unsupported_robot');
  await refused('assess_task_feasibility', { task: 'multi cobot coordination', robot: 'Universal Robots' }, 'unsupported_robot');
});

test('detail: the two long answers are brief by default and full on request; the other operations do not take it', async () => {
  const run = (op, params) => capabilityAnswer(site(), op, params);
  for (const [op, params] of [['find_capabilities', {}], ['assess_task_feasibility', { task: 'industrial inspection rounds', territory: 'ES' }]]) {
    const byDefault = await run(op, params);
    const brief = await run(op, { ...params, detail: 'brief' });
    const full = await run(op, { ...params, detail: 'full' });
    assert.equal(byDefault.detail, 'brief');
    assert.deepEqual({ ...brief, request: null }, { ...byDefault, request: null });
    assert.equal(full.detail, undefined);
    assert.ok(full.snapshot.contract);
    assert.ok(JSON.stringify(byDefault).length < JSON.stringify(full).length, op);
    for (const detail of ['long', 'FULL', '', ' ']) await refused(op, { ...params, detail }, 'invalid_parameter');
  }
  await refused('check_agent_compatibility', { interface: 'mhs', robot: 'Universal Robots', detail: 'full' }, 'unsupported_parameter');
  await refused('get_capability_history', { capability: 'cap-mhs-multi-cobot', detail: 'brief' }, 'unsupported_parameter');
  await refused('get_relevant_changes', { since: '2026-12-01', detail: 'full' }, 'unsupported_parameter');
});

test('container unloading: Haldensleben evidence, its plan and its old figure stay apart from the next-generation claim', async () => {
  const r = await ask('assess_task_feasibility', { task: 'descarga de contenedores' });
  const site1 = r.candidates.find((c) => c.id === 'cap-stretch-container-unloading');
  const next = r.candidates.find((c) => c.id === 'cap-stretch-next-gen-upgrades');
  assert.equal(site1.evidence_stage.id, 'reported_operation');
  assert.equal(next.evidence_stage.id, 'announced');
  assert.deepEqual(next.records, []);
  assert.equal(site1.claims.find((k) => k.id === 'clm-stretch-plan').kind, 'plan');
  assert.equal(site1.claims.find((k) => k.id === 'clm-stretch-figure').kind, 'historical_figure');
  assert.match(site1.claims.find((k) => k.id === 'clm-stretch-figure').text, /550 packages per hour per robot.*cannot be multiplied/);
  assert.match(site1.claims.find((k) => k.id === 'clm-stretch-operation').text, /three Stretch robots.*generation is unspecified/);
  // A statement resting on the direct confirmation says that readers cannot open it.
  for (const id of ['clm-stretch-operation', 'clm-stretch-plan', 'clm-stretch-figure']) assert.match(site1.claims.find((k) => k.id === id).text, /not publicly accessible/, id);
  assert.ok(site1.records.some((l) => l.ref === 'other_robot_case:OR-C-OTTO-GROUP-HALDENSLEBEN-STRETCH' && l.record));
  assert.deepEqual(r.offers, []);
  assert.ok(r.gaps.some((g) => g.code === 'no_linked_offer'));
  for (const id of ['unk-stretch-transfer', 'unk-stretch-economics']) assert.ok(r.gaps.some((g) => g.unknown_id === id), id);
});

test('unsupported requests are typed errors, never a guess', async () => {
  await refused('rank_robots', {}, 'unsupported_operation');
  await refused('find_capabilities', { q: 'robots' }, 'unsupported_parameter');
  await refused('find_capabilities', { territory: 'ES' }, 'unsupported_parameter');
  await refused('find_capabilities', { robot: '' }, 'invalid_parameter');
  await refused('check_agent_compatibility', { interface: 'orbit' }, 'missing_parameter');
  await refused('assess_task_feasibility', { task: 'inspection' }, 'unsupported_task');
  await refused('assess_task_feasibility', { task: 'paletizado robotizado' }, 'task_not_covered');
  await refused('assess_task_feasibility', { task: 'container unloading', territory: 'ZZ' }, 'invalid_parameter');
  await refused('find_capabilities', { interface: 'ros' }, 'unsupported_interface');
  await refused('find_capabilities', { robot: 'ANYmal' }, 'unsupported_robot');
  await refused('find_capabilities', { robot: 'G1' }, 'unsupported_robot');
  await refused('find_capabilities', { robot: 'other_robot_model:OR-M-DOES-NOT-EXIST' }, 'not_found');
  await refused('get_capability_history', { capability: 'cap-does-not-exist' }, 'not_found');
  await refused('get_relevant_changes', { since: '2026-02-30' }, 'invalid_parameter');
});

test('baseline claims are history; only a dated entry in updates is a product update', async () => {
  const before = await ask('get_relevant_changes', { since: '2026-12-01', capability: 'cap-mhs-multi-cobot' });
  assert.deepEqual(before.product_updates, relations().updates.filter((u) => u.capability_ids.includes('cap-mhs-multi-cobot')));
  assert.ok(before.baseline_history.claims_dated_since.some((k) => k.claim_id === 'clm-mhs-arm'));

  const f = relations();
  f.updates = [{ id: 'upd-fixture', kind: 'new_evidence', capability_ids: ['cap-mhs-multi-cobot'], claim_ids: ['clm-mhs-arm'], summary: 'Fixture.', first_published_at: '2026-12-20T10:00:00Z' }];
  const fetcher = site({ [CAPABILITIES_PATH]: f });
  const ids = async (since) => (await ask('get_relevant_changes', { since }, fetcher)).product_updates.map((u) => u.id);
  assert.deepEqual(await ids('2026-12-20'), ['upd-fixture']);
  assert.deepEqual(await ids('2026-12-21'), []);
  const h = await ask('get_capability_history', { capability: 'cap-mhs-multi-cobot' }, fetcher);
  assert.ok(!h.baseline.claims.some((k) => k.claim_id === 'clm-mhs-arm'));
  assert.deepEqual(h.product_updates[0].claims.map((k) => k.claim_id), ['clm-mhs-arm']);
  const dates = h.baseline.claims.map((k) => k.date);
  assert.deepEqual(dates, [...dates].sort());
});

test('snapshots: only the needed files are read, a changed or missing record is reported, an unavailable one fails closed', async () => {
  const reads = [];
  await ask('get_capability_history', { capability: 'cap-unitree-robotskills' }, site({}, reads));
  assert.deepEqual(reads, [CAPABILITIES_PATH, SOFTWARE]);
  for (const path of [CAPABILITIES_PATH, OFFERS, ROBOTS]) await assert.rejects(ask('assess_task_feasibility', { task: 'industrial inspection rounds' }, site({ [path]: null })), (e) => e.status === 503 && e.code === 'atlas_unavailable', path);
  const invalid = relations(); invalid.private_note = 'must never leak';
  await assert.rejects(ask('find_capabilities', {}, site({ [CAPABILITIES_PATH]: invalid })), (e) => e.status === 503);

  const f = relations();
  capability(f, 'cap-spot-gemini-demo').refs[0].reviewed = '2026-01-01';
  const r = await ask('find_capabilities', { interface: 'spot-sdk-gemini' }, site({ [CAPABILITIES_PATH]: f }));
  assert.ok(r.capabilities[0].gaps.some((g) => g.code === 'record_changed_since_review'));
  const robots = JSON.parse(published[ROBOTS]);
  const q = plan(relations(), 'find_capabilities', { interface: 'spot-sdk-gemini' });
  const lost = answer(relations(), { other_robots: { ...robots, models: robots.models.filter((m) => m.model_id !== 'OR-M-BD-SPOT') } }, q);
  assert.ok(lost.capabilities[0].gaps.some((g) => g.code === 'record_missing'));
});

test('HTTP and the official MCP client give the same answers and errors, without an account', async () => {
  const ctx = await setup();
  for (const [path, body] of Object.entries(published)) ctx.publicFiles.set(path, body);
  const described = await (await ctx.call('GET', '/v1/capabilities')).json();
  assert.deepEqual(described.operations.map((o) => o.op), Object.keys(OPERATIONS));
  const client = new Client({ name: 'capabilities-contract-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: Object.fromEntries(new Headers(init.headers)) }) }));
  const http = (args) => ctx.call('GET', `/v1/capabilities?${new URLSearchParams(args)}`);
  const tool = (args) => client.callTool({ name: 'robot_capabilities', arguments: args });
  try {
    for (const args of [
      { op: 'find_capabilities', task: 'robot skill development' },
      { op: 'find_capabilities', interface: 'mhs', detail: 'full' },
      { op: 'check_agent_compatibility', interface: 'orbit', robot: 'Spot' },
      { op: 'check_agent_compatibility', interface: 'mhs', robot: 'Universal Robots' },
      { op: 'get_capability_history', capability: 'cap-mhs-multi-cobot' },
      { op: 'assess_task_feasibility', task: 'industrial inspection rounds', territory: 'ES' },
      { op: 'assess_task_feasibility', task: 'industrial inspection rounds', territory: 'ES', detail: 'full' },
      { op: 'get_relevant_changes', since: '2026-12-01' },
    ]) {
      const r = await http(args);
      assert.equal(r.status, 200, args.op);
      assert.deepEqual(parse(await tool(args)), await r.json(), args.op);
    }
    for (const [args, status] of [[{ op: 'assess_task_feasibility', task: 'inspection' }, 400], [{ op: 'assess_task_feasibility', task: 'machine tending' }, 404]]) {
      const r = await http(args);
      assert.equal(r.status, status);
      const t = await tool(args);
      assert.equal(t.isError, true);
      assert.deepEqual(parse(t), await r.json());
    }
    // Wrong detail values and unknown arguments are refused on both sides.
    for (const args of [{ op: 'find_capabilities', detail: 'long' }, { op: 'find_capabilities', details: 'full' }, { op: 'get_capability_history', capability: 'cap-mhs-multi-cobot', detail: 'full' }]) {
      assert.equal((await http(args)).status, 400, JSON.stringify(args));
      assert.equal((await tool(args)).isError, true, JSON.stringify(args));
    }
    assert.equal((await ctx.call('GET', '/v1/capabilities?op=find_capabilities&detail=full&detail=brief')).status, 400);
    assert.equal((await ctx.call('GET', '/v1/capabilities?op=find_capabilities&task=a&task=b')).status, 400);
    assert.equal((await ctx.call('GET', '/v1/capabilities', { token: 'bad-fixture-token' })).status, 401);
    ctx.publicFiles.delete(CAPABILITIES_PATH);
    assert.equal((await http({ op: 'find_capabilities' })).status, 503);
    assert.deepEqual(parse(await tool({ op: 'find_capabilities' })), { error: 'atlas_unavailable' });
  } finally { await client.close(); }
});
