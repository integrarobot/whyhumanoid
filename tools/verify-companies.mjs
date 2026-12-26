// Companies in a real browser under the published CSP: 320, 390 and 1280 px, with and without JavaScript.
// node tools/verify-companies.mjs [--base https://whyhumanoid.com] [--shots <directory>]
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const root = fileURLToPath(new URL('../', import.meta.url));
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });
let base = arg('--base'), server;
if (!base) {
  const csp = JSON.parse(readFileSync(join(root, 'ops/security/csp-policy.json'), 'utf8'));
  const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp' };
  server = createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    let path = join(root, url);
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
    if (!path.startsWith(root) || !existsSync(path)) { res.writeHead(404).end(); return; }
    const policy = url.startsWith(csp.market.company_path_prefix) ? csp.market.policy : csp.general;
    res.writeHead(200, { 'content-type': mime[extname(path)] ?? 'application/octet-stream', 'content-security-policy': policy });
    res.end(readFileSync(path));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
}
const PAGES = ['/companies/', '/companies/schaeffler/', '/companies/nabtesco/', '/companies/realsense/', '/companies/gelsight-inc/', '/companies/1x/', '/companies/pokebot/', '/companies/syntouch/', '/companies/bumerania/', '/companies/lkmtech/', '/components/', '/integrators/', '/'];
const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {});
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
try {
  for (const width of [320, 390, 1280]) for (const javaScriptEnabled of [true, false]) {
    const at = `${width}px ${javaScriptEnabled ? 'with' : 'without'} JavaScript`;
    const context = await browser.newContext({ viewport: { width, height: 900 }, javaScriptEnabled, deviceScaleFactor: shots ? 2 : 1 });
    await context.route((u) => !u.href.startsWith(base), (r) => r.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (/Content Security Policy/i.test(m.text()) && m.text().includes('inline')) errors.push(m.text()); });
    const names = () => page.locator('#co-rows tr:not([hidden]) td:first-child > a').allTextContents();
    for (const path of PAGES) {
      const res = await page.goto(base + path, { waitUntil: 'load' });
      eq(res.status(), 200, path);
      if (javaScriptEnabled) await page.evaluate(() => document.fonts.ready.then(() => true));
      if (path.startsWith('/companies/')) await page.locator('details').evaluateAll((xs) => xs.forEach((x) => { x.open = true; }));
      const actual = await page.evaluate(() => document.documentElement.scrollWidth);
      ok(actual <= width, `${path} ${at}: document is ${actual}px wide`);
      if (shots && javaScriptEnabled && path !== '/components/' && path !== '/integrators/') await page.screenshot({ path: join(shots, `${path === '/' ? 'home' : path.split('/').filter(Boolean).join('-')}-${width}.png`) });
    }
    await page.goto(`${base}/companies/`, { waitUntil: 'load' });
    const total = await page.locator('#co-rows tr').count();
    if (!javaScriptEnabled) {
      eq((await names()).length, total, `${at}: every company is listed`);
      ok(!(await page.locator('#co-filter').isVisible()), `${at}: no filter that cannot work`);
      await context.close();
      continue;
    }
    const role = (label) => page.locator('#co-filter').getByLabel(label, { exact: true });
    const search = page.locator('#co-filter input[name=q]');
    eq((await names()).length, 60);
    await page.locator('#co-more').click();
    eq((await names()).length, 120, 'Show more adds a page');
    await role('Component maker').check();
    const only = async (q, expected) => { await search.fill(q); eq(await names(), expected, `${q} ${at}`); };
    await only('CMP-VIS-001', ['RealSense']);
    await only('CMP-TAC-003', []);
    ok(await page.locator('#co-empty').isVisible());
    await only('CMP-TAC-001', ['GelSight Inc.']);
    await search.fill('CMP-ENC-003');
    const fagor = await names();
    eq(fagor.length, 1); ok(/^Fagor/.test(fagor[0]));
    if (shots) await page.locator('#co-filter').scrollIntoViewIfNeeded().then(() => page.screenshot({ path: join(shots, `filter-code-${width}.png`) }));
    await search.fill('');
    await role('Integrator').check();
    ok((await names()).some((n) => /^Schaeffler/.test(n)), 'roles combine');
    ok(page.url().includes('role=component_maker,integrator'));
    await page.reload({ waitUntil: 'load' });
    ok((await role('Integrator').isChecked()) && (await role('Component maker').isChecked()), 'the address restores the filters');
    await page.locator('#co-filter button[type=reset]').click();
    await page.waitForFunction(() => !location.search && document.querySelectorAll('#co-rows tr:not([hidden])').length === 60);
    await search.fill('CMP-VIS-001');
    eq(await names(), ['Intel', 'RealSense'], 'the general search keeps the designer');
    await page.goto(`${base}/companies/?role=component_maker&family=class:reducer&country=Japan`, { waitUntil: 'load' });
    ok((await names()).some((n) => /^Nabtesco/.test(n)), 'family and country combine');
    await page.goto(`${base}/companies/?role=integrator&scope=unconfirmed`, { waitUntil: 'load' });
    eq(await names(), ['Amerevo', 'Bumerania', 'RH Bots'], 'integrators of unconfirmed humanoid scope');
    await page.locator('#co-filter select[name=scope]').selectOption('');
    ok((await names()).includes('Bumerania') && !page.url().includes('scope='), 'every integrator without a scope');
    if (shots) await page.screenshot({ path: join(shots, `integrators-${width}.png`) });
    await search.focus();
    await page.keyboard.press('Tab');
    ok(await role('Robot maker').evaluate((x) => x === document.activeElement), 'keyboard order');
    await page.keyboard.press('Space');
    ok(await role('Robot maker').isChecked());
    for (const [from, to] of [['/', '/companies/'], ['/components/', '/companies/?role=component_maker'], ['/integrators/', '/companies/?role=integrator']]) {
      await page.goto(base + from, { waitUntil: 'load' });
      await page.locator(`a[href="${to}"]`).first().click();
      await page.waitForURL(base + to);
      ok(await page.locator('#co-filter').isVisible(), `${from} leads to Companies`);
    }
    eq(errors, [], at);
    await context.close();
  }
  console.log(`Companies: ${checks} browser checks passed at 320, 390 and 1280 px, with and without JavaScript.`);
} finally {
  await browser.close();
  server?.close();
}
