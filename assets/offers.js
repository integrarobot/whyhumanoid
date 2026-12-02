// Commercial offers (tools/offers-view.mjs): filters over the listed offers and a comparison through the same-origin
// API (/v1/offers/compare, the service behind the MCP tool compare_offers). Without JavaScript every offer stays listed
// and every offer page is complete; this script only adds the filters and the comparison form.
(function () {
  var cards = Array.prototype.slice.call(document.querySelectorAll('.ofr-card'));
  var filters = document.querySelector('.ofr-filters');
  if (filters) {
    filters.hidden = false;
    var count = filters.querySelector('.ofr-count');
    var apply = function () {
      var f = {};
      Array.prototype.forEach.call(filters.querySelectorAll('select'), function (s) { f[s.name] = s.value; });
      var shown = 0;
      cards.forEach(function (c) {
        var ok = (!f.task || c.dataset.task === f.task) && (!f.modality || c.dataset.modality === f.modality) && (!f.provider || c.dataset.provider === f.provider)
          && (!f.territory || (c.dataset.basis !== 'documented_projects' && c.dataset.territories.split(' ').indexOf(f.territory) !== -1));
        if (ok) { c.removeAttribute('data-hidden'); shown += 1; } else c.setAttribute('data-hidden', '');
      });
      Array.prototype.forEach.call(document.querySelectorAll('.ofr-group'), function (g) { g.hidden = !g.querySelector('.ofr-card:not([data-hidden])'); });
      count.textContent = shown + (shown === 1 ? ' offer' : ' offers') + (f.territory ? ' with that country in their stated territory; offers whose territory is not established are hidden by this filter, not excluded by the provider.' : '');
    };
    filters.addEventListener('change', apply);
    apply();
  }
  var form = document.querySelector('.ofr-compare-form');
  if (!form) return;
  form.hidden = false;
  Array.prototype.forEach.call(document.querySelectorAll('.ofr-pick'), function (p) { p.hidden = false; });
  var out = document.querySelector('.ofr-compare-out');
  var msg = form.querySelector('.ofr-compare-msg');
  var el = function (tag, text) { var e = document.createElement(tag); if (text !== undefined) e.textContent = text; return e; };
  var nice = function (s) { return String(s).replace(/_/g, ' '); };
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var ids = Array.prototype.map.call(document.querySelectorAll('.ofr-pick input:checked'), function (i) { return i.value; });
    if (ids.length < 2 || ids.length > 4) { msg.textContent = 'Pick two to four offers in the lists above.'; return; }
    var q = new URLSearchParams();
    q.set('offers', ids.join(','));
    Array.prototype.forEach.call(form.querySelectorAll('input[name], select[name]'), function (i) { if (i.value) q.set(i.name, i.name === 'territory' ? i.value.toUpperCase() : i.value); });
    msg.textContent = 'Comparing…';
    fetch('/v1/offers/compare?' + q.toString(), { headers: { accept: 'application/json' }, credentials: 'same-origin' }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, b: b }; }); }).then(function (res) {
      out.textContent = '';
      if (!res.ok) { msg.textContent = 'Not compared: ' + nice(res.b.error || 'error') + (res.b.detail ? ' (' + res.b.detail + ')' : ''); return; }
      msg.textContent = '';
      var c = res.b;
      // Readers see offer titles and charge descriptions, never internal off_/ofv_/och_ ids; the API reasons stay as they are.
      var titles = {};
      c.offers.forEach(function (o) { titles[o.offer_id] = o.title; titles[o.offer_version_id] = o.title; });
      var reason = function (r) {
        var i = String(r).indexOf(':');
        if (i === -1) return nice(r);
        var key = r.slice(0, i), rest = r.slice(i + 1);
        if (titles[rest]) return nice(key) + ' (' + titles[rest] + ')';
        return nice(key) + (/^\s/.test(rest) ? ':' + rest : ': ' + nice(rest));
      };
      var subject = function (m) { return m.description || (/^(och|orp|oev|off|ofv)_/.test(m.subject) ? 'a charge' : nice(m.subject)); };
      var v = el('div'); v.className = 'ofr-verdict';
      v.appendChild(el('strong', c.charge_comparability.comparable ? 'Supplier charges comparable for this request.' : 'Supplier charges not comparable for this request.'));
      if (c.charge_comparability.reasons.length) v.appendChild(el('p', 'Why: ' + c.charge_comparability.reasons.map(reason).join('; ') + '.'));
      v.appendChild(el('p', 'Total cost to you: not established. ' + c.decision_comparability.reasons.map(reason).join('; ') + '.'));
      if (c.decision_comparability.notes.length) v.appendChild(el('p', c.decision_comparability.notes.map(reason).join('; ')));
      v.appendChild(el('p', 'Supplier charges are what the provider bills, not your total cost: what you keep doing is listed, never counted as zero. No ranking and no winner.'));
      out.appendChild(v);
      var wrap = el('div'); wrap.className = 'scroll';
      var t = el('table'); t.className = 'ofr-table';
      var head = el('tr'); head.appendChild(el('th', '')); c.offers.forEach(function (o) { var th = el('th'); var a = el('a', o.title); a.href = o.path; th.appendChild(a); th.scope = 'col'; head.appendChild(th); });
      var thead = el('thead'); thead.appendChild(head); t.appendChild(thead);
      var tb = el('tbody');
      var row = function (label, fn) { var tr = el('tr'); var th = el('th', label); th.scope = 'row'; tr.appendChild(th); c.offers.forEach(function (o) { tr.appendChild(el('td', fn(o))); }); tb.appendChild(tr); };
      row('How you get it', function (o) { return o.modality_text; });
      row('Technical fit', function (o) { return nice(o.technical_fit.status) + (o.technical_fit.notes.length ? '; ' + o.technical_fit.notes.map(reason).join(', ') : ''); });
      row('Eligibility', function (o) { return o.commercial_eligibility.notes.map(reason).join('; ') || 'No condition recorded'; });
      row('Operation and handoffs', function (o) { return o.responsibilities.day_to_day_operation.party_role ? nice(o.responsibilities.day_to_day_operation.party_role) : 'not recorded'; });
      row('Owns the robots', function (o) { return o.responsibilities.asset_ownership.party_role ? nice(o.responsibilities.asset_ownership.party_role) : 'not recorded'; });
      row('Validity on ' + c.request.as_of, function (o) { return nice(o.validity); });
      row('Known supplier charges', function (o) { var s = o.economics.supplier_charges; return s.known_components.map(function (k) { return k.description + ': ' + k.currency + ' ' + k.computed.toLocaleString('en-US') + ' (' + k.basis + ')'; }).join('; ') || 'None'; });
      row('Missing', function (o) { return o.economics.supplier_charges.missing.map(function (m) { return subject(m) + ': ' + nice(m.reason); }).join('; ') || 'Nothing for this request'; });
      row('Not counted', function (o) { var s = o.economics.supplier_charges; return s.optional_not_counted.concat(s.refundable_deposits_not_counted).map(function (x) { return x.description || 'refundable deposit'; }).join('; ') || 'None'; });
      row('Supplier charges subtotal', function (o) { var s = o.economics.supplier_charges; return s.subtotal === null ? 'Not shown' : s.currency + ' ' + s.subtotal.toLocaleString('en-US') + ' (' + nice(s.tax_basis) + '; not your total cost)'; });
      row('Costs you keep (not modelled)', function (o) { return o.economics.customer_retained_costs.map(function (r) { return nice(r.activity) + (/excluded/.test(r.inclusion_status || '') ? ' (outside the supplier package)' : ''); }).join(', ') || 'None recorded'; });
      row('Not established', function (o) { return o.economics.responsibilities_not_established.map(function (r) { return nice(r.activity); }).join(', ') || 'None'; });
      t.appendChild(tb); wrap.appendChild(t); out.appendChild(wrap);
    }).catch(function () { msg.textContent = 'The comparison is unavailable right now; the offer pages and the API remain.'; });
  });
})();
