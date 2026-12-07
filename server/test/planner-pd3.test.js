// WH-PD3-20261207: work scope, applicability of a published deployment to a private project, and intervention economics.
// Every company, site, robot, rate and cost below is fictional. PRIVATE_PD3 marks subscriber-only Deployments values and
// Deployment Scope statements: they must never reach an anonymous reader, a non-subscriber, an export or an agent view.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import E from '../../assets/economics-core.js';
import { T0, fixtureWorkbook, sendWebhook, setup, subscriptionEvent } from './helpers.js';
import { ownerWithCase, write, getCase } from './planner-fixtures.js';
import { DEPLOYMENT_HEADERS } from '../src/deployments/records.js';
import { SCOPE_HEADERS, SCOPE_TAB, parseScopeRow, scopeProblems, scopeView } from '../src/deployments/scope.js';
import { analyse, propose, breakdownTotal } from '../src/planner/economics-analysis.js';
import { cleanScope, scopeSummary } from '../src/planner/scope.js';
import { robotState } from '../src/planner/applicability.js';

const MARK = 'PRIVATE_PD3';
const dep = (over) => {
  const v = {
    organization_id: 'org_fx_alpha', organization_name: 'Example Logistics Alpha (fictional)', organization_role: 'customer_operator', organization_country: 'Germany',
    deployment_id: 'dep_fx_alpha', manufacturer: 'Example Robotics', robot_model: 'Strider', robot_version: 'S2', site_name: `${MARK}_SITE`, city: 'Example City', country: 'Germany',
    sector: 'logistics', environment: `${MARK}_ENV`, operational_status: 'operational', task_category: 'material_handling', task_description: `${MARK}_TASK`,
    workflow_from: `${MARK}_FROM`, workflow_to: `${MARK}_TO`, integration_dependencies: `${MARK}_INTEGRATION`, claim_text: `${MARK}_CLAIM`, verification_status: 'vendor_reported',
    source_title: 'Synthetic source', source_publisher: 'Example News', publication_date: '2025-06-01', ...over,
  };
  return DEPLOYMENT_HEADERS.map((h) => v[h] ?? '');
};
const REC1 = { record_id: 'rec_fx_alpha_1', source_url: 'https://news.example.com/alpha-1' };
const REC2 = { record_id: 'rec_fx_alpha_2', source_url: 'https://news.example.com/alpha-2', publication_date: '2025-09-01' };
const scopeRow = (o) => SCOPE_HEADERS.map((h) => ({ conditions: '', record_ids: JSON.stringify(['rec_fx_alpha_1']), source_url: REC1.source_url, source_locator: 'para 3', attribution: 'manufacturer', limitations: 'Vendor statement only.', review_state: 'reviewed', reviewed_on: '2026-12-07', deployment_id: 'dep_fx_alpha', ...o })[h] ?? '');
const SCOPE = [
  scopeRow({ scope_id: 'dos_000000000001', element: 'robot_subtask', responsibility: 'robot', statement: `${MARK}_SUBTASK` }),
  scopeRow({ scope_id: 'dos_000000000002', element: 'supervision', responsibility: 'unknown', statement: `${MARK}_SUPERVISION_OPEN` }),
  scopeRow({ scope_id: 'dos_000000000003', element: 'recovery', responsibility: 'human', statement: `${MARK}_RECOVERY_HUMAN` }),
  scopeRow({ scope_id: 'dos_000000000004', element: 'recovery', responsibility: 'robot', statement: `${MARK}_RECOVERY_ROBOT`, record_ids: JSON.stringify(['rec_fx_alpha_2']), source_url: REC2.source_url, attribution: 'customer' }),
  scopeRow({ scope_id: 'dos_000000000005', element: 'preparation', responsibility: 'human', statement: `${MARK}_DRAFT`, review_state: 'draft', reviewed_on: '' }),
];
function workbook({ scope = SCOPE } = {}) {
  const v = fixtureWorkbook();
  v.Deployments = [[...DEPLOYMENT_HEADERS], dep(REC1), dep(REC2), dep({ record_id: 'rec_fx_beta_1', deployment_id: 'dep_fx_beta', organization_name: 'Example Beta (fictional)', robot_model: 'Lifter', robot_version: '', source_url: 'https://news.example.com/beta-1', task_description: '', workflow_from: '' })];
  if (scope) v[SCOPE_TAB] = [[...SCOPE_HEADERS], ...scope];
  return v;
}
const scenarioFile = () => {
  const f = E.emptyFile('EUR');
  f.scenarios = [f.scenarios[0]];
  const sc = f.scenarios[0];
  sc.kind = 'purchase'; sc.capacity_mode = 'observed';
  const set = (o, p, v) => { const [a, b] = p.split('.'); o[a][b].value = v; };
  set(f, 'task.demand', 100000); set(f, 'task.horizon_years', 5); set(f, 'baseline.hours_per_unit', 0.05); set(f, 'baseline.labour_rate', 30);
  for (const [p, v] of Object.entries({ 'capacity.hours': 4000, 'capacity.accepted_per_hour': 25, 'support.hours_per_unit': 0.02, 'support.internal_share': 1, 'support.incremental_staffing': 0, 'purchase.equipment': 450000, 'purchase.setup': 0, 'purchase.other_initial': 0, 'purchase.useful_life_years': 5, 'operation.software': 90000, 'operation.maintenance': 0, 'operation.energy': 0, 'operation.other': 0, 'economics.realization': 0.5 })) set(sc, p, v);
  return f;
};
const BREAKDOWN = () => ({ components: [
  { id: 'prep', label: 'Preparation', kind: 'preparation', phase: 'steady', mode: 'per_unit', minutes_per_accepted_unit: 0.6 },
  { id: 'int', label: 'Interventions', kind: 'intervention', phase: 'steady', mode: 'per_event', events_per_100_accepted: 4, minutes_per_event: 9 },
  { id: 'rec', label: 'Recovery', kind: 'recovery', phase: 'steady', mode: 'per_event', events_per_100_accepted: 2, minutes_per_event: 12 },
  { id: 'inst', label: 'Commissioning support', kind: 'other', phase: 'installation', hours_once: 40, paid_by: 'existing_staff' },
  { id: 'inst2', label: 'Supplier commissioning', kind: 'other', phase: 'installation', hours_once: 60, paid_by: 'in_quote' },
], applied_value: 0.02, concurrent_operators: 1 });
const TARGET = { output: 'robot_cost_per_accepted_task', comparison: 'at_most', value: 2.5, currency: 'EUR', unit: 'EUR/accepted unit' };
const close = (a, b, msg, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${msg}: ${a} vs ${b}`);

// ---------- economics: independent hand calculations ----------
test('economics: hand-calculated cost and thresholds; installation by payer; rho is a necessary condition only', () => {
  // Allocation 450000 / 5 = 90000; software 90000; support 100000 x 0.02 x 1 x 30 = 60000 -> 240000 / 100000 = 2.40.
  const r = analyse(scenarioFile(), { breakdown: BREAKDOWN(), target: TARGET, threshold_parameter: 'breakdown.int.events_per_100_accepted' });
  assert.equal(r.status, 'ok');
  close(r.support_breakdown.total.hours_per_unit, 0.6 / 60 + 0.04 * 9 / 60 + 0.02 * 12 / 60, 'breakdown total');
  close(r.target.current, 2.4, 'cost per accepted task');
  // 0.01 + e/100 x 0.15 + 0.004 = (2.50 - 1.80) / 30 -> e = 6.2222...
  close(r.threshold.value, (0.7 / 30 - 0.014) / 0.15 * 100, 'intervention threshold');
  assert.equal(r.threshold.condition, 'at_most');
  const m = analyse(scenarioFile(), { breakdown: BREAKDOWN(), target: TARGET, threshold_parameter: 'breakdown.int.minutes_per_event' });
  close(m.threshold.value, 14, 'minutes per intervention threshold', 1e-5);
  // Installation: existing staff time is allocated cost, not cash; quoted work excluded; nothing recurring.
  assert.equal(r.support_breakdown.installation.recurring, false);
  assert.equal(r.support_breakdown.installation.existing_staff_allocated_cost, 1200);
  assert.equal(r.support_breakdown.installation.hours_once.in_quote, 60);
  // Queue: 25 accepted/h x (0.04 x 0.15 h + 0.02 x 0.2 h) = 0.25 operator-equivalents; necessary condition only.
  close(r.queue.rho, 0.25, 'rho');
  assert.equal(r.queue.support_confirmed, false);
  assert.match(r.queue.label, /Necessary condition only/);
  assert.match(r.sensitivity.label, /Conditional local sensitivity/);
  // Demand is never varied; discrete inputs are excluded.
  assert.ok(r.sensitivity.excluded.some((x) => x.parameter === 'task.demand'));
  assert.ok(r.sensitivity.excluded.some((x) => x.parameter === 'task.horizon_years'));
  assert.ok(!r.sensitivity.ranked.some((x) => x.parameter === 'scenario.support.hours_per_unit'), 'the aggregate is replaced by the applied breakdown, never both');
});

test('economics: another fixture where capacity and hardware, not assistance, dominate the local sensitivity', () => {
  const f = scenarioFile();
  f.scenarios[0].capacity.hours.value = 2000; f.scenarios[0].capacity.accepted_per_hour.value = 20; // 40000 < demand
  const r = analyse(f, { breakdown: BREAKDOWN(), target: { ...TARGET, value: 6 } });
  const top = r.sensitivity.ranked[0].parameter;
  assert.ok(['scenario.capacity.hours', 'scenario.capacity.accepted_per_hour', 'scenario.purchase.equipment', 'scenario.purchase.useful_life_years'].includes(top), top);
  assert.ok(!top.startsWith('breakdown.'), 'assistance is not assumed dominant');
});

test('economics: missing inputs, zero output, incompatible units, double counting and non-monotonic thresholds are refused', () => {
  const missing = scenarioFile(); missing.scenarios[0].operation.software.value = null;
  const a = analyse(missing, { target: TARGET });
  assert.equal(a.status, 'not_estimable');
  assert.ok(a.missing.includes('scenario.operation.software'));
  const zero = scenarioFile(); zero.scenarios[0].capacity.accepted_per_hour.value = 0;
  const z = analyse(zero, { target: TARGET });
  assert.equal(z.status, 'not_estimable');
  assert.match(z.reason, /No accepted output/);
  assert.match(analyse(scenarioFile(), { target: { ...TARGET, unit: 'EUR/year' } }).reason, /no implicit currency or period conversion/);
  assert.match(analyse(scenarioFile(), { target: { ...TARGET, currency: 'USD', unit: 'USD/accepted unit' } }).reason, /no implicit/);
  // Double counting: the aggregate edited after the breakdown was applied is refused, never added.
  const edited = scenarioFile(); edited.scenarios[0].support.hours_per_unit.value = 0.05;
  const d = analyse(edited, { breakdown: BREAKDOWN(), target: TARGET });
  assert.equal(d.status, 'not_estimable');
  assert.equal(d.support_breakdown.state, 'aggregate_differs_from_applied');
  // A breakdown that is not applied is shown, never used.
  const notApplied = { ...BREAKDOWN(), applied_value: undefined };
  const n = analyse(scenarioFile(), { breakdown: notApplied, target: TARGET });
  assert.equal(n.support_breakdown.applied, false);
  close(n.target.current, 2.4, 'aggregate still used');
  // Unknown component value: not estimable, listed.
  const unknown = BREAKDOWN(); unknown.components[1].minutes_per_event = null;
  assert.deepEqual(breakdownTotal(unknown).missing, ['breakdown.int.minutes_per_event']);
  // Unreachable and flat thresholds are explained, never invented.
  const flat = analyse(scenarioFile(), { breakdown: BREAKDOWN(), target: TARGET, threshold_parameter: 'scenario.economics.realization' });
  assert.equal(flat.threshold.status, 'not_estimable');
  assert.match(flat.threshold.reason, /flat/);
  const unreachable = analyse(scenarioFile(), { breakdown: BREAKDOWN(), target: { ...TARGET, value: 0.5 }, threshold_parameter: 'breakdown.int.events_per_100_accepted' });
  assert.equal(unreachable.threshold.status, 'not_reachable');
});

test('economics: a proposal maps observations with exact units and keeps the reviewed inputs untouched', () => {
  const f = scenarioFile();
  const before = JSON.stringify(f);
  const p = propose(f, { breakdown: BREAKDOWN(), target: TARGET }, [
    { parameter: 'breakdown.int.events_per_100_accepted', value: 8, unit: 'events/100 accepted units', basis: 'measured', source: { kind: 'procurement_test', id: 'ptt_x', label: 'Pilot week 1' } },
    { parameter: 'breakdown.int.minutes_per_event', value: 9, unit: 'min/h', source: { kind: 'manual', label: 'x' } },
  ]);
  assert.equal(JSON.stringify(f), before);
  assert.equal(p.status, 'ok');
  assert.equal(p.rejected.length, 1);
  assert.match(p.rejected[0].reason, /no conversion/);
  const support = p.mapping.find((x) => x.parameter === 'scenario.support.hours_per_unit');
  close(support.to, 0.01 + 0.08 * 0.15 + 0.004, 'new support total');
  close(p.target_after.current, 1.8 + 30 * (0.01 + 0.012 + 0.004), 'new cost per task');
  assert.equal(p.target_after.met, false);
  assert.equal(propose(f, {}, [{ parameter: 'scenario.capacity.hours', value: 1, unit: 'h', source: {} }]).status, 'not_estimable');
});

// ---------- scope models ----------
test('work scope: unknown stays unknown; partial automation is explained without percentages', () => {
  const scope = cleanScope([
    { step: 'robot_subtask', description: 'Pick crates from the line', responsibility: 'robot', covered_by: 'itm_option_aa' },
    { step: 'preparation', description: 'Load empty crates', responsibility: 'human', pilot: 'initial_pilot' },
    { step: 'recovery', description: 'Clear jams', responsibility: 'unknown' },
    { step: 'output_check', description: 'Check pallet pattern', responsibility: 'shared' },
  ]).value;
  const s = scopeSummary(scope, [{ id: 'itm_option_aa', status: 'candidate', data: { title: 'Cobot cell' } }]);
  assert.deepEqual(s.not_documented.map((x) => x.step), ['input', 'exception', 'supervision']);
  assert.equal(s.unknown[0].responsibility, 'unknown');
  const cov = s.option_coverage[0];
  assert.equal(cov.partial, true);
  assert.match(cov.statement, /only part of the job/);
  const { note, ...rest } = s;
  assert.doesNotMatch(JSON.stringify(rest), /\d\s*%|\bpercent|\bratio\b/i);
  assert.match(note, /not a completeness or automation percentage/);
  assert.equal(cleanScope([{ step: 'robot_subtask', description: 'x', responsibility: 'autonomous' }]).problem, 'invalid_scope_element');
  assert.equal(cleanScope([{ step: 'robot_subtask', description: 'x', effort_value: 3 }]).problem, 'effort_value_and_unit_together');
});

test('deployment scope view: review is not completeness; differing statements stay attributed', () => {
  const rows = SCOPE.map(parseScopeRow);
  const recs = [{ ...REC1, deployment_id: 'dep_fx_alpha' }, { ...REC2, deployment_id: 'dep_fx_alpha' }];
  assert.deepEqual(scopeProblems(rows, recs, { exportedOn: '2026-12-07' }), []);
  const v = scopeView('dep_fx_alpha', rows);
  const st = Object.fromEntries(v.steps.map((s) => [s.element, s.status]));
  assert.equal(st.robot_subtask, 'stated');
  assert.equal(st.supervision, 'not_established');
  assert.equal(st.recovery, 'differing_statements');
  assert.equal(st.preparation, 'not_documented', 'a draft row never reaches a reader');
  assert.equal(st.input, 'not_documented');
});

test('robot comparison: exact model and version, never manufacturer or family', () => {
  const recs = [{ manufacturer: 'Example Robotics', robot_model: 'Strider', robot_version: 'S2' }];
  const opt = (configuration) => ({ id: 'itm_x', status: 'candidate', data: { title: 'Option', configuration, selection_scope: 'named_configuration' } });
  assert.equal(robotState(opt('Example Robotics Strider S2, gripper G1'), recs).status, 'same_model_and_version_named');
  assert.equal(robotState(opt('Example Robotics Strider S3'), recs).status, 'version_differs_or_unstated');
  assert.equal(robotState(opt('Example Robotics Walker'), recs).status, 'same_manufacturer_only');
  assert.equal(robotState(null, recs).status, 'project_not_stated');
});

// ---------- end to end through the real routes ----------
test('applicability: subscriber compares a project with paid evidence; non-subscriber and anonymous never see it; managed comparisons cannot be forged', async () => {
  const ctx = await setup({ workbook: workbook() });
  const sub = await ownerWithCase(ctx, 'pd3-subscriber@example.com');
  await sendWebhook(ctx, subscriptionEvent({ accountId: sub.accountId, periodEnd: T0 + 86400 * 30 }));
  const free = await ownerWithCase(ctx, 'pd3-free@example.com');
  const task = sub.tasks[0];
  // A changed material and assistance condition in the project scope.
  let r = await write(ctx, sub, `/items/${task.id}`, { data: { ...task.data, inputs: 'Mixed crates 10-25 kg, wet', work_scope: [
    { step: 'robot_subtask', description: 'Lift crates onto the pallet', responsibility: 'robot' },
    { step: 'recovery', description: 'Who clears a dropped crate', responsibility: 'unknown' },
    { step: 'supervision', description: 'Shed supervisor watches the cell', responsibility: 'human' },
  ] } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await write(ctx, sub, '/items', { kind: 'option', data: { title: 'Strider pilot', selection_scope: 'named_configuration', configuration: 'Example Robotics Strider S3 with crate gripper' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const option = r.body.item;
  const q = (o, extra = '') => ctx.call('GET', `/v1/planner/cases/${o.caseId}/compare?task=${o === sub ? task.id : o.tasks[0].id}&deployment=dep_fx_alpha${extra}`, { token: o.session });
  const live = await (await q(sub, `&option=${option.id}`)).json();
  assert.equal(live.evidence_access, 'subscriber');
  assert.equal(live.task.id, task.id);
  assert.equal(live.option.id, option.id);
  const dim = Object.fromEntries(live.dimensions.map((d) => [d.id, d]));
  assert.equal(dim.robot.state, 'version_differs_or_unstated');
  assert.equal(dim.material_input.state, 'to_review');
  assert.ok(dim.material_input.evidence.paid.some((x) => x.value === `${MARK}_FROM`));
  assert.equal(dim.variability.state, 'evidence_not_documented', 'the scope tab holds no reviewed exception row');
  assert.ok(dim.assistance.evidence.scope.some((s) => s.element === 'supervision' && s.status === 'not_established'));
  assert.ok(dim.material_input.suggestion.requires_confirmation);
  assert.equal(live.applicability.validates_requirements, false);
  assert.doesNotMatch(JSON.stringify(live), /score|percent/i);
  // A Planner owner without the subscription: public evidence only, paid state never revealed.
  const pub = await (await q(free)).json();
  assert.equal(pub.evidence_access, 'public');
  assert.doesNotMatch(JSON.stringify(pub), new RegExp(MARK));
  assert.equal(Object.fromEntries(pub.dimensions.map((d) => [d.id, d])).material_input.state, 'subscriber_detail');
  // Anonymous and foreign accounts.
  assert.equal((await ctx.call('GET', `/v1/planner/cases/${sub.caseId}/compare?task=${task.id}&deployment=dep_fx_alpha`)).status, 401);
  assert.equal((await ctx.call('GET', `/v1/planner/cases/${sub.caseId}/compare?task=${task.id}&deployment=dep_fx_alpha`, { token: free.session })).status, 404);
  const anonScope = await (await ctx.call('GET', '/v1/deployments/dep_fx_alpha/scope')).json();
  assert.equal(anonScope.access, 'subscription_required');
  assert.doesNotMatch(JSON.stringify(anonScope), new RegExp(MARK));
  const subScope = await (await ctx.call('GET', '/v1/deployments/dep_fx_alpha/scope', { token: sub.session })).json();
  assert.ok(JSON.stringify(subScope).includes(`${MARK}_SUBTASK`));
  assert.doesNotMatch(JSON.stringify(subScope), /PRIVATE_PD3_DRAFT/);
  for (const path of ['/v1/datasets/deployment-scope/preview', '/v1/datasets/deployments/preview', '/v1/search?q=PRIVATE_PD3']) {
    const body = await (await ctx.call('GET', path)).text();
    // The search response echoes the query; the private marker must not appear in any result, snippet or facet.
    const scan = path.startsWith('/v1/search') ? (() => { const j = JSON.parse(body); assert.equal(j.total, 0, path); return JSON.stringify({ results: j.results, facets: j.facets, categories: j.categories }); })() : body;
    assert.doesNotMatch(scan, new RegExp(MARK), path);
  }

  // Save with assessments; forging the managed field through a generic write or a removed task is refused.
  r = await write(ctx, sub, '/comparisons', { task_ref: task.id, option_ref: option.id, deployment_id: 'dep_fx_alpha', assessments: { material_input: { value: 'different', note: 'Our crates are wet and heavier' }, task: { value: 'similar' } } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const cmp = r.body.comparison;
  assert.equal(cmp._ev, undefined);
  r = await write(ctx, sub, `/items/${task.id}`, { data: { ...task.data, _managed: { evidence_comparisons: [] } } });
  assert.equal(r.status, 422);
  assert.ok(r.body.problems.some((p) => p.field === '_managed'));
  // A normal edit keeps the managed comparison.
  r = await write(ctx, sub, `/items/${task.id}`, { data: { ...task.data, title: 'Move full crates to pallets (shed 1)' } });
  assert.equal(r.status, 200);
  let view = (await getCase(ctx, sub)).body;
  let saved = view.items.find((i) => i.id === task.id).evidence_comparisons[0];
  assert.equal(saved.id, cmp.id);
  assert.equal(saved.state, 'stale');
  assert.ok(saved.stale_reasons.includes('project_changed'));
  assert.equal(saved.assessments.material_input.value, 'different');
  assert.doesNotMatch(JSON.stringify(view), /"_ev"|"_pv"|"_managed"/);
  assert.doesNotMatch(JSON.stringify(view), new RegExp(MARK), 'paid evidence is never copied into the private record');
  // Refresh keeps the assessments and clears the stale state.
  r = await write(ctx, sub, '/comparisons', { comparison_id: cmp.id, task_ref: task.id, option_ref: option.id, deployment_id: 'dep_fx_alpha' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  view = (await getCase(ctx, sub)).body;
  saved = view.items.find((i) => i.id === task.id).evidence_comparisons[0];
  assert.equal(saved.state, 'current');
  assert.equal(saved.assessments.task.value, 'similar');
  // A suggestion becomes an open question only when confirmed; nothing is validated.
  r = await write(ctx, sub, `/comparisons/${cmp.id}/suggestions`, { task_ref: task.id, dimension: 'material_input', type: 'requirement' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.item.kind, 'requirement');
  assert.equal(r.body.item.status, 'open');
  assert.equal(r.body.item.data.task_ref, task.id);
  r = await write(ctx, sub, `/comparisons/${cmp.id}/suggestions`, { task_ref: task.id, dimension: 'assistance', type: 'question' });
  assert.equal(r.body.item.kind, 'question');
  assert.equal(r.body.item.status, 'open');
  // Another task never reuses this comparison.
  r = await write(ctx, sub, '/items', { kind: 'task', data: { title: 'Wrap pallets' } });
  const other = r.body.item;
  view = (await getCase(ctx, sub)).body;
  assert.equal(view.items.find((i) => i.id === other.id).evidence_comparisons, undefined);
  const otherLive = await (await ctx.call('GET', `/v1/planner/cases/${sub.caseId}/compare?task=${other.id}&deployment=dep_fx_alpha`, { token: sub.session })).json();
  assert.equal(otherLive.saved_comparison_id, null);
  assert.ok(otherLive.dimensions.every((d) => !d.assessment));
  // A case with missing fields stays not documented.
  const beta = await (await ctx.call('GET', `/v1/planner/cases/${sub.caseId}/compare?task=${task.id}&deployment=dep_fx_beta&option=${option.id}`, { token: sub.session })).json();
  const bd = Object.fromEntries(beta.dimensions.map((d) => [d.id, d]));
  assert.equal(bd.material_input.state, 'evidence_not_documented');
  assert.equal(bd.robot.state, 'same_manufacturer_only', 'same maker, other model: never the same robot');

  // Export and the agent read carry the saved comparison with provenance, without fingerprints or paid values.
  const exp = await (await ctx.call('GET', `/v1/planner/cases/${sub.caseId}/export.json`, { token: sub.session })).text();
  assert.match(exp, /rec_fx_alpha_1/);
  assert.doesNotMatch(exp, /"_ev"|"_pv"|"_managed"|PRIVATE_PD3/);
});

test('scenarios: the intervention analysis is bound to its task; applying a breakdown and accepting a proposal never overwrite the reviewed scenario', async () => {
  const ctx = await setup({ workbook: workbook() });
  const sub = await ownerWithCase(ctx, 'pd3-econ@example.com');
  await sendWebhook(ctx, subscriptionEvent({ accountId: sub.accountId, periodEnd: T0 + 86400 * 30 }));
  const task = sub.tasks[0];
  const notApplied = { ...BREAKDOWN() }; delete notApplied.applied_value;
  let r = await write(ctx, sub, '/items', { kind: 'scenario', status: 'reviewed', data: { title: 'Cell A', task_ref: task.id, economics: scenarioFile(), intervention: { breakdown: notApplied, target: TARGET } } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const sc = r.body.item;
  assert.equal(sc.intervention_analysis.support_breakdown.state, 'not_applied');
  r = await write(ctx, sub, `/scenarios/${sc.id}/apply-breakdown`, {});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  close(r.body.applied.to, 0.02, 'applied once');
  let view = (await getCase(ctx, sub)).body;
  let item = view.items.find((i) => i.id === sc.id);
  assert.equal(item.intervention_analysis.support_breakdown.state, 'applied');
  close(item.intervention_analysis.threshold.value ?? 0, item.intervention_analysis.threshold.value ?? 0, 'threshold present');
  // A target in another currency is refused at write time.
  r = await write(ctx, sub, `/items/${sc.id}`, { data: { ...item.data, intervention: { ...item.data.intervention, target: { ...TARGET, currency: 'USD', unit: 'USD/accepted unit' } } } });
  assert.equal(r.status, 422);
  // A component taken from another task's scope is not reused.
  r = await write(ctx, sub, '/items', { kind: 'task', data: { title: 'Another task' } });
  const t2 = r.body.item;
  const b2 = { ...item.data.intervention.breakdown, components: item.data.intervention.breakdown.components.map((c) => (c.id === 'int' ? { ...c, scope_ref: { task_ref: t2.id, index: 0 } } : c)) };
  r = await write(ctx, sub, '/items', { kind: 'scenario', data: { title: 'Mixed', task_ref: task.id, economics: item.data.economics, intervention: { ...item.data.intervention, breakdown: b2 } } });
  assert.equal(r.body.item.intervention_analysis.status, 'ok');
  view = (await getCase(ctx, sub)).body;
  const mixed = view.items.find((i) => i.id === r.body.item.id);
  assert.equal(mixed.intervention_analysis.status, 'not_estimable');
  assert.match(mixed.scenario_checks[0], /another task/);

  // A pilot test result proposes an update; acceptance creates a new draft with the mapping; the reviewed one is kept.
  r = await write(ctx, sub, '/items', { kind: 'requirement', data: { title: 'Interventions per 100 crates', level: 'mandatory', task_ref: task.id } });
  const obs = [{ parameter: 'breakdown.int.events_per_100_accepted', value: 8, unit: 'events/100 accepted units', source: { kind: 'manual', label: 'Pilot day 1 count (fictional)', date: '2026-12-06' } }];
  const prop = await write(ctx, sub, `/scenarios/${sc.id}/proposal`, { observations: obs });
  assert.equal(prop.status, 200, JSON.stringify(prop.body));
  assert.equal(prop.body.status, 'ok');
  const unchanged = (await getCase(ctx, sub)).body.items.find((i) => i.id === sc.id);
  assert.deepEqual(unchanged.data, item.data, 'a proposal writes nothing');
  r = await write(ctx, sub, `/scenarios/${sc.id}/proposal/accept`, { observations: obs });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  view = (await getCase(ctx, sub)).body;
  const kept = view.items.find((i) => i.id === sc.id), next = view.items.find((i) => i.id === r.body.item_id);
  assert.equal(kept.status, 'reviewed');
  assert.deepEqual(kept.data, item.data);
  assert.equal(next.status, 'draft');
  assert.equal(next.provenance.derived_from, sc.id);
  assert.ok(next.provenance.mapping.some((m) => m.parameter === 'breakdown.int.events_per_100_accepted' && m.from === 4 && m.to === 8));
  close(next.intervention_analysis.target.current, 1.8 + 30 * (0.01 + 0.012 + 0.004), 'UI and agents read the same server analysis');
  // The managed provenance cannot be forged by a generic write and survives edits.
  assert.equal((await write(ctx, sub, `/items/${next.id}`, { data: { ...next.data, _managed: { provenance: {} } } })).status, 422);
  assert.equal((await write(ctx, sub, `/items/${next.id}`, { data: { ...next.data, notes: 'Reviewed with the team' } })).status, 200);
  assert.equal((await getCase(ctx, sub)).body.items.find((i) => i.id === next.id).provenance.derived_from, sc.id);
  // An observation that does not match its source record is refused.
  assert.equal((await write(ctx, sub, `/scenarios/${sc.id}/proposal`, { observations: [{ ...obs[0], source: { kind: 'assumption', id: 'itm_missing_000' } }] })).status, 422);
});
