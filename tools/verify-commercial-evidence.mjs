// Real-browser check of Buyers and orders, locally or in production.
//   node tools/verify-commercial-evidence.mjs [--base https://whyhumanoid.com] [--shots <dir>]
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const root = fileURLToPath(new URL('../', import.meta.url));
const shots = arg('--shots'); if (shots) mkdirSync(shots, { recursive: true });
let base = arg('--base'), server;
if (!base) {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' };
  server = createServer((q, r) => { let p = join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html'); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' }); r.end(readFileSync(p)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`;
}
const url = `${base.replace(/\/$/, '')}/deployments/buyers/`;
const fails = []; let n = 0;
const check = (ok, label) => { n += 1; if (!ok) { fails.push(label); console.log(`FAIL ${label}`); } };
const browser = await chromium.launch();
const visible = (p, q) => p.locator(q).evaluateAll((xs) => xs.filter((x) => x.getClientRects().length).length);
try {
  for (const width of [320, 390, 768, 1440]) {
    const p = await browser.newPage({ viewport: { width, height: 900 } }); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(url); check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: no horizontal overflow`);
    await p.locator('.cx-rel details').evaluateAll((xs) => xs.forEach((x) => { x.open = true; }));
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: no overflow with evidence open`); check(!errors.length, `${width}px: no script error`);
    await p.reload(); if (shots) { await p.screenshot({ path: join(shots, `buyers-${width}.png`) }); await p.locator('#cr_fedex_dexterity').screenshot({ path: join(shots, `rel-${width}.png`) }); await p.locator('.cx-cases').scrollIntoViewIfNeeded(); await p.locator('#all-cases').evaluate((x) => x.scrollIntoView()); await p.screenshot({ path: join(shots, `cases-${width}.png`) }); }
    await p.close();
  }
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(url); const total = await visible(p, '.cx-case');
  await p.fill('[name=buyer]', 'GXO'); check(await visible(p, '.cx-rel') === 4, 'GXO has four relationships including KION');
  await p.selectOption('[name=commitment]', 'letter_of_intent'); check(await visible(p, '.cx-case') === 1 && await visible(p, '.cx-rel') === 1, 'GXO letter of intent: one case, one relationship');
  check(/buyer=GXO&commitment=letter_of_intent/.test(p.url()), 'the filters are in the address');
  await p.reload(); check(await visible(p, '.cx-case') === 1, 'the filters survive a reload');
  await p.fill('[name=buyer]', 'zzzz'); check(await p.locator('#cx-cases-empty').isVisible(), 'an empty result says so');
  await p.click('.dcf-clear'); await p.waitForTimeout(50); check(await visible(p, '.cx-case') === total && !/buyer=/.test(p.url()), 'clear restores every case');
  await p.goto(`${url}?commitment=unknown`); check(await visible(p, '.cx-case') === total, 'an unknown filter value is ignored');
  await p.goto('about:blank'); await p.goto(`${url}?buyer=Zalando#cev_gxo_agility_raas_2024`); check(await p.locator('#cev_gxo_agility_raas_2024').isVisible(), 'a direct link opens its evidence even against a filter');
  await p.goto(url); await p.focus('[name=buyer]'); await p.keyboard.press('Tab'); check(await p.evaluate(() => document.activeElement.name) === 'supplier', 'keyboard order in the form');
  await p.goto(url + '?buyer=Kroger&stage=ended&price=paid&evidence=reason#outcomes');
  check(await visible(p, '.cx-case') === 3 && await visible(p, '.cx-rel') === 1, 'closed Kroger facilities share a single relationship');
  check((await p.locator('.cx-case:visible').first().textContent()).includes('350 million'), 'termination scope is visible');
  await p.reload();
  check(await visible(p, '.cx-case') === 3, 'outcome filters survive reload');
  await p.selectOption('[name=stage]', 'planned');
  check(await visible(p, '.cx-case') === 0, 'planned facilities do not inherit termination costs');
  await p.click('.dcf-clear');
  await p.waitForFunction(n => document.querySelectorAll('.cx-case:not([hidden])').length === n, total);
  check(await visible(p, '.cx-case') === total, 'reset clears outcome filters');
  await p.goto(url + '?stage=ended#case-agility-digit-gxo-spanx');
  check(await p.locator('#case-agility-digit-gxo-spanx .cx-out').isVisible(), 'deep link reveals the original deployment');
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 900 } }); const q = await ctx.newPage(); await q.goto(url);
  check(await q.locator('.cx-case').count() === total && await q.locator('.cx-case').last().isVisible(), 'without JavaScript every case is readable'); check(!await q.locator('#cx-filters').isVisible(), 'without JavaScript the filters are not shown');
  check(await q.locator('#case-ocado-kroger-groveland .cx-out a').count() >= 2, 'sources work without JavaScript');
  await q.locator('#cr_fedex_dexterity summary').click(); check(await q.locator('#cev_fedex_extension_2026').isVisible(), 'without JavaScript the evidence opens');
} finally { await browser.close(); server?.close(); }
console.log(`${n - fails.length} of ${n} checks passed`);
if (fails.length) process.exit(1);
