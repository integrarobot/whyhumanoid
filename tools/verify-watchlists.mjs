// Real-browser check of Watchlists in the subscriber app (WH-WATCHLISTS-20261207), against a local server: the real app
// (server/public), the real API (server/src/app.js) on Node's SQLite, synthetic Deployments history (fx_ ids,
// example.com) and a synthetic Stripe test-mode subscription. Nothing leaves this machine.
//   node tools/verify-watchlists.mjs [--shots <dir>]   (WH_CHROMIUM=<path> to use an installed Chromium)
// Checks: onboarding and empty states; create with the pickers (no typed ids); honest empty "new" view and browsable
// history; agent API key access off by default, granted in the app, then the same list read and edited through MCP and
// reloaded in the web; new publications shown as new with sources, dates and reasons; review from the web moves only
// what was shown; read-only and revoked grants are refused; delete with confirmation; a public-scope account never
// receives a paid value; error state; keyboard focus; 320, 390 and 1280 px without page overflow; no internal ids or
// tokens in visible text; no script errors.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const { setup, sendWebhook, subscriptionEvent } = await import('../server/test/helpers.js');
const { MARK, BASE, workbook, relationsConfig, more, moreRec, companyId } = await import('../server/test/watchlist-fixtures.js');
const { runImport } = await import('../server/src/import/run.js');
const { createApp } = await import('../server/src/app.js');
// The MCP client SDK is the server's own dependency (server/package.json).
const serverRequire = createRequire(`${root}server/package.json`);
const { Client } = await import(pathToFileURL(serverRequire.resolve('@modelcontextprotocol/sdk/client/index.js')).href);
const { StreamableHTTPClientTransport } = await import(pathToFileURL(serverRequire.resolve('@modelcontextprotocol/sdk/client/streamableHttp.js')).href);

const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });

const ctx = await setup();
const seeded = await runImport(ctx.db, workbook(), ctx.now(), { relationsConfig });
if (!seeded.ok) throw new Error(seeded.error);
const server = createServer(async (req, res) => {
  const url = new URL(req.url, base);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (url.pathname.startsWith('/v1/')) {
    if (failNext.has(url.pathname)) { failNext.delete(url.pathname); res.writeHead(503, { 'content-type': 'application/json' }); res.end('{"error":"watchlists_unavailable"}'); return; }
    const r = await browserApp(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) || !chunks.length ? undefined : Buffer.concat(chunks) }));
    res.writeHead(r.status, { ...Object.fromEntries([...r.headers].filter(([k]) => k !== 'set-cookie')), ...(r.headers.getSetCookie().length ? { 'set-cookie': r.headers.getSetCookie() } : {}) });
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!['index.html', 'premium.js'].includes(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': file.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' });
  res.end(readFileSync(`${root}server/public/${file}`));
});
const failNext = new Set();
await new Promise((r) => server.listen(0, '127.0.0.1', r));
// localhost (not 127.0.0.1) so the browser keeps the session cookie on plain http.
const base = `http://localhost:${server.address().port}`;
ctx.config.allowedOrigins.push(base);
ctx.config.appUrl = `${base}/`;
// Public snapshots served to the Worker (benchmark evidence events); none by default.
const publicFiles = new Map();
const fetchPublic = async (path) => (publicFiles.has(path) ? new Response(publicFiles.get(path), { headers: { 'content-type': 'application/json' } }) : new Response('not found', { status: 404 }));
const browserApp = createApp({ db: ctx.db, config: { ...ctx.config, premiumUrl: `${base}/`, allowedOrigins: [base] }, gateway: ctx.gateway, mailer: ctx.mailer, clock: () => ctx.now(), log: { error() {} }, fetchPublic });
const call = (method, path, token, body) => browserApp(new Request(`${base}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }));
async function mcp(token) {
  const client = new Client({ name: 'watchlists-browser-check', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { fetch: async (url, init = {}) => browserApp(new Request(url, { ...init, headers: { ...Object.fromEntries(new Headers(init.headers).entries()), authorization: `Bearer ${token}` } })) }));
  return client;
}
const parse = (r) => JSON.parse(r.content[0].text);

const results = [];
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };
// WH_CHROMIUM: an installed Chromium when this Playwright's own browser is absent (e.g. /opt/pw-browsers/chromium).
const browser = await chromium.launch(process.env.WH_CHROMIUM ? { executablePath: process.env.WH_CHROMIUM } : {});
const errors = [];
async function signedIn(email, viewport) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${email}: ${e.message}`));
  await browserApp(new Request(`${base}/v1/auth/magic-link`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ email }) }));
  const token = /#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
  await page.goto(`${base}/#login=${token}`);
  await page.focus('#confirm-login-btn');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('who') && !document.getElementById('who').hidden);
  return page;
}
const idle = (page) => page.waitForFunction(() => !document.getElementById('db-panel').hasAttribute('aria-busy'));
const go = async (page, hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await idle(page); await page.waitForTimeout(250); };
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
// textContent, not innerText: labels are uppercased by CSS.
const panelText = (page) => page.locator('#db-panel').textContent();
// Internal ids and protocol words (the synthetic source titles and summaries themselves contain fx_ and du_ ids).
const TECH = /\bwl_[A-Za-z0-9_-]{6,}|\bwr2\.|\bmfr_|\bdep_fx|review_token|watchlist_[a-z_]+|\bdu_[0-9a-f]{12}\b/;
const visible = (t) => t.replace(/PRIVATE_FIXTURE_\w+/g, '');
const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }); };
async function publish(ids) {
  ctx.setNow(ctx.now() + 60);
  const r = await runImport(ctx.db, workbook({ updates: [...BASE, ...more(ids)], rec: moreRec(ids) }), ctx.now(), { relationsConfig });
  if (!r.ok) throw new Error(r.error);
}

try {
  const owner = 'watcher@example.com';
  await browserApp(new Request(`${base}/v1/auth/magic-link`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ email: owner }) }));
  const ownerAccount = async () => (await ctx.db.prepare('SELECT id FROM accounts WHERE email = ?').bind(owner).first())?.id;
  const page = await signedIn(owner, { width: 1280, height: 900 });
  await sendWebhook(ctx, subscriptionEvent({ id: 'evt_wl_1', accountId: await ownerAccount(), customer: 'cus_wl_1', subscriptionId: 'sub_wl_1' }));
  await page.reload();
  await page.waitForFunction(() => !document.getElementById('who').hidden);

  // Navigation and onboarding.
  check(await page.locator('#nav-watchlists').isVisible(), 'Watchlists appears in the account navigation');
  await page.click('#nav-watchlists');
  await idle(page);
  await page.waitForTimeout(250);
  check((await page.getAttribute('#nav-watchlists', 'aria-current')) === 'page', 'the navigation marks Watchlists as current');
  check(/You have no watchlists yet/.test(await panelText(page)), 'onboarding: an empty account is told how to start');
  for (const [w, h] of [[320, 800], [390, 844], [1280, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(150);
    check(await overflow(page) <= 1, `list and create form fit at ${w}px`);
    if (w === 320) await shot(page, 'watchlists-empty-320');
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, 'watchlists-empty');

  // Create with the pickers: a company (search) and a country; no ids typed.
  await page.fill('#wl-name', 'Example Robotics deployments');
  await page.fill('#wl-q', 'example');
  await page.waitForSelector('#wl-results .wl-add');
  await page.locator('#wl-results .wl-add', { hasText: 'Example Robotics' }).first().click();
  await page.selectOption('#wl-type', 'country');
  await page.waitForSelector('#wl-results .wl-add[data-v="Japan"]');
  await page.click('#wl-results .wl-add[data-v="Japan"]');
  check((await page.locator('#wl-chosen li').count()) === 2, 'two choices added from the pickers');
  await page.selectOption('#wl-type', 'country');
  await page.fill('#wl-q', 'zzzz');
  await page.waitForFunction(() => /No deployment country matches/.test(document.getElementById('wl-results').textContent));
  check(true, 'a search without results says so');
  await page.locator('#wl-chosen .wl-rm').nth(1).click();
  check((await page.locator('#wl-chosen li').count()) === 1, 'a choice can be removed before saving');
  await page.click('#wl-form button[type="submit"]');
  await page.waitForFunction(() => /^#watchlists\/wl_/.test(location.hash));
  await idle(page);
  await page.waitForTimeout(250);
  const listId = (await page.evaluate(() => location.hash)).split('/')[1];
  check((await page.evaluate(() => document.activeElement?.id)) === 'db-title', 'after creating, focus moves to the list title');
  const created = await panelText(page);
  check(/No matching published changes since your last review/.test(created), 'new list: the "new" view is honestly empty (published history is not new)');
  check(!TECH.test(visible(created)), 'no internal ids or tokens in visible text (summary)');
  await page.click('[data-view="history"]');
  await idle(page);
  await page.waitForTimeout(250);
  const hist = await panelText(page);
  check((await page.locator('.wl-item').count()) === 5 && /Matched because: Company: Example Robotics/.test(hist) && /Part of the reviewed case history/.test(hist), 'history: every matching update with its reason and dates');
  check((await page.locator('.wl-item a[href^="https://news.example.com/"]').count()) >= 5, 'history: each update links its sources');
  check((await page.locator('#wl-review').count()) === 0, 'history offers no review button');
  for (const w of [320, 390]) {
    await page.setViewportSize({ width: w, height: 844 });
    await page.waitForTimeout(150);
    check(await overflow(page) <= 1, `list detail fits at ${w}px`);
    await shot(page, `watchlists-history-${w}`);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, 'watchlists-history');

  // Agent access: off by default, granted in the app.
  await go(page, '#keys');
  await page.fill('#key-label', 'wl-check-agent');
  await page.click('#key-form button[type="submit"]');
  await page.waitForSelector('code.key');
  const key = (await page.textContent('code.key')).trim();
  const sel = page.locator('.wl-grant select').first();
  check((await sel.inputValue()) === 'none', 'a new key has no watchlist access by default');
  check((await call('GET', '/v1/watchlists', key)).status === 403, 'an ungranted key is refused');
  let agent = await mcp(key);
  check(!(await agent.listTools()).tools.some((t) => t.name.includes('watchlist')), 'an ungranted key sees no watchlist tools in MCP');
  await agent.close();
  await sel.selectOption('write');
  await page.waitForFunction(() => /read and change your watchlists/.test(document.getElementById('status').textContent));
  await page.reload();
  await idle(page);
  check((await page.locator('.wl-grant select').first().inputValue()) === 'write', 'the grant is shown after a reload');
  await shot(page, 'watchlists-agent-access');

  // MCP reads the web list and edits it.
  agent = await mcp(key);
  const lists = parse(await agent.callTool({ name: 'list_watchlists', arguments: {} }));
  check(lists.watchlists.length === 1 && lists.watchlists[0].id === listId && lists.watchlists[0].name === 'Example Robotics deployments', 'MCP reads the list created in the web');
  const viaMcp = parse(await agent.callTool({ name: 'get_watchlist_changes', arguments: { watchlist_id: listId, view: 'history', limit: 50 } }));
  check(viaMcp.items.length === 5, 'MCP history matches the web history');
  const caseTarget = parse(await agent.callTool({ name: 'find_watch_targets', arguments: { type: 'deployment', query: 'alpha' } })).targets[0];
  const edited = parse(await agent.callTool({ name: 'update_watchlist', arguments: { watchlist_id: listId, name: 'Alpha case and Example Robotics', match: 'any', criteria: [{ type: 'company', value: companyId }, { type: 'deployment', value: caseTarget.id }], revision: 1 } }));
  check(edited.watchlist.revision === 2, 'the agent edits the list (criteria and name)');
  await agent.close();

  // New publications after the list's baseline.
  await publish([4, 5]);
  await go(page, `#watchlists/${listId}`);
  await page.reload();
  await idle(page);
  await page.waitForTimeout(300);
  check((await page.textContent('#db-title')).trim() === 'Alpha case and Example Robotics', 'web reload shows the agent edit');
  await page.click('[data-view="since_review"]');
  await idle(page);
  await page.waitForTimeout(250);
  check((await page.locator('.wl-item').count()) === 2 && (await page.locator('.wl-item .wl-flag.new').count()) === 2, 'new publications appear as new');
  const newText = await panelText(page);
  check(/Published on Why Humanoid\?/.test(newText) && /Source dates/.test(newText), 'new items show product and source dates separately');
  check(!TECH.test(visible(newText)), 'no internal ids or tokens in visible text (new items)');
  await shot(page, 'watchlists-new');
  await page.click('#wl-review');
  await page.waitForFunction(() => /Marked as reviewed/.test(document.getElementById('status').textContent));
  await idle(page);
  await page.waitForTimeout(250);
  check(/No matching published changes since your last review/.test(await panelText(page)), 'after review the new view is empty');
  const row = await ctx.db.prepare('SELECT reviewed_by FROM watchlists WHERE id = ?').bind(listId).first();
  check(row.reviewed_by === 'Web app', 'the review is recorded as made in the web app');
  await publish([4, 5, 6]);
  agent = await mcp(key);
  const after = parse(await agent.callTool({ name: 'get_watchlist_changes', arguments: { watchlist_id: listId } }));
  check(after.items.length === 1 && after.items[0].event_id === 'du_a00000000006', 'a later publication stays new for the agent');
  await agent.close();

  // Read-only and revoked grants.
  await go(page, '#keys');
  await page.locator('.wl-grant select').first().selectOption('read');
  await page.waitForFunction(() => /can now read your watchlists/.test(document.getElementById('status').textContent));
  agent = await mcp(key);
  const names = (await agent.listTools()).tools.map((t) => t.name);
  check(names.includes('get_watchlist_changes') && !names.includes('update_watchlist') && !names.includes('delete_watchlist'), 'a read grant exposes read tools only');
  await agent.close();
  const denied = await call('PATCH', `/v1/watchlists/${listId}`, key, { name: 'x' });
  check(denied.status === 403 && (await denied.json()).error === 'watchlist_write_not_granted', 'a read grant cannot edit');
  await page.locator('.wl-grant select').first().selectOption('none');
  await page.waitForFunction(() => /Watchlist access removed/.test(document.getElementById('status').textContent));
  check((await call('GET', `/v1/watchlists/${listId}`, key)).status === 403, 'removing the grant applies to the next call');

  // Error state.
  failNext.add('/v1/watchlists');
  await go(page, '#watchlists');
  check((await page.locator('#db-panel [role="alert"]').count()) === 1 && /not available right now/.test(await panelText(page)), 'a server failure shows a clear error');
  await go(page, '#keys');
  await go(page, '#watchlists');
  check((await page.locator('.wl-lists li').count()) === 1, 'the list is back after the failure');

  // Delete with confirmation, from the keyboard.
  await go(page, `#watchlists/${listId}`);
  await page.click('#wl-del');
  check((await page.evaluate(() => document.activeElement?.dataset.d)) === 'yes', 'the delete confirmation takes focus');
  await page.click('#wl-del-box [data-d="no"]');
  check((await page.evaluate(() => document.activeElement?.id)) === 'wl-del', 'cancelling returns focus to Delete');
  await page.click('#wl-del');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.hash === '#watchlists');
  await idle(page);
  await page.waitForTimeout(250);
  check(/You have no watchlists yet/.test(await panelText(page)), 'after deleting, the empty state is back');
  check(!(await ctx.db.prepare('SELECT id FROM watchlists WHERE id = ?').bind(listId).first()), 'the list is gone from the database');
  await page.context().close();

  // A public-scope account (no subscription) never receives a paid value.
  const free = await signedIn('free-watcher@example.com', { width: 390, height: 844 });
  await go(free, '#watchlists');
  await free.fill('#wl-name', 'Public view');
  await free.waitForSelector('#wl-results .wl-add');
  await free.locator('#wl-results .wl-add', { hasText: 'Example Robotics' }).first().click();
  await free.click('#wl-form button[type="submit"]');
  await free.waitForFunction(() => /^#watchlists\/wl_/.test(location.hash));
  await idle(free);
  await free.click('[data-view="history"]');
  await idle(free);
  await free.waitForTimeout(250);
  const html = await free.content();
  check(!html.includes(MARK) && /come with the Deployments data subscription/.test(await panelText(free)), 'public scope: no paid value reaches the browser, and the page says what the subscription adds');
  check(await overflow(free) <= 1, 'public history fits at 390px');
  // Benchmark evidence rendering (Codex 7491697977): a synthetic sealed milestone with a source-reported percentage, a
  // documented full-success count and a partial-progress score. The values keep their unit and measure kind.
  {
    const { EVENTS_PATH } = await import('../server/src/benchmarks/public.js');
    const file = JSON.parse(readFileSync(`${root}data/benchmarks/evidence-events.json`, 'utf8'));
    const obs = (id, metric, kind, value, unit, n) => ({ result_id: id, protocol_id: 'bp-six-easy-tasks', configuration_id: null, measure_kind: kind, fp: null, model: 'Synthetic model', model_configuration: null, track: 'Synthetic task', task_scope: 'synthetic-task', metric, value, unit, n_evals: n, direction: 'higher', comparability_group: 'synthetic-group', result_date: null, date_meaning: null, source_url: 'https://example.com/synthetic-source', source_locator: 'Synthetic table' });
    const o = [obs('res-synthetic-rate', 'Success', 'success_rate', 65, '%', 900), obs('res-synthetic-count', 'Full successes', 'full_success', 0, 'episodes', 6), obs('res-synthetic-progress', 'Mean progress', 'progress', 21.71, '%', 25)];
    o.forEach((x, i) => { x.fp = `${'abcdef0123456789'.slice(i, i + 4)}${'0'.repeat(12)}`; file.state.results[x.result_id] = x.fp; });
    const milestone = { event_id: 'be_00000000000000aa', benchmark_id: 'bm-six-easy-tasks', origin: 'product_update', change_class: 'coverage_expansion', batch: { id: 'synthetic-render', detected_at: new Date(ctx.now() * 1000).toISOString(), atlas_exported_at: null }, first_published_at: null, receipt: null, changes: [{ kind: 'observation_added', ids: o.map((x) => x.result_id) }], observations: o, measured_changes: [], protocol_ids: ['bp-six-easy-tasks'], configuration_ids: [], task_keys: ['bm-six-easy-tasks|synthetic-task'], source_publication_dates: [], summary: 'Observations added: 3.' };
    file.milestones.push(milestone);
    publicFiles.set(EVENTS_PATH, JSON.stringify(file));
    const made = await free.evaluate(async () => (await fetch('/v1/watchlists', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Synthetic benchmark', criteria: [{ type: 'benchmark', value: 'bm-six-easy-tasks' }] }) })).json());
    const benchId = made.watchlist?.id;
    check(Boolean(benchId), 'a benchmark list is created');
    ctx.setNow(ctx.now() + 60);
    milestone.first_published_at = new Date(ctx.now() * 1000).toISOString();
    milestone.receipt = { pages_run: '1234567890', commit: 'b'.repeat(40), kind: 'github_pages_publication' };
    publicFiles.set(EVENTS_PATH, JSON.stringify(file));
    ctx.setNow(ctx.now() + 60);
    await go(free, `#watchlists/${benchId}`);
    await free.waitForTimeout(300);
    await free.locator('#db-panel details summary', { hasText: 'Observations' }).first().click();
    check(await free.locator('#db-panel details[open] li', { hasText: '65%' }).first().isVisible(), 'the observations are visible when opened');
    const t = (await panelText(free)).replace(/\s+/g, ' ');
    check(/Success: 65% \(n = 900\)/.test(t), 'a source-reported percentage stays a percentage with its n apart');
    check(!/65 of 900/.test(t), 'a rate is never turned into a completion count');
    check(/Full successes: 0 of 6 episodes/.test(t), 'a documented full-success count reads "0 of 6 episodes"');
    check(/Mean progress: 21\.71% \(n = 25; progress score, partial credit; not completion\)/.test(t), 'a progress score says it is partial credit, not completion');
    check(await overflow(free) <= 1, 'the benchmark item fits at 390px');
    await shot(free, 'watchlists-benchmark-values-390');
    await free.evaluate(async (id) => { await fetch(`/v1/watchlists/${id}`, { method: 'DELETE' }); }, benchId);
    publicFiles.delete(EVENTS_PATH);
  }
  const freeId = (await free.evaluate(() => location.hash)).split('/')[1];
  await free.click('#wl-del');
  await free.click('#wl-del-box [data-d="yes"]');
  await free.waitForFunction(() => location.hash === '#watchlists');
  check(!(await ctx.db.prepare('SELECT id FROM watchlists WHERE id = ?').bind(freeId).first()), 'the public-scope test list is cleaned up');
  await free.context().close();
} finally {
  await browser.close();
  server.close();
}
check(errors.length === 0, `no script errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
const failed = results.filter(([ok]) => !ok);
console.log(`Watchlists browser check: ${results.length - failed.length}/${results.length} passed.`);
process.exit(failed.length ? 1 : 0);
