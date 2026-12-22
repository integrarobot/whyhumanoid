// Education (/other-robots/education/): live search across both lists, type and file filters, reset, counts, and a
// selection of up to four open projects to compare. Progressive enhancement: without this script every project and
// entry is listed in full. No dependencies; nothing leaves the browser.
(() => {
  'use strict';
  const root = document.querySelector('[data-edu]');
  if (!root) return;
  const MAX = 4;
  const $ = (s, el = root) => el.querySelector(s);
  const $$ = (s, el = root) => Array.from(el.querySelectorAll(s));
  const norm = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const fmt = (n) => n.toLocaleString('en-GB');

  const form = $('[data-edu-tools]');
  const q = $('[data-edu-q]');
  const cat = $('[data-edu-cat]');
  const opens = $$('[data-edu-open]');
  const count = $('[data-edu-count]');
  const list = $('[data-edu-list]');
  const rows = $$('[data-edu-row]').map((el) => ({ el, q: el.dataset.q || '', cat: el.dataset.cat || '', open: (el.dataset.open || '').split(' ').filter(Boolean) }));
  const arch = $$('[data-edu-arch]').map((el) => ({ el, q: el.dataset.q || '' }));
  const archSec = $('#archive');
  const emptyP = $('[data-edu-empty-projects]');
  const emptyA = $('[data-edu-empty-archive]');
  const bar = $('[data-edu-cmpbar]');
  const barText = $('[data-edu-cmpcount]');
  const btnCompare = $('[data-edu-compare]');
  const btnClear = $('[data-edu-clear]');
  const picks = $$('[data-edu-pick]');
  if (!form || !list) return;

  form.hidden = false;
  $('[data-edu-tip]').hidden = false;

  picks.forEach((p) => { p.closest('label').hidden = false; });

  let comparing = false;
  const picked = () => picks.filter((p) => p.checked).map((p) => p.value);

  function filtersActive() {
    return Boolean(norm(q.value) || cat.value || opens.some((o) => o.checked));
  }

  function apply() {
    const terms = norm(q.value).split(' ').filter(Boolean);
    const needOpen = opens.filter((o) => o.checked).map((o) => o.value);
    const sel = new Set(picked());
    let shownP = 0;
    let shownA = 0;
    for (const r of rows) {
      const ok = comparing
        ? sel.has(r.el.id)
        : terms.every((t) => r.q.includes(t)) && (!cat.value || r.cat === cat.value) && needOpen.every((k) => r.open.includes(k));
      r.el.hidden = !ok;
      r.el.classList.toggle('is-picked', sel.has(r.el.id));
      if (ok) shownP += 1;
    }
    for (const a of arch) {
      const ok = !comparing && terms.every((t) => a.q.includes(t));
      a.el.hidden = !ok;
      if (ok) shownA += 1;
    }
    list.classList.toggle('is-compare', comparing);
    if (archSec) archSec.hidden = comparing;
    if (emptyP) emptyP.hidden = comparing || shownP > 0 || !rows.length;
    if (emptyA) emptyA.hidden = comparing || shownA > 0 || !arch.length;
    if (comparing) {
      count.textContent = `Comparing ${shownP} selected project${shownP === 1 ? '' : 's'}`;
    } else {
      const fp = `${fmt(shownP)} of ${fmt(rows.length)} open project${rows.length === 1 ? '' : 's'}`;
      const fa = `${fmt(shownA)} of ${fmt(arch.length)} educational entr${arch.length === 1 ? 'y' : 'ies'}`;
      count.textContent = filtersActive() ? `Showing ${fp} and ${fa}` : `${fp.replace(/^\S+ of /, '')} and ${fa.replace(/^\S+ of /, '')}`;
    }
  }

  function syncPicks() {
    const n = picked().length;
    bar.hidden = n === 0;
    for (const p of picks) p.closest('[data-edu-row]').classList.toggle('is-picked', p.checked);
    const url = new URL(location.href);
    if (comparing) url.searchParams.set('compare', picked().join(','));
    else url.searchParams.delete('compare');
    if (url.href !== location.href) history.replaceState(null, '', url);
    picks.forEach((p) => { p.disabled = !p.checked && n >= MAX; });
    btnCompare.disabled = n < 2 && !comparing;
    btnClear.disabled = n === 0 && !comparing;
    if (comparing) {
      btnCompare.textContent = 'Show all projects';
      btnCompare.disabled = false;
      barText.textContent = `Comparing ${n} · Share this URL`;
    } else {
      btnCompare.textContent = 'Compare selected';
      barText.textContent = n === 0 ? `Select up to ${MAX} projects to compare` : n >= MAX ? `${n} selected, the maximum` : `${n} selected${n < 2 ? ', choose at least 2' : ''}`;
    }
  }

  function setCompare(on) {
    comparing = on && picked().length > 0;
    syncPicks();
    apply();
    if (comparing) list.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  let frame = 0;
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(apply); };
  q.addEventListener('input', () => { if (comparing) setCompare(false); schedule(); });
  cat.addEventListener('change', () => { if (comparing) setCompare(false); apply(); });
  opens.forEach((o) => o.addEventListener('change', () => { if (comparing) setCompare(false); apply(); }));
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('reset', () => { setTimeout(() => { picks.forEach(p => { p.checked = false; }); setCompare(false); }, 0); });
  $$('[data-edu-reset]').forEach((b) => { if (b.type !== 'reset') b.addEventListener('click', () => { form.reset(); q.focus(); }); });

  picks.forEach((p) => p.addEventListener('change', () => {
    if (comparing && picked().length === 0) { setCompare(false); return; }
    syncPicks();
    if (comparing) apply();
  }));
  btnCompare.addEventListener('click', () => setCompare(!comparing));
  btnClear.addEventListener('click', () => { picks.forEach((p) => { p.checked = false; }); setCompare(false); });

  // A link to #slug must land on a visible project, whatever the filters say.
  function reveal() {
    const id = location.hash.slice(1);
    if (id === 'archive' && comparing) { setCompare(false); archSec.scrollIntoView(); }
    if (!id) return;
    const r = rows.find((x) => x.el.id === id);
    if (r && r.el.hidden) {
      if (comparing) comparing = false;
      form.reset();
      q.value = '';
      cat.value = '';
      opens.forEach((o) => { o.checked = false; });
      syncPicks();
      apply();
      r.el.scrollIntoView({ block: 'start' });
    }
  }
  window.addEventListener('hashchange', reveal);

  const shared = (new URL(location.href).searchParams.get('compare') || '').split(',').slice(0, MAX);
  if (shared.length >= 2) {
    picks.forEach(p => { p.checked = shared.includes(p.value); });
    comparing = picked().length >= 2;
  }
  syncPicks();
  apply();
  reveal();
  if (comparing && !location.hash) list.scrollIntoView({block:'start'});
})();
