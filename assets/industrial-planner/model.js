/* Industrial Diversification Planner: record model, validation, versions and exports. Pure, no DOM.
   Follows the Deployment Planner record model (server/src/planner/model.js): field specs drive forms, validation and
   reports; unknown fields are refused; unknown values are null, never zero. One build per language ({ en, es }): only
   labels and messages differ, so a project file is the same in both. Shared by the browser and the API server. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./text.js'));
  else root.IDPModel = factory(root.IDPText);
})(typeof self !== 'undefined' ? self : this, function (Text) {
  'use strict';
  function build(lang) {
  var L = Text[lang], LOCALE = Text.LOCALE[lang];
  var tr = function (list) { return list.map(function (r) { return [r[0], L(r[1])].concat(r.slice(2)); }); };
  var SCHEMA = 'whyhumanoid.industrial-diversification-plan/1';
  var LIMITS = { text: 300, paragraph: 4000, url: 500, list: 60, opportunities: 30, snapshots: 100, bytes: 8000000 };

  var T = function (id, label, hint) { return { id: id, label: L(label), kind: 'text', hint: L(hint || '') }; };
  var P = function (id, label, hint) { return { id: id, label: L(label), kind: 'paragraph', hint: L(hint || '') }; };
  var S = function (id, label, options, def) { return { id: id, label: L(label), kind: 'select', options: options, def: def === undefined ? '' : def }; };
  var D = function (id, label) { return { id: id, label: L(label), kind: 'date' }; };
  var U = function (id, label) { return { id: id, label: L(label), kind: 'url' }; };
  // Added after contract 1 was in use: a file or version without the field stays valid, unchanged and with the same digest.
  var opt = function (f) { f.opt = true; return f; };

  var BASIS = tr([['measured', 'Medido'], ['quoted', 'Presupuestado'], ['vendor_claim', 'Declarado por un tercero'], ['user_assumption', 'Supuesto propio'], ['illustrative', 'Ilustrativo'], ['unknown', 'Sin determinar']]);
  var NATURE = tr([['observed', 'Observado'], ['declared', 'Declarado'], ['inference', 'Inferencia'], ['hypothesis', 'Hipótesis']]);
  var STANCE = tr([['supports', 'A favor'], ['contradicts', 'En contra']]);
  // Ordered ladders. The position is the score (0 to 4). Manufacturing proof and commercial signals never mix.
  var LADDER = {
    technical: tr([['t0', 'Sin prueba, solo hipótesis'], ['t1', 'Capacidad declarada por la planta'], ['t2', 'Pieza similar fabricada y documentada'], ['t3', 'Muestra de esta pieza fabricada y medida'], ['t4', 'Pieza validada por un comprador']]),
    demand: tr([['d0', 'Sin contraste, solo hipótesis'], ['d1', 'Señal pública de mercado'], ['d2', 'Necesidad confirmada por un comprador concreto'], ['d3', 'Plano o petición de oferta recibidos'], ['d4', 'Pedido o compromiso firmado']])
  };

  var PLANT = [
    T('name', 'Nombre de la planta'), T('location', 'Ubicación'), P('activity', 'Actividad y productos actuales'),
    P('processes', 'Procesos disponibles'), P('materials', 'Materiales que trabaja'), P('equipment', 'Maquinaria y medios de control'),
    P('tolerances', 'Tolerancias habituales', 'Indica si están declaradas o medidas.'), P('lots', 'Lotes y turnos'),
    P('certifications', 'Certificaciones'), P('customers', 'Tipos de clientes actuales'), P('restrictions', 'Restricciones'),
    P('objective', 'Decisión que hay que tomar')
  ];
  var OPP = [
    T('title', 'Pieza o componente'), T('subsystem', 'Subsistema del robot'), P('description', 'Función y alcance'),
    P('process', 'Proceso de fabricación'), P('material', 'Material'), P('tolerances', 'Tolerancias y requisitos'),
    P('qualification', 'Homologación y ensayos'), P('investment_notes', 'Inversiones y capacidad que falta'),
    opt(P('analysis', 'Lectura estratégica', 'Por qué interesa o no esta pieza a la planta. Abre su capítulo en el informe.'))
  ];
  // The author's own text for the report. Every field is optional; without it the report uses the recorded data alone.
  var REPORT = [
    opt(P('summary', 'Conclusión para la dirección', 'Qué recomiendas y por qué, en un párrafo.')), opt(P('strategy', 'Razonamiento estratégico', 'Qué ventaja tiene la planta y por dónde conviene empezar.')),
    opt(P('market', 'Lectura del mercado', 'Qué muestran las fuentes y qué no acreditan.')), opt(P('economics', 'Lectura económica', 'Qué supuestos deciden el resultado.')),
    opt(P('pilot', 'Propuesta de piloto', 'Qué se prueba primero y qué se decide con el resultado.'))
  ];
  // Economic inputs. unit C is the project currency. optional: a blank is a declared exclusion, not a missing input.
  var E = function (id, group, label, unit, check, optional, hint) { return { id: id, group: group, label: L(label), unit: L(unit), check: check, optional: !!optional, hint: L(hint || '') }; };
  var ECON = [
    E('price', 'buy', 'Precio de venta', 'C/ud', 'nonneg'),
    E('volume', 'buy', 'Volumen anual pedido', 'ud/año', 'nonnegint'),
    E('lot', 'buy', 'Tamaño de lote', 'ud', 'posint'),
    E('buyer_tooling', 'buy', 'Utillaje que paga el comprador', '%', 'percent', true, 'En blanco, lo paga todo la planta.'),
    E('contract_months', 'buy', 'Compromiso de compra', 'meses', 'nonnegint', true, 'En blanco, sin compromiso conocido.'),
    E('material', 'make', 'Material por pieza fabricada', 'C/ud', 'nonneg'),
    E('cycle', 'make', 'Ciclo por pieza fabricada', 'min', 'pos'),
    E('rate', 'make', 'Coste horario de caja', 'C/h', 'nonneg', false, 'Operario, energía y consumibles. Sin amortización de máquinas ya pagadas.'),
    E('other_variable', 'make', 'Otros costes por pieza buena', 'C/ud', 'nonneg', false, 'Tratamientos, inspección, embalaje y transporte.'),
    E('setup_hours', 'make', 'Preparación por lote', 'h', 'nonneg'),
    E('yield', 'make', 'Piezas buenas', '%', 'pospercent'),
    E('available_hours', 'make', 'Capacidad disponible', 'h/año', 'nonneg'),
    E('fixed_annual', 'make', 'Costes fijos nuevos', 'C/año', 'nonneg'),
    E('capex', 'invest', 'Maquinaria y medios nuevos', 'C', 'nonneg'),
    E('tooling', 'invest', 'Utillaje o molde', 'C', 'nonneg'),
    E('qualification_cost', 'invest', 'Prototipo, ensayos y homologación', 'C', 'nonneg'),
    E('ramp_months', 'invest', 'Meses hasta la primera venta', 'meses', 'nonnegint', true, 'En blanco, ventas desde el primer mes.'),
    E('horizon_years', 'invest', 'Horizonte de análisis', 'años', 'posyears')
  ];
  var ECON_GROUPS = tr([['buy', 'Condiciones de compra'], ['make', 'Proceso y coste'], ['invest', 'Inversión y plazo']]);
  var CHECK_TEXT = { nonneg: L('cero o más'), pos: L('mayor que cero'), nonnegint: L('un número entero, cero o más'), posint: L('un número entero mayor que cero'), percent: L('entre 0 y 100'), pospercent: L('mayor que 0 y hasta 100'), posyears: L('un número entero de años, de 1 a 50') };

  var LISTS = {
    evidence: { label: L('Evidencia'), fields: [S('type', 'Tipo', tr([['technical', 'Fabricación'], ['demand', 'Demanda']]), 'technical'), S('level', 'Qué acredita', LADDER.technical.concat(LADDER.demand)), P('statement', 'Hecho'), S('nature', 'Naturaleza', NATURE, 'hypothesis'), S('stance', 'Sentido', STANCE, 'supports'), T('source', 'Fuente'), U('url', 'Enlace'), D('date', 'Fecha')] },
    competitors: { label: L('Competidores'), fields: [T('name', 'Fabricante'), T('country', 'País'), P('capability', 'Capacidad comparable'), P('customers', 'Clientes documentados'), P('position', 'Posición de la planta frente a él'), T('source', 'Fuente'), U('url', 'Enlace'), D('date', 'Fecha')] },
    buyers: { label: L('Compradores posibles'), fields: [T('name', 'Empresa'), opt(T('country', 'País')), T('role', 'Quién decide fabricar o comprar'), P('reason', 'Motivo para contactar'), S('status', 'Estado', tr([['possible', 'Posible, sin contacto'], ['contacted', 'Contactado'], ['interested', 'Interés confirmado'], ['requested', 'Ha pedido oferta'], ['ordered', 'Ha hecho un pedido'], ['rejected', 'Descartado']]), 'possible'), T('source', 'Fuente'), U('url', 'Enlace'), D('date', 'Fecha')] },
    unknowns: { label: L('Incógnitas'), fields: [P('question', 'Qué falta saber'), P('impact', 'Qué decisión cambia'), T('owner', 'Responsable'), D('due', 'Fecha límite'), S('status', 'Estado', tr([['open', 'Abierta'], ['resolved', 'Resuelta']]), 'open'), P('answer', 'Respuesta')] }
  };
  var TEST = [T('title', 'Prueba'), P('hypothesis', 'Qué se quiere comprobar'), P('acceptance', 'Criterio para seguir'), P('stop', 'Criterio para parar'), T('max_cost', 'Coste máximo aceptado'), T('owner', 'Responsable'), D('due', 'Fecha límite')];
  var RATINGS = tr([['competition', 'Diferenciación frente a competidores'], ['transfer', 'Transferencia a otros mercados']]);
  var DECISION = tr([['active', 'En estudio'], ['postponed', 'Aplazada'], ['discarded', 'Descartada']]);
  var CRITERIA = tr([['technical', 'Encaje técnico', 20], ['demand', 'Demanda contrastada', 25], ['economics', 'Recuperación de la inversión', 20], ['investment', 'Inversión asumible', 15], ['competition', 'Diferenciación', 10], ['transfer', 'Otros mercados', 10]]);
  var ACTION_STATUS = tr([['todo', 'Pendiente'], ['in_progress', 'En curso'], ['blocked', 'Bloqueada'], ['done', 'Hecha']]);
  var ACTION = [T('title', 'Acción'), P('details', 'Detalle'), T('owner', 'Responsable'), D('due', 'Fecha límite'), S('status', 'Estado', ACTION_STATUS, 'todo'), T('opportunity', 'Ficha')];
  var OVERRIDE = [T('owner', 'Responsable'), D('due', 'Fecha límite'), S('status', 'Estado', ACTION_STATUS, 'todo'), P('note', 'Nota')];
  var TRACK = [D('date', 'Fecha'), S('kind', 'Tipo', tr([['prep', 'Preparación'], ['review', 'Lectura del informe'], ['resume', 'Trabajo retomado con un dato nuevo']]), 'prep'), T('person', 'Quién'), { id: 'minutes', label: L('Minutos'), kind: 'number' }, P('note', 'Qué ha cambiado')];

  // ---------- helpers ----------
  var isNum = function (v) { return typeof v === 'number' && isFinite(v); };
  var clone = function (v) { return JSON.parse(JSON.stringify(v)); };
  var isObj = function (v) { return !!v && typeof v === 'object' && !Array.isArray(v); };
  function uid(prefix) {
    var a = new Uint8Array(9);
    (typeof crypto !== 'undefined' ? crypto : { getRandomValues: function (b) { for (var i = 0; i < b.length; i++) b[i] = Math.random() * 256; } }).getRandomValues(a);
    return prefix + '_' + Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }
  var validDate = function (s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s; };
  var addDays = function (s, n) { return new Date(Date.parse(s + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); };
  var daysBetween = function (a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); };
  function localToday(d) { d = d || new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function httpsUrl(v) { try { var u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password; } catch (e) { return false; } }
  function optionLabel(options, v) { for (var i = 0; i < options.length; i++) if (options[i][0] === v) return options[i][1]; return v || ''; }
  function checkValue(check, v) {
    var int = Math.floor(v) === v;
    switch (check) {
      case 'nonneg': return v >= 0 && v <= 1e12;
      case 'pos': return v > 0 && v <= 1e12;
      case 'nonnegint': return v >= 0 && int && v <= 1e9;
      case 'posint': return v > 0 && int && v <= 1e9;
      case 'percent': return v >= 0 && v <= 100;
      case 'pospercent': return v > 0 && v <= 100;
      case 'posyears': return v > 0 && int && v <= 50;
    }
    return true;
  }
  // Number entry in the language of the page. Spanish: a comma is the decimal mark and dots in groups of three are
  // thousands ("1.250" is 1250), except after a leading zero ("0.125"). English: a dot is the decimal mark and commas
  // only group thousands, so "12,5" is refused rather than guessed. Returns { value } or { error }. A blank is null.
  function parseNumber(text) {
    var s = String(text === null || text === undefined ? '' : text).trim().replace(/[\s  ]/g, '');
    if (s === '') return { value: null };
    if (lang === 'en') {
      if (!/^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(s)) return { error: true };
      s = s.replace(/,/g, '');
    } else if (s.indexOf(',') >= 0) {
      if (!/^-?(\d+|\d{1,3}(\.\d{3})+),\d+$/.test(s)) return { error: true };
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    else if (!/^-?\d+(\.\d+)?$/.test(s)) return { error: true };
    var n = Number(s);
    return isFinite(n) ? { value: n } : { error: true };
  }

  // ---------- empty records ----------
  function emptyRecord(fields) { var o = {}; fields.forEach(function (f) { o[f.id] = f.kind === 'number' ? null : f.kind === 'select' ? f.def : ''; }); return o; }
  function newRow(list, extra) { var r = emptyRecord(LISTS[list].fields); r.id = uid(list.slice(0, 3)); for (var k in extra || {}) r[k] = extra[k]; return r; }
  function newOpportunity(title) {
    var o = emptyRecord(OPP);
    o.id = uid('opp'); o.title = title || L('Nueva pieza'); o.econ = {};
    ECON.forEach(function (f) { o.econ[f.id] = { value: null, basis: 'unknown', source: '', date: '' }; });
    o.volumes = [];
    Object.keys(LISTS).forEach(function (l) { o[l] = []; });
    o.ratings = {}; RATINGS.forEach(function (r) { o.ratings[r[0]] = { score: null, rationale: '' }; });
    o.test = emptyRecord(TEST);
    o.decision = { status: 'active', reason: '', date: '' };
    return o;
  }
  function newProject(name, now) {
    var iso = now || new Date().toISOString(), w = {};
    CRITERIA.forEach(function (c) { w[c[0]] = c[2]; });
    var plant = emptyRecord(PLANT); plant.name = name || L('Planta nueva');
    return { schema_version: SCHEMA, id: uid('prj'), synthetic: false, created_at: iso, updated_at: iso, revision: 1, currency: 'EUR', plan_start: iso.slice(0, 10), investment_ceiling: null, plant: plant, weights: w, opportunities: [], actions: [], action_overrides: {}, tracking: [], snapshots: [] };
  }

  // ---------- validation ----------
  function checkFields(fields, o, at, errors, extraKeys) {
    if (!isObj(o)) { errors.push(at + ': ' + L('falta el registro')); return; }
    var known = {}; fields.forEach(function (f) { known[f.id] = 1; }); (extraKeys || []).forEach(function (k) { known[k] = 1; });
    Object.keys(o).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(known, k)) errors.push(at + '.' + k + ': ' + L('campo desconocido')); });
    fields.forEach(function (f) {
      var v = o[f.id], p = at + '.' + f.id;
      if (f.opt && v === undefined) return;
      if (f.kind === 'number') { if (v !== null && !(isNum(v) && v >= 0)) errors.push(p + ': ' + L('debe ser un número, cero o más, o null')); return; }
      if (typeof v !== 'string') { errors.push(p + ': ' + L('debe ser texto')); return; }
      if (v.length > (f.kind === 'paragraph' ? LIMITS.paragraph : f.kind === 'url' ? LIMITS.url : LIMITS.text)) errors.push(p + ': ' + L('texto demasiado largo'));
      if (v === '') return;
      if (f.kind === 'date' && !validDate(v)) errors.push(p + ': ' + L('fecha no válida (AAAA-MM-DD)'));
      if (f.kind === 'url' && !httpsUrl(v)) errors.push(p + ': ' + L('el enlace debe empezar por https://'));
      if (f.kind === 'select' && !f.options.some(function (x) { return x[0] === v; })) errors.push(p + ': ' + L('opción desconocida'));
    });
  }
  function checkId(o, at, seen, errors) {
    if (!isObj(o) || typeof o.id !== 'string' || !/^[A-Za-z0-9_-]{3,80}$/.test(o.id)) { errors.push(at + ': ' + L('identificador no válido')); return; }
    if (seen['$' + o.id]) errors.push(at + ': ' + L('identificador repetido')); seen['$' + o.id] = 1;
  }
  function checkList(v, at, max, errors) { if (!Array.isArray(v)) { errors.push(at + ': ' + L('debe ser una lista')); return []; } if (v.length > max) { errors.push(at + ': ' + L('demasiados elementos')); return []; } return v; }

  function validateCore(p, errors) {
    if (p.schema_version !== SCHEMA) { errors.push(L('schema_version debe ser {0}', SCHEMA)); return; }
    if (typeof p.id !== 'string' || !/^[A-Za-z0-9_-]{3,80}$/.test(p.id)) errors.push('id: ' + L('identificador no válido'));
    if (typeof p.synthetic !== 'boolean') errors.push('synthetic: ' + L('debe ser verdadero o falso'));
    ['created_at', 'updated_at'].forEach(function (k) { if (typeof p[k] !== 'string' || !/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(p[k]) || isNaN(Date.parse(p[k]))) errors.push(k + ': ' + L('fecha no válida')); });
    if (!isNum(p.revision) || p.revision < 1) errors.push('revision: ' + L('debe ser un número'));
    if (typeof p.currency !== 'string' || !/^[A-Z]{3}$/.test(p.currency)) errors.push('currency: ' + L('usa un código de tres letras, por ejemplo EUR'));
    if (!validDate(p.plan_start)) errors.push('plan_start: ' + L('fecha no válida'));
    if (p.investment_ceiling !== null && !(isNum(p.investment_ceiling) && p.investment_ceiling >= 0)) errors.push('investment_ceiling: ' + L('debe ser cero o más, o null'));
    checkFields(PLANT, p.plant, 'plant', errors);
    if (p.report !== undefined) checkFields(REPORT, p.report, 'report', errors);
    var wIds = CRITERIA.map(function (c) { return c[0]; });
    if (!isObj(p.weights) || Object.keys(p.weights).some(function (k) { return wIds.indexOf(k) < 0; }) || wIds.some(function (k) { return !(isNum(p.weights[k]) && p.weights[k] >= 0 && p.weights[k] <= 100); })) errors.push('weights: ' + L('cada peso debe estar entre 0 y 100'));
    var seen = {};
    checkList(p.opportunities, 'opportunities', LIMITS.opportunities, errors).forEach(function (o, i) {
      var at = 'opportunities[' + i + ']';
      checkId(o, at, seen, errors); if (!isObj(o)) return;
      checkFields(OPP, o, at, errors, ['id', 'econ', 'volumes', 'ratings', 'test', 'decision'].concat(Object.keys(LISTS)));
      if (!isObj(o.econ)) errors.push(at + '.econ: ' + L('falta el registro'));
      else {
        Object.keys(o.econ).forEach(function (k) { if (!ECON.some(function (f) { return f.id === k; })) errors.push(at + '.econ.' + k + ': ' + L('campo desconocido')); });
        ECON.forEach(function (f) {
          var x = o.econ[f.id], q = at + '.econ.' + f.id;
          checkFields([S('basis', '', BASIS), T('source', ''), D('date', '')], x, q, errors, ['value']);
          if (isObj(x) && x.value !== null && !(isNum(x.value) && checkValue(f.check, x.value))) errors.push(q + ': ' + L('{0} debe ser {1}', f.label, CHECK_TEXT[f.check]));
        });
      }
      checkList(o.volumes, at + '.volumes', 8, errors).forEach(function (v) { if (!(isNum(v) && checkValue('posint', v))) errors.push(at + '.volumes: ' + L('cada volumen debe ser un entero mayor que cero')); });
      Object.keys(LISTS).forEach(function (l) {
        checkList(o[l], at + '.' + l, LIMITS.list, errors).forEach(function (r, j) {
          var q = at + '.' + l + '[' + j + ']'; checkId(r, q, seen, errors); checkFields(LISTS[l].fields, r, q, errors, ['id']);
          if (l === 'evidence' && isObj(r) && r.level && LADDER[r.type] && !LADDER[r.type].some(function (x) { return x[0] === r.level; })) errors.push(q + '.level: ' + L('no corresponde al tipo de evidencia'));
        });
      });
      RATINGS.forEach(function (r) { var x = isObj(o.ratings) && o.ratings[r[0]]; if (!isObj(x) || typeof x.rationale !== 'string' || x.rationale.length > LIMITS.paragraph || !(x.score === null || [0, 1, 2, 3, 4].indexOf(x.score) >= 0)) errors.push(at + '.ratings.' + r[0] + ': ' + L('valoración no válida')); });
      checkFields(TEST, o.test, at + '.test', errors);
      checkFields([S('status', '', DECISION), P('reason', ''), D('date', '')], o.decision, at + '.decision', errors);
    });
    checkList(p.actions, 'actions', 200, errors).forEach(function (a, i) { checkId(a, 'actions[' + i + ']', seen, errors); checkFields(ACTION, a, 'actions[' + i + ']', errors, ['id']); });
    if (!isObj(p.action_overrides)) errors.push('action_overrides: ' + L('falta el registro'));
    else Object.keys(p.action_overrides).forEach(function (k) { checkFields(OVERRIDE, p.action_overrides[k], 'action_overrides.' + k, errors, ['title']); if (isObj(p.action_overrides[k]) && typeof p.action_overrides[k].title !== 'string') errors.push('action_overrides.' + k + '.title: ' + L('debe ser texto')); });
  }
  var CORE_KEYS = ['schema_version', 'id', 'synthetic', 'created_at', 'updated_at', 'revision', 'currency', 'plan_start', 'investment_ceiling', 'plant', 'weights', 'opportunities', 'actions', 'action_overrides', 'report'];

  function validateProject(p) {
    var errors = [];
    if (!isObj(p)) return [L('El archivo no contiene un proyecto.')];
    Object.keys(p).forEach(function (k) { if (CORE_KEYS.concat(['tracking', 'snapshots']).indexOf(k) < 0) errors.push(k + ': ' + L('campo desconocido')); });
    validateCore(p, errors);
    if (errors.length && p.schema_version !== SCHEMA) return errors;
    checkList(p.tracking, 'tracking', 500, errors).forEach(function (r, i) { checkId(r, 'tracking[' + i + ']', {}, errors); checkFields(TRACK, r, 'tracking[' + i + ']', errors, ['id']); });
    var ids = {};
    checkList(p.snapshots, 'snapshots', LIMITS.snapshots, errors).forEach(function (s, i) {
      var at = L('Versión {0}', i + 1); checkId(s, at, ids, errors);
      if (!isObj(s) || !isObj(s.content) || !isObj(s.content.project) || !isObj(s.content.evaluation)) { errors.push(at + ': ' + L('contenido incompleto')); return; }
      if (!verifySnapshot(s)) { errors.push(at + ': ' + L('la huella no coincide con el contenido')); return; }
      var inner = []; validateCore(s.content.project, inner); if (inner.length) errors.push(at + ': ' + inner[0]);
    });
    return errors;
  }

  // ---------- versions ----------
  function canonical(v) {
    if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
    if (isObj(v)) return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canonical(v[k]); }).join(',') + '}';
    return JSON.stringify(v);
  }
  // Synchronous SHA-256 (FIPS 180-4), so versions work the same from file:// in every browser.
  var K = (function () { var k = [], n = 2; while (k.length < 64) { var prime = true; for (var i = 2; i * i <= n; i++) if (n % i === 0) { prime = false; break; } if (prime) { var c = Math.cbrt(n); k.push(((c - Math.floor(c)) * 4294967296) | 0); } n++; } return k; })();
  function sha256(text) {
    var bytes = new TextEncoder().encode(text), l = bytes.length, size = ((l + 8 >> 6) + 1) * 64, m = new Uint8Array(size), dv = new DataView(m.buffer);
    m.set(bytes); m[l] = 128; dv.setUint32(size - 8, Math.floor(l / 536870912)); dv.setUint32(size - 4, (l << 3) >>> 0);
    var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], w = new Int32Array(64);
    var r = function (x, n) { return x >>> n | x << 32 - n; };
    for (var o = 0; o < size; o += 64) {
      for (var i = 0; i < 64; i++) w[i] = i < 16 ? dv.getInt32(o + i * 4) : (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ w[i - 2] >>> 10) + w[i - 7] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ w[i - 15] >>> 3) + w[i - 16] | 0;
      var a = h.slice();
      for (i = 0; i < 64; i++) {
        var t1 = a[7] + (r(a[4], 6) ^ r(a[4], 11) ^ r(a[4], 25)) + (a[4] & a[5] ^ ~a[4] & a[6]) + K[i] + w[i] | 0;
        var t2 = (r(a[0], 2) ^ r(a[0], 13) ^ r(a[0], 22)) + (a[0] & a[1] ^ a[0] & a[2] ^ a[1] & a[2]) | 0;
        a = [t1 + t2 | 0, a[0], a[1], a[2], a[3] + t1 | 0, a[4], a[5], a[6]];
      }
      for (i = 0; i < 8; i++) h[i] = h[i] + a[i] | 0;
    }
    return h.map(function (x) { return ('0000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
  }
  function coreOf(p) { var o = {}; CORE_KEYS.forEach(function (k) { o[k] = p[k]; }); return clone(o); }
  function deepFreeze(o) { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.keys(o).forEach(function (k) { deepFreeze(o[k]); }); } return o; }
  var signed = function (s) { return canonical({ id: s.id, number: s.number, label: s.label, note: s.note, issued_at: s.issued_at, content: s.content }); };
  function issueProblems(p) {
    var out = [];
    if (!p.plant.name.trim()) out.push(L('Falta el nombre de la planta.'));
    if (!p.opportunities.length) out.push(L('Añade al menos una ficha.'));
    p.opportunities.forEach(function (o) {
      if (!o.title.trim()) out.push(L('Hay una ficha sin nombre.'));
      if (o.decision.status === 'discarded' && !o.decision.reason.trim()) out.push(L('Falta el motivo del descarte de «{0}».', o.title));
    });
    return out;
  }
  function createSnapshot(p, evaluation, label, note, now) {
    var problems = issueProblems(p);
    if (problems.length) throw new Error(problems.join(' '));
    if (p.snapshots.length >= LIMITS.snapshots) throw new Error(L('El proyecto ha alcanzado el máximo de {0} versiones.', LIMITS.snapshots));
    var s = { id: uid('ver'), number: p.snapshots.reduce(function (m, x) { return Math.max(m, x.number); }, 0) + 1, label: String(label || '').slice(0, 300), note: String(note || '').slice(0, 4000), issued_at: now || new Date().toISOString(), content: { project: coreOf(p), evaluation: clone(evaluation) } };
    s.sha256 = sha256(signed(s));
    p.snapshots.push(deepFreeze(s));
    return s;
  }
  function verifySnapshot(s) { try { return s.sha256 === sha256(signed(s)); } catch (e) { return false; } }
  function freezeSnapshots(p) { p.snapshots.forEach(deepFreeze); return p; }

  // ---------- import and export ----------
  function exportJson(p, now) { return JSON.stringify({ format: SCHEMA, exported_at: now || new Date().toISOString(), note: L('Plan de trabajo de la planta. Los resultados son escenarios con los datos introducidos, no rendimientos medidos ni garantías de pedido.'), project: p }, null, 2); }
  function parseImport(text) {
    if (typeof text !== 'string' || text.length > LIMITS.bytes) return { errors: [L('El archivo supera el tamaño máximo de 8 MB.')] };
    var d; try { d = JSON.parse(text); } catch (e) { return { errors: [L('El archivo no es un JSON válido.')] }; }
    var p = isObj(d) && isObj(d.project) ? d.project : d;
    var errors; try { errors = validateProject(p); } catch (e) { errors = [L('La estructura del archivo no es válida.')]; }
    return errors.length ? { errors: errors } : { project: freezeSnapshots(p), errors: [] };
  }
  function copyProject(p, now) { var c = clone(p); c.id = uid('prj'); c.created_at = c.updated_at = now || new Date().toISOString(); c.revision = 1; c.plant.name = (c.plant.name + L(' (copia)')).slice(0, 300); return freezeSnapshots(c); }

  // Copied from the Deployment Planner (server/src/planner/model.js): formula-safe spreadsheet cells.
  function csvCell(v) {
    var s = v === undefined || v === null ? '' : Array.isArray(v) ? v.join('; ') : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function csv(rows) { return rows.map(function (r) { return r.map(csvCell).join(';'); }).join('\r\n') + '\r\n'; }

  // ---------- comparison with an issued version (pattern of compareWithRelease) ----------
  function compare(content, p, evaluation) {
    var out = [], old = content.project;
    var show = function (v) { return v === null || v === undefined || v === '' ? L('Sin dato') : typeof v === 'number' ? v.toLocaleString(LOCALE, { maximumFractionDigits: 4, useGrouping: 'always' }) : String(v); };
    var add = function (scope, field, a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ scope: scope, field: field, before: show(a), after: show(b) }); };
    var fields = function (scope, spec, a, b) { spec.forEach(function (f) { var x = a[f.id], y = b[f.id]; if (f.opt) { x = x || ''; y = y || ''; } add(scope, f.label, f.options ? optionLabel(f.options, x) : x, f.options ? optionLabel(f.options, y) : y); }); };
    fields(L('Planta'), PLANT, old.plant, p.plant); fields(L('Informe'), REPORT, old.report || {}, p.report || {});
    add(L('Planta'), L('Techo de inversión'), old.investment_ceiling, p.investment_ceiling); add(L('Planta'), L('Moneda'), old.currency, p.currency); add(L('Plan'), L('Inicio'), old.plan_start, p.plan_start);
    CRITERIA.forEach(function (c) { add(L('Pesos'), c[1], old.weights[c[0]], p.weights[c[0]]); });
    var was = {}; old.opportunities.forEach(function (o) { was[o.id] = o; });
    p.opportunities.forEach(function (o) {
      var a = was[o.id]; if (!a) { out.push({ scope: o.title, field: L('Ficha'), before: L('No existía'), after: L('Añadida') }); return; }
      delete was[o.id];
      fields(o.title, OPP, a, o);
      ECON.forEach(function (f) { add(o.title, f.label, a.econ[f.id].value, o.econ[f.id].value); add(o.title, f.label + L(', base'), optionLabel(BASIS, a.econ[f.id].basis), optionLabel(BASIS, o.econ[f.id].basis)); add(o.title, f.label + L(', fuente'), a.econ[f.id].source, o.econ[f.id].source); add(o.title, f.label + L(', fecha'), a.econ[f.id].date, o.econ[f.id].date); });
      add(o.title, L('Volúmenes comparados'), a.volumes.join(', '), o.volumes.join(', '));
      Object.keys(LISTS).forEach(function (l) {
        var m = {}; a[l].forEach(function (r) { m[r.id] = r; });
        o[l].forEach(function (r) { if (!m[r.id]) out.push({ scope: o.title, field: LISTS[l].label, before: L('No existía'), after: r.statement || r.name || r.question || L('Registro añadido') }); else { fields(o.title, LISTS[l].fields, m[r.id], r); delete m[r.id]; } });
        Object.keys(m).forEach(function (k) { out.push({ scope: o.title, field: LISTS[l].label, before: m[k].statement || m[k].name || m[k].question || L('Registro'), after: L('Retirado') }); });
      });
      RATINGS.forEach(function (r) { add(o.title, r[1], a.ratings[r[0]].score, o.ratings[r[0]].score); add(o.title, r[1] + L(', motivo'), a.ratings[r[0]].rationale, o.ratings[r[0]].rationale); });
      fields(o.title, TEST, a.test, o.test);
      add(o.title, L('Decisión del equipo'), optionLabel(DECISION, a.decision.status), optionLabel(DECISION, o.decision.status)); add(o.title, L('Motivo de la decisión'), a.decision.reason, o.decision.reason);
    });
    Object.keys(was).forEach(function (k) { out.push({ scope: was[k].title, field: L('Ficha'), before: L('Existía'), after: L('Retirada') }); });
    var results = [];
    var prev = {}; content.evaluation.opportunities.forEach(function (r) { prev[r.id] = r; });
    evaluation.opportunities.forEach(function (r) { var a = prev[r.id]; if (a) results.push({ title: r.title, before: a, after: r }); });
    var key = {}; content.evaluation.actions.forEach(function (a) { key[a.key] = a; });
    var plan = { added: [], removed: [], changed: [] };
    evaluation.actions.forEach(function (a) { var b = key[a.key]; if (!b) plan.added.push(a.title); else { if (b.title !== a.title || b.reason !== a.reason || b.due !== a.due || b.owner !== a.owner || b.status !== a.status) plan.changed.push(a.title); delete key[a.key]; } });
    Object.keys(key).forEach(function (k) { plan.removed.push(key[k].title); });
    return { changes: out, results: results, plan: plan };
  }

  return { lang: lang, LOCALE: LOCALE, CORE_KEYS: CORE_KEYS, SCHEMA: SCHEMA, LIMITS: LIMITS, BASIS: BASIS, NATURE: NATURE, STANCE: STANCE, LADDER: LADDER, PLANT: PLANT, OPP: OPP, REPORT: REPORT, ECON: ECON, ECON_GROUPS: ECON_GROUPS, CHECK_TEXT: CHECK_TEXT, LISTS: LISTS, TEST: TEST, RATINGS: RATINGS, DECISION: DECISION, CRITERIA: CRITERIA, ACTION: ACTION, ACTION_STATUS: ACTION_STATUS, OVERRIDE: OVERRIDE, TRACK: TRACK,
    isNum: isNum, clone: clone, uid: uid, validDate: validDate, addDays: addDays, daysBetween: daysBetween, localToday: localToday, httpsUrl: httpsUrl, optionLabel: optionLabel, checkValue: checkValue, parseNumber: parseNumber, emptyRecord: emptyRecord, newRow: newRow, newOpportunity: newOpportunity, newProject: newProject, validateProject: validateProject, canonical: canonical, sha256: sha256, issueProblems: issueProblems, createSnapshot: createSnapshot, verifySnapshot: verifySnapshot, freezeSnapshots: freezeSnapshots, exportJson: exportJson, parseImport: parseImport, copyProject: copyProject, csvCell: csvCell, csv: csv, compare: compare };
  }
  return { en: build('en'), es: build('es') };
});
