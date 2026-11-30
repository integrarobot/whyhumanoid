// Why Humanoid? Wiki (tools/wiki-view.mjs). Progressive enhancement only: every article, link and reference is in the
// HTML. This filters the article list by title, alternative names, summary and category (?q= is honoured), shows the
// Print button, and starts the contents closed on narrow screens (native details, so it still opens without this).
(function () {
  var norm = function (v) { return String(v || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
  var list = document.querySelector('[data-wiki-list]');
  var input = document.querySelector('[data-wiki-filter]');
  if (list && input) {
    var items = Array.prototype.slice.call(list.children);
    var status = document.querySelector('[data-wiki-status]');
    var empty = document.querySelector('[data-wiki-empty]');
    var form = input.form;
    var run = function () {
      var terms = norm(input.value).trim().split(/\s+/).filter(Boolean);
      var shown = 0;
      items.forEach(function (li) {
        var hay = norm(li.getAttribute('data-search'));
        var ok = terms.every(function (t) { return hay.indexOf(t) !== -1; });
        li.hidden = !ok;
        if (ok) shown += 1;
      });
      if (status) status.textContent = terms.length ? shown + (shown === 1 ? ' article matches' : ' articles match') + ' "' + input.value.trim() + '"' : items.length + ' articles';
      if (empty) empty.hidden = shown !== 0;
    };
    var q = new URLSearchParams(location.search).get('q');
    if (q) input.value = q;
    input.addEventListener('input', function () {
      run();
      try { var u = new URL(location.href); if (input.value.trim()) u.searchParams.set('q', input.value.trim()); else u.searchParams.delete('q'); history.replaceState(null, '', u); } catch (e) {}
    });
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); run(); });
    run();
  }
  Array.prototype.forEach.call(document.querySelectorAll('.wiki-print'), function (b) {
    b.hidden = false;
    b.addEventListener('click', function () { window.print(); });
  });
  if (window.matchMedia && window.matchMedia('(max-width: 999px)').matches) {
    Array.prototype.forEach.call(document.querySelectorAll('.wiki-toc details'), function (d) { d.open = false; });
  }
})();
