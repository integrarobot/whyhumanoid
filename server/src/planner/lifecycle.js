// WH-AGENTIC3-20261208, improvement 3: lifecycle costs of an agentic robot setup in the existing Planner scenarios.
//
// Built on the reviewed economics core (assets/economics-core.js), which stays unchanged and authoritative: its outputs
// are the only totals. This module adds a labelled, explicitly incomplete SUBTOTAL of three lifecycle categories and
// checks how each line relates to the scenario's own inputs, so nothing is counted twice and nothing unknown becomes zero.
//
// - Preparation (once): initial engineering, calibration, demonstrations and trials. A line can point to an installation
//   component of the intervention breakdown instead of repeating its hours.
// - Adaptation (per year): changeovers, new variants, recalibration or retraining, with events per year and cost or hours
//   per event.
// - Execution (per year): model, token or compute charges per attempt, converted to a year only with an explicit attempts
//   per year (measured or a labelled assumption); cycle time and attempts per accepted unit (measured, or a labelled
//   modelled yield, never a benchmark pass@k); retained human assistance, resets and recovery are referenced from the
//   intervention breakdown and never charged again.
// - Each line says which scenario input already holds it (maps_to). All lines mapped to one input are checked together,
//   in that input's unit (once or per year), against the value entered: within it, it is already in the core totals;
//   above it, the core understates; an empty input, an input the scenario kind does not use or an unknown mapping blocks a
//   complete-looking amount. Lines outside the scenario are listed as not in the core totals.
// - The subtotal per accepted unit is shown only when every amount, mapping, horizon and accepted volume is known;
//   otherwise it is not estimable, with what is missing and a partial sum labelled as partial.
// - Two or more scenarios are shown side by side by category. No winner, no break-even and no invented price.

import E from '../../../assets/economics-core.js';
import { breakdownTotal } from './economics-analysis.js';

export const LIFECYCLE_VERSION = 'whyhumanoid.lifecycle-costs/1';
export const LIFECYCLE_LABEL = 'Lifecycle subtotal of the categories entered here, not a total cost. The scenario totals above remain the totals; equipment, energy, maintenance, insurance, support time and anything not entered here are outside this subtotal.';
export const PREPARATION_KINDS = ['engineering', 'calibration', 'demonstrations', 'trials', 'other'];
export const ADAPTATION_KINDS = ['changeover', 'new_variant', 'recalibration', 'retraining', 'other'];
export const LINE_BASES = ['measured', 'quoted', 'vendor_claim', 'user_assumption', 'unknown'];
export const ATTEMPT_BASES = ['measured', 'user_assumption'];
export const PREPARATION_TARGETS = ['purchase.setup', 'purchase.other_initial', 'raas.setup_fee', 'not_in_scenario', 'unknown'];
export const ADAPTATION_TARGETS = ['operation.other', 'operation.software', 'operation.maintenance', 'not_in_scenario', 'unknown'];
export const EXECUTION_TARGETS = ['operation.software', 'operation.other', 'not_in_scenario', 'unknown'];
// A category is provided (lines, or an execution charge, entered), declared none by the user (an explicit zero), or not
// provided (unknown, never zero).
export const CATEGORIES = ['preparation', 'adaptation', 'execution'];
const ONCE_FIELDS = new Set(['purchase.setup', 'purchase.other_initial', 'raas.setup_fee']);
const MAX_LINES = 20;
const MAX_TEXT = 500;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const okNum = (v) => v === undefined || v === null || (isNum(v) && v >= 0 && v <= 1e12);
const okText = (v, max = MAX_TEXT) => v === undefined || v === null || (typeof v === 'string' && v.length <= max);
// A calendar date that exists (2026-02-30 is refused), by a round trip.
const okDate = (v) => v === undefined || v === null || v === '' || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v);
const get = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
const round = (v, d = 4) => (v === null ? null : Math.round(v * 10 ** d) / 10 ** d);
const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

// ---------- validation of the stored inputs (Planner scenario field "lifecycle") ----------
function line(c, keys, kinds, targets, at, problems, ids) {
  if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).some((k) => !keys.includes(k))) { problems.push(`${at}.line`); return null; }
  if (typeof c.id !== 'string' || !/^[a-z0-9_]{1,24}$/.test(c.id) || ids.has(c.id)) { problems.push(`${at}.id`); return null; }
  ids.add(c.id);
  if (!kinds.includes(c.kind) || !targets.includes(c.maps_to) || !okText(c.label, 120) || !okText(c.source) || !okDate(c.date)) { problems.push(`${at}.${c.id}`); return null; }
  if (c.basis !== undefined && c.basis !== null && !LINE_BASES.includes(c.basis)) { problems.push(`${at}.${c.id}.basis`); return null; }
  for (const k of keys) if (/^(amount|hours|events_per_year|amount_per_event|hours_per_event)/.test(k) && !okNum(c[k])) { problems.push(`${at}.${c.id}.${k}`); return null; }
  return compact(Object.fromEntries(keys.map((k) => [k, c[k]])));
}
const attempts = (v, at, problems, min) => {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'object' || Array.isArray(v) || Object.keys(v).some((k) => !['value', 'basis', 'source'].includes(k)) || !isNum(v.value) || v.value < min || v.value > 1e9 || !ATTEMPT_BASES.includes(v.basis) || !okText(v.source)) { problems.push(at); return undefined; }
  return compact({ value: v.value, basis: v.basis, source: v.source });
};

export function validateLifecycle(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some((k) => k !== 'scenarios')) return { problem: 'invalid_lifecycle' };
  if (!Array.isArray(raw.scenarios) || !raw.scenarios.length || raw.scenarios.length > 4) return { problem: 'invalid_lifecycle', details: ['scenarios'] };
  const problems = [];
  const seen = new Set();
  const out = [];
  for (const [i, s] of raw.scenarios.entries()) {
    const at = `scenarios[${i}]`;
    if (!s || typeof s !== 'object' || Object.keys(s).some((k) => !['scenario_index', 'preparation', 'adaptation', 'execution', 'declared_none'].includes(k))) { problems.push(at); continue; }
    const none = s.declared_none == null ? [] : s.declared_none;
    if (!Array.isArray(none) || none.some((c) => !CATEGORIES.includes(c)) || new Set(none).size !== none.length) { problems.push(`${at}.declared_none`); continue; }
    if (!Number.isInteger(s.scenario_index) || s.scenario_index < 0 || s.scenario_index > 3 || seen.has(s.scenario_index)) { problems.push(`${at}.scenario_index`); continue; }
    seen.add(s.scenario_index);
    const ids = new Set();
    const prep = (Array.isArray(s.preparation) ? s.preparation : s.preparation == null ? [] : null);
    const adapt = (Array.isArray(s.adaptation) ? s.adaptation : s.adaptation == null ? [] : null);
    if (!prep || prep.length > MAX_LINES) { problems.push(`${at}.preparation`); continue; }
    if (!adapt || adapt.length > MAX_LINES) { problems.push(`${at}.adaptation`); continue; }
    const preparation = prep.map((c) => line(c, ['id', 'label', 'kind', 'amount', 'hours', 'basis', 'source', 'date', 'maps_to', 'same_as_intervention_component'], PREPARATION_KINDS, PREPARATION_TARGETS, `${at}.preparation`, problems, ids)).filter(Boolean);
    for (const c of preparation) {
      if (c.same_as_intervention_component !== undefined && (typeof c.same_as_intervention_component !== 'string' || !/^[a-z0-9_]{1,24}$/.test(c.same_as_intervention_component))) problems.push(`${at}.preparation.${c.id}.same_as_intervention_component`);
      if (c.same_as_intervention_component && c.hours !== undefined) problems.push(`${at}.preparation.${c.id}.hours_already_in_intervention_component`);
    }
    const adaptation = adapt.map((c) => line(c, ['id', 'label', 'kind', 'events_per_year', 'amount_per_event', 'hours_per_event', 'basis', 'source', 'date', 'maps_to'], ADAPTATION_KINDS, ADAPTATION_TARGETS, `${at}.adaptation`, problems, ids)).filter(Boolean);
    let execution = {};
    const x = s.execution;
    if (x !== undefined && x !== null) {
      const keys = ['model_charge_per_attempt', 'charge_basis', 'charge_source', 'charge_maps_to', 'attempts_per_year', 'attempts_per_accepted', 'cycle_seconds_per_attempt', 'assistance_refs'];
      if (typeof x !== 'object' || Array.isArray(x) || Object.keys(x).some((k) => !keys.includes(k))) { problems.push(`${at}.execution`); continue; }
      if (!okNum(x.model_charge_per_attempt) || !okNum(x.cycle_seconds_per_attempt)) problems.push(`${at}.execution.value`);
      if (x.charge_basis != null && !LINE_BASES.includes(x.charge_basis)) problems.push(`${at}.execution.charge_basis`);
      if (!okText(x.charge_source)) problems.push(`${at}.execution.charge_source`);
      if (x.charge_maps_to != null && !EXECUTION_TARGETS.includes(x.charge_maps_to)) problems.push(`${at}.execution.charge_maps_to`);
      if (isNum(x.model_charge_per_attempt) && x.charge_maps_to == null) problems.push(`${at}.execution.charge_maps_to_required`);
      const refs = x.assistance_refs == null ? [] : x.assistance_refs;
      if (!Array.isArray(refs) || refs.length > MAX_LINES || refs.some((r) => typeof r !== 'string' || !/^[a-z0-9_]{1,24}$/.test(r)) || new Set(refs).size !== refs.length) problems.push(`${at}.execution.assistance_refs`);
      execution = compact({
        model_charge_per_attempt: x.model_charge_per_attempt, charge_basis: x.charge_basis, charge_source: x.charge_source, charge_maps_to: x.charge_maps_to,
        attempts_per_year: attempts(x.attempts_per_year, `${at}.execution.attempts_per_year`, problems, 0),
        attempts_per_accepted: attempts(x.attempts_per_accepted, `${at}.execution.attempts_per_accepted`, problems, 1),
        cycle_seconds_per_attempt: x.cycle_seconds_per_attempt,
        assistance_refs: Array.isArray(refs) && refs.length ? refs : undefined,
      });
    }
    if (none.includes('preparation') && preparation.length) problems.push(`${at}.declared_none.preparation_has_lines`);
    if (none.includes('adaptation') && adaptation.length) problems.push(`${at}.declared_none.adaptation_has_lines`);
    if (none.includes('execution') && isNum(execution.model_charge_per_attempt)) problems.push(`${at}.declared_none.execution_has_a_charge`);
    out.push({ scenario_index: s.scenario_index, preparation, adaptation, execution, ...(none.length ? { declared_none: CATEGORIES.filter((c) => none.includes(c)) } : {}) });
  }
  return problems.length ? { problem: 'invalid_lifecycle', details: problems } : { value: { scenarios: out } };
}

// ---------- analysis ----------
const FIELD_LABELS = { 'purchase.setup': 'Integration, setup and commissioning', 'purchase.other_initial': 'Training, safety work and site changes', 'raas.setup_fee': 'Setup fee', 'operation.software': 'Software and AI', 'operation.other': 'Insurance and other operating costs', 'operation.maintenance': 'Maintenance and support contracts' };

function analyseOne(file, entry, intervention) {
  const sc = file.scenarios?.[entry.scenario_index];
  if (!sc) return { scenario_index: entry.scenario_index, status: 'not_estimable', reason: 'No scenario at this position in the scenario file.' };
  const core = E.compute(file, sc);
  const currency = file.currency;
  const N = get(file, 'task.horizon_years.value');
  const horizon = isNum(N) && N > 0 ? N : null;
  const cap = core.outputs.supported_capacity;
  const Q = cap.status === 'ok' && cap.value > 0 ? cap.value : null;
  const missing = [];
  const blockers = [];
  // The intervention breakdown belongs to one scenario of the file (intervention.scenario_index, 0 by default): its
  // components are referenced only from the lifecycle entry of that same scenario, never borrowed by another.
  const ivIndex = intervention?.scenario_index ?? 0;
  const sameScenario = !!intervention?.breakdown && ivIndex === entry.scenario_index;
  const components = new Map(sameScenario ? intervention.breakdown.components.map((c) => [c.id, c]) : []);
  const otherScenario = !!intervention?.breakdown && !sameScenario;
  // Assistance counted in the support input needs the breakdown applied and still current: its applied value equals
  // its total now, and the scenario's support input equals the applied value.
  const total = sameScenario ? breakdownTotal(intervention.breakdown) : null;
  const applied = sameScenario ? intervention.breakdown.applied_value : null;
  const supportInput = get(sc, 'support.hours_per_unit.value');
  const supportCurrent = !!total && total.status === 'ok' && isNum(applied) && Math.abs(applied - total.hours_per_unit) < 1e-9 && isNum(supportInput) && Math.abs(supportInput - applied) < 1e-9;

  // Preparation (once).
  const prep = entry.preparation.map((c) => {
    const linked = c.same_as_intervention_component ? components.get(c.same_as_intervention_component) : null;
    if (c.same_as_intervention_component && !linked) blockers.push(otherScenario ? `Preparation "${c.label || c.id}" points to intervention component ${c.same_as_intervention_component}, but the support breakdown belongs to another scenario; it is not reused here.` : `Preparation "${c.label || c.id}" points to intervention component ${c.same_as_intervention_component}, which this scenario's breakdown does not have.`);
    if (linked && linked.phase !== 'installation') blockers.push(`Preparation "${c.label || c.id}" points to a steady-operation component; only installation components are one-off preparation.`);
    if (!isNum(c.amount)) missing.push(`preparation.${c.id}.amount`);
    return { id: c.id, label: c.label ?? null, kind: c.kind, amount_once: isNum(c.amount) ? c.amount : null, hours_once: linked ? null : (isNum(c.hours) ? c.hours : null), hours_counted_in: linked ? `intervention component ${linked.id}` : null, basis: c.basis ?? 'unknown', maps_to: c.maps_to, annual: isNum(c.amount) && horizon ? c.amount / horizon : null };
  });
  // Adaptation (per year).
  const adapt = entry.adaptation.map((c) => {
    if (!isNum(c.events_per_year)) missing.push(`adaptation.${c.id}.events_per_year`);
    if (!isNum(c.amount_per_event)) missing.push(`adaptation.${c.id}.amount_per_event`);
    const annual = isNum(c.events_per_year) && isNum(c.amount_per_event) ? c.events_per_year * c.amount_per_event : null;
    return { id: c.id, label: c.label ?? null, kind: c.kind, events_per_year: c.events_per_year ?? null, amount_per_event: c.amount_per_event ?? null, hours_per_year: isNum(c.events_per_year) && isNum(c.hours_per_event) ? c.events_per_year * c.hours_per_event : null, basis: c.basis ?? 'unknown', maps_to: c.maps_to, annual };
  });
  // Execution (per year), only with an explicit attempts per year.
  const x = entry.execution ?? {};
  const charge = isNum(x.model_charge_per_attempt) ? x.model_charge_per_attempt : null;
  // What each category is: entered, declared none (an explicit zero) or not provided (unknown, blocks the subtotal).
  const declared = new Set(entry.declared_none ?? []);
  const state = {
    preparation: prep.length ? 'provided' : declared.has('preparation') ? 'declared_none' : 'not_provided',
    adaptation: adapt.length ? 'provided' : declared.has('adaptation') ? 'declared_none' : 'not_provided',
    execution: charge !== null ? 'provided' : declared.has('execution') ? 'declared_none' : 'not_provided',
  };
  for (const c of CATEGORIES) if (state[c] === 'not_provided') missing.push(c === 'execution' ? 'execution.model_charge_per_attempt (enter it, or declare no execution charges)' : `${c} (enter its lines, or declare none)`);
  let execAnnual = state.execution === 'declared_none' ? 0 : null;
  if (charge !== null) execAnnual = 0;
  if (charge !== null) {
    if (!x.attempts_per_year) { missing.push('execution.attempts_per_year'); execAnnual = null; } else execAnnual = charge * x.attempts_per_year.value;
  }
  if (x.attempts_per_year && x.attempts_per_accepted && Q !== null) {
    const expected = Q * x.attempts_per_accepted.value;
    if (expected > 0 && Math.abs(x.attempts_per_year.value - expected) / expected > 0.01) blockers.push(`Attempts per year (${x.attempts_per_year.value}) do not match accepted units per year times attempts per accepted unit (${round(expected, 1)}).`);
  }
  const assistance = (x.assistance_refs ?? []).map((id) => {
    const c = components.get(id);
    if (!c) blockers.push(otherScenario ? `Assistance reference ${id}: the support breakdown belongs to another scenario; it is not reused here.` : `Assistance reference ${id} is not a component of this scenario's intervention breakdown.`);
    else if (c.phase !== 'steady') blockers.push(`Assistance reference ${id} is a one-off installation component, not recurring assistance.`);
    return { component_id: id, label: c?.label ?? null, kind: c?.kind ?? null, counted_in: 'Support and rework hours per accepted unit, through the intervention breakdown (counted once there, never charged here).' };
  });
  if (assistance.length && sameScenario && !supportCurrent) blockers.push('The support breakdown that holds the referenced assistance is not applied to this scenario as it stands now (its applied value, its current total and the scenario support input must agree), so the support input may not include it.');

  // Mapping check: all lines mapped to one input, together, in that input's unit.
  const mapped = new Map();
  const add = (target, amountOnce, annual, what) => {
    if (target === 'unknown') { blockers.push(`${what}: which scenario input holds it is unknown.`); return; }
    if (target === 'not_in_scenario') return;
    const m = mapped.get(target) ?? { target, label: FIELD_LABELS[target], unit: ONCE_FIELDS.has(target) ? currency : `${currency}/year`, lines: [], sum: 0, unknown: false };
    const v = ONCE_FIELDS.has(target) ? amountOnce : annual;
    m.lines.push(what);
    if (v === null) m.unknown = true; else m.sum += v;
    mapped.set(target, m);
  };
  for (const p of prep) add(p.maps_to, p.amount_once, p.annual, `Preparation "${p.label || p.id}"`);
  for (const a of adapt) add(a.maps_to, null, a.annual, `Adaptation "${a.label || a.id}"`);
  if (charge !== null) add(x.charge_maps_to, null, execAnnual, 'Execution model charges');
  const kind = sc.kind;
  const mapping = [...mapped.values()].map((m) => {
    const field = get(sc, m.target);
    const entered = field && isNum(field.value) ? field.value : null;
    let status;
    if ((kind === 'purchase' && /^raas\./.test(m.target)) || (kind === 'raas' && /^purchase\./.test(m.target))) status = 'not_used_by_scenario_kind';
    else if (entered === null) status = 'scenario_input_empty';
    else if (m.unknown) status = 'mapped_amount_unknown';
    else status = m.sum <= entered * (1 + 1e-9) ? 'within_input' : 'exceeds_input';
    const note = {
      not_used_by_scenario_kind: `This ${kind} scenario does not use ${m.target}; the lines are not in its totals.`,
      scenario_input_empty: `${m.label} is empty in the scenario, so whether the core totals include these lines is unknown.`,
      mapped_amount_unknown: 'At least one mapped line has no amount, so the check cannot be completed.',
      within_input: `Already inside ${m.label} as entered (${round(m.sum, 2)} of ${entered} ${m.unit}); not added again.`,
      exceeds_input: `The mapped lines (${round(m.sum, 2)} ${m.unit}) exceed ${m.label} as entered (${entered} ${m.unit}); the scenario totals understate them until the input is updated. Nothing is changed here.`,
    }[status];
    if (status !== 'within_input') blockers.push(note);
    return { input: m.target, label: m.label, unit: m.unit, mapped_sum: m.unknown ? null : round(m.sum, 2), entered, status, note, lines: m.lines };
  });
  const outside = [...prep.filter((p) => p.maps_to === 'not_in_scenario').map((p) => ({ line: p.id, label: p.label, annual: p.annual, once: p.amount_once })), ...adapt.filter((a) => a.maps_to === 'not_in_scenario').map((a) => ({ line: a.id, label: a.label, annual: a.annual })), ...(charge !== null && x.charge_maps_to === 'not_in_scenario' ? [{ line: 'execution', label: 'Execution model charges', annual: execAnnual }] : [])];

  if (horizon === null && prep.length) missing.push('task.horizon_years');
  if (Q === null) missing.push(cap.status === 'ok' ? 'supported_capacity (zero accepted units)' : 'supported_capacity');
  const sum = (xs) => xs.reduce((s, v) => s + v, 0);
  const prepOnceKnown = sum(prep.map((p) => p.amount_once).filter(isNum));
  const prepAnnualKnown = horizon ? prepOnceKnown / horizon : null;
  const adaptKnown = sum(adapt.map((a) => a.annual).filter(isNum));
  const execKnown = isNum(execAnnual) ? execAnnual : 0;
  const catValue = (c, v) => (state[c] === 'not_provided' ? null : v);
  const complete = !missing.length && !blockers.length;
  const annualKnown = (prepAnnualKnown ?? 0) + adaptKnown + execKnown;
  const perAccepted = complete ? round(annualKnown / Q, 4) : null;
  const yieldNote = x.attempts_per_accepted ? (x.attempts_per_accepted.basis === 'measured' ? 'Attempts per accepted unit measured by your team.' : 'Attempts per accepted unit is a modelled assumption, not a measured output; a benchmark pass@k is not a production yield.') : null;
  return {
    scenario_index: entry.scenario_index,
    scenario_label: sc.label ?? null,
    scenario_kind: kind,
    currency,
    period: horizon ? `${horizon}-year horizon; once-off preparation spread evenly over it, without discounting` : null,
    tax: 'Amounts as entered in the scenario currency; VAT, taxes, financing and discounting are excluded, as in the scenario.',
    denominator: Q === null ? null : { accepted_units_per_year: round(Q, 4), from: 'supported_capacity of this scenario (economics core)' },
    categories: {
      preparation: { state: state.preparation, lines: prep, once_known: catValue('preparation', round(prepOnceKnown, 2)), annual_known: catValue('preparation', round(prepAnnualKnown, 2)), hours_once: catValue('preparation', round(sum(prep.map((p) => p.hours_once).filter(isNum)), 2)) },
      adaptation: { state: state.adaptation, lines: adapt, annual_known: catValue('adaptation', round(adaptKnown, 2)), hours_per_year: catValue('adaptation', round(sum(adapt.map((a) => a.hours_per_year).filter(isNum)), 2)) },
      execution: {
        state: state.execution,
        model_charge_per_attempt: charge, charge_basis: x.charge_basis ?? null, charge_maps_to: x.charge_maps_to ?? null,
        attempts_per_year: x.attempts_per_year ?? null, attempts_per_accepted: x.attempts_per_accepted ?? null, yield_note: yieldNote,
        annual: isNum(execAnnual) ? round(execAnnual, 2) : null,
        seconds_per_accepted: isNum(x.cycle_seconds_per_attempt) && x.attempts_per_accepted ? round(x.cycle_seconds_per_attempt * x.attempts_per_accepted.value, 2) : null,
        cycle_seconds_per_attempt: x.cycle_seconds_per_attempt ?? null,
        retained_assistance: assistance,
      },
    },
    mapping,
    outside_core_totals: outside,
    subtotal: complete
      ? { status: 'ok', label: LIFECYCLE_LABEL, value: perAccepted, unit: `${currency}/accepted unit`, annual: round(annualKnown, 2) }
      : { status: 'not_estimable', label: LIFECYCLE_LABEL, value: null, missing: [...new Set(missing)], blockers: [...new Set(blockers)], partial: { annual_known: round(annualKnown, 2), unit: `${currency}/year`, note: 'Partial: only the lines with known amounts; not a subtotal and not a total.' } },
    hours_note: 'Hours are shown apart and not valued here: internal time is an allocated cost of the scenario, and assistance, resets and recovery are counted once in its support input.',
    core_totals: {
      note: 'The scenario totals from the economics core remain the totals.',
      robot_cost_per_accepted_task: core.outputs.robot_cost_per_accepted_task,
      total_cost_per_accepted_task: core.outputs.total_cost_per_accepted_task,
    },
  };
}

// The analysis of every lifecycle entry of a scenario item, and a side-by-side view by category when there are two or
// more. Never a winner, a ranking or a break-even.
export function analyseLifecycle(file, lifecycle, intervention) {
  const checked = E.computeAll(file);
  if (!checked.ok) return { version: LIFECYCLE_VERSION, status: 'not_estimable', reason: 'The scenario file is not valid.', errors: checked.errors };
  const scenarios = lifecycle.scenarios.map((s) => analyseOne(file, s, intervention));
  const side = scenarios.length > 1 ? {
    note: 'Side by side by category, in one currency and horizon. A development-heavy scenario moves cost into preparation; a runtime-heavy one into execution. Neither is better here: no winner, ranking or break-even is computed.',
    rows: ['preparation_once', 'adaptation_per_year', 'execution_per_year', 'subtotal_per_accepted', 'core_total_per_accepted'].map((k) => ({
      category: k,
      values: scenarios.map((s) => ({
        scenario_index: s.scenario_index,
        value: s.categories ? {
          preparation_once: s.categories.preparation.once_known,
          adaptation_per_year: s.categories.adaptation.annual_known,
          execution_per_year: s.categories.execution.annual,
          subtotal_per_accepted: s.subtotal.value,
          core_total_per_accepted: s.core_totals.total_cost_per_accepted_task.status === 'ok' ? round(s.core_totals.total_cost_per_accepted_task.value, 4) : null,
        }[k] : null,
        state: s.categories ? ({ preparation_once: s.categories.preparation.state, adaptation_per_year: s.categories.adaptation.state, execution_per_year: s.categories.execution.state }[k] ?? null) : null,
        complete: k === 'subtotal_per_accepted' ? s.subtotal?.status === 'ok' : k === 'preparation_once' ? !!s.categories && s.categories.preparation.state !== 'not_provided' && s.categories.preparation.lines.every((l) => l.amount_once !== null) : k === 'adaptation_per_year' ? !!s.categories && s.categories.adaptation.state !== 'not_provided' && s.categories.adaptation.lines.every((l) => l.annual !== null) : k === 'execution_per_year' ? !!s.categories && s.categories.execution.state !== 'not_provided' && s.categories.execution.annual !== null : s.core_totals?.total_cost_per_accepted_task.status === 'ok',
      })),
    })),
  } : null;
  return { version: LIFECYCLE_VERSION, label: LIFECYCLE_LABEL, scenarios, side_by_side: side };
}
