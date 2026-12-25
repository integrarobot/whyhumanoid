// Humanoid Funding Tracker (/investment/#funding-history): filters by maker, type and status, a date sort toggle and the
// drill-down from a quarterly bar to exactly its contributing events. Works on the table already in the page; without
// JavaScript the full table, the totals table and the excluded lists stay readable. No state is kept in the address,
// so the page's anchors (#funding-<event_id>, #funding, #comparator...) keep working.
(function () {
  var box = document.getElementById('funding-history');
  if (!box) return;
  var data = {};
  try { data = JSON.parse((document.getElementById('inv-funding') || {}).textContent || '{}'); } catch (e) { data = {}; }
  var table = document.getElementById('fund-events');
  var form = box.querySelector('form.fund-filters');
  if (!table || !form || !data.events) return;
  var tbody = table.tBodies[0];
  var rows = Array.prototype.filter.call(tbody.rows, function (tr) { return tr.getAttribute('data-event'); });
  var total = rows.length;
  var count = document.getElementById('fund-count');
  var drill = document.getElementById('fund-drill');
  var drillText = document.getElementById('fund-drill-text');
  var bars = Array.prototype.slice.call(box.querySelectorAll('a.fund-bar[data-q]'));
  var byKey = {};
  (data.totals || []).forEach(function (t) { byKey[t.key] = t; });
  var only = null;
  form.hidden = false;

  function apply() {
    var shown = 0;
    rows.forEach(function (tr) {
      var ok = true;
      Array.prototype.forEach.call(form.elements, function (el) {
        if (!ok || el.tagName !== 'SELECT' || !el.value) return;
        var field = tr.getAttribute('data-' + el.name);
        ok = el.name === 'investor' ? JSON.parse(field || '[]').includes(el.value) : field === el.value;
      });
      if (ok && only && only.events.indexOf(tr.getAttribute('data-event')) < 0) ok = false;
      tr.classList.toggle('inv-hidden', !ok);
      if (ok) shown += 1;
    });
    count.textContent = shown === total ? 'Showing all ' + total + ' events' : 'Showing ' + shown + ' of ' + total + ' events';
    drill.hidden = !only;
    drillText.textContent = only ? 'Showing the ' + only.events.length + (only.events.length === 1 ? ' event' : ' events') + ' counted in ' + only.currency + ' ' + only.quarter + '.' : '';
    bars.forEach(function (b) { if (only && b.getAttribute('data-q') === only.key) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  }
  function clearDrill() { only = null; }
  form.addEventListener('change', function () { clearDrill(); apply(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.addEventListener('reset', function () { clearDrill(); setTimeout(apply, 0); });
  document.getElementById('fund-drill-clear').addEventListener('click', function () { clearDrill(); apply(); form.elements[0].focus(); });

  // Drill-down: a bar filters the table to exactly the events of its total (other filters are cleared).
  bars.forEach(function (b) {
    b.addEventListener('click', function (e) {
      var t = byKey[b.getAttribute('data-q')];
      if (!t) return;
      e.preventDefault();
      form.reset();
      only = t;
      apply();
      drill.scrollIntoView({ block: 'start' });
      drill.focus();
    });
  });

  // Date sort: the header button toggles newest first (the static order) and oldest first; ties keep the id order.
  var th = table.tHead.querySelector('th[data-sort="date"]');
  var sortBtn = document.createElement('button');
  sortBtn.type = 'button';
  sortBtn.textContent = th.textContent;
  th.textContent = '';
  th.appendChild(sortBtn);
  function label() { sortBtn.setAttribute('aria-label', 'Date, ' + (th.getAttribute('aria-sort') === 'descending' ? 'newest first' : 'oldest first') + '. Change the order'); }
  label();
  sortBtn.addEventListener('click', function () {
    var dir = th.getAttribute('aria-sort') === 'descending' ? 'ascending' : 'descending';
    th.setAttribute('aria-sort', dir);
    rows.sort(function (a, z) {
      var x = a.getAttribute('data-date'), y = z.getAttribute('data-date');
      var c = x < y ? -1 : x > y ? 1 : 0;
      if (dir === 'descending') c = -c;
      return c || (a.getAttribute('data-event') < z.getAttribute('data-event') ? -1 : 1);
    });
    rows.forEach(function (tr) { tbody.appendChild(tr); });
    label();
  });

  // A deep link to an event that the filters hide shows it again.
  function reveal() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (id.indexOf('funding-fund-') !== 0) return;
    var tr = document.getElementById(id);
    if (tr && tr.classList.contains('inv-hidden')) { form.reset(); clearDrill(); apply(); tr.scrollIntoView({ block: 'center' }); }
  }
  window.addEventListener('hashchange', function () { setTimeout(reveal, 0); });
  apply();
})();
