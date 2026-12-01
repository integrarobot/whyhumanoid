// Benchmark profile (tools/benchmark-profile-view.mjs): switches the task matrix between its two views, mean score and
// full successes. Without JavaScript both tables stay on the page, one after the other.
(function () {
  var sw = document.querySelector('.bp-switch');
  if (!sw) return;
  var views = Array.prototype.slice.call(document.querySelectorAll('[data-bp-view]'));
  var buttons = Array.prototype.slice.call(sw.querySelectorAll('[data-bp-show]'));
  var show = function (key) {
    views.forEach(function (v) { v.hidden = v.getAttribute('data-bp-view') !== key; });
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-bp-show') === key)); });
  };
  document.documentElement.classList.add('bp-js');
  sw.hidden = false;
  buttons.forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-bp-show')); }); });
  var q = new URLSearchParams(location.search).get('view');
  show(q === 'success' || location.hash === '#matrix-success' ? 'success' : 'score');
})();
