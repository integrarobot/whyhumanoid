// Humanoids directory filters and the side-by-side comparison (tools/humanoids-view.mjs). Progressive enhancement:
// without JavaScript every card is listed with its full facts and the counts are those of the full catalogue. This
// script never builds markup from free text: comparison cells are cloned from each card's inert <template>.
(function () {
  'use strict';
  // Profile pages: "Catalogue JSON" saves this record alone from the published free catalogue. If the catalogue
  // cannot be read, the link opens the full file instead.
  document.querySelectorAll('a[data-hx-export]').forEach(function (a) {
    if (window.fetch && window.Blob && URL.createObjectURL) a.textContent = 'Model JSON';
    a.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      if (!window.fetch || !window.Blob || !URL.createObjectURL) return;
      e.preventDefault();
      var id = Number(a.dataset.hxExport);
      fetch(a.href, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then(function (data) {
        var rec = (data.records || []).filter(function (x) { return Number(x.id) === id; })[0];
        if (!rec) throw new Error('missing');
        var body = JSON.stringify({ source: new URL(a.getAttribute('href'), location.href).href, page: location.origin + location.pathname, catalogue_snapshot: data.exported_at || data.snapshot || null, record: rec }, null, 1) + '\n';
        var link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
        link.download = (a.dataset.hxSlug || 'robot') + '.json';
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
      }).catch(function () { location.href = a.href; });
    });
  });
  var grid = document.getElementById('hx-grid');
  if (!grid) return;
  var MAX = 4;
  var cards = Array.prototype.slice.call(grid.querySelectorAll('.hx-card'));
  var bySlug = Object.create(null);
  cards.forEach(function (c) { bySlug[c.dataset.slug] = c; });
  var form = document.getElementById('hx-filter');
  var quick = document.querySelector('.hx-quick');
  var sheet = document.getElementById('hx-sheet');
  var count = document.getElementById('hx-count');
  var showAll = document.querySelector('.hx-showall');
  var empty = document.querySelector('.hx-empty');
  var FIELDS = ['q', 'scope', 'platform', 'country', 'evidence', 'deploy'];
  var LABELS = { scope: 'scope', platform: 'platform', country: 'country', evidence: 'evidence', deploy: 'deployment records' };
  var narrow = window.matchMedia('(max-width: 720px)');
  var field = function (name) { return form.elements.namedItem(name); };
  var norm = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); };

  // ---------- filters ----------
  function values() {
    var v = {};
    FIELDS.forEach(function (k) { var el = field(k); v[k] = el ? String(el.value || '').trim() : ''; });
    return v;
  }
  function matches(c, v) {
    if (v.scope && c.dataset.kind !== v.scope) return false;
    if (v.platform && c.dataset.platform !== v.platform) return false;
    if (v.country && (c.dataset.country || '').split('|').indexOf(v.country) < 0) return false;
    if (v.evidence && c.dataset.evidence !== v.evidence) return false;
    if (v.deploy && c.dataset.deploy !== v.deploy) return false;
    if (v.q) { var hay = norm(c.dataset.search); var words = norm(v.q).split(/\s+/); for (var i = 0; i < words.length; i++) if (words[i] && hay.indexOf(words[i]) < 0) return false; }
    return true;
  }
  function syncUrl(v) {
    var p = new URLSearchParams(location.search);
    FIELDS.forEach(function (k) { if (v[k]) p.set(k, v[k]); else p.delete(k); });
    var qs = p.toString();
    history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
  }
  var more = document.querySelector('.hx-more');
  var expanded = false;
  function showCards() {
    expanded = more.firstElementChild.getAttribute('aria-expanded') === 'false';
    if (!expanded && location.hash.startsWith('#r-')) history.replaceState(history.state, '', '#directory');
    apply();
    if (!expanded) closeSheet(true);
    else {
      var next = cards[6].querySelector('.hx-name a');
      next.focus({ preventScroll: true });
      cards[6].scrollIntoView({ block: 'start' });
    }
  }
  more.querySelector('button').addEventListener('click', showCards);
  function apply(opts) {
    var v = values(), shown = 0, active = [];
    FIELDS.forEach(function (k) { if (k !== 'q' && v[k]) active.push(LABELS[k]); });
    cards.forEach(function (c) { var ok = matches(c, v); c.hidden = !ok; if (ok) shown++; });
    var filtered = shown !== cards.length || active.length || v.q;
    count.textContent = filtered
      ? 'Showing ' + shown + ' of ' + cards.length + ' entries' + (v.q ? ' matching “' + v.q + '”' : '') + (active.length ? ', filtered by ' + active.join(', ') : '') + '. Order: by maker, not a ranking.'
      : count.dataset.all;
    var preview = !filtered && cards.length > 6 && !expanded && !bySlug[location.hash.slice(3)];
    more.hidden = Boolean(filtered) || cards.length <= 6;
    if (preview) {
      cards.slice(6).forEach(function (c) { c.hidden = true; });
      count.textContent = 'Showing 6 of ' + cards.length + ' entries in maker order.';
    }
    more.firstElementChild.setAttribute('aria-expanded', String(!preview));
    more.firstElementChild.textContent = preview ? 'View all ' + cards.length + ' entries' : 'Show first six';
    showAll.hidden = !filtered;
    empty.hidden = shown !== 0;
    var badge = form.querySelector('[data-active-count]');
    if (badge) badge.textContent = active.length ? String(active.length) : '';
    var short = form.querySelector('[data-count-short]');
    if (short) short.textContent = shown + ' result' + (shown === 1 ? '' : 's');
    var applyBtn = form.querySelector('.hx-apply');
    if (applyBtn) applyBtn.textContent = 'Show ' + shown + ' result' + (shown === 1 ? '' : 's');
    if (!opts || opts.url !== false) {
      if (quick) quick.elements.namedItem('q').value = v.q;
      syncUrl(v);
    }
  }
  function reset() { expanded = true; FIELDS.forEach(function (k) { var el = field(k); if (el) el.value = ''; }); if (quick) quick.elements.namedItem('q').value = ''; apply(); }
  function closeSheet(focusCount) {
    if (sheet && sheet.open && narrow.matches) { sheet.open = false; document.documentElement.classList.remove('hx-locked'); }
    if (focusCount) { count.setAttribute('tabindex', '-1'); count.focus({ preventScroll: true }); count.scrollIntoView({ block: 'start' }); }
  }
  var timer;
  form.addEventListener('input', function (e) { if (e.target.name === 'q') { clearTimeout(timer); timer = setTimeout(apply, 150); } });
  form.addEventListener('change', function (e) { if (e.target.tagName === 'SELECT') apply(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); apply(); closeSheet(true); });
  document.querySelectorAll('.hx-reset, .hx-showall a, .hx-empty a').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); reset(); closeSheet(true); });
  });
  if (quick) quick.addEventListener('submit', function (e) {
    e.preventDefault();
    field('q').value = quick.elements.namedItem('q').value;
    apply();
    history.replaceState(history.state, '', location.pathname + location.search + '#directory');
    document.getElementById('directory').scrollIntoView({ block: 'start' });
    count.setAttribute('tabindex', '-1'); count.focus({ preventScroll: true });
  });
  if (sheet) {
    // Wide screens show the filters inline; on phones the open sheet covers the page with a solid background.
    document.getElementById('hx-close').addEventListener('click', function () {
      closeSheet(false); sheet.querySelector('summary').focus();
    });
    if (narrow.addEventListener) narrow.addEventListener('change', function () {
      sheet.open = false;
      document.documentElement.classList.remove('hx-locked');
    });
    sheet.addEventListener('keydown', function (e) {
      if (!narrow.matches || !sheet.open || e.key !== 'Tab') return;
      var first = document.getElementById('hx-close'), last = sheet.querySelector('.hx-reset');
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    sheet.addEventListener('toggle', function () {
      if (!narrow.matches) return;
      if (sheet.open) { document.documentElement.classList.add('hx-locked'); var first = sheet.querySelector('select'); if (first) first.focus(); }
      else document.documentElement.classList.remove('hx-locked');
    });
    sheet.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheet.open && narrow.matches) { sheet.open = false; sheet.querySelector('summary').focus(); } });
  }

  // ---------- comparison ----------
  var cform = document.getElementById('hx-compare-form');
  var cstatus = document.getElementById('hx-compare-status');
  var out = document.getElementById('hx-compare-out');
  var boxes = Array.prototype.slice.call(document.querySelectorAll('input[name="compare"]'));
  var order = [];
  var origin = '';
  var nameOf = function (slug) { var t = bySlug[slug] && bySlug[slug].querySelector('template.hx-cmp'); return t ? t.dataset.name : slug; };
  var picker = document.getElementById('hx-add-model');
  function updateSelection() {
    refreshBoxes();
    history.replaceState(history.state, '', compareUrl().split('#')[0] + location.hash);
    render(false);
  }
  picker.addEventListener('change', function () {
    if (picker.value && bySlug[picker.value] && !order.includes(picker.value) && order.length < MAX) order.push(picker.value);
    picker.value = '';
    updateSelection();
  });
  function refreshBoxes(note) {
    picker.disabled = order.length >= MAX;
    Array.from(picker.options).forEach(function (o) { o.disabled = order.includes(o.value); });
    cards.forEach(function (c) { c.querySelector('.hx-selection').hidden = !order.includes(c.dataset.slug); });
    boxes.forEach(function (b) { b.checked = order.indexOf(b.value) >= 0; b.disabled = !b.checked && order.length >= MAX; });
    cstatus.textContent = (note ? note + ' ' : '') + (order.length
      ? order.length + ' of ' + MAX + ' selected: ' + order.map(nameOf).join(', ') + '.' + (order.length < MAX ? ' You can add ' + (MAX - order.length) + ' more.' : ' Remove one to add another.')
      : 'Tick “Compare” on up to four cards, then open the comparison. The address can be shared.');
  }
  boxes.forEach(function (b) {
    b.addEventListener('change', function () {
      var i = order.indexOf(b.value);
      if (b.checked && i < 0) { if (order.length >= MAX) { b.checked = false; refreshBoxes('Up to four robots can be compared.'); return; } order.push(b.value); }
      if (!b.checked && i >= 0) { order.splice(i, 1); if (origin === b.value) origin = ''; }
      updateSelection();
    });
  });
  function compareUrl() {
    var p = new URLSearchParams(location.search);
    p.delete('compare'); p.delete('from');
    if (order.length) p.set('compare', order.join(','));
    if (origin && order.indexOf(origin) >= 0) p.set('from', origin);
    var qs = p.toString();
    return location.pathname + (qs ? '?' + qs : '') + '#compare';
  }
  function rangeNote(slugs, attr, label, unit) {
    var nums = [], unknown = 0;
    slugs.forEach(function (s) { var v = bySlug[s].querySelector('template.hx-cmp').dataset[attr]; if (v !== '' && isFinite(Number(v))) nums.push(Number(v)); else unknown++; });
    var p = document.createElement('p');
    p.className = 'hx-cmp-range';
    p.textContent = label + ': ' + (nums.length >= 2 ? 'recorded plain numbers span ' + Math.min.apply(null, nums) + ' to ' + Math.max.apply(null, nums) + ' ' + unit + ' across ' + nums.length + ' of ' + slugs.length : nums.length + ' of ' + slugs.length + ' recorded as a plain number') + (unknown ? '; ' + unknown + ' not recorded as a plain number and left out' : '') + '. A range is not a ranking.';
    return p;
  }
  function render(focus) {
    out.textContent = '';
    if (!order.length) return;
    var slugs = order.slice();
    if (origin && slugs.indexOf(origin) > 0) { slugs.splice(slugs.indexOf(origin), 1); slugs.unshift(origin); }
    var frags = slugs.map(function (s) { return document.importNode(bySlug[s].querySelector('template.hx-cmp').content, true); });
    var meta = slugs.map(function (s) { return bySlug[s].querySelector('template.hx-cmp').dataset; });
    var tools = document.createElement('div');
    tools.className = 'hx-cmp-tools';
    var share = document.createElement('a');
    share.href = compareUrl(); share.textContent = 'Link to this comparison';
    tools.appendChild(share);
    if (origin && bySlug[origin]) {
      var back = document.createElement('a');
      back.href = meta[0].path; back.textContent = 'Return to ' + meta[0].name;
      tools.appendChild(back);
    }
    var clear = document.createElement('button');
    clear.type = 'button'; clear.className = 'hx-cmp-close'; clear.textContent = 'Clear comparison';
    clear.addEventListener('click', function () { order = []; origin = ''; refreshBoxes(); render(); history.replaceState(history.state, '', compareUrl()); });
    tools.appendChild(clear);
    out.appendChild(tools);
    if (slugs.length < 2) {
      var more = document.createElement('p');
      more.className = 'hx-note';
      more.textContent = 'Add up to ' + (MAX - slugs.length) + ' more robots by ticking “Compare” on their cards above.';
      out.appendChild(more);
    }
    var scroll = document.createElement('div');
    scroll.className = 'hx-cmp-scroll'; scroll.tabIndex = 0;
    scroll.setAttribute('role', 'region'); scroll.setAttribute('aria-label', 'Side-by-side comparison, scrolls sideways');
    var table = document.createElement('table');
    table.className = 'hx-cmp-table';
    var cap = document.createElement('caption');
    cap.className = 'sr'; cap.textContent = 'Recorded values of ' + slugs.length + ' robots, side by side, without a ranking';
    table.appendChild(cap);
    var thead = document.createElement('thead'), hr = document.createElement('tr'), corner = document.createElement('th');
    corner.scope = 'col'; corner.textContent = 'Recorded field';
    hr.appendChild(corner);
    meta.forEach(function (m, i) {
      var th = document.createElement('th'); th.scope = 'col';
      if (slugs[i] === origin) th.className = 'hx-cmp-origin';
      var a = document.createElement('a'); a.href = m.path; a.textContent = m.name;
      th.appendChild(a);
      var lab = document.createElement('span'); lab.className = 'hx-cmp-lab'; lab.textContent = m.lab;
      th.appendChild(lab);
      var remove = document.createElement('button');
      remove.type = 'button'; remove.textContent = 'Remove'; remove.className = 'hx-remove';
      remove.setAttribute('aria-label', 'Remove ' + m.name);
      remove.addEventListener('click', function () {
        order = order.filter(function (s) { return s !== slugs[i]; });
        if (origin === slugs[i]) origin = '';
        updateSelection();
        picker.focus();
      });
      th.appendChild(remove);
      if (slugs[i] === origin) { var pin = document.createElement('span'); pin.className = 'hx-cmp-pin'; pin.textContent = 'This record'; th.appendChild(pin); }
      hr.appendChild(th);
    });
    thead.appendChild(hr); table.appendChild(thead);
    var tbody = document.createElement('tbody');
    var dts = frags[0].querySelectorAll('dt');
    Array.prototype.forEach.call(dts, function (dt) {
      var k = dt.dataset.k, tr = document.createElement('tr'), th = document.createElement('th');
      // Unclassified claims and heterogeneous test protocols are never aligned as one metric.
      if (['payload', 'runtime', 'structured'].includes(k)) return;
      th.scope = 'row'; th.textContent = dt.textContent; tr.appendChild(th);
      frags.forEach(function (f, i) {
        var td = document.createElement('td'), dd = f.querySelector('dd[data-k="' + k + '"]');
        if (slugs[i] === origin) td.className = 'hx-cmp-origin';
        if (dd) while (dd.firstChild) td.appendChild(dd.firstChild);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody); scroll.appendChild(table); out.appendChild(scroll);
    var perModel = document.createElement('div');
    perModel.className = 'hx-specific';
    meta.forEach(function (m, i) {
      var block = document.createElement('details');
      var title = document.createElement('summary');
      title.textContent = m.name + ' · payload, runtime and test conditions';
      block.appendChild(title);
      var dl = document.createElement('dl');
      ['payload', 'runtime', 'structured'].forEach(function (k) {
        dl.appendChild(frags[i].querySelector('dt[data-k="' + k + '"]'));
        dl.appendChild(frags[i].querySelector('dd[data-k="' + k + '"]'));
      });
      block.appendChild(dl);
      perModel.appendChild(block);
    });
    out.appendChild(perModel);
    out.appendChild(rangeNote(slugs, 'h', 'Height', 'cm'));
    out.appendChild(rangeNote(slugs, 'w', 'Weight', 'kg'));
    if (focus) { out.focus({ preventScroll: true }); document.getElementById('compare').scrollIntoView({ block: 'start' }); }
  }
  cform.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!order.length) { refreshBoxes('Select at least one robot first.'); return; }
    history.pushState({ compare: order.slice(), from: origin }, '', compareUrl());
    render(true);
  });
  cform.querySelector('a[href="/humanoids/#directory"]').addEventListener('click', function (e) { e.preventDefault(); order = []; origin = ''; refreshBoxes(); render(); history.replaceState(history.state, '', compareUrl()); });
  function fromUrl(focus) {
    var p = new URLSearchParams(location.search);
    form.reset();
    if (quick) quick.reset();
    FIELDS.forEach(function (k) { var el = field(k); if (el && p.has(k)) { var val = p.get(k); if (el.tagName !== 'SELECT' || Array.prototype.some.call(el.options, function (o) { return o.value === val; })) el.value = val; } });
    if (quick && p.has('q')) quick.elements.namedItem('q').value = field('q').value;
    var asked = [];
    p.getAll('compare').forEach(function (v) { v.split(',').forEach(function (s) { s = s.trim(); if (s && asked.indexOf(s) < 0) asked.push(s); }); });
    var known = asked.filter(function (s) { return bySlug[s]; });
    order = known.slice(0, MAX);
    origin = p.get('from') && order.indexOf(p.get('from')) >= 0 ? p.get('from') : '';
    var notes = [];
    if (asked.length > known.length) notes.push((asked.length - known.length) + ' requested robot' + (asked.length - known.length === 1 ? ' is' : 's are') + ' not in this catalogue snapshot.');
    if (known.length > MAX) notes.push('Only the first four are compared.');
    if (origin) notes.push('Started from ' + nameOf(origin) + '.');
    apply({ url: false });
    refreshBoxes(notes.join(' '));
    render(focus && order.length > 0 && location.hash === '#compare');
  }
  window.addEventListener('popstate', function () { fromUrl(false); });
  fromUrl(true);
  document.documentElement.classList.add('hx-ready');
})();
