/* Field cases (tools/field-cases.mjs): progressive filters for the deployment section of a robot
   profile. Without this script every case, chart and source stays readable. No dependencies; all
   hooks use the data-fc- prefix. */
(function () {
  'use strict';

  var DIMS = ['stage', 'country', 'sector', 'year'];
  var MULTI = { country: true, sector: true };
  var NONE = '__none';
  var STAGE_NAMES = {
    operation: 'Operation reported', pilot: 'Pilot', demo: 'Demonstration',
    plan: 'Plan or announcement', other: 'Other or unclear'
  };

  function all(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }

  function splitKeys(value) {
    return String(value || '').split('|').filter(function (k) { return k !== ''; });
  }

  function setFill(el, pct) {
    if (!el) return;
    var cls = (el.getAttribute('class') || '').replace(/\bfc-p\d+\b/g, '').replace(/\s+/g, ' ').trim();
    el.setAttribute('class', cls + ' fc-p' + pct);
  }

  function share(n, base) {
    if (!base || !n) return 0;
    return Math.max(1, Math.min(100, Math.round((n / base) * 100)));
  }

  function init(root) {
    if (root.getAttribute('data-fc-ready') === '1') return;
    var cards = all(root, '[data-fc-case]').map(function (el) {
      return {
        el: el,
        stage: el.getAttribute('data-fc-stage') || 'other',
        country: splitKeys(el.getAttribute('data-fc-country')),
        sector: splitKeys(el.getAttribute('data-fc-sector')),
        year: el.getAttribute('data-fc-year') || NONE,
        records: parseInt(el.getAttribute('data-fc-records'), 10) || 0
      };
    });
    if (cards.length < 2) return;
    root.setAttribute('data-fc-ready', '1');
    root.classList.add('fc-js');

    var state = { stage: '', country: '', sector: '', year: '' };
    var buttons = all(root, 'button[data-fc-filter]');
    var selects = all(root, 'select[data-fc-select]');
    var resets = all(root, '[data-fc-reset]');
    var status = root.querySelector('[data-fc-status]');
    var none = root.querySelector('[data-fc-none]');
    var tools = root.querySelector('[data-fc-tools]');
    var totals = {};
    all(root, '[data-fc-total]').forEach(function (el) { totals[el.getAttribute('data-fc-total')] = el; });

    function has(card, dim, val) {
      return MULTI[dim] ? card[dim].indexOf(val) !== -1 : card[dim] === val;
    }

    function matches(card, except) {
      for (var i = 0; i < DIMS.length; i += 1) {
        var d = DIMS[i];
        if (d !== except && state[d] && !has(card, d, state[d])) return false;
      }
      return true;
    }

    function labelFor(dim, val) {
      if (dim === 'stage') return STAGE_NAMES[val] || val;
      var sel = root.querySelector('select[data-fc-select="' + dim + '"]');
      if (sel) {
        for (var i = 0; i < sel.options.length; i += 1) {
          if (sel.options[i].value === val) return sel.options[i].getAttribute('data-fc-label') || sel.options[i].text;
        }
      }
      if (val === NONE) return dim === 'year' ? 'Undated' : 'Not recorded';
      return val;
    }

    function update() {
      var visible = cards.filter(function (c) { return matches(c, null); });
      cards.forEach(function (c) { c.el.hidden = visible.indexOf(c) === -1; });

      var records = 0;
      var countries = {};
      var first = '';
      visible.forEach(function (c) {
        records += c.records;
        c.country.forEach(function (k) { if (k !== NONE) countries[k] = true; });
        if (c.year !== NONE && (!first || c.year < first)) first = c.year;
      });
      var nCountries = Object.keys(countries).length;
      if (totals.cases) totals.cases.textContent = String(visible.length);
      if (totals.records) totals.records.textContent = String(records);
      if (totals.countries) totals.countries.textContent = nCountries ? String(nCountries) : '—';
      if (totals.first) totals.first.textContent = first || '—';

      var counts = {};
      var maxima = {};
      var bases = {};
      buttons.forEach(function (b) {
        var dim = b.getAttribute('data-fc-filter');
        var val = b.getAttribute('data-fc-val');
        var pool = cards.filter(function (c) { return matches(c, dim); });
        var n = pool.filter(function (c) { return has(c, dim, val); }).length;
        counts[dim + '\u0000' + val] = n;
        bases[dim] = pool.length;
        maxima[dim] = Math.max(maxima[dim] || 0, n);
      });

      buttons.forEach(function (b) {
        var dim = b.getAttribute('data-fc-filter');
        var val = b.getAttribute('data-fc-val');
        var n = counts[dim + '\u0000' + val];
        var active = state[dim] === val;
        var countEl = b.querySelector('[data-fc-count]');
        if (countEl) countEl.textContent = String(n);
        var pctEl = b.querySelector('[data-fc-pct]');
        if (pctEl) pctEl.textContent = (bases[dim] ? Math.round((n / bases[dim]) * 100) : 0) + '%';
        setFill(b.querySelector('[data-fc-fill]'), share(n, maxima[dim]));
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
        b.classList.toggle('fc-on', active);
        b.classList.toggle('fc-zero', n === 0 && !active);
        b.disabled = n === 0 && !active;
      });

      var stagePool = cards.filter(function (c) { return matches(c, 'stage'); });
      all(root, '[data-fc-seg]').forEach(function (seg) {
        var k = seg.getAttribute('data-fc-seg');
        var n = stagePool.filter(function (c) { return c.stage === k; }).length;
        setFill(seg, share(n, stagePool.length));
        seg.hidden = n === 0;
      });

      selects.forEach(function (sel) {
        var dim = sel.getAttribute('data-fc-select');
        sel.value = state[dim];
        for (var i = 0; i < sel.options.length; i += 1) {
          var opt = sel.options[i];
          if (!opt.value) continue;
          var n = counts[dim + '\u0000' + opt.value];
          if (n === undefined) {
            n = cards.filter(function (c) { return matches(c, dim) && has(c, dim, opt.value); }).length;
          }
          opt.text = (opt.getAttribute('data-fc-label') || opt.value) + ' (' + n + ')';
          opt.disabled = n === 0 && state[dim] !== opt.value;
        }
      });

      var active = DIMS.filter(function (d) { return state[d]; });
      resets.forEach(function (r) { r.disabled = active.length === 0; });
      if (none) none.hidden = visible.length !== 0;

      if (status) {
        var noun = cards.length === 1 ? 'case' : 'cases';
        var text = active.length
          ? 'Showing ' + visible.length + ' of ' + cards.length + ' ' + noun + ': '
            + active.map(function (d) { return labelFor(d, state[d]); }).join(', ') + '.'
          : 'Showing all ' + cards.length + ' ' + noun + '.';
        status.textContent = text;
      }
    }

    buttons.forEach(function (b) {
      if (!b.hasAttribute('data-fc-zero')) b.disabled = false;
      b.addEventListener('click', function () {
        var dim = b.getAttribute('data-fc-filter');
        var val = b.getAttribute('data-fc-val');
        state[dim] = state[dim] === val ? '' : val;
        update();
      });
    });

    selects.forEach(function (sel) {
      sel.addEventListener('change', function () {
        state[sel.getAttribute('data-fc-select')] = sel.value;
        update();
      });
    });

    resets.forEach(function (r) {
      r.addEventListener('click', function () {
        DIMS.forEach(function (d) { state[d] = ''; });
        update();
        if (r.closest('[data-fc-none]') && status) {
          status.setAttribute('tabindex', '-1');
          status.focus();
        }
      });
    });

    if (tools) tools.hidden = false;
    update();
  }

  function start() {
    all(document, '[data-fc-root]').forEach(init);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
