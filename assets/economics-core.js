/* Robot deployment economics, calculation core v0.1 (Javier, 1 Dec 2026). Pure and dependency-free: the same file runs
   in the browser (window.WHEconomics, for assets/economics.js) and in Node (tools/test-economics.mjs), so any later
   server or agent consumer can reuse it without drift. Normative basis: cost per accepted task (ops/agente-robot-
   integration.md) and the calculation contract of the reviewed brief:
   - one task, one currency, one period; every scenario serves the same demand under the same acceptance criteria;
   - unknown is null, never zero; a missing input makes only its dependent outputs "not_estimable", with the list;
   - capacity has two exclusive modes (factored or observed); human support can limit it, never add to it;
   - demand the scenario does not serve is delivered by the baseline process and costed;
   - released hours are capacity, not cash; cash benefits use an explicit realization fraction;
   - cash flow excludes depreciation; allocated cost per accepted task documents it; nothing is counted twice;
   - no VAT, taxes, financing or discounting; residual value and replacements are excluded unless entered.
   Results are scenarios based on the user's inputs, never measured deployment ROI. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WHEconomics = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SCHEMA_VERSION = 'whyhumanoid.economics-scenario/0.1';
  var MODEL_VERSION = '0.1.0';
  var BASES = ['measured', 'quoted', 'vendor_claim', 'user_assumption', 'illustrative'];
  var MAX_TEXT = 2000;
  var MAX_SCENARIOS = 4;

  // Every numeric input: where it lives, its unit (C = the file's currency), its constraint and whether a blank value
  // is a declared exclusion (optional) or a missing input. Labels are the public form labels.
  var F = function (path, unit, check, label, optional) { return { path: path, unit: unit, check: check, label: label, optional: !!optional }; };
  var TASK_FIELDS = [
    F('task.demand', 'units/year', 'nonneg', 'Eligible demand'),
    F('task.horizon_years', 'years', 'posint', 'Analysis horizon'),
  ];
  var BASELINE_FIELDS = [
    F('baseline.hours_per_unit', 'h/unit', 'nonneg', 'Hours per accepted unit today'),
    F('baseline.labour_rate', 'C/h', 'nonneg', 'Loaded labour cost'),
    F('baseline.other_costs', 'C/year', 'nonneg', 'Other attributable costs today', true),
  ];
  var SCENARIO_FIELDS = [
    F('capacity.hours', 'h/year', 'nonneg', 'Scheduled robot hours'),
    F('capacity.availability', 'fraction', 'fraction', 'Availability (A)'),
    F('capacity.use', 'fraction', 'fraction', 'Productive use of available time (U)'),
    F('capacity.attempts_per_hour', 'attempts/h', 'nonneg', 'Attempts per productive hour (R)'),
    F('capacity.accepted_fraction', 'fraction', 'fraction', 'Accepted fraction (Y)'),
    F('capacity.accepted_per_hour', 'units/h', 'nonneg', 'Observed accepted units per scheduled hour'),
    F('support.hours_per_unit', 'h/unit', 'nonneg', 'Support and rework hours per accepted unit'),
    F('support.available_hours', 'h/year', 'nonneg', 'Support hours available', true),
    F('support.incremental_staffing', 'C/year', 'nonneg', 'New staffing cash'),
    F('purchase.equipment', 'C', 'nonneg', 'Equipment'),
    F('purchase.setup', 'C', 'nonneg', 'Integration, setup and commissioning'),
    F('purchase.other_initial', 'C', 'nonneg', 'Training, safety work and site changes'),
    F('purchase.refundable_deposit', 'C', 'nonneg', 'Refundable deposit', true),
    F('purchase.useful_life_years', 'years', 'pos', 'Useful life'),
    F('purchase.residual_value', 'C', 'nonneg', 'Residual value', true),
    F('purchase.replacement', 'C', 'nonneg', 'Replacement at end of useful life', true),
    F('raas.setup_fee', 'C', 'nonneg', 'Setup fee'),
    F('raas.annual_fees', 'C/year', 'nonneg', 'Recurring fees'),
    F('raas.minimum_term_years', 'years', 'pos', 'Minimum term', true),
    F('operation.software', 'C/year', 'nonneg', 'Software and AI'),
    F('operation.maintenance', 'C/year', 'nonneg', 'Maintenance and support contracts'),
    F('operation.energy', 'C/year', 'nonneg', 'Energy and consumables'),
    F('operation.other', 'C/year', 'nonneg', 'Insurance and other operating costs'),
    F('economics.realization', 'fraction', 'fraction', 'Cash realization of released labour'),
    F('economics.other_benefits', 'C/year', 'nonneg', 'Other justified cash benefits', true),
    F('economics.ramp_months', 'months', 'nonnegint', 'Months before benefits start', true),
    F('economics.realization_low', 'fraction', 'fraction', 'Sensitivity: low realization', true),
    F('economics.realization_high', 'fraction', 'fraction', 'Sensitivity: high realization', true),
  ];
  // Fields a scenario kind or capacity mode never uses: they are ignored, and listed as ignored if filled.
  var KIND_FIELDS = { purchase: /^purchase\./, raas: /^raas\./ };
  var MODE_FIELDS = { factored: /^capacity\.(availability|use|attempts_per_hour|accepted_fraction)$/, observed: /^capacity\.accepted_per_hour$/ };

  var get = function (obj, path) { return path.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj); };
  var isNum = function (v) { return typeof v === 'number' && isFinite(v); };
  var unitOf = function (spec, currency) { return spec.unit.replace(/\bC\b/, currency); };

  // ---------- validation ----------
  function checkValue(check, v) {
    if (check === 'fraction') return v >= 0 && v <= 1;
    if (check === 'nonneg') return v >= 0;
    if (check === 'pos') return v > 0;
    if (check === 'posint') return v > 0 && Math.floor(v) === v && v <= 50;
    if (check === 'nonnegint') return v >= 0 && Math.floor(v) === v && v <= 600;
    return true;
  }
  var CHECK_TEXT = { fraction: 'between 0 and 1', nonneg: 'zero or more', pos: 'more than zero', posint: 'a whole number of years from 1 to 50', nonnegint: 'a whole number of months from 0 to 600' };
  function validText(v, max) { return v === undefined || v === null || (typeof v === 'string' && v.length <= (max || MAX_TEXT)); }

  function validateField(spec, field, currency, at, errors) {
    if (field === undefined || field === null) return;
    if (typeof field !== 'object' || Array.isArray(field)) { errors.push(at + ': must be an object with value, unit and basis'); return; }
    var v = field.value;
    if (v !== null && v !== undefined && !isNum(v)) errors.push(at + ': value must be a finite number or null');
    else if (isNum(v) && !checkValue(spec.check, v)) errors.push(at + ': ' + spec.label + ' must be ' + CHECK_TEXT[spec.check]);
    if (field.unit !== undefined && field.unit !== unitOf(spec, currency)) errors.push(at + ': unit must be ' + unitOf(spec, currency) + ' (no implicit conversion)');
    if (field.basis !== undefined && BASES.indexOf(field.basis) < 0) errors.push(at + ': basis must be one of ' + BASES.join(', '));
    ['source', 'date', 'conditions'].forEach(function (k) { if (!validText(field[k])) errors.push(at + ': ' + k + ' must be text up to ' + MAX_TEXT + ' characters'); });
    if (field.range !== undefined && field.range !== null) {
      var r = field.range;
      if (!Array.isArray(r) || r.length !== 2 || !r.every(isNum)) errors.push(at + ': range must be two finite numbers');
      else if (r[0] > r[1]) errors.push(at + ': range endpoints must be ordered (low first)');
      else if (!checkValue(spec.check, r[0]) || !checkValue(spec.check, r[1])) errors.push(at + ': range must be ' + CHECK_TEXT[spec.check]);
    }
  }

  function validateFile(file) {
    var errors = [];
    if (!file || typeof file !== 'object' || Array.isArray(file)) return { ok: false, errors: ['The file must be a JSON object.'] };
    if (file.schema_version !== SCHEMA_VERSION) errors.push('schema_version must be ' + SCHEMA_VERSION);
    var currency = file.currency;
    if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) { errors.push('currency must be a three-letter code, such as EUR or USD'); currency = 'C'; }
    var task = file.task || {};
    ['name', 'unit', 'acceptance'].forEach(function (k) { if (!validText(task[k], 500)) errors.push('task.' + k + ' must be text up to 500 characters'); });
    TASK_FIELDS.concat(BASELINE_FIELDS).forEach(function (s) { validateField(s, get(file, s.path), currency, s.path, errors); });
    if (!Array.isArray(file.scenarios) || !file.scenarios.length) errors.push('scenarios must be a non-empty list');
    else if (file.scenarios.length > MAX_SCENARIOS) errors.push('at most ' + MAX_SCENARIOS + ' scenarios');
    else file.scenarios.forEach(function (sc, i) {
      var at = 'scenarios[' + i + ']';
      if (!sc || typeof sc !== 'object') { errors.push(at + ' must be an object'); return; }
      if (!validText(sc.label, 120)) errors.push(at + '.label must be text up to 120 characters');
      if (sc.kind !== 'purchase' && sc.kind !== 'raas') errors.push(at + '.kind must be purchase or raas');
      if (sc.capacity_mode !== 'factored' && sc.capacity_mode !== 'observed') errors.push(at + '.capacity_mode must be factored or observed');
      if (!validText(sc.support && sc.support.notes, 1000)) errors.push(at + '.support.notes must be text up to 1000 characters');
      SCENARIO_FIELDS.forEach(function (s) { validateField(s, get(sc, s.path), currency, at + '.' + s.path, errors); });
      var lo = get(sc, 'economics.realization_low.value'), hi = get(sc, 'economics.realization_high.value');
      if (isNum(lo) && isNum(hi) && lo > hi) errors.push(at + ': sensitivity low realization must not exceed high');
    });
    return { ok: errors.length === 0, errors: errors };
  }

  // Parse an imported file: size limit first, then JSON, then the schema. Labels stay text for the caller to render.
  function parseFile(text, maxBytes) {
    var limit = maxBytes || 200000;
    if (typeof text !== 'string') return { ok: false, errors: ['The file could not be read as text.'] };
    if (text.length > limit) return { ok: false, errors: ['The file is larger than ' + Math.round(limit / 1000) + ' kB.'] };
    var data;
    try { data = JSON.parse(text); } catch (e) { return { ok: false, errors: ['The file is not valid JSON.'] }; }
    var file = data && data.inputs ? data.inputs : data;
    var v = validateFile(file);
    return v.ok ? { ok: true, file: file, errors: [] } : { ok: false, errors: v.errors };
  }

  // ---------- calculation ----------
  function compute(file, sc) {
    var missing = {}; // output -> [paths]
    var val = function (obj, path) { var f = get(obj, path); return f && isNum(f.value) ? f.value : null; };
    var need = function (out, pairs) {
      var miss = pairs.filter(function (p) { return p[0] === null; }).map(function (p) { return p[1]; });
      if (miss.length) missing[out] = (missing[out] || []).concat(miss).filter(function (x, i, a) { return a.indexOf(x) === i; });
      return miss.length === 0;
    };
    var ok = function (value, extra) { var o = { status: 'ok', value: value }; for (var k in extra) o[k] = extra[k]; return o; };
    var ne = function (out) { return { status: 'not_estimable', missing: (missing[out] || []).slice() }; };
    var notes = [];
    var ignored = [];
    var excluded = [];

    var D = val(file, 'task.demand'), N = val(file, 'task.horizon_years');
    var h = val(file, 'baseline.hours_per_unit'), rate = val(file, 'baseline.labour_rate');
    var otherBase = val(file, 'baseline.other_costs');
    if (otherBase === null) excluded.push('baseline.other_costs');
    var kind = sc.kind, mode = sc.capacity_mode;
    var p = function (path) { return val(sc, path); };
    var sp = function (path) { return 'scenario.' + path; };

    SCENARIO_FIELDS.forEach(function (s) {
      var off = (kind === 'purchase' && KIND_FIELDS.raas.test(s.path)) || (kind === 'raas' && KIND_FIELDS.purchase.test(s.path))
        || (mode === 'factored' && MODE_FIELDS.observed.test(s.path)) || (mode === 'observed' && MODE_FIELDS.factored.test(s.path));
      if (off && isNum(get(sc, s.path + '.value'))) ignored.push(sp(s.path));
    });

    // Technical capacity: one mode only; losses defined once.
    var H = p('capacity.hours');
    var qTech = null;
    if (mode === 'factored') {
      var A = p('capacity.availability'), U = p('capacity.use'), R = p('capacity.attempts_per_hour'), Y = p('capacity.accepted_fraction');
      if (need('capacity', [[D, 'task.demand'], [H, sp('capacity.hours')], [A, sp('capacity.availability')], [U, sp('capacity.use')], [R, sp('capacity.attempts_per_hour')], [Y, sp('capacity.accepted_fraction')]])) qTech = Math.min(D, H * A * U * R * Y);
    } else {
      var obs = p('capacity.accepted_per_hour');
      if (need('capacity', [[D, 'task.demand'], [H, sp('capacity.hours')], [obs, sp('capacity.accepted_per_hour')]])) qTech = Math.min(D, H * obs);
    }

    // Human support can limit capacity, never add to it.
    var s = p('support.hours_per_unit'), Sa = p('support.available_hours');
    var q = null, feasibility = 'not_checked';
    if (qTech !== null && need('capacity', [[s, sp('support.hours_per_unit')]])) {
      q = qTech;
      if (Sa === null) { feasibility = 'not_checked'; notes.push('Support capacity was not checked: enter the support hours available to confirm the workload can be served.'); }
      else if (qTech * s > Sa) {
        q = s > 0 ? Sa / s : qTech;
        feasibility = 'support_limited';
        notes.push('Support limits capacity: ' + round(qTech, 2) + ' units need ' + round(qTech * s, 1) + ' support hours, ' + round(Sa, 1) + ' are available. Results use the supported capacity of ' + round(q, 2) + ' units.');
      } else feasibility = 'supported';
    } else if (qTech !== null) q = null;
    var outCapacity = q === null ? ne('capacity') : ok(q, { technical: qTech, feasibility: feasibility });
    var fallback = q === null ? null : D - q;

    // Released hours: capacity, not cash.
    var gross = q !== null && need('released', [[h, 'baseline.hours_per_unit']]) ? q * h : null;
    if (q === null) missing.released = (missing.released || []).concat(missing.capacity || []);
    var supportHours = q !== null ? q * s : null;
    var net = gross !== null ? gross - supportHours : null;

    // Annual cash flows (steady state). Om holds only incremental project cash.
    var opex = [p('operation.software'), p('operation.maintenance'), p('operation.energy'), p('operation.other')];
    var opexPaths = ['operation.software', 'operation.maintenance', 'operation.energy', 'operation.other'].map(sp);
    var staff = p('support.incremental_staffing');
    var cashPairs = opex.map(function (v, i) { return [v, opexPaths[i]]; }).concat([[staff, sp('support.incremental_staffing')]]);
    var I0 = null, annualFees = 0, allocation = null, allocationBasis = '';
    if (kind === 'purchase') {
      var eq = p('purchase.equipment'), su = p('purchase.setup'), oi = p('purchase.other_initial'), life = p('purchase.useful_life_years');
      var residual = p('purchase.residual_value');
      if (need('cash', [[eq, sp('purchase.equipment')], [su, sp('purchase.setup')], [oi, sp('purchase.other_initial')]])) I0 = eq + su + oi;
      if (residual === null) excluded.push(sp('purchase.residual_value'));
      if (p('purchase.refundable_deposit') !== null) notes.push('The refundable deposit is cash returned later: it is not part of the initial cost or the allocated cost.');
      if (I0 !== null && need('allocated', [[life, sp('purchase.useful_life_years')]])) {
        allocation = (I0 - (residual || 0)) / life;
        allocationBasis = 'Straight-line allocation of equipment, setup and other initial costs' + (residual ? ' less residual value' : '') + ' over ' + life + ' years.';
      } else if (I0 === null) missing.allocated = (missing.allocated || []).concat(missing.cash || []);
    } else {
      var fee = p('raas.setup_fee'), fees = p('raas.annual_fees'), term = p('raas.minimum_term_years');
      if (need('cash', [[fee, sp('raas.setup_fee')], [fees, sp('raas.annual_fees')]])) { I0 = fee; annualFees = fees; }
      if (I0 !== null && N !== null) {
        var spread = term !== null ? term : N;
        allocation = I0 / spread + annualFees;
        allocationBasis = 'Recurring fees plus the setup fee spread over ' + (term !== null ? 'the ' + term + '-year minimum term' : 'the ' + N + '-year horizon') + '; no purchase depreciation.';
      } else if (I0 === null) missing.allocated = (missing.allocated || []).concat(missing.cash || []);
    }
    var Om = null;
    if (need('cash', cashPairs) && I0 !== null) Om = opex.reduce(function (a, b) { return a + b; }, 0) + staff + annualFees;

    var real = p('economics.realization'), otherBen = p('economics.other_benefits'), ramp = p('economics.ramp_months');
    if (otherBen === null) excluded.push(sp('economics.other_benefits'));
    if (ramp === null) excluded.push(sp('economics.ramp_months'));
    var Bm = null;
    if (gross !== null && need('cash', [[real, sp('economics.realization')], [rate, 'baseline.labour_rate']])) Bm = real * gross * rate + (otherBen || 0);
    else if (gross === null) missing.cash = (missing.cash || []).concat(missing.released || []);
    need('cash', [[N, 'task.horizon_years']]);

    var outAnnual = Bm !== null && Om !== null ? ok(Bm - Om, { benefit: Bm, spending: Om }) : ne('cash');
    var flows = null, outNet = ne('cash'), outRoi = ne('cash'), outPayback = ne('cash');
    if (Bm !== null && Om !== null && I0 !== null && N !== null) {
      var cf = cashFlows({ I0: I0, Bm: Bm, Om: Om, months: N * 12, ramp: ramp || 0, replacement: kind === 'purchase' ? p('purchase.replacement') : null, life: kind === 'purchase' ? p('purchase.useful_life_years') : null });
      flows = cf.monthly;
      outNet = ok(cf.cumulative, { total_benefit: cf.sumB, total_spending: cf.sumO, initial: I0 });
      var denom = I0 + cf.sumO;
      outRoi = denom > 0 ? ok((cf.sumB - I0 - cf.sumO) / denom, { formula: '(sum of benefits - initial cash - sum of incremental spending) / (initial cash + sum of incremental spending)' }) : { status: 'undefined', reason: 'Total incremental cash cost is zero.' };
      outPayback = payback(I0, flows);
      if (kind === 'purchase' && p('purchase.useful_life_years') !== null && p('purchase.useful_life_years') < N && p('purchase.replacement') === null) notes.push('The horizon is longer than the useful life and no replacement cost was entered: replacement is not modelled.');
    }

    // Allocated cost per accepted task (separate from cash flow; depreciation documented, not double counted).
    var outBaseCost = D !== null && h !== null && rate !== null ? (D > 0 ? ok((D * h * rate + (otherBase || 0)) / D) : { status: 'not_estimable', missing: [], reason: 'Demand is zero: no accepted task to divide by.' }) : { status: 'not_estimable', missing: [[D, 'task.demand'], [h, 'baseline.hours_per_unit'], [rate, 'baseline.labour_rate']].filter(function (x) { return x[0] === null; }).map(function (x) { return x[1]; }) };
    var robotShare = null;
    if (allocation !== null && q !== null && rate !== null && need('allocated', cashPairs)) robotShare = allocation + opex.reduce(function (a, b) { return a + b; }, 0) + staff + supportHours * rate;
    else { if (rate === null) need('allocated', [[rate, 'baseline.labour_rate']]); if (q === null) missing.allocated = (missing.allocated || []).concat(missing.capacity || []); }
    var outRobotCost = robotShare === null ? ne('allocated') : (q > 0 ? ok(robotShare / q, { annual: robotShare }) : { status: 'not_estimable', missing: [], reason: 'No accepted output: the cost per accepted task cannot be divided.' });
    var outTotalCost;
    if (robotShare !== null && h !== null && D !== null) outTotalCost = D > 0 ? ok((robotShare + fallback * h * rate + (otherBase || 0)) / D, { annual: robotShare + fallback * h * rate + (otherBase || 0) }) : { status: 'not_estimable', missing: [], reason: 'Demand is zero: no accepted task to divide by.' };
    else { need('allocated', [[h, 'baseline.hours_per_unit']]); outTotalCost = ne('allocated'); }

    // One-variable sensitivity: realization only. It changes cash benefits, never technical output.
    var sensitivity = [];
    if (gross !== null && Om !== null && I0 !== null && N !== null && rate !== null) {
      [['low', p('economics.realization_low')], ['base', real], ['high', p('economics.realization_high')]].forEach(function (x) {
        if (x[1] === null) return;
        var b = x[1] * gross * rate + (otherBen || 0);
        var cf2 = cashFlows({ I0: I0, Bm: b, Om: Om, months: N * 12, ramp: ramp || 0, replacement: kind === 'purchase' ? p('purchase.replacement') : null, life: kind === 'purchase' ? p('purchase.useful_life_years') : null });
        var d = I0 + cf2.sumO;
        sensitivity.push({ case: x[0], realization: x[1], annual_net_cash: b - Om, net_cash_over_horizon: cf2.cumulative, roi: d > 0 ? (cf2.sumB - I0 - cf2.sumO) / d : null, recovery: payback(I0, cf2.monthly) });
      });
    }

    return {
      id: sc.id, label: sc.label, kind: kind, capacity_mode: mode,
      outputs: {
        supported_capacity: outCapacity,
        demand_served_by_baseline: fallback === null ? ne('capacity') : ok(fallback),
        gross_released_hours: gross === null ? ne('released') : ok(gross),
        support_and_rework_hours: supportHours === null ? ne('capacity') : ok(supportHours),
        net_released_internal_hours: net === null ? ne('released') : ok(net),
        annual_net_cash: outAnnual,
        net_cash_over_horizon: outNet,
        scenario_roi: outRoi,
        recovery: outPayback,
        baseline_cost_per_accepted_task: outBaseCost,
        robot_cost_per_accepted_task: outRobotCost,
        total_cost_per_accepted_task: outTotalCost,
      },
      initial_cash: I0,
      allocation_basis: allocationBasis,
      monthly_cash_flow: flows,
      sensitivity: sensitivity,
      notes: notes,
      ignored_inputs: ignored,
      excluded_inputs: excluded,
    };
  }

  function cashFlows(o) {
    var monthly = [], cum = -o.I0, sumB = 0, sumO = 0;
    for (var m = 1; m <= o.months; m++) {
      var b = m <= o.ramp ? 0 : o.Bm / 12;
      var spend = o.Om / 12;
      if (o.replacement && o.life) { var at = o.life * 12; if (m > 1 && Math.abs(((m - 1) % at)) < 1e-9 && m - 1 >= at) spend += o.replacement; }
      sumB += b; sumO += spend; cum += b - spend;
      monthly.push({ month: m, benefit: b, spending: spend, net: b - spend, cumulative: cum });
    }
    return { monthly: monthly, cumulative: cum, sumB: sumB, sumO: sumO };
  }

  // First crossing of cumulative cash through zero, interpolated within the month (uniform flow assumed and labelled).
  function payback(I0, monthly) {
    if (I0 === 0) return { status: 'no_initial_capital' };
    var prev = -I0;
    for (var i = 0; i < monthly.length; i++) {
      var cur = monthly[i].cumulative;
      if (cur >= 0 && prev < 0) return { status: 'recovered', value: i + (-prev) / monthly[i].net, unit: 'months', approximation: 'Interpolated within the month, assuming a uniform cash flow in that month.' };
      prev = cur;
    }
    var allNonPositive = monthly.every(function (x) { return x.net <= 0; });
    return { status: 'not_recovered_within_horizon', no_recovery_under_assumptions: allNonPositive };
  }

  function round(v, d) { var f = Math.pow(10, d); return Math.round(v * f) / f; }

  function computeAll(file) {
    var v = validateFile(file);
    if (!v.ok) return { ok: false, errors: v.errors };
    return { ok: true, results: file.scenarios.map(function (sc) { return compute(file, sc); }) };
  }

  // Export: inputs with provenance, versions, date and every result with its status.
  function exportFile(file, date) {
    var r = computeAll(file);
    return {
      schema_version: SCHEMA_VERSION,
      model_version: MODEL_VERSION,
      calculation_date: date,
      label: 'Scenario based on your inputs. Not a measured deployment result, recommendation or validation of any robot.',
      exclusions: 'VAT, taxes, financing and discounting are excluded. Residual value, replacements and other benefits are excluded unless entered.',
      currency: file.currency,
      horizon_years: get(file, 'task.horizon_years.value'),
      inputs: file,
      results: r.ok ? r.results : null,
      errors: r.ok ? [] : r.errors,
    };
  }

  function emptyField(spec, currency) { return { value: null, unit: unitOf(spec, currency), basis: 'user_assumption', source: '', date: '', conditions: '' }; }
  function emptyFile(currency) {
    var c = currency || 'EUR';
    var file = { schema_version: SCHEMA_VERSION, currency: c, task: { name: '', unit: '', acceptance: '' }, baseline: {}, scenarios: [] };
    TASK_FIELDS.forEach(function (s) { file.task[s.path.split('.')[1]] = emptyField(s, c); });
    BASELINE_FIELDS.forEach(function (s) { file.baseline[s.path.split('.')[1]] = emptyField(s, c); });
    ['A', 'B'].forEach(function (id, i) {
      var sc = { id: id, label: 'Scenario ' + id, kind: i === 0 ? 'purchase' : 'raas', capacity_mode: 'observed', capacity: {}, support: { notes: '' }, purchase: {}, raas: {}, operation: {}, economics: {} };
      SCENARIO_FIELDS.forEach(function (s) { var k = s.path.split('.'); sc[k[0]][k[1]] = emptyField(s, c); });
      file.scenarios.push(sc);
    });
    return file;
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION, MODEL_VERSION: MODEL_VERSION, BASES: BASES,
    TASK_FIELDS: TASK_FIELDS, BASELINE_FIELDS: BASELINE_FIELDS, SCENARIO_FIELDS: SCENARIO_FIELDS,
    unitOf: unitOf, validateFile: validateFile, parseFile: parseFile, compute: compute, computeAll: computeAll,
    exportFile: exportFile, emptyFile: emptyFile, payback: payback, cashFlows: cashFlows,
  };
});
