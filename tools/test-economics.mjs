// Robot economics guide and calculator (1 Dec 2026): the calculation core against the reference fixture and the
// acceptance cases of the brief, the file format, and the generated /deployments/#economics section.
// Run: node --no-warnings --test tools/test-economics.mjs   (CI runs it from tools/)

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const require = createRequire(import.meta.url);
const E = require('../assets/economics-core.js');
const root = new URL('../', import.meta.url);
const file = (p) => readFileSync(new URL(p, root), 'utf8');
const checks = JSON.parse(file('tools/economics-calculation-checks.json'));
const close = (a, b, msg, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${msg}: ${a} vs ${b}`);

// A one-scenario file from plain values; unlisted inputs stay null.
function build(values, { kind = 'purchase', mode = 'observed', currency = 'EUR' } = {}) {
  const f = E.emptyFile(currency);
  const sc = f.scenarios[0];
  f.scenarios = [sc];
  sc.kind = kind; sc.capacity_mode = mode;
  for (const [path, v] of Object.entries(values)) {
    const [a, b] = path.split('.');
    const target = a === 'task' || a === 'baseline' ? f : sc;
    target[a][b].value = v;
  }
  return f;
}
const ref = (realization, extra = {}) => build({
  'task.demand': 3000, 'task.horizon_years': 5, 'baseline.hours_per_unit': 1, 'baseline.labour_rate': 24,
  'capacity.hours': 3000, 'capacity.accepted_per_hour': 1, 'support.hours_per_unit': 0, 'support.incremental_staffing': 0,
  'purchase.equipment': 100000, 'purchase.setup': 0, 'purchase.other_initial': 0, 'purchase.useful_life_years': 5,
  'operation.software': 0, 'operation.maintenance': 0, 'operation.energy': 0, 'operation.other': 20000,
  'economics.realization': realization, ...extra,
});
const run = (f) => { const r = E.computeAll(f); assert.ok(r.ok, JSON.stringify(r.errors)); return r.results[0]; };

test('reference fixture: annual savings, five-year net cash, period return and recovery', () => {
  for (const c of checks.cases) {
    const r = run(ref(c.realization));
    const o = r.outputs;
    close(o.annual_net_cash.value, c.annual_net_cash, `annual ${c.realization}`);
    close(o.net_cash_over_horizon.value, c.net_cash_over_horizon, `net ${c.realization}`, 1e-6);
    close(o.scenario_roi.value, c.roi, `roi ${c.realization}`);
    assert.equal(o.recovery.status, c.recovery);
    if (c.recovery_months) close(o.recovery.value, c.recovery_months, 'recovery months', 1e-6);
    if ('no_recovery_under_assumptions' in c) assert.equal(o.recovery.no_recovery_under_assumptions, c.no_recovery_under_assumptions);
    if (c.extrapolated_months_outside_horizon) close(100000 / (c.annual_net_cash / 12), c.extrapolated_months_outside_horizon, 'extrapolation is outside the horizon');
    assert.equal(o.gross_released_hours.value, 3000);
  }
  // The same values through the sensitivity table of one scenario.
  const s = run(ref(0.5, { 'economics.realization_low': 0.25, 'economics.realization_high': 0.75 })).sensitivity;
  assert.deepEqual(s.map((x) => x.case), ['low', 'base', 'high']);
  s.forEach((x, i) => { close(x.annual_net_cash, checks.cases[i].annual_net_cash, 'sens annual'); close(x.roi, checks.cases[i].roi, 'sens roi'); });
});

test('missing values are not zero; explicit zero is a value', () => {
  const f = ref(0.5); f.scenarios[0].operation.other.value = null;
  const r = run(f);
  assert.equal(r.outputs.annual_net_cash.status, 'not_estimable');
  assert.ok(r.outputs.annual_net_cash.missing.includes('scenario.operation.other'));
  assert.equal(r.outputs.gross_released_hours.status, 'ok', 'known outputs still shown');
  const z = ref(0.5); z.scenarios[0].operation.other.value = 0;
  assert.equal(run(z).outputs.annual_net_cash.value, 36000);
  const noRate = ref(0.5); noRate.baseline.labour_rate.value = null;
  const nr = run(noRate);
  assert.equal(nr.outputs.annual_net_cash.status, 'not_estimable');
  assert.ok(nr.outputs.annual_net_cash.missing.includes('baseline.labour_rate'));
  assert.ok(nr.outputs.baseline_cost_per_accepted_task.missing.includes('baseline.labour_rate'));
});

test('zero initial cash, zero output and zero demand', () => {
  const raas = build({ 'task.demand': 1000, 'task.horizon_years': 3, 'baseline.hours_per_unit': 1, 'baseline.labour_rate': 20, 'capacity.hours': 1000, 'capacity.accepted_per_hour': 1, 'support.hours_per_unit': 0, 'support.incremental_staffing': 0, 'raas.setup_fee': 0, 'raas.annual_fees': 5000, 'operation.software': 0, 'operation.maintenance': 0, 'operation.energy': 0, 'operation.other': 0, 'economics.realization': 1 }, { kind: 'raas' });
  const r = run(raas);
  assert.equal(r.outputs.recovery.status, 'no_initial_capital', 'not immediate payback');
  close(r.outputs.scenario_roi.value, (60000 - 15000) / 15000, 'roi over fees');
  const none = ref(0.5, { 'capacity.hours': 0 });
  const n = run(none);
  assert.equal(n.outputs.supported_capacity.value, 0);
  assert.equal(n.outputs.robot_cost_per_accepted_task.status, 'not_estimable', 'no division by zero');
  assert.equal(n.outputs.total_cost_per_accepted_task.status, 'ok', 'the whole demand is still delivered by today’s process');
  assert.equal(n.outputs.demand_served_by_baseline.value, 3000);
  const zeroD = ref(0.5, { 'task.demand': 0 });
  const zd = run(zeroD);
  assert.equal(zd.outputs.baseline_cost_per_accepted_task.status, 'not_estimable');
  assert.equal(zd.outputs.total_cost_per_accepted_task.status, 'not_estimable');
  const noCost = build({ 'task.demand': 10, 'task.horizon_years': 1, 'baseline.hours_per_unit': 1, 'baseline.labour_rate': 10, 'capacity.hours': 10, 'capacity.accepted_per_hour': 1, 'support.hours_per_unit': 0, 'support.incremental_staffing': 0, 'raas.setup_fee': 0, 'raas.annual_fees': 0, 'operation.software': 0, 'operation.maintenance': 0, 'operation.energy': 0, 'operation.other': 0, 'economics.realization': 1 }, { kind: 'raas' });
  assert.equal(run(noCost).outputs.scenario_roi.status, 'undefined', 'zero cost keeps ROI undefined');
});

test('capacity: demand cap, factored and observed equivalence, support limits without adding output', () => {
  const capped = run(ref(0.5, { 'capacity.hours': 10000 }));
  assert.equal(capped.outputs.supported_capacity.value, 3000, 'never above demand');
  const factored = ref(0.5); factored.scenarios[0].capacity_mode = 'factored';
  Object.assign(factored.scenarios[0].capacity, { hours: { ...factored.scenarios[0].capacity.hours, value: 2000 }, availability: { ...factored.scenarios[0].capacity.availability, value: 0.9 }, use: { ...factored.scenarios[0].capacity.use, value: 0.8 }, attempts_per_hour: { ...factored.scenarios[0].capacity.attempts_per_hour, value: 2 }, accepted_fraction: { ...factored.scenarios[0].capacity.accepted_fraction, value: 0.5 } });
  const observed = ref(0.5, { 'capacity.hours': 2000, 'capacity.accepted_per_hour': 0.9 * 0.8 * 2 * 0.5 });
  close(run(factored).outputs.supported_capacity.value, run(observed).outputs.supported_capacity.value, 'same capacity');
  assert.deepEqual(run(factored).ignored_inputs, ['scenario.capacity.accepted_per_hour'], 'the observed rate is ignored in factored mode');
  const limited = run(ref(0.5, { 'support.hours_per_unit': 0.1, 'support.available_hours': 150 }));
  assert.equal(limited.outputs.supported_capacity.feasibility, 'support_limited');
  close(limited.outputs.supported_capacity.value, 1500, 'supported capacity');
  assert.equal(limited.outputs.supported_capacity.technical, 3000);
  close(limited.outputs.demand_served_by_baseline.value, 1500, 'fallback serves the rest');
  const enough = run(ref(0.5, { 'support.hours_per_unit': 0.1, 'support.available_hours': 1000 }));
  assert.equal(enough.outputs.supported_capacity.feasibility, 'supported');
  assert.equal(run(ref(0.5)).outputs.supported_capacity.feasibility, 'not_checked');
  const extra = run(ref(0.5, { 'capacity.hours': 100, 'support.available_hours': 99999 }));
  assert.equal(extra.outputs.supported_capacity.value, 100, 'spare support never creates output');
});

test('released hours, fallback cost and realization', () => {
  const r = run(ref(0.5, { 'support.hours_per_unit': 2, 'support.internal_share': 1 }));
  assert.equal(r.outputs.net_released_internal_hours.value, 3000 - 6000, 'negative: more labour, not zero');
  // Same demand: total delivery includes the baseline cost of demand the robot does not serve.
  const half = run(ref(0.5, { 'capacity.hours': 1000, 'baseline.other_costs': 6000 }));
  const robotShare = 100000 / 5 + 20000;
  close(half.outputs.total_cost_per_accepted_task.value, (robotShare + 2000 * 1 * 24 + 6000) / 3000, 'total delivery cost per task');
  close(half.outputs.baseline_cost_per_accepted_task.value, (3000 * 24 + 6000) / 3000, 'baseline cost per task');
  close(half.outputs.robot_cost_per_accepted_task.value, robotShare / 1000, 'robot share per robot task');
  // Realization changes cash, never technical output or allocated cost.
  const lo = run(ref(0.2)), hi = run(ref(0.9));
  assert.equal(lo.outputs.supported_capacity.value, hi.outputs.supported_capacity.value);
  assert.equal(lo.outputs.total_cost_per_accepted_task.value, hi.outputs.total_cost_per_accepted_task.value);
  assert.notEqual(lo.outputs.annual_net_cash.value, hi.outputs.annual_net_cash.value);
});

test('purchase versus robots as a service; cash flow excludes depreciation; nothing counted twice', () => {
  const p = run(ref(0.5));
  for (const m of p.monthly_cash_flow) close(m.spending, 20000 / 12, `month ${m.month}: no depreciation in cash flow`);
  assert.match(p.allocation_basis, /over 5 years/);
  close(p.outputs.robot_cost_per_accepted_task.value, (100000 / 5 + 20000) / 3000, 'allocated cost documents depreciation');
  const both = ref(0.5, { 'raas.setup_fee': 9999, 'raas.annual_fees': 99999 });
  const pb = run(both);
  assert.equal(pb.initial_cash, 100000, 'RaaS fees ignored in a purchase scenario');
  assert.deepEqual(pb.ignored_inputs.sort(), ['scenario.raas.annual_fees', 'scenario.raas.setup_fee']);
  const raas = ref(0.5, { 'raas.setup_fee': 12000, 'raas.annual_fees': 30000, 'raas.minimum_term_years': 3 });
  raas.scenarios[0].kind = 'raas';
  const r = run(raas);
  assert.equal(r.initial_cash, 12000, 'purchase equipment ignored under RaaS');
  assert.ok(r.ignored_inputs.includes('scenario.purchase.equipment'));
  close(r.outputs.annual_net_cash.value, 36000 - 20000 - 30000, 'fees are spending');
  close(r.outputs.robot_cost_per_accepted_task.value, (12000 / 3 + 30000 + 20000) / 3000, 'setup spread over the term, no depreciation');
  // Residual value reduces allocation only: no resale receipt in cash flow, and the results say so.
  const res = run(ref(0.5, { 'purchase.residual_value': 10000 }));
  close(res.outputs.robot_cost_per_accepted_task.value, (90000 / 5 + 20000) / 3000, 'residual value in allocation');
  close(res.outputs.net_cash_over_horizon.value, -20000, 'no resale cash');
  assert.ok(res.notes.some((n) => /No resale receipt is added to the cash flow/.test(n)));
  // Replacement: cash when incurred, inside the horizon only.
  const rep = run(ref(0.5, { 'purchase.useful_life_years': 2, 'purchase.replacement': 30000 }));
  close(rep.outputs.net_cash_over_horizon.value, -20000 - 2 * 30000, 'two replacements in five years');
  assert.equal(rep.monthly_cash_flow[24].spending > 20000, true, 'replacement in month 25');
  const noRep = run(ref(0.5, { 'purchase.useful_life_years': 2 }));
  assert.ok(noRep.notes.some((n) => /replacement is not modelled/.test(n)));
  // Ramp-up: no benefit in the first months, spending from month 1.
  const ramp = run(ref(0.5, { 'economics.ramp_months': 6 }));
  close(ramp.outputs.net_cash_over_horizon.value, -20000 - 36000 / 2, 'six months without benefit');
});

test('file format: validation, round trip with provenance and versions, malformed imports', () => {
  const f = ref(0.75);
  f.task.name = '<img src=x onerror=alert(1)> fictional';
  f.scenarios[0].purchase.equipment = { ...f.scenarios[0].purchase.equipment, basis: 'quoted', source: 'Quote Q-1', date: '2026-11-30', conditions: 'ex works', range: [90000, 110000] };
  const exported = E.exportFile(f, '2026-12-01T12:00:00.000Z');
  assert.equal(exported.schema_version, E.SCHEMA_VERSION);
  assert.equal(exported.model_version, E.MODEL_VERSION);
  assert.equal(exported.calculation_date, '2026-12-01T12:00:00.000Z');
  assert.match(exported.label, /Scenario based on your inputs/);
  const back = E.parseFile(JSON.stringify(exported));
  assert.ok(back.ok, back.errors?.join('\n'));
  assert.deepEqual(back.file, f, 'values, provenance and labels preserved');
  assert.deepEqual(E.computeAll(back.file).results, exported.results, 'same results after the round trip');
  const bad = (mutate, pattern) => { const g = structuredClone(f); mutate(g); const v = E.validateFile(g); assert.equal(v.ok, false); assert.match(v.errors.join('\n'), pattern); };
  bad((g) => { g.scenarios[0].capacity.availability.value = 1.2; }, /between 0 and 1/);
  bad((g) => { g.task.demand.value = -1; }, /zero or more/);
  bad((g) => { g.task.horizon_years.value = 0; }, /whole number of years/);
  bad((g) => { g.scenarios[0].purchase.useful_life_years.value = 0; }, /at least one month/);
  bad((g) => { g.baseline.labour_rate.unit = 'USD/h'; }, /no implicit conversion/);
  bad((g) => { g.currency = 'euro'; }, /three-letter code/);
  bad((g) => { g.scenarios[0].purchase.equipment.range = [110000, 90000]; }, /ordered/);
  bad((g) => { g.scenarios[0].purchase.equipment.basis = 'guess'; }, /basis must be one of/);
  bad((g) => { g.scenarios[0].kind = 'lease'; }, /purchase or raas/);
  bad((g) => { g.schema_version = 'other/1'; }, /schema_version/);
  bad((g) => { g.scenarios[0].economics.realization_low.value = 0.9; g.scenarios[0].economics.realization_high.value = 0.1; }, /low realization/);
  assert.match(E.parseFile('{not json').errors[0], /not valid JSON/);
  assert.match(E.parseFile('{"schema_version":"whyhumanoid.economics-scenario/0.1","currency":"EUR","task":{"demand":{"value":1e999}},"scenarios":[]}').errors.join(' '), /finite number|non-empty/);
  assert.match(E.parseFile('x'.repeat(200001)).errors[0], /larger than/);
  const inf = structuredClone(f); inf.task.demand.value = Infinity;
  assert.match(E.validateFile(inf).errors.join(' '), /finite number/);
});

test('the section on /deployments/: guide without JavaScript, calculator behind disclosure, listing and links kept', () => {
  const d = new JSDOM(file('deployments/index.html')).window.document;
  const sec = d.getElementById('economics');
  assert.ok(sec, '#economics anchor');
  const nav = [...d.querySelectorAll('nav.dc-jump a')].map((a) => a.getAttribute('href'));
  assert.ok(nav.includes('#economics') && nav.includes('#cases') && nav.includes('#agente') && nav.includes('#adoption'), 'page navigation');
  assert.ok(d.querySelector('#agente a[href="#economics"]'), 'AGENTE links the calculator');
  assert.ok(sec.querySelector('a[href="#agente-outcomes"]'), 'the guide links AGENTE Evaluate and evolve');
  assert.equal(sec.querySelectorAll('.econ-guide article').length, 5, 'five guide steps in the HTML');
  assert.match(sec.textContent, /Cost per accepted task = attributable costs for the period \/ accepted tasks in the period/);
  assert.match(sec.textContent, /Released hours are not savings/);
  const calc = d.getElementById('economics-calculator');
  // The calculator is the sixth card of the guide grid: no number, a decorative calculator icon, one opener only.
  const grid = sec.querySelector('.econ-guide');
  assert.deepEqual([...grid.children].map((x) => x.tagName), ['ARTICLE', 'ARTICLE', 'ARTICLE', 'ARTICLE', 'ARTICLE', 'DETAILS']);
  assert.deepEqual([...grid.querySelectorAll('article > h3')].map((h) => h.textContent.match(/^(\d)\./)?.[1]), ['1', '2', '3', '4', '5']);
  assert.equal(grid.lastElementChild.id, 'economics-calculator');
  const card = d.querySelector('#economics-calculator > summary');
  assert.equal(card.querySelector('.econ-calc-title').textContent, 'Open the ROI Calculator');
  assert.doesNotMatch(card.textContent, /^\s*\d/, 'no step number');
  assert.ok(card.querySelector('.econ-calc-icon[aria-hidden="true"] svg'), 'calculator icon, decorative');
  assert.match(card.querySelector('small').textContent, /Two editable scenarios/);
  assert.equal([...sec.querySelectorAll('summary')].filter((x) => /Open the ROI Calculator/i.test(x.textContent)).length, 1, 'one opener only');
  assert.equal(calc.tagName, 'DETAILS'); assert.equal(calc.hasAttribute('open'), false, 'closed by default so the listing stays close on mobile');
  assert.equal(d.getElementById('econ-form').hidden, true, 'no dead form without JavaScript');
  assert.ok(sec.querySelector('[data-econ-nojs]'));
  // Every input labelled and described; every unit from the core.
  for (const input of sec.querySelectorAll('input, select, textarea')) {
    if (input.type === 'radio' || input.closest('label')) continue;
    assert.ok(sec.querySelector(`label[for="${input.id}"]`), `label for ${input.id}`);
  }
  assert.equal(sec.querySelectorAll('[data-econ-value]').length, E.TASK_FIELDS.length + E.BASELINE_FIELDS.length + 2 * E.SCENARIO_FIELDS.length);
  // Order: AGENTE, economics, then the case listing; every case link kept.
  const order = ['agente', 'economics', 'cases'].map((id) => [...d.querySelectorAll('[id]')].indexOf(d.getElementById(id)));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.ok(d.querySelectorAll('#dcs > li').length > 100, 'the public case listing');
  assert.ok(d.querySelector('#adoption'), 'adoption charts');
  // Assets, the fictional-example rule and the sources.
  assert.ok(d.querySelector('script[src^="/assets/economics-core.js"]') && d.querySelector('script[src^="/assets/economics.js"]') && d.querySelector('link[href^="/assets/economics.css"]'));
  assert.match(sec.textContent, /Load fictional example/);
  assert.doesNotMatch(sec.innerHTML, /\btotes?\b|\bboxes\b/i, 'no generic box-moving example in the page');
  assert.doesNotMatch(file('assets/economics.js'), /\btotes?\b|\bboxes\b/i, 'nor in the fictional example');
  assert.match(file('assets/economics.js'), /Fictional example: visual inspection cycle/);
  assert.match(sec.textContent, /residual value lowers the allocated cost per task but adds no resale cash/);
  assert.match(sec.textContent, /refundable deposit is cash tied up until it is returned/);
  for (const k of ['date', 'conditions']) assert.ok(sec.querySelector(`[data-econ-meta="${k}"]`), `structured ${k} control`);
  assert.ok(sec.querySelector('[data-econ-range="0"]') && sec.querySelector('[data-econ-range="1"]'), 'range controls');
  assert.match(sec.textContent, /illustrative investor scenario, not a measured deployment result/);
  assert.doesNotMatch(sec.textContent, /measured ROI|guaranteed|recommended robot/i);
});

// Codex review of 56ca3fa (1 Dec 2026): support counted once, fractional useful life, refundable deposit timing.
test('support time: existing staff, new staff and mixed, each counted once', () => {
  // D = 3000, 1 h per unit at EUR 24, robot q = 3000, 0.1 support h per unit = 300 h; equipment 100000 over 5 years;
  // other operating cash 20000. Allocated project cost 47200 = 20000 + 20000 + 7200 in every split.
  const sup = (share, staffing) => run(ref(0.5, { 'support.hours_per_unit': 0.1, 'support.internal_share': share, 'support.incremental_staffing': staffing }));
  const cases = [['new staff only', 0, 7200, 3000], ['existing staff only', 1, 0, 2700], ['mixed', 0.5, 3600, 2850]];
  for (const [label, share, staffing, netHours] of cases) {
    const r = sup(share, staffing);
    close(r.outputs.robot_cost_per_accepted_task.value, 47200 / 3000, `${label}: 15.7333 per task, not double counted`);
    close(r.outputs.net_released_internal_hours.value, netHours, `${label}: internal hours deducted once`);
    close(r.outputs.support_and_rework_hours.value, 300, `${label}: total support for capacity`);
    close(r.outputs.support_and_rework_hours.internal, 300 * share, `${label}: existing staff hours`);
    close(r.outputs.annual_net_cash.spending, 20000 + staffing, `${label}: new staff are cash, once`);
  }
  // The split is required when support time exists, not when it is zero; capacity still uses total support.
  const missing = run(ref(0.5, { 'support.hours_per_unit': 0.1, 'support.available_hours': 150 }));
  assert.equal(missing.outputs.net_released_internal_hours.status, 'not_estimable');
  assert.ok(missing.outputs.net_released_internal_hours.missing.includes('scenario.support.internal_share'));
  assert.ok(missing.outputs.robot_cost_per_accepted_task.missing.includes('scenario.support.internal_share'));
  close(missing.outputs.supported_capacity.value, 1500, 'total support limits capacity');
  assert.equal(run(ref(0.5)).outputs.net_released_internal_hours.status, 'ok', 'no split needed without support time');
  // A realization above the share of hours left after internal support is flagged, not silently accepted.
  const high = run(ref(0.95, { 'support.hours_per_unit': 0.1, 'support.internal_share': 1, 'support.incremental_staffing': 0 }));
  assert.ok(high.notes.some((n) => /support-adjusted/.test(n)));
  assert.ok(!run(ref(0.5, { 'support.hours_per_unit': 0.1, 'support.internal_share': 1, 'support.incremental_staffing': 0 })).notes.some((n) => /support-adjusted/.test(n)));
});

test('replacements with a fractional useful life follow the documented month rule', () => {
  // 1.1 years = 13.2 months: lives end at 13.2, 26.4, 39.6, 52.8 months; replacements in months 14, 27, 40, 53.
  const a = run(ref(0.5, { 'purchase.useful_life_years': 1.1, 'purchase.replacement': 30000 }));
  assert.deepEqual(a.outputs.net_cash_over_horizon.replacements, [14, 27, 40, 53]);
  close(a.outputs.net_cash_over_horizon.value, -20000 - 4 * 30000, 'four replacements: EUR 120000');
  for (const m of [14, 27, 40, 53]) close(a.monthly_cash_flow[m - 1].spending, 20000 / 12 + 30000, `month ${m}`);
  assert.ok(a.notes.some((n) => /months 14, 27, 40, 53/.test(n)));
  // 1.25 years = 15 months exactly: months 16, 31, 46; the life ending at month 60 needs no replacement inside.
  const b = run(ref(0.5, { 'purchase.useful_life_years': 1.25, 'purchase.replacement': 30000 }));
  assert.deepEqual(b.outputs.net_cash_over_horizon.replacements, [16, 31, 46]);
  close(b.outputs.net_cash_over_horizon.value, -20000 - 3 * 30000, 'three replacements');
  // Allocation keeps the fractional life.
  close(b.outputs.robot_cost_per_accepted_task.value, (100000 / 1.25 + 20000) / 3000, 'allocation over 1.25 years');
  // Bounded inputs (Codex follow-up on 73b8dd0): a life under one month is refused before any loop runs, and the exported
  // helper refuses it too, so an imported file cannot make the calculation run per replacement.
  for (const life of [0.000000001, 1 / 13, 0.08]) {
    const f = ref(0.5, { 'purchase.useful_life_years': life, 'purchase.replacement': 30000 });
    const v = E.validateFile(f);
    assert.equal(v.ok, false, `life ${life} refused`);
    assert.match(v.errors.join(' '), /at least one month/);
    assert.equal(E.computeAll(f).ok, false);
  }
  const month = run(ref(0.5, { 'purchase.useful_life_years': 1 / 12, 'purchase.replacement': 1000 }));
  assert.equal(month.outputs.net_cash_over_horizon.replacements.length, 59, 'one-month life: a replacement in every month after the first');
  assert.throws(() => E.cashFlows({ I0: 0, Bm: 0, Om: 0, months: 60, ramp: 0, replacement: 1, life: 1e-9 }), /at least one month/);
  assert.throws(() => E.cashFlows({ I0: 0, Bm: 0, Om: 0, months: 1e9, ramp: 0 }), /whole number/);
  const t0 = Date.now(); E.cashFlows({ I0: 0, Bm: 0, Om: 0, months: 600, ramp: 0, replacement: 1, life: 1 / 12 }); assert.ok(Date.now() - t0 < 200, 'bounded run time');
});

test('refundable deposit: cash out and back, never cost or ROI', () => {
  const base = run(ref(0.75));
  const back = run(ref(0.75, { 'purchase.refundable_deposit': 50000, 'purchase.deposit_refund_month': 24 }));
  assert.equal(back.initial_cash, 100000, 'initial cost unchanged');
  assert.equal(back.initial_cash_required, 150000, 'initial cash required includes the deposit');
  close(back.monthly_cash_flow[0].cumulative, -150000 + 34000 / 12, 'deposit paid at the start');
  close(back.monthly_cash_flow[23].deposit_refund, 50000, 'returned in month 24');
  close(back.outputs.scenario_roi.value, base.outputs.scenario_roi.value, 'ROI unchanged');
  close(back.outputs.robot_cost_per_accepted_task.value, base.outputs.robot_cost_per_accepted_task.value, 'allocated cost unchanged');
  close(back.outputs.net_cash_over_horizon.value, 70000, 'returned within the horizon');
  assert.equal(back.outputs.net_cash_over_horizon.deposit_outstanding, false);
  // Returned after the horizon: still tied up, recovery later.
  const late = run(ref(0.75, { 'purchase.refundable_deposit': 50000, 'purchase.deposit_refund_month': 120 }));
  close(late.outputs.net_cash_over_horizon.value, 20000, 'net cash includes the outstanding deposit');
  assert.equal(late.outputs.net_cash_over_horizon.deposit_outstanding, true);
  close(late.outputs.recovery.value, 150000 / (34000 / 12), 'recovery of the cash required');
  assert.ok(late.outputs.recovery.value > base.outputs.recovery.value, 'a deposit delays recovery');
  close(late.outputs.scenario_roi.value, 0.35, 'ROI unchanged');
  // A deposit without its refund month cannot be placed in time: cash outputs not estimable, cost outputs still shown.
  const noMonth = run(ref(0.75, { 'purchase.refundable_deposit': 50000 }));
  assert.equal(noMonth.outputs.net_cash_over_horizon.status, 'not_estimable');
  assert.ok(noMonth.outputs.net_cash_over_horizon.missing.includes('scenario.purchase.deposit_refund_month'));
  assert.equal(noMonth.outputs.recovery.status, 'not_estimable');
  assert.equal(noMonth.outputs.robot_cost_per_accepted_task.status, 'ok');
  // Zero initial cost but a deposit: there is capital to recover.
  const raas = ref(0.75, { 'raas.setup_fee': 0, 'raas.annual_fees': 0 }); raas.scenarios[0].kind = 'raas';
  assert.equal(run(raas).outputs.recovery.status, 'no_initial_capital');
});
