(() => {
  const DATA = JSON.parse(document.getElementById('data').textContent);
  const COLS = DATA.cols;
  const CI = {}; COLS.forEach((c, i) => CI[c] = i);
  const F = (m, c) => (m.f[CI[c]] == null ? '' : String(m.f[CI[c]])).trim();
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const MODELS = DATA.models.filter(m => !(DATA.not_robots || []).includes(m.id) && !(DATA.uncertain || []).includes(m.id));
  const PRESENT = DATA.present || {}; // reviewed display name, image and order link per robot (tools/robot-presentation.json)

  // Valores ausentes
  const NA_RE = /^(not\b|to be (confirmed|identified)|same entity|do not add)/i;
  const isNA = v => { v = (v || '').trim(); return !v || NA_RE.test(v); };
  const NA_MAP = [[/^not disclosed/i,'Not disclosed'],[/^not verified/i,'Not verified'],[/^not found/i,'Not found'],[/^not published/i,'Not published'],
    [/^not applicable/i,'Not applicable'],[/^not confirmed/i,'Not confirmed'],[/^not identified/i,'Not identified'],[/^not separately/i,'Not identified'],
    [/^not retrieved/i,'Not retrieved'],[/^to be confirmed/i,'To be confirmed'],[/^to be identified/i,'To be identified']];
  const naLabel = v => { v = (v || '').trim(); if (!v) return 'No data'; for (const [r, l] of NA_MAP) if (r.test(v)) return l; return 'No data'; };
  const val = v => isNA(v) ? `<span class="na" title="${esc(v || 'Not documented')}">${naLabel(v)}</span>` : esc(v);
  const lead = v => { if (isNA(v)) return null; const m = v.match(/^~?\s*(\d+(?:\.\d+)?)/); return m ? m[1] : null; };

  const robotName = m => isNA(m.robot) || m.robot === 'Unnamed' ? 'Undisclosed model' : m.robot;
  const slugOf = m => 'r-' + (m.lab + '-' + robotName(m)).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '-' + m.id;
  MODELS.forEach(m => { m.slug = slugOf(m); const pr = PRESENT[m.id]; m.name = DATA.shortNames?.[m.id] || pr?.name || robotName(m); m.hay = [m.lab, m.name, pr?.name, robotName(m), F(m,'Country'), m.c.join(' '), F(m,'Software'), F(m,'Platform / mobility'), F(m,'Model checked')].join(' ').toLowerCase(); });
  const byId = new Map(MODELS.map(m => [m.id, m]));
  const bySlug = new Map(MODELS.map(m => [m.slug, m]));
  const FEATURED = DATA.homeFeatured.map(item => byId.get(item.id));
  const featuredLabels = new Map(DATA.homeFeatured.map(item => [item.id, item.name]));
  const featuredOrder = new Map(FEATURED.map((m, i) => [m.id, i]));

  // Estado
  const st = { q: '', mob: 'all', country: 'all', ver: 'all', sort: 'featured', sel: null };
  const MOBS = ['Bipedal', 'Wheeled', 'Bipedal or wheeled', 'Torso or arms', 'DIY or open', 'Software or other', 'No data'];

  function match(m) {
    if (st.q) { const terms = st.q.toLowerCase().split(/\s+/).filter(Boolean); if (!terms.every(t => m.hay.includes(t))) return false; }
    if (st.mob !== 'all' && m.mob !== st.mob) return false;
    if (st.country === 'none' && m.c.length) return false;
    if (st.country !== 'all' && st.country !== 'none' && !m.c.includes(st.country)) return false;
    const fc = m.chk.funding === 'checked', sr = m.chk.specs === 'reviewed';
    if (st.ver === 'fund' && !fc) return false;
    if (st.ver === 'spec' && !sr) return false;
    if (st.ver === 'both' && !(fc && sr)) return false;
    if (st.ver === 'pend' && fc && sr) return false;
    return true;
  }
  const collator = new Intl.Collator('en', { sensitivity: 'base' });
  function sorted(list) {
    const a = list.slice();
    const desc = k => (x, y) => (y[k] == null) - (x[k] == null) || (y[k] || 0) - (x[k] || 0) || collator.compare(x.lab, y.lab);
    if (st.sort === 'featured') a.sort((x, y) => featuredOrder.get(x.id) - featuredOrder.get(y.id));
    if (st.sort === 'lab') a.sort((x, y) => collator.compare(x.lab, y.lab) || collator.compare(x.name, y.name));
    if (st.sort === 'h') a.sort(desc('h'));
    if (st.sort === 'w') a.sort(desc('w'));
    if (st.sort === 'y') a.sort(desc('y'));
    if (st.sort === 'row') a.sort((x, y) => x.row - y.row);
    return a;
  }

  // Resumen
  const N = MODELS.length;
  const countries = new Map();
  MODELS.forEach(m => m.c.forEach(c => countries.set(c, (countries.get(c) || 0) + 1)));
  const noCountry = MODELS.filter(m => !m.c.length).length;
  const hw = MODELS.filter(m => m.h && m.w);
  const lastCheck = MODELS.map(m => m.chk.date).filter(Boolean).sort().pop() || DATA.snapshot;
  // Software or AI models recorded in the Humanoids tab are labelled and not counted as robots (25 Nov 2026).
  $('#r-n').textContent = DATA.humanoidSummary.records;
  $('#r-c').textContent = DATA.humanoidSummary.countries;
  $('#r-hw').innerHTML = `${DATA.humanoidSummary.height_mass}<small> of ${N}</small>`;
  $('#r-f').innerHTML = `${DATA.humanoidSummary.funding}<small> of ${N}</small>`;
  $('#r-s').innerHTML = `${DATA.humanoidSummary.specs}<small> of ${N}</small>`;
  // The Height × mass chart left the hero on 23 Nov 2026 (adoption view); height and mass stay on every robot card.
  const rowsTotal = N + DATA.excluded.length;
  if (DATA.access) {
    $('#q-rows').textContent = `Why ${N} records?`;
    $('#a-rows').textContent = `The catalogue counts ${N} identified robot models. Entries whose scope is uncertain are listed separately on the Humanoids page. Source records, software and duplicate identities are not additional robot models.`;
    const note = $('#preview-note');
    note.textContent = `The complete catalogue is free: all ${N} records. This page presents ten selected robots. The subscription adds complete Deployments, the Deployment Planner and authenticated catalogue access for your agents, for ${DATA.access.price}${DATA.access.checkout_open ? '' : '; new subscriptions are temporarily unavailable'}. `;
    if (DATA.access.url) {
      const link = document.createElement('a');
      link.href = DATA.access.url;
      link.rel = 'noopener';
      link.textContent = 'Subscribe: Deployments and Planner';
      note.append(link);
    }
  } else {
    $('#q-rows').textContent = `Why ${N} records and not ${rowsTotal} rows?`;
    $('#a-rows').textContent = `${DATA.excluded.length} rows are excluded because the sheet itself says so: ` + DATA.excluded.map(e => `${e.lab} (row ${e.row}, ${e.reason.split(':')[0].toLowerCase()})`).join(' and ') + '.';
  }
  $('#cty-foot').textContent = `A record with two countries counts in both. ${noCountry} records give no country.`;

  // Reloj y frescura
  const MES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const fmtDate = s => { const [y, mo, d] = s.split('-').map(Number); return `${d} ${MES[mo - 1]} ${y}`; };
  function tick() {
    const d = new Date();
    $('#clock').textContent = d.toISOString().slice(11, 19);
    const days = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.parse(lastCheck + 'T00:00:00Z')) / 864e5);
    $('#age').textContent = `Humanoid records checked up to ${fmtDate(lastCheck)}` + (days >= 0 ? ` · ${days} d ago` : '');
  }
  tick(); setInterval(tick, 1000);

  // Filtros
  const mobCounts = {}; FEATURED.forEach(m => mobCounts[m.mob] = (mobCounts[m.mob] || 0) + 1);
  $('#f-mob').innerHTML = [['all', 'All', FEATURED.length], ...MOBS.filter(k => mobCounts[k]).map(k => [k, k, mobCounts[k]])]
    .map(([k, l, n]) => `<button class="chip" type="button" data-mob="${esc(k)}" aria-pressed="${k === 'all'}">${esc(l)}<span class="n tn">${n}</span></button>`).join('');
  const cList = [...countries.entries()].sort((a, b) => b[1] - a[1] || collator.compare(a[0], b[0]));
  const featuredCountries = new Map();
  FEATURED.forEach(m => m.c.forEach(c => featuredCountries.set(c, (featuredCountries.get(c) || 0) + 1)));
  // Keep the full country choices: the chart can select a country with no featured
  // model, in which case the empty state still links to the complete catalogue.
  $('#f-country').innerHTML = `<option value="all">All (${FEATURED.length})</option>` + cList.map(([c]) => `<option value="${esc(c)}">${esc(c)} (${featuredCountries.get(c) || 0} selected)</option>`).join('') + `<option value="none">No country given (${FEATURED.filter(m => !m.c.length).length})</option>`;

  // Registro
  const mark = (txt, cls, title) => `<i class="st ${cls}" title="${esc(title)}" aria-label="${esc(title)}">${txt}</i>`;
  const fMark = m => m.chk.funding === 'checked' ? mark('F', 'ok', 'Funding checked') : m.chk.funding === 'pending' ? mark('F', 'warn', 'Funding pending verification') : mark('F', 'mute', 'Funding status unknown');
  const sMark = m => m.chk.specs === 'reviewed' ? mark('S', 'ok', 'Specifications reviewed') : m.chk.specs === 'inherited' ? mark('S', 'warn', 'Specifications carried over, not revalidated') : m.chk.specs === 'unpublished' ? mark('S', 'mute', 'Specifications not published') : mark('S', 'mute', 'Specifications status unknown');
  const num = v => v == null ? '<span class="c-num na">·</span>' : `<span class="c-num">${+v.toFixed(1)}</span>`;
  function renderRows() {
    const list = sorted(FEATURED.filter(match));
    $('#rows').innerHTML = list.map(m => {
      const pay = lead(F(m, 'Payload/carry (kg)'));
      const cty = m.c.length ? m.c.join(' / ') : '·';
      const meta = [cty, m.mob, m.h ? `${+m.h.toFixed(1)} cm` : null, m.w ? `${+m.w.toFixed(1)} kg` : null].filter(Boolean).join(' · ');
      return `<div role="listitem"><button class="row grid-cols" type="button" data-id="${m.id}" aria-current="${st.sel === m.id}">
        <span class="c-name"><span class="lab">${esc(m.lab)}</span><span class="rb">${esc(featuredLabels.get(m.id))}</span></span>
        <span class="c-txt">${esc(cty)}</span>
        <span class="c-txt">${esc(m.mob)}</span>
        ${num(m.h)}${num(m.w)}${pay ? `<span class="c-num">${esc(pay)}</span>` : '<span class="c-num na">·</span>'}
        <span class="c-st">${fMark(m)}${sMark(m)}</span>
        <span class="c-meta">${esc(meta)}</span>
      </button></div>`;
    }).join('');
    $('#count').hidden = list.length === FEATURED.length;
    $('#count').textContent = list.length === FEATURED.length ? '' : `${list.length} of ${FEATURED.length} selected robots`;
    $('#empty').hidden = list.length > 0;
    const filtered = st.q || st.mob !== 'all' || st.country !== 'all' || st.ver !== 'all' || st.sort !== 'featured';
    $('#reset').hidden = !filtered;
    $('#q-clear').hidden = !st.q;
    document.querySelectorAll('#f-mob .chip').forEach(b => b.setAttribute('aria-pressed', b.dataset.mob === st.mob));
    document.querySelectorAll('#bars .bar').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === st.country));
    renderChart();
  }

  // Gráfico altura × masa
  const SVGNS = 'http://www.w3.org/2000/svg';
  const G = { W: 560, H: 410, l: 46, r: 14, t: 30, b: 40, x0: 0, x1: 140, y0: 90, y1: 200 };
  const sx = v => G.l + (v - G.x0) / (G.x1 - G.x0) * (G.W - G.l - G.r);
  const sy = v => G.H - G.b - (v - G.y0) / (G.y1 - G.y0) * (G.H - G.t - G.b);
  const groups = new Map();
  hw.forEach(m => { const k = m.h + '|' + m.w; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); });
  function renderChart() {
    const svg = $('#bc');
    if (!svg) return;
    let s = '<g class="ax">';
    for (let v = 100; v <= 200; v += 20) s += `<line x1="${G.l}" x2="${G.W - G.r}" y1="${sy(v)}" y2="${sy(v)}"/><text x="${G.l - 8}" y="${sy(v) + 3.5}" text-anchor="end">${v}</text>`;
    for (let v = 0; v <= 140; v += 20) s += `<line x1="${sx(v)}" x2="${sx(v)}" y1="${G.t}" y2="${G.H - G.b}"/><text x="${sx(v)}" y="${G.H - G.b + 16}" text-anchor="middle">${v}</text>`;
    s += `<line class="base" x1="${G.l}" x2="${G.W - G.r}" y1="${G.H - G.b}" y2="${G.H - G.b}"/>`;
    s += `<text x="${G.W - G.r}" y="${G.H - 6}" text-anchor="end">MASS (KG)</text><text x="${G.l - 8}" y="${G.t - 14}" text-anchor="start">HEIGHT (CM)</text></g>`;
    s += `<g class="band"><rect x="${sx(50)}" y="${sy(190)}" width="${sx(100) - sx(50)}" height="${sy(150) - sy(190)}"/></g>`;
    const order = [...hw].sort((a, b) => match(a) - match(b));
    let sel = null;
    for (const m of order) {
      const on = match(m), isSel = st.sel === m.id;
      if (isSel) { sel = m; continue; }
      s += `<circle class="pt${on ? '' : ' off'}" cx="${sx(m.w).toFixed(1)}" cy="${sy(m.h).toFixed(1)}" r="${on ? 4.5 : 3.5}"/>`;
    }
    if (sel) {
      const x = sx(sel.w), y = sy(sel.h), right = x > G.W * .62;
      const label = sel.name.length > 22 ? sel.name.slice(0, 21) + '…' : sel.name;
      s += `<circle class="ring" cx="${x}" cy="${y}" r="10"/><circle class="pt sel" cx="${x}" cy="${y}" r="5.5"/>`;
      const tx = right ? x - 16 : x + 16, w = label.length * 6.4 + 10;
      s += `<rect class="sel-lbl-bg" x="${right ? tx - w + 5 : tx - 5}" y="${y - 10}" width="${w}" height="18"/><text class="sel-lbl" x="${tx}" y="${y + 3.5}" text-anchor="${right ? 'end' : 'start'}">${esc(label)}</text>`;
    }
    for (const [k, ms] of groups) { const m = ms[0]; s += `<circle class="hit" data-k="${esc(k)}" cx="${sx(m.w)}" cy="${sy(m.h)}" r="10"/>`; }
    svg.innerHTML = s;
  }
  const tip = $('#tip'), wrap = $('#bc-wrap');
  if ($('#bc')) {
  $('#bc').addEventListener('pointermove', e => {
    const t = e.target.closest('.hit');
    if (!t) { tip.hidden = true; return; }
    const ms = groups.get(t.dataset.k), r = wrap.getBoundingClientRect(), cr = t.getBoundingClientRect();
    tip.innerHTML = ms.map(m => `<div class="t-n">${esc(m.name)}</div><div class="t-m">${esc(m.lab)} · ${+m.h.toFixed(1)} cm · ${+m.w.toFixed(1)} kg${match(m) ? '' : ' · outside filter'}</div>`).join('<div style="height:5px"></div>');
    tip.hidden = false;
    const x = cr.left + cr.width / 2 - r.left, y = cr.top - r.top + 4;
    tip.style.left = Math.min(Math.max(x, 120), r.width - 120) + 'px';
    tip.style.top = y + 'px';
  });
  $('#bc').addEventListener('pointerleave', () => tip.hidden = true);
  $('#bc').addEventListener('click', e => {
    const t = e.target.closest('.hit'); if (!t) return;
    const ms = groups.get(t.dataset.k);
    const cur = ms.findIndex(m => m.id === st.sel);
    select(ms[(cur + 1) % ms.length].id, { scroll: true });
  });
  }

  // Países
  const maxC = Math.max(...countries.values());
  $('#bars').innerHTML = cList.map(([c, n]) => `<button class="bar" type="button" data-c="${esc(c)}" aria-pressed="false" aria-label="${esc(c)}: ${n} catalogue models. Filter selected robots"><span class="nm">${esc(c)}</span><span class="tr"><span class="fl" style="width:${(n / maxC * 100).toFixed(1)}%"></span></span><span class="ct">${n}</span></button>`).join('');
  $('#bars').addEventListener('click', e => {
    const b = e.target.closest('.bar'); if (!b) return;
    st.country = st.country === b.dataset.c ? 'all' : b.dataset.c;
    $('#f-country').value = st.country;
    renderRows();
    document.getElementById('humanoids').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });

  // Años
  (function years() {
    const yc = DATA.introductions.by_year;
    const ys = Object.keys(yc).map(Number); const y0 = Math.min(...ys), y1 = Math.max(...ys);
    const W = 520, H = 220, l = 6, r = 6, t = 22, b = 26, n = y1 - y0 + 1, step = (W - l - r) / n, bw = Math.min(26, step * .62);
    const mx = Math.max(...Object.values(yc));
    let s = `<line x1="${l}" x2="${W - r}" y1="${H - b}" y2="${H - b}" stroke="var(--line-2)"/>`;
    for (let y = y0; y <= y1; y++) {
      const cx = l + step * (y - y0) + step / 2, v = yc[y] || 0, h = v / mx * (H - t - b);
      if (v) s += `<path class="col" d="M${cx - bw / 2},${H - b} V${H - b - h + 2} q0,-2 2,-2 H${cx + bw / 2 - 2} q2,0 2,2 V${H - b} Z"><title>${y}: ${v} records</title></path><text class="cn" x="${cx}" y="${H - b - h - 6}" text-anchor="middle">${v}</text>`;
      if ((y - y0) % 3 === 0 || y === y1) s += `<text class="yl" x="${cx}" y="${H - 8}" text-anchor="middle">${y}</text>`;
    }
    $('#years').innerHTML = s;
    const undated = N - DATA.introductions.dated;
    $('#yr-foot').textContent = `Models with a documented introduction date: ${DATA.introductions.dated} of ${N}. The same reviewed dates are used in the chart above; unknown dates and non-release events are excluded.`;
  })();

  // Dossier
  const host = u => { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + (x.pathname.length > 1 ? x.pathname.replace(/\/$/, '') : ''); } catch { return u; } };
  function readout(label, v, unit) {
    if (isNA(v)) return `<div class="ro"><span class="lbl">${label}</span><span class="ro-v na">·</span><span class="ro-n">${naLabel(v)}</span></div>`;
    const m = v.match(/^~?\s*\d+(?:\.\d+)?(?:\s*[–-]\s*\d+(?:\.\d+)?)?/);
    if (m) {
      const rest = v.slice(m[0].length).trim().replace(/^[;,:]\s*/, '');
      return `<div class="ro"><span class="lbl">${label}</span><span class="ro-v">${esc(m[0].replace(/\s+/g, ''))}<small>${unit}</small></span>${rest ? `<span class="ro-n">${esc(rest)}</span>` : ''}</div>`;
    }
    return `<div class="ro"><span class="lbl">${label}</span><span class="ro-v txt">${esc(v)}</span></div>`;
  }
  const kv = rows => {
    const has = rows.filter(r => r[2] === undefined ? true : !isNA(r[2]));
    const miss = rows.filter(r => r[2] !== undefined && isNA(r[2]));
    let h = `<dl class="kv">${has.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}`;
    if (miss.length) h += `<dt>Not recorded</dt><dd class="miss">${miss.map(([k, , raw]) => `${k} <span class="na" title="${esc(raw || 'Not documented')}">${naLabel(raw)}</span>`).join('<br>')}</dd>`;
    return h + '</dl>';
  };
  function logLines(m) {
    const c = m.chk; const out = [];
    const fund = c.funding === 'checked' ? ['ok', 'Checked'] : c.funding === 'pending' ? ['warn', 'Pending'] : ['mute', 'No status'];
    const spec = c.specs === 'reviewed' ? ['ok', 'Reviewed'] : c.specs === 'inherited' ? ['warn', 'Not revalidated'] : c.specs === 'unpublished' ? ['mute', 'Not published'] : ['mute', 'No status'];
    const web = /captured/i.test(c.website) ? ['ok', 'Captured'] : /not retrieved/i.test(c.website) ? ['warn', 'Not retrieved'] : /not identified/i.test(c.website) ? ['crit', 'Not identified'] : ['mute', 'No status'];
    const fs = c.statements.find(s => /funding/i.test(s)) || '·';
    const ss = c.statements.find(s => /specification/i.test(s)) || '·';
    out.push(['01', 'Funding · ' + fs, fund], ['02', 'Specs · ' + ss, spec], ['03', 'Official site · ' + (c.website || '·'), web]);
    return out.map(([k, t, [cls, s]]) => `<div class="lg"><span class="k">${k}</span><span class="t">${esc(t)}</span><span class="s ${cls}">${s}</span></div>`).join('');
  }
  function tagFor(m) {
    const t = [];
    t.push(m.chk.funding === 'checked' ? '<span class="tag ok"><i></i>Funding checked</span>' : '<span class="tag warn"><i></i>Funding pending</span>');
    t.push(m.chk.specs === 'reviewed' ? '<span class="tag ok"><i></i>Specs reviewed</span>' : m.chk.specs === 'inherited' ? '<span class="tag warn"><i></i>Specs not revalidated</span>' : '<span class="tag mute"><i></i>Specs not published</span>');
    t.push(`<span class="tag mute">${esc(m.mob === 'No data' ? 'Platform: no data' : m.mob)}</span>`, `<span class="tag mute">${esc(m.ls === 'No data' ? 'Listing: no data' : m.ls)}</span>`);
    return t.join('');
  }
  // Deployments of this robot (24 Nov 2026): every record that names it, at its public fields only (organisation,
  // country, task category, status, who reports it, source), grouped by case; the detail of each case is in the
  // database app (#robot/<id>) with the data subscription, and on the robot's own page.
  const REL = DATA.relations || { robots: {} };
  const PAGES = DATA.pages || {}; // permanent public pages (tools/build-pages.mjs)
  const DEP_ST = v => { v = String(v || '').toLowerCase(); return v === 'operational' ? ['op', 'In operation'] : v === 'pilot' || v === 'testing' ? ['pilot', 'Pilot or trial'] : v === 'planned' ? ['ann', 'Announced'] : ['unc', 'Unconfirmed']; };
  const ROLE_L = { customer_operator: 'operator or customer', customer_investor: 'customer and investor', technology_partner: 'technology partner or integrator' };
  const REVIEW_L = { customer_confirmed: 'confirmed by the customer or operator', partner_reported: 'reported by a partner', vendor_reported: 'reported by the vendor', media_reported: 'reported by the media', unresolved: 'unresolved' };
  function depSec(m) {
    const list = REL.robots[m.id] || [];
    const app = (DATA.access.app_url || 'https://whyhumanoid.com/app/') + '#robot/' + m.id;
    const groups = new Map();
    list.forEach(r => { if (!groups.has(r.group)) groups.set(r.group, []); groups.get(r.group).push(r); });
    const body = [...groups.values()].map(items => {
      const r = items[0];
      const line = items.some(x => x.level === 'family');
      return `<div class="dep"><div class="dep-h"><b>${esc(r.organization_name || 'Organisation not recorded')}</b> <span class="dim">${esc(ROLE_L[r.organization_role] || 'organisation')}${r.country ? ' · ' + esc(r.country) : ''}</span></div>` +
        (line ? `<div class="dep-n">The record names ${esc([r.robot_model, r.robot_version && !/^not disclosed$/i.test(r.robot_version) ? 'version ' + r.robot_version : 'version not disclosed'].filter(Boolean).join(', '))}: same model line, not necessarily the version described here.</div>` : '') +
        items.map(x => { const [k, l] = DEP_ST(x.operational_status); const u = String(x.source_url || '').match(/https?:\/\/[^\s|,;]+/);
          return `<div class="dep-c"><span class="dst ${k}">${l}</span> <span>${esc(String(x.task_category && x.task_category !== 'unspecified' ? x.task_category : 'Task not specified in the sources').replace(/_/g, ' '))}</span>` +
            `<div class="dep-f">${[x.verification_status ? esc(REVIEW_L[x.verification_status] || String(x.verification_status).replace(/_/g, ' ')) : '',
              (u ? `<a href="${esc(u[0])}" target="_blank" rel="noopener noreferrer">${esc(x.source_publisher || x.source_title || 'Source')} ↗</a>` : esc(x.source_publisher || 'Source') + ' (no URL)') + (x.publication_date ? ', published ' + esc(x.publication_date) : ', publication date not recorded')].filter(Boolean).join(' · ')}</div></div>`; }).join('') + '</div>';
    }).join('');
    const page = PAGES.robots && PAGES.robots[m.id];
    const intro = list.length
      ? `${list.length} deployment record${list.length === 1 ? '' : 's'} ${list.length === 1 ? 'names' : 'name'} this robot or its model line, in ${groups.size} case${groups.size === 1 ? '' : 's'}. Public summary below${page ? `; every case on <a href="${esc(page)}">its page</a>` : ''}.`
      : 'No deployment record names this robot or its model line. The database records only deployments with a public source reviewed by Integrarobot, so this is not evidence that it has none.';
    return `<div class="d-sec" id="d-dep"><span class="lbl">Deployments · public summary</span><p class="dep-i">${intro}</p>${body}` +
      (list.length ? `<a class="dep-cta" href="${esc(app)}">The detail of each case (sites, task descriptions, timelines, metrics, claims and evidence) comes with the data subscription, ${esc(DATA.access.price || 'US$100 per year')} →</a>` : '') +
      (list.length ? '<p class="dep-k">Claims as recorded, not verified facts. Announced means planned or agreed, not evidence of work. Unconfirmed means claimed by a vendor or unresolved.</p>' : '') + '</div>';
  }
  // Full-body cutout and the maker's order link, for robots with reviewed values; an outbound link, no purchase here.
  function presentHtml(m) {
    const pr = PRESENT[m.id]; if (!pr || (!pr.image && !pr.order)) return '';
    const im = pr.image, o = pr.order;
    const fig = im ? `<figure class="d-fig"><picture><source type="image/webp" srcset="${esc(im.src)}"><img src="${esc(im.fallback || im.src)}" width="${+im.width}" height="${+im.height}" alt="${esc(im.alt)}" decoding="async"></picture><figcaption>${esc(im.credit)}</figcaption></figure>` : '';
    const buy = o ? `<p class="d-order"><a class="d-order-btn" href="${esc(o.url)}" target="_blank" rel="noopener noreferrer external">${esc(o.label)}<span class="sr"> on ${esc(m.lab)}'s website (opens in a new tab)</span> <span aria-hidden="true">↗</span></a><span class="d-order-note">${esc(o.note || `On ${m.lab}'s website.`)}</span></p>` : '';
    return `<div class="d-present">${fig}${buy}</div>`;
  }
  function renderDossier(m) {
    const d = $('#dossier');
    if (!m) { d.innerHTML = ''; return; }
    const walk = F(m, 'Walk (km/h)'), run = F(m, 'Run (km/h)');
    const speed = isNA(walk) && isNA(run) ? val(walk) : `Walk: ${val(walk)}<br>Run: ${val(run)}`;
    const soc = [['Web', F(m, 'Web')], ['X', F(m, 'X')], ['LinkedIn', F(m, 'Linkedin')], ['YouTube', F(m, 'Youtube')], ['Careers', F(m, 'Careers')]]
      .filter(([, u]) => /^https?:\/\//.test(u)).map(([l, u]) => `<a class="chip" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${l} ↗</a>`).join('');
    const src = m.chk.urls.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer"><span>${esc(host(u))}</span><b>↗</b></a>`).join('');
    const buyer = F(m, 'Buyer checks');
    const robotPage = PAGES.robots?.[m.id];
    const purchaseLabel = DATA.purchaseShortcuts?.[m.id];
    const cty = m.c.length ? m.c.join(' / ') : 'No country given';
    d.innerHTML = `
      <div class="d-top">
        <div class="d-bar"><span class="lbl">${esc(m.lab)} · ${esc(cty)}</span><button class="d-close" type="button" id="d-close">Close</button></div>
        <h2 class="d-title">${esc(m.name)} <em>by ${PAGES.makers && PAGES.makers[m.id] ? `<a href="${esc(PAGES.makers[m.id])}">${esc(m.lab)}</a>` : esc(m.lab)}</em></h2>
        ${PAGES.robots && PAGES.robots[m.id] ? `<p class="d-perm"><a href="${esc(PAGES.robots[m.id])}">Permanent page for this robot</a>${PAGES.makers && PAGES.makers[m.id] ? ` · <a href="${esc(PAGES.makers[m.id])}">${esc(m.lab)} company page</a>` : ''}</p>` : ''}
        ${robotPage && purchaseLabel ? `<p class="d-order"><a class="d-order-btn d-purchase-shortcut" href="${esc(robotPage)}#where-to-buy">${esc(purchaseLabel)}</a></p>` : ''}
        <div class="tags">${tagFor(m)}</div>
        ${presentHtml(m)}
      </div>
      <p class="note" id="legacy-metric-caveat">Payload and runtime claims retain the conditions reported by their sources. They are not normalised sustained-load or rated-load measurements. <a href="/humanoids/#verification-comparison">Compare structured evidence</a> and read the <a href="/method/#verification-standard">verification standard</a>.</p>
      <div class="quad">
        ${readout('Height', F(m, 'Height (cm)'), 'cm')}
        ${readout('Mass', F(m, 'Weight (kg)'), 'kg')}
        ${readout('Payload claim', F(m, 'Payload/carry (kg)'), 'kg')}
        ${readout('Runtime claim', F(m, 'Power (hours)'), 'h')}
      </div>
      ${buyer && !isNA(buyer) ? `<div class="d-sec"><div class="note"><span class="lbl">Before comparing</span>${esc(buyer)}</div></div>` : ''}
      <div class="d-sec"><span class="lbl">Body and system</span>${kv([
        ['Unveiled', val(F(m, 'Release')), F(m, 'Release')],
        ['Platform', val(F(m, 'Platform / mobility')), F(m, 'Platform / mobility')],
        ['Degrees of freedom', val(F(m, 'DoF / grippers')), F(m, 'DoF / grippers')],
        ['Sensors and compute', val(F(m, 'Sensors / compute')), F(m, 'Sensors / compute')],
        ['Battery and charging', val(F(m, 'Battery / charging')), F(m, 'Battery / charging')],
        ['Speed km/h', speed, isNA(walk) && isNA(run) ? walk : 'x'],
        ['Software', val(F(m, 'Software')), F(m, 'Software')],
        ['Voice', val(F(m, 'Voice')), F(m, 'Voice')],
        ['Clothed', val(F(m, 'Clothed?')), F(m, 'Clothed?')],
        ['Autonomy and supervision', val(F(m, 'Autonomy / supervision')), F(m, 'Autonomy / supervision')],
      ])}</div>
      <div class="d-sec"><span class="lbl">Market</span>${kv([
        ['Price and availability', val(F(m, 'Price / availability')), F(m, 'Price / availability')],
        ['B2B clients', val(F(m, 'B2B Client')), F(m, 'B2B Client')],
        ['Listing', val(F(m, 'Stock')), F(m, 'Stock')],
        ['Valuation', val(F(m, 'Valuation')), F(m, 'Valuation')],
        ['Rounds', val(F(m, 'Rounds')), F(m, 'Rounds')],
        ['Investors', val(F(m, 'Investors')), F(m, 'Investors')],
      ])}</div>
      ${depSec(m)}
      <div class="d-sec"><span class="lbl">Check log · ${esc(m.chk.date || 'no date')}</span><div class="log">${logLines(m)}</div></div>
      <div class="d-sec"><span class="lbl">Model identity</span><p style="margin:0;font-size:13.5px;line-height:1.5;color:var(--bone-2)">${val(F(m, 'Model checked'))}</p></div>
      <div class="d-sec"><span class="lbl">Links and sources</span>${soc ? `<div class="socials">${soc}</div>` : ''}<div class="links">${src || '<span class="na">No linked sources</span>'}</div></div>
      <div class="d-foot">Row ${m.row} of the Humanoids tab · values as recorded in the record</div>`;
    d.scrollTop = 0;
    const c = $('#d-close'); if (c) c.addEventListener('click', closeSheet);
  }

  // Selección
  const sheetMode = () => matchMedia('(max-width:1180px)').matches;
  let lastFocus = null;
  function openSheet() { if (!sheetMode()) return; lastFocus = document.activeElement; $('#dossier').classList.add('open'); document.body.classList.add('locked'); setTimeout(() => { const c = $('#d-close'); c && c.focus({ preventScroll: true }); }, 50); }
  function closeSheet() { $('#dossier').classList.remove('open'); document.body.classList.remove('locked'); if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); }
  function select(id, opts = {}) {
    const m = byId.get(id); if (!m) return;
    st.sel = id;
    document.querySelectorAll('#rows .row').forEach(r => r.setAttribute('aria-current', +r.dataset.id === id));
    renderDossier(m); renderChart();
    if (opts.hash !== false && location.hash !== '#' + m.slug) { try { history.replaceState(null, '', '#' + m.slug); } catch (e) { location.hash = m.slug; } }
    if (opts.open !== false) openSheet();
    if (opts.scroll && !sheetMode()) document.getElementById('humanoids').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  // Eventos
  let qT;
  $('#q').addEventListener('input', e => { clearTimeout(qT); qT = setTimeout(() => { st.q = e.target.value.trim(); renderRows(); }, 90); });
  // The same words in the global search of the full database app (visitors search the free data there).
  $('#q').addEventListener('input', e => { const v = e.target.value.trim(); $('#q-all').href = v ? `/app/#search?${new URLSearchParams({ q: v })}` : '/app/#search'; });
  $('#q').addEventListener('keydown', e => {
    if (e.key === 'Enter') { const first = sorted(FEATURED.filter(match))[0]; if (first) select(first.id, { scroll: true }); }
    if (e.key === 'Escape') { e.target.value = ''; st.q = ''; renderRows(); }
  });
  $('#q-clear').addEventListener('click', () => { $('#q').value = ''; st.q = ''; renderRows(); $('#q').focus(); });
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !/input|select|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); $('#q').focus(); }
    if (e.key === 'Escape' && $('#dossier').classList.contains('open')) closeSheet();
  });
  $('#f-mob').addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; st.mob = b.dataset.mob; renderRows(); });
  $('#f-country').addEventListener('change', e => { st.country = e.target.value; renderRows(); });
  $('#f-ver').addEventListener('change', e => { st.ver = e.target.value; renderRows(); });
  $('#f-sort').addEventListener('change', e => { st.sort = e.target.value; renderRows(); });
  function resetAll() { st.q = ''; st.mob = 'all'; st.country = 'all'; st.ver = 'all'; st.sort = 'featured'; $('#q').value = ''; $('#f-country').value = 'all'; $('#f-ver').value = 'all'; $('#f-sort').value = 'featured'; renderRows(); }
  $('#reset').addEventListener('click', resetAll);
  $('#empty-reset').addEventListener('click', resetAll);
  $('#rows').addEventListener('click', e => { const b = e.target.closest('.row'); if (b) select(+b.dataset.id); });
  window.addEventListener('hashchange', () => { const m = bySlug.get(location.hash.slice(1)); if (m && m.id !== st.sel) select(m.id, { hash: false }); });
  matchMedia('(max-width:1180px)').addEventListener('change', ev => { if (!ev.matches) { $('#dossier').classList.remove('open'); document.body.classList.remove('locked'); } });

  // Arranque: ficha enlazada o una de referencia
  renderRows();
  const fromHash = bySlug.get(location.hash.slice(1));
  const start = fromHash || FEATURED[0];
  select(start.id, { hash: !!fromHash, open: !!fromHash });
})();
