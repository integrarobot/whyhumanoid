// WH-AGENTIC3-20261208, improvement 3: lifecycle costs in Planner scenarios. Hand calculations on a fictional scenario
// file; the economics core stays the authority for totals; the lifecycle amount is an explicitly incomplete subtotal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import E from '../../assets/economics-core.js';
import { T0, sendWebhook, setup, subscriptionEvent } from './helpers.js';
import { ownerWithCase, write, getCase } from './planner-fixtures.js';
import { analyseLifecycle, validateLifecycle } from '../src/planner/lifecycle.js';
import { BREAKDOWN, scenarioFile } from './pd3-fixtures.js';

const close = (a, b, msg, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${msg}: ${a} vs ${b}`);
// purchase.setup 20000 and operation.other 4000 entered, so lines mapped there are already inside the core totals.
const file = (over = {}) => {
  const f = scenarioFile();
  const sc = f.scenarios[0];
  sc.purchase.setup.value = 20000;
  sc.operation.other.value = 4000;
  for (const [p, v] of Object.entries(over)) { const parts = p.split('.'); let o = parts[0] === 'task' ? f : sc; for (const k of parts.slice(0, -1)) o = o[k]; o[parts.at(-1)].value = v; }
  return f;
};
const COMPLETE = () => ({ scenarios: [{
  scenario_index: 0,
  preparation: [
    { id: 'eng', label: 'Initial engineering', kind: 'engineering', amount: 20000, basis: 'quoted', maps_to: 'purchase.setup' },
    { id: 'cal', label: 'Calibration and demonstrations', kind: 'calibration', amount: 5000, hours: 30, basis: 'user_assumption', maps_to: 'not_in_scenario' },
  ],
  adaptation: [{ id: 'chg', label: 'Changeover', kind: 'changeover', events_per_year: 4, amount_per_event: 1000, hours_per_event: 6, basis: 'user_assumption', maps_to: 'operation.other' }],
  execution: { model_charge_per_attempt: 0.002, charge_basis: 'quoted', charge_maps_to: 'operation.software', attempts_per_year: { value: 120000, basis: 'user_assumption' }, attempts_per_accepted: { value: 1.2, basis: 'measured', source: 'Pilot log' }, cycle_seconds_per_attempt: 30 },
}] });
const run = (lc, f = file(), iv) => { const v = validateLifecycle(lc); assert.ok(!v.problem, JSON.stringify(v)); return analyseLifecycle(f, v.value, iv).scenarios[0]; };

test('lifecycle: hand-calculated subtotal; the core totals stay authoritative and unchanged', () => {
  const f = file();
  const s = run(COMPLETE(), f);
  // Accepted per year from the core: 4000 h x 25 = 100000 (equal to demand).
  assert.equal(s.denominator.accepted_units_per_year, 100000);
  // (20000 + 5000) / 5 + 4 x 1000 + 0.002 x 120000 = 5000 + 4000 + 240 = 9240 per year; 0.0924 per accepted unit.
  assert.equal(s.subtotal.status, 'ok', JSON.stringify(s.subtotal));
  close(s.subtotal.annual, 9240, 'annual');
  close(s.subtotal.value, 0.0924, 'per accepted unit');
  assert.equal(s.subtotal.unit, 'EUR/accepted unit');
  assert.match(s.subtotal.label, /not a total cost/);
  // Execution time: 30 s x 1.2 attempts = 36 s per accepted unit, labelled as measured.
  assert.equal(s.categories.execution.seconds_per_accepted, 36);
  assert.match(s.categories.execution.yield_note, /measured/);
  // Mapped lines are inside the inputs as entered: nothing is added to the core.
  assert.deepEqual(s.mapping.map((m) => [m.input, m.status]).sort(), [['operation.other', 'within_input'], ['operation.software', 'within_input'], ['purchase.setup', 'within_input']]);
  assert.deepEqual(s.outside_core_totals.map((o) => o.line), ['cal']);
  // The core totals are exactly the economics core's, never replaced.
  const core = E.compute(f, f.scenarios[0]);
  assert.deepEqual(s.core_totals.total_cost_per_accepted_task, core.outputs.total_cost_per_accepted_task);
  // Hours apart, not valued.
  assert.equal(s.categories.preparation.hours_once, 30);
  assert.equal(s.categories.adaptation.hours_per_year, 24);
  assert.match(s.tax, /VAT, taxes, financing and discounting are excluded/);
  assert.match(s.period, /5-year horizon/);
});

test('lifecycle: unknown is never zero; missing amounts, horizon, volume or attempts give a labelled partial only', () => {
  const lc = COMPLETE();
  delete lc.scenarios[0].preparation[1].amount;
  let s = run(lc);
  assert.equal(s.subtotal.status, 'not_estimable');
  assert.equal(s.subtotal.value, null);
  assert.ok(s.subtotal.missing.includes('preparation.cal.amount'));
  close(s.subtotal.partial.annual_known, 4000 + 4000 + 240, 'partial known lines only');
  assert.match(s.subtotal.partial.note, /Partial/);
  // Per-attempt charges need attempts per year before becoming a yearly amount.
  const noApy = COMPLETE(); delete noApy.scenarios[0].execution.attempts_per_year;
  s = run(noApy);
  assert.equal(s.subtotal.status, 'not_estimable');
  assert.ok(s.subtotal.missing.includes('execution.attempts_per_year'));
  assert.equal(s.categories.execution.annual, null);
  // Unknown events per year.
  const noEv = COMPLETE(); delete noEv.scenarios[0].adaptation[0].events_per_year;
  assert.ok(run(noEv).subtotal.missing.includes('adaptation.chg.events_per_year'));
  // Horizon unknown: once-off costs cannot be spread.
  const f = file(); f.task.horizon_years.value = null;
  s = analyseLifecycle(f, validateLifecycle(COMPLETE()).value).scenarios[0];
  assert.equal(s.subtotal.status, 'not_estimable');
  assert.ok(s.subtotal.missing.includes('task.horizon_years'));
  assert.equal(s.period, null);
  // Zero accepted output: nothing to divide by.
  s = run(COMPLETE(), file({ 'capacity.accepted_per_hour': 0 }));
  assert.equal(s.subtotal.status, 'not_estimable');
  assert.ok(s.subtotal.missing.some((m) => /supported_capacity/.test(m)));
});

test('lifecycle: every line mapped to one input is checked together in that input\'s unit; exceeding, empty, unknown or unused inputs block', () => {
  // Two preparation lines into purchase.setup (15000 + 10000 = 25000 > 20000), each within it alone.
  const two = COMPLETE();
  two.scenarios[0].preparation = [
    { id: 'a', kind: 'engineering', amount: 15000, maps_to: 'purchase.setup' },
    { id: 'b', kind: 'trials', amount: 10000, maps_to: 'purchase.setup' },
  ];
  let s = run(two);
  const m = s.mapping.find((x) => x.input === 'purchase.setup');
  assert.equal(m.status, 'exceeds_input');
  assert.equal(m.mapped_sum, 25000);
  assert.equal(s.subtotal.status, 'not_estimable');
  // Per-attempt charges converted to a year before the check against the yearly software input: 0.9 x 120000 = 108000 > 90000.
  const big = COMPLETE(); big.scenarios[0].execution.model_charge_per_attempt = 0.9;
  s = run(big);
  assert.equal(s.mapping.find((x) => x.input === 'operation.software').status, 'exceeds_input');
  assert.equal(s.mapping.find((x) => x.input === 'operation.software').mapped_sum, 108000);
  // Once-off lines are compared once, not per year: 20000 against purchase.setup 20000 is within.
  assert.equal(run(COMPLETE()).mapping.find((x) => x.input === 'purchase.setup').mapped_sum, 20000);
  // An empty input cannot confirm inclusion.
  s = run(COMPLETE(), file({ 'operation.other': null }));
  assert.equal(s.mapping.find((x) => x.input === 'operation.other').status, 'scenario_input_empty');
  assert.equal(s.subtotal.status, 'not_estimable');
  // A RaaS input in a purchase scenario is not used by its totals.
  const raas = COMPLETE(); raas.scenarios[0].preparation[0].maps_to = 'raas.setup_fee';
  assert.equal(run(raas).mapping.find((x) => x.input === 'raas.setup_fee').status, 'not_used_by_scenario_kind');
  // Unknown mapping target blocks.
  const unk = COMPLETE(); unk.scenarios[0].adaptation[0].maps_to = 'unknown';
  s = run(unk);
  assert.equal(s.subtotal.status, 'not_estimable');
  assert.ok(s.subtotal.blockers.some((b) => /unknown/.test(b)));
});

test('lifecycle: assistance, resets and recovery are referenced once from the support breakdown, never charged again', () => {
  const lc = COMPLETE();
  lc.scenarios[0].execution.assistance_refs = ['int', 'rec'];
  const iv = { breakdown: BREAKDOWN() };
  let s = run(lc, file(), iv);
  assert.equal(s.subtotal.status, 'ok');
  close(s.subtotal.annual, 9240, 'referencing assistance adds no money');
  assert.deepEqual(s.categories.execution.retained_assistance.map((r) => r.component_id), ['int', 'rec']);
  assert.match(s.categories.execution.retained_assistance[0].counted_in, /counted once/);
  // A reference to a missing component, or a breakdown not applied to the scenario, blocks.
  const bad = COMPLETE(); bad.scenarios[0].execution.assistance_refs = ['nope'];
  assert.equal(run(bad, file(), iv).subtotal.status, 'not_estimable');
  const notApplied = { breakdown: { ...BREAKDOWN() } }; delete notApplied.breakdown.applied_value;
  assert.equal(run(lc, file(), notApplied).subtotal.status, 'not_estimable');
  // A preparation line can point to an installation component instead of repeating its hours.
  const same = COMPLETE(); same.scenarios[0].preparation[1] = { id: 'cal', kind: 'calibration', amount: 5000, maps_to: 'not_in_scenario', same_as_intervention_component: 'inst' };
  s = run(same, file(), iv);
  assert.equal(s.categories.preparation.lines[1].hours_once, null);
  assert.match(s.categories.preparation.lines[1].hours_counted_in, /inst/);
  // With its own hours it is refused (counted twice); pointing to a steady component blocks.
  const twice = COMPLETE(); twice.scenarios[0].preparation[1] = { ...same.scenarios[0].preparation[1], hours: 40 };
  assert.ok(validateLifecycle(twice).problem);
  const steady = COMPLETE(); steady.scenarios[0].preparation[1] = { ...same.scenarios[0].preparation[1], same_as_intervention_component: 'int' };
  assert.equal(run(steady, file(), iv).subtotal.status, 'not_estimable');
});

test('lifecycle (Codex follow-up 1): breakdown components are never borrowed by another scenario; assistance needs a current applied aggregate', () => {
  const f = file();
  f.scenarios.push(JSON.parse(JSON.stringify(f.scenarios[0]))); f.scenarios[1].id = 'b'; f.scenarios[1].label = 'Second';
  const iv = { scenario_index: 0, breakdown: BREAKDOWN() };
  // Scenario 1 tries to use installation component inst and assistance int of the scenario-0 breakdown.
  const lc = { scenarios: [{ scenario_index: 1, declared_none: ['adaptation'], preparation: [{ id: 'cal', kind: 'calibration', amount: 5000, maps_to: 'not_in_scenario', same_as_intervention_component: 'inst' }], execution: { model_charge_per_attempt: 0, charge_maps_to: 'not_in_scenario', attempts_per_year: { value: 120000, basis: 'user_assumption' }, assistance_refs: ['int'] } }] };
  const s = analyseLifecycle(f, validateLifecycle(lc).value, iv).scenarios[0];
  assert.equal(s.subtotal.status, 'not_estimable');
  assert.equal(s.subtotal.blockers.filter((b) => /belongs to another scenario/.test(b)).length, 2, JSON.stringify(s.subtotal.blockers));
  // The same entry on scenario 0 is accepted.
  const own = analyseLifecycle(f, validateLifecycle({ scenarios: [{ ...lc.scenarios[0], scenario_index: 0 }] }).value, iv).scenarios[0];
  assert.equal(own.subtotal.status, 'ok', JSON.stringify(own.subtotal));
  // A numeric applied value that is no longer the breakdown total, or a scenario support input that differs, is not current.
  const stale = { scenario_index: 0, breakdown: { ...BREAKDOWN(), applied_value: 0.03 } };
  assert.equal(analyseLifecycle(f, validateLifecycle({ scenarios: [{ ...lc.scenarios[0], scenario_index: 0 }] }).value, stale).scenarios[0].subtotal.status, 'not_estimable');
  const f2 = file({ 'support.hours_per_unit': 0.05 });
  assert.equal(analyseLifecycle(f2, validateLifecycle({ scenarios: [{ ...lc.scenarios[0], scenario_index: 0 }] }).value, iv).scenarios[0].subtotal.status, 'not_estimable');
  // An installation component is not recurring assistance.
  const inst = { scenarios: [{ ...lc.scenarios[0], scenario_index: 0, execution: { ...lc.scenarios[0].execution, assistance_refs: ['inst'] } }] };
  assert.ok(analyseLifecycle(f, validateLifecycle(inst).value, iv).scenarios[0].subtotal.blockers.some((b) => /one-off installation/.test(b)));
});

test('lifecycle: attempts are measured or labelled assumptions; a benchmark pass@k is never a yield; inconsistent attempts block', () => {
  for (const basis of ['public_evidence', 'vendor_claim', 'benchmark']) {
    const lc = COMPLETE(); lc.scenarios[0].execution.attempts_per_accepted.basis = basis;
    assert.ok(validateLifecycle(lc).problem, basis);
  }
  const lc = COMPLETE(); lc.scenarios[0].execution.attempts_per_accepted = { value: 1.25, basis: 'user_assumption' };
  const s = run(lc);
  assert.match(s.categories.execution.yield_note, /modelled assumption.*not a production yield/);
  // 120000 attempts per year against 100000 accepted x 1.25 = 125000 differs by more than 1%.
  assert.equal(s.subtotal.status, 'not_estimable');
  assert.ok(s.subtotal.blockers.some((b) => /do not match/.test(b)));
  const lt1 = COMPLETE(); lt1.scenarios[0].execution.attempts_per_accepted.value = 0.9;
  assert.ok(validateLifecycle(lt1).problem, 'fewer than one attempt per accepted unit is refused');
});

test('lifecycle: development-heavy and runtime-heavy side by side, one currency and horizon, no winner or break-even', () => {
  const f = file();
  f.scenarios.push(JSON.parse(JSON.stringify(f.scenarios[0])));
  f.scenarios[1].id = 'runtime'; f.scenarios[1].label = 'Runtime-heavy';
  f.scenarios[0].label = 'Development-heavy';
  const lc = COMPLETE();
  lc.scenarios.push({ scenario_index: 1, declared_none: ['adaptation'], preparation: [{ id: 'eng', kind: 'engineering', amount: 2000, maps_to: 'purchase.setup' }], adaptation: [], execution: { model_charge_per_attempt: 0.05, charge_maps_to: 'operation.software', attempts_per_year: { value: 120000, basis: 'user_assumption' }, attempts_per_accepted: { value: 1.2, basis: 'user_assumption' } } });
  const v = validateLifecycle(lc);
  assert.ok(!v.problem, JSON.stringify(v));
  const a = analyseLifecycle(f, v.value);
  assert.equal(a.scenarios.length, 2);
  const row = (k) => a.side_by_side.rows.find((r) => r.category === k).values.map((x) => x.value);
  assert.deepEqual(row('preparation_once'), [25000, 2000]);
  assert.deepEqual(row('execution_per_year'), [240, 6000]);
  close(a.scenarios[1].subtotal.value, (2000 / 5 + 6000) / 100000, 'runtime-heavy subtotal');
  const text = JSON.stringify(a);
  assert.doesNotMatch(text, /"winner"|"rank|"break_even|"crossover/);
  assert.match(a.side_by_side.note, /no winner, ranking or break-even/);
  // One entry per scenario; at most four.
  assert.ok(validateLifecycle({ scenarios: [lc.scenarios[0], lc.scenarios[0]] }).problem);
  assert.ok(validateLifecycle({ scenarios: [0, 1, 2, 3, 0].map((i) => ({ scenario_index: i })) }).problem);
});

test('lifecycle (Codex probe 3): an empty or unentered category is not provided, never a known zero; only a declared none is zero', () => {
  let s = run({ scenarios: [{ scenario_index: 0 }] });
  assert.equal(s.subtotal.status, 'not_estimable');
  assert.equal(s.subtotal.value, null);
  assert.equal(s.categories.execution.annual, null);
  assert.deepEqual([s.categories.preparation.state, s.categories.adaptation.state, s.categories.execution.state], ['not_provided', 'not_provided', 'not_provided']);
  assert.equal(s.categories.preparation.once_known, null);
  assert.equal(s.subtotal.missing.length, 3);
  // Execution fields without a charge leave execution not provided.
  const noCharge = COMPLETE(); delete noCharge.scenarios[0].execution.model_charge_per_attempt; delete noCharge.scenarios[0].execution.charge_maps_to;
  s = run(noCharge);
  assert.equal(s.categories.execution.state, 'not_provided');
  assert.equal(s.subtotal.status, 'not_estimable');
  // An explicit declaration establishes zero.
  s = run({ scenarios: [{ scenario_index: 0, declared_none: ['preparation', 'adaptation', 'execution'] }] });
  assert.equal(s.subtotal.status, 'ok');
  assert.equal(s.subtotal.value, 0);
  assert.equal(s.categories.execution.state, 'declared_none');
  // A declaration contradicted by entered lines is refused.
  assert.ok(validateLifecycle({ scenarios: [{ scenario_index: 0, declared_none: ['preparation'], preparation: [{ id: 'x', kind: 'engineering', amount: 1, maps_to: 'purchase.setup' }] }] }).problem);
  assert.ok(validateLifecycle({ scenarios: [{ scenario_index: 0, declared_none: ['execution'], execution: { model_charge_per_attempt: 0, charge_maps_to: 'operation.software' } }] }).problem);
  assert.ok(validateLifecycle({ scenarios: [{ scenario_index: 0, declared_none: ['other'] }] }).problem);
  // Side by side keeps the difference visible.
  const f = file();
  f.scenarios.push(JSON.parse(JSON.stringify(f.scenarios[0]))); f.scenarios[1].id = 'b';
  const a = analyseLifecycle(f, validateLifecycle({ scenarios: [{ scenario_index: 0, declared_none: ['preparation', 'adaptation', 'execution'] }, { scenario_index: 1 }] }).value);
  const prep = a.side_by_side.rows.find((r) => r.category === 'preparation_once').values;
  assert.deepEqual(prep.map((v) => [v.value, v.state, v.complete]), [[0, 'declared_none', true], [null, 'not_provided', false]]);
});

test('lifecycle (Codex probe 4): impossible calendar dates are refused', () => {
  for (const date of ['2026-02-30', '2026-13-01', '2026-00-10', '2026-2-3', 20260101]) {
    const lc = COMPLETE(); lc.scenarios[0].preparation[0].date = date;
    assert.ok(validateLifecycle(lc).problem, String(date));
  }
  const ok = COMPLETE(); ok.scenarios[0].preparation[0].date = '2028-02-29';
  assert.ok(!validateLifecycle(ok).problem);
});

test('lifecycle: strict validation of the stored field', () => {
  const bad = [
    null, [], { scenarios: [] }, { scenarios: [{}] }, { other: 1 },
    { scenarios: [{ scenario_index: 0, preparation: [{ id: 'x', kind: 'engineering', amount: -1, maps_to: 'purchase.setup' }] }] },
    { scenarios: [{ scenario_index: 0, preparation: [{ id: 'x', kind: 'engineering', maps_to: 'operation.software' }] }] },
    { scenarios: [{ scenario_index: 0, adaptation: [{ id: 'x', kind: 'changeover', maps_to: 'purchase.setup' }] }] },
    { scenarios: [{ scenario_index: 0, preparation: [{ id: 'x', kind: 'engineering', maps_to: 'purchase.setup', total: 5 }] }] },
    { scenarios: [{ scenario_index: 0, execution: { model_charge_per_attempt: 1 } }] },
    { scenarios: [{ scenario_index: 0, execution: { assistance_refs: ['a', 'a'] } }] },
    { scenarios: [{ scenario_index: 0, preparation: [{ id: 'x', kind: 'engineering', maps_to: 'purchase.setup' }, { id: 'x', kind: 'trials', maps_to: 'purchase.setup' }] }] },
  ];
  for (const b of bad) assert.ok(validateLifecycle(b).problem, JSON.stringify(b));
});

test('lifecycle over HTTP: saved on a scenario, analysed by the server, bound to its task, same view for every reader', async () => {
  const ctx = await setup();
  const sub = await ownerWithCase(ctx, 'lifecycle@example.com');
  await sendWebhook(ctx, subscriptionEvent({ accountId: sub.accountId, periodEnd: T0 + 86400 * 30 }));
  const task = sub.tasks[0];
  let r = await write(ctx, sub, '/items', { kind: 'scenario', status: 'draft', data: { title: 'Agentic cell', task_ref: task.id, economics: file(), lifecycle: COMPLETE() } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.item.lifecycle_analysis.scenarios[0].subtotal.status, 'ok');
  close(r.body.item.lifecycle_analysis.scenarios[0].subtotal.value, 0.0924, 'server subtotal');
  const view = (await getCase(ctx, sub)).body;
  assert.deepEqual(view.items.find((i) => i.id === r.body.item.id).lifecycle_analysis, r.body.item.lifecycle_analysis);
  // Without a task the subtotal is not estimable.
  r = await write(ctx, sub, '/items', { kind: 'scenario', data: { title: 'Unbound', economics: file(), lifecycle: COMPLETE() } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const unbound = (await getCase(ctx, sub)).body.items.find((i) => i.id === r.body.item.id);
  assert.equal(unbound.lifecycle_analysis.scenarios[0].subtotal.status, 'not_estimable');
  // Lifecycle without scenario inputs, or for a scenario the file does not have, is refused.
  r = await write(ctx, sub, '/items', { kind: 'scenario', data: { title: 'No inputs', lifecycle: COMPLETE() } });
  assert.equal(r.status, 422);
  const lc = COMPLETE(); lc.scenarios[0].scenario_index = 2;
  r = await write(ctx, sub, '/items', { kind: 'scenario', data: { title: 'Wrong index', economics: file(), lifecycle: lc } });
  assert.equal(r.status, 422);
});
