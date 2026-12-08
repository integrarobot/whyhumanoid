// Actuation supply chain pilot (8 Dec 2026): progressive enhancement of a page that is complete without JavaScript.
// One node detail per branch at a time, neighbour highlighting, deep links (#asc_n_..., #asc_b_..., #asc_r_...) and
// reset. Native links stay the controls, so keyboard and screen-reader use work as plain anchors.
(() => {
  const root = document.querySelector('[data-asc]');
  if (!root) return;
  const cards = [...root.querySelectorAll('[data-asc-node]')];
  const details = [...root.querySelectorAll('.asc-detail[data-node]')];
  const tools = root.querySelector('[data-asc-tools]');
  const status = root.querySelector('[data-asc-status]');
  const byNode = new Map(details.map((d) => [d.dataset.node, d]));
  document.documentElement.classList.add('asc-js');
  root.querySelectorAll('[data-asc-hint]').forEach((h) => { h.hidden = false; });
  if (tools) tools.hidden = false;
  const name = (id) => byNode.get(id)?.querySelector('h4')?.textContent ?? id;
  function clear() {
    details.forEach((d) => d.classList.remove('is-on'));
    cards.forEach((c) => { c.removeAttribute('aria-current'); c.classList.remove('is-link'); });
    root.querySelectorAll('[data-asc-hint]').forEach((h) => { h.hidden = false; });
  }
  function select(id, { focus = false, scroll = false, away = false } = {}) {
    const d = byNode.get(id);
    if (!d) return false;
    clear();
    d.classList.add('is-on');
    d.closest('[data-asc-details]')?.querySelector('[data-asc-hint]')?.setAttribute('hidden', '');
    // A node in two branches is described in its first branch; highlight its card in every branch.
    const own = cards.filter((c) => c.dataset.ascNode === id);
    const links = new Set((own[0]?.dataset.links ?? '').split(' ').filter(Boolean));
    own.forEach((c) => c.setAttribute('aria-current', 'true'));
    cards.forEach((c) => { if (links.has(c.dataset.ascNode)) c.classList.add('is-link'); });
    const where = away ? ` Described in the ${d.closest('.asc-branch')?.querySelector(':scope > h3')?.textContent ?? 'other'} branch.` : '';
    if (status) status.textContent = `Selected: ${name(id)}. ${links.size} linked ${links.size === 1 ? 'node' : 'nodes'} marked with a dashed border.${where}`;
    if (scroll) d.scrollIntoView({ block: away ? 'start' : 'nearest' });
    // A tall detail beside a low card can sit with its heading above the viewport or under the site header (the
    // sticky column is pushed up at the end of a long branch): bring the heading in, and only then.
    const h = d.querySelector('h4');
    if (h) {
      const bar = document.querySelector('body > header');
      const top = bar && ['fixed', 'sticky'].includes(getComputedStyle(bar).position) ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
      const r = h.getBoundingClientRect();
      if (r.top < top + 4 || r.bottom > innerHeight) { scrollBy(0, r.top - top - 16); scroll = true; }
    }
    if (focus) h?.focus({ preventScroll: !scroll });
    return true;
  }
  function fromHash({ focus = false } = {}) {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id) { clear(); return; }
    if (byNode.has(id)) { select(id, { focus, scroll: true }); return; }
    const rel = document.getElementById(id);
    const owner = rel?.closest?.('.asc-detail[data-node]');
    if (owner) { select(owner.dataset.node, { scroll: false }); rel.scrollIntoView({ block: 'center' }); }
  }
  root.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-asc-node], a[data-asc-go]');
    if (!a) return;
    const id = a.dataset.ascNode ?? a.dataset.ascGo;
    if (!byNode.has(id) || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    history.replaceState(null, '', `#${id}`);
    // On narrow screens the detail sits below the map: move there. On wide screens it is beside the map, unless the
    // node is described in another branch (a shared node has one detail and one id), so move there too.
    const away = a.closest('.asc-branch') !== byNode.get(id).closest('.asc-branch');
    select(id, { focus: true, scroll: away || !matchMedia('(min-width: 900px)').matches || a.dataset.ascGo !== undefined, away });
  });
  root.querySelector('[data-asc-reset]')?.addEventListener('click', () => {
    clear();
    history.replaceState(null, '', location.pathname + location.search);
    if (status) status.textContent = 'Selection cleared.';
  });
  addEventListener('hashchange', () => fromHash({ focus: true }));
  fromHash();
})();
