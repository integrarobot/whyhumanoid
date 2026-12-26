// Built by tools/build-app.mjs from server/public/premium.js. Do not edit here.
// Full-database app. It holds no data. It runs at https://whyhumanoid.com/app/ (GitHub Pages, built by
// tools/build-app.mjs, which names the API origin in <meta name="wh-api">) and, for local tests and the old address,
// on the backend's own origin, where the meta tag is absent and the API is same-origin. Open catalogue (Javier, 22 Dec
// 2026, superseding the 24 Nov 2026 data subscription): every category, Deployments included with its case history,
// search and relations, is free without an account, for people and their agents (API and MCP). No new data
// subscriptions are sold; existing accounts keep sign-in, the Stripe portal, their entitlements, keys and Planner.
// The server still decides what it sends; if an older API refuses the full rows to a visitor (401/403), the app falls
// back to the public rows (state.openDenied). Same table and "View all data" card as whyhumanoid.com.
// Relations (Javier, 17 Nov 2026): each robot shows where it works, doing what and with which evidence; each record
// links to its robot, maker and organisation; each company lists its robots and records by role. The server builds
// the graph; visitors get the graph of the 10 public Deployments rows only. Stable links: #robot/<catalogue id>,
// #company/<id>, #<category>/<record id> (any "View all data" card), all surviving reloads and back/forward.
// Global search (Javier, 17 Nov 2026): #search?q=&tags=&category=&page= across the 13 categories, with common tags.
// The server picks what may be searched before searching (every row since the 22 Dec 2026 opening).
(() => {
  // Never inside a frame: the page is static, so this replaces the frame-ancestors header the backend used to send.
  if (window.top !== window.self) { document.documentElement.hidden = true; return; }
  const API = (document.querySelector('meta[name="wh-api"]')?.getAttribute('content') || '').replace(/\/$/, '');
  const PAGE = 500;
  const $ = (id) => document.getElementById(id);
  // The browser session is an HttpOnly cookie on this site (security CY-06): no script, this one included, can read it.
  // An earlier version of this app kept a session token in localStorage; it is read only once, to move that session
  // into the cookie (the server revokes the old token), and then removed.
  const legacySession = {
    take() { try { const v = localStorage.getItem('wh_session'); localStorage.removeItem('wh_session'); return v; } catch { return null; } },
  };
  const state = { session: false, me: null, plan: null, datasets: [], current: null, pendingLogin: null, openDenied: false };
  const cache = {};
  const totals = {};
  // full(): the account holds a legacy entitlement (subscription, gift or internal access); kept for those accounts.
  // catalogueOpen(): this browser reads the full catalogue, which is everyone's since 22 Dec 2026 unless an older API refused it.
  const full = () => Boolean(state.me?.access?.active);
  const catalogueOpen = () => full() || !state.openDenied;
  const REPORTS = '<a href="https://whyhumanoid.com/robot-deployment-report/">Robot deployment report</a> and <a href="https://whyhumanoid.com/industrial-diversification/">Industrial diversification report</a>';
  const HIDDEN = new Set(['id']); // the backend row key; the API never sends importer bookkeeping

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // evidence_level holds E0-E5 codes no document defines (27 Nov 2026): shown as recorded, never as a quality rank.
  const LABELS = { evidence_level: 'legacy evidence code (undefined, not a quality rank)' };
  const label = (k) => LABELS[k] ?? k.replace(/_/g, ' ');
  const nz = (v) => v !== null && v !== undefined && String(v).trim() !== '';
  const human = (v) => String(v).replace(/_/g, ' ');
  const sub = (s) => (s ? `<span class="sub">${s}</span>` : '');
  const link = (u, text) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(text || u)}</a>`;
  // URLs inside text become full links that stop before trailing punctuation.
  const fmt = (v) => {
    if (!nz(v)) return '<span class="lbl">·</span>';
    return esc(v).replace(/https?:\/\/[^\s<]+/g, (u) => {
      let tail = '';
      for (let m; (m = u.match(/(&quot;|[.,;:!?\]]|\))$/)) && !(m[1] === ')' && u.includes('('));) { tail = m[1] + tail; u = u.slice(0, -m[1].length); }
      return `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>${tail}`;
    });
  };
  const day = (s) => new Date(s * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  function notice(text, isError = false) {
    $('status').textContent = text;
    $('status').classList.toggle('error', isError);
    $('status').hidden = !text;
  }
  async function api(path, { method = 'GET', body, auth = true } = {}) {
    const headers = {};
    if (body) headers['content-type'] = 'application/json';
    try {
      // Same-origin requests carry the session cookie; public calls (auth: false) send none.
      const res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', credentials: auth ? 'same-origin' : 'omit' });
      return { status: res.status, data: await res.json().catch(() => ({})) };
    } catch {
      return { status: 0, data: {} };
    }
  }

  // Account panel: what this visitor can do, from the server's answer only.
  function renderAccess() {
    const me = state.me;
    const view = parseHash()?.view;
    placeSearch();
    const industrial = view === 'industrial';
    const planner = ['planner', 'opsPlanner', 'industrial'].includes(view);
    const reports = ['reports', 'order', 'request'].includes(view) || planner;
    document.title = view === 'search' ? 'Search · whyhumanoid' : industrial ? 'Industrial Diversification Planner · Why Humanoid?' : planner ? 'Deployment Planner · Why Humanoid?' : reports ? 'Custom company reports · Why Humanoid?' : 'Why Humanoid? Database';
    $('acc-anon-title').textContent = industrial ? 'Sign in to save your plans' : planner ? 'Deployment Planner' : reports ? 'Request a company report' : 'The full Why Humanoid? database';
    $('access-data-copy').hidden = reports;
    $('access-report-copy').hidden = !reports || industrial;
    $('access').hidden = reports && Boolean(me);
    $('gs-form').hidden = reports;
    $('db-index').hidden = reports;
    $('acc-anon').hidden = Boolean(me) || Boolean(state.pendingLogin);
    $('acc-user').hidden = !me;
    $('who').hidden = !me;
    $('nav-signin').hidden = Boolean(me || state.pendingLogin);
    $('signout').hidden = !me;
    if (planner) $('nav-planner').setAttribute('aria-current', 'page');
    else $('nav-planner').removeAttribute('aria-current');
    if (reports && !planner) $('nav-reports').setAttribute('aria-current', 'page');
    else $('nav-reports').removeAttribute('aria-current');
    if (view === 'watchlists') $('nav-watchlists').setAttribute('aria-current', 'page');
    else $('nav-watchlists').removeAttribute('aria-current');
    if (!me) return;
    $('who').textContent = me.email;
    const a = me.access || {};
    const end = a.current_period_end ? day(a.current_period_end) : '';
    // No new data subscriptions (22 Dec 2026): existing ones keep their status, renewal and portal; nothing is sold here.
    const openText = 'The whole catalogue, complete Deployments included, is free for you and your agents, with no subscription.';
    let title, text, cls, st;
    if (a.source === 'internal') {
      // Internal access (server/src/access/internal.js): no subscription, period, price or renewal to show.
      // A Stripe subscription the account also holds is described apart (access.subscription), never merged into it.
      const sub = a.subscription;
      const subEnd = sub?.current_period_end ? day(sub.current_period_end) : '';
      const subText = sub?.active && sub.cancel_at_period_end ? ' This account also has a separate data subscription, cancelled, that ends on ' + subEnd + '; internal access does not depend on it.'
        : sub?.active ? ' This account also has a separate data subscription that renews on ' + subEnd + '; internal access does not depend on it, and you can manage it in the Stripe portal.'
          : ' No subscription, payment or renewal applies.';
      [title, text, cls, st] = ['Full access', 'This account has internal access: complete Deployments, the full API, MCP and agent keys, and every part of your own Deployment Planner cases.' + subText, 'ok', 'Internal access'];
    } else if (a.source === 'community') {
      const sub = a.subscription;
      const subText = sub && sub.status !== 'none' ? ' A separate paid subscription is unchanged; check its status in the Stripe portal.' : '';
      [title, text, cls, st] = ['Full access until ' + end, 'Your Integrarobot community gift started on ' + day(a.activated_at) + ' and ends on ' + end + '. No card, payment or automatic renewal applies to this gift.' + subText, 'ok', 'Community gift'];
    } else if (a.active && a.cancel_at_period_end) {
      [title, text, cls, st] = ['Full access until ' + end, 'Your subscription is cancelled and will not renew. You keep full access until ' + end + '.', 'warn', 'Cancelled, active until ' + end];
    } else if (a.active) {
      // Renewal at the subscription's own price: a subscription bought in EUR keeps its currency and amount.
      [title, text, cls, st] = ['Full access', 'Your subscription renews on ' + end + ' at the price of your subscription. Manage your card, invoices or cancellation in the Stripe portal.', 'ok', 'Active until ' + end];
    } else if (a.community && a.status === 'none') {
      [title, text, cls, st] = ['Community gift ended', 'Your Integrarobot community gift ended on ' + day(a.community.expires_at) + '. It does not renew and you have not been charged for it. ' + openText, '', 'Gift ended'];
    } else if (a.status === 'past_due' || a.status === 'unpaid') {
      [title, text, cls, st] = ['Payment needed', 'The last renewal payment of your subscription failed. Update your card or cancel in the Stripe portal. ' + openText, 'bad', 'Payment failed'];
    } else if (a.status && a.status !== 'none') {
      [title, text, cls, st] = ['Subscription ended', 'Your subscription is no longer active' + (end ? ' (paid period ended ' + end + ')' : '') + '. ' + openText, '', 'Ended'];
    } else {
      [title, text, cls, st] = ['Free access', openText + ' Your account keeps your Planner projects, watchlists and agent keys.', 'ok', 'Signed in'];
    }
    if (a.community?.activated_at && a.status !== 'none') text += ' Your separate community gift runs until ' + day(a.community.expires_at) + ', with no automatic renewal. Your paid subscription is unchanged.';
    $('acc-title').textContent = title;
    $('acc-text').textContent = text;
    $('acc-state').textContent = st;
    $('acc-state').className = 'state acc-state ' + cls;
    // No subscription sales (22 Dec 2026): the checkout button stays hidden. A failed renewal of an existing
    // subscription is still fixed in the Stripe portal, which remains for every account that has one.
    $('checkout').hidden = true;
    $('checkout').disabled = true;
    $('portal').hidden = !me.billing_portal;
  }

  // Categories, grouped as on whyhumanoid.com.
  const GROUPS = [
    ['Robots', ['humanoids', 'other-robots']],
    ['Deployments and evidence', ['deployments', 'deployment-updates', 'evidence-links', 'task-evaluations', 'container-handling']],
    ['Software, hardware and data', ['software', 'hardware', 'datasets']],
    ['Companies', ['stocks', 'integrators', 'entities']],
    ['Data space', ['data-space']],
  ];
  // The search view (17 Dec 2026) is the search box and its hits; the account panel and the category list follow them.
  // The nodes are moved, not reordered with CSS, so reading and Tab order match what is seen.
  function placeSearch() {
    const on = parseHash()?.view === 'search';
    const layout = document.querySelector('.layout');
    document.querySelector('main').classList.toggle('searching', on);
    if (on === (layout.nextElementSibling === $('access'))) return;
    const browse = $('gs-browse');
    browse.hidden = !on;
    browse.open = false;
    if (on) { layout.after($('access')); browse.append($('db-index')); }
    else { $('gs-form').before($('access')); layout.prepend($('db-index')); }
  }
  function renderIndex() {
    placeSearch();
    const by = Object.fromEntries(state.datasets.map((d) => [d.id, d]));
    const known = new Set(GROUPS.flatMap((g) => g[1]));
    const groups = GROUPS.concat([['More', state.datasets.map((d) => d.id).filter((id) => !known.has(id))]]);
    $('db-index').innerHTML = groups.map(([name, ids]) => {
      const items = ids.filter((id) => by[id]).map((id) => `<a href="#${id}" data-id="${id}"${state.current === id ? ' aria-current="true"' : ''}>${esc(by[id].title)}<span class="n" data-n="${id}">${totals[id] ?? ''}</span></a>`).join('');
      return items ? `<div class="grp"><span class="lbl">${esc(name)}</span>${items}</div>` : '';
    }).join('') +
      // Reports (27 Nov 2026) is a free category that is not a table: it is browsed and searched here through the
      // global search, which indexes the reviewed public atlas, and read in full on its public pages.
      `<div class="grp"><span class="lbl">Research</span><a href="#search?category=reports"${state.current === 'reports' ? ' aria-current="true"' : ''}>Research: search reports and findings</a><a href="https://whyhumanoid.com/research/" target="_blank" rel="noopener noreferrer">Research Conclusions Atlas ↗</a></div>`;
  }

  // Rows: every row for a subscriber (paged API); otherwise the public rows (free tabs in full, Deployments and
  // Components at their public fields).
  // "138 entries (141 rows: 3 are the same entry in a second list)", or "276 entries" when rows and entries agree.
  const countText = (data) => { const e = data.entries ?? data.total; return `${e} entr${e === 1 ? 'y' : 'ies'}${e !== data.total ? ` (${data.total} rows: ${data.total - e} ${data.total - e === 1 ? 'is' : 'are'} the same entry in a second list)` : ''}`; };
  async function load(id) {
    const mode = catalogueOpen() ? 'full' : 'preview';
    if (cache[id] && cache[id].mode === mode) return cache[id];
    let rows = [], total = 0, entries = null, snapshot = null, previewRows = null, publicFields = null;
    if (mode === 'full') {
      for (let offset = 0; ; offset += PAGE) {
        const { status, data } = await api(`/v1/datasets/${id}?limit=${PAGE}&offset=${offset}`);
        if (status === 401 || status === 403) {
          // An API that still reserves full rows: re-check a legacy entitlement, otherwise use the public rows.
          if (full()) await refreshMe();
          if (!full()) state.openDenied = true;
          return load(id);
        }
        if (status !== 200) throw new Error('load');
        rows = rows.concat(data.rows);
        total = data.total; entries = data.entries ?? null; snapshot = data.snapshot;
        if (rows.length >= total || !data.rows.length) break;
      }
    } else {
      const { status, data } = await api(`/v1/datasets/${id}/preview`, { auth: false });
      if (status !== 200) throw new Error('load');
      rows = data.rows; total = data.total_rows; entries = data.entries ?? null; snapshot = data.snapshot; previewRows = data.preview_rows; publicFields = data.public_fields ?? null;
      // An API older than 24 Nov 2026 answers visitors with the first rows in full and no field contract: show them at
      // the public fields embedded by tools/build-app.mjs, like the rest of the site (the subscriber view is unchanged).
      const contract = PAGES.public_fields?.[id];
      if (!publicFields && Array.isArray(contract)) {
        publicFields = contract;
        rows = contract.length ? rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k === 'id' || contract.includes(k)))) : [];
      }
    }
    const fields = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) => !HIDDEN.has(k));
    // entries: canonical entries of a directory tab (a membership row, canonical: false, is the same entry in a second
    // list); every other tab has entries = rows.
    if (entries === null) entries = rows.length === total ? rows.filter((r) => r.canonical !== false).length : total;
    cache[id] = { mode, rows, total, entries, snapshot, previewRows, publicFields, fields };
    // The category list counts entries, like the home page and the API (a membership row is not a second entry).
    totals[id] = entries;
    const n = document.querySelector(`[data-n="${id}"]`); if (n) n.textContent = entries;
    return cache[id];
  }

  // Relations graph from the server: the full graph for everyone since 22 Dec 2026 (the public graph only if an older
  // API refuses it).
  const rel = { mode: null, g: null, error: null, rec: new Map(), co: new Map(), robots: new Map(), byRobot: new Map(), byCompany: new Map() };
  const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  async function relations(retry = true) {
    const mode = catalogueOpen() ? 'full' : 'preview';
    if (rel.mode === mode && rel.g) return rel;
    const res = await api(mode === 'full' ? '/v1/relations' : '/v1/relations/preview', { auth: mode === 'full' });
    if (mode === 'full' && (res.status === 401 || res.status === 403) && retry) {
      if (full()) await refreshMe();
      if (!full()) state.openDenied = true;
      return relations(false);
    }
    if (res.status !== 200 || !res.data?.records) { Object.assign(rel, { mode: null, g: null, error: res.status }); return rel; }
    const g = res.data;
    Object.assign(rel, { mode: g.scope === 'full' ? 'full' : 'preview', g, error: null, rec: new Map(), co: new Map(), robots: new Map(), byRobot: new Map(), byCompany: new Map() });
    g.robots.forEach((r) => rel.robots.set(r.id, r));
    g.companies.forEach((c) => { rel.co.set(c.id, c); (c.organization_ids || []).forEach((o) => { if (!rel.co.has(o)) rel.co.set(o, c); }); });
    g.records.forEach((r) => {
      rel.rec.set(r.record_id, r);
      if (r.robot !== null) push(rel.byRobot, r.robot, r);
      if (r.maker) push(rel.byCompany, r.maker, r);
      if (r.operator && r.operator !== r.maker) push(rel.byCompany, r.operator, r);
    });
    return rel;
  }
  const ROLE = { maker: 'Maker', customer_operator: 'Operator or customer', customer_investor: 'Customer and investor', technology_partner: 'Technology partner or integrator' };
  const REASON = {
    model_not_disclosed: 'the record does not name the model',
    model_not_in_catalogue: 'the record names a model that has no record of its own in the Humanoids catalogue',
    maker_not_in_catalogue: 'the maker has no robot in the Humanoids catalogue',
    maker_not_disclosed: 'the record does not name the maker',
    maker_missing: 'the record does not name the maker',
    several_makers: 'the record names several makers',
    several_catalogue_robots: 'several catalogue robots match the name, so none is linked',
    no_organization_id: 'the sheet gives no organisation id for it',
  };
  const robotLabel = (rb) => rb ? `${rb.robot} by ${rb.lab}` : '';
  const companyLink = (id, text) => { const c = id && rel.co.get(id); return c ? `<a href="#company/${encodeURIComponent(c.id)}">${esc(text || c.name)}</a>` : esc(text || ''); };
  // Permanent public pages (tools/build-pages.mjs): robots by slug; companies only when they have public information
  // (the map is embedded by tools/build-app.mjs; companies seen only in subscriber records have no public page).
  const PAGES = (() => { try { return JSON.parse(document.getElementById('wh-pages')?.textContent || '{}'); } catch { return {}; } })();
  const publicRobot = (rb) => `https://whyhumanoid.com/robots/${esc(String(rb.slug).replace(/^r-/, ''))}/`;
  const publicCompany = (c) => { const p = PAGES.companies?.[c.id] || (c.organization_ids || []).map((o) => PAGES.companies?.[o]).find(Boolean); return p ? `https://whyhumanoid.com${p}` : ''; };
  const robotLink = (id) => { const rb = rel.robots.get(id); return rb ? `<a href="#robot/${rb.id}">${esc(robotLabel(rb))}</a>` : ''; };
  const levelNote = (rr) => (rr.level === 'model' ? 'names this model' : rr.level === 'family' ? 'names the same model line with another or an unstated version' : '');
  const recordedRobot = (r) => [r.manufacturer, r.robot_model].filter(nz).join(' · ') + (nz(r.robot_version) && !/^not disclosed$/i.test(r.robot_version) ? ` (version: ${r.robot_version})` : '');
  function relLock() {
    // No sales prompt (22 Dec 2026): only a factual note when the server sent the public graph.
    if (rel.mode === 'full' || !rel.g) return '';
    const n = totals.deployments;
    return `<p class="rel-lock"><b>Public summary.</b> Every${n ? ` one of the ${n}` : ''} Deployments records is linked here with its public fields and source. Complete records are free for everyone; the server is sending the public fields only right now.</p>`;
  }
  // One deployment: its records (claims) in date order, each with status, task, evidence, source and its own card.
  function depGroups(list, rows, { robot = true, org = true, maker = false } = {}) {
    const groups = new Map();
    list.forEach((rr) => { const r = rows.get(rr.record_id); if (r) push(groups, rr.deployment_id || rr.record_id, [rr, r]); });
    return [...groups.values()].map((items) => {
      items.sort((a, b) => String(a[1].publication_date || a[1].observed_start || '').localeCompare(String(b[1].publication_date || b[1].observed_start || '')));
      const [rr, r] = items[0];
      const where = [r.site_name, [r.city, r.region, r.country].filter(nz).join(', ')].filter(nz).join(' · ');
      const head = [];
      if (org) head.push(rr.operator ? `${companyLink(rr.operator, r.organization_name)} <span class="lbl">${esc(ROLE[rr.role] || human(rr.role || 'organisation'))}</span>` : `${esc(r.organization_name || 'Organisation not recorded')} <span class="lbl">not linked: ${esc(REASON[rr.operator_reason] || 'no organisation id')}</span>`);
      if (maker) head.push(rr.maker ? `<span class="lbl">Maker</span> ${companyLink(rr.maker, r.manufacturer)}` : `<span class="lbl">Maker not linked: ${esc(REASON[rr.maker_reason] || 'not recorded')}</span>`);
      if (robot) head.push(rr.robot !== null ? `<span class="lbl">Robot</span> ${robotLink(rr.robot)}` : `<span class="lbl">Robot as recorded</span> ${esc(recordedRobot(r) || 'not recorded')}`);
      const claims = items.map(([x, y]) => {
        const s = status(y);
        const u = String(y.source_url || '').match(/https?:\/\/[^\s|,;]+/);
        const src = u ? link(u[0], (y.source_publisher || y.source_title || 'Source') + ' ↗') : `${esc(y.source_publisher || y.source_title || 'Source')} (no URL in the sheet)`;
        const facts = [
          `Robot as recorded: ${esc(recordedRobot(y) || 'not recorded')}`,
          nz(y.evidence_level) ? `Legacy code ${esc(y.evidence_level)} (undefined)` : '',
          nz(y.verification_status) ? esc(human(y.verification_status)) : '',
          nz(y.observed_start) ? `Observed ${esc(y.observed_start)}${nz(y.observed_end) ? ' to ' + esc(y.observed_end) : ''}` : '',
          `Source: ${src}, ${nz(y.publication_date) ? 'published ' + esc(y.publication_date) : 'publication date not recorded'}`,
        ].filter(Boolean);
        const m = metric(y);
        return `<li class="claim"><div class="claim-h"><span class="dst ${s}">${stLabel(s)}</span><span class="task">${nz(y.task_description) ? esc(y.task_description) : esc(human(y.task_category || 'Task not described'))}</span></div>` +
          (m ? `<p class="metric">${m}</p>` : '') + `<p class="facts">${facts.join(' · ')}</p>` +
          `<a class="db-open" href="#deployments/${encodeURIComponent(x.record_id)}">View all data</a></li>`;
      }).join('');
      return `<article class="dep"><header>${head.map((h) => `<div>${h}</div>`).join('')}${where ? `<p class="where">${esc(where)}</p>` : ''}</header><ul>${claims}</ul></article>`;
    }).join('');
  }
  const STATUS_KEY = '<p class="rel-key lbl">Status as recorded: In operation · Pilot or trial · Announced (planned or agreed, not evidence of work) · Unconfirmed (claimed by a vendor or unresolved)</p>';
  function robotDeployments(id, rows) {
    const rb = rel.robots.get(id);
    const recs = rel.byRobot.get(id) || [];
    const model = recs.filter((r) => r.level === 'model'), line = recs.filter((r) => r.level === 'family');
    const others = rb ? (rel.byCompany.get(rb.maker) || []).filter((r) => r.maker === rb.maker && r.robot === null) : [];
    const n = totals.deployments;
    let html = '';
    if (model.length) html += `<h4 class="lbl">Records that name this model (${model.length})</h4>${depGroups(model, rows, { robot: false })}`;
    if (line.length) html += `<h4 class="lbl">Same model line, another or unstated version (${line.length})</h4><p class="rel-note">These records name the model line, not the version this catalogue record describes (${esc(rb?.robot || '')}). Specifications and results are not interchangeable between versions.</p>${depGroups(line, rows, { robot: false })}`;
    if (!recs.length) {
      html += rel.mode === 'full'
        ? `<p class="rel-empty">No Deployments record names this robot or its model line. The database records only deployments with a public source reviewed by Integrarobot, so this is not evidence that the robot has no deployments.</p>`
        : `<p class="rel-empty">No Deployments record names this robot or its model line. The database records only deployments with a public source reviewed by Integrarobot, so this is not evidence that the robot has no deployments.</p>`;
    }
    if (others.length && rb) html += `<p class="rel-note">${others.length} ${others.length === 1 ? 'record' : 'records'} from ${companyLink(rb.maker)} ${others.length === 1 ? 'names' : 'name'} another model or none, so ${others.length === 1 ? 'it is' : 'they are'} not attributed to this robot. <a href="#company/${encodeURIComponent(rb.maker)}">See the maker</a>.</p>`;
    return html + (recs.length ? STATUS_KEY : '') + relLock();
  }
  // The Humanoids row for a catalogue robot (same Lab and Robot as the public catalogue record).
  const sameRobot = (row, rb) => rb && String(row.Lab ?? '').trim() === String(rb.Lab ?? '').trim() && String(row.Robot ?? '').trim() === String(rb.Robot ?? '').trim();
  const robotOfRow = (row) => [...rel.robots.values()].find((rb) => sameRobot(row, rb)) || null;

  // Deployments: business columns and grouped card, as on whyhumanoid.com.
  const STATUS = [['op', 'In operation'], ['pilot', 'Pilot or trial'], ['ann', 'Announced'], ['unc', 'Unconfirmed']];
  const STATUS_RANK = { op: 0, pilot: 1, ann: 2, unc: 3 };
  const status = (r) => { const v = String(r.operational_status || '').toLowerCase(); return v === 'operational' ? 'op' : v === 'pilot' || v === 'testing' ? 'pilot' : v === 'planned' ? 'ann' : 'unc'; };
  const stLabel = (k) => STATUS.find((s) => s[0] === k)[1];
  const GROUPS_DEP = [
    ['Record', ['record_id', 'claim_id', 'deployment_id']],
    ['Organization', ['organization_name', 'organization_id', 'organization_role', 'organization_country']],
    ['Robot', ['manufacturer', 'robot_model', 'robot_version']],
    ['Site and sector', ['site_name', 'city', 'region', 'country', 'sector', 'environment']],
    ['Relationship and status', ['operational_status', 'commercial_status', 'relationship_type', 'observed_start', 'observed_end']],
    ['Task', ['task_description', 'task_category', 'task_id', 'workflow_from', 'workflow_to', 'integration_dependencies']],
    ['Result or metric', ['metric_name', 'metric_operator', 'metric_value', 'metric_unit', 'metric_period']],
    ['Claim and evidence', ['claim_text', 'claim_type', 'evidence_level', 'confidence', 'verification_status']],
    ['Source', ['source_title', 'source_url', 'source_publisher', 'source_role', 'source_type', 'source_id', 'publication_date', 'accessed_at', 'language']],
    ['Notes and open questions', ['open_questions_notes']],
  ];
  function groupsOf(id, fields) {
    const seen = {};
    const out = (id === 'deployments' ? GROUPS_DEP : [['Fields', fields]]).map(([n, fs]) => {
      const keep = fs.filter((f) => fields.includes(f) && !seen[f]);
      keep.forEach((f) => { seen[f] = 1; });
      return [n, keep];
    }).filter((g) => g[1].length);
    const rest = fields.filter((f) => !seen[f]);
    if (rest.length) out.push(['Other fields', rest]);
    return out;
  }
  const metric = (r) => {
    if (!nz(r.metric_name)) return '';
    const op = nz(r.metric_operator) && r.metric_operator !== '=' ? r.metric_operator + ' ' : '';
    return esc(human(r.metric_name)) + ': ' + esc(op + (r.metric_value ?? '') + (nz(r.metric_unit) ? ' ' + human(r.metric_unit) : '')) + sub(nz(r.metric_period) ? esc(human(r.metric_period)) : '');
  };
  const DEP_COLS = [
    ['Organization and robot', (r) => {
      const rr = rel.rec.get(r.record_id);
      const org = rr?.operator ? companyLink(rr.operator, r.organization_name) : esc(r.organization_name || '');
      const rob = rr && rr.robot !== null ? `${esc([r.manufacturer, r.robot_model].filter(nz).join(' · '))} → ${robotLink(rr.robot)}` : esc([r.manufacturer, r.robot_model].filter(nz).join(' · '));
      return org + sub(rob);
    }, 'cw-m'],
    ['Task', (r) => (nz(r.task_description) ? esc(r.task_description) : esc(human(r.task_category || '')) + sub('No task description in the sheet')), 'cw-l'],
    ['Site', (r) => esc(r.site_name || '') + sub(esc([r.city, r.region, r.country].filter(nz).join(', '))), 'cw-m'],
    ['Result or metric', (r) => metric(r) || '<span class="lbl">No metric in the sheet</span>', 'cw-m'],
    ['Source', (r) => {
      const u = String(r.source_url || '').match(/https?:\/\/[^\s|,;]+/);
      return (u ? link(u[0], r.source_publisher || r.source_title || u[0]) : esc(r.source_publisher || r.source_title || 'Source') + sub('No URL in the sheet')) +
        sub(nz(r.publication_date) ? 'Published ' + esc(r.publication_date) : 'Publication date not recorded');
    }, 'cw-s'],
  ];
  // Visitors see every record at its public fields (24 Nov 2026): no column pretends a paid field is missing.
  const REVIEW_LBL = { customer_confirmed: 'Reported by the customer or operator', partner_reported: 'Reported by a partner', vendor_reported: 'Reported by the vendor', media_reported: 'Reported by the media', unresolved: 'Unresolved' };
  const DEP_PUBLIC_COLS = [
    ['Organization and robot', (r) => {
      const rr = rel.rec.get(r.record_id);
      const org = rr?.operator ? companyLink(rr.operator, r.organization_name) : esc(r.organization_name || '');
      const rob = rr && rr.robot !== null ? `${esc([r.manufacturer, r.robot_model].filter(nz).join(' · '))} → ${robotLink(rr.robot)}` : esc([r.manufacturer, r.robot_model].filter(nz).join(' · '));
      return org + sub(rob);
    }, 'cw-m'],
    ['Task', (r) => esc(human(r.task_category && r.task_category !== 'unspecified' ? r.task_category : 'Task not specified in the sources')), 'cw-m'],
    ['Sector and country', (r) => esc(human(r.sector || '')) + sub(esc(r.country || '')), 'cw-m'],
    ['Reported by', (r) => esc(REVIEW_LBL[r.verification_status] || human(r.verification_status || 'Not recorded')), 'cw-m'],
    ['Source', (r) => {
      const u = String(r.source_url || '').match(/https?:\/\/[^\s|,;]+/);
      return (u ? link(u[0], r.source_publisher || r.source_title || u[0]) : esc(r.source_publisher || r.source_title || 'Source') + sub('No URL in the sheet')) +
        sub(nz(r.publication_date) ? 'Published ' + esc(r.publication_date) : 'Publication date not recorded');
    }, 'cw-s'],
    ];

  let dlg = null, dlgCtx = null, opener = null;
  function closeDlg() {
    if (!dlg) return;
    if (typeof dlg.close === 'function') { try { dlg.close(); return; } catch { /* fall through */ } }
    dlg.removeAttribute('open'); dlg.dispatchEvent(new Event('close'));
  }
  function dialog() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.className = 'db-dlg'; dlg.id = 'db-dlg'; dlg.setAttribute('aria-labelledby', 'db-dlg-title');
    dlg.innerHTML = '<div class="db-dlg-head"><div class="db-dlg-id"><span class="lbl" id="db-dlg-kicker"></span><h3 id="db-dlg-title"></h3><p class="lbl" id="db-dlg-count"></p></div>' +
      '<button type="button" id="db-dlg-close">Close</button></div><div class="db-dlg-body" id="db-dlg-body"></div>' +
      '<div class="db-dlg-foot"><button type="button" id="db-dlg-prev">Previous record</button><span class="lbl" id="db-dlg-pos"></span><button type="button" id="db-dlg-next">Next record</button></div>';
    document.body.appendChild(dlg);
    dlg.querySelector('#db-dlg-close').addEventListener('click', closeDlg);
    dlg.querySelector('#db-dlg-prev').addEventListener('click', () => fill(dlgCtx.pos - 1));
    dlg.querySelector('#db-dlg-next').addEventListener('click', () => fill(dlgCtx.pos + 1));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) closeDlg(); });
    dlg.addEventListener('close', () => {
      if (dlg.open) return;
      document.documentElement.classList.remove('dlg-open');
      const r = parseHash();
      if (r && r.view === 'record' && dlgCtx && r.dataset === dlgCtx.id) setHash(dlgCtx.id, false);
      if (opener && document.body.contains(opener)) opener.focus();
    });
    return dlg;
  }
  function fill(pos) {
    const { id, list, data, title } = dlgCtx;
    if (pos < 0 || pos >= list.length) return;
    dlgCtx.pos = pos;
    const r = list[pos], isDep = id === 'deployments', fields = data.fields;
    const withData = fields.filter((f) => nz(r[f])).length;
    const name = isDep ? [r.organization_name, [r.manufacturer, r.robot_model].filter(nz).join(' ')].filter(nz).join(' · ')
      : (fields.filter((f) => f !== 'list' && nz(r[f])).map((f) => r[f])[0] || title);
    dlg.querySelector('#db-dlg-kicker').textContent = `${title} · entry ${data.rows.indexOf(r) + 1}` + (isDep && nz(r.record_id) ? ' · ' + r.record_id : '');
    dlg.querySelector('#db-dlg-title').textContent = name;
    dlg.querySelector('#db-dlg-count').textContent = `${fields.length} fields · ${withData} with data · ${fields.length - withData} empty in the sheet`;
    const body = dlg.querySelector('#db-dlg-body');
    let links = '';
    if (isDep && rel.g) {
      const rr = rel.rec.get(r.record_id);
      links = rr ? `<section class="db-sec rel-links"><h4 class="lbl">Links</h4><dl class="db-kv">` +
        `<dt>Robot</dt><dd>${rr.robot !== null ? `${robotLink(rr.robot)} <span class="lbl">the record ${levelNote(rr)}</span>` : `Not linked to a catalogue robot: ${esc(REASON[rr.robot_reason] || 'not resolved')}. As recorded: ${esc(recordedRobot(r) || 'nothing')}`}</dd>` +
        `<dt>Maker</dt><dd>${rr.maker ? companyLink(rr.maker, r.manufacturer) : `Not linked: ${esc(REASON[rr.maker_reason] || 'not resolved')}`}</dd>` +
        `<dt>${esc(ROLE[rr.role] || 'Organisation')}</dt><dd>${rr.operator ? companyLink(rr.operator, r.organization_name) : `${esc(r.organization_name || '')} (not linked: ${esc(REASON[rr.operator_reason] || 'not resolved')})`}</dd>` +
        (rr.deployment_id ? `<dt>Deployment</dt><dd>${esc(rr.deployment_id)} · <a href="#case/${encodeURIComponent(rr.deployment_id)}">Case history</a></dd>` : '') + '</dl></section>' : '';
    }
    if (id === 'humanoids' && rel.g) {
      const rb = robotOfRow(r);
      links = rb ? `<section class="db-sec rel-links"><h4 class="lbl">Deployments</h4>${dlgDeployments(rb)}<p><a href="#robot/${rb.id}">Open this robot's deployments page</a> · <a href="${publicRobot(rb)}">Public robot page ↗</a></p></section>` : '';
    }
    body.innerHTML = (isDep ? `<p class="db-dlg-st"><span class="dst ${status(r)}">${stLabel(status(r))}</span><span class="lbl">operational status in the sheet: ${esc(r.operational_status || 'empty')}</span></p>` : '') + links +
      groupsOf(id, fields).map(([g, fs]) => `<section class="db-sec"><h4 class="lbl">${esc(g)}</h4><dl class="db-kv">` +
        fs.map((k) => `<dt>${esc(label(k))}</dt>` + (nz(r[k]) ? `<dd data-f="${esc(k)}">${fmt(r[k])}</dd>` : `<dd data-f="${esc(k)}" class="nil">${data.mode === 'preview' && !(k in r) ? 'Not sent by the server right now' : 'Empty in the sheet'}</dd>`)).join('') + '</dl></section>').join('');
    body.scrollTop = 0;
    dlg.querySelector('#db-dlg-pos').textContent = `Record ${pos + 1} of ${list.length}`;
    if (r.id) setHash(`${id}/${encodeURIComponent(r.id)}`, false);
    dlg.querySelector('#db-dlg-prev').disabled = pos === 0;
    dlg.querySelector('#db-dlg-next').disabled = pos === list.length - 1;
  }
  function openRecord(ctx, pos, from) {
    dialog(); dlgCtx = ctx; opener = from || null; fill(pos);
    if (!dlg.open) { if (typeof dlg.showModal === 'function') { try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); } } else dlg.setAttribute('open', ''); }
    document.documentElement.classList.add('dlg-open');
    dlg.querySelector('#db-dlg-close').focus();
  }

  async function show(id) {
    const meta = state.datasets.find((d) => d.id === id) || state.datasets[0];
    if (!meta) return;
    if (meta.id === 'deployment-updates') return showUpdates('');
    state.current = meta.id;
    renderIndex();
    if (dlg && dlg.open) closeDlg();
    const panel = $('db-panel');
    panel.innerHTML = '<p class="db-empty">Loading…</p>';
    let data;
    try { [data] = await Promise.all([load(meta.id), ['deployments', 'humanoids'].includes(meta.id) ? relations() : null, meta.id === 'humanoids' ? load('deployments').catch(() => null) : null]); } catch { panel.innerHTML = '<p class="db-empty">This category could not be loaded. Reload the page to try again.</p>'; return; }
    if (state.current !== meta.id) return;
    const isDep = meta.id === 'deployments';
    // Visitors: Deployments and Components list every entry at its public fields (24 Nov 2026); a counted-only tab none.
    const summary = data.mode === 'preview' && Array.isArray(data.publicFields);
    const cols = isDep ? (summary ? DEP_PUBLIC_COLS : DEP_COLS) : (summary ? data.publicFields.filter((f) => f !== 'list') : data.fields.filter((f) => f !== 'list')).slice(0, 4).map((f) => [label(f), (r) => fmt(r[f])]);
    const preview = data.mode === 'preview' && data.previewRows === 'none';
    const locked = preview ? Math.max(0, data.total - data.rows.length) : 0;
    panel.innerHTML =
      `<div class="db-panel-head"><div><h2>${esc(meta.title)}</h2><p>${esc(meta.description || '')}</p>` +
      `<p class="db-hint">${preview ? `Counted, not listed: ${data.total} entries.` : summary ? `${data.rows.length === data.total ? `All ${countText(data)}` : `${data.rows.length} of ${data.total} entries`}, each with its public fields. <b>View all data</b> shows them.` : `Free: ${countText(data)}${data.mode === 'full' ? ', complete' : ''}. <b>View all data</b> opens every field of an entry (${data.fields.length} fields), in full.`}</p>` +
      `<p class="lbl" id="db-count"></p></div><label class="db-search"><span class="lbl">Search ${summary ? 'the public fields' : preview ? 'the free entries' : 'every field'}</span><br><input id="db-q" type="search" autocomplete="off" placeholder="Filter every field"></label></div>` +
      (isDep ? '<div class="db-status" id="db-status" role="group" aria-label="Filter by status"></div>' : '') +
      `<div class="db-scroll"><table class="db-table${isDep ? ' dep' : ''}"><thead><tr><th scope="col">#</th>${isDep ? '<th scope="col">Status</th>' : ''}<th scope="col">Record</th>` +
      cols.map((c) => `<th scope="col">${esc(c[0])}</th>`).join('') + '</tr></thead><tbody id="db-rows"></tbody></table></div>' +
      // The note below the table sits outside its horizontal scroll, with the panel's full width.
      '<div class="db-more" id="db-more" role="note" hidden></div>';
    const body = $('db-rows'), ncol = cols.length + (isDep ? 3 : 2);
    let q = '', st = 'all', shown = data.rows;
    const more = $('db-more');
    // No subscription prompt (22 Dec 2026). A reduced answer is stated as a fact; Deployments points to the two paid
    // one-off reports, which are unchanged.
    if (locked || summary) {
      more.innerHTML = summary
        ? `<p>The server sent the public fields of these ${data.total} entries only. Every field is free for everyone; reload later to read them in full.</p>`
        : `<p>${locked} more ${locked === 1 ? 'entry is' : 'entries are'} counted but not listed by the server right now.</p>`;
      more.hidden = false;
    } else if (isDep) {
      more.innerHTML = `<p><b>Need a decision for your own site?</b> The ${REPORTS} are private, one-off reports from Integrarobot, separate from this free data.</p>`;
      more.hidden = false;
    }
    function render() {
      shown = data.rows.filter((r) => (!isDep || st === 'all' || status(r) === st) && (!q || Object.keys(r).some((k) => !HIDDEN.has(k) && String(r[k] ?? '').toLowerCase().includes(q))));
      const shownEntries = shown.filter((r) => r.canonical !== false).length;
      // Unfiltered: the entries with their rows note, once. Filtered: the matching entries, and their rows if a match
      // repeats an entry of another list.
      $('db-count').textContent = (shown.length === data.rows.length ? countText(data) : `${shownEntries} of ${data.entries ?? data.total} entries` + (shown.length !== shownEntries ? ` (${shown.length} rows: ${shown.length - shownEntries} ${shown.length - shownEntries === 1 ? 'is' : 'are'} the same entry in a second list)` : '')) + ' shown' + (data.snapshot ? ' · workbook copy ' + String(data.snapshot).slice(0, 10) : '');
      body.innerHTML = (shown.length ? shown.map((r) => {
        const n = data.rows.indexOf(r) + 1;
        return `<tr class="r" data-i="${n - 1}"><td class="num">${n}</td>` + (isDep ? `<td class="stc"><span class="dst ${status(r)}">${stLabel(status(r))}</span></td>` : '') +
          `<td class="opc"><button type="button" class="db-open" aria-haspopup="dialog" aria-label="View all data, entry ${n}">View all data</button></td>` +
          cols.map((c) => `<td data-label="${esc(c[0])}"${c[2] ? ` class="${c[2]}"` : ''}>${c[2] ? '<div>' + c[1](r) + '</div>' : c[1](r)}</td>`).join('') + '</tr>';
      }).join('') : `<tr><td class="db-empty" colspan="${ncol}">No entries match.</td></tr>`);
    }
    if (isDep) {
      const bar = $('db-status');
      const count = (k) => data.rows.filter((r) => k === 'all' || status(r) === k).length;
      bar.innerHTML = [['all', 'All']].concat(STATUS).map(([k, t]) => `<button type="button" data-st="${k}" aria-pressed="${k === 'all'}">${t} ${count(k)}</button>`).join('');
      bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; st = b.dataset.st; [...bar.children].forEach((x) => x.setAttribute('aria-pressed', String(x === b))); render(); });
    }
    body.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      const tr = e.target.closest('tr.r'); if (!tr) return;
      const r = data.rows[+tr.dataset.i];
      openRecord({ id: meta.id, title: meta.title, data, list: shown }, shown.indexOf(r), tr.querySelector('.db-open'));
    });
    $('db-q').addEventListener('input', (e) => { q = e.target.value.toLowerCase(); render(); });
    render();
  }

  function dlgDeployments(rb) {
    const dep = cache.deployments;
    if (!dep) return '<p class="rel-note">Open the robot\'s deployments page to see them.</p>';
    return robotDeployments(rb.id, new Map(dep.rows.map((r) => [r.record_id, r])));
  }
  const panelError = (text) => { $('db-panel').innerHTML = `<p class="db-empty">${text}</p>`; };
  async function relView(current) {
    state.current = current;
    renderIndex();
    if (dlg && dlg.open) closeDlg();
    $('db-panel').innerHTML = '<p class="db-empty">Loading…</p>';
    const [R, dep] = await Promise.all([relations(), load('deployments').catch(() => null)]);
    if (!R.g || !dep) { panelError('Relations could not be loaded. Reload the page to try again.'); return null; }
    return new Map(dep.rows.map((r) => [r.record_id, r]));
  }

  // A catalogue robot: where it works, doing what, with which evidence.
  async function showRobot(id) {
    const rows = await relView('humanoids');
    if (!rows) return;
    const rb = rel.robots.get(id);
    if (!rb) return panelError(`No robot with catalogue number ${esc(id)}. <a href="#humanoids">See the Humanoids catalogue</a>.`);
    const hum = await load('humanoids').catch(() => null);
    const row = hum?.rows.find((r) => sameRobot(r, rb));
    $('db-panel').innerHTML = `<div class="db-panel-head"><div><p class="lbl">Robot · Humanoids catalogue record ${rb.id}</p><h2>${esc(rb.robot)} <span class="by">by ${esc(rb.lab)}</span></h2>` +
      `<p class="rel-meta"><span class="lbl">Maker</span> ${companyLink(rb.maker)}` + (row ? ` · <a href="#humanoids/${encodeURIComponent(row.id)}">All catalogue data</a>` : '') + ` · <a href="${publicRobot(rb)}">Public robot page ↗</a></p></div></div>` +
      `<section class="rel"><h3>Deployments</h3>${robotDeployments(id, rows)}</section>`;
  }

  // A company: its roles, its robots and its records, as maker and as organisation.
  async function showCompany(id) {
    const rows = await relView(null);
    if (!rows) return;
    const c = rel.co.get(id);
    if (!c) return panelError(rel.mode === 'full' ? 'No company with this id in the database.' : `No public record names this company.${relLock()}`);
    if (c.id !== id) setHash(`company/${encodeURIComponent(c.id)}`, false);
    const recs = rel.byCompany.get(c.id) || [];
    const asMaker = recs.filter((r) => r.maker === c.id), asOrg = recs.filter((r) => r.operator === c.id);
    const roles = Object.entries(c.roles || {}).map(([k, n]) => `${esc(ROLE[k] || human(k))} (${n} ${n === 1 ? 'record' : 'records'})`).join(' · ');
    const orgs = (c.organization_ids || []).map(esc).join(', ');
    const identity = c.identity === 'sheet_organization_id'
      ? `Organisation id in the Deployments sheet: ${orgs}`
      : (c.identity === 'catalogue_lab' ? 'Maker in the Humanoids catalogue' : 'Maker outside the Humanoids catalogue, grouped by its name as recorded') +
        (orgs ? `; the organisation ${orgs} in the Deployments sheet has the same name, so it is the same company` : '');
    // A robot linked only by planned or unconfirmed records is not a robot the company uses: show its best recorded status.
    const used = new Map(), line = new Map(); // line: every record names only the robot's model line
    asOrg.forEach((rr) => {
      if (rr.robot === null) return;
      const row = rows.get(rr.record_id), s = row ? status(row) : 'unc', prev = used.get(rr.robot);
      if (prev === undefined || STATUS_RANK[s] < STATUS_RANK[prev]) used.set(rr.robot, s);
      line.set(rr.robot, (line.get(rr.robot) ?? true) && rr.level === 'family');
    });
    const kv = [
      ['Roles', roles || (rel.mode === 'full' ? 'No Deployments record names this company' : 'No public record names this company')],
      ['Identity', identity],
      ['Names as recorded', (c.names || []).map(esc).join('; ') || esc(c.name)],
      ['Countries as recorded', (c.countries || []).map(esc).join('; ') || '<span class="lbl">Not recorded</span>'],
      ['Catalogue robots', (c.robots || []).map((r) => robotLink(r)).join('; ') || '<span class="lbl">None</span>'],
      ['Robots in its records', [...used].map(([r, s]) => `${robotLink(r)} <span class="lbl">${stLabel(s)}${line.get(r) ? ' · model line only' : ''}</span>`).join('; ') || '<span class="lbl">None linked</span>'],
      ['Entities record', c.entity_id ? `<a href="#entities/${encodeURIComponent(c.entity_id)}">${esc(c.entity_id)}</a>` : '<span class="lbl">None</span>'],
    ];
    $('db-panel').innerHTML = `<div class="db-panel-head"><div><p class="lbl">Company</p><h2>${esc(c.name)}</h2><p>Only what the records say: no corporate data is added.${publicCompany(c) ? ` <a href="${esc(publicCompany(c))}">Public company page ↗</a>` : ''}</p></div></div>` +
      `<dl class="db-kv rel-kv">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` +
      (asMaker.length ? `<section class="rel"><h3>As maker (${asMaker.length} ${asMaker.length === 1 ? 'record' : 'records'})</h3>${depGroups(asMaker, rows, { robot: true, org: true })}</section>` : '') +
      (asOrg.length ? `<section class="rel"><h3>As organisation (${asOrg.length} ${asOrg.length === 1 ? 'record' : 'records'})</h3>${depGroups(asOrg, rows, { robot: true, org: false, maker: true })}</section>` : '') +
      (recs.length ? STATUS_KEY : '') + relLock();
  }

  // Any "View all data" card by its record id: #<category>/<id>.
  async function showRecord(datasetId, rowId) {
    await show(datasetId);
    const data = cache[datasetId];
    if (!data || state.current !== datasetId) return;
    const i = data.rows.findIndex((r) => String(r.id) === rowId);
    if (i < 0) {
      notice(data.mode === 'full' ? 'That record is not in the current copy of the database.' : 'That record is not in the rows the server sent. Reload the page in a moment to open it.');
      setHash(datasetId, false);
      return;
    }
    const meta = state.datasets.find((d) => d.id === datasetId);
    openRecord({ id: datasetId, title: meta.title, data, list: data.rows }, i, null);
  }

  // Global search. The hash holds the whole state (query, tags, category, page), so links, reloads and Back keep it.
  const searchMemo = new Map();
  const scrollMemo = new Map();
  let searchSeq = 0;
  let typing = null;
  const searchParams = (raw) => {
    const i = raw.indexOf('?');
    const p = new URLSearchParams(i < 0 ? '' : raw.slice(i + 1));
    return { q: p.get('q') ?? '', tags: (p.get('tags') ?? '').split(',').filter(Boolean), category: p.get('category') ?? '', page: Math.max(1, Number.parseInt(p.get('page') ?? '1', 10) || 1) };
  };
  function searchHash(s) {
    const p = new URLSearchParams();
    if (s.q) p.set('q', s.q);
    if (s.tags.length) p.set('tags', s.tags.join(','));
    if (s.category) p.set('category', s.category);
    if (s.page > 1) p.set('page', String(s.page));
    const qs = p.toString();
    return `search${qs ? `?${qs}` : ''}`;
  }
  const currentSearch = () => (parseHash()?.view === 'search' ? parseHash() : { q: '', tags: [], category: '', page: 1 });
  const searchKey = (s) => `${catalogueOpen() ? 'full' : 'preview'}|${searchHash(s)}`;
  function goSearch(s, pushEntry, how) {
    setHash(searchHash(s), pushEntry);
    if (how?.reveal) scrollMemo.delete(searchKey(s));
    return renderSearch(s, how);
  }
  // The search box right below the sticky header, with the first hits under it.
  // Measured now: the header may have just wrapped (the Sign in link arrives with the account answer).
  const revealSearch = () => { setHeadHeight(); $('gs-form').scrollIntoView({ block: 'start' }); };
  // A lone Software hit shows its catalogue description (public data), read by its exact id: the snippet of a match in a
  // URL says nothing about the tool. Kept in memory; a failed request is asked again next time.
  let softwareRows = null;
  async function softwareDescription(id) {
    let rows = cache.software?.rows;
    if (!rows) {
      softwareRows ??= api('/v1/datasets/software/preview', { auth: false }).then(({ status, data }) => {
        if (status !== 200 || !Array.isArray(data?.rows)) return null;
        totals.software = data.entries ?? data.total_rows;
        const count = document.querySelector('[data-n="software"]');
        if (count) count.textContent = totals.software;
        return data.rows;
      });
      rows = await softwareRows;
      if (!rows) { softwareRows = null; return ''; }
    }
    const text = rows.find((r) => String(r.id) === id)?.description;
    return nz(text) ? String(text) : '';
  }
  async function describeLoneHit(data, seq) {
    const r = data.results[0];
    const id = data.total === 1 && data.results.length === 1 && r.category === 'software' ? /^software\/(.+)$/.exec(r.link)?.[1] : null;
    if (!id) return;
    const li = $('db-panel').querySelector('.gs-res li');
    const text = await softwareDescription(id);
    if (!text || seq !== searchSeq || !li?.isConnected) return; // another search or view took its place meanwhile
    const p = publicDescription(text);
    const snip = li.querySelector('.gs-snip');
    if (snip) snip.replaceWith(p); else li.append(p);
  }
  // Outage fallback (17 Dec 2026). Only when the search service itself fails (no answer or 5xx; never 401/403, never a
  // valid empty answer) and only for an unfiltered query: a small, labelled name search over public files the site
  // already ships, read only then. A file is kept in memory only once it has loaded; a failed one is asked again next
  // time. Names only, public pages only, exact words (no stemming), no totals, nothing stored with the normal search.
  let searchDown = false;
  const FALLBACK_LIMIT = 12;
  const FALLBACK_KINDS = ['Company', 'Humanoid robot', 'Software'];
  const siteFiles = {};
  const siteJson = (path) => (siteFiles[path] ??= fetch(path, { credentials: 'omit' })
    .then((res) => (res.status === 200 ? res.json() : null)).catch(() => null)
    .then((data) => { if (!data || typeof data !== 'object') { delete siteFiles[path]; return null; } return data; }));
  const nameWords = (v) => String(v ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // 0: a name is the query; 1: every query word is a word of a name; -1: no match.
  const nameRank = (qw, names) => {
    let best = -1;
    for (const n of names) {
      const w = nameWords(n);
      if (!w.length) continue;
      if (w.join(' ') === qw.join(' ')) return 0;
      if (qw.every((x) => w.includes(x))) best = 1;
    }
    return best;
  };
  const fbNode = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const fbLink = (href, text) => { const a = fbNode('a', '', text); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
  async function searchFallback(s, seq) {
    const panel = $('db-panel');
    panel.setAttribute('aria-busy', 'true');
    const [sw, cat, pages, proj] = await Promise.all(['/data/preview/software.json', '/data/humanoids-catalogue.json', '/data/pages.json', '/data/public/projection.json'].map(siteJson));
    if (seq !== searchSeq || state.current !== 'search' || parseHash()?.view !== 'search') return; // a newer search or view
    panel.removeAttribute('aria-busy');
    searchDown = true;
    const qw = nameWords(s.q);
    const read = { robots: Array.isArray(cat?.records) && Boolean(pages?.robots), companies: Array.isArray(proj?.companies), software: Array.isArray(sw?.rows) };
    const found = [], seen = new Set();
    const add = (key, hit) => { if (hit.rank < 0 || seen.has(key)) return; seen.add(key); found.push(hit); };
    if (qw.length && read.robots) for (const r of cat.records) {
      const path = pages.robots[String(r?.id)];
      if (!nz(r?.Robot) || typeof path !== 'string' || !/^\/(?:humanoids|robots)\/[a-z0-9-]+\/$/.test(path)) continue;
      add(`r|${path}`, { rank: nameRank(qw, [r.Robot, `${r.Lab ?? ''} ${r.Robot}`]), kind: 'Humanoid robot', title: nz(r.Lab) ? `${r.Robot} by ${r.Lab}` : String(r.Robot), href: `https://whyhumanoid.com${path}` });
    }
    if (qw.length && read.companies) for (const c of proj.companies) {
      const path = PAGES.companies?.[c?.id];
      if (!nz(c?.name) || typeof path !== 'string' || !/^\/companies\/[a-z0-9-]+\/$/.test(path)) continue;
      add(`c|${path}`, { rank: nameRank(qw, [c.name]), kind: 'Company', title: String(c.name), href: `https://whyhumanoid.com${path}` });
    }
    if (qw.length && read.software) for (const r of sw.rows) {
      if (r?.canonical === false || !nz(r?.name)) continue; // a membership row is the same entry in a second list
      const url = /^https:\/\/[^\s]+$/i.test(String(r.url ?? '')) ? String(r.url) : '';
      add(`s|${String(r.name).toLowerCase()}|${url}`, { rank: nameRank(qw, [r.name]), kind: 'Software', title: String(r.name), source: url, desc: nz(r.description) ? String(r.description) : '' });
    }
    found.sort((a, b) => a.rank - b.rank || FALLBACK_KINDS.indexOf(a.kind) - FALLBACK_KINDS.indexOf(b.kind) || a.title.localeCompare(b.title));
    const head = fbNode('h2', 'gs-head', `Limited name search for “${s.q.trim()}”`);
    head.id = 'gs-head';
    head.tabIndex = -1;
    const out = [head];
    if (found.length) {
      const ol = fbNode('ol', 'gs-res gs-limited');
      for (const f of found.slice(0, FALLBACK_LIMIT)) {
        const li = fbNode('li'), meta = fbNode('div', 'gs-meta');
        meta.append(fbNode('span', 'lbl', f.kind));
        li.append(meta);
        if (f.href) li.append(Object.assign(fbLink(f.href, f.title), { className: 'gs-title' }));
        else li.append(fbNode('strong', 'gs-title', f.title));
        if (f.desc) li.append(publicDescription(f.desc));
        if (f.source && ![...li.querySelectorAll('a')].some((a) => a.href === f.source)) {
          const src = fbNode('p', 'gs-src');
          let host = f.source;
          try { host = new URL(f.source).hostname.replace(/^www\./, ''); } catch { /* keep the address */ }
          src.append(fbNode('span', 'lbl', 'Source'), ' ', fbLink(f.source, host));
          li.append(src);
        }
        ol.append(li);
      }
      out.push(ol);
    } else {
      const none = fbNode('div', 'gs-none db-empty');
      none.append(fbNode('p', '', Object.values(read).some(Boolean) ? `No matching name found in the available lists.` : 'Search is not available right now. Try again in a moment.'));
      out.push(none);
    }
    const note = fbNode('p', 'db-hint gs-note gs-outage',
      'Full search is temporarily unavailable. Only public humanoid, company and software names are included.' +
      (found.length > FALLBACK_LIMIT ? ` Showing the first ${FALLBACK_LIMIT} matches. Add a word to narrow the results.` : '') +
      (Object.values(read).every(Boolean) ? '' : ' Some of these lists could not be read just now, so matches may be missing.') + ' ');
    const retry = fbNode('button', 'btn ghost', 'Try full search again');
    retry.type = 'button';
    retry.dataset.retry = '';
    note.append(retry);
    out.push(note);
    panel.replaceChildren(...out);
  }
  $('db-panel').addEventListener('click', (e) => {
    if (state.current !== 'search' || !e.target.closest('[data-retry]')) return;
    renderSearch(currentSearch(), { reveal: true }).then(() => $('gs-head')?.focus({ preventScroll: true }));
  });
  function publicDescription(text) {
    const p = document.createElement('p');
    p.className = 'gs-desc';
    p.innerHTML = fmt(text);
    for (const source of p.querySelectorAll('a')) {
      if (source.hostname) source.textContent = source.hostname.replace(/^www\./, '');
    }
    return p;
  }
  const marked = (snip) => {
    if (!snip) return '';
    let out = '', at = 0;
    for (const [a, b] of snip.marks || []) { out += esc(snip.text.slice(at, a)) + `<mark>${esc(snip.text.slice(a, b))}</mark>`; at = b; }
    return `<p class="gs-snip"><span class="lbl">${esc(snip.label)}</span> ${out + esc(snip.text.slice(at))}</p>`;
  };
  const TRY = ['BMW', 'Figure 02', 'logistics Germany', 'almacén', 'machine tending', 'Agility'];
  // how: reveal brings the search box and the first hits into view; keepFilters leaves the filters as the reader had them.
  async function renderSearch(s, { reveal = false, keepFilters = false } = {}) {
    // Every render takes a turn, also one served from memory: an older answer arriving later never replaces it.
    const seq = ++searchSeq;
    state.current = 'search';
    document.title = 'Search · whyhumanoid';
    renderIndex();
    if (dlg && dlg.open) closeDlg();
    const input = $('gs-q');
    if (document.activeElement !== input) input.value = s.q;
    const panel = $('db-panel');
    panel.removeAttribute('aria-busy');
    // Free search (22 Dec 2026): every row of every category, Deployments included, with no account.
    const freeNote = 'Free search covers every row of every category, complete Deployments included, with no account.';
    if (!s.q.trim() && !s.tags.length && !s.category) {
      panel.innerHTML = `<div class="db-panel-head"><div><h2>Search the database</h2><p>Robots, companies, deployments, tasks, places and sectors across every category, with names, aliases and every field. Spanish words such as almacén, logística or EE. UU. work too.</p>` +
        `<p class="db-hint">${freeNote}</p></div></div>` +
        `<div class="gs-try"><span class="lbl">Try</span>${TRY.map((t) => `<a class="gs-chip" href="#${esc(searchHash({ q: t, tags: [], category: '', page: 1 }))}">${esc(t)}</a>`).join('')}</div>`;
      if (reveal) revealSearch();
      return;
    }
    const key = searchKey(s);
    let data = searchMemo.get(key);
    if (reveal && !scrollMemo.has(key)) revealSearch();
    if (!data) {
      panel.setAttribute('aria-busy', 'true');
      if (!panel.querySelector('.gs-res, .gs-none')) panel.innerHTML = '<p class="db-empty">Searching…</p>';
      const qs = new URLSearchParams({ q: s.q, tags: s.tags.join(','), category: s.category, page: String(s.page) });
      const { status, data: body } = await api(`/v1/search?${qs}`);
      if (seq !== searchSeq) return;
      panel.removeAttribute('aria-busy');
      if (parseHash()?.view !== 'search') return;
      if (status !== 200) {
        // The service is down (no answer or 5xx), not a refusal: an unfiltered query gets the limited name search.
        if ((status === 0 || status >= 500) && s.q.trim() && !s.tags.length && !s.category && s.page === 1) return searchFallback(s, seq);
        panelError('Search is not available right now. Try again in a moment.');
        return;
      }
      searchDown = false;
      data = body;
      if (!data.incomplete) searchMemo.set(key, data);
      if (searchMemo.size > 60) searchMemo.delete(searchMemo.keys().next().value);
    }
    const visitor = data.scope !== 'full';
    const from = (data.page - 1) * data.page_size + 1, to = from + data.results.length - 1;
    const anyFilter = data.active.length || data.category;
    const catTitle = (id) => state.datasets.find((d) => d.id === id)?.title || data.categories?.find((c) => c.id === id)?.title || id;
    const activeChips = anyFilter
      ? `<div class="gs-active" aria-label="Active filters">${data.category ? `<button type="button" class="gs-chip" data-rm-cat aria-label="Remove filter Category: ${esc(catTitle(data.category))}">Category: ${esc(catTitle(data.category))} <span aria-hidden="true">×</span></button>` : ''}` +
        data.active.map((t) => `<button type="button" class="gs-chip" data-rm-tag="${esc(t.id)}" aria-label="Remove filter ${esc(t.facet)}: ${esc(t.label)}">${esc(t.facet)}: ${esc(t.label)} <span aria-hidden="true">×</span></button>`).join('') +
        '<button type="button" class="btn ghost" data-clear>Clear all filters</button></div>'
      : '';
    const cats = data.categories.length
      ? `<div class="gs-group" role="group" aria-label="Category"><span class="lbl">Category</span>${data.categories.map((c) => `<button type="button" class="gs-chip" data-cat="${esc(c.id)}" aria-pressed="${c.active}">${esc(c.title)} <span class="n">${c.count}</span></button>`).join('')}</div>`
      : '';
    const facets = data.facets.map((f) => `<div class="gs-group" role="group" aria-label="${esc(f.label)}"><span class="lbl">${esc(f.label)}</span>${f.values.map((v) => `<button type="button" class="gs-chip" data-tag="${esc(v.id)}" aria-pressed="${v.active}">${esc(v.label)} <span class="n">${v.count}</span></button>`).join('')}</div>`).join('');
    // Closed by default, so the hits come first; open while the reader works in them, and as they were on Back.
    const memo = scrollMemo.get(key);
    const openFilters = memo?.filters || (keepFilters && panel.querySelector('.gs-filters')?.open);
    const filters = (data.total > 1 || anyFilter) && (cats || facets) ? `<details class="gs-filters"${openFilters ? ' open' : ''}><summary>Filters${anyFilter ? ` · ${data.active.length + (data.category ? 1 : 0)} active` : ''}</summary><div class="gs-groups">${cats}${facets}</div></details>` : '';
    // A published dataset provider (16 Dec 2026) shows its evidence status, review date, full limitations and sources
    // with the result, never only inside a cut snippet.
    const providerBlock = (p) => !p ? '' :
      `<div class="gs-prov"><p class="gs-warn"><span class="lbl">Evidence</span> ${esc(p.evidence_label)} · reviewed ${esc(p.reviewed_at)}</p>` +
      `<p class="gs-lim"><span class="lbl">Limitations</span> ${esc(p.limitations)}</p>` +
      `<p class="gs-src"><span class="lbl">Sources</span> ${p.sources.map((x) => `<a href="${esc(x.url)}" rel="noopener noreferrer" target="_blank">${esc(x.title)}</a>`).join(' · ')}</p></div>`;
    const results = data.results.map((r) => `<li><div class="gs-meta"><span class="lbl">${esc(r.category_title)}</span>${r.provider ? '<span class="lbl">Data provider</span>' : ''}</div><a class="gs-title" href="${r.link.startsWith('/') ? `https://whyhumanoid.com${esc(r.link)}` : `#${esc(r.link)}`}" data-res>${esc(r.title)}</a>${r.subtitle ? `<div class="gs-sub">${esc(r.subtitle)}</div>` : ''}${marked(r.snippet)}${providerBlock(r.provider)}</li>`).join('');
    // A source that could not be read makes the search incomplete: never "no results", and never kept in memory.
    const partial = data.incomplete
      ? '<p class="db-hint" role="status" data-incomplete>Other Robots model and case search is temporarily unavailable. The results below may be incomplete.</p>'
      : '';
    // An exact robot version the catalogue does not record: say so, with the models it does record under that name.
    // A recorded model links to its profile only when this answer carries that model's own result with a site path.
    const gap = data.identity_gap;
    const profiles = new Map(data.results
      .filter((r) => r.record_type === 'model' && r.identity?.model_id && /^\/(?:other-robots\/models|humanoids|robots)\/[a-z0-9-]+\/$/.test(r.link ?? ''))
      .map((r) => [r.identity.model_id, r.link]));
    const knownModel = (m) => {
      const name = esc([m.manufacturer, m.name].filter(Boolean).join(' '));
      const link = profiles.get(m.model_id);
      return link ? `<a href="https://whyhumanoid.com${esc(link)}">${name}</a>` : name;
    };
    const known = gap?.known_models ?? [];
    const gapNote = gap
      ? `<p class="db-hint" role="status" data-identity-gap>No catalogue record names the exact version “${esc(gap.requested)}”.${known.length ? ` Recorded models with that name: ${known.map(knownModel).join('; ')}.` : ''}${data.total ? ' The results below only mention it.' : ''}</p>`
      : '';
    const none = data.incomplete
      ? '<div class="gs-none db-empty"><p>Some catalogue results are temporarily unavailable. Try again shortly.</p></div>'
      : gap && known.length
        ? `<div class="gs-none db-empty"><p>${anyFilter ? 'Remove a filter or search' : 'Search'} for a recorded model name, or try a different keyword.</p></div>`
        : `<div class="gs-none db-empty"><p>${anyFilter ? 'Remove a filter or try' : 'Try'} a shorter name or a different keyword.</p></div>`;
    const heading = !data.total && data.incomplete
      ? `Search incomplete${s.q ? ` for “${esc(s.q)}”` : ''}`
      : `${data.total || 'No'} result${data.total === 1 ? '' : 's'}${s.q ? ` for “${esc(s.q)}”` : ''}`;
    const pager = data.pages > 1
      ? `<nav class="gs-pager" aria-label="Result pages"><button type="button" class="btn ghost" data-page="${data.page - 1}"${data.page <= 1 ? ' disabled' : ''}>Previous</button><span class="lbl">${from}–${to} of ${data.total} · page ${data.page} of ${data.pages}</span><button type="button" class="btn ghost" data-page="${data.page + 1}"${data.page >= data.pages ? ' disabled' : ''}>Next</button></nav>`
      : '';
    panel.innerHTML =
      `<h2 id="gs-head" class="gs-head" tabindex="-1">${heading}</h2>` +
      partial + gapNote + activeChips + filters +
      (data.total ? `<ol class="gs-res" start="${from}">${results}</ol>${pager}` : none) +
      `<p class="db-hint gs-note">${visitor ? 'Search covers the public catalogue. Open a deployment case to read the complete record and history.' : freeNote}</p>`;
    if (memo) { window.scrollTo(0, memo.y); scrollMemo.delete(key); } else if (reveal) revealSearch();
    if (data.total === 1) describeLoneHit(data, seq);
  }
  $('db-panel').addEventListener('click', (e) => {
    if (state.current !== 'search') return;
    const s = currentSearch();
    const el = e.target.closest('[data-tag],[data-cat],[data-rm-tag],[data-rm-cat],[data-clear],[data-page],[data-res],[data-access]');
    if (!el) return;
    if (el.hasAttribute('data-access')) { $('access').scrollIntoView({ block: 'start' }); ($('email').offsetParent ? $('email') : $('checkout')).focus({ preventScroll: true }); return; }
    if (el.hasAttribute('data-res')) { scrollMemo.set(searchKey(s), { y: window.scrollY, filters: Boolean($('db-panel').querySelector('.gs-filters')?.open) }); return; }
    e.preventDefault();
    if (el.dataset.tag) { const t = el.dataset.tag; s.tags = s.tags.includes(t) ? s.tags.filter((x) => x !== t) : [...s.tags, t]; s.page = 1; }
    else if (el.dataset.cat) { s.category = s.category === el.dataset.cat ? '' : el.dataset.cat; s.page = 1; }
    else if (el.dataset.rmTag) { s.tags = s.tags.filter((x) => x !== el.dataset.rmTag); s.page = 1; }
    else if (el.hasAttribute('data-rm-cat')) { s.category = ''; s.page = 1; }
    else if (el.hasAttribute('data-clear')) { s.tags = []; s.category = ''; s.page = 1; }
    else if (el.dataset.page) {
      s.page = Number(el.dataset.page);
      goSearch(s, true, { reveal: true }).then(() => $('gs-head')?.focus({ preventScroll: true }));
      return;
    }
    const focusKey = el.dataset.tag || el.dataset.cat;
    goSearch(s, true, { keepFilters: true }).then(() => {
      // Keep the keyboard where it was: on the same chip, or on the search box when the chip went away.
      const again = focusKey && $('db-panel').querySelector(`[data-tag="${CSS.escape(focusKey)}"],[data-cat="${CSS.escape(focusKey)}"]`);
      (again || $('gs-q')).focus({ preventScroll: true });
    });
  });
  $('gs-form').addEventListener('submit', (e) => {
    e.preventDefault();
    clearTimeout(typing);
    const s = currentSearch();
    goSearch({ ...s, q: $('gs-q').value.trim(), page: 1 }, true, { reveal: true }).then(() => {
      // On a touch screen the keyboard would cover the hits: leave the box, for the result count.
      if (window.matchMedia?.('(pointer: coarse)').matches) $('gs-head')?.focus({ preventScroll: true });
    });
  });
  $('gs-q').addEventListener('input', () => {
    clearTimeout(typing);
    typing = setTimeout(() => {
      const onSearch = parseHash()?.view === 'search';
      const s = currentSearch();
      const q = $('gs-q').value.trim();
      if (!onSearch && !q) return;
      goSearch({ ...s, q, page: 1 }, !onSearch, { reveal: true });
    }, 300);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest('input, textarea, select, [contenteditable="true"]') || (dlg && dlg.open)) return;
    e.preventDefault();
    $('gs-q').focus();
    $('gs-q').select();
  });

  // Router. Plain links change the hash (one history entry each); cards update it in place.
  let rendered = null;
  async function showOAuth(id) {
    mark('oauth'); const t = claim('Connect a planning agent'), panel = $('db-panel');
    if (!state.session) { loaded(); panel.innerHTML = '<h2>Connect a planning agent</h2><p>Sign in above to choose one project and review the requested permissions. No project is shared until you approve.</p>'; return; }
    const result = await api('/v1/mcp-oauth/consent/' + encodeURIComponent(id));
    if(stale(t)) return;
    loaded();
    if (result.status !== 200) { panel.innerHTML = '<h2>Connection expired</h2><p>Start the connection again in ChatGPT or Claude.</p>'; return; }
    const d = result.data;
    const labels = { 'catalogue:read': 'Read the catalogue with my current data access', 'planner:read': 'Read the selected private project', 'planner:write': 'Fill and edit the project draft', 'planner:media': 'Upload private photos and videos for this project', 'planner:request': 'Request the report after my instruction (no payment)', 'watchlists:read': 'Read my watchlists and their changes', 'watchlists:write': 'Create, edit, review and delete my watchlists' };
    panel.innerHTML = '<h2>Connect ' + esc(d.client_name) + '</h2><p>This client identifies itself as <b>' + esc(d.client_name) + '</b>. The response returns to <b>' + esc(d.redirect_host) + '</b>. Approve only a connection you started.</p>' +
      '<form id="oauth-consent">' + (d.scopes.some(s => s.startsWith('planner:')) ? '<label>Client project <select name="case_id"><option value="">Choose a project</option>' + d.cases.map(c => '<option value="' + esc(c.id) + '">' + esc(c.name + (c.client ? ' · ' + c.client : '')) + '</option>').join('') + '</select></label>' + (!d.cases.length ? '<p>You need an active Planner project. <a href="#planner">Open the Planner</a>, then restart the connection.</p>' : '') : '') +
      '<fieldset><legend>Permissions for this connection</legend>' + d.scopes.map(scope => '<label><input type="checkbox" name="scope" value="' + esc(scope) + '" ' + (scope === 'planner:read' ? 'checked' : '') + '> ' + esc(labels[scope] || scope) + '</label>').join('') + '</fieldset><p>The agent works within the chosen permissions. Review its drafts and attachments. You can revoke this connection under <a href="#keys">API keys</a>.</p><button class="btn" type="submit">Approve connection</button> <button class="btn ghost" type="button" id="oauth-deny">Cancel</button><p id="oauth-message" role="status"></p></form>';
    const send = async allow => {
      const form = $('oauth-consent'); const selected = [...form.querySelectorAll('[name=scope]:checked')].map(e => e.value);
      if (allow && (!selected.length || selected.some(s => s.startsWith('planner:') && s !== 'planner:read') && !selected.includes('planner:read'))) { $('oauth-message').textContent = 'Select read access before granting project changes.'; return; }
      if (allow && selected.some(s => s.startsWith('planner:')) && !form.elements.case_id?.value) { $('oauth-message').textContent = 'Choose the client project.'; return; }
      form.querySelectorAll('button').forEach(b => b.disabled = true);
      const r = await api('/v1/mcp-oauth/consent/' + encodeURIComponent(id), { method: 'POST', body: { allow, case_id: form.elements.case_id?.value || null, scopes: selected } });
      if (r.status === 200 && r.data.redirect) { location.assign(r.data.redirect); return; }
      $('oauth-message').textContent = 'The connection could not be approved. Restart it in your agent.'; form.querySelectorAll('button').forEach(b => b.disabled = false);
    };
    $('oauth-consent').addEventListener('submit', e => { e.preventDefault(); send(true); });
    $('oauth-deny').addEventListener('click', () => send(false));
  }

  function parseHash() {
    const raw = location.hash.slice(1);
    if (/^search(\?|$)/.test(raw)) return { view: 'search', ...searchParams(raw) };
    let h = raw;
    try { h = decodeURIComponent(h); } catch { /* keep raw */ }
    let m;
    if ((m = /^robot\/(\d+)$/.exec(h))) return { view: 'robot', id: Number(m[1]) };
    if ((m = /^company\/([A-Za-z0-9_.-]+)$/.exec(h))) return { view: 'company', id: m[1] };
    if (h === 'reports') return { view: 'reports' };
    if ((m = /^reports\?service=(investment-thesis|humanoid-adoption-assessment|component-manufacturing-study)$/.exec(h))) return { view: 'reports', service: m[1] };
    if ((m = /^requests\/(req_[A-Za-z0-9_-]+)$/.exec(h))) return { view: 'request', id: m[1] };
    if ((m = /^ops\/requests\/(req_[A-Za-z0-9_-]+)$/.exec(h))) return { view: 'requestOps', id: m[1] };
    if ((m = /^reports\/(ord_[A-Za-z0-9_-]+)$/.exec(h))) return { view: 'order', id: m[1] };
    // Deployment case history (1 Dec 2026): the What changed list with its filters, and one case's history.
    if ((m = /^deployment-updates(?:\?(.*))?$/.exec(raw)) || (m = /^deployment-updates\/.+$/.exec(h))) return { view: 'updates', query: m[1] ?? '' };
    // One milestone of a case: #case/<deployment_id>/<update_id> (stable, survives reload and opens in a new tab).
    if ((m = /^case\/([A-Za-z0-9_.:-]+?)(?:\/(du_[0-9a-f]{12}))?$/.exec(h))) return { view: 'case', id: m[1], update: m[2] ?? null };
    // Deployment Planner (2 Dec 2026): #planner, #planner/<case>[/<tab>][?f=overdue|blocked], and the operator's release.
    // A published case's link into the Planner comparison (WH-PD3-20261207): #planner/compare/<deployment_id>.
    if ((m = /^planner\/compare\/(dep_[a-z0-9_]{1,80})$/.exec(h))) return { view: 'planner', id: null, tab: null, compareDep: m[1] };
    // WH-EVAL3: a published benchmark result's link into an acceptance-trial draft: #planner/acceptance/<result_id>.
    if ((m = /^planner\/acceptance\/(res-[a-z0-9-]{1,200})$/.exec(h))) return { view: 'planner', id: null, tab: null, acceptanceResult: m[1] };
    // Conceptual task replay (24 Dec 2026): the frozen scene of an issued release, or the synthetic example. The PDF links here.
    if ((m = /^planner\/(case_[A-Za-z0-9_-]{6,64})\/replay\/(rel_[A-Za-z0-9_-]{6,64}|example)(?:\?lang=(en|es))?$/.exec(h))) return { view: 'planner', id: m[1], tab: 'replay', release: m[2], lang: m[3] ?? 'en' };
    if ((m = /^planner(?:\/(case_[A-Za-z0-9_-]{6,64})(?:\/([a-z]+))?)?(?:\?.*)?$/.exec(h))) return { view: 'planner', id: m[1] ?? null, tab: m[2] ?? null };
    // Industrial Diversification Planner (21 Dec 2026): #industrial, #industrial/<plan or example>[/<section>[/<card or version>]].
    if ((m = /^industrial(?:\/(idp_[A-Za-z0-9_-]{6,64}|example-(?:machining|plastics))(?:\/([a-z]+)(?:\/([A-Za-z0-9_-]{1,80}))?)?)?$/.exec(h))) return { view: 'industrial', id: m[1] ?? null, tab: m[2] ?? null, sub: m[3] ?? null };
    if ((m = /^ops\/planner\/(ord_[A-Za-z0-9_-]+)$/.exec(h))) return { view: 'opsPlanner', id: m[1] };
    if ((m = /^oauth\/(moa_[A-Za-z0-9_-]+)$/.exec(h))) return { view: 'oauth', id: m[1] };
    if (h === 'keys') return { view: 'keys' };
    if (h === 'watchlists') return { view: 'watchlists', id: null };
    if ((m = /^watchlists\/(wl_[A-Za-z0-9_-]{6,64})$/.exec(h))) return { view: 'watchlists', id: m[1] };
    if (h === 'ops') return { view: 'ops' };
    if ((m = /^ops\/(ord_[A-Za-z0-9_-]+)$/.exec(h))) return { view: 'ops', id: m[1] };
    if ((m = /^([a-z0-9-]+)\/(.+)$/.exec(h)) && state.datasets.some((d) => d.id === m[1])) return { view: 'record', dataset: m[1], id: m[2] };
    if (/^[a-z0-9-]+$/.test(h) && (!state.datasets.length || state.datasets.some((d) => d.id === h))) return { view: 'dataset', id: h };
    return null;
  }
  function setHash(h, pushEntry) {
    if (location.hash === '#' + h) return;
    try { history[pushEntry ? 'pushState' : 'replaceState'](null, '', location.pathname + location.search + '#' + h); } catch { location.hash = h; }
    rendered = location.hash;
  }
  async function render(force = false) {
    if (!force && rendered === location.hash) return;
    rendered = location.hash;
    // A new view: responses for the previous one are dropped, and a pending questionnaire autosave is cancelled.
    viewToken += 1;
    // Leaving a questionnaire never loses typing: the unsaved answers captured at the last keystroke are sent now.
    flushDraft();
    if (plDlg?.open) plCloseDlg(true);
    // Every pending Planner change lands in its own case before another view (or case) is drawn.
    await plFlush();
    if (window.IDPApp) { window.IDPApp.leave(); await window.IDPApp.flush(); }
    const r = parseHash() || { view: 'dataset', id: 'deployments' };
    renderAccess();
    if (r.view === 'robot') await showRobot(r.id);
    else if (r.view === 'company') await showCompany(r.id);
    else if (r.view === 'record') await showRecord(r.dataset, r.id);
    else if (r.view === 'search') await renderSearch(r, { reveal: !force });
    else if (r.view === 'reports') await showReports(r.service);
    else if (r.view === 'order') await showOrder(r.id);
    else if (r.view === 'request') await showRequest(r.id);
    else if (r.view === 'requestOps') await showRequestOps(r.id);
    else if (r.view === 'updates') await showUpdates(r.query);
    else if (r.view === 'case') await showCase(r.id, r.update);
    else if (r.view === 'planner') await showPlanner(r);
    else if (r.view === 'industrial') await showIndustrial(r);
    else if (r.view === 'opsPlanner') await showOpsPlanner(r.id);
    else if (r.view === 'oauth') await showOAuth(r.id);
    else if (r.view === 'keys') await showKeys();
    else if (r.view === 'watchlists') await showWatchlists(r.id);
    else if (r.view === 'ops') await showOps(r.id);
    else await show(r.id);
  }

  // ---- Deployment case history (1 Dec 2026, ops/deployments/history-contract.md) ---------------------------------------
  // What changed: reviewed milestones from GET /v1/datasets/deployment-updates (every field, free for everyone since
  // 22 Dec 2026; its /preview only as a fallback), with the same filters as the API and MCP, kept in the hash.
  // Case history (#case/<deployment_id>): the timeline with summaries, limitations, date bases, previous records and a
  // link to every record.
  const CHANGE = { additional_evidence: 'Additional evidence', documented_stage_change: 'Documented stage change', new_task_or_expansion: 'New task or expansion', additional_corroboration: 'Additional corroboration', reported_results: 'Reported results', catalogue_correction: 'Catalogue correction', reported_pause_or_closure: 'Reported pause or closure' };
  const ORIGIN = { historical_backfill: 'Historical backfill', product_update: 'Product update' };
  const BASIS = { stated_in_source: 'Event date stated in a source', not_established_for_this_group: 'Event date not established for this group' };
  const UPD_FILTERS = ['basis', 'from', 'to', 'change_type', 'include_uncertain', 'company', 'robot', 'sector', 'country', 'q', 'deployment_id', 'offset'];
  const UPD_PAGE = 25;
  const dateList = (ds) => (ds || []).length ? (ds.length === 1 ? 'Source published ' + esc(ds[0]) : 'Sources published ' + ds.map(esc).join(', ')) : 'Source date not recorded';
  const typeList = (ts) => (ts || []).map((t) => esc(CHANGE[t] || human(t))).join(' · ');
  const recLinks = (ids) => (ids || []).map((r) => `<a href="#deployments/${encodeURIComponent(r)}">${esc(r)}</a>`).join(', ');
  // Every field for everyone since 22 Dec 2026; the public /preview only if an older API refuses the full endpoint.
  async function updatesFetch(qs) {
    if (catalogueOpen()) {
      const res = await api(`/v1/datasets/deployment-updates?${qs}`);
      if (res.status !== 401 && res.status !== 403) return { res, all: true };
      if (full()) await refreshMe();
      if (!full()) state.openDenied = true;
      if (catalogueOpen()) return { res: await api(`/v1/datasets/deployment-updates?${qs}`), all: true };
    }
    return { res: await api(`/v1/datasets/deployment-updates/preview?${qs}`, { auth: false }), all: false };
  }
  function milestoneHtml(u, { caseLink = true } = {}) {
    const when = [dateList(u.source_publication_dates)];
    when.push(u.first_published_at ? 'Published on Why Humanoid? ' + esc(String(u.first_published_at).slice(0, 10)) : u.origin === 'historical_backfill' ? 'Historical backfill: no product publication time' : 'Not yet published on Why Humanoid?');
    if ('event_date_basis' in u) when.push(esc(BASIS[u.event_date_basis] || human(u.event_date_basis || 'not recorded')) + (nz(u.event_date) ? ': ' + esc(u.event_date) : ''));
    const order = u.order === 'not_established' ? '<p class="rel-note">Its source dates overlap another milestone of this case, so their order is not established.</p>' : u.order === 'undated' ? '<p class="rel-note">No source date: listed apart, in no order.</p>' : '';
    const perma = `#case/${encodeURIComponent(u.deployment_id)}/${encodeURIComponent(u.update_id)}`;
    return `<li class="claim upd" data-update="${esc(u.update_id)}"${caseLink ? '' : ` id="m-${esc(u.update_id)}" tabindex="-1"`}><div class="claim-h"><span class="task">${typeList(u.change_types)}</span> <span class="lbl">${esc(ORIGIN[u.origin] || human(u.origin || ''))}${u.match === 'uncertain' ? ' · uncertain date match' : ''}</span></div>` +
      `<p class="facts">${when.join(' · ')}</p>` + order +
      (nz(u.summary) ? `<p class="metric"><b>Summary.</b> ${esc(u.summary)}</p>` : '') +
      (nz(u.limitations) ? `<p class="facts"><b>Limitations.</b> ${esc(u.limitations)}</p>` : '') +
      `<p class="facts">Records: ${recLinks(u.record_ids)}${(u.previous_record_ids || []).length ? ` · follows ${recLinks(u.previous_record_ids)}` : ''}${nz(u.supersedes_update_id) ? ` · corrects ${esc(u.supersedes_update_id)}: ${esc(u.correction_reason || '')}` : ''}</p>` +
      (caseLink ? `<a class="db-open" href="${perma}">Case history</a>` : `<a class="upd-perma" href="${perma}">Link to this milestone</a>`) + '</li>';
  }
  async function showUpdates(query) {
    mark('deployment-updates');
    if (dlg && dlg.open) closeDlg();
    const t = claim('Deployments: what changed');
    const p = new URLSearchParams(query || '');
    const send = new URLSearchParams();
    UPD_FILTERS.forEach((k) => (k === 'change_type' ? p.getAll(k) : [p.get(k)]).forEach((v) => { if (nz(v)) send.append(k, v); }));
    send.set('limit', String(UPD_PAGE));
    const { res, all: sub_ } = await updatesFetch(send);
    if (stale(t)) return;
    loaded();
    const { status, data } = res;
    const opt = (v, l, cur) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(l)}</option>`;
    const val = (k) => esc(p.get(k) || '');
    const types = p.getAll('change_type');
    const field = (name, label, control) => `<label><span class="lbl">${label}</span>${control}</label>`;
    const text = (name, extra = '') => `<input name="${name}" value="${val(name)}" autocomplete="off"${extra}>`;
    const form = `<form class="upd-f" id="upd-f" aria-label="Filter what changed">` +
      field('basis', 'Date basis', `<select name="basis">${opt('', 'Any (newest source first)', p.get('basis') || '')}${opt('product', 'Published on Why Humanoid?', p.get('basis') || '')}${opt('source', 'Source publication date', p.get('basis') || '')}</select>`) +
      field('from', 'From', text('from', ' placeholder="YYYY, YYYY-MM or YYYY-MM-DD" inputmode="numeric"')) +
      field('to', 'To', text('to', ' placeholder="YYYY-MM" inputmode="numeric"')) +
      field('change_type', 'Change type', `<select name="change_type"><option value="">Any</option>${Object.entries(CHANGE).map(([k, l]) => opt(k, l, types[0] || '')).join('')}</select>`) +
      field('company', 'Company', text('company')) + field('robot', 'Robot', text('robot')) + field('sector', 'Sector', text('sector')) + field('country', 'Country', text('country')) +
      field('q', 'Text', `<input type="search" name="q" value="${val('q')}" autocomplete="off">`) +
      `<label class="upd-check"><input type="checkbox" name="include_uncertain" value="false"${p.get('include_uncertain') === 'false' ? ' checked' : ''}> <span>Leave out uncertain date matches</span></label>` +
      `<div class="upd-act"><button type="submit" class="btn">Apply filters</button><a href="#deployment-updates">Clear</a></div></form>`;
    const intro = `<p>Reviewed milestones of deployment cases. Each groups existing records about one event. Product publication (when Why Humanoid? first published an update) and source publication are separate date bases; historical backfill never counts as a product update. ${sub_ ? 'Summaries and limitations are interpretation of the sources, not verified facts.' : '<b>Public fields only:</b> the server sent no summaries, limitations or case histories right now. They are free for everyone; reload later.'}</p>`;
    let body;
    if (status === 400) body = `<p class="db-empty" role="alert">These filters are not valid: ${esc(data?.detail || data?.error || 'check the dates')}. Dates are YYYY, YYYY-MM or YYYY-MM-DD and need a date basis.</p>`;
    else if (status !== 200 || !Array.isArray(data?.rows)) body = '<p class="db-empty">The case history could not be loaded. Reload the page to try again.</p>';
    else if (!data.rows.length) body = `<p class="db-empty">${p.get('basis') === 'product' && !data.filters?.from ? 'No product updates published yet. <a href="#deployment-updates?basis=source">See the history by source date</a>.' : 'No milestone matches these filters.'}</p>`;
    else {
      const off = data.offset || 0;
      const nav = (o) => { const x = new URLSearchParams(p); if (o) x.set('offset', String(o)); else x.delete('offset'); return '#deployment-updates?' + x; };
      body = `<p class="lbl" role="status">${off + 1} to ${off + data.rows.length} of ${data.total} milestones</p><ul class="dep upd-l">${data.rows.map((u) => milestoneHtml(u)).join('')}</ul>` +
        `<p>${off > 0 ? `<a href="${esc(nav(Math.max(0, off - UPD_PAGE)))}">Previous page</a> ` : ''}${off + data.rows.length < data.total ? `<a href="${esc(nav(off + UPD_PAGE))}">Next page</a>` : ''}</p>`;
    }
    $('db-panel').innerHTML = `<div class="db-panel-head"><div><h2 id="db-title">Deployments: what changed</h2>${intro}</div></div>${form}${body}${sub_ ? '' : relLock()}`;
    $('upd-f').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target), x = new URLSearchParams();
      for (const [k, v] of f) if (nz(v)) x.append(k, String(v).trim());
      setHash('deployment-updates' + (x.toString() ? '?' + x : ''), true);
      render(true).then(revealRoute);
    });
  }
  // Read only reviewed public cases. Never interpret a status as a result.
  function outcomeReviewHtml(data, slug) {
    const r = data?.cases?.[slug];
    if (!Array.isArray(r?.target) || !Array.isArray(r?.result)) return '';
    const side = (title, items) => items.length ? `<h4>${title}</h4>${items.map(x =>
      `<p>${esc(x.text)} <span class="lbl">${/^https?:\/\//i.test(x.url) ? link(x.url, x.publisher) : esc(x.publisher)} · ${esc(x.date || 'undated')}</span></p>`).join('')}` : '';
    return `<section class="claim"><h3>Objectives and results · ${esc(r.label)}</h3>
      ${side('Announced objective', r.target)}${side('Reported evidence', r.result)}
      ${r.assessment ? `<p><b>Assessment</b> ${esc(r.assessment)}</p>` : ''}
      ${r.cause ? `<p><b>Reported explanation</b> ${esc(r.cause)}</p>` : ''}
      ${r.research ? `<h4>What would change our assessment?</h4>
        ${r.research.calculation ? `<p><b>whyhumanoid calculation</b> ${esc(r.research.calculation)}</p>` : ''}
        <p><b>${esc(r.research.question)}</b></p><p>${esc(r.research.check)}</p>
        <a href="/deployments/#research-notes">Browse research notes</a>` : ''}
      <p class="lbl"><a href="/deployments/${encodeURIComponent(slug)}/#outcomes">Case review · ${esc(data.reviewed)}</a></p></section>`;
  }
  async function showCase(depId, updateId = null) {
    mark('deployment-updates');
    if (dlg && dlg.open) closeDlg();
    const t = claim('Case history');
    const q = `deployment_id=${encodeURIComponent(depId)}&limit=100`;
    const { res } = await updatesFetch(q);
    const dep = await load('deployments').catch(() => null);
    const slug = depId.replace(/^dep_/, '').replace(/_/g, '-').toLowerCase();
    const outcomeData = /^dep_[a-z0-9_]+$/.test(depId) ? await siteJson('/assets/deployment-graphics/outcomes.json').catch(() => null) : null;
    const scopeHtml = /^dep_[a-z0-9_]{1,80}$/.test(depId) ? await pdCaseScopeHtml(depId).catch(() => '') : '';
    if (stale(t)) return;
    loaded();
    if (res.status !== 200) { $('db-panel').innerHTML = '<h2 id="db-title">Case history</h2><p class="db-empty">This case history could not be loaded. Reload the page to try again.</p>'; return; }
    const d = res.data, c = d.case || {};
    const records = dep ? dep.rows.filter((r) => r.deployment_id === depId) : [];
    const head = records[0] ? [records[0].organization_name, [records[0].manufacturer, records[0].robot_model].filter(nz).join(' ')].filter(nz).join(' · ') : depId;
    const latest = c.latest ? (c.latest.established ? 'Latest milestone: ' + typeList(c.latest.candidates[0].change_types) + ' (' + dateList(c.latest.candidates[0].source_publication_dates) + ').' : 'Latest milestones, in no established order by their source dates: ' + c.latest.candidates.map((x) => typeList(x.change_types) + ' (' + dateList(x.source_publication_dates) + ')').join('; ') + '.') : '';
    let body = outcomeReviewHtml(outcomeData, slug) + `<p><b>${esc(c.coverage?.label || 'History not yet reviewed')}.</b> ${latest}</p>`;
    if (d.history) {
      const h = d.history;
      body += h.milestones.length || h.undated.length
        ? `<h3>Timeline by source publication</h3><ol class="dep upd-l">${h.milestones.map((u) => milestoneHtml(u, { caseLink: false })).join('')}</ol>` + (h.undated.length ? `<h3>Undated milestones</h3><ol class="dep upd-l">${h.undated.map((u) => milestoneHtml(u, { caseLink: false })).join('')}</ol>` : '') + `<p class="rel-note">${esc(h.order)}</p>`
        : '<p class="rel-empty">No reviewed history for this case yet. Its records are listed below.</p>';
    } else body += (d.rows || []).length ? `<ul class="dep upd-l">${d.rows.map((u) => milestoneHtml(u, { caseLink: false })).join('')}</ul>` + relLock() : relLock();
    body += scopeHtml;
    body += records.length ? `<h3>Every record of this case (${records.length})</h3><ul class="dep">${records.map((r) => `<li class="claim"><div class="claim-h"><span class="task">${esc(r.record_id)}</span></div><p class="facts">${esc(r.source_publisher || r.source_title || 'Source')} · ${nz(r.publication_date) ? 'published ' + esc(r.publication_date) : 'publication date not recorded'}</p><a class="db-open" href="#deployments/${encodeURIComponent(r.record_id)}">View all data</a></li>`).join('')}</ul>` : '';
    $('db-panel').innerHTML = `<div class="db-panel-head"><div><h2 id="db-title">Case history: ${esc(head)}</h2><p class="lbl">${esc(depId)} · <a href="#deployment-updates?deployment_id=${encodeURIComponent(depId)}">This case in What changed</a> · <a href="#deployment-updates">All cases</a></p></div></div>${body}`;
    // A milestone link: highlight it and move focus there (revealRoute scrolls to it); say so if it is not served.
    if (updateId) {
      const el = document.getElementById('m-' + updateId);
      if (el) { el.classList.add('upd-hl'); el.focus({ preventScroll: true }); }
      else notice('That milestone is not in this case\'s current history. It may have been corrected, or be under review after a source change.');
    }
  }
  // Scrolling below the sticky header, whatever its height at this width: the element's top lands just under the
  // header's bottom edge. Run after layout is final (two animation frames), once per navigation, and never followed by
  // another scroll, so a milestone target is not overridden by the panel.
  const nextFrame = (fn) => (window.requestAnimationFrame ? requestAnimationFrame(() => requestAnimationFrame(fn)) : setTimeout(fn, 0));
  function revealTop(el) {
    if (!el) return;
    setHeadHeight();
    const head = Math.max(0, document.querySelector('header')?.getBoundingClientRect().bottom ?? 0);
    scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - head - 12), behavior: 'auto' });
  }
  function revealRoute() {
    const r = parseHash();
    nextFrame(() => {
      const target = r?.view === 'case' && r.update ? document.getElementById('m-' + r.update) : null;
      revealTop(target || $('db-panel'));
    });
  }

  // ---- Custom reports, agent access and the operator queue (25 Nov 2026) -------------------------------------------
  // Reports: one-off services, separate from the subscription. The order and its private questionnaire live
  // on the server (every read and write needs this account's session); the browser only renders them.
  const ORD = { services: null, forms: {}, timer: null, saving: false, current: null, pending: null, flushing: null };
  // Unsaved questionnaire answers: { orderId, answers }, captured from the form at each change while it is on screen.
  // flushDraft() sends them at once (on leaving the view, or when the autosave timer fires) and never reads the page.
  function flushDraft() {
    clearTimeout(ORD.timer);
    const p = ORD.pending;
    ORD.pending = null;
    if (!p) return ORD.flushing;
    // A draft that could not reach the server (connection, server error) is kept for the next try, unless newer typing
    // has replaced it; reopening the order shows it.
    const job = api(`/v1/reports/${p.requestId ? "requests/" + p.requestId : "orders/" + p.orderId}/draft`, { method: 'POST', body: { answers: p.answers } })
      .then((r) => { if ((r.status === 0 || r.status >= 500) && !ORD.pending) ORD.pending = p; return r; });
    ORD.flushing = job.finally(() => { if (ORD.flushing === job) ORD.flushing = null; });
    return job;
  }
  // These views are not categories: the category list shows none as current.
  const mark = (id) => { state.current = id; renderIndex(); };
  // Each of these views claims the panel with a token and shows "Loading" at once; a response that arrives after the
  // visitor has moved on (an order still loading when they click Custom reports) is dropped, never painted over the
  // newer view.
  let viewToken = 0;
  const claim = (title) => { pvStop(); const t = ++viewToken; $('db-panel').setAttribute('aria-busy', 'true'); $('db-panel').innerHTML = `<h2 id="db-title">${esc(title)}</h2><p class="lbl">Loading…</p>`; return t; };
  const stale = (t) => t !== viewToken;
  const loaded = () => $('db-panel').removeAttribute('aria-busy');
  const SUPPORT = 'javier@integrarobot.com';
  const ORDER_STATUS = {
    pending_payment: ['Waiting for payment', 'warn'],
    awaiting_questionnaire: ['Questionnaire open', 'warn'],
    awaiting_report: ['Questionnaire received · report in preparation', 'ok'],
    in_progress: ['Report in preparation', 'ok'],
    delivered: ['Report emailed', 'ok'],
    cancelled: ['Checkout cancelled · nothing charged', ''],
    payment_failed: ['Payment failed · nothing charged', 'bad'],
  };
  const PROBLEM = { required: 'Required', too_long: 'Too long', not_a_web_address: 'Enter a full web address (https://…)', not_an_option: 'Choose one of the options', must_be_true: 'Tick to confirm', one_to_three_tasks: 'One to three tasks', not_text: 'Enter text' };
  const when = (t) => new Date(t * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const statusBadge = (s) => { const [t, c] = ORDER_STATUS[s] || [s, '']; return `<span class="state ${c}">${esc(t)}</span>`; };

  async function reportServices() {
    if (!ORD.services) { const { status, data } = await api('/v1/reports/services', { auth: false }); ORD.services = status === 200 ? data : null; }
    return ORD.services;
  }
  // A request keeps the form version it was answered with: the Spanish diversification form (17 Dec 2026) is fetched by
  // its version, so its answers are never shown or validated against the English labels.
  const SPANISH_FORM = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}\.es\.\d+$/.test(v);
  async function formFor(service, intake = false, version = null) {
    const es = intake && SPANISH_FORM(version), key = service + (intake ? ':intake' : '') + (es ? ':' + version : '');
    if (!ORD.forms[key]) { const { status, data } = await api(`/v1/reports/questionnaire/${service}${intake ? '?intake=1' : ''}${es ? '&version=' + encodeURIComponent(version) : ''}`, { auth: false }); if (status === 200) ORD.forms[key] = data; }
    return ORD.forms[key];
  }

  const deploymentRequest = '<p>EUR 1,000 plus VAT by bank transfer. We deliver within 7 days of receiving your completed questionnaire. Mention your existing case when you return it.</p><p><a class="btn" href="https://whyhumanoid.com/robot-deployment-report/">Request the questionnaire</a> · <a lang="es" href="https://whyhumanoid.com/es/despliegue-de-robots/">Solicitar en español</a></p>';
  async function showReports(service) {
    const panel = $('db-panel');
    mark('reports');
    const t = claim('Custom reports');
    const svc = await reportServices();
    if (stale(t)) return;
    if (!svc) { panel.innerHTML = `<p>Custom reports are not available right now. Write to <a href="mailto:${SUPPORT}">${SUPPORT}</a>.</p>`; return; }
    let orders = [], requests = [];
    if (state.session) { const r = await api('/v1/reports/orders'); if (r.status === 200) orders = r.data.orders || []; const q = await api('/v1/reports/requests'); if (q.status === 200) requests = q.data.requests || []; }
    if (stale(t)) return;
    loaded();
    const services = svc.services.filter(s=>s.id!=='investment-thesis'&&(!service||s.id===service));
    if (services.length === 0) {
      panel.innerHTML = '<h2 id="db-title">Investment thesis on demand</h2><p>Orders are currently closed.</p>';
      return;
    }
    panel.innerHTML =
      `<div class="db-panel-head"><div><h2 id="db-title">${state.me ? 'Request a company report' : 'Choose your report'}</h2><p>Private PDF reports from Integrarobot. A one-off payment, with no subscription required.</p>` +
      `</div></div>` +
      `<div class="ord-grid">${services.map((s) => `<article class="panel ord-card"><h3>${esc(s.name)}</h3><p>${esc(s.summary)}</p>` +
        (s.id === 'humanoid-adoption-assessment' ? agenteMethod('Your Custom Report uses the same six AGENTE stages as your Deployment Planner. Both come from one case.') : '') +
        `<p class="lbl">${esc(s.before_payment ?? svc.before_payment)}</p><p class="db-hint">${esc(s.limits ?? svc.limits)}</p>` +
        (s.payment_method === 'bank_transfer' ? `<p><a class="btn" href="https://whyhumanoid.com${esc(s.request_url)}">Request the questionnaire</a> · <a lang="es" href="https://whyhumanoid.com${esc(s.request_url_es)}">Solicitar en español</a></p>`
          : !(s.intake_first ? s.intake_available : s.checkout_available) ? '<p><b>Requests are currently closed.</b></p>'
          : !state.session ? '<p>Sign in with your email to save your private information. No subscription required.</p><button class="btn ghost" type="button" data-report-signin>Sign in to start</button>'
            : s.intake_first ? `<button class="btn intake-start" type="button" data-service="${esc(s.id)}">${s.id === 'humanoid-adoption-assessment' ? 'Start from your Planner case' : 'Start company questionnaire'} · no payment</button>` : `<button class="btn ord-buy" type="button" data-service="${esc(s.id)}">Pay ${esc(s.price)} and open the questionnaire</button>`) + '</article>').join('')}</div>` +
      (state.session ? `<h3>Your information requests</h3>${requests.length ? `<ul class="ord-list">${requests.map((q) => `<li><a href="#requests/${esc(q.id)}">${esc(q.service_name)}</a> · ${esc(human(q.status))}</li>`).join('')}</ul>` : '<p>No information requests yet.</p>'}<h3>Your orders</h3>${orders.length ? `<ul class="ord-list">${orders.map((o) => `<li><a href="#reports/${esc(o.id)}">${esc(o.service_name)}</a> ${statusBadge(o.status)} <span class="lbl">ordered ${when(o.created_at)}${o.due_at ? ' · report due by ' + esc(o.due_utc) : ''}</span></li>`).join('')}</ul>` : '<p>No orders yet.</p>'}` : '');
    panel.querySelectorAll('[data-report-signin]').forEach((b) => b.addEventListener('click', () => { scrollToReport(); $('email').focus({ preventScroll: true }); }));
    panel.querySelectorAll('.intake-start').forEach(b => b.addEventListener('click', async () => {
      // The Robot integration diagnostic starts from a Deployment Planner case: one shared intake, no second form.
      if (b.dataset.service === 'humanoid-adoption-assessment') { location.hash = '#planner'; notice('Create a case (or open one), fill in its context, tasks and requirements, then request the diagnostic from its Diagnostic tab.'); return; }
      b.disabled = true;
      const r = await api('/v1/reports/requests', {method:'POST',body:{service:b.dataset.service}});
      if (r.status === 201 || r.status === 200) { location.hash = '#requests/' + r.data.request.id; return; }
      b.disabled = false; notice('The request could not be opened. Please try again or contact ' + SUPPORT, true);
    }));
    panel.querySelectorAll('.ord-buy').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      const { status, data } = await api('/v1/reports/orders', { method: 'POST', body: { service: b.dataset.service } });
      // Already paid (a payment confirmed late): the original order's questionnaire, not a new payment.
      if (status === 200 && data.already_paid) { notice('Your payment for this report was confirmed. Your questionnaire is open below.'); location.hash = `#reports/${data.order_id}`; return; }
      if (status === 200 && data.url) return location.assign(data.url);
      b.disabled = false;
      notice(status === 401 ? 'Sign in to order.'
        : data.error === 'payment_processing' ? 'Your payment for this report is still being processed by your bank. We will open the questionnaire as soon as Stripe confirms it. Nothing more will be charged.'
          : data.error === 'checkout_status_unknown_retry' ? 'We could not check your previous checkout with Stripe just now. Try again in a minute. No new payment was started.'
            : data.error === 'payment_needs_review' ? `We need to check your previous payment by hand. Please write to ${SUPPORT}. Nothing more will be charged.`
        : data.error === 'checkout_expiring_retry_shortly' ? 'Your previous checkout for this report is about to expire. Try again in about 15 minutes. No new payment was started.'
          : data.error === 'checkout_in_progress_retry' ? 'Your checkout is being prepared. Try again in a moment. No new payment was started.'
            : `Checkout is not available right now (${data.error || 'error'}). Nothing was charged. Write to ${SUPPORT} if this continues.`, true);
    }));
  }

  // The company sector shows its option label; every other answer shows as given.
  const answerText = (f, v) => (f.kind === 'select' ? (f.options.find(([k]) => k === v)?.[1] ?? v) : v);
  const mediaLinks = (value) => String(value || '').split('\n').flatMap((address) => {
    try {
      const u = new URL(address.trim());
      return u.protocol === 'https:' && !u.username && !u.password ? [u.href] : [];
    } catch { return []; }
  });
  const mediaAnswer = (value) => mediaLinks(value).map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">Open private link ${i + 1}</a>`).join(' · ');
  const requestAnswers = (form, values) => `<dl class="db-kv">${allFields(form).filter(f => answered(f,values[f.id])).map(f => `<dt>${esc(f.label)}</dt><dd>${f.kind === 'media_links' ? mediaAnswer(values[f.id]) : esc(Array.isArray(values[f.id]) ? values[f.id].join('\n\n') : values[f.id] === true ? 'Yes' : answerText(f, values[f.id]))}</dd>`).join('')}</dl>`;
  function automaticScopeHtml(a) {
    if (!a) return '';
    const labels = {intake:'Assessing your form',clarification:'Waiting for your answers',research:'Researching sources, robots and suppliers',draft:'Preparing the diagnostic and plan',verify:'Checking evidence and consistency',deliver:'Preparing your PDF and Planner',done:'Ready'};
    return `<section class="notice" id="report-automation-state"><b>${esc(labels[a.stage] || human(a.stage))}</b>${a.delayed?'<p>Processing is delayed. Automatic retries are scheduled; your payment and original deadline remain recorded.</p>':''}${a.scope?`<h3>Scope before payment</h3><p>${esc(a.scope.coverage)}</p><p>${esc(a.scope.limits)}</p>`:''}${a.scope_hash && a.stage==='done' && !a.accepted_at?'<label><input id="automatic-scope-ack" type="checkbox"> I accept this scope and its limits, and understand that AI generates and checks the report and Planner. No meetings or individual human review are included.</label>':''}</section>`;
  }
  async function acceptAutomaticScope(q,a) {
    if(!a || a.accepted_at)return true;
    if(!$('automatic-scope-ack')?.checked){notice('Read and accept this scope before opening payment.',true);return false;}
    const accepted=await api(`/v1/reports/requests/${q.id}/accept-scope`,{method:'POST',body:{revision:q.revision,scope_hash:a.scope_hash}});
    if(accepted.status!==200){notice('The scope could not be accepted. Refresh to check the current version.',true);return false;}
    a.accepted_at=accepted.data.automation.accepted_at;return true;
  }
  async function showRequest(id, {problems = {}, review = false} = {}) {
    mark('reports'); const t=claim('Company information before payment'), panel=$('db-panel');
    if(!state.session) { loaded(); panel.innerHTML='<h2 id="db-title">Your company information</h2><p>Sign in with the email address used for this request. No payment or subscription is needed to submit information.</p>'; return; }
    if(ORD.flushing) await ORD.flushing.catch(()=>{});
    const r=await api('/v1/reports/requests/'+encodeURIComponent(id)); if(stale(t)) return;
    if(r.status!==200) {loaded(); panel.innerHTML='<h2 id="db-title">Request not found</h2><p>Sign in with the email address used for this request.</p>'; return;}
    const q=r.data.request, automation=r.data.automation;
    // A Spanish request is continued on the Spanish request page, never in this English view.
    if(SPANISH_FORM(q.form_version)) { location.replace('/es/diversificacion-industrial/solicitud/#solicitud='+encodeURIComponent(id)); return; }
    const form=await formFor(q.service,true,q.form_version); if(stale(t)) return; loaded();
    if(q.case_id) {panel.innerHTML=`<p><a href="#reports">Custom reports</a></p><h2 id="db-title">${esc(q.service_name)}</h2><p><b>${esc(human(q.status))}</b> · request ${esc(id)} · revision ${q.revision}</p><p>This request is managed in your Deployment Planner case: its information comes from the case, with no second form.</p><p><a class="btn" href="#planner/${esc(q.case_id)}/diagnostic">Open the case</a></p>`; return;}
    if(!form) {panel.innerHTML='<p>The form could not be loaded. Please try again.</p>'; return;}
    const values=ORD.pending?.requestId===id ? ORD.pending.answers : q.answers || {};
    if(q.service==='humanoid-adoption-assessment' && !['paid','rejected'].includes(q.status) && (await reportServices())?.services?.find(s=>s.id===q.service)?.payment_method==='bank_transfer') {
      if(stale(t)) return;
      panel.innerHTML=`<p><a href="#reports">Custom reports</a></p><h2 id="db-title">${esc(q.service_name)}</h2>${deploymentRequest}${requestAnswers(form,values)}`;
      return;
    }
    const head=`<p><a href="#reports">Custom reports</a></p><h2 id="db-title">${esc(q.service_name)}</h2><p><b>${esc(human(q.status))}</b> · request ${esc(id)} · revision ${q.revision}</p><p>1. Company information → 2. Our review → 3. Payment link → 4. PDF within ${q.service==='component-manufacturing-study'?'7 days':'24 hours'} of confirmed payment.</p>`;
    const note=q.review_note ? `<div class="notice"><b>Our review:</b> ${esc(q.review_note)}</div>` : '';
    const help=`<p class="lbl">Questions: <a href="mailto:${SUPPORT}">${SUPPORT}</a>. Estimates, ranges and “Unknown” are welcome: we check whether the information is sufficient before offering payment.</p>`;
    if(!q.editable) {
      panel.innerHTML=head+automaticScopeHtml(automation)+note+(q.status==='approved' ? '<div class="notice">Your information has been reviewed and approved. Pay US$1,000 once, with no subscription. The report deadline starts when payment is confirmed.</div><button class="btn" id="request-pay" type="button">Pay US$1,000 for this report</button>' : q.status==='paid' ? `<p>Payment received. <a href="#reports/${esc(q.order_id)}">Open your order and delivery deadline</a>.</p>` : q.status==='rejected' ? '<p>We cannot proceed with this report at present. Nothing has been charged.</p>' : '<div class="notice">Information submitted for our review. We will email you a payment link once the information is sufficient, or ask for what is missing. No payment or delivery deadline has started.</div>')+requestAnswers(form,values)+help;
      $('request-pay')?.addEventListener('click',async()=>{
        if(!await acceptAutomaticScope(q,automation))return;
        $('request-pay').disabled=true;
        const pay=await api('/v1/reports/orders',{method:'POST',body:{service:q.service,request_id:id}});
        if(pay.status===200 && pay.data.already_paid) {location.hash='#reports/'+pay.data.order_id;return;}
        if(pay.status===200 && pay.data.url) {location.assign(pay.data.url);return;}
        $('request-pay').disabled=false; notice(`Payment could not be opened (${pay.data.error || 'connection'}). No new payment was started. Contact ${SUPPORT} if this continues.`,true);
      }); return;
    }
    const missing=allFields(form).filter(f=>f.required && !answered(f,values[f.id]));
    if(review) {
      panel.innerHTML=head+note+`<h3>Review before submitting</h3>${missing.length ? `<p class="notice error">Missing required answers: ${missing.map(f=>esc(f.label)).join('; ')}.</p>` : '<p>Your information will be assessed for the selected service before payment. The Robot integration diagnostic is generated and checked by AI, with clarifications and scope acceptance through forms. Submitting is free and does not start the delivery period.</p>'}`+requestAnswers(form,values)+'<button class="btn ghost" id="request-edit" type="button">Back to editing</button> '+(!missing.length?'<button class="btn" id="request-submit" type="button">Submit information for review · no payment</button>':'')+help;
      $('request-edit').onclick=()=>showRequest(id);
      $('request-submit')?.addEventListener('click',async()=>{
        $('request-submit').disabled=true;
        const sent=await api('/v1/reports/requests/'+id+'/submit',{method:'POST',body:{answers:values}});
        if(sent.status===200) {notice('Information received for review. Check your email for confirmation.'); return showRequest(id);}
        if(sent.status===422) return showRequest(id,{problems:Object.fromEntries((sent.data.problems||[]).map(p=>[p.field,p.problem]))});
        $('request-submit').disabled=false; notice('Information could not be submitted. Your saved draft is available. Please retry.',true);
      }); return;
    }
    const groups=new Map(); for(const f of form.fields) {const key=f.section||'Company information'; if(!groups.has(key))groups.set(key,[]); groups.get(key).push(f);}
    panel.innerHTML=head+note+'<p>Describe the actual work and your intended business result. Save and return at any time. Include evidence links only when you are allowed to share them; do not include personal data or confidential third-party information. No file upload is required.</p><p id="request-save" aria-live="polite">Draft saved in your account as you type. Fields marked * are required.</p><form id="q-form" novalidate>'+[...groups].map(([name,fields])=>`<section class="panel"><h3>${esc(name)}</h3>${fields.map(f=>fieldHtml(f,values[f.id],problems)+(f.extra?fieldHtml(f.extra,values[f.extra.id],problems):'')).join('')}</section>`).join('')+'<div class="row"><button class="btn ghost" id="request-save-now" type="button">Save now</button><button class="btn" type="submit">Review and submit</button></div></form>'+help;
    const capture=()=>{if(!stale(t)&&$('q-form')) ORD.pending={requestId:id,answers:collect(form)};};
    const save=async()=>{capture(); const saved=await flushDraft(); if(stale(t))return false; const ok=saved?.status===200 && saved.data.saved; $('request-save').textContent=ok?'Draft saved.':'Draft could not be saved. Check the answers or your connection and retry.'; return ok;};
    const queue=()=>{capture();clearTimeout(ORD.timer);$('request-save').textContent='Saving…';ORD.timer=setTimeout(save,1000);};
    $('q-form').oninput=queue; $('q-form').onchange=queue;
    $('q-form').onclick=e=>{const b=e.target.closest('.q-unknown');if(b){const el=$(b.dataset.for);if(el&&!el.value.trim()){el.value='Unknown';queue();}}};
    $('request-save-now').onclick=save;
    $('q-form').onsubmit=async e=>{e.preventDefault();if(await save())showRequest(id,{review:true});};
  }
  async function showRequestOps(id) {
    mark('ops'); const t=claim('Review company information'),panel=$('db-panel');
    const r=await api('/v1/ops/requests/'+encodeURIComponent(id)); if(stale(t))return; loaded();
    if(r.status!==200){await showMfaGate(panel,r.data.error);return;}
    const q=r.data.request,form=await formFor(q.service,true,q.form_version);if(stale(t))return;
    panel.innerHTML=`<p><a href="#ops">Operator queue</a></p><h2 id="db-title">${esc(q.service_name)}</h2><p>${esc(q.account_email)} · ${esc(id)} · ${esc(human(q.status))} · revision ${q.revision}</p>`+requestAnswers(form,q.answers||{})+
      (q.status==='submitted'?'<h3>Information sufficiency review</h3><p>Confirm the business question, actual process or transferable capability, baseline and economics, constraints, evidence and uncertainties, responsible team and test criteria. Ask for missing information before accepting payment.</p><label><input id="review-sufficient" type="checkbox"> I have reviewed this revision and the information is sufficient to produce the report.</label><p><label>Review note / missing information <textarea id="review-note" rows="4" maxlength="2000"></textarea></label></p><div class="row"><button class="btn" data-review="approve" type="button">Approve and email payment link</button><button class="btn ghost" data-review="needs_information" type="button">Request more information</button><button class="btn ghost" data-review="reject" type="button">Decline request</button></div>':`<p>${esc(q.review_note||'')} ${q.order_id?`<a href="#ops/${esc(q.order_id)}">Open paid order</a>`:''}</p>`)+
      `<h3>Email delivery</h3><ul class="ord-list">${(q.outbox||[]).map(m=>`<li>${esc(m.kind)} → ${esc(m.to_email)} · ${esc(m.status)}${m.status!=='sent'?` <button class="btn ghost" data-request-retry="${esc(m.id)}" type="button">Retry</button>`:''}</li>`).join('')}</ul>`;
    panel.querySelectorAll('[data-review]').forEach(b=>b.onclick=async()=>{
      panel.querySelectorAll('[data-review]').forEach(x=>x.disabled=true);
      const out=await opsAction('/v1/ops/requests/'+id+'/review',{method:'POST',body:{action:b.dataset.review,revision:q.revision,sufficient:$('review-sufficient').checked,note:$('review-note').value}});
      if(out.status!==200){panel.querySelectorAll('[data-review]').forEach(x=>x.disabled=false);notice('Review not saved: '+(out.data.error||'connection'),true);return;}
      notice('Review saved. Customer notification queued.');showRequestOps(id);
    });
    panel.querySelectorAll('[data-request-retry]').forEach(b=>b.onclick=async()=>{await opsAction('/v1/ops/outbox/retry',{method:'POST',body:{ids:[b.dataset.requestRetry]}});showRequestOps(id);});
  }

  // One field of the questionnaire, with its current value.
  function fieldHtml(f, v, problems) {
    const id = `q-${f.id}`;
    const req = f.required ? ' <span class="req" aria-hidden="true">*</span>' : ' <span class="lbl">optional</span>';
    const err = problems[f.id] ? `<p class="q-err" id="${id}-err">${esc(PROBLEM[problems[f.id]] || problems[f.id])}</p>` : '';
    const hint = f.hint ? `<p class="q-hint" id="${id}-hint">${esc(f.hint)}</p>` : '';
    const desc = [f.hint ? `${id}-hint` : '', problems[f.id] ? `${id}-err` : ''].filter(Boolean).join(' ');
    const aria = `${f.required ? ' aria-required="true"' : ''}${desc ? ` aria-describedby="${desc}"` : ''}${problems[f.id] ? ' aria-invalid="true"' : ''}`;
    const unknownBtn = f.unknown ? ` <button type="button" class="btn ghost q-unknown" data-for="${id}">Unknown</button>` : '';
    let input;
    if (f.kind === 'paragraph' || f.kind === 'media_links') input = `<textarea id="${id}" rows="${f.kind === 'media_links' ? 3 : 4}" maxlength="4000"${aria}>${esc(v ?? '')}</textarea>`;
    else if (f.kind === 'select') input = `<select id="${id}"${aria}><option value="">Choose…</option>${f.options.map(([k, t]) => `<option value="${esc(k)}"${v === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    else if (f.kind === 'multi') return `<fieldset class="q-f" data-f="${f.id}"><legend>${esc(f.label)}${req}</legend>${hint}<div class="q-multi">${f.options.map(([k, t]) => `<label><input type="checkbox" name="${id}" value="${esc(k)}"${(v || []).includes(k) ? ' checked' : ''}> ${esc(t)}</label>`).join('')}</div>${err}</fieldset>`;
    else if (f.kind === 'tasks') {
      const tasks = [0, 1, 2].map((i) => (v || [])[i] ?? '');
      return `<fieldset class="q-f" data-f="${f.id}"><legend>${esc(f.label)}${req}</legend>${hint}${tasks.map((t, i) => `<label class="q-task">Task ${i + 1}${i ? ' <span class="lbl">optional</span>' : ''}<textarea id="${id}-${i}" rows="4" maxlength="4000">${esc(t)}</textarea></label>`).join('')}${err}</fieldset>`;
    } else if (f.kind === 'ack') return `<div class="q-f q-ack" data-f="${f.id}"><label><input type="checkbox" id="${id}"${v === true ? ' checked' : ''}${aria}> ${esc(f.label)}${req}</label>${err}</div>`;
    else input = `<input id="${id}" type="${f.kind === 'url' ? 'url' : 'text'}" maxlength="${f.kind === 'url' ? 300 : 200}" value="${esc(v ?? '')}"${aria}>`;
    return `<div class="q-f" data-f="${f.id}"><label for="${id}">${esc(f.label)}${req}</label>${hint}<div class="q-in">${input}${unknownBtn}</div>${err}</div>`;
  }
  const allFields = (form) => form.fields.flatMap((f) => (f.extra ? [f, f.extra] : [f]));
  function collect(form) {
    const a = {};
    for (const f of allFields(form)) {
      const id = `q-${f.id}`;
      if (f.kind === 'multi') a[f.id] = [...document.querySelectorAll(`input[name="${id}"]:checked`)].map((x) => x.value);
      else if (f.kind === 'tasks') a[f.id] = [...document.querySelectorAll(`[id^="${id}-"]`)].filter((x) => x.tagName === 'TEXTAREA').map((x) => x.value);
      else if (f.kind === 'ack') a[f.id] = Boolean($(id)?.checked);
      else a[f.id] = $(id)?.value ?? '';
    }
    return a;
  }
  const answered = (f, v) => (f.kind === 'ack' ? v === true : Array.isArray(v) ? v.some((x) => String(x).trim()) : Boolean(String(v ?? '').trim()));

  async function showOrder(orderId, { problems = {}, review = false } = {}) {
    const panel = $('db-panel');
    mark('reports');
    const t = claim('Your report order');
    if (!state.session) { panel.innerHTML = '<h2 id="db-title">Your report order</h2><p>Sign in with the email address you used to order. Your order and your answers are kept in your account.</p>'; return; }
    // A draft still being sent (for example from leaving this order a moment ago) lands before the order is read back.
    if (ORD.flushing) await ORD.flushing.catch(() => {});
    if (stale(t)) return;
    const { status, data } = await api(`/v1/reports/orders/${encodeURIComponent(orderId)}`);
    if (stale(t)) return;
    if (status !== 200) { loaded(); panel.innerHTML = `<h2 id="db-title">Order not found</h2><p>This order is not in your account. Sign in with the email address you used to order, or write to <a href="mailto:${SUPPORT}">${SUPPORT}</a>.</p>`; return; }
    const o = data.order;
    // Answers typed here that have not reached the server yet win over the copy the server returned.
    if (o.status === 'awaiting_questionnaire' && ORD.pending?.orderId === o.id) o.answers = ORD.pending.answers;
    ORD.current = o;
    const form = await formFor(o.service, Boolean(o.request_id));
    if (stale(t)) return;
    loaded();
    const hours = o.delivery_hours ?? 24;
    const amount = new Intl.NumberFormat('en-GB', { style: 'currency', currency: o.currency, minimumFractionDigits: 0 }).format(o.amount / 100);
    const brief = o.service === 'investment-thesis' ? 'about the company you want us to research. Share public sources and a company research question if you have one.' : 'about your company. Estimates, ranges and "Unknown" count as answers.';
    const head = `<p class="lbl"><a href="#reports">Custom reports</a> / ${esc(o.service_name)}</p><h2 id="db-title">${esc(o.service_name)}</h2><p>${statusBadge(o.status)} <span class="lbl">Order ${esc(o.id)} · ${esc(amount)} · ordered ${when(o.created_at)}</span></p>`;
    // The order help line appears only once the report is paid (Javier, 25 Nov 2026), not on the catalogue or while
    // payment is pending; error messages keep their own support address.
    const help = `<p class="lbl">Questions about an order: <a href="mailto:${SUPPORT}">${SUPPORT}</a></p>`;
    if (o.status === 'pending_payment') {
      panel.innerHTML = `${head}<p>We have not received the payment confirmation from Stripe yet. If you have paid, this usually takes a few seconds.</p><button class="btn" id="ord-check" type="button">Check payment again</button> <a class="btn ghost" href="#reports">Back</a>`;
      $('ord-check').addEventListener('click', async () => { await api(`/v1/reports/orders/${o.id}/reconcile`, { method: 'POST' }); showOrder(o.id); });
      return;
    }
    if (['cancelled', 'payment_failed'].includes(o.status)) {
      panel.innerHTML = `${head}<p>Nothing was charged for this order. You can order again from <a href="#reports">Custom reports</a>.</p>`;
      return;
    }
    if (o.submitted) {
      const values = o.answers || {};
      panel.innerHTML = `${head}<div class="notice">${o.request_id ? `Your approved company information is attached to this order. The 24-hour delivery period started with confirmed payment on <b>${when(o.paid_at)}</b>.` : `We received your completed questionnaire on <b>${when(o.submitted_at)}</b>.`} We will email your report (PDF) to <b>${esc(state.me?.email || 'your account address')}</b> by <b>${esc(o.due_utc)}</b> (${esc(o.due_madrid)}).${o.status === 'delivered' ? ` Our records show the report was emailed on ${when(o.delivered_at)}.` : ''}</div>` +
        `<p>To correct something you sent, write to <a href="mailto:${SUPPORT}">${SUPPORT}</a> with your order reference. The deadline above stays the same.</p>` +
        `<h3>What you sent</h3><dl class="db-kv">${allFields(form).filter((f) => answered(f, values[f.id])).map((f) => `<dt>${esc(f.label)}</dt><dd>${esc(Array.isArray(values[f.id]) ? values[f.id].join('\n\n') : values[f.id] === true ? 'Yes' : values[f.id])}</dd>`).join('')}</dl>${help}`;
      return;
    }
    const values = o.answers || {};
    const req = allFields(form).filter((f) => f.required);
    const done = req.filter((f) => answered(f, values[f.id])).length;
    if (review) {
      const missing = req.filter((f) => !answered(f, values[f.id]));
      panel.innerHTML = `${head}<h3>Review your answers</h3>` +
        (missing.length ? `<div class="notice error" role="alert">${missing.length} required ${missing.length === 1 ? 'answer is' : 'answers are'} missing: ${missing.map((f) => esc(f.label)).join('; ')}.</div>` : `<p>Submitting starts the ${hours}-hour delivery period. You can review your submitted answers in your account.</p>`) +
        `<dl class="db-kv">${allFields(form).filter((f) => answered(f, values[f.id])).map((f) => `<dt>${esc(f.label)}</dt><dd>${esc(Array.isArray(values[f.id]) ? values[f.id].join('\n\n') : values[f.id] === true ? 'Yes' : values[f.id])}</dd>`).join('')}</dl>` +
        `<div class="row"><button class="btn ghost" id="q-back" type="button">Back to editing</button>${missing.length ? '' : ' <button class="btn" id="q-submit" type="button">Submit the questionnaire</button>'}</div>${help}`;
      $('q-back').addEventListener('click', () => showOrder(o.id));
      $('q-submit')?.addEventListener('click', async () => {
        $('q-submit').disabled = true;
        const r = await api(`/v1/reports/orders/${o.id}/submit`, { method: 'POST', body: { answers: values } });
        if (r.status === 200) { notice(r.data.already ? 'This questionnaire had already been submitted; the deadline is unchanged.' : 'Questionnaire received. Check your email for the confirmation with the deadline.'); return showOrder(o.id); }
        if (r.status === 422) return showOrder(o.id, { problems: Object.fromEntries((r.data.problems || []).map((p) => [p.field, p.problem])) });
        $('q-submit').disabled = false;
        notice(`The questionnaire could not be submitted (${r.data.error || 'connection'}). Your answers are saved. Try again, or write to ${SUPPORT}.`, true);
      });
      return;
    }
    panel.innerHTML = `${head}<p>Payment received. Complete this private questionnaire ${esc(brief)} Answers are saved in your account as you type, so you can leave and come back. <b>We will email your report within ${hours} hours of receiving your completed questionnaire</b>.</p>` +
      `<p class="lbl">The report goes to ${esc(state.me?.email || 'your account address')}. To use another address, write to ${SUPPORT}. Do not include other people's personal contact details. We use your answers only to prepare and deliver this report. Documents can follow by email after you submit; there is no upload here.</p>` +
      `<p class="q-progress" id="q-progress" aria-live="polite">${done} of ${req.length} required answers · <span id="q-saved">${o.draft_saved_at ? 'saved ' + when(o.draft_saved_at) : 'not saved yet'}</span></p><p class="lbl"><span class="req">*</span> required</p>` +
      `<form id="q-form" novalidate>${form.fields.map((f) => fieldHtml(f, values[f.id], problems) + (f.extra ? fieldHtml(f.extra, values[f.extra.id], problems) : '')).join('')}` +
      `<div class="row"><button class="btn ghost" id="q-save" type="button">Save now</button> <button class="btn" id="q-review" type="submit">Review and submit</button></div></form>${help}`;
    // Answers are read from the form only while this order's form is on screen; afterwards only the captured copy is used.
    const capture = () => { if (!stale(t) && $('q-form')) ORD.pending = { orderId: o.id, answers: collect(form) }; };
    const save = async () => {
      capture();
      const answers = ORD.pending?.orderId === o.id ? ORD.pending.answers : null;
      const r = await flushDraft();
      // The visitor may have left while the draft was on its way: then nothing on screen belongs to this order.
      if (!r || stale(t) || !$('q-saved')) return Boolean(r && r.status === 200 && r.data?.saved);
      if (r.status === 200 && r.data.saved) {
        if (answers) o.answers = answers;
        $('q-saved').textContent = 'saved ' + when(r.data.draft_saved_at);
        $('q-progress').firstChild.textContent = `${r.data.progress.done} of ${r.data.progress.required} required answers · `;
        return true;
      }
      $('q-saved').textContent = r.status === 200 ? 'not saved: check the marked answers' : 'not saved (connection); your text is still on this page';
      if (r.data.problems) r.data.problems.forEach((p) => { const el = document.querySelector(`[data-f="${p.field}"]`); if (el && !el.querySelector('.q-err')) el.insertAdjacentHTML('beforeend', `<p class="q-err">${esc(PROBLEM[p.problem] || p.problem)}</p>`); });
      return false;
    };
    $('q-form').addEventListener('input', () => { capture(); clearTimeout(ORD.timer); $('q-saved').textContent = 'saving…'; ORD.timer = setTimeout(save, 1500); });
    $('q-form').addEventListener('change', () => { capture(); clearTimeout(ORD.timer); ORD.timer = setTimeout(save, 600); });
    $('q-save').addEventListener('click', save);
    $('q-form').addEventListener('click', (e) => {
      const u = e.target.closest('.q-unknown');
      if (u) { const el = $(u.dataset.for); if (el && !el.value.trim()) { el.value = 'Unknown'; el.dispatchEvent(new Event('input', { bubbles: true })); } }
    });
    $('q-form').addEventListener('submit', async (e) => { e.preventDefault(); if (await save()) showOrder(o.id, { review: true }); });
  }

  // Agent access (22 Dec 2026): the whole catalogue is free through the HTTP API, MCP and the CLI with no key. Existing
  // keys keep working; keys are created here (shown once), listed and revoked for private Planner cases and watchlists.
  // Setup is on /agents/.
  async function showKeys(created = null) {
    const panel = $('db-panel');
    mark('keys');
    const t = claim('Agent access');
    const docs = '<p>Setup for the HTTP API, MCP clients and the command-line tool: <a href="https://whyhumanoid.com/agents/">whyhumanoid.com/agents</a>. Fair use: 60 requests a minute and 5,000 a day per key.</p>';
    const freeApi = '<p><b>The catalogue is free for agents.</b> The HTTP API and MCP serve every category, complete Deployments included, with no key and no charge.</p>';
    if (!state.session) { panel.innerHTML = `<h2 id="db-title">Agent access</h2>${freeApi}<p>Sign in to manage API keys for your private Deployment Planner cases and watchlists.</p>${docs}`; return; }
    const [r, pc, wa] = await Promise.all([api('/v1/api-keys'), api('/v1/planner/cases'), api('/v1/watchlists/agents')]);
    if (stale(t)) return;
    loaded();
    state.plannerKeys = pc.status === 200 && pc.data.cases.some((c) => c.planner === 'active');
    const keys = r.status === 200 ? r.data.keys : [];
    const wlAccess = new Map(wa.status === 200 ? wa.data.keys.map((k) => [k.id, k.watchlists]) : []);
    const internal = state.me?.access?.source === 'internal';
    const community = state.me?.access?.source === 'community';
    panel.innerHTML = `<h2 id="db-title">Agent access</h2>${freeApi}<p>${community ? 'Your existing keys keep working with your community gift until its end date, and with the free catalogue after it.' : internal ? 'Your existing keys keep working with your account\'s internal access.' : 'Your existing keys keep working, with no extra charge.'} Keys also reach what you grant them in your Deployment Planner cases and watchlists; a revoked key stops working at once.</p>${docs}` +
      (created ? `<div class="notice"><p><b>Your new key</b> (shown once; store it like a password):</p><p><code class="key">${esc(created)}</code></p></div>` : '') +
      (full() || state.plannerKeys ? `<form id="key-form" class="row"><label>Label <input id="key-label" maxlength="60" value="agent"></label> <button class="btn" type="submit">Create a key</button></form>` : '<p>New keys are for an open Deployment Planner case (read-only access to a case you choose). The catalogue itself needs no key.</p>') +
      `<h3>Your keys</h3>${keys.length ? `<ul class="ord-list">${keys.map((k) => `<li><code>${esc(k.id)}…</code> ${esc(k.label || '')} <span class="lbl">created ${when(k.created_at)}${k.last_used_at ? ' · last used ' + when(k.last_used_at) : ''}${k.revoked_at ? ' · revoked ' + when(k.revoked_at) : ''}</span>${k.revoked_at ? '' : ` <button class="btn ghost key-revoke" type="button" data-id="${esc(k.id)}">Revoke</button>`}${!k.revoked_at && wlAccess.has(k.id) ? `<label class="wl-grant"><span class="lbl">Watchlists</span> <select data-key="${esc(k.id)}" aria-label="Watchlist access for key ${esc(k.label || k.id)}">${[['none', 'No access'], ['read', 'Read only'], ['write', 'Read and change']].map(([v, l]) => `<option value="${v}"${wlAccess.get(k.id) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}</li>`).join('')}</ul>` : '<p>No keys yet.</p>'}` +
      (wa.status === 200 && wlAccess.size ? '<p class="lbl">Watchlist access is off for every key until you choose it here. Read only lets an agent read your watchlists and their changes; read and change also lets it create, edit, delete and mark changes reviewed. It never changes what catalogue data the key can read, and it stops at once when you set it back to No access or revoke the key.</p>' : '');
    $('key-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const c = await api('/v1/api-keys', { method: 'POST', body: { label: $('key-label').value } });
      if (c.status === 201) return showKeys(c.data.api_key);
      notice(c.data.error === 'api_key_limit_reached' ? 'You have 5 active keys. Revoke one to create another.' : 'The key could not be created.', true);
    });
    panel.querySelectorAll('.key-revoke').forEach((b) => b.addEventListener('click', async () => { await api(`/v1/api-keys/${b.dataset.id}/revoke`, { method: 'POST' }); showKeys(); }));
    panel.querySelectorAll('.wl-grant select').forEach((sel) => sel.addEventListener('change', async () => {
      const before = wlAccess.get(sel.dataset.key);
      sel.disabled = true;
      const g = await api(`/v1/watchlists/agents/${sel.dataset.key}`, { method: 'POST', body: { access: sel.value } });
      sel.disabled = false;
      if (g.status === 200) { wlAccess.set(sel.dataset.key, sel.value); notice(sel.value === 'none' ? 'Watchlist access removed for this key.' : sel.value === 'read' ? 'This key can now read your watchlists.' : 'This key can now read and change your watchlists.'); }
      else { sel.value = before; notice('Watchlist access could not be changed. Please try again.', true); }
    }));
  }

  // ---- Watchlists (WH-WATCHLISTS-20261207, ops/watchlists/README.md) ----------------------------------------------------
  // #watchlists: the account's lists and the form to create one. #watchlists/<id>: one list, with its changes since the
  // last explicit review (default) or its history. Choices come from the server's target lists, never typed ids. Reading
  // never marks anything reviewed; only the review button does, with the token of the page on screen.
  const WL_TYPES = [['company', 'Company'], ['robot', 'Robot model'], ['deployment', 'Deployment case'], ['sector', 'Sector'], ['task_category', 'Task category'], ['country', 'Deployment country'], ['benchmark', 'Benchmark'], ['benchmark_protocol', 'Benchmark protocol'], ['evaluated_configuration', 'Evaluated configuration'], ['evaluation_task', 'Benchmark task'], ['software_profile', 'Software or agent capability'], ['commercial_offer', 'Commercial offer']];
  const WL_BENCH = new Set(['benchmark', 'benchmark_protocol', 'evaluated_configuration', 'evaluation_task']);
  const wlSourceName = (type) => (WL_BENCH.has(type) ? 'benchmark evidence' : type === 'software_profile' ? 'software profiles' : type === 'commercial_offer' ? 'commercial offers' : 'Deployments data');
  const WL_OFF = { benchmark_evidence_unavailable: 'Benchmark evidence cannot be read right now', software_events_unavailable: 'Software updates cannot be read right now', commercial_offers_unavailable: 'Commercial offers cannot be read right now' };
  const WL_TYPE = Object.fromEntries(WL_TYPES);
  const WL_ERR = {
    unsupported_predicate: 'That kind of criterion is not supported. Regions are not accepted: choose countries one by one.',
    unknown_target: 'One of the chosen items is no longer in the catalogue. Remove it and choose again.',
    invalid_name: 'Give the list a name of up to 80 characters, without < or >.',
    invalid_criteria: 'Choose between 1 and 25 things to follow.',
    watchlist_limit_reached: 'You already keep 20 watchlists. Delete one to create another.',
    watchlist_changed: 'This list was changed elsewhere (perhaps by one of your agents). It has been reloaded; please try again.',
    review_token_stale: 'This list was changed after you opened it. It has been reloaded; review the changes again.',
    snapshot_changed: 'Why Humanoid? published new history while you were reading. The view has been reloaded from the start.',
    invalid_cursor: 'That page is no longer available. The view has been reloaded from the start.',
    watchlist_not_found: 'This watchlist does not exist or belongs to another account.',
    watchlists_unavailable: 'Watchlists are not available right now. Please try again later.',
    identity_index_unavailable: 'Companies and robot models cannot be listed right now. Other kinds of criteria still work.',
    incompatible_criteria: '“All of these” cannot mix Deployments, benchmark, software and offer criteria, or hold two software profiles or two offers: no single update is both. Choose “Any of these”, or make separate lists.',
    ...Object.fromEntries(Object.entries(WL_OFF).map(([k, v]) => [k, `${v}, so this list shows nothing rather than an incomplete summary. Please try again later.`])),
  };
  const wlError = (d, fallback) => WL_ERR[d?.error] || fallback;
  // from: the plan a list was opened from (plan name and address of this signed-in account). Kept in this page's memory
  // only: never stored, never sent, and it changes neither the plan nor the list.
  const WL = { draft: null, from: null };
  const wlFrom = () => (WL.from && state.me?.email && WL.from.email === state.me.email ? `<div class="notice"><p>Opened from your plan “${esc(WL.from.name)}”. Nothing here changes it: you decide what to update.</p><p><a href="${esc(WL.from.url)}">← Back to the plan</a></p></div>` : '');
  // In a plan: the owner opens one of their own lists. The lists are read only on request.
  function wlPlanMount(name, url) {
    WL.from = null;
    const body = $('pl-body');
    if (!body) return;
    const box = document.createElement('section');
    box.className = 'panel';
    box.innerHTML = '<h3>Follow what could change this plan</h3><p>Open one of your watchlists to see new offers, withdrawn offers, software updates and deployment evidence, with the conclusions each one can affect. Your plan is not changed or shared.</p><p><button class="btn ghost" type="button">Choose a watchlist</button></p><div role="status"></div>';
    body.append(box);
    const out = box.querySelector('[role="status"]');
    box.querySelector('button').addEventListener('click', async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      const r = await api('/v1/watchlists');
      if (!box.isConnected) return;
      b.disabled = false;
      if (r.status !== 200) { out.innerHTML = `<p>${esc(wlError(r.data, 'Your watchlists could not be loaded. Please try again.'))}</p>`; return; }
      const lists = r.data.watchlists;
      out.innerHTML = lists.length
        ? `<ul class="ord-list">${lists.map((l) => `<li><a href="#watchlists/${esc(l.id)}">${esc(l.name)}</a> <span class="lbl">${l.counts.unavailable ? 'Not available now' : l.counts.since_review ? `${l.counts.since_review} new` : 'Nothing new'}</span></li>`).join('')}</ul><p><a href="#watchlists">Create or manage watchlists</a></p>`
        : '<p>You have no watchlists yet. <a href="#watchlists">Create a watchlist</a></p>';
      out.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => { WL.from = { name, url, email: state.me?.email || null }; }));
    });
  }

  function wlCriteriaText(list) {
    return list.criteria.map((c) => `${esc(c.type_label || WL_TYPE[c.type] || c.type)}: ${esc(c.label || c.value)}`).join(list.match === 'all' ? ' <b>and</b> ' : ' <b>or</b> ');
  }

  async function showWatchlists(id = null, opts = {}) {
    const panel = $('db-panel');
    mark('watchlists');
    if (dlg && dlg.open) closeDlg();
    const t = claim('Watchlists');
    if (!state.session) {
      loaded();
      panel.innerHTML = '<h2 id="db-title">Watchlists</h2><p>Sign in to follow companies, robot models, deployment cases, sectors, task categories, countries, benchmarks, protocols, evaluated configurations, benchmark tasks, software and agent capabilities or commercial offers, and to see what whyhumanoid has published about them since you last looked.</p><p><button class="btn" type="button" id="wl-signin">Sign in</button></p>';
      $('wl-signin').addEventListener('click', () => $('nav-signin')?.click());
      return;
    }
    if (id) return wlShowOne(id, t, opts);
    const r = await api('/v1/watchlists');
    if (stale(t)) return;
    loaded();
    if (r.status !== 200) { panel.innerHTML = `<h2 id="db-title">Watchlists</h2><p class="db-empty" role="alert">${esc(wlError(r.data, 'Your watchlists could not be loaded. Please try again.'))}</p>`; return; }
    const lists = r.data.watchlists;
    const cov = r.data.coverage;
    const intro = `<p>Follow the deployment cases, benchmark evidence, software and commercial offers you care about. A watchlist shows the matching changes whyhumanoid publishes, with their sources and dates. For software and offers it also shows which conclusions of your assessment to revisit. It keeps track of what you have already reviewed. Your agents can use the same lists if you allow them under <a href="#keys">Agent access</a>.</p>` +
      `<details class="wl-cov"><summary>What is covered</summary><p>${esc(cov.tracked)}</p><p>${esc(cov.not_tracked)}</p><p>${esc(cov.scope_note)}</p><p>${esc(r.data.policy.baseline)}</p></details>`;
    const rows = lists.length
      ? `<ul class="wl-lists">${lists.map((l) => `<li><a class="wl-name" href="#watchlists/${esc(l.id)}">${esc(l.name)}</a><span class="wl-new${l.counts.since_review ? ' on' : ''}">${l.counts.unavailable ? 'Not available now' : l.counts.since_review ? `${l.counts.since_review} new` : 'Nothing new'}</span><p class="lbl">${wlCriteriaText(l)}</p><p class="lbl">${l.counts.unavailable ? esc(WL_OFF[l.counts.unavailable] || 'A source cannot be read right now') : `${l.counts.matched} matching update${l.counts.matched === 1 ? '' : 's'} in history`}${l.review.reviewed_at ? ` · last reviewed ${esc(day(Date.parse(l.review.reviewed_at) / 1000))}` : ' · not reviewed yet'}</p></li>`).join('')}</ul>`
      : '<div class="wl-empty"><p><b>You have no watchlists yet.</b> Start with a company, a robot model or a case you want to follow. You can add more criteria later.</p></div>';
    panel.innerHTML = `<h2 id="db-title">Watchlists</h2>${wlFrom()}${intro}<h3>Your lists <span class="lbl">(${lists.length} of ${r.data.limit})</span></h3>${rows}` +
      (lists.length < r.data.limit ? `<h3 id="wl-new-h">Create a watchlist</h3>${wlForm({ name: '', match: 'any', criteria: [] }, 'create')}` : `<p>${esc(WL_ERR.watchlist_limit_reached)}</p>`);
    wlBindForm('create', null);
    if (opts.focus === 'list') panel.querySelector('.wl-name')?.focus();
  }

  // The create and edit form. draft: { name, match, criteria: [{ type, value, label }] }.
  function wlForm(draft, mode) {
    WL.draft = { name: draft.name, match: draft.match, criteria: draft.criteria.map((c) => ({ type: c.type, value: c.value, label: c.label || c.value })) };
    return `<form class="wl-form" id="wl-form" novalidate aria-labelledby="${mode === 'create' ? 'wl-new-h' : 'wl-edit-h'}">` +
      `<label><span class="lbl">Name</span><input id="wl-name" maxlength="80" required autocomplete="off" value="${esc(draft.name)}" placeholder="For example: Logistics pilots in Japan"></label>` +
      `<fieldset class="wl-pick"><legend>What to follow</legend>` +
      `<div class="wl-pick-row"><label><span class="lbl">Kind</span><select id="wl-type">${WL_TYPES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>` +
      `<label><span class="lbl">Search</span><input id="wl-q" type="search" autocomplete="off" placeholder="Type to filter" aria-controls="wl-results"></label></div>` +
      `<p class="lbl" id="wl-hint">Choose from the list. Regions are not accepted: add countries one by one.</p>` +
      `<ul class="wl-results" id="wl-results" aria-label="Matching choices" aria-live="polite"></ul>` +
      `<p class="lbl" id="wl-chosen-h">Following</p><ul class="wl-chosen" id="wl-chosen" aria-labelledby="wl-chosen-h"></ul></fieldset>` +
      `<fieldset class="wl-match"><legend>Match rule</legend>` +
      `<label><input type="radio" name="wl-match" value="any"${draft.match !== 'all' ? ' checked' : ''}> <span>Any of these (at least one matches)</span></label>` +
      `<label><input type="radio" name="wl-match" value="all"${draft.match === 'all' ? ' checked' : ''}> <span>All of these (every one matches the same update; Deployments, benchmark, software and offer criteria cannot be combined this way)</span></label></fieldset>` +
      (mode === 'edit' ? `<p class="lbl">${esc('Changing what a list follows keeps your review point: matching updates published after your last review appear as new; earlier ones stay in history. A new name changes nothing else.')}</p>` : '<p class="lbl">Updates already published become history; only later ones appear as new.</p>') +
      `<div class="row wl-act"><button class="btn" type="submit">${mode === 'create' ? 'Create watchlist' : 'Save changes'}</button>${mode === 'edit' ? ' <button class="btn ghost" type="button" id="wl-cancel">Cancel</button>' : ''}</div>` +
      `<p id="wl-form-msg" role="status"></p></form>`;
  }

  function wlRenderChosen() {
    const box = $('wl-chosen');
    if (!box) return;
    const c = WL.draft.criteria;
    box.innerHTML = c.length ? c.map((x, i) => `<li><span>${esc(WL_TYPE[x.type])}: <b>${esc(x.label)}</b></span> <button type="button" class="btn ghost wl-rm" data-i="${i}" aria-label="Remove ${esc(WL_TYPE[x.type])} ${esc(x.label)}">Remove</button></li>`).join('') : '<li class="lbl">Nothing chosen yet.</li>';
    box.querySelectorAll('.wl-rm').forEach((b) => b.addEventListener('click', () => { WL.draft.criteria.splice(Number(b.dataset.i), 1); wlRenderChosen(); $('wl-q')?.focus(); }));
  }

  let wlSearchSeq = 0;
  async function wlSearch() {
    const type = $('wl-type').value;
    const q = $('wl-q').value.trim();
    const seq = ++wlSearchSeq;
    const box = $('wl-results');
    box.innerHTML = '<li class="lbl">Loading…</li>';
    const r = await api(`/v1/watchlists/targets?type=${encodeURIComponent(type)}${q ? `&q=${encodeURIComponent(q)}` : ''}`);
    if (seq !== wlSearchSeq || !$('wl-results')) return;
    if (r.status !== 200) { box.innerHTML = `<li class="lbl" role="alert">${esc(wlError(r.data, 'Choices could not be loaded. Please try again.'))}</li>`; return; }
    const chosen = new Set(WL.draft.criteria.map((c) => `${c.type}|${c.value}`));
    const hits = r.data.targets;
    box.innerHTML = hits.length
      ? hits.map((h) => `<li><button type="button" class="wl-add" data-v="${esc(h.id)}" data-l="${esc(h.name)}"${chosen.has(`${type}|${h.id}`) ? ' disabled aria-disabled="true"' : ''}>${esc(h.name)}${chosen.has(`${type}|${h.id}`) ? ' <span class="lbl">(added)</span>' : ''}</button></li>`).join('') + (r.data.total > hits.length ? `<li class="lbl">${r.data.total - hits.length} more: type to narrow the list.</li>` : '')
      : `<li class="lbl">No ${esc(WL_TYPE[type].toLowerCase())} matches${q ? ` “${esc(q)}”` : ''} in the published ${wlSourceName(type)}.</li>`;
    box.querySelectorAll('.wl-add').forEach((b) => b.addEventListener('click', () => {
      if (WL.draft.criteria.length >= 25) { $('wl-form-msg').textContent = WL_ERR.invalid_criteria; return; }
      WL.draft.criteria.push({ type, value: b.dataset.v, label: b.dataset.l });
      wlRenderChosen();
      b.disabled = true;
      b.insertAdjacentHTML('beforeend', ' <span class="lbl">(added)</span>');
      $('wl-form-msg').textContent = `Added ${b.dataset.l}.`;
    }));
  }

  // mode create: POST; edit: PATCH with the revision read (a concurrent agent edit is a clear 409, never overwritten).
  function wlBindForm(mode, list) {
    const form = $('wl-form');
    if (!form) return;
    wlRenderChosen();
    let timer = null;
    $('wl-type').addEventListener('change', () => { $('wl-q').value = ''; wlSearch(); });
    $('wl-q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(wlSearch, 250); });
    wlSearch();
    $('wl-cancel')?.addEventListener('click', () => showWatchlists(list.id));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = $('wl-form-msg');
      const name = $('wl-name').value.trim();
      if (!name) { msg.textContent = 'Give the list a name.'; $('wl-name').focus(); return; }
      if (!WL.draft.criteria.length) { msg.textContent = 'Choose at least one thing to follow.'; $('wl-q').focus(); return; }
      const match = form.querySelector('input[name="wl-match"]:checked')?.value || 'any';
      const criteria = WL.draft.criteria.map(({ type, value }) => ({ type, value }));
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      msg.textContent = 'Saving…';
      const r = mode === 'create'
        ? await api('/v1/watchlists', { method: 'POST', body: { name, match, criteria } })
        : await api(`/v1/watchlists/${encodeURIComponent(list.id)}`, { method: 'PATCH', body: { name, match, criteria, revision: list.revision } });
      btn.disabled = false;
      if (r.status === 201 || r.status === 200) {
        const w = r.data.watchlist;
        notice(mode === 'create' ? `Watchlist “${w.name}” created.` : `Watchlist “${w.name}” saved.`);
        setHash(`watchlists/${w.id}`, mode === 'create');
        return showWatchlists(w.id, { focus: 'title' });
      }
      if (r.status === 409 && r.data.error === 'watchlist_changed' && list) { notice(WL_ERR.watchlist_changed, true); return showWatchlists(list.id, { edit: true }); }
      msg.textContent = wlError(r.data, r.status === 0 ? 'The connection failed. Check your network and try again.' : 'The watchlist could not be saved. Please try again.');
    });
  }

  async function wlShowOne(id, t, opts) {
    const panel = $('db-panel');
    const view = opts.view || (WL.viewId === id && WL.view) || 'since_review';
    WL.view = view;
    WL.viewId = id;
    const q = new URLSearchParams({ view, limit: '20' });
    if (opts.cursor) q.set('cursor', opts.cursor);
    if (view === 'history') { if (opts.from) q.set('from', opts.from); if (opts.to) q.set('to', opts.to); }
    const [w, c] = await Promise.all([api(`/v1/watchlists/${encodeURIComponent(id)}`), api(`/v1/watchlists/${encodeURIComponent(id)}/changes?${q}`)]);
    if (stale(t)) return;
    loaded();
    if (w.status !== 200) { panel.innerHTML = `<h2 id="db-title">Watchlists</h2><p class="db-empty" role="alert">${esc(wlError(w.data, 'This watchlist could not be loaded. Please try again.'))}</p><p><a href="#watchlists">All watchlists</a></p>`; return; }
    if (c.status === 409 || (c.status === 400 && c.data.error === 'invalid_cursor')) { notice(wlError(c.data, ''), true); return wlShowOne(id, t, { view }); }
    const list = w.data.watchlist;
    const cov = w.data.coverage;
    const head = `${wlFrom()}<p class="wl-back"><a href="#watchlists">← All watchlists</a></p><h2 id="db-title" tabindex="-1">${esc(list.name)}</h2>` +
      `<p>${wlCriteriaText(list)}</p><p class="lbl">${esc(list.match_label)}. ${list.review.reviewed_at ? `Last reviewed ${esc(when(Date.parse(list.review.reviewed_at) / 1000))}${/agent/i.test(list.review.reviewed_by || '') ? ' by one of your agents' : ''}.` : `Created ${esc(day(Date.parse(list.created_at) / 1000))}; not reviewed yet.`}</p>` +
      `<div class="row wl-act"><button class="btn ghost" type="button" id="wl-edit">Edit</button> <button class="btn ghost" type="button" id="wl-del">Delete</button></div>`;
    if (opts.edit) {
      panel.innerHTML = head.replace('<div class="row wl-act">', '<div class="row wl-act" hidden>') + `<h3 id="wl-edit-h">Edit watchlist</h3>` + wlForm(list, 'edit');
      wlBindForm('edit', list);
      $('wl-name').focus();
      return;
    }
    const n = (x) => (x === null || x === undefined ? '?' : x);
    const tabs = `<div class="wl-tabs" role="group" aria-label="Which changes to show"><button type="button" class="btn${view === 'since_review' ? '' : ' ghost'}" data-view="since_review" aria-pressed="${view === 'since_review'}">New since your last review (${n(list.counts.since_review)})</button><button type="button" class="btn${view === 'history' ? '' : ' ghost'}" data-view="history" aria-pressed="${view === 'history'}">History (${n(list.counts.matched)})</button></div>`;
    let body = '';
    if (c.status !== 200) body = `<p class="db-empty" role="alert">${esc(wlError(c.data, 'The changes could not be loaded. Please try again.'))}</p>`;
    else {
      const d = c.data;
      const win = view === 'history' ? `<form class="wl-win" id="wl-win" aria-label="Source date window"><label><span class="lbl">Source dates from</span><input name="from" value="${esc(opts.from || '')}" placeholder="YYYY or YYYY-MM" inputmode="numeric" autocomplete="off"></label><label><span class="lbl">to</span><input name="to" value="${esc(opts.to || '')}" placeholder="YYYY-MM-DD" inputmode="numeric" autocomplete="off"></label><button class="btn ghost" type="submit">Apply</button></form>` : '';
      const lead = view === 'since_review'
        ? '<p class="lbl">Updates published after your last review, oldest first. Opening this page does not mark anything as reviewed.</p>'
        : '<p class="lbl">Every matching update, newest source date first. History never changes what counts as new.</p>';
      const items = d.items.map(wlItem).join('');
      const empty = d.items.length ? '' : `<div class="wl-empty"><p>${esc(d.empty_message)}</p>${view === 'since_review' && list.counts.matched ? '<p><button class="btn ghost" type="button" data-view="history">See the history</button></p>' : ''}</div>`;
      const more = d.next_cursor ? `<p><button class="btn ghost" type="button" id="wl-more">Show more</button></p>` : '';
      const review = view === 'since_review' && d.review_token
        ? `<div class="wl-review notice"><p>${d.next_cursor ? `You are seeing ${d.items.length} of ${d.counts.since_review} new updates. Marking them reviewed covers only the updates shown here; the rest stay new.` : 'Marking these as reviewed moves your review point to the last update shown. Anything published afterwards stays new.'}</p><button class="btn" type="button" id="wl-review">Mark ${d.items.length === 1 ? 'this update' : `these ${d.items.length} updates`} as reviewed</button></div>`
        : '';
      body = win + lead + `<ol class="wl-items">${items}</ol>` + empty + more + review +
        `<p class="lbl">${esc(d.access_note)}</p>`;
      WL.page = { token: d.review_token, next: d.next_cursor };
    }
    panel.innerHTML = head + tabs + body +
      `<details class="wl-cov"><summary>What this list covers</summary><p>${esc(cov.tracked)}</p><p>${esc(cov.not_tracked)}</p>${cov.followed_without_history?.length ? `<p>No published history matches yet for: ${cov.followed_without_history.map((x) => esc(x.label || x.value)).join(', ')}.</p>` : ''}<p>${esc(cov.scope_note)}</p><p>${esc(list.review.policy.edits)}</p></details>`;
    panel.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { WL.view = b.dataset.view; showWatchlists(id, { view: b.dataset.view, focus: 'tabs' }); }));
    $('wl-edit').addEventListener('click', () => showWatchlists(id, { edit: true }));
    $('wl-del').addEventListener('click', () => wlConfirmDelete(list));
    $('wl-win')?.addEventListener('submit', (e) => { e.preventDefault(); const f = new FormData(e.target); showWatchlists(id, { view: 'history', from: String(f.get('from') || '').trim(), to: String(f.get('to') || '').trim() }); });
    $('wl-more')?.addEventListener('click', async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      const more = new URLSearchParams({ view, limit: '20', cursor: WL.page.next });
      if (view === 'history') { if (opts.from) more.set('from', opts.from); if (opts.to) more.set('to', opts.to); }
      const r = await api(`/v1/watchlists/${encodeURIComponent(id)}/changes?${more}`);
      if (r.status !== 200) { notice(wlError(r.data, 'More updates could not be loaded.'), true); return showWatchlists(id, { view }); }
      const ol = panel.querySelector('.wl-items');
      const first = ol.children.length;
      ol.insertAdjacentHTML('beforeend', r.data.items.map(wlItem).join(''));
      ol.children[first]?.querySelector('h4')?.focus();
      WL.page = { token: r.data.review_token, next: r.data.next_cursor };
      if (!r.data.next_cursor) b.parentElement.remove(); else b.disabled = false;
      const rv = $('wl-review');
      if (rv && r.data.review_token) {
        const shown = ol.children.length;
        rv.textContent = `Mark these ${shown} updates as reviewed`;
        rv.previousElementSibling.textContent = r.data.next_cursor ? `You are seeing ${shown} of ${r.data.counts.since_review} new updates. Marking them reviewed covers only the updates shown here; the rest stay new.` : 'Marking these as reviewed moves your review point to the last update shown. Anything published afterwards stays new.';
      }
    });
    $('wl-review')?.addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      const r = await api(`/v1/watchlists/${encodeURIComponent(id)}/review`, { method: 'POST', body: { review_token: WL.page.token } });
      if (r.status === 200) { notice(r.data.reviewed ? 'Marked as reviewed. Anything published later will appear here as new.' : 'These updates were already reviewed.'); return showWatchlists(id, { view: 'since_review', focus: 'title' }); }
      notice(wlError(r.data, 'The review could not be saved. Please try again.'), true);
      return showWatchlists(id, { view: 'since_review' });
    });
    if (opts.focus === 'title') $('db-title')?.focus();
    else if (opts.focus === 'tabs') panel.querySelector('.wl-tabs [aria-pressed="true"]')?.focus();
  }

  function wlDate(s) {
    if (!s) return '';
    if (/^\d{4}$/.test(s)) return s;
    if (/^\d{4}-\d{2}$/.test(s)) return new Date(`${s}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    const t = Date.parse(s.length === 10 ? `${s}T00:00:00Z` : s);
    return Number.isNaN(t) ? s : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  // A benchmark evidence change (public data): what changed, observations as reported, measured changes with limits.
  function wlBenchItem(i) {
    const flags = [i.new_since_review ? '<span class="wl-flag new">New</span>' : '', i.correction ? '<span class="wl-flag">Correction</span>' : '', i.regressive ? '<span class="wl-flag warn">Evidence withdrawn</span>' : '', i.window_match === 'partial' ? '<span class="wl-flag">Partly in the date window</span>' : ''].join('');
    const src = i.dates.source_publication_dates?.length ? i.dates.source_publication_dates.map(wlDate).join(', ') : 'not stated';
    const pub = i.origin === 'historical_backfill' ? 'Published before change tracking began (history, not a new event)' : i.dates.first_published_at ? `Published on Why Humanoid? ${esc(wlDate(i.dates.first_published_at))}` : 'Not yet published';
    const why = i.matched_because.map((m) => `${esc(WL_TYPE[m.type] || m.type)}: ${esc(m.label || m.value)}`).join('; ');
    // Values keep the source's unit and measure kind: a percentage stays a percentage (its n is shown apart, never turned
    // into a count); "x of n" only for a documented full-success count; progress and preference say what they are not.
    const amount = (v, unit) => (unit === '%' ? `${v}%` : `${v}${unit ? ` ${unit}` : ''}`);
    const KIND_NOTE = { progress: 'progress score, partial credit; not completion', preference_rating: 'preference rating; not success', mean_score: 'mean score with partial credit' };
    const val = (o) => {
      if (o.value === null) return 'not reported';
      const count = o.measure_kind === 'full_success' && o.unit !== '%' && Number.isInteger(o.n_evals);
      const main = count ? `${o.value} of ${o.n_evals}${o.unit ? ` ${o.unit}` : ''}` : amount(o.value, o.unit);
      const extra = [!count && o.n_evals ? `n = ${o.n_evals}` : '', KIND_NOTE[o.measure_kind] || ''].filter(Boolean).join('; ');
      return extra ? `${main} (${extra})` : main;
    };
    const point = (x) => `${amount(x.value, x.unit)}${x.n_evals ? ` (n = ${x.n_evals})` : ''}`;
    const obs = i.observations.map((o) => `<li>${esc(o.model)}${o.model_configuration ? ` (${esc(o.model_configuration)})` : ''} · ${esc(o.task_scope || o.track || '')} · ${esc(o.metric)}: <b>${esc(val(o))}</b> ${o.source_url ? link(o.source_url, 'source') : ''}${o.result_date ? ` <span class="lbl">${esc(wlDate(o.result_date))}${o.date_meaning ? `, ${esc(o.date_meaning)}` : ''}</span>` : ''}</li>`).join('');
    const mv = { improved: 'better in the source’s stated direction', declined: 'worse in the source’s stated direction', unchanged: 'unchanged', not_ordered: 'not ordered' };
    const measured = i.measured_changes.map((m) => `<li>${esc(point(m.before))} → ${esc(point(m.after))}: ${esc(mv[m.movement] || m.movement)}${m.limits?.length ? ` <span class="lbl">${esc(m.limits.join(' '))}</span>` : ''}</li>`).join('');
    return `<li class="wl-item"><h4 tabindex="-1">${esc(i.benchmark_name)}</h4><p class="wl-flags">${flags}<span class="wl-flag">${esc(i.change_class.label)}</span></p>` +
      `<p>${esc(i.what_changed)}</p>` +
      (measured ? `<p>Measured within one protocol, configuration and task (no cause attributed):</p><ul class="ord-list">${measured}</ul>` : '') +
      `<p class="lbl">Source publication ${esc(src)} · ${pub}</p>` +
      `<p class="lbl">Matched because: ${why}</p>` +
      (obs ? `<details><summary>Observations (${i.observations.length})</summary><ul class="ord-list">${obs}</ul></details>` : '') +
      (i.superseded_result_ids?.length ? `<p class="lbl">${i.superseded_result_ids.length} observation${i.superseded_result_ids.length === 1 ? ' was' : 's were'} later revised or withdrawn and ${i.superseded_result_ids.length === 1 ? 'is' : 'are'} no longer shown.</p>` : '') +
      `<p class="lbl">${esc(i.evidence_status)}</p><p>${link(i.benchmark_url, 'Robotics Evaluation Atlas')}</p></li>`;
  }

  // A software event or a commercial offer version (public data): what changed, the conclusions it can affect, what is
  // still missing and the next check. Record ids stay out of the text.
  function wlDecisionItem(i) {
    const flags = [i.new_since_review ? '<span class="wl-flag new">New</span>' : '', `<span class="wl-flag${i.regressive ? ' warn' : ''}">${esc(i.change.label)}</span>`, i.window_match === 'partial' ? '<span class="wl-flag">Partly in the date window</span>' : ''].join('');
    const one = (x) => {
      if (x === null || typeof x !== 'object') return human(x);
      if (x.charge_kind) return `${x.description || human(x.charge_kind)}: ${x.amount === null ? `price ${human(x.price_status)}` : `${x.price_status === 'from' ? 'from ' : ''}${x.amount}${x.amount_max ? ` to ${x.amount_max}` : ''} ${x.currency || ''}`.trim()}, ${human(x.billing_unit || 'unit not stated')}, ${human(x.billing_period || 'period not stated')}`;
      if (x.activity) return `${human(x.activity)}: ${human(x.party_role)} (${human(x.inclusion_status)})`;
      return String(x.note || human(x.kind || 'recorded item'));
    };
    const val = (v) => (v === null || (Array.isArray(v) && !v.length) ? 'not stated' : Array.isArray(v) ? v.map(one).join('; ') : one(v));
    const claims = i.new_claim ? (i.prior_claim ? `<p><b>Before:</b> ${esc(i.prior_claim.text)}</p>` : '') + `<p><b>Now:</b> ${esc(i.new_claim.text)} <span class="lbl">(${esc(i.new_claim.kind_label)})</span></p><p class="lbl">Version: ${esc(i.version_scope)}</p>` : `<p>${esc(i.what_changed)}</p>`;
    const diff = i.changes?.length ? `<details><summary>What changed in the terms (${i.changes.length})</summary><ul class="ord-list">${i.changes.map((c) => `<li><b>${esc(c.label)}</b>: ${esc(val(c.prior))} → ${esc(val(c.new))}</li>`).join('')}</ul></details>` : '';
    const later = i.current_version && !i.current_version.is_this ? `<p class="lbl">There is a later version of this offer. Current status: ${esc(i.current_version.offer_status_label)}.</p>` : i.superseded_by_event_id ? '<p class="lbl">A later reviewed update replaces this one.</p>' : '';
    const gap = (g) => (typeof g === 'string' ? g : `${human(g.field.startsWith('responsibility:') ? g.field.slice(15) : g.field.split(':')[0])}: ${human(g.reason)}`);
    const gaps = [...new Set(i.missing_evidence.map(gap))];
    const src = i.dates.source_publication_dates?.length ? i.dates.source_publication_dates.map(wlDate).join(', ') : 'not stated';
    const pub = i.dates.first_published_at ? `Published on whyhumanoid ${esc(wlDate(i.dates.first_published_at))}` : esc(i.publication.label);
    const why = i.matched_because.map((m) => `${esc(WL_TYPE[m.type] || m.type)}: ${esc(m.label || m.value)}`).join('; ');
    return `<li class="wl-item"><h4 tabindex="-1">${esc(i.title)}${i.provider_name ? ` <span class="lbl">${esc(i.provider_name)}</span>` : ''}</h4><p class="wl-flags">${flags}</p>${claims}${diff}${later}` +
      `<p><b>Effect on your assessment</b></p><ul class="ord-list">${i.decision_impact.map((d) => `<li><b>${esc(d.decision_label)}</b>: ${esc(d.action_label)}. ${esc(d.reason)}</li>`).join('')}</ul><p class="lbl">${esc(i.impact_note)}</p>` +
      `<p><b>Next check</b>${i.next_check.on ? ` ${esc(wlDate(i.next_check.on))}` : ''}: ${esc(i.next_check.trigger)}</p>` +
      (gaps.length ? `<details><summary>Missing evidence (${gaps.length})</summary><ul class="ord-list">${gaps.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></details>` : '') +
      `<p class="lbl">Source dates ${esc(src)} · ${pub}${i.dates.recorded_at ? ` · Recorded ${esc(wlDate(i.dates.recorded_at))}` : ''}</p><p class="lbl">Matched because: ${why}</p>` +
      `<details><summary>Sources (${i.sources.length})</summary><ul class="ord-list">${i.sources.map((s) => `<li>${link(s.url, s.title || s.publisher || s.url)}${s.title && s.publisher ? ` <span class="lbl">${esc(s.publisher)}</span>` : ''}${s.published ? ` <span class="lbl">${esc(wlDate(s.published))}</span>` : ''} <span class="lbl">checked ${esc(wlDate(s.checked_at))}</span></li>`).join('')}</ul><p class="lbl">${esc(i.evidence_status)}</p></details>` +
      `<p>${link(i.url, i.new_claim ? 'Software profile' : 'Offer page')}</p></li>`;
  }

  function wlItem(i) {
    if (i.source === 'benchmark-evidence-events') return wlBenchItem(i);
    if (i.source === 'software-decision-events' || i.source === 'commercial-offer-changes') return wlDecisionItem(i);
    const flags = [i.new_since_review ? '<span class="wl-flag new">New</span>' : '', i.correction ? '<span class="wl-flag">Correction</span>' : '', i.regressive ? '<span class="wl-flag warn">Pause or closure reported</span>' : '', i.window_match === 'partial' ? '<span class="wl-flag">Partly in the date window</span>' : ''].join('');
    const src = i.dates.source_publication_dates?.length ? i.dates.source_publication_dates.map(wlDate).join(', ') : 'not stated';
    const pub = i.origin === 'historical_backfill' ? 'Part of the reviewed case history (not a new event)' : i.dates.first_published_at ? `Published on Why Humanoid? ${esc(wlDate(i.dates.first_published_at))}` : 'Not yet published';
    const ev = i.dates.event_date ? ` · Event date ${esc(wlDate(i.dates.event_date))}` : '';
    const why = i.matched_because.map((m) => `${esc(WL_TYPE[m.type] || m.type)}: ${esc(m.label || m.value)}`).join('; ');
    const sources = i.evidence.map((e) => `<li>${e.source_url ? link(e.source_url, e.source_title || e.source_url) : esc(e.source_title || 'Source without a link')}${e.source_publisher ? ` <span class="lbl">${esc(e.source_publisher)}</span>` : ''}${e.publication_date ? ` <span class="lbl">${esc(wlDate(e.publication_date))}</span>` : ''}${e.operational_status ? ` <span class="lbl">· stage recorded: ${esc(human(e.operational_status))}</span>` : ''}</li>`).join('');
    return `<li class="wl-item"><h4 tabindex="-1">${esc(i.case_name)}</h4><p class="wl-flags">${flags}${i.change_types.map((c) => `<span class="wl-flag">${esc(c.label)}</span>`).join('')}</p>` +
      `<p>${esc(i.what_changed)}</p>${i.summary ? `<p>${esc(i.summary)}</p>` : ''}${i.limitations ? `<p class="lbl">Limitations: ${esc(i.limitations)}</p>` : ''}${i.correction_reason ? `<p class="lbl">Correction: ${esc(i.correction_reason)}</p>` : ''}` +
      `<p class="lbl">Source dates ${esc(src)} · ${pub}${ev}</p>` +
      `<p class="lbl">Matched because: ${why}</p>` +
      `<details><summary>Sources (${i.evidence.length})</summary><ul class="ord-list">${sources}</ul><p class="lbl">${esc(i.evidence_status)} ${esc(i.before_after.note)}</p></details>` +
      `<p><a href="#case/${encodeURIComponent(i.deployment_id)}/${encodeURIComponent(i.event_id)}">Open the case history</a> · ${link(i.case_url, 'Public case page')}</p>` +
      (i.subscriber_detail ? `<p class="lbl">${esc(i.subscriber_detail)}</p>` : '') + '</li>';
  }

  function wlConfirmDelete(list) {
    document.getElementById('wl-del-box')?.remove();
    const box = document.createElement('div');
    box.id = 'wl-del-box'; box.className = 'notice'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-labelledby', 'wl-del-q');
    box.innerHTML = `<p id="wl-del-q">Delete the watchlist “${esc(list.name)}” and its review state? This cannot be undone. Catalogue data is not affected.</p><div class="row"><button class="btn" type="button" data-d="yes">Delete watchlist</button> <button class="btn ghost" type="button" data-d="no">Keep it</button></div>`;
    $('wl-del').closest('.wl-act').after(box);
    box.querySelector('[data-d="no"]').onclick = () => { box.remove(); $('wl-del').focus(); };
    box.querySelector('[data-d="yes"]').focus();
    box.querySelector('[data-d="yes"]').onclick = async () => {
      const r = await api(`/v1/watchlists/${encodeURIComponent(list.id)}`, { method: 'DELETE' });
      if (r.status === 200 || r.status === 404) { notice(`Watchlist “${list.name}” deleted.`); setHash('watchlists', true); return showWatchlists(null, { focus: 'list' }); }
      notice(wlError(r.data, 'The watchlist could not be deleted. Please try again.'), true);
    };
  }

  // ---- Operator passkeys (security CY-07). The queue needs a passkey assertion of this browser session (12 h) and a
  // fresh one (5 min) for every change. WebAuthn runs only after a click on a visible button (a user gesture).
  const b64uToBuf = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (String(s).length % 4)) % 4)), (c) => c.charCodeAt(0)).buffer;
  const bufToB64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function creationOptions(o) {
    return { ...o, challenge: b64uToBuf(o.challenge), user: { ...o.user, id: b64uToBuf(o.user.id) }, excludeCredentials: (o.excludeCredentials || []).map((c) => ({ ...c, id: b64uToBuf(c.id) })) };
  }
  function requestOptions(o) {
    return { ...o, challenge: b64uToBuf(o.challenge), allowCredentials: (o.allowCredentials || []).map((c) => ({ ...c, id: b64uToBuf(c.id) })) };
  }
  function credentialJson(c) {
    const r = c.response;
    const out = { id: c.id, rawId: bufToB64u(c.rawId), type: c.type, clientExtensionResults: c.getClientExtensionResults ? c.getClientExtensionResults() : {}, authenticatorAttachment: c.authenticatorAttachment || undefined, response: { clientDataJSON: bufToB64u(r.clientDataJSON) } };
    if (r.attestationObject) { out.response.attestationObject = bufToB64u(r.attestationObject); out.response.transports = r.getTransports ? r.getTransports() : []; }
    if (r.authenticatorData) { out.response.authenticatorData = bufToB64u(r.authenticatorData); out.response.signature = bufToB64u(r.signature); out.response.userHandle = r.userHandle ? bufToB64u(r.userHandle) : null; }
    return out;
  }
  async function passkeyAssert() {
    const o = await api('/v1/ops/mfa/assert/options', { method: 'POST', body: {} });
    if (o.status !== 200) return { ok: false, error: o.data.error };
    let cred;
    try { cred = await navigator.credentials.get({ publicKey: requestOptions(o.data) }); } catch { return { ok: false, error: 'cancelled' }; }
    const v = await api('/v1/ops/mfa/assert/verify', { method: 'POST', body: credentialJson(cred) });
    return { ok: v.status === 200, error: v.data.error };
  }
  // A visible prompt with a button, so the browser sees a user gesture; resolves true once the passkey is verified.
  function askPasskey(text) {
    return new Promise((resolve) => {
      document.getElementById('pk-prompt')?.remove();
      const box = document.createElement('div');
      box.id = 'pk-prompt'; box.className = 'notice'; box.setAttribute('role', 'alert');
      box.innerHTML = `<p>${esc(text)}</p><div class="row"><button class="btn" type="button" data-pk="go">Verify with passkey</button><button class="btn ghost" type="button" data-pk="no">Cancel</button></div>`;
      $('db-panel').prepend(box);
      box.querySelector('[data-pk="no"]').onclick = () => { box.remove(); resolve(false); };
      box.querySelector('[data-pk="go"]').onclick = async () => {
        box.querySelector('[data-pk="go"]').disabled = true;
        const r = await passkeyAssert();
        if (r.ok) { box.remove(); resolve(true); return; }
        box.querySelector('p').textContent = r.error === 'cancelled' ? 'Passkey verification was cancelled. Try again.' : 'The passkey could not be verified. Try again.';
        box.querySelector('[data-pk="go"]').disabled = false;
      };
    });
  }
  const MFA_ERRORS = ['operator_mfa_required', 'operator_step_up_required'];
  // Operator changes: on a passkey requirement, ask for it once and retry the same change.
  async function opsAction(path, opts) {
    let r = await api(path, opts);
    if (r.status === 403 && MFA_ERRORS.includes(r.data.error) && await askPasskey(r.data.error === 'operator_step_up_required' ? 'Confirm this change with your passkey.' : 'Verify with your passkey to continue.')) r = await api(path, opts);
    return r;
  }
  // The queue's gate: what this operator session needs before it can open it.
  async function showMfaGate(panel, error) {
    if (error === 'operator_only' || !state.session) { panel.innerHTML = '<h2 id="db-title">Operator queue</h2><p>Operators only. Sign in with an operator address.</p>'; return; }
    const st = (await api('/v1/ops/mfa')).data || {};
    if (!st.available) { panel.innerHTML = '<h2 id="db-title">Operator queue</h2><p>Operator passkeys are not configured on this server yet, so the queue is closed.</p>'; return; }
    if (!st.enrolled && st.bootstrap_available) {
      panel.innerHTML = '<h2 id="db-title">Register your operator passkey</h2><p>The operator queue needs a passkey on this device (for example Touch ID, Windows Hello or a security key). Enter the one-time enrollment code you hold, then follow your device\'s prompt. Register a second passkey as a backup afterwards.</p><form id="pk-enroll"><label>Enrollment code <input id="pk-code" type="password" autocomplete="off" spellcheck="false" required minlength="16" maxlength="200"></label><button class="btn" type="submit">Register passkey</button></form><p id="pk-msg" role="status"></p>';
      let enrolling = false;
      $('pk-enroll').onsubmit = async (e) => {
        e.preventDefault();
        if (enrolling) return;
        enrolling = true;
        const form = e.currentTarget, button = form.querySelector('button'), msg = $('pk-msg'), input = $('pk-code');
        button.disabled = true;
        let code = input.value; input.value = '';
        try {
          const o = await api('/v1/ops/mfa/bootstrap/options', { method: 'POST', body: { code } });
          code = '';
          if (!form.isConnected) return;
          if (o.status !== 200) { msg.textContent = o.data.error === 'bootstrap_used' ? 'This enrollment code has already been used.' : 'The enrollment code was not accepted.'; return; }
          let cred;
          try { cred = await navigator.credentials.create({ publicKey: creationOptions(o.data) }); } catch { msg.textContent = 'Passkey registration was cancelled.'; return; }
          if (!cred) { msg.textContent = 'Passkey registration was cancelled.'; return; }
          const v = await api('/v1/ops/mfa/bootstrap/verify', { method: 'POST', body: credentialJson(cred) });
          msg.textContent = v.status === 200 ? 'Passkey registered. Verify with it to open the queue.' : 'The passkey could not be registered.';
          if (v.status === 200) showOps();
        } finally { code = ''; enrolling = false; if (form.isConnected) button.disabled = false; }
      };
      return;
    }
    if (!st.enrolled) { panel.innerHTML = '<h2 id="db-title">Operator queue</h2><p>This operator account has no active passkey and the enrollment grant has been used. Sign in with the enrolled operator account. If its passkeys are lost, the owner must follow the recovery procedure.</p>'; return; }
    panel.innerHTML = '<h2 id="db-title">Operator queue</h2><p>Verify with your passkey to open the queue on this device.</p>';
    if (await askPasskey('Verify with your passkey to open the operator queue.')) showOps();
  }

  async function showPasskeyManagement() {
    const host = $('ops-passkeys');
    if (!host) return;
    const r = await api('/v1/ops/mfa/passkeys');
    if (!host.isConnected) return;
    if (r.status !== 200) { host.textContent = 'Passkeys could not be loaded. Reopen the operator queue to verify your session and try again.'; return; }
    const keys = r.data.passkeys || [];
    host.innerHTML = '<h3 id="ops-passkeys-title">Your operator passkeys</h3><p>Keep a second passkey on another device or security key as a backup. Adding or removing one requires recent passkey verification.</p>' +
      `<ul class="ord-list" id="pk-list">${keys.map((k, i) => `<li><strong>Passkey ${i + 1}</strong> · registered ${when(k.created_at)} · last used ${k.last_used_at ? when(k.last_used_at) : 'not yet'} <button class="btn ghost" type="button" data-pk-remove="${esc(k.id)}">Remove</button></li>`).join('')}</ul>` +
      '<button class="btn" id="pk-add" type="button">Add backup passkey</button><p id="pk-manage-msg" role="status" aria-live="polite"></p>';
    let busy = false;
    const run = async (action) => {
      if (busy) return;
      busy = true;
      host.querySelectorAll('button').forEach((b) => b.disabled = true);
      try { await action(); }
      finally { busy = false; if (host.isConnected) host.querySelectorAll('button').forEach((b) => b.disabled = false); }
    };
    const message = (text) => { if (host.isConnected) host.querySelector('#pk-manage-msg').textContent = text; };
    $('pk-add').onclick = () => run(async () => {
      message('');
      const o = await opsAction('/v1/ops/mfa/passkeys/options', { method: 'POST', body: {} });
      if (o.status !== 200) { message('Backup registration could not start. Verify your session and try again.'); return; }
      let cred;
      try { cred = await navigator.credentials.create({ publicKey: creationOptions(o.data) }); }
      catch { message('Backup registration was cancelled. Use another device or security key and try again.'); return; }
      if (!cred) { message('Backup registration was cancelled. Try again.'); return; }
      const v = await opsAction('/v1/ops/mfa/passkeys/verify', { method: 'POST', body: credentialJson(cred) });
      if (v.status !== 200) { message('The backup passkey could not be registered. Try again.'); return; }
      await showPasskeyManagement();
      if ($('pk-manage-msg')) $('pk-manage-msg').textContent = 'Backup passkey registered. Keep it available for recovery.';
    });
    host.querySelectorAll('[data-pk-remove]').forEach((b) => b.onclick = () => run(async () => {
      message('');
      const v = await opsAction(`/v1/ops/mfa/passkeys/${encodeURIComponent(b.dataset.pkRemove)}/remove`, { method: 'POST', body: {} });
      if (v.status !== 200) { message(v.data.error === 'passkey_not_removed' ? 'Add a backup before removing your last passkey.' : 'The passkey could not be removed. Verify your session and try again.'); return; }
      notice('Passkey removed. Verify with a remaining passkey to reopen the queue.');
      await showOps();
    }));
  }

  // Operator queue: orders operators can see (server-side check), the submitted brief, the work state and the emails.
  async function showOps(orderId) {
    const panel = $('db-panel');
    mark('ops');
    const t = claim('Operator queue');
    if (!orderId) {
      const r = await api('/v1/ops/orders');
      if (stale(t)) return;
      loaded();
      if (r.status !== 200) { await showMfaGate(panel, r.data.error); return; }
      const now = Date.now() / 1000;
      const failed = r.data.outbox.filter((m) => m.status !== 'sent');
      panel.innerHTML = `<h2 id="db-title">Operator queue</h2><h3>Information to review before payment</h3><ul class="ord-list">${(r.data.requests || []).map(q => `<li><a href="#ops/requests/${esc(q.id)}">${esc(q.service_name)} · ${esc(q.account_email)}</a> · ${esc(human(q.status))} · revision ${q.revision}</li>`).join('') || '<li>No requests.</li>'}</ul><h3>Paid and pending orders</h3>` +
        (failed.length ? `<div class="notice error">${failed.length} email${failed.length === 1 ? '' : 's'} not sent yet. <button class="btn ghost" id="ops-retry" type="button">Retry now</button></div>` : '') +
        `<div class="db-scroll"><table class="db-table"><thead><tr><th scope="col">Order</th><th scope="col">Service</th><th scope="col">Status</th><th scope="col">Buyer</th><th scope="col">Due</th></tr></thead><tbody>${r.data.orders.map((o) => `<tr><td><a href="#ops/${esc(o.id)}">${esc(o.id)}</a>${o.mode === 'test' ? ' <span class="lbl">test</span>' : ''}</td><td>${esc(o.service_name)}</td><td>${statusBadge(o.status)}</td><td>${esc(o.account_email || '')}</td><td>${o.due_at ? `<span class="${o.due_at < now && !['delivered'].includes(o.status) ? 'state bad' : ''}">${esc(o.due_utc)}</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="5">No orders.</td></tr>'}</tbody></table></div><section id="ops-passkeys" aria-labelledby="ops-passkeys-title"></section>`;
      $('ops-retry')?.addEventListener('click', async () => { await opsAction('/v1/ops/outbox/retry', { method: 'POST', body: { ids: failed.map((m) => m.id) } }); showOps(); });
      await showPasskeyManagement();
      return;
    }
    const r = await api(`/v1/ops/orders/${encodeURIComponent(orderId)}`);
    if (stale(t)) return;
    if (r.status === 403 || r.status === 401) { loaded(); await showMfaGate(panel, r.data.error); return; }
    if (r.status !== 200) { loaded(); panel.innerHTML = '<h2 id="db-title">Operator queue</h2><p>Not found or not allowed.</p>'; return; }
    const o = r.data.order;
    const form = await formFor(o.service, Boolean(o.request_id));
    if (stale(t)) return;
    loaded();
    const values = o.answers || {};
    panel.innerHTML = `<p class="lbl"><a href="#ops">Operator queue</a> / ${esc(o.id)}</p><h2 id="db-title">${esc(o.service_name)}</h2>${o.service === 'humanoid-adoption-assessment' && o.paid_at ? `<p><a class="btn ghost" href="#ops/planner/${esc(o.id)}">Planner and professional release</a></p>` : ''}<p>${statusBadge(o.status)} <span class="lbl">${esc(o.mode)} · ${esc(o.account_email || '')} · paid ${o.paid_at ? when(o.paid_at) : 'no'}${o.submitted_at ? ' · submitted ' + when(o.submitted_at) + ' · due ' + esc(o.due_utc) : ''}${o.delivered_at ? ' · delivered ' + when(o.delivered_at) : ''}</span></p>` +
      (o.delivery_note ? `<p><b>Delivery record:</b> ${esc(o.delivery_note)}</p>` : '') +
      `<h3>Brief${o.submitted ? ' (submitted, form ' + esc(o.form_version || '') + ')' : ' (draft, not submitted)'}</h3><dl class="db-kv">${allFields(form).filter((f) => answered(f, values[f.id])).map((f) => `<dt>${esc(f.label)}</dt><dd>${esc(Array.isArray(values[f.id]) ? values[f.id].join('\n\n') : values[f.id] === true ? 'Yes' : values[f.id])}</dd>`).join('') || '<dd>No answers yet.</dd>'}</dl>` +
      `<h3>Work</h3><label>Note <textarea id="ops-note" rows="3" maxlength="2000">${esc(o.operator_note || '')}</textarea></label><div class="row">` +
      (o.status === 'awaiting_report' ? '<button class="btn ghost" data-st="in_progress" type="button">Start work</button> ' : '') +
      (['awaiting_report', 'in_progress'].includes(o.status) && o.service !== 'humanoid-adoption-assessment' ? '<button class="btn" data-st="delivered" type="button">Record delivery (PDF emailed)</button> ' : '') +
      '<button class="btn ghost" data-st="note" type="button">Save note</button></div>' +
      (o.service === 'humanoid-adoption-assessment' ? `<p class="lbl">This diagnostic is delivered as the PDF together with the buyer's Deployment Planner, in one step: <a href="#ops/planner/${esc(o.id)}">Planner and professional release</a>.</p>` : '<p class="lbl">Recording delivery needs a note (when and to which address the PDF was emailed). It does not send anything.</p>') +
      `<h3>Emails</h3><ul class="ord-list">${o.outbox.map((m) => `<li>${esc(m.kind)} → ${esc(m.to_email)} <span class="state ${m.status === 'sent' ? 'ok' : 'bad'}">${esc(m.status)}</span> <span class="lbl">${m.attempts} attempt${m.attempts === 1 ? '' : 's'}${m.last_error ? ' · ' + esc(m.last_error) : ''}</span>${m.status === 'sent' ? '' : ` <button class="btn ghost ops-resend" type="button" data-id="${esc(m.id)}">Retry</button>`}</li>`).join('')}</ul>`;
    panel.querySelectorAll('[data-st]').forEach((b) => b.addEventListener('click', async () => {
      const u = await opsAction(`/v1/ops/orders/${o.id}`, { method: 'POST', body: { status: b.dataset.st, note: $('ops-note').value } });
      if (u.status !== 200) notice(u.data.error === 'delivery_note_required' ? 'Write the delivery note first (when and where the PDF was emailed).' : u.data.error === 'use_planner_release' ? 'Deliver this diagnostic from its Planner and professional release.' : `Not saved (${u.data.error || 'error'}).`, true);
      showOps(o.id);
    }));
    panel.querySelectorAll('.ops-resend').forEach((b) => b.addEventListener('click', async () => { await opsAction('/v1/ops/outbox/retry', { method: 'POST', body: { ids: [b.dataset.id] } }); showOps(o.id); }));
  }

  // ---- Deployment Planner (2 Dec 2026, server/src/planner/) -----------------------------------------------------------
  // A private, persisted workspace per case: everything lives on the server (owner checks on every request); this view
  // only renders it. Every change is saved as you go with the case revision it was made against; a change made elsewhere
  // first stops the save and asks for a reload (nothing is overwritten silently). Nothing of a case is kept in the
  // browser's storage. #planner, #planner/<case>[/<tab>], #planner/<case>/print; operators: #ops/planner/<order>.
  const PL = { model: null, view: null, id: null, timers: new Map(), planView: 'list', filters: { status: '', overdue: false, blocked: false, q: '' }, open: null };
  // Save state per case: its own write queue, the revision its last write returned, a conflict flag and a failed write
  // kept for retry. Every write names its case; a response never touches another case's view.
  const PLC = new Map();
  const plCase = (id) => { if (!PLC.has(id)) PLC.set(id, { queue: Promise.resolve(), revision: null, conflict: false, failed: new Map(), pending: 0, seq: 0 }); return PLC.get(id); };
  const plActive = (id) => PL.id === id && PL.view?.case?.id === id;
  const plBusy = () => [...PL.timers.keys()].some((k) => !k.startsWith('ui:')) || [...PLC.values()].some((c) => c.pending > 0 || c.failed.size > 0);
  const PL_TABS = [['overview', 'Overview'], ['context', 'Context'], ['tasks', 'Tasks'], ['requirements', 'Requirements'], ['evidence', 'Operation evidence'], ['physics', 'Physical simulation'], ['diagnostic', 'Diagnostic'], ['plan', 'Plan'], ['options', 'Options and costs'], ['suppliers', 'Suppliers and tests'], ['pilot', 'Pilot and decisions'], ['acceptance', 'Acceptance trials'], ['history', 'History'], ['export', 'Export and agents']];
  const PL_ENTITLED = new Set(['plan', 'options', 'pilot', 'acceptance', 'export', 'evidence', 'physics', 'suppliers']);
  // Section icons (outline, decorative: the text label always shows).
  const plIco = (d) => `<svg class="pl-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
  const PL_ICONS = {
    acceptance: plIco('<path d="M9 3h6v4H9z"/><path d="M6 5h3M15 5h3v16H6V5"/><path d="M9 13l2 2 4-4"/>'),
    physics: plIco('<path d="M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9"/>'),
    evidence: plIco('<rect x="3" y="5" width="14" height="14" rx="2"/><path d="M17 10l4-3v10l-4-3"/>'),
    overview: plIco('<path d="M3 14a9 9 0 0 1 18 0"/><path d="M12 14l4-4"/><circle cx="12" cy="14" r="1.5"/><path d="M5 19h14"/>'),
    context: plIco('<path d="M4 21V7l6-3v17"/><path d="M10 9h10v12"/><path d="M3 21h18"/><path d="M7 10v.01M7 14v.01M14 13h2M14 17h2"/>'),
    tasks: plIco('<path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17"/>'),
    suppliers: plIco('<path d="M4 3h12l4 4v14H4zM8 11h8M8 15h8M8 7h3"/>'),
    requirements: plIco('<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/>'),
    diagnostic: plIco('<path d="M13 3H6v18h6"/><path d="M13 3l5 5v3"/><circle cx="16.5" cy="16.5" r="3"/><path d="M18.7 18.7L21 21"/>'),
    plan: plIco('<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M9 4v16M15 4v16"/><path d="M5.5 8h1.5M11 8h2M17 8h1.5M11 12h2"/>'),
    options: plIco('<path d="M12 4v16M8 20h8"/><path d="M5 8h14"/><path d="M5 8l-3 6h6zM19 8l-3 6h6z"/>'),
    pilot: plIco('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'),
    history: plIco('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v4h4"/><path d="M12 8v4l3 2"/>'),
    export: plIco('<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>'),
  };
  // What each section is for, what to enter or manage there and how it feeds the next step: a short paragraph and two or
  // three concrete prompts. Shown above the section's own controls; the controls carry no second introduction.
  const PL_GUIDE = {
    suppliers: { lead: 'Prepare a scoped supplier request, compare what each quotation includes, and connect requirements to test evidence.', prompts: ['Select and preview exactly what each supplier may receive.', 'Keep excluded and unknown costs visible.', 'A supplier declaration is not a test result or acceptance.'] },
    physics: { lead: 'Compare physical configurations against reviewed video evidence, then identify what a real pilot must prove. Inputs, source model, controller and numerical outcomes keep their provenance.', prompts: ['Record measurements and assumptions separately.', 'Inspect scene differences, contacts, instability and failed runs.', 'Use the results to prepare a pilot, with hardware acceptance still to agree.'] },
    evidence: { lead: 'Build your plan from the real operation. Connect images and video to a task, review time-linked observations, and compare explicit capacity assumptions before designing a physical pilot.', prompts: ['Record normal work and exceptions across representative conditions.', 'Keep observations, AI interpretations and robot assumptions separate.', 'Video does not establish mass, force, safety compliance or robot feasibility.'] },
    overview: { lead: 'The project at a glance: its name, objective and phase, how the actions are progressing, what is overdue or blocked, and what changed last. Keep the objective to one sentence your team would agree with; every other section serves it.', prompts: ['Name the project after the work, not the technology.', 'Change the phase yourself when the project moves on, for example from planning to pilot.', 'Check the overdue and blocked figures before each team meeting.'] },
    context: { lead: 'How and where the work happens today: the company, the site, the people involved and the machines, software and automation already in use (including none). The Robot integration diagnostic reads this section first, so a clear context saves a round of questions.', prompts: ['Give estimates, ranges or “Unknown” rather than leaving a field empty; English or Spanish are both fine.', 'Use job roles rather than names, and leave out personal data and other companies\' confidential information.', 'Say what must not change, such as a machine, a layout or a working rule.'] },
    tasks: { lead: 'The specific work you are considering for automation, one record per task: what is done today, what goes in and comes out, what counts as an accepted result, how often it happens and how much it varies. These records become the scope of the diagnostic.', prompts: ['Describe where a person hands over to a machine and back.', 'Record volume with its unit and period, for example “40 parts per hour”.', 'Mark up to three tasks as in scope for the diagnostic.'] },
    requirements: { lead: 'The conditions any solution must meet. Mark each one mandatory or preferred, say where it comes from and what evidence supports it, and write down what is still unknown. Unknowns are checked before an approach is chosen, so they are worth recording early.', prompts: ['Separate a target you want to test from a fact you have measured.', 'Note whether a candidate approach looks compatible, needs adaptation or conflicts.', 'Turn each unknown into a question someone can answer.'] },
    diagnostic: { lead: 'Request the Robot integration diagnostic from this case: it is built from your context, tasks and requirements, with no second form. We first check that the information is sufficient and may ask questions here. Once approved and paid, the scope is fixed, and you receive a private PDF together with this plan, populated from the same professional analysis.', prompts: ['Review “What will be sent” before submitting.', 'Answer our questions in this section, then submit again.'] },
    plan: { lead: 'The work that moves the project forward: actions with an owner, a due date, a status and a priority, and dated milestones. Use the list for detail, the board to move work between states and the timeline to see what is coming.', prompts: ['Give every action a responsible role and a date.', 'When an action is blocked, say what it is waiting for.', 'Filter overdue or blocked work before each review.'] },
    options: { lead: 'The approaches you are weighing, the assumptions behind them and simple cost scenarios. Options are not ranked or scored; each cost value states what it covers, its basis and its date. Scenarios use the shared economics calculator and show a result only when its inputs are known.', prompts: ['Keep internal budget assumptions apart from supplier quotes.', 'Leave unknown throughput or support time unknown: a result that needs them stays not estimable.', 'Hours released are capacity, not cash, unless you say how they become cash.'] },
    acceptance: { lead: 'Draft how you will run your own acceptance trial for a task, starting from a published benchmark result. The reference is frozen and checked against the published Atlas each time you open it; your thresholds, conditions and notes are yours. A draft never accepts or validates the task, and a benchmark result does not transfer to your robot or site.', prompts: ['Write the threshold your team will accept, in your own units.', 'Record how your site, objects and conditions differ from the source.', 'Progress is not completion, and preference is not success.'] },
    pilot: { lead: 'The first pilot, defined before it starts: its scope, what you will measure, provisional targets, acceptance, review and stop criteria, and the next decisions. During the pilot, record progress as your team reports it, and log each decision with its date and rationale.', prompts: ['Agree the stop criteria before the pilot starts.', 'Record measured results only once they are measured.'] },
    compare: { lead: 'Compare one task, and the option you are considering, with a published deployment: what is similar, what differs and what is not known, each with its source. There is no score: a published case never validates a requirement of your project.', prompts: ['Pick the task and the option, then the published case.', 'Record your own assessment of each dimension; it is attributed to you.', 'Turn a gap into an open question or a pilot test only when you confirm it.'] },
    history: { lead: 'Every dated change to this case and who made it. The professional diagnosis stays exactly as it was delivered: compare it with your current plan at any time. Your edits are working changes; they are not reviewed by us and do not start a new review.', prompts: ['Read the delivered diagnosis, or download its PDF.', 'Compare it with the current plan before a steering meeting.'] },
    export: { lead: 'Take the plan out of the app: a print view, spreadsheets of the actions and requirements, and the whole plan as JSON. You can also let an agent read this one case through an API key you choose, and revoke that access at any time.', prompts: ['Spreadsheet cells that could run as formulas are prefixed, so the files are safe to open.', 'Agents can only read: they cannot change the plan, pay or contact anyone.'] },
  };

  // ---- Fictional examples (one invented project per sector, followed through every section) ------------------------------
  // Read-only illustrations, separate from the case model, its state and its queries. The only control is the "Example
  // sector" select, which lives inside .pl-ex: the redraw skips it, the wiring selects nothing by data-ex-* except the
  // jumps, and nothing of it is saved, sent, exported or printed. The choice is a per-case preference of this browser.
  const plN = (n) => n.toLocaleString('en-GB');
  // Shared derived figures: per day = per hour × hours a day; a year = per day × days; released = share × scheduled hours.
  function plExStory(n, build) {
    const perDay = n.target * n.hoursPerDay, hours = n.hoursPerDay * n.days;
    const X = { scheduleLabel: 'Hours', internalLabel: 'Internal staff and support hours', ...n, perDay, hours, perYear: perDay * n.days, released: Math.round(n.share * hours) };
    X.rate = `${X.target} accepted ${X.unit} per hour`;
    X.volume = `${X.rate} as a target (${plN(perDay)} a day; ${plN(X.perYear)} a year if all ${plN(hours)} scheduled hours are used)`;
    return Object.assign(X, build(X));
  }
  const plW = (n) => `Week ${n}`;
  const PL_EX = {
    general: plExStory({ label: 'General / services', company: 'Northgate Workplace Services', story: 'internal mail deliveries', now: 5, unit: 'deliveries', target: 6, hoursPerDay: 8, days: 250, share: 0.5 }, (X) => ({
      project: 'Internal mail and parcel rounds', objective: 'Take routine mailroom deliveries to the floors off the front-desk team so they can look after visitors.', phase: 'Planning: preparing a pilot', questions: ['can a robot call the passenger lifts?'],
      about: `${X.company}, an invented facilities-services company running one client's office building`, size: '40 people on this contract; one 6-floor building with about 600 desks', automation: 'None for deliveries; a parcel locker bank in the lobby and badge-controlled doors', process: 'The mailroom sorts post and parcels into totes by floor; a front-desk assistant pushes a trolley to each floor\'s drop shelf twice a day and on request.', schedule: `Mailroom open ${X.hoursPerDay} hours a day, ${X.days} days a year`, contextUnknown: 'Whether a robot can call the passenger lifts and pass the badge doors; how busy the corridors are at lunch time', goal: `Free about ${plN(X.released)} hours a year of front-desk time (an assumption: half of one assistant's day) for visitors, without replacing jobs`,
      task: { name: 'Deliver sorted totes from the mailroom to the floor drop shelves', today: 'An assistant loads totes on a trolley, takes the lift, leaves each tote on its floor\'s drop shelf and collects outgoing post.', inputs: 'Totes up to 8 kg, sorted by floor; outgoing post waiting at each drop shelf', outputs: 'Tote on the right floor\'s shelf; delivery logged in the mailroom sheet', accepted: 'Right tote on the right floor, logged, nothing left in a corridor, nobody blocked on the way', variability: 'Parcel sizes vary; requests on demand between rounds; crowded corridors at lunch time', handoffs: 'Mailroom → trolley (load); lift → floor; drop shelf → floor reception (signed items)', characteristics: 'Transport, moving among people, lifts and doors', unknown: 'Lift and badge-door integration; peak corridor traffic' },
      requirements: [
        ['Mandatory', 'Calls the passenger lifts and passes badge doors without propping them open', 'Unknown: the building manager\'s reply is awaited'],
        ['Mandatory', 'Carries totes up to 8 kg (case input)', 'Needs adaptation: a tote holder at drop-shelf height'],
        ['Mandatory', `${X.rate} (target to test)`, 'Unknown until tested'],
        ['Mandatory', 'Safe movement among staff and visitors, assessed for this building', 'Pending: not done yet'],
        ['Preferred', 'Signed-for items stay with a person; the robot never takes a signature', 'Compatible: signed items stay on the staffed round'],
      ],
      reqNote: 'None of these is a certification; the safety assessment for this building has not been done.',
      diagnostic: { scope: 'One task: tote deliveries to 6 floors during mailroom hours', findings: ['The rounds are regular and the routes are short: a small indoor delivery robot is the first approach to test.', 'Lift and badge-door integration is the main unknown: without it a robot cannot reach the floors.', 'A humanoid approach is not needed to leave totes on shelves today; it stays an option if the work grows.'], validation: 'A 4-week pilot on two floors after the building systems review' },
      actions: [
        ['Map the delivery rounds and drop shelves', 'Mailroom supervisor', 1, 'Done'],
        ['Count totes per round for two weeks', 'Front-desk lead', 2, 'Done'],
        ['Ask the building manager about lift and door integration', 'Contract manager', 4, 'Blocked: reply not received'],
        ['Survey drop-shelf heights on each floor', 'Workplace coordinator', 6, 'In progress'],
      ],
      milestone: ['Building systems review', 7],
      options: [['Lockers on each floor', 'EUR 18,000 one-off', 'Candidate'], ['Indoor delivery robot, rented', 'EUR 14,000 a year rental, plus EUR 3,000 one-off for lift integration', 'Shortlisted'], ['Humanoid approach', 'Not estimated', 'Pending feasibility']],
      basis: 'Invented internal budget assumptions, in EUR, over one year; no supplier quotes. The rental and lift-integration figures are assumptions, not offers.', internal: 'Unknown: the time staff would still spend loading totes, freeing stuck deliveries and handling signed items', releasedWhat: 'front-desk time',
      pilot: { scope: 'Two floors, mailroom hours, 4 weeks; signed items stay with staff', measures: 'Accepted deliveries per hour; deliveries needing help; wrong-floor drops; lift waits; comments from floor staff', acceptance: `${X.rate} on both floors; every tote on the right shelf and logged; no blocked exit; safe movement confirmed (the building safety assessment is still pending)`, stop: 'Any blocked fire door or exit, a tote left in a corridor, or a lift used against the building rules', review: 'Weekly, with the contract manager and the building manager', next: 'After the evidence: extend to all floors, change the drop shelves or stop. Never an automatic rental.', week: 5, decision: 'Hold the pilot until the building manager confirms lift access; finish the drop-shelf survey meanwhile', by: 'Contract manager' },
      history: [[1, 'Delivery rounds and drop shelves mapped'], [2, 'Tote counts recorded; diagnostic scope approved'], [3, 'Professional diagnosis delivered: PDF and plan'], [4, 'Lift and door question sent; one action blocked'], [5, 'Drop-shelf survey started while the lift question waits'], [null, '1 working edit by the team since delivery, shown apart from the delivered diagnosis']],
      exportRole: 'contract manager', agent: 'Week 5: a “weekly summary” key read this case, including its {open} open actions, to draft the client update; access revoked after the meeting',
    })),
    manufacturing: plExStory({ label: 'Manufacturing', company: 'Aster Components', story: 'test bench loading', now: 4, unit: 'parts', target: 40, hoursPerDay: 16, days: 220, share: 0.5, scheduleLabel: 'Shifts', internalLabel: 'Internal operator and support hours' }, (X) => ({
      project: 'Test bench loading and unloading', objective: 'Free operators from repetitive loading of the functional test bench so they can do other work.', phase: 'Planning: preparing a pilot', questions: ['the bench interface details'],
      about: `${X.company}, an invented maker of small industrial metal components`, size: '85 people, one plant', automation: 'Two cobot stations (deburring and packing) and one autonomous mobile robot for material moves', process: 'A functional test bench checks each part and reports pass or fail; an operator loads and unloads it by hand.', schedule: `2 shifts of 8 hours, ${X.days} days a year`, contextUnknown: 'How the bench interface works; the free space around the bench', goal: `Free about ${plN(X.released)} hours a year of handling time (an assumption: half of one operator per shift) for other work, without replacing jobs`,
      task: { name: 'Load and unload the functional test bench', today: 'An operator takes a part from the tray, places it in the bench fixture, starts the test, then unloads it to the pass or fail tray.', inputs: '1.8 kg metal part, 4 variants, on a tray', outputs: 'Tested part on the pass or fail tray; bench result record', accepted: 'Right part in the right fixture, a traceable bench result, no damaged part, a safe recovery after any stop', variability: '4 variants; changeover several times a shift', handoffs: 'Operator → bench (load and start); bench → operator (pass or fail signal); operator → tray', characteristics: 'Handling, precision, variability, continuity', unknown: 'Bench interface; clearance around the fixture' },
      requirements: [
        ['Mandatory', 'Works with the bench interlock and keeps each result traceable', 'Unknown: interface details awaited'],
        ['Mandatory', 'Handles 1.8 kg parts (case input)', 'Needs adaptation: gripping across 4 variants'],
        ['Mandatory', `${X.rate} (target to test)`, 'Unknown until tested'],
        ['Mandatory', 'Safe access and recovery assessment', 'Pending: not done yet'],
        ['Preferred', 'Quick changeover across the 4 variants', 'Unknown'],
      ],
      reqNote: 'None of these is a certification; the safety assessment has not been done.',
      diagnostic: { scope: 'One task: loading and unloading the test bench, 4 variants, two shifts', findings: ['The task is repetitive and well bounded: a fixed station is the first approach to test.', 'The bench interlock interface is the main unknown and blocks any choice of approach.', 'A mobile or humanoid approach is not needed for one fixed station today; it stays an option pending feasibility.'], validation: 'A 4-week pilot after the pilot-readiness review' },
      actions: [
        ['Map the loading and unloading workflow', 'Production lead', 1, 'Done'],
        ['Measure the manual baseline', 'Quality engineer', 1, 'Done'],
        ['Review the fixture and bench interface', 'Maintenance technician', 5, 'In progress'],
        ['Get the bench interface details from its maker', 'Operations manager', 4, 'Blocked: details not received'],
      ],
      milestone: ['Pilot-readiness review', 6],
      options: [['Improve the manual fixture', 'EUR 12,000', 'Candidate'], ['Fixed cobot with a new fixture', 'EUR 95,000 one-off, plus EUR 8,000 for a hypothetical support contract', 'Shortlisted'], ['Mobile or humanoid approach', 'Not estimated', 'Pending feasibility']],
      basis: 'Invented internal budget assumptions, in EUR, over one year; no supplier quotes. The EUR 8,000 support contract budget is one of these assumptions.', internal: 'Unknown: the time your own team would still spend on the station (refills, checks, recoveries), apart from any support contract', releasedWhat: 'handling time',
      pilot: { scope: 'One bench, variants A to D, day shift first, 4 weeks', measures: 'Accepted parts per hour; interventions per shift; wrong loads; damaged parts; bench results traced', acceptance: `${X.rate} across all 4 variants; every bench result traceable to its part; no damaged parts; safe recovery confirmed (the safety assessment is still pending)`, stop: 'Any unsafe recovery, a damaged part or an untraceable result', review: 'Weekly, with the Quality engineer', next: 'After the evidence: continue, redesign or stop. Never an automatic purchase.', week: 4, decision: 'Proceed to the pilot-readiness review once the bench interface details arrive', by: 'Operations manager' },
      history: [[1, 'Workflow mapped and manual baseline recorded'], [2, 'Diagnostic scope reviewed and approved'], [3, 'Professional diagnosis delivered: PDF and plan'], [4, 'Fixture and interface clarification started; one action blocked'], [null, '2 working edits by the team since delivery, shown apart from the delivered diagnosis']],
      exportRole: 'operations manager', agent: 'Week 4: read access to this case given to a “planning assistant” key, which listed the {open} open actions; access revoked the same day',
    })),
    logistics: plExStory({ label: 'Logistics & warehousing', company: 'Kestrel Freight Hub', story: 'replenishment moves', now: 5, unit: 'tote moves', target: 30, hoursPerDay: 16, days: 300, share: 0.5, scheduleLabel: 'Shifts' }, (X) => ({
      project: 'Reserve-to-pick replenishment', objective: 'Keep the pick faces stocked without pickers leaving their zones to fetch replenishment totes.', phase: 'Planning: preparing a pilot in one zone', questions: ['the WMS task interface', 'floor joints at the dock crossing'],
      about: `${X.company}, an invented third-party logistics warehouse for consumer goods`, size: '140 people, one 18,000 m² warehouse', automation: 'A warehouse management system (WMS), handheld scanners and a conveyor from packing to dispatch; no mobile robots', process: 'Replenishers pull totes from reserve racking, scan them and push carts across the main aisle to the buffer lanes behind the pick faces; pickers flag empty locations on their scanners.', schedule: `2 shifts of 8 hours, ${X.days} days a year`, contextUnknown: 'Whether the WMS can send replenishment tasks to a robot; the floor joints at the dock crossing', goal: `Free about ${plN(X.released)} hours a year of replenishment walking (an assumption: half of one replenisher per shift) for slotting and cycle counts, without replacing jobs`,
      task: { name: 'Move replenishment totes from reserve to the pick-face buffer lanes', today: 'A replenisher takes a scanned tote from the reserve rack, carts it across the main aisle and sets it in the right buffer lane.', inputs: 'Plastic totes up to 15 kg, 3 sizes, each with a barcode label; a WMS replenishment task', outputs: 'Tote in the right buffer lane; move confirmed in the WMS', accepted: 'Right tote in the right lane within 20 minutes of the request, confirmed in the WMS, no dropped tote, aisles clear', variability: '3 tote sizes; request peaks before each picking wave; forklifts crossing the main aisle', handoffs: 'WMS → replenisher (task); reserve rack → cart; cart → buffer lane; lane → picker', characteristics: 'Transport, scanning, mixed traffic with forklifts', unknown: 'WMS task interface; floor joints at the dock crossing' },
      requirements: [
        ['Mandatory', 'Receives and confirms moves through the WMS', 'Unknown: the WMS vendor\'s reply is awaited'],
        ['Mandatory', 'Carries totes up to 15 kg in 3 sizes (case input)', 'Needs adaptation: a tote handler for the largest size'],
        ['Mandatory', `${X.rate} (target to test)`, 'Unknown until tested'],
        ['Mandatory', 'Separation from forklift traffic, assessed for this site', 'Pending: traffic plan not reviewed yet'],
        ['Preferred', 'Works both shifts, charging between waves', 'Unknown'],
      ],
      reqNote: 'None of these is a certification; the site traffic plan has not been reviewed for robots.',
      diagnostic: { scope: 'One task: reserve-to-pick tote moves, both shifts', findings: ['Moves are frequent and follow few routes: an autonomous mobile robot with a tote handler is the first approach to test.', 'The WMS task interface is the main unknown: entering tasks by hand would remove most of the benefit.', 'Forklift crossings need a traffic plan before any trial on the main aisle; a humanoid approach adds nothing for tote moves today.'], validation: 'A 6-week pilot in zone B once the WMS interface is confirmed' },
      actions: [
        ['Map reserve locations and buffer lanes', 'Shift supervisor', 1, 'Done'],
        ['Log replenishment requests per wave for two weeks', 'Inventory controller', 2, 'Done'],
        ['Confirm the WMS task interface with its vendor', 'IT lead', 4, 'Blocked: vendor reply not received'],
        ['Draft the forklift and robot traffic plan', 'Health and safety lead', 6, 'In progress'],
        ['Mark the zone B buffer lanes', 'Shift supervisor', 6, 'To do'],
      ],
      milestone: ['Zone B pilot start review', 7],
      options: [['Fixed conveyor from reserve to buffer', 'EUR 160,000 one-off', 'Candidate'], ['Two mobile robots with tote handlers, rented', 'EUR 70,000 a year rental, plus EUR 15,000 one-off for WMS integration', 'Shortlisted'], ['Third replenisher at wave peaks', 'EUR 30,000 a year', 'Candidate']],
      basis: 'Invented internal budget assumptions, in EUR, over one year; no supplier quotes. Rental, integration and staffing figures are assumptions, not offers.', internal: 'Unknown: the time your team would still spend on exceptions, charging and stuck totes', releasedWhat: 'replenishment walking',
      pilot: { scope: 'Zone B only, both shifts, 6 weeks', measures: 'Accepted tote moves per hour; moves later than 20 minutes; WMS mismatches; manual interventions; near misses with forklifts', acceptance: `${X.rate} at wave peaks; every move confirmed in the WMS; no near miss with a forklift; traffic plan approved (still pending)`, stop: 'Any near miss with a forklift, a dropped tote in an aisle, or WMS stock that no longer matches the shelf', review: 'Twice a week, with the shift supervisors', next: 'After the evidence: extend to zone C, change the lanes or stop. Never an automatic rental.', week: 5, decision: 'Pilot in zone B only, after the traffic plan; zone C waits for the results', by: 'Operations director' },
      history: [[1, 'Reserve locations and buffer lanes mapped'], [2, 'Replenishment requests logged; diagnostic scope approved'], [3, 'Professional diagnosis delivered: PDF and plan'], [4, 'WMS interface question sent to its vendor; one action blocked'], [5, 'Zone B chosen for the pilot'], [null, '3 working edits by the team since delivery, shown apart from the delivered diagnosis']],
      exportRole: 'operations director', agent: 'Week 5: a “wave planner” key read the {open} open actions and the pilot definition to prepare the shift brief; access revoked the same day',
    })),
    retail: plExStory({ label: 'Retail', company: 'Juniper Lane Home', story: 'backroom-to-stockroom replenishment', now: 4, unit: 'cartons', target: 20, hoursPerDay: 4, days: 360, share: 0.5 }, (X) => ({
      project: 'Morning stock moves to the stockroom', objective: 'Get delivered stock to the first-floor stockroom before opening, so staff spend mornings with customers.', phase: 'Planning: preparing a pre-opening pilot', questions: ['booking the shared goods lift', 'the service corridor after 9:00'],
      about: `${X.company}, an invented home-goods retailer; this is its city-centre flagship store`, size: '55 staff, one store on two sales floors with a ground-floor backroom', automation: 'A point-of-sale and stock system with handheld scanners; a goods lift shared with the café upstairs; no robots', process: 'Deliveries arrive at the backroom at 6:00. Staff check cartons in, stack them on roll cages and take them up the goods lift to the first-floor stockroom, from where the shelves are filled.', schedule: `${X.hoursPerDay} hours each morning (6:00 to 10:00; the store opens at 9:00), ${X.days} days a year`, contextUnknown: 'Whether the shared goods lift can be booked for a robot; whether the route may cross customer areas once the store is open', goal: `Free about ${plN(X.released)} hours a year of morning stock moving (an assumption: half of one colleague's morning) for customer service, without replacing jobs`,
      task: { name: 'Move checked-in cartons from the backroom to the first-floor stockroom', today: 'A colleague loads checked-in cartons on a roll cage, waits for the goods lift, unloads at the stockroom and returns the empty cage.', inputs: 'Cartons up to 12 kg, mixed sizes, on roll cages; the day\'s delivery note', outputs: 'Cartons in the stockroom bay of their department; empty cage back in the backroom', accepted: 'Every carton in its department bay by 10:00, none damaged, no cage left in a customer area or a fire route', variability: 'Deliveries double before holidays; the café uses the lift until 8:00; some cartons are fragile', handoffs: 'Driver → backroom (check-in); backroom → lift; lift → stockroom; stockroom → shelf fillers', characteristics: 'Transport, a shared lift, public opening hours, early mornings', unknown: 'Lift booking; customer access to the route after 9:00' },
      requirements: [
        ['Mandatory', 'Uses the shared goods lift without blocking the café', 'Unknown: the landlord\'s agreement is awaited'],
        ['Mandatory', 'Stays out of customer areas while the store is open', 'Unknown: whether the service corridor is free after 9:00'],
        ['Mandatory', `${X.rate} (target to test)`, 'Unknown until tested'],
        ['Mandatory', 'Fire routes always clear; assessed for this store', 'Pending: the store\'s fire-risk review is not updated'],
        ['Preferred', 'Keeps fragile cartons flagged on the delivery note apart', 'Needs adaptation: a separate tray for fragile cartons'],
      ],
      reqNote: 'None of these is a certification; the store\'s fire-risk review has not been updated.',
      diagnostic: { scope: 'One task: morning backroom-to-stockroom moves, 6:00 to 10:00', findings: ['Before 9:00 the route is empty and repetitive: a cage-towing mobile robot is the first approach to test.', 'After opening the route meets customers; whether the service corridor alone is enough is the main unknown.', 'Filling shelves stays with staff; a humanoid approach is not needed for cage moves today.'], validation: 'A 4-week pilot before opening only, then a review of the hour after opening' },
      actions: [
        ['Walk and measure the backroom-to-stockroom route', 'Store operations manager', 1, 'Done'],
        ['Count cartons per delivery for three weeks', 'Backroom lead', 3, 'Done'],
        ['Ask the landlord about booking the goods lift', 'Store manager', 4, 'Blocked: landlord reply not received'],
        ['Update the fire-risk review for the route', 'Health and safety adviser', 6, 'To do'],
      ],
      milestone: ['Pre-opening pilot go or no-go', 7],
      options: [['A second morning colleague in peak weeks', 'EUR 9,000 a year', 'Candidate'], ['Cage-towing mobile robot, rented', 'EUR 24,000 a year rental, plus EUR 4,000 one-off for lift access', 'Shortlisted'], ['Move the stockroom to the ground floor', 'Not estimated', 'Pending a layout study']],
      basis: 'Invented internal budget assumptions, in EUR, over one year; no supplier quotes. Staffing and rental figures are assumptions, not offers.', internal: 'Unknown: the time staff would still spend loading cages, handling fragile cartons and clearing jams at the lift', releasedWhat: 'morning stock moving',
      pilot: { scope: 'Before opening only (6:00 to 9:00), weekdays, 4 weeks; fragile cartons stay manual', measures: 'Accepted cartons per hour; cartons in their bay by 10:00; lift waits; damaged cartons; times staff stepped in', acceptance: `${X.rate} before opening; every carton in its bay by 10:00; no damaged cartons; fire routes always clear (the fire-risk review is still to be updated)`, stop: 'Any cage left in a fire route, a customer in the robot\'s path, or the café blocked from the lift', review: 'Weekly, with the store manager', next: 'After the evidence: add the hour after opening, keep pre-opening only, or stop. Never an automatic rental.', week: 4, decision: 'Limit the pilot to pre-opening hours until the corridor question is answered', by: 'Store manager' },
      history: [[1, 'Route walked and measured'], [2, 'Diagnostic scope reviewed and approved'], [3, 'Professional diagnosis delivered: PDF and plan; carton counts completed'], [4, 'Pilot limited to pre-opening hours; the lift question waits for the landlord'], [null, '2 working edits by the team since delivery, shown apart from the delivered diagnosis']],
      exportRole: 'store manager', agent: 'Week 4: a “store planning” key read the {open} open actions to prepare the landlord meeting; access revoked the same day',
    })),
    hospitality: plExStory({ label: 'Hospitality', company: 'Linden Bay Hotel', story: 'linen deliveries to floor pantries', now: 5, unit: 'trolley runs', target: 4, hoursPerDay: 6, days: 365, share: 0.5 }, (X) => ({
      project: 'Linen runs to floor pantries', objective: 'Get clean linen to every floor pantry before room cleaning starts, so room attendants stop fetching it themselves.', phase: 'Planning: preparing a two-floor pilot', questions: ['can a robot call the service lifts and open the pantry doors?'],
      about: `${X.company}, an invented 180-room city hotel`, size: '120 staff; one building with 8 guest floors and a basement laundry', automation: 'A property management system for room status, a key-card door system and two service lifts; no robots', process: 'The basement laundry fills a linen trolley for each floor. A linen porter takes it up a service lift to the floor pantry, where room attendants collect what they need; soiled linen comes down in bags.', schedule: `Linen runs from 6:00 to 12:00 (${X.hoursPerDay} hours), ${X.days} days a year`, contextUnknown: 'Whether a robot can call the service lifts and open the pantry doors; how often guests use the service corridors', goal: `Free about ${plN(X.released)} hours a year of porter time (an assumption: half of one porter's morning) for guest requests and room set-ups, without replacing jobs`,
      task: { name: 'Take linen trolleys from the laundry to the floor pantries', today: 'A porter pushes a filled trolley to the service lift, rides it to the floor, parks the trolley in the pantry and brings the empty one back.', inputs: 'Linen trolley, about 60 kg loaded, one per floor run; the housekeeping run list', outputs: 'Full trolley in the right pantry; empty trolley back in the laundry; run ticked on the housekeeping list', accepted: 'Right trolley in the right pantry before attendants start the floor, pantry door closed, no guest corridor blocked', variability: 'Check-out days double the linen; group arrivals change the order of floors; lift waits at breakfast time', handoffs: 'Laundry → porter; service lift → floor; pantry → room attendants; soiled bags back down', characteristics: 'Transport, lifts and doors, guest areas, quiet operation', unknown: 'Service-lift calls and pantry door access; guest use of the service corridors' },
      requirements: [
        ['Mandatory', 'Calls the service lifts and opens pantry doors through the key-card system', 'Unknown: details from the door-system supplier are awaited'],
        ['Mandatory', 'Moves trolleys of about 60 kg (case input)', 'Needs adaptation: today\'s trolleys have no towing point'],
        ['Mandatory', `${X.rate} (target to test)`, 'Unknown until tested'],
        ['Mandatory', 'Quiet operation with room to pass in guest corridors, assessed for this hotel', 'Pending: not done yet'],
        ['Preferred', 'Shows housekeeping which runs are done', 'Unknown'],
      ],
      reqNote: 'None of these is a certification; the hotel\'s risk assessment for guest areas has not been done.',
      diagnostic: { scope: 'One task: morning linen runs to 8 floors, 6:00 to 12:00', findings: ['Runs follow a fixed order through the service lifts: a trolley-towing delivery robot is the first approach to test.', 'Service-lift calls and pantry door access are the main unknown: without them a porter would still ride every run.', 'Making beds and stocking rooms stay with room attendants; a humanoid approach is not needed for trolley runs today.'], validation: 'A 4-week pilot on two floors after the door and lift check' },
      actions: [
        ['Map the linen runs and pantry doors', 'Executive housekeeper', 1, 'Done'],
        ['Count trolley runs per morning for two weeks', 'Laundry supervisor', 2, 'Done'],
        ['Get the lift and door details from the door-system supplier', 'Chief engineer', 4, 'Blocked: supplier details not received'],
        ['Agree quiet times in guest corridors with the front office', 'Front office manager', 6, 'In progress'],
      ],
      milestone: ['Two-floor pilot readiness check', 7],
      options: [['Extra porter on check-out peaks', 'EUR 11,000 a year', 'Candidate'], ['Trolley-towing delivery robot, rented', 'EUR 18,000 a year rental, plus EUR 5,000 one-off for lift and door access', 'Shortlisted'], ['Redesign the linen chute and laundry route', 'Not estimated', 'Pending a building survey']],
      basis: 'Invented internal budget assumptions, in EUR, over one year; no supplier quotes. Staffing, rental and access figures are assumptions, not offers.', internal: 'Unknown: the time porters would still spend loading trolleys, handling soiled linen and helping at the lifts', releasedWhat: 'porter time',
      pilot: { scope: 'Floors 3 and 4, mornings, 4 weeks; soiled linen stays with porters', measures: 'Accepted trolley runs per hour; pantries ready before attendants start; lift waits; times a porter stepped in; guest comments', acceptance: `${X.rate} on both floors; every pantry ready before cleaning starts; no guest corridor blocked; risk assessment for guest areas completed (still pending)`, stop: 'Any guest corridor or fire exit blocked, a pantry door left open, or a guest raising a safety concern', review: 'Weekly, with the executive housekeeper', next: 'After the evidence: extend to all floors, change the order of runs or stop. Never an automatic rental.', week: 5, decision: 'Run the pilot on floors 3 and 4 once the door details arrive; group-arrival days stay manual', by: 'Hotel manager' },
      history: [[1, 'Linen runs and pantry doors mapped'], [2, 'Run counts recorded; diagnostic scope approved'], [3, 'Professional diagnosis delivered: PDF and plan'], [4, 'Lift and door question sent to the supplier; one action blocked'], [5, 'Floors 3 and 4 chosen for the pilot'], [null, '2 working edits by the team since delivery, shown apart from the delivered diagnosis']],
      exportRole: 'executive housekeeper', agent: 'Week 5: a “housekeeping planner” key read the {open} open actions for the weekly meeting; access revoked the same day',
    })),
    healthcare: plExStory({ label: 'Healthcare & care', company: 'Elmfield Community Hospital', story: 'ward supply deliveries (non-clinical)', now: 5, unit: 'cart deliveries', target: 4, hoursPerDay: 5, days: 365, share: 0.4 }, (X) => ({
      project: 'Ward supply-cart deliveries (non-clinical)', objective: 'Bring the daily supply carts from central stores to the ward storerooms so ward staff stop fetching supplies themselves.', phase: 'Planning: preparing a two-ward pilot', questions: ['lift rules with estates', 'cleaning with infection prevention'],
      about: `${X.company}, an invented 140-bed community hospital`, size: '420 staff; one site with 6 wards on 3 floors and a central stores department', automation: 'A stores ordering system and badge-controlled ward doors; no robots', process: 'Stores staff pack each ward\'s daily order into a supply cart. A porter takes the carts along the main corridor and up the bed lifts to each ward storeroom; ward staff often fetch urgent items themselves.', schedule: `Supply rounds from 8:00 to 13:00 (${X.hoursPerDay} hours), ${X.days} days a year`, contextUnknown: 'Whether a robot may use the bed lifts, which also carry patients; how busy the main corridor is at visiting time', goal: `Free about ${plN(X.released)} hours a year of porter and ward staff time (an assumption: 0.4 of one porter during the rounds) for other work, without replacing jobs`,
      task: { name: 'Deliver daily supply carts from central stores to ward storerooms', today: 'A porter collects a packed cart from stores, takes it to the ward storeroom and brings back the empty one.', inputs: 'Packed supply carts (gloves, dressings, linen packs, stationery), about 80 kg, one per ward; the stores order list. No medicines or samples.', outputs: 'Cart in the right ward storeroom; delivery signed off by the ward storekeeper; empty cart back in stores', accepted: 'Right cart in the right storeroom by 13:00, sealed packs intact, signed off, no corridor or lift held up for patients', variability: 'Order size varies by ward; urgent top-ups between rounds; visiting hours and patient transfers crowd the lifts', handoffs: 'Stores → porter; corridor and lift → ward; storeroom → ward storekeeper (sign-off)', characteristics: 'Non-clinical transport; lifts and doors; corridors shared with patients and visitors', unknown: 'Lift rules; badge-door access; corridor traffic at visiting time' },
      requirements: [
        ['Mandatory', 'Always gives way to patients; uses the bed lifts only as hospital rules allow', 'Unknown: estates rules for robots are awaited'],
        ['Mandatory', 'Supplies only: no medicines, samples or patient contact (scope limit)', 'Compatible: the rounds carry supplies only'],
        ['Mandatory', `${X.rate} (target to test)`, 'Unknown until tested'],
        ['Mandatory', 'Cleanable surfaces and a cleaning routine agreed with infection prevention', 'Pending: review not done yet'],
        ['Preferred', 'Delivery sign-off recorded in the stores system', 'Needs adaptation: the stores system has no robot input'],
      ],
      reqNote: 'None of these is a certification or a clinical claim; the estates safety and infection-prevention reviews have not been done.',
      diagnostic: { scope: 'One task: daily supply carts to 6 wards, 8:00 to 13:00; non-clinical only', findings: ['The rounds are regular and the carts are standard: a cart-towing logistics robot is the first approach to test.', 'Shared bed lifts are the main unknown: patient transfers must always come first.', 'Restocking shelves inside the storeroom stays with ward staff; a humanoid approach is not needed for cart moves today.'], validation: 'A 4-week pilot on two wards after the estates and infection-prevention reviews' },
      actions: [
        ['Map the supply rounds, lifts and ward doors', 'Stores manager', 1, 'Done'],
        ['Record cart deliveries and urgent top-ups for two weeks', 'Portering supervisor', 2, 'Done'],
        ['Agree lift rules for robots with estates', 'Estates manager', 4, 'Blocked: waiting for the estates committee'],
        ['Review cleaning of the carts and the robot with infection prevention', 'Infection prevention lead', 6, 'In progress'],
      ],
      milestone: ['Two-ward pilot approval', 7],
      options: [['Fixed timetable for urgent top-ups', 'EUR 2,000 of staff time to redesign the rounds', 'Candidate'], ['Cart-towing logistics robot, rented', 'EUR 26,000 a year rental, plus EUR 6,000 one-off for lift and door access', 'Shortlisted'], ['An extra porter at peak hours', 'EUR 28,000 a year', 'Candidate']],
      basis: 'Invented internal budget assumptions, in EUR, over one year; no supplier quotes. Rental, access and staffing figures are assumptions, not offers.', internal: 'Unknown: the time porters and ward staff would still spend on top-ups, sign-offs and lift conflicts', releasedWhat: 'porter and ward staff time',
      pilot: { scope: 'Two ground-floor wards, weekdays, 4 weeks; supplies only, no medicines or samples', measures: 'Accepted cart deliveries per hour; carts signed off by 13:00; times the robot gave way; staff interventions; incident reports', acceptance: `${X.rate}; every cart signed off by 13:00; patients always given way in corridors; estates and infection-prevention reviews completed (still pending)`, stop: 'Any delay to a patient or a patient transfer, a blocked corridor or fire door, or an infection-prevention concern', review: 'Weekly, with the stores manager and a ward manager', next: 'After the evidence: extend to the upper wards, change the rounds or stop. Never an automatic rental.', week: 5, decision: 'Start on the two ground-floor wards, which need no lift, while the lift rules are agreed', by: 'Facilities director' },
      history: [[1, 'Supply rounds, lifts and ward doors mapped'], [2, 'Deliveries and top-ups recorded; diagnostic scope approved'], [3, 'Professional diagnosis delivered: PDF and plan'], [4, 'Lift rules referred to the estates committee; one action blocked'], [5, 'The two ground-floor wards chosen for the pilot'], [null, '1 working edit by the team since delivery, shown apart from the delivered diagnosis']],
      exportRole: 'facilities director', agent: 'Week 5: a “stores planning” key read the {open} open actions for the estates committee papers; access revoked the same day',
    })),
    agriculture: plExStory({ label: 'Agriculture & food', company: 'Fernhill Nurseries', story: 'nursery tray transport', now: 4, unit: 'trays', target: 60, hoursPerDay: 7, days: 150, share: 0.5, scheduleLabel: 'Season' }, (X) => ({
      project: 'Tray transport from sowing to glasshouse', objective: 'Move sown trays to the glasshouses without growers pushing trolleys, so they can spend the season on plant care.', phase: 'Planning: preparing a trial on one path', questions: ['path grip after rain', 'lifting trays without touching seedlings'],
      about: `${X.company}, an invented grower of bedding plants for garden centres`, size: '35 permanent staff plus seasonal workers; 4 glasshouses on one site', automation: 'A sowing line (tray filler, seeder and watering tunnel) and a climate computer for the glasshouses; electric carts only', process: 'Trays leave the watering tunnel onto plant trolleys. Growers push the trolleys along concrete and gravel paths to a glasshouse and spread the trays on the growing tables by hand.', schedule: `${X.days} sowing days a year, about ${X.hoursPerDay} hours a day`, contextUnknown: 'How a robot copes with the gravel path, the slope to glasshouse 4 and the humidity inside; whether trays can be lifted without touching seedlings', goal: `Free about ${plN(X.released)} hours a year of trolley pushing (an assumption: half of one grower on sowing days) for plant care, without replacing jobs`,
      task: { name: 'Move sown trays from the sowing line to the glasshouse growing tables', today: 'A grower loads sown trays onto a trolley of 40, pushes it to the glasshouse and places the trays row by row on the growing tables.', inputs: 'Plastic trays in 2 sizes, 2 to 4 kg when watered; trolleys of 40 trays', outputs: 'Trays spaced on the right growing table; table and sowing batch noted on the crop plan', accepted: 'Right batch on the right table, trays level and spaced, no tipped tray or broken seedlings', variability: '2 tray sizes; wet or dusty paths; heat and about 80% humidity inside; daily volume follows the sowing plan', handoffs: 'Sowing line → trolley; trolley → glasshouse; growing table → growers (watering and spacing checks)', characteristics: 'Transport on outdoor paths, delicate handling, seasonal peaks', unknown: 'Path grip in wet weather; lifting trays without touching the seedlings' },
      requirements: [
        ['Mandatory', 'Travels the gravel path and the slope to glasshouse 4 in wet weather', 'Unknown: not tried yet'],
        ['Mandatory', 'Places trays level without touching the seedlings', 'Needs adaptation: a tray gripper for 2 sizes'],
        ['Mandatory', `${X.rate} (target to test)`, 'Unknown until tested'],
        ['Mandatory', 'Works in heat and about 80% humidity inside the glasshouses', 'Unknown: conditions to be logged over the season'],
        ['Mandatory', 'Safe working near growers and seasonal workers on shared paths', 'Pending: not assessed yet'],
      ],
      reqNote: 'None of these is a certification; the risk assessment for shared paths has not been done.',
      diagnostic: { scope: 'One task: sown trays to glasshouses 1 to 4, sowing season', findings: ['Moving the trolleys is the first candidate: a mobile robot that tows the existing trolleys along the paths.', 'Placing trays on the tables is delicate, with 2 tray sizes; it stays manual in the first approach.', 'Path grip and glasshouse conditions are the main unknowns; a humanoid approach is not justified this season.'], validation: 'A 3-week trial of trolley towing to glasshouse 1, then a wet-weather test on the slope' },
      actions: [
        ['Map paths, gates and slopes to each glasshouse', 'Nursery manager', 1, 'Done'],
        ['Count trays per sowing day from last season', 'Head grower', 1, 'Done'],
        ['Measure path grip after rain', 'Site technician', 5, 'In progress'],
        ['Arrange a demonstration day on the slope', 'Nursery manager', 4, 'Blocked: no wet-weather date yet'],
        ['Log heat and humidity in glasshouse 4', 'Head grower', 6, 'To do'],
      ],
      milestone: ['Trolley-towing trial start', 6],
      options: [['Powered trolley steered by growers', 'EUR 7,500 one-off', 'Candidate'], ['Mobile robot that tows the trolleys', 'EUR 45,000 one-off, plus EUR 4,000 a year for a hypothetical service plan', 'Shortlisted'], ['Robot that also places the trays', 'Not estimated', 'Pending feasibility']],
      basis: 'Invented internal budget assumptions, in EUR, over one year; no supplier quotes. The service plan is one of these assumptions.', internal: 'Unknown: the time growers would still spend loading trolleys, placing trays and recovering the robot on the paths', releasedWhat: 'trolley pushing',
      pilot: { scope: 'Glasshouse 1, concrete path only, 3 weeks of sowing; trays still placed by hand', measures: 'Accepted trays per hour (moved in trolleys of 40); tipped or damaged trays; times a grower had to steer or recover; path conditions on each run', acceptance: `${X.rate} reach glasshouse 1; no tipped trays; growers never need to steer or push; path risk assessment completed (still pending)`, stop: 'Any tipped trolley, a near miss with a person on the path, or damaged seedlings on arrival', review: 'Weekly, with the head grower', next: 'After the evidence: try the slope and glasshouse 4, add tray placing later, or stop. Never an automatic purchase.', week: 3, decision: 'Start on the concrete path to glasshouse 1; the slope waits for a wet-weather test', by: 'Nursery manager' },
      history: [[1, 'Paths mapped and last season\'s tray counts recorded'], [2, 'Diagnostic scope reviewed and approved'], [3, 'Professional diagnosis delivered: PDF and plan; trial limited to glasshouse 1'], [4, 'Slope demonstration blocked: no wet-weather date'], [null, '2 working edits by the team since delivery, shown apart from the delivered diagnosis']],
      exportRole: 'nursery manager', agent: 'Week 4: a “season planner” key read the {open} open actions to check them against the sowing plan; access revoked the same day',
    })),
    construction: plExStory({ label: 'Construction & facilities', company: 'Corbel Property Services', story: 'plant-room inspection rounds', now: 5, unit: 'checkpoints', target: 30, hoursPerDay: 3, days: 260, share: 0.75, scheduleLabel: 'Rounds' }, (X) => ({
      project: 'Plant-room inspection rounds', objective: 'Capture gauge readings and photos on the daily rounds so technicians spend their time on repairs, not walking.', phase: 'Planning: preparing a basement pilot', questions: ['can the maintenance system import readings?'],
      about: `${X.company}, an invented facilities manager of one 9-storey office and laboratory building`, size: '60 people on site; 9 floors, 2 basement plant rooms and a roof plant area', automation: 'A building management system (BMS) for heating and ventilation and a computerised maintenance system for work orders; the roof plant is reached by stairs only', process: 'Twice a day a technician walks a fixed route of 45 checkpoints: reads analogue gauges, checks for leaks and noises, photographs anything unusual and logs it in the maintenance system.', schedule: `2 rounds a day, ${X.hoursPerDay} hours in total, ${X.days} working days a year`, contextUnknown: 'Whether a robot can reach the roof plant; whether the maintenance system accepts readings from another source; lighting and Wi-Fi in the basements', goal: `Free about ${plN(X.released)} hours a year of technician walking time (an assumption: three quarters of the round time) for repairs, without replacing jobs`,
      task: { name: 'Capture readings and photos on the daily plant-room round', today: 'A technician walks the route, reads each gauge, listens for unusual noise, photographs leaks or damage and types readings into the maintenance system.', inputs: 'A route of 45 checkpoints: 30 analogue gauges, 10 visual checks and 5 thermal checks', outputs: 'A reading or photo for each checkpoint, logged with its time; a work order for anything out of range', accepted: 'Every checkpoint captured with a readable value or photo, logged against the right checkpoint, out-of-range readings flagged during the round', variability: 'Lighting differs by room; glare on gauge glass; doors and temporary works change the route; weather on the roof', handoffs: 'Route plan → round; round → maintenance system; flagged item → technician (check on site)', characteristics: 'Navigation, stairs and doors, reading gauges, data capture', unknown: 'Roof access; maintenance system input; basement Wi-Fi' },
      requirements: [
        ['Mandatory', 'Reads analogue gauges reliably under glare and low light', 'Unknown until tested'],
        ['Mandatory', 'Logs each reading in the maintenance system against the right checkpoint', 'Unknown: the system vendor\'s reply is awaited'],
        ['Mandatory', `${X.rate} (target to test)`, 'Unknown until tested'],
        ['Mandatory', 'Safe access to plant rooms with rotating equipment, assessed for this building', 'Pending: not done yet'],
        ['Preferred', 'Also covers the roof plant (stairs only today)', 'Conflicts: the shortlisted approach does not climb stairs; the roof stays manual'],
      ],
      reqNote: 'None of these is a certification; the plant-room access assessment has not been done.',
      diagnostic: { scope: 'One task: twice-daily rounds in the basement and floor plant rooms; the roof excluded for now', findings: ['The route is fixed and the checks repeat: a wheeled inspection robot with cameras is the first approach to test.', 'Reading analogue gauges under glare and logging into the maintenance system are the main unknowns.', 'Diagnosing faults stays with technicians; a humanoid approach is not needed to capture readings today.'], validation: 'A 4-week pilot on the basement route after the maintenance-system check' },
      actions: [
        ['Map the route, doors and 45 checkpoints', 'Site maintenance lead', 1, 'Done'],
        ['Photograph every gauge in its normal lighting', 'Building technician', 2, 'Done'],
        ['Ask the maintenance-system vendor about importing readings', 'Facilities manager', 4, 'Blocked: vendor reply not received'],
        ['Write plant-room access rules for a robot', 'Health and safety adviser', 6, 'In progress'],
        ['Tag the basement checkpoints', 'Building technician', 6, 'To do'],
      ],
      milestone: ['Basement pilot readiness review', 7],
      options: [['Digital gauges at the 30 reading points', 'EUR 21,000 one-off', 'Candidate'], ['Wheeled inspection robot for the basement route, rented', 'EUR 38,000 a year rental, plus EUR 5,000 one-off for maintenance-system integration', 'Shortlisted'], ['Legged robot that also covers the stairs', 'Not estimated', 'Pending feasibility']],
      basis: 'Invented internal budget assumptions, in EUR, over one year; no supplier quotes. Rental and integration figures are assumptions, not offers.', internal: 'Unknown: the time technicians would still spend on roof checks, checking flagged readings and handling robot faults', releasedWhat: 'technician walking time',
      pilot: { scope: 'Basement plant rooms, 30 checkpoints, both daily rounds, 4 weeks; a technician repeats one round a day for comparison', measures: 'Accepted checkpoints per hour; unreadable gauges; readings that differ from the technician\'s; missed out-of-range readings; times the robot needed help', acceptance: `${X.rate}; readings match the technician's comparison round; no missed out-of-range reading; plant-room access assessment completed (still pending)`, stop: 'Any missed out-of-range reading, entry into a restricted area, or an obstruction left on an escape route', review: 'Weekly, with the site maintenance lead', next: 'After the evidence: add the floor plant rooms, fit digital gauges instead, or stop. Never an automatic rental.', week: 5, decision: 'Keep the roof out of scope; pilot the basement route once the vendor confirms the import', by: 'Facilities manager' },
      history: [[1, 'Route and checkpoints mapped'], [2, 'Gauge photos taken; diagnostic scope approved'], [3, 'Professional diagnosis delivered: PDF and plan'], [4, 'Import question sent to the maintenance-system vendor; one action blocked'], [5, 'Roof kept out of scope'], [null, '2 working edits by the team since delivery, shown apart from the delivered diagnosis']],
      exportRole: 'facilities manager', agent: 'Week 5: a “maintenance planner” key read the {open} open actions and the pilot measures to draft the monthly report; access revoked the same day',
    })),
  };
  const PL_EX_KEYS = Object.keys(PL_EX), PL_EX_DEFAULT = 'general';
  // The section whose example a record editor shows beside its form.
  const PL_EX_FOR = { task: 'tasks', requirement: 'requirements', action: 'plan', milestone: 'plan', option: 'options', assumption: 'options', scenario: 'options', pilot: 'pilot', decision: 'pilot', question: 'diagnostic' };
  // Which example a case shows. The default is Automatic: the example follows the company sector declared in the case
  // context (the optional "Company sector" answer of the diagnostic intake), through an explicit one-to-one map of its
  // eight families; Other, Unknown, a blank, a missing or an unrecognised answer show General / services. Nothing is
  // guessed from the activity, the company name, the tasks or any other text.
  // A manual choice is an interface preference per case in this browser only (never the case, its history, a request
  // or an export). It wins over the company sector until Automatic is chosen again. A choice made on this page wins for
  // that case while the page lives, even if storage refuses to keep it (blocked or full); on a fresh page a missing,
  // corrupt or unknown stored value means Automatic. A stored valid sector key, including "general", stays manual.
  const PL_EX_AUTO = 'auto';
  const PL_EX_FROM_SECTOR = { general_services: 'general', manufacturing: 'manufacturing', logistics_warehousing: 'logistics', retail: 'retail', hospitality: 'hospitality', healthcare_care: 'healthcare', agriculture_food: 'agriculture', construction_facilities: 'construction' };
  const plExStore = (caseId) => `wh_planner_example_sector:${caseId}`;
  const plExMemory = new Map();
  const plExValid = (v) => (typeof v === 'string' && PL_EX_KEYS.includes(v) ? v : null);
  const plExPrefValid = (v) => (v === PL_EX_AUTO ? v : plExValid(v));
  function plExPref(caseId) {
    const chosen = plExPrefValid(plExMemory.get(caseId));
    if (chosen) return chosen;
    try { return plExValid(localStorage.getItem(plExStore(caseId))) || PL_EX_AUTO; } catch { return PL_EX_AUTO; }
  }
  function plExRemember(caseId, pref) {
    plExMemory.set(caseId, pref);
    try { localStorage.setItem(plExStore(caseId), pref); } catch { /* the choice still applies on this page */ }
  }
  // The company sector of each case as the server last confirmed it: from an applied read of the case or from the answer
  // of a successful context write (with the revision either one names, so an older answer never replaces a newer one).
  // A failed, refused or conflicting write never reaches it, and a form value that is not saved yet is never used.
  const plExDeclared = new Map();
  function plExDeclare(caseId, context, revision) {
    const had = plExDeclared.get(caseId);
    if (had && Number.isInteger(had.revision) && Number.isInteger(revision) && revision < had.revision) return false;
    const sector = context && typeof context.sector === 'string' ? context.sector : null;
    plExDeclared.set(caseId, { sector, revision });
    return !had || had.sector !== sector;
  }
  const plExSectorOf = (caseId) => plExDeclared.get(caseId)?.sector ?? null;
  const plExFromSector = (s) => (typeof s === 'string' && Object.prototype.hasOwnProperty.call(PL_EX_FROM_SECTOR, s) ? PL_EX_FROM_SECTOR[s] : PL_EX_DEFAULT);
  // The example shown for a case: the manual choice, or the one its declared company sector maps to.
  function plExSector(caseId) {
    const pref = plExPref(caseId);
    return pref === PL_EX_AUTO ? plExFromSector(plExSectorOf(caseId)) : pref;
  }
  const plExSectorLabel = (s) => (PL.model?.context_fields || []).find((f) => f.id === 'sector')?.options?.find(([k]) => k === s)?.[1] || null;
  // Where the example comes from, in words, under the select.
  function plExNote(caseId) {
    if (plExPref(caseId) !== PL_EX_AUTO) return 'Chosen by you for this project in this browser. Choose Automatic to follow the company sector. It does not change your plan.';
    const s = plExSectorOf(caseId), label = plExSectorLabel(s);
    return Object.prototype.hasOwnProperty.call(PL_EX_FROM_SECTOR, s || '') && label
      ? `Automatic: matches the company sector you declared (${label}). It does not change your plan.`
      : 'Automatic: no matching company sector declared, so the General example is shown. It does not change your plan.';
  }
  // The example itself (heading, section content and note), drawn from the sector's data with the same labels everywhere.
  function plExContent(tab, X, id) {
    const kv = (rows) => `<dl class="pl-ex-kv">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
    const table = (head, rows) => `<div class="pl-ex-scroll"><table class="pl-ex-t"><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const p = (t) => `<p>${esc(t)}</p>`;
    // Counts and dates come from the story's own records and its illustrative current week, never typed separately.
    const open = X.actions.filter((a) => a[3] !== 'Done').length, done = X.actions.length - open, blocked = X.actions.filter((a) => /^Blocked/.test(a[3])).length;
    const overdue = X.actions.filter((a) => a[3] !== 'Done' && a[2] < X.now).length;
    const dated = X.history.filter(([w]) => w !== null), last = dated[dated.length - 1];
    const latest = `${plW(last[0])}: ${last[1][0].toLowerCase()}${last[1].slice(1)}`;
    const unknowns = X.requirements.filter((r) => /^(Unknown|Pending)/.test(r[2])).length;
    const T = X.task, D = X.diagnostic, P = X.pilot;
    const body = {
      overview: () => kv([['Project', X.project], ['Objective', X.objective], ['Phase', X.phase], ['Actions', `${X.actions.length} in total: ${done} done, ${open} open, of which ${blocked} blocked, ${overdue} overdue`], ['Next milestone', `${X.milestone[0]}, ${plW(X.milestone[1])}`], ['Requirements with unknowns', `${unknowns} of ${X.requirements.length}`], ['Open questions', `${X.questions.length}: ${X.questions.join('; ')}`], ['Latest change', latest]]),
      context: () => kv([['Company', X.about], ['Size and site', X.size], ['Existing automation', X.automation], ['The process', X.process], [X.scheduleLabel, X.schedule], ['Unknown', X.contextUnknown], ['Goal', X.goal]]),
      tasks: () => kv([['Task name', T.name], ['Today', T.today], ['Inputs', T.inputs], ['Outputs', T.outputs], ['Accepted result', T.accepted], ['Volume', X.volume], ['Variability', T.variability], ['Handoffs', T.handoffs], ['Characteristics', T.characteristics], ['Unknown', T.unknown]]),
      requirements: () => table(['Level', 'Requirement', 'Fit and unknowns'], X.requirements) + p(X.reqNote),
      diagnostic: () => kv([['Reviewed scope', D.scope], ...D.findings.map((f, i) => [`Finding ${i + 1}`, f]), ['Proposed validation', D.validation], ['Delivered as', 'A private PDF and this plan, populated from the same analysis; the scope was fixed at payment']]),
      plan: () => table(['Action', 'Responsible', 'Due', 'Status'], X.actions.map(([t, r, due, st]) => [t, r, plW(due), st])) + kv([['Milestone', `${X.milestone[0]}, ${plW(X.milestone[1])}`]]) + p('Weeks count from the start of the project: an illustrative schedule.'),
      options: () => table(['Option', 'First-year budget assumption', 'Status'], X.options) + kv([['Basis', X.basis], ['Accepted throughput', 'Unknown until tested'], [X.internalLabel, X.internal], ['Scenario result', 'Not estimable: accepted throughput and internal support hours are unknown'], ['Hours released', `Up to ${plN(X.released)} a year of ${X.releasedWhat}: capacity for other work, not a cash saving`]]),
      pilot: () => kv([['Scope', P.scope], ['Measures', P.measures], ['Provisional target', X.rate], ['Acceptance criteria (provisional)', P.acceptance], ['Stop criteria', P.stop], ['Review', P.review], ['Next decisions', P.next], ['Actual results', 'Not measured yet']]) + `<p class="pl-ex-sub">Decision, week ${esc(P.week)}</p>` + kv([['Decision', P.decision], ['Decided by', P.by]]),
      history: () => table(['When', 'Change'], X.history.map(([w, t]) => [w === null ? 'Now' : plW(w), t])),
      export: () => kv([[`For the ${X.exportRole}`, `Print view of the plan; actions and milestones CSV (${X.actions.length} actions, 1 milestone); requirements CSV (${X.requirements.length} requirements)`], ['For an agent', X.agent.replace('{open}', String(open))], ['Not included', 'No key, payment or provider contact; the agent could not change anything']]),
    }[tab];
    if (!body) return '';
    return `<h4 class="pl-ex-h" id="${id}-h">${esc(X.company)}: ${esc(X.story)}</h4><p class="pl-ex-week">Illustrative current week: ${esc(plW(X.now))}</p>${body()}<p class="pl-ex-note">${esc(X.company)} and every value here are invented. This is not your plan, a recommendation or a verified deployment.</p>`;
  }
  // The example column: its label, the sector choice (main view and record editor have their own ids and labels), where
  // the example comes from, and the example. A change redraws only .pl-ex-c, the select's value and the note, here and
  // in the other open example of the same case.
  function plExampleHtml(tab, { id = 'pl-ex', jump = true, caseId = PL.id } = {}) {
    const key = plExSector(caseId), pref = plExPref(caseId), content = plExContent(tab, PL_EX[key], id);
    if (!content) return '';
    const where = id === 'pl-ex' ? '' : '<span class="pl-vh"> (record editor)</span>';
    const options = [[PL_EX_AUTO, 'Automatic (company sector)'], ...PL_EX_KEYS.map((k) => [k, PL_EX[k].label])];
    const pick = `<div class="pl-ex-pick"><label for="${id}-sector">Example sector${where}</label><select id="${id}-sector" class="pl-ex-sel" aria-describedby="${id}-sector-note" autocomplete="off">${options.map(([k, t]) => `<option value="${k}"${k === pref ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select><p class="pl-ex-scope" id="${id}-sector-note">${esc(plExNote(caseId))}</p><p class="pl-vh" id="${id}-live" aria-live="polite"></p></div>`;
    return `<aside class="pl-ex" id="${id}" aria-labelledby="${id}-h" tabindex="0" data-ex-tab="${esc(tab)}" data-ex-case="${esc(caseId)}" data-ex-key="${key}"><p class="pl-ex-tag">Fictional example · for illustration</p>${pick}<div class="pl-ex-c">${content}</div>${jump ? '<button type="button" class="pl-ex-jump" data-ex-jump="body">Jump to the form</button>' : ''}</aside>`;
  }
  // Brings every open example of a case (main view and record editor) in step with its current choice and declared
  // sector, in place: the content only when the example changes, the selects and the note always. Real forms, focus,
  // the dialog and the address are never touched. `from` is the select the person just used (left as it is); `say` is
  // the polite announcement, made once, in the example the person is looking at.
  function plExSync(caseId, { from = null, say = null } = {}) {
    const key = plExSector(caseId), pref = plExPref(caseId), note = plExNote(caseId);
    const open = [];
    for (const exId of ['pl-ex', 'pl-dlg-ex']) {
      const ex = document.getElementById(exId);
      if (!ex || ex.dataset.exCase !== caseId || (exId === 'pl-dlg-ex' && !plDlg?.open)) continue;
      if (ex.dataset.exKey !== key) { ex.querySelector('.pl-ex-c').innerHTML = plExContent(ex.dataset.exTab, PL_EX[key], exId); ex.dataset.exKey = key; }
      const sel = ex.querySelector('.pl-ex-sel');
      if (sel && sel !== from && sel.value !== pref) sel.value = pref;
      const n = ex.querySelector(`#${exId}-sector-note`);
      if (n && n.textContent !== note) n.textContent = note;
      open.push(ex);
    }
    if (!say || !open.length) return;
    const where = from?.closest('.pl-ex') || open.find((e) => e.id === 'pl-dlg-ex') || open[0];
    const live = where.querySelector(`#${where.id}-live`);
    if (live) live.textContent = say(key);
  }
  function plExWire(aside, caseId) {
    const sel = aside?.querySelector('.pl-ex-sel');
    if (!sel) return;
    sel.addEventListener('change', () => {
      const pref = plExPrefValid(sel.value) || PL_EX_AUTO;
      plExRemember(caseId, pref);
      plExSync(caseId, { from: sel, say: (key) => (pref === PL_EX_AUTO ? `Example changed to Automatic: ${PL_EX[key].label}: ${PL_EX[key].company}.` : `Example changed to ${PL_EX[key].label}: ${PL_EX[key].company}.`) });
    });
  }
  // A confirmed company sector (a read or a successful context write of this case): in Automatic mode the open examples
  // of that case follow it in place. Nothing is saved or sent by this.
  function plExConfirmed(caseId, context, revision) {
    const before = plExSector(caseId);
    if (!plExDeclare(caseId, context, revision)) return;
    const key = plExSector(caseId), auto = plExPref(caseId) === PL_EX_AUTO;
    plExSync(caseId, { say: auto && key !== before ? (k) => `Example changed to ${PL_EX[k].label}: ${PL_EX[k].company}, following the company sector you saved.` : null });
  }
  const PL_PHASE = { exploring: 'Exploring', diagnostic_requested: 'Diagnostic requested', diagnostic_in_progress: 'Diagnostic in preparation', planning: 'Planning', pilot: 'Pilot', scaling: 'Scaling', paused: 'Paused' };
  const PL_COLUMNS = [['todo', 'To do'], ['in_progress', 'In progress'], ['blocked', 'Blocked'], ['done', 'Done']];
  const PL_ORIGIN = { professional: 'From the diagnosis', operator: 'From our analyst', owner: 'Added by your team' };
  const PL_PROBLEM = { ...PROBLEM, up_to_eight_https_links: 'Enter up to eight HTTPS links, one per line', not_a_number: 'Enter a number', not_a_date: 'Enter a date (YYYY-MM-DD)', not_a_reference: 'Choose one of the listed records', unknown_field: 'Not a field of this record', invalid_progress: 'Each entry needs a date and a measure', too_many: 'Too many entries', invalid_economics: 'Check the scenario inputs', self_reference: 'A record cannot depend on itself', too_large: 'Too long overall', choose_up_to_three_in_scope: 'Mark at most three tasks as in scope', requirements_and_answers_too_long: 'Requirements and answers are too long for one submission' };
  const plUrl = (tab, extra = '') => `#planner/${PL.id}${tab && tab !== 'overview' ? '/' + tab : ''}${extra}`;
  const plItems = (kind) => (PL.view?.items || []).filter((i) => i.kind === kind).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const plTitle = (i) => i.data.title || i.data.question || PL.model.kinds[i.kind].label;
  const plStatus = (kind, s) => (PL.model.kinds[kind].statuses.find(([k]) => k === s) || [s, human(s || '')])[1];
  const plOverdue = (i) => Boolean(i.due_on) && i.due_on < PL.view.today && (i.kind === 'action' ? i.status !== 'done' : i.status === 'planned');
  const plFmtDate = (d) => (d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
  function plSetSave(text, bad = false) { PL.saveText = [text, bad]; document.querySelectorAll('.pl-save').forEach((el) => { el.textContent = text; el.classList.toggle('bad', bad); }); }
  async function plModel() {
    if (!PL.model) { const r = await api('/v1/planner/model'); if (r.status === 200) PL.model = r.data; }
    return PL.model;
  }
  // Reads become the active case and view only if the navigation that asked for them is still current (`guard`); an
  // abandoned read changes nothing on screen or in the active state.
  const plGuard = (caseId) => { const tok = viewToken; return () => viewToken === tok && parseHash()?.view === 'planner' && parseHash()?.id === caseId; };
  async function plLoad(id, guard) {
    const cs = plCase(id);
    let r;
    // A read that started before one of this client's writes and returned after it (older than the revision this
    // client already holds) is never applied: the case is read again, so the newer records and revision survive.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await cs.queue; // this case's own writes land before it is read back
      r = await api(`/v1/planner/cases/${encodeURIComponent(id)}`);
      if (r.status !== 200 || cs.revision == null || r.data.case.revision >= cs.revision) break;
      r.stale = true;
    }
    r.applied = r.status === 200 && !(cs.revision != null && r.data.case.revision < cs.revision) && (!guard || guard());
    if (r.applied) {
      // A stale "unsaved" or "saving" note never outlives the writes it was about.
      if (PL.id !== id || (!cs.failed.size && ![...PL.timers.keys()].some((k) => k.startsWith(id + ':')))) PL.saveText = cs.failed.size ? PL.saveText : null;
      PL.view = r.data; PL.id = id;
      cs.revision = r.data.case.revision; cs.conflict = false;
      plExDeclare(id, r.data.case.context, r.data.case.revision);
    }
    return r;
  }
  // Every write goes through its case's queue, so the revision each one carries is the one the previous write of the
  // same case returned. The body is a snapshot taken when the change was made, never read from the page later.
  // Each operation has a key (the record or case it writes; every creation its own): a failure is kept under its key until
  // that same operation succeeds, so a later unrelated success never discards it.
  function plSend(caseId, path, body, { after = null, key = null } = {}) {
    const cs = plCase(caseId);
    const op = key ?? (path === '/items' ? `create:${(cs.seq += 1)}` : path);
    cs.failed.delete(op); // this newer change of the same operation replaces a failed one
    cs.pending += 1;
    const job = cs.queue.then(async () => {
      if (cs.conflict) return { status: 409, data: { error: 'revision_conflict' } };
      if (plActive(caseId)) plSetSave('Saving…');
      const r = await api(`/v1/planner/cases/${caseId}${path}`, { method: 'POST', body: { ...body, revision: path === '/procurement' && Number.isInteger(body.revision) ? body.revision : cs.revision } });
      const active = plActive(caseId);
      if (r.status === 200 || r.status === 201) {
        if (Number.isInteger(r.data.revision)) cs.revision = r.data.revision;
        cs.failed.delete(op);
        // The company sector as stored (the server's answer; an older server only confirms the snapshot it accepted).
        if (path === '' && body.context && typeof body.context === 'object') plExConfirmed(caseId, r.data.context && typeof r.data.context === 'object' ? r.data.context : body.context, r.data.revision);
        if (active) plShowFailed(caseId);
        if (active) {
          PL.view.case.revision = cs.revision;
          if (r.data.item) { const at = PL.view.items.findIndex((i) => i.id === r.data.item.id); if (at >= 0) PL.view.items[at] = r.data.item; else PL.view.items.push(r.data.item); }
          plSetSave('All changes saved at ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        }
      } else if (r.status === 409 && r.data.error === 'revision_conflict') {
        cs.conflict = true;
        if (active) plConflict(caseId); else notice('A change to another case was not saved because that case changed elsewhere. Open it to review and load the latest version.', true);
      } else if (r.status === 422) { if (active) plSetSave('Not saved: check the fields marked below.', true); }
      else {
        cs.failed.set(op, { path, body, label: plOpLabel(path, body), error: r.data.error || 'no connection' });
        const text = r.status === 403 && r.data.error === 'planner_entitlement_required' ? 'Not saved: this part opens with a delivered diagnostic.' : r.status === 409 && r.data.error === 'case_archived' ? 'Not saved: this case is archived. Restore it from the overview to edit.' : `Not saved (${r.data.error || 'no connection'}).`;
        if (active) plFailed(text, caseId); else notice(text + ' Open that case again to retry.', true);
      }
      if (after) after(r, active);
      return r;
    }).finally(() => { cs.pending -= 1; });
    cs.queue = job.catch(() => {});
    return job;
  }
  // Failed writes stay visible in their case (on every tab, after a case change and in the record editor) with a Retry
  // that resends exactly the same operations, until they are saved or the case is reloaded to discard them.
  function plOpLabel(path, body) {
    const m = /^\/items\/(itm_[A-Za-z0-9_-]+)(\/delete)?$/.exec(path);
    const item = m ? PL.view?.items.find((i) => i.id === m[1]) : null;
    if (m) return `${m[2] ? 'Removing' : 'Changes to'} “${item ? plTitle(item) : 'a record'}”`;
    if (path === '/items') return `New ${PL.model?.kinds[body.kind]?.label.toLowerCase() || 'record'}: ${body.data?.title || body.data?.question || ''}`;
    if (path === '/archive') return body.restore ? 'Restoring the case' : 'Archiving the case';
    return 'Changes to the case details';
  }
  function plFailed(text, caseId) { plSetSave(text + ' Your change is kept: retry, or reload to discard it.', true); plShowFailed(caseId); }
  function plShowFailed(caseId) {
    if (!plActive(caseId)) return;
    const cs = plCase(caseId);
    document.querySelectorAll('.pl-failed').forEach((x) => x.remove());
    if (!cs.failed.size) return;
    const html = `<div class="notice error pl-failed" role="alert"><p><b>${cs.failed.size === 1 ? 'A change was' : `${cs.failed.size} changes were`} not saved.</b> They are kept on this page until saved.</p><ul>${[...cs.failed.values()].map((f) => `<li>${esc(f.label)} <span class="lbl">${esc(f.error)}</span></li>`).join('')}</ul><div class="row"><button type="button" class="btn" data-retry>Retry</button></div></div>`;
    const where = [document.querySelector('.pl-dlg[open] .db-dlg-body'), document.getElementById('pl-save')].filter(Boolean);
    for (const w of where) (w.id === 'pl-save' ? w.insertAdjacentHTML('afterend', html) : w.insertAdjacentHTML('afterbegin', html));
    document.querySelectorAll('.pl-failed [data-retry]').forEach((b) => (b.onclick = () => {
      const ops = [...cs.failed.entries()];
      for (const [key, f] of ops) plSend(caseId, f.path, f.body, { key });
    }));
  }
  function plConflict(caseId) {
    plSetSave('Not saved: this case changed elsewhere.', true);
    document.getElementById('pl-conflict')?.remove();
    const box = document.createElement('div');
    box.id = 'pl-conflict'; box.className = 'notice error'; box.setAttribute('role', 'alert');
    box.innerHTML = '<p><b>This case was changed in another window or by our team.</b> Your last change was not saved, so nothing was overwritten. Copy any text you need from the form, then load the latest version.</p><div class="row"><button class="btn" type="button" id="pl-reload">Load the latest version</button></div>';
    (document.querySelector('.pl-dlg[open] .db-dlg-body') || $('db-panel')).prepend(box);
    box.querySelector('#pl-reload').onclick = async () => {
      // Changes made on the outdated version are discarded (the banner asked to copy them first), never sent on top of
      // the latest version.
      const id = caseId, cs = plCase(id);
      for (const [k, v] of [...PL.timers]) if (k.startsWith(id + ':')) { clearTimeout(v.t); PL.timers.delete(k); }
      cs.failed.clear();
      if (PC_EDIT?.caseId === id) PC_EDIT = null;
      plCloseDlg(true);
      await plLoad(id, plGuard(id));
      render(true);
    };
  }
  // Debounced autosave: the change (case, path and body) is captured when it is made; leaving the view sends whatever is
  // waiting, and navigation waits for every case's writes to land.
  function plLater(key, caseId, path, body, { ms = 800, after = null } = {}) {
    const k = `${caseId}:${key}`;
    clearTimeout(PL.timers.get(k)?.t);
    if (plActive(caseId)) plSetSave('Unsaved changes…');
    const fire = () => { PL.timers.delete(k); return plSend(caseId, path, body, { after }); };
    PL.timers.set(k, { fire, t: setTimeout(fire, ms) });
  }
  // A local, non-saving debounce (the text filter).
  function plSoon(key, fn, ms) { clearTimeout(PL.timers.get('ui:' + key)?.t); const t = setTimeout(() => { PL.timers.delete('ui:' + key); fn(); }, ms); PL.timers.set('ui:' + key, { fire: () => { PL.timers.delete('ui:' + key); clearTimeout(t); }, t }); }
  async function plFlush() {
    for (const [, v] of [...PL.timers]) { clearTimeout(v.t); v.fire(); }
    await Promise.all([...PLC.values()].map((c) => c.queue));
  }
  addEventListener('beforeunload', (e) => { if (plBusy()) { e.preventDefault(); e.returnValue = ''; } });

  // ---- Generic record forms, from the server's model ----
  function plFieldHtml(f, v, problem) {
    const id = `pf-${f.id}`;
    const err = problem ? `<p class="q-err" id="${id}-err">${esc(PL_PROBLEM[problem] || human(problem))}</p>` : '';
    const hint = f.hint ? `<p class="q-hint" id="${id}-hint">${esc(f.hint)}</p>` : '';
    const aria = `${[f.hint ? id + '-hint' : '', problem ? id + '-err' : ''].filter(Boolean).length ? ` aria-describedby="${[f.hint ? id + '-hint' : '', problem ? id + '-err' : ''].filter(Boolean).join(' ')}"` : ''}${problem ? ' aria-invalid="true"' : ''}`;
    const req = f.required ? ' <span class="req" aria-hidden="true">*</span>' : '';
    const label = `<label for="${id}">${esc(f.label)}${req}</label>`;
    let input;
    if (f.kind === 'paragraph') input = `<textarea id="${id}" name="${f.id}" rows="3" maxlength="4000"${aria}>${esc(v ?? '')}</textarea>`;
    else if (f.kind === 'text') input = `<input id="${id}" name="${f.id}" type="text" maxlength="200" value="${esc(v ?? '')}"${aria}${f.required ? ' required' : ''}>`;
    else if (f.kind === 'number') input = `<input id="${id}" name="${f.id}" type="number" step="any" inputmode="decimal" value="${v ?? ''}"${aria}>`;
    else if (f.kind === 'date') input = `<input id="${id}" name="${f.id}" type="date" value="${esc(v ?? '')}"${aria}>`;
    else if (f.kind === 'select') input = `<select id="${id}" name="${f.id}"${aria}><option value="">Not set</option>${f.options.map(([k, t]) => `<option value="${esc(k)}"${v === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    else if (f.kind === 'ref') input = `<select id="${id}" name="${f.id}"${aria}><option value="">None</option>${plItems(f.refKind).filter((x) => x.id !== PL.open).map((x) => `<option value="${esc(x.id)}"${v === x.id ? ' selected' : ''}>${esc(plTitle(x))}</option>`).join('')}</select>`;
    else if (f.kind === 'urls') input = `<textarea id="${id}" name="${f.id}" rows="2" placeholder="https://… (one per line)"${aria}>${esc((v || []).join('\n'))}</textarea>`;
    else if (f.kind === 'multi') return `<fieldset class="q-f"><legend>${esc(f.label)}</legend><div class="q-multi">${f.options.map(([k, t]) => `<label><input type="checkbox" name="${f.id}" value="${esc(k)}"${(v || []).includes(k) ? ' checked' : ''}> ${esc(t)}</label>`).join('')}</div>${err}</fieldset>`;
    else if (f.kind === 'progress') return plProgressHtml(f, v, err);
    else if (f.kind === 'economics') return plEconomicsHtml(v, err);
    else if (f.kind === 'scope') return plScopeHtml(f, v).replace('</fieldset>', err + '</fieldset>');
    else if (f.kind === 'intervention') return plInterventionHtml(f, v).replace(/<\/fieldset>$/, err + '</fieldset>');
    else if (f.kind === 'lifecycle') return plLifecycleHtml(f, v).replace(/<\/fieldset>$/, err + '</fieldset>');
    else return '';
    return `<div class="q-f">${label}${hint}${input}${err}</div>`;
  }
  function plProgressHtml(f, v, err) {
    const row = (e = {}) => `<div class="pl-prog" role="group" aria-label="Progress entry"><label>Date <input type="date" data-k="date" value="${esc(e.date || '')}"></label><label>Measure <input type="text" maxlength="200" data-k="measure" value="${esc(e.measure || '')}"></label><label>Value <input type="text" maxlength="200" data-k="value" value="${esc(e.value || '')}"></label><label>Note <input type="text" maxlength="4000" data-k="note" value="${esc(e.note || '')}"></label><button type="button" class="btn ghost" data-prog-del>Remove</button></div>`;
    return `<fieldset class="q-f" data-progress="${f.id}"><legend>${esc(f.label)}</legend><p class="q-hint">Recorded as declared by your team. It is not robot telemetry or an independent acceptance.</p><div class="pl-progs">${(v || []).map(row).join('')}</div><button type="button" class="btn ghost" data-prog-add>Add a progress entry</button>${err}<template data-prog-row>${row()}</template></fieldset>`;
  }
  // Economic scenario inputs: the fields of the shared economics core (assets/economics-core.js), each with its basis.
  function plEconomicsHtml(file, err) {
    const E = PL.model.economics;
    const f = file && file.schema_version ? file : JSON.parse(JSON.stringify(E.empty));
    const get = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
    const num = (spec, base, path) => {
      const fv = get(base, spec.path.split('.').slice(spec.path.startsWith('scenario') ? 1 : 0).join('.')) || {};
      const key = path + spec.path.split('.').slice(-2).join('.');
      return `<div class="pl-econ-f"><label>${esc(spec.label)} <span class="lbl">${esc(spec.unit.replace(/\bC\b/, f.currency))}</span><input type="number" step="any" inputmode="decimal" data-econ="${esc(key)}" data-part="value" value="${fv.value ?? ''}"></label><label class="pl-basis">Basis <select data-econ="${esc(key)}" data-part="basis">${E.bases.map((b) => `<option value="${b}"${fv.basis === b ? ' selected' : ''}>${esc(human(b))}</option>`).join('')}</select></label><label class="pl-basis">Source <input type="text" maxlength="500" data-econ="${esc(key)}" data-part="source" value="${esc(fv.source || '')}"></label></div>`;
    };
    const scen = (sc, i) => `<fieldset class="pl-econ-s"><legend>${esc(sc.label || 'Scenario ' + sc.id)}</legend>
      <label>Name <input type="text" maxlength="200" data-econ="scenarios.${i}.label" data-part="raw" value="${esc(sc.label || '')}"></label>
      <label>Acquisition <select data-econ="scenarios.${i}.kind" data-part="raw"><option value="purchase"${sc.kind === 'purchase' ? ' selected' : ''}>Purchase</option><option value="raas"${sc.kind === 'raas' ? ' selected' : ''}>Robots as a service (RaaS)</option></select></label>
      <label>Capacity entered as <select data-econ="scenarios.${i}.capacity_mode" data-part="raw"><option value="observed"${sc.capacity_mode === 'observed' ? ' selected' : ''}>Observed accepted units per hour</option><option value="factored"${sc.capacity_mode === 'factored' ? ' selected' : ''}>Availability, use, rate and accepted fraction</option></select></label>
      ${E.scenario_fields.filter((s) => !(sc.kind === 'purchase' && /^raas\./.test(s.path)) && !(sc.kind === 'raas' && /^purchase\./.test(s.path))).map((s) => num(s, sc, `scenarios.${i}.`)).join('')}</fieldset>`;
    return `<fieldset class="q-f pl-econ" data-economics><legend>Scenario inputs</legend><p><a href="https://whyhumanoid.com/deployments/#deal-model" target="_blank" rel="noopener noreferrer">Check the contract from both sides in a separate calculator</a>. Copy only non-sensitive assumptions. No project data is transferred.</p><p class="q-hint">One task, one currency, one period. Leave unknown values empty: they stay unknown and the results that need them are marked as not estimable. Released hours are not cash savings unless you say how they turn into cash.</p>
      <div class="pl-econ-f"><label>Currency <input type="text" maxlength="3" data-econ="currency" data-part="raw" value="${esc(f.currency)}"></label><label>Task <input type="text" maxlength="500" data-econ="task.name" data-part="raw" value="${esc(f.task.name || '')}"></label><label>Unit <input type="text" maxlength="500" data-econ="task.unit" data-part="raw" value="${esc(f.task.unit || '')}"></label><label>Accepted result <input type="text" maxlength="500" data-econ="task.acceptance" data-part="raw" value="${esc(f.task.acceptance || '')}"></label></div>
      ${E.task_fields.concat(E.baseline_fields).map((s) => num(s, f, '')).join('')}
      ${f.scenarios.map(scen).join('')}${err}</fieldset>`;
  }
  function plCollectEconomics(box, base) {
    const f = JSON.parse(JSON.stringify(base && base.schema_version ? base : PL.model.economics.empty));
    box.querySelectorAll('[data-econ]').forEach((el) => {
      const path = el.dataset.econ.split('.'), part = el.dataset.part;
      let o = f;
      for (const k of path.slice(0, -1)) { o[k] ??= {}; o = o[k]; }
      const last = path[path.length - 1];
      if (part === 'raw') { o[last] = path[0] === 'currency' ? el.value.trim().toUpperCase() : el.value; return; }
      o[last] ??= { value: null, unit: '', basis: 'user_assumption', source: '', date: '', conditions: '' };
      if (part === 'value') o[last].value = el.value.trim() === '' ? null : Number(el.value);
      else o[last][part] = el.value;
    });
    return f;
  }
  function plCollect(form, kind, item) {
    const data = {};
    for (const f of PL.model.kinds[kind].fields) {
      if (f.kind === 'multi') { const v = [...form.querySelectorAll(`input[name="${f.id}"]:checked`)].map((x) => x.value); if (v.length) data[f.id] = v; continue; }
      if (f.kind === 'progress') {
        const rows = [...form.querySelectorAll(`[data-progress="${f.id}"] .pl-prog`)].map((r) => Object.fromEntries([...r.querySelectorAll('[data-k]')].map((x) => [x.dataset.k, x.value.trim()]).filter(([, x]) => x)));
        const kept = rows.filter((r) => Object.keys(r).length);
        if (kept.length) data[f.id] = kept;
        continue;
      }
      if (f.kind === 'economics') { const box = form.querySelector('[data-economics]'); if (box) data[f.id] = plCollectEconomics(box, item?.data?.economics); continue; }
      if (f.kind === 'scope') { const box = form.querySelector(`[data-rows="${f.id}"]`); const v = box ? plCollectScope(box) : item?.data?.[f.id]; if (v?.length) data[f.id] = v; continue; }
      if (f.kind === 'lifecycle') { const box = form.querySelector('[data-lifecycle]'); const v = box ? plCollectLifecycle(box, item?.data?.[f.id]) : item?.data?.[f.id]; if (v) data[f.id] = v; continue; }
      if (f.kind === 'intervention') { const box = form.querySelector('[data-intervention]'); const v = box ? plCollectIntervention(box, item, data.economics?.currency || item?.data?.economics?.currency || 'EUR') : item?.data?.[f.id]; if (v) data[f.id] = v; continue; }
      // The server replaces a record's data on every save: a field this form does not draw is sent back as stored, so
      // an edit never drops it.
      if (!form.querySelector(`[name="${f.id}"]`) && !['multi', 'progress'].includes(f.kind)) { if (item?.data?.[f.id] !== undefined) data[f.id] = item.data[f.id]; continue; }
      const el = form.elements[f.id];
      if (!el) continue;
      const v = el.value;
      if (f.kind === 'number') { if (v.trim() !== '') data[f.id] = Number(v); }
      else if (f.kind === 'urls') { const list = v.split('\n').map((x) => x.trim()).filter(Boolean); if (list.length) data[f.id] = list; }
      else if (String(v).trim() !== '') data[f.id] = v;
    }
    // A stored field this model does not describe (an older model kept by the session during a rollout) is sent back
    // unchanged, so an edit never drops data the server holds.
    const described = new Set(PL.model.kinds[kind].fields.map((f) => f.id));
    for (const [k, v] of Object.entries(item?.data || {})) if (!described.has(k) && !(k in data) && v !== undefined) data[k] = v;
    const out = { data };
    if (form.elements.__status) out.status = form.elements.__status.value;
    if (form.elements.__due) out.due_on = form.elements.__due.value || null;
    return out;
  }
  function plFormHtml(kind, item, problems = {}) {
    const k = PL.model.kinds[kind];
    const st = `<div class="q-f"><label for="pf-status">Status</label><select id="pf-status" name="__status">${k.statuses.map(([v, t]) => `<option value="${v}"${(item?.status ?? k.default_status) === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
    const due = k.dated ? `<div class="q-f"><label for="pf-due">${kind === 'milestone' ? 'Date' : 'Due date'}</label><input id="pf-due" name="__due" type="date" value="${esc(item?.due_on || '')}"></div>` : '';
    return `<div class="pl-grid2">${st}${due}</div>` + k.fields.map((f) => plFieldHtml(f, item?.data?.[f.id], problems[f.id])).join('');
  }
  function plWireForm(form, onChange) {
    form.addEventListener('input', onChange);
    form.addEventListener('change', onChange);
    form.addEventListener('click', (e) => {
      const add = e.target.closest('[data-prog-add]');
      if (add) { const fs = add.closest('[data-progress]'); fs.querySelector('.pl-progs').insertAdjacentHTML('beforeend', fs.querySelector('template').innerHTML); fs.querySelector('.pl-progs .pl-prog:last-child input')?.focus(); return; }
      const del = e.target.closest('[data-prog-del]');
      if (del) { del.closest('.pl-prog').remove(); onChange(); }
      pdRowsClick(e, onChange);
    });
  }

  // Repeated rows (work-scope steps, support components, observations): add from the template, remove with its button.
  function pdRowsClick(e, onChange) {
    const add = e.target.closest('[data-rows-add]');
    if (add) { const fs = add.closest('[data-rows]'); fs.querySelector('.pl-rows').insertAdjacentHTML('beforeend', fs.querySelector(':scope > template').innerHTML); fs.querySelector('.pl-rows > .pl-row:last-child')?.querySelector('input,select')?.focus(); return; }
    const del = e.target.closest('[data-rows-del]');
    if (del) { const fs = del.closest('[data-rows]'); del.closest('.pl-row').remove(); onChange?.(); fs?.querySelector('[data-rows-add]')?.focus(); }
  }

  // ---- The record editor (a dialog; Escape closes it, focus returns to the opener) ----
  let plDlg = null, plOpener = null;
  function plCloseDlg(skipRender = false) {
    if (!plDlg?.open) return;
    plDlg.dataset.skip = skipRender ? '1' : '';
    plDlg.close();
  }
  async function plEdit(kind, itemId, opener, caseId = PL.id) {
    if (!plActive(caseId)) return;
    plOpener = opener || document.activeElement;
    if (!plDlg) {
      plDlg = document.createElement('dialog');
      plDlg.className = 'db-dlg pl-dlg';
      plDlg.setAttribute('aria-labelledby', 'pl-dlg-title');
      document.body.appendChild(plDlg);
      plDlg.addEventListener('close', async () => {
        plDlg.pdLife?.abort();
        document.documentElement.classList.remove('dlg-open');
        const restored = document.activeElement; // where the browser put focus as the editor closed
        const was = PL.open, caseId = plDlg.dataset.case, guard = plGuard(caseId);
        PL.open = null;
        await plFlush();
        let moved = false;
        if (plDlg.dataset.skip === '1' || !guard()) return;
        const res = await plLoad(caseId, guard);
        if (!res.applied) return; // the user went elsewhere meanwhile: nothing of this case is drawn
        moved = document.activeElement !== restored && $('db-panel').contains(document.activeElement);
        await plRenderTab();
        // Focus returns to the record's own control in the redrawn view (or to what opened the editor), unless the user
        // has already moved on to another field, whose focus the redraw keeps.
        if (!moved) (document.querySelector(`[data-edit="${was}"]`) || (plOpener?.isConnected ? plOpener : null) || $('db-title'))?.focus?.();
      });
    }
    const item = PL.view.items.find((i) => i.id === itemId);
    if (!item) return;
    // Listeners added to the reused dialog for one opening end with it (a later opening aborts them).
    plDlg.pdLife?.abort();
    plDlg.pdLife = new AbortController();
    const life = plDlg.pdLife.signal;
    PL.open = item.id;
    plDlg.dataset.case = caseId;
    const pro = item.origin !== 'owner';
    plDlg.innerHTML = `<div class="db-dlg-head"><div class="db-dlg-id"><span class="lbl">${esc(PL.model.kinds[kind].label)} · ${esc(PL_ORIGIN[item.origin] || '')}</span><h3 id="pl-dlg-title">${esc(plTitle(item))}</h3></div><button type="button" data-close>Close</button></div>` +
      `<div class="db-dlg-body">${pro ? `<p class="notice">${item.origin === 'professional' ? 'This record came from the professional diagnosis. You can change it for your working plan; the issued diagnosis stays as it was, and your edits are not a new professional review.' : 'Asked by our analyst. Answer it here; your answer travels with your next submission.'}</p>` : ''}<div class="pl-dlg-split"><div class="pl-dlg-main"><p id="pl-dlg-save" class="lbl pl-save" role="status" aria-live="polite">Changes are saved as you type.</p><form class="pl-form" novalidate>${plFormHtml(kind, item)}</form></div>${plExampleHtml(PL_EX_FOR[kind], { id: 'pl-dlg-ex', jump: false, caseId })}</div></div>` +
      `<div class="db-dlg-foot"><button type="button" data-delete>Remove</button><button type="button" data-close>Done</button></div>`;
    const form = plDlg.querySelector('form');
    plExWire(plDlg.querySelector('#pl-dlg-ex'), caseId);
    const onSaved = (r) => {
      if (PL.open !== item.id || !plDlg.open) return;
      if (r.status === 422) {
        const problems = Object.fromEntries((r.data.problems || []).map((p) => [String(p.field).split('.')[0], p.problem]));
        form.querySelectorAll('.q-err').forEach((x) => x.remove());
        form.querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));
        for (const [field, problem] of Object.entries(problems)) {
          const el = form.querySelector(`[name="${field}"]`) || form.querySelector(`[data-progress="${field}"]`) || form.querySelector('[data-economics]');
          if (el) { el.setAttribute('aria-invalid', 'true'); el.insertAdjacentHTML('afterend', `<p class="q-err">${esc(PL_PROBLEM[problem] || human(problem))}</p>`); }
        }
      } else if (r.status === 200) {
        form.querySelectorAll('.q-err').forEach((x) => x.remove());
        plDlg.querySelector('#pl-dlg-title').textContent = plTitle(r.data.item || item);
        if (kind === 'scenario') plDlg.querySelector('.pl-econ-out')?.remove(), form.insertAdjacentHTML('afterend', plScenarioResults(r.data.item));
        if (kind === 'task') plDlg.querySelector('.pl-task-out')?.remove(), form.insertAdjacentHTML('beforeend', plTaskOut(r.data.item));
      }
    };
    plWireForm(form, () => plLater('item:' + item.id, caseId, `/items/${item.id}`, plCollect(form, kind, item), { after: onSaved }));
    if (kind === 'scenario') { form.insertAdjacentHTML('afterend', plProposalHtml(item)); form.insertAdjacentHTML('afterend', plScenarioResults(item)); plWireScenario(plDlg, item, caseId, form, kind, life); plDlg.querySelector('.pl-prop-form')?.addEventListener('click', (e) => pdRowsClick(e, () => plDlg.querySelector('.pl-prop-form')?.dispatchEvent(new Event('input', { bubbles: true })))); }
    // The task's work-scope summary and saved comparisons read as part of its form (text and links only, no fields).
    if (kind === 'task') form.insertAdjacentHTML('beforeend', plTaskOut(item));
    plDlg.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => plCloseDlg()));
    plDlg.querySelector('[data-delete]').onclick = async () => {
      if (!confirm(`Remove “${plTitle(item)}” from the plan? It stays in the history.`)) return;
      const pending = PL.timers.get(`${caseId}:item:${item.id}`);
      if (pending) { clearTimeout(pending.t); PL.timers.delete(`${caseId}:item:${item.id}`); }
      const r = await plSend(caseId, `/items/${item.id}/delete`, {});
      if (r.status === 200 && plActive(caseId)) { PL.view.items = PL.view.items.filter((i) => i.id !== item.id); plCloseDlg(); notice('Removed. It stays in the history of this case.'); }
    };
    document.documentElement.classList.add('dlg-open');
    if (typeof plDlg.showModal === 'function') plDlg.showModal(); else plDlg.setAttribute('open', '');
    (form.querySelector('[name="title"],[name="question"],[name="scope"]') || form.querySelector('input,select,textarea'))?.focus();
  }
  const plTaskOut = (item) => `<div class="pl-task-out">${plScopeSummaryHtml(item)}${plComparisonsHtml(item)}</div>`;
  function plScenarioResults(item) {
    const res = item?.economics_results;
    if (!res) return plAnalysisHtml(item) ? `<div class="pl-econ-out">${plAnalysisHtml(item)}</div>` : '';
    if (res.errors) return `<div class="pl-econ-out"><p class="rel-note">The scenario cannot be calculated yet: ${res.errors.slice(0, 3).map(esc).join('; ')}</p>${plAnalysisHtml(item)}</div>`;
    const show = (o) => (!o ? '·' : o.status === 'ok' ? esc(typeof o.value === 'number' ? Math.round(o.value * 100) / 100 : JSON.stringify(o.value)) : o.status === 'not_estimable' ? `Not estimable (missing: ${(o.missing || []).map((m) => esc(m.split('.').slice(-1)[0].replace(/_/g, ' '))).join(', ')})` : esc(human(o.status)) + (o.value !== undefined ? ' ' + esc(Math.round(o.value * 10) / 10) + ' ' + esc(o.unit || '') : ''));
    return `<div class="pl-econ-out"><h4>Results</h4><p class="rel-note">${esc(res.label)}</p>${res.results.map((r) => `<h5>${esc(r.label)} (${esc(r.kind === 'raas' ? 'RaaS' : 'purchase')})</h5><dl class="db-kv">${['annual_net_cash', 'net_cash_over_horizon', 'scenario_roi', 'recovery', 'total_cost_per_accepted_task', 'net_released_internal_hours'].map((k) => `<dt>${esc(human(k))}</dt><dd>${show(r.outputs[k])}</dd>`).join('')}</dl>`).join('')}${plAnalysisHtml(item)}</div>`;
  }
  async function plAdd(caseId, kind, data, extra = {}) {
    const r = await plSend(caseId, '/items', { kind, data, ...extra });
    if (r.status === 201) return r.data.item;
    if (r.status === 422) notice('Not added: ' + (r.data.problems || []).map((p) => `${p.field} (${PL_PROBLEM[p.problem] || p.problem})`).join(', '), true);
    if (r.status === 409 && r.data.error === 'pilot_exists') notice('This case already has a pilot. Edit it instead.', true);
    return null;
  }
  // A one-line "add" form: create the record, then open it to fill in the rest.
  function plAddForm(kind, label, extra = '') {
    return `<form class="pl-add" data-add="${kind}"><label><span class="lbl">${esc(label)}</span><input name="title" type="text" maxlength="${kind === 'question' ? 4000 : 200}" required autocomplete="off"></label>${extra}<button class="btn" type="submit">Add</button></form>`;
  }
  function plWireAdds(panel, caseId) {
    panel.querySelectorAll('form[data-add]').forEach((f) => f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const kind = f.dataset.add, title = f.elements.title.value.trim();
      if (!title) return;
      const data = kind === 'question' ? { question: title } : kind === 'requirement' ? { title, level: f.elements.level?.value || 'preferred' } : { title };
      const extra = {};
      if (f.elements.due?.value) extra.due_on = f.elements.due.value;
      f.querySelector('button').disabled = true;
      if (!plActive(caseId)) return;
      const item = await plAdd(caseId, kind, data, extra);
      f.querySelector('button').disabled = false;
      if (!item || !plActive(caseId)) return;
      f.reset();
      await plRenderTab();
      plEdit(kind, item.id, document.querySelector(`[data-edit="${item.id}"]`), caseId);
    }));
    panel.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => { if (!plActive(caseId)) return; const it = PL.view.items.find((i) => i.id === b.dataset.edit); if (it) plEdit(it.kind, it.id, b, caseId); }));
    // Quick status changes (list and board use the same record; no dragging needed).
    panel.querySelectorAll('select[data-move]').forEach((s) => s.addEventListener('change', async () => {
      if (!plActive(caseId)) return;
      const r = await plSend(caseId, `/items/${s.dataset.move}`, { status: s.value });
      if (r.status === 200 && plActive(caseId)) { const keep = s.dataset.move; await plRenderTab(); document.querySelector(`select[data-move="${keep}"]`)?.focus(); }
    }));
  }
  const plBadge = (i) => `${i.origin !== 'owner' ? `<span class="dst pl-pro">${esc(PL_ORIGIN[i.origin])}</span>` : ''}${plOverdue(i) ? '<span class="dst unc">Overdue</span>' : ''}${i.status === 'blocked' ? '<span class="dst pilot">Blocked</span>' : ''}`;
  const plEditBtn = (i) => `<button type="button" class="pl-title" data-edit="${esc(i.id)}">${esc(plTitle(i))}</button>`;
  function plRecordList(kind, cols) {
    const items = plItems(kind);
    if (!items.length) return '<p class="db-empty">None yet.</p>';
    return `<ul class="pl-list">${items.map((i) => `<li>${plEditBtn(i)} ${plBadge(i)}<span class="lbl">${esc(plStatus(kind, i.status))}${cols ? ' · ' + cols(i) : ''}</span></li>`).join('')}</ul>`;
  }

  // ---- WH-PD3-20261207: work scope, applicability comparison and intervention analysis --------------------------------
  // Everything shown here is computed by the server (scope summary, comparison, analysis): the app only edits inputs and
  // draws what the server returns, so the app and an agent reading the same case never disagree.
  const pdOpts = (list, val, empty = null) => (empty !== null ? `<option value="">${esc(empty)}</option>` : '') + list.map((x) => { const [k, t] = Array.isArray(x) ? x : [x, human(x)]; return `<option value="${esc(k)}"${val === k ? ' selected' : ''}>${esc(t)}</option>`; }).join('');
  const pdNum = (v, d = 4) => (typeof v === 'number' && Number.isFinite(v) ? String(Math.round(v * 10 ** d) / 10 ** d) : '·');
  const pdItem = (id) => PL.view?.items.find((i) => i.id === id) || null;
  // Rows of a repeated sub-record inside a record form: <fieldset data-rows>, a .pl-rows container, a template, add/remove.
  const pdRows = (attr, legend, hint, rows, row, addLabel) => `<fieldset class="q-f pl-rowset" data-rows="${attr}"><legend>${esc(legend)}</legend><p class="q-hint">${esc(hint)}</p><div class="pl-rows">${rows.map(row).join('')}</div><button type="button" class="btn ghost" data-rows-add>${esc(addLabel)}</button><template>${row()}</template></fieldset>`;

  // Task work scope: who does each step of the job. Unknown stays unknown; no percentages.
  function plScopeHtml(f, v) {
    const options = plItems('option');
    const row = (e = {}) => `<div class="pl-row pl-scope-row" role="group" aria-label="Step of the job">
      <label>Step <select data-s="step">${pdOpts(f.steps, e.step || 'robot_subtask')}</select></label>
      <label class="pl-wide-f">What happens in this step <input type="text" maxlength="1000" data-s="description" value="${esc(e.description || '')}"></label>
      <label>Who does it <select data-s="responsibility">${pdOpts(f.responsibility, e.responsibility || 'unknown')}</select></label>
      <label>Initial pilot <select data-s="pilot">${pdOpts(f.pilot, e.pilot, 'Not set')}</select></label>
      <label>Basis <select data-s="basis">${pdOpts(f.basis, e.basis, 'Not set')}</select></label>
      <label>Source <input type="text" maxlength="300" data-s="source" value="${esc(e.source || '')}"></label>
      <label>Source link <input type="url" maxlength="300" data-s="source_url" placeholder="https://…" value="${esc(e.source_url || '')}"></label>
      <label>Source date <input type="date" data-s="source_date" value="${esc(e.source_date || '')}"></label>
      <label>Human effort <input type="number" min="0" step="any" inputmode="decimal" data-s="effort_value" value="${e.effort_value ?? ''}"></label>
      <label>Effort unit <select data-s="effort_unit">${pdOpts(f.effort_units, e.effort_unit, 'None')}</select></label>
      <label>Covered by option <select data-s="covered_by">${pdOpts(options.map((o) => [o.id, plTitle(o)]), e.covered_by, 'No option')}</select></label>
      <label>Published case (optional) <input type="text" maxlength="84" data-s="deployment_ref" placeholder="dep_…" value="${esc(e.deployment_ref || '')}"></label>
      <button type="button" class="btn ghost" data-rows-del>Remove step</button></div>`;
    return pdRows(f.id, f.label, 'Describe the whole job, not only what the robot does: inputs, preparation, the robot subtask, output check, exceptions, supervision and recovery. Leave "Not established" when nobody has established who does a step. A step without a description is not saved.', v || [], row, 'Add a step');
  }
  function plCollectScope(box) {
    return [...box.querySelectorAll('.pl-scope-row')].map((r) => {
      const e = {};
      r.querySelectorAll('[data-s]').forEach((el) => { const v = el.value.trim(); if (v !== '') e[el.dataset.s] = el.dataset.s === 'effort_value' ? Number(v) : v; });
      return e;
    }).filter((e) => e.description);
  }
  function plScopeSummaryHtml(item) {
    const s = item?.scope_summary;
    if (!s) return '';
    const list = (rows, empty) => (rows.length ? `<ul>${rows.map((r) => `<li><b>${esc(r.step_label)}</b>${r.description ? ': ' + esc(r.description) : ''}${r.basis && r.basis !== 'unknown' ? ` <span class="lbl">(${esc(human(r.basis))})</span>` : ''}</li>`).join('')}</ul>` : `<p class="lbl">${esc(empty)}</p>`);
    return `<section class="pl-scope-sum" aria-label="Work scope summary"><h4>Who does what, as described</h4>
      <div class="pl-grid2"><div><h5>Robot</h5>${list(s.robot, 'None described')}</div><div><h5>Robot with human assistance</h5>${list(s.shared, 'None described')}</div>
      <div><h5>Retained human work</h5>${list(s.retained_human, 'None described')}</div><div><h5>Not established</h5>${list(s.unknown, 'None')}</div></div>
      <h5>Steps not documented</h5>${list(s.not_documented, 'Every expected step has a description.')}
      <h5>Initial pilot</h5>${list(s.initial_pilot, 'No step marked for the initial pilot.')}${s.pilot_undecided.length ? `<p class="lbl">${s.pilot_undecided.length} step${s.pilot_undecided.length === 1 ? '' : 's'} with pilot inclusion not decided.</p>` : ''}
      ${s.option_coverage.length ? `<h5>What each option covers</h5><ul>${s.option_coverage.map((o) => `<li><b>${esc(o.option_title || 'Option')}</b>${o.configuration ? ` (${esc(o.configuration)})` : ''}: ${esc(o.statement)}</li>`).join('')}</ul>` : ''}
      <p class="rel-note">${esc(s.note)}</p></section>`;
  }
  function plComparisonsHtml(item) {
    const list = item?.evidence_comparisons || [];
    const go = (c) => plUrl('compare', `?task=${encodeURIComponent(item.id)}${c?.option_ref ? '&option=' + encodeURIComponent(c.option_ref) : ''}${c ? '&dep=' + encodeURIComponent(c.deployment_id) : ''}`);
    return `<section class="pl-cmp-list" aria-label="Comparisons with published deployments"><h4>Compared with published deployments</h4>${list.length ? `<ul>${list.map((c) => `<li><a href="${go(c)}">${esc(c.deployment_id)}</a>${c.option_ref ? ` · ${esc(plTitle(pdItem(c.option_ref) || { data: { title: 'removed option' } }))}` : ' · no option'} · <span class="${c.state === 'stale' ? 'warn' : ''}">${c.state === 'stale' ? 'Needs refresh: ' + esc(c.stale_reasons.map(human).join(', ')) : 'Current'}</span> · ${esc(c.evidence_scope === 'public' ? 'public evidence' : 'complete evidence')}</li>`).join('')}</ul>` : '<p class="lbl">None yet.</p>'}<p><a href="${go(null)}">Compare this task with a published deployment</a></p></section>`;
  }

  // Scenario intervention analysis inputs: support breakdown (steady and installation), target and threshold input.
  function plInterventionHtml(f, v) {
    const it = pdItem(PL.open);
    const econ = it?.data?.economics;
    const cur = econ?.currency || 'EUR';
    const iv = v || {};
    const b = iv.breakdown || {};
    const scen = (econ?.scenarios || []).map((s, i) => [String(i), s.label || 'Scenario ' + (i + 1)]);
    const steps = plItems('task').flatMap((t) => (t.data.work_scope || []).map((e, i) => [`${t.id}:${i}`, `${plTitle(t)} · ${e.description}`]));
    const units = f.component_units;
    const row = (c = {}) => `<div class="pl-row pl-bd-row" role="group" aria-label="Support component" data-id="${esc(c.id || '')}">
      <label>Name <input type="text" maxlength="120" data-b="label" value="${esc(c.label || '')}"></label>
      <label>Kind <select data-b="kind">${pdOpts(f.component_kinds, c.kind || 'intervention')}</select></label>
      <label>Phase <select data-b="phase">${pdOpts([['steady', 'Steady operation (recurring)'], ['installation', 'Installation (once)']], c.phase || 'steady')}</select></label>
      <label>Entered as <select data-b="mode">${pdOpts([['per_unit', 'Minutes per accepted unit'], ['per_event', 'Events and minutes per event']], c.mode || 'per_unit')}</select></label>
      <label>Minutes per accepted unit <span class="lbl">${esc(units.minutes_per_accepted_unit)}</span><input type="number" min="0" step="any" data-b="minutes_per_accepted_unit" value="${c.minutes_per_accepted_unit ?? ''}"></label>
      <label>Events per 100 accepted units <span class="lbl">${esc(units.events_per_100_accepted)}</span><input type="number" min="0" step="any" data-b="events_per_100_accepted" value="${c.events_per_100_accepted ?? ''}"></label>
      <label>Minutes per event <span class="lbl">${esc(units.minutes_per_event)}</span><input type="number" min="0" step="any" data-b="minutes_per_event" value="${c.minutes_per_event ?? ''}"></label>
      <label>Hours, once <span class="lbl">${esc(units.hours_once)}</span><input type="number" min="0" step="any" data-b="hours_once" value="${c.hours_once ?? ''}"></label>
      <label>Who pays the installation time <select data-b="paid_by">${pdOpts([['existing_staff', 'Existing staff (allocated cost, not cash)'], ['new_cash', 'New cash (enter it in initial costs)'], ['in_quote', 'Inside a quoted setup fee'], ['unknown', 'Unknown']], c.paid_by || 'unknown')}</select></label>
      <label>Basis <select data-b="basis">${pdOpts(f.bases, c.basis, 'Not set')}</select></label>
      <label>Source <input type="text" maxlength="500" data-b="source" value="${esc(c.source || '')}"></label>
      <label>Date <input type="date" data-b="date" value="${esc(c.date || '')}"></label>
      <label>Step of a task scope <select data-b="scope_ref">${pdOpts(steps, c.scope_ref ? `${c.scope_ref.task_ref}:${c.scope_ref.index}` : '', 'None')}</select></label>
      <button type="button" class="btn ghost" data-rows-del>Remove component</button></div>`;
    const t = iv.target || {};
    const params = it?.intervention_analysis?.sensitivity?.ranked || [];
    return `<fieldset class="q-f pl-iv" data-intervention><legend>${esc(f.label)}</legend><p class="q-hint">Optional. Break support and interventions into their parts, keep one-off installation apart from steady operation, and state an economic target. The breakdown is used only when you apply it, once, in place of the aggregate support input; it is never added to it.</p>
      <label>Scenario analysed <select data-iv="scenario_index">${pdOpts(scen, String(iv.scenario_index ?? 0))}</select></label>
      ${pdRows('breakdown', 'Support breakdown', 'Minutes per accepted unit, or events per 100 accepted units and minutes per event. Leave unknown values empty: the total stays not estimable.', b.components || [], row, 'Add a component')}
      <label>People available for interventions at the same time <input type="number" min="0" step="any" data-iv="concurrent_operators" value="${b.concurrent_operators ?? ''}"></label>
      <div class="pl-grid2"><label>Target output <select data-iv="target_output">${pdOpts(f.targets.map(([k, l, u]) => [k, `${l} (${u.replace(/\bC\b/, cur)})`]), t.output, 'No target')}</select></label>
      <label>Condition <select data-iv="target_comparison">${pdOpts([['at_most', 'At most'], ['at_least', 'At least']], t.comparison || 'at_most')}</select></label>
      <label>Target value <input type="number" step="any" data-iv="target_value" value="${t.value ?? ''}"></label>
      <label>Threshold input <select data-iv="threshold_parameter">${pdOpts(params.map((p) => [p.parameter, `${p.label} (${p.unit})`]).concat(iv.threshold_parameter && !params.some((p) => p.parameter === iv.threshold_parameter) ? [[iv.threshold_parameter, iv.threshold_parameter]] : []), iv.threshold_parameter, 'Largest local effect')}</select></label></div></fieldset>`;
  }
  function plCollectIntervention(box, item, currency) {
    const f = PL.model.kinds.scenario.fields.find((x) => x.id === 'intervention');
    const stored = pdItem(item?.id)?.data?.intervention || item?.data?.intervention || {};
    const val = (k) => box.querySelector(`[data-iv="${k}"]`)?.value.trim() ?? '';
    const out = { scenario_index: Number(val('scenario_index') || 0) };
    const used = new Set();
    const comps = [...box.querySelectorAll('.pl-bd-row')].map((r) => {
      const g = (k) => r.querySelector(`[data-b="${k}"]`)?.value.trim() ?? '';
      let id = r.dataset.id || '';
      if (!/^[a-z0-9_]{1,24}$/.test(id) || used.has(id)) { let n = 1; while (used.has('c' + n) || [...box.querySelectorAll('.pl-bd-row')].some((x) => x !== r && x.dataset.id === 'c' + n)) n += 1; id = 'c' + n; r.dataset.id = id; }
      used.add(id);
      const c = { id, kind: g('kind'), phase: g('phase') };
      if (g('label')) c.label = g('label');
      const n = (k) => { if (g(k) !== '') c[k] = Number(g(k)); };
      if (c.phase === 'steady') { c.mode = g('mode'); if (c.mode === 'per_unit') n('minutes_per_accepted_unit'); else { n('events_per_100_accepted'); n('minutes_per_event'); } }
      else { n('hours_once'); c.paid_by = g('paid_by') || 'unknown'; }
      for (const k of ['basis', 'source', 'date']) if (g(k)) c[k] = g(k);
      const ref = g('scope_ref');
      if (ref) { const [task_ref, index] = ref.split(':'); c.scope_ref = { task_ref, index: Number(index) }; }
      return c;
    });
    const ops = val('concurrent_operators');
    if (comps.length || ops !== '') {
      out.breakdown = { components: comps };
      if (ops !== '') out.breakdown.concurrent_operators = Number(ops);
      // The applied value is the server's record of the last apply; the form never changes it.
      if (typeof stored.breakdown?.applied_value === 'number') out.breakdown.applied_value = stored.breakdown.applied_value;
    }
    const output = val('target_output'), tv = val('target_value');
    if (output && tv !== '') { const spec = f.targets.find(([k]) => k === output); out.target = { output, comparison: val('target_comparison') || 'at_most', value: Number(tv), currency, unit: spec[2].replace(/\bC\b/, currency) }; }
    if (val('threshold_parameter')) out.threshold_parameter = val('threshold_parameter');
    return out.breakdown || out.target || out.threshold_parameter || out.scenario_index ? out : undefined;
  }
  // WH-AGENTIC3: lifecycle costs per scenario of the file: preparation (once), adaptation (per year) and execution.
  const LC_TARGETS = { 'purchase.setup': 'Purchase: integration, setup and commissioning', 'purchase.other_initial': 'Purchase: training, safety work and site changes', 'raas.setup_fee': 'RaaS: setup fee', 'operation.software': 'Operation: software and AI', 'operation.other': 'Operation: insurance and other operating costs', 'operation.maintenance': 'Operation: maintenance and support contracts', not_in_scenario: 'Not in the scenario inputs', unknown: 'Unknown' };
  function plLifecycleHtml(f, v) {
    const it = pdItem(PL.open);
    const econ = it?.data?.economics;
    const cur = econ?.currency || 'EUR';
    const scen = econ?.scenarios || [];
    // The support breakdown belongs to one scenario of the file (intervention.scenario_index, 0 by default): only that
    // scenario's lifecycle entry may reference its components (the server refuses any other).
    const iv = it?.data?.intervention;
    const ivIndex = Number.isInteger(iv?.scenario_index) ? iv.scenario_index : 0;
    const comps = (iv?.breakdown?.components || []);
    const entries = new Map((v?.scenarios || []).map((e) => [e.scenario_index, e]));
    const T = (xs) => xs.map((k) => [k, LC_TARGETS[k] || human(k)]);
    // A stored value that is no longer offered stays visible and selected until the user changes it: never dropped.
    const keep = (opts, val, note) => (val && !opts.some(([k]) => k === val) ? [...opts, [val, `${val} (${note})`]] : opts);
    let inst = [];
    const prepRow = (c = {}) => `<div class="pl-row pl-lc-prep" role="group" aria-label="Preparation line" data-id="${esc(c.id || '')}"><label>Name <input type="text" maxlength="120" data-l="label" value="${esc(c.label || '')}"></label><label>Kind <select data-l="kind">${pdOpts(f.preparation_kinds.map((k) => [k, human(k)]), c.kind || 'engineering')}</select></label><label>Amount, once (${esc(cur)}) <input type="number" min="0" step="any" data-l="amount" value="${c.amount ?? ''}"></label><label>Hours, once <input type="number" min="0" step="any" data-l="hours" value="${c.hours ?? ''}"></label><label>Same as installation component <select data-l="same_as_intervention_component">${pdOpts(keep(inst, c.same_as_intervention_component, 'not in this scenario\'s support breakdown'), c.same_as_intervention_component || '', 'None')}</select></label><label>Already held in <select data-l="maps_to">${pdOpts(T(f.preparation_targets), c.maps_to || 'unknown')}</select></label><label>Basis <select data-l="basis">${pdOpts(f.bases.map((k) => [k, human(k)]), c.basis, 'Not set')}</select></label><label>Source <input type="text" maxlength="500" data-l="source" value="${esc(c.source || '')}"></label><label>Date <input type="date" data-l="date" value="${esc(c.date || '')}"></label><button type="button" class="btn ghost" data-rows-del>Remove line</button></div>`;
    const adaptRow = (c = {}) => `<div class="pl-row pl-lc-adapt" role="group" aria-label="Adaptation line" data-id="${esc(c.id || '')}"><label>Name <input type="text" maxlength="120" data-l="label" value="${esc(c.label || '')}"></label><label>Kind <select data-l="kind">${pdOpts(f.adaptation_kinds.map((k) => [k, human(k)]), c.kind || 'changeover')}</select></label><label>Events per year <input type="number" min="0" step="any" data-l="events_per_year" value="${c.events_per_year ?? ''}"></label><label>Amount per event (${esc(cur)}) <input type="number" min="0" step="any" data-l="amount_per_event" value="${c.amount_per_event ?? ''}"></label><label>Hours per event <input type="number" min="0" step="any" data-l="hours_per_event" value="${c.hours_per_event ?? ''}"></label><label>Already held in <select data-l="maps_to">${pdOpts(T(f.adaptation_targets), c.maps_to || 'unknown')}</select></label><label>Basis <select data-l="basis">${pdOpts(f.bases.map((k) => [k, human(k)]), c.basis, 'Not set')}</select></label><label>Source <input type="text" maxlength="500" data-l="source" value="${esc(c.source || '')}"></label><label>Date <input type="date" data-l="date" value="${esc(c.date || '')}"></label><button type="button" class="btn ghost" data-rows-del>Remove line</button></div>`;
    const block = (sc, i) => {
      const e = entries.get(i) || {};
      const x = e.execution || {};
      const on = entries.has(i);
      const own = i === ivIndex ? comps : [];
      inst = own.filter((c) => c.phase === 'installation').map((c) => [c.id, c.label || c.id]);
      const steady = own.map((c) => [c.id, `${c.label || c.id} (${human(c.kind)})`]);
      // References kept from before (component removed, or the breakdown now belongs to another scenario) stay listed.
      const stale = (x.assistance_refs || []).filter((r) => !steady.some(([k]) => k === r)).map((r) => [r, `${r} (not in this scenario's support breakdown; untick to remove)`]);
      const refs = [...steady, ...stale];
      const ivNote = comps.length && i !== ivIndex ? `<p class="lbl">The support breakdown belongs to ${esc(scen[ivIndex]?.label || 'scenario ' + (ivIndex + 1))}; its components can be referenced only from that scenario.</p>` : '<p class="lbl">Add the support breakdown above to reference assistance, resets and recovery.</p>';
      return `<details class="pl-lc" data-lc-index="${i}"${on ? ' open' : ''}><summary>${esc(sc.label || 'Scenario ' + (i + 1))}</summary><label><input type="checkbox" data-lc-on${on ? ' checked' : ''}> Record lifecycle costs for this scenario</label>
        <fieldset class="q-multi"><legend>Categories with no cost in this scenario</legend><p class="q-hint">Tick only what you know is zero. A category left empty and unticked is unknown, and the subtotal stays not estimable.</p>${[['preparation', 'No preparation costs'], ['adaptation', 'No adaptation costs'], ['execution', 'No execution charges']].map(([k, l]) => `<label><input type="checkbox" data-lc-none value="${k}"${(e.declared_none || []).includes(k) ? ' checked' : ''}> ${l}</label>`).join('')}</fieldset>
        ${pdRows(`lcprep${i}`, 'Preparation (once)', 'Initial engineering, calibration, demonstrations and trials. Say which scenario input already holds each line, so it is never counted twice.', e.preparation || [], prepRow, 'Add a preparation line')}
        ${pdRows(`lcadapt${i}`, 'Adaptation (per year)', 'Changeovers, new variants, recalibration or retraining: how often, and the cost or hours each time.', e.adaptation || [], adaptRow, 'Add an adaptation line')}
        <fieldset class="q-f"><legend>Execution</legend><p class="q-hint">Model, token or compute charges per attempt become a yearly amount only with attempts per year. Attempts per accepted unit is measured or a labelled assumption, never a benchmark pass@k. Assistance, resets and recovery are referenced from the support breakdown, never charged again.</p><div class="pl-grid2">
          <label>Model charge per attempt (${esc(cur)}) <input type="number" min="0" step="any" data-x="model_charge_per_attempt" value="${x.model_charge_per_attempt ?? ''}"></label>
          <label>Charge already held in <select data-x="charge_maps_to">${pdOpts(T(f.execution_targets), x.charge_maps_to || '', 'Not set')}</select></label>
          <label>Charge basis <select data-x="charge_basis">${pdOpts(f.bases.map((k) => [k, human(k)]), x.charge_basis, 'Not set')}</select></label>
          <label>Charge source <input type="text" maxlength="500" data-x="charge_source" value="${esc(x.charge_source || '')}"></label>
          <label>Attempts per year <input type="number" min="0" step="any" data-x="apy" value="${x.attempts_per_year?.value ?? ''}"></label>
          <label>Attempts per year: basis <select data-x="apy_basis">${pdOpts(f.attempt_bases.map((k) => [k, human(k)]), x.attempts_per_year?.basis || 'user_assumption')}</select></label>
          <label>Attempts per year: source <input type="text" maxlength="500" data-x="apy_source" value="${esc(x.attempts_per_year?.source || '')}"></label>
          <label>Attempts per accepted unit <input type="number" min="1" step="any" data-x="apa" value="${x.attempts_per_accepted?.value ?? ''}"></label>
          <label>Attempts per accepted unit: basis <select data-x="apa_basis">${pdOpts(f.attempt_bases.map((k) => [k, human(k)]), x.attempts_per_accepted?.basis || 'user_assumption')}</select></label>
          <label>Attempts per accepted unit: source <input type="text" maxlength="500" data-x="apa_source" value="${esc(x.attempts_per_accepted?.source || '')}"></label>
          <label>Cycle time per attempt (s) <input type="number" min="0" step="any" data-x="cycle_seconds_per_attempt" value="${x.cycle_seconds_per_attempt ?? ''}"></label></div>
          ${refs.length ? `<fieldset class="q-multi"><legend>Retained assistance, resets and recovery (from the support breakdown)</legend>${refs.map(([id, l]) => `<label><input type="checkbox" data-x-ref value="${esc(id)}"${(x.assistance_refs || []).includes(id) ? ' checked' : ''}> ${esc(l)}</label>`).join('')}</fieldset>` : ivNote}
        </fieldset></details>`;
    };
    // Entries for scenario positions the file no longer has are kept as they are (not editable here, never dropped).
    const orphan = [...entries.keys()].filter((i) => i >= scen.length);
    const orphanNote = orphan.length ? `<p class="lbl" data-lc-orphans="${esc(JSON.stringify(orphan))}">Lifecycle costs are kept for scenario position${orphan.length > 1 ? 's' : ''} ${orphan.map((i) => i + 1).join(', ')}, which the scenario inputs no longer have. Add the scenario back to edit ${orphan.length > 1 ? 'them' : 'it'}.</p>` : '';
    return `<fieldset class="q-f pl-lcs" data-lifecycle><legend>${esc(f.label)}</legend>${orphanNote}<p class="q-hint">Optional. A subtotal of preparation, adaptation and execution costs per accepted unit, shown only when everything it needs is known. The scenario results stay the totals.</p>${scen.length ? scen.map(block).join('') : '<p class="lbl">Enter the scenario inputs first.</p>'}</fieldset>`;
  }
  // stored: the saved value, so entries of scenario positions without an editor block are kept unchanged.
  function plCollectLifecycle(box, stored) {
    const out = [];
    const shown = new Set([...box.querySelectorAll('[data-lc-index]')].map((d) => Number(d.dataset.lcIndex)));
    for (const d of box.querySelectorAll('[data-lc-index]')) {
      if (!d.querySelector('[data-lc-on]')?.checked) continue;
      const i = Number(d.dataset.lcIndex);
      const used = new Set();
      const lines = (sel, numKeys, textKeys) => [...d.querySelectorAll(sel)].map((r) => {
        const g = (k) => r.querySelector(`[data-l="${k}"]`)?.value.trim() ?? '';
        let id = r.dataset.id || '';
        if (!/^[a-z0-9_]{1,24}$/.test(id) || used.has(id)) { let n = 1; while (used.has('l' + n)) n += 1; id = 'l' + n; r.dataset.id = id; }
        used.add(id);
        const c = { id };
        for (const k of numKeys) if (g(k) !== '') c[k] = Number(g(k));
        for (const k of textKeys) if (g(k)) c[k] = g(k);
        return c;
      });
      const preparation = lines('.pl-lc-prep', ['amount', 'hours'], ['label', 'kind', 'maps_to', 'basis', 'source', 'date', 'same_as_intervention_component']);
      const adaptation = lines('.pl-lc-adapt', ['events_per_year', 'amount_per_event', 'hours_per_event'], ['label', 'kind', 'maps_to', 'basis', 'source', 'date']);
      const xv = (k) => d.querySelector(`[data-x="${k}"]`)?.value.trim() ?? '';
      const execution = {};
      if (xv('model_charge_per_attempt') !== '') execution.model_charge_per_attempt = Number(xv('model_charge_per_attempt'));
      for (const k of ['charge_maps_to', 'charge_basis', 'charge_source']) if (xv(k)) execution[k] = xv(k);
      if (xv('apy') !== '') execution.attempts_per_year = { value: Number(xv('apy')), basis: xv('apy_basis') || 'user_assumption', ...(xv('apy_source') ? { source: xv('apy_source') } : {}) };
      if (xv('apa') !== '') execution.attempts_per_accepted = { value: Number(xv('apa')), basis: xv('apa_basis') || 'user_assumption', ...(xv('apa_source') ? { source: xv('apa_source') } : {}) };
      if (xv('cycle_seconds_per_attempt') !== '') execution.cycle_seconds_per_attempt = Number(xv('cycle_seconds_per_attempt'));
      const refs = [...d.querySelectorAll('[data-x-ref]:checked')].map((c) => c.value);
      if (refs.length) execution.assistance_refs = refs;
      const none = [...d.querySelectorAll('[data-lc-none]:checked')].map((c) => c.value);
      out.push({ scenario_index: i, preparation, adaptation, execution, ...(none.length ? { declared_none: none } : {}) });
    }
    for (const e of stored?.scenarios || []) if (!shown.has(e.scenario_index)) out.push(e);
    out.sort((a, b) => a.scenario_index - b.scenario_index);
    return out.length ? { scenarios: out } : undefined;
  }
  function plLifecycleOutHtml(item) {
    const a = item?.lifecycle_analysis;
    if (!a) return '';
    if (!a.scenarios) return `<h4>Lifecycle costs</h4><p><b>Not estimable.</b> ${esc(a.reason || '')}</p>`;
    const val = (v, u) => (v === null || v === undefined ? 'not estimable' : `${pdNum(v)} ${esc(u)}`);
    let h = `<h4>Lifecycle costs</h4><p class="rel-note">${esc(a.label)}</p>`;
    for (const s of a.scenarios) {
      if (!s.categories) { h += `<p><b>Not estimable.</b> ${esc(s.reason || '')}</p>`; continue; }
      const c = s.categories;
      h += `<h5>${esc(s.scenario_label || 'Scenario ' + (s.scenario_index + 1))}</h5><dl class="db-kv">
        <dt>Preparation, once</dt><dd>${c.preparation.state === 'not_provided' ? 'not provided' : c.preparation.state === 'declared_none' ? 'none (declared)' : ''} ${val(c.preparation.once_known, s.currency)}${c.preparation.lines.some((l) => l.amount_once === null) ? ' (some lines unknown)' : ''}; ${pdNum(c.preparation.hours_once)} h</dd>
        <dt>Adaptation, per year</dt><dd>${c.adaptation.state === 'not_provided' ? 'not provided' : c.adaptation.state === 'declared_none' ? 'none (declared)' : ''} ${val(c.adaptation.annual_known, s.currency + '/year')}${c.adaptation.lines.some((l) => l.annual === null) ? ' (some lines unknown)' : ''}; ${pdNum(c.adaptation.hours_per_year)} h/year</dd>
        <dt>Execution charges, per year</dt><dd>${c.execution.state === 'not_provided' ? 'not provided' : c.execution.state === 'declared_none' ? 'none (declared)' : ''} ${val(c.execution.annual, s.currency + '/year')}</dd>
        ${c.execution.seconds_per_accepted !== null ? `<dt>Execution time per accepted unit</dt><dd>${pdNum(c.execution.seconds_per_accepted)} s</dd>` : ''}
        <dt>Lifecycle subtotal</dt><dd>${s.subtotal.status === 'ok' ? `<b>${val(s.subtotal.value, s.subtotal.unit)}</b>` : `<b>Not estimable.</b> Partial (known lines only): ${val(s.subtotal.partial?.annual_known, s.subtotal.partial?.unit || '')}`}</dd>
        <dt>Scenario total per accepted task</dt><dd>${s.core_totals.total_cost_per_accepted_task.status === 'ok' ? `${pdNum(s.core_totals.total_cost_per_accepted_task.value)} ${esc(s.currency)}` : 'not estimable'} <span class="lbl">${esc(s.core_totals.note)}</span></dd></dl>`;
      if (c.execution.yield_note) h += `<p class="lbl">${esc(c.execution.yield_note)}</p>`;
      if (s.subtotal.status !== 'ok') h += `<ul class="lbl">${[...(s.subtotal.missing || []).map((m) => `Missing: ${m}`), ...(s.subtotal.blockers || [])].map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
      if (s.mapping.length) h += `<details><summary>How the lines relate to the scenario inputs (${s.mapping.length})</summary><ul>${s.mapping.map((m) => `<li><b>${esc(m.label)}</b>: ${esc(m.note)}</li>`).join('')}</ul></details>`;
      if (s.outside_core_totals.length) h += `<p class="lbl">Not in the scenario totals: ${s.outside_core_totals.map((o) => esc(o.label || o.line)).join(', ')}.</p>`;
      if (c.execution.retained_assistance.length) h += `<p class="lbl">Assistance counted once in the support input: ${c.execution.retained_assistance.map((r) => esc(r.label || r.component_id)).join(', ')}.</p>`;
      h += `<p class="lbl">${esc(s.period || '')} ${esc(s.tax)} ${esc(s.hours_note)}</p>`;
    }
    if (a.side_by_side) h += `<h5>Side by side</h5><p class="rel-note">${esc(a.side_by_side.note)}</p><div class="pl-tbl-wrap"><table class="pl-tbl"><thead><tr><th scope="col">Category</th>${a.scenarios.map((s) => `<th scope="col">${esc(s.scenario_label || 'Scenario ' + (s.scenario_index + 1))}</th>`).join('')}</tr></thead><tbody>${a.side_by_side.rows.map((r) => `<tr><th scope="row">${esc(human(r.category))}</th>${r.values.map((v) => `<td>${v.state === 'not_provided' ? 'not provided' : v.value === null ? 'not estimable' : pdNum(v.value)}${v.state === 'declared_none' ? ' (declared none)' : ''}${v.value !== null && !v.complete ? ' (partial)' : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    return h;
  }
  function plAnalysisHtml(item) {
    const checks = item?.scenario_checks || [];
    const a = item?.intervention_analysis;
    const prov = item?.provenance;
    const lc = plLifecycleOutHtml(item);
    if (lc) return `${a || prov || checks.length ? plAnalysisHtml({ ...item, lifecycle_analysis: null }) : ''}<div class="pl-iv-out">${lc}</div>`;
    let h = '';
    if (prov) h += `<div class="notice"><p><b>Created from a proposal</b> based on “${esc(prov.derived_from_title || prov.derived_from)}” (kept as it was). Mapped inputs:</p><ul>${(prov.mapping || []).map((m) => `<li>${esc(m.label)}: ${pdNum(m.from)} → ${pdNum(m.to)} ${esc(m.unit)} · ${esc(human(m.basis))}${pdSourceText(m)}</li>`).join('')}</ul>${prov.rejected?.length ? `<p class="lbl">Not used: ${prov.rejected.map((r) => esc(`${r.parameter || '?'} (${r.reason})`)).join('; ')}</p>` : ''}</div>`;
    if (checks.length) h += `<div class="notice error">${checks.map((c) => `<p>${esc(typeof c === 'string' ? c : c.message || human(c.problem || ''))}</p>`).join('')}</div>`;
    if (!a) return h ? `<div class="pl-iv-out">${h}</div>` : '';
    h += `<h4>Intervention analysis</h4><p class="rel-note">${esc(a.label || '')}</p>`;
    if (a.status !== 'ok' && a.status !== 'no_target') h += `<p><b>Not estimable.</b> ${esc(a.reason || '')}${a.missing?.length ? ` Missing: ${a.missing.map(esc).join(', ')}.` : ''}</p>`;
    const b = a.support_breakdown;
    if (b) {
      h += `<h5>Support breakdown</h5><p>${b.total.status === 'ok' ? `Total steady support: <b>${pdNum(b.total.hours_per_unit, 6)} h per accepted unit</b> (${b.total.parts.map((p) => esc(`${p.id}: ${p.formula}`)).join(' + ')}).` : `Total not estimable: missing ${(b.total.missing || []).map(esc).join(', ')}.`}</p><p class="${b.state === 'applied' ? '' : 'warn'}">${esc(b.message)}</p>`;
      if (b.total.status === 'ok' && b.state !== 'applied') h += `<p><button type="button" class="btn" data-apply-bd>Apply the breakdown to this scenario, once</button></p>`;
      if (b.installation) h += `<h5>Installation (once, not recurring)</h5><ul>${b.installation.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>${b.installation.missing.length ? `<p class="lbl">Missing: ${b.installation.missing.map(esc).join(', ')}</p>` : ''}`;
    }
    if (a.queue) h += `<h5>Intervention load</h5>${a.queue.status === 'ok' ? `<p>Average load ${pdNum(a.queue.load_operators, 3)} people for ${pdNum(a.queue.concurrent_operators)} available: rho = ${pdNum(a.queue.rho, 3)}. ${esc(a.queue.note)}</p>` : `<p>Not estimable: missing ${(a.queue.missing || []).map(esc).join(', ')}.</p>`}<p class="rel-note">${esc(a.queue.label)}</p>`;
    if (a.status === 'no_target') h += `<p class="lbl">${esc(a.reason)}</p>`;
    // Unknown is neither met nor unmet: the outcome is shown only for a finite current value with a met or unmet result.
    if (a.target) h += `<h5>Target</h5><p>${esc(a.target.label)} ${a.target.comparison === 'at_most' ? 'at most' : 'at least'} ${pdNum(a.target.value)} ${esc(a.target.unit)}. ${Number.isFinite(a.target.current) && typeof a.target.met === 'boolean' ? `In this scenario: <b>${pdNum(a.target.current)}</b> (${a.target.met ? 'met' : 'not met'}).` : '<b>Not estimable in this scenario</b>: neither met nor unmet until the missing inputs are entered.'}</p>`;
    if (a.sensitivity) h += `<h5>Conditional local sensitivity</h5><p class="rel-note">${esc(a.sensitivity.label)}</p>${a.sensitivity.ranked.length ? `<div class="pl-tbl-wrap"><table class="pl-tbl"><thead><tr><th scope="col">Input</th><th scope="col">Entered</th><th scope="col">Range tested</th><th scope="col">Target at the ends</th></tr></thead><tbody>${a.sensitivity.ranked.slice(0, 10).map((r) => `<tr><th scope="row">${esc(r.label)}</th><td>${pdNum(r.value)} ${esc(r.unit)}</td><td>${pdNum(r.low)} to ${pdNum(r.high)}${r.clipped ? ' (limited by the valid range)' : ''}</td><td>${pdNum(r.output_low)} / ${pdNum(r.output_high)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="lbl">No eligible input changes the target locally.</p>'}${a.sensitivity.excluded.length ? `<details><summary>Inputs not varied (${a.sensitivity.excluded.length})</summary><ul>${a.sensitivity.excluded.map((x) => `<li>${esc(x.parameter)}: ${esc(x.reason)}</li>`).join('')}</ul></details>` : ''}`;
    if (a.threshold) { const t = a.threshold; h += `<h5>Threshold</h5><p>${t.status === 'ok' ? esc(t.statement) : `<b>${esc(human(t.status))}.</b> ${esc(t.reason || '')}`}</p>${t.domain ? `<p class="lbl">Searched ${esc(t.label || t.parameter)} from ${pdNum(t.domain.low)} to ${pdNum(t.domain.high)} ${esc(t.domain.unit)} (${esc(t.domain.basis)}). ${esc(t.assumptions || '')}</p>` : ''}`; }
    return `<div class="pl-iv-out">${h}</div>`;
  }
  // A proposal from pilot observations: preview (no write), then create a new draft scenario. The reviewed one is kept.
  function plProposalHtml(item) {
    if (!item?.data?.economics) return '';
    const cur = item.data.economics.currency;
    const iv = item.data.intervention || {};
    const comps = (iv.breakdown?.components || []).filter((c) => c.phase === 'steady');
    // Pages and the Worker roll out independently and a session may keep an older model: without the intervention
    // descriptor there is no proposal editor (nothing is assumed in the browser) and the scenario opens as before.
    const U = PL.model.kinds.scenario?.fields?.find((x) => x.id === 'intervention')?.component_units;
    if (!U || !Array.isArray(PL.model.economics?.scenario_fields)) return '';
    const params = comps.flatMap((c) => (c.mode === 'per_unit' ? ['minutes_per_accepted_unit'] : ['events_per_100_accepted', 'minutes_per_event']).map((k) => [`breakdown.${c.id}.${k}`, `${c.label || c.kind}: ${U[k]}`, U[k]]))
      .concat(PL.model.economics.scenario_fields.map((s) => [`scenario.${s.path}`, s.label, s.unit.replace(/\bC\b/, cur)]));
    const tests = (PL.view.procurement?.tests || []).filter((t) => !t.archived_at && ['performed', 'accepted', 'failed', 'vendor_claim'].includes(t.data?.status) && typeof t.data?.result_value === 'number');
    const assumptions = plItems('assumption').filter((a) => Number.isFinite(Number(String(a.data.value ?? '').replace(',', '.'))) && String(a.data.value ?? '').trim() !== '');
    const sources = [['manual', 'Entered here (label it)']].concat(assumptions.map((a) => [`assumption:${a.id}`, `Assumption: ${plTitle(a)} = ${a.data.value}`]), tests.map((t) => [`procurement_test:${t.id}`, `${t.data.status === 'failed' ? 'Failed test' : 'Test result'}: ${t.data.title} = ${t.data.result_value}`]));
    const row = () => `<div class="pl-row pl-obs-row" role="group" aria-label="Observation"><label>Scenario input <select data-o="parameter">${params.map(([k, l, u]) => `<option value="${esc(k)}" data-unit="${esc(u)}">${esc(l)} (${esc(u)})</option>`).join('')}</select></label><label>Observed value <input type="number" step="any" data-o="value"></label><label>Source <select data-o="source">${pdOpts(sources, 'manual')}</select></label><label>Label (for an entered value) <input type="text" maxlength="500" data-o="label" placeholder="Pilot week 2, shift log"></label><label>Date <input type="date" data-o="date"></label><button type="button" class="btn ghost" data-rows-del>Remove</button></div>`;
    return `<details class="pl-prop"><summary>Propose an update from pilot observations</summary><p class="q-hint">Map measured or quoted values to scenario inputs in the same unit (no conversion). A value from an assumption or a supplier test must be that record's value. The preview writes nothing; creating the proposal makes a new draft scenario and keeps this one unchanged.</p><form class="pl-prop-form" novalidate><div data-rows="obs"><div class="pl-rows">${row()}</div><button type="button" class="btn ghost" data-rows-add>Add an observation</button><template>${row()}</template></div><div class="row"><button type="submit" class="btn ghost">Preview the proposal</button></div></form><div class="pl-prop-out" aria-live="polite"></div></details>`;
  }
  function plProposalObservations(form) {
    return [...form.querySelectorAll('.pl-obs-row')].map((r) => {
      const g = (k) => r.querySelector(`[data-o="${k}"]`);
      const sel = g('parameter');
      const v = g('value').value.trim();
      if (v === '') return null;
      const [kind, id] = g('source').value.split(':');
      const source = kind === 'manual' ? { kind, label: g('label').value.trim(), ...(g('date').value ? { date: g('date').value } : {}) } : { kind, id };
      return { parameter: sel.value, value: Number(v), unit: sel.selectedOptions[0]?.dataset.unit || '', source };
    }).filter(Boolean);
  }
  // The source of a mapped value, with a failed test's outcome kept visible: measured, not accepted, validates nothing.
  function pdSourceText(m) {
    const s = m.source || {};
    const fail = s.status === 'failed' ? ` · test failed${s.acceptance?.comparison && Number.isFinite(s.acceptance?.target) ? ` (acceptance: ${s.acceptance.comparison === 'at_most' ? 'at most' : s.acceptance.comparison === 'at_least' ? 'at least' : 'equal to'} ${pdNum(s.acceptance.target)})` : ''}; the measured value is used, the requirement stays unmet` : '';
    return `${s.label ? ' · ' + esc(s.label) : ''}${s.date ? ' · ' + esc(s.date) : ''}${fail ? `<span class="pd-failed">${esc(fail)}</span>` : ''}`;
  }
  function plProposalResult(p) {
    if (p.status !== 'ok') return `<p><b>Not estimable.</b> ${esc(p.reason || '')}${p.question ? ' ' + esc(p.question) : ''}</p>${(p.rejected || []).length ? `<p class="lbl">Not used: ${p.rejected.map((r) => esc(`${r.parameter || '?'} (${r.reason})`)).join('; ')}</p>` : ''}`;
    const outs = ['robot_cost_per_accepted_task', 'total_cost_per_accepted_task', 'annual_net_cash', 'net_cash_over_horizon'];
    const show = (o) => (!o ? '·' : o.status === 'ok' ? pdNum(o.value, 2) : 'not estimable');
    return `<p class="rel-note">${esc(p.label)}</p><ul>${p.mapping.map((m) => `<li>${esc(m.label)}: ${pdNum(m.from)} → <b>${pdNum(m.to)}</b> ${esc(m.unit)} · ${esc(human(m.basis))}${pdSourceText(m)}</li>`).join('')}</ul>${p.rejected.length ? `<p class="lbl">Not used: ${p.rejected.map((r) => esc(`${r.parameter || '?'} (${r.reason})`)).join('; ')}</p>` : ''}<div class="pl-tbl-wrap"><table class="pl-tbl"><thead><tr><th scope="col">Output</th><th scope="col">Now</th><th scope="col">With the proposal</th></tr></thead><tbody>${outs.map((k) => `<tr><th scope="row">${esc(human(k))}</th><td>${show(p.before?.[k])}</td><td>${show(p.after?.[k])}</td></tr>`).join('')}</tbody></table></div><p><button type="button" class="btn" data-prop-accept>Create a draft scenario from this proposal</button></p>`;
  }
  // Wires the scenario editor's analysis actions (apply the breakdown once; preview and accept a proposal). The editor
  // dialog is reused across records, so every listener lives only as long as this opening (signal) and every action
  // checks, after each wait, that the same case and the same scenario are still open: one action affects exactly the
  // scenario on screen. A proposal can be accepted only as previewed: the accepted observations are the preview's own
  // snapshot, and any change to the observations or to the scenario afterwards withdraws the button until a new preview.
  function plWireScenario(dlg, item, caseId, form, kind, signal) {
    const on = (type, fn) => dlg.addEventListener(type, fn, { signal });
    const here = () => !signal.aborted && dlg.open && PL.open === item.id && dlg.dataset.case === caseId && plActive(caseId);
    const P = { snapshot: null, revision: null, busy: false, seq: 0 };
    const withdraw = (why) => {
      P.seq += 1; P.snapshot = null;
      const out = dlg.querySelector('.pl-prop-out');
      if (out && out.textContent.trim()) out.innerHTML = `<p class="lbl">${esc(why)} Preview again to see the new mapping before creating a draft.</p>`;
    };
    const redraw = (it) => {
      form.innerHTML = plFormHtml(kind, it);
      dlg.querySelector('.pl-econ-out')?.remove();
      form.insertAdjacentHTML('afterend', plScenarioResults(it));
    };
    // Any edit of the observations, or of the scenario itself, makes an earlier preview obsolete.
    on('input', (e) => { if (e.target.closest('.pl-prop-form')) withdraw('The observations changed after the preview.'); else if (form.contains(e.target)) withdraw('The scenario changed after the preview.'); });
    on('change', (e) => { if (e.target.closest('.pl-prop-form')) withdraw('The observations changed after the preview.'); else if (form.contains(e.target)) withdraw('The scenario changed after the preview.'); });
    on('click', async (e) => {
      const apply = e.target.closest('[data-apply-bd]');
      if (apply) {
        apply.disabled = true;
        await plFlush();
        if (!here()) return;
        const r = await plSend(caseId, `/scenarios/${item.id}/apply-breakdown`, {});
        if (!here()) return;
        if (r.status === 200 && r.data.item) { withdraw('The scenario changed after the preview.'); redraw(r.data.item); notice(`Breakdown applied once: support input ${pdNum(r.data.applied.from, 6)} → ${pdNum(r.data.applied.to, 6)} h per accepted unit.`); }
        else { apply.disabled = false; notice('Not applied: ' + ((r.data.problems || []).map((p) => p.field).join(', ') || r.data.error || 'check the breakdown'), true); }
        return;
      }
      const accept = e.target.closest('[data-prop-accept]');
      if (!accept || P.busy) return;
      const snap = P.snapshot, seq = P.seq;
      if (!snap || plCase(caseId).revision !== P.revision) { withdraw('The scenario changed after the preview.'); return; }
      if (!confirm('Create a new draft scenario with the values shown in this preview? This scenario stays as it is.')) return;
      if (!here() || seq !== P.seq) return;
      P.busy = true; accept.disabled = true;
      await plFlush();
      if (!here() || seq !== P.seq || plCase(caseId).revision !== P.revision) { P.busy = false; withdraw('The scenario changed after the preview.'); return; }
      const r = await plSend(caseId, `/scenarios/${item.id}/proposal/accept`, { observations: snap });
      P.busy = false;
      if (!here()) return;
      if (r.status === 201) { plCloseDlg(true); const g = plGuard(caseId); if ((await plLoad(caseId, g)).applied) { await plRenderTab(); plEdit('scenario', r.data.item_id, null, caseId); } }
      else { accept.disabled = false; notice('Not created: ' + (r.data.question || r.data.proposal?.reason || human(r.data.error || 'check the observations')), true); }
    });
    on('submit', async (e) => {
      const pf = e.target.closest('.pl-prop-form');
      if (!pf) return;
      e.preventDefault();
      const obs = plProposalObservations(pf);
      const seq = (P.seq += 1);
      P.snapshot = null;
      await plFlush();
      if (!here() || seq !== P.seq) return;
      const revision = plCase(caseId).revision;
      const out = dlg.querySelector('.pl-prop-out');
      out.innerHTML = '<p class="lbl">Preparing the preview…</p>';
      const r = await api(`/v1/planner/cases/${caseId}/scenarios/${item.id}/proposal`, { method: 'POST', body: { observations: obs } });
      // A late answer for an earlier preview, another scenario or another case is dropped.
      if (!here() || seq !== P.seq) return;
      if (r.status === 200 && r.data.status === 'ok') { P.snapshot = obs; P.revision = revision; }
      out.innerHTML = r.status === 200 ? plProposalResult(r.data) : `<p class="q-err">${esc(r.data.question || PL_PROBLEM[r.data.error] || human(r.data.error || 'not available'))}</p>`;
    });
  }

  // The applicability comparison of one task (and option) with one published case. A tab of the case, not in the nav.
  function pdQuery() { const q = new URLSearchParams((location.hash.split('?')[1] || '')); return { task: q.get('task') || '', option: q.get('option') || '', dep: q.get('dep') || '', result: q.get('result') || '' }; }
  async function plCompareTabHtml() {
    const q = pdQuery();
    const tasks = plItems('task'), options = plItems('option');
    const form = `<form id="pd-cmp-pick" class="pl-form pl-grid2"><label>Task <select name="task" required>${pdOpts(tasks.map((t) => [t.id, plTitle(t)]), q.task, 'Choose a task')}</select></label><label>Option <select name="option">${pdOpts(options.map((o) => [o.id, plTitle(o) + (o.data.configuration ? ` (${o.data.configuration})` : '')]), q.option, 'No option yet')}</select></label><label>Published case <input name="dep" type="text" maxlength="84" required pattern="dep_[a-z0-9_]{1,80}" placeholder="dep_…" value="${esc(q.dep)}"></label><div class="row"><button class="btn" type="submit">Compare</button></div></form>${tasks.length ? '' : `<p><a href="${plUrl('tasks')}">Add a task first</a>.</p>`}<p class="lbl">The case identifier is on each case of <a href="#deployments">Deployments</a> (“Compare with your project”).</p>`;
    if (!q.task || !q.dep) return `<h3>Compare with a published deployment</h3>${form}`;
    const r = await api(`/v1/planner/cases/${PL.id}/compare?task=${encodeURIComponent(q.task)}&deployment=${encodeURIComponent(q.dep)}${q.option ? '&option=' + encodeURIComponent(q.option) : ''}`);
    if (r.status !== 200) return `<h3>Compare with a published deployment</h3>${form}<p class="q-err">${esc(r.data.error === 'deployment_not_found' ? 'No published case has this identifier.' : PL_PROBLEM[r.data.error] || human(r.data.error || 'not available'))}</p>`;
    PL.cmp = { ...r.data, query: q };
    return `<h3>Compare with a published deployment</h3>${form}${pdComparisonHtml(r.data)}`;
  }
  function pdEvidence(list) { return list.map((x) => `<li><span class="lbl">${esc(human(x.field))} · ${esc(x.record_id)}</span> ${esc(String(x.value))}</li>`).join(''); }
  function pdComparisonHtml(v) {
    const d = v.deployment;
    const saved = v.saved_comparison_id;
    const stored = saved ? (pdItem(v.task.id)?.evidence_comparisons || []).find((c) => c.id === saved) : null;
    const scope = v.operational_scope;
    const scopeHtml = scope?.steps ? `<h4>Operational scope of the case</h4><ul>${scope.steps.map((s) => `<li><b>${esc(s.label)}</b>: ${esc(s.status_label)}${s.entries.map((e) => `<br><span class="lbl">${esc(e.responsibility_label)} · ${esc(e.attribution_label)}</span> ${esc(e.statement)}${e.conditions ? ` <span class="lbl">Conditions:</span> ${esc(e.conditions)}` : ''} <span class="lbl">Limitations:</span> ${esc(e.limitations)} ${pdScopeSource(e.source_url)} (${esc(e.source_locator)})`).join('')}</li>`).join('')}</ul><p class="rel-note">${esc(scope.note)}</p>` : `<p class="notice">${esc(scope?.note || '')}</p>`;
    const dims = v.dimensions.map((x) => {
      const ev = x.evidence;
      const canAssess = !['robot', 'operational_status'].includes(x.id) && (x.state === 'to_review' || x.state.startsWith('assessed_'));
      const sug = x.suggestion && saved ? `<p class="row"><button type="button" class="btn ghost" data-sug="${esc(x.id)}" data-type="question">Add as an open question</button>${x.suggestion.test ? `<button type="button" class="btn ghost" data-sug="${esc(x.id)}" data-type="requirement">Add as a pilot test requirement</button>` : ''}</p>` : x.suggestion ? '<p class="lbl">Save the comparison to turn this into a question or a pilot test.</p>' : '';
      return `<li class="panel pd-dim" data-dim="${esc(x.id)}"><h5>${esc(x.label)} · <span class="state">${esc(x.state_label)}</span></h5>${x.explanation ? `<p>${esc(x.explanation)}</p>` : ''}
        <div class="pl-grid2"><div><span class="lbl">Your project</span><p>${x.project.value ? esc(x.project.value) : '<span class="lbl">Not stated</span>'}</p></div><div><span class="lbl">Published case</span>${ev.public.length || (ev.paid || []).length || (ev.scope || []).length ? `<ul>${pdEvidence(ev.public)}${pdEvidence(ev.paid || [])}${(ev.scope || []).map((s) => `<li><span class="lbl">${esc(s.label)}</span> ${esc(s.status_label)}${s.entries.map((e) => ': ' + esc(e.statement)).join(' ')}</li>`).join('')}</ul>` : `<p class="lbl">${ev.access === 'subscription_required' ? 'Detail not sent by the server right now.' : 'Not documented.'}</p>`}</div></div>
        ${canAssess ? `<div class="pl-grid2"><label>Your assessment <select data-assess="${esc(x.id)}">${pdOpts([['similar', 'Similar'], ['partly', 'Partly similar'], ['different', 'Different'], ['unknown', 'Unknown']], x.assessment?.value, 'Not assessed')}</select></label><label>Note <input type="text" maxlength="1000" data-assess-note="${esc(x.id)}" value="${esc(x.assessment?.note || '')}"></label></div>` : ''}
        ${x.suggestion ? `<details><summary>Suggested question and test</summary><p>${esc(x.suggestion.question || '')}</p>${x.suggestion.test ? `<p><span class="lbl">Pilot test:</span> ${esc(x.suggestion.test)}</p>` : ''}</details>${sug}` : ''}
        ${x.assessment?.created_items?.length ? `<p class="lbl">Created from this: ${x.assessment.created_items.map((c) => esc(`${c.kind} ${plTitle(pdItem(c.id) || { data: { title: c.id } })}`)).join(', ')}</p>` : ''}</li>`;
    }).join('');
    return `<section class="pd-cmp" aria-label="Comparison"><h4>${esc(d.organization_name || d.deployment_id)} · ${esc([d.manufacturer, d.robot_model, d.robot_version].filter(Boolean).join(' '))}</h4>
      <p class="lbl">${esc(d.deployment_id)} · ${v.evidence_access === 'public' ? 'public evidence only' : 'complete evidence'} · latest source ${esc(d.latest_source_publication || 'date not recorded')}${stored ? ` · saved, ${stored.state === 'stale' ? 'needs refresh (' + esc(stored.stale_reasons.map(human).join(', ')) + ')' : 'current'}` : ''}</p>
      <ul>${d.records.map((r) => `<li>${esc(r.record_id)} · ${r.source_url ? `<a href="${esc(r.source_url)}" target="_blank" rel="noopener noreferrer">${esc(r.source_publisher || 'Source')}</a>` : esc(r.source_publisher || 'Source')} · ${esc(r.publication_date || 'date not recorded')}${r.operational_status ? ' · ' + esc(r.operational_status) : ''}</li>`).join('')}</ul>
      <div class="notice"><p><b>${esc(v.applicability.statement)}</b></p><p class="rel-note">${esc(v.note)} The comparison does not validate any requirement of this project.</p></div>
      ${scopeHtml}<ol class="pd-dims">${dims}</ol>
      <div class="row"><button type="button" class="btn" data-cmp-save>${saved ? 'Save assessments and refresh' : 'Save this comparison'}</button>${saved ? '<button type="button" class="btn ghost" data-cmp-del>Remove the saved comparison</button>' : ''}</div></section>`;
  }
  function plWireCompare(panel, caseId) {
    $('pd-cmp-pick')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const dep = f.elements.dep.value.trim();
      if (!/^dep_[a-z0-9_]{1,80}$/.test(dep)) { notice('Enter a published case identifier: it begins with dep_ and is shown on each Deployments case.', true); return; }
      location.hash = plUrl('compare', `?task=${encodeURIComponent(f.elements.task.value)}${f.elements.option.value ? '&option=' + encodeURIComponent(f.elements.option.value) : ''}&dep=${encodeURIComponent(dep)}`);
    });
    const cmp = PL.cmp;
    if (!cmp || !panel.querySelector('.pd-cmp')) return;
    const reload = async (focusSel) => { const g = plGuard(caseId); if ((await plLoad(caseId, g)).applied) { await plRenderTab(); document.querySelector(focusSel)?.focus(); } };
    panel.querySelector('[data-cmp-save]')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      const assessments = {};
      panel.querySelectorAll('[data-assess]').forEach((s) => { const note = panel.querySelector(`[data-assess-note="${s.dataset.assess}"]`)?.value.trim(); assessments[s.dataset.assess] = s.value ? { value: s.value, ...(note ? { note } : {}) } : null; });
      const r = await plSend(caseId, '/comparisons', { task_ref: cmp.task.id, ...(cmp.option ? { option_ref: cmp.option.id } : {}), deployment_id: cmp.deployment.deployment_id, ...(cmp.saved_comparison_id ? { comparison_id: cmp.saved_comparison_id } : {}), assessments });
      if (r.status === 200) { notice('Comparison saved with your assessments. It records the published sources it was made against.'); await reload('[data-cmp-save]'); }
      else { e.target.disabled = false; notice('Not saved: ' + human(r.data.error || 'check the comparison'), true); }
    });
    panel.querySelector('[data-cmp-del]')?.addEventListener('click', async () => {
      if (!confirm('Remove the saved comparison and its assessments? Questions and requirements created from it stay.')) return;
      const r = await plSend(caseId, `/comparisons/${cmp.saved_comparison_id}/delete`, { task_ref: cmp.task.id });
      if (r.status === 200) await reload('#pd-cmp-pick select');
    });
    panel.querySelectorAll('[data-sug]').forEach((b) => b.addEventListener('click', async () => {
      const x = cmp.dimensions.find((d) => d.id === b.dataset.sug);
      const text = b.dataset.type === 'question' ? x.suggestion.question : x.suggestion.test;
      if (!confirm(`Create an open ${b.dataset.type === 'question' ? 'question' : 'requirement with this pilot test'}?\n\n${text}\n\nNothing is marked validated.`)) return;
      b.disabled = true;
      const r = await plSend(caseId, `/comparisons/${cmp.saved_comparison_id}/suggestions`, { task_ref: cmp.task.id, dimension: x.id, type: b.dataset.type });
      if (r.status === 200) { notice(`Added as an open ${b.dataset.type}.`); await reload(`[data-dim="${x.id}"] [data-sug]`); }
      else { b.disabled = false; notice('Not added: ' + human(r.data.error || 'try again'), true); }
    }));
  }
  // #planner/compare/<deployment>: the deep link from a Deployments case. Choose one of your cases; nothing is created.
  async function plCompareChooser(dep, t) {
    const r = await api('/v1/planner/cases');
    if (stale(t)) return;
    loaded();
    const cases = r.status === 200 ? r.data.cases.filter((c) => !c.archived) : [];
    $('db-panel').innerHTML = `<h2 id="db-title">Compare ${esc(dep)} with your project</h2><p>Choose the case and then the task (and option) to compare. The comparison lists similarities, differences and unknowns with their sources; it has no score and validates nothing.</p>${cases.length ? `<ul class="pl-cases">${cases.map((c) => `<li class="panel"><a href="#planner/${esc(c.id)}/compare?dep=${encodeURIComponent(dep)}">${esc(c.name)}</a></li>`).join('')}</ul>` : '<p class="db-empty">No open case yet. <a href="#planner">Create one</a>, describe the task, then come back to this case.</p>'}`;
  }
  // ---- Acceptance-trial drafts (WH-EVAL3) ------------------------------------------------------------------------------
  // A private draft per task, from a published benchmark result. The server resolves and freezes the reference; the
  // owner's fields (threshold, conditions, notes) are never filled from the source. Nothing here accepts a task.
  const PAT_STATUS = { unchanged: 'Reference unchanged', changed: 'Published result changed', withdrawn: 'Result withdrawn', unavailable: 'Evidence unavailable now' };
  const PAT_ERR = { acceptance_trial_exists: 'This task already has a draft. Edit it below.', result_not_found: 'No published evaluated-configuration result has this identifier.', task_not_found: 'Choose one of this case\'s tasks.', benchmark_evidence_unavailable: 'The published evidence cannot be read right now, so nothing was saved. Try again later.', acceptance_trials_unavailable: 'Acceptance-trial drafts are not available yet.', revision_conflict: 'The case changed meanwhile. It has been reloaded; check and save again.', invalid_data: 'Check these values:', task_removed: 'The task of this draft was removed: the draft can be read, exported or removed, but no longer edited.', planner_entitlement_required: 'Acceptance-trial drafts open with an active Planner.', criterion_history_full: 'This draft has reached its criterion history limit. Start a new draft to keep revising.' };
  const patAmount = (v, unit) => (v === null || v === undefined ? 'not reported' : unit === '%' ? `${v}%` : `${v}${unit ? ' ' + unit : ''}`);
  function patValue(ref) {
    const count = ref.measure_kind === 'full_success' && ref.unit !== '%' && Number.isInteger(ref.n_evals);
    const main = count ? `${ref.value} of ${ref.n_evals}${ref.unit ? ' ' + ref.unit : ''}` : patAmount(ref.value, ref.unit);
    return `${main}${!count && ref.n_evals ? ` (n = ${ref.n_evals})` : ''}`;
  }
  async function patTabHtml() {
    const q = pdQuery();
    const r = await api(`/v1/planner/cases/${PL.id}/acceptance-trials`);
    if (r.status !== 200) return `<p class="q-err">${esc(PAT_ERR[r.data.error] || 'The drafts could not be loaded. Reload to try again.')}</p>`;
    PL.pat = r.data;
    const used = new Set(r.data.trials.map((t) => t.task_item_id));
    const free = plItems('task').filter((t) => !used.has(t.id));
    const start = `<form id="pat-new" class="pl-form pl-grid2"><label>Task <select name="task" required>${pdOpts(free.map((t) => [t.id, plTitle(t)]), q.task, 'Choose a task')}</select></label><label>Published result <input name="result" type="text" maxlength="210" required pattern="res-[a-z0-9-]{1,200}" placeholder="res-…" value="${esc(q.result || '')}"></label><div class="row"><button class="btn" type="submit">Start a draft</button></div></form>${plItems('task').length ? '' : `<p><a href="${plUrl('tasks')}">Add a task first</a>.</p>`}<p class="lbl">Result identifiers are on the <a href="https://whyhumanoid.com/benchmarks/">Robotics Evaluation Atlas</a> result pages (“Plan an acceptance trial”). One draft per task.</p>`;
    const cards = r.data.trials.map((t) => {
      const ref = t.evidence.reference;
      const d = t.data;
      const th = d.threshold || {};
      const status = `<p><span class="state${t.evidence.status === 'unchanged' ? '' : ' warn'}">${esc(PAT_STATUS[t.evidence.status] || t.evidence.status)}</span> <span class="lbl">${esc(t.evidence.note)}${t.evidence.differences?.length ? ` Changed: ${esc(t.evidence.differences.map((x) => human(x.replace(/\./g, ' '))).join(', '))}.` : ''}</span></p>`;
      const sugg = t.suggestions.map((x) => `<li><b>${esc(human(x.field))}</b>: ${esc(typeof x.value === 'object' ? [x.value.stated?.length ? 'stated: ' + x.value.stated.join('; ') : '', x.value.not_established?.length ? 'not established: ' + x.value.not_established.map(human).join(', ') : ''].filter(Boolean).join(' · ') : String(x.value))} <span class="lbl">From ${esc(x.provenance.result_id)} (${esc(x.provenance.fields.join(', '))}). ${esc(x.note)}</span></li>`).join('');
      const ro = t.editable === false;
      const dis = ro ? ' disabled' : '';
      const fieldHtml = (g) => {
        const v = d[g.id];
        const lbl = `<span class="lbl">${esc(g.label)}</span><span class="pat-prompt">${esc(g.prompt)}</span>`;
        if (g.kind === 'text') return `<label>${lbl}${g.max > 300 ? `<textarea name="${g.id}" maxlength="${g.max}" rows="3"${dis}>${esc(v || '')}</textarea>` : `<input name="${g.id}" type="text" maxlength="${g.max}" value="${esc(v || '')}"${dis}>`}</label>`;
        if (g.kind === 'count') return `<label>${lbl}<input name="${g.id}" type="number" min="1" max="1000000" step="1" value="${v ?? ''}"${dis}></label>`;
        if (g.kind === 'choice') return `<label>${lbl}<select name="${g.id}"${dis}>${pdOpts(g.options, v, 'Not set')}</select></label>`;
        if (g.kind === 'duration') return `<fieldset class="pl-grid2"><legend>${lbl}</legend><label><span class="lbl">Value</span><input name="target_time_value" type="number" min="0" step="any" value="${v?.value ?? ''}"${dis}></label><label><span class="lbl">Unit</span><select name="target_time_unit"${dis}>${pdOpts([['seconds', 'Seconds'], ['minutes', 'Minutes'], ['hours', 'Hours']], v?.unit, 'Not set')}</select></label></fieldset>`;
        if (g.kind === 'threshold') return `<fieldset class="pl-grid2"><legend>${lbl}</legend><label><span class="lbl">Comparator</span><select name="comparator"${dis}>${pdOpts([['at_least', 'At least'], ['at_most', 'At most']], th.comparator, 'Not set')}</select></label><label><span class="lbl">Value</span><input name="value" type="number" step="any" value="${th.value ?? ''}"${dis}></label><label><span class="lbl">Unit</span><input name="unit" type="text" maxlength="40" value="${esc(th.unit || '')}"${dis}></label></fieldset>`;
        return '';
      };
      const task = t.task || {};
      const taskWarn = task.status === 'removed'
        ? `<p class="notice error"><b>Task removed.</b> ${esc(task.note)}</p>`
        : task.status === 'changed'
          ? `<div class="notice"><p><b>Task changed since this draft was planned.</b> ${esc(task.note)}${task.current_title && task.current_title !== t.task_title ? ` Now: “${esc(task.current_title)}”.` : ''}${task.differences?.length ? ` Changed: ${esc(task.differences.map(human).join(', '))}.` : ''}</p><p><button class="btn ghost" type="button" data-pat-ack="${esc(t.id)}">I have reviewed this draft against the task as it is now</button></p></div>`
          : '';
      // WH-AGENTIC3: the one versioned acceptance criterion, its history and how it relates to the source verification.
      const cr = t.criterion;
      const crit = cr ? `<p><span class="state">Criterion ${cr.version ? `version ${esc(cr.version)}` : 'not set'}</span> <span class="lbl">${cr.since ? `Since ${esc(cr.since.slice(0, 10))}${cr.set_by ? ` (${esc(cr.set_by)})` : ''}. ` : ''}${cr.legacy_unversioned ? 'Recorded before criterion versions: this is version 1; your next change starts version 2. ' : ''}${esc(cr.note)}</span></p>${cr.source?.reasons?.length ? `<ul class="lbl">${cr.source.reasons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${cr.history?.length ? `<details><summary>Earlier criterion versions (${cr.history.length})</summary><ol>${cr.history.map((h) => `<li value="${esc(h.version)}">${esc((h.from || '').slice(0, 10))} to ${esc((h.to || '').slice(0, 10))}: ${esc(Object.entries(h.fields).map(([k, x]) => `${(PL.pat.fields.find((g) => g.id === k) || { label: human(k) }).label}: ${typeof x === 'object' ? Object.values(x).join(' ') : x}`).join('; ') || 'empty')}</li>`).join('')}</ol></details>` : ''}` : '';
      const open = t.open_fields?.length ? `<p class="lbl">Still open: ${esc(t.open_fields.map((k) => (PL.pat.fields.find((g) => g.id === k) || { label: human(k) }).label).join(', '))}. A complete plan is still not an acceptance.</p>` : '<p class="lbl">Every plan field has an entry. Still a draft: nothing is accepted.</p>';
      return `<li class="panel pat" data-pat="${esc(t.id)}"><h4>${esc(t.task_title || 'Task not recorded')}${d.title ? ` · ${esc(d.title)}` : ''}</h4>
        <p><span class="state">Draft</span> <span class="lbl">${esc(t.acceptance.note)}</span></p>
        ${taskWarn}
        <h5>Reference from the published Atlas</h5>
        <p>${esc(ref.protocol)} · ${esc(ref.model)}${ref.model_configuration ? ` (${esc(ref.model_configuration)})` : ''} · ${esc(ref.task_scope || ref.task || '')}<br>${esc(ref.metric)}: <b>${esc(patValue(ref))}</b> <span class="lbl">${esc(human(ref.measure_kind || ''))}</span> · <a href="${esc(ref.source_url)}" target="_blank" rel="noopener noreferrer">Source</a> <span class="lbl">${esc(ref.source_locator || '')}</span></p>
        ${status}
        <details><summary>Suggested starting points (${t.suggestions.length})</summary><ul>${sugg}</ul><p class="rel-note">Suggestions describe how the source measured. None is a threshold or a recommendation.</p></details>
        ${crit}
        ${open}
        <form class="pl-form pat-form" data-pat-form="${esc(t.id)}">
          ${PL.pat.fields.map(fieldHtml).join('')}
          <div class="row">${ro ? '' : '<button class="btn" type="submit">Save draft</button> '}<button class="btn ghost" type="button" data-pat-del="${esc(t.id)}">Remove draft</button></div>
          <p class="lbl" role="status" aria-live="polite" data-pat-msg></p>
        </form></li>`;
    }).join('');
    return `<h3>Acceptance-trial drafts</h3>${start}${r.data.evidence === 'unavailable' ? '<p class="notice">The published evidence cannot be read right now: reference statuses are unknown, not unchanged.</p>' : ''}${cards ? `<ul class="pl-cases">${cards}</ul><p><button class="btn ghost" type="button" id="pat-export">Download the drafts (JSON)</button></p>` : '<p class="db-empty">No draft yet.</p>'}`;
  }
  function patWire(panel, caseId) {
    const reload = async (focusSel) => { const g = plGuard(caseId); await plLoad(caseId, g); if (!plActive(caseId)) return; delete $('db-panel').dataset.where; await plRenderTab(); if (focusSel) document.querySelector(focusSel)?.focus(); };
    $('pat-new')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const result = f.elements.result.value.trim();
      if (!/^res-[a-z0-9-]{1,200}$/.test(result)) { notice('Enter a published result identifier: it begins with res- and is shown on each Atlas result page.', true); return; }
      f.querySelector('button').disabled = true;
      const r = await api(`/v1/planner/cases/${caseId}/acceptance-trials`, { method: 'POST', body: { revision: PL.view.case.revision, task_item_id: f.elements.task.value, result_id: result } });
      f.querySelector('button').disabled = false;
      if (r.status === 201) { notice('Draft started. The reference is frozen; your fields are empty until you fill them.'); setHash(plUrl('acceptance').slice(1), false); await reload(`[data-pat="${r.data.trial.id}"] input[name=title]`); return; }
      notice(PAT_ERR[r.data.error] || 'The draft could not be started.', true);
      if (r.status === 409 && r.data.error === 'revision_conflict') await reload();
    });
    panel.querySelectorAll('[data-pat-form]').forEach((form) => form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const el = form.elements, num = (v) => (v === '' ? null : Number(v));
      const data = {};
      for (const g of PL.pat.fields) {
        if (g.kind === 'text') data[g.id] = el[g.id].value.trim();
        else if (g.kind === 'count') data[g.id] = num(el[g.id].value);
        else if (g.kind === 'choice') data[g.id] = el[g.id].value || null;
        else if (g.kind === 'duration') { const value = num(el.target_time_value.value), unit = el.target_time_unit.value || null; data[g.id] = value !== null || unit ? { value, unit } : null; }
        else if (g.kind === 'threshold') { const comparator = el.comparator.value || null, value = num(el.value.value), unit = el.unit.value.trim() || null; data[g.id] = comparator || value !== null || unit ? { comparator, value, unit } : null; }
      }
      const msg = form.querySelector('[data-pat-msg]');
      const r = await api(`/v1/planner/cases/${caseId}/acceptance-trials/${form.dataset.patForm}`, { method: 'POST', body: { revision: PL.view.case.revision, data } });
      if (r.status === 200) { await reload(`[data-pat-form="${form.dataset.patForm}"] button[type=submit]`); const m = document.querySelector(`[data-pat-form="${form.dataset.patForm}"] [data-pat-msg]`); if (m) m.textContent = 'Saved. Still a draft: nothing is accepted.'; return; }
      msg.textContent = (PAT_ERR[r.data.error] || 'Not saved.') + (r.data.problems ? ' ' + r.data.problems.map((p) => human(p.field)).join(', ') : '');
      if (r.data.error === 'revision_conflict') await reload();
    }));
    panel.querySelectorAll('[data-pat-ack]').forEach((b) => b.addEventListener('click', async () => {
      const r = await api(`/v1/planner/cases/${caseId}/acceptance-trials/${b.dataset.patAck}`, { method: 'POST', body: { revision: PL.view.case.revision, acknowledge_task_change: true } });
      if (r.status === 200) { notice('Recorded: the draft now refers to the task as it is now.'); await reload(`[data-pat="${b.dataset.patAck}"] h4`); }
      else { notice(PAT_ERR[r.data.error] || 'Not recorded.', true); if (r.data.error === 'revision_conflict') await reload(); }
    }));
    panel.querySelectorAll('[data-pat-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Remove this acceptance-trial draft? The task and its other records stay.')) return;
      const r = await api(`/v1/planner/cases/${caseId}/acceptance-trials/${b.dataset.patDel}/delete`, { method: 'POST', body: { revision: PL.view.case.revision } });
      if (r.status === 200) await reload('#pat-new select'); else notice(PAT_ERR[r.data.error] || 'Not removed.', true);
    }));
    $('pat-export')?.addEventListener('click', () => plDownload(`/v1/planner/cases/${caseId}/acceptance-trials.json`, 'acceptance-trial-drafts.json'));
  }
  // #planner/acceptance/<result>: the link from an Atlas result. Choose a case; nothing is created until you start a draft.
  async function patChooser(result, t) {
    const r = await api('/v1/planner/cases');
    if (stale(t)) return;
    loaded();
    const cases = r.status === 200 ? r.data.cases.filter((c) => !c.archived) : [];
    $('db-panel').innerHTML = `<h2 id="db-title">Plan an acceptance trial from ${esc(result)}</h2><p>Choose the case, then the task. The draft keeps a frozen reference to this published result and checks it each time you open it. Your threshold and conditions are your own; nothing accepts or validates the task.</p>${cases.length ? `<ul class="pl-cases">${cases.map((c) => `<li class="panel"><a href="#planner/${esc(c.id)}/acceptance?result=${encodeURIComponent(result)}">${esc(c.name)}</a>${c.planner === 'active' ? '' : ' <span class="lbl">Drafts open with an active Planner</span>'}</li>`).join('')}</ul>` : '<p class="db-empty">No open case yet. <a href="#planner">Create one</a>, describe the task, then come back to this result.</p>'}`;
  }
  const PD_RETURN = 'wh-pd3-compare';
  const pdStore = (v) => { try { if (v) sessionStorage.setItem(PD_RETURN, v); else sessionStorage.removeItem(PD_RETURN); } catch { /* storage unavailable: the link still works after sign-in */ } };
  const pdStored = () => { try { return sessionStorage.getItem(PD_RETURN); } catch { return null; } };

  // The cited source of a Deployment Scope row, in both the Deployments case view and the Planner comparison. A source
  // served only over plain HTTP (a genuine legacy public page) is labelled as such; the label never implies a check.
  function pdScopeSource(u) { return `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${/^http:/i.test(String(u || '')) ? 'Source (HTTP)' : 'Source'}</a>`; }
  // Deployments case view: the operational scope (free for everyone since 22 Dec 2026, whatever access label the
  // server returns with its steps) and the link into the Planner comparison.
  async function pdCaseScopeHtml(depId) {
    const r = await api(`/v1/deployments/${encodeURIComponent(depId)}/scope`);
    const link = `<p><a class="btn ghost" href="#planner/compare/${encodeURIComponent(depId)}">Compare with your project</a> <span class="lbl">Free in Deployment Planner, with the published evidence.</span></p>`;
    if (r.status !== 200) return link;
    const v = r.data;
    if (!Array.isArray(v.steps)) return `<h3>Operational scope</h3><p>${esc(v.note)}</p>${relLock()}${link}`;
    return `<h3>Operational scope</h3>${v.reviewed ? '' : '<p class="lbl">No reviewed scope rows for this case yet: every step is not documented.</p>'}<ul class="dep">${v.steps.map((s) => `<li class="claim"><div class="claim-h"><span class="task">${esc(s.label)}</span> <span class="lbl">${esc(s.status_label)}</span></div>${s.entries.map((e) => `<p class="facts"><b>${esc(e.responsibility_label)}</b> · ${esc(e.attribution_label)} · reviewed ${esc(e.reviewed_on)}</p><p>${esc(e.statement)}</p>${e.conditions ? `<p><span class="lbl">Conditions</span> ${esc(e.conditions)}</p>` : ''}<p><span class="lbl">Limitations</span> ${esc(e.limitations)}</p><p class="lbl">${pdScopeSource(e.source_url)} · ${esc(e.source_locator)} · records ${esc(e.record_ids.join(', '))}</p>`).join('')}</li>`).join('')}</ul><p class="rel-note">${esc(v.note)}</p>${link}`;
  }

  // ---- Private supplier requests, quotation scope and requirement tests -------------------------------------------
  let PC_EDIT = null;
  const pcWorkspace = () => PL.view.procurement;
  const pcTitle = r => r.data.title || `${r.data.inclusion || 'Response'} · ${r.data.source || ''}`;
  const pcMoney = d => d.amount === undefined ? 'Price unknown' : `${d.amount}${d.amount_max === undefined ? '' : '–' + d.amount_max} ${d.currency || ''}`;
  function pcChoices(field, value) {
    const w = pcWorkspace(), kind = field.refKind;
    const found = kind === 'versions' ? w.versions.map(v => [v.id, `${v.snapshot.supplier}: ${v.snapshot.title} v${v.number}${v.stale ? ' (sources changed)' : ''}`]) : Object.hasOwn(PL.model.procurement_model, kind) ? w[kind].map(r => [r.id, pcTitle(r)]) : plItems(kind).map(r => [r.id, plTitle(r)]);
    for (const id of (Array.isArray(value) ? value : value ? [value] : [])) if (!found.some(([key]) => key === id)) found.push([id, 'Removed record: ' + id]);
    return found;
  }
  function pcField(field, value, problem) {
    const id = 'pc-' + field.id, required = field.required ? ' required' : '';
    const err = problem ? `<p id="${id}-error" class="q-err">${esc(human(problem))}</p>` : '';
    const aria = problem ? ` aria-invalid="true" aria-describedby="${id}-error"` : '';
    const label = `<label for="${id}">${esc(field.label)}${field.required ? ' *' : ''}</label>`;
    if (field.kind === 'refs') return `<fieldset class="q-f"><legend>${esc(field.label)}</legend>${pcChoices(field, value).map(([key, text]) => `<label><input type="checkbox" name="${field.id}" value="${esc(key)}"${(value || []).includes(key) ? ' checked' : ''}> ${esc(text)}</label>`).join('') || '<p>Add records first.</p>'}${err}</fieldset>`;
    let control;
    if (['paragraph', 'urls'].includes(field.kind)) control = `<textarea id="${id}" name="${field.id}" rows="3" maxlength="${field.kind === 'urls' ? 20000 : 4000}"${required}${aria}>${esc(Array.isArray(value) ? value.join('\n') : value ?? '')}</textarea>`;
    else if (field.kind === 'select' || field.kind === 'ref') control = `<select id="${id}" name="${field.id}"${required}${aria}><option value="">${field.required ? 'Choose' : 'Not set'}</option>${(field.kind === 'select' ? field.options : pcChoices(field, value)).map(([key, text]) => `<option value="${esc(key)}"${key === value ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select>`;
    else control = `<input id="${id}" name="${field.id}" type="${field.kind === 'date' ? 'date' : field.kind === 'number' ? 'number' : 'text'}"${field.kind === 'number' ? (field.signed ? ' step="any"' : ' min="0" step="any"') : ' maxlength="200"'} value="${esc(value ?? '')}"${required}${aria}>`;
    return `<div class="q-f">${label}${control}${err}</div>`;
  }
  function pcForm() {
    if (!PC_EDIT || PC_EDIT.caseId !== PL.id) return '';
    const spec = PL.model.procurement_model[PC_EDIT.collection];
    return `<section aria-labelledby="pc-editor-title"><h3 id="pc-editor-title">${PC_EDIT.id ? 'Edit' : 'New'} ${esc(spec.label.toLowerCase())}</h3><form id="pc-editor">${spec.fields.map(f => pcField(f, PC_EDIT.data[f.id], PC_EDIT.problems?.[f.id])).join('')}<p class="q-hint">Save records explicitly. Accepting a test records your team’s decision and does not change the requirement or certify the installation.</p><div class="row"><button class="btn" type="submit">Save ${esc(spec.label.toLowerCase())}</button><button class="btn ghost" id="pc-cancel" type="button">Close editor</button></div><p id="pc-error" role="alert">${esc(PC_EDIT.error || '')}</p></form></section>`;
  }
  function pcButton(collection, id, label = 'Edit') { return `<button type="button" class="btn ghost" data-pc-edit="${collection}" data-pc-id="${esc(id || '')}">${esc(label)}</button>`; }
  function pcList(collection) {
    const w = pcWorkspace();
    return w[collection].map(r => `<li>${pcButton(collection, r.id, pcTitle(r))}${collection === 'tests' ? `<p>${esc(human(r.data.status))}${r.stale ? ' · Requirement changed: a new test is needed' : ''} · ${esc(PL.view.items.find(i => i.id === r.data.requirement_ref)?.data.title || 'Requirement removed')}</p><details><summary>Protocol and evidence</summary><p>${esc(r.data.variant)}</p><p>${esc(r.data.protocol)}</p><p>Acceptance criteria: ${esc(r.data.criteria)}</p><p>${esc(r.data.result || 'No result recorded')}</p><p>${esc(r.data.result_source || '')}</p>${r.data.accepted_by ? `<p>Acceptance recorded by: ${esc(r.data.accepted_by)} · ${esc(r.data.accepted_on)}</p>` : ''}</details>` : ''}${collection === 'requests' ? `<div class="row"><button type="button" class="btn ghost" data-pc-preview="${r.id}">Preview supplier content</button></div>` : ''}</li>`).join('') || '<li>None yet.</li>';
  }
  function pcHtml() {
    const w = pcWorkspace();
    if (!w) return '<p>Supplier planning is unavailable. Reload after activation.</p>';
    const matrix = w.matrix;
    const headers = matrix.offers.map(c => `<th scope="col">${pcButton('offers', c.offer.id, c.offer.data.supplier + ' · ' + c.offer.data.version_label)}<p>${esc(pcMoney(c.offer.data))}</p><p>${esc(human(c.offer.data.price_type))} · ${esc(human(c.offer.data.price_unit || 'basis unknown'))} · ${esc(human(c.offer.data.tax_basis || 'tax unknown'))}</p></th>`).join('');
    const rows = matrix.lines.map(l => `<tr><th scope="row">${pcButton('lines', l.id, l.data.title)}<p>${esc(human(l.data.level))}</p></th>${matrix.offers.map(c => { const r = w.responses.find(r => r.data.offer_ref === c.offer.id && r.data.line_ref === l.id); return `<td>${r?.stale ? '<p class="q-err">Scope or quotation changed; review this response.</p>' : ''}${r ? `<p>${esc(human(r.data.inclusion))} · ${esc(human(r.data.pricing))}</p>${r.data.pricing === 'bundled' ? '<p>Part of the headline price; counted once</p>' : `<p>${esc(pcMoney(r.data))}</p>`}<p>${esc(r.data.responsible || 'Responsibility not stated')}</p>` : '<p>Not answered</p>'}<button type="button" class="btn ghost" data-pc-cell-offer="${c.offer.id}" data-pc-cell-line="${l.id}" data-pc-response="${r?.id || ''}">${r ? 'Edit response' : 'Record response'}</button></td>`; }).join('')}</tr>`).join('');
    const coverage = plItems('requirement').filter(r => r.status !== 'dropped').map(r => { const ts = w.tests.filter(t => t.data.requirement_ref === r.id); return `<li>${plEditBtn(r)}: ${ts.filter(t => !t.stale && t.data.status === 'accepted').length} current accepted test(s); ${ts.filter(t => t.stale).length} needing review. Requirement status: ${esc(plStatus('requirement', r.status))}.</li>`; }).join('');
    const versions = w.versions.map(v => `<li>${esc(v.snapshot.supplier)} · ${esc(v.snapshot.title)} · v${v.number} · ${esc(new Date(v.prepared_at * 1000).toISOString())}${v.stale ? ' · Sources changed; prepare a new version' : ''}<div class="row"><button type="button" class="btn ghost" data-pc-download="versions/${v.id}.md">Download request</button><button type="button" class="btn ghost" data-pc-download="versions/${v.id}.json">Download JSON</button></div></li>`).join('');
    return `<div class="row">${Object.entries(PL.model.procurement_model).filter(([k]) => k !== 'responses').map(([key, spec]) => pcButton(key, '', 'New ' + spec.label.toLowerCase())).join('')}</div>${pcForm()}<h3>Supplier requests</h3><p>Only selected content is shared in an export. Preview it, then prepare a dated version. Nothing is sent to suppliers.</p><ul class="pl-list">${pcList('requests')}</ul><div id="pc-preview" aria-live="polite"></div><h4>Prepared versions</h4><ul class="pl-list">${versions || '<li>None yet.</li>'}</ul><h3>Offer matrix</h3><p>${esc(matrix.note)}</p><div class="row"><button type="button" class="btn ghost" data-pc-download="matrix.csv">Download matrix CSV</button></div><div class="db-scroll"><table class="db-table"><caption>Scope and supplier quotations</caption><thead><tr><th scope="col">Scope line</th>${headers}</tr></thead><tbody>${rows || '<tr><td>Add scope lines and supplier offers to compare.</td></tr>'}<tr><th scope="row">Comparison gaps</th>${matrix.offers.map(c => `<td><ul>${c.gaps.map(g => `<li>${esc(g)}</li>`).join('') || '<li>No scope or price-basis gaps identified; technical proof remains separate.</li>'}</ul></td>`).join('')}</tr></tbody></table></div><details><summary>All offers, including withdrawn versions</summary><ul class="pl-list">${pcList('offers')}</ul></details><h3>Requirements and test evidence</h3><ul>${coverage || '<li>Add requirements in the Requirements section.</li>'}</ul><ul class="pl-list">${pcList('tests')}</ul>`;
  }
  function pcCollect(form, collection) {
    const data = {};
    for (const f of PL.model.procurement_model[collection].fields) {
      if (f.kind === 'refs') { const vals = [...form.querySelectorAll(`input[name="${f.id}"]:checked`)].map(e => e.value); if (vals.length) data[f.id] = vals; continue; }
      const value = form.elements[f.id]?.value.trim() || '';
      if (value !== '') data[f.id] = f.kind === 'number' ? Number(value) : f.kind === 'urls' ? value.split('\n').map(s => s.trim()).filter(Boolean) : value;
    }
    return data;
  }
  function pcWire(caseId) {
    const panel = $('db-panel'), guard = plGuard(caseId);
    const visible = () => guard() && PL.tab === 'suppliers';
    const choose = (collection, id, defaults = {}) => {
      if (PC_EDIT?.dirty && !confirm('Discard the unsaved supplier record?')) return;
      const record = pcWorkspace()[collection].find(r => r.id === id);
      PC_EDIT = { caseId, collection, baseRevision: PL.view.case.revision, id: record?.id, data: record ? { ...record.data } : defaults, dirty: false };
      plRenderTab().then(() => { $('pc-editor-title')?.scrollIntoView({ block: 'center' }); $('pc-editor')?.querySelector('input,textarea,select')?.focus(); });
    };
    panel.querySelectorAll('[data-pc-edit]').forEach(b => b.onclick = () => choose(b.dataset.pcEdit, b.dataset.pcId));
    panel.querySelectorAll('[data-pc-cell-offer]').forEach(b => b.onclick = () => choose('responses', b.dataset.pcResponse, { offer_ref: b.dataset.pcCellOffer, line_ref: b.dataset.pcCellLine, inclusion: 'unknown', pricing: 'unknown' }));
    panel.querySelectorAll('[data-pc-download]').forEach(b => b.onclick = () => plDownload(`/v1/planner/cases/${caseId}/procurement/${b.dataset.pcDownload}`, b.dataset.pcDownload.split('/').at(-1)));
    const form = $('pc-editor');
    if (form && PC_EDIT?.caseId === caseId) {
      const edit = PC_EDIT;
      form.oninput = form.onchange = () => { edit.data = pcCollect(form, edit.collection); edit.dirty = true; };
      $('pc-cancel').onclick = () => { if (!edit.dirty || confirm('Discard the unsaved supplier record?')) { PC_EDIT = null; plRenderTab(); } };
      if (edit.collection === 'tests' && ['accepted', 'failed'].includes(edit.data.status)) {
        form.querySelector('button[type="submit"]').disabled = true;
        $('pc-error').textContent = 'This result is preserved. Create a new test for another run or a revised requirement.';
      }
      form.onsubmit = async e => {
        e.preventDefault();
        const data = pcCollect(form, edit.collection), button = form.querySelector('button[type="submit"]'); button.disabled = true;
        await plFlush();
        if (!guard()) return;
        const r = await plSend(caseId, '/procurement', { revision: edit.baseRevision, collection: edit.collection, ...(edit.id ? { id: edit.id } : {}), data }, { key: 'procurement:' + (edit.id || edit.collection) });
        if (r.status === 200) { edit.dirty = false; if (PC_EDIT === edit) PC_EDIT = null; if (visible() && (await plLoad(caseId, visible)).applied) await plRenderTab(); }
        else if (!visible()) { edit.error = human(r.data.error || 'Not saved'); }
        else if (r.status === 409 && r.data.error === 'revision_conflict') { button.disabled = false; edit.error = 'This record was not saved. Copy your draft, then load the latest version.'; $('pc-error').textContent = edit.error; }
        else { button.disabled = false; edit.error = human(r.data.error || 'Not saved'); edit.problems = Object.fromEntries((r.data.problems || []).map(p => [p.field, p.problem])); edit.data = data; await plRenderTab(); }
      };
    }
    panel.querySelectorAll('[data-pc-preview]').forEach(b => b.onclick = async () => {
      await plFlush(); if (!visible()) return;
      const r = await api(`/v1/planner/cases/${caseId}/procurement/requests/${b.dataset.pcPreview}/preview`);
      if (!visible()) return;
      const box = $('pc-preview');
      if (r.status !== 200) { box.textContent = human(r.data.error || 'The selected scope could not be prepared'); return; }
      box.innerHTML = `<h4>Exact supplier content</h4><pre class="pc-preview-text"></pre><form id="pc-prepare"><label><input type="checkbox" name="authorised" required> I reviewed this content and am authorised to share these selected details and links with this supplier.</label><button class="btn" type="submit">Prepare request version</button><p role="alert" id="pc-prepare-error"></p></form>`;
      box.querySelector('pre').textContent = JSON.stringify(r.data.snapshot, null, 2);
      box.querySelector('pre').style.whiteSpace = 'pre-wrap'; box.querySelector('pre').style.overflowWrap = 'anywhere';
      $('pc-prepare').onsubmit = async e => {
        e.preventDefault(); if (!visible()) return;
        const button = e.target.querySelector('button'); button.disabled = true;
        // Use the preview's revision, not a newer queued revision: a changed preview must be reviewed again.
        const out = await api(`/v1/planner/cases/${caseId}/procurement`, { method: 'POST', body: { revision: r.data.revision, operation: 'freeze', collection: 'requests', id: b.dataset.pcPreview, authorised_to_share: e.target.elements.authorised.checked } });
        if (!visible()) return;
        if (out.status === 200) { if ((await plLoad(caseId, visible)).applied) await plRenderTab(); }
        else { button.disabled = false; $('pc-prepare-error').textContent = out.status === 409 ? 'The case changed. Preview the supplier content again before preparing a version.' : human(out.data.error || 'Not prepared'); }
      };
    });
  }
  addEventListener('beforeunload', e => { if (PC_EDIT?.dirty) { e.preventDefault(); e.returnValue = ''; } });

  // ---- Planning assistant (3 Dec 2026, server/src/planner/assistant/) ---------------------------------------------------
  // One compact panel in the guidance of each section, right after its lead and before its checklist, the fictional
  // example and the real Planner controls (so help is found at the start of the step), kept as the same element while the sections of a case are redrawn, so a
  // question being typed, the focus and the last answer survive every redraw. Nothing is sent until the person presses
  // Ask, and only after the disclosure has been accepted once in this page; opening the page, choosing a section and
  // autosave never call it. Before a question the case's pending changes are sent and awaited; a change that could not be
  // saved goes only as a draft explicitly labelled unsaved. The fictional examples (.pl-ex) are never read. The short
  // conversation is held in memory per account and case only (never in storage), dropped on sign-out, and an answer that
  // arrives after the case, the account or the session changed is discarded. Proposals are drafts: "Add to plan" creates
  // the record through the normal revision path and opens it in the editor for review; nothing is changed automatically.
  const PA = { node: null, caseId: null, who: null, gen: 0, ctrl: null, busy: false, open: false, consented: false, status: null, statusFor: null, statusLoading: null, threads: new Map(), answers: new Map(), tab: null, recordId: '', pending: null };
  const PA_CHIPS = { overview: ['missing', 'options'], context: ['missing'], tasks: ['describe_task', 'missing', 'options'], requirements: ['missing', 'options'], diagnostic: ['missing'], plan: ['missing', 'options'], suppliers: ['missing'], options: ['options', 'missing'], pilot: ['pilot_criteria', 'missing'], history: ['missing'], export: ['missing'] };
  const PA_CHIP_TEXT = { missing: 'What is missing here?', describe_task: 'Help me describe this task', options: 'Which options should I investigate?', pilot_criteria: 'Help me define pilot acceptance criteria' };
  const PA_KINDS = { physics: ['assumption','question','pilot'], tasks: ['task'], requirements: ['requirement'], diagnostic: ['task', 'requirement', 'question'], plan: ['action', 'milestone'], suppliers: ['requirement', 'option'], options: ['option', 'assumption', 'scenario'], pilot: ['pilot', 'decision'] };
  const PA_BASIS = { operation_observation: 'Operation observation recorded by your team', ai_interpretation: 'AI interpretation of selected frames', case_fact: 'From your case', catalogue_record: 'Catalogue record (claim as recorded)', provider_claim: 'Provider claim', scenario: 'Scenario', assumption: 'Assumption', general_advice: 'General advice', unknown: 'Unknown basis' };
  const PA_DISCLOSURE = 'Your question, the relevant information of this case (context, records and the section you are in) and any unsaved change you include are sent to OpenAI to prepare the answer. Nothing is sent until you press Ask. Answers are drafts to check, not a professional review, and they change nothing in your plan.';
  const paKey = (caseId) => `${state.me?.email || ''}|${caseId}`;
  const paSay = (text) => { const s = PA.node?.querySelector('#pa-live'); if (s) s.textContent = text; };
  // Ends whatever is in flight and forgets the conversations (sign-out, another account).
  function plAsstReset() {
    pvStop();
    PA.ctrl?.abort();
    PA.gen += 1; PA.ctrl = null; PA.busy = false; PA.consented = false; PA.status = null; PA.statusFor = null; PA.caseId = null; PA.recordId = '';
    PA.threads.clear(); PA.answers.clear();
    PA.node?.remove(); PA.node = null;
  }
  function paShell() {
    const n = document.createElement('section');
    n.className = 'pl-asst';
    n.id = 'pl-asst';
    n.setAttribute('aria-labelledby', 'pa-h');
    n.innerHTML = `<div class="pa-head"><h3 id="pa-h" class="pa-h">Planning assistant</h3><button type="button" class="btn ghost pa-toggle" id="pa-toggle" aria-expanded="false" aria-controls="pa-body">Open</button></div>` +
      '<p class="pa-lead lbl">Ask about this section of your case. Answers are drafts to check; nothing changes in your plan unless you add it.</p>' +
      '<div class="pa-body" id="pa-body" hidden><div class="pa-state"></div>' +
      '<form class="pa-form" id="pa-form" novalidate><div class="pa-chips" role="group" aria-label="Suggested questions"></div>' +
      '<div class="q-f pa-about-f"><label for="pa-about">About</label><select id="pa-about" autocomplete="off"></select></div>' +
      '<div class="q-f"><label for="pa-q">Your question</label><textarea id="pa-q" rows="3" maxlength="2000" autocomplete="off" aria-describedby="pa-q-hint"></textarea><p class="q-hint" id="pa-q-hint">In English or Spanish. The answer comes in the language of your question.</p></div>' +
      `<div class="pa-consent" id="pa-consent" hidden><p>${esc(PA_DISCLOSURE)}</p><div class="row"><button type="button" class="btn" id="pa-agree">Send to the assistant</button><button type="button" class="btn ghost" id="pa-cancel">Cancel</button></div></div>` +
      '<div class="row pa-actions"><button type="submit" class="btn" id="pa-ask">Ask</button><button type="button" class="btn ghost" id="pa-new" hidden>New conversation</button></div>' +
      '<p class="lbl pa-usage" id="pa-usage"></p></form>' +
      '<p class="pa-live" id="pa-live" role="status" aria-live="polite"></p><div class="pa-out" id="pa-out"></div></div>';
    n.querySelector('#pa-toggle').addEventListener('click', () => {
      PA.open = !PA.open; paSync(); paState();
      if (PA.open && PA.status?.available === false) paStatus({ refresh: true }); // reopening an unavailable panel checks again
    });
    n.querySelector('.pa-state').addEventListener('click', (e) => { if (e.target.closest('#pa-retry')) paStatus({ refresh: true, retry: true }); });
    n.querySelector('#pa-form').addEventListener('submit', (e) => { e.preventDefault(); paAsk(null); });
    n.querySelector('.pa-chips').addEventListener('click', (e) => { const b = e.target.closest('[data-pa-chip]'); if (b) paAsk(b.dataset.paChip); });
    n.querySelector('#pa-about').addEventListener('change', (e) => { PA.recordId = e.target.value; });
    n.querySelector('#pa-agree').addEventListener('click', () => { PA.consented = true; n.querySelector('#pa-consent').hidden = true; n.querySelector('#pa-q').focus(); const pend = PA.pending; PA.pending = null; paAsk(pend ?? null, { confirmed: true }); });
    n.querySelector('#pa-cancel').addEventListener('click', () => { PA.pending = null; n.querySelector('#pa-consent').hidden = true; n.querySelector('#pa-q').focus(); });
    n.querySelector('#pa-new').addEventListener('click', () => {
      // A question still being answered belongs to the old conversation: it is cancelled here, and the generation moves on
      // so a late answer is discarded before it can be drawn or added to the new conversation's history.
      const wasBusy = PA.busy;
      PA.ctrl?.abort(); PA.gen += 1; PA.ctrl = null; PA.busy = false; PA.pending = null;
      PA.threads.delete(paKey(PA.caseId)); PA.answers.delete(paKey(PA.caseId));
      paSync(); paDraw();
      paSay(wasBusy ? 'New conversation started. The question that was being answered was cancelled.' : 'New conversation started.');
      n.querySelector('#pa-q').focus();
    });
    n.querySelector('#pa-out').addEventListener('click', paOutClick);
    return n;
  }
  // Puts the panel into the freshly drawn tab (called by plRenderTab). keep: the focus inside the panel before the redraw.
  function plAsstKeep() {
    const a = document.activeElement;
    if (!PA.node || !a || !PA.node.contains(a)) return null;
    return { el: a, caret: typeof a.selectionStart === 'number' ? [a.selectionStart, a.selectionEnd] : null };
  }
  function plAsstMount(caseId, tab, keep) {
    const slot = document.getElementById('pl-asst-slot');
    if (!slot || !state.session) return;
    const who = state.me?.email || '';
    if (PA.who !== null && PA.who !== who) plAsstReset();
    PA.who = who;
    if (!PA.node) PA.node = paShell();
    if (PA.caseId !== caseId) {
      // Another case: whatever was asked for the previous one is abandoned and never drawn here.
      PA.ctrl?.abort(); PA.gen += 1; PA.ctrl = null; PA.busy = false; PA.pending = null;
      PA.caseId = caseId; PA.recordId = '';
      PA.node.querySelector('#pa-q').value = '';
      PA.node.querySelector('#pa-consent').hidden = true;
      paSay('');
    }
    PA.tab = tab;
    slot.replaceWith(PA.node);
    paSync();
    paDraw();
    paStatus(); // availability only (a read of this service): never a call to the model
    if (keep?.el?.isConnected && PA.node.contains(keep.el)) { keep.el.focus({ preventScroll: true }); if (keep.caret) try { keep.el.setSelectionRange(keep.caret[0], keep.caret[1]); } catch { /* not a text field */ } }
  }
  // Section-dependent controls: chips and the record choice, redrawn without touching the question being typed.
  function paSync() {
    const n = PA.node;
    if (!n) return;
    const tog = n.querySelector('#pa-toggle');
    tog.setAttribute('aria-expanded', String(PA.open));
    tog.textContent = PA.open ? 'Hide' : 'Open';
    n.querySelector('#pa-body').hidden = !PA.open;
    n.classList.toggle('open', PA.open);
    const chips = PA_CHIPS[PA.tab] || ['missing'];
    n.querySelector('.pa-chips').innerHTML = chips.map((c) => `<button type="button" class="pa-chip" data-pa-chip="${c}"${PA.busy ? ' disabled' : ''}>${esc(PA_CHIP_TEXT[c])}</button>`).join('');
    const sel = n.querySelector('#pa-about'), hadFocus = document.activeElement === sel;
    const kinds = PA_KINDS[PA.tab] || [];
    const items = (PL.view?.items || []).filter((i) => kinds.includes(i.kind));
    if (!items.some((i) => i.id === PA.recordId)) PA.recordId = '';
    sel.innerHTML = `<option value="">This section in general</option>${items.map((i) => `<option value="${esc(i.id)}"${i.id === PA.recordId ? ' selected' : ''}>${esc(PL.model.kinds[i.kind].label)}: ${esc(plTitle(i).slice(0, 90))}</option>`).join('')}`;
    n.querySelector('.pa-about-f').hidden = !items.length;
    if (hadFocus) sel.focus({ preventScroll: true });
    n.querySelector('#pa-ask').disabled = PA.busy || PA.status?.available === false;
    n.querySelector('#pa-new').hidden = !(PA.threads.get(paKey(PA.caseId)) || []).length && !PA.busy;
  }
  // Availability: a read of this service, never a call to the model. It is kept for the page while available; an
  // unavailable answer is checked again when the panel is reopened or Retry is pressed (the question typed and the plan
  // stay as they are).
  async function paStatus({ refresh = false, retry = false } = {}) {
    const who = state.me?.email || '';
    if (PA.status && PA.statusFor === who && !refresh) return paState();
    if (PA.statusLoading === who) return;
    PA.statusLoading = who;
    const n0 = PA.node, hadFocus = Boolean(retry && n0?.contains(document.activeElement));
    if (n0 && retry) { const b = n0.querySelector('#pa-retry'); if (b) { b.textContent = 'Checking…'; b.setAttribute('aria-disabled', 'true'); } paSay('Checking whether the assistant is available…'); }
    const r = await api('/v1/planner/assistant');
    PA.statusLoading = null;
    if (!PA.node || PA.node !== n0 || (state.me?.email || '') !== who) return;
    PA.status = r.status === 200 && r.data && typeof r.data.available === 'boolean' ? r.data
      : { available: false, reason: r.data?.error === 'assistant_unavailable' ? (r.data.reason || 'not_configured') : 'unreachable' };
    PA.statusFor = who;
    paState();
    paSync();
    if (!retry) return;
    if (PA.status.available !== false) { paSay('The assistant is available again.'); if (hadFocus) PA.node.querySelector('#pa-q').focus(); }
    else { paSay(PA.status.reason === 'unreachable' ? 'The assistant still could not be reached.' : 'The assistant is still not available.'); if (hadFocus) PA.node.querySelector('#pa-retry')?.focus(); }
  }
  function paState() {
    const n = PA.node;
    if (!n) return;
    const s = PA.status;
    const off = s && s.available === false;
    const checking = Boolean(PA.statusLoading);
    n.querySelector('.pa-state').innerHTML = off ? `<div class="notice"><p>${s.reason === 'unreachable' ? 'The planning assistant could not be reached. Check your connection and try again.' : 'The planning assistant is not available right now. Your Planner works as usual.'}</p><button type="button" class="btn ghost" id="pa-retry"${checking ? ' aria-disabled="true"' : ''}>${checking ? 'Checking…' : 'Retry'}</button></div>` : '';
    n.querySelector('#pa-form').hidden = off;
    n.querySelector('.pa-lead').textContent = off ? 'Not available right now. Your Planner works as usual.' : 'Ask about this section of your case. Answers are drafts to check; nothing changes in your plan unless you add it.';
    const u = s?.usage;
    n.querySelector('#pa-usage').textContent = u ? `Questions today: ${u.requests.used} of ${u.requests.limit} assistant calls used. A question can use more than one call. Resets at 00:00 UTC.` : '';
  }
  // The unsaved change to include, if a write of this case could not be saved: the selected record first, then the
  // context, then any record. Only plain values the server accepts; never an example, never another case.
  function paDraft(caseId) {
    const cs = plCase(caseId);
    if (!cs.failed.size) return null;
    const ops = [...cs.failed.values()];
    const plain = (obj) => Object.fromEntries(Object.entries(obj || {}).filter(([, v]) => (typeof v === 'string' && v.length <= 4000) || (typeof v === 'number' && Number.isFinite(v)) || (Array.isArray(v) && v.length <= 20 && v.every((x) => typeof x === 'string' && x.length <= 300))));
    const rec = (op) => /^\/items\/(itm_[A-Za-z0-9_-]+)$/.exec(op.path)?.[1];
    const pick = ops.find((op) => PA.recordId && rec(op) === PA.recordId) || ops.find((op) => op.path === '' && op.body.context) || ops.find((op) => rec(op) && op.body.data) || ops.find((op) => op.path === '/items' && op.body.data);
    if (!pick) return null;
    if (pick.path === '') return { draft: { target: 'context', fields: plain(pick.body.context) }, label: 'your unsaved changes to the context' };
    const id = rec(pick), item = id ? PL.view?.items.find((i) => i.id === id) : null;
    if (id && !item) return null;
    const kind = item?.kind || pick.body.kind;
    const fields = plain(pick.body.data);
    if (!Object.keys(fields).length) return null;
    return { draft: { target: 'record', ...(id ? { record_id: id } : { kind }), fields }, label: `your unsaved changes to ${item ? `“${plTitle(item)}”` : 'a new record'}` };
  }
  const PA_ERRORS = {
    assistant_unavailable: (d) => (d.reason === 'provider_busy' ? 'The assistant is busy at the moment. Try again in a few minutes.' : 'The planning assistant is not available right now. Your Planner works as usual.'),
    assistant_limit_reached: (d) => `${d.scope === 'service' ? 'The assistant has reached its limit for today.' : 'You have reached today’s limit of assistant calls.'} It opens again after 00:00 UTC.`,
    assistant_busy: () => 'Another question is still being answered. Wait for it to finish, then ask again.',
    assistant_timeout: () => 'The assistant took too long to answer. Try again, perhaps with a shorter question.',
    assistant_invalid_output: () => 'The assistant could not prepare a usable answer. Try again or rephrase the question.',
    assistant_incomplete: () => 'The answer was cut short. Try a narrower question.',
    assistant_context_too_large: () => 'This case is too large for one question. Choose a single record under “About” and ask again.',
    consent_required: () => 'Accept the notice before sending a question.',
    unknown_record: () => 'That record is no longer in this case. Choose another one under “About”.',
    case_not_found: () => 'This case is not available in your account.',
  };
  async function paAsk(chip, { confirmed = false } = {}) {
    const n = PA.node, caseId = PA.caseId;
    if (!n || PA.busy || !caseId || !plActive(caseId)) return;
    const q = n.querySelector('#pa-q');
    const question = q.value.trim();
    if (!chip && !question) { paSay('Type a question or choose one of the suggestions.'); q.focus(); return; }
    if (!PA.consented && !confirmed) { PA.pending = chip; n.querySelector('#pa-consent').hidden = false; n.querySelector('#pa-agree').focus(); return; }
    const gen = PA.gen, who = state.me?.email || '', section = PA.tab, recordId = PA.recordId;
    PA.busy = true; paSync();
    paSay('Saving your pending changes first…');
    await plFlush();
    if (gen !== PA.gen || PA.caseId !== caseId || !plActive(caseId)) return;
    const cs = plCase(caseId);
    if (cs.conflict) { PA.busy = false; paSync(); paSay('This case changed elsewhere. Load the latest version before asking.'); return; }
    const draft = paDraft(caseId);
    paSay(draft ? `Asking… Your answer will take into account ${draft.label}, marked as not saved.` : 'Asking… This can take up to a minute.');
    const ctrl = new AbortController();
    PA.ctrl = ctrl;
    const body = { section, consent: true, revision: PL.view.case.revision, history: (PA.threads.get(paKey(caseId)) || []).slice(-6) };
    if (question) body.question = question;
    if (chip && !question) body.chip = chip;
    if (chip && question) body.question = `${PA_CHIP_TEXT[chip]}\n${question}`;
    if (recordId) body.record_id = recordId;
    if (draft) body.draft = draft.draft;
    let status = 0, data = {};
    try {
      const res = await fetch(`${API}/v1/planner/cases/${encodeURIComponent(caseId)}/assistant`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', credentials: 'same-origin', signal: ctrl.signal });
      status = res.status; data = await res.json().catch(() => ({}));
    } catch { status = ctrl.signal.aborted ? -1 : 0; }
    // Discarded if the case, the account or the session changed meanwhile.
    if (gen !== PA.gen || PA.caseId !== caseId || (state.me?.email || '') !== who || !state.session || status === -1) return;
    PA.busy = false; PA.ctrl = null;
    if (status === 200 && data.case_id === caseId) {
      const thread = PA.threads.get(paKey(caseId)) || [];
      thread.push({ role: 'user', text: (body.question || PA_CHIP_TEXT[chip]).slice(0, 4000) }, { role: 'assistant', text: String(data.answer).slice(0, 4000) });
      while (thread.length > 6 || thread.reduce((s, t) => s + t.text.length, 0) > 16000) thread.shift();
      PA.threads.set(paKey(caseId), thread);
      PA.answers.set(paKey(caseId), paSafeLinks({ ...data, base: data.case_revision, added: new Set() }));
      if (PA.status?.usage) PA.status.usage.requests.used += data.usage?.provider_calls || 1;
      if (q.value.trim() === question) q.value = '';
      paSync(); paState(); paDraw();
      paSay(`Answer ready${data.proposals?.length ? `, with ${data.proposals.length} draft${data.proposals.length === 1 ? '' : 's'} to review` : ''}. It is shown below the question.`);
      return;
    }
    paSync();
    if (status === 401) { paSay('Your session has ended. Sign in again to use the assistant.'); return; }
    paSay((PA_ERRORS[data.error] || (() => (status ? 'The assistant could not answer. Try again.' : 'No connection. Your question is still in the box: try again.')))(data));
  }
  const paFieldLabel = (kind, id) => PL.model.kinds[kind]?.fields.find((f) => f.id === id)?.label || human(id);
  const paFieldValue = (kind, id, v) => {
    const f = PL.model.kinds[kind]?.fields.find((x) => x.id === id);
    if (f?.kind === 'select') return f.options.find(([k]) => k === v)?.[1] || v;
    if (f?.kind === 'multi') return v.map((x) => f.options.find(([k]) => k === x)?.[1] || x).join(', ');
    if (f?.kind === 'ref') { const it = PL.view?.items.find((i) => i.id === v); return it ? plTitle(it) : v; }
    return Array.isArray(v) ? v.join('\n') : String(v);
  };
  const paText = (s) => esc(s).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
  // Safety net (the server already does this): an internal id in prose becomes the title it names, or is removed.
  const PA_REF_RE = /\b(?:cat:[a-z][a-z-]*\/[A-Za-z0-9_-]+|(?:int|orm|orc|off):[A-Za-z0-9_.-]+|itm_[A-Za-z0-9_-]{6,64}|case_[A-Za-z0-9_-]{6,64})/g;
  const paReadable = (text, a) => String(text ?? '').replace(PA_REF_RE, (ref) => {
    const id = ref.replace(/[.-]+$/, ''), tail = ref.slice(id.length);
    const t = (a.citations || []).find((c) => c.ref === id)?.title || (a.case_refs || []).find((c) => c.id === id)?.title || ((it) => (it ? plTitle(it) : ''))((PL.view?.items || []).find((i) => i.id === id));
    return t ? `“${t}”${tail}` : tail;
  }).replace(/\(\s*\)|\[\s*\]/g, '').replace(/[ \t]{2,}/g, ' ').replace(/ +([.,;:])/g, '$1').trim();
  // Safety net (the server already does this): outside the answer's own sources and the sources recorded in this case,
  // a link in the answer or in a proposal (any field, the note, a Sources list) is removed before it is shown or added.
  const PA_URL_RE = /\bhttps?:\/\/[^\s<>"'`)\]]+/gi;
  function paSafeLinks(a) {
    const ok = new Set([...(a.citations || []).map((c) => c.url), ...(PL.view?.items || []).flatMap((i) => (Array.isArray(i.data?.source_urls) ? i.data.source_urls : []))].filter(Boolean));
    const strip = (t) => String(t).replace(PA_URL_RE, (u) => (ok.has(u.replace(/[.,;:!?]+$/, '')) ? u : '[link removed]'));
    a.answer = strip(a.answer ?? '');
    a.points = (a.points || []).map((p) => ({ ...p, text: strip(p.text ?? '') }));
    a.missing_information = (a.missing_information || []).map(strip);
    a.proposals = (a.proposals || []).map((p) => ({ ...p, note: p.note ? strip(p.note) : p.note, data: Object.fromEntries(Object.entries(p.data || {}).map(([k, v]) => [k, typeof v === 'string' ? strip(v) : Array.isArray(v) && k === 'source_urls' ? v.filter((u) => ok.has(u)) : v]).filter(([k, v]) => !(k === 'source_urls' && Array.isArray(v) && !v.length))) }));
    return a;
  }
  function paDraw() {
    const out = PA.node?.querySelector('#pa-out');
    if (!out) return;
    const a = PA.answers.get(paKey(PA.caseId));
    if (!a) { out.innerHTML = ''; return; }
    const cites = a.citations || [];
    const stale = PL.view && PL.view.case.revision !== a.base;
    out.innerHTML = `<article class="pa-answer" aria-labelledby="pa-ans-h"><h4 id="pa-ans-h" class="pa-sub">Answer</h4><p class="lbl">${esc(paReadable(a.question, a))}${a.used_unsaved_draft ? ' · includes your unsaved changes' : ''}</p><div class="pa-text">${paText(paReadable(a.answer, a))}</div>` +
      (a.points?.length ? `<ul class="pa-points">${a.points.map((p) => `<li><span class="dst pa-basis pa-b-${esc(p.basis)}">${esc(PA_BASIS[p.basis] || 'Unknown basis')}</span> ${esc(paReadable(p.text, a))}${p.refs?.length ? ` <span class="lbl">[${p.refs.map((r) => { const i = cites.findIndex((c) => c.ref === r); return i >= 0 ? String(i + 1) : esc((a.case_refs || []).find((c) => c.id === r)?.title || 'your case'); }).join(', ')}]</span>` : ''}</li>`).join('')}</ul>` : '') +
      (a.missing_information?.length ? `<h4 class="pa-sub">Not established yet</h4><ul>${a.missing_information.map((m) => `<li>${esc(paReadable(m, a))}</li>`).join('')}</ul>` : '') +
      (cites.length ? `<h4 class="pa-sub">Sources</h4><ol class="pa-cites">${cites.map((c) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.title)}</a> <span class="lbl">${esc(human(c.kind))}${c.date ? ' · checked ' + esc(c.date) : ''}</span></li>`).join('')}</ol>` : '') +
      (a.proposals?.length ? `<h4 class="pa-sub">Drafts you can add</h4>${stale ? '<p class="rel-note">The case changed since this answer. Ask again for drafts based on the current plan.</p>' : ''}<ul class="pa-props">${a.proposals.map((p) => {
        const title = paReadable(p.data.title || p.data.question || p.data.scope || p.label, a);
        const added = a.added.has(p.id);
        return `<li class="pa-prop"><p><span class="dst">${esc(p.label)}${p.mode === 'fill_empty' ? ' · completes empty fields' : ''}</span> ${esc(String(title).slice(0, 160))}</p>` +
          `<div class="row"><button type="button" class="btn ghost" data-pa-review="${esc(p.id)}" aria-expanded="false" aria-controls="pa-rv-${esc(p.id)}">Review draft</button><button type="button" class="btn" data-pa-add="${esc(p.id)}"${added || stale ? ' disabled' : ''}>${added ? 'Added' : 'Add to plan'}</button></div>` +
          `<div class="pa-review" id="pa-rv-${esc(p.id)}" hidden><dl class="db-kv">${Object.entries(p.data).map(([k, v]) => `<dt>${esc(paFieldLabel(p.kind, k))}</dt><dd>${paText(paReadable(paFieldValue(p.kind, k, v), a))}</dd>`).join('')}</dl>${p.note ? `<p class="rel-note">${esc(paReadable(p.note, a))}</p>` : ''}<p class="rel-note">Adding creates a record of your team, then opens it so you can check and complete it.</p></div></li>`;
      }).join('')}</ul>` : '') +
      `<p class="rel-note">${esc(a.notice)}</p></article>`;
  }
  async function paOutClick(e) {
    const rv = e.target.closest('[data-pa-review]');
    if (rv) { const box = document.getElementById(`pa-rv-${rv.dataset.paReview}`); const show = box.hidden; box.hidden = !show; rv.setAttribute('aria-expanded', String(show)); rv.textContent = show ? 'Hide draft' : 'Review draft'; return; }
    const add = e.target.closest('[data-pa-add]');
    if (!add || PA.busy) return;
    const caseId = PA.caseId, a = PA.answers.get(paKey(caseId)), p = a?.proposals.find((x) => x.id === add.dataset.paAdd);
    if (!p || a.added.has(p.id) || !plActive(caseId)) return;
    await plFlush();
    if (!plActive(caseId) || PA.caseId !== caseId) return;
    if (PL.view.case.revision !== a.base) { paDraw(); paSay('The case changed since this answer, so this draft was not added. Ask again for an up-to-date draft.'); return; }
    add.disabled = true;
    let item = null;
    if (p.mode === 'fill_empty') {
      const cur = PL.view.items.find((i) => i.id === p.target_id);
      const fill = cur ? Object.fromEntries(Object.entries(p.data).filter(([k]) => cur.data[k] === undefined || cur.data[k] === '')) : {};
      if (cur && Object.keys(fill).length) { const r = await plSend(caseId, `/items/${cur.id}`, { data: { ...cur.data, ...fill } }); if (r.status === 200) item = r.data.item || cur; }
    } else item = await plAdd(caseId, p.kind, p.data);
    if (!plActive(caseId) || PA.caseId !== caseId) return;
    if (!item) { add.disabled = false; paSay('The draft was not added. Check the message above and try again.'); return; }
    a.added.add(p.id);
    a.base = PL.view.case.revision; // this addition is the only change since the answer: the other drafts stay valid
    paSay(`${p.label} added to your plan. It opens in the editor so you can check it.`);
    await plRenderTab();
    plEdit(item.kind || p.kind, item.id, document.querySelector(`[data-edit="${item.id}"]`), caseId);
  }

  // Physical comparison owns one disposable worker at a time; late responses never cross case boundaries.
  let PH = null;
  function phStop() { PH?.dispose?.(); PH = null; }
  async function phMount(caseId) {
    phStop(); const host = $('ph'), current = PH = { dispose: null };
    const alive = () => PH === current && host?.isConnected && plActive(caseId);
    try {
      const module = await import('/simulators/assets/planner-physics-ui.js?v=1');
      if (!alive()) return;
      const handle = await module.mountPlannerPhysics(host, { alive, view: () => PL.view,
        request: async (path, body, write) => {
          await plFlush(); if (!alive()) return {status:499,data:{error:'view_changed'}};
          const response = write ? await plSend(caseId,'/vision/physics'+path,body) : await api(`/v1/planner/cases/${caseId}/vision/physics${path}`,body ? {method:'POST',body:{...body,revision:plCase(caseId).revision}} : {});
          if (!alive()) return {status:499,data:{error:'view_changed'}};
          if (write && response.data.record) {
            const fresh = await api(`/v1/planner/cases/${caseId}/vision`);
            if (alive() && fresh.status===200) PL.view.operation_evidence=fresh.data.records;
          }
          return response;
        }
      });
      if (!alive()) handle.dispose(); else current.dispose=handle.dispose;
    } catch (error) { if (alive()) host.textContent='Physical comparison could not be loaded. '+error.message; }
  }

  // Operation evidence: local media, explicit frame sharing, reviewed observations and capacity scenarios.
  let PV = null, pvCvScript = null;
  function pvCvLoad() {
    if (window.WHOpenCV) return Promise.resolve(window.WHOpenCV);
    if (!pvCvScript) pvCvScript = new Promise((resolve,reject) => {
      const script=document.createElement('script');script.src='/assets/planner-opencv.js?v=1';
      script.onload=()=>window.WHOpenCV?resolve(window.WHOpenCV):reject(new Error('OpenCV interface unavailable'));
      script.onerror=()=>{script.remove();pvCvScript=null;reject(new Error('OpenCV interface unavailable'));};document.head.append(script);
    });
    return pvCvScript;
  }
  function pvStop() { phStop(); if (PV) { PV.ctrl?.abort(); PV.cv?.destroy(); if (PV.url) URL.revokeObjectURL(PV.url); PV = null; } }
  function pvHtml() {
    return `<section id="pv" class="panel"><h3>Observe the real operation</h3><p>1. Connect a source to a task. 2. Capture and review evidence. 3. Test capacity assumptions.</p><p class="rel-note">The original stays on your device. Source metadata and observations are saved privately. Only the frames you choose are sent to OpenAI when you explicitly request analysis. Reopen the original file to review it later.</p><div id="pv-live" role="status" aria-live="polite">Loading evidence…</div><div id="pv-work" hidden></div></section>`;
  }
  async function pvMount(caseId) {
    const host = $('pv'); if (!host) return;
    pvStop(); const s = PV = { caseId, host, records: [], frames: [], media: null, file: null, url: null, busy: false, ctrl: null };
    const $v = id => host.querySelector('#'+id), alive = () => PV === s && host.isConnected && plActive(caseId);
    const say = t => { if (alive()) $v('pv-live').textContent = t; };
    const request = async (path, body) => {
      const r = await api(`/v1/planner/cases/${caseId}/vision${path}`, body ? {method:'POST',body} : {});
      if (!alive()) return null;
      if (r.status !== 200) { say(`Could not complete this step: ${human(r.data.error || 'connection failed')}${r.data.field ? ' ('+human(r.data.field)+')' : ''}. Your local file is unchanged.`); return null; }
      return r.data;
    };
    const write = async (kind,data,id) => {
      if (!alive()) return null;
      await plFlush(); if (!alive()) return null;
      const r = await plSend(caseId,'/vision/records',{kind,data,...(id?{id}: {})},{key:id?`vision:${id}`:null});
      if (!alive()) return null;
      if (r.status !== 200) { say('Not saved. '+human(r.data.error || 'connection failed')+(r.data.field?' ('+human(r.data.field)+')':'')+'. Check the form or reload the case.'); return null; }
      const at=s.records.findIndex(x=>x.id===r.data.record.id); if(at<0)s.records.push(r.data.record);else s.records[at]=r.data.record;
      const fresh=await request('');if(!alive())return null;if(fresh)s.records=fresh.records;
      PL.view.operation_evidence=s.records;
      drawRecords(); say('Saved privately in this case.'); return r.data.record;
    };
    const initial=await request(''); if(!initial)return;
    s.records=initial.records;
    const tasks=PL.view.items.filter(i=>i.kind==='task');
    $v('pv-work').hidden=false;
    $v('pv-work').innerHTML=`<h4>1. Source and context</h4><details id="pv-source-details" open><summary>Source details and local file</summary><form id="pv-source" class="pl-form"><label>Saved source <select id="pv-existing"><option value="">New source</option></select></label><label>Image or video (up to 150 MB, 30 minutes)<input id="pv-file" type="file" accept="video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp" required></label><label>Source title<input name="title" maxlength="200" required></label><label>Task<select name="task_ref" required><option value="">Choose a task</option>${tasks.map(i=>`<option value="${esc(i.id)}">${esc(i.data.title)}</option>`).join('')}</select></label>${!tasks.length?`<p><a href="${plUrl('tasks')}">Add a task first</a>.</p>`:''}<label>Recording context<textarea name="source_context" maxlength="2000" placeholder="Date, shift, station, task conditions and variant; use roles instead of personal names." required></textarea></label><label>Sample coverage and omissions<textarea name="sampling" maxlength="2000" placeholder="Why this sample? How many variants or shifts? What exceptions and work are outside the camera view?" required></textarea></label><button class="btn" type="submit">Register source metadata</button></form></details><div id="pv-player"></div><p id="pv-match" class="rel-note"></p><button id="pv-remove-source" class="btn ghost" type="button">Remove selected source and its evidence</button><h4>2. Evidence from this source</h4><p>Review the whole recording, including exceptions. Selected frames cannot establish continuous cycle times or representative throughput.</p><div class="row"><button id="pv-capture" type="button" class="btn ghost">Capture current frame</button><button id="pv-clear" type="button" class="btn ghost">Clear selected frames</button></div><div id="pv-frames" style="display:flex;flex-wrap:wrap;gap:12px;margin:12px 0"></div><div id="pv-cv"></div><h4>Contextual interpretation with OpenAI</h4><form id="pv-analysis" class="pl-form"><label>Analysis language<select name="language"><option value="en">English</option><option value="es">Español</option></select></label><label><input name="consent" type="checkbox" required> I am authorised to share these selected frames and the source context with OpenAI. I have checked them for personal and confidential information. OpenAI’s data controls and retention terms apply.</label><button class="btn" type="submit" ${initial.analysis_available?'':'disabled'}>Analyze selected frames</button>${initial.analysis_available?'':'<p>OpenAI analysis is unavailable. OpenCV visual matching and manual observations remain available.</p>'}</form><div id="pv-ai"></div><details><summary>Record a manual observation or a complete accepted cycle</summary><form id="pv-manual" class="pl-form"><label>Title<input name="title" maxlength="200" required></label><label>Type<select name="type"><option value="visible_action">Visible action</option><option value="constraint">Constraint</option><option value="exception">Exception</option><option value="cycle">Complete accepted cycle</option></select></label><div class="row"><label>Start (seconds)<input name="start_s" type="number" min="0" step="0.01" required></label><button id="pv-start" type="button" class="btn ghost">Mark start now</button><label>End (seconds)<input name="end_s" type="number" min="0" step="0.01" required></label><button id="pv-end" type="button" class="btn ghost">Mark end now</button></div><label>What you observed<textarea name="statement" maxlength="2000" required></textarea></label><label>Limitations<textarea name="limitations" maxlength="2000" required></textarea></label><label>Review note and accepted-result criterion<textarea name="review_note" maxlength="2000" required></textarea></label><label><input name="complete" type="checkbox"> For a cycle: I saw the complete operation, from the same start event to the next, and confirmed an accepted result.</label><button class="btn" type="submit">Save reviewed observation</button></form></details><div id="pv-records"></div><h4>3. Capacity scenario</h4><p>Uses reviewed human cycles from one source. Enter robot assumptions separately. This calculation does not validate physical feasibility.</p><form id="pv-sim" class="pl-form">${[['robot_cycle_s','Hypothetical robot cycle (seconds)'],['intervention_s_per_cycle','Additional intervention / blocked time per cycle (seconds, excluding downtime already in availability)'],['availability','Availability, 0 to 1'],['accepted_fraction','Accepted fraction, 0 to 1'],['hours','Scheduled hours in the period'],['demand','Demand in accepted task cycles in that period']].map(([k,l])=>`<label>${l}<input name="${k}" type="number" min="0" step="any"${['availability','accepted_fraction'].includes(k)?' max="1"':''}></label>`).join('')}<label>Basis and limits of these assumptions<textarea name="assumptions" maxlength="2000" placeholder="Supplier quote, trial, or a hypothesis to test. No value is inferred from the video."></textarea></label><button class="btn" type="submit">Calculate scenario</button></form><div id="pv-results"></div><div id="pv-snapshots"></div><p><button class="btn ghost" id="pv-export" type="button">Export evidence and simulation handoff (JSON)</button></p>`;
    $v('pv-remove-source').onclick=async()=>{
      if(!s.media)return;
      if(!confirm('Remove this working source, its observations and scenarios? Submitted scopes and issued reports keep their original revision. Your local file is unchanged.'))return;
      const r=await plSend(caseId,'/vision/remove-source',{id:s.media.id});
      if(!alive())return;
      if(r.status!==200){say('Source was not removed. Reload the case and retry.');return;}
      s.records=s.records.filter(x=>!r.data.removed.includes(x.id));PL.view.operation_evidence=s.records;
      s.media=null;s.file=null;if(s.url)URL.revokeObjectURL(s.url);s.url=null;$v('pv-player').innerHTML='';$v('pv-match').textContent='';clearFrames();$v('pv-source').reset();$v('pv-source-details').open=true;$v('pv-source').querySelector('button').disabled=false;drawRecords();say('Source and its dependent evidence removed.');
    };
    const form=$v('pv-source'), manual=$v('pv-manual');
    function drawSources(){const el=$v('pv-existing'),v=el.value;el.innerHTML='<option value="">New source</option>'+s.records.filter(r=>r.kind==='media').map(r=>`<option value="${esc(r.id)}">${esc(r.data.title)}</option>`).join('');el.value=v;}
    function source(){if(!s.media){say('Register or select a source first.');return null;}return s.media;}
    function drawRecords(){
      drawSources();
      $v('pv-snapshots').innerHTML='<h4>Saved capacity scenarios</h4>'+s.records.filter(r=>r.kind==='scenario' && r.data.schema!=='whyhumanoid.physical-comparison/1').map(r=>`<details class="panel"><summary>Scenario snapshot · ${esc(r.data.computed_at || '')} · ${esc(human(r.data.status))}${r.source_changed ? ' · source review changed: recalculate' : ''}</summary><p>${esc(r.data.inputs.assumptions)}</p><p>${r.data.sample?.n || 0} cycle(s) in this dated sample. ${esc(r.data.limitations)}</p></details>`).join('');
      const list=s.records.filter(r=>r.kind==='observation' && (!s.media || r.data.media_ref===s.media.id));
      $v('pv-records').innerHTML='<h4>Saved observations</h4>'+(list.length?list.map(r=>`<article class="panel"><h5>${esc(r.data.title)}</h5><p>${esc(r.data.statement)}</p><p class="lbl">${esc(r.data.basis === 'computer_vision' ? 'OpenCV visual pattern matching' : r.data.basis === 'ai_interpretation' ? 'AI interpretation · OpenAI' : 'Manual observation')} · ${esc(human(r.data.status))} · ${r.data.start_s.toFixed(2)}–${r.data.end_s.toFixed(2)} s${r.data.model?' · '+esc(r.data.model):''}</p><p>${esc(r.data.limitations)}</p>${r.data.review_note?`<p>Review: ${esc(r.data.review_note)}</p>`:''}<button type="button" class="btn ghost" data-pv-seek="${r.data.start_s}">Go to source time</button><label>Review note<textarea maxlength="2000" data-pv-note="${esc(r.id)}"></textarea></label><div class="row"><button type="button" class="btn ghost" data-pv-review="${esc(r.id)}" data-status="reviewed">Mark reviewed</button><button type="button" class="btn ghost" data-pv-review="${esc(r.id)}" data-status="rejected">Reject</button></div></article>`).join(''):'<p>No observations saved for this source.</p>');
    }
    function clearFrames(){s.frames=[];$v('pv-frames').innerHTML='';$v('pv-ai').innerHTML='';s.cv?.refresh();}
    function drawFrames(){ $v('pv-frames').innerHTML=s.frames.map((f,i)=>`<figure style="margin:0;max-width:180px"><img src="data:image/jpeg;base64,${f.jpeg}" style="max-width:100%" alt="Selected frame ${i+1} at ${f.time_s.toFixed(2)} seconds"><figcaption>Frame ${i+1} · ${f.time_s.toFixed(2)} s</figcaption></figure>`).join(''); }
    $v('pv-existing').onchange=()=>{
      s.media=s.records.find(r=>r.id===$v('pv-existing').value)||null;clearFrames();$v('pv-results').innerHTML='';
      for(const k of ['title','task_ref','source_context','sampling'])form.elements[k].value=s.media?.data[k]||'';
      if(s.media&&s.file?.sha256!==s.media.data.sha256){s.file=null;if(s.url)URL.revokeObjectURL(s.url);s.url=null;$v('pv-player').innerHTML='';$v('pv-file').value='';}
      form.querySelector('button').disabled=Boolean(s.media);drawRecords();say(s.media?'Source selected. Reopen its original file to review the recording.':'Choose an image or video to register.');
    };
    $v('pv-file').onchange=async()=>{
      const file=$v('pv-file').files[0];s.file=null;clearFrames();if(s.url)URL.revokeObjectURL(s.url);$v('pv-player').innerHTML='';
      if(!file)return;
      if(file.size>150000000 || !['video/mp4','video/webm','video/quicktime','image/jpeg','image/png','image/webp'].includes(file.type)){say('Use a supported image or video under 150 MB.');return;}
      say('Reading the local file…');
      try{
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
        if(!alive() || $v('pv-file').files[0]!==file)return;
        if(s.media&&s.media.data.sha256!==hash){say('This file does not match the saved source. Choose the original file or register a new source.');return;}
        s.url=URL.createObjectURL(file);
        const el=document.createElement(file.type.startsWith('video/')?'video':'img');el.style.cssText='max-width:100%;max-height:420px;display:block;margin:16px 0';
        if(el.tagName==='VIDEO'){el.controls=true;el.preload='metadata';el.muted=true;el.playsInline=true;}else el.alt='Local operation source';
        const loaded=new Promise((resolve,reject)=>{el.addEventListener(el.tagName==='VIDEO'?'loadedmetadata':'load',resolve,{once:true});el.addEventListener('error',reject,{once:true});setTimeout(()=>reject(new Error('timeout')),10000);});
        el.src=s.url;$v('pv-player').append(el);await loaded;
        if(!alive() || $v('pv-file').files[0]!==file)return;
        let duration=el.tagName==='VIDEO'?el.duration:0;
        // Browser-recorded WebM may omit duration metadata. Seek locally to discover the end, then reset.
        if(el.tagName==='VIDEO' && duration===Infinity){
          await new Promise((resolve,reject)=>{const done=()=>{if(Number.isFinite(el.duration)){el.removeEventListener('durationchange',done);resolve();}};el.addEventListener('durationchange',done);el.currentTime=1e9;setTimeout(()=>{el.removeEventListener('durationchange',done);reject(new Error('duration'));},8000);});
          duration=el.duration;el.currentTime=0;
        }
        if(!Number.isFinite(duration)||duration>1800)throw new Error('duration');
        s.file={sha256:hash,filename:file.name,mime:file.type,bytes:file.size,duration_s:duration,el};
        if(!s.media&&!form.elements.title.value)form.elements.title.value=file.name.slice(0,200);
        $v('pv-match').textContent=`Local source ready · ${duration.toFixed(2)} s. ${s.media?'File matches the saved fingerprint.':'Register its metadata before saving observations.'}`;if(s.media)$v('pv-source-details').open=false;say('File ready. No media has been uploaded.');
      }catch{say('The file could not be read. Use a supported image or a browser-playable MP4/WebM video, no longer than 30 minutes.');}
    };
    form.onsubmit=async e=>{e.preventDefault();if(!s.file){say('Choose a local file first.');return;}const data={...s.file};delete data.el;for(const k of ['title','task_ref','source_context','sampling'])data[k]=form.elements[k].value;const r=await write('media',data);if(r){s.media=r;$v('pv-match').textContent='Source registered. The matching original is open locally.';$v('pv-source-details').open=false;drawSources();$v('pv-existing').value=r.id;form.querySelector('button').disabled=true;drawRecords();}};
    $v('pv-capture').onclick=()=>{
      if(!source()||!s.file){say('Open the matching original file first.');return;}if(s.frames.length>=4){say('Select up to four frames per analysis. Clear them to choose a new set.');return;}
      const el=s.file.el,time=el.tagName==='VIDEO'?el.currentTime:0;
      if(s.frames.some(f=>Math.abs(f.time_s-time)<.01)){say('This source time is already selected.');return;}
      try{
        if(el.tagName==='VIDEO' && el.readyState<2){say('Wait for the video frame to load.');return;}
        const w=el.videoWidth||el.naturalWidth,h=el.videoHeight||el.naturalHeight,scale=Math.min(1,512/w,512/h),c=document.createElement('canvas');c.width=Math.max(1,Math.floor(w*scale));c.height=Math.max(1,Math.floor(h*scale));c.getContext('2d').drawImage(el,0,0,c.width,c.height);
        let jpeg='';for(const q of [.7,.5,.3,.15]){jpeg=c.toDataURL('image/jpeg',q).split(',')[1];if(jpeg.length<=30000)break;}if(jpeg.length>30000){say('This frame is too detailed for the analysis limit. Choose a closer view.');return;}
        s.frames.push({time_s:time,jpeg});drawFrames();s.cv?.refresh();say(`${s.frames.length} frame(s) selected locally. Review them before sharing.`);
      }catch{say('Could not capture this frame. Try another source time.');}
    };
    $v('pv-clear').onclick=clearFrames;
    $v('pv-analysis').onsubmit=async e=>{
      e.preventDefault();if(!source()||!s.frames.length||s.busy)return;
      await plFlush();if(!alive())return;
      const revision=PL.view.case.revision,mediaId=s.media.id,frames=s.frames.map(f=>({...f})),button=e.target.querySelector('button');
      const data={revision,media_ref:mediaId,frames,consent:e.target.elements.consent.checked,language:e.target.elements.language.value};
      s.busy=true;button.disabled=true;s.ctrl=new AbortController();say('Analyzing your selected frames…');
      let out;try{const r=await fetch(`${API}/v1/planner/cases/${caseId}/vision/analyze`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data),credentials:'same-origin',cache:'no-store',signal:s.ctrl.signal});out=await r.json();if(!r.ok)throw new Error('response');}catch{if(alive())say('Analysis did not complete. Check your connection, quota or source and try again. Nothing has been added.');}finally{if(alive()){s.busy=false;button.disabled=false;}}
      if(!alive() || !out?.observations || s.media?.id!==mediaId || PL.view.case.revision!==revision){if(alive()&&out?.observations)say('The case changed during analysis. Ask again using the current case.');return;}
      $v('pv-ai').innerHTML=`<h4>OpenAI interpretation · draft</h4><p>${esc(out.summary)}</p><ul>${out.missing_measurements.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>${out.observations.map((o,i)=>`<article class="panel"><h5>${esc(o.title)}</h5><p>${esc(o.statement)}</p><p>${esc(o.limitations)}</p><p>${o.start_s.toFixed(2)}–${o.end_s.toFixed(2)} s · ${esc(out.model)}</p><button type="button" class="btn ghost" data-pv-proposal="${i}">Save as proposed observation</button></article>`).join('')}<p class="rel-note">${esc(out.notice)}</p>`;
      $v('pv-ai').querySelectorAll('[data-pv-proposal]').forEach(b=>b.onclick=async()=>{b.disabled=true;const r=await write('observation',out.observations[Number(b.dataset.pvProposal)]);if(!r&&alive())b.disabled=false;});say('Analysis ready. Check each observation against the original. Nothing has been saved.');
    };
    const nowTime=()=>s.file?.el.tagName==='VIDEO'?s.file.el.currentTime.toFixed(2):'0';
    $v('pv-start').onclick=()=>manual.elements.start_s.value=nowTime();$v('pv-end').onclick=()=>manual.elements.end_s.value=nowTime();
    manual.onsubmit=async e=>{e.preventDefault();if(!source())return;const d=Object.fromEntries(new FormData(manual));Object.assign(d,{media_ref:s.media.id,basis:'manual_observation',status:'reviewed',start_s:Number(d.start_s),end_s:Number(d.end_s),complete_accepted_cycle:manual.elements.complete.checked});const r=await write('observation',d);if(r)manual.reset();};
    host.addEventListener('click',async e=>{
      const seek=e.target.closest('[data-pv-seek]');if(seek){if(!s.file){say('Open the matching original file first.');return;}if(s.file.el.tagName==='VIDEO')s.file.el.currentTime=Number(seek.dataset.pvSeek);s.file.el.scrollIntoView({block:'center'});return;}
      const b=e.target.closest('[data-pv-review]');if(!b)return;const r=s.records.find(x=>x.id===b.dataset.pvReview);if(!r)return;const note=host.querySelector(`[data-pv-note="${r.id}"]`).value;if(!note.trim()){say('Add a review note before changing this observation.');return;}await write('observation',{...r.data,status:b.dataset.status,review_note:note},r.id);
    });
    $v('pv-sim').onsubmit=async e=>{
      e.preventDefault();if(!source())return;const inputs={media_ref:s.media.id};for(const [k,v]of new FormData(e.target))inputs[k]=k==='assumptions'?v:v===''?null:Number(v);
      const result=await request('/simulate',inputs);if(!result)return;
      const box=$v('pv-results');box.innerHTML=`<h4>${result.status==='not_estimable'?'Not estimable':'Hypothetical capacity'}</h4><p>${result.sample?`${result.sample.n} reviewed cycle(s): mean ${result.sample.mean_s.toFixed(2)} s, range ${result.sample.min_s.toFixed(2)}–${result.sample.max_s.toFixed(2)} s. Sample only.`:'No reviewed cycles for this source.'}</p>${result.outputs?`<dl class="db-kv"><dt>Hypothetical accepted capacity</dt><dd>${result.outputs.hypothetical_accepted_capacity.toFixed(1)} accepted cycles</dd><dt>Demand served</dt><dd>${result.outputs.demand_served.toFixed(1)} accepted cycles</dd><dt>Unmet demand</dt><dd>${result.outputs.unmet_demand.toFixed(1)} accepted cycles</dd></dl>`:`<p>Missing: ${result.missing.map(k=>esc(({robot_cycle_s:'hypothetical robot cycle',availability:'availability',accepted_fraction:'accepted fraction',intervention_s_per_cycle:'intervention time per cycle',hours:'scheduled hours',demand:'period demand'})[k]||k)).join('; ')}</p>`}<p class="rel-note">${esc(result.limitations)}</p><p><code style="white-space:normal;overflow-wrap:anywhere">Scheduled seconds × availability ÷ (robot cycle + extra intervention time) × accepted fraction</code></p><button type="button" class="btn ghost" id="pv-save-sim">Save scenario snapshot</button>`;
      $v('pv-save-sim').onclick=async()=>{const r=await write('scenario',inputs);if(r&&alive()){$v('pv-save-sim').disabled=true;say('Dated scenario saved. Recalculate after any source, review or assumption changes.');}};
    };
    $v('pv-export').onclick=()=>{
      const payload={schema:'whyhumanoid.operation-evidence/1',exported_at:new Date().toISOString(),case_id:caseId,case_revision:PL.view.case.revision,records:s.records,physical_simulation_handoff:{status:'requires_engineering',needed:['Calibrated scene geometry and scale','Exact robot and end-effector model','Object mass, friction and grasp requirements','Collision and motion constraints','Control policy and acceptance protocol'],note:'Video or a capacity calculation alone is not a digital twin or a validated robot policy.'}};
      const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='operation-evidence.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    if(initial.local_recognition?.technology==='OpenCV.js' && initial.local_recognition.version==='4.13.0')pvCvLoad().then(cv=>{
      if(!alive())return;
      s.cv=cv.mount({host:$v('pv-cv'),getFrames:()=>s.frames,getSource:()=>s.media,alive,save:data=>write('observation',data)});
    }).catch(()=>{if(alive())$v('pv-cv').innerHTML='<p>OpenCV visual matching could not load. Reload to try again; manual observations and OpenAI analysis remain available.</p>';});
    else $v('pv-cv').innerHTML='<p>OpenCV visual matching is currently unavailable. Manual observations and OpenAI analysis remain available.</p>';
    drawRecords();say('Ready. Choose a source; the original stays on this device.');
  }

  // ---- Industrial Diversification Planner (21 Dec 2026, assets/industrial-planner/) ----
  // Its files load the first time the section opens. IDP_V changes with their content (tools/test-industrial-planner.mjs).
  const IDP_V = 'b43dd0c82f8e';
  const plSwitch = '<nav class="pl-tabs" aria-label="Planners"><a href="#planner" aria-current="page">Deployment Planner</a><a href="#industrial">Industrial Diversification Planner</a></nav>';
  let idpFiles = null;
  function idpLoad() {
    if (window.IDPApp) return Promise.resolve();
    const add = (tag, attrs) => new Promise((resolve, reject) => { const n = Object.assign(document.createElement(tag), attrs); n.onload = resolve; n.onerror = () => { n.remove(); reject(new Error('not loaded')); }; document.head.append(n); });
    idpFiles ??= (async () => {
      await add('link', { rel: 'stylesheet', href: `/assets/industrial-planner/app.css?v=${IDP_V}` });
      for (const f of ['economics-core', 'industrial-planner/text', 'industrial-planner/model', 'industrial-planner/calc', 'industrial-planner/fonts', 'industrial-planner/report', 'industrial-planner/examples', 'industrial-planner/app']) await add('script', { src: `/assets/${f}.js?v=${IDP_V}` });
    })().catch((e) => { idpFiles = null; throw e; });
    return idpFiles;
  }
  async function showIndustrial(r) {
    const panel = $('db-panel');
    mark('planner');
    const t = claim('Industrial Diversification Planner');
    try { await idpLoad(); } catch { if (!stale(t)) { loaded(); panel.innerHTML = '<h2 id="db-title">Industrial Diversification Planner</h2><p class="db-empty">The Planner could not be loaded. Reload the page to try again.</p>'; } return; }
    if (stale(t)) return;
    loaded();
    await window.IDPApp.mount(panel, { api, signedIn: () => state.session, price: () => state.plan?.plan?.price || 'US$100 per year' }, r);
  }
  addEventListener('beforeunload', (e) => { if (window.IDPApp?.busy()) { window.IDPApp.flush(); e.preventDefault(); e.returnValue = ''; } });

  // ---- Views ----
  async function showPlanner(r) {
    const panel = $('db-panel');
    mark('planner');
    const t = claim('Deployment Planner');
    if (!state.session) { if (r.compareDep) pdStore(r.compareDep); loaded(); panel.innerHTML = plSwitch + '<h2 id="db-title">Deployment Planner</h2>' + (r.acceptanceResult ? `<p>Sign in with your email to plan an acceptance trial from the published result <b>${esc(r.acceptanceResult)}</b> in one of your projects. Drafts open with an active Planner.</p>` : '') + (r.compareDep ? `<p>Sign in with your email to compare <b>${esc(r.compareDep)}</b> with one of your projects. No subscription is needed; the comparison uses the evidence your access allows. After signing in, you return here.</p>` : '') + '<p>Lead a robot deployment for your company or a client in a private workspace: context, tasks, requirements, actions, options, costs and a first pilot. Sign in with your email to start; no subscription is needed.</p><p><a href="https://whyhumanoid.com/deployment-planner/">How the Planner works</a> · <a href="https://whyhumanoid.com/planner/agents/">AGENTE and PERSONA agent packages</a></p>'; return; }
    if (!(await plModel())) { loaded(); panel.innerHTML = '<h2 id="db-title">Deployment Planner</h2><p class="db-empty">The Planner could not be loaded. Reload the page to try again.</p>'; return; }
    if (stale(t)) return;
    if (r.compareDep) { pdStore(null); return plCompareChooser(r.compareDep, t); }
    if (r.acceptanceResult) return patChooser(r.acceptanceResult, t);
    if (!r.id && pdStored()) { const dep = pdStored(); pdStore(null); setHash(`planner/compare/${dep}`, false); return plCompareChooser(dep, t); }
    if (!r.id) return plShowList(t);
    // Every view of a case is drawn from the server's current state (render has already sent and awaited every pending
    // change), so the overview figures, history and review flags always include saved work.
    { const res = await plLoad(r.id, () => !stale(t)); if (stale(t)) return; if (res.status !== 200) { loaded(); panel.innerHTML = '<h2 id="db-title">Case not found</h2><p>This case is not in your account. <a href="#planner">Your cases</a></p>'; return; } }
    loaded();
    PL.tab = r.tab || 'overview';
    delete $('db-panel').dataset.where; // a navigation draws the tab afresh; only redraws in place keep typing
    if (r.tab === 'print') return plPrint();
    if (r.tab === 'replay') return plReplay(r, t);
    await plRenderTab();
  }
  // Conceptual task replay (24 Dec 2026). Each issued release can carry one frozen scene; the viewer and its local editor are
  // loaded on demand from /simulators/assets/task-replay/. Nothing edited here is saved or sent.
  const TR_V = '1';
  function plReplayLinks() {
    const rels = (PL.view.releases || []).filter((r) => r.has_task_replay);
    return `<section class="panel" id="pl-replay-links"><h3>Conceptual task simulation</h3><p class="rel-note">A simplified layout of one task with one option of your diagnosis: geometry only. It is not a physical simulation or a validation and gives no cycle time, capacity or safety result.</p>${rels.length ? `<ul class="ord-list">${rels.map((r) => `<li><a href="${plUrl('replay', '/' + esc(r.id))}">Simulation of the diagnosis issued ${when(r.issued_at)}</a> <span class="lbl">frozen with release ${esc(r.id)}</span></li>`).join('')}</ul>` : '<p class="db-empty">No issued diagnosis of this case includes a simulation yet.</p>'}<p><a class="btn ghost" href="${plUrl('replay', '/example')}">Open the synthetic example</a></p></section>`;
  }
  async function plReplay(r, t) {
    const panel = $('db-panel'), c = PL.view.case;
    const back = `<p><a href="${plUrl('diagnostic')}">${esc(c.name)} · Diagnostic</a></p>`;
    panel.innerHTML = `${back}<h2 id="db-title">Conceptual task simulation</h2><div id="pl-replay"><p class="lbl">Loading…</p></div>`;
    const host = $('pl-replay');
    let mod, model;
    try { [mod, model] = await Promise.all([import(`/simulators/assets/task-replay/view.js?v=${TR_V}`), import(`/simulators/assets/task-replay/model.mjs?v=${TR_V}`)]); }
    catch { host.innerHTML = '<p class="notice">The simulation could not be loaded in this browser. The PDF lists the same layout, evidence and physical tests.</p>'; return; }
    if (stale(t) || !host.isConnected) return;
    if (r.release === 'example') {
      host.innerHTML = '<p><button type="button" class="btn ghost" data-ex="transfer">Mobile transfer (humanoid)</button> <button type="button" class="btn ghost" data-ex="station">Fixed station (cobot)</button></p><div></div>';
      const slot = host.lastElementChild;
      const show = (k) => { slot.innerHTML = ''; mod.mount(slot, model.EXAMPLES[k], { language: r.lang, mode: 'example' }); };
      host.querySelectorAll('[data-ex]').forEach((b) => b.addEventListener('click', () => show(b.dataset.ex)));
      show('transfer');
      return;
    }
    const res = await api(`/v1/planner/cases/${PL.id}/releases/${r.release}`);
    if (stale(t) || !host.isConnected) return;
    if (res.status === 403) { host.innerHTML = `<p class="notice">This simulation opens with the delivered diagnostic of this case, for the account that owns it. Sign in with that account, or <a href="${plUrl('replay', '/example')}">open the synthetic example</a>.</p>`; return; }
    if (res.status !== 200) { host.innerHTML = `<p class="notice">This diagnosis is not in this case or this account. <a href="${plUrl('diagnostic')}">Back to the diagnostic</a></p>`; return; }
    const scene = res.data.release.content?.task_replay;
    if (!scene) { host.innerHTML = '<p class="db-empty">This issued diagnosis has no conceptual simulation.</p>'; return; }
    mod.mount(host, scene, { language: r.lang, mode: 'frozen', releaseId: r.release });
  }
  async function plShowList(t) {
    const r = await api('/v1/planner/cases');
    if (stale(t)) return;
    loaded();
    const cases = r.status === 200 ? r.data.cases : [];
    const pl = { active: 'Planner open', pending: 'Diagnostic paid · Planner opens at delivery', none: 'Free workspace' };
    const clientProjects = PL.model.agent_intake_enabled === true;
    $('db-panel').innerHTML = plSwitch + `<div class="db-panel-head"><div><h2 id="db-title">Deployment Planner</h2><p>Start by describing the task and adding evidence about how it works today. When the plan is open, compare the cost of each option, assign preparation and decide what the pilot must prove. An existing data subscription keeps planning open for your cases. A delivered Custom Report opens and populates the plan from the same case. <a href="https://whyhumanoid.com/deployment-planner/">How the Planner works and an example</a></p><p><a href="https://whyhumanoid.com/planner/agents/">AGENTE and PERSONA workflows and downloads</a></p></div></div>` +
      `<form id="pl-new" class="pl-add pl-new"><label><span class="lbl">Project name</span><input name="name" type="text" maxlength="200" required placeholder="For example: packing line, store-to-ward deliveries"></label><label><span class="lbl">Objective (optional)</span><input name="objective" type="text" maxlength="4000"></label>${clientProjects ? `<label><span class="lbl">Deployment company or client (optional)</span><input name="client" type="text" maxlength="200"></label><label><span class="lbl">Planning role</span><select name="planning_role"><option value="company">Deployment company</option><option value="integrator">Integrator for a client</option><option value="consultant">Consultant</option><option value="other">Other project lead</option></select></label><label><span class="lbl">Your organisation (optional)</span><input name="planning_organisation" type="text" maxlength="200"></label>` : ''}<button class="btn" type="submit">Create a case</button></form>` +
      (cases.length ? `<ul class="pl-cases">${cases.map((c) => `<li class="panel"><h3><a href="#planner/${esc(c.id)}">${esc(c.name)}</a></h3>${c.client ? `<p class="lbl">Client: ${esc(c.client)}${c.planning_organisation ? ` · Led by ${esc(c.planning_organisation)}` : ''}</p>` : ''}${c.objective ? `<p>${esc(c.objective)}</p>` : ''}<p class="pl-meta"><span class="state">${esc(PL_PHASE[c.phase] || c.phase)}</span> <span class="lbl">${esc(pl[c.planner] || c.planner)}${c.archived ? ' · archived' : ''}</span></p>` +
        `<p class="pl-figs">${c.planner === 'active' ? `<span>${c.overview.actions.open} open actions</span><span class="${c.overview.actions.overdue ? 'bad' : ''}">${c.overview.actions.overdue} overdue</span><span class="${c.overview.actions.blocked ? 'warn' : ''}">${c.overview.actions.blocked} blocked</span><span>${c.overview.next_milestone ? `Next milestone: ${esc(c.overview.next_milestone.title)}, ${esc(plFmtDate(c.overview.next_milestone.due_on))}` : 'No upcoming milestone'}</span>` : ''}<span>${c.overview.open_questions} open questions</span><span>${c.overview.requirement_unknowns} requirements with unknowns</span></p>` +
        (c.recent_changes.length ? `<p class="lbl">Last change ${when(c.recent_changes[0].at)}: ${esc(c.recent_changes[0].summary)}</p>` : '') + '</li>').join('')}</ul>` : '<p class="db-empty">No cases yet. Create one above: a name is enough to start.</p>');
    if(plHasIntegratorTransfer()) {
      const note=document.createElement('p');note.className='notice';note.textContent='An integrator comparison is ready in this browser session. Choose or create a case, then review it in Options. Saving still requires your confirmation and the existing Planner access.';
      $('pl-new').before(note);
      for(const a of document.querySelectorAll('.pl-cases a[href^="#planner/"]'))a.setAttribute('href',a.getAttribute('href')+'/options');
    }
    $('pl-new').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      f.querySelector('button').disabled = true;
      const c = await api('/v1/planner/cases', { method: 'POST', body: { name: f.elements.name.value, objective: f.elements.objective.value, ...(clientProjects ? {context: { ...(f.elements.client.value.trim()?{company_name:f.elements.client.value.trim()}:{}), planning_role:f.elements.planning_role.value, ...(f.elements.planning_organisation.value.trim()?{planning_organisation:f.elements.planning_organisation.value.trim()}:{}) }} : {}) } });
      f.querySelector('button').disabled = false;
      if (c.status === 201) { location.hash = `#planner/${c.data.case.id}/${plHasIntegratorTransfer()?'options':'context'}`; return; }
      notice(c.data.error === 'case_limit_reached' ? 'You have the maximum number of open cases. Archive one to create another.' : 'The case could not be created. Check the name and try again.', true);
    });
  }
  async function plRenderTab() {
    const v = PL.view, c = v.case, tab = PL.tab, id = PL.id, tok = viewToken;
    const open = v.planner.active;
    const nav = `<nav class="pl-tabs" aria-label="Case sections">${PL_TABS.filter(([k]) => (k !== 'evidence' || PL.model.operation_evidence_enabled) && (k !== 'physics' || PL.model.physical_simulation_enabled) && (k !== 'suppliers' || PL.model.procurement_enabled)).map(([k, l]) => `<a href="${plUrl(k)}"${k === tab ? ' aria-current="page"' : ''}>${PL_ICONS[k]}<span>${esc(l)}</span></a>`).join('')}</nav>`;
    const head = `<p class="lbl"><a href="#planner">Your cases</a> / ${esc(c.name)}</p><div class="db-panel-head"><div><h2 id="db-title">${esc(c.name)}</h2><p><span class="state">${esc(PL_PHASE[c.phase] || c.phase)}</span> <span class="lbl">${open ? (v.planner.source === 'internal' ? 'Planner open · internal access' : 'Planner open') : v.planner.status === 'pending' ? 'Diagnostic paid · the plan opens at delivery' : 'Free workspace'}${c.archived ? ' · archived' : ''} · revision ${c.revision}</span></p>${PL.model.agent_intake_enabled ? '<button class="btn ghost" type="button" id="pl-refresh-agent">Refresh saved project</button>' : ''}</div></div>${nav}`;
    const guide = PL_GUIDE[tab] || PL_GUIDE.overview;
    const sec = `<div class="pl-sec">${PL_ICONS[tab] || ''}<div><h3 class="pl-sec-h">${esc(tab === 'compare' ? 'Compare with a published deployment' : (PL_TABS.find(([k]) => k === tab) || [, 'Overview'])[1])}</h3><p class="pl-sec-p">${esc(guide.lead)}</p><div id="pl-asst-slot"></div>${guide.prompts?.length ? `<ul class="pl-sec-l">${guide.prompts.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${['evidence', 'physics', 'suppliers', 'compare', 'acceptance'].includes(tab) ? '' : '<button type="button" class="pl-ex-jump pl-ex-to" data-ex-jump="ex">See the example</button>'}</div></div>`;
    const save = `<p id="pl-save" class="lbl pl-save${PL.saveText?.[1] ? ' bad' : ''}" role="status" aria-live="polite">${esc(PL.saveText?.[0] || '')}</p>`;
    const flags = v.review.length ? `<div class="notice" role="note">${v.review.map((f) => `<p>${esc(f.message)}</p>`).join('')}</div>` : '';
    let body;
    if (PL_ENTITLED.has(tab) && !open) body = plLocked(tab);
    else if (tab === 'evidence') body = pvHtml();
    else if (tab === 'physics') body = '<section id="ph" class="panel"><p>Preparing the physical comparison…</p></section>';
    else if (tab === 'context') body = plContextHtml();
    else if (tab === 'tasks') body = `${plAddForm('task', 'New task')}${plRecordList('task', (i) => (i.data.characteristics || []).length + ' characteristics')}`;
    else if (tab === 'requirements') body = `${plAddForm('requirement', 'New requirement', '<label><span class="lbl">Level</span><select name="level"><option value="mandatory">Mandatory</option><option value="preferred">Preferred</option></select></label>')}${plRecordList('requirement', (i) => [i.data.level, i.data.fit && i.data.fit !== 'compatible' ? human(i.data.fit) : '', i.data.unknowns ? 'unknowns recorded' : ''].filter(Boolean).map(human).join(' · '))}`;
    else if (tab === 'diagnostic') body = await plDiagnosticHtml() + plReplayLinks();
    else if (tab === 'plan') body = plPlanHtml();
    else if (tab === 'options') body = `<h3>Integrator selection</h3><p>Prepare a source-linked proposal for this case. Review and confirm before saving candidate options. <a href="/integrators/#integrator-selection">Start from the public directory</a>.</p><div id="pl-integrator-selection"></div>${plAgenteComparison()}<h3>Options</h3>${plAddForm('option', 'New option')}${plRecordList('option', (i) => [i.data.approach ? human(i.data.approach) : '', i.data.provider || '', i.data.quote_amount !== undefined ? `${i.data.quote_amount} ${i.data.quote_currency || ''} (${human(i.data.quote_basis || 'basis not stated')})` : 'no cost value'].filter(Boolean).map(esc).join(' · '))}<h3>Assumptions</h3>${plAddForm('assumption', 'New assumption')}${plRecordList('assumption', (i) => esc([i.data.value, i.data.unit].filter(Boolean).join(' ')) + (i.data.basis ? ' · ' + esc(human(i.data.basis)) : ''))}<h3>Economic scenarios</h3><p class="rel-note">Results are scenarios based on your inputs, not measured ROI. A supplier charge is not the whole cost to your company.</p>${plAddForm('scenario', 'New scenario')}${plRecordList('scenario', (i) => (i.economics_results?.errors ? 'inputs incomplete' : `${(i.economics_results?.results || []).length} scenarios`))}`;
    else if (tab === 'suppliers') body = pcHtml();
    else if (tab === 'pilot') body = plPilotHtml();
    else if (tab === 'history') body = plHistoryHtml();
    else if (tab === 'export') body = plExportHtml();
    else if (tab === 'compare') body = await plCompareTabHtml();
    else if (tab === 'acceptance') body = await patTabHtml();
    else body = plOverviewHtml() + fieldPanel();
    // A tab body that needed its own read (the diagnostic) is drawn only if this case is still the one on screen.
    if (viewToken !== tok || PL.id !== id || PL.view !== v) return;
    const typing = plCapture();
    const asstKeep = plAsstKeep();
    // Two columns on wide screens: the guidance (with the planning assistant) and the case's own controls on the left, a
    // read-only fictional example on the right. On narrow screens everything stacks in the same order as the source.
    // The assistant sits in the guidance, right after the section's lead and before its checklist, the example and the
    // controls: compact and closed until opened, so help is found on the first screen of the step, even on a phone.
    // Reading and keyboard order are that same order; the assistant is the same element across redraws.
    phStop();
    $('db-panel').innerHTML = head + `<div class="pl-split${tab === 'suppliers' ? ' pl-wide' : ''}"><div class="pl-guide">${sec}</div>${['evidence', 'physics', 'suppliers', 'compare', 'acceptance'].includes(tab) ? '' : plExampleHtml(tab, { caseId: id })}<div class="pl-body" id="pl-body" tabindex="-1">${save}${tab === 'overview' || tab === 'history' ? flags : ''}${body}</div></div>`;
    document.getElementById('pl-refresh-agent')?.addEventListener('click',async()=>{
      const g=plGuard(id);
      if(document.querySelector('#pl-media-form [name=media_file]')?.files.length){notice('Finish the selected upload before refreshing the project.',true);return;}
      await plFlush();
      if(!plActive(id))return;
      if(plCase(id).failed.size){notice('Resolve the unsaved change before loading agent updates.',true);return;}
      if((await plLoad(id,g)).applied){delete $('db-panel').dataset.where;await plRenderTab();}
    });
    plWireTab(tab);
    if(tab==='options'&&open)plIntegratorSelection(id);
    wireFieldPanel();
    if (tab === 'overview' || (tab === 'options' && open)) wlPlanMount(c.name, plUrl(tab));
    if(tab === 'context' && PL.model.agent_intake_enabled && PL.view.planner.active) plMediaMount(id);
    if (tab === 'evidence' && open) pvMount(id);
    if (tab === 'physics' && open && PL.model.physical_simulation_enabled) phMount(id);
    plAsstMount(id, tab, asstKeep);
    plRestore(typing);
    plShowFailed(PL.id);
  }
  // A redraw (for example the refresh after the record editor closes) never erases what the user has started typing in
  // the panel: changed fields and the focus (with the caret) of the same case and tab are put back as they were.
  const plKey = (el) => {
    const f = el.closest('form');
    if (el.id) return '#' + el.id;
    if (f?.dataset.add && el.name) return `add:${f.dataset.add}:${el.name}`;
    if (f?.id && el.name) return `${f.id}:${el.name}`;
    return null;
  };
  const plDirty = (el) => (el.type === 'checkbox' || el.type === 'radio' ? el.checked !== el.defaultChecked : el.tagName === 'SELECT' ? [...el.options].some((o) => o.selected !== o.defaultSelected) : el.value !== el.defaultValue);
  function plCapture() {
    const panel = $('db-panel');
    const where = `${PL.id}|${PL.tab}`;
    if (panel.dataset.where !== where) { panel.dataset.where = where; return null; }
    const values = [];
    panel.querySelectorAll('input,textarea,select').forEach((el) => { if (el.closest('.pl-ex') || el.closest('.pl-asst')) return; const k = plKey(el); if (k && plDirty(el)) values.push([k, el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value]); });
    const a = document.activeElement;
    const focus = a && panel.contains(a) && !a.closest('.pl-asst') ? plKey(a) : null;
    return { values, focus, caret: focus && typeof a.selectionStart === 'number' ? [a.selectionStart, a.selectionEnd] : null };
  }
  function plRestore(t) {
    if (!t) return;
    const panel = $('db-panel');
    const find = (k) => [...panel.querySelectorAll('input,textarea,select')].find((el) => plKey(el) === k);
    for (const [k, v] of t.values) { const el = find(k); if (!el) continue; if (typeof v === 'boolean') el.checked = v; else el.value = v; }
    const f = t.focus && find(t.focus);
    if (f) { f.focus({ preventScroll: true }); if (t.caret) try { f.setSelectionRange(t.caret[0], t.caret[1]); } catch { /* not a text field */ } }
  }
  function plHasIntegratorTransfer(){try{return !!sessionStorage.getItem('wh.integrator-selection.transfer.v1');}catch{return false;}}
  async function plIntegratorSelection(id){
    const root=document.getElementById('pl-integrator-selection'),guard=plGuard(id);
    if(!root)return;
    root.textContent='Loading the supervised selector…';
    try{
      const {mountSelection}=await import('/assets/integrator-selection-ui.js?v=0.1.0');
      if(!root.isConnected||!plActive(id))return;
      await mountSelection(root,{planner:{view:PL.view,model:PL.model,
        saveDraft:body=>api(`/v1/planner/cases/${id}/intake/draft`,{method:'POST',body}),
        onSaved:async()=>{if(!plActive(id))return;if((await plLoad(id,guard)).applied)await plRenderTab();},
      }});
    }catch{if(root.isConnected)root.textContent='The selector could not load. Use the public directory and existing options form.';}
  }
  function plLocked(tab) {
    const what = { evidence: 'private operation evidence and capacity scenarios', plan: 'actions and milestones in list, board and timeline views', options: 'options, quotes, assumptions and economic scenarios', pilot: 'the pilot definition, declared progress and decisions', export: 'print view, CSV and JSON exports, and read-only access for your agents' }[tab];
    const st = PL.view.planner.status;
    // No subscription sales (22 Dec 2026): this part opens with a delivered diagnostic, or with an existing entitlement.
    return `<div class="panel pl-locked"><h3>Opens with a delivered diagnostic</h3><p>This part holds ${esc(what)}. A delivered Robot integration diagnostic opens it, populated from its professional release. An existing data subscription or Planner access keeps it open.</p><p><a class="btn" href="https://whyhumanoid.com/robot-deployment-report/">See the Robot deployment report</a></p><p>${st === 'pending' ? '<b>Your diagnostic is paid and in preparation.</b> This part opens at delivery.' : 'Your context, tasks and requirements are the information the diagnostic starts from. <a href="' + plUrl('diagnostic') + '">Request the diagnostic</a> (US$1,000, one-off, after we confirm the information is sufficient).'}</p></div>`;
  }
  function plOverviewHtml() {
    const v = PL.view, o = v.overview, c = v.case, open = v.planner.active;
    const phases = PL.model.owner_phases.includes(c.phase) ? PL.model.owner_phases : [c.phase, ...PL.model.owner_phases];
    return plAgenteSteps() + `<form id="pl-case" class="pl-form panel" novalidate><div class="q-f"><label for="pl-name">Project name</label><input id="pl-name" name="name" type="text" maxlength="200" value="${esc(c.name)}" required></div><div class="q-f"><label for="pl-obj">Objective</label><textarea id="pl-obj" name="objective" rows="2" maxlength="4000">${esc(c.objective)}</textarea></div>` +
      `<div class="q-f"><label for="pl-phase">Phase</label><select id="pl-phase" name="phase"${!PL.model.owner_phases.includes(c.phase) ? ' aria-describedby="pl-phase-hint"' : ''}>${phases.map((p) => `<option value="${p}"${p === c.phase ? ' selected' : ''}${!PL.model.owner_phases.includes(p) ? ' disabled' : ''}>${esc(PL_PHASE[p] || p)}</option>`).join('')}</select>${!PL.model.owner_phases.includes(c.phase) ? '<p class="q-hint" id="pl-phase-hint">Set by the diagnostic while it is in progress.</p>' : ''}</div></form>` +
      `<div class="pl-figs-grid">${open ? `<div><span class="lbl">Open actions</span><b>${o.actions.open}</b></div><div><span class="lbl">Overdue</span><b class="${o.actions.overdue ? 'bad' : ''}">${o.actions.overdue}</b>${o.actions.overdue ? ` <a href="${plUrl('plan', '?f=overdue')}">See them</a>` : ''}</div><div><span class="lbl">Blocked</span><b class="${o.actions.blocked ? 'warn' : ''}">${o.actions.blocked}</b>${o.actions.blocked ? ` <a href="${plUrl('plan', '?f=blocked')}">See them</a>` : ''}</div><div><span class="lbl">Done</span><b>${o.actions.done}</b></div><div><span class="lbl">Next milestone</span><b>${o.next_milestone ? esc(o.next_milestone.title) + ' · ' + esc(plFmtDate(o.next_milestone.due_on)) : 'None'}</b></div>` : ''}<div><span class="lbl">Open questions</span><b>${o.open_questions}</b></div><div><span class="lbl">Requirements with unknowns</span><b>${o.requirement_unknowns}</b></div></div>` +
      `<p class="rel-note">Completing an action is progress on your plan. It is not, by itself, readiness for a pilot or a verified deployment.</p>` +
      `<h3>Recent changes</h3>${v.history.length ? `<ul class="ord-list">${v.history.slice(0, 8).map((e) => `<li><span class="lbl">${when(e.at)}${e.actor !== 'owner' ? ' · ' + esc(e.actor === 'operator' ? 'our analyst' : 'system') : ''}</span> ${esc(e.summary)}</li>`).join('')}</ul><p><a href="${plUrl('history')}">Full history</a></p>` : '<p class="db-empty">No changes yet.</p>'}` +
      `<p class="row"><button class="btn ghost" type="button" id="pl-archive">${c.archived ? 'Restore this case' : 'Archive this case'}</button></p>`;
  }
  function plAgenteComparison() {
    const options = plItems('option').filter((item) => item.status !== 'rejected');
    const scenarios = plItems('scenario').filter((item) => item.data.economics);
    const optionRows = options.map((item) => {
      const o = item.data;
      const terms = [o.commercial_mode, o.investment].filter(Boolean).map(human).join(' · ');
      const quote = o.quote_amount == null ? 'Amount pending' : [o.quote_amount, o.quote_currency, o.quote_scope, o.quote_basis ? human(o.quote_basis) : '', o.quote_date].filter(Boolean).join(' · ');
      return `<tr><th scope="row">${plEditBtn(item)}<small>${esc(terms || human(o.approach || 'scope pending'))}</small></th><td>${esc(quote)}</td><td>${esc([o.setup_scope, o.operating_scope].filter(Boolean).join(' / ') || 'Scope to confirm')}</td><td>${esc(o.responsibility || 'Owner to assign')}</td><td>${esc([o.dependencies, o.proof_needed].filter(Boolean).join(' / ') || 'Validation to define')}</td></tr>`;
    }).join('');
    const tables = scenarios.map((item) => {
      const file = item.data.economics;
      const rows = item.economics_results?.results || [];
      const unit = file.task?.unit || 'accepted task';
      const metric = (out) => out?.status === 'ok'
        ? `${file.currency} ${Number(out.value).toLocaleString('en-GB', { maximumFractionDigits: 2 })} / ${unit}`
        : 'Not estimable' + (out?.missing?.length ? ' · ' + out.missing.map((x) => human(x.split('.').at(-1))).join(', ') : '');
      const basis = [file.task?.name, file.task?.acceptance, file.task?.demand?.value == null ? '' : `${file.task.demand.value} units/year`, file.task?.horizon_years?.value == null ? '' : `${file.task.horizon_years.value} years`].filter(Boolean).join(' · ');
      return `<h4>${plEditBtn(item)}</h4><p class="rel-note">${esc(basis || 'Define a common task, acceptance criteria and period.')}</p>${rows.length ? `<div class="pl-compare" tabindex="0" role="region" aria-label="Cost comparison"><table><thead><tr><th scope="col">Scenario</th><th scope="col">Full cost per accepted unit</th></tr></thead><tbody><tr><th scope="row">Current process</th><td>${esc(metric(rows[0].outputs.baseline_cost_per_accepted_task))}</td></tr>${rows.map((r) => `<tr><th scope="row">${esc(r.label)}</th><td>${esc(metric(r.outputs.total_cost_per_accepted_task))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="rel-note">Add a scenario and its cost inputs to compare it with the current process.</p>'}`;
    }).join('');
    return `<section class="panel" aria-labelledby="pl-agente-compare"><p class="lbl">AGENTE</p><h3 id="pl-agente-compare">Compare deployment options</h3><p>Keep supplier quotes separate from the cost of the whole rollout. Compare the same accepted work against today’s process, and record who owns each part.</p>${optionRows ? `<div class="pl-compare" tabindex="0" role="region" aria-label="Options and responsibilities"><table><thead><tr><th scope="col">Option</th><th scope="col">Quote</th><th scope="col">Setup and operation</th><th scope="col">Responsible</th><th scope="col">Dependencies and proof</th></tr></thead><tbody>${optionRows}</tbody></table></div>` : '<p class="rel-note">Add the relevant options below, including process improvements, purchase, rental or an operated service.</p>'}${tables || '<p class="rel-note">Add an economic scenario below to compare unit costs on a shared basis.</p>'}</section>`;
  }
  function agenteMethod(intro, openCaseTabs = false) {
    // The built app projects the six labels and glyphs from Deployments. The raw development page still has
    // working step links and labels when the template from the build is absent.
    const steps = [
      ['agente-goal', 'Align the goal', 'overview'],
      ['agente-context', 'Gather context', 'context'],
      ['agente-tools', 'Equip the agent', 'options'],
      ['agente-tests', 'Navigate in loops', 'pilot'],
      ['agente-coordination', 'Tie agents together', 'plan'],
      ['agente-outcomes', 'Evaluate and evolve', 'pilot'],
    ];
    const template = $('wh-agente-icons');
    const items = steps.map(([id, name, tab]) => {
      const row = template?.content.querySelector(`[data-agente-step="${id}"]`)?.innerHTML ?? `<span>${name}</span>`;
      return `<li>${openCaseTabs ? `<a href="${plUrl(tab)}">${row}</a>` : `<span class="pl-agente-label">${row}</span>`}</li>`;
    });
    const url = template?.dataset.methodUrl ?? '/deployments/#agente';
    const label = template?.dataset.methodLabel ?? 'Learn how AGENTE works';
    return `<div class="pl-agente-method"><p>${esc(intro)} <a href="${esc(url)}">${esc(label)}</a>.</p><ol class="pl-agente-steps" aria-label="The six steps of AGENTE">${items.join('')}</ol></div>`;
  }
  function plAgenteSteps() {
    return `<section class="panel" aria-labelledby="pl-agente-heading">
      <h3 id="pl-agente-heading">AGENTE</h3>
      ${agenteMethod('Move from the task and evidence to a deployment decision.', true)}
    </section>`;
  }
  function plContextHtml() {
    const ctx = PL.view.case.context || {};
    const groups = new Map();
    for (const f of PL.model.context_fields) { const k = f.section || 'Company'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
    const photos = groups.get('Photos and video');
    groups.delete('Photos and video');
    const fieldsHtml = (fields) => fields.map((f) => fieldHtml(f, ctx[f.id], {}) + (f.extra ? fieldHtml(f.extra, ctx[f.extra.id], {}) : '')).join('');
    return `<form id="q-form" class="pl-ctx" novalidate>${photos ? `<section id="pl-visual-evidence" class="panel"><h4>Show us the work</h4><p>Photos and short videos help us understand the equipment, layout, normal cycle and exceptions before comparing solutions. Share only material you are authorised to share. Use private links, avoid identifiable people or confidential details, and tell us when recording is unavailable.</p>${fieldsHtml(photos)}</section>` : ''}${[...groups].map(([name, fields]) => `<section class="panel"><h4>${esc(name)}</h4>${fieldsHtml(fields)}</section>`).join('')}</form>`;
  }
  async function plDiagnosticHtml() {
    const r = await api(`/v1/planner/cases/${PL.id}/diagnostic`);
    if (r.status !== 200) return '<p class="db-empty">The diagnostic status could not be loaded.</p>';
    const d = r.data, q = d.request, form = await formFor('humanoid-adoption-assessment', true);
    PL.diag = d;
    const labels = Object.fromEntries((form?.fields || []).flatMap((f) => (f.extra ? [f, f.extra] : [f])).map((f) => [f.id, f.label]));
    const operationEvidence = d.operation_evidence?.length ? `<details><summary>${d.operation_evidence_frozen ? 'Frozen operation evidence in the submitted scope' : 'Operation evidence to include with this request'}</summary><p>Saved evidence for the tasks in scope is submitted with this revision. Original media and frame bytes are not sent. AI interpretations and team reviews retain their attribution. Later edits do not revise a submitted scope or an issued report.</p><ul>${d.operation_evidence.filter(r => r.kind !== 'scenario').map(r => `<li>${esc(r.data.title)}${r.kind === 'observation' ? ` · ${esc(human(r.data.basis))} · ${esc(r.data.status)} · ${r.data.start_s}–${r.data.end_s} s` : ' · source metadata'}</li>`).join('')}</ul></details>` : '';
    const questions = plItems('question');
    const qs = `<h3>Questions from our review</h3>${questions.length ? `<ul class="pl-list">${questions.map((i) => `<li>${plEditBtn(i)} <span class="lbl">${esc(plStatus('question', i.status))}${i.data.answer ? '' : ' · not answered'}</span></li>`).join('')}</ul>` : '<p class="db-empty">No questions.</p>'}${plAddForm('question', 'Add your own question or note')}`;
    if(d.payment_method==='bank_transfer' && q?.status!=='paid') return agenteMethod('Your report applies the same AGENTE method to the evidence in this case.')+deploymentRequest+operationEvidence+qs;
    const steps = '<p>1. Your context, tasks and requirements → 2. Our review of whether they are sufficient → 3. Payment link (US$1,000, one-off, no subscription) → 4. The PDF within 24 hours of confirmed payment, with this plan populated from the same professional release.</p>';
    let state_;
    if (!q || ['rejected', 'paid'].includes(q.status) && !d.other_open_request) state_ = q?.status === 'paid' ? `<div class="notice">Paid. ${d.request.order_id ? `<a href="#reports/${esc(d.request.order_id)}">Order and delivery deadline</a>.` : ''} The plan opens here when the diagnostic is delivered.</div>` : (d.other_open_request ? `<div class="notice">Another diagnostic request is open in your account${d.other_open_request.case_id ? ` (<a href="#planner/${esc(d.other_open_request.case_id)}/diagnostic">its case</a>)` : ''}. One request can be open at a time.</div>` : `<button class="btn" type="button" id="pl-diag-start">Request the diagnostic for this case · no payment yet</button>`);
    else if (['draft', 'needs_information'].includes(q.status)) state_ = (q.review_note ? `<div class="notice"><b>Our review:</b> ${esc(q.review_note)}</div>` : '') + (d.problems.length ? `<div class="notice error"><p><b>Still needed before submitting:</b></p><ul>${d.problems.map((p) => `<li>${esc(labels[p.field] || human(p.field))}: ${esc(PL_PROBLEM[p.problem] || human(p.problem))} ${p.field === 'tasks' ? `<a href="${plUrl('tasks')}">Tasks</a>` : `<a href="${plUrl('context')}">Context</a>`}</li>`).join('')}</ul></div>` : `<form id="pl-diag-submit" class="q-ack"><label><input type="checkbox" name="ack" required> ${esc(labels.acknowledgement || 'I have reviewed this information and am authorised to share it for this report.')}</label><div class="row"><button class="btn" type="submit">Submit for review · no payment</button></div></form>`);
    else if (q.status === 'submitted') state_ = '<div class="notice">Submitted for our review. We will email you a payment link once the information is sufficient, or ask for what is missing here. No payment or deadline has started. Later changes to this case are not part of the submitted scope.</div>';
    else if (q.status === 'approved') state_ = `<div class="notice">Your information was reviewed and approved. Pay US$1,000 once, with no subscription; the report deadline starts at confirmed payment. The approved scope is fixed: later edits here do not change it.</div><button class="btn" type="button" id="pl-diag-pay" data-request="${esc(q.id)}">Pay US$1,000 for this diagnostic</button>`;
    else state_ = `<p>${esc(human(q.status))}</p>`;
    if(d.delivered_release) state_=`<div class="notice">Delivered. Your PDF and populated plan are ready. <a href="${plUrl('history')}">Open the report and original release</a>.</div>`;
    else if(d.automation) {
      if(q?.status==='submitted')state_='<p>Your form is being assessed by AI. Clarifications and scope acceptance happen here before payment.</p>';
      if(q?.status==='approved')state_=`<p>Read and accept the scope below, then pay US$1,000 once. The AI-generated report and populated Planner are delivered together within 24 hours of confirmed payment.</p><button class="btn" type="button" id="pl-diag-pay" data-request="${esc(q.id)}">Pay US$1,000 for this diagnostic</button>`;
      state_+=automaticScopeHtml(d.automation);
    }
    const preview = q && ['draft', 'needs_information'].includes(q.status) ? `<details class="pl-preview"><summary>What will be sent (from this case)</summary>${form ? requestAnswers(form, d.derived) : ''}</details>` : q?.answers ? `<details class="pl-preview"><summary>What was submitted (revision ${q.revision})</summary>${form ? requestAnswers(form, q.answers) : ''}</details>` : '';
    const answers = q && !['draft', 'needs_information'].includes(q.status) ? q.answers || {} : d.derived || {};
    const visuals = mediaLinks(answers.site_photos).length + mediaLinks(answers.site_videos).length + (answers.uploaded_media_manifest ? answers.uploaded_media_manifest.split('\n').filter(l=>l.startsWith('pm_')).length : 0);
    const brief = `<div class="notice"><b>Report audience</b> ${esc(answers.report_audience ? answerText((form?.fields || []).find((f) => f.id === 'report_audience') || {}, answers.report_audience) : 'Mixed audience')}. <b>Process evidence</b> ${visuals ? `${visuals} private visual reference${visuals === 1 ? '' : 's'}` : 'No photos or videos yet'}. <a href="${plUrl('context')}">Review audience, photos and videos</a>.</div>`;
    return `${agenteMethod('Your report applies the same AGENTE method to the evidence in this case.')}${steps}${brief}${q ? `<p class="lbl">Request ${esc(q.id)} · ${esc(human(q.status))} · revision ${q.revision}</p>` : ''}${state_}${preview}${operationEvidence}${qs}`;
  }
  function plFilterItems(items) {
    const f = PL.filters, q = f.q.trim().toLowerCase();
    return items.filter((i) => (!f.status || i.status === f.status) && (!f.overdue || plOverdue(i)) && (!f.blocked || i.status === 'blocked') && (!q || JSON.stringify(i.data).toLowerCase().includes(q)));
  }
  function plPlanHtml() {
    const qf = new URLSearchParams((location.hash.split('?')[1]) || '');
    if (qf.get('f') === 'overdue') { PL.filters.overdue = true; PL.filters.blocked = false; } else if (qf.get('f') === 'blocked') { PL.filters.blocked = true; PL.filters.overdue = false; }
    const vw = PL.planView, f = PL.filters;
    const actions = plFilterItems(plItems('action'));
    const views = [['list', 'List'], ['board', 'Board'], ['timeline', 'Timeline']].map(([k, l]) => `<button type="button" class="pl-vw" data-view="${k}" aria-pressed="${vw === k}">${l}</button>`).join('');
    const filters = `<form class="upd-f pl-filters" id="pl-filters" aria-label="Filter actions"><label><span class="lbl">Status</span><select name="status"><option value="">Any</option>${PL_COLUMNS.map(([k, l]) => `<option value="${k}"${f.status === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label><label><span class="lbl">Text</span><input type="search" name="q" value="${esc(f.q)}" autocomplete="off"></label><label class="upd-check"><input type="checkbox" name="overdue"${f.overdue ? ' checked' : ''}> <span>Overdue only</span></label><label class="upd-check"><input type="checkbox" name="blocked"${f.blocked ? ' checked' : ''}> <span>Blocked only</span></label></form>`;
    const move = (i) => `<label class="pl-move"><span class="sr">Status of ${esc(plTitle(i))}</span><select data-move="${esc(i.id)}" aria-label="Status of ${esc(plTitle(i))}">${PL_COLUMNS.map(([k, l]) => `<option value="${k}"${i.status === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
    let content;
    if (vw === 'board') {
      content = `<div class="pl-board">${PL_COLUMNS.map(([k, l]) => { const col = actions.filter((i) => i.status === k); return `<section class="pl-col" aria-labelledby="col-${k}"><h4 id="col-${k}">${l} <span class="lbl">${col.length}</span></h4><ul>${col.map((i) => `<li class="pl-card">${plEditBtn(i)}<p class="lbl">${[i.data.owner_label, i.due_on ? 'due ' + plFmtDate(i.due_on) : ''].filter(Boolean).map(esc).join(' · ')}</p>${plBadge(i)}${move(i)}</li>`).join('') || '<li class="db-empty">None</li>'}</ul></section>`; }).join('')}</div>`;
    } else if (vw === 'timeline') {
      const dated = [...plItems('milestone'), ...actions].filter((i) => i.due_on).sort((a, b) => a.due_on.localeCompare(b.due_on));
      const months = new Map();
      for (const i of dated) { const m = i.due_on.slice(0, 7); if (!months.has(m)) months.set(m, []); months.get(m).push(i); }
      const undated = actions.filter((i) => !i.due_on);
      content = (dated.length ? `<ol class="pl-time">${[...months].map(([m, list]) => `<li><h4>${esc(new Date(m + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }))}</h4><ul>${list.map((i) => `<li class="${i.kind === 'milestone' ? 'pl-ms' : ''}"><span class="lbl">${esc(plFmtDate(i.due_on))} · ${i.kind === 'milestone' ? 'Milestone' : 'Action'} · ${esc(plStatus(i.kind, i.status))}</span> ${plEditBtn(i)} ${plBadge(i)}</li>`).join('')}</ul></li>`).join('')}</ol>` : '<p class="db-empty">Nothing dated yet.</p>') + (undated.length ? `<h4>No date</h4><ul class="pl-list">${undated.map((i) => `<li>${plEditBtn(i)} ${plBadge(i)}</li>`).join('')}</ul>` : '');
    } else {
      content = actions.length ? `<div class="db-scroll"><table class="db-table pl-table"><thead><tr><th scope="col">Action</th><th scope="col">Status</th><th scope="col">Due</th><th scope="col">Responsible</th><th scope="col">Priority</th></tr></thead><tbody>${actions.map((i) => `<tr><td data-label="Action">${plEditBtn(i)} ${plBadge(i)}</td><td data-label="Status">${move(i)}</td><td data-label="Due">${esc(plFmtDate(i.due_on)) || '<span class="lbl">no date</span>'}</td><td data-label="Responsible">${esc(i.data.owner_label || '')}</td><td data-label="Priority">${esc(human(i.data.priority || ''))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="db-empty">No action matches.</p>';
    }
    const ms = plItems('milestone');
    return `<h3>Actions</h3>${plAddForm('action', 'New action', '<label><span class="lbl">Due (optional)</span><input name="due" type="date"></label>')}<div class="pl-viewbar" role="group" aria-label="View">${views}</div>${filters}<p class="lbl" role="status">${actions.length} of ${plItems('action').length} actions shown</p>${content}` +
      `<h3>Milestones</h3>${plAddForm('milestone', 'New milestone', '<label><span class="lbl">Date (optional)</span><input name="due" type="date"></label>')}${ms.length ? `<ul class="pl-list">${ms.map((i) => `<li>${plEditBtn(i)} ${plBadge(i)}<span class="lbl">${esc(plStatus('milestone', i.status))}${i.due_on ? ' · ' + esc(plFmtDate(i.due_on)) : ''}</span></li>`).join('')}</ul>` : '<p class="db-empty">No milestones yet.</p>'}`;
  }
  // Field notes have no case input, storage or autosave. Only enumerated values leave the browser.
  const fieldChoices = {
    reporter: ['Who operated the robot?', 'Individual owner', 'Customer team', 'Service operator'],
    platform: ['Robot family', 'Unitree G1', 'Unitree H1', 'Unitree R1', 'Other biped', 'Wheeled manipulator', 'Other or withheld'],
    task: ['Repeated task', 'Pick and place', 'Transport', 'Inspection', 'Assembly', 'Cleaning', 'Other repeated task'],
    setting: ['Setting', 'Home', 'Workplace', 'Lab or classroom', 'Other or withheld'],
    stage: ['Stage', 'Trial', 'Routine use', 'Stopped or abandoned'],
    control: ['Normal control mode', 'Autonomous', 'Supervised autonomy', 'Teleoperation', 'Mixed or unknown'],
    duration: ['Session length', 'Under 30 minutes', '30 minutes to under 2 hours', '2 to under 8 hours', '8 hours or longer', 'Unknown'],
    coverage: ['Which attempts did you count?', 'Every attempt in the session', 'Selected attempts only', 'Unknown'],
    basis: ['How were results counted?', 'Robot logs', 'Manual tally', 'Estimate'],
    issue: ['Main difficulty', 'Grasp', 'Navigation', 'Perception', 'Power or heat', 'Network', 'Other', 'None observed', 'Unknown'],
  };
  function fieldPanel() {
    const choices = Object.entries(fieldChoices).map(([key, [title, ...options]]) =>
      `<label class="q-f">${title}<select required name="${key}"><option value="">Choose…</option>${options.map(x => `<option>${x}</option>`).join('')}</select></label>`).join('');
    return `<details class="panel" id="pl-field"><summary><strong>Share a field report · optional</strong></summary>
      <p>Have you operated a real robot? Include failed or abandoned runs. Choose one continuous session, one configuration and one task. Report each session only once. Skip simulations and vendor demos.</p>
      <p>Decide what counts as completion before counting. Include retries as new attempts. If you only recorded part of the session, choose selected attempts. Count an attempt as assisted if someone had to intervene, including a reset or takeover. Routine remote control is recorded separately.</p>
      <form class="pl-form" autocomplete="off">
      <fieldset style="min-width:0;border:0;padding:0;margin:0"><div class="pl-grid2">${choices}
      ${['Attempts', 'Completed without intervention', 'Completed after intervention', 'All attempts requiring intervention'].map((title,i) =>
        `<label class="q-f">${title}<input type="number" name="count${i}" required min="${i ? 0 : 1}" max="1000000" step="1"></label>`).join('')}</div>
      <p>Exact counts stay in this tab. The report excludes your name, email, case, files, location and dates. Rare combinations may still be recognizable. Choose a broader category or skip sharing if unsure.</p>
      <button type="button" class="btn ghost" data-review>Review report</button></fieldset>
      <div hidden data-preview><h4>What Why Humanoid? will receive</h4><pre style="white-space:pre-wrap;overflow-wrap:anywhere"></pre>
      <p>Our contact service delivers this to the editorial inbox with our support address as the reply address. The service processes network information for abuse prevention. <a href="/privacy/" target="_blank" rel="noopener">Privacy</a></p>
      <p>We review submissions as self-reported evidence. Only grouped findings may appear in Deployments and Benchmarks. We cannot trace a report back to your account for later edits.</p>
      <label><input type="checkbox" data-consent> I observed this session, have permission to share it and agree to editorial review and aggregate use.</label>
      <button type="button" class="btn" data-send disabled>Send reviewed report</button></div>
      <p role="status"></p></form></details>`;
  }
  function fieldReport(form) {
    const values = new FormData(form);
    const report = { protocol: 'WH field v1', evidence: 'Self-reported · aggregate use only' };
    for (const [key, [, ...allowed]] of Object.entries(fieldChoices)) {
      if (!allowed.includes(values.get(key))) throw Error('Choose a listed option for each field.');
      report[key] = values.get(key);
    }
    const counts = [0,1,2,3].map(i => values.get('count' + i));
    if (counts.some(x => !/^\d{1,7}$/.test(x) || Number(x) > 1000000)) throw Error('Enter whole counts for all four fields.');
    const [n, clean, helped, assisted] = counts.map(Number);
    if (!n || helped > assisted || clean + assisted > n) throw Error('Check the counts. Assisted attempts must include assisted completions. Unassisted completions plus all assisted attempts cannot exceed total attempts.');
    const band = x => x === n ? '100%' : x === 0 ? '0%' : x * 4 < n ? 'under 25%' : x * 2 < n ? '25 to under 50%' : x * 4 < 3*n ? '50 to under 75%' : '75 to under 100%';
    report.attempts = n < 10 ? '1–9' : n < 50 ? '10–49' : n < 100 ? '50–99' : n < 500 ? '100–499' : '500+';
    report.completed = band(clean + helped);
    report.completedWithoutIntervention = band(clean);
    report.intervention = band(assisted);
    return JSON.stringify(report, null, 2);
  }
  function wireFieldPanel() {
    const form = document.querySelector('#pl-field form');
    if (!form) return;
    const get = selector => form.querySelector(selector);
    const preview = get('[data-preview]'), consent = get('[data-consent]'), send = get('[data-send]'), status = get('[role=status]');
    let reviewed = '', pending = false;
    form.onsubmit = e => e.preventDefault();
    function resetReview() {
      reviewed = ''; preview.hidden = true; consent.checked = false; send.disabled = true; status.textContent = '';
    }
    for (const event of ['input','change']) get('fieldset').addEventListener(event, resetReview);
    get('[data-review]').onclick = () => {
      resetReview();
      if (!form.reportValidity()) return;
      try {
        reviewed = fieldReport(form);
        get('pre').textContent = reviewed;
        preview.hidden = false;
      } catch (e) { status.textContent = e.message; }
    };
    consent.onchange = () => { send.disabled = !consent.checked || !reviewed || pending; };
    send.onclick = async () => {
      if (pending || !reviewed || !consent.checked) return;
      try { if (fieldReport(form) !== reviewed) return resetReview(); } catch { return resetReview(); }
      pending = true;
      send.disabled = consent.disabled = get('fieldset').disabled = true;
      status.textContent = 'Sending…';
      try {
        const response = await fetch(API + '/v1/contact', {
          method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Planner field report', email: SUPPORT, subject: 'WH field v1 · aggregate use consented', message: reviewed }),
        });
        if (!response.ok || (await response.json()).ok !== true) throw Error();
        form.replaceChildren(status);
        status.textContent = 'Accepted for editorial review. No individual result has been published.';
      } catch {
        pending = false;
        consent.disabled = get('fieldset').disabled = false;
        resetReview();
        status.textContent = 'Delivery unconfirmed. Your entries are still here. Review before retrying.';
      }
    };
  }

  const fieldGuides = {
    handling: ['Object handling', 'Repeat the same pick with a new object, grip and camera angle. Which attempts fail, and how often does a person step in?', 'robochallenge-table30', 'RoboChallenge Table30', 'droid', 'DROID', 'maniskill', 'ManiSkill', 'Check the gripper and camera setup against recorded demonstrations. Vary friction and object pose in simulation, then replay failures on site.'],
    mobility: ['Walking with a load', 'Can the robot complete the route with its actual payload, turns and stops without a takeover?', 'humanoidbench', 'HumanoidBench', 'unifolm-wbt-dataset-unitree', 'UniFoLM WBT', 'mujoco', 'MuJoCo', 'Check whether training motions cover your robot and load. Vary payload and floor contact in simulation. Measure route completion on the actual floor.'],
    sequence: ['Multi-step tasks', 'After an interruption, can the robot finish the entire sequence without a reset? Record both step and end-to-end success.', 'calvin', 'CALVIN', 'calvin', 'CALVIN', 'pybullet', 'PyBullet', 'Check command sequences and starting states in the data. Change object layout in simulation and repeat with unseen layouts on site.'],
  };
  function pilotGuides() {
    return `<section class="panel"><h3>From research to a site test</h3><p>Choose the closest task. Use benchmark protocols to design a test. Dataset coverage and simulation results cannot predict your site success rate.</p>${Object.entries(fieldGuides).map(([key,[title,question,b,bn,d,dn,s,sn,guide]]) => {
      const saved = plPilotQuestion(key);
      return `<details><summary><strong>${title}</strong></summary><p>${guide}</p><p><a target="_blank" rel="noopener" href="/benchmarks/results/${b}/">Benchmark · ${bn}</a> · <a target="_blank" rel="noopener" href="/datasets/#ds-${d}">Dataset · ${dn}</a> · <a target="_blank" rel="noopener" href="/simulators/${s}/">Simulator · ${sn}</a></p><p>${question}</p>${saved ? `<button type="button" class="btn ghost" data-edit="${esc(saved.id)}">Open saved question</button>` : PL.view.case.archived ? '' : `<button type="button" class="btn ghost" data-pilot-question="${key}">Save test question to project</button>`}</details>`;
    }).join('')}</section>`;
  }
  const PILOT_DATA_QUESTIONS = {
    access: ['Access and export', 'Which robot logs, failed attempts and human corrections can our team access during the pilot? In what format can we export them, and what can we take with us if we change providers?'],
    reuse: ['Training and reuse', 'Who can use raw records and derived data for training, evaluation or other customers? What approvals, retention limits and deletion terms apply, and what rights do we keep over task-specific improvements?'],
    improvement: ['Measuring improvement', 'Which model version will use the pilot data, and how will we compare it with a baseline on the same task? For a repeatable task, agree the acceptance rule, sample size and interventions per 100 accepted cycles under comparable conditions.'],
  };
  const pilotPrompt = key => PILOT_DATA_QUESTIONS[key] || fieldGuides[key];
  const plPilotQuestionSource = (key) => 'Pilot data: ' + pilotPrompt(key)[0];
  const plPilotQuestion = (key) => plItems('question').find((item) => item.data.asked_by === plPilotQuestionSource(key) || item.data.question === pilotPrompt(key)[1]);
  function plPilotDataHtml() {
    const questions = Object.entries(PILOT_DATA_QUESTIONS).map(([key, [title, prompt]]) => {
      const saved = plPilotQuestion(key);
      const button = saved
        ? `<button type="button" class="btn ghost" data-edit="${esc(saved.id)}" aria-label="Edit ${esc(title.toLowerCase())} question">${saved.data.answer ? 'Open answer' : 'Add answer'}</button>`
        : PL.view.case.archived ? '' : `<button type="button" class="btn ghost" data-pilot-question="${key}" aria-label="Save ${esc(title.toLowerCase())} question">Save to project</button>`;
      return `<li><strong>${esc(title)}</strong><p>${esc(saved?.data.question ?? prompt)}</p>${button}</li>`;
    }).join('');
    return `<section id="pl-pilot-data" class="panel" aria-labelledby="pl-pilot-data-title"><h3 id="pl-pilot-data-title">Pilot data and model improvements</h3><p>Use these questions to compare offers and record what your team agrees with the provider. Saved questions belong to this project.</p><ul class="pl-list">${questions}</ul><p><a href="/deployments/#deployment-data">See the deployment evidence</a></p></section>`;
  }
  function plPilotHtml() {
    const p = plItems('pilot')[0];
    const pilot = p ? `<form id="pl-pilot" class="pl-form panel" novalidate><p class="lbl">${esc(PL_ORIGIN[p.origin])}</p>${plFormHtml('pilot', p)}</form>` : '<p>No pilot yet.</p><button type="button" class="btn" id="pl-pilot-new">Define a pilot</button>';
    return `<h3>Pilot</h3>${pilot}${pilotGuides()}${fieldPanel()}${plPilotDataHtml()}<h3>Decisions</h3>${plAddForm('decision', 'New decision')}${plRecordList('decision', (i) => esc(i.data.decided_on ? plFmtDate(i.data.decided_on) : 'no date'))}`;
  }
  function plHistoryHtml() {
    const v = PL.view, open = v.planner.active;
    const rel = v.releases.length ? (open ? `<ul class="pl-list">${v.releases.map((r) => `<li><b>Professional diagnosis</b> <span class="lbl">issued ${when(r.issued_at)}${r.approved_revision ? ' · approved information revision ' + r.approved_revision : ''}</span> <button type="button" class="btn ghost" data-rel-read="${esc(r.id)}">Read</button> <button type="button" class="btn ghost" data-rel-pdf="${esc(r.id)}">Download PDF</button> <button type="button" class="btn ghost" data-rel-cmp="${esc(r.id)}">Compare with the current plan</button></li>`).join('')}</ul><div id="pl-rel-out" aria-live="polite"></div>` : '<p>The professional diagnosis is available with the Planner.</p>') : '<p class="db-empty">No professional diagnosis yet.</p>';
    return `<h3>Professional diagnosis</h3>${rel}<h3>Changes and decisions</h3>${v.history.length ? `<ol class="pl-hist">${v.history.map((e) => `<li><span class="lbl">${when(e.at)} · revision ${e.revision} · ${esc(e.actor === 'operator' ? 'our analyst' : e.actor === 'system' ? 'system' : 'your team')}</span> ${esc(e.summary)}</li>`).join('')}</ol>` : '<p class="db-empty">No changes yet.</p>'}`;
  }
  function plReleaseHtml(rel) {
    const c = rel.content || {};
    const list = (arr, fn) => (arr && arr.length ? `<ul class="ord-list">${arr.map(fn).join('')}</ul>` : '<p class="db-empty">None.</p>');
    const kv = (o, keys) => `<dl class="db-kv">${keys.filter((k) => o && nz(o[k])).map((k) => `<dt>${esc(human(k))}</dt><dd>${esc(Array.isArray(o[k]) ? o[k].join('\n') : o[k])}</dd>`).join('')}</dl>`;
    return `<article class="panel pl-release"><h3>Professional diagnosis, issued ${when(rel.issued_at)}</h3><p class="lbl">Content ${esc((rel.content_sha256 || '').slice(0, 12))} · PDF ${esc((rel.pdf?.sha256 || '').slice(0, 12))}</p><p>${esc(c.summary || '')}</p><p><b>Recommendation:</b> ${esc(human(c.recommendation || ''))}. ${esc(c.recommendation_rationale || '')}</p>${rel.pdf?.name?.startsWith('agente-release-') ? agenteMethod('This report follows the same AGENTE method as the plan populated from this release.') : ''}` +
      `<h4>Task priorities</h4>${list(c.priorities, (p) => `<li><b>${esc(p.task)}</b> (${esc(human(p.priority))}): ${esc(p.rationale)}</li>`)}<h4>Alternatives</h4>${list(c.alternatives, (a) => `<li><b>${esc(a.title)}</b> ${a.approach ? '· ' + esc(human(a.approach)) : ''}${a.provider ? ' · ' + esc(a.provider) : ''}${a.quote_amount !== undefined ? ` · ${esc(a.quote_amount)} ${esc(a.quote_currency || '')} (${esc(human(a.quote_basis || ''))})` : ''}${a.constraints ? `<br>${esc(a.constraints)}` : ''}${(a.source_urls || []).map((u) => ' ' + link(u, 'source')).join('')}</li>`)}` +
      `<h4>Provider options</h4>${list(c.providers, (p) => `<li><b>${esc(p.name)}</b> · confidence ${esc(p.confidence)}${p.role ? ' · ' + esc(p.role) : ''}: ${esc(p.rationale)}</li>`)}${c.provider_scope_note ? `<p class="rel-note">${esc(c.provider_scope_note)}</p>` : ''}<h4>Economics</h4>${kv(c.economics, ['currency', 'period', 'notes'])}<h4>Preparation</h4>${list(c.preparation, (p) => `<li>${esc(p.title)}${p.details ? ': ' + esc(p.details) : ''}</li>`)}<h4>First pilot proposal</h4>${kv(c.pilot, ['scope', 'measures', 'targets', 'acceptance', 'review_criteria', 'stop_criteria', 'next_decisions'])}</article>`;
  }
  function plCompareHtml(cmp) {
    const label = { unchanged: 'Unchanged', progressed: 'Status or date updated', edited: 'Edited by your team', removed: 'Removed by your team' };
    return `<section class="panel"><h3>Current plan compared with the diagnosis</h3><p class="rel-note">${esc(cmp.note)}</p><p class="pl-figs">${Object.entries(cmp.counts).map(([k, n]) => `<span>${n} ${esc(k === 'added' ? 'added by your team' : (label[k] || k).toLowerCase())}</span>`).join('')}</p><div class="db-scroll"><table class="db-table"><thead><tr><th scope="col">Record</th><th scope="col">Type</th><th scope="col">State</th><th scope="col">As issued</th><th scope="col">Now</th></tr></thead><tbody>${cmp.records.map((x) => `<tr><td>${esc(x.original?.data?.title || x.current?.data?.title || x.source_key)}</td><td>${esc(PL.model.kinds[x.kind].label)}</td><td>${esc(label[x.state])}</td><td>${esc(x.original ? plStatus(x.kind, x.original.status) + (x.original.due_on ? ' · ' + x.original.due_on : '') : '')}</td><td>${esc(x.current ? plStatus(x.kind, x.current.status) + (x.current.due_on ? ' · ' + x.current.due_on : '') : 'removed')}</td></tr>`).join('')}</tbody></table></div>${cmp.added.length ? `<h4>Added by your team</h4><ul class="ord-list">${cmp.added.map((a) => `<li>${esc(PL.model.kinds[a.kind].label)}: ${esc(a.title)}</li>`).join('')}</ul>` : ''}</section>`;
  }
  function plExportHtml() {
    return `<h3>Export</h3><div class="row"><a class="btn ghost" href="${plUrl('print')}">Print view (save as PDF)</a><button class="btn ghost" type="button" data-dl="export/actions.csv">Actions and milestones (CSV)</button><button class="btn ghost" type="button" data-dl="export/requirements.csv">Requirements (CSV)</button><button class="btn ghost" type="button" data-dl="export.json">Whole plan (JSON)</button></div>` +
      `<h3>Access for ChatGPT, Claude and your agents</h3><p>Choose one of your API keys to read this case through the HTTP API and the MCP tools <code>get_deployment_plan</code> and <code>get_deployment_plan_gaps</code>. A key without access to this case cannot see it; revoking applies at once.</p>${PL.model.agent_intake_enabled ? `<p>Optional permissions below let your agent prepare drafts, transfer files or request the report. They never authorise payment. <a href="https://whyhumanoid.com/agents/planner-intake.md" target="_blank" rel="noopener noreferrer">Agent setup and file transfer guide</a></p><p>Project: <a href="${plUrl('context')}">${esc(PL.view.case.name)}</a>. Share this project link with your agent after configuring its connection.</p>` : ''}<div id="pl-grants" aria-live="polite"><p class="lbl">Loading…</p></div>`;
  }
  async function plGrants(caseId) {
    const host = $('pl-grants');
    if (!host) return;
    const r = await api(`/v1/planner/cases/${caseId}/grants`);
    if (!host.isConnected) return;
    if (r.status !== 200) { host.innerHTML = '<p class="db-empty">Agent access could not be loaded.</p>'; return; }
    const { grants, keys } = r.data;
    const active = grants.filter((g) => g.active);
    host.innerHTML = (active.length ? `<ul class="ord-list">${active.map((g) => `<li><code>${esc(g.key_id)}…</code> ${esc(g.label || '')} <span class="lbl">${g.scopes?.length ? esc(g.scopes.join(', ')) : 'read access'} since ${when(g.created_at)}</span> <button type="button" class="btn ghost" data-revoke="${esc(g.id)}">Revoke</button></li>`).join('')}</ul>` : '<p>No agent has access to this case.</p>') +
      (keys.length ? `<form id="pl-grant" class="row"><label>API key <select name="key">${keys.map((k) => `<option value="${esc(k.id)}">${esc(k.id)}… ${esc(k.label || '')}</option>`).join('')}</select></label>${PL.model.agent_intake_enabled ? '<label><input type="checkbox" name="write"> Allow draft edits</label><label><input type="checkbox" name="media"> Allow private photo/video uploads and downloads</label><label><input type="checkbox" name="request"> Allow report requests (no payment)</label>' : ''}<button class="btn" type="submit">${PL.model.agent_intake_enabled ? 'Save project access' : 'Give read access to this case'}</button></form>` : '<p>You have no API keys. <a href="#keys">Create one in Agent access</a>, then come back.</p>');
    host.querySelector('#pl-grant')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const g = await api(`/v1/planner/cases/${caseId}/grants`, { method: 'POST', body: { key_id: e.target.elements.key.value, ...(PL.model.agent_intake_enabled?{write:e.target.elements.write.checked,media:e.target.elements.media.checked,request:e.target.elements.request.checked}:{}) } });
      if (g.status !== 201) notice('Access could not be given. Check that the key is still active.', true);
      if(plActive(caseId)) plGrants(caseId);
    });
    host.querySelectorAll('[data-revoke]').forEach((b) => b.addEventListener('click', async () => { await api(`/v1/planner/cases/${caseId}/grants/${b.dataset.revoke}/revoke`, { method: 'POST', body: {} }); plGrants(caseId); }));
  }
  function plMediaMount(caseId) {
    const host = document.createElement('section'); host.className='panel'; host.id='pl-media-panel';
    const media=PL.view.media||[],tasks=plItems('task');
    host.innerHTML='<h3>Private photos and videos</h3><p>Attach original process material to this project. Uploading does not establish performance or physical feasibility. Up to 20 MiB per file, 12 files and 64 MiB per project.</p>'+ (media.length?'<ul class="ord-list">'+media.map(m=>`<li>${esc(m.filename)} · ${esc(m.mime)} · ${Math.ceil(m.bytes/1024)} KB <button type="button" class="btn ghost" data-media-download="${esc(m.id)}">Download</button><p class="lbl">${esc(m.source_note)}</p></li>`).join('')+'</ul>':'<p>No uploaded files.</p>')+
      (tasks.length?`<form id="pl-media-form"><label>Task <select name="task">${tasks.map(t=>`<option value="${esc(t.id)}">${esc(t.data.title)}</option>`).join('')}</select></label><label>Photo or short video <input name="media_file" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" required></label><label>What it shows, date and conditions <textarea name="source_note" maxlength="1000" required></textarea></label><label><input name="consent" type="checkbox" required> I am authorised to share this material for this project.</label><button type="submit" class="btn">Upload to this project</button><p id="pl-media-status" role="status" aria-live="polite"></p></form>`:'<p>Add a task before attaching its photos or videos.</p>')+
      `<p>Your external agent can prepare this same project after you grant its key draft access in <a href="${plUrl('export')}">Export and agent access</a>. Share this project link and the context the agent needs. File transfers depend on your AI client; you can always upload here.</p>`;
    document.querySelector('#q-form')?.after(host);
    host.querySelectorAll('[data-media-download]').forEach(b=>b.onclick=()=>plDownload(`/v1/planner/cases/${caseId}/intake/media/${b.dataset.mediaDownload}`,media.find(m=>m.id===b.dataset.mediaDownload).filename));
    host.querySelector('form')?.addEventListener('submit',async e=>{
      e.preventDefault(); const f=e.target,file=f.elements.media_file.files[0],status=host.querySelector('#pl-media-status'),button=f.querySelector('button');
      if(!f.reportValidity()||!file)return;
      if(file.size>20*1024*1024){status.textContent='Choose a file up to 20 MiB, or a shorter clip.';return;}
      button.disabled=true;const alive=()=>plActive(caseId)&&host.isConnected;
      const call=async(path,body)=>{if(!alive())throw new Error('Upload paused. Reopen this project and choose the same file to retry.');const r=await api(`/v1/planner/cases/${caseId}/intake/media/${path}`,{method:'POST',body});if(r.status!==200){const messages={revision_conflict:'The project changed. Reload it before finishing the upload',media_quota_or_concurrent_upload:'Private upload capacity has been reached. Use an authorised evidence link instead',media_content_mismatch:'The file bytes do not match its format or fingerprint',planner_scope_required:'This connection does not have permission for this project',planner_entitlement_required:'An active Planner access is required'};throw new Error(messages[r.data.error]||'The file could not be uploaded. Check your connection and try again');}return r.data;};
      try{
        await plFlush(); const bytes=new Uint8Array(await file.arrayBuffer());
        const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
        const sha=hex(await crypto.subtle.digest('SHA-256',bytes));
        const source=f.elements.source_note.value.trim(),task=f.elements.task.value;
        const op=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sha+task+source+file.name)));
        status.textContent='Preparing private upload…';
        const m=await call('begin',{operation_id:op,filename:file.name,mime:file.type,bytes:bytes.length,sha256:sha,task_ref:task,source_note:source});
        if(m.status!=='complete'){
          for(let offset=0,seq=0;offset<bytes.length;offset+=m.chunk_bytes,seq++){
            const chunk=bytes.subarray(offset,offset+m.chunk_bytes);let binary='';for(const b of chunk)binary+=String.fromCharCode(b);
            status.textContent=`Uploading ${Math.round(offset/bytes.length*100)}%…`;
            await call('chunk',{media_id:m.media_id,seq,data_base64:btoa(binary)});
          }
          await call('complete',{media_id:m.media_id,revision:PL.view.case.revision});
        }
        if(!alive())return; await plLoad(caseId);if(alive())await plRenderTab();
      }catch(err){if(alive()){status.textContent=`File not attached: ${err.message}. Choosing the same file and task lets you retry safely.`;button.disabled=false;}}
    });
  }

  // Private downloads: fetched with the session, then saved; the file never has a public address.
  async function plDownload(path, name) {
    try {
      const res = await fetch(`${API}${path}`, { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) { notice('The download could not be prepared. Reload and try again.', true); return; }
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch { notice('The download could not be prepared (no connection).', true); }
  }
  function plWireTab(tab) {
    const panel = $('db-panel');
    const caseId = PL.id; // every control of this drawing writes to this case only
    plWireAdds(panel, caseId);
    if (tab === 'compare') plWireCompare(panel, caseId);
    if (tab === 'acceptance') patWire(panel, caseId);
    plExWire($('pl-ex'), caseId);
    // Narrow screens: move between the guidance, the example and the section's own controls (no address change).
    panel.querySelectorAll('[data-ex-jump]').forEach((b) => b.addEventListener('click', () => {
      const target = b.dataset.exJump === 'ex' ? $('pl-ex') : $('pl-body');
      if (!target) return;
      revealTop(target);
      target.focus({ preventScroll: true });
    }));
    if (tab === 'overview' && $('pl-case')) {
      const form = $('pl-case');
      const snap = () => ({ name: form.elements.name.value, objective: form.elements.objective.value, ...(PL.model.owner_phases.includes(form.elements.phase.value) ? { phase: form.elements.phase.value } : {}) });
      const queue = (ms) => { const body = snap(); plLater('case', caseId, '', body, { ms, after: (r, active) => { if (r.status === 200 && active) PL.view.case = { ...PL.view.case, name: body.name.trim(), objective: body.objective.trim(), ...(body.phase ? { phase: body.phase } : {}) }; } }); };
      form.addEventListener('input', () => queue(800));
      form.addEventListener('change', () => queue(10));
      $('pl-archive').onclick = async () => { await plFlush(); if (!plActive(caseId)) return; const g = plGuard(caseId); const r = await plSend(caseId, '/archive', PL.view.case.archived ? { restore: true } : {}); if (r.status === 200 && (await plLoad(caseId, g)).applied) plRenderTab(); };
    }
    if (tab === 'context') {
      const form = $('q-form'), def = { fields: PL.model.context_fields };
      const queue = () => {
        const context = collect(def);
        plLater('context', caseId, '', { context }, { after: (r, active) => {
          if (!active || parseHash()?.tab !== 'context') return;
          if (r.status === 200) { PL.view.case.context = context; form.querySelectorAll('.q-err').forEach((x) => x.remove()); }
          if (r.status === 422) for (const p of r.data.problems || []) { const el = document.getElementById('q-' + p.field); if (el && !el.parentElement.querySelector('.q-err')) el.insertAdjacentHTML('afterend', `<p class="q-err">${esc(PL_PROBLEM[p.problem] || human(p.problem))}</p>`); }
        } });
      };
      form.oninput = queue;
      form.onchange = queue;
      form.onclick = (e) => { const b = e.target.closest('.q-unknown'); if (b) { const el = $(b.dataset.for); if (el && !el.value.trim()) { el.value = 'Unknown'; queue(); } } };
    }
    if (tab === 'diagnostic') {
      $('pl-diag-start')?.addEventListener('click', async (e) => {
        e.target.disabled = true;
        const g = plGuard(caseId);
        const r = await api(`/v1/planner/cases/${caseId}/diagnostic`, { method: 'POST', body: {} });
        if (r.status !== 200) { e.target.disabled = false; notice(r.data.error === 'diagnostic_open_for_other_case' ? 'Another case already has an open diagnostic request.' : r.data.error === 'request_in_review' ? 'You have a diagnostic request under review. It continues on its own; contact us to move it to this case.' : 'The request could not be opened. Try again.', true); return; }
        if ((await plLoad(caseId, g)).applied) plRenderTab();
      });
      $('pl-diag-submit')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        await plFlush();
        const b = e.target.querySelector('button'); b.disabled = true;
        const g = plGuard(caseId);
        const r = await api(`/v1/planner/cases/${caseId}/diagnostic/submit`, { method: 'POST', body: { revision: plCase(caseId).revision, acknowledgement: e.target.elements.ack.checked } });
        if (r.status === 200) { notice('Submitted for review. Check your email for confirmation.'); if ((await plLoad(caseId, g)).applied) plRenderTab(); return; }
        b.disabled = false;
        if (r.status === 409 && r.data.error === 'revision_conflict') { notice('This case changed since you opened this page. Review what will be sent, then submit again.', true); if ((await plLoad(caseId, g)).applied) plRenderTab(); return; }
        notice(r.status === 422 ? 'Not submitted: some information is still needed (listed above).' : 'Not submitted. Try again.', true);
      });
      $('pl-diag-pay')?.addEventListener('click', async (e) => {
        if(!await acceptAutomaticScope(PL.diag.request,PL.diag.automation))return;
        e.target.disabled = true;
        const requestId = e.target.dataset.request;
        const pay = await api('/v1/reports/orders', { method: 'POST', body: { service: 'humanoid-adoption-assessment', request_id: requestId } });
        if (pay.status === 200 && pay.data.already_paid) { location.hash = '#reports/' + pay.data.order_id; return; }
        if (pay.status === 200 && pay.data.url) { location.assign(pay.data.url); return; }
        e.target.disabled = false;
        notice(`Payment could not be opened (${pay.data.error || 'connection'}). No new payment was started. Contact ${SUPPORT} if this continues.`, true);
      });
    }
    if (tab === 'plan') {
      panel.querySelectorAll('.pl-vw').forEach((b) => b.addEventListener('click', () => { PL.planView = b.dataset.view; plRenderTab().then(() => document.querySelector(`.pl-vw[data-view="${b.dataset.view}"]`)?.focus()); }));
      const f = $('pl-filters');
      if (!f) return;
      f.addEventListener('change', () => { PL.filters = { status: f.elements.status.value, q: f.elements.q.value, overdue: f.elements.overdue.checked, blocked: f.elements.blocked.checked }; if (location.hash.includes('?')) history.replaceState(null, '', location.pathname + location.search + plUrl('plan')); rendered = location.hash; const name = document.activeElement?.name; plRenderTab().then(() => name && $('pl-filters')?.elements[name]?.focus()); });
      f.addEventListener('submit', (e) => e.preventDefault());
      f.elements.q.addEventListener('input', () => plSoon('filter', () => { PL.filters.q = f.elements.q.value; plRenderTab().then(() => { const q = $('pl-filters').elements.q; q.focus(); q.setSelectionRange(q.value.length, q.value.length); }); }, 300));
    }
    if (tab === 'suppliers') pcWire(caseId);
    if (tab === 'pilot') {
      const form = $('pl-pilot');
      if (form) { const p = plItems('pilot')[0]; plWireForm(form, () => plLater('item:' + p.id, caseId, `/items/${p.id}`, plCollect(form, 'pilot', p))); }
      $('pl-pilot-new')?.addEventListener('click', async () => { const it = await plAdd(caseId, 'pilot', {}); if (it && plActive(caseId)) plRenderTab(); });
      const buttons = [...panel.querySelectorAll('[data-pilot-question]')];
      for (const button of buttons) button.addEventListener('click', async () => {
        if (!plActive(caseId)) return;
        for (const other of buttons) other.disabled = true;
        await plCase(caseId).queue;
        if (!plActive(caseId) || parseHash()?.tab !== 'pilot') return;
        const key = button.dataset.pilotQuestion;
        const saved = plPilotQuestion(key);
        const result = saved ? null : await plSend(caseId, '/items', {
          kind: 'question', data: { question: pilotPrompt(key)[1], asked_by: plPilotQuestionSource(key) },
        }, { key: `pilot-question:${key}` });
        for (const other of buttons) other.disabled = false;
        const item = saved ?? result?.data.item;
        if (!item || !plActive(caseId) || parseHash()?.tab !== 'pilot') return;
        await plRenderTab();
        panel.querySelector(`#pl-pilot-data [data-edit="${item.id}"]`)?.focus();
      });
    }
    if (tab === 'history') {
      const out = $('pl-rel-out');
      panel.querySelectorAll('[data-rel-read]').forEach((b) => b.addEventListener('click', async () => { const r = await api(`/v1/planner/cases/${caseId}/releases/${b.dataset.relRead}`); out.innerHTML = r.status === 200 ? plReleaseHtml(r.data.release) : '<p class="db-empty">The diagnosis could not be loaded.</p>'; out.querySelector('h3')?.setAttribute('tabindex', '-1'); out.querySelector('h3')?.focus(); }));
      panel.querySelectorAll('[data-rel-pdf]').forEach((b) => b.addEventListener('click', () => plDownload(`/v1/planner/cases/${caseId}/releases/${b.dataset.relPdf}/pdf`, 'robot-integration-diagnostic.pdf')));
      panel.querySelectorAll('[data-rel-cmp]').forEach((b) => b.addEventListener('click', async () => { const r = await api(`/v1/planner/cases/${caseId}/releases/${b.dataset.relCmp}/compare`); out.innerHTML = r.status === 200 ? plCompareHtml(r.data) : '<p class="db-empty">The comparison could not be loaded.</p>'; out.querySelector('h3')?.setAttribute('tabindex', '-1'); out.querySelector('h3')?.focus(); }));
    }
    if (tab === 'export') {
      const caseName = PL.view.case.name;
      panel.querySelectorAll('[data-dl]').forEach((b) => b.addEventListener('click', () => plDownload(`/v1/planner/cases/${caseId}/${b.dataset.dl}`, `${caseName.replace(/[^A-Za-z0-9-]+/g, '-').slice(0, 60)}-${b.dataset.dl.replace('export/', '').replace('export.', 'plan.')}`)));
      plGrants(caseId);
    }
  }
  // Print view: the whole plan on one page, ready for the browser's print or save-as-PDF. Not the professional report.
  function plPrint() {
    const v = PL.view, c = v.case;
    const sec = (title, kind, fields) => { const items = plItems(kind); return items.length ? `<h3>${esc(title)}</h3><table class="db-table pl-print-t"><thead><tr><th>${esc(PL.model.kinds[kind].label)}</th><th>Status</th>${fields.map((f) => `<th>${esc(f[1])}</th>`).join('')}<th>Origin</th></tr></thead><tbody>${items.map((i) => `<tr><td>${esc(plTitle(i))}</td><td>${esc(plStatus(kind, i.status))}</td>${fields.map(([k]) => `<td>${esc(k === 'due_on' ? plFmtDate(i.due_on) : Array.isArray(i.data[k]) ? i.data[k].join(', ') : i.data[k] ?? '')}</td>`).join('')}<td>${esc(PL_ORIGIN[i.origin])}</td></tr>`).join('')}</tbody></table>` : ''; };
    const pilot = plItems('pilot')[0];
    $('db-panel').innerHTML = `<div class="pl-print-bar row"><a href="${plUrl('export')}">Back</a><button class="btn" type="button" id="pl-print-go">Print or save as PDF</button></div><article class="pl-print"><h2 id="db-title">${esc(c.name)}</h2><p>${esc(c.objective)}</p><p class="lbl">${esc(PL_PHASE[c.phase] || c.phase)} · printed ${esc(new Date().toLocaleDateString('en-GB'))} · revision ${c.revision}</p><p class="rel-note">Working plan as recorded by its owner. Records from the professional diagnosis are marked; the issued diagnosis itself is the PDF report. Declared progress is as entered.</p>` +
      sec('Tasks', 'task', [['frequency', 'Frequency'], ['accepted_result', 'Accepted result']]) + sec('Requirements', 'requirement', [['level', 'Level'], ['unknowns', 'Unknowns'], ['fit', 'Fit']]) +
      (v.planner.active ? sec('Actions', 'action', [['due_on', 'Due'], ['owner_label', 'Responsible'], ['priority', 'Priority']]) + sec('Milestones', 'milestone', [['due_on', 'Date']]) + sec('Options', 'option', [['approach', 'Approach'], ['provider', 'Provider'], ['quote_amount', 'Value'], ['quote_currency', 'Currency'], ['quote_basis', 'Basis']]) + sec('Assumptions', 'assumption', [['value', 'Value'], ['basis', 'Basis']]) + (pilot ? `<h3>Pilot</h3><dl class="db-kv">${['scope', 'measures', 'targets', 'acceptance', 'review_criteria', 'stop_criteria', 'next_decisions'].filter((k) => pilot.data[k]).map((k) => `<dt>${esc(human(k))}</dt><dd>${esc(pilot.data[k])}</dd>`).join('')}</dl>` : '') + sec('Decisions', 'decision', [['decided_on', 'Date'], ['rationale', 'Rationale']]) : '') + '</article>';
    $('pl-print-go').onclick = () => window.print();
  }

  // ---- Operator: the professional release of a diagnostic order (#ops/planner/<order>) ----
  const OPR = { data: null, timer: null };
  async function showOpsPlanner(orderId) {
    const panel = $('db-panel');
    mark('ops');
    const t = claim('Planner and professional release');
    const r = await api(`/v1/ops/planner/orders/${encodeURIComponent(orderId)}`);
    if (stale(t)) return;
    loaded();
    if (r.status === 401 || r.status === 403) { await showMfaGate(panel, r.data.error); return; }
    if (r.status !== 200) { panel.innerHTML = `<p><a href="#ops/${esc(orderId)}">Order</a></p><h2 id="db-title">Planner and professional release</h2><p>${esc(r.data.error === 'not_a_diagnostic_order' ? 'This order is not a Robot integration diagnostic.' : 'Not found.')}</p>`; return; }
    await plModel();
    OPR.data = r.data;
    const d = r.data, rel = d.release;
    const head = `<p class="lbl"><a href="#ops">Operator queue</a> / <a href="#ops/${esc(orderId)}">${esc(orderId)}</a> / Planner</p><h2 id="db-title">Planner and professional release</h2><p>Order ${esc(d.order.status)}${d.order.due_at ? ' · due ' + when(d.order.due_at) : ''}${d.order.approved_revision ? ' · approved information revision ' + d.order.approved_revision : ''} · Planner right: ${esc(d.right?.status || 'none')}${d.right?.source === 'migration' ? ' (earlier buyer, reviewed migration)' : ''}</p>`;
    if (!d.case) {
      panel.innerHTML = head + `<p>This order has no planning case yet. Create it from the information the buyer submitted (nothing else is added). ${d.order.status === 'delivered' ? 'This order was delivered before the Planner existed: the buyer gets the Planner from the delivered material, with no new payment and no change to the order.' : ''}</p><button class="btn" type="button" id="opr-case">Create the buyer's case</button>`;
      $('opr-case').onclick = async () => { const c = await opsAction(`/v1/ops/planner/orders/${orderId}/case`, { method: 'POST', body: {} }); if (c.status !== 201) notice('Not created: ' + (c.data.error || 'error'), true); showOpsPlanner(orderId); };
      return;
    }
    const cv = d.case;
    const approved = rel?.scope?.answers;
    const approvedAudience = { executive: 'Business decision-maker', technical: 'Engineering or operations', mixed: 'Mixed audience' }[approved?.report_audience] || 'Mixed audience';
    const approvedVisuals = approved ? `<section class="panel"><h3>Approved evidence and audience</h3><p>${esc(approvedAudience)}</p><dl class="db-kv"><dt>Photos</dt><dd>${mediaAnswer(approved.site_photos) || 'None supplied'}</dd><dt>Videos</dt><dd>${mediaAnswer(approved.site_videos) || 'None supplied'}</dd><dt>What to inspect</dt><dd>${esc(approved.visual_evidence_notes || 'No notes supplied')}</dd></dl></section>` : '';
    const ctxSummary = `<details class="pl-preview"><summary>The buyer's case: context, tasks and requirements (revision ${cv.case.revision})</summary><dl class="db-kv">${PL.model.context_fields.filter((f) => f.kind !== 'media_links' && nz(cv.case.context[f.id])).map((f) => `<dt>${esc(f.label)}</dt><dd>${esc(answerText(f, cv.case.context[f.id]))}</dd>`).join('')}</dl><h4>Tasks</h4><ul class="ord-list">${cv.items.filter((i) => i.kind === 'task').map((i) => `<li>${esc(i.data.title)} <span class="lbl">${esc(i.status)}</span></li>`).join('')}</ul><h4>Requirements</h4><ul class="ord-list">${cv.items.filter((i) => i.kind === 'requirement').map((i) => `<li>${esc(i.data.title)} <span class="lbl">${esc([i.data.level, i.data.fit, i.data.unknowns ? 'unknowns: ' + i.data.unknowns : ''].filter(Boolean).join(' · '))}</span></li>`).join('')}</ul></details>`;
    if (!rel) {
      panel.innerHTML = head + ctxSummary + '<p>No release yet. The release holds the structured diagnosis that populates the buyer\'s Planner, bound to the approved information and to the PDF.</p><button class="btn" type="button" id="opr-rel">Start the professional release</button>';
      $('opr-rel').onclick = async () => { const c = await opsAction(`/v1/ops/planner/orders/${orderId}/release`, { method: 'POST', body: {} }); if (c.status !== 200) notice('Not started: ' + (c.data.error || 'error'), true); showOpsPlanner(orderId); };
      return;
    }
    if (rel.status === 'issued') {
      panel.innerHTML = head + `<div class="notice">Issued and delivered ${when(rel.issued_at)}. The release cannot change. Content ${esc(rel.content_sha256.slice(0, 12))}, PDF ${esc(rel.pdf.sha256.slice(0, 12))} (${esc(rel.pdf.name)}).</div><p>${esc(rel.delivery_note || '')}</p><button class="btn ghost" type="button" id="opr-pdf">Download the PDF</button>` + plReleaseHtml(rel) + ctxSummary;
      $('opr-pdf').onclick = () => plDownload(`/v1/ops/planner/releases/${rel.id}/pdf`, rel.pdf.name);
      return;
    }
    panel.innerHTML = head + approvedVisuals + ctxSummary + `<p>Author the substantive diagnosis: priorities and rationale, evidence-backed alternatives, economics, preparation, provider options (three, or a written scope agreement for fewer; never invented) and the first pilot. Customer input is context, not the diagnosis. Drafts save as you go.</p><p id="opr-save" class="lbl pl-save" role="status" aria-live="polite">Draft revision ${rel.draft_revision}</p><form id="opr-form" class="pl-form" novalidate>${d.sections.map((s) => oprSectionHtml(s, rel.content[s.id])).join('')}</form>` +
      `<section class="panel"><h3>Professional PDF</h3><p>${rel.pdf ? `Attached: ${esc(rel.pdf.name)}, ${Math.round(rel.pdf.bytes / 1024)} KB, sha256 ${esc(rel.pdf.sha256.slice(0, 12))}…` : 'No PDF attached.'}</p><p>The PDF uses the approved case scope, the selected audience and the current structured release.</p><div class="row"><button class="btn" type="button" id="opr-generate">Generate AGENTE PDF</button>${rel.pdf ? '<button class="btn ghost" type="button" id="opr-pdf">Preview current PDF</button>' : ''}</div>${approved?.report_audience ? '' : '<details><summary>Attach a PDF for a legacy request</summary><label>PDF file (up to 10 MB) <input type="file" id="opr-pdf-file" accept="application/pdf"></label></details>'}</section>` +
      `<section class="panel" id="opr-deliver-box"><h3>Deliver both outputs</h3><div id="opr-check"></div><label>Delivery note (optional for an AGENTE PDF) <textarea id="opr-note" rows="2" maxlength="2000"></textarea></label><div class="row"><button class="btn" type="button" id="opr-deliver">Deliver the PDF and the populated Planner</button></div><p class="lbl">Delivery issues the release (it cannot change afterwards), seeds the buyer's Planner, opens it and records the order as delivered, in one step. If anything is missing, nothing is delivered.</p></section>`;
    oprCheck(d.check, rel);
    const form = $('opr-form');
    oprWire(form);
    let saving = Promise.resolve();
    const save = () => {
      const content = oprCollect(form, d.sections);
      const next = saving.then(async () => {
      const s = await opsAction(`/v1/ops/planner/releases/${rel.id}`, { method: 'POST', body: { draft_revision: rel.draft_revision, content } });
      if (s.status === 200) { rel.draft_revision = s.data.draft_revision; rel.content = content; $('opr-save').textContent = `Draft saved (revision ${s.data.draft_revision}).`; oprCheck({ complete: s.data.complete, problems: s.data.problems, content_sha256: s.data.content_sha256, pdf: s.data.pdf_current }, rel); return true; }
      else if (s.status === 409) { $('opr-save').textContent = 'Not saved: the draft changed elsewhere. Reload this page.'; }
      else $('opr-save').textContent = 'Not saved: ' + ((s.data.problems || []).map((p) => `${p.field} (${p.problem})`).join(', ') || s.data.error || 'error');
      return false;
      });
      saving = next.catch(() => false);
      return saving;
    };
    const queue = () => { clearTimeout(OPR.timer); $('opr-save').textContent = 'Unsaved changes…'; OPR.timer = setTimeout(save, 1500); };
    form.addEventListener('input', queue); form.addEventListener('change', queue);
    form.addEventListener('click', (e) => {
      const add = e.target.closest('[data-opr-add]');
      if (add) { const sec = d.sections.find((s) => s.id === add.dataset.oprAdd); add.insertAdjacentHTML('beforebegin', oprEntryHtml(sec, {}, Date.now())); queue(); }
      const del = e.target.closest('[data-opr-del]');
      if (del) { del.closest('.opr-entry').remove(); queue(); }
    });
    $('opr-pdf')?.addEventListener('click', () => plDownload(`/v1/ops/planner/releases/${rel.id}/pdf`, rel.pdf.name));
    $('opr-generate').onclick = async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      clearTimeout(OPR.timer);
      if (!await save()) { button.disabled = false; return; }
      const result = await opsAction(`/v1/ops/planner/releases/${rel.id}/generate-pdf`, { method: 'POST', body: { draft_revision: rel.draft_revision } });
      if (result.status === 200) { await showOpsPlanner(orderId); notice('AGENTE PDF generated from the saved release.'); return; }
      button.disabled = false;
      if (result.status === 422) oprCheck({ ...OPR.check, complete: false, problems: result.data.problems }, rel);
      notice(result.status === 422 ? 'Complete the report sections listed below.' : 'PDF generation failed: ' + (result.data.error || 'connection'), true);
    };
    $('opr-pdf-file')?.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) { notice('The PDF is over 10 MB.', true); return; }
      const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = rej; fr.readAsDataURL(file); });
      clearTimeout(OPR.timer); if (!await save()) return;
      const u = await opsAction(`/v1/ops/planner/releases/${rel.id}/pdf`, { method: 'POST', body: { draft_revision: rel.draft_revision, name: file.name, data_base64: b64 } });
      if (u.status !== 200) { notice('The PDF was not attached: ' + (u.data.error || 'error'), true); return; }
      showOpsPlanner(orderId);
    });
    $('opr-deliver').onclick = async () => {
      clearTimeout(OPR.timer); if (!await save()) return;
      const c = OPR.check || {};
      if (!c.complete || !c.pdf) { notice('Complete the release and generate a PDF for the current version.', true); return; }
      const out = await opsAction(`/v1/ops/planner/releases/${rel.id}/deliver`, { method: 'POST', body: { content_sha256: c.content_sha256, pdf_sha256: rel.pdf?.sha256, delivery_note: $('opr-note').value } });
      if (out.status === 200) { notice('Delivered: the release is issued and the buyer\'s Planner is open.'); showOpsPlanner(orderId); return; }
      const why = { release_pdf_missing: 'Generate the PDF first.', generated_pdf_stale: 'Generate the PDF again from the current release.', release_changed: 'The draft or PDF changed: reload and review again.', scope_mismatch: 'The release does not match the approved information of the paid order.', delivery_note_required: 'Write the delivery note.', planner_right_missing: 'The buyer has no Planner right for this order.', order_not_open: 'The order is not open for delivery.', delivery_incomplete_retry: 'The delivery did not complete. Nothing was delivered; try again.' };
      notice(out.status === 422 ? 'Not delivered: the release is incomplete (see the checklist).' : (why[out.data.error] || 'Not delivered: ' + (out.data.error || 'error')), true);
      if (out.status === 422) oprCheck({ ...c, complete: false, problems: out.data.problems }, rel);
    };
  }
  function oprCheck(check, rel) {
    OPR.check = check;
    const host = $('opr-check');
    if (!host) return;
    const items = [[check?.complete, 'Every required section is complete'], [Boolean(check?.pdf), 'The current release has its PDF'], [true, 'Bound to the approved information of the paid order (checked at delivery)']];
    host.innerHTML = `<ul class="opr-check">${items.map(([ok, t]) => `<li class="${ok ? 'ok' : 'bad'}">${ok ? 'Done' : 'Missing'}: ${esc(t)}</li>`).join('')}</ul>${(check?.problems || []).length ? `<p class="q-err">Still needed: ${check.problems.map((p) => esc(`${p.field} (${human(p.problem)})`)).join('; ')}</p>` : ''}<p class="lbl">Content ${esc((check?.content_sha256 || '').slice(0, 12))} · PDF ${esc((rel.pdf?.sha256 || '').slice(0, 12))}</p>`;
  }
  const oprFields = (s) => (s.record ? PL.model.kinds[s.record].fields.filter((f) => !['ref', 'progress', 'scope', 'intervention'].includes(f.kind)).concat(s.dated ? [{ id: 'due_on', label: s.record === 'milestone' ? 'Date' : 'Due date', kind: 'date' }] : []) : s.entry);
  function oprInput(f, v, name) {
    if (f.kind === 'paragraph') return `<label>${esc(f.label)}${f.required ? ' *' : ''}<textarea data-f="${name}" rows="3" maxlength="4000">${esc(v ?? '')}</textarea></label>`;
    if (f.kind === 'select') return `<label>${esc(f.label)}${f.required ? ' *' : ''}<select data-f="${name}"><option value="">Not set</option>${f.options.map(([k, t]) => `<option value="${esc(k)}"${v === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    if (f.kind === 'number') return `<label>${esc(f.label)}<input type="number" step="any" data-f="${name}" data-num value="${v ?? ''}"></label>`;
    if (f.kind === 'date') return `<label>${esc(f.label)}<input type="date" data-f="${name}" value="${esc(v ?? '')}"></label>`;
    if (f.kind === 'urls') return `<label>${esc(f.label)} (one per line)<textarea data-f="${name}" data-urls rows="2">${esc((v || []).join('\n'))}</textarea></label>`;
    if (f.kind === 'multi') return `<fieldset><legend>${esc(f.label)}</legend>${f.options.map(([k, t]) => `<label><input type="checkbox" data-f="${name}" data-multi value="${esc(k)}"${(v || []).includes(k) ? ' checked' : ''}> ${esc(t)}</label>`).join(' ')}</fieldset>`;
    if (f.kind === 'replay_absence') return `<p class="lbl">Every new diagnosis needs either the scene above or this justified absence, never both.</p><label>Why there is no simulation (at least 20 characters)<textarea data-f="${name}" data-absence="reason" rows="3" maxlength="2000">${esc(v?.reason ?? '')}</textarea></label><label>Measurements pending (one per line)<textarea data-f="${name}" data-absence="pending" rows="4">${esc((v?.pending_measurements || []).join('\n'))}</textarea></label>`;
    if (f.kind === 'replay') return `<label>${esc(f.label)}<textarea data-f="${name}" data-jsontext rows="8" spellcheck="false">${esc(v ? JSON.stringify(v, null, 2) : '')}</textarea></label><p class="lbl">Bind it by key, exact title and exact configuration to one task priority (priorities[n]) and one alternative (alternatives[n]) of this release, with the same robot class as that alternative; duplicate titles are refused. Every measurement group needs its basis and source. Never enter cycle times, capacity or safety claims.</p><p><button type="button" class="btn ghost" data-replay-example>Insert the synthetic example</button> <button type="button" class="btn ghost" data-replay-preview>Preview</button></p><div data-replay-out></div>`;
    if (f.kind === 'economics') return `<label>${esc(f.label)}: an export of the scenario calculator (JSON) <input type="file" accept="application/json" data-econ-file="${name}"></label><input type="hidden" data-f="${name}" data-json value="${esc(v ? JSON.stringify(v) : '')}"><span class="lbl">${v ? 'A scenario is attached.' : 'No scenario attached.'}</span>`;
    return `<label>${esc(f.label)}${f.required ? ' *' : ''}<input type="text" maxlength="200" data-f="${name}" value="${esc(v ?? '')}"></label>`;
  }
  const oprEntryHtml = (s, v, n) => `<fieldset class="opr-entry" data-entry="${s.id}"><legend>${esc(s.label)} entry</legend>${oprFields(s).map((f) => oprInput(f, v?.[f.id], f.id)).join('')}<button type="button" class="btn ghost" data-opr-del>Remove this entry</button></fieldset>`;
  function oprSectionHtml(s, v) {
    if (s.kind === 'list') return `<section class="panel" data-sec="${s.id}"><h3>${esc(s.label)}${s.required ? ' *' : ''}</h3>${(v || []).map((e, i) => oprEntryHtml(s, e, i)).join('')}<button type="button" class="btn ghost" data-opr-add="${s.id}">Add an entry</button></section>`;
    if (s.kind === 'group') return `<section class="panel" data-sec="${s.id}" data-group><h3>${esc(s.label)}</h3>${oprFields(s).map((f) => oprInput(f, v?.[f.id], f.id)).join('')}</section>`;
    return `<section class="panel" data-sec="${s.id}" data-scalar>${oprInput(s, v, s.id)}</section>`;
  }
  function oprRead(box) {
    const out = {};
    box.querySelectorAll('[data-f]').forEach((el) => {
      if (el.closest('.opr-entry') !== box.closest('.opr-entry') && !box.classList.contains('opr-entry')) { if (el.closest('.opr-entry')) return; }
      const k = el.dataset.f;
      if (el.dataset.multi !== undefined) { if (el.checked) (out[k] ??= []).push(el.value); return; }
      const v = el.value;
      if (el.dataset.json !== undefined) { if (v) try { out[k] = JSON.parse(v); } catch { /* invalid file: server reports it */ } return; }
      if (el.dataset.absence !== undefined) {
        const lines = v.split('\n').map((x) => x.trim()).filter(Boolean);
        if (el.dataset.absence === 'reason' ? v.trim() : lines.length) (out[k] ??= {})[el.dataset.absence === 'reason' ? 'reason' : 'pending_measurements'] = el.dataset.absence === 'reason' ? v.trim() : lines;
        return;
      }
      if (el.dataset.jsontext !== undefined) { if (v.trim()) try { out[k] = JSON.parse(v); } catch { out[k] = v; } return; }
      if (el.dataset.urls !== undefined) { const l = v.split('\n').map((x) => x.trim()).filter(Boolean); if (l.length) out[k] = l; return; }
      if (el.dataset.num !== undefined) { if (v.trim() !== '') out[k] = Number(v); return; }
      if (v.trim() !== '') out[k] = v;
    });
    return out;
  }
  function oprCollect(form, sections) {
    const content = {};
    for (const s of sections) {
      const box = form.querySelector(`[data-sec="${s.id}"]`);
      if (!box) continue;
      if (s.kind === 'list') { const list = [...box.querySelectorAll('.opr-entry')].map(oprRead).filter((e) => Object.keys(e).length); if (list.length) content[s.id] = list; }
      else if (s.kind === 'group') { const g = oprRead(box); if (Object.keys(g).length) content[s.id] = g; }
      else { const v = oprRead(box)[s.id]; if (v !== undefined) content[s.id] = v; }
    }
    return content;
  }
  function oprWire(form) {
    form.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-replay-example],[data-replay-preview]');
      if (!b) return;
      const box = b.closest('section'), area = box.querySelector('[data-jsontext]'), out = box.querySelector('[data-replay-out]');
      const [mod, model] = await Promise.all([import(`/simulators/assets/task-replay/view.js?v=${TR_V}`), import(`/simulators/assets/task-replay/model.mjs?v=${TR_V}`)]);
      if (b.dataset.replayExample !== undefined) { area.value = JSON.stringify(model.EXAMPLES.transfer, null, 2); form.dispatchEvent(new Event('input')); }
      let scene; try { scene = JSON.parse(area.value); } catch { out.innerHTML = '<p class="q-err">The scene is not valid JSON.</p>'; return; }
      out.innerHTML = ''; mod.mount(out, scene, { mode: 'draft' });
    });
    form.addEventListener('change', async (e) => {
      const input = e.target.closest('[data-econ-file]');
      if (!input || !input.files[0]) return;
      const text = await input.files[0].text();
      let file;
      try { const parsed = JSON.parse(text); file = parsed.inputs || parsed; } catch { notice('That file is not a scenario export (JSON).', true); return; }
      const hidden = input.closest('label').nextElementSibling;
      hidden.value = JSON.stringify(file);
      hidden.nextElementSibling.textContent = 'Scenario attached (saving).';
      form.dispatchEvent(new Event('input'));
    });
  }

  // Signed in is what the server says: /v1/me answers 200 only with a valid session cookie.
  async function refreshMe() {
    const { status, data } = await api('/v1/me');
    if (status === 200) { state.me = data; state.session = true; }
    else if (status === 401 || status === 403) { state.session = false; state.me = null; }
  }
  // One-time move of an old localStorage session into the cookie; the old token stops working either way.
  async function migrateLegacySession() {
    const old = legacySession.take();
    if (!old) return;
    try { await fetch(API + '/v1/auth/session/migrate', { method: 'POST', headers: { authorization: `Bearer ${old}` }, cache: 'no-store', credentials: 'same-origin' }); } catch { /* offline: sign in again */ }
  }
  async function refresh() {
    const before = catalogueOpen();
    await refreshMe();
    if (!state.session) plAsstReset();
    if (before !== catalogueOpen()) { Object.keys(cache).forEach((k) => delete cache[k]); rel.mode = null; rel.g = null; }
    await render(true);
  }
  // The session lives in an HttpOnly cookie only the server can end: wait for the server to revoke it and clear the
  // cookie before showing the visitor as signed out, and never ask /v1/me in between (it would still answer 200).
  let signingOut = false;
  async function signOut(message = '') {
    if (signingOut) return;
    // Planner changes still waiting are sent first; a failed one is not dropped silently.
    await plFlush();
    await window.IDPApp?.flush();
    if (window.IDPApp?.busy() && !confirm('Some changes to an industrial plan could not be saved. Sign out anyway and lose them?')) return;
    if ([...PLC.values()].some((c) => c.failed.size) && !confirm('Some Planner changes could not be saved. Sign out anyway and lose them?')) return;
    if (PC_EDIT?.dirty && !confirm('This supplier record has not been saved. Sign out and discard it?')) return;
    signingOut = true;
    $('signout').disabled = true;
    try {
      const { status } = state.session ? await api('/v1/auth/logout', { method: 'POST' }) : { status: 200 };
      if (status !== 200 && status !== 401) {
        notice(`Sign-out could not be completed${status ? '' : ' (no connection)'}. You are still signed in on this device. Try again, or write to ${SUPPORT}.`, true);
        return;
      }
      state.session = false; state.me = null;
      window.IDPApp?.reset();
      plAsstReset(); // no answer, question or conversation of this account survives sign-out
      PC_EDIT = null; // private supplier drafts do not survive sign-out
      notice(message);
      await refresh();
    } finally {
      signingOut = false;
      $('signout').disabled = false;
    }
  }

  // Keep the report destination when the email link opens another tab in this browser.
  // Only local report routes are accepted, and the hint expires with the sign-in link. WH-EVAL3: also the typed
  // acceptance-trial returns, #planner/acceptance/<result> and #planner/<case>/acceptance?result=<result>, exactly.
  function rememberReportDestination() {
    try {
      if (['reports', 'order', 'request', 'planner', 'industrial', 'oauth'].includes(parseHash()?.view)) localStorage.setItem('wh_report_login_return', JSON.stringify({ hash: location.hash, expires: Date.now() + 15 * 60 * 1000 }));
      else localStorage.removeItem('wh_report_login_return');
    } catch { /* sign-in still works when storage is unavailable */ }
  }
  function takeReportDestination() {
    try {
      const saved = JSON.parse(localStorage.getItem('wh_report_login_return') || 'null');
      localStorage.removeItem('wh_report_login_return');
      if (typeof saved?.hash === 'string' && saved.expires > Date.now() && /^#(?:reports(?:\?service=(?:investment-thesis|humanoid-adoption-assessment|component-manufacturing-study)|\/ord_[A-Za-z0-9_-]+)?|requests\/req_[A-Za-z0-9_-]+|oauth\/moa_[A-Za-z0-9_-]+|planner(?:\/case_[A-Za-z0-9_-]{6,64}(?:\/[a-z]+)?)?|industrial(?:\/(?:idp_[A-Za-z0-9_-]{6,64}|example-(?:machining|plastics))(?:\/[a-z]+(?:\/[A-Za-z0-9_-]{1,80})?)?)?|planner\/acceptance\/res-[a-z0-9-]{1,200}|planner\/case_[A-Za-z0-9_-]{6,64}\/acceptance\?result=res-[a-z0-9-]{1,200})$/.test(saved.hash)) return saved.hash;
    } catch { /* ignore invalid or unavailable storage */ }
    return '';
  }
  function scrollToReport() {
    const target = state.pendingLogin ? $('confirm-login') : state.me ? $('db-panel') : $('access');
    target.style.scrollMarginTop = `${document.querySelector('header').offsetHeight + 16}px`;
    target.scrollIntoView({ block: 'start' });
  }

  // The sticky header's height, for scroll margins (it wraps on narrow screens).
  const setHeadHeight = () => document.documentElement.style.setProperty('--head-h', `${document.querySelector('header')?.offsetHeight ?? 56}px`);
  addEventListener('resize', setHeadHeight);
  // The header grows after sign-in (account details): follow its real height, not the one measured at load.
  if (window.ResizeObserver && document.querySelector('header')) new ResizeObserver(setHeadHeight).observe(document.querySelector('header'));
  async function init() {
    setHeadHeight();
    // The app places each view itself (below the header, at a milestone): the browser must not restore an old position
    // over it after a reload.
    try { history.scrollRestoration = 'manual'; } catch { /* not supported */ }
    // The one-time link is redeemed only on a click, so mail scanners that open links cannot use it up.
    const login = /[#&]login=([^&]+)/.exec(location.hash)?.[1];
    if (login) {
      history.replaceState(null, '', location.pathname + location.search + takeReportDestination());
      state.pendingLogin = login;
      $('confirm-login').hidden = false;
    }
    const params = new URLSearchParams(location.search);
    if (login && params.get('service') === 'investment-thesis') {
      history.replaceState(null, '', location.pathname + '#reports?service=investment-thesis');
      params.delete('service');
    }
    // The home page's search form sends /app/?q=...: open the search with it.
    if (params.has('q') && !location.hash) history.replaceState(null, '', `${location.pathname}#${searchHash({ q: params.get('q').trim(), tags: [], category: '', page: 1 })}`);
    // A direct search shows its box and words at once, before the service answers.
    placeSearch();
    if (parseHash()?.view === 'search') $('gs-q').value = parseHash().q;
    const [list, plan] = await Promise.all([api('/v1/datasets', { auth: false }), api('/v1/billing/plan', { auth: false })]);
    // A direct search (#search or /app/?q=) still runs without the category list: it has its own outage fallback.
    if (list.status !== 200 && parseHash()?.view !== 'search') return notice(`The service is not available right now. Please try again in a few minutes, or write to ${SUPPORT}.`, true);
    state.datasets = list.status === 200 && Array.isArray(list.data.datasets) ? list.data.datasets : [];
    state.plan = plan.status === 200 ? plan.data : null;
    // No subscription price is shown since 22 Dec 2026 (the #price element was removed from the page).
    if (!parseHash()) history.replaceState(null, '', location.pathname + location.search + '#deployments');
    await migrateLegacySession();
    await refresh();
    if (['reports', 'order', 'request'].includes(parseHash()?.view)) scrollToReport();
    // A robot or company link opened directly lands on its view, below the account panel.
    if (parseHash()?.view === 'search') revealSearch();
    if (['robot', 'company'].includes(parseHash()?.view)) $('db-panel').scrollIntoView({ block: 'start' });
    // A case or milestone link opened directly (a new tab or a reload) lands on its target, below the header.
    if (['case', 'updates'].includes(parseHash()?.view)) revealRoute();
    // Entry counts in the category list, from the public previews (cached by the API for 5 minutes).
    // Not while a direct search is on its outage fallback: the previews depend on the same service.
    state.datasets.filter((d) => !(searchDown && parseHash()?.view === 'search') && d.id !== 'humanoids' && !cache[d.id] && !(d.id === 'software' && softwareRows)).forEach((d) => api(`/v1/datasets/${d.id}/preview`, { auth: false }).then(({ status, data }) => {
      if (status !== 200) return;
      // Entries, not rows: a directory's topical memberships (a world model that is also a software entry) count once.
      totals[d.id] = data.entries ?? data.total_rows;
      const n = document.querySelector(`[data-n="${d.id}"]`); if (n) n.textContent = totals[d.id];
    }));
    if (params.get('checkout') === 'cancelled') notice('Checkout was cancelled. Nothing was charged.');
    if (params.get('checkout') === 'success') {
      // A return from a Checkout started before 22 Dec 2026: still confirmed, never sold again.
      notice('Payment received. Waiting for Stripe to confirm the subscription.');
      for (let i = 0; i < 20 && !full(); i++) { await new Promise((r) => setTimeout(r, 3000)); await refresh(); }
      notice(full() ? 'Your subscription is active.' : `Stripe has not confirmed the subscription yet. Reload this page in a minute, or write to ${SUPPORT}.`);
    }
    // Return from a report Checkout: the order is confirmed by Stripe's signed event or by the server asking Stripe,
    // never by this redirect.
    const ret = params.get('report_checkout'), retOrder = params.get('order');
    if (ret === 'cancelled') notice('Checkout was cancelled. Nothing was charged. You can pay later from Custom reports.');
    if (ret === 'success' && /^ord_[A-Za-z0-9_-]+$/.test(retOrder || '')) {
      notice('Thank you. Waiting for Stripe to confirm the payment…');
      let st = 'pending_payment';
      for (let i = 0; i < 15 && st === 'pending_payment' && state.session; i++) {
        const r = await api(`/v1/reports/orders/${retOrder}/reconcile`, { method: 'POST' });
        st = r.data.order?.status || st;
        if (st === 'pending_payment') await new Promise((res) => setTimeout(res, 3000));
      }
      notice(st === 'awaiting_questionnaire' ? 'Payment confirmed. Your private questionnaire is open below.' : st === 'awaiting_report' ? 'Payment confirmed. Your report is in preparation; the delivery deadline is shown below.' : st === 'pending_payment' ? `Stripe has not confirmed the payment yet. Your order is saved: reload this page in a minute, or write to ${SUPPORT}.` : '');
      history.replaceState(null, '', location.pathname + '#reports/' + retOrder);
      await render(true);
    }
    if (params.has('checkout') || params.has('billing') || params.has('report_checkout')) history.replaceState(null, '', location.pathname + location.hash);
  }

  $('signin-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    rememberReportDestination();
    const { status, data } = await api('/v1/auth/magic-link', { method: 'POST', body: { email: $('email').value, return_to: parseHash()?.service }, auth: false });
    if (status === 202) notice('Check your email for a sign-in link. It works once and expires in 15 minutes.');
    else if (data.error === 'login_rate_limited' || data.error === 'too_many_login_requests') notice(`Too many sign-in requests from this network. If a sign-in email has already arrived, use that link (it works for 15 minutes). Otherwise try again in a few minutes, or write to ${SUPPORT}.`, true);
    else if (data.error === 'email_not_configured') notice('Sign-in is not available yet.', true);
    else notice(`The sign-in link could not be sent. Check the address, or write to ${SUPPORT}.`, true);
  });
  // No new data subscriptions (22 Dec 2026): the hidden checkout button never starts a Stripe Checkout.
  $('checkout').addEventListener('click', () => {
    notice('New data subscriptions are no longer offered: the whole catalogue is free for you and your agents.');
  });
  $('portal').addEventListener('click', async () => {
    $('portal').disabled = true;
    const { status, data } = await api('/v1/billing/portal', { method: 'POST' });
    $('portal').disabled = false;
    if (status === 200 && data.url) return location.assign(data.url);
    notice(`The subscription portal is not available right now. Write to ${SUPPORT} to change or cancel your subscription.`, true);
  });
  $('confirm-login-btn').addEventListener('click', async () => {
    $('confirm-login-btn').disabled = true;
    const token = state.pendingLogin;
    state.pendingLogin = null;
    $('confirm-login').hidden = true;
    const { status } = await api('/v1/auth/redeem', { method: 'POST', body: { token } });
    if (status === 200) { state.session = true; notice(''); }
    else notice('This sign-in link has already been used or has expired. Request a new one above.', true);
    await refresh();
    if (['reports', 'order', 'request'].includes(parseHash()?.view)) scrollToReport();
  });
  $('nav-signin').addEventListener('click', () => {
    scrollToReport();
    $('email').focus({ preventScroll: true });
  });
  $('signout').addEventListener('click', () => signOut());
  $('db-index').addEventListener('click', (e) => { const a = e.target.closest('a[data-id]'); if (!a) return; e.preventDefault(); const below = parseHash()?.view === 'search'; setHash(a.dataset.id, true); show(a.dataset.id); if (below) { renderAccess(); $('db-panel').scrollIntoView({ block: 'start' }); } });
  // Relation links are plain #links: each click is a history entry, so Back returns to the previous view.
  // The case history views reveal their own target (a milestone, else the panel) below the header; nothing scrolls after.
  const go = () => render().then(() => { const view = parseHash()?.view; if (['reports', 'order', 'request'].includes(view)) scrollToReport(); else if (['case', 'updates'].includes(view)) revealRoute(); else if (!['dataset', 'search'].includes(view)) $('db-panel').scrollIntoView({ block: 'start' }); });
  window.addEventListener('popstate', go);
  window.addEventListener('hashchange', go);

  init();
})();
