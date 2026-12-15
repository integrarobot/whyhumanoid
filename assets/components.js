/* Free Components explorer: filters and comparison over the complete public static catalogue.
   No account or API request is needed. Values retain their conditions and source limits. */
(function () {
  'use strict';
  var root = document.getElementById('cx');
  var W = window.WHComponents;
  if (!root || !W) return;
  var fail = function (e) { var el = document.getElementById('cx-error'); if (el) el.hidden = false; if (window.console && e) console.error(e); };
  var $ = function (s, el) { return (el || root).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || root).querySelectorAll(s)); };
  var esc = W.esc;
  // Full passports are public static HTML; product pages need no account or API request.
  if (root.classList.contains('cx-prod')) return;

  // ---------- the catalogue page ----------
  try {
    var data = JSON.parse(document.getElementById('cx-data').textContent);
    var products = data.products;
    var full = true;
    var params = new URLSearchParams(location.search);
    var save = function () { var q = params.toString(); try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); } catch (e) { /* sandboxed */ } };
    var setParam = function (k, v) { if (!v) params.delete(k); else params.set(k, v); save(); };
    var F = ['compute', 'fam', 'grp', 'class', 'principle', 'q2', 'if', 'ros', 'licence', 'pt', 'mech'].concat(W.ACTUATOR_FILTERS.map(function (f) { return f.key; }));
    // grp: one of the page's functional blocks (7 Dec 2026), the families it groups as rendered by the generator.
    var groups = data.groups || {};
    // Mechanical facets travel with the public data: merged again into the complete rows a subscriber loads.
    var withFacets = function (rows) { return rows.map(function (r) { var c = (data.classification || {})[r.component_id]; return c ? Object.assign({}, r, { product_type: c.product_type, transmission_mechanism: c.transmission_mechanism, output_motion: c.output_motion }) : r; }); };
    var state = { q: params.get('q') || '' };
    F.forEach(function (k) { state[k] = params.get(k) || ''; });

    var makersFor = function (r) {
      var m = data.makers[r.component_id];
      if (!m) return null; // subscriber-only rows: the record's own wording
      var card = $('.pc[data-id="' + r.component_id + '"] .pc-m');
      return card ? card.innerHTML : null;
    };
    var haystack = function (r) { return [r.name, r.manufacturer, r.principle, r.measured, r.family, r['function'], W.familyLabel(W.familyOf(r)), r.interface, r.software, r.component_id].join(' ').toLowerCase(); };

    function render() {
      var cards = products.map(function (r) { return W.cardHtml(r, makersFor(r)); }).join('');
      $('#pcs').innerHTML = cards;
      apply();
      markCompare();
    }

    function apply() {
      var shown = 0;
      var q = state.q.toLowerCase().trim();
      $$('.pc').forEach(function (el) {
        var r = products.filter(function (x) { return x.component_id === el.getAttribute('data-id'); })[0];
        var ok = (!q || haystack(r).indexOf(q) >= 0)
          && (!state.compute || el.getAttribute('data-compute') === state.compute)
          && (!state.fam || el.getAttribute('data-fam') === state.fam)
          && (!state.grp || (groups[state.grp] || []).indexOf(el.getAttribute('data-fam')) >= 0)
          && (!state['class'] || el.getAttribute('data-class') === state['class'])
          && (!state.principle || el.getAttribute('data-principle') === state.principle)
          && (!state.q2 || el.getAttribute('data-q').split(' ').indexOf(state.q2) >= 0)
          && (!state['if'] || el.getAttribute('data-if').split(' ').indexOf(state['if']) >= 0)
          && (!state.ros || el.getAttribute('data-ros') === state.ros)
          && (!state.licence || el.getAttribute('data-licence') === state.licence)
          && (!state.pt || el.getAttribute('data-pt') === state.pt)
          && (!state.mech || el.getAttribute('data-mech') === state.mech)
          && W.ACTUATOR_FILTERS.every(function (f) { return !state[f.key] || (el.getAttribute('data-' + f.key) || '').split(' ').indexOf(state[f.key]) >= 0; });
        el.hidden = !ok;
        if (ok) shown += 1;
      });
      F.forEach(function (k) { var s = $('#f-' + k); if (s) { s.value = state[k]; s.classList.toggle('on', Boolean(state[k])); } });
      var act = $('#cx-act'); if (act && W.ACTUATOR_FILTERS.some(function (f) { return state[f.key]; })) act.open = true;
      var qi = $('#f-q'); if (qi && qi.value !== state.q) qi.value = state.q; if (qi) qi.classList.toggle('on', Boolean(state.q));
      var any = state.q || F.some(function (k) { return state[k]; });
      var locked = data.total - products.length;
      $('#f-stat').textContent = (any ? shown + ' of ' + products.length : products.length) + (full ? ' products (complete category)' : ' public products') + (any ? ' match' : '') + (!full && locked > 0 ? '; ' + locked + ' public product details not yet available' : '') + '.';
      $('#pcs-empty').hidden = shown > 0;
    }

    // A filter choice is a step in the history: Back returns to the previous filters; typing only replaces the address.
    var push = function () { var q = params.toString(); try { history.pushState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); } catch (e) { /* sandboxed */ } };
    $$('.cx-filters select').forEach(function (s) {
      s.addEventListener('change', function () { var k = s.getAttribute('data-f'); state[k] = s.value; if (s.value) params.set(k, s.value); else params.delete(k); push(); apply(); });
    });
    window.addEventListener('popstate', function () {
      params = new URLSearchParams(location.search);
      state.q = params.get('q') || '';
      F.forEach(function (k) { state[k] = params.get(k) || ''; });
      apply();
    });
    var qInput = $('#f-q');
    qInput.addEventListener('input', function () { state.q = qInput.value; setParam('q', qInput.value.trim()); apply(); });
    $('#f-clear').addEventListener('click', function () { state.q = ''; params.delete('q'); F.forEach(function (k) { state[k] = ''; params.delete(k); }); push(); apply(); var first = $('#f-q'); if (first) first.focus(); });

    // ---------- comparison ----------
    var selects = $$('.cmp-s');
    var byId = function (id) { return products.filter(function (x) { return x.component_id === id; })[0]; };
    function fillSelects(ids) {
      var opts = '<option value="">None</option>' + products.slice().sort(function (a, z) { return a.name.localeCompare(z.name); }).map(function (r) { return '<option value="' + esc(r.component_id) + '">' + esc(r.name) + '</option>'; }).join('');
      selects.forEach(function (s, i) { s.innerHTML = opts; s.value = ids[i] || ''; });
    }
    function currentIds() { return selects.map(function (s) { return s.value; }).filter(Boolean); }
    function renderCompare(ids) {
      $('#cmp-out').innerHTML = W.compareHtml(ids.map(byId).filter(Boolean));
      markCompare();
    }
    function markCompare() {
      var ids = currentIds();
      $$('.pc').forEach(function (el) { var on = ids.indexOf(el.getAttribute('data-id')) >= 0; el.classList.toggle('sel', on); var b = $('.pc-cmp', el); if (b) b.setAttribute('aria-pressed', String(on)); });
    }
    function setCompare(ids, announce) {
      ids = ids.filter(function (id, i) { return byId(id) && ids.indexOf(id) === i; }).slice(0, 3);
      selects.forEach(function (s, i) { s.value = ids[i] || ''; });
      renderCompare(ids);
      setParam('cmp', ids.join(','));
      if (announce) $('#f-stat').textContent = ids.length + ' of 3 selected for comparison.';
    }
    selects.forEach(function (s) { s.addEventListener('change', function () { setCompare(currentIds(), false); }); });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('.pc-cmp');
      if (!b) return;
      var id = b.getAttribute('data-id');
      var ids = currentIds();
      if (ids.indexOf(id) >= 0) ids = ids.filter(function (x) { return x !== id; });
      else { ids.push(id); if (ids.length > 3) ids.shift(); }
      setCompare(ids, true);
    });

    // ---------- start, then the subscriber upgrade ----------
    $('#cx-filters').hidden = false;
    var cmp = (params.get('cmp') || '').split(',').filter(Boolean);
    apply();
    if (cmp.length) setCompare(cmp, false); else markCompare();

  } catch (e) { fail(e); }
}());

// Explorer (27 Nov 2026): the five area buttons choose one panel; the drawing's areas do the same on click or touch.
// Without this script every panel stays visible, so nothing depends on it.
(function () {
  var root = document.getElementById('explore');
  // The anatomy section (1 Dec 2026, assets/anatomy.js) drives the same buttons, panels and drawing zones.
  if (!root || document.getElementById('anatomy')) return;
  var buttons = Array.prototype.slice.call(root.querySelectorAll('.hx-b'));
  var panels = Array.prototype.slice.call(root.querySelectorAll('.hx-p'));
  var zones = Array.prototype.slice.call(root.querySelectorAll('.hx-z'));
  if (!buttons.length || !panels.length) return;
  function choose(area) {
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-area') === area)); });
    panels.forEach(function (p) { p.hidden = p.getAttribute('data-area') !== area; });
    zones.forEach(function (z) { z.classList.toggle('on', z.getAttribute('data-area') === area); });
  }
  buttons.forEach(function (b) { b.addEventListener('click', function () { choose(b.getAttribute('data-area')); }); });
  zones.forEach(function (z) { z.addEventListener('click', function () { var a = z.getAttribute('data-area'); choose(a); var b = root.querySelector('.hx-b[data-area="' + a + '"]'); if (b) b.focus({ preventScroll: true }); }); });
  choose(buttons[0].getAttribute('data-area'));
}());
