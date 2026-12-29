// Integrators directory filters (/integrators/, 24 Nov 2026). The page is complete without this script: it only shows
// the filter form and hides the providers that do not match. Filters live in the address (?role=...&q=...), so a
// filtered view can be shared, reloaded or reached with the back button. The comparison table follows the same filters.
(() => {
  const form = document.getElementById('if');
  if (!form) return;
  const cards = [...document.querySelectorAll('.ip[data-id]')];
  const rows = [...document.querySelectorAll('.cmp-t tr[data-id]')];
  const count = document.getElementById('if-count');
  const empty = document.getElementById('if-empty');
  const total = cards.length;
  const lists = [...new Set([...document.querySelectorAll('ul[data-list]')].map((u) => u.dataset.list))];
  const ALL_KEYS = { insight: 'intel', role: 'roles', service: 'services', task: 'tasks', delivery: 'delivery', platform: 'platforms', sector: 'sectors', territory: 'territories', evidence: 'group' };
  // Task and delivery filters exist only once linked evidence is published.
  const KEYS = Object.fromEntries(Object.entries(ALL_KEYS).filter(([k]) => form.elements[k]));
  // Project filters (23 Dec 2026): country and stage of a project dossier, read together. Each provider carries one
  // `<country>~<stage>` token per dossier and country (data-pjs); both filters must hold for the same token.
  const PKEYS = ['pcountry', 'pstage'].filter((k) => form.elements[k]);
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  for (const el of cards) el.dataset.qn = norm(el.dataset.q);

  const read = () => {
    const f = { q: norm(form.q.value), counted: form.counted.checked };
    for (const k of Object.keys(KEYS)) f[k] = form[k].value;
    for (const k of PKEYS) f[k] = form[k].value;
    f.psite = form.psite?.value.trim() || "";
    return f;
  };
  const projectOn = (f) => Boolean(f.pcountry || f.pstage || f.psite);
  const tokenOk = (c, s, f) => (!f.pcountry || c.split(' ').includes(f.pcountry)) && (!f.pstage || s === f.pstage);
  const locations = new WeakMap();
  const sites = (el) => {
    if (!locations.has(el)) locations.set(el, JSON.parse(el.dataset.sites || '[]'));
    return locations.get(el);
  };
  const siteMatch = ([countries, stage, places], f) => tokenOk(countries, stage, f) &&
    (!f.psite || (norm(f.psite) && places.some(([country, place]) =>
      (!f.pcountry || country === f.pcountry) && norm(place).includes(norm(f.psite)))));
  const projectMatch = (el, f) => f.psite ? sites(el).some(s => siteMatch(s, f)) : (el.dataset.pjs || '').split(' ').filter(Boolean).some((t) => { const [c, s] = t.split('~'); return tokenOk(c, s, f); });
  // On a card, list the dossiers that match; the list stays hidden when no project filter is set.
  const showMatches = (card, f) => {
    const box = card.querySelector('[data-pjm]');
    if (!box) return;
    const on = projectOn(f) && !card.hidden;
    box.hidden = !on;
    if (on) box.querySelectorAll('li').forEach((li,i) => { li.hidden = !siteMatch(sites(card)[i],f); });
  };
  const matches = (el, f) => {
    if (f.counted && el.dataset.status !== 'humanoid') return false;
    if (projectOn(f) && !projectMatch(el, f)) return false;
    for (const [k, attr] of Object.entries(KEYS)) {
      if (!f[k]) continue;
      const vals = (el.dataset[attr] || '').split(' ');
      if (!vals.includes(f[k])) return false;
    }
    if (f.q) {
      const hay = el.dataset.qn ?? norm(el.dataset.q);
      if (!f.q.split(' ').every((w) => hay.includes(w))) return false;
    }
    return true;
  };
  const toUrl = (f) => {
    const p = new URLSearchParams();
    if (f.q) p.set('q', form.q.value.trim());
    for (const k of Object.keys(KEYS)) if (f[k]) p.set(k, f[k]);
    for (const k of PKEYS) if (f[k]) p.set(k, f[k]);
    if (f.psite) p.set("psite", f.psite);
    if (f.counted) p.set('counted', '1');
    const cmp = new URLSearchParams(location.search).get('cmp');
    if (cmp) p.set('cmp', cmp);
    const s = p.toString();
    return `${location.pathname}${s ? `?${s}` : ''}${location.hash}`;
  };
  // Share the directory's site match and selection, including URL and browser history.
  function createBoard(panel) {
    const list = panel.querySelector('#ii-results');
    const entries = Array.from(list.children);
    const byId = new Map(cards.map(c => [c.dataset.id, c]));
    const stats = panel.querySelectorAll('[data-stat]');
    const order = panel.querySelector('#ii-sort');
    const prev = panel.querySelector('#ii-prev'), next = panel.querySelector('#ii-next');
    const range = panel.querySelector('#ii-range');
    const size = 6;
    let page = 0, visible = [];
    function render() {
      const start = page * size;
      const slice = visible.slice(start, start + size);
      for (const row of entries) row.hidden = true;
      for (const row of slice) { row.hidden = false; list.append(row); }
      prev.disabled = page === 0;
      next.disabled = start + size >= visible.length;
      range.textContent = visible.length ? (start+1)+'–'+(start+slice.length)+' of '+visible.length : 'No matches';
    }
    function filter(f) {
      page = 0;
      let people = 0;
      const work = new Set(), contexts = new Set();
      visible = entries.filter(row => {
        const card = byId.get(row.dataset.provider);
        if (!card || card.hidden) return false;
        people += Number(row.dataset.people);
        for (const token of row.dataset.contexts.split(' ').filter(Boolean)) {
          const [kind, id] = token.split(':');
          if (!['operator','testimonial','user','external'].includes(f.insight) || kind === f.insight) contexts.add(id);
        }
        let count = 0;
        row.querySelectorAll('[data-work]').forEach((span,i) => {
          span.hidden = projectOn(f) && !siteMatch(sites(card)[i], f);
          if (!span.hidden) { work.add(span.dataset.work); count++; }
        });
        row.dataset.matches = count;
        return true;
      });
      [visible.length, work.size, people, contexts.size].forEach((n,i) => {stats[i].textContent=String(n);});
      const name = row => row.querySelector('.ii-provider').textContent;
      if (order.value==='name') visible.sort((a,b)=>name(a).localeCompare(name(b),'en'));
      if (order.value==='projects') visible.sort((a,b)=>Number(b.dataset.matches)-Number(a.dataset.matches));
      if (order.value==='published') visible.sort((a,b)=>b.dataset.published.localeCompare(a.dataset.published));
      if (order.value==='date') visible.sort((a,b)=>b.dataset.reviewed.localeCompare(a.dataset.reviewed));
      panel.hidden = false;
      const nav = document.getElementById('ii-nav');
      if (nav) nav.hidden = false;
      render();
    }
    prev.addEventListener('click',()=>{ if (page>0) {page--; render();} });
    next.addEventListener('click',()=>{ if (!next.disabled) {page++; render();} });
    order.addEventListener('change',()=>filter(read()));
    list.addEventListener('click',ev=>{
      const button=ev.target.closest('.ii-select');
      if (button) byId.get(button.parentElement.dataset.provider)?.querySelector('.ip-cmp-in')?.click();
    });
    function sync(ids) {
      for (const row of entries) {
        const yes = ids.includes(row.dataset.provider);
        const button = row.querySelector('.ii-select');
        button.setAttribute('aria-pressed',String(yes));
        button.textContent = yes ? 'Selected' : 'Compare';
        button.disabled = !yes && ids.length>=3;
      }
    }
    return { filter, sync };
  }
  const panel = document.getElementById('intelligence');
  const board = panel ? createBoard(panel) : null;

  const apply = (push) => {
    const f = read();
    let shown = 0;
    for (const el of cards) { const ok = matches(el, f); el.hidden = !ok; if (ok) shown += 1; showMatches(el, f); }
    for (const tr of rows) tr.hidden = !matches(tr, f);
    for (const list of lists) {
      const any = cards.some((el) => !el.hidden && el.closest(`ul[data-list="${list}"]`));
      for (const el of document.querySelectorAll(`[data-list="${list}"]`)) el.hidden = !any;
    }
    for (const sep of document.querySelectorAll('.cmp-others')) sep.hidden = !rows.some((tr) => !tr.hidden && sep.contains(tr));
    const active = f.q || f.counted || Object.keys(KEYS).some((k) => f[k]) || projectOn(f);
    count.textContent = active ? `Showing ${shown} of ${total} providers${projectOn(f) ? ' with matching projects' : ''}` : `${total} providers`;
    empty.hidden = shown > 0;
    board?.filter(f);
    const url = toUrl(f);
    if (url !== `${location.pathname}${location.search}${location.hash}`) history[push ? 'pushState' : 'replaceState'](null, '', url);
  };
  const fromUrl = () => {
    const p = new URLSearchParams(location.search);
    if (form.psite) form.psite.value = p.get('psite') || '';
    form.q.value = p.get('q') || '';
    for (const k of [...Object.keys(KEYS), ...PKEYS]) {
      const v = p.get(k) || '';
      form[k].value = [...form[k].options].some((o) => o.value === v) ? v : '';
    }
    form.counted.checked = p.get('counted') === '1';
  };
  const clear = () => { form.reset(); apply(true); form.q.focus(); };

  form.hidden = false;
  fromUrl();
  apply(false);
  let t = null;
  form.q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => apply(false), 120); });
  form.psite?.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => apply(false), 120); });
  form.addEventListener('change', (e) => { if (e.target !== form.psite && e.target !== form.q) apply(true); });
  form.addEventListener('submit', (e) => { e.preventDefault(); apply(true); });
  for (const b of document.querySelectorAll('.if-clear')) b.addEventListener('click', clear);
  let onPop = () => {};
  window.addEventListener('popstate', () => { fromUrl(); apply(false); onPop(); });

  // ---- compare up to three
  const MAX = 3;
  const boxes = [...document.querySelectorAll('.ip-cmp-in')];
  const tray = document.getElementById('cmp-tray');
  const chosenList = document.getElementById('cmp-chosen');
  const status = document.getElementById('cmp-status');
  const out = document.getElementById('cmp-out');
  const emptyNote = document.getElementById('cmp-empty');
  const crit = JSON.parse(document.getElementById('cmp-criteria')?.textContent || '[]');
  const tpl = new Map([...document.querySelectorAll('template[data-cmp]')].map((t) => [t.dataset.cmp, t]));
  if (!boxes.length || !tray || !out) return;
  let chosen = [];
  const say = (msg) => { status.textContent = ''; setTimeout(() => { status.textContent = msg; }, 30); };
  const nameOf = (id) => tpl.get(id)?.dataset.name || id;
  const readCmp = () => {
    chosen = (new URLSearchParams(location.search).get('cmp') || '').split(',').filter((id) => tpl.has(id)).filter((id, i, a) => a.indexOf(id) === i).slice(0, MAX);
  };
  const writeCmp = () => {
    const p = new URLSearchParams(location.search);
    if (chosen.length) p.set('cmp', chosen.join(',')); else p.delete('cmp');
    const s = p.toString();
    history.replaceState(null, '', `${location.pathname}${s ? `?${s}` : ''}${location.hash}`);
  };
  const el = (tag, attrs = {}, text) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text !== undefined) e.textContent = text; return e; };
  function renderCmp() {
    for (const b of boxes) b.checked = chosen.includes(b.value);
    tray.hidden = false;
    board?.sync(chosen);
    chosenList.replaceChildren(...chosen.map((id) => {
      const li = el('li');
      li.append(el('span', {}, nameOf(id)));
      const rm = el('button', { type: 'button', class: 'cmp-rm', 'data-id': id, 'aria-label': `Remove ${nameOf(id)} from the comparison` }, 'Remove');
      li.append(rm);
      return li;
    }));
    document.getElementById('cmp-go').hidden = chosen.length < 2;
    document.getElementById('cmp-clear').hidden = !chosen.length;
    emptyNote.textContent = chosen.length ? '' : 'Tick Compare on up to three providers in the directory above to see them side by side.';
    emptyNote.hidden = Boolean(chosen.length);
    if (!chosen.length) { out.replaceChildren(); return; }
    const table = el('table', { class: 'cmp-sel' });
    const cap = el('caption', { class: 'sr' }, `Comparison of ${chosen.map(nameOf).join(', ')}: evidence and unknowns per criterion, no score`);
    const head = el('tr');
    head.append(el('th', { scope: 'col' }, 'Criterion'));
    for (const id of chosen) {
      const th = el('th', { scope: 'col' });
      const href = tpl.get(id).dataset.href;
      if (href) { const a = el('a', { href: `${href}#integrator` }, nameOf(id)); th.append(a); } else th.textContent = nameOf(id);
      head.append(th);
    }
    const thead = el('thead'); thead.append(head);
    const tbody = el('tbody');
    for (const c of crit) {
      const tr = el('tr');
      const th = el('th', { scope: 'row' });
      th.append(el('span', { class: 'cmp-cl' }, c.label), el('span', { class: 'cmp-hint' }, c.hint));
      tr.append(th);
      for (const id of chosen) {
        const td = el('td', { 'data-p': nameOf(id) });
        const cell = tpl.get(id).content.querySelector(`[data-c="${c.id}"]`);
        if (cell) td.append(...[...cell.cloneNode(true).childNodes]);
        tr.append(td);
      }
      tbody.append(tr);
    }
    table.append(cap, thead, tbody);
    const wrap = el('div', { class: 'cmp-sel-wrap', role: 'region', 'aria-label': 'Selected providers compared', tabindex: '0' });
    wrap.append(table);
    const note = el('p', { class: 'fine-n' }, chosen.length === 1 ? 'Add one or two more providers to compare.' : 'No score and no ranking: read each row against your task, site and platform.');
    out.replaceChildren(wrap, note);
  }
  for (const li of document.querySelectorAll('.ip-cmp')) li.hidden = false;
  onPop = () => { readCmp(); renderCmp(); };
  readCmp();
  renderCmp();
  document.addEventListener('change', (e) => {
    const b = e.target.closest?.('.ip-cmp-in');
    if (!b) return;
    if (b.checked) {
      if (chosen.length >= MAX) { b.checked = false; say(`You can compare up to ${MAX} providers. Remove one before adding ${nameOf(b.value)}.`); return; }
      chosen.push(b.value);
      say(`${nameOf(b.value)} added: ${chosen.length} of ${MAX} selected.`);
    } else {
      chosen = chosen.filter((id) => id !== b.value);
      say(`${nameOf(b.value)} removed: ${chosen.length} of ${MAX} selected.`);
    }
    writeCmp(); renderCmp();
  });
  chosenList.addEventListener('click', (e) => {
    const b = e.target.closest('.cmp-rm');
    if (!b) return;
    const id = b.dataset.id;
    chosen = chosen.filter((x) => x !== id);
    say(`${nameOf(id)} removed: ${chosen.length} of ${MAX} selected.`);
    writeCmp(); renderCmp();
    (chosenList.querySelector('.cmp-rm') || document.querySelector(`.ip-cmp-in[value="${CSS.escape(id)}"]`))?.focus();
  });
  document.getElementById('cmp-clear').addEventListener('click', () => {
    chosen = []; writeCmp(); renderCmp(); say('Comparison cleared.');
    boxes.find((b) => !b.closest('.ip').hidden)?.focus();
  });
  document.getElementById('cmp-go').addEventListener('click', () => { setTimeout(() => out.focus(), 0); });
})();

// Separate editorial research. No directory counts, comparison state or URL changes.
;(() => {
  const root = document.querySelector('#project-research');
  if (!root) return;
  const get = id => root.querySelector('#ir-' + id);
  const view = get('view'), country = get('country'), stage = get('stage'), query = get('q');
  const normal = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const items = Array.from(root.querySelectorAll('.ir-item'), el => ({el, text:normal(el.textContent)}));
  const size = 6;
  let page = 0;
  function show(n) {
    const projects = view.value === 'projects';
    stage.closest('label').hidden = !projects;
    const words = normal(query.value).split(/\s+/);
    const matches = items.filter(({el, text}) =>
      !!el.dataset.stage === projects && (!country.value || country.value === el.dataset.country) &&
      (!projects || !stage.value || stage.value === el.dataset.stage) && words.every(w=>text.includes(w)));
    page = Math.max(0, Math.min(n, Math.ceil(matches.length/size)-1));
    const first = page*size, last = Math.min(matches.length, first+size);
    const visible = new Set(matches.slice(first,last));
    for (const item of items) {
      item.el.hidden = !visible.has(item);
      if (item.el.hidden) item.el.open = false;
    }
    get('range').textContent = matches.length ? (first+1)+'–'+last+' of '+matches.length+' '+view.value.replace('providers','organisations') : 'No matches. Try another location or reset.';
    get('prev').disabled = page === 0;
    get('next').disabled = last === matches.length;
  }
  function reset(term) {
    view.value = 'projects';
    query.value = term;
    stage.value = country.value = '';
    show(0);
  }
  for (const control of [view,query,country,stage]) control.addEventListener('input',()=>show(0));
  get('clear').onclick = () => reset('');
  get('prev').onclick = () => show(page-1);
  get('next').onclick = () => show(page+1);
  for (const button of root.querySelectorAll('[data-related]')) {
    button.hidden = false;
    button.onclick = () => { reset(button.dataset.related); query.focus(); };
  }
  if (!items.some(i=>i.el.dataset.stage)) view.value = 'providers';
  show(0);
  for (const el of root.querySelectorAll('.ir-filters,.ir-pager')) el.hidden = false;
})();
