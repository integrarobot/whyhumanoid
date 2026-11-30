// Software explorer filters (/software/, 30 Nov 2026). The page is complete without this script: it only shows the filter
// form and hides the entries that do not match. Filters combine (an entry shows when it matches all of them) and live in
// the address (?task=...&type=...&q=...), so a task link, a filtered view, a reload and the back button all work.
(() => {
  const form = document.getElementById('sf');
  if (!form) return;
  const rows = [...document.querySelectorAll('tr[data-key]')];
  const count = document.getElementById('sf-count');
  const empty = document.getElementById('sf-empty');
  // Counts are of entries (identities): a row and its membership in a second list count once, whichever is visible.
  const total = new Set(rows.map((r) => r.dataset.identity)).size;
  // Each filter: the form field and the data attribute it reads (space-separated values).
  const KEYS = { task: 'tasks', type: 'types', access: 'access', robot: 'robots', evidence: 'evidence' };
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  for (const el of rows) el.dataset.qn = norm(el.dataset.q);

  const read = () => {
    const f = { q: norm(form.q.value) };
    for (const k of Object.keys(KEYS)) f[k] = form[k].value;
    return f;
  };
  const matches = (el, f) => {
    for (const [k, attr] of Object.entries(KEYS)) {
      if (!f[k]) continue;
      if (!(el.dataset[attr] || '').split(' ').includes(f[k])) return false;
    }
    // Robot and evidence together: one and the same documented relation must hold both (not G1's demo for H1-2).
    if (f.robot && f.evidence && !(el.dataset.pairs || '').split(' ').includes(`${f.robot}:${f.evidence}`)) return false;
    if (f.q && !f.q.split(' ').every((w) => el.dataset.qn.includes(w))) return false;
    return true;
  };
  const toUrl = (f) => {
    const p = new URLSearchParams();
    if (f.q) p.set('q', form.q.value.trim());
    for (const k of Object.keys(KEYS)) if (f[k]) p.set(k, f[k]);
    const s = p.toString();
    return `${location.pathname}${s ? `?${s}` : ''}${location.hash}`;
  };
  const apply = (push) => {
    const f = read();
    const visible = new Set();
    for (const el of rows) {
      const ok = matches(el, f);
      el.hidden = !ok;
      if (ok) visible.add(el.dataset.identity);
    }
    const shown = visible.size;
    for (const list of ['software', 'world_model']) {
      const any = rows.some((el) => !el.hidden && el.dataset.list === list);
      for (const el of document.querySelectorAll(`[data-list-h="${list}"], [data-list-t="${list}"]`)) (el.closest('.sw-scroll') || el).hidden = !any;
    }
    const active = f.q || Object.keys(KEYS).some((k) => f[k]);
    count.textContent = active ? `Showing ${shown} of ${total} entries` : `${total} entries`;
    empty.hidden = rows.some((el) => !el.hidden);
    const url = toUrl(f);
    if (url !== `${location.pathname}${location.search}${location.hash}`) history[push ? 'pushState' : 'replaceState'](null, '', url);
  };
  const fromUrl = () => {
    const p = new URLSearchParams(location.search);
    form.q.value = p.get('q') || '';
    for (const k of Object.keys(KEYS)) {
      const v = p.get(k) || '';
      form[k].value = [...form[k].options].some((o) => o.value === v) ? v : '';
    }
  };
  // form.reset() fires the reset event; the fields take their default values after it, so the filter runs next tick.
  const reset = () => form.reset();

  form.hidden = false;
  fromUrl();
  apply(false);
  let t = null;
  form.q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => apply(false), 120); });
  form.addEventListener('change', (e) => { if (e.target !== form.q) apply(true); });
  form.addEventListener('submit', (e) => { e.preventDefault(); apply(true); });
  form.addEventListener('reset', () => setTimeout(() => { apply(true); form.q.focus(); }, 0));
  for (const b of document.querySelectorAll('[data-sf-clear]')) b.addEventListener('click', reset);
  // Task cards are ordinary links to ?task=...#explore: on this page they filter in place.
  for (const a of document.querySelectorAll('.sw-task a')) {
    a.addEventListener('click', (e) => {
      const u = new URL(a.href, location.href);
      if (u.pathname !== location.pathname) return;
      e.preventDefault();
      history.pushState(null, '', `${u.pathname}${u.search}#explore`);
      fromUrl();
      apply(false);
      document.getElementById('explore').scrollIntoView();
      form.q.focus({ preventScroll: true });
    });
  }
  window.addEventListener('popstate', () => { fromUrl(); apply(false); });
})();
