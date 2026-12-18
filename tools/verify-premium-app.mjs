// Headless checks of the premium app (server/public). Run from tools/: node verify-premium-app.mjs
//   1. A one-time sign-in link is redeemed only after a click, so mail scanners that open links cannot use it up.
//   2. Access (24 Nov 2026): without an active subscription the app asks only for the public rows (every record at its
//      public fields) and says the other fields come with the subscription; with one it asks for the full rows with the
//      session, and every card shows every field.
//   3. Global search.  4. Company pages list each linked robot with its best recorded status (plans are not use).
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../server/public/index.html', import.meta.url), 'utf8').replace(/<script[^>]*src="[^"]*premium.js"[^>]*><\/script>/, '');
const js = readFileSync(new URL('../server/public/premium.js', import.meta.url), 'utf8');
const failures = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const FIELDS = ['record_id', 'organization_name', 'manufacturer', 'robot_model', 'operational_status', 'task_description', 'site_name', 'country', 'source_url', 'open_questions_notes'];
// The public fields of a Deployments record (server/src/access/fields.js), as the API serves them to visitors.
const PUBLIC = ['record_id', 'organization_id', 'organization_name', 'organization_role', 'organization_country', 'deployment_id', 'manufacturer', 'robot_model', 'robot_version', 'sector', 'country', 'task_category', 'operational_status', 'verification_status', 'source_title', 'source_url', 'source_publisher', 'publication_date'];
const publicRow = (i) => Object.fromEntries(Object.entries(row(i)).filter(([k]) => k === 'id' || PUBLIC.includes(k)));
const row = (i) => Object.fromEntries([['id', `fx_row_${i}`], ...FIELDS.map((f) => [f, f === 'source_url' ? `https://example.com/${i}` : f === 'operational_status' ? (i === 2 ? 'planned' : 'pilot') : `fx_${f}_${i}`])]);

// What the API answers to a search: 25 synthetic results for a subscriber, 3 public ones otherwise; none for "zzz".
function searchBody(p, isFull) {
  const total = p.get('q') === 'zzz' ? 0 : isFull ? 25 : 3;
  const page = Number(p.get('page') || 1);
  const n = Math.max(0, Math.min(20, total - (page - 1) * 20));
  const tags = (p.get('tags') || '').split(',').filter(Boolean);
  return {
    scope: isFull ? 'full' : 'preview', query: p.get('q'), terms: [], total, page, pages: Math.max(1, Math.ceil(total / 20)), page_size: 20,
    results: Array.from({ length: n }, (_, i) => ({ category: 'deployments', category_title: 'Deployments', id: `fx_${i}`, title: `Result ${(page - 1) * 20 + i + 1}`, subtitle: 'fx', link: `deployments/fx_${i}`, snippet: { label: 'task description', text: 'Move totes <b>', marks: [[5, 10]] } })),
    facets: total ? [{ id: 'sector', label: 'Sector', values: [{ id: 'sector:automotive', label: 'Automotive', count: 2, active: tags.includes('sector:automotive') }] }] : [],
    categories: total ? [{ id: 'deployments', title: 'Deployments', count: total, active: false }] : [],
    active: tags.map((t) => ({ id: t, label: 'Automotive', facet: 'Sector' })), category: null,
  };
}

// Relations graph: one company runs robot 1 in a pilot (row 1) and has only a planned record for robot 2 (row 2).
function relationsBody() {
  return {
    scope: 'full', snapshot: 'fx',
    robots: [{ id: 1, robot: 'FxBot One', lab: 'FxLab', maker: 'mfr_fx', slug: 'fx-1' }, { id: 2, robot: 'FxBot Two', lab: 'FxLab', maker: 'mfr_fx', slug: 'fx-2' }],
    companies: [{ id: 'org_fx_user', name: 'Fx User Co', roles: { customer_operator: 2 }, organization_ids: ['org_fx_user'], identity: 'sheet_organization_id' },
      { id: 'mfr_fx', name: 'FxLab', roles: { maker: 2 }, identity: 'catalogue_lab', robots: [1, 2] }],
    records: [1, 2].map((i) => ({ record_id: `fx_record_id_${i}`, deployment_id: `fx_dep_${i}`, robot: i, level: 'model', maker: 'mfr_fx', operator: 'org_fx_user', role: 'customer_operator' })),
    coverage: {},
  };
}

function updatesBody(path, isFull) {
  const p = new URLSearchParams(path.split('?')[1] || '');
  if (p.get('basis') === 'event') return { error: 'invalid_filter', detail: 'basis must be product or source' };
  const pub = (i, o) => ({ id: `du_f0000000000${i}`, update_id: `du_f0000000000${i}`, deployment_id: 'fx_dep_1', change_types: [i === 1 ? 'additional_evidence' : 'reported_results'], record_ids: [`fx_record_id_${i}`], source_publication_dates: [i === 1 ? '2025' : '2025-06-01'], origin: o, first_published_at: o === 'product_update' ? '2026-12-03T09:00:00.000Z' : null });
  const rows = [pub(2, 'product_update'), pub(1, 'historical_backfill')].map((r) => (isFull ? { ...r, summary: `fx_summary_${r.update_id}`, limitations: 'fx_limitations', previous_record_ids: r.update_id.endsWith('2') ? ['fx_record_id_1'] : [], event_date: null, event_date_basis: 'not_established_for_this_group', order: 'not_established' } : r));
  const shown = p.get('basis') === 'product' ? rows.filter((r) => r.first_published_at) : rows;
  const latest = { established: false, candidates: [pub(1, 'historical_backfill'), pub(2, 'product_update')] };
  return { rows: shown, total: shown.length, limit: 25, offset: 0, filters: Object.fromEntries(p), ...(p.get('deployment_id') ? { case: { deployment_id: 'fx_dep_1', coverage: { key: 'reviewed', label: 'History reviewed (2 milestones)' }, latest } } : {}), ...(isFull && p.get('deployment_id') ? { history: { milestones: [...rows].reverse(), undated: [], latest: { established: false, update_ids: ['du_f00000000001', 'du_f00000000002'] }, order: 'By source publication interval, then update_id.' } } : {}) };
}

const softwareRows = () => Array.from({ length: 141 }, (_, i) => ({ id: `sw_${i}`, list: i < 121 ? 'software' : 'world_model', name: i === 0 || i === 121 ? 'Lightwheel' : `Fx tool ${i}`, url: `https://example.com/sw${i}`, canonical: !(i >= 121 && i < 124) }));

// Sessions are an HttpOnly cookie on the site's own origin (security CY-06): the stub models the browser's cookie jar.
// session: signed in already (cookie present); legacy: an old localStorage token from an earlier app version.
function app({ accessOverride = null, url, active, session, legacy = null, oldApi = false, loginDestination, logoutDelay = 0, logoutFails = false, searchOverride = null }) {
  const calls = [];
  const jar = { signedIn: Boolean(session) };
  // As built by tools/build-app.mjs: the page embeds the public field contract next to the page links.
  const page = oldApi ? html.replace('</body>', `<script type="application/json" id="wh-pages">${JSON.stringify({ companies: {}, public_fields: { deployments: PUBLIC } })}</script></body>`) : html;
  const dom = new JSDOM(page, { url, runScripts: 'outside-only' });
  const w = dom.window;
  if (legacy) w.localStorage.setItem('wh_session', legacy);
  if (loginDestination) w.localStorage.setItem('wh_report_login_return', JSON.stringify(loginDestination));
  w.fetch = async (path, opts = {}) => {
    const auth = opts.credentials !== 'omit' && jar.signedIn ? 'cookie' : null;
    calls.push({ path, method: opts.method ?? 'GET', auth, bearer: opts.headers?.authorization ?? null, credentials: opts.credentials ?? null, body: opts.body ? JSON.parse(opts.body) : null });
    if (path === '/v1/auth/session/migrate') { const ok = opts.headers?.authorization === 'Bearer whs_old'; jar.signedIn = jar.signedIn || ok; return { status: ok ? 200 : 401, json: async () => (ok ? { session: 'cookie' } : { error: 'authentication_required' }) }; }
    if (path === '/v1/auth/redeem') jar.signedIn = true;
    if (path === '/v1/auth/logout') {
      // The server takes a while (Codex review: a 250 ms delay exposed a refresh racing the logout); the cookie is
      // cleared only when the answer arrives, as in a browser.
      await new Promise((r) => setTimeout(r, logoutDelay));
      if (logoutFails) return { status: 503, json: async () => ({ error: 'unavailable' }) };
      jar.signedIn = false;
    }
    if (path === '/v1/me' && !auth) return { status: 401, json: async () => ({ error: 'authentication_required' }) };
    const datasets = [{ id: 'deployments', title: 'Deployments', description: 'fx' }, { id: 'humanoids', title: 'Humanoid robots' }, { id: 'software', title: 'Software and world models', description: 'fx' }];
    const body = path === '/v1/datasets' ? { datasets }
      : path === '/v1/billing/plan' ? { plan: { price: 'US$100 per year' }, checkout_available: true }
      : path === '/v1/auth/redeem' ? { session: 'cookie', email: 'a@example.com' }
      : path === '/v1/me' ? { email: 'a@example.com', access: accessOverride || (active ? { active: true, status: 'active', current_period_end: 1893456000 } : { active: false, status: 'none' }), checkout_available: true, billing_portal: Boolean(active) }
      : path.startsWith('/v1/datasets/deployments/preview') ? (oldApi ? { rows: Array.from({ length: 10 }, (_, i) => row(i + 1)), total_rows: 119, preview_rows: 10, dataset: datasets[0] } : { rows: Array.from({ length: 119 }, (_, i) => publicRow(i + 1)), total_rows: 119, preview_rows: 'all', public_fields: PUBLIC, dataset: datasets[0] })
      : path.startsWith('/v1/datasets/deployments?') ? { rows: Array.from({ length: 119 }, (_, i) => row(i + 1)), total: 119, dataset: datasets[0] }
      // A directory tab: 141 rows, 138 canonical entries (3 world-model rows are memberships of software entries).
      : path.startsWith('/v1/datasets/software/preview') ? { rows: softwareRows(), total_rows: 141, entries: 138, preview_rows: 'all', public_fields: null, dataset: datasets[2] }
      : path.startsWith('/v1/datasets/software?') ? { rows: softwareRows(), total: 141, entries: 138, dataset: datasets[2] }
      : path === '/v1/reports/services' ? { services: ['humanoid-adoption-assessment', 'component-manufacturing-study'].map((id) => ({ id, name: id, summary: 'A report for your company.', price: 'EUR 1,000', intake_first: false, intake_available: false, checkout_available: false, payment_method:'bank_transfer', request_url:id.startsWith('humanoid')?'/robot-deployment-report/':'/industrial-diversification/', request_url_es:id.startsWith('humanoid')?'/es/despliegue-de-robots/':'/es/diversificacion-industrial/' })), before_payment: 'One-off payment. No subscription required.', limits: 'Private PDF.' }
      : path === '/v1/reports/orders' ? { orders: [] }
      : path === '/v1/reports/requests' ? { requests: [] }
      : path === '/v1/relations' ? relationsBody()
      // Deployment case history (1 Dec 2026): two synthetic milestones; subscribers get summaries and a case history.
      : path.startsWith('/v1/datasets/deployment-updates') ? updatesBody(path, Boolean(auth) && active)
      : path.startsWith('/v1/search?') ? (searchOverride ?? searchBody)(new URLSearchParams(path.split('?')[1]), Boolean(auth) && active)
      : { rows: [], total_rows: 0, dataset: datasets[1] };
    return { status: path === '/v1/auth/magic-link' ? 202 : body?.error === 'invalid_filter' ? 400 : 200, json: async () => body };
  };
  w.HTMLDialogElement && (w.HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute('open', ''); });
  w.Element.prototype.scrollIntoView ??= function () {}; // jsdom has no layout
  w.eval(js);
  return { w, d: w.document, calls, dom, jar };
}

// Community gift account copy: its dates and lack of renewal are distinct from paid billing.
{
  const { d, dom } = app({ url: 'https://test.example/', session: true, active: true, accessOverride: { active: true, source: 'community', status: 'community', activated_at: 1800000000, current_period_end: 1831536000, auto_renews: false } });
  await wait(250);
  if (d.getElementById('acc-state').textContent !== 'Community gift' || !d.getElementById('acc-text').textContent.includes('No card, payment or automatic renewal') || !d.getElementById('checkout').hidden) failures.push('community gift account copy or checkout incorrect');
  dom.window.close();
}

// 1. Sign-in link redeemed only on click.
{
  const { w, d, calls, dom, jar } = app({ url: 'https://test.example/#login=whl_fake' });
  await wait(250);
  const before = { confirmVisible: !d.getElementById('confirm-login').hidden, anonHidden: d.getElementById('acc-anon').hidden, userHidden: d.getElementById('acc-user').hidden, redeemCalled: calls.some((c) => c.path.includes('redeem')), tokenGone: !w.location.hash.includes('login=') };
  d.getElementById('confirm-login-btn').click();
  await wait(250);
  const after = { redeemCalled: calls.filter((c) => c.path.includes('redeem')).length, confirmHidden: d.getElementById('confirm-login').hidden, sessionStored: jar.signedIn && w.localStorage.getItem('wh_session') === null && calls.every((c) => !c.bearer), who: d.getElementById('who').textContent };
  if (!before.confirmVisible) failures.push('confirm panel not shown');
  if (!before.anonHidden) failures.push('sign-in form shown while a link is pending');
  if (!before.userHidden) failures.push('account panel shown before sign-in');
  if (before.redeemCalled) failures.push('link redeemed without a click');
  if (!before.tokenGone) failures.push('token left in the address bar');
  if (after.redeemCalled !== 1 || !after.sessionStored || !after.confirmHidden || after.who !== 'a@example.com') failures.push(`click did not sign in: ${JSON.stringify(after)}`);
  dom.window.close();
}

// 1b. Migration (security CY-06): an old localStorage session is exchanged once for the cookie and removed; no other
// request ever carries a Bearer token, and nothing readable by scripts holds a session afterwards.
{
  const { w, d, calls, dom, jar } = app({ url: 'https://test.example/#deployments', legacy: 'whs_old', active: true });
  await wait(300);
  const mig = calls.filter((c) => c.path === '/v1/auth/session/migrate');
  if (mig.length !== 1 || mig[0].bearer !== 'Bearer whs_old' || mig[0].method !== 'POST') failures.push(`migration: ${JSON.stringify(mig)}`);
  if (w.localStorage.getItem('wh_session') !== null) failures.push('migration: old token left in localStorage');
  if (calls.some((c) => c.bearer && c.path !== '/v1/auth/session/migrate')) failures.push('a request other than the migration sent a Bearer token');
  if (!jar.signedIn || d.getElementById('who').textContent !== 'a@example.com') failures.push('migration: not signed in afterwards');
  if (calls.indexOf(mig[0]) > calls.findIndex((c) => c.path === '/v1/me')) failures.push('migration must run before the first /v1/me');
  dom.window.close();
  // A stale token: removed, the visitor stays signed out.
  const s2 = app({ url: 'https://test.example/#deployments', legacy: 'whs_revoked' });
  await wait(300);
  if (s2.w.localStorage.getItem('wh_session') !== null || s2.jar.signedIn) failures.push('migration: stale token not cleared');
  s2.dom.window.close();
}

// 1c. Sign-out waits for the server (security CY-06): with a 250 ms logout, /v1/me is never asked before the answer,
// the visitor ends signed out and stays so after a reload; if the server fails, the page says the session is still on.
{
  const { d, calls, dom, jar } = app({ url: 'https://test.example/#account', session: true, active: true, logoutDelay: 250 });
  await wait(300);
  const start = calls.length;
  d.getElementById('signout').click();
  await wait(100);
  const during = calls.slice(start).filter((c) => c.path === '/v1/me').length;
  await wait(400);
  const logoutAt = calls.findIndex((c, i) => i >= start && c.path === '/v1/auth/logout');
  const meAfter = calls.slice(logoutAt + 1).filter((c) => c.path === '/v1/me');
  if (during) failures.push('sign-out: /v1/me asked before the logout answer');
  if (jar.signedIn || !d.getElementById('acc-user').hidden || d.getElementById('acc-anon').hidden) failures.push(`sign-out: still shown as signed in (${JSON.stringify({ jar: jar.signedIn })})`);
  if (meAfter.some((c) => c.auth)) failures.push('sign-out: a later /v1/me still carried the session');
  dom.window.close();
  const again = app({ url: 'https://test.example/#account', session: false, active: true });
  await wait(250);
  if (!again.d.getElementById('acc-user').hidden) failures.push('sign-out: the session came back after a reload');
  again.dom.window.close();
  const bad = app({ url: 'https://test.example/#account', session: true, active: true, logoutFails: true });
  await wait(300);
  bad.d.getElementById('signout').click();
  await wait(300);
  if (!bad.jar.signedIn || bad.d.getElementById('acc-user').hidden || !/still signed in/.test(bad.d.body.textContent)) failures.push('sign-out failure: must say the session is still on and keep it shown');
  bad.dom.window.close();
}

// 2a. Signed in without a subscription: every record at its public fields, the rest named as paid, subscribe offered.
{
  const { d, calls, dom } = app({ url: 'https://test.example/#deployments', session: 'whs_fake', active: false });
  await wait(300);
  const rows = d.querySelectorAll('#db-rows tr.r').length;
  if (rows !== 119) failures.push(`unpaid: ${rows} rows shown, expected every public record`);
  if (!/Every field.*119 entries.*data subscription/.test(d.querySelector('#db-more:not([hidden])')?.textContent ?? '')) failures.push('unpaid: the paid fields are not named');
  if (/No task description in the sheet|No metric in the sheet/.test(d.getElementById('db-rows')?.textContent ?? '')) failures.push('unpaid: a paid field is shown as missing from the sheet');
  if (/fx_(claim_text|site_name|task_description)_/.test(d.body.textContent)) failures.push('unpaid: a paid value is on the page');
  if (d.querySelector('#db-more')?.closest('.db-scroll, table')) failures.push('unpaid: subscription notice inside the table scroll');
  if (calls.some((c) => /^\/v1\/datasets\/deployments\?/.test(c.path))) failures.push('unpaid: full rows requested');
  if (d.getElementById('checkout').hidden || d.getElementById('checkout').disabled) failures.push('unpaid: subscribe button not offered');
  dom.window.close();
}

// 2a'. An API older than 24 Nov 2026 (first 10 rows in full, no field contract): visitors still see public fields only.
{
  const { d, dom } = app({ url: 'https://test.example/#deployments', session: 'whs_fake', active: false, oldApi: true });
  await wait(300);
  if (d.querySelectorAll('#db-rows tr.r').length !== 10) failures.push('old API: rows not shown');
  if (/fx_(claim_text|site_name|task_description|metric_value)_/.test(d.body.textContent)) failures.push('old API: a paid value reaches the visitor view');
  dom.window.close();
}

// 2b. Subscriber: full rows with the session, every card complete, portal offered, no locked row.
{
  const { d, calls, dom } = app({ url: 'https://test.example/#deployments', session: 'whs_fake', active: true });
  await wait(300);
  const trs = [...d.querySelectorAll('#db-rows tr.r')];
  if (trs.length !== 119) failures.push(`subscriber: ${trs.length} rows shown, expected 119`);
  if (!calls.some((c) => /^\/v1\/datasets\/deployments\?limit=/.test(c.path) && c.auth === 'cookie')) failures.push('subscriber: full rows not requested with the session');
  if (d.querySelector('#db-more:not([hidden])')) failures.push('subscriber: subscription notice shown');
  if (d.getElementById('portal').hidden) failures.push('subscriber: manage subscription not offered');
  let bad = 0;
  for (const tr of [trs[0], trs[118]]) {
    tr.querySelector('button.db-open').click();
    const dds = [...d.querySelectorAll('#db-dlg-body dd[data-f]')];
    const r = row(+tr.dataset.i + 1);
    if (dds.length !== FIELDS.length || dds.some((dd) => dd.textContent !== String(r[dd.dataset.f]))) bad++;
    d.getElementById('db-dlg-close').click();
  }
  if (bad) failures.push('subscriber: a card does not show every field in full');
  dom.window.close();
}

// 3. Search: visitors ask without a session and see the free-data note; subscribers ask with it. The hash keeps the
// query, tags and page; chips toggle filters; snippets are escaped; no results says so; Back restores the search.
{
  const { w, d, calls, dom } = app({ url: 'https://test.example/app/?q=totes', active: false });
  await wait(300);
  const sc = calls.filter((c) => c.path.startsWith('/v1/search?'));
  if (!w.location.hash.startsWith('#search?q=totes')) failures.push(`search: ?q= did not open the search (${w.location.hash})`);
  if (!sc.length || sc.some((c) => c.auth)) failures.push('search: visitor search missing or sent with a session');
  if (d.querySelectorAll('.gs-res li').length !== 3) failures.push('search: visitor results not shown');
  if (!/Free search covers/.test(d.getElementById('db-panel').textContent)) failures.push('search: free-data note missing for visitors');
  if (!/^3 results for “totes”/.test(d.getElementById('gs-head').textContent) || /results? below/.test(d.querySelector('main').textContent)) failures.push('search: result count missing, or a way down to the results is still offered');
  // The hits come right after the search box: no category list, account panel, subscription note or open filters before.
  const order = ['gs-form', 'db-panel', 'db-index', 'access'].map((id) => d.getElementById(id));
  if (order.some((n, i) => i && !(order[i - 1].compareDocumentPosition(n) & w.Node.DOCUMENT_POSITION_FOLLOWING))) failures.push('search: something comes before the results');
  if (!(d.querySelector('.gs-res').compareDocumentPosition(d.querySelector('.gs-note')) & w.Node.DOCUMENT_POSITION_FOLLOWING)) failures.push('search: the subscription note comes before the results');
  if (!d.querySelector('.gs-filters') || d.querySelector('.gs-filters').open) failures.push('search: filters missing or open by default');
  if (d.querySelector('.gs-snip mark')?.textContent !== 'totes' || d.querySelector('.gs-snip b')) failures.push('search: snippet not highlighted or not escaped');
  d.querySelector('.gs-filters').open = true;
  d.querySelector('[data-tag="sector:automotive"]').click();
  await wait(200);
  if (!decodeURIComponent(w.location.hash).includes('tags=sector:automotive')) failures.push('search: tag chip did not update the address');
  if (!d.querySelector('[data-rm-tag="sector:automotive"]')) failures.push('search: active chip missing');
  if (!d.querySelector('.gs-filters').open) failures.push('search: choosing a filter closed the filters');
  d.querySelector('[data-clear]').click();
  await wait(200);
  if (w.location.hash.includes('tags=')) failures.push('search: clear all did not remove the filters');
  d.getElementById('gs-q').value = 'zzz';
  d.getElementById('gs-form').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await wait(200);
  if (!d.querySelector('.gs-none')) failures.push('search: no-results state missing');
  w.history.back();
  await wait(300);
  if (!w.location.hash.startsWith('#search?q=totes') || d.querySelectorAll('.gs-res li').length !== 3) failures.push(`search: Back did not restore the previous search (${w.location.hash})`);
  // Any other view gets its usual order back.
  w.location.hash = '#software';
  await wait(300);
  if (!(d.getElementById('access').compareDocumentPosition(d.getElementById('gs-form')) & w.Node.DOCUMENT_POSITION_FOLLOWING) || !(d.getElementById('db-index').compareDocumentPosition(d.getElementById('db-panel')) & w.Node.DOCUMENT_POSITION_FOLLOWING)) failures.push('search: leaving it did not restore the order of the page');
  dom.window.close();
}
{
  const { d, calls, dom } = app({ url: 'https://test.example/#search?q=totes&page=2', session: 'whs_fake', active: true });
  await wait(300);
  const sc = calls.filter((c) => c.path.startsWith('/v1/search?'));
  if (!sc.length || sc.some((c) => c.auth !== 'cookie') || !sc.at(-1).path.includes('page=2')) failures.push('search: subscriber search not sent with the session and page');
  if (d.querySelectorAll('.gs-res li').length !== 5 || !d.querySelector('.gs-pager')) failures.push('search: subscriber page 2 not shown with its pager');
  if (/Free search covers/.test(d.getElementById('db-panel').textContent)) failures.push('search: free-data note shown to a subscriber');
  dom.window.close();
}

// 4. Company view (17 Nov 2026): a robot linked only by a planned record is listed with that status, never as in use.
{
  const { d, dom } = app({ url: 'https://test.example/#company/org_fx_user', session: 'whs_fake', active: true });
  await wait(400);
  const kv = [...d.querySelectorAll('#db-panel .rel-kv dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent ?? '']);
  const robots = kv.find(([k]) => k === 'Robots in its records')?.[1] ?? '';
  if (kv.some(([k]) => /it uses/i.test(k))) failures.push('company: robots still labelled as in use');
  if (!/FxBot One by FxLab Pilot or trial/.test(robots) || !/FxBot Two by FxLab Announced/.test(robots)) failures.push(`company: robots not shown with their recorded status: ${robots}`);
  dom.window.close();
}


// 5. Directory counts (Codex, 25 Nov 2026, live check): the category list and the panel count canonical entries, for a
// visitor and a subscriber, after opening the tab, filtering it, and leaving and coming back. The rows note appears once.
for (const [label, opts] of [['visitor', {}], ['subscriber', { active: true, session: 'whs_fake' }]]) {
  const { w, d } = app({ url: 'https://test.example/#software', ...opts });
  await wait(400);
  const nav = () => d.querySelector('[data-n="software"]')?.textContent;
  const count = () => d.getElementById('db-count')?.textContent ?? '';
  const note = '138 entries (141 rows: 3 are the same entry in a second list)';
  if (nav() !== '138') failures.push(`${label}: software list count after opening is ${nav()}, not 138`);
  if (!count().startsWith(note) || count().split('141 rows').length !== 2) failures.push(`${label}: count line "${count()}" does not give the entries and the rows note once`);
  const q = d.getElementById('db-q');
  q.value = 'lightwheel'; q.dispatchEvent(new w.Event('input'));
  await wait(50);
  if (nav() !== '138') failures.push(`${label}: software list count after filtering is ${nav()}`);
  if (!/^1 of 138 entries \(2 rows: 1 is the same entry in a second list\) shown/.test(count())) failures.push(`${label}: filtered count line "${count()}"`);
  w.location.hash = '#deployments'; await wait(300);
  w.location.hash = '#software'; await wait(300);
  if (nav() !== '138') failures.push(`${label}: software list count after leaving and coming back is ${nav()}`);
  if (!count().startsWith(note)) failures.push(`${label}: count line after coming back "${count()}"`);
}

// 6. A report-order link opens the report journey, not the subscription account screen.
for (const session of [null, 'whs_fake']) {
  const { w, d, calls, dom } = app({ url: 'https://test.example/app/#reports', session });
  await wait(300);
  if (!d.getElementById('access-data-copy').hidden || !d.getElementById('gs-form').hidden || !d.getElementById('db-index').hidden) failures.push('reports: subscription introduction, search or category index remains visible');
  if (d.querySelectorAll('.ord-card').length !== 2) failures.push('reports: report choices missing');
  if (session) {
    if (!d.getElementById('access').hidden || d.querySelectorAll('.ord-card a.btn').length !== 2) failures.push('reports: signed-in visitor does not land on the report purchase choices');
  } else {
    if (d.getElementById('access').hidden || d.getElementById('access-report-copy').hidden || d.getElementById('acc-anon-title').textContent !== 'Request a company report') failures.push('reports: anonymous sign-in is not report-specific');
    if (d.querySelector('.intake-start, .ord-buy') || !d.querySelector('.ord-card a[href="https://whyhumanoid.com/robot-deployment-report/"]') || !d.querySelector('.ord-card a[href="https://whyhumanoid.com/es/despliegue-de-robots/"]')) failures.push('reports: missing transfer links or card action still available');
    d.getElementById('email').value = 'a@example.com';
    d.getElementById('signin-form').dispatchEvent(new w.Event('submit', { cancelable: true }));
    await wait(100);
    if (JSON.parse(w.localStorage.getItem('wh_report_login_return') || 'null')?.hash !== '#reports') failures.push('reports: sign-in does not remember the destination');
  }
  if (calls.some((c) => c.method === 'POST' && /checkout|reports\/orders/.test(c.path))) failures.push('reports: opening or signing in starts a purchase');
  w.location.hash = '#deployments';
  await wait(300);
  if (d.getElementById('access').hidden || d.getElementById('access-data-copy').hidden || d.getElementById('gs-form').hidden || d.getElementById('db-index').hidden) failures.push('reports: leaving reports does not restore the database view');
  dom.window.close();
}
{
  const { w, d, calls, dom } = app({ url: 'https://test.example/app/#login=whl_fake', loginDestination: { hash: '#reports', expires: Date.now() + 60000 } });
  await wait(300);
  if (w.location.hash !== '#reports' || d.getElementById('confirm-login').hidden || calls.some((c) => c.path.includes('redeem'))) failures.push('reports: email return loses the report route or redeems before the confirmation click');
  d.getElementById('confirm-login-btn').click();
  await wait(300);
  if (w.location.hash !== '#reports' || !d.getElementById('access').hidden || d.querySelectorAll('.ord-card a.btn').length !== 2) failures.push('reports: confirming sign-in does not return to ordering');
  if (w.localStorage.getItem('wh_report_login_return')) failures.push('reports: consumed return destination remains in storage');
  dom.window.close();
}
// WH-EVAL3: the Atlas link into an acceptance-trial draft and the case's acceptance tab survive the email tab; nothing else
// does (extra parameters, other result shapes, other tabs with a query, expired hints).
for (const hash of ['#planner/acceptance/res-set-bottle-astra-20261125-success', '#planner/case_fx1234/acceptance?result=res-set-bottle-astra-20261125-success']) {
  const { w, dom } = app({ url: 'https://test.example/app/#login=whl_fake', loginDestination: { hash, expires: Date.now() + 60000 } });
  await wait(300);
  if (w.location.hash !== hash) failures.push(`acceptance: email return loses ${hash} (${w.location.hash})`);
  if (w.localStorage.getItem('wh_report_login_return')) failures.push('acceptance: consumed return destination remains in storage');
  dom.window.close();
}
{
  const { w, d, dom } = app({ url: 'https://test.example/app/#planner/acceptance/res-set-bottle-astra-20261125-success' });
  await wait(300);
  d.getElementById('email').value = 'a@example.com';
  d.getElementById('signin-form').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await wait(100);
  if (JSON.parse(w.localStorage.getItem('wh_report_login_return') || 'null')?.hash !== '#planner/acceptance/res-set-bottle-astra-20261125-success') failures.push('acceptance: sign-in does not remember the result link');
  dom.window.close();
}
for (const hash of ['#planner/acceptance/res-x?next=https://example.com/', '#planner/acceptance/RES-X', '#planner/acceptance/res-x/extra', '#planner/case_fx1234/acceptance?result=res-x&task=itm_x', '#planner/case_fx1234/acceptance?result=https://example.com/', '#planner/case_fx1234/tasks?result=res-x', '#planner/compare/dep_x?result=res-x']) {
  const { w, dom } = app({ url: 'https://test.example/app/#login=whl_fake', loginDestination: { hash, expires: Date.now() + 60000 } });
  await wait(300);
  if (w.location.hash === hash) failures.push(`acceptance: unexpected return destination accepted: ${hash}`);
  dom.window.close();
}
for (const saved of [{ hash: '#reports', expires: 0 }, { hash: '#planner/acceptance/res-set-bottle-astra-20261125-success', expires: Date.now() - 1 }, { hash: 'https://example.com/', expires: Date.now() + 60000 }]) {
  const { w, dom } = app({ url: 'https://test.example/app/#login=whl_fake', loginDestination: saved });
  await wait(300);
  if (w.location.hash !== '#deployments') failures.push('reports: expired or non-report return destination accepted');
  dom.window.close();
}

// 6. Deployment case history (1 Dec 2026): What changed with its filters in the address, the qualified latest milestone
// and the subscriber timeline; visitors never see a summary and are told it comes with the subscription.
for (const active of [false, true]) {
  const { w, d, calls, dom } = app({ url: 'https://test.example/#deployment-updates?basis=source&from=2025', session: 'whs_fake', active });
  await wait(300);
  const call = calls.find((c) => c.path.startsWith('/v1/datasets/deployment-updates'));
  if (!call || !call.path.includes(active ? '/v1/datasets/deployment-updates?' : '/v1/datasets/deployment-updates/preview?') || !/basis=source/.test(call.path) || !/from=2025/.test(call.path)) failures.push(`history ${active}: filters not sent from the address (${call?.path})`);
  if (Boolean(call?.auth) !== active) failures.push(`history ${active}: session sent ${call?.auth ? 'to a public call' : 'missing'}`);
  const text = d.getElementById('db-panel').textContent;
  if (d.querySelectorAll('.upd-l .upd').length !== 2) failures.push(`history ${active}: milestones not listed`);
  if (active !== /fx_summary_/.test(text)) failures.push(`history ${active}: summaries ${active ? 'missing for a subscriber' : 'shown to a visitor'}`);
  if (!active && !/come with the data subscription/.test(text)) failures.push('history: visitors are not told what the subscription adds');
  if (!/Historical backfill: no product publication time/.test(text)) failures.push(`history ${active}: backfill shown with a product time`);
  const f = d.getElementById('upd-f');
  f.elements.basis.value = 'product';
  f.elements.from.value = '';
  f.dispatchEvent(new w.Event('submit', { cancelable: true }));
  await wait(300);
  if (!/basis=product/.test(w.location.hash) || /from=/.test(w.location.hash)) failures.push(`history ${active}: the form does not keep its filters in the address (${w.location.hash})`);
  w.location.hash = '#deployment-updates?basis=event';
  await wait(300);
  if (!/These filters are not valid: basis must be product or source/.test(d.getElementById('db-panel').textContent)) failures.push(`history ${active}: an invalid filter is not explained`);
  w.location.hash = '#case/fx_dep_1';
  await wait(300);
  const caseText = d.getElementById('db-panel').textContent;
  if (!/in no established order/.test(caseText) || /Latest milestone:/.test(caseText)) failures.push(`history ${active}: overlapping latest milestones presented as one`);
  if (active && (!/Timeline by source publication/.test(caseText) || !/order is not established/.test(caseText) || !d.querySelector('a[href="#deployments/fx_record_id_1"]'))) failures.push('history: the subscriber timeline, order flags or record drill-down are missing');
  if (!active && /fx_summary_|fx_limitations/.test(caseText)) failures.push('history: a visitor sees the case interpretation');
  // Labels above their controls in the filter form (one label element per control, text first).
  w.location.hash = '#deployment-updates';
  await wait(300);
  const labels = [...d.querySelectorAll('#upd-f label:not(.upd-check)')];
  if (labels.length !== 9 || labels.some((l) => l.firstElementChild?.className !== 'lbl' || !l.querySelector('input, select') || /<br>/.test(l.innerHTML))) failures.push(`history ${active}: each filter needs its label above its own control`);
  dom.window.close();
}
// 6b. A milestone link: #case/<deployment_id>/<update_id> scrolls to and highlights that milestone, on navigation and on a
// fresh load (reload or a new tab); ids are unique; an unknown milestone is said to be unavailable.
for (const active of [false, true]) {
  const { w, d, dom } = app({ url: 'https://test.example/#case/fx_dep_1/du_f00000000002', session: 'whs_fake', active });
  await wait(400);
  const el = d.getElementById('m-du_f00000000002');
  if (!el || !el.classList.contains('upd-hl') || d.activeElement !== el) failures.push(`milestone ${active}: a fresh load does not highlight and focus the milestone`);
  const ids = [...d.querySelectorAll('[id]')].map((x) => x.id);
  if (new Set(ids).size !== ids.length) failures.push(`milestone ${active}: duplicate DOM ids`);
  if (!d.querySelector('a.upd-perma[href="#case/fx_dep_1/du_f00000000001"]')) failures.push(`milestone ${active}: no stable link to each milestone`);
  w.location.hash = '#case/fx_dep_1/du_f00000000001';
  await wait(300);
  if (!d.getElementById('m-du_f00000000001')?.classList.contains('upd-hl') || d.getElementById('m-du_f00000000002')?.classList.contains('upd-hl')) failures.push(`milestone ${active}: navigation does not move the highlight`);
  w.location.hash = '#case/fx_dep_1/du_ffffffffffff';
  await wait(300);
  if (!/not in this case's current history/.test(d.body.textContent)) failures.push(`milestone ${active}: an unknown milestone is not explained`);
  dom.window.close();
}

// Canonical Other Robots results open their public model page, not an unknown legacy row route.
{
  const searchOverride = (params, full) => ({ ...searchBody(params, full), total: 1, pages: 1,
    results: [{ category: 'other-robots', category_title: 'Other robots', id: 'OR-M-BD-STRETCH',
      title: 'Boston Dynamics Stretch', subtitle: 'Robot model', link: '/other-robots/models/bd-stretch/', snippet: null }] });
  const { d, calls, dom } = app({ url: 'https://test.example/#search?q=Boston%20Dynamics%20Stretch&category=other-robots', searchOverride });
  await wait(300);
  const request = calls.find((c) => c.path.startsWith('/v1/search?'));
  if (!request || new URLSearchParams(request.path.split('?')[1]).get('category') !== 'other-robots') failures.push('other robots: category was not sent to global search');
  if (d.querySelector('.gs-title')?.href !== 'https://whyhumanoid.com/other-robots/models/bd-stretch/') failures.push('other robots: canonical model result opens a legacy route');
  dom.window.close();
}

// An unavailable atlas is an incomplete search, not evidence that a robot is absent. A retry must reach the API.
{
  let healthy = false;
  const searchOverride = (params, full) => healthy ? searchBody(params, full) : ({ ...searchBody(params, full),
    total: 0, results: [], incomplete: true, unavailable_sources: [{ category: 'other-robots', error: 'atlas_unavailable' }] });
  const { w, d, calls, dom } = app({ url: 'https://test.example/#search?q=Stretch&category=other-robots', searchOverride });
  await wait(300);
  if (!/temporarily unavailable/.test(d.querySelector('#db-panel [role="status"]')?.textContent ?? '')) failures.push('other robots: incomplete-search warning missing');
  if (/No results/.test(d.getElementById('db-panel').textContent)) failures.push('other robots: unavailable source presented as no results');
  healthy = true;
  w.location.hash = '#search?q=another';
  await wait(100);
  w.location.hash = '#search?q=Stretch&category=other-robots';
  await wait(250);
  const attempts = calls.filter((c) => c.path.startsWith('/v1/search?') && new URLSearchParams(c.path.split('?')[1]).get('q') === 'Stretch');
  if (attempts.length !== 2 || d.querySelectorAll('.gs-res li').length !== 3 || d.querySelector('#db-panel [role="status"]')) failures.push('other robots: retry reused an incomplete cached search');
  dom.window.close();
}

// An exact version the catalogue does not record is stated as a gap, with the recorded models and escaped values.
{
  const searchOverride = (params, full) => ({ ...searchBody(params, full), total: 0, pages: 1, results: [],
    identity_gap: { requested: 'stretch gen 2', status: 'exact_version_not_recorded', note: '',
      known_models: [{ model_id: 'OR-M-BD-STRETCH', manufacturer: 'Boston Dynamics', name: 'Stretch', version: null }, { model_id: 'fx', manufacturer: 'Fictional', name: '<b>Stretch</b>', version: null }] } });
  const { d, dom } = app({ url: 'https://test.example/#search?q=Stretch%20Gen%202', searchOverride });
  await wait(300);
  const note = d.querySelector('[data-identity-gap]');
  if (!/exact version “stretch gen 2”.*Boston Dynamics Stretch/.test(note?.textContent ?? '') || note.querySelector('b')) failures.push('other robots: unrecorded exact version not stated or not escaped');
  if (note?.querySelector('a')) failures.push('other robots: a known model is linked without its own profile result');
  if (!d.querySelector('.gs-none') || /shorter name/.test(d.querySelector('.gs-none')?.textContent ?? '')) failures.push('other robots: empty state ignores the recorded models of the gap');
  dom.window.close();
}

// The same gap from the home page's search (/app/?q=): stated with the results, a recorded model linked only to its own
// site profile from this answer, an unsafe link left as text.
{
  const model = (id, name, link) => ({ category: 'other-robots', category_title: 'Other robots', id, title: `Boston Dynamics ${name}`, subtitle: 'Robot model', link, snippet: null,
    record_type: 'model', identity: { model_id: id, manufacturer: 'Boston Dynamics', name, version: null } });
  const searchOverride = (params, full) => ({ ...searchBody(params, full), total: 2, pages: 1,
    results: [model('OR-M-BD-STRETCH', 'Stretch', '/other-robots/models/bd-stretch/'), model('OR-M-BD-X', 'Stretch X', 'javascript:alert(1)')],
    identity_gap: { requested: 'stretch gen 2', status: 'exact_version_not_recorded', note: '',
      known_models: [{ model_id: 'OR-M-BD-STRETCH', manufacturer: 'Boston Dynamics', name: 'Stretch', version: null }, { model_id: 'OR-M-BD-X', manufacturer: 'Boston Dynamics', name: 'Stretch X', version: null }] } });
  const { w, d, dom } = app({ url: 'https://test.example/app/?q=Stretch%20Gen%202', searchOverride });
  await wait(300);
  const note = d.querySelector('[data-identity-gap]');
  const links = [...(note?.querySelectorAll('a') ?? [])].map((a) => a.getAttribute('href'));
  if (!w.location.hash.startsWith('#search?q=Stretch')) failures.push(`home search: ?q= did not open the search (${w.location.hash})`);
  if (!note || !/results below only mention it/.test(note.textContent)) failures.push('home search: the identity gap is not stated with the results');
  if (links.length !== 1 || links[0] !== 'https://whyhumanoid.com/other-robots/models/bd-stretch/') failures.push(`home search: known model links not limited to safe profiles (${links.join(', ')})`);
  if (!/^2 results for “Stretch Gen 2”/.test(d.getElementById('gs-head')?.textContent ?? '')) failures.push('home search: result count missing with a gap');
  dom.window.close();
}

// An incomplete search from the home page says so in its heading, never "No results", and keeps the gap claim out.
{
  const searchOverride = (params, full) => ({ ...searchBody(params, full), total: 0, results: [], incomplete: true,
    unavailable_sources: [{ category: 'other-robots', error: 'atlas_unavailable' }] });
  const { d, dom } = app({ url: 'https://test.example/app/?q=Stretch', searchOverride });
  await wait(300);
  const text = d.getElementById('db-panel').textContent;
  if (!/^Search incomplete for “Stretch”/.test(d.getElementById('gs-head')?.textContent ?? '') || /No results/.test(text) || !d.querySelector('[data-incomplete]') || d.querySelector('[data-identity-gap]')) failures.push('home search: an incomplete search is presented as no results');
  dom.window.close();
}

if (failures.length) {
  console.error(`Premium app check FAILED:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('Premium app check passed: sign-in links are redeemed only on click; previews for non-subscribers, full rows and complete cards for subscribers; search sends the session only when there is one, keeps its state in the address and restores it on Back; company pages show each robot with its recorded status; report links show a report-specific sign-in or ordering view and keep the report destination across email sign-in in this browser; the case history keeps its filters in the address, never forces an unestablished latest milestone and shows interpretation to subscribers only.');
process.exit(0);
