/* Buyers and orders (21 Dec 2026): filters over the relationships and cases already on the page, kept in the address
   (?buyer, ?supplier, ?status, ?commitment, ?change) so a view can be shared. Opens the evidence behind an #anchor. */
(function () {
  'use strict';
  var form = document.getElementById('cx-filters');
  if (!form) return;
  var all = function (q) { return Array.prototype.slice.call(document.querySelectorAll(q)); };
  var rels = all('.cx-rel'), cases = all('.cx-case');
  var TEXT = ['buyer', 'supplier'], KEYS = ['buyer', 'supplier', 'status', 'commitment', 'change', 'stage', 'price', 'evidence'];
  var count = document.getElementById('cx-count');
  var value = function (k) { return form.elements[k].value.trim(); };
  var filter = function (items, keys) {
    var n = 0;
    items.forEach(function (el) {
      var ok = keys.every(function (k) {
        var v = value(k), d = el.getAttribute('data-' + k);
        return !v || (TEXT.indexOf(k) >= 0 ? d.indexOf(v.toLowerCase()) >= 0 : d.split(' ').indexOf(v) >= 0);
      });
      el.hidden = !ok;
      if (ok) n += 1;
    });
    return n;
  };
  var apply = function () {
    var c = filter(cases, KEYS), r = 0;
    if (value('stage') || value('price') || value('evidence')) {
      var matched = new Set(cases.filter(function (el) { return !el.hidden; }).map(function (el) { return el.dataset.relationship; }));
      rels.forEach(function (el) { el.hidden = !matched.has(el.id); if (!el.hidden) r++; });
    } else r = filter(rels, KEYS.slice(0, 5));
    count.textContent = r + ' of ' + rels.length + ' relationships and ' + c + ' of ' + cases.length + ' cases.';
    document.getElementById('cx-rels-empty').hidden = r > 0;
    document.getElementById('cx-cases-empty').hidden = c > 0;
  };
  var load = function () {
    var p = new URLSearchParams(location.search);
    KEYS.forEach(function (k) {
      var el = form.elements[k], v = p.get(k) || '';
      if (el.tagName === 'SELECT' && !Array.prototype.some.call(el.options, function (o) { return o.value === v; })) v = '';
      el.value = v;
    });
    apply();
  };
  var save = function () {
    var p = new URLSearchParams(location.search);
    KEYS.forEach(function (k) { if (value(k)) p.set(k, value(k)); else p.delete(k); });
    var q = p.toString();
    try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); } catch (e) { /* sandboxed */ }
  };
  var reveal = function () {
    var el = /^#(?:cr|cev|case)[_-]/.test(location.hash) && document.getElementById(location.hash.slice(1));
    if (!el) return;
    var item = el.closest('.cx-rel, .cx-case');
    // A direct link always shows its target, even when the filters in the address would hide it.
    if (item && item.hidden) { form.reset(); save(); apply(); }
    for (var x = el; x; x = x.parentElement) if (x.tagName === 'DETAILS') x.open = true;
    el.scrollIntoView();
  };
  form.hidden = false;
  form.addEventListener('input', function () { save(); apply(); });
  form.addEventListener('change', function () { save(); apply(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.addEventListener('reset', function () { setTimeout(function () { save(); apply(); }, 0); });
  window.addEventListener('popstate', load);
  window.addEventListener('hashchange', reveal);
  load();
  reveal();
}());
