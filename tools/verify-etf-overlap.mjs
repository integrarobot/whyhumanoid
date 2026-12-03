// Real-browser check of ETF Holdings & Overlap (/investment/#etf-comparator and the #etf-holdings section of company
// profiles), locally or in production.
//   node tools/verify-etf-overlap.mjs                          serves this checkout on 127.0.0.1
//   node tools/verify-etf-overlap.mjs --base https://whyhumanoid.com [--shots <dir>]
// Checks: the section and its link in the page navigation; the category bars on one 0–100% scale; the totals shown equal the data; all 17 shared rows with
// their minimums; the same page without JavaScript; keyboard access to every link and to the classification sources;
// every source and portfolio link is https; and no horizontal overflow at 320, 390 and 1280 px on /investment/ and on
// three profiles (both weights, KOID only, BOTZ only). Requests to other hosts are blocked. With --shots, the sticky
// page header is unpinned for the section screenshots (deviceScaleFactor 2) so it does not cover their first lines.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FUNDS, formatBp } from './etf-overlap.mjs';
import { NO_POSITION } from './etf-overlap-view.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const root = fileURLToPath(new URL('../', import.meta.url));
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });
const x = JSON.parse(readFileSync(join(root, 'data/investment/etf-overlap.json'), 'utf8'));
const pair = x.pairs[0];
// One profile per case: both weights, KOID only, BOTZ only.
const PROFILES = [['tesla', 'NASDAQ:TSLA'], ['unitree', 'SHA:688836'], ['intuitive-surgical', 'NASDAQ:ISRG']];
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
async function context(width, js = true) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, javaScriptEnabled: js, deviceScaleFactor: shots ? 2 : 1 });
  await ctx.route('**/*', (route) => (new URL(route.request().url()).origin === origin ? route.continue() : route.abort()));
  return ctx;
}
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function open(ctx, path) {
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const res = await p.goto(`${base}${path}`, { waitUntil: 'load' });
  return { p, errors, status: res.status() };
}
const text = (p, sel) => p.locator(sel).innerText();

// 1. /investment/ with and without JavaScript, at the three widths.
for (const width of [320, 390, 1280]) {
  for (const js of [true, false]) {
    const ctx = await context(width, js);
    const { p, errors, status } = await open(ctx, '/investment/#etf-comparator');
    const tag = `${width} /investment/${js ? '' : ' no-JS'}`;
    check(status === 200, `${tag}: 200`);
    check(await overflow(p) <= 0, `${tag}: no horizontal overflow (${await overflow(p)}px)`);
    check(errors.length === 0, `${tag}: no JavaScript errors ${errors.join('; ')}`);
    check(await p.locator('section#etf-comparator h2').isVisible() && (await p.locator('section#etf-comparator h2').textContent()).startsWith('ETF Holdings & Overlap'), `${tag}: section visible with its title`);
    const nav = p.locator('nav.jump a[href="#etf-comparator"]');
    check(await nav.count() === 1 && await nav.isVisible(), `${tag}: link in the page navigation`);
    check((await text(p, '.etf-scope')).includes('2 December 2026') && (await text(p, '.etf-scope')).includes('UCITS'), `${tag}: date and scope note`);
    check((await text(p, '.etf-headline')) === `Weighted overlap: ${formatBp(pair.overlap_bp)} of net assets`, `${tag}: headline ${formatBp(pair.overlap_bp)}`);
    const rows = await p.$$eval('#etf-shared tbody tr', (rs) => rs.map((r) => ({ figi: r.dataset.figi, cells: [...r.querySelectorAll('td.num')].map((c) => c.textContent) })));
    check(rows.length === pair.shared.length, `${tag}: ${pair.shared.length} shared rows (${rows.length})`);
    check(JSON.stringify(rows) === JSON.stringify(pair.shared.map((r) => ({ figi: r.figi, cells: [r.weights_bp.KOID, r.weights_bp.BOTZ, r.min_bp].map(formatBp) }))), `${tag}: each row's weights and minimum equal the data`);
    const totals = await p.$$eval('#etf-shared tfoot td[data-total]', (cs) => cs.map((c) => c.textContent));
    check(JSON.stringify(totals) === JSON.stringify([x.funds.KOID.stats.shared_bp, x.funds.BOTZ.stats.shared_bp, pair.overlap_bp].map(formatBp)), `${tag}: totals row ${totals.join(' / ')}`);
    for (const f of FUNDS) {
      const card = await text(p, `#etf-fund-${f.toLowerCase()}`);
      const s = x.funds[f].stats;
      check([`${s.rows} rows · ${s.equity_rows} equity`, formatBp(s.weight_bp), formatBp(s.equity_bp), formatBp(s.top_five_bp), `${s.classified_rows} of ${s.equity_rows}`].every((v) => card.includes(v)), `${tag}: ${f} card figures`);
      const cats = await p.$$eval(`#etf-fund-${f.toLowerCase()} .etf-cats tbody tr`, (rs) => rs.map((r) => r.querySelector('td.num').textContent));
      check(JSON.stringify(cats) === JSON.stringify(x.categories.map((c) => formatBp(x.funds[f].category_bp[c.id]))), `${tag}: ${f} seven category weights`);
    }
    if (js) {
      // One fixed scale in both cards: each fill is bp / 10000 of its track (within a pixel).
      const bars = await p.$$eval('.etf-fund .etf-bar-fill', (fs) => fs.map((f) => ({ bp: Number(f.dataset.bp), fill: f.getBoundingClientRect().width, track: f.parentElement.getBoundingClientRect().width })));
      check(bars.length === 14 && bars.every((b) => Math.abs(b.fill - (b.track * b.bp) / 10000) <= 1), `${tag}: 14 bars drawn at bp / 10000 of the same 0–100% scale`);
      check(await p.locator('.etf-scale').count() === 2 && (await p.locator('.etf-scale').first().innerText()).startsWith('Bar scale: 0–100%'), `${tag}: scale labelled in both cards`);
    }
    const cov = await p.$$eval('table.etf-cov tr', (rs) => rs.map((r) => [...r.querySelectorAll('td')].map((c) => c.textContent)).filter((r) => r.length));
    check(JSON.stringify(cov) === JSON.stringify(['shared_bp', 'unshared_equity_bp', 'unresolved_equity_bp', 'excluded_bp', 'derivative_bp', 'weight_bp'].map((k) => FUNDS.map((f) => formatBp(x.funds[f].stats[k])))), `${tag}: coverage table`);
    check(await p.locator('.etf-top li').count() === 10, `${tag}: five largest per fund`);
    check(!(await p.locator('details.etf-sources').evaluate((d) => d.open)) && await p.locator('details.etf-sources summary').isVisible(), `${tag}: classification sources closed by default`);
    if (!js) {
      // Without JavaScript: the seven categories with their weights are in each card, and the native disclosure opens
      // to every classification source, under its category, with an https link.
      const cats = await p.$$eval('.etf-fund .etf-cats tbody th', (ts) => ts.map((t) => t.textContent));
      check(JSON.stringify(cats) === JSON.stringify([...x.categories.map((c) => c.label), ...x.categories.map((c) => c.label)]), `${tag}: the seven categories in both cards without JavaScript`);
      check(JSON.stringify(await p.$$eval('.etf-defs dt', (ds) => ds.map((d) => d.textContent))) === JSON.stringify(x.categories.map((c) => c.label)), `${tag}: the seven category definitions`);
      await p.click('details.etf-sources summary');
      const src = await p.$$eval('details.etf-sources ul.etf-src li', (ls) => ls.map((l) => ({ label: l.querySelector('.etf-tk').textContent, href: l.querySelector('a').getAttribute('href'), seen: l.getBoundingClientRect().height > 0 })));
      check(src.length === x.classification_sources.length && src.every((r) => r.seen && r.href.startsWith('https://')) && x.classification_sources.every((c) => src.some((r) => r.label === c.label && r.href === c.url)), `${tag}: ${src.length} sources open and linked without JavaScript`);
      await p.click('details.etf-sources summary');
    }
    const hrefs = await p.$$eval('#etf-comparator a[href]', (as) => as.map((a) => a.getAttribute('href')));
    const external = hrefs.filter((h) => !h.startsWith('/'));
    check(external.length === 2 * 2 + x.classification_sources.length + 1 && external.every((h) => h.startsWith('https://')), `${tag}: ${external.length} source and portfolio links, all https`);
    check(hrefs.filter((h) => h.startsWith('/')).every((h) => /^\/companies\/[a-z0-9-]+\/#etf-holdings$/.test(h)), `${tag}: internal links go to company profiles`);
    check(await p.locator('section#funding-history').count() === 1 && await p.locator('section#humanoid-exposure, #comparator').count() >= 1 && await p.locator('#inv-companies th', { hasText: 'ETF membership' }).count() === 1, `${tag}: the other Investment sections and the legacy ETF membership column remain`);
    if (shots && js && width !== 320) await p.addStyleTag({ content: '.top{position:static!important}' }).then(() => p.locator('#etf-comparator').screenshot({ path: `${shots}/investment-etf-comparator-${width}.png` }));
    await ctx.close();
  }
}

// 2. Keyboard and small screens, at the three widths: Tab reaches every link, scroll region and the sources summary in
// order; the scroll regions take the keyboard (at 320 and 390 the shared table scrolls with ArrowRight until the KOID,
// BOTZ and minimum weights have come into view); the native disclosure opens and closes by keyboard; each weight cell
// sits under its own column header; and the page declares the mobile viewport.
for (const width of [320, 390, 1280]) {
  const tag = `${width} keyboard`;
  const ctx = await context(width);
  const { p } = await open(ctx, '/investment/');
  check(/width=device-width/.test(await p.getAttribute('meta[name="viewport"]', 'content') ?? ''), `${tag}: mobile viewport meta`);
  await p.focus('nav.jump a[href="#etf-comparator"]');
  await p.keyboard.press('Enter');
  check(new URL(p.url()).hash === '#etf-comparator', `${tag}: the navigation link leads to the section`);
  const expected = await p.$$eval('#etf-comparator a[href], #etf-comparator summary, #etf-comparator [tabindex="0"]', (es) => es.filter((e) => !e.closest('details:not([open])') || e.tagName === 'SUMMARY').map((e) => e.outerHTML.slice(0, 160)));
  await p.focus('#etf-comparator .etf-links a');
  const seen = [await p.evaluate(() => document.activeElement.outerHTML.slice(0, 160))];
  for (let i = 0; i < expected.length - 1; i++) { await p.keyboard.press('Tab'); seen.push(await p.evaluate(() => document.activeElement.outerHTML.slice(0, 160))); }
  check(JSON.stringify(seen) === JSON.stringify(expected), `${tag}: Tab reaches the ${expected.length} links, scroll regions and the summary in order`);
  // Scroll regions: focusable, named by their caption, with a visible focus outline.
  const regions = await p.$$eval('#etf-comparator .scroll', (ds) => ds.map((d) => ({ tab: d.getAttribute('tabindex'), role: d.getAttribute('role'), name: document.getElementById(d.getAttribute('aria-labelledby') ?? '')?.tagName ?? null })));
  check(regions.length === 2 && regions.every((r) => r.tab === '0' && r.role === 'region' && r.name === 'CAPTION'), `${tag}: ${regions.length} scroll wrappers are focusable regions named by their captions`);
  await p.focus('#etf-comparator .scroll:has(> table.etf-cov)');
  await p.keyboard.press('Tab');
  const onShared = await p.evaluate(() => document.activeElement.matches('.scroll:has(> table.etf-shared)'));
  check(onShared, `${tag}: Tab moves from the coverage table to the shared holdings region`);
  const outline = await p.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; });
  check(outline, `${tag}: the focused region shows its outline`);
  const scrollable = await p.$eval('.scroll:has(> table.etf-shared)', (d) => d.scrollWidth > d.clientWidth);
  if (width < 1000) {
    check(scrollable, `${tag}: the shared table scrolls inside its region`);
    const inView = () => p.$eval('.scroll:has(> table.etf-shared)', (d) => {
      const box = d.getBoundingClientRect();
      return [...d.querySelectorAll('tbody tr:first-child td.num')].map((c) => { const r = c.getBoundingClientRect(); return r.left >= box.left - 1 && r.right <= box.right + 1; });
    });
    const start = await p.$eval('.scroll:has(> table.etf-shared)', (d) => d.scrollLeft);
    const came = [false, false, false];
    let last = start;
    for (let i = 0; i < 80; i++) {
      await p.keyboard.press('ArrowRight');
      (await inView()).forEach((v, k) => { if (v) came[k] = true; });
      const now = await p.$eval('.scroll:has(> table.etf-shared)', (d) => d.scrollLeft);
      if (came.every(Boolean) && now === last) break;
      last = now;
    }
    const end = await p.$eval('.scroll:has(> table.etf-shared)', (d) => d.scrollLeft);
    check(end > start, `${tag}: ArrowRight scrolls the shared table (scrollLeft ${start} → ${end})`);
    check(came.every(Boolean), `${tag}: the KOID, BOTZ and minimum weight cells come into view (${came.join(', ')})`);
    await p.keyboard.press('Home');
  }
  // Every weight cell sits under its own column header; every row has its row header.
  const headers = await p.$$eval('#etf-comparator table', (ts) => ts.map((t) => {
    const cols = [...t.tHead.rows[0].cells];
    const scoped = cols.every((c) => c.getAttribute('scope') === 'col');
    return { cls: t.className, scoped, rows: [...t.tBodies[0].rows].map((r) => ({ head: r.cells[0].tagName === 'TH' && r.cells[0].getAttribute('scope') === 'row', nums: [...r.cells].filter((c) => c.classList.contains('num')).map((c) => cols[c.cellIndex].textContent.trim()) })) };
  }));
  const want = { 'etf-cats': ['Weight'], 'dir etf-cov': ['KOID', 'BOTZ'], 'dir etf-shared': ['KOID weight', 'BOTZ weight', 'Minimum'] };
  check(headers.length === 4 && headers.every((h) => h.scoped && h.rows.every((r) => r.head && JSON.stringify(r.nums) === JSON.stringify(want[h.cls]))), `${tag}: each weight cell under its column header (${headers.map((h) => `${h.cls}: ${h.rows.length} rows`).join('; ')})`);
  // The native disclosure, by keyboard.
  await p.focus('details.etf-sources summary');
  check(await p.evaluate(() => document.activeElement.tagName) === 'SUMMARY', `${tag}: focus on the classification sources`);
  await p.keyboard.press('Enter');
  check(await p.locator('details.etf-sources').evaluate((d) => d.open), `${tag}: Enter opens the classification sources`);
  await p.keyboard.press('Tab');
  check(await p.evaluate(() => document.activeElement.closest('details.etf-sources') !== null && document.activeElement.tagName === 'A'), `${tag}: Tab reaches the first source link`);
  check(await p.locator('details.etf-sources ul.etf-src li').count() === x.classification_sources.length && await p.locator('details.etf-sources ul.etf-src li').first().isVisible(), `${tag}: ${x.classification_sources.length} labelled sources visible when open`);
  check(await overflow(p) <= 0, `${tag}: no overflow with the sources open`);
  await p.focus('details.etf-sources summary');
  await p.keyboard.press('Space');
  check(!(await p.locator('details.etf-sources').evaluate((d) => d.open)), `${tag}: Space closes them again`);
  await p.keyboard.press('Enter');
  await p.keyboard.press('Enter');
  check(!(await p.locator('details.etf-sources').evaluate((d) => d.open)), `${tag}: Enter opens and closes them again`);
  const ring = await p.evaluate(() => { const a = document.querySelector('#etf-shared a'); a.focus(); const s = getComputedStyle(a); return s.outlineStyle !== 'none' || s.boxShadow !== 'none'; });
  check(ring, `${tag}: a focused link in the table shows a focus indicator`);
  await ctx.close();
}

// 3. Profiles: both weights, KOID only, BOTZ only; with and without JavaScript, at the three widths.
for (const [slug, key] of PROFILES) {
  const w = x.profile_weights[key];
  for (const width of [320, 390, 1280]) {
    for (const js of [true, false]) {
      const ctx = await context(width, js);
      const { p, errors, status } = await open(ctx, `/companies/${slug}/#etf-holdings`);
      const tag = `${width} /companies/${slug}/${js ? '' : ' no-JS'}`;
      check(status === 200, `${tag}: 200`);
      check(await overflow(p) <= 0, `${tag}: no horizontal overflow (${await overflow(p)}px)`);
      check(errors.length === 0, `${tag}: no JavaScript errors ${errors.join('; ')}`);
      check((await p.locator('#etf-holdings h2').textContent()) === 'ETF holdings (2 Dec 2026)', `${tag}: heading`);
      check(await p.locator('nav.jump a[href="#etf-holdings"]').count() === 1, `${tag}: jump link`);
      const cells = await p.$$eval('#etf-holdings tbody tr', (rs) => rs.map((r) => r.querySelector('td.num').innerText.replace(/\s+/g, ' ').trim()));
      const want = FUNDS.map((f) => (w[f] === null ? `— ${NO_POSITION(x)}` : formatBp(w[f])));
      check(JSON.stringify(cells) === JSON.stringify(want), `${tag}: weights ${cells.join(' | ')}`);
      const hrefs = await p.$$eval('#etf-holdings a[href]', (as) => as.map((a) => a.getAttribute('href')));
      check(FUNDS.every((f) => hrefs.includes(x.funds[f].holdings_url)) && hrefs.filter((h) => !h.startsWith('/')).every((h) => h.startsWith('https://')) && hrefs.includes('/investment/#etf-comparator'), `${tag}: dated portfolios (https) and the comparator link`);
      check((await text(p, '#etf-holdings')).includes('separate, older list'), `${tag}: legacy tags note`);
      if (shots && js && width === 390 && slug === 'unitree') await p.addStyleTag({ content: '.top{position:static!important}' }).then(() => p.locator('#etf-holdings').screenshot({ path: `${shots}/profile-${slug}-etf-holdings-${width}.png` }));
      await ctx.close();
    }
  }
}

await browser.close();
if (server) server.close();
const failed = results.filter(([ok]) => !ok);
console.log(`${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
console.log('ETF Holdings & Overlap check passed: section and navigation link, totals and 17 shared rows equal the data, no JavaScript, keyboard access to links and sources, https links, 320, 390 and 1280 px without overflow on /investment/ and three profiles.');
