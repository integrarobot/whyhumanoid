// Components manufacturing evidence: optional filters by maker, location and process. Without JavaScript every
// profile stays listed in its maker group, so this script only hides what does not match.
(() => {
  const form = document.getElementById('cmf-filter');
  if (!form) return;
  const section = document.getElementById('manufacturing');
  const groups = [...section.querySelectorAll('.cmf-maker')];
  const status = document.getElementById('cmf-status');
  const empty = document.getElementById('cmf-empty');
  const total = section.querySelectorAll('.cmf-card').length;
  const apply = () => {
    const f = form.elements;
    const want = { maker: f.namedItem('maker').value, scope: f.namedItem('scope').value };
    const term = f.namedItem('term').value.trim().toLowerCase();
    const active = term || Object.values(want).some(Boolean);
    let shown = 0;
    for (const g of groups) {
      let inGroup = 0;
      for (const card of g.querySelectorAll('.cmf-card')) {
        const ok = card.dataset.term.toLowerCase().includes(term) && Object.entries(want).every(([k, v]) => !v || card.dataset[k] === v);
        card.hidden = !ok;
        if (ok) inGroup += 1;
      }
      g.hidden = inGroup === 0;
      g.open = Boolean(active && inGroup);
      shown += inGroup;
    }
    empty.hidden = shown !== 0;
    status.textContent = active ? `${shown} of ${total} profiles shown` : '';
  };
  form.addEventListener('change', apply);
  form.addEventListener('input', apply);
  form.addEventListener('reset', () => setTimeout(() => {
    for (const g of groups) { g.hidden = false; g.open = false; for (const c of g.querySelectorAll('.cmf-card')) c.hidden = false; }
    empty.hidden = true;
    status.textContent = '';
  }));
  form.addEventListener('submit', (e) => e.preventDefault());
  form.hidden = false;
})();
