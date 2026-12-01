/* Robotics Evaluation Atlas core (1 Dec 2026). Pure and dependency-free: the same file runs in Node (tools/atlas-view.mjs,
   tools/build-pages.mjs, tools/benchmark-profile-view.mjs and the tests) and in the browser (window.WHAtlas, for
   assets/atlas.js), so the static pages and the views built on demand from data/benchmarks/atlas.json never drift.
   - Results pages: every observation appears on exactly one static page, /benchmarks/results/<resource>/[<n>/], one
     resource at a time, grouped by comparability group in the order of the source table (never ranked across groups).
   - Comparison and observation rows: one markup for the static pages and for the views loaded on demand.
   Values stay on each source's native scale; a missing value reads "Not reported", never zero. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WHAtlas = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // At most this many observations per results page; a comparability group is never split unless it is larger.
  var PAGE_SIZE = 100;
  var RESULTS_PATH = '/benchmarks/results/';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function host(u) { var m = /^https?:\/\/([^/?#]+)/i.exec(String(u || '')); return m ? m[1].replace(/^www\./, '') : String(u || ''); }
  function ext(u, label) { return '<a href="' + esc(u) + '" rel="noopener noreferrer">' + esc(label == null ? host(u) : label) + '</a>'; }
  function fmtDate(d) {
    if (!d) return 'not recorded';
    var p = String(d).split('-').map(Number);
    if (p.length < 3 || !p[1]) return String(d);
    return p[2] + ' ' + MONTHS[p[1] - 1] + ' ' + p[0];
  }
  function fmtValue(r) { return r.value === null || r.value === undefined ? 'Not reported' : r.value + (r.unit === '%' ? '%' : r.unit ? ' ' + r.unit : ''); }
  function pct(v) { return Math.max(0, Math.min(100, v)) + '%'; }

  // ---------- results pages ----------
  function slugOf(benchmarkId) { return String(benchmarkId).replace(/^bm-/, ''); }
  function pagePath(slug, n) { return RESULTS_PATH + slug + '/' + (n > 1 ? n + '/' : ''); }
  // The observations of one resource, grouped by comparability group: groups in order of first appearance, and each
  // group's rows in the order of the source table.
  function groupedRows(atlas, benchmarkId) {
    var order = [], by = {};
    atlas.results.forEach(function (r) {
      if (r.benchmark_id !== benchmarkId) return;
      if (!by[r.comparability_group]) { by[r.comparability_group] = []; order.push(r.comparability_group); }
      by[r.comparability_group].push(r);
    });
    return order.map(function (g) { return { group: g, rows: by[g] }; });
  }
  // Whole groups are packed into pages of at most PAGE_SIZE observations; only a group larger than a page is split.
  function paginate(atlas) {
    return atlas.benchmarks.filter(function (b) { return atlas.results.some(function (r) { return r.benchmark_id === b.id; }); }).map(function (b) {
      var slug = slugOf(b.id), pages = [], cur = null;
      function open() { cur = { runs: [], count: 0 }; pages.push(cur); }
      groupedRows(atlas, b.id).forEach(function (g) {
        if (!cur || (cur.count && cur.count + g.rows.length > PAGE_SIZE)) open();
        for (var i = 0; i < g.rows.length;) {
          if (cur.count >= PAGE_SIZE) open();
          var take = g.rows.slice(i, i + (PAGE_SIZE - cur.count));
          cur.runs.push({ group: g.group, rows: take, from: i, size: g.rows.length });
          cur.count += take.length; i += take.length;
        }
      });
      var first = 0;
      pages.forEach(function (p, k) { p.n = k + 1; p.path = pagePath(slug, k + 1); p.first = first + 1; first += p.count; p.last = first; });
      return { benchmark_id: b.id, name: b.name, slug: slug, path: pagePath(slug, 1), total: first, pages: pages };
    });
  }
  // Result id -> the static page that holds it (the anchor is the result id).
  function locate(atlas) {
    var at = {};
    paginate(atlas).forEach(function (res) { res.pages.forEach(function (p) { p.runs.forEach(function (run) { run.rows.forEach(function (r) { at[r.id] = p.path; }); }); }); });
    return at;
  }
  function resultsPaths(atlas) {
    var out = [RESULTS_PATH];
    paginate(atlas).forEach(function (res) { res.pages.forEach(function (p) { out.push(p.path); }); });
    return out;
  }

  // ---------- comparison of one comparability group ----------
  function groupLabel(atlas, g) {
    var r = null, b = null, i;
    for (i = 0; i < atlas.results.length; i++) if (atlas.results[i].comparability_group === g) { r = atlas.results[i]; break; }
    if (!r) return g;
    for (i = 0; i < atlas.benchmarks.length; i++) if (atlas.benchmarks[i].id === r.benchmark_id) b = atlas.benchmarks[i];
    return (b ? b.name : r.benchmark_id) + ' · ' + (r.benchmark_version || 'version not recorded') + ' · ' + (r.track || 'track not recorded') + ' · ' + r.metric;
  }
  function axis() { return '<div class="axis" aria-hidden="true">' + [0, 25, 50, 75, 100].map(function (t) { return '<span style="left:' + t + '%">' + t + '</span>'; }).join('') + '</div>'; }
  // The 0 to 100 scale, in a head row whose columns line up with the value rows below it.
  function axisRow(cols) { return '<div class="pr pr-head" aria-hidden="true"><span class="pr-name"></span>' + axis() + cols.map(function (c) { return '<span class="v">' + esc(c) + '</span>'; }).join('') + '</div>'; }
  function compareGroup(atlas, g) {
    var rows = atlas.results.filter(function (r) { return r.comparability_group === g; });
    var r0 = rows[0];
    if (!r0) return '<p class="empty">No observations in this comparability group.</p>';
    // Best first within this one group, by the source's direction; a missing value goes last.
    var key = function (r) { return r.value === null ? -Infinity : r0.direction === 'lower' ? -r.value : r.value; };
    var sorted = rows.slice().sort(function (a, z) { return key(z) - key(a); });
    var others = atlas.results.filter(function (r) { return r.benchmark_id === r0.benchmark_id && r.comparability_group !== g; });
    var names = { benchmark_version: 'version', track: 'track', metric: 'metric', unit: 'unit' };
    var why = function (r) { return ['benchmark_version', 'track', 'metric', 'unit'].filter(function (f) { return r[f] !== r0[f]; }).map(function (f) { return names[f]; }); };
    var listed = function (xs) { return xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]; };
    var bname = r0.benchmark_id;
    atlas.benchmarks.forEach(function (b) { if (b.id === r0.benchmark_id) bname = b.name; });
    var reasons = [], count = {};
    others.forEach(function (r) { var k = listed(why(r)) || 'comparability group'; if (!(k in count)) { count[k] = 0; reasons.push(k); } count[k] += 1; });
    var elsewhere = atlas.results.filter(function (r) { return r.benchmark_id !== r0.benchmark_id; }).length;
    return '<p class="cmp-h">' + esc(groupLabel(atlas, g)) + ' · ' + esc(r0.direction === 'lower' ? 'lower is better' : 'higher is better') + ' · ' + rows.length + ' configuration' + (rows.length === 1 ? '' : 's') + '</p>\n' +
      (rows.length < 2 ? '<p class="empty">Only one configuration in this group: nothing to compare.</p>' : '') + '\n' +
      '<div class="chart cmp">' + (r0.unit === '%' ? axisRow(['']) : '') + '<ol class="prs">' + sorted.map(function (r) {
        return '<li class="pr" data-model="' + esc(r.model) + '"><span class="pr-name">' + esc(r.model) + '<small>' + esc(r.model_configuration || '') + '</small></span><div class="track">' +
          (r.value === null || r.unit !== '%' ? '' : '<button type="button" class="dot cmp" style="left:' + pct(r.value) + '" data-res="' + esc(r.id) + '" aria-label="' + esc(r.model) + ': ' + esc(fmtValue(r)) + '"></button>') +
          '</div><span class="v">' + esc(fmtValue(r)) + '</span></li>';
      }).join('') + '</ol></div>\n' +
      '<p class="excl"><b>Not in this comparison:</b> ' + (reasons.map(function (k) { var v = count[k]; return v + ' other ' + esc(bname) + ' observation' + (v === 1 ? '' : 's') + ' with a different ' + esc(k); }).join('; ') || 'no other observation of this benchmark') +
      '; ' + elsewhere + ' observation' + (elsewhere === 1 ? '' : 's') + ' of other benchmarks.</p>';
  }

  // ---------- one observation as a table row, with every public field ----------
  var OBS_HEAD = '<thead><tr><th scope="col">Model and configuration</th><th scope="col">Benchmark and version</th><th scope="col">Track and scope</th><th scope="col">Metric and unit</th><th scope="col">Value</th><th scope="col">n</th><th scope="col">Uncertainty as published</th><th scope="col">Conditions and training data</th><th scope="col">Source and date</th><th scope="col">Checked and evidence</th><th scope="col">Result ID and comparability group</th></tr></thead>';
  var na = function (v, text) { return v === null || v === undefined || v === '' ? '<span class="na">' + esc(text || 'Not recorded') + '</span>' : esc(v); };
  // href: where the result id links (its static page anchor); the group is linked to its comparison in the Atlas.
  function obsRow(r, benchName, href) {
    return '<tr id="' + esc(r.id) + '" data-res="' + esc(r.id) + '" data-bm="' + esc(r.benchmark_id) + '" data-grp="' + esc(r.comparability_group) + '">\n' +
      '<th scope="row">' + esc(r.model) + '<small>' + esc(r.model_configuration || '') + '</small></th>\n' +
      '<td>' + esc(benchName) + '<small>' + esc(r.benchmark_version || 'Version not recorded') + '</small></td>\n' +
      '<td>' + na(r.track) + '<small>Task scope: ' + na(r.task_scope) + '</small><small>Environment: ' + na(r.environment) + '</small><small>Embodiment: ' + na(r.embodiment) + '</small></td>\n' +
      '<td>' + esc(r.metric) + '<small class="unit">' + na(r.unit, 'Unit not recorded') + '</small></td>\n' +
      '<td class="num"><span class="ov">' + esc(fmtValue(r)) + '</span><small>' + esc(r.direction === 'lower' ? 'lower is better' : 'higher is better') + '</small></td>\n' +
      '<td class="num">' + (r.n_evals === null || r.n_evals === undefined ? '<span class="na">Not reported</span>' : esc(r.n_evals)) + '</td>\n' +
      '<td>' + na(r.uncertainty) + '</td>\n' +
      '<td class="cond">' + na(r.conditions) + '<small>Training data: ' + na(r.training_data) + '</small></td>\n' +
      '<td class="src">' + (r.source_url ? ext(r.source_url) : '<span class="na">No link</span>') + '<small>' + esc(r.source_locator || '') + '</small><small>Date: ' + esc(fmtDate(r.result_date)) + (r.date_meaning ? ' · ' + esc(r.date_meaning) : '') + '</small></td>\n' +
      '<td>' + esc(fmtDate(r.checked_at)) + '<small>' + na(r.evidence_status) + '</small><small>Limitations: ' + na(r.limitations) + '</small></td>\n' +
      '<td><a class="res-link" href="' + esc(href) + '" data-res="' + esc(r.id) + '">' + esc(r.id) + '</a><small class="grp">' + esc(r.comparability_group) + '</small></td>\n' +
      '</tr>';
  }

  return {
    PAGE_SIZE: PAGE_SIZE, RESULTS_PATH: RESULTS_PATH, OBS_HEAD: OBS_HEAD,
    esc: esc, host: host, ext: ext, fmtDate: fmtDate, fmtValue: fmtValue, pct: pct,
    slugOf: slugOf, pagePath: pagePath, groupedRows: groupedRows, paginate: paginate, locate: locate, resultsPaths: resultsPaths,
    groupLabel: groupLabel, axis: axis, axisRow: axisRow, compareGroup: compareGroup, obsRow: obsRow,
  };
});
