/* Industrial Diversification Planner: economics, ranking and 90-day plan. Pure, no DOM, deterministic.
   Cash flow and payback come from the Deployment Planner economics core (../economics-core.js).
   Rules kept from it: unknown is null and makes only its dependent outputs not estimable, with the list of what is
   missing; no taxes, financing or discounting; results are scenarios on entered inputs, never measured results. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./text.js'), require('./model.js'), require('../economics-core.js'));
  else root.IDPCalc = factory(root.IDPText, root.IDPModel, root.WHEconomics);
})(typeof self !== 'undefined' ? self : this, function (Text, Models, Core) {
  'use strict';
  function build(lang) {
  var L = Text[lang], M = Models[lang];
  var isNum = M.isNum, EPS = 1e-9;
  var LABEL = {}; M.ECON.forEach(function (f) { LABEL[f.id] = f.label; });
  var fmt = function (v, d) { return v.toLocaleString(M.LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: d === undefined ? 2 : d, useGrouping: 'always' }); };
  var up = function (v, d) { var f = Math.pow(10, d); return Math.ceil(v * f - EPS) / f; }; // thresholds never round below themselves

  // A minimum price is shown rounded up, so the displayed figure still meets the condition.
  var fmtUp = function (v) { var d = v < 1 ? 4 : 2; return fmt(up(v, d), d); };

  // Smallest whole annual volume whose margin, after a setup per started lot, covers an annual amount.
  // Within one lot the result only grows with volume, so the first lot whose best case covers it holds the answer.
  function minVolume(margin, setupPerLot, goodPerLot, amount) {
    if (amount <= 0 && setupPerLot === 0) return 0;
    var net = margin * goodPerLot - setupPerLot;
    if (margin <= 0 || net <= EPS) return null;
    for (var k = Math.max(1, Math.ceil(amount / net - EPS)), n = 0; n < 200000; k++, n++) {
      var last = Math.floor(k * goodPerLot + EPS), first = Math.floor((k - 1) * goodPerLot + EPS) + 1;
      var v = Math.max(first, Math.ceil((amount + k * setupPerLot) / margin - EPS));
      if (v <= last) return v <= 1e12 ? v : null;
    }
    return null;
  }

  function economics(o, volumes) {
    var x = {}, notes = [];
    M.ECON.forEach(function (f) { var r = o.econ[f.id]; x[f.id] = r && isNum(r.value) ? r.value : null; });
    var miss = function (ids) { return ids.filter(function (id) { return x[id] === null; }); };
    var out = function (ids, fn) { var m = miss(ids); return m.length ? { status: 'not_estimable', missing: m } : fn(); };
    var ok = function (v, extra) { var r = { status: 'ok', value: v }; for (var k in extra || {}) r[k] = extra[k]; return r; };
    var never = function (reason) { return { status: 'not_reached', reason: reason }; };

    var y = x.yield === null ? null : x.yield / 100;
    var varIds = ['material', 'cycle', 'rate', 'other_variable', 'yield'], setupIds = ['setup_hours', 'rate', 'lot', 'yield'];
    var unit = miss(varIds).length ? null : (x.material + x.cycle / 60 * x.rate) / y + x.other_variable;
    var S = miss(setupIds).length ? null : x.setup_hours * x.rate, good = miss(['lot', 'yield']).length ? null : x.lot * y;
    var lots = function (v) { return v > 0 ? Math.ceil(v / good - EPS) : 0; };
    var hours = function (v) { return v / y * x.cycle / 60 + lots(v) * x.setup_hours; };
    var capIds = ['cycle', 'setup_hours', 'lot', 'yield', 'available_hours'];
    var capacity = out(capIds, function () {
      var c = x.cycle / 60, perLot = x.lot * c + x.setup_hours, full = Math.floor(x.available_hours / perLot + EPS), rest = x.available_hours - full * perLot;
      var pieces = full * x.lot + Math.min(x.lot, Math.max(0, (rest - x.setup_hours) / c));
      return ok(Math.floor(pieces * y + EPS));
    });
    var required = out(['volume', 'cycle', 'setup_hours', 'lot', 'yield'], function () { return ok(hours(x.volume), { available: x.available_hours }); });
    var served = null;
    if (x.volume !== null && capacity.status === 'ok') {
      served = Math.min(x.volume, capacity.value);
      if (served < x.volume) notes.push(L('La capacidad disponible permite {0} de las {1} piezas pedidas. El resultado anual usa solo las que caben.', fmt(served, 0), fmt(x.volume, 0)));
    }
    if (x.buyer_tooling === null && x.tooling > 0) notes.push(L('Sin dato de reparto del utillaje. El cálculo supone que lo paga todo la planta.'));
    if (x.ramp_months === null) notes.push(L('Sin dato de plazo hasta la primera venta. El cálculo supone ventas desde el primer mes.'));
    if (x.contract_months === null) notes.push(L('Sin compromiso de compra conocido. No se compara con el plazo de recuperación.'));

    var initial = out(['capex', 'tooling', 'qualification_cost'], function () { return ok(x.capex + x.tooling * (1 - (x.buyer_tooling || 0) / 100) + x.qualification_cost); });
    var F = x.fixed_annual, N = x.horizon_years, ramp = x.ramp_months || 0;
    var allIds = varIds.concat(['price', 'setup_hours', 'lot', 'fixed_annual']), invest = ['capex', 'tooling', 'qualification_cost', 'horizon_years'];
    var margin = out(varIds.concat(['price']), function () { return ok(x.price - unit); });
    // Fixed costs run for the whole horizon and sales only after the ramp: annual amount to cover per selling year.
    var toCover = function () { var selling = N * 12 - ramp; return selling > 0 ? (initial.value + F * N) * 12 / selling : null; };
    var annualIds = allIds.concat(['volume', 'available_hours']);
    var annual = out(annualIds, function () { var c = served * margin.value - lots(served) * S; return ok(c - F, { contribution: c, fixed: F, sold: served }); });
    var breakEven = out(allIds, function () { var v = minVolume(margin.value, S, good, F); return v === null ? never(L('El margen por pieza no cubre la preparación de cada lote.')) : ok(v); });
    var breakEvenInvest = out(allIds.concat(invest), function () {
      var a = toCover(); if (a === null) return never(L('La primera venta llega después del horizonte.'));
      var v = minVolume(margin.value, S, good, a); return v === null ? never(L('El margen por pieza no cubre la preparación de cada lote.')) : ok(v);
    });
    var minPrice = out(annualIds.filter(function (i) { return i !== 'price'; }).concat(invest), function () {
      var a = toCover(); if (a === null) return never(L('La primera venta llega después del horizonte.'));
      if (!served) return never(L('No hay piezas que vender con este volumen y capacidad.'));
      return ok(up(unit + (lots(served) * S + a) / served, 4));
    });
    var netHorizon, payback;
    netHorizon = payback = out(annualIds.concat(invest), function () { return ok(0); });
    if (payback.status === 'ok') {
      var cf = Core.cashFlows({ I0: initial.value, Bm: annual.contribution, Om: F, months: N * 12, ramp: ramp });
      netHorizon = ok(cf.cumulative);
      var p = Core.payback(initial.value, cf.monthly);
      if (p.status === 'recovered' && cf.cumulative >= -1e-6) payback = ok(p.value);
      else if (p.status === 'no_initial_capital') payback = cf.cumulative >= -1e-6 ? { status: 'no_initial_capital' } : never(L('No hay inversión inicial, pero el resultado del horizonte es negativo.'));
      else payback = never(annual.value <= 0 ? L('El resultado anual no deja caja para recuperar la inversión.') : N === 1 ? L('No se recupera en 1 año.') : L('No se recupera en {0} años.', fmt(N, 0)));
    }
    var table = (volumes || []).slice().sort(function (a, b) { return a - b; }).map(function (v) {
      var ids = varIds.concat(['setup_hours', 'lot', 'fixed_annual']);
      var run = out(ids, function () { return ok(unit + (lots(v) * S + F) / v); });
      return { volume: v, operating: run, full: out(ids.concat(invest), function () { return ok(run.value + initial.value / (v * N)); }), fits: capacity.status === 'ok' ? v <= capacity.value : null };
    });
    return { unit_cost: unit === null ? { status: 'not_estimable', missing: miss(varIds) } : ok(unit), margin: margin, capacity: capacity, hours_required: required, initial: initial, annual: annual, break_even: breakEven, break_even_invest: breakEvenInvest, min_price: minPrice, payback: payback, net_horizon: netHorizon, table: table, notes: notes, missing: miss(annualIds.concat(invest)) };
  }

  // How the result over the horizon moves when one input changes and the rest stay. Calculated with the evaluation, so an
  // issued version stores it and is never recalculated. Null when the base case is not estimable.
  var DRIVERS = [['price', 10], ['volume', 20], ['cycle', 20], ['rate', 10], ['material', 20], ['investment', 20]];
  function sensitivity(o, eco) {
    if (eco.net_horizon.status !== 'ok') return null;
    var run = function (changes) {
      var q = { econ: {} };
      M.ECON.forEach(function (f) { q.econ[f.id] = { value: o.econ[f.id].value }; });
      changes.forEach(function (c) { (c[0] === 'investment' ? ['capex', 'tooling', 'qualification_cost'] : [c[0]]).forEach(function (k) { var v = q.econ[k].value * (1 + c[1] / 100); q.econ[k].value = k === 'volume' ? Math.round(v) : v; }); });
      var e = economics(q, []); return { net: e.net_horizon.value, payback: e.payback.status === 'ok' ? e.payback.value : null, status: e.payback.status };
    };
    var worst = [['price', -10], ['volume', -20], ['cycle', 20]];
    return { base: eco.net_horizon.value, drivers: DRIVERS.map(function (d) { return { key: d[0], change: d[1], down: run([[d[0], -d[1]]]), up: run([[d[0], d[1]]]) }; }), combined: { changes: worst, result: run(worst) } };
  }

  // Evidence counts only when it can be traced: a statement, a level, a source and a date. A hypothesis scores 0 and an
  // inference at most 1, whatever level is chosen. Contradicting evidence never adds; it blocks until resolved.
  function counts(e) { return !!(e.statement.trim() && e.level && e.source.trim() && e.date); }
  function evidenceScore(o, type) {
    var best = null;
    o.evidence.forEach(function (e) {
      if (e.type !== type || e.stance === 'contradicts' || !counts(e)) return;
      var v = Number(e.level.slice(1)); if (e.nature === 'hypothesis') v = 0; if (e.nature === 'inference') v = Math.min(v, 1);
      if (best === null || v > best) best = v;
    });
    return best;
  }
  function scores(o, eco, ceiling) {
    var s = { technical: evidenceScore(o, 'technical'), demand: evidenceScore(o, 'demand'), economics: null, investment: null, competition: null, transfer: null };
    if (eco.payback.status === 'ok') { var m = eco.payback.value; s.economics = m <= 12 ? 4 : m <= 24 ? 3 : m <= 36 ? 2 : 1; }
    else if (eco.payback.status === 'no_initial_capital') s.economics = 4;
    else if (eco.payback.status === 'not_reached') s.economics = 0;
    if (eco.initial.status === 'ok') {
      var i = eco.initial.value;
      if (i === 0) s.investment = 4; else if (ceiling !== null) { var r = ceiling > 0 ? i / ceiling : Infinity; s.investment = r <= 0.25 ? 4 : r <= 0.5 ? 3 : r <= 1 ? 2 : 0; }
    }
    var rc = o.ratings.competition, rt = o.ratings.transfer;
    if (rc.score !== null && rc.rationale.trim() && o.competitors.some(function (c) { return c.name.trim() && c.source.trim() && c.date; })) s.competition = rc.score;
    if (rt.score !== null && rt.rationale.trim()) s.transfer = rt.score;
    return s;
  }
  function range(s, weights) {
    var total = 0, low = 0, unknown = 0;
    M.CRITERIA.forEach(function (c) { var w = weights[c[0]]; total += w; if (s[c[0]] === null) unknown += w; else low += w * s[c[0]] / 4; });
    return total > 0 ? { low: low / total * 100, high: (low + unknown) / total * 100 } : null;
  }

  var ADVICE = {
    discarded: L('Descartada'), renegotiate: L('Revisar las condiciones'), data: L('Completar los datos'), demand: L('Contrastar la demanda antes de invertir'), test: L('Fabricar y medir una muestra'),
    quote: L('Conseguir una petición de oferta'), resolve: L('Resolver los bloqueos'), offer: L('Preparar la oferta')
  };
  function assess(o, eco, s, ceiling) {
    var blocks = [], keys = [], block = function (key, text) { keys.push(key); blocks.push(text); };
    if (o.evidence.some(function (e) { return e.stance === 'contradicts' && counts(e); })) block('contradiction', L('Hay evidencia en contra sin resolver.'));
    if (eco.capacity.status === 'ok' && isNum(o.econ.volume.value) && o.econ.volume.value > eco.capacity.value) block('capacity', L('Faltan {0} horas al año para el volumen pedido.', fmt(eco.hours_required.value - eco.hours_required.available, 0)));
    if (eco.initial.status === 'ok' && ceiling !== null && eco.initial.value > ceiling) block('ceiling', L('La inversión supera el techo de la planta.'));
    var c = o.econ.contract_months.value;
    if (isNum(c) && eco.payback.status === 'ok' && eco.payback.value > c) block('contract', L('La inversión se recupera en {0} meses y el compromiso de compra dura {1}.', fmt(eco.payback.value, 1), fmt(c, 0)));
    var k;
    if (o.decision.status === 'discarded') k = 'discarded';
    else if (eco.payback.status === 'not_reached') k = 'renegotiate';
    else if (s.demand === null || s.demand < 2) k = 'demand';
    else if (eco.payback.status === 'not_estimable') k = 'data';
    else if (s.technical === null || s.technical < 3) k = 'test';
    else if (s.demand < 3) k = 'quote';
    else k = blocks.length ? 'resolve' : 'offer';
    return { key: k, label: ADVICE[k], blocks: blocks, block_keys: keys };
  }

  function buildActions(p, rows, today) {
    var out = [], start = p.plan_start;
    var push = function (r, code, day, title, reason, o, own) {
      var key = r.id + ':' + code, ov = p.action_overrides[key] || {}, due = ov.due || (own && own.due) || M.addDays(start, day);
      out.push({ key: key, manual: false, opportunity: r.id, opportunity_title: r.title, rank: r.rank, title: title, reason: reason, owner: ov.owner || (own && own.owner) || '', due: due, status: ov.status || 'todo', note: ov.note || '' });
    };
    rows.forEach(function (r) {
      if (r.status === 'discarded') return;
      var o = p.opportunities.filter(function (z) { return z.id === r.id; })[0], e = r.economics, t = { owner: o.test.owner, due: '' };
      if (r.status === 'postponed') { push(r, 'review', 90, L('Revisar el aplazamiento de {0}', r.title), o.decision.reason || L('Comprobar si ha cambiado la condición que motivó el aplazamiento.'), o); return; }
      if (e.missing.length) push(r, 'inputs', 15, L('Completar los datos económicos de {0}', r.title), L('Falta: {0}.', e.missing.map(function (m) { return LABEL[m].toLowerCase(); }).join(', ')), o);
      if (!o.competitors.some(function (c) { return c.name.trim() && c.source.trim() && c.date; })) push(r, 'competitors', 20, L('Documentar quién fabrica ya {0}', r.title), L('No hay competidores con fuente y fecha.'), o);
      if (r.scores.demand === null || r.scores.demand < 2) push(r, 'demand', 30, L('Confirmar la necesidad de {0} con un comprador concreto', r.title), L('La demanda registrada no acredita un comprador. Pedir plano de referencia, criterio de aceptación y tamaño de lote.'), o);
      else if (r.scores.demand < 3) push(r, 'quote', 45, L('Pedir plano o petición de oferta de {0}', r.title), L('Hay un comprador con la necesidad confirmada, todavía sin petición de oferta.'), o);
      o.unknowns.forEach(function (u) { if (u.status === 'open' && u.question.trim()) push(r, 'unknown:' + u.id, 30, L('Resolver: {0}', u.question), u.impact || L('Incógnita abierta en la ficha.'), o, u); });
      if (r.assessment.block_keys[0] === 'contradiction') push(r, 'contradiction', 30, L('Resolver la evidencia en contra de {0}', r.title), r.assessment.blocks[0], o);
      if (o.test.title.trim()) push(r, 'test', 45, o.test.title, [o.test.acceptance && L('Seguir si: {0}', o.test.acceptance), o.test.stop && L('Parar si: {0}', o.test.stop)].filter(Boolean).join(' ') || L('Faltan los criterios para seguir y para parar.'), o, { owner: o.test.owner, due: o.test.due });
      else if (r.scores.technical === null || r.scores.technical < 3) push(r, 'sample', 45, L('Definir y fabricar una muestra de {0}', r.title), L('Ninguna muestra medida acredita la fabricación de esta pieza.'), o, t);
      if (e.payback.status === 'not_reached') {
        var goal = [];
        if (e.min_price.status === 'ok') goal.push(L('un precio desde {0} {1} por pieza', fmtUp(e.min_price.value), p.currency));
        if (e.break_even_invest.status === 'ok') goal.push(L('un volumen desde {0} piezas al año', fmt(e.break_even_invest.value, 0)) + (e.capacity.status === 'ok' && e.break_even_invest.value > e.capacity.value ? L(', que no cabe en la capacidad actual') : ''));
        push(r, 'terms', 60, L('Renegociar las condiciones de {0}', r.title), e.payback.reason + (goal.length ? ' ' + L('Haría falta {0}, sin cambiar lo demás.', goal.join(L(' o '))) : ''), o);
      }
      r.assessment.blocks.forEach(function (b, i) {
        var key = r.assessment.block_keys[i];
        if (key === 'capacity') push(r, 'capacity', 60, L('Resolver la capacidad para {0}', r.title), b, o);
        if (key === 'ceiling') push(r, 'ceiling', 60, L('Decidir la inversión de {0}', r.title), b, o);
        if (key === 'contract') push(r, 'contract', 60, L('Negociar el compromiso de compra de {0}', r.title), b, o);
      });
      if (r.assessment.key === 'offer') push(r, 'offer', 75, L('Preparar la oferta de {0}', r.title), L('Muestra medida, petición recibida e inversión recuperable con los datos actuales.'), o);
      push(r, 'decide', 90, L('Decidir si seguir, aplazar o descartar {0}', r.title), L('Revisar los datos obtenidos y registrar el motivo.'), o);
    });
    p.actions.forEach(function (a) {
      var r = rows.filter(function (z) { return z.id === a.opportunity; })[0];
      out.push({ key: a.id, manual: true, opportunity: a.opportunity, opportunity_title: r ? r.title : '', rank: r ? r.rank : null, title: a.title || L('Acción sin nombre'), reason: a.details, owner: a.owner, due: a.due, status: a.status, note: '' });
    });
    out.forEach(function (a) {
      var d = a.due ? M.daysBetween(start, a.due) : null;
      a.phase = d === null ? 'undated' : d < 0 ? 'before' : d <= 30 ? '1-30' : d <= 60 ? '31-60' : d <= 90 ? '61-90' : 'later';
      a.overdue = !!(today && a.due && a.due < today && a.status !== 'done');
    });
    return out.map(function (a, i) { return [a, i]; }).sort(function (a, b) {
      var x = a[0], z = b[0];
      return (x.due || '9999').localeCompare(z.due || '9999') || (x.rank || 99) - (z.rank || 99) || a[1] - b[1];
    }).map(function (a) { return a[0]; });
  }

  function evaluate(p, today) {
    var rows = p.opportunities.map(function (o) {
      var volumes = o.volumes.slice(), v = o.econ.volume.value; if (isNum(v) && v > 0 && volumes.indexOf(v) < 0) volumes.push(v);
      var eco = economics(o, volumes), s = scores(o, eco, p.investment_ceiling);
      return { id: o.id, title: o.title, status: o.decision.status, reason: o.decision.reason, economics: eco, scores: s, score: range(s, p.weights), sensitivity: sensitivity(o, eco), assessment: assess(o, eco, s, p.investment_ceiling), rank: null };
    });
    var order = { active: 0, postponed: 1, discarded: 2 };
    rows.sort(function (a, b) {
      return order[a.status] - order[b.status] || (b.score ? Math.round(b.score.low * 1e6) : 0) - (a.score ? Math.round(a.score.low * 1e6) : 0) || (b.score ? b.score.high : 0) - (a.score ? a.score.high : 0) || a.title.localeCompare(b.title, lang) || (a.id < b.id ? -1 : 1);
    });
    var n = 0; rows.forEach(function (r) { if (r.status === 'active') r.rank = ++n; });
    var actions = buildActions(p, rows, today), live = {}; actions.forEach(function (a) { live[a.key] = 1; });
    var retired = Object.keys(p.action_overrides).filter(function (k) { return !live[k]; }).map(function (k) { var o = p.action_overrides[k]; return { key: k, title: o.title, owner: o.owner, status: o.status, note: o.note }; });
    return M.clone({ language: lang, evaluated_on: today || '', opportunities: rows, actions: actions, retired_actions: retired });
  }
  return { economics: economics, sensitivity: sensitivity, minVolume: minVolume, evaluate: evaluate, evidenceCounts: counts, LABEL: LABEL, ADVICE: ADVICE, fmt: fmt, fmtUp: fmtUp };
  }
  return { en: build('en'), es: build('es') };
});
