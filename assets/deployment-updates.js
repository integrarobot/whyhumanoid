/* Deployment case history (1 Dec 2026): the "What changed" block of /deployments/. Without JavaScript both lists are
   shown; this shows one date basis at a time (product publication by default) and filters by change type, keeping both
   in the address (?wc=product|source, ?wct=<change type>) so a view can be shared and survives back and reload. */
(function () {
  'use strict';
  var form = document.getElementById('wc-filters');
  var root = document.getElementById('what-changed');
  if (!form || !root) return;
  var modes = Array.prototype.slice.call(root.querySelectorAll('.wc-mode'));
  var count = document.getElementById('wc-count');
  var empty = document.getElementById('wc-empty');
  var params = function () { return new URLSearchParams(location.search); };
  var mode = function () { var c = form.querySelector('input[name="wc"]:checked'); return c ? c.value : 'product'; };
  var setMode = function (m) { Array.prototype.forEach.call(form.elements.wc, function (r) { r.checked = r.value === m; }); };
  var save = function () {
    var p = params();
    if (mode() !== 'product') p.set('wc', mode()); else p.delete('wc');
    if (form.elements.wct.value) p.set('wct', form.elements.wct.value); else p.delete('wct');
    var q = p.toString();
    try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); } catch (e) { /* sandboxed */ }
  };
  var apply = function () {
    var m = mode(), t = form.elements.wct.value, shown = 0, total = 0, anyList = false;
    modes.forEach(function (el) {
      var on = el.getAttribute('data-mode') === m;
      el.hidden = !on;
      if (!on) return;
      Array.prototype.forEach.call(el.querySelectorAll('.wc-i'), function (li) {
        anyList = true;
        total += 1;
        var ok = !t || li.getAttribute('data-types').split('|').indexOf(t) >= 0;
        li.hidden = !ok;
        if (ok) shown += 1;
      });
    });
    count.textContent = !anyList ? '' : t ? shown + ' of ' + total + ' updates match.' : 'All ' + total + ' updates.';
    empty.hidden = !anyList || shown > 0;
  };
  var p = params();
  setMode(p.get('wc') === 'source' ? 'source' : 'product');
  if (p.get('wct')) form.elements.wct.value = p.get('wct');
  form.hidden = false;
  form.addEventListener('change', function () { save(); apply(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  root.addEventListener('click', function (e) {
    var a = e.target.closest('[data-wc-mode]');
    if (!a) return;
    e.preventDefault();
    setMode(a.getAttribute('data-wc-mode'));
    save(); apply();
    var first = form.querySelector('input[name="wc"]:checked');
    if (first) first.focus();
  });
  window.addEventListener('popstate', function () { var x = params(); setMode(x.get('wc') === 'source' ? 'source' : 'product'); form.elements.wct.value = x.get('wct') || ''; apply(); });
  apply();
}());
