/* Industrial Diversification Planner: printable report in English or Spanish. Pure string output, no DOM.
   The same function renders a working draft (current data) and an issued version (its stored content and results, never
   recalculated). Every value from the project is escaped. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./text.js'), require('./model.js'), require('./calc.js'));
  else root.IDPReport = factory(root.IDPText, root.IDPModel, root.IDPCalc);
})(typeof self !== 'undefined' ? self : this, function (Text, Models, Calcs) {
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
  var src = function (r) { return (r.source ? esc(r.source) : na('Sin fuente')) + (r.date ? ', ' + date(r.date) : '') + (r.url && M.httpsUrl(r.url) ? ' · <a href="' + esc(r.url) + '">' + esc(r.url) + '</a>' : ''); };
  function table(head, rows, empty) { return rows.length ? '<table><thead><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' : '<p class="na">' + (empty ? L(empty) : '') + '</p>'; }
  function kv(fields, o) { return '<dl>' + fields.map(function (f) { return '<dt>' + f.label + '</dt><dd>' + (f.kind === 'date' ? date(o[f.id]) : text(o[f.id])) + '</dd>'; }).join('') + '</dl>'; }
  function evidence(o, type) {
    return table(heads('Qué acredita', 'Hecho', 'Naturaleza', 'Fuente'), o.evidence.filter(function (e) { return e.type === type; }).map(function (e) {
      return [(e.stance === 'contradicts' ? '<b class="bad">' + L('En contra.') + '</b> ' : '') + esc(M.optionLabel(M.LADDER[type], e.level) || L('Sin nivel')) + (C.evidenceCounts(e) ? '' : '<small class="bad">' + L('No puntúa. Falta hecho, nivel, fuente o fecha.') + '</small>'), text(e.statement), esc(M.optionLabel(M.NATURE, e.nature)), src(e)];
    }), type === 'technical' ? 'Sin pruebas de fabricación registradas.' : 'Sin señales comerciales registradas.');
  }

  function opportunity(o, r, cur) {
    var h = '<section class="opp"><h2>' + (r.rank ? r.rank + '. ' : '') + esc(o.title) + '</h2><p class="lead"><b>' + esc(r.assessment.label) + '.</b> ' + esc(r.assessment.blocks.join(' ')) + '</p>';
    if (o.decision.status !== 'active') h += '<p class="box"><b>' + L(o.decision.date ? '{0} por el equipo el {1}.' : '{0} por el equipo.', esc(M.optionLabel(M.DECISION, o.decision.status)), date(o.decision.date)) + '</b> ' + (o.decision.reason ? text(o.decision.reason) : L('Falta el motivo.')) + '</p>';
    h += h3('La pieza') + kv(M.OPP.slice(1), o);
    h += h3('Resultado económico') + '<div class="figs">' + results(r.economics, cur).map(function (x) { return '<div><span>' + x[0] + '</span><b>' + x[1] + '</b></div>'; }).join('') + '</div>';
    if (r.economics.notes.length) h += '<ul>' + r.economics.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>';
    h += h3('Coste por volumen') + costTable(r.economics, cur);
    h += h3('Pruebas de fabricación') + evidence(o, 'technical') + h3('Evidencia de demanda') + evidence(o, 'demand');
    h += h3('Competidores') + table(heads('Fabricante', 'Capacidad', 'Clientes documentados', 'Posición de la planta', 'Fuente'), o.competitors.map(function (c) { return [text(c.name) + (c.country ? '<small>' + esc(c.country) + '</small>' : ''), text(c.capability), text(c.customers), text(c.position), src(c)]; }), 'Sin competidores documentados. No significa que no existan.');
    h += h3('Compradores posibles') + table(heads('Empresa', 'Quién decide', 'Motivo', 'Estado', 'Fuente'), o.buyers.map(function (b) { return [text(b.name), text(b.role), text(b.reason), esc(M.optionLabel(M.LISTS.buyers.fields[3].options, b.status)), src(b)]; }), 'Sin compradores identificados.');
    h += h3('Incógnitas') + table(heads('Qué falta saber', 'Qué decisión cambia', 'Responsable', 'Fecha', 'Respuesta'), o.unknowns.map(function (u) { return [text(u.question), text(u.impact), text(u.owner), date(u.due), u.status === 'resolved' ? L('Resuelta. ') + text(u.answer) : L('Abierta')]; }), 'Sin incógnitas registradas.');
    h += h3('Siguiente prueba') + kv(M.TEST, o.test);
    h += h3('Datos introducidos') + table(heads('Dato', 'Valor', 'Base', 'Fuente'), M.ECON.map(function (f) { var x = o.econ[f.id]; return [f.label, x.value === null ? na('Sin dato') : fmt(x.value, 4) + ' ' + esc(unit(f, cur)), esc(M.optionLabel(M.BASIS, x.basis)), x.source || x.date ? src(x) : na('Sin fuente')]; }), '');
    return h + '</section>';
  }

  var PHASES = [['before', 'Antes del inicio'], ['1-30', 'Días 1 a 30'], ['31-60', 'Días 31 a 60'], ['61-90', 'Días 61 a 90'], ['later', 'Después de 90 días'], ['undated', 'Sin fecha']].map(function (x) { return [x[0], L(x[1])]; });
  // o: { project, evaluation, version: {number,label,note,issued_at,sha256} | null, today }
  function body(o) {
    var p = o.project, ev = o.evaluation, cur = p.currency, v = o.version, byId = {};
    p.opportunities.forEach(function (x) { byId[x.id] = x; });
    var first = ev.opportunities.filter(function (r) { return r.status === 'active'; })[0];
    var next = first && ev.actions.filter(function (a) { return a.opportunity === first.id && a.status !== 'done'; })[0];
    var h = '<article class="rep"><header>' + LOGO.replace(/ width="4096" height="4096"/, ' width="52" height="52"') + '<div><b>whyhumanoid</b><span>' + L('Diversificación industrial') + '</span></div></header>';
    if (p.synthetic) h += '<p class="syn">' + L('EJEMPLO SINTÉTICO. Planta, empresas, cifras y fuentes ficticias.') + '</p>';
    h += '<h1>' + esc(p.plant.name) + '</h1><p class="meta">' + (v ? L('Versión {0}', v.number) + (v.label ? ', ' + esc(v.label) : '') + ' · ' + L('emitida el {0}', date(v.issued_at.slice(0, 10))) : L('Borrador de trabajo') + ' · ' + date(o.today)) + '</p>';
    if (v && v.note) h += '<p>' + text(v.note) + '</p>';
    h += '<section>' + h2('Decisión');
    if (first) h += '<p class="lead">' + L('Primera opción con los datos actuales: {0}.', '<b>' + esc(first.title) + '</b>') + ' ' + esc(first.assessment.label) + '.</p>' + (first.assessment.blocks.length ? '<p>' + esc(first.assessment.blocks.join(' ')) + '</p>' : '') + (next ? '<p>' + L('Siguiente acción: {0}', '<b>' + esc(next.title) + '</b>') + '<br>' + L('Responsable: {0}. Fecha: {1}.', next.owner ? esc(next.owner) : L('sin asignar'), date(next.due)) + '</p>' : '');
    else h += '<p>' + L('Ninguna pieza en estudio.') + '</p>';
    h += table(heads('Orden', 'Pieza', 'Puntuación', 'Recomendación', 'Inversión', 'Recuperación'), ev.opportunities.map(function (r) { return [r.rank || '', '<b>' + esc(r.title) + '</b>' + (r.status === 'active' ? '' : '<small>' + esc(M.optionLabel(M.DECISION, r.status)) + (r.reason ? '. ' + esc(r.reason) : '') + '</small>'), score(r.score), esc(r.assessment.label), result(r.economics.initial, function (x) { return money(x, cur); }), result(r.economics.payback, function (x) { return fmt(x, 1) + ' ' + L('meses'); })]; }), 'Sin fichas.');
    h += '<p class="small">' + L('Puntuación de 0 a 100. Cuando faltan datos se muestra el intervalo posible y el orden usa el valor bajo. Las cifras son escenarios con los datos introducidos. No garantizan pedidos, homologación ni márgenes.') + '</p></section>';
    h += '<section>' + h2('La planta') + kv(M.PLANT.slice(1), p.plant) + '<dl><dt>' + L('Techo de inversión') + '</dt><dd>' + (p.investment_ceiling === null ? na('Sin dato') : money(p.investment_ceiling, cur)) + '</dd></dl></section>';
    ev.opportunities.forEach(function (r) { h += opportunity(byId[r.id], r, cur); });
    h += '<section>' + h2('Plan de 90 días') + '<p>' + L('Inicio: {0}.', date(p.plan_start)) + '</p>';
    PHASES.forEach(function (ph) {
      var list = ev.actions.filter(function (a) { return a.phase === ph[0]; });
      if (list.length) h += '<h3>' + ph[1] + '</h3>' + table(heads('Fecha', 'Acción', 'Responsable', 'Estado'), list.map(function (a) { return [date(a.due), '<b>' + esc(a.title) + '</b>' + (a.reason ? '<small>' + esc(a.reason) + '</small>' : '') + (a.note ? '<small>' + L('Nota: {0}', esc(a.note)) + '</small>' : ''), a.owner ? esc(a.owner) : na('Sin asignar'), esc(M.optionLabel(M.ACTION_STATUS, a.status))]; }), '');
    });
    h += '</section><section>' + h2('Método') + '<p>' + L('Pesos: {0}. Una evidencia puntúa cuando tiene hecho, nivel, fuente y fecha. Las pruebas de fabricación no puntúan como demanda.', M.CRITERIA.map(function (c) { return c[1].toLowerCase() + ' ' + fmt(p.weights[c[0]], 0); }).join(', ')) + '</p><p>' + L('El cálculo de caja excluye impuestos, IVA, financiación, plazos de cobro, valor residual y amortización de máquinas ya pagadas.') + '</p>' + (v ? '<p class="hash">' + L('SHA-256 de la versión: {0}', esc(v.sha256)) + '</p>' : '') + '</section></article>';
    return h;
  }
  var CSS = '.rep{--a:#B06A0C;background:#fff;color:#17181a;font:14px/1.5 "Instrument Sans",system-ui,-apple-system,"Segoe UI",sans-serif;max-width:900px;margin:0 auto;padding:36px 40px}.rep *{box-sizing:border-box}.rep header{position:static;display:flex;gap:12px;align-items:center;border-bottom:2px solid #F0A23B;padding:0 0 12px;margin:0 0 18px;background:none}.rep header b{display:block;font-size:18px}.rep header span{color:#555;font-size:12.5px}.rep h1,.rep h2{font-family:"Instrument Serif",Georgia,serif;font-weight:400;line-height:1.1;color:#17181a}.rep h1{font-size:40px;margin:0 0 6px}.rep h2{font-size:27px;margin:30px 0 10px;border-top:1px solid #ccc;padding-top:14px}.rep h3{font-size:14px;margin:20px 0 6px;color:var(--a)}.rep .meta,.rep .small,.rep small{color:#555}.rep small{display:block;font-size:11.5px;font-weight:400;line-height:1.35}.rep .lead{font-size:16px}.rep .syn{border:2px solid var(--a);color:#7a4500;padding:8px 12px;font-weight:700}.rep .box{border-left:3px solid #F0A23B;background:#faf5ec;padding:8px 12px}.rep .na{color:#666;font-style:italic;font-weight:400}.rep .bad{color:#a5311f}.rep table{width:100%;border-collapse:collapse;margin:8px 0;font-size:12.5px}.rep th,.rep td{border-bottom:1px solid #ddd;padding:6px 8px 6px 0;text-align:left;vertical-align:top;overflow-wrap:break-word}.rep td a{overflow-wrap:anywhere}.rep th{color:#555;font-weight:600}.rep dl{display:grid;grid-template-columns:190px minmax(0,1fr);margin:0;font-size:13px}.rep dt,.rep dd{margin:0;padding:5px 8px 5px 0;border-bottom:1px solid #eee;overflow-wrap:anywhere}.rep dt{color:#555}.rep .figs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.rep .figs div{border:1px solid #ddd;padding:8px}.rep .figs span:first-child{font-size:11.5px;color:#555}.rep .figs>div>span{display:block}.rep .figs b{font-size:15px}.rep a{color:var(--a)}.rep .hash{font:11px ui-monospace,Menlo,monospace;overflow-wrap:anywhere}@media(max-width:640px){.rep{padding:20px 16px}.rep dl{grid-template-columns:1fr}.rep dt{border:0;padding-bottom:0}.rep .figs{grid-template-columns:1fr 1fr}.rep table{display:block;overflow-x:auto}}@media print{:root{color-scheme:light}html,body{background:#fff}@page{size:A4;margin:15mm 14mm}.rep{max-width:none;padding:0;font-size:10.5pt;print-color-adjust:exact;-webkit-print-color-adjust:exact}.rep .opp{break-before:page}.rep tr,.rep .figs div,.rep .box{break-inside:avoid}.rep h2,.rep h3{break-after:avoid}.rep thead{display:table-header-group}}';
  function documentHtml(o) { return '<!doctype html><html lang="' + lang + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>' + esc(o.project.plant.name) + ', ' + L('diversificación industrial') + '</title><style>body{margin:0;background:#fff}' + CSS + '</style></head><body>' + body(o) + '</body></html>'; }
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
