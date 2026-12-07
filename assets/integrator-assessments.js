// Integrator evidence review filters (/integrators/evidence-review/). Progressive enhancement only: the page is complete
// without JavaScript. Filters hide providers, criteria and records; they never reorder, score or rank anything.
(() => {
  const form = document.getElementById('ar-filters');
  if (!form) return;
  form.hidden = false;
  const $ = (id) => document.getElementById(id);
  const sel = { provider: $('ar-provider'), criterion: $('ar-criterion'), coverage: $('ar-coverage'), group: $('ar-group') };
  const sections = [...document.querySelectorAll('section.ar-provider')];
  const rows = [...document.querySelectorAll('.ar-matrix tbody tr')];
  const heads = [...document.querySelectorAll('.ar-matrix thead th[data-criterion]')];
  const groupOf = new Map(sections.map((s) => [s.dataset.provider, s.dataset.group]));
  function apply() {
    const f = Object.fromEntries(Object.entries(sel).map(([k, el]) => [k, el.value]));
    let shown = 0; let records = 0;
    const providerOk = (id) => (!f.provider || f.provider === id) && (!f.group || groupOf.get(id) === f.group);
    const recOk = (el) => (!f.criterion || el.dataset.criterion === f.criterion) && (!f.coverage || el.dataset.coverage === f.coverage);
    for (const s of sections) {
      let any = false;
      for (const d of s.querySelectorAll('details.ar-rec')) { const ok = providerOk(s.dataset.provider) && recOk(d); d.hidden = !ok; if (ok) { any = true; records += 1; } }
      s.hidden = !any; if (any) shown += 1;
    }
    for (const r of rows) {
      let any = false;
      for (const td of r.querySelectorAll('td')) { const critOk = !f.criterion || td.dataset.criterion === f.criterion; td.hidden = !critOk; if (critOk && recOk(td)) any = true; td.classList.toggle('ar-dim', critOk && !recOk(td)); }
      r.hidden = !(providerOk(r.dataset.provider) && any);
    }
    for (const th of heads) th.hidden = Boolean(f.criterion) && th.dataset.criterion !== f.criterion;
    $('ar-count').textContent = `${shown} provider${shown === 1 ? '' : 's'}, ${records} record${records === 1 ? '' : 's'} shown.`;
  }
  for (const el of Object.values(sel)) el.addEventListener('change', apply);
  $('ar-open').addEventListener('click', () => { for (const d of document.querySelectorAll('section.ar-provider:not([hidden]) details.ar-rec:not([hidden])')) d.open = true; });
  // Same-page navigation: a link or direct fragment to a provider, record or cited excerpt reveals its target (clearing
  // only the filters that hide it) and opens its record, on every click, including a click on the current fragment.
  const targetOf = (hash) => {
    if (!hash || hash.length < 2) return null;
    let id = hash.slice(1);
    try { id = decodeURIComponent(id); } catch { /* keep the raw fragment */ }
    const el = document.getElementById(id);
    return el && el.closest('.integrator-review') ? el : null;
  };
  const hiddenNow = (el) => Boolean(el.closest('[hidden]'));
  function reveal(el) {
    const s = el.closest('section.ar-provider');
    const d = el.closest('details.ar-rec');
    if (s && hiddenNow(el)) {
      if (sel.provider.value && sel.provider.value !== s.dataset.provider) sel.provider.value = '';
      if (sel.group.value && sel.group.value !== s.dataset.group) sel.group.value = '';
      if (d) {
        if (sel.criterion.value && sel.criterion.value !== d.dataset.criterion) sel.criterion.value = '';
        if (sel.coverage.value && sel.coverage.value !== d.dataset.coverage) sel.coverage.value = '';
      }
      apply();
      if (hiddenNow(el)) { sel.criterion.value = ''; sel.coverage.value = ''; apply(); }
    }
    if (d) d.open = true;
    return el;
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const el = targetOf(a.getAttribute('href'));
    if (!el) return;
    reveal(el);
    // Same fragment: the browser fires no hashchange, so scroll explicitly.
    if (a.getAttribute('href') === location.hash) { e.preventDefault(); el.scrollIntoView(); }
  });
  const openHash = (scroll) => { const el = targetOf(location.hash); if (el) { reveal(el); if (scroll) el.scrollIntoView(); } };
  window.addEventListener('hashchange', () => openHash(false));
  apply(); openHash(true);
})();
