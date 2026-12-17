// RoboBuilder: actual entry routes, source observation links and mobile/no-JS readability.
// node tools/verify-robobuilder.mjs [--base https://whyhumanoid.com] [--shots <directory>]
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const arg = (n) => process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null;
const root = fileURLToPath(new URL('../', import.meta.url));
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });
let base = arg('--base'), server;
if (!base) {
  const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
  server = createServer((req, res) => {
    let path = join(root, decodeURIComponent(new URL(req.url, 'http://local').pathname));
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
    if (!existsSync(path)) { res.writeHead(404).end(); return; }
    res.setHeader('content-type', mime[extname(path)] ?? 'application/octet-stream');
    res.end(readFileSync(path));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
}
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}) });
const checks = [];
try {
  for (const width of [320, 390, 768, 1440]) for (const javaScriptEnabled of [false, true]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, javaScriptEnabled });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const response = await page.goto(`${base}/benchmarks/robobuilder/`, { waitUntil: 'load' });
    assert.equal(response.status(), 200);
    assert.equal(await page.locator('h1').count(), 1);
    assert.match(await page.locator('#paired-example').innerText(), /same.*design|Same design/i);
    assert.match(await page.locator('#paired-data').innerText(), /417 physical-try rows/);
    assert.match(await page.locator('#paired-data').innerText(), /416 videos/);
    assert.deepEqual(await page.locator('#evidence-stages a[data-res]').allTextContents(), ['0', '18', '5']);
    const overflow = await page.evaluate(() => ({ width: innerWidth, actual: document.documentElement.scrollWidth, elements: [...document.querySelectorAll('main *')].filter((x) => x.getBoundingClientRect().right > innerWidth + 1).slice(0, 12).map((x) => ({ tag: x.tagName, cls: x.className, text: x.textContent.slice(0, 90), right: x.getBoundingClientRect().right })) }));
    assert.ok(overflow.actual <= width, `${width}px document overflow ${JSON.stringify(overflow)}`);
    assert.ok(await page.locator('#evidence-stages .bp-card').evaluateAll((xs) => xs.every((x) => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })), 'every stage fits the viewport');
    assert.deepEqual(errors, [], 'profile has no script errors');
    if (shots && javaScriptEnabled && [390, 1440].includes(width)) {
      await page.screenshot({ path: `${shots}/robobuilder-${width}.png` });
      await page.locator('#evidence-stages').screenshot({ path: `${shots}/physical-stages-${width}.png` });
    }
    await page.locator('#evidence-stages a[data-res]').first().click();
    await page.waitForLoadState('load');
    assert.match(page.url(), /\/benchmarks\/results\/robobuilder\/#res-robobuilder-v1-initial-real-crossings$/);
    assert.equal(await page.locator('tr:target').getAttribute('id'), 'res-robobuilder-v1-initial-real-crossings');
    for (const from of ['/benchmarks/', '/datasets/#ds-robobuilder', '/simulators/#physical-calibration']) {
      await page.goto(base + from, { waitUntil: 'domcontentloaded' });
      // Data passports may be inside native disclosure widgets. Open the containing disclosure, preserving filters.
      // On Simulators the calibration section is the entry under test; the same link also appears in the hidden no-script chooser list.
      const scope = from.endsWith('#physical-calibration') ? '#physical-calibration ' : '';
      const link = page.locator(`${scope}a[href="/benchmarks/robobuilder/"]`).first();
      await link.evaluate((a) => { for (let p = a.parentElement; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true; });
      await link.click();
      await page.waitForURL('**/benchmarks/robobuilder/');
      assert.match(await page.locator('h1').innerText(), /RoboBuilder/);
    }
    await page.locator('a[href="/datasets/#ds-robobuilder"]').click();
    await page.waitForURL('**/datasets/#ds-robobuilder');
    assert.ok(await page.locator('#ds-robobuilder').count(), 'dataset target exists');
    checks.push({ width, javaScriptEnabled, profile: true, observationLink: true, entryRoutes: 3, pairedDatasetLink: true });
    await context.close();
  }
  console.log(JSON.stringify({ base, checks }, null, 2));
} finally {
  await browser.close();
  if (server) await new Promise((r) => server.close(r));
}
