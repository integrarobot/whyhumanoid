// Real-browser check of Documented Humanoid Exposure (3 Dec 2026), locally or in production.
//   node tools/verify-humanoid-exposure.mjs                        serves this checkout on 127.0.0.1
//   node tools/verify-humanoid-exposure.mjs --base https://whyhumanoid.com [--shots <dir>]
// At 320 and 390 px: /investment/ and the 12 reviewed company profiles have no page overflow and no JavaScript error;
// each profile shows its section and cards. In the comparator (320, 390 and 1280 px): a mixed reviewed and unreviewed
// selection made with the keyboard only, a slot switched and another cleared with the keyboard, the stage distinctions
// kept, and the summary link reaching the profile anchor. Without JavaScript the profile section reads in full.
// Requests to other hosts (TradingView, the news API) are blocked, so the check depends on this site only.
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
const exposure = JSON.parse(readFileSync(join(root, 'data/investment/humanoid-exposure.json'), 'utf8'));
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
const origin = new URL(base).origin;
const results = [];
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };
const browser = await chromium.launch(server || !process.env.HTTPS_PROXY ? {} : { proxy: { server: process.env.HTTPS_PROXY } });
const local = async (ctx) => ctx.route('**/*', (route) => (new URL(route.request().url()).origin === origin ? route.continue() : route.abort()));
const PROFILES = Object.entries(exposure.securities).map(([key, s]) => [key, `/companies/${s.slug}/`, s.relationships.length]);
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// 1. No overflow at 320 and 390 px on /investment/ and every profile; each profile has its section and cards.
for (const width of [320, 390]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  await local(ctx);
  for (const [key, path, n] of [['', '/investment/', 0], ...PROFILES]) {
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const res = await p.goto(base + path, { waitUntil: 'load' });
    check(res.status() === 200, `${width} ${path}: 200`);
    check(await overflow(p) <= 0, `${width} ${path}: no horizontal overflow (${await overflow(p)}px)`);
    check(errors.length === 0, `${width} ${path}: no JavaScript errors ${errors.join('; ')}`);
    if (key) {
      check(await p.locator('#humanoid-exposure h2').textContent().then((t) => /^Documented Humanoid Exposure/.test(t)), `${width} ${path}: section heading`);
      check(await p.locator('#humanoid-exposure li.exp').count() === n, `${width} ${path}: ${n} cards`);
      const wide = await p.evaluate(() => Math.max(...[...document.querySelectorAll('#humanoid-exposure li.exp')].map((li) => li.getBoundingClientRect().right)) <= document.documentElement.clientWidth);
      check(wide, `${width} ${path}: cards inside the viewport`);
      if (shots && path === '/companies/schaeffler/') await p.locator('#humanoid-exposure').screenshot({ path: `${shots}/profile-schaeffler-${width}.png` });
    }
    await p.close();
  }
  await ctx.close();
}

// 2. The comparator, keyboard only: a mixed selection, a switch, a clear and the link to the profile anchor.
for (const width of [320, 390, 1280]) {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 } });
  await local(ctx);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${base}/investment/#comparator`, { waitUntil: 'load' });
  const slot = (n) => p.locator(`.inv-slot[data-slot="${n}"]`);
  const exp = (n) => slot(n).locator('.inv-exp');
  const choose = async (n, q) => {
    await p.focus(`#cmp-input-${n}`);
    await p.keyboard.press('ControlOrMeta+a');
    await p.keyboard.type(q);
    await p.keyboard.press('Enter');
  };
  await choose(1, 'Agility Robotics');
  await choose(2, 'Fanuc');
  await choose(3, 'Jabil');
  const items1 = await exp(1).locator('li .inv-exp-rs').allInnerTexts();
  check(JSON.stringify(items1) === JSON.stringify(['Manufacturer · commercial operation reported', 'Manufacturer · conditional orders reported']), `${width}: Agility keeps its two stages (${items1.join(' | ')})`);
  check(/^2 relationships/.test(await exp(1).locator('.inv-exp-n').innerText()), `${width}: Agility counts 2 relationships`);
  check(await exp(1).locator(':scope > a').getAttribute('href') === '/companies/agility-robotics/#humanoid-exposure', `${width}: Agility links its profile anchor`);
  check(JSON.stringify(await exp(1).locator('a.inv-exp-rs').evaluateAll((as) => as.map((a) => a.getAttribute('href')))) === JSON.stringify(['/companies/agility-robotics/#humanoid-exposure-1', '/companies/agility-robotics/#humanoid-exposure-2']), `${width}: each relationship links its card and dated source`);
  check((await exp(2).innerText()).includes('Not yet reviewed') && await exp(2).locator('li, a').count() === 0, `${width}: FANUC reads Not yet reviewed, no link`);
  const items3 = await exp(3).locator('li .inv-exp-rs').allInnerTexts();
  check(JSON.stringify(items3) === JSON.stringify(['Manufacturing partner · planned/announced', 'Customer/operator · planned/announced']), `${width}: Jabil roles with planned/announced (${items3.join(' | ')})`);
  check(await p.locator('#cmp-status').innerText() === 'Comparing 3 companies.', `${width}: three companies compared`);
  // The economic scope sits beside each role and stage, visible and inside the viewport at every width.
  const scope = (n, k) => exp(n).locator('li .inv-exp-sc').nth(k);
  const seen = async (loc) => (await loc.isVisible()) && await loc.evaluate((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= document.documentElement.clientWidth; });
  check(/US\$300m in multi-year conditional orders/.test(await scope(1, 1).innerText()) && /not revenue/.test(await scope(1, 1).innerText()) && await seen(scope(1, 1)), `${width}: Agility shows US$300m, not revenue`);
  check(/not disclosed in the cited source/.test(await scope(1, 0).innerText()) && await seen(scope(1, 0)), `${width}: Agility v4 scope not disclosed`);
  check(/not disclosed in the cited source/.test(await scope(3, 0).innerText()) && /not disclosed in the cited source/.test(await scope(3, 1).innerText()), `${width}: Jabil scopes not disclosed, never zero`);
  check(await slot(1).locator('dl.inv-val').count() === 1 && await slot(1).locator('dl.inv-fields > div').count() === 9, `${width}: revenue and the nine fields stay`);
  if (shots && width !== 320) await p.locator('#comparator').screenshot({ path: `${shots}/comparator-${width}.png` });
  check(await overflow(p) <= 0, `${width} /investment/ with three companies: no horizontal overflow`);
  // Switch slot 1 to Schaeffler with the keyboard: its three relationships replace Agility's two.
  await choose(1, 'Schaeffler');
  const items1b = await exp(1).locator('li .inv-exp-rs').allInnerTexts();
  check(/US\$10m, put in by Schaeffler Invest USA in Nov 2024\. No stake percentage\./.test(await scope(1, 0).innerText()) && await seen(scope(1, 0)), `${width}: Schaeffler shows US$10m with its date`);
  check(items1b.length === 3 && items1b[1] === 'Customer/operator · in use reported' && items1b[2] === 'Component supplier · planned/announced', `${width}: switched to Schaeffler (${items1b.join(' | ')})`);
  // Clear slot 3 with the keyboard: Tab from the field reaches its Clear button.
  await p.focus('#cmp-input-3');
  await p.keyboard.press('Tab');
  check(await p.evaluate(() => document.activeElement?.classList.contains('inv-slot-clear') && document.activeElement.closest('.inv-slot').dataset.slot === '3'), `${width}: Tab reaches Clear Company 3`);
  await p.keyboard.press('Enter');
  check(await exp(3).count() === 0 && (await slot(3).locator('.inv-slot-card').innerText()) === 'No company chosen.', `${width}: slot 3 cleared`);
  check(await p.evaluate(() => document.activeElement?.id) === 'cmp-input-3', `${width}: focus returns to the cleared field`);
  check(await p.locator('#cmp-status').innerText() === 'Comparing 2 companies.', `${width}: two companies after clearing`);
  // Search still works for an unreviewed security by ticker, and the summary link reaches the profile anchor.
  await choose(3, '9880');
  const ub = await scope(3, 0).innerText();
  check((await exp(3).locator('li .inv-exp-rs').allInnerTexts()).join() === 'Manufacturer · deliveries reported' && /RMB 590\.299m, 46\.5% of group revenue/.test(ub) && /H1 2026/.test(ub) && /not Walker only/.test(ub) && await seen(scope(3, 0)), `${width}: UBTECH by ticker shows RMB 590.299m and 46.5% (${ub})`);
  await choose(2, 'Deere');
  const de = await scope(2, 0).innerText();
  check(/Apptronik's full Series A-X round is US\$520m; this is not Deere's individual investment\./.test(de) && /undisclosed/.test(de) && await seen(scope(2, 0)), `${width}: Deere shows the round as Apptronik's, its contribution undisclosed`);
  const cmpText = await p.locator('#comparator').innerText();
  check(![/100,000/, /three Digit/i, /1,000 planned/, /at least 1,000/].some((r) => r.test(cmpText)), `${width}: no omitted operational figure in the comparator`);
  if (shots && width !== 1280) await p.locator('#comparator').screenshot({ path: `${shots}/comparator-scope-${width}.png` });
  if (shots && width === 1280) await p.locator('.inv-cmp-slots').screenshot({ path: `${shots}/comparator-scope-1280.png` });
  await exp(1).locator(':scope > a').focus();
  await Promise.all([p.waitForURL(/\/companies\/schaeffler\/#humanoid-exposure$/), p.keyboard.press('Enter')]);
  await p.waitForTimeout(200);
  const top = await p.evaluate(() => document.getElementById('humanoid-exposure')?.getBoundingClientRect().top);
  check(typeof top === 'number' && top >= -2 && top < 200, `${width}: the link reaches #humanoid-exposure (top ${top})`);
  check(errors.length === 0, `${width}: no JavaScript errors ${errors.join('; ')}`);
  await ctx.close();
}

// 3. Without JavaScript the profile section reads in full and the comparator says it needs JavaScript.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, javaScriptEnabled: false });
  await local(ctx);
  const p = await ctx.newPage();
  await p.goto(`${base}/companies/jabil/`, { waitUntil: 'load' });
  check(await p.locator('#humanoid-exposure li.exp').count() === 2 && await p.locator('#humanoid-exposure li.exp').first().isVisible(), 'no JavaScript: Jabil cards visible');
  check((await p.locator('#humanoid-exposure').innerText()).includes('not disclosed in the cited source'), 'no JavaScript: missing scope stated');
  await p.goto(`${base}/investment/`, { waitUntil: 'load' });
  check(await p.locator('.inv-cmp-nojs').isVisible(), 'no JavaScript: the comparator note shows');
  if (shots) {
    await p.setViewportSize({ width: 1280, height: 900 });
    await p.goto(`${base}/companies/agility-robotics/#humanoid-exposure`, { waitUntil: 'load' });
    await p.locator('#humanoid-exposure').screenshot({ path: `${shots}/profile-agility-1280.png` });
  }
  await ctx.close();
}

await browser.close();
if (server) server.close();
const failed = results.filter(([ok]) => !ok);
console.log(`${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
console.log('Documented Humanoid Exposure check passed: 12 profiles and /investment/ at 320 and 390 px without overflow; the comparator with a mixed selection, switch and clear by keyboard; the link to the profile anchor; readable without JavaScript.');
