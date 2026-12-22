// The two original tables remain complete and visible without scripts.
(() => {
  const form = document.getElementById('ora-filter');
  if (!form) return;
  const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const fields = ['q', 'list', 'coverage'].map(k => form.elements.namedItem(k));
  const [query, list, coverage] = fields;
  const groups = Array.from(document.querySelectorAll('.ora-list'), section => ({
    section,
    link: document.querySelector('.ora a[href="#' + section.id + '"]'),
    rows: Array.from(section.querySelectorAll('tbody tr'), row => ({
      row, text: normalize(row.cells[0].textContent + ' ' + row.cells[1].textContent),
      status: row.querySelector('[data-ora]').dataset.ora
    }))
  }));
  function apply(save) {
    const q = normalize(query.value);
    let shown = 0, all = 0;
    for (const {section, rows, link} of groups) {
      let n = 0;
      for (const {row, text, status} of rows) {
        row.hidden = !!((list.value && list.value !== section.dataset.oraKind) ||
          (coverage.value && coverage.value !== status) || !text.includes(q));
        if (!row.hidden) n++;
      }
      link.hidden = section.hidden = !n;
      section.querySelector('h2 .dim').textContent = '(' + (n === rows.length ? n : n + ' of ' + rows.length) + ')';
      all += rows.length;
      shown += n;
    }
    document.getElementById('ora-count').textContent = shown ? shown + ' of ' + all + ' entries' : 'No matches. Reset the filters to see all entries.';
    if (save) {
      const url = new URL(location.href);
      fields.forEach(f => f.value ? url.searchParams.set(f.name, f.value) : url.searchParams.delete(f.name));
      history.replaceState(history.state, '', url);
    }
  }
  function restore() {
    const params = new URLSearchParams(location.search);
    for (const f of fields) {
      f.value = (params.get(f.name) || '').slice(0, 120);
      if (f.selectedIndex === -1) f.selectedIndex = 0;
    }
    apply(false);
  }
  form.addEventListener('input', () => apply(true));
  form.addEventListener('submit', e => { e.preventDefault(); apply(true); });
  form.addEventListener('reset', e => {
    e.preventDefault();
    fields.forEach(f => { f.value = ''; });
    apply(true);
    query.focus();
  });
  window.addEventListener('popstate', restore);
  restore();
  form.hidden = false;
})();
