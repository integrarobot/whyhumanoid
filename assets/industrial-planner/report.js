/* Industrial Diversification Planner: printable report in English or Spanish. Pure string output, no DOM.
   The same function renders a working draft (current data) and an issued version (its stored content and results, never
   recalculated). Every value from the project is escaped. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./text.js'), require('./model.js'), require('./calc.js'), require('./fonts.js'));
  else root.IDPReport = factory(root.IDPText, root.IDPModel, root.IDPCalc, root.IDPFonts);
})(typeof self !== 'undefined' ? self : this, function (Text, Models, Calcs, Fonts) {
  'use strict';
  // Same bytes as assets/whyhumanoid-logo.svg, inline so a downloaded report is one file.
  var LOGO = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"4096\" height=\"4096\" viewBox=\"58 18 160 160\" role=\"img\" aria-labelledby=\"title desc\">\n  <title id=\"title\">Why Humanoid? logo</title>\n  <desc id=\"desc\">Rounded tilted amber mark with two dark capsule eyes. Brand amber: #F0A23B.</desc>\n  <rect x=\"58\" y=\"18\" width=\"160\" height=\"160\" fill=\"#000000\"/>\n  <path fill=\"#F0A23B\" d=\"M 89 57.5 L 152.1 40.4 C 160.6 38.1 166.2 40.6 169.6 48.2 L 200.3 114.9 C 204.4 123.8 201.1 131 192.7 134.3 L 122.2 155.1 C 114.5 157.6 108.6 155.7 105.1 147.8 L 76 83.2 C 70.3 70.6 78.2 60.6 89 57.5 Z\"/>\n  <g fill=\"#121212\">\n    <path d=\"M 131.1 85.6 C 134.5 84.1 137.7 85.5 139.2 88.8 L 145 101.8 C 146.6 105.4 145.2 108.7 141.9 110.2 C 138.6 111.7 135.3 110.3 133.8 107 L 128 94 C 126.4 90.4 127.8 87.1 131.1 85.6 Z\"/>\n    <path d=\"M 154.2 80 C 157.5 78.5 160.8 79.9 162.3 83.2 L 168.1 96.2 C 169.7 99.8 168.3 103.1 165 104.6 C 161.7 106.1 158.4 104.7 156.9 101.4 L 151.1 88.4 C 149.5 84.8 150.9 81.5 154.2 80 Z\"/>\n  </g>\n</svg>\n";
  function build(lang) {
  var L = Text[lang], M = Models[lang], C = Calcs[lang];
  var esc = function (v) { return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var na = function (t) { return '<span class="na">' + L(t) + '</span>'; }, h2 = function (t) { return '<h2>' + L(t) + '</h2>'; }, h3 = function (t) { return '<h3>' + L(t) + '</h3>'; };
  var heads = function () { return Array.prototype.map.call(arguments, function (t) { return L(t); }); };
  var text = function (v) { return v ? esc(v).replace(/\n/g, '<br>') : na('Sin dato'); };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var date = function (s) { return !s ? na('Sin fecha') : lang === 'es' ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : Number(s.slice(8, 10)) + ' ' + MONTHS[Number(s.slice(5, 7)) - 1] + ' ' + s.slice(0, 4); };
  var unit = function (f, cur) { return f.unit.replace(/^C/, cur); };
  var fmt = C.fmt;
  function money(v, cur) { var a = Math.abs(v), big = a >= 1000 || a === 0; return v.toLocaleString(M.LOCALE, { minimumFractionDigits: big ? 0 : 2, maximumFractionDigits: big ? 0 : a < 1 ? 4 : 2, useGrouping: 'always' }) + '\u00a0' + esc(cur); }
  // One wording for every result state, shared with the app.
  function result(r, show) {
    if (!r) return na('Sin dato');
    if (r.status === 'ok') return show(r.value);
    if (r.status === 'no_initial_capital') return L('Sin inversión inicial');
    if (r.status === 'not_reached') return '<span class="bad">' + L('No se alcanza') + '</span><small>' + esc(r.reason) + '</small>';
    return na('No estimable') + '<small>' + esc(L('Falta: {0}', r.missing.map(function (m) { return C.LABEL[m].toLowerCase(); }).join(', '))) + '</small>';
  }
  function results(e, cur) {
    var m = function (v) { return money(v, cur); }, n = function (v) { return fmt(v, 0) + ' ' + L('ud/año'); }, months = function (v) { return fmt(v, 1) + ' ' + L('meses'); };
    var over = e.capacity.status === 'ok' && e.break_even_invest.status === 'ok' && e.break_even_invest.value > e.capacity.value;
    return [
      ['Inversión inicial', result(e.initial, m)], ['Coste variable por pieza buena', result(e.unit_cost, m)], ['Margen por pieza antes de preparación', result(e.margin, m)],
      ['Resultado anual de caja', result(e.annual, m)], ['Volumen que cubre los costes anuales', result(e.break_even, n)],
      ['Volumen que recupera la inversión', result(e.break_even_invest, n) + (over ? '<small class="bad">' + L('Supera la capacidad disponible.') + '</small>' : '')],
      ['Plazo de recuperación', result(e.payback, months)],
      ['Precio mínimo en el horizonte', result(e.min_price, function (v) { return C.fmtUp(v) + ' ' + esc(cur); })],
      ['Resultado del horizonte', result(e.net_horizon, m)], ['Capacidad máxima', result(e.capacity, n)],
      ['Horas necesarias', result(e.hours_required, function (v) { return M.isNum(e.hours_required.available) ? L('{0} de {1} h/año', fmt(v, 0), fmt(e.hours_required.available, 0)) : L('{0} h/año', fmt(v, 0)); })]
    ].map(function (x) { return [L(x[0]), x[1]]; });
  }
  function score(s) { return !s ? L('Sin pesos') : s.high - s.low > 0.5 ? L('{0} a {1}', fmt(s.low, 0), fmt(s.high, 0)) : fmt(s.low, 0); }
  function costTable(e, cur) {
    if (!e.table.length) return '<p class="na">' + L('Sin volúmenes que comparar.') + '</p>';
    return '<table><thead><tr>' + heads('Volumen anual', 'Coste por pieza sin inversión', 'Coste por pieza con inversión repartida', 'Capacidad').map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr></thead><tbody>' + e.table.map(function (r) {
      return '<tr><td>' + fmt(r.volume, 0) + '</td><td>' + result(r.operating, function (v) { return money(v, cur); }) + '</td><td>' + result(r.full, function (v) { return money(v, cur); }) + '</td><td>' + (r.fits === null ? na('Sin comprobar') : r.fits ? L('Cabe') : '<span class="bad">' + L('No cabe') + '</span>') + '</td></tr>';
    }).join('') + '</tbody></table>';
  }
  function table(head, rows, empty) { return rows.length ? '<table><thead><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' : '<p class="na">' + (empty ? L(empty) : '') + '</p>'; }
  function kv(fields, o) { return '<dl>' + fields.map(function (f) { return '<dt>' + f.label + '</dt><dd>' + (f.kind === 'date' ? date(o[f.id]) : text(o[f.id])) + '</dd>'; }).join('') + '</dl>'; }
  // ---------- report: helpers ----------
  var has = function (v) { return !!(v && String(v).trim()); };
  var paras = function (v) { return String(v).trim().split(/\n{2,}/).map(function (x) { return '<p>' + esc(x).replace(/\n/g, '<br>') + '</p>'; }).join(''); };
  var tag = function (t, cls) { return '<span class="tag' + (cls ? ' ' + cls : '') + '">' + t + '</span>'; };
  var note = function (t) { return '<p class="small">' + t + '</p>'; };
  var pct = function (v) { return (v > 0 ? '+' : '−') + Math.abs(v) + ' %'; };
  // Sources are numbered in the order the report first uses them. The number links to the page itself.
  function sources() {
    var list = [], by = {};
    return {
      list: list,
      cite: function (r, used) {
        if (!has(r.source) && !has(r.url)) return '';
        var url = r.url && M.httpsUrl(r.url) ? r.url : '', key = url || 'n:' + r.source.trim(), s = by[key];
        if (!s) { s = by[key] = { n: list.length + 1, name: r.source, url: url, dates: [], used: [] }; list.push(s); }
        if (r.date && s.dates.indexOf(r.date) < 0) s.dates.push(r.date);
        if (used && s.used.indexOf(used) < 0) s.used.push(used);
        return ' ' + (url ? '<a class="cite" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">[' + s.n + ']</a>' : '<span class="cite">[' + s.n + ']</span>');
      }
    };
  }
  function cited(S, r, used) { return (has(r.source) ? esc(r.source) : na('Sin fuente')) + S.cite(r, used) + (r.date ? '<small>' + date(r.date) + '</small>' : ''); }
  // Five steps, 0 to 4, always with the level in words.
  function ladder(type, s) {
    var h = '';
    for (var i = 0; i < 5; i++) h += '<i' + (s !== null && i <= s ? ' class="on"' : '') + '></i>';
    return '<span class="ladder" aria-hidden="true">' + h + '</span><span class="lv">' + (s === null ? na('Sin evidencia trazable') : s + '/4 · ' + esc(M.LADDER[type][s][1])) + '</span>';
  }
  var dots = function (s) { return s === null ? na('Sin dato') : '<span class="num">' + s + '/4</span>'; };
  function grouped(rows) {
    var by = {}, keys = [];
    rows.forEach(function (r) { var k = has(r.country) ? r.country.trim() : ''; if (!by['$' + k]) { by['$' + k] = []; keys.push(k); } by['$' + k].push(r); });
    keys.sort(function (a, b) { return !a - !b || a.localeCompare(b, lang); });
    return keys.map(function (k) { return [k, by['$' + k].sort(function (a, b) { return a.name.localeCompare(b.name, lang); })]; });
  }
  function countryTable(head, rows, line) {
    return '<table><thead><tr>' + head.map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr></thead>' + grouped(rows).map(function (g) {
      return '<tbody><tr class="grp"><th colspan="' + head.length + '">' + (g[0] ? esc(g[0]) : L('País sin indicar')) + '</th></tr>' + g[1].map(function (r) { return '<tr>' + line(r).map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody>';
    }).join('') + '</table>';
  }
  var unique = function (rows) { var k = {}; rows.forEach(function (r) { if (has(r.name)) k[r.name.trim().toLowerCase()] = 1; }); return Object.keys(k).length; };

  // ---------- report: charts, drawn from the stored results ----------
  function ticks(lo, hi) {
    var span = hi - lo || 1, raw = span / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(function (x) { return x * p; }).filter(function (x) { return x >= raw; })[0], out = [];
    for (var v = Math.floor(lo / step) * step; v < hi + step - 1e-9 * step; v += step) out.push(Math.abs(v) < step / 1e6 ? 0 : v);
    return out;
  }
  function figure(title, svg, foot) { return '<figure class="fig"><figcaption>' + tag(L('Escenario'), 'hyp') + '<b>' + title + '</b></figcaption><div class="plot">' + svg + '</div>' + (foot ? '<p class="fig-note">' + foot + '</p>' : '') + '</figure>'; }
  function cashChart(o, e, cur) {
    if (e.annual.status !== 'ok' || e.net_horizon.status !== 'ok') return '';
    var months = o.econ.horizon_years.value * 12, ramp = Math.min(o.econ.ramp_months.value || 0, months);
    var at = function (m) { return -e.initial.value - e.annual.fixed / 12 * m + e.annual.contribution / 12 * Math.max(0, m - ramp); };
    // The line only joins stored results. If it did not end at the stored one, there is no chart.
    if (Math.abs(at(months) - e.net_horizon.value) > 1 + Math.abs(e.net_horizon.value) * 1e-6) return '';
    var pts = [0, ramp, months].map(function (m) { return [m, at(m)]; }), vals = pts.map(function (p) { return p[1]; }).concat([0]);
    var tk = ticks(Math.min.apply(null, vals), Math.max.apply(null, vals)), lo = tk[0], hi = tk[tk.length - 1];
    var X = function (m) { return 64 + m / months * 276; }, Y = function (v) { return 24 + (hi - v) / (hi - lo) * 142; }, f = function (v) { return v.toFixed(1); };
    var s = '<svg viewBox="0 0 360 196" role="img" aria-label="' + L('Caja acumulada por mes') + '"><text x="0" y="11">' + esc(cur) + '</text>';
    tk.forEach(function (v) { s += '<line class="' + (v === 0 ? 'zero' : 'grid') + '" x1="64" x2="340" y1="' + f(Y(v)) + '" y2="' + f(Y(v)) + '"/><text x="57" y="' + f(Y(v) + 3) + '" text-anchor="end">' + fmt(v, 0) + '</text>'; });
    var every = months <= 60 ? 12 : Math.ceil(months / 60) * 12;
    for (var m = 0; m <= months; m += every) s += '<text x="' + f(X(m)) + '" y="182" text-anchor="middle">' + m + '</text>';
    s += '<text x="340" y="194" text-anchor="end">' + L('meses') + '</text><polyline class="line" points="' + pts.map(function (p) { return f(X(p[0])) + ',' + f(Y(p[1])); }).join(' ') + '"/>';
    if (e.payback.status === 'ok' && e.payback.value <= months) s += '<circle class="mark" cx="' + f(X(e.payback.value)) + '" cy="' + f(Y(0)) + '" r="4.5"/>';
    s += '<circle class="end" cx="340" cy="' + f(Y(e.net_horizon.value)) + '" r="4"/></svg>';
    return figure(L('Caja acumulada'), s, (e.payback.status === 'ok' ? L('Recupera la inversión en {0} meses.', fmt(e.payback.value, 1)) : e.payback.status === 'not_reached' ? esc(e.payback.reason) : L('Sin inversión inicial.')) + ' ' + L('Resultado al final: {0}.', money(e.net_horizon.value, cur)));
  }
  function costChart(o, e, cur) {
    if (e.unit_cost.status !== 'ok' || e.annual.status !== 'ok' || !e.annual.sold) return '';
    var x = function (k) { return o.econ[k].value; }, y = x('yield') / 100, sold = e.annual.sold, price = x('price');
    var parts = [[L('Material'), x('material') / y], [L('Tiempo de máquina'), x('cycle') / 60 * x('rate') / y], [L('Otros costes'), x('other_variable')], [L('Preparación'), e.margin.value - e.annual.contribution / sold], [L('Costes fijos nuevos'), e.annual.fixed / sold]].map(function (p) { return [p[0], Math.max(0, p[1])]; });
    if (Math.abs(parts[0][1] + parts[1][1] + parts[2][1] - e.unit_cost.value) > 1e-6 * Math.max(1, e.unit_cost.value)) return '';
    var total = parts.reduce(function (n, p) { return n + p[1]; }, 0), max = Math.max(total, price) * 1.02 || 1, at = 10, X = function (v) { return v / max * 340; }, f = function (v) { return v.toFixed(1); };
    var s = '<svg viewBox="0 0 360 66" role="img" aria-label="' + L('Coste por pieza frente al precio') + '">';
    parts.forEach(function (p, i) { var w = X(p[1]); if (w > 0) s += '<rect class="c' + i + '" x="' + f(at) + '" y="26" width="' + f(Math.max(0.5, w - 1.5)) + '" height="24"/>'; at += w; });
    var px = 10 + X(price), end = px > 180;
    s += '<line class="price" x1="' + f(px) + '" x2="' + f(px) + '" y1="16" y2="58"/><text class="strong" x="' + f(end ? px + 2 : px - 2) + '" y="11" text-anchor="' + (end ? 'end' : 'start') + '">' + L('Precio') + ' ' + money(price, cur) + '</text></svg>';
    s += '<ul class="key">' + parts.map(function (p, i) { return '<li><i class="c' + i + '"></i>' + p[0] + '<b>' + money(p[1], cur) + '</b></li>'; }).join('') + '<li class="sum">' + L('Coste por pieza sin inversión') + '<b>' + money(total, cur) + '</b></li></ul>';
    return figure(L('Coste por pieza frente al precio'), s, L('Con {0} piezas vendidas al año.', fmt(sold, 0)) + ' ' + (price < total ? L('El precio no cubre el coste.') : L('Quedan {0} por pieza antes de recuperar la inversión.', money(price - total, cur))));
  }
  function sensitivity(r, cur) {
    var s = r.sensitivity, names = { price: L('Precio de venta'), volume: L('Volumen anual pedido'), cycle: L('Ciclo por pieza fabricada'), rate: L('Coste horario de caja'), material: L('Material por pieza fabricada'), investment: L('Inversión inicial') };
    if (s === undefined) return r.economics.net_horizon.status === 'ok' ? note(L('Esta versión se emitió antes de incorporar el análisis de sensibilidad. No se recalcula.')) : '';
    if (!s) return '';
    var rows = s.drivers.map(function (d) { var up = d.up.net >= d.down.net; return { name: names[d.key], bad: up ? d.down.net : d.up.net, good: up ? d.up.net : d.down.net, badBy: up ? -d.change : d.change, goodBy: up ? d.change : -d.change }; }).sort(function (a, b) { return (b.good - b.bad) - (a.good - a.bad); });
    var all = [0, s.base]; rows.forEach(function (x) { all.push(x.bad, x.good); });
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), X = function (v) { return (6 + (v - lo) / (hi - lo || 1) * 188).toFixed(1); }, c = s.combined.result;
    return h3('Sensibilidad del resultado') + '<table class="tor"><thead><tr>' + [L('Dato que cambia'), L('Peor caso'), '', L('Mejor caso')].map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (x) {
      return '<tr><td>' + x.name + '</td><td class="num' + (x.bad < 0 ? ' bad' : '') + '">' + money(x.bad, cur) + '<small>' + pct(x.badBy) + '</small></td><td class="bar"><svg viewBox="0 0 200 22" aria-hidden="true"><rect class="lo" x="' + X(x.bad) + '" y="6" height="10" width="' + (X(s.base) - X(x.bad)).toFixed(1) + '"/><rect class="hi" x="' + X(s.base) + '" y="6" height="10" width="' + (X(x.good) - X(s.base)).toFixed(1) + '"/><line class="zero" x1="' + X(0) + '" x2="' + X(0) + '" y1="0" y2="22"/><line class="base" x1="' + X(s.base) + '" x2="' + X(s.base) + '" y1="2" y2="20"/></svg></td><td class="num' + (x.good < 0 ? ' bad' : '') + '">' + money(x.good, cur) + '<small>' + pct(x.goodBy) + '</small></td></tr>';
    }).join('') + '</tbody></table>' + note(L('Resultado del horizonte al cambiar un solo dato. Caso base: {0}. Línea clara, caso base; línea gris, cero.', money(s.base, cur)) + ' ' + L('Con precio un 10 % menor, volumen un 20 % menor y ciclo un 20 % mayor a la vez: {0}.', '<b>' + money(c.net, cur) + '</b>') + ' ' + (c.payback === null ? L('En ese caso no se recupera la inversión.') : L('En ese caso se recupera en {0} meses.', fmt(c.payback, 1))));
  }

  // ---------- report: chapters ----------
  function specs(fields, o) {
    var full = fields.filter(function (f) { return has(o[f.id]); }), gaps = fields.filter(function (f) { return !has(o[f.id]) && !f.opt; });
    return (full.length ? kv(full, o) : '') + (gaps.length ? note(L('Sin dato: {0}.', gaps.map(function (f) { return f.label.toLowerCase(); }).join(', '))) : '');
  }
  function evidence(o, type, S) {
    return table(heads('Hecho', 'Qué acredita', 'Fuente'), o.evidence.filter(function (e) { return e.type === type; }).map(function (e) {
      return [(e.stance === 'contradicts' ? '<b class="bad">' + L('En contra.') + '</b> ' : '') + text(e.statement), esc(M.optionLabel(M.LADDER[type], e.level) || L('Sin nivel')) + '<small>' + esc(M.optionLabel(M.NATURE, e.nature)) + '</small>' + (C.evidenceCounts(e) ? '' : '<small class="bad">' + L('No puntúa. Falta hecho, nivel, fuente o fecha.') + '</small>'), cited(S, e, o.title)];
    }), type === 'technical' ? 'Sin pruebas de fabricación registradas.' : 'Sin señales comerciales registradas.');
  }
  // What holds a part back, with what comes from the economic scenario named as such.
  function blocks(r) {
    var ECO = { ceiling: 1, contract: 1, capacity: 1 }, a = r.assessment, keys = a.block_keys || [], pick = function (eco) { return a.blocks.filter(function (b, i) { return !!ECO[keys[i]] === eco; }).join(' '); };
    return [esc(pick(false)), pick(true) && L('Según el escenario económico: {0}', esc(pick(true)))].filter(Boolean).join(' ');
  }
  function opportunity(o, r, S) {
    var h = '<p class="verdict">' + tag(r.rank ? L('Opción {0}', r.rank) : esc(M.optionLabel(M.DECISION, o.decision.status))) + '<b>' + esc(r.assessment.label) + '</b></p>';
    if (r.assessment.blocks.length) h += '<p class="box">' + blocks(r) + '</p>';
    if (o.decision.status !== 'active') h += '<p class="box"><b>' + L(o.decision.date ? '{0} por el equipo el {1}.' : '{0} por el equipo.', esc(M.optionLabel(M.DECISION, o.decision.status)), date(o.decision.date)) + '</b> ' + (o.decision.reason ? text(o.decision.reason) : L('Falta el motivo.')) + '</p>';
    if (has(o.analysis)) h += '<div class="lead">' + paras(o.analysis) + '</div>';
    h += '<div class="lvls"><div><span>' + L('Fabricación') + '</span>' + ladder('technical', r.scores.technical) + '</div><div><span>' + L('Demanda') + '</span>' + ladder('demand', r.scores.demand) + '</div></div>';
    h += h3('La pieza') + specs(M.OPP.slice(2).filter(function (f) { return f.id !== 'analysis'; }), o);
    h += h3('Pruebas de fabricación') + evidence(o, 'technical', S) + h3('Evidencia de demanda') + evidence(o, 'demand', S);
    M.RATINGS.forEach(function (x) { var v = o.ratings[x[0]]; if (has(v.rationale)) h += '<p><b>' + x[1] + (r.scores[x[0]] === null ? '' : ' (' + r.scores[x[0]] + '/4)') + '.</b> ' + text(v.rationale) + '</p>'; });
    return h + h3('Incógnitas') + table(heads('Qué falta saber', 'Qué decisión cambia', 'Responsable'), o.unknowns.map(function (u) { return [text(u.question) + (u.status === 'resolved' ? '<small>' + L('Resuelta. ') + text(u.answer) + '</small>' : ''), text(u.impact), (has(u.owner) ? esc(u.owner) : na('Sin asignar')) + (u.due ? '<small>' + date(u.due) + '</small>' : '')]; }), 'Sin incógnitas registradas.');
  }
  function market(p, S) {
    var of = function (list) { var out = []; p.opportunities.forEach(function (o) { o[list].forEach(function (r) { var c = {}; for (var k in r) c[k] = r[k]; c.part = o.title; out.push(c); }); }); return out; };
    var comp = of('competitors'), buy = of('buyers'), STATUS = M.LISTS.buyers.fields.filter(function (f) { return f.id === 'status'; })[0].options, cold = buy.filter(function (b) { return b.status === 'possible'; }).length;
    var h = p.report && has(p.report.market) ? '<div class="lead">' + paras(p.report.market) + '</div>' : '';
    h += h3('Competidores') + (comp.length ? countryTable(heads('Fabricante', 'Capacidad comparable', 'Clientes documentados', 'Posición de la planta'), comp, function (c) { return ['<b>' + text(c.name) + '</b>' + S.cite(c, c.part) + '<small>' + esc(c.part) + '</small>', text(c.capability), text(c.customers), text(c.position)]; }) : '<p class="na">' + L('Sin competidores documentados. No significa que no existan.') + '</p>');
    h += h3('Compradores posibles') + (buy.length ? (cold ? '<p class="box">' + (cold === buy.length ? L('Ninguna de estas empresas consta como cliente ni ha confirmado interés. Son contactos que proponer.') : L('{0} de {1} registros son contactos que proponer, sin interés confirmado.', cold, buy.length)) + '</p>' : '') + countryTable(heads('Empresa', 'Motivo para contactar', 'Quién decide', 'Estado'), buy, function (b) { return ['<b>' + text(b.name) + '</b>' + S.cite(b, b.part) + '<small>' + esc(b.part) + '</small>', text(b.reason), text(b.role), esc(M.optionLabel(STATUS, b.status))]; }) : '<p class="na">' + L('Sin compradores identificados.') + '</p>');
    return { html: h, competitors: unique(comp), buyers: unique(buy) };
  }
  function economy(p, ev, byId, cur) {
    var n = 0, firm = 0;
    p.opportunities.forEach(function (o) { M.ECON.forEach(function (f) { var x = o.econ[f.id]; if (x.value !== null) { n++; if (x.basis === 'measured' || x.basis === 'quoted') firm++; } }); });
    var h = '<p class="box"><b>' + (n ? L('{0} de {1} datos económicos están medidos o presupuestados.', firm, n) : L('Sin datos económicos.')) + '</b> ' + L('Este capítulo calcula escenarios con los datos introducidos. No acredita demanda, precio aceptado ni margen.') + '</p>';
    if (p.report && has(p.report.economics)) h += '<div class="lead">' + paras(p.report.economics) + '</div>';
    ev.opportunities.forEach(function (r) {
      var o = byId[r.id], e = r.economics, none = ['unit_cost', 'initial', 'margin', 'capacity'].every(function (k) { return e[k].status === 'not_estimable'; });
      h += '<div class="eco"><h3 class="big">' + esc(r.title) + '</h3>';
      if (none) { h += '<p>' + na('No estimable') + '. ' + L('Falta: {0}.', e.missing.map(function (m) { return C.LABEL[m].toLowerCase(); }).join(', ')) + '</p></div>'; return; }
      h += '<div class="figs">' + results(e, cur).map(function (x) { return '<div><span>' + x[0] + '</span><b>' + x[1] + '</b></div>'; }).join('') + '</div>';
      var a = costChart(o, e, cur), b = cashChart(o, e, cur); if (a || b) h += '<div class="pair">' + a + b + '</div>';
      h += sensitivity(r, cur) + h3('Coste por volumen') + costTable(e, cur);
      if (e.notes.length) h += '<ul class="notes">' + e.notes.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
      h += '</div>';
    });
    return h;
  }
  function inputs(p, S, cur) {
    var h = '', list = p.opportunities.filter(function (o) { return M.ECON.some(function (f) { return o.econ[f.id].value !== null; }); });
    for (var i = 0; i < list.length; i += 3) {
      var set = list.slice(i, i + 3);
      h += table([L('Dato')].concat(set.map(function (o) { return esc(o.title); })), M.ECON.map(function (f) { return [f.label].concat(set.map(function (o) { var x = o.econ[f.id]; return x.value === null ? na('Sin dato') : '<span class="num">' + fmt(x.value, 4) + ' ' + esc(unit(f, cur)) + '</span><small>' + esc(M.optionLabel(M.BASIS, x.basis)) + S.cite(x, o.title) + '</small>'; })); }), '');
    }
    return h || '<p class="na">' + L('Sin datos económicos.') + '</p>';
  }

  var PHASES = [['before', 'Antes del inicio'], ['1-30', 'Días 1 a 30'], ['31-60', 'Días 31 a 60'], ['61-90', 'Días 61 a 90'], ['later', 'Después de 90 días'], ['undated', 'Sin fecha']].map(function (x) { return [x[0], L(x[1])]; });
  function pilots(p, ev, byId) {
    var h = p.report && has(p.report.pilot) ? '<div class="lead">' + paras(p.report.pilot) + '</div>' : '';
    ev.opportunities.forEach(function (r) {
      var t = byId[r.id].test; if (r.status === 'discarded') return;
      if (!has(t.title)) { h += '<p><b>' + esc(r.title) + '.</b> ' + L('Falta definir la prueba y sus criterios.') + '</p>'; return; }
      h += '<div class="pilot"><small>' + L('Siguiente prueba') + ' · ' + esc(r.title) + '</small><h4>' + esc(t.title) + '</h4>' + (has(t.hypothesis) ? '<p>' + text(t.hypothesis) + '</p>' : '') + '<div class="gate"><div><b>' + L('Criterio para seguir') + '</b>' + text(t.acceptance) + '</div><div class="stop"><b>' + L('Criterio para parar') + '</b>' + text(t.stop) + '</div></div><p class="who">' + L('Responsable') + ': ' + (has(t.owner) ? esc(t.owner) : na('Sin asignar')) + ' · ' + L('Fecha límite') + ': ' + date(t.due) + ' · ' + L('Coste máximo aceptado') + ': ' + text(t.max_cost) + '</p></div>';
    });
    return h;
  }
  function timeline(p, actions) {
    var dated = actions.filter(function (a) { return a.due && a.day >= 0 && a.day <= 90; }); if (!dated.length) return '';
    var X = function (d) { return 12 + d / 90 * 676; }, stack = {}, top = 0, s = '';
    dated.forEach(function (a) { var slot = Math.round(a.day / 3), k = stack[slot] = (stack[slot] || 0) + 1; top = Math.max(top, k); a.y = k; a.x = X(Math.min(90, slot * 3)); });
    var H = 16 + top * 19;
    [0, 30, 60, 90].forEach(function (d) { s += '<line class="grid" x1="' + X(d) + '" x2="' + X(d) + '" y1="4" y2="' + H + '"/><text x="' + X(d) + '" y="' + (H + 14) + '" text-anchor="' + (d === 0 ? 'start' : d === 90 ? 'end' : 'middle') + '">' + (d === 0 ? date(p.plan_start) : L('Día {0}', d)) + '</text>'; });
    dated.forEach(function (a) { var y = H - a.y * 19 + 8; s += '<circle class="' + (a.status === 'done' ? 'done' : 'act') + '" cx="' + a.x.toFixed(1) + '" cy="' + y + '" r="8.5"/><text class="n' + (a.status === 'done' ? ' d' : '') + '" x="' + a.x.toFixed(1) + '" y="' + (y + 3) + '" text-anchor="middle">' + a.n + '</text>'; });
    return '<div class="plot line90"><svg viewBox="0 0 700 ' + (H + 20) + '" role="img" aria-label="' + L('Acciones numeradas en los 90 días') + '">' + s + '</svg></div>';
  }
  function plan(p, ev) {
    var list = ev.actions.map(function (a, i) { var c = {}; for (var k in a) c[k] = a[k]; c.n = i + 1; c.day = a.due ? M.daysBetween(p.plan_start, a.due) : null; return c; });
    var h = '<p>' + L('Inicio: {0}.', date(p.plan_start)) + '</p>' + timeline(p, list);
    PHASES.forEach(function (ph) {
      var l = list.filter(function (a) { return a.phase === ph[0]; });
      if (l.length) h += '<h3>' + ph[1] + '</h3>' + '<div class="acts">' + table(['', L('Acción'), L('Responsable'), L('Fecha')], l.map(function (a) { return ['<span class="num">' + a.n + '</span>', '<b>' + esc(a.title) + '</b>' + (a.reason ? '<small>' + esc(a.reason) + '</small>' : '') + (a.note ? '<small>' + L('Nota: {0}', esc(a.note)) + '</small>' : ''), a.owner ? esc(a.owner) : na('Sin asignar'), date(a.due) + (a.status === 'todo' ? '' : '<small>' + esc(M.optionLabel(M.ACTION_STATUS, a.status)) + '</small>')]; }), '') + '</div>';
    });
    return h;
  }
  function decision(p, ev, byId, S) {
    var first = ev.opportunities.filter(function (r) { return r.status === 'active'; })[0];
    if (!first) return '<p class="lead">' + L('Ninguna pieza en estudio.') + '</p>';
    var o = byId[first.id], next = ev.actions.filter(function (a) { return a.opportunity === first.id && a.status !== 'done'; })[0];
    var h = '<div class="memo">' + (p.report && has(p.report.summary) ? paras(p.report.summary) : has(p.plant.objective) ? paras(p.plant.objective) : '') + '</div>';
    h += '<div class="call"><small>' + L('Primera opción con los datos actuales') + '</small><h3>' + esc(first.title) + '</h3><p>' + esc(first.assessment.label) + '.' + (first.assessment.blocks.length ? ' ' + blocks(first) : '') + '</p>' + (next ? '<p><b>' + L('Siguiente acción: {0}', esc(next.title)) + '</b><br>' + L('Responsable: {0}. Fecha: {1}.', next.owner ? esc(next.owner) : L('sin asignar'), date(next.due)) + '</p>' : '') + '</div>';
    var known = o.evidence.filter(function (e) { return C.evidenceCounts(e) && e.stance !== 'contradicts' && e.nature !== 'hypothesis'; }), pick = ['technical', 'demand'].map(function (t) { return known.filter(function (e) { return e.type === t; }).sort(function (a, b) { return b.level.localeCompare(a.level); })[0]; }).filter(Boolean);
    var open = o.unknowns.filter(function (u) { return u.status === 'open' && has(u.question); });
    var li = function (l, none) { return l.length ? '<ul>' + l.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : '<p class="na">' + L(none) + '</p>'; };
    h += '<div class="trio"><div><h4>' + L('Qué consta') + '</h4>' + li(pick.map(function (e) { return text(e.statement) + S.cite(e, o.title); }), 'Sin evidencia trazable') + '</div><div><h4>' + L('Qué falta saber') + '</h4>' + li(open.slice(0, 3).map(function (u) { return '<b>' + text(u.question) + '</b>' + (has(u.impact) ? ' ' + text(u.impact) : ''); }), 'Sin incógnitas registradas.') + '</div><div><h4>' + L('Qué detiene la propuesta') + '</h4>' + li(has(o.test.stop) ? [text(o.test.stop)] : [], 'Falta el criterio para parar.') + '</div></div>';
    return h;
  }
  function comparison(p, ev, byId) {
    var ECO = { economics: 1, investment: 1 }, rows = ev.opportunities;
    var h = table([L('Pieza'), L('Fabricación'), L('Demanda'), L('Recomendación')], rows.map(function (r) { return ['<b>' + (r.rank ? r.rank + '. ' : '') + esc(r.title) + '</b>' + (r.status === 'active' ? '' : '<small>' + esc(M.optionLabel(M.DECISION, r.status)) + '</small>'), ladder('technical', r.scores.technical), ladder('demand', r.scores.demand), esc(r.assessment.label)]; }), 'Sin fichas.');
    if (!rows.length) return h;
    var crit = function (eco) { return M.CRITERIA.filter(function (c) { return !!ECO[c[0]] === eco; }).map(function (c) { return '<th>' + c[1] + '<small>' + L('peso {0}', fmt(p.weights[c[0]], 0)) + '</small></th>'; }).join(''); };
    var cells = function (r, eco) { return M.CRITERIA.filter(function (c) { return !!ECO[c[0]] === eco; }).map(function (c) { return '<td' + (eco ? ' class="ec"' : '') + '>' + dots(r.scores[c[0]]) + '</td>'; }).join(''); };
    h += h3('Puntuación por criterio') + '<table class="crit"><thead><tr class="over"><th></th><th colspan="4">' + L('Evidencia y criterio del equipo') + '</th><th colspan="2">' + L('Escenario económico') + '</th><th></th></tr><tr><th>' + L('Pieza') + '</th>' + crit(false) + crit(true) + '<th>' + L('Puntuación') + '</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td>' + esc(r.title) + '</td>' + cells(r, false) + cells(r, true) + '<td><b class="num">' + score(r.score) + '</b></td></tr>'; }).join('') + '</tbody></table>';
    h += note(L('Puntuación de 0 a 100. Cuando faltan datos se muestra el intervalo posible y el orden usa el valor bajo. Ordena las piezas de este plan; no predice pedidos.'));
    var out = rows.filter(function (r) { return r.status !== 'active'; }), limits = rows.filter(function (r) { return r.status === 'active' && has(byId[r.id].test.stop); });
    h += h3('Piezas aplazadas o descartadas') + (out.length ? table(heads('Pieza', 'Decisión del equipo', 'Motivo'), out.map(function (r) { var d = byId[r.id].decision; return [esc(r.title), esc(M.optionLabel(M.DECISION, d.status)) + (d.date ? '<small>' + date(d.date) + '</small>' : ''), d.reason ? text(d.reason) : L('Falta el motivo.')]; }), '') : '<p>' + L('El equipo no ha descartado ninguna pieza.') + '</p>');
    if (limits.length) h += h3('Cuándo descartar las que siguen en estudio') + table(heads('Pieza', 'Criterio para parar'), limits.map(function (r) { return [esc(r.title), text(byId[r.id].test.stop)]; }), '');
    return h;
  }

  // o: { project, evaluation, version: {number,label,note,issued_at,sha256} | null, today }
  function body(o) {
    var p = o.project, ev = o.evaluation, cur = p.currency, v = o.version, byId = {}, S = sources(), secs = [];
    p.opportunities.forEach(function (x) { byId[x.id] = x; });
    var add = function (title, inner, cls, kicker) { secs.push({ title: title, html: inner, cls: cls || '', kicker: kicker || '' }); };
    add(L('Decisión'), decision(p, ev, byId, S), 'first');
    add(L('La planta'), (p.report && has(p.report.strategy) ? '<div class="lead">' + paras(p.report.strategy) + '</div>' : '') + specs(M.PLANT.slice(1).filter(function (f) { return f.id !== 'objective' || (p.report && has(p.report.summary)); }), p.plant));
    add(L('Comparación de piezas'), comparison(p, ev, byId));
    ev.opportunities.forEach(function (r) { add(esc(r.title), opportunity(byId[r.id], r, S), 'opp', has(byId[r.id].subsystem) ? esc(byId[r.id].subsystem) : ''); });
    var mk = market(p, S); add(L('Mercado y competencia'), mk.html);
    add(L('Escenario económico'), economy(p, ev, byId, cur), 'new', L('Hipótesis de cálculo'));
    add(L('Piloto propuesto'), pilots(p, ev, byId));
    add(L('Plan de 90 días'), plan(p, ev));
    var assumptions = '<dl><dt>' + L('Techo de inversión') + '</dt><dd>' + (p.investment_ceiling === null ? na('Sin dato') : money(p.investment_ceiling, cur)) + '</dd></dl>' + inputs(p, S, cur);
    add(L('Datos y supuestos'), assumptions);
    var linked = S.list.filter(function (s) { return s.url; }).length;
    add(L('Fuentes y método'), (S.list.length ? '<ol class="src">' + S.list.map(function (s) { return '<li><span class="cite">[' + s.n + ']</span><div><b>' + (has(s.name) ? esc(s.name) : na('Sin fuente')) + '</b>' + (s.url ? '<br><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.url) + '</a>' : '') + '<small>' + (s.url ? '' : L('Registro del equipo, sin enlace.') + ' ') + (s.dates.length ? L('Fecha registrada: {0}.', s.dates.sort().map(date).join(', ')) + ' ' : '') + s.used.map(esc).join('; ') + '</small></div></li>'; }).join('') + '</ol>' : '<p class="na">' + L('Sin fuentes registradas.') + '</p>') + h3('Método') +
      '<p>' + L('Una evidencia puntúa cuando tiene hecho, nivel, fuente y fecha. Las pruebas de fabricación no puntúan como demanda.') + ' ' + L('Las cifras son escenarios con los datos introducidos. No garantizan pedidos, homologación ni márgenes.') + '</p><p>' + L('El cálculo de caja excluye impuestos, IVA, financiación, plazos de cobro, valor residual y amortización de máquinas ya pagadas.') + '</p>' + (v ? '<p class="hash">' + L('SHA-256 de la versión: {0}', esc(v.sha256)) + '</p>' : ''));
    var when = v ? L('Versión {0}', v.number) + (v.label ? ', ' + esc(v.label) : '') + ' · ' + L('emitida el {0}', date(v.issued_at.slice(0, 10))) : L('Borrador de trabajo') + ' · ' + date(o.today), size = p.plant.name.length;
    var stat = function (n, t) { return '<div><b>' + n + '</b><span>' + t + '</span></div>'; };
    var h = '<article class="rep"><div class="cover"><div class="brand">' + LOGO.replace(/ width="4096" height="4096"/, ' width="40" height="40"') + '<b>Why Humanoid?</b><span>' + L('Diversificación industrial') + '</span></div>';
    if (p.synthetic) h += '<p class="syn">' + L('EJEMPLO SINTÉTICO. Planta, empresas, cifras y fuentes ficticias.') + '</p>';
    h += '<div class="title"><p class="kick">' + L('Informe para la dirección') + '</p><h1' + (size > 90 ? ' class="xs"' : size > 34 ? ' class="s"' : '') + '>' + esc(p.plant.name) + '</h1><p class="sub">' + L('Componentes para robótica') + '</p><p class="meta">' + when + (has(p.plant.location) ? '<br>' + esc(p.plant.location) : '') + '</p>' + (v && v.note ? '<p class="vnote">' + text(v.note) + '</p>' : '') + '</div>';
    h += '<div class="stats">' + stat(p.opportunities.length, L('piezas comparadas')) + stat(mk.competitors, L('competidores registrados')) + stat(mk.buyers, L('compradores posibles')) + stat(linked, L('fuentes con enlace')) + '</div><ol class="toc">' + secs.map(function (s) { return '<li>' + s.title + '</li>'; }).join('') + '</ol><p class="url">whyhumanoid.com</p></div>';
    secs.forEach(function (s, i) { h += '<section class="' + s.cls + '"><p class="kick">' + ('0' + (i + 1)).slice(-2) + (s.kicker ? ' · ' + s.kicker : '') + '</p><h2>' + s.title + '</h2>' + s.html + '</section>'; });
    return h + '</article>';
  }
  // Every page has the same margins: Chrome keeps the width of the first page inside the app, so a cover without margins
  // would cut the rest on the right.
  // Dark A4 pages, as the reports of the house (paper, amber and type of the site). Chrome and Edge print the page margins too.
  var CSS = '.rep{--k:#0B0C0E;--k1:#111316;--k2:#171A1E;--w:#EAE6DD;--w2:#B5B2AB;--l:#2B2E32;--a:#F0A23B;--ah:#FFBA5E;--se:"Instrument Serif",Georgia,serif;--sa:"Instrument Sans",system-ui,-apple-system,"Segoe UI",sans-serif;--mo:"JetBrains Mono",ui-monospace,Menlo,monospace;background:var(--k);color:var(--w);font:15px/1.52 var(--sa);max-width:920px;margin:0 auto;padding:0 40px 40px;print-color-adjust:exact;-webkit-print-color-adjust:exact}.rep *{box-sizing:border-box}.rep p{margin:0 0 .8em;color:inherit;max-width:none}.rep h1,.rep h2,.rep h3.big,.rep .call h3{font-family:var(--se);font-weight:400;line-height:1.08;color:var(--w);letter-spacing:0}.rep h2{font-size:2.35em;margin:0 0 .5em;padding:0;border:0}.rep h3{font:600 1em/1.3 var(--sa);color:var(--ah);margin:1.5em 0 .5em}.rep h3.big{font-size:1.65em;margin:0 0 .5em}.rep h4{font:600 1em/1.3 var(--sa);color:var(--w);margin:0 0 .4em}.rep a{color:var(--ah);text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere}.rep small{display:block;font-size:.84em;line-height:1.4;color:var(--w2);font-weight:400}.rep .small{font-size:.86em;color:var(--w2)}.rep .na{color:var(--w2);font-style:italic;font-weight:400}.rep .bad{color:#FF9B85}.rep .num{font-family:var(--mo);font-size:.92em;font-variant-numeric:tabular-nums}.rep .cite{font:400 .78em var(--mo);color:var(--ah);text-decoration:none;white-space:nowrap}.rep .kick{font:500 .8em var(--mo);color:var(--a);margin:0 0 .6em}.rep section{padding:2.6em 0 0;margin:2.6em 0 0;border-top:1px solid var(--l)}.rep .lead{font-size:1.08em}.rep .box{border:0;border-left:3px solid var(--a);background:#211A10;padding:.75em 1em;margin:.8em 0;color:var(--w)}.rep .syn{border:1px solid var(--a);color:var(--ah);padding:.6em .9em;font-weight:600;margin:1.2em 0 0}.rep .tag{display:inline-block;font:500 .74em/1 var(--mo);border:1px solid var(--w2);color:var(--w);padding:.4em .55em;margin-right:.8em;vertical-align:middle}.rep .tag.hyp{border-color:var(--a);color:var(--ah)}.rep .cover{position:relative;overflow:hidden;display:flex;flex-direction:column;min-height:760px;padding:36px 0 0;margin:0;background:none;border:0}.rep .brand{display:flex;align-items:center;gap:12px;border-bottom:1px solid var(--l);padding:0 0 16px}.rep .brand svg{width:40px;height:40px;border-radius:7px;flex:0 0 auto}.rep .brand b{font-size:1.2em;font-weight:600}.rep .brand span{margin-left:auto;font:500 .8em var(--mo);color:var(--a)}.rep .cover::before,.rep .cover::after{content:"";position:absolute;right:0;top:17%;width:46%;aspect-ratio:1;border:1px solid var(--l)}.rep .cover::before{right:7%;top:36%;width:17%;border:0;background:var(--a)}.rep .cover>*{position:relative;z-index:1}.rep .title{margin:auto 0;padding:50px 0;max-width:56%}.rep h1{font-size:5em;line-height:.98;margin:0;overflow-wrap:anywhere}.rep h1.s{font-size:3.5em}.rep h1.xs{font-size:2.1em;line-height:1.1}.rep .sub{font:italic 400 2.2em/1.2 var(--se);color:var(--a);margin:.15em 0 1em}.rep .meta{font:400 .87em/1.7 var(--mo);color:var(--w2)}.rep .vnote{border-left:3px solid var(--a);padding-left:1em;max-width:44em}.rep .stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:solid var(--l);border-width:1px 0}.rep .stats div{padding:1.1em 1em 1.1em 0}.rep .stats div+div{padding-left:1em;border-left:1px solid var(--l)}.rep .stats b{display:block;font:400 2.5em/1 var(--se)}.rep .stats span{font-size:.87em;color:var(--w2)}.rep .toc{columns:2;column-gap:2em;list-style:none;counter-reset:t;margin:1.4em 0 0;padding:0;font-size:.87em;color:var(--w2)}.rep .toc li{counter-increment:t;break-inside:avoid;padding:.18em 0 .18em 2.3em;text-indent:-2.3em;margin:0}.rep .toc li::before{content:counter(t,decimal-leading-zero);font-family:var(--mo);color:var(--a);display:inline-block;width:2.3em;text-indent:0}.rep .url{font:400 .87em var(--mo);color:var(--w2);margin:1.6em 0 0}.rep .memo{font:400 1.55em/1.34 var(--se)}.rep .call{background:var(--k2);border-left:3px solid var(--a);padding:1.1em 1.3em .5em;margin:1.2em 0}.rep .call h3{font-size:1.75em;margin:.15em 0 .35em}.rep .trio{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.6em;margin:1.6em 0 0}.rep .trio>div{border-top:1px solid var(--a);padding-top:.8em;font-size:.94em}.rep ul{margin:0 0 .8em;padding-left:1.1em}.rep li{margin:0 0 .4em;color:inherit}.rep table{width:100%;border-collapse:collapse;margin:.6em 0 1.1em;font-size:.9em;line-height:1.42}.rep th,.rep td{padding:.62em .9em .62em 0;border:0;border-bottom:1px solid var(--l);text-align:left;vertical-align:top;overflow-wrap:break-word;color:inherit;background:none;letter-spacing:0;text-transform:none}.rep th{font:600 .95em/1.35 var(--sa);color:var(--w2);vertical-align:bottom}.rep thead tr:last-child th{border-bottom:1px solid var(--a)}.rep .grp th{color:var(--ah);padding-top:1.1em;font-size:1em}.rep .crit .over th{border:0;color:var(--ah);padding-bottom:0}.rep .crit td,.rep .crit th{padding-right:.6em}.rep .crit .ec{background:#1A1610}.rep dl{display:grid;grid-template-columns:13em minmax(0,1fr);margin:0 0 .8em;font-size:.94em}.rep dt,.rep dd{margin:0;padding:.55em .8em .55em 0;border-bottom:1px solid var(--l);overflow-wrap:anywhere}.rep dt{color:var(--w2)}.rep .verdict{display:flex;align-items:center;font-size:1.1em}.rep .lvls{display:grid;grid-template-columns:1fr 1fr;gap:1.6em;background:var(--k1);padding:1em 1.2em;margin:1em 0}.rep .lvls>div>span:first-child{display:block;color:var(--w2);font-size:.87em;margin-bottom:.4em}.rep .ladder{display:flex;gap:2px;width:100%;max-width:150px;margin:.3em 0}.rep .ladder i{flex:1;height:7px;background:#34383E}.rep .ladder i.on{background:var(--a)}.rep .lv{display:block;font-size:.92em}.rep .figs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;background:var(--l);border:1px solid var(--l);margin:.6em 0 1em}.rep .figs div{background:var(--k);padding:.7em .8em}.rep .figs div:last-child{grid-column:span 2}.rep .figs>div>span:first-child{display:block;font-size:.82em;line-height:1.3;color:var(--w2);margin-bottom:.3em}.rep .figs b{font-weight:600}.rep .eco+.eco{margin-top:2.4em;padding-top:2em;border-top:1px solid var(--l)}.rep .pair{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:stretch}.rep .fig{margin:0;background:var(--k1);border:1px solid var(--l);padding:14px 16px;display:flex;flex-direction:column;min-width:0}.rep figcaption b{display:block;font:400 1.35em/1.2 var(--se);margin:.45em 0 .5em;color:var(--w)}.rep figcaption{color:inherit;margin:0}.rep .fig-note{font-size:.84em;color:var(--w2);margin:auto 0 0;padding-top:.8em}.rep .plot svg{display:block;width:100%;height:auto}.rep svg text{font:400 10px var(--mo);fill:var(--w2)}.rep svg text.strong{fill:var(--w);font-size:11px}.rep svg .grid{stroke:var(--l)}.rep svg .zero{stroke:#8A8780}.rep svg .base{stroke:var(--w);stroke-width:1.5}.rep svg .line{fill:none;stroke:var(--a);stroke-width:2.2}.rep svg .mark{fill:var(--k1);stroke:var(--w);stroke-width:2}.rep svg .end,.rep svg .act{fill:var(--a)}.rep svg .done{fill:none;stroke:var(--a)}.rep svg text.n{fill:#121212;font-weight:600;font-size:9px}.rep svg text.n.d{fill:var(--w2)}.rep svg .price{stroke:var(--w);stroke-width:2}.rep .c0{fill:#F0A23B;background:#F0A23B}.rep .c1{fill:#B97722;background:#B97722}.rep .c2{fill:#805119;background:#805119}.rep .c3{fill:#99A0AA;background:#99A0AA}.rep .c4{fill:#636A74;background:#636A74}.rep .key{list-style:none;padding:0;margin:.4em 0 0;font-size:.88em}.rep .key li{display:flex;align-items:center;gap:.6em;margin:0;padding:.26em 0}.rep .key i{width:10px;height:10px;flex:0 0 auto}.rep .key b{margin-left:auto;font:400 .95em var(--mo)}.rep .key .sum{border-top:1px solid var(--l);color:var(--w)}.rep .tor td{vertical-align:middle}.rep .tor .bar{width:42%}.rep .tor svg{display:block;width:100%;height:auto;min-width:120px}.rep .tor .lo{fill:#7C8FA6}.rep .tor .hi{fill:var(--a)}.rep .tor td.num{white-space:nowrap}.rep .notes{font-size:.88em;color:var(--w2)}.rep .pilot{border:1px solid var(--l);background:var(--k1);padding:1.1em 1.3em .4em;margin:0 0 1em}.rep .pilot h4{font:400 1.5em/1.2 var(--se);margin:.15em 0 .5em}.rep .gate{display:grid;grid-template-columns:1fr 1fr;gap:1.6em;margin:.4em 0 .9em}.rep .gate>div{border-top:2px solid var(--a);padding-top:.6em}.rep .gate .stop{border-color:#7C8FA6}.rep .gate b{display:block}.rep .who{font-size:.88em;color:var(--w2)}.rep .acts td:first-child{width:2.4em}.rep .acts td:nth-child(3){width:21%}.rep .acts td:nth-child(4){width:15%}.rep .line90{margin:1em 0}.rep .src{list-style:none;margin:0;padding:0;font-size:.92em}.rep .src li{display:grid;grid-template-columns:3em minmax(0,1fr);border-bottom:1px solid var(--l);padding:.6em 0;margin:0}.rep .hash{font:400 .78em var(--mo);color:var(--w2);overflow-wrap:anywhere}@media screen and (max-width:760px){.rep{padding:0 16px 24px}.rep .cover::before,.rep .cover::after{display:none}.rep .title{max-width:none}.rep h1{font-size:3em}.rep h1.s{font-size:2.3em}.rep .cover{min-height:0}.rep .stats,.rep .figs{grid-template-columns:1fr 1fr}.rep .stats div:nth-child(3){border-left:0;padding-left:0}.rep .trio,.rep .pair,.rep .lvls,.rep .gate,.rep dl{grid-template-columns:minmax(0,1fr)}.rep dt{border:0;padding-bottom:0}.rep .toc{columns:1}.rep table{display:block;overflow-x:auto}.rep table :is(td,th){min-width:92px}.rep .acts td:first-child{min-width:2.4em}.rep .plot{overflow-x:auto}.rep .line90 svg{min-width:560px}.rep .brand span{display:none}}@page{size:A4;margin:17mm 16mm 16mm;background:#0B0C0E;@top-left{content:"Why Humanoid?";font:600 8pt "Instrument Sans",sans-serif;color:#EAE6DD;vertical-align:bottom;padding-bottom:5mm}@top-right{content:"' + L('Diversificación industrial') + '";font:400 7pt "JetBrains Mono",monospace;color:#F0A23B;vertical-align:bottom;padding-bottom:5mm}@bottom-left{content:"whyhumanoid.com";font:400 7pt "JetBrains Mono",monospace;color:#B5B2AB;vertical-align:top;padding-top:5mm}@bottom-right{content:counter(page) " / " counter(pages);font:400 7pt "JetBrains Mono",monospace;color:#B5B2AB;vertical-align:top;padding-top:5mm}}@page idpcover{@top-left{content:none}@top-right{content:none}@bottom-left{content:none}@bottom-right{content:none}}@media print{html,body{background:#0B0C0E!important;margin:0!important;padding:0!important;print-color-adjust:exact;-webkit-print-color-adjust:exact}.rep{max-width:none;margin:0;padding:0;font-size:9.4pt;orphans:3;widows:3}.rep .cover{page:idpcover;height:263mm;min-height:0;padding:0;overflow:hidden;break-after:page}.rep section{border:0;margin:0;padding:0}.rep section.new{break-before:page}.rep section:not(.new):not(.first){margin-top:8mm;padding-top:6mm;border-top:1px solid var(--l)}.rep tr,.rep .fig,.rep .box,.rep .call,.rep .pilot,.rep .figs,.rep .lvls,.rep .trio,.rep .src li,.rep .tor,.rep .line90,.rep dt,.rep dd,.rep .crit{break-inside:avoid}.rep h2,.rep h3,.rep h4,.rep .kick,.rep .grp,.rep .verdict,.rep figcaption{break-after:avoid}.rep thead{display:table-header-group}.rep thead tr{break-after:avoid}}';
  function documentHtml(o) { return '<!doctype html><html lang="' + lang + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>' + esc(o.project.plant.name) + ', ' + L('diversificación industrial') + '</title><style>' + Fonts + 'body{margin:0;background:#0B0C0E}' + CSS + '</style></head><body>' + body(o) + '</body></html>'; }
  // Spreadsheets, formula-safe (model.js, csvCell). A BOM makes spreadsheet programs read the accents.
  function prioritiesCsv(p, ev) {
    var val = function (r) { return r.status === 'ok' ? (Math.round(r.value * 1e4) / 1e4).toLocaleString(M.LOCALE, { maximumFractionDigits: 6, useGrouping: false }) : r.status === 'not_estimable' ? L('No estimable') : r.status === 'no_initial_capital' ? L('Sin inversión') : L('No se alcanza'); };
    return '\ufeff' + M.csv([heads('Orden', 'Pieza', 'Estado', 'Motivo', 'Puntuación mínima', 'Puntuación máxima', 'Recomendación', 'Bloqueos', 'Moneda', 'Inversión', 'Resultado anual', 'Volumen que cubre costes', 'Volumen que recupera la inversión', 'Meses de recuperación')].concat(ev.opportunities.map(function (r) {
      var e = r.economics; return [r.rank, r.title, M.optionLabel(M.DECISION, r.status), r.reason, r.score && fmt(r.score.low, 1), r.score && fmt(r.score.high, 1), r.assessment.label, r.assessment.blocks, p.currency, val(e.initial), val(e.annual), val(e.break_even), val(e.break_even_invest), val(e.payback)];
    })));
  }
  function planCsv(p, ev) {
    var phase = {}; PHASES.forEach(function (x) { phase[x[0]] = x[1]; });
    return '\ufeff' + M.csv([heads('Fecha', 'Periodo', 'Acción', 'Motivo', 'Ficha', 'Responsable', 'Estado', 'Fuera de plazo')].concat(ev.actions.map(function (a) { return [a.due, phase[a.phase], a.title, a.reason, a.opportunity_title, a.owner, M.optionLabel(M.ACTION_STATUS, a.status), a.overdue ? L('Sí') : 'No']; })));
  }
  return { body: body, documentHtml: documentHtml, CSS: CSS, LOGO: LOGO, esc: esc, date: date, result: result, results: results, score: score, costTable: costTable, money: money, unit: unit, PHASES: PHASES, prioritiesCsv: prioritiesCsv, planCsv: planCsv };
  }
  var out = { en: build('en'), es: build('es') };
  // A version is always read in the language it was issued in: its stored results hold text in that language.
  out.languageOf = function (version) { var l = version && version.content && version.content.evaluation && version.content.evaluation.language; return l === 'en' ? 'en' : 'es'; };
  return out;
});
