// Public browser journeys only. No sign-in email, checkout, model or business write.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicMatrix } from '../server/src/access/matrix.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const arg = (key, fallback) => { const i = process.argv.indexOf(key); return i < 0 ? fallback : process.argv[i + 1]; };
const out = arg('--out', '/tmp/whyhumanoid-service-entrances'); mkdirSync(out, { recursive: true });
let server, base = arg('--base', null); const writes = [], errors = [], checks = [];
if (!base) {
  server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (!['GET', 'HEAD'].includes(req.method)) { writes.push(req.method + ' ' + url.pathname); res.writeHead(405); res.end(); return; }
    if (url.pathname.startsWith('/v1/')) {
      res.writeHead(url.pathname === '/v1/access' ? 200 : 401, { 'content-type': 'application/json' });
      res.end(JSON.stringify(url.pathname === '/v1/access' ? publicMatrix() : { error: 'sign_in_required' })); return;
    }
    const file = resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
    if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
    const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.pdf': 'application/pdf', '.woff2': 'font/woff2' };
    res.writeHead(200, { 'content-type': mime[extname(file)] ?? 'application/octet-stream' }); res.end(readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`;
}
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {});
const page = await browser.newPage(); page.on('pageerror', e => errors.push(e.message));
await page.route('https://static.cloudflareinsights.com/**', r => r.abort());
await page.route('**/v1/**', r => { if (!['GET','HEAD'].includes(r.request().method())) { writes.push(r.request().method()+' '+new URL(r.request().url()).pathname); return r.abort(); } return r.continue(); });
const check = (v, label) => { assert.ok(v, label); checks.push(label); };
try {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/planner/', '/reports/', '/research/', '/deployment-planner/', '/app/']) {
      const response = await page.goto(base + path, { waitUntil: 'domcontentloaded' }); assert.equal(response.status(), 200);
      await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(100);
      check(await page.locator('header .service-nav').isVisible(), `${width} ${path}: services remain visible`);
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) {
        console.log(JSON.stringify({ width, path, overflow: await page.evaluate(() => [...document.querySelectorAll('body *')].map(e => ({ tag: e.tagName, cls: e.className, left: e.getBoundingClientRect().left, right: e.getBoundingClientRect().right })).filter(e => e.left < -1 || e.right > innerWidth + 1).slice(0, 15)) }));
        await page.screenshot({path:join(out,'overflow.png'),fullPage:true});
      }
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width} ${path}: no horizontal overflow`);
      const positions = await page.locator('header .brand-services').evaluate(el => ({ brand: el.querySelector('.brand').getBoundingClientRect().bottom, services: el.querySelector('.service-nav').getBoundingClientRect().top }));
      check(positions.services >= positions.brand - 1, `${width} ${path}: services below the brand`);
      const button = page.locator('#cat-toggle');
      if (await button.isVisible()) {
        await button.click(); check(await page.locator('#cat-menu').isVisible(), `${width} ${path}: catalogue menu opens`);
        check(await page.locator('header .service-nav').isVisible(), `${width} ${path}: services stay visible with catalogue open`);
        await page.keyboard.press('Escape'); check(await button.getAttribute('aria-expanded') === 'false', `${width} ${path}: Escape closes catalogue`);
      }
      if ([390, 1440].includes(width) && ['/planner/', '/reports/'].includes(path)) await page.screenshot({ path: join(out, `${path.slice(1, -1)}-${width}.png`), fullPage: true });
    }
  }
  await page.goto(base + '/planner/');
  await page.getByRole('link', { name: 'Open your Planner', exact: true }).first().click();
  check(page.url().endsWith('/app/#planner'), 'Planner enters the existing private workspace');
  await page.goto(base + '/reports/');
  await page.getByRole('link', { name: 'Open your reports', exact: true }).first().click();
  check(page.url().endsWith('/app/#reports'), 'Reports enters the existing report account');
  await page.goto(base + '/reports/#theme-market'); await page.waitForURL('**/research/#theme-market');
  check(true, 'Existing research-index anchors retain their destination');
  await page.goto(base + '/reports/?f=ms-china-ambiguous'); await page.waitForURL('**/research/?f=ms-china-ambiguous');
  check(true, 'Existing shared finding URLs retain their Research destination');
  await page.goto(base + '/reports/#process'); check(page.url().endsWith('/reports/#process'), 'New report-service anchors stay on the service page');
  check(writes.length === 0, 'Browsing and entry links make no business writes');
  check(errors.length === 0, 'No browser script errors');
  writeFileSync(join(out, 'result.json'), JSON.stringify({ success: true, base, checks, errors, writes }, null, 2));
  console.log(JSON.stringify({ success: true, checks: checks.length, out }));
} finally { await browser.close(); if (server) await new Promise(r => server.close(r)); }
