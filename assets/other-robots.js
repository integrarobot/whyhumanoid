// Other Robots filters (tools/other-robots-view.mjs). Without JavaScript every model, case and provider is listed and
// the filter bar stays hidden. With it, each [data-orf] block filters its items by task and family; the state lives in
// the address (?task=&family=) so a task link from the home page opens filtered and Back restores it.
(function () {
  var blocks = Array.prototype.slice.call(document.querySelectorAll('[data-orf]'));
  if (!blocks.length) return;
  var params = new URLSearchParams(location.search);
  var state = { task: params.get('task') || '', family: params.get('family') || '' };
  var valid = function (sel, v) { return !sel || Array.prototype.some.call(sel.options, function (o) { return o.value === v; }); };

  // close: on load, reset and Back, a landing group without a task or family closes again (compact overview).
  function apply(push, close) {
    blocks.forEach(function (b) {
      var task = b.querySelector('[data-orf-task]');
      var fam = b.querySelector('[data-orf-family]');
      if (task) task.value = valid(task, state.task) ? state.task : '';
      if (fam) fam.value = valid(fam, state.family) ? state.family : '';
      var t = task ? task.value : '';
      var f = fam ? fam.value : '';
      var shown = 0;
      b.querySelectorAll('[data-orf-group]').forEach(function (g) {
        var n = 0;
        g.querySelectorAll('[data-orf-item]').forEach(function (it) {
          var ok = (!t || (' ' + it.getAttribute('data-tasks') + ' ').indexOf(' ' + t + ' ') >= 0) && (!f || (' ' + it.getAttribute('data-families') + ' ').indexOf(' ' + f + ' ') >= 0);
          it.hidden = !ok;
          if (ok) n += 1;
        });
        var c = g.querySelector('[data-orf-count]');
        if (c) c.textContent = '(' + n + ')';
        var e = g.querySelector('[data-orf-empty]');
        if (e) e.hidden = n > 0;
        if (g.hasAttribute('data-orf-disclose')) { if (t || f) g.open = true; else if (close) g.open = false; }
        var list = g.querySelector('ul');
        if (list) list.hidden = n === 0;
        shown += n;
      });
      var st = b.querySelector('[data-orf-status]');
      if (st) st.textContent = (t || f) ? shown + ' result' + (shown === 1 ? '' : 's') + ' for ' + [task && t ? task.options[task.selectedIndex].text : '', fam && f ? fam.options[fam.selectedIndex].text : ''].filter(Boolean).join(' and ') + '.' : 'Showing everything. Choose a task or a family to narrow the list.';
    });
    document.querySelectorAll('[data-orf-pick]').forEach(function (a) { if (a.getAttribute('data-orf-pick') === state.task) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    if (push !== undefined) {
      var q = new URLSearchParams(location.search);
      ['task', 'family'].forEach(function (k) { if (state[k]) q.set(k, state[k]); else q.delete(k); });
      var url = location.pathname + (q.toString() ? '?' + q : '') + location.hash;
      if (push) history.pushState(state, '', url); else history.replaceState(state, '', url);
    }
  }

  blocks.forEach(function (b) {
    var bar = b.querySelector('[data-orf-bar]');
    if (bar) bar.hidden = false;
    b.addEventListener('change', function (e) {
      if (e.target.matches('[data-orf-task]')) state.task = e.target.value;
      if (e.target.matches('[data-orf-family]')) state.family = e.target.value;
      apply(true);
    });
    var reset = b.querySelector('[data-orf-reset]');
    if (reset) reset.addEventListener('click', function () { state.task = ''; state.family = ''; apply(true, true); var s = b.querySelector('[data-orf-task]'); if (s) s.focus(); });
  });
  // Task cards on the landing filter in place and move focus to the results.
  document.querySelectorAll('[data-orf-pick]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      state.task = a.getAttribute('data-orf-pick');
      history.pushState(state, '', location.pathname + '?task=' + encodeURIComponent(state.task) + (state.family ? '&family=' + encodeURIComponent(state.family) : '') + '#results');
      apply();
      var r = document.getElementById('results');
      if (r) { r.scrollIntoView(); var s = r.querySelector('[data-orf-task]'); if (s) s.focus({ preventScroll: true }); }
    });
  });
  window.addEventListener('popstate', function () { var p = new URLSearchParams(location.search); state.task = p.get('task') || ''; state.family = p.get('family') || ''; apply(undefined, true); });
  apply(false, true);
})();
