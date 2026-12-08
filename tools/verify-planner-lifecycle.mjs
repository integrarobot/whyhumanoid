// Real-browser check of the Planner lifecycle-cost editor (WH-AGENTIC3-20261208) against a local server: the real app
// (server/public), the real API (server/src/app.js) on Node's SQLite and fictional data only. Nothing leaves this machine.
//   node tools/verify-planner-lifecycle.mjs [--shots <dir>]
// Checks (API -> web -> API, MCP and export):
// - A scenario created through the API with every supported lifecycle field (sources, dates, bases, attempt sources,
//   support references) keeps them all when only its title is edited in the browser; the analysis is unchanged.
// - Target identifiers are shown as human labels; support components are offered only in the scenario the breakdown
//   belongs to; a stored reference that is no longer offered stays visible and is never dropped silently.
// - Intentional clears (a date, a source) and a removed line are saved as such; everything else is kept.
// - The values survive a reload; MCP get_deployment_plan and the case export carry the same lifecycle data.
// - No horizontal overflow at 320, 390 and 1440 px; no script errors.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const { setup, sendWebhook, subscriptionEvent, T0 } = await import('../server/test/helpers.js');
const { ownerWithCase } = await import('../server/test/planner-fixtures.js');
const { BREAKDOWN, scenarioFile } = await import('../server/test/pd3-fixtures.js');
const serverRequire = createRequire(new URL('../server/package.json', import.meta.url));
const { Client } = serverRequire('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = serverRequire('@modelcontextprotocol/sdk/client/streamableHttp.js');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });

const ctx = await setup();
let browserApp;
const server = createServer(async (req, res) => {
  const url = new URL(req.url, base);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (url.pathname.startsWith('/v1/')) {
    const r = await browserApp(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }));
    res.writeHead(r.status, { ...Object.fromEntries([...r.headers].filter(([k]) => k !== 'set-cookie')), ...(r.headers.getSetCookie().length ? { 'set-cookie': r.headers.getSetCookie() } : {}) });
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!['index.html', 'premium.js'].includes(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': file.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' });
  res.end(readFileSync(`${root}server/public/${file}`));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://localhost:${server.address().port}`;
const { createApp } = await import('../server/src/app.js');
browserApp = createApp({ db: ctx.db, config: { ...ctx.config, premiumUrl: `${base}/`, appUrl: `${base}/`, allowedOrigins: [base] }, gateway: ctx.gateway, mailer: ctx.mailer, clock: () => ctx.now(), log: { error() {} }, fetchPublic: async () => new Response('not found', { status: 404 }) });

const EMAIL = 'lifecycle-browser@example.com';
const sub = await ownerWithCase(ctx, EMAIL);
await sendWebhook(ctx, subscriptionEvent({ accountId: sub.accountId, periodEnd: T0 + 86400 * 30 }));
const apiCase = async () => (await ctx.call('GET', `/v1/planner/cases/${sub.caseId}`, { token: sub.session })).json();
const call = async (method, path, body) => {
  const cur = await apiCase();
  const r = await ctx.call(method, `/v1/planner/cases/${sub.caseId}${path}`, { token: sub.session, body: { revision: cur.case.revision, ...body } });
  return { status: r.status, body: await r.json() };
};

// A fictional two-scenario file: the support breakdown belongs to scenario 0 and is applied there.
const file = scenarioFile();
file.scenarios[0].purchase.setup.value = 20000;
file.scenarios[0].operation.other.value = 4000;
file.scenarios.push({ ...structuredClone(file.scenarios[0]), label: 'Runtime-heavy cell (fictional)' });
file.scenarios[0].label = 'Development-heavy cell (fictional)';
const LIFECYCLE = { scenarios: [
  {
    scenario_index: 0,
    preparation: [
      { id: 'eng', label: 'Initial engineering', kind: 'engineering', amount: 20000, basis: 'quoted', source: 'Fictional quote Q-17', date: '2026-11-03', maps_to: 'purchase.setup' },
      { id: 'cal', label: 'Calibration and demonstrations', kind: 'calibration', amount: 5000, basis: 'user_assumption', source: 'Fictional estimate', date: '2026-11-04', maps_to: 'not_in_scenario', same_as_intervention_component: 'inst' },
    ],
    adaptation: [{ id: 'chg', label: 'Changeover', kind: 'changeover', events_per_year: 4, amount_per_event: 1000, hours_per_event: 6, basis: 'user_assumption', source: 'Fictional plan', date: '2026-11-05', maps_to: 'operation.other' }],
    execution: {
      model_charge_per_attempt: 0.002, charge_basis: 'quoted', charge_source: 'Fictional model price list', charge_maps_to: 'operation.software',
      attempts_per_year: { value: 120000, basis: 'user_assumption', source: 'Fictional demand plan' },
      attempts_per_accepted: { value: 1.2, basis: 'measured', source: 'Fictional pilot log' },
      cycle_seconds_per_attempt: 30, assistance_refs: ['int'],
    },
  },
  { scenario_index: 1, declared_none: ['adaptation'], preparation: [{ id: 'p2', label: 'Setup', kind: 'engineering', amount: 1000, basis: 'quoted', source: 'Fictional quote Q-18', maps_to: 'not_in_scenario' }], adaptation: [], execution: { model_charge_per_attempt: 0.01, charge_maps_to: 'not_in_scenario', charge_source: 'Fictional runtime price', attempts_per_year: { value: 120000, basis: 'user_assumption', source: 'Fictional demand plan' } } },
] };
const created = await call('POST', '/items', { kind: 'scenario', status: 'draft', data: { title: 'Lifecycle scenario (fictional)', task_ref: sub.tasks[0].id, economics: file, intervention: { scenario_index: 0, breakdown: BREAKDOWN() }, lifecycle: LIFECYCLE } });
assert.equal(created.status, 201, JSON.stringify(created.body));
const scenario = created.body.item;
const stored0 = scenario.data.lifecycle;
const analysis0 = scenario.lifecycle_analysis;

const results = [];
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };
const errors = [];
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {});
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
const settle = () => page.waitForFunction(() => !document.getElementById('db-panel').hasAttribute('aria-busy')).then(() => page.waitForTimeout(250));
const go = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await settle(); };
const until = async (fn) => { for (let i = 0; i < 40; i += 1) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };
const item = async () => (await apiCase()).items.find((i) => i.id === scenario.id);
const open = async () => { await go(`#planner/${sub.caseId}/options`); await page.click(`[data-edit="${scenario.id}"]`); await page.waitForSelector('dialog.pl-dlg[open] [data-lifecycle]'); };
const close = async () => { await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog.pl-dlg[open]')); };
const dlg = 'dialog.pl-dlg[open]';

try {
  const ml = await browserApp(new Request(`${base}/v1/auth/magic-link`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ email: EMAIL }) }));
  assert.ok(ml.status < 300);
  const token = /#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
  await page.goto(`${base}/#login=${token}`);
  await page.click('#confirm-login-btn');
  await page.waitForFunction(() => document.getElementById('who') && !document.getElementById('who').hidden);

  // 1. Unrelated edit: only the title changes; every supported lifecycle field is kept.
  await open();
  await page.fill(`${dlg} [name="title"]`, 'Lifecycle scenario renamed (fictional)');
  const renamed = await until(async () => { const x = await item(); return x.data.title.includes('renamed') && x; });
  check(!!renamed, 'title edit saved through the browser');
  check(JSON.stringify(renamed?.data.lifecycle) === JSON.stringify(stored0), 'title edit keeps every lifecycle field: sources, dates, bases, attempt sources, references');
  check(JSON.stringify(renamed?.lifecycle_analysis) === JSON.stringify(analysis0), 'title edit leaves the lifecycle analysis unchanged');

  // 2. Labels and scenario-scoped references.
  const options = await page.locator(`${dlg} [data-lc-index="0"] [data-l="maps_to"] option`).allTextContents();
  check(options.includes('Purchase: integration, setup and commissioning') && !options.some((o) => /^(purchase|operation|raas)\./.test(o)), 'targets are shown as human labels');
  const xOptions = await page.locator(`${dlg} [data-lc-index="0"] [data-x="charge_maps_to"] option`).allTextContents();
  check(xOptions.includes('Operation: software and AI'), 'execution target labels are human');
  check(await page.locator(`${dlg} [data-lc-index="0"] [data-x-ref][value="int"]`).count() === 1, 'support components are offered in the scenario the breakdown belongs to');
  await page.locator(`${dlg} [data-lc-index="1"] summary`).click();
  check(await page.locator(`${dlg} [data-lc-index="1"] [data-x-ref]`).count() === 0 && /belongs to Development-heavy cell/.test(await page.textContent(`${dlg} [data-lc-index="1"]`)), 'support components are not offered for another scenario, with the reason');
  check(await page.inputValue(`${dlg} [data-lc-index="0"] .pl-lc-adapt [data-l="date"]`) === '2026-11-05' && await page.inputValue(`${dlg} [data-lc-index="0"] [data-x="charge_source"]`) === 'Fictional model price list' && await page.inputValue(`${dlg} [data-lc-index="0"] [data-x="apa_source"]`) === 'Fictional pilot log', 'date and source inputs show the stored values');

  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(150);
    check(await page.evaluate(() => { const d = document.querySelector('dialog.pl-dlg[open] .db-dlg-body'); return d && d.scrollWidth <= d.clientWidth + 1; }) && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `editor without horizontal overflow at ${width}px`);
    if (shots) await page.screenshot({ path: `${shots}/lifecycle-editor-${width}.png` });
  }

  // 3. Intentional clears and a removed line.
  await page.fill(`${dlg} [data-lc-index="0"] .pl-lc-adapt [data-l="date"]`, '');
  await page.fill(`${dlg} [data-lc-index="0"] [data-x="charge_source"]`, '');
  await page.locator(`${dlg} [data-lc-index="0"] .pl-lc-prep`).nth(1).locator('[data-rows-del]').click();
  const cleared = await until(async () => { const x = await item(); const e = x.data.lifecycle.scenarios[0]; return e.adaptation[0].date === undefined && e.execution.charge_source === undefined && e.preparation.length === 1 && x; });
  check(!!cleared, 'cleared date, cleared source and removed line are saved as such');
  const e0 = cleared?.data.lifecycle.scenarios[0];
  check(e0?.adaptation[0].source === 'Fictional plan' && e0?.preparation[0].date === '2026-11-03' && e0?.execution.attempts_per_year.source === 'Fictional demand plan' && e0?.execution.attempts_per_accepted.source === 'Fictional pilot log' && JSON.stringify(cleared?.data.lifecycle.scenarios[1]) === JSON.stringify(stored0.scenarios[1]), 'everything not cleared is kept');
  await close();

  // 4. Reload, then API, MCP and export agree.
  await page.reload();
  await settle();
  await open();
  check(await page.inputValue(`${dlg} [data-lc-index="0"] [data-x="apy_source"]`) === 'Fictional demand plan' && await page.inputValue(`${dlg} [data-lc-index="0"] .pl-lc-prep [data-l="source"]`) === 'Fictional quote Q-17', 'values survive a reload');
  await close();
  const now = await item();
  const exp = await (await ctx.call('GET', `/v1/planner/cases/${sub.caseId}/export.json`, { token: sub.session })).json();
  const inExport = (exp.items ?? exp.case?.items ?? []).find((i) => i.id === scenario.id);
  check(JSON.stringify(inExport?.data?.lifecycle) === JSON.stringify(now.data.lifecycle), 'the case export carries the same lifecycle data');
  const k = await (await ctx.call('POST', '/v1/api-keys', { token: sub.session, body: { label: 'lifecycle reader' } })).json();
  const keyId = (await (await ctx.call('GET', '/v1/api-keys', { token: sub.session })).json()).keys.find((x) => x.label === 'lifecycle reader').id;
  const g = await ctx.call('POST', `/v1/planner/cases/${sub.caseId}/grants`, { token: sub.session, body: { key_id: keyId } });
  check(g.status === 201, 'read grant for an agent key');
  const client = new Client({ name: 'lifecycle-check', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('https://api.test/mcp'), { fetch: async (url, init = {}) => ctx.call(init.method ?? 'GET', new URL(url).pathname, { body: init.body, headers: { ...Object.fromEntries(new Headers(init.headers).entries()), authorization: `Bearer ${k.api_key}` } }) }));
  const viaMcp = JSON.parse((await client.callTool({ name: 'get_deployment_plan', arguments: { case_id: sub.caseId } })).content[0].text);
  const mcpItem = (viaMcp.items ?? viaMcp.case?.items ?? []).find((i) => i.id === scenario.id);
  check(JSON.stringify(mcpItem?.data?.lifecycle) === JSON.stringify(now.data.lifecycle) && JSON.stringify(mcpItem?.lifecycle_analysis) === JSON.stringify(now.lifecycle_analysis), 'MCP get_deployment_plan carries the same lifecycle data and analysis');
  await client.close();
} finally {
  await browser.close();
  server.close();
}
check(!errors.length, `no script errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
for (const [ok, label] of results) console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
const failed = results.filter(([ok]) => !ok).length;
console.log(`${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
