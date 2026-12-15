// Palletizing flow lab in a real browser under the published Simulators CSP: the three reference scenarios, the
// controls, playback, early animation frames, reduced motion, the page without JavaScript, two widths and the entry links.
//   node tools/verify-palletizing.mjs [--base <url>] [--shots <dir>]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const root = fileURLToPath(new URL('../', import.meta.url));
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });
const ROUTE = '/simulators/labs/palletizing-flow/';
const CANONICAL = `https://whyhumanoid.com${ROUTE}`;
const BOR = '/deployments/ubtech-cruzr-s2-loxxess-bor-2026/';
let passed = 0;
const failures = [];
const check = (ok, label) => { if (ok) passed += 1; else { failures.push(label); console.log(`FAIL ${label}`); } };

let server;
let base = arg('--base')?.replace(/\/$/, '');
if (!base) {
  const policy = JSON.parse(readFileSync(join(root, 'ops/security/csp-policy.json'), 'utf8'));
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.xml': 'application/xml' };
  server = createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://local.invalid');
    let path = resolve(root, `.${decodeURIComponent(pathname)}`);
    if (path.startsWith(root) && existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
    if (!path.startsWith(root) || !existsSync(path)) { res.writeHead(404); res.end(); return; }
    const csp = pathname.startsWith('/simulators/') ? policy.simulators.policy : policy.general;
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'content-security-policy': csp });
    res.end(readFileSync(path));
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  base = `http://127.0.0.1:${server.address().port}`;
}

const browser = await chromium.launch();
const outcome = (page) => page.evaluate(() => ['baseline', 'current'].map((p) =>
  ['full', 'delivered', 'wait'].map((k) => parseInt(document.getElementById(`${p}-${k}`).textContent, 10)).join('/')));
try {
  for (const [name, width, height] of [['desktop', 1365, 1080], ['mobile', 390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const problems = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => { if (/Content.Security.Policy/i.test(m.text())) problems.push(m.text()); });
    page.on('response', (r) => { if (r.url().startsWith(base) && r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
    const response = await page.goto(base + ROUTE, { waitUntil: 'load' });
    check(response.status() === 200, `${name}: the route answers 200`);
    check(await page.locator('link[rel="canonical"]').getAttribute('href') === CANONICAL, `${name}: canonical address`);
    check(await page.locator('h1').count() === 1, `${name}: one main heading`);
    check(await page.locator('header img.wh-logo').evaluate((i) => i.complete && i.naturalWidth > 0), `${name}: site logo loads`);
    check((await page.locator('svg.scene').textContent()).includes('Unitree G1'), `${name}: the scene names the Unitree G1`);
    check(/invented timings/.test(await page.locator('main').textContent()), `${name}: timings are labelled as invented`);
    check((await outcome(page))[0] === '3/2/36', `${name}: baseline 3/2/36`);
    for (const [preset, expected] of [['stack', '4/2/72'], ['move', '5/4/0'], ['baseline', '3/2/36']]) {
      await page.click(`[data-preset="${preset}"]`);
      check((await outcome(page)).join() === `3/2/36,${expected}`, `${name}: ${preset} gives ${expected}`);
      check(await page.locator(`[data-preset="${preset}"]`).getAttribute('aria-pressed') === 'true', `${name}: ${preset} shown as selected`);
    }
    await page.locator('#stack').focus();
    for (let i = 0; i < 3; i += 1) await page.keyboard.press('ArrowLeft');
    check(await page.locator('#stack-out').textContent() === '3 s' && (await outcome(page))[1] === '4/2/72', `${name}: the slider works with the keyboard`);
    await page.click('#compare');
    check((await outcome(page))[1] === '4/2/72', `${name}: Compare outcomes keeps the chosen settings`);
    await page.click('[data-preset="baseline"]');
    const pose = await page.locator('#g1-pose').getAttribute('href');
    await page.click('[data-sim-workbench=palletizing] [data-swb-action=play]');
    await page.waitForFunction((before) => document.getElementById('g1-pose').getAttribute('href') !== before, pose, { timeout: 5000 });
    await page.waitForFunction(() => document.getElementById('amr-load').getAttribute('visibility') === 'visible', null, { timeout: 8000 });
    await page.click('[data-sim-workbench=palletizing] [data-swb-action=play]');
    const paused = await page.locator('#scene-stage').textContent();
    await page.waitForTimeout(300);
    check(await page.locator('#scene-stage').textContent() === paused && !paused.startsWith('0 /'), `${name}: Pause holds the sequence`);
    if (shots) await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
    await page.click('[data-sim-workbench=palletizing] [data-swb-action=play]');
    await page.waitForFunction(() => document.getElementById('scene-stage').textContent.startsWith('120 /'), null, { timeout: 20000 });
    check((await page.locator('#scene-stage').textContent()).endsWith('2 at dispatch'), `${name}: playback ends on the table result`);
    const images = await page.evaluate(() => Promise.all(['ready', 'reach', 'lift', 'transfer', 'place', 'return'].map((n) => new Promise((done) => {
      const i = new Image();
      i.onload = () => done(i.naturalWidth > 0);
      i.onerror = () => done(false);
      i.src = `/simulators/assets/palletizing-g1/${n}.webp`;
    }))));
    check(images.every(Boolean), `${name}: the six G1 poses load`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name}: no horizontal overflow`);
    await page.click('#swb-palletizing-metrics-tab');
    check(await page.locator('.table-wrap').evaluate((w) => w.scrollWidth <= w.clientWidth && [...w.querySelectorAll('th,td')].every((c) => c.offsetWidth > 0)), `${name}: every result column is visible without scrolling`);
    check(problems.length === 0, `${name}: no errors, missing files or CSP blocks ${problems.join(' | ')}`);
    await page.close();
  }
  const calm = await browser.newPage({ reducedMotion: 'reduce' });
  await calm.goto(base + ROUTE);
  await calm.click('[data-sim-workbench=palletizing] [data-swb-action=play]');
  check((await calm.locator('#scene-stage').textContent()).startsWith('10 / 120 s') && await calm.locator('#replay').textContent() === 'Step 10 seconds', 'reduced motion advances in steps');
  await calm.close();
  // A browser may stamp the first animation frame before the click that started playback. Force it on every frame.
  const early = await browser.newPage();
  const earlyErrors = [];
  early.on('pageerror', (e) => earlyErrors.push(e.message));
  await early.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => request((now) => callback(now - 60));
  });
  await early.goto(base + ROUTE);
  const second = () => early.evaluate(() => parseInt(document.getElementById('scene-stage').textContent, 10));
  const reaches = (from) => early.waitForFunction((n) => parseInt(document.getElementById('scene-stage').textContent, 10) >= n, from, { timeout: 5000 }).then(() => true, () => false);
  const play = '[data-sim-workbench=palletizing] [data-swb-action=play]';
  await early.click(play);
  check(await reaches(5), 'playback starts when the first frame is stamped before the click');
  await early.click(play);
  const held = await second();
  await early.evaluate(() => {
    const stage = document.getElementById('scene-stage');
    window.lowestSecond = Infinity;
    new MutationObserver(() => { window.lowestSecond = Math.min(window.lowestSecond, parseInt(stage.textContent, 10)); }).observe(stage, { childList: true });
  });
  await early.click(play);
  check(await reaches(held + 3) && await early.evaluate(() => window.lowestSecond) >= held, 'resuming never steps back');
  check(earlyErrors.length === 0, `early frames raise no errors ${earlyErrors.join(' | ')}`);
  await early.close();
  const plain = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await plain.goto(base + ROUTE);
  check(await plain.locator('.simulator-palletizing-flow noscript p').isVisible() && await plain.locator('#controls').isHidden(), 'without JavaScript the page explains itself and hides dead controls');
  for (const [path, label] of [['/simulators/', 'Simulators'], [BOR, 'LOXXESS Bor case']]) {
    await plain.goto(base + path, { waitUntil: 'domcontentloaded' });
    check(await plain.locator(`main a[href="${ROUTE}"]`).count() === 1, `${label} links the lab`);
  }
  const sitemap = await (await fetch(`${base}/sitemap.xml`)).text();
  check(sitemap.includes(`<loc>${CANONICAL}</loc>`), 'the sitemap lists the route');
} finally {
  await browser.close();
  server?.close();
}
console.log(`Palletizing flow lab: ${passed} checks passed, ${failures.length} failed (${base}).`);
if (failures.length) process.exit(1);
