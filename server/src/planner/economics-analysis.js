// WH-PD3-20261207, improvement 3: intervention and failure evidence in the existing economic scenarios.
//
// Built on the reviewed economics core (assets/economics-core.js), which stays unchanged: every number here comes from
// E.compute on a copy of the scenario file. Pure and deterministic; the Worker, the app (through the server's item view)
// and agents read the same output, so the UI and an agent never disagree.
//
// What this adds, and what it refuses:
// - A support breakdown: preparation, interventions, recovery, rework, supervision and maintenance per accepted unit
//   (steady operation), and one-off installation hours kept apart from recurring support. The breakdown replaces the
//   aggregate "support and rework hours per accepted unit" exactly once, when the user applies it (applied_value); it
//   never adds to it, and a later difference is reported, never silently overwritten.
// - Installation hours are not new cash by default: existing staff time is an allocated cost (shown, not added to cash);
//   new cash must be entered in the initial costs by the user; work inside a quoted setup fee is excluded so it is not
//   counted twice; anything else stays unknown.
// - A conditional local sensitivity: plus and minus 10% of each eligible entered input, one at a time, ranked by its
//   effect on the user's chosen target. Not a forecast, not a global bottleneck analysis.
// - A threshold on one parameter, only when the target output responds continuously and monotonically over the searched
//   domain and the target is reachable inside it. Otherwise "not estimable" with the reason; never an invented value.
// - A queue utilisation check (rho = intervention load / concurrent operators). It is a necessary condition only: rho < 1
//   does not establish response time or concurrent support, so support is never marked confirmed by it.
// - A proposed scenario update from pilot observations, with a visible mapping. It never mutates the reviewed scenario.
// Unknown stays null and is listed; nothing unknown becomes zero.

import E from '../../../assets/economics-core.js';

export const ANALYSIS_VERSION = 'whyhumanoid.intervention-analysis/1';
export const LABEL = 'Conditional scenario based on your inputs. Not a forecast of technical improvement, a measured result or a guarantee of savings.';
export const SENSITIVITY_LABEL = 'Conditional local sensitivity: each eligible entered input moved by plus and minus 10%, one at a time, around this scenario, ranked by its effect on your target only. It is not a forecast and not a global bottleneck analysis.';
export const QUEUE_LABEL = 'Necessary condition only: average intervention load below the number of people available at the same time. It does not establish response time, waiting, or that support is covered.';

export const COMPONENT_KINDS = ['preparation', 'intervention', 'recovery', 'rework', 'supervision', 'maintenance', 'other'];
export const PHASES = ['steady', 'installation'];
export const MODES = ['per_unit', 'per_event'];
export const PAID_BY = ['existing_staff', 'new_cash', 'in_quote', 'unknown'];
export const BASES = ['measured', 'quoted', 'vendor_claim', 'user_assumption', 'public_evidence', 'unknown'];
export const TARGET_OUTPUTS = {
  robot_cost_per_accepted_task: { unit: (c) => `${c}/accepted unit`, label: 'Robot-side cost per accepted task' },
  total_cost_per_accepted_task: { unit: (c) => `${c}/accepted unit`, label: 'Total cost per accepted task (robot and baseline share)' },
  annual_net_cash: { unit: (c) => `${c}/year`, label: 'Annual net cash' },
  net_cash_over_horizon: { unit: (c) => c, label: 'Net cash over the horizon' },
};
export const COMPONENT_UNITS = { minutes_per_accepted_unit: 'min/accepted unit', events_per_100_accepted: 'events/100 accepted units', minutes_per_event: 'min/event', hours_once: 'h (once)' };
const MAX_COMPONENTS = 20;
const MAX_TEXT = 500;
// Inputs that are never varied: demand is the user's stated demand (varying it would invent demand); the sensitivity
// cases of the realization are themselves a sensitivity; discrete inputs (whole years or months) have no local +/-10%.
const NEVER_VARIED = new Set(['task.demand', 'task.horizon_years', 'scenario.economics.realization_low', 'scenario.economics.realization_high']);
const DISCRETE = new Set(['posint', 'nonnegint', 'monthint']);

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const clone = (v) => JSON.parse(JSON.stringify(v));
const get = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
const text = (v, max = MAX_TEXT) => v === undefined || v === null || (typeof v === 'string' && v.length <= max);
const num = (v) => v === undefined || v === null || (isNum(v) && v >= 0 && v <= 1e9);

// ---------- validation of the stored analysis inputs (Planner scenario field "intervention") ----------
export function validateIntervention(raw, file) {
  const problems = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { problem: 'invalid_intervention' };
  const known = new Set(['scenario_index', 'breakdown', 'target', 'threshold_parameter']);
  if (Object.keys(raw).some((k) => !known.has(k))) return { problem: 'unknown_intervention_field' };
  const out = {};
  if (raw.scenario_index !== undefined) {
    if (!Number.isInteger(raw.scenario_index) || raw.scenario_index < 0 || raw.scenario_index > 3) problems.push('scenario_index');
    else out.scenario_index = raw.scenario_index;
  }
  if (raw.breakdown !== undefined && raw.breakdown !== null) {
    const b = raw.breakdown;
    if (typeof b !== 'object' || Array.isArray(b) || Object.keys(b).some((k) => !['components', 'applied_value', 'concurrent_operators'].includes(k))) problems.push('breakdown');
    else {
      const comps = Array.isArray(b.components) ? b.components : [];
      if (!Array.isArray(b.components) || comps.length > MAX_COMPONENTS) problems.push('breakdown.components');
      const ids = new Set();
      const cleaned = [];
      for (const c of comps) {
        const keys = ['id', 'label', 'kind', 'phase', 'mode', 'minutes_per_accepted_unit', 'events_per_100_accepted', 'minutes_per_event', 'hours_once', 'paid_by', 'basis', 'source', 'date', 'scope_ref'];
        if (!c || typeof c !== 'object' || Object.keys(c).some((k) => !keys.includes(k))) { problems.push('breakdown.component'); continue; }
        if (typeof c.id !== 'string' || !/^[a-z0-9_]{1,24}$/.test(c.id) || ids.has(c.id)) { problems.push('breakdown.component.id'); continue; }
        ids.add(c.id);
        if (!COMPONENT_KINDS.includes(c.kind) || !PHASES.includes(c.phase) || !text(c.label, 120) || !text(c.source) || !(c.date === undefined || c.date === null || c.date === '' || /^\d{4}-\d{2}-\d{2}$/.test(c.date))) { problems.push(`breakdown.${c.id}`); continue; }
        if (c.basis !== undefined && !BASES.includes(c.basis)) { problems.push(`breakdown.${c.id}.basis`); continue; }
        if (!['minutes_per_accepted_unit', 'events_per_100_accepted', 'minutes_per_event', 'hours_once'].every((k) => num(c[k]))) { problems.push(`breakdown.${c.id}.value`); continue; }
        if (c.phase === 'steady') {
          if (!MODES.includes(c.mode)) { problems.push(`breakdown.${c.id}.mode`); continue; }
          if (c.hours_once != null || c.paid_by != null) { problems.push(`breakdown.${c.id}.installation_field_on_steady`); continue; }
          if (c.mode === 'per_unit' && (c.events_per_100_accepted != null || c.minutes_per_event != null)) { problems.push(`breakdown.${c.id}.mode_fields`); continue; }
          if (c.mode === 'per_event' && c.minutes_per_accepted_unit != null) { problems.push(`breakdown.${c.id}.mode_fields`); continue; }
        } else {
          if (!PAID_BY.includes(c.paid_by)) { problems.push(`breakdown.${c.id}.paid_by`); continue; }
          if (c.mode != null || c.minutes_per_accepted_unit != null || c.events_per_100_accepted != null || c.minutes_per_event != null) { problems.push(`breakdown.${c.id}.steady_field_on_installation`); continue; }
        }
        if (c.scope_ref !== undefined && c.scope_ref !== null && !(typeof c.scope_ref === 'object' && /^itm_[A-Za-z0-9_-]{6,64}$/.test(c.scope_ref.task_ref ?? '') && Number.isInteger(c.scope_ref.index) && c.scope_ref.index >= 0 && c.scope_ref.index < 40 && Object.keys(c.scope_ref).every((k) => ['task_ref', 'index'].includes(k)))) { problems.push(`breakdown.${c.id}.scope_ref`); continue; }
        const x = {};
        for (const k of keys) if (c[k] !== undefined && c[k] !== null && c[k] !== '') x[k] = c[k];
        cleaned.push(x);
      }
      const bb = { components: cleaned };
      if (b.applied_value !== undefined && b.applied_value !== null) { if (!num(b.applied_value)) problems.push('breakdown.applied_value'); else bb.applied_value = b.applied_value; }
      if (b.concurrent_operators !== undefined && b.concurrent_operators !== null) { if (!isNum(b.concurrent_operators) || b.concurrent_operators <= 0 || b.concurrent_operators > 1000) problems.push('breakdown.concurrent_operators'); else bb.concurrent_operators = b.concurrent_operators; }
      out.breakdown = bb;
    }
  }
  if (raw.target !== undefined && raw.target !== null) {
    const t = raw.target;
    const spec = t && TARGET_OUTPUTS[t.output];
    if (!spec || !['at_most', 'at_least'].includes(t.comparison) || !isNum(t.value) || Math.abs(t.value) > 1e12 || Object.keys(t).some((k) => !['output', 'comparison', 'value', 'currency', 'unit'].includes(k))) problems.push('target');
    else if (file && (t.currency !== file.currency || t.unit !== spec.unit(file.currency))) problems.push('target.incompatible_unit');
    else out.target = { output: t.output, comparison: t.comparison, value: t.value, currency: t.currency, unit: t.unit };
  }
  if (raw.threshold_parameter !== undefined && raw.threshold_parameter !== null) {
    if (typeof raw.threshold_parameter !== 'string' || raw.threshold_parameter.length > 120) problems.push('threshold_parameter');
    else out.threshold_parameter = raw.threshold_parameter;
  }
  return problems.length ? { problem: 'invalid_intervention', details: problems } : { value: out };
}

// ---------- support breakdown ----------
// Steady support hours per accepted unit: per_unit components contribute minutes/60; per_event components contribute
// (events per 100 accepted / 100) x (minutes per event / 60). Unknown values make the total not estimable, with the list.
export function breakdownTotal(breakdown) {
  const missing = [], parts = [];
  let total = 0;
  for (const c of breakdown?.components ?? []) {
    if (c.phase !== 'steady') continue;
    if (c.mode === 'per_unit') {
      if (!isNum(c.minutes_per_accepted_unit)) { missing.push(`breakdown.${c.id}.minutes_per_accepted_unit`); continue; }
      const h = c.minutes_per_accepted_unit / 60;
      parts.push({ id: c.id, kind: c.kind, hours_per_unit: h, formula: `${c.minutes_per_accepted_unit} min / 60` });
      total += h;
    } else {
      const miss = ['events_per_100_accepted', 'minutes_per_event'].filter((k) => !isNum(c[k]));
      if (miss.length) { missing.push(...miss.map((k) => `breakdown.${c.id}.${k}`)); continue; }
      const h = (c.events_per_100_accepted / 100) * (c.minutes_per_event / 60);
      parts.push({ id: c.id, kind: c.kind, hours_per_unit: h, formula: `(${c.events_per_100_accepted} / 100) x (${c.minutes_per_event} min / 60)` });
      total += h;
    }
  }
  const steady = (breakdown?.components ?? []).filter((c) => c.phase === 'steady');
  if (!steady.length) return { status: 'not_estimable', missing: ['breakdown.components'], parts, reason: 'No steady-operation support component entered.' };
  return missing.length ? { status: 'not_estimable', missing, parts } : { status: 'ok', hours_per_unit: total, parts };
}

// The attribution of the aggregate support input when it is the breakdown total. A sum is a calculation of its inputs,
// never a separate measurement: it keeps the evidence of its components and is never stronger than they are. Every
// steady component with the same core basis keeps that basis (all measured stays measured, all quoted stays quoted);
// any mix, or any component whose basis is unknown or not a core basis, makes the total a user assumption. The date of
// an earlier value is dropped, and the source names the derivation and the component bases.
const CORE_BASES = ['measured', 'quoted', 'vendor_claim', 'user_assumption'];
export function derivedSupportAttribution(breakdown, total) {
  const steady = (breakdown?.components ?? []).filter((c) => c.phase === 'steady');
  const bases = steady.map((c) => (CORE_BASES.includes(c.basis) ? c.basis : 'unknown'));
  const basis = bases.length && bases.every((x) => x === bases[0]) && bases[0] !== 'unknown' ? bases[0] : 'user_assumption';
  const counts = Object.entries(bases.reduce((a, x) => ({ ...a, [x]: (a[x] ?? 0) + 1 }), {})).map(([k, n]) => `${k} ${n}`).join(', ');
  const source = `Derived: sum of the steady support breakdown components (${(total?.parts ?? []).map((p) => `${p.id} ${p.formula}`).join(' + ')}); component bases: ${counts || 'none'}. A calculation of these inputs, not a separate measurement.`.slice(0, MAX_TEXT);
  return { basis, source, date: '' };
}

// Installation hours, by who pays: kept apart from recurring support and from the cash flow.
export function installationSummary(breakdown, labourRate) {
  const by = { existing_staff: 0, new_cash: 0, in_quote: 0, unknown: 0 };
  const missing = [];
  let any = false;
  for (const c of breakdown?.components ?? []) {
    if (c.phase !== 'installation') continue;
    any = true;
    if (!isNum(c.hours_once)) { missing.push(`breakdown.${c.id}.hours_once`); continue; }
    by[c.paid_by] += c.hours_once;
  }
  if (!any) return null;
  const notes = [];
  if (by.existing_staff) notes.push(`Existing staff installation time (${round(by.existing_staff, 2)} h once) is an allocated cost of time already paid${isNum(labourRate) ? ` (about ${round(by.existing_staff * labourRate, 2)} at the loaded labour cost)` : ''}. It is shown here and not added to the cash flow.`);
  if (by.new_cash) notes.push(`New cash for installation work (${round(by.new_cash, 2)} h once) is not added automatically: enter its cost in the initial costs (integration, setup or training) of the scenario so it is counted once.`);
  if (by.in_quote) notes.push(`Installation work inside a quoted setup fee (${round(by.in_quote, 2)} h once) is excluded here so it is not counted twice.`);
  if (by.unknown) notes.push(`Installation hours with unknown payer (${round(by.unknown, 2)} h once) stay unknown: say whether staff, new cash or the supplier quote covers them.`);
  return { hours_once: by, existing_staff_allocated_cost: by.existing_staff && isNum(labourRate) ? by.existing_staff * labourRate : by.existing_staff ? null : 0, recurring: false, missing, notes };
}

// ---------- evaluation helpers ----------
function scenarioOf(file, index) { return file?.scenarios?.[index ?? 0] ?? null; }
function withSupport(file, index, hoursPerUnit) {
  const f = clone(file);
  const sc = scenarioOf(f, index);
  sc.support.hours_per_unit = { ...(sc.support.hours_per_unit ?? {}), value: hoursPerUnit };
  return f;
}
function evaluate(file, index, output) {
  const r = E.compute(file, scenarioOf(file, index));
  const o = r.outputs[output];
  return { result: r, output: o, value: o && o.status === 'ok' ? o.value : null };
}
// Inputs eligible for the local sensitivity and the threshold: entered (not null), continuous, used by this scenario's
// kind and capacity mode, never demand or the horizon. With an applied breakdown, the aggregate support input is replaced
// by the breakdown's components.
export function eligibleParameters(file, index, breakdown) {
  const sc = scenarioOf(file, index);
  const out = [], skipped = [];
  const applied = isNum(breakdown?.applied_value);
  const kindOff = sc.kind === 'purchase' ? /^raas\./ : /^purchase\./;
  const modeOff = sc.capacity_mode === 'factored' ? /^capacity\.accepted_per_hour$/ : /^capacity\.(availability|use|attempts_per_hour|accepted_fraction)$/;
  const consider = (spec, base, path, root) => {
    const v = get(root, spec.path + '.value');
    if (NEVER_VARIED.has(path)) return skipped.push({ parameter: path, reason: path === 'task.demand' ? 'stated demand is not varied' : 'not a local input' });
    if (base === 'scenario' && (kindOff.test(spec.path) || modeOff.test(spec.path))) return skipped.push({ parameter: path, reason: 'not used by this scenario kind or capacity mode' });
    if (applied && spec.path === 'support.hours_per_unit') return skipped.push({ parameter: path, reason: 'replaced by the applied support breakdown' });
    if (DISCRETE.has(spec.check)) return skipped.push({ parameter: path, reason: 'discrete input (whole years or months)' });
    if (!isNum(v)) return skipped.push({ parameter: path, reason: 'unknown (not entered)' });
    out.push({ parameter: path, label: spec.label, unit: E.unitOf(spec, file.currency), value: v, check: spec.check });
  };
  E.TASK_FIELDS.forEach((s) => consider(s, 'task', s.path, file));
  E.BASELINE_FIELDS.forEach((s) => consider(s, 'baseline', s.path, file));
  E.SCENARIO_FIELDS.forEach((s) => consider(s, 'scenario', 'scenario.' + s.path, sc));
  if (applied) for (const c of breakdown.components ?? []) {
    if (c.phase !== 'steady') continue;
    for (const k of c.mode === 'per_unit' ? ['minutes_per_accepted_unit'] : ['events_per_100_accepted', 'minutes_per_event']) {
      const path = `breakdown.${c.id}.${k}`;
      if (!isNum(c[k])) skipped.push({ parameter: path, reason: 'unknown (not entered)' });
      else out.push({ parameter: path, label: `${c.label || c.kind}: ${COMPONENT_UNITS[k]}`, unit: COMPONENT_UNITS[k], value: c[k], check: 'nonneg' });
    }
  }
  return { parameters: out, skipped };
}
// The file (and breakdown) with one parameter set to a value, the breakdown's total applied when it is in use.
function setParameter(file, index, breakdown, parameter, value) {
  let f = clone(file);
  let b = breakdown ? clone(breakdown) : null;
  if (parameter.startsWith('breakdown.')) {
    const [, id, k] = parameter.split('.');
    const c = b.components.find((x) => x.id === id);
    c[k] = value;
  } else if (parameter.startsWith('scenario.')) {
    const sc = scenarioOf(f, index);
    const path = parameter.slice('scenario.'.length).split('.');
    sc[path[0]][path[1]] = { ...(sc[path[0]][path[1]] ?? {}), value };
  } else {
    const path = parameter.split('.');
    f[path[0]][path[1]] = { ...(f[path[0]][path[1]] ?? {}), value };
  }
  if (b && isNum(b.applied_value)) {
    const t = breakdownTotal(b);
    if (t.status !== 'ok') return null;
    f = withSupport(f, index, t.hours_per_unit);
  }
  return f;
}
const domainOf = (check, v) => {
  if (check === 'fraction') return [0, 1];
  if (check === 'life') return [1 / 12, 100];
  if (check === 'pos') return [Number.MIN_VALUE, Math.max(v * 10, v + 1)];
  return [0, v > 0 ? v * 10 : 1];
};

// ---------- the analysis ----------
// file: the scenario's economics-core file; intervention: { scenario_index, breakdown, target, threshold_parameter }.
export function analyse(file, intervention = {}) {
  const index = intervention.scenario_index ?? 0;
  const v = E.validateFile(file);
  if (!v.ok) return { version: ANALYSIS_VERSION, status: 'not_estimable', reason: 'Scenario inputs are invalid.', errors: v.errors.slice(0, 10) };
  const sc = scenarioOf(file, index);
  if (!sc) return { version: ANALYSIS_VERSION, status: 'not_estimable', reason: 'No scenario at this position.', missing: [`scenarios[${index}]`] };
  const out = { version: ANALYSIS_VERSION, label: LABEL, scenario_index: index, scenario_label: sc.label ?? null, currency: file.currency, notes: [] };
  const breakdown = intervention.breakdown ?? null;
  const rate = get(file, 'baseline.labour_rate.value');

  // 1. The support breakdown and whether it is applied, once.
  let effective = file;
  if (breakdown) {
    const total = breakdownTotal(breakdown);
    const aggregate = get(sc, 'support.hours_per_unit.value');
    const b = { total, installation: installationSummary(breakdown, rate), applied: false, state: 'not_applied' };
    if (isNum(breakdown.applied_value)) {
      b.applied = true;
      if (total.status !== 'ok') b.state = 'applied_but_now_incomplete';
      else if (Math.abs(total.hours_per_unit - breakdown.applied_value) > 1e-12) b.state = 'breakdown_changed_since_applied';
      else if (!isNum(aggregate) || Math.abs(aggregate - breakdown.applied_value) > 1e-12) b.state = 'aggregate_differs_from_applied';
      else b.state = 'applied';
    } else if (total.status === 'ok' && isNum(aggregate) && Math.abs(aggregate - total.hours_per_unit) > 1e-12) b.state = 'not_applied_aggregate_differs';
    b.message = {
      applied: 'The support input of the scenario is the breakdown total, applied once. Interventions are inside it: do not enter them again elsewhere.',
      applied_but_now_incomplete: 'The breakdown was applied but now has unknown values. The analysis is not estimable until they are entered or the breakdown is applied again.',
      breakdown_changed_since_applied: 'The breakdown changed after it was applied. The scenario still uses the applied value; review and apply again to use the new total.',
      aggregate_differs_from_applied: 'The aggregate support input was edited after the breakdown was applied. Apply the breakdown again or remove it; both are never added.',
      not_applied_aggregate_differs: 'The breakdown total differs from the aggregate support input. Nothing is overwritten: apply the breakdown to use it.',
      not_applied: 'The breakdown is shown for review and is not used until you apply it.',
    }[b.state];
    out.support_breakdown = b;
    if (b.applied && b.state !== 'applied') return { ...out, status: 'not_estimable', reason: b.message, missing: total.missing ?? [] };
  }

  // 2. The base scenario.
  const base = E.compute(effective, sc);
  out.base = { feasibility: base.outputs.supported_capacity.feasibility ?? null, outputs: Object.fromEntries(Object.entries(TARGET_OUTPUTS).map(([k]) => [k, base.outputs[k]])) };

  // 3. Queue utilisation (necessary condition only).
  if (breakdown?.concurrent_operators && base.outputs.supported_capacity.status === 'ok') {
    const H = get(sc, 'capacity.hours.value');
    const q = base.outputs.supported_capacity.value;
    const events = (breakdown.components ?? []).filter((c) => c.phase === 'steady' && c.mode === 'per_event');
    const missing = events.flatMap((c) => ['events_per_100_accepted', 'minutes_per_event'].filter((k) => !isNum(c[k])).map((k) => `breakdown.${c.id}.${k}`));
    if (!isNum(H) || H <= 0 || missing.length || !events.length) out.queue = { status: 'not_estimable', missing: [...(!isNum(H) || H <= 0 ? ['scenario.capacity.hours'] : []), ...missing, ...(!events.length ? ['breakdown: an event-based component'] : [])], label: QUEUE_LABEL };
    else {
      const load = events.reduce((a, c) => a + (q / H) * (c.events_per_100_accepted / 100) * (c.minutes_per_event / 60), 0);
      const rho = load / breakdown.concurrent_operators;
      out.queue = { status: 'ok', label: QUEUE_LABEL, load_operators: load, concurrent_operators: breakdown.concurrent_operators, rho, condition: rho < 1 ? 'necessary_condition_met' : 'saturated', formula: 'rho = sum over event components of (accepted units per scheduled hour x events per accepted unit x hours per event) / concurrent operators', support_confirmed: false,
        note: rho < 1 ? 'Average load is below the people available, which is necessary but not sufficient: queues, response time and simultaneous events can still exceed it.' : 'The stated operators cannot serve the average intervention load: the supported capacity is not established at this staffing.' };
    }
  }

  // 4. The target and where it stands now.
  const t = intervention.target;
  if (!t) return { ...out, status: 'no_target', reason: 'State an economic target (output, at most or at least, value) to rank the inputs and look for a threshold.' };
  const spec = TARGET_OUTPUTS[t.output];
  if (t.currency !== file.currency || t.unit !== spec.unit(file.currency)) return { ...out, status: 'not_estimable', reason: `The target must be in ${spec.unit(file.currency)}: no implicit currency or period conversion.` };
  out.target = { ...t, label: spec.label };
  const y0 = base.outputs[t.output];
  if (y0.status !== 'ok') return { ...out, status: 'not_estimable', reason: y0.reason ?? 'The target output is not estimable with the inputs entered.', missing: y0.missing ?? [] };
  const meets = (y) => (t.comparison === 'at_most' ? y <= t.value + 1e-9 : y >= t.value - 1e-9);
  out.target.current = y0.value;
  out.target.met = meets(y0.value);

  // 5. Conditional local sensitivity.
  const { parameters, skipped } = eligibleParameters(effective, index, breakdown?.applied_value != null ? breakdown : null);
  const ranked = [];
  for (const p of parameters) {
    if (p.value === 0) { skipped.push({ parameter: p.parameter, reason: 'entered as zero: a relative change of 10% is zero' }); continue; }
    const [dlo, dhi] = domainOf(p.check, p.value);
    const lo = Math.max(dlo, p.value * 0.9), hi = Math.min(dhi, p.value * 1.1);
    const fLo = setParameter(effective, index, breakdown, p.parameter, lo), fHi = setParameter(effective, index, breakdown, p.parameter, hi);
    const yLo = fLo && evaluate(fLo, index, t.output).value, yHi = fHi && evaluate(fHi, index, t.output).value;
    if (yLo === null || yHi === null || yLo === undefined || yHi === undefined) { skipped.push({ parameter: p.parameter, reason: 'target not estimable at one end of the local range' }); continue; }
    ranked.push({ parameter: p.parameter, label: p.label, unit: p.unit, value: p.value, low: lo, high: hi, clipped: lo !== p.value * 0.9 || hi !== p.value * 1.1, output_low: yLo, output_high: yHi, effect: Math.max(Math.abs(yLo - y0.value), Math.abs(yHi - y0.value)) });
  }
  ranked.sort((a, b) => b.effect - a.effect || a.parameter.localeCompare(b.parameter));
  out.sensitivity = { label: SENSITIVITY_LABEL, ranked, excluded: skipped, largest_local_effect: ranked[0] && ranked[0].effect > 0 ? ranked[0].parameter : null };

  // 6. Threshold on one parameter (chosen, or the largest local effect).
  const chosen = intervention.threshold_parameter ?? out.sensitivity.largest_local_effect;
  const p = parameters.find((x) => x.parameter === chosen);
  out.threshold = !chosen ? { status: 'not_estimable', reason: 'No eligible input changes the target locally.' }
    : !p ? { status: 'not_estimable', parameter: chosen, reason: 'This input is not eligible (unknown, discrete, not used by this scenario, or replaced by the breakdown).' }
    : threshold(effective, index, breakdown, p, t, meets);
  return { ...out, status: 'ok' };
}

function threshold(file, index, breakdown, p, t, meets) {
  const [dlo, dhi] = domainOf(p.check, p.value);
  const N = 200;
  const xs = [], ys = [];
  for (let i = 0; i <= N; i += 1) {
    const x = dlo + (dhi - dlo) * (i / N);
    const f = setParameter(file, index, breakdown, p.parameter, x);
    const y = f ? evaluate(f, index, t.output).value : null;
    xs.push(x); ys.push(y);
  }
  const domain = { low: dlo, high: dhi, unit: p.unit, points: N + 1, basis: p.check === 'fraction' ? 'valid range of a fraction' : p.check === 'life' ? 'valid range of a useful life' : 'zero to ten times the entered value' };
  const base = { parameter: p.parameter, label: p.label, unit: p.unit, current: p.value, domain, assumptions: 'Every other input held at its entered value. Conditional on this scenario; not a forecast of technical improvement.' };
  if (ys.some((y) => y === null || y === undefined)) return { ...base, status: 'not_estimable', reason: 'The target is not estimable over part of the searched domain (for example no accepted output at one end).' };
  const range = Math.max(...ys) - Math.min(...ys);
  if (range < 1e-9 * Math.max(1, Math.abs(ys[0]))) return { ...base, status: 'not_estimable', reason: 'The target does not respond to this input over the searched domain (flat response).' };
  const steps = ys.slice(1).map((y, i) => y - ys[i]);
  const up = steps.every((d) => d >= -1e-9 * range), down = steps.every((d) => d <= 1e-9 * range);
  if (!up && !down) return { ...base, status: 'not_estimable', reason: 'The target does not move in one direction over the searched domain (non-monotonic), so a single threshold would be misleading.' };
  if (steps.some((d) => Math.abs(d) > 0.25 * range)) return { ...base, status: 'not_estimable', reason: 'The target jumps over the searched domain (discontinuous response), so a threshold would be misleading.' };
  const ok = ys.map(meets);
  if (ok.every(Boolean)) return { ...base, status: 'met_across_domain', reason: 'The target is met over the whole searched domain of this input.' };
  if (!ok.some(Boolean)) return { ...base, status: 'not_reachable', reason: 'The target is not reached anywhere in the searched domain of this input; another input, or several at once, would have to change.' };
  // Bracket the crossing and bisect between two sampled points (continuous and monotonic there).
  let i = ok.findIndex((v, k) => k > 0 && v !== ok[k - 1]);
  let a = xs[i - 1], b = xs[i], fa = ys[i - 1] - t.value;
  for (let k = 0; k < 80; k += 1) {
    const m = (a + b) / 2;
    const ym = evaluate(setParameter(file, index, breakdown, p.parameter, m), index, t.output).value;
    if ((ym - t.value) * fa > 0) { a = m; fa = ym - t.value; } else b = m;
  }
  const x = (a + b) / 2;
  const below = ok[0];
  return { ...base, status: 'ok', value: x, condition: below ? 'at_most' : 'at_least', statement: `Conditional on the other inputs, the target holds when ${p.label} is ${below ? 'at most' : 'at least'} ${round(x, 6)} ${p.unit}.` };
}

// ---------- proposal from pilot observations ----------
// observations: [{ parameter, value, unit, basis, source: { kind, id, label, date } }]. Units must match exactly (no
// conversion). Returns the proposed breakdown/file and the visible mapping; never changes the inputs it was given.
export function propose(file, intervention, observations) {
  const index = intervention?.scenario_index ?? 0;
  const sc = scenarioOf(file, index);
  if (!sc || !E.validateFile(file).ok) return { status: 'not_estimable', reason: 'Scenario inputs are invalid.' };
  const f = clone(file);
  const b = intervention?.breakdown ? clone(intervention.breakdown) : null;
  const mapping = [], rejected = [];
  for (const o of Array.isArray(observations) ? observations.slice(0, 20) : []) {
    const reject = (reason) => rejected.push({ parameter: o?.parameter ?? null, reason });
    if (!o || typeof o.parameter !== 'string' || !isNum(o.value)) { reject('parameter and numeric value required'); continue; }
    if (o.parameter.startsWith('breakdown.')) {
      const [, id, k] = o.parameter.split('.');
      const c = b?.components.find((x) => x.id === id);
      if (!c || !COMPONENT_UNITS[k] || k === 'hours_once' || (c.mode === 'per_unit') !== (k === 'minutes_per_accepted_unit')) { reject('no such breakdown input'); continue; }
      if (o.unit !== COMPONENT_UNITS[k]) { reject(`unit must be ${COMPONENT_UNITS[k]} (no conversion)`); continue; }
      if (o.value < 0) { reject('must be zero or more'); continue; }
      mapping.push({ parameter: o.parameter, label: `${c.label || c.kind}: ${COMPONENT_UNITS[k]}`, from: c[k] ?? null, to: o.value, unit: o.unit, basis: o.basis ?? 'unknown', source: o.source ?? null });
      c[k] = o.value; c.basis = BASES.includes(o.basis) ? o.basis : 'unknown'; if (o.source?.label) c.source = String(o.source.label).slice(0, MAX_TEXT); if (o.source?.date) c.date = o.source.date;
    } else if (o.parameter.startsWith('scenario.')) {
      const path = o.parameter.slice('scenario.'.length);
      const spec = E.SCENARIO_FIELDS.find((s) => s.path === path);
      if (!spec || path === 'support.hours_per_unit' && isNum(b?.applied_value)) { reject(spec ? 'replaced by the applied support breakdown: map the observation to a breakdown input' : 'no such scenario input'); continue; }
      if (o.unit !== E.unitOf(spec, f.currency)) { reject(`unit must be ${E.unitOf(spec, f.currency)} (no conversion)`); continue; }
      const [a, k] = path.split('.');
      const prev = f.scenarios[index][a][k] ?? {};
      mapping.push({ parameter: o.parameter, label: spec.label, from: prev.value ?? null, to: o.value, unit: o.unit, basis: o.basis ?? 'user_assumption', source: o.source ?? null });
      f.scenarios[index][a][k] = { ...prev, value: o.value, unit: o.unit, basis: CORE_BASES.includes(o.basis) ? o.basis : 'user_assumption', source: String(o.source?.label ?? '').slice(0, 2000), date: String(o.source?.date ?? '') };
    } else reject('only scenario and breakdown inputs can be updated from observations');
  }
  if (!mapping.length) return { status: 'not_estimable', reason: 'No observation maps to a scenario input with the same unit.', rejected, missing: ['an accepted observation with a parameter and matching unit'], question: 'Which pilot measurement gives this input, in which unit and over which window?' };
  // Re-apply the breakdown total if it was applied before: the proposal is a new reviewed application, shown as such.
  let nextIntervention = { ...(intervention ?? {}), ...(b ? { breakdown: b } : {}) };
  if (b && isNum(b.applied_value)) {
    const t = breakdownTotal(b);
    if (t.status !== 'ok') return { status: 'not_estimable', reason: 'The breakdown has unknown values after the update.', missing: t.missing, rejected };
    const attr = derivedSupportAttribution(b, t);
    mapping.push({ parameter: 'scenario.support.hours_per_unit', label: 'Support and rework hours per accepted unit (breakdown total, applied once)', from: b.applied_value, to: t.hours_per_unit, unit: 'h/unit', basis: attr.basis, derived: true, source: { kind: 'breakdown', label: attr.source } });
    b.applied_value = t.hours_per_unit;
    f.scenarios[index].support.hours_per_unit = { ...(f.scenarios[index].support.hours_per_unit ?? {}), value: t.hours_per_unit, unit: 'h/unit', ...attr };
  }
  const before = analyse(file, intervention ?? {}), after = analyse(f, nextIntervention);
  return { status: 'ok', label: 'Proposed update for review. The reviewed scenario is kept; saving creates a new draft scenario that records this mapping.', mapping, rejected, proposed: { economics: f, intervention: nextIntervention }, before: before.base?.outputs ?? null, after: after.base?.outputs ?? null, target_before: before.target ?? null, target_after: after.target ?? null };
}

function round(v, d) { const f = 10 ** d; return Math.round(v * f) / f; }
