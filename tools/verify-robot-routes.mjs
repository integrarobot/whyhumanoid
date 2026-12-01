// Real-browser check of the Maker and providers section on humanoid robot pages (1 Dec 2026), locally or in production.
//   node tools/verify-robot-routes.mjs                        serves this checkout on 127.0.0.1
//   node tools/verify-robot-routes.mjs --base https://whyhumanoid.com [--shots <dir>]
// Representative pages at 320, 390, 768 and 1440 px: providers that name the model and a collapsed maker-scope list
// (Unitree H1), a maker's own listing (Digit 5), a single exact provider (Pudu D7), no provider (NEO), an insecure
// website (Vanar) and no website (MindOn). No page overflow, the section after Market, https external links, internal
// links that load. Keyboard: the maker-scope list opens and closes. Without JavaScript the section reads in full.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const root = fileURLToPath(new URL('../', import.meta.url));
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });
let base = arg('--base');
let server = null;
if (!base) {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp' };
  server = createServer((req, res) => {
    let p = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
    if (!existsSync(p)) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' });
    res.end(readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
}
base = base.replace(/\/$/, '');
const results = [];
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };
const browser = await chromium.launch(server || !process.env.HTTPS_PROXY ? {} : { proxy: { server: process.env.HTTPS_PROXY } });
const pages = JSON.parse(readFileSync(join(root, 'data/pages.json'), 'utf8')).robots;
const PAGES = [['h1', 93], ['digit5', 6], ['d7', 68], ['neo', 1], ['vanar', 95], ['mindon', 56]].map(([n, id]) => [n, pages[String(id)]]);

for (const width of [320, 390, 768, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  for (const [name, path] of PAGES) {
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const res = await p.goto(base + path, { waitUntil: 'load' });
    check(res.status() === 200, `${width} ${path}: 200`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `${width} ${path}: no horizontal overflow (${over}px)`);
    check(errors.length === 0, `${width} ${path}: no JavaScript errors ${errors.join('; ')}`);
    check(await p.evaluate(() => { const s = document.getElementById('routes'); const h = [...document.querySelectorAll('section h2')].find((x) => x.textContent === 'Market'); return Boolean(s && h && h.parentElement.nextElementSibling === s); }), `${width} ${path}: section follows Market`);
    const hrefs = await p.locator('#routes a[href]').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
    check(hrefs.every((h) => h.startsWith('/') || h.startsWith('https://')), `${width} ${path}: links are internal or https`);
    if (name === 'h1') {
      check(await p.locator('#routes .rt-prov > ul .rt-provider').count() >= 5, `${width} H1: providers that name H1 listed`);
      check(await p.locator('#routes details.rt-group:not([open])').count() === 1, `${width} H1: maker-scope list collapsed`);
    }
    if (name === 'digit5') check(/maker’s own delivery offering/.test(await p.locator('#routes').innerText()), `${width} Digit 5: maker's own listing shown with the maker`);
    if (name === 'd7') check(await p.locator('#routes .rt-provider').count() === 1, `${width} D7: one provider names the model`);
    if (name === 'neo') {
      check(/This does not mean none exist/.test(await p.locator('#routes').innerText()), `${width} NEO: explicit empty provider state`);
      check((await p.locator('a.order-btn').innerText()).startsWith('Reserve with 1X') && /not delivery or stock/.test(await p.locator('.order-note').innerText()), `${width} NEO: reservation labelled as a reservation`);
    }
    if (name === 'digit5') check((await p.locator('a.order-btn').innerText()).startsWith('Contact sales') && /In development/.test(await p.locator('.order-note').innerText()), `${width} Digit 5: sales enquiry, in development`);
    if (name === 'h1') check(await p.locator('a.order-btn').count() === 0 && /Providers of the H1 model family/.test(await p.locator('#routes').innerText()), `${width} H1: no head button; reviewed family route shown`);
    if (name === 'vanar') check(/not a secure \(https\) address/.test(await p.locator('#routes').innerText()), `${width} Vanar: insecure website not linked`);
    if (name === 'mindon') check(/No website for this maker is recorded/.test(await p.locator('#routes').innerText()), `${width} MindOn: missing website stated`);
    if (shots) await p.locator('#routes').screenshot({ path: `${shots}/${name}-${width}.png` });
    await p.close();
  }
  await ctx.close();
}

// Internal links in the section load.
{
  const p = await browser.newPage();
  await p.goto(base + PAGES[0][1], { waitUntil: 'load' });
  const internal = [...new Set(await p.locator('#routes a[href^="/"]').evaluateAll((a) => a.map((x) => x.getAttribute('href'))))];
  for (const h of internal) { const r = await p.request.get(base + h); check(r.status() === 200, `internal link ${h} loads`); }
  await p.close();
}

// Keyboard: the maker-scope list opens with Enter and closes with Space.
{
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(base + PAGES[0][1], { waitUntil: 'load' });
  const sum = p.locator('#routes details.rt-group > summary');
  await sum.focus();
  await p.keyboard.press('Enter');
  check(await p.locator('#routes details.rt-group').evaluate((d) => d.open), 'keyboard: Enter opens the maker-scope list');
  await p.keyboard.press('Space');
  check(!(await p.locator('#routes details.rt-group').evaluate((d) => d.open)), 'keyboard: Space closes it');
  await p.close();
}

// Without JavaScript the section reads in full.
{
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(base + PAGES[0][1], { waitUntil: 'load' });
  check(await p.locator('#routes .rt-provider').count() >= 10, 'no JavaScript: providers present');
  check(await p.locator('#routes .rt-maker a.rt-btn').count() >= 1, 'no JavaScript: maker website present');
  await ctx.close();
}

await browser.close();
if (server) server.close();
const failed = results.filter(([ok]) => !ok);
console.log(`${results.length - failed.length} of ${results.length} checks passed${failed.length ? '' : ' (robot routes)'}.`);
process.exit(failed.length ? 1 : 0);
