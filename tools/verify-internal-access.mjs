// Real-browser check of internal access in the subscriber app (3 Dec 2026), against a local server: the real app
// (server/public), the real API (server/src/app.js) on Node's SQLite and synthetic example.com accounts only. Desktop and
// mobile: the internal account screen (Full access, Internal access, no checkout, price or renewal), a co-held Stripe
// subscription described apart, the agent keys view, the account's own Planner case open, a subscriber and an ordinary
// account unchanged, no horizontal overflow and no page errors. No network, no Stripe, no real address.
//   cd server && node --no-warnings ../tools/verify-internal-access.mjs [--shots <dir>]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const { setup, sendWebhook, subscriptionEvent, signIn, T0 } = await import('../server/test/helpers.js');
const { FIXTURES, ownerWithCase } = await import('../server/test/planner-fixtures.js');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });
const snap = (page, name) => (shots ? page.screenshot({ path: `${shots}/${name}.png` }) : null);
const DAY = 86400;
const ctx = await setup({ internalAccessEmails: ['owner@example.com', 'both@example.com'] });
let browserApp;
const server = createServer(async (req, res) => {
  const url = new URL(req.url, base); const chunks = []; for await (const c of req) chunks.push(c);
  if (url.pathname.startsWith('/v1/')) {
    const r = await browserApp(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }));
    res.writeHead(r.status, { ...Object.fromEntries([...r.headers].filter(([k]) => k !== 'set-cookie')), ...(r.headers.getSetCookie().length ? { 'set-cookie': r.headers.getSetCookie() } : {}) });
    res.end(Buffer.from(await r.arrayBuffer())); return;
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
const owner = await ownerWithCase(ctx, 'owner@example.com', FIXTURES.agriculture);
const both = await signIn(ctx, 'both@example.com');
await sendWebhook(ctx, subscriptionEvent({ id: 'evt_both', accountId: both.accountId, customer: 'cus_both', subscriptionId: 'sub_both', periodEnd: T0 + 300 * DAY }));
const subr = await signIn(ctx, 'subscriber@example.com');
await sendWebhook(ctx, subscriptionEvent({ id: 'evt_sub', accountId: subr.accountId, customer: 'cus_sub', subscriptionId: 'sub_sub', periodEnd: T0 + 300 * DAY }));
const free = await ownerWithCase(ctx, 'free@example.com', FIXTURES.noRobots);
const results = []; const errors = [];
const check = (ok, label) => { results.push([ok, label]); console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`); };
const browser = await chromium.launch();
async function signedIn(email, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${email}: ${e.message}`));
  await browserApp(new Request(`${base}/v1/auth/magic-link`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ email }) }));
  const token = /#login=(\S+)/.exec(ctx.mailer.outbox.at(-1).text)[1];
  await page.goto(`${base}/#login=${token}`);
  await page.focus('#confirm-login-btn'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('who') && !document.getElementById('who').hidden);
  await page.waitForTimeout(400);
  return page;
}
const go = async (page, hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForFunction(() => !document.getElementById('db-panel').hasAttribute('aria-busy')); await page.waitForTimeout(400); };
const acc = (page) => page.evaluate(() => ({ title: document.getElementById('acc-title').textContent, text: document.getElementById('acc-text').textContent, state: document.getElementById('acc-state').textContent, checkout: !document.getElementById('checkout').hidden, overflow: document.documentElement.scrollWidth - window.innerWidth }));
for (const [label, vp] of [['desktop', { width: 1280, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
  let p = await signedIn('owner@example.com', vp);
  let a = await acc(p);
  check(a.title === 'Full access' && a.state === 'Internal access' && !a.checkout, `${label} internal: Full access, Internal access, no checkout`);
  check(!/renews|US\$|per year|cancel/i.test(a.text) && /No subscription, payment or renewal applies/.test(a.text), `${label} internal: no price or renewal text`);
  check(a.overflow <= 0, `${label} internal: no horizontal overflow`);
  await snap(p, `${label}-internal-account`);
  await go(p, '#keys');
  check(await p.locator('text=internal access').first().isVisible().catch(() => false), `${label} internal: keys view says internal access`);
  await snap(p, `${label}-internal-keys`);
  await go(p, `#planner/${owner.caseId}/plan`);
  const hdr = await p.textContent('#db-panel');
  check(/Planner open · internal access/.test(hdr) && (await p.locator("input, textarea").count()) > 0 && !(await p.locator("text=/Locked until|Unlock with/i").count()), `${label} internal: own Planner case open (internal)`);
  check((await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, `${label} internal planner: no horizontal overflow`);
  await snap(p, `${label}-internal-planner`);
  await p.context().close();
  p = await signedIn('both@example.com', vp); a = await acc(p);
  check(a.state === 'Internal access' && /separate data subscription that renews on/.test(a.text) && !/No subscription, payment/.test(a.text) && !a.checkout, `${label} internal + subscription: subscription described apart`);
  await snap(p, `${label}-internal-with-subscription`);
  await p.context().close();
  p = await signedIn('subscriber@example.com', vp); a = await acc(p);
  check(a.title === 'Full access' && /^Active until/.test(a.state) && /renews on/.test(a.text) && !/internal/i.test(a.text), `${label} subscriber unchanged`);
  await p.context().close();
  p = await signedIn('free@example.com', vp); a = await acc(p);
  check(a.title === 'No subscription yet' && a.checkout && !/internal/i.test(a.text), `${label} ordinary account restricted, checkout offered`);
  await go(p, `#planner/${free.caseId}/plan`);
  check(!/internal access/i.test(await p.textContent('#db-panel')), `${label} ordinary planner: no internal label`);
  await snap(p, `${label}-ordinary-planner`);
  await p.context().close();
}
check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close(); server.close();
console.log(`${results.filter((r) => r[0]).length}/${results.length} passed`);
process.exit(results.every((r) => r[0]) ? 0 : 1);
