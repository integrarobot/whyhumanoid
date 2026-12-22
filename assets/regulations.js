// Filters on /regulations/ (tools/regulations-view.mjs). Progressive enhancement: without this script every model and
// every reference is listed. No network, storage, URL or analytics: filtering happens in the page only.
(function () {
  'use strict';
  var forms = document.querySelectorAll('form[data-reg-filter]');
  Array.prototype.forEach.call(forms, function (form) {
    var list = document.getElementById(form.getAttribute('data-reg-filter') + '-list');
    if (!list) return;
    var items = Array.prototype.slice.call(list.children);
    var count = form.querySelector('.reg-count');
    function tokens(el, name) { return (el.getAttribute('data-' + name) || '').split(' '); }
    function apply() {
      var shown = 0;
      var controls = form.querySelectorAll('input, select');
      items.forEach(function (item) {
        var ok = true;
        Array.prototype.forEach.call(controls, function (c) {
          var v = (c.value || '').trim().toLowerCase();
          if (!ok || !v) return;
          if (c.name === 'q') ok = (item.getAttribute('data-text') || '').indexOf(v) !== -1;
          else ok = tokens(item, c.name).indexOf(v) !== -1;
        });
        item.hidden = !ok;
        if (ok) shown += 1;
      });
      if (count) count.textContent = shown + ' of ' + items.length + ' shown';
    }
    form.addEventListener('input', apply);
    form.addEventListener('change', apply);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    form.hidden = false;
    apply();
  });
})();
