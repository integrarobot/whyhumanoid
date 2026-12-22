// Other Robots (tools/other-robots-view.mjs). Without JavaScript every model, case and provider is listed, the filter
// bar stays hidden and the comparison says it needs a script. With it:
// - each [data-orf] block filters its items by quick search, task and family, with result counts on the options; the
//   state lives in the address (?q=&task=&family=) so a task link from the home page opens filtered and Back restores it;
//   on narrow screens the task and family choices open as a full-screen sheet (Escape or Done closes it);
// - Compare ticks on model cards keep a selection of up to four models for this browser tab, and the models page shows
//   them side by side from the server-rendered rows (?compare=<ids>&from=<id> is the shareable address);
// - [data-orx-export] links download the public record of those models from data/other-robots/atlas.json, with the
//   full atlas file as a fallback.
// Sets html.orx-js so controls that need a script appear (assets/other-robots.css).
(function () {
  var d = document;
  var root = d.documentElement;
  root.classList.add('orx-js');
  var norm = function (s) { return String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); };
  var each = function (list, f) { Array.prototype.forEach.call(list, f); };
  var narrow = window.matchMedia ? window.matchMedia('(max-width: 719px)') : { matches: false };
  var live = d.createElement('p');
  live.className = 'orx-vh';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  d.body.appendChild(live);
  var say = function (t) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 30); };

  // ---------- filters ----------
  var blocks = Array.prototype.slice.call(d.querySelectorAll('[data-orf]'));
  if (blocks.length) filters();

  function filters() {
    var params = new URLSearchParams(location.search);
    var state = { task: params.get('task') || '', family: params.get('family') || '', q: (params.get('q') || '').slice(0, 80) };
    var valid = function (sel, v) { return !sel || Array.prototype.some.call(sel.options, function (o) { return o.value === v; }); };
    var has = function (it, attr, v) { return (' ' + (it.getAttribute(attr) || '') + ' ').indexOf(' ' + v + ' ') >= 0; };
    var match = function (it, t, f, words) {
      if (t && !has(it, 'data-tasks', t)) return false;
      if (f && !has(it, 'data-families', f)) return false;
      var s = it.getAttribute('data-search') || '';
      for (var i = 0; i < words.length; i++) if (s.indexOf(words[i]) < 0) return false;
      return true;
    };
    var plain = function (o) { if (!o.hasAttribute('data-l')) o.setAttribute('data-l', o.textContent); return o.getAttribute('data-l'); };
    var timer = null;

    function url() {
      var q = new URLSearchParams(location.search);
      ['task', 'family', 'q'].forEach(function (k) { if (state[k]) q.set(k, state[k]); else q.delete(k); });
      return location.pathname + (q.toString() ? '?' + q : '') + location.hash;
    }
    // push: true adds a history entry, false replaces it, undefined leaves the address alone. close: on load, reset and
    // Back, a landing group without a search, task or family closes again (compact overview).
    function apply(push, close) {
      var words = norm(state.q).split(' ').filter(Boolean);
      blocks.forEach(function (b) {
        var task = b.querySelector('[data-orf-task]');
        var fam = b.querySelector('[data-orf-family]');
        var qIn = b.querySelector('[data-orf-q]');
        if (task) task.value = valid(task, state.task) ? state.task : '';
        if (fam) fam.value = valid(fam, state.family) ? state.family : '';
        if (qIn && qIn.value !== state.q) qIn.value = state.q;
        var t = task ? task.value : '';
        var f = fam ? fam.value : '';
        var any = Boolean(t || f || words.length);
        var items = b.querySelectorAll('[data-orf-item]');
        var shown = 0;
        b.querySelectorAll('[data-orf-group]').forEach(function (g) {
          var n = 0;
          g.querySelectorAll('[data-orf-item]').forEach(function (it) {
            var ok = match(it, t, f, words);
            it.hidden = !ok;
            if (ok) n += 1;
          });
          var c = g.querySelector('[data-orf-count]');
          if (c) c.textContent = '(' + n + ')';
          var e = g.querySelector('[data-orf-empty]');
          if (e) e.hidden = n > 0;
          if (g.hasAttribute('data-orf-disclose')) { if (any) g.open = true; else if (close) g.open = false; }
          var list = g.querySelector('ul');
          if (list) list.hidden = n === 0;
          shown += n;
        });
        // Result counts on every option, for the other choices as they stand.
        [[task, 'task'], [fam, 'family']].forEach(function (pair) {
          var sel = pair[0];
          if (!sel) return;
          each(sel.options, function (o) {
            var k = 0;
            each(items, function (it) { if (pair[1] === 'task' ? match(it, o.value, f, words) : match(it, t, o.value, words)) k += 1; });
            o.textContent = plain(o) + ' (' + k + ')';
          });
        });
        var active = (t ? 1 : 0) + (f ? 1 : 0);
        var badge = b.querySelector('[data-orf-active]');
        if (badge) badge.textContent = active ? '(' + active + ')' : '';
        var short = b.querySelector('[data-orf-count-short]');
        if (short) short.textContent = shown + ' result' + (shown === 1 ? '' : 's');
        var st = b.querySelector('[data-orf-status]');
        if (st) {
          var parts = [task && t ? plain(task.options[task.selectedIndex]) : '', fam && f ? plain(fam.options[fam.selectedIndex]) : '', words.length ? '“' + state.q.trim() + '”' : ''].filter(Boolean);
          st.textContent = any ? shown + ' result' + (shown === 1 ? '' : 's') + ' for ' + parts.join(' and ') + '.' : 'Showing everything. Search, or choose a task or a family to narrow the list.';
        }
      });
      d.querySelectorAll('[data-orf-pick]').forEach(function (a) { if (a.getAttribute('data-orf-pick') === state.task) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      d.querySelectorAll('[data-orf-fam]').forEach(function (a) { if (a.getAttribute('data-orf-fam') === state.family) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      if (push !== undefined) { if (push) history.pushState(state, '', url()); else history.replaceState(state, '', url()); }
    }

    function sheetOf(b) { return { sheet: b.querySelector('[data-orf-sheet]'), open: b.querySelector('[data-orf-sheet-open]') }; }
    function setSheet(b, on, back) {
      var s = sheetOf(b);
      if (!s.sheet) return;
      s.sheet.classList.toggle('is-open', on);
      if (s.open) s.open.setAttribute('aria-expanded', on ? 'true' : 'false');
      root.classList.toggle('orx-sheet-lock', on && narrow.matches);
      if (on) { var first = s.sheet.querySelector('select, button'); if (first) first.focus(); } else if (back && s.open) s.open.focus();
    }
    var openBlock = function () { return blocks.filter(function (b) { var s = b.querySelector('[data-orf-sheet].is-open'); return Boolean(s); })[0]; };

    blocks.forEach(function (b) {
      var bar = b.querySelector('[data-orf-bar]');
      if (bar) bar.hidden = false;
      b.addEventListener('change', function (e) {
        if (e.target.matches('[data-orf-task]')) state.task = e.target.value;
        else if (e.target.matches('[data-orf-family]')) state.family = e.target.value;
        else return;
        apply(true);
      });
      var qIn = b.querySelector('[data-orf-q]');
      if (qIn) {
        qIn.addEventListener('input', function () {
          state.q = qIn.value.slice(0, 80);
          apply();
          clearTimeout(timer);
          timer = setTimeout(function () { history.replaceState(state, '', url()); }, 350);
        });
        qIn.addEventListener('keydown', function (e) {
          if (e.key === 'Escape' && qIn.value) { e.preventDefault(); e.stopPropagation(); qIn.value = ''; state.q = ''; apply(false, true); }
          if (e.key === 'Enter') e.preventDefault();
        });
      }
      var reset = b.querySelector('[data-orf-reset]');
      if (reset) reset.addEventListener('click', function () {
        state.task = ''; state.family = ''; state.q = '';
        apply(true, true);
        var s = sheetOf(b);
        if (s.sheet && s.sheet.classList.contains('is-open')) { var sel = s.sheet.querySelector('[data-orf-task]'); if (sel) sel.focus(); return; }
        var first = b.querySelector('[data-orf-task]'); if (first) first.focus();
      });
      var s = sheetOf(b);
      if (s.open) s.open.addEventListener('click', function () { setSheet(b, true); });
      var done = b.querySelector('[data-orf-sheet-close]');
      if (done) done.addEventListener('click', function () { setSheet(b, false, true); });
      if (s.sheet) s.sheet.addEventListener('keydown', function (e) {
        if (!s.sheet.classList.contains('is-open') || e.key !== 'Tab') return;
        var f = Array.prototype.filter.call(s.sheet.querySelectorAll('select, button'), function (x) { return !x.disabled; });
        if (!f.length) return;
        if (e.shiftKey && d.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      });
    });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var b = openBlock(); if (b) { e.preventDefault(); setSheet(b, false, true); } } });
    var onMedia = function () { if (!narrow.matches) blocks.forEach(function (b) { var s = sheetOf(b); if (s.sheet && s.sheet.classList.contains('is-open')) setSheet(b, false); }); };
    if (narrow.addEventListener) narrow.addEventListener('change', onMedia); else if (narrow.addListener) narrow.addListener(onMedia);

    // Task cards on the landing filter in place and move focus to the results.
    d.querySelectorAll('[data-orf-pick]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
        e.preventDefault();
        state.task = a.getAttribute('data-orf-pick');
        history.pushState(state, '', location.pathname + '?task=' + encodeURIComponent(state.task) + (state.family ? '&family=' + encodeURIComponent(state.family) : '') + (state.q ? '&q=' + encodeURIComponent(state.q) : '') + '#results');
        apply();
        var r = d.getElementById('results');
        if (r) { r.scrollIntoView(); var s = r.querySelector('[data-orf-task]'); if (s) s.focus({ preventScroll: true }); }
      });
    });
    // Family links of the directory summaries filter the list in place too.
    d.querySelectorAll('[data-orf-fam]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
        var target = d.getElementById((a.hash || '').slice(1));
        if (!target || !target.hasAttribute('data-orf')) return;
        e.preventDefault();
        state.family = a.getAttribute('data-orf-fam');
        history.pushState(state, '', location.pathname + '?' + new URLSearchParams(Object.assign({}, state.task ? { task: state.task } : {}, { family: state.family }, state.q ? { q: state.q } : {})) + a.hash);
        apply();
        target.scrollIntoView();
        var s = target.querySelector('[data-orf-family]');
        if (s && !narrow.matches) s.focus({ preventScroll: true });
        say(target.querySelector('[data-orf-status]') ? target.querySelector('[data-orf-status]').textContent : '');
      });
    });
    window.addEventListener('popstate', function () { var p = new URLSearchParams(location.search); state.task = p.get('task') || ''; state.family = p.get('family') || ''; state.q = (p.get('q') || '').slice(0, 80); apply(undefined, true); });
    apply(false, true);
  }

  // ---------- comparison selection (up to four models, kept for this tab) ----------
  var KEY = 'orx-compare';
  var MAX = 4;
  var okId = function (x) { return typeof x === 'string' && /^[A-Za-z0-9-]{1,80}$/.test(x); };
  var dedupe = function (a) { var seen = {}; return a.filter(function (x) { if (!okId(x) || seen[x]) return false; seen[x] = 1; return true; }); };
  var load = function () { try { var v = JSON.parse(sessionStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? dedupe(v).slice(0, MAX) : []; } catch (e) { return []; } };
  var store = function () { try { sessionStorage.setItem(KEY, JSON.stringify(sel)); } catch (e) { /* private mode: the address still carries the selection */ } };
  var sel = load();
  var pinned = '';
  var cmpOut = d.querySelector('[data-orx-cmp-out]');
  var templates = {};
  if (cmpOut) {
    d.querySelectorAll('template.orx-cmp-t').forEach(function (t) { templates[t.getAttribute('data-id')] = t; });
    var p = new URLSearchParams(location.search);
    var fromUrl = dedupe(p.getAll('compare').join(',').split(',').map(function (s) { return s.trim(); })).filter(function (id) { return templates[id]; }).slice(0, MAX);
    if (fromUrl.length) { sel = fromUrl; store(); }
    sel = sel.filter(function (id) { return templates[id]; });
    pinned = p.get('from') || '';
  }
  var ordered = function () {
    if (pinned && sel.indexOf(pinned) < 0) pinned = '';
    var first = pinned || sel[0];
    return first ? [first].concat(sel.filter(function (x) { return x !== first; })) : [];
  };
  var shareUrl = function () { var ids = ordered(); return location.origin + '/other-robots/models/' + (ids.length ? '?compare=' + ids.map(encodeURIComponent).join(',') + '&from=' + encodeURIComponent(ids[0]) : '') + '#compare'; };

  function syncPicks() {
    d.querySelectorAll('[data-orx-pick]').forEach(function (box) { box.checked = sel.indexOf(box.value) >= 0; });
    var tray = d.querySelector('[data-orx-tray]');
    if (tray) {
      tray.hidden = !sel.length;
      root.classList.toggle('orx-tray-on', Boolean(sel.length));
      var n = tray.querySelector('[data-orx-tray-n]');
      if (n) n.textContent = sel.length + ' of ' + MAX + ' models selected for comparison';
      var goLink = tray.querySelector('[data-orx-tray-go]');
      if (goLink) goLink.href = cmpOut ? '#compare' : shareUrl().replace(location.origin, '');
    }
  }
  function changed(focus) {
    store();
    syncPicks();
    if (cmpOut) { renderCompare(focus); syncAddress(); }
  }
  function syncAddress() {
    var q = new URLSearchParams(location.search);
    var ids = ordered();
    if (ids.length) { q.set('compare', ids.join(',')); q.set('from', ids[0]); } else { q.delete('compare'); q.delete('from'); }
    history.replaceState(history.state, '', location.pathname + (q.toString() ? '?' + q : '') + (location.hash || ''));
  }
  d.addEventListener('change', function (e) {
    var box = e.target;
    if (!box.matches || !box.matches('[data-orx-pick]')) return;
    var id = box.value;
    if (box.checked) {
      if (sel.indexOf(id) >= 0) return;
      if (sel.length >= MAX) { box.checked = false; say('Up to four models can be compared. Remove one first.'); return; }
      sel.push(id);
      say(sel.length + ' of ' + MAX + ' models selected.');
    } else {
      sel = sel.filter(function (x) { return x !== id; });
      say(sel.length ? sel.length + ' of ' + MAX + ' models selected.' : 'Selection cleared.');
    }
    changed();
  });
  d.addEventListener('click', function (e) {
    var clear = e.target.closest && e.target.closest('[data-orx-tray-clear]');
    if (!clear) return;
    sel = []; pinned = '';
    changed();
    say('Selection cleared.');
  });

  // ---------- comparison table (models page) ----------
  var el = function (tag, cls, text) { var n = d.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  var button = function (text, label, f) { var b = el('button', '', text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.addEventListener('click', f); return b; };
  function renderCompare(focus) {
    var status = d.querySelector('[data-orx-cmp-status]');
    var add = d.querySelector('[data-orx-cmp-add]');
    var ids = ordered();
    cmpOut.textContent = '';
    if (add) each(add.options, function (o) { if (o.value) o.disabled = ids.indexOf(o.value) >= 0 || (ids.length >= MAX); });
    if (!ids.length) { if (status) status.textContent = 'No model selected yet. Tick Compare on up to four cards, or add a model here. The address can be shared.'; return; }
    var t0 = templates[ids[0]];
    if (status) status.textContent = ids.length + ' of ' + MAX + ' models compared. ' + t0.getAttribute('data-name') + ' is pinned first. The address can be shared.';

    var tools = el('p', 'orx-cmp-tools');
    tools.appendChild(button('Copy link', 'Copy the link to this comparison', function () {
      var u = shareUrl();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(function () { say('Link copied.'); }, function () { say('Copy the address from the browser bar.'); });
      else say('Copy the address from the browser bar.');
    }));
    var dl = el('a', '', 'Download these models (JSON)');
    dl.href = '/data/other-robots/atlas.json';
    dl.type = 'application/json';
    dl.setAttribute('data-orx-export', ids.join(','));
    dl.setAttribute('data-orx-file', 'other-robots-comparison.json');
    tools.appendChild(dl);
    tools.appendChild(button('Clear comparison', '', function () { sel = []; pinned = ''; changed(true); say('Comparison cleared.'); }));
    cmpOut.appendChild(tools);

    var wrap = el('div', 'orx-cmp-scroll');
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', 'Comparison of ' + ids.length + ' models; scroll sideways for more columns');
    var table = el('table', 'orx-cmp-table');
    table.appendChild(el('caption', 'orx-vh', 'Side-by-side comparison of ' + ids.length + ' Other Robots models. Each value is as its sources state it.'));
    var thead = el('thead');
    var hr = el('tr');
    var corner = el('th', '', 'Model');
    corner.scope = 'col';
    hr.appendChild(corner);
    ids.forEach(function (id, i) {
      var t = templates[id];
      var th = el('th', i === 0 ? 'orx-cmp-pinned' : '');
      th.scope = 'col';
      var a = el('a', '', t.getAttribute('data-name'));
      a.href = t.getAttribute('data-path');
      th.appendChild(a);
      th.appendChild(el('span', 'orx-cmp-maker', t.getAttribute('data-maker')));
      if (i === 0) th.appendChild(el('span', 'orx-cmp-pin', 'Pinned first'));
      var act = el('span', 'orx-cmp-head-act');
      if (i > 0) act.appendChild(button('Pin first', 'Pin ' + t.getAttribute('data-name') + ' in the first column', function () { pinned = id; changed(true); say(t.getAttribute('data-name') + ' pinned first.'); }));
      act.appendChild(button('Remove', 'Remove ' + t.getAttribute('data-name') + ' from the comparison', function () { sel = sel.filter(function (x) { return x !== id; }); changed(true); say(t.getAttribute('data-name') + ' removed.'); }));
      th.appendChild(act);
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = el('tbody');
    each(t0.content.querySelectorAll('dt[data-k]'), function (dt) {
      var k = dt.getAttribute('data-k');
      var tr = el('tr');
      var th = el('th', '', dt.textContent);
      th.scope = 'row';
      tr.appendChild(th);
      ids.forEach(function (id, i) {
        var td = el('td', i === 0 ? 'orx-cmp-pinned' : '');
        var dd = templates[id].content.querySelector('dd[data-k="' + k + '"]');
        if (dd) each(dd.childNodes, function (n) { td.appendChild(n.cloneNode(true)); });
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    cmpOut.appendChild(wrap);
    if (focus) cmpOut.focus({ preventScroll: true });
  }
  if (cmpOut) {
    var add = d.querySelector('[data-orx-cmp-add]');
    if (add) add.addEventListener('change', function () {
      var id = add.value;
      add.value = '';
      if (!id || sel.indexOf(id) >= 0) return;
      if (sel.length >= MAX) { say('Up to four models can be compared. Remove one first.'); return; }
      sel.push(id);
      changed(true);
      say(templates[id].getAttribute('data-name') + ' added.');
    });
    var form = d.querySelector('[data-orx-cmp-form]');
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); });
    renderCompare(false);
    // The table has its own controls. Keep the selection bar out of the way while reading it.
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        root.classList.toggle('orx-cmp-visible', entries[0].isIntersecting);
      }, { rootMargin: '-110px 0px -90px' }).observe(cmpOut);
    }
    if (sel.length && location.hash === '#compare') { var c = d.getElementById('compare'); if (c) c.scrollIntoView(); }
  }
  syncPicks();

  // ---------- model JSON export ----------
  var atlasPromise = null;
  function loadAtlas() {
    if (atlasPromise) return atlasPromise;
    var get = function (u) { return fetch(u, { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
    var pick = function (j) { var a = j && (j.models ? j : j.atlas || j.data); return a && Array.isArray(a.models) ? a : null; };
    atlasPromise = get('/data/other-robots/atlas.json').then(function (j) { var a = pick(j); if (!a) throw new Error('shape'); return { atlas: a, via: location.origin + '/data/other-robots/atlas.json' }; })
      .catch(function () { return null; });
    return atlasPromise;
  }
  function bundle(res, ids) {
    var a = res.atlas;
    var keep = {};
    var models = ids.map(function (id) { return (a.models || []).filter(function (x) { return x.model_id === id; })[0]; }).filter(Boolean);
    models.forEach(function (x) { keep[x.model_id] = 1; });
    return {
      title: 'Other Robots models from whyhumanoid',
      source: res.via,
      atlas_version: a.version === undefined ? null : a.version,
      atlas_exported_at: a.exported_at || null,
      atlas_content_sha256: a.content_sha256 || null,
      downloaded_at: new Date().toISOString(),
      note: 'Records are claims as their sources state them, not verified facts; unknown values are null. Cases are only those that name the exact model: a case that names only a family is not included.',
      models: models,
      cases: (a.cases || []).filter(function (c) { return (c.model_ids || []).some(function (i) { return keep[i]; }); }),
      providers: (a.providers || []).filter(function (p) { return (p.platforms || []).some(function (i) { return keep[i]; }); }),
      links: (a.links || []).filter(function (l) { return keep[l.from_id] || keep[l.to_id_or_url]; })
    };
  }
  d.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-orx-export]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button || !window.Blob || !window.fetch) return;
    e.preventDefault();
    var ids = dedupe((a.getAttribute('data-orx-export') || '').split(','));
    var file = (a.getAttribute('data-orx-file') || 'other-robots-models.json').replace(/[^A-Za-z0-9._-]/g, '-');
    a.setAttribute('aria-busy', 'true');
    say('Preparing the JSON file.');
    loadAtlas().then(function (res) {
      a.removeAttribute('aria-busy');
      var b = res && bundle(res, ids);
      if (!b || !b.models.length) { location.href = a.href; return; }
      var url = URL.createObjectURL(new Blob([JSON.stringify(b, null, 2) + '\n'], { type: 'application/json' }));
      var t = d.createElement('a');
      t.href = url;
      t.download = file;
      t.hidden = true;
      d.body.appendChild(t);
      t.click();
      setTimeout(function () { URL.revokeObjectURL(url); t.remove(); }, 1500);
      say('Downloaded ' + b.models.length + ' model' + (b.models.length === 1 ? '' : 's') + ' as JSON.');
    });
  });
})();
