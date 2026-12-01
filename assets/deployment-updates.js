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
  // The product feed shows the first six matching updates (filtered over the whole set first), with a button for the rest.
  var FEED = 6, expanded = false;
  var more = document.getElementById('wc-more'), moreP = document.getElementById('wc-more-p');
  var explore = document.getElementById('wc-explore');
  var apply = function () {
    var m = mode(), t = form.elements.wct.value, shown = 0, total = 0, anyList = false, hiddenMore = 0;
    modes.forEach(function (el) {
      var on = el.getAttribute('data-mode') === m;
      el.hidden = !on;
      if (!on) return;
      Array.prototype.forEach.call(el.querySelectorAll('.wc-i'), function (li) {
        anyList = true;
        total += 1;
        var ok = !t || li.getAttribute('data-types').split('|').indexOf(t) >= 0;
        if (ok) shown += 1;
        var capped = ok && m === 'product' && !expanded && shown > FEED;
        if (capped) hiddenMore += 1;
        li.hidden = !ok || capped;
      });
    });
    count.textContent = !anyList ? '' : t ? shown + ' of ' + total + ' updates match.' : 'All ' + total + ' updates.';
    empty.hidden = !anyList || shown > 0;
    if (moreP) { moreP.hidden = !hiddenMore; more.textContent = 'Show all ' + shown + ' matching product updates'; }
    // The complete explorer opens with the same basis and change type.
    if (explore) explore.setAttribute('href', '/app/#deployment-updates?basis=' + m + (t ? '&change_type=' + encodeURIComponent(t) : ''));
  };
  if (more) more.addEventListener('click', function () { expanded = true; apply(); });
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
