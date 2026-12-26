// Companies directory: filters over the static table. Everything is readable without this file.
(function () {
  'use strict';
  var form = document.getElementById('co-filter');
  var block = document.getElementById('co-data');
  var body = document.getElementById('co-rows');
  if (!form || !block || !body || !window.WHCompanies) return;
  var data = window.WHCompanies.expand(JSON.parse(block.textContent));
  var rows = Array.prototype.slice.call(body.rows);
  if (rows.length !== data.companies.length) return;
  var PAGE = 60, SHOWN = 4;
  var out = document.getElementById('co-status'), more = document.getElementById('co-more'), empty = document.getElementById('co-empty');
  var limit = PAGE;
  var boxes = Array.prototype.slice.call(form.querySelectorAll('input[name="role"]'));
  var has = function (select, value) { return Array.prototype.some.call(select.options, function (o) { return o.value === value; }); };
  var state = function () { return { q: form.elements.q.value.trim(), roles: boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; }), scope: form.elements.scope.value, country: form.elements.country.value, family: form.elements.family.value }; };

  function read() {
    var p = new URLSearchParams(location.search);
    var roles = p.getAll('role').join(',').split(',');
    form.elements.q.value = (p.get('q') || '').slice(0, 120);
    boxes.forEach(function (b) { b.checked = roles.indexOf(b.value) >= 0; });
    ['scope', 'country', 'family'].forEach(function (k) { var v = p.get(k) || ''; form.elements[k].value = has(form.elements[k], v) ? v : ''; });
  }
  function write(s) {
    var p = new URLSearchParams();
    if (s.q) p.set('q', s.q);
    if (s.roles.length) p.set('role', s.roles.join(','));
    if (s.scope) p.set('scope', s.scope);
    if (s.country) p.set('country', s.country);
    if (s.family) p.set('family', s.family);
    var q = p.toString().replace(/%2C/g, ',');
    history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
  }
  function note(row, company, hit) {
    var old = row.querySelector('.co-hit');
    if (old) old.remove();
    if (!hit || (!hit.products.length && !hit.robots.length)) return;
    var el = document.createElement('p');
    el.className = 'co-hit';
    el.appendChild(document.createTextNode('Matches: '));
    var names = hit.products.map(function (i) { return [data.products[i], company.products.filter(function (p) { return p.i === i; })[0].role]; });
    names.slice(0, SHOWN).forEach(function (x, n) {
      if (n) el.appendChild(document.createTextNode('; '));
      var a = document.createElement('a');
      a.href = '/components/' + x[0].id.toLowerCase() + '/';
      a.textContent = x[0].name;
      el.appendChild(a);
      el.appendChild(document.createTextNode(' (' + x[1] + ')'));
    });
    var robots = hit.robots.map(function (i) { return company.robots[i]; });
    robots.slice(0, SHOWN).forEach(function (r, n) { el.appendChild(document.createTextNode((n || names.length ? '; ' : '') + r.name + (r.made ? '' : ' (named in its records)'))); });
    var left = Math.max(0, names.length - SHOWN) + Math.max(0, robots.length - SHOWN);
    if (left) el.appendChild(document.createTextNode('; and ' + left + ' more'));
    row.cells[0].appendChild(el);
  }
  function apply() {
    var s = state(), n = 0;
    var active = Boolean(s.q || s.roles.length || s.scope || s.country || s.family);
    rows.forEach(function (row, i) {
      var hit = window.WHCompanies.match(data.companies[i], data, s);
      if (hit) n += 1;
      row.hidden = !hit || n > limit;
      note(row, data.companies[i], active && !row.hidden ? hit : null);
    });
    out.textContent = (active ? n + ' of ' + rows.length + ' companies' : rows.length + ' companies') + (n > limit ? ', first ' + limit + ' shown' : '');
    more.hidden = n <= limit;
    more.textContent = 'Show ' + Math.min(PAGE, n - limit) + ' more';
    empty.hidden = n > 0;
    body.parentNode.hidden = n === 0;
    return s;
  }
  function change() { limit = PAGE; write(apply()); }
  form.addEventListener('submit', function (e) { e.preventDefault(); change(); });
  form.addEventListener('input', change);
  form.addEventListener('reset', function () {
    // The browser restores the initial values after this event.
    setTimeout(function () { form.elements.q.value = ''; boxes.forEach(function (b) { b.checked = false; }); form.elements.scope.value = ''; form.elements.country.value = ''; form.elements.family.value = ''; change(); }, 0);
  });
  more.addEventListener('click', function () {
    var from = limit; limit += PAGE; apply();
    var next = rows.filter(function (r) { return !r.hidden; })[from];
    if (next) next.cells[0].querySelector('a').focus({ preventScroll: true });
  });
  window.addEventListener('popstate', function () { read(); limit = PAGE; apply(); });
  form.hidden = false;
  read();
  apply();
})();
