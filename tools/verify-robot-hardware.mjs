// Real-browser check of the Internal hardware section (1 Dec 2026), locally or in production.
//   node tools/verify-robot-hardware.mjs                        serves this checkout on 127.0.0.1
//   node tools/verify-robot-hardware.mjs --base https://whyhumanoid.com [--shots <dir>]
// At 320, 390, 768 and 1440 px: the four robots with sourced facts (NEO, G1, Reachy 2, H1) and one without, the two
// Orbita component pages with their reciprocal links. No page overflow, https sources, internal links that load, one
// #components anchor. Keyboard reaches a fact link; without JavaScript the facts read in full. Smoke checks of the
// Maker and providers section, Safety and the ROI guide.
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
const robots = JSON.parse(readFileSync(join(root, 'data/pages.json'), 'utf8')).robots;
const facts = JSON.parse(readFileSync(join(root, 'data/robots/hardware-facts.json'), 'utf8')).facts;
const count = (id) => facts.filter((f) => f.robot_model_id === id).length;
const PAGES = [['neo', robots['1'], 1], ['g1', robots['138'], 138], ['reachy2', robots['67'], 67], ['h1', robots['93'], 93], ['digit5', robots['6'], 6], ['orbita3d', '/components/cmp-act-004/', null], ['orbita2d', '/components/cmp-act-005/', null]];

for (const width of [320, 390, 768, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  for (const [name, path, id] of PAGES) {
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const res = await p.goto(base + path, { waitUntil: 'load' });
    check(res.status() === 200, `${width} ${path}: 200`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `${width} ${path}: no horizontal overflow (${over}px)`);
    check(errors.length === 0, `${width} ${path}: no JavaScript errors ${errors.join('; ')}`);
    if (id !== null) {
      check(await p.locator('#hardware').count() === 1 && await p.locator('#components').count() <= 1, `${width} ${path}: one section, at most one #components`);
      check(await p.locator('#hardware .hw-fact').count() === count(id), `${width} ${path}: ${count(id)} sourced facts`);
      if (!count(id) && await p.locator('#technical-radar').count()) check((await p.locator('#hardware').innerText()).includes('A complete parts list for the installed configuration is unavailable here'), `${width} ${path}: explicit gap for partial evidence`);
      else if (!count(id)) check(/not documented in Why Humanoid\? yet/.test(await p.locator('#hardware').innerText()), `${width} ${path}: explicit gap`);
      const src = await p.locator('#hardware .hw-src a').evaluateAll((a) => a.map((x) => x.href));
      check(src.every((h) => h.startsWith('https://')), `${width} ${path}: https sources`);
      check(await p.locator('#routes').count() === 1, `${width} ${path}: Maker and providers section still present`);
    }
    if (name === 'reachy2') {
      check(await p.locator('#RHF-010 a[href="/components/cmp-act-004/"]').count() === 1 && await p.locator('#RHF-014 a[href="/components/cmp-act-005/"]').count() === 1, `${width} Reachy 2: Orbita facts link their Components pages`);
      check(await p.locator('#components #CRR-002').count() === 1 && await p.locator('#components #CRR-003').count() === 1, `${width} Reachy 2: relations CRR-002 and CRR-003 listed`);
    }
    if (name === 'g1') check(/Research team modification/.test(await p.locator('#CRR-001').innerText()), `${width} G1: CRR-001 still a research modification`);
    if (name === 'orbita3d') check(await p.locator(`#CRR-002 a[href="${robots['67']}#RHF-010"]`).count() === 1, `${width} Orbita 3D: reciprocal link to the Reachy 2 fact`);
    if (name === 'orbita2d') check(await p.locator(`#CRR-003 a[href="${robots['67']}#RHF-014"]`).count() === 1, `${width} Orbita 2D: reciprocal link to the Reachy 2 fact`);
    if (shots) await p.screenshot({ path: `${shots}/${name}-${width}.png`, fullPage: false });
    await p.close();
  }
  await ctx.close();
}

// Internal links of the Reachy 2 section load; keyboard reaches the Orbita link and Enter opens it.
{
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(base + robots['67'], { waitUntil: 'load' });
  const internal = [...new Set(await p.locator('#hardware a[href^="/"]').evaluateAll((a) => a.map((x) => x.getAttribute('href').replace(/#.*$/, ''))))];
  for (const h of internal) { const r = await p.request.get(base + h); check(r.status() === 200, `internal link ${h} loads`); }
  const link = p.locator('#RHF-010 a[href="/components/cmp-act-004/"]');
  await link.focus();
  check(await link.evaluate((a) => a === document.activeElement), 'keyboard: the Orbita 3D link takes focus');
  await Promise.all([p.waitForURL(/\/components\/cmp-act-004\/$/), p.keyboard.press('Enter')]);
  check(true, 'keyboard: Enter opens the component page');
  await p.close();
}

// Without JavaScript the facts read in full.
{
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(base + robots['67'], { waitUntil: 'load' });
  check(await p.locator('#hardware .hw-fact').count() === count(67), 'no JavaScript: Reachy 2 facts present');
  await p.goto(base + '/components/cmp-act-004/', { waitUntil: 'load' });
  check(await p.locator('#CRR-002').count() === 1, 'no JavaScript: Orbita 3D relation present');
  await ctx.close();
}

// Smoke: Safety hub and the ROI guide still render.
{
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/deployments/`, { waitUntil: 'load' });
  check(await p.locator('#safety').count() === 1 && await p.locator('.econ-guide > article').count() === 5, 'smoke: Safety section and ROI guide on Deployments');
  await p.close();
}

await browser.close();
if (server) server.close();
const failed = results.filter(([ok]) => !ok);
console.log(`${results.length - failed.length} of ${results.length} checks passed${failed.length ? '' : ' (internal hardware)'}.`);
process.exit(failed.length ? 1 : 0);
