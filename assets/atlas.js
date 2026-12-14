/* Robotics Evaluation Atlas (/benchmarks/, 23 Nov 2026). Progressive enhancement over the static page:
   selection and detail (keyboard, touch and pointer alike), filters, Physics-IQ variant and input mode, the
   comparison picker and shareable URL state (?bm, ?res, ?model, ?grp, ?v, ?m, ?int, ?set, ?cap, ?only, and the
   former table anchors #res-…). Since 1 Dec 2026 the page embeds no dataset: views that need observations load the
   cached public snapshot data/benchmarks/atlas.json once, on demand, and build their markup with assets/atlas-core.js,
   the same functions as the static pages. Every observation stays readable without JavaScript on /benchmarks/results/. */
(function () {
  'use strict';
  var root = document.getElementById('atlas');
  var core = window.WHAtlas;
  if (!root || !core) return;
  var $ = function (s, el) { return (el || root).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || root).querySelectorAll(s)); };
  var esc = core.esc, fmtDate = core.fmtDate, fmtValue = core.fmtValue;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var narrow = function () { return !matchMedia('(min-width:1120px)').matches; };
  var link = function (u, label) { return u ? '<a href="' + esc(u) + '" rel="noopener noreferrer">' + esc(label || u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]) + '</a>' : '<span class="na">No link</span>'; };

  // ---------- the snapshot, loaded once and only when a view needs it ----------
  var atlas = null, loading = null, byId = {}, bench = {}, at = {};
  var status = $('#atlas-status');
  function say(t) { if (status) status.textContent = t; }
  function data() {
    if (atlas) return Promise.resolve(atlas);
    if (!loading) {
      say('Loading benchmark results…');
      root.setAttribute('aria-busy', 'true');
      loading = fetch(root.getAttribute('data-atlas') || '/data/benchmarks/atlas.json', { credentials: 'same-origin' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (a) {
          atlas = a;
          a.results.forEach(function (r) { byId[r.id] = r; });
          a.benchmarks.forEach(function (b) { bench[b.id] = b; });
          at = core.locate(a);
          root.removeAttribute('aria-busy'); say('');
          // A failed earlier attempt left the error note: a successful retry clears it.
          var err = $('#atlas-error'); if (err) err.hidden = true;
          return a;
        }, function (e) {
          loading = null; root.removeAttribute('aria-busy'); say('');
          var err = $('#atlas-error'); if (err) err.hidden = false;
          throw e;
        });
    }
    return loading;
  }
  // Runs fn once the snapshot is loaded; a failed load leaves the static page as it is and shows the error note.
  function later(fn) { return function () { var args = arguments; return data().then(function () { return fn.apply(null, args); }, function () {}); }; }

  // ---------- URL state ----------
  var params = new URLSearchParams(location.search);
  function save() {
    var q = params.toString();
    try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); } catch (e) { /* file:// or sandbox */ }
  }
  function setParam(k, v) { if (v === null || v === undefined || v === '' || v === false) params.delete(k); else params.set(k, v === true ? '1' : v); save(); }
  function reveal(el) { if (!el) return; el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' }); }

  // The industrial map is already in the HTML. Match robot and environment on the same piece of evidence.
  var gapForm = $('#industrial-gaps .gap-filters');
  if (gapForm) {
    var gapFields = Array.from(gapForm.querySelectorAll('select'));
    var gapRows = $$('[data-gap-row]');
    var gapCount = $('#industrial-gaps .gap-count');
    var gapEmpty = $('#industrial-gaps .gap-empty');

    function showGaps() {
      var task = gapForm.elements.gap_task.value;
      var robot = gapForm.elements.gap_robot.value;
      var env = gapForm.elements.gap_env.value;
      var count = 0;
      gapRows.forEach(function (row) {
        var matches = 0;
        row.querySelectorAll('[data-gap-evidence]').forEach(function (item) {
          item.hidden = Boolean((robot && item.dataset.robot !== robot) || (env && item.dataset.env !== env));
          if (!item.hidden) matches += 1;
        });
        row.hidden = !matches || Boolean(task && row.dataset.task !== task);
        if (!row.hidden) count += 1;
      });
      gapCount.textContent = count + (count === 1 ? ' gap shown' : ' gaps shown');
      gapEmpty.hidden = count > 0;
    }

    gapFields.forEach(function (field) {
      field.value = params.get(field.name) || '';
      if (field.selectedIndex < 0) field.value = '';
      field.addEventListener('change', function () { showGaps(); setParam(field.name, field.value); });
    });
    gapForm.addEventListener('reset', function (event) {
      event.preventDefault();
      gapFields.forEach(function (field) { field.value = ''; params.delete(field.name); });
      showGaps();
      save();
    });
    showGaps();
    gapForm.hidden = false;
    gapCount.hidden = false;
  }

  // ---------- results: detail of one observation or of one model ----------
  var resDetail = $('#res-detail');
  function kvs(pairs) { return '<dl class="d-kv">' + pairs.filter(function (p) { return p[1] !== null && p[1] !== undefined && p[1] !== ''; }).map(function (p) { return '<dt>' + esc(p[0]) + '</dt><dd>' + p[1] + '</dd>'; }).join('') + '</dl>'; }
  function resultHtml(r) {
    var b = bench[r.benchmark_id];
    return kvs([
      ['Value', '<span class="ov">' + esc(fmtValue(r)) + '</span> · ' + esc(r.direction === 'lower' ? 'lower is better' : 'higher is better')],
      ['Model', esc(r.model) + (r.model_configuration ? ' · ' + esc(r.model_configuration) : '')],
      ['Benchmark', esc(b ? b.name : r.benchmark_id) + ' · ' + esc(r.benchmark_version || 'version not recorded')],
      ['Track', esc(r.track || 'Not recorded')],
      ['Task scope', esc(r.task_scope || 'Not recorded')],
      ['Metric', esc(r.metric) + (r.unit ? ' (' + esc(r.unit) + ')' : '')],
      ['Sample size', r.n_evals === null ? 'Not reported for this observation' : esc(r.n_evals)],
      ['Uncertainty', esc(r.uncertainty || 'Not recorded') + ' <span class="na">(as published; no interval is drawn)</span>'],
      ['Training data', esc(r.training_data || 'Not recorded')],
      ['Conditions', esc(r.conditions || 'Not recorded')],
      ['Comparability group', esc(r.comparability_group) + ' <span class="na">(editorial aid, not proof of equal compute or data)</span>'],
      ['Date', esc(fmtDate(r.result_date)) + (r.date_meaning ? ' · ' + esc(r.date_meaning) : '')],
      ['Source', link(r.source_url) + (r.source_locator ? ' · ' + esc(r.source_locator) : '')],
      ['Checked', esc(fmtDate(r.checked_at)) + ' <span class="na">(transcription and source check, not a replication)</span>'],
      ['Evidence', esc(r.evidence_status || 'Not recorded')],
      ['Limitations', esc(r.limitations || 'Not recorded')],
      ['Result ID', '<a class="perma" href="?res=' + esc(r.id) + '#results">' + esc(r.id) + '</a>' + (at[r.id] ? ' · <a href="' + esc(at[r.id] + '#' + r.id) + '">on its results page</a>' : '')],
    ]);
  }
  function openDetail(html) {
    resDetail.innerHTML = '<button type="button" class="d-close">Close</button>' + html;
    resDetail.hidden = false;
    $('.d-close', resDetail).addEventListener('click', closeResult);
  }
  function mark(sel) {
    $$('.dot[aria-pressed]').forEach(function (d) { d.removeAttribute('aria-pressed'); });
    $$('.pr.sel, .obs tr.sel').forEach(function (x) { x.classList.remove('sel'); });
    sel.forEach(function (id) {
      $$('.dot[data-res="' + id + '"]').forEach(function (d) { d.setAttribute('aria-pressed', 'true'); var row = d.closest('.pr'); if (row) row.classList.add('sel'); });
      var tr = document.getElementById(id); if (tr && tr.tagName === 'TR') tr.classList.add('sel');
    });
  }
  var selectResult = later(function (id, fromUrl) {
    var r = byId[id]; if (!r) return;
    var b = bench[r.benchmark_id];
    var same = atlas.results.filter(function (x) { return x.model === r.model && x.benchmark_id === r.benchmark_id && x.id !== r.id; });
    openDetail('<p class="d-k">Source-reported observation</p><h3 class="d-t">' + esc(r.model) + ' · ' + esc(r.track || '') + '</h3>' + resultHtml(r) +
      (same.length ? '<p class="d-note">Other observations of ' + esc(r.model) + ' on ' + esc(b ? b.name : '') + '. They are separate observations, not to be added together.</p><ul class="obs-list">' + same.map(function (x) { return '<li><span class="ov">' + esc(fmtValue(x)) + '</span> ' + esc(x.track || '') + ' · <a href="?res=' + esc(x.id) + '#results" data-res-link="' + esc(x.id) + '">conditions and source</a></li>'; }).join('') + '</ul>' : ''));
    mark([id]);
    params.delete('model'); setParam('res', id);
    if (!fromUrl) reveal(resDetail);
  });
  var selectModel = later(function (name, fromUrl) {
    var rows = atlas.results.filter(function (x) { return x.model === name; });
    if (!rows.length) return;
    var html = '<p class="d-k">Model · every displayed observation</p><h3 class="d-t">' + esc(name) + '</h3><p class="d-note">Each value belongs to its own benchmark, version, track and conditions. They are listed, not combined: there is no cross-benchmark score.</p><ul class="obs-list">' +
      rows.map(function (r) { var b = bench[r.benchmark_id]; return '<li><span class="ov">' + esc(fmtValue(r)) + '</span> ' + esc(b ? b.name : r.benchmark_id) + ' · ' + esc(r.benchmark_version || 'version not recorded') + ' · ' + esc(r.track || '') + ' · ' + esc(r.metric) + (r.model_configuration ? '<br><span class="na">' + esc(r.model_configuration) + '</span>' : '') + '<br><a href="?res=' + esc(r.id) + '#results" data-res-link="' + esc(r.id) + '">Conditions and source</a></li>'; }).join('') + '</ul>';
    openDetail(html);
    mark(rows.map(function (r) { return r.id; }));
    params.delete('res'); setParam('model', name);
    if (!fromUrl) reveal(resDetail);
  });
  function closeResult() {
    resDetail.hidden = true; resDetail.innerHTML = ''; mark([]);
    params.delete('res'); setParam('model', null);
  }
  root.addEventListener('click', function (e) {
    var d = e.target.closest('.dot[data-res], button.v[data-res]');
    if (d) { e.preventDefault(); selectResult(d.getAttribute('data-res')); return; }
    var m = e.target.closest('button.pr-name[data-model]');
    if (m) { e.preventDefault(); selectModel(m.getAttribute('data-model')); return; }
    var l = e.target.closest('[data-res-link], a.res-link');
    if (l) { e.preventDefault(); var id = l.getAttribute('data-res-link') || l.getAttribute('data-res'); selectResult(id); return; }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!resDetail.hidden) { closeResult(); return; }
    if (params.get('bm')) closeBench();
  });

  // ---------- PAW interpolation, Physics-IQ variant and input mode ----------
  var pawChart = $('.paw-chart'), pawInt = $('#paw-int');
  function setInt(on) { if (!pawChart) return; pawChart.setAttribute('data-show-int', on ? 'true' : 'false'); if (pawInt) pawInt.checked = on; setParam('int', on ? '1' : null); }
  if (pawInt) pawInt.addEventListener('change', function () { setInt(pawInt.checked); });
  function setPiq(v, m) {
    v = v === 'verified' ? 'verified' : 'original'; m = m === 'i2v' || m === 'v2v' ? m : 'all';
    $$('#panel-piq .facet').forEach(function (f) { f.hidden = f.getAttribute('data-variant') !== v || (m !== 'all' && f.getAttribute('data-mode') !== m); });
    var rv = $('#panel-piq input[name="piq-v"][value="' + v + '"]'); if (rv) rv.checked = true;
    var rm = $('#panel-piq input[name="piq-m"][value="' + m + '"]'); if (rm) rm.checked = true;
    setParam('v', v === 'original' ? null : v); setParam('m', m === 'all' ? null : m);
  }
  $$('#panel-piq input[type="radio"]').forEach(function (i) {
    i.addEventListener('change', function () { setPiq(($('#panel-piq input[name="piq-v"]:checked') || {}).value, ($('#panel-piq input[name="piq-m"]:checked') || {}).value); });
  });

  // ---------- landscape: selection and filters (static cards; no data needed) ----------
  var aside = $('#bm-detail'), hint = aside ? aside.innerHTML : '';
  var card = function (id) { var c = id && document.getElementById(id); return c && c.classList.contains('res-card') ? c : null; };
  function selectBench(id, fromUrl) {
    var c = card(id); if (!c || !aside) return;
    aside.innerHTML = '<button type="button" class="d-close">Close</button>' + $('.res-body', c).innerHTML;
    $('.d-close', aside).addEventListener('click', closeBench);
    $$('#matrix tr.sel, .tile[aria-current]').forEach(function (x) { x.classList.remove('sel'); x.removeAttribute('aria-current'); });
    var row = document.getElementById('row-' + id); if (row) row.classList.add('sel');
    $$('.tile[data-bm="' + id + '"]').forEach(function (t) { t.setAttribute('aria-current', 'true'); });
    setParam('bm', id);
    if (!fromUrl) { if (narrow()) reveal(aside); else if (row) reveal(row); }
  }
  function closeBench() {
    if (!aside) return;
    aside.innerHTML = hint;
    $$('#matrix tr.sel, .tile[aria-current]').forEach(function (x) { x.classList.remove('sel'); x.removeAttribute('aria-current'); });
    setParam('bm', null);
  }
  root.addEventListener('click', function (e) {
    var a = e.target.closest('a.bm-sel, a.tile');
    if (a) { e.preventDefault(); var id = a.getAttribute('data-bm'); if (a.classList.contains('tile')) { selectBench(id, true); var target = card(id); if (target) { target.open = true; history.replaceState(null, '', location.pathname + location.search + '#' + id); reveal(target); } } else selectBench(id); return; }
    var g = e.target.closest('[data-goto-res]');
    if (g) { e.preventDefault(); var bid = g.getAttribute('data-goto-res'); setParam('bm', bid); setObs(bid); var p = $('#observations'); if (p) p.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); }
  });
  var filt = { set: params.get('set'), cap: params.get('cap'), only: params.get('only') === '1' };
  var onlyRes = $('#only-res'), clearF = $('.clear-f');
  function applyFilters() {
    var shown = 0;
    $$('#matrix tbody tr').forEach(function (tr) {
      var ok = (!filt.set || tr.getAttribute('data-set') === filt.set) &&
        (!filt.cap || (' ' + tr.getAttribute('data-caps') + ' ').indexOf(' ' + filt.cap + ' ') >= 0) &&
        (!filt.only || tr.getAttribute('data-res') === '1');
      tr.hidden = !ok; if (ok) shown += 1;
    });
    $$('.set-f').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-set') === filt.set)); });
    $$('.cap-f').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-cap') === filt.cap)); });
    if (onlyRes) onlyRes.checked = filt.only;
    var empty = $('#matrix-empty'); if (empty) empty.hidden = shown > 0;
    if (clearF) clearF.hidden = !(filt.set || filt.cap || filt.only);
    setParam('set', filt.set); setParam('cap', filt.cap); setParam('only', filt.only ? '1' : null);
  }
  $$('.set-f').forEach(function (b) { b.addEventListener('click', function () { var k = b.getAttribute('data-set'); filt.set = filt.set === k ? null : k; applyFilters(); }); });
  $$('.cap-f').forEach(function (b) { b.addEventListener('click', function () { var k = b.getAttribute('data-cap'); filt.cap = filt.cap === k ? null : k; applyFilters(); }); });
  if (onlyRes) onlyRes.addEventListener('change', function () { filt.only = onlyRes.checked; applyFilters(); });
  if (clearF) clearF.addEventListener('click', function () { filt = { set: null, cap: null, only: false }; applyFilters(); });

  // ---------- compare: one group, built on demand with the static page's function ----------
  var cmpSel = $('#cmp-group'), cmpOut = $('#cmp-out');
  var hasGroup = function (g) { return !!cmpSel && Array.prototype.some.call(cmpSel.options, function (o) { return o.value === g; }); };
  var cmpWanted = null;
  function setGroup(g, user) {
    if (!hasGroup(g) || !cmpOut) return Promise.resolve();
    cmpWanted = g; cmpSel.value = g;
    cmpOut.setAttribute('aria-busy', 'true');
    return data().then(function () {
      if (cmpWanted !== g) return;
      cmpOut.innerHTML = core.compareGroup(atlas, g);
      cmpOut.removeAttribute('aria-busy');
      setParam('grp', g === (cmpSel.options[0] && cmpSel.options[0].value) && !user ? null : g);
    }, function () { cmpOut.removeAttribute('aria-busy'); });
  }
  if (cmpSel) cmpSel.addEventListener('change', function () { setGroup(cmpSel.value, true); });

  // ---------- observations table: the selection, or every observation of one benchmark ----------
  var obsSel = $('#obs-bm'), obsBody = $('#obs tbody'), obsNote = $('#obs-note');
  var sampleHtml = obsBody ? obsBody.innerHTML : '', sampleNote = obsNote ? obsNote.innerHTML : '';
  var obsWanted = '';
  function setObs(id) {
    obsWanted = id || '';
    if (obsSel) obsSel.value = obsWanted;
    if (!obsBody) return Promise.resolve();
    // Back to the selection: shown at once, and never left marked busy by a load still in flight.
    if (!obsWanted) { obsBody.innerHTML = sampleHtml; obsBody.removeAttribute('aria-busy'); if (obsNote) obsNote.innerHTML = sampleNote; return Promise.resolve(); }
    obsBody.setAttribute('aria-busy', 'true');
    return data().then(function () {
      // A later choice owns the table now; it clears the busy state itself.
      if (obsWanted !== id) return;
      if (!bench[id]) { obsBody.removeAttribute('aria-busy'); return; }
      var b = bench[id];
      var rows = atlas.results.filter(function (r) { return r.benchmark_id === id; });
      obsBody.innerHTML = rows.map(function (r) { return core.obsRow(r, b.name, at[r.id] + '#' + r.id); }).join('');
      obsBody.removeAttribute('aria-busy');
      if (obsNote) obsNote.innerHTML = 'Showing all ' + rows.length + ' observations of ' + esc(b.name) + ', in the order of the source. Also on its <a href="' + esc(core.pagePath(core.slugOf(id), 1)) + '">results pages</a>.';
      say(rows.length + ' observations of ' + b.name + ' shown.');
    }, function () { obsBody.removeAttribute('aria-busy'); });
  }
  if (obsSel) obsSel.addEventListener('change', function () { setObs(obsSel.value); setParam('bm', obsSel.value || null); });

  // ---------- restore state from the URL ----------
  setInt(params.get('int') === '1');
  setPiq(params.get('v'), params.get('m'));
  applyFilters();
  if (params.get('grp')) setGroup(params.get('grp'), true);
  if (card(params.get('bm'))) { selectBench(params.get('bm'), true); setObs(params.get('bm')); }
  // The table rows of /benchmarks/ were addressable as #<result id> until 1 Dec 2026: those links open the observation.
  var hashRes = /^#res-[a-z0-9-]+$/.test(location.hash) && !document.getElementById(location.hash.slice(1)) ? location.hash.slice(1) : null;
  var resId = params.get('res') || hashRes;
  if (resId) {
    data().then(function () {
      var r = byId[resId]; if (!r) return;
      // Show the facet that holds the chosen Physics-IQ value.
      if (r.benchmark_id === 'bm-physics-iq') setPiq(r.benchmark_version === 'Verified' ? 'verified' : 'original', params.get('m'));
      return selectResult(r.id, !hashRes);
    }, function () {});
  } else if (params.get('model')) selectModel(params.get('model'), true);
  root.classList.add('js');
})();
