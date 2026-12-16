/* Deployments by robot type (16 Dec 2026): filters over the cases already on the page, kept in the address (?q, ?task,
   ?family, ?sector, ?country, ?status) so a view can be shared, linked from Other Robots and survives back and reload.
   The list is complete without JavaScript; this only hides what does not match and recounts the cases shown once. */
(function () {
  'use strict';
  var form = document.getElementById('rs-filters');
  var list = document.getElementById('rs-list');
  if (!form || !list) return;
  var items = Array.prototype.slice.call(list.querySelectorAll('.rs-item'));
  var count = document.getElementById('rs-count');
  var empty = document.getElementById('rs-empty');
  var KEYS = ['q', 'task', 'family', 'sector', 'country', 'status'];
  var LIST = { task: 'data-tasks', family: 'data-families', sector: 'data-sector', country: 'data-country' };
  var params = function () { return new URLSearchParams(location.search); };
  var save = function () {
    var p = params();
    KEYS.forEach(function (k) { var v = (form.elements[k].value || '').trim(); if (v) p.set(k, v); else p.delete(k); });
    var q = p.toString();
    try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); } catch (e) { /* sandboxed */ }
  };
  var apply = function () {
    var q = (form.elements.q.value || '').toLowerCase().trim();
    var shown = 0, hum = 0, oth = 0;
    items.forEach(function (el) {
      var ok = (!q || el.getAttribute('data-text').indexOf(q) >= 0)
        && (!form.elements.status.value || el.getAttribute('data-status') === form.elements.status.value);
      Object.keys(LIST).forEach(function (k) { var v = form.elements[k].value; if (ok && v) ok = el.getAttribute(LIST[k]).split('|').indexOf(v) >= 0; });
      el.hidden = !ok;
      if (ok) {
        shown += 1;
        var sc = el.getAttribute('data-scopes').split('|');
        if (sc.indexOf('humanoid') >= 0) hum += 1;
        if (sc.indexOf('other') >= 0) oth += 1;
      }
    });
    var any = KEYS.some(function (k) { return form.elements[k].value; });
    var split = ' Humanoids: ' + hum + '; other robots: ' + oth + '. A case with both counts once.';
    count.textContent = (any ? shown + ' of ' + items.length + ' cases match.' : 'All ' + items.length + ' cases.') + split;
    empty.hidden = shown > 0;
  };
  var p = params();
  KEYS.forEach(function (k) {
    var v = p.get(k);
    if (!v) return;
    var el = form.elements[k];
    // A value that the page does not offer (an old link) is ignored rather than hiding every case.
    if (el.tagName === 'SELECT' && !Array.prototype.some.call(el.options, function (o) { return o.value === v; })) return;
    el.value = v;
  });
  form.hidden = false;
  form.addEventListener('input', function () { save(); apply(); });
  form.addEventListener('change', function () { save(); apply(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.addEventListener('reset', function () { setTimeout(function () { save(); apply(); }, 0); });
  window.addEventListener('popstate', function () { var x = params(); KEYS.forEach(function (k) { form.elements[k].value = x.get(k) || ''; }); apply(); });
  apply();
}());
