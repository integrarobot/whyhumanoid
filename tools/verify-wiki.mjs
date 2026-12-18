// Real-browser check of the Why Humanoid? Wiki (30 Nov 2026; concepts glossary of 18 Dec 2026, 62 articles), locally or in production.
//   node tools/verify-wiki.mjs                         serves this checkout on 127.0.0.1
//   node tools/verify-wiki.mjs --base https://whyhumanoid.com [--shots <dir>]
// At 320, 390, 768 and 1366 px: no page overflow on the main page, a long article, a course article and two categories; on wide screens the
// contents rail left of the article and the infobox right of the lead; on narrow screens the contents closed in a native
// disclosure and the lead before the infobox. Keyboard: search, a contents link, a citation and its back link. Search by
// title and alias, empty state, ?q=. With JavaScript disabled: the whole article, contents open and every article listed.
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
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.txt': 'text/plain' };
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
// Behind an HTTPS proxy (a sandbox), a remote base is reached through it; a local server never is.
const browser = await chromium.launch(server || !process.env.HTTPS_PROXY ? {} : { proxy: { server: process.env.HTTPS_PROXY } });
const LONG = '/wiki/planetary-roller-screw/';
const COURSE = '/wiki/vision-language-action-model/';
const EVALUATION = '/wiki/simulation-based-robot-evaluation/';
const GLOSSARY = '/wiki/lidar-versus-vision-only-perception/';
const TOTAL = 62;

for (const width of [320, 390, 768, 1366]) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 800 ? 900 : 844 }, deviceScaleFactor: shots ? 2 : 1 });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  for (const path of ['/wiki/', LONG, COURSE, EVALUATION, GLOSSARY, '/wiki/category/actuation/', '/wiki/category/robot-learning/', '/wiki/category/deployment-and-operations/']) {
    const r = await p.goto(base + path, { waitUntil: 'networkidle' });
    check(r.status() === 200, `${width}px ${path}: HTTP 200`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `${width}px ${path}: no horizontal overflow (${over})`);
    const bg = await p.evaluate(() => getComputedStyle(document.body).backgroundColor + '|' + getComputedStyle(document.documentElement).backgroundColor);
    check(/rgb\(11, 12, 14\)/.test(bg), `${width}px ${path}: native ink background (${bg})`);
    const font = await p.evaluate(() => getComputedStyle(document.querySelector('h1')).fontFamily);
    check(/Instrument Serif/.test(font), `${width}px ${path}: display title in Instrument Serif`);
    if (shots) await p.screenshot({ path: `${shots}/${path.replace(/\//g, '_')}${width}.png` });
  }
  await p.goto(base + LONG, { waitUntil: 'networkidle' });
  const box = (sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom, r: r.right }; }, sel);
  const rail = await box('.wiki-rail'); const body = await box('.wiki-body'); const info = await box('.wiki-infobox'); const lead = await box('.wiki-lead');
  const open = await p.evaluate(() => document.querySelector('.wiki-toc details').open);
  if (width >= 1000) {
    check(rail.r <= body.x, `${width}px: contents rail left of the article`);
    check(info.x > lead.x + lead.w / 2 && Math.abs(info.y - lead.y) < 40, `${width}px: infobox right of the lead`);
    check(open, `${width}px: contents open`);
  } else {
    check(!open, `${width}px: contents closed in a native disclosure`);
    if (width < 760) {
      check(lead.y < info.y, `${width}px: lead before the infobox`);
      check(info.w <= width, `${width}px: infobox stacked in the reading flow`);
    } else check(info.x > lead.x && Math.abs(info.y - lead.y) < 40, `${width}px: infobox beside the lead`);
    await p.click('.wiki-toc summary');
    check(await p.evaluate(() => document.querySelector('.wiki-toc details').open), `${width}px: contents open on tap`);
  }
  // A citation goes to its reference; the back link returns to that citation.
  const cite = await p.$eval('.wiki-section sup.wiki-cite', (s) => ({ id: s.id, href: s.querySelector('a').getAttribute('href') }));
  await p.click(`#${cite.id} a`);
  const reached = await p.waitForFunction((h) => location.hash === h && document.querySelector(h).getBoundingClientRect().top >= 0 && document.querySelector(h).getBoundingClientRect().top < innerHeight, cite.href, { timeout: 3000 }).then(() => true, () => false);
  check(reached, `${width}px: citation ${cite.id} opens ${cite.href}`);
  await p.click(`${cite.href} .wiki-back a[href="#${cite.id}"]`);
  const back = await p.waitForFunction((id) => location.hash === `#${id}` && document.getElementById(id).getBoundingClientRect().top >= 0 && document.getElementById(id).getBoundingClientRect().top < innerHeight, cite.id, { timeout: 3000 }).then(() => true, () => false);
  check(back, `${width}px: back link returns to ${cite.id}`);
  check(!errors.length, `${width}px: no page errors ${errors.join(' ')}`);
  await ctx.close();
}

// Keyboard and search (desktop).
{
  const p = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  await p.goto(`${base}/wiki/`, { waitUntil: 'networkidle' });
  const visible = () => p.$$eval('[data-wiki-list] li', (li) => li.filter((x) => !x.hidden).map((x) => x.querySelector('a').textContent));
  check((await visible()).length === TOTAL, `main page lists ${TOTAL} articles`);
  await p.fill('#wiki-q', 'Cycloidal drive');
  check(JSON.stringify(await visible()) === '["Cycloidal drive"]', 'search by title');
  await p.fill('#wiki-q', 'harmonic reducer');
  check(JSON.stringify(await visible()) === '["Strain-wave gearing"]', 'search by alias');
  await p.fill('#wiki-q', 'IMU');
  check((await visible()).includes('Inertial measurement unit'), 'search a course concept by alias');
  await p.fill('#wiki-q', 'Sim-based robot benchmarking');
  check(JSON.stringify(await visible()) === '["Simulation-based robot evaluation"]', 'search the evaluation article by alias');
  await p.fill('#wiki-q', 'MTBF');
  check(JSON.stringify(await visible()) === '["Mean time between failures"]', 'search a glossary concept by alias');
  await p.fill('#wiki-q', 'qqqq');
  check((await visible()).length === 0 && await p.isVisible('[data-wiki-empty]'), 'empty state shown');
  await p.fill('#wiki-q', '');
  check((await visible()).length === TOTAL && !(await p.isVisible('[data-wiki-empty]')), 'clearing restores all');
  await p.goto(`${base}/wiki/?q=backdriv`, { waitUntil: 'networkidle' });
  check(JSON.stringify(await visible()) === '["Backdrivability"]', '?q= applied');
  await p.goto(`${base}${LONG}`, { waitUntil: 'networkidle' });
  let focused = '';
  for (let i = 0; i < 40 && !/wiki-q-/.test(focused); i += 1) { await p.keyboard.press('Tab'); focused = await p.evaluate(() => document.activeElement.id); }
  check(/wiki-q-/.test(focused), 'keyboard reaches the article search');
  const outline = await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  check(outline !== 'none', `visible focus on the search field (${outline})`);
  await p.focus('.wiki-toc a[href="#references"]');
  await p.keyboard.press('Enter');
  check(await p.evaluate(() => location.hash === '#references'), 'keyboard: contents link to References');
  await p.focus('.wiki-lead a[href^="/wiki/"]');
  const target = await p.evaluate(() => document.activeElement.getAttribute('href'));
  await Promise.all([p.waitForNavigation(), p.keyboard.press('Enter')]);
  check(new URL(p.url()).pathname === target, `keyboard: concept link to ${target}`);
  await p.close();
}

// One page resized across the breakpoint (Codex review of 412dc5b): contents follow the width both ways and the summary
// still opens and closes at desktop width.
{
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(`${base}${LONG}`, { waitUntil: 'networkidle' });
  const open = () => p.$eval('.wiki-toc details', (d) => d.open);
  check(!(await open()), 'resize: closed at 390 px');
  await p.setViewportSize({ width: 1366, height: 900 });
  await p.waitForTimeout(200);
  check(await open(), 'resize: open after 390 -> 1366');
  check(await p.isVisible('.wiki-toc a[href="#references"]'), 'resize: contents links visible at 1366');
  await p.click('.wiki-toc summary');
  check(!(await open()), 'resize: summary closes at 1366');
  await p.click('.wiki-toc summary');
  check(await open(), 'resize: summary reopens at 1366');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(200);
  check(!(await open()), 'resize: closed again after 1366 -> 390');
  await p.close();
}

// Print (Codex review of 412dc5b): dark ink on white paper for every reading role.
{
  const p = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  await p.goto(`${base}/wiki/actuator/`, { waitUntil: 'networkidle' });
  await p.emulateMedia({ media: 'print' });
  const colours = await p.evaluate(() => {
    const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; } return 'rgb(255, 255, 255)'; };
    const ratio = (el) => { const a = lum(getComputedStyle(el).color); const b = lum(bgOf(el)); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
    const sel = { lead: '.wiki-lead', heading: '.wiki-section h2', infobox: '.wiki-infobox-title', infoLabel: '.wiki-infobox dt', meta: '.wiki-date', categoryLabel: '.wiki-categories > span', categoryLink: '.wiki-categories a', reference: '.wiki-references li', referenceKind: '.wiki-kind', link: '.wiki-lead a', title: 'h1' };
    return { page: getComputedStyle(document.body).backgroundColor, ratios: Object.fromEntries(Object.entries(sel).map(([k, s]) => [k, Math.round(ratio(document.querySelector(s)) * 10) / 10])) };
  });
  check(colours.page === 'rgb(255, 255, 255)', `print: white paper (${colours.page})`);
  for (const [k, r] of Object.entries(colours.ratios)) check(r >= 4.5, `print: ${k} contrast ${r}:1`);
  await p.close();
}

// Without JavaScript.
{
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(`${base}${LONG}`, { waitUntil: 'load' });
  check(await p.$$eval('.wiki-section:not(.wiki-see-also):not(.wiki-references) > p', (x) => x.length) === 7, 'no JS: all seven article paragraphs present');
  check(await p.$eval('.wiki-toc details', (d) => d.open), 'no JS: contents open');
  check(await p.$$eval('.wiki-references li', (x) => x.length) > 0, 'no JS: references present');
  check(await p.$eval('.wiki-print', (b) => b.hidden), 'no JS: no dead Print control');
  await p.goto(`${base}${EVALUATION}`, { waitUntil: 'load' });
  check(await p.$$eval('.wiki-section:not(.wiki-see-also):not(.wiki-references) > p', (x) => x.length) === 8, 'no JS: all eight evaluation paragraphs present');
  check(await p.$$eval('.wiki-references li', (x) => x.length) === 11, 'no JS: eight new and three existing sources reach the evaluation reader');
  await p.goto(`${base}/wiki/`, { waitUntil: 'load' });
  check(await p.$$eval('[data-wiki-list] li', (x) => x.filter((li) => li.offsetParent !== null).length) === TOTAL, `no JS: all ${TOTAL} articles listed`);
  await ctx.close();
}

await browser.close();
server?.close();
const failed = results.filter(([ok]) => !ok);
console.log(`Wiki browser checks against ${base}: ${results.length - failed.length} of ${results.length} passed.`);
process.exit(failed.length ? 1 : 0);
