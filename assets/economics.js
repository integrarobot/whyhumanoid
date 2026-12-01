// Robot economics calculator on /deployments/#economics (tools/economics-view.mjs). The calculation is in
// assets/economics-core.js; this file reads the form, shows validation and results, and imports or exports JSON.
// Inputs stay in memory: nothing is sent, stored, or put in the address bar. Imported text is rendered as text only.
(function () {
  'use strict';
  var E = window.WHEconomics;
  var form = document.getElementById('econ-form');
  if (!E || !form) return;
  var results = document.getElementById('econ-results');
  var out = document.getElementById('econ-out');
  var errorsBox = document.getElementById('econ-errors');
  var nojs = document.querySelector('[data-econ-nojs]');
  if (nojs) nojs.hidden = true;
  form.hidden = false;

  var ALL = {};
  E.TASK_FIELDS.concat(E.BASELINE_FIELDS, E.SCENARIO_FIELDS).forEach(function (s) { ALL[s.path] = s; });
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  var currency = function () { var v = (form.querySelector('[data-econ-currency]').value || '').trim().toUpperCase(); return v; };
  var scopeOf = function (scope) { return scope === 'task' || scope === 'base' ? null : scope; };

  // ---------- form <-> file ----------
  // The last loaded file (example or import) is kept as the base, so properties the form has no control for survive an
  // edit and a download unchanged; each control overwrites only its own property.
  var baseFile = null;
  var clone = function (x) { return JSON.parse(JSON.stringify(x)); };
  function readField(row, cur, prev) {
    var spec = ALL[row.getAttribute('data-path')];
    var f = prev && typeof prev === 'object' ? clone(prev) : {};
    var raw = row.querySelector('[data-econ-value]').value.trim();
    var value = raw === '' ? null : Number(raw);
    f.value = raw === '' ? null : (isFinite(value) ? value : NaN);
    f.unit = E.unitOf(spec, cur);
    f.basis = row.querySelector('[data-econ-basis]').value;
    $$('[data-econ-meta]', row).forEach(function (i) { var k = i.getAttribute('data-econ-meta'); if (i.value !== '' || f[k] !== undefined) f[k] = i.value; });
    var lo = row.querySelector('[data-econ-range="0"]').value.trim(), hi = row.querySelector('[data-econ-range="1"]').value.trim();
    if (lo === '' && hi === '') { var g = {}; Object.keys(f).forEach(function (k) { if (k !== 'range') g[k] = f[k]; }); f = g; }
    else f.range = [lo === '' ? NaN : Number(lo), hi === '' ? NaN : Number(hi)];
    return f;
  }
  function ensureScenarios(file) {
    var c = file.currency && /^[A-Z]{3}$/.test(file.currency) ? file.currency : 'EUR';
    var empty = E.emptyFile(c);
    file.task = file.task || {}; file.baseline = file.baseline || {}; file.scenarios = file.scenarios || [];
    empty.scenarios.forEach(function (sc) { if (!file.scenarios.some(function (x) { return x.id === sc.id; })) file.scenarios.push(sc); });
    file.scenarios.forEach(function (sc) { ['capacity', 'support', 'purchase', 'raas', 'operation', 'economics'].forEach(function (g) { sc[g] = sc[g] || {}; }); });
    return file;
  }
  function readForm() {
    var cur = currency();
    var file = ensureScenarios(baseFile ? clone(baseFile) : E.emptyFile(/^[A-Z]{3}$/.test(cur) ? cur : 'EUR'));
    file.schema_version = E.SCHEMA_VERSION;
    file.currency = cur;
    ['name', 'unit', 'acceptance'].forEach(function (k) { file.task[k] = form.querySelector('[data-econ-task="' + k + '"]').value; });
    $$('.econ-field[data-scope]').forEach(function (row) {
      var scope = row.getAttribute('data-scope'), path = row.getAttribute('data-path').split('.');
      var target = scope === 'task' || scope === 'base' ? file : file.scenarios.filter(function (x) { return x.id === scope; })[0];
      target[path[0]][path[1]] = readField(row, cur, target[path[0]][path[1]]);
    });
    file.scenarios.forEach(function (sc) {
      var box = form.querySelector('[data-econ-scenario="' + sc.id + '"]');
      if (!box) return;
      sc.label = box.querySelector('[data-econ-label]').value;
      sc.kind = (box.querySelector('[data-econ-kind-input]:checked') || {}).value || 'purchase';
      sc.capacity_mode = (box.querySelector('[data-econ-mode-input]:checked') || {}).value || 'observed';
      sc.support.notes = box.querySelector('[data-econ-notes]').value;
    });
    return file;
  }
  function writeForm(file, keep) {
    baseFile = keep ? clone(file) : null;
    form.querySelector('[data-econ-currency]').value = file.currency || '';
    ['name', 'unit', 'acceptance'].forEach(function (k) { form.querySelector('[data-econ-task="' + k + '"]').value = (file.task && file.task[k]) || ''; });
    $$('.econ-field[data-scope]').forEach(function (row) {
      var scope = row.getAttribute('data-scope'), path = row.getAttribute('data-path').split('.');
      var src = scope === 'task' || scope === 'base' ? file : (file.scenarios || []).filter(function (x) { return x.id === scope; })[0];
      var f = src && src[path[0]] ? src[path[0]][path[1]] : null;
      row.querySelector('[data-econ-value]').value = f && typeof f.value === 'number' ? String(f.value) : '';
      row.querySelector('[data-econ-basis]').value = (f && f.basis) || 'user_assumption';
      $$('[data-econ-meta]', row).forEach(function (i) { var v = f && f[i.getAttribute('data-econ-meta')]; i.value = typeof v === 'string' ? v : ''; });
      var r = f && Array.isArray(f.range) ? f.range : null;
      row.querySelector('[data-econ-range="0"]').value = r && typeof r[0] === 'number' ? String(r[0]) : '';
      row.querySelector('[data-econ-range="1"]').value = r && typeof r[1] === 'number' ? String(r[1]) : '';
    });
    $$('[data-econ-scenario]').forEach(function (box) {
      var sc = (file.scenarios || []).filter(function (x) { return x.id === box.getAttribute('data-econ-scenario'); })[0] || {};
      box.querySelector('[data-econ-label]').value = sc.label || ('Scenario ' + box.getAttribute('data-econ-scenario'));
      $$('[data-econ-kind-input]', box).forEach(function (r) { r.checked = r.value === (sc.kind || 'purchase'); });
      $$('[data-econ-mode-input]', box).forEach(function (r) { r.checked = r.value === (sc.capacity_mode || 'observed'); });
      box.querySelector('[data-econ-notes]').value = (sc.support && sc.support.notes) || '';
    });
    sync();
  }

  // Show only the groups and fields the chosen payment kind and capacity mode use.
  function sync() {
    var cur = /^[A-Z]{3}$/.test(currency()) ? currency() : 'currency';
    $$('[data-econ-cur]').forEach(function (s) { s.textContent = cur; });
    $$('[data-econ-scenario]').forEach(function (box) {
      var kind = (box.querySelector('[data-econ-kind-input]:checked') || {}).value;
      var mode = (box.querySelector('[data-econ-mode-input]:checked') || {}).value;
      $$('[data-econ-kind]', box).forEach(function (g) { g.hidden = g.getAttribute('data-econ-kind') !== kind; });
      $$('[data-econ-mode]', box).forEach(function (f) { f.hidden = f.getAttribute('data-econ-mode') !== mode; });
      box.querySelector('[data-econ-title]').textContent = box.querySelector('[data-econ-label]').value || 'Scenario';
    });
  }

  // ---------- formatting ----------
  function money(v, cur) {
    try { return new Intl.NumberFormat('en', { style: 'currency', currency: cur, maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 }).format(v); }
    catch (e) { return cur + ' ' + num(v); }
  }
  function num(v, d) { return Number(v).toLocaleString('en', { maximumFractionDigits: d === undefined ? 1 : d }); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function labelOf(path, scLabel) {
    var p = path.replace(/^scenario\./, '');
    var spec = ALL[p];
    return (spec ? spec.label : p) + (path.indexOf('scenario.') === 0 ? ' (' + scLabel + ')' : '');
  }
  var STATUS_TEXT = { not_estimable: 'Not estimable', undefined: 'Undefined', no_initial_capital: 'No initial capital to recover', not_recovered_within_horizon: 'Not recovered within the horizon' };
  var SHORT = { no_initial_capital: 'No initial capital', not_recovered_within_horizon: 'Not within horizon' };

  // ---------- validation display ----------
  function clearErrors() {
    errorsBox.hidden = true; errorsBox.textContent = '';
    $$('[data-econ-error]').forEach(function (p) { p.hidden = true; p.textContent = ''; });
    $$('[data-econ-value]').forEach(function (i) { i.removeAttribute('aria-invalid'); });
    form.querySelector('[data-econ-currency]').removeAttribute('aria-invalid');
  }
  function showErrors(list, file) {
    errorsBox.hidden = false;
    errorsBox.appendChild(el('p', null, 'Check ' + list.length + ' input' + (list.length === 1 ? '' : 's') + ':'));
    var ul = el('ul');
    list.forEach(function (msg) {
      var m = msg.match(/^(?:scenarios\[(\d+)\]\.)?([a-z_]+\.[a-z_]+)/);
      var row = null;
      if (m) {
        var scope = m[1] !== undefined ? file.scenarios[Number(m[1])].id : (m[2].indexOf('task.') === 0 ? 'task' : 'base');
        row = form.querySelector('.econ-field[data-scope="' + scope + '"][data-path="' + m[2] + '"]');
      }
      var li = el('li');
      if (row) {
        var input = row.querySelector('[data-econ-value]');
        input.setAttribute('aria-invalid', 'true');
        var p = row.querySelector('[data-econ-error]'); p.hidden = false; p.textContent = msg.replace(/^[^:]+:\s*/, '');
        var a = el('a', null, msg.replace(/^[^:]+:\s*/, '') + (scopeOf(row.getAttribute('data-scope')) ? ' (' + file.scenarios.filter(function (s) { return s.id === row.getAttribute('data-scope'); })[0].label + ')' : ''));
        a.href = '#' + input.id;
        a.addEventListener('click', function (e) { e.preventDefault(); var d = input.closest('details'); if (d) d.open = true; input.focus(); });
        li.appendChild(a);
      } else {
        if (/currency/.test(msg)) form.querySelector('[data-econ-currency]').setAttribute('aria-invalid', 'true');
        li.textContent = msg;
      }
      ul.appendChild(li);
    });
    errorsBox.appendChild(ul);
  }

  // ---------- results ----------
  function render(file, all) {
    out.textContent = '';
    results.hidden = false;
    var cur = file.currency, N = file.task.horizon_years.value;
    var roiTitle = 'Scenario ROI over ' + (N || 'N') + ' years (net benefit / total incremental cash cost)';
    var grid = el('div', 'econ-cards');
    all.forEach(function (r) {
      var card = el('article', 'econ-card');
      card.appendChild(el('h4', null, r.label || r.id));
      card.appendChild(el('p', 'econ-sub', (r.kind === 'raas' ? 'Robots as a service' : 'Purchase') + ' · ' + (r.capacity_mode === 'factored' ? 'factored capacity' : 'observed capacity') + ' · scenario based on your inputs'));
      var dl = el('dl', 'econ-dl');
      var o = r.outputs;
      var cap = o.supported_capacity;
      var feas = cap.status === 'ok' ? { supported: 'support confirmed', support_limited: 'limited by support', not_checked: 'support not checked' }[cap.feasibility] : '';
      var rows = [
        ['Accepted units delivered by the robot per year', o.supported_capacity, function (v) { return num(v) + ' (' + feas + ')'; }],
        ['Demand delivered by today’s process', o.demand_served_by_baseline, function (v) { return num(v) + ' units'; }],
        ['Support and rework hours per year', o.support_and_rework_hours, function (v, x) { return num(v) + ' h' + (x.internal === null ? '' : ' (' + num(x.internal) + ' h existing staff, ' + num(x.new_staff) + ' h new staff)'); }],
        ['Gross released hours per year', o.gross_released_hours, function (v) { return num(v) + ' h'; }],
        ['Net released internal hours per year', o.net_released_internal_hours, function (v) { return num(v) + ' h' + (v < 0 ? ' (more labour needed)' : ''); }],
        ['Annual net cash, steady state', o.annual_net_cash, function (v, x) { return money(v, cur) + ' (benefit ' + money(x.benefit, cur) + ', spending ' + money(x.spending, cur) + ')'; }],
        ['Net cash over ' + (N || 'the') + ' years', o.net_cash_over_horizon, function (v, x) { return money(v, cur) + ' (initial cost ' + money(x.initial, cur) + (x.deposit ? ', refundable deposit ' + money(x.deposit, cur) + (x.deposit_outstanding ? ' still outstanding' : ' returned') : '') + ')'; }],
        [roiTitle, o.scenario_roi, function (v) { return num(v * 100, 1) + '%'; }],
        ['Recovery of initial cash', o.recovery, function (v) { return 'month ' + num(v, 2) + ' (approximate)'; }],
        ['Cost per accepted task today', o.baseline_cost_per_accepted_task, function (v) { return money(v, cur); }],
        ['Cost per accepted task, whole demand in this scenario', o.total_cost_per_accepted_task, function (v) { return money(v, cur); }],
        ['Cost per task the robot delivers', o.robot_cost_per_accepted_task, function (v) { return money(v, cur); }],
      ];
      rows.forEach(function (row) {
        var res = row[1];
        dl.appendChild(el('dt', null, row[0]));
        var dd = el('dd');
        if (res.status === 'ok' || res.status === 'recovered') dd.textContent = row[2](res.value, res);
        else {
          dd.appendChild(el('span', 'econ-status', STATUS_TEXT[res.status] || res.status));
          if (res.status === 'not_recovered_within_horizon' && res.no_recovery_under_assumptions) dd.appendChild(document.createTextNode(': cash flow is never positive under these assumptions.'));
          if (res.reason) dd.appendChild(document.createTextNode(': ' + res.reason));
          if (res.missing && res.missing.length) dd.appendChild(document.createTextNode(': missing ' + res.missing.map(function (m) { return labelOf(m, r.label); }).join(', ')));
        }
        dl.appendChild(dd);
      });
      card.appendChild(dl);
      card.appendChild(el('p', 'econ-formula', 'ROI = (sum of benefits − initial cash − sum of incremental spending) / (initial cash + sum of incremental spending). A calculator convention, not an annualized or manufacturer ROI.'));
      if (r.allocation_basis) card.appendChild(el('p', 'econ-fine', 'Allocated cost: ' + r.allocation_basis + ' Support hours are valued at the loaded labour cost.'));
      var notes = r.notes.slice();
      if (r.excluded_inputs.length) notes.push('Excluded because blank: ' + r.excluded_inputs.map(function (m) { return labelOf(m, r.label); }).join(', ') + '.');
      if (r.ignored_inputs.length) notes.push('Ignored for this payment kind or capacity mode: ' + r.ignored_inputs.map(function (m) { return labelOf(m, r.label); }).join(', ') + '.');
      if (notes.length) { var ul = el('ul', 'econ-notes'); notes.forEach(function (n) { ul.appendChild(el('li', null, n)); }); card.appendChild(ul); }
      if (r.sensitivity.length > 1) {
        var t = el('table', 'econ-table'); t.appendChild(el('caption', null, 'Sensitivity to cash realization only (technical output unchanged)'));
        var thead = el('thead'); var tr = el('tr');
        ['Case', 'Realization', 'Annual net cash', 'Net over horizon', 'Scenario ROI', 'Recovery'].forEach(function (h) { var th = el('th', null, h); th.scope = 'col'; tr.appendChild(th); });
        thead.appendChild(tr); t.appendChild(thead);
        var tb = el('tbody');
        r.sensitivity.forEach(function (s) {
          var row = el('tr'); var th = el('th', null, s.case); th.scope = 'row'; row.appendChild(th);
          [num(s.realization, 2), money(s.annual_net_cash, cur), money(s.net_cash_over_horizon, cur), s.roi === null ? 'Undefined' : num(s.roi * 100, 1) + '%', s.recovery.status === 'recovered' ? 'month ' + num(s.recovery.value, 2) : (SHORT[s.recovery.status] || s.recovery.status)].forEach(function (v) { row.appendChild(el('td', null, v)); });
          tb.appendChild(row);
        });
        t.appendChild(tb);
        var wrap = el('div', 'econ-scroll'); wrap.appendChild(t); card.appendChild(wrap);
      }
      grid.appendChild(card);
    });
    out.appendChild(grid);
    chart(all, cur, N);
  }

  // Cumulative cash by year for every scenario that has it: an SVG and the same values as a table.
  function chart(all, cur, N) {
    var series = all.filter(function (r) { return r.monthly_cash_flow; }).map(function (r) {
      var pts = [{ year: 0, value: -r.initial_cash_required }];
      for (var y = 1; y <= N; y++) pts.push({ year: y, value: r.monthly_cash_flow[y * 12 - 1].cumulative });
      return { label: r.label || r.id, pts: pts };
    });
    if (!series.length) return;
    var vals = series.reduce(function (a, s) { return a.concat(s.pts.map(function (p) { return p.value; })); }, [0]);
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals); if (hi === lo) hi = lo + 1;
    var W = 640, H = 240, L = 96, R = 16, T = 16, B = 32;
    var axis = function (v) { try { return new Intl.NumberFormat('en', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(v); } catch (e) { return cur + ' ' + num(v, 0); } };
    var x = function (yr) { return L + (W - L - R) * (N ? yr / N : 0); };
    var y = function (v) { return T + (H - T - B) * (hi - v) / (hi - lo); };
    var ns = 'http://www.w3.org/2000/svg';
    var fig = el('figure', 'econ-chart');
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Cumulative cash by year, ' + series.map(function (s) { return s.label + ' ends at ' + money(s.pts[s.pts.length - 1].value, cur); }).join('; ') + '. Values in the table below.');
    var line = function (x1, y1, x2, y2, cls) { var l = document.createElementNS(ns, 'line'); l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2); l.setAttribute('class', cls); svg.appendChild(l); };
    var text = function (tx, ty, t, anchor) { var n = document.createElementNS(ns, 'text'); n.setAttribute('x', tx); n.setAttribute('y', ty); n.setAttribute('text-anchor', anchor || 'start'); n.textContent = t; svg.appendChild(n); };
    line(L, y(0), W - R, y(0), 'econ-zero');
    [hi, lo, 0].filter(function (v, i, a) { return a.indexOf(v) === i && (v === 0 || Math.abs(y(v) - y(0)) > 14); }).forEach(function (v) { text(L - 6, y(v) + 4, axis(v), 'end'); });
    for (var yr = 0; yr <= N; yr++) text(x(yr), H - 10, 'Y' + yr, 'middle');
    series.forEach(function (s, i) {
      var pl = document.createElementNS(ns, 'polyline');
      pl.setAttribute('points', s.pts.map(function (p) { return x(p.year) + ',' + y(p.value); }).join(' '));
      pl.setAttribute('class', 'econ-line econ-line-' + i);
      svg.appendChild(pl);
    });
    fig.appendChild(svg);
    var cap = el('figcaption'); cap.textContent = 'Cumulative cash: ' + series.map(function (s, i) { return s.label + (i === 0 ? ' (yellow)' : ' (green)'); }).join(', ') + '. Year 0 is the initial cash required, including any refundable deposit.'; fig.appendChild(cap);
    var t = el('table', 'econ-table'); t.appendChild(el('caption', null, 'Cumulative cash by year (' + cur + ')'));
    var thead = el('thead'), tr = el('tr'); var th0 = el('th', null, 'Year'); th0.scope = 'col'; tr.appendChild(th0);
    series.forEach(function (s) { var th = el('th', null, s.label); th.scope = 'col'; tr.appendChild(th); }); thead.appendChild(tr); t.appendChild(thead);
    var tb = el('tbody');
    for (var k = 0; k <= N; k++) { var row = el('tr'); var th = el('th', null, String(k)); th.scope = 'row'; row.appendChild(th); series.forEach(function (s) { row.appendChild(el('td', null, money(s.pts[k].value, cur))); }); tb.appendChild(row); }
    t.appendChild(tb);
    var wrap = el('div', 'econ-scroll'); wrap.appendChild(t);
    out.appendChild(fig); out.appendChild(wrap);
  }

  // ---------- run ----------
  var timer = null;
  // The same errors are not rebuilt: following a link in the summary blurs the field, and rebuilding the summary in the
  // middle of that click would lose the focus move.
  var shownKey = '';
  function run() {
    sync();
    var file = readForm();
    var v = E.validateFile(file);
    var key = v.ok ? '' : v.errors.join('\n');
    if (key && key === shownKey && !errorsBox.hidden) return;
    clearErrors();
    shownKey = key;
    if (!v.ok) { showErrors(v.errors, file); results.hidden = true; return; }
    render(file, E.computeAll(file).results);
  }
  form.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 250); });
  form.addEventListener('change', function (e) { if (e.target.matches('[data-econ-action="import"]')) return; clearTimeout(timer); run(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); run(); });

  // Fictional example: not a robot forecast; every value is labelled illustrative.
  function example() {
    var f = E.emptyFile('EUR');
    var note = 'Fictional example, not a robot forecast';
    var set = function (obj, path, v) { var k = path.split('.'); obj[k[0]][k[1]].value = v; obj[k[0]][k[1]].basis = 'illustrative'; obj[k[0]][k[1]].source = note; };
    f.task.name = 'Fictional example: visual inspection cycle of one assembly'; f.task.unit = 'accepted inspection cycle'; f.task.acceptance = 'Inspection complete, result recorded, defects flagged correctly';
    set(f, 'task.demand', 6000); set(f, 'task.horizon_years', 5); set(f, 'baseline.hours_per_unit', 0.5); set(f, 'baseline.labour_rate', 24);
    var a = f.scenarios[0], b = f.scenarios[1];
    a.label = 'Purchase, fictional'; a.kind = 'purchase'; a.capacity_mode = 'observed';
    [['capacity.hours', 3000], ['capacity.accepted_per_hour', 2], ['support.hours_per_unit', 0], ['support.available_hours', 500], ['support.incremental_staffing', 0], ['purchase.equipment', 80000], ['purchase.setup', 15000], ['purchase.other_initial', 5000], ['purchase.useful_life_years', 5], ['operation.software', 6000], ['operation.maintenance', 8000], ['operation.energy', 2000], ['operation.other', 4000], ['economics.realization', 0.5], ['economics.realization_low', 0.25], ['economics.realization_high', 0.75]].forEach(function (x) { set(a, x[0], x[1]); });
    b.label = 'Robots as a service, fictional'; b.kind = 'raas'; b.capacity_mode = 'factored';
    [['capacity.hours', 3000], ['capacity.availability', 0.9], ['capacity.use', 0.8], ['capacity.attempts_per_hour', 3], ['capacity.accepted_fraction', 0.9], ['support.hours_per_unit', 0.05], ['support.internal_share', 1], ['support.available_hours', 400], ['support.incremental_staffing', 0], ['raas.setup_fee', 10000], ['raas.annual_fees', 30000], ['raas.minimum_term_years', 3], ['operation.software', 0], ['operation.maintenance', 0], ['operation.energy', 2000], ['operation.other', 2000], ['economics.realization', 0.5], ['economics.realization_low', 0.25], ['economics.realization_high', 0.75]].forEach(function (x) { set(b, x[0], x[1]); });
    return f;
  }

  form.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-econ-action]');
    if (!btn || btn.tagName !== 'BUTTON') return;
    var act = btn.getAttribute('data-econ-action');
    if (act === 'example') { writeForm(example(), true); run(); }
    if (act === 'clear') { writeForm(E.emptyFile('EUR'), false); clearErrors(); results.hidden = true; out.textContent = ''; }
    if (act === 'export') {
      var file = readForm(); var v = E.validateFile(file);
      if (!v.ok) { clearErrors(); showErrors(v.errors, file); return; }
      var blob = new Blob([JSON.stringify(E.exportFile(file, new Date().toISOString()), null, 2)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'robot-economics-scenario.json';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
    }
  });
  form.querySelector('[data-econ-action="import"]').addEventListener('change', function (e) {
    clearTimeout(timer);
    var input = e.target, file = input.files && input.files[0];
    if (!file) return;
    clearErrors();
    if (file.size > 200000) { showErrors(['The file is larger than 200 kB.'], { scenarios: [] }); input.value = ''; return; }
    var reader = new FileReader();
    reader.onload = function () {
      var parsed = E.parseFile(String(reader.result));
      input.value = '';
      if (!parsed.ok) { showErrors(parsed.errors.map(function (m) { return 'Import: ' + m; }), { scenarios: [] }); return; }
      var ids = parsed.file.scenarios.map(function (x) { return x.id; });
      if (ids.some(function (id) { return id !== 'A' && id !== 'B'; }) || ids.length !== new Set(ids).size) { showErrors(['Import: this page edits two scenarios with ids A and B; the file has ' + ids.map(String).join(', ') + '.'], { scenarios: [] }); return; }
      writeForm(parsed.file, true); run();
    };
    reader.readAsText(file);
  });
  sync();
})();
