/* Deployments cases (24 Nov 2026): search and filters over every public case, kept in the address (?q, ?status,
   ?sector, ?country, ?review) so a view can be shared and survives back and reload. The list is complete without
   JavaScript; this only hides what does not match. */
(function () {
  'use strict';
  /* The study call stays in English with an explicit Spanish link: no rewrite by browser language (22 Dec 2026). */

  /* Drawers: an address or in-page link that points inside a closed <details> opens it (and its parents) first, so the
     jump lands. On load, on hash change, on back and forward, and on a click on a link to the current hash. Browsers
     that expand details on fragment navigation already do this without JavaScript. */
  var reveal = function (hash, scroll) {
    if (!hash || hash.length < 2) return;
    var id;
    try { id = decodeURIComponent(hash.slice(1)); } catch (e) { return; }
    var el = document.getElementById(id);
    if (!el) return;
    var opened = false;
    for (var d = el.parentElement && el.parentElement.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) {
      if (!d.open) { d.open = true; opened = true; }
    }
    if (opened && scroll) el.scrollIntoView();
  };
  reveal(location.hash, true);
  window.addEventListener('hashchange', function () { reveal(location.hash, true); });
  window.addEventListener('popstate', function () { reveal(location.hash, true); });
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href*="#"]');
    if (!a || a.origin !== location.origin || a.pathname !== location.pathname || a.search !== location.search) return;
    reveal(a.hash, a.hash === location.hash);
  }, true);

  /* Story: on wide screens with motion allowed, the three figures share one sticky stage and the one for the chapter in
     view is shown. Without JavaScript, on narrow screens or with reduced motion, each figure stays inline after its text.
     No scroll is intercepted. */
  var story = document.getElementById('deployment-story');
  var stage = story && story.querySelector('.ds-stage');
  var steps = story ? Array.prototype.slice.call(story.querySelectorAll('.ds-step')) : [];
  if (stage && steps.length && 'IntersectionObserver' in window && window.matchMedia) {
    var wide = window.matchMedia('(min-width: 1000px)');
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    var figs = steps.map(function (s) { return s.querySelector('.ds-fig'); });
    var observer = null;
    var show = function (i) {
      figs.forEach(function (f, j) {
        if (!f) return;
        f.classList.toggle('is-on', j === i);
        if (j === i) f.removeAttribute('aria-hidden'); else f.setAttribute('aria-hidden', 'true');
      });
      steps.forEach(function (s, j) { s.classList.toggle('is-on', j === i); });
    };
    var on = function () {
      if (story.classList.contains('ds-live')) return;
      figs.forEach(function (f) { if (f) stage.appendChild(f); });
      stage.hidden = false;
      story.classList.add('ds-live');
      show(0);
      observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) show(steps.indexOf(en.target)); });
      }, { rootMargin: '-45% 0px -45% 0px' });
      steps.forEach(function (s) { observer.observe(s); });
    };
    var off = function () {
      if (!story.classList.contains('ds-live')) return;
      if (observer) observer.disconnect();
      observer = null;
      story.classList.remove('ds-live');
      figs.forEach(function (f, i) { if (!f) return; f.classList.remove('is-on'); f.removeAttribute('aria-hidden'); steps[i].appendChild(f); });
      steps.forEach(function (s) { s.classList.remove('is-on'); });
      stage.hidden = true;
    };
    var sync = function () { if (wide.matches && !calm.matches) on(); else off(); };
    var listen = function (mq) { if (mq.addEventListener) mq.addEventListener('change', sync); else if (mq.addListener) mq.addListener(sync); };
    listen(wide); listen(calm);
    sync();
  }

  var form = document.getElementById('dc-filters');
  var list = document.getElementById('dcs');
  if (!form || !list) return;
  var items = Array.prototype.slice.call(list.querySelectorAll('.dc'));
  var count = document.getElementById('dc-count');
  var empty = document.getElementById('dcs-empty');
  var KEYS = ['q', 'status', 'sector', 'country', 'review'];
  const panel = document.getElementById('dc-matrix');
  const index = JSON.parse(document.getElementById('dc-index')?.textContent || '{}');
  if (panel) {
    KEYS.push('task','robotType');
    panel.hidden = false;
    panel.addEventListener('toggle', () => { if (panel.open) apply(); });
  }
  function compare(matches) {
    const buyers = new Set(), own = new Set();
    const pairs = document.getElementById('dc-pairs');
    pairs.replaceChildren();
    function add(parent, tag, label, url) {
      const node = document.createElement(tag);
      node.textContent = label;
      if (url) node.href = url;
      parent.append(node);
      return node;
    }
    for (const [el, data, rows] of matches) {
      const lines = new Set();
      for (const [maker,id,name,role,countries] of rows) {
        if (id && name && !/not disclosed|undisclosed|unnamed|not named|unidentified|anonymous|unknown|cohort/i.test(name) && ['customer_operator','customer_investor'].includes(role)) buyers.add(id);
        if (role === 'manufacturer_operator') own.add(el.id);
        lines.add([maker || 'Unknown maker', name || 'Unknown organisation',
          role?.replaceAll('_',' ') || 'Unknown role', countries.join(', ')].join(' · '));
      }
      if (!panel.open) continue;
      const item = add(pairs,'details','');
      add(item,'summary', [...lines].join(' / '));
      add(item,'p','Highest dated report: ' + data.peak + '. Latest: ' + data.latest + '.');
      if (data.site) {
        add(item,'a',data.site.name,data.site.url);
        add(item,'p',data.site.roles.join(' / '));
      }
      for (const [kind,date,url,n] of data.links) {
        add(item,'a',date + ' · ' + kind + (n > 1 ? ' (shared report)' : '') + ' ↗ ',url);
      }
      add(item,'a','Open case and site evidence',el.querySelector('.dc-h a').href);
    }
    const n = fn => matches.filter(([,d]) => fn(d)).length;
    document.getElementById('dc-flow').textContent = matches.length + ' matching cases · ' +
      buyers.size + ' distinct named customer IDs (operators or investors, not units) · ' + own.size +
      ' manufacturer-operated cases. Of ' + n(d => d.step > 0) + ' cases with a dated trial, ' +
      n(d => d.step >= 2) + ' later reported operation and ' + n(d => d.step === 3) +
      ' then reported an extension. Latest report below prior operation: ' + n(d => d.lower) +
      '. No dated status: ' + n(d => d.latest === 'Unknown') + '.';
  }
  var params = function () { return new URLSearchParams(location.search); };
  var save = function () {
    var p = params();
    KEYS.forEach(function (k) { var v = (form.elements[k].value || '').trim(); if (v) p.set(k, v); else p.delete(k); });
    var q = p.toString();
    try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); } catch (e) { /* sandboxed */ }
  };
  var apply = function () {
    var q = (form.elements.q.value || '').toLowerCase().trim();
    var st = form.elements.status.value, se = form.elements.sector.value, co = form.elements.country.value, rv = form.elements.review.value;
    var shown = 0;
    const matches = [];
    items.forEach(function (el) {
      var ok = (!q || el.getAttribute('data-text').indexOf(q) >= 0)
        && (!st || (st === 'dated' ? el.getAttribute('data-status') !== 'undated' : el.getAttribute('data-status') === st))
        && (!se || el.getAttribute('data-sector').split('|').indexOf(se) >= 0)
        && (!co || el.getAttribute('data-country').split('|').indexOf(co) >= 0)
        && (!rv || (el.getAttribute('data-review') || 'none') === rv);
      if (ok && panel) {
        const d = index[el.id];
        const rows = d.rows.filter(r => (!co || r[4].includes(co)) &&
          (!form.elements.task.value || r[5] === form.elements.task.value) && (!se || r[6] === se));
        ok = rows.length > 0 && (!form.elements.robotType.value || d.types.includes(form.elements.robotType.value));
        if (ok) matches.push([el,d,rows]);
      }
      el.hidden = !ok;
      if (ok) shown += 1;
    });
    var any = KEYS.some(function (k) { return form.elements[k].value; });
    count.textContent = any ? shown + ' of ' + items.length + ' cases match.' : 'All ' + items.length + ' cases.';
    empty.hidden = shown > 0;
    if (panel) compare(matches);
  };
  var p = params();
  KEYS.forEach(function (k) { if (p.get(k)) form.elements[k].value = p.get(k); });
  form.hidden = false;
  form.addEventListener('input', function () { save(); apply(); });
  form.addEventListener('change', function () { save(); apply(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.addEventListener('reset', function () { setTimeout(function () { save(); apply(); }, 0); });
  window.addEventListener('popstate', function () { var x = params(); KEYS.forEach(function (k) { form.elements[k].value = x.get(k) || ''; }); apply(); });
  apply();
}());

(function () {
  'use strict';
  var box = document.getElementById('rn-model');
  if (!box) return;
  var delay = box.querySelector('#rn-delay'), quality = box.querySelector('#rn-quality');
  function show() {
    var seconds = Number(delay.value), pct = Number(quality.value);
    var accepted = 18 * 3600 * (pct / 100) / (3600 / 95 + seconds);
    box.querySelector('#rn-seconds').value = seconds.toFixed(1) + ' s';
    box.querySelector('#rn-pct').value = pct + '%';
    box.querySelector('#rn-result').textContent = 'Scenario: ' +
      accepted.toLocaleString('en-US', {maximumFractionDigits: 1}) + ' usable napkins per shift, ' +
      Math.abs(accepted - 1500).toFixed(1) + (accepted >= 1500 ? ' above' : ' below') + ' the target.';
  }
  box.addEventListener('input', show);
  box.querySelector('#rn-try').onclick = function () { delay.value = '3'; show(); };
  box.querySelector('#rn-reset').onclick = function () { delay.value = '0'; quality.value = '93'; show(); };
  show();
  box.hidden = false;
}());
