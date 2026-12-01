// Real-browser check of the benchmark profile /benchmarks/aa-robotics-sim/ (30 Nov 2026), locally or in production.
//   node tools/verify-benchmark-profile.mjs                       serves this checkout on 127.0.0.1
//   node tools/verify-benchmark-profile.mjs --base https://whyhumanoid.com [--shots <dir>]
// At 320, 390, 768 and 1366 px: no page overflow (wide tables scroll inside their own focusable region), native
// colours and fonts. Keyboard: the view switch, the matrix value links. ?view=success. Without JavaScript: both matrix
// views and every table readable, no dead switch. Value links open the observation on its static results page. The Atlas
// keeps its deep link ?bm=…#observations (loaded on demand) and links back here.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const root = fileURLToPath(new URL('../', import.meta.url));
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });
let base = arg('--base');
let server = null;
if (!base) {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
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
const PATH = '/benchmarks/aa-robotics-sim/';
const ignored = (u) => /cloudflareinsights|fonts\.g/.test(u);

for (const width of [320, 390, 768, 1366]) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 800 ? 900 : 844 }, deviceScaleFactor: shots ? 2 : 1 });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('requestfailed', (r) => { if (!ignored(r.url())) errors.push(`failed ${r.url()}`); });
  const r = await p.goto(base + PATH, { waitUntil: 'networkidle' });
  check(r.status() === 200, `${width}px: HTTP 200`);
  const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(over <= 0, `${width}px: no page overflow (${over})`);
  const bg = await p.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  check(bg === 'rgb(11, 12, 14)', `${width}px: native ink background (${bg})`);
  check(/Instrument Serif/.test(await p.evaluate(() => getComputedStyle(document.querySelector('h1')).fontFamily)), `${width}px: display title in Instrument Serif`);
  // Every wide table sits in a labelled, focusable scroll region; no region is wider than the page.
  const regions = await p.$$eval('.bp-wrap', (xs) => xs.map((x) => ({ label: x.getAttribute('aria-labelledby'), tab: x.tabIndex, right: x.getBoundingClientRect().right, vw: innerWidth, caption: !!x.querySelector('table > caption') })));
  check(regions.length === 4 && regions.every((x) => x.label && x.tab === 0 && x.caption && x.right <= x.vw + 0.5), `${width}px: four captioned scroll regions inside the page`);
  check(await p.$$eval('.bp-table th:nth-child(4), .bp-table td:nth-child(4)', (xs) => xs.every((x) => getComputedStyle(x).display !== 'none')), `${width}px: fourth result column is not hidden by shared mobile styles`);
  check(await p.isVisible('.bp-switch'), `${width}px: view switch shown with JavaScript`);
  check(await p.isVisible('[data-bp-view=score]') && !(await p.isVisible('[data-bp-view=success]')), `${width}px: mean score view first`);
  if (shots) await p.screenshot({ path: `${shots}/profile-${width}.png`, fullPage: true });
  check(!errors.length, `${width}px: no page errors ${errors.join(' ')}`);
  await ctx.close();
}

// Keyboard: reach the switch, change the view, then a value link opens its Atlas observation.
{
  const p = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  await p.goto(base + PATH, { waitUntil: 'networkidle' });
  await p.focus('[data-bp-show=score]');
  await p.keyboard.press('Tab');
  check(await p.evaluate(() => document.activeElement?.getAttribute('data-bp-show')) === 'success', 'keyboard: Tab reaches Full successes');
  await p.keyboard.press('Enter');
  check(await p.getAttribute('[data-bp-show=success]', 'aria-pressed') === 'true' && await p.getAttribute('[data-bp-show=score]', 'aria-pressed') === 'false', 'keyboard: Enter switches, aria-pressed follows');
  check(await p.isVisible('[data-bp-view=success]') && !(await p.isVisible('[data-bp-view=score]')), 'full successes view shown');
  const nav = await p.$$eval('[data-bp-view=success] tbody tr', (trs) => trs.filter((tr) => tr.querySelector('th')?.textContent === 'Warehouse navigation').map((tr) => [...tr.querySelectorAll('td.num')].map((td) => td.textContent.trim())));
  check(JSON.stringify(nav[0]) === JSON.stringify(Array(10).fill('10/10')), 'navigation 10/10 for all ten configurations');
  await p.focus('[data-bp-view=success] td.num a');
  await Promise.all([p.waitForURL(/\/benchmarks\/results\/aa-robotics-sim\//), p.keyboard.press('Enter')]);
  await p.waitForLoadState('networkidle');
  const target = await p.evaluate(() => { const t = document.querySelector('tr:target'); return t ? { id: t.id, visible: !!t.offsetParent } : null; });
  check(/\/benchmarks\/results\/aa-robotics-sim\/(\d+\/)?#res-aa-robotics-sim-v01-/.test(p.url()) && target?.visible && p.url().endsWith(`#${target.id}`), `value link opens its observation on its static results page (${p.url().replace(base, '')})`);
  await p.close();
  const q = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await q.goto(`${base}${PATH}?view=success`, { waitUntil: 'networkidle' });
  check(await q.isVisible('[data-bp-view=success]') && !(await q.isVisible('[data-bp-view=score]')), '?view=success opens that view');
  await q.close();
}

// Without JavaScript: both views, no switch, every table present.
{
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(base + PATH, { waitUntil: 'load' });
  check(await p.isVisible('[data-bp-view=score]') && await p.isVisible('[data-bp-view=success]'), 'no JS: both matrix views readable');
  check(!(await p.isVisible('.bp-switch')), 'no JS: no dead switch');
  check(await p.$$eval('table', (x) => x.length) === 4, 'no JS: four tables');
  check(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'no JS: no page overflow at 390 px');
  await ctx.close();
}

// The Atlas: deep link to the AA observations still works, and its entry links to the profile.
{
  const p = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  await p.goto(`${base}/benchmarks/?bm=bm-aa-robotics-sim#observations`, { waitUntil: 'networkidle' });
  check(await p.inputValue('#obs-bm') === 'bm-aa-robotics-sim', 'Atlas deep link selects AA-Robotics-Sim in the observations');
  await p.waitForFunction(() => document.querySelectorAll('#obs tbody tr[data-bm="bm-aa-robotics-sim"]').length >= 300, null, { timeout: 15000 }).catch(() => {});
  const shown = await p.$$eval('#obs tbody tr', (trs) => trs.filter((tr) => !tr.hidden && tr.offsetParent !== null).length);
  check(shown === 307, `Atlas deep link shows the 307 AA observations (${shown})`);
  await p.goto(`${base}/benchmarks/#bm-aa-robotics-sim`, { waitUntil: 'networkidle' });
  const href = await p.$eval('#bm-aa-robotics-sim a.bp-link', (a) => a.getAttribute('href'));
  check(href === PATH, 'Atlas entry links to the profile');
  await p.close();
}

await browser.close();
server?.close();
const failed = results.filter(([ok]) => !ok);
console.log(`Benchmark profile browser checks against ${base}: ${results.length - failed.length} of ${results.length} passed.`);
process.exit(failed.length ? 1 : 0);
