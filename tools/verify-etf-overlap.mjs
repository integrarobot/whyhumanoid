// Real-browser check of ETF Holdings & Overlap (/investment/#etf-comparator, the dated two-fund archive and the
// #etf-holdings section of company profiles), locally or in production.
//   node tools/verify-etf-overlap.mjs                          serves this checkout on 127.0.0.1
//   node tools/verify-etf-overlap.mjs --base https://whyhumanoid.com [--shots <dir>]
//   node tools/verify-etf-overlap.mjs --fixtures [--shots <dir>]   the four-fund view, from an in-memory build of the
//     synthetic snapshot in tools/fixtures/etf-overlap/site (ETF_OVERLAP_DIR); nothing is written to the checkout
//   node tools/verify-etf-overlap.mjs --history [--shots <dir>]    the same with the synthetic dated cuts of
//     tools/fixtures/etf-overlap/history: the date list, the change since the previous cut, every dated page under
//     /investment/etf-overlap/four-funds/<date>/ (the 2026-12-02 one beside the two-fund archive of that date), the
//     history page, each cut's JSON against its listed SHA-256, and the links followed without JavaScript; and its
//     synthetic exact-date groups (tools/fixtures/etf-overlap/history/groups, from two funds to all seven of the
//     register): their links on /investment/ and the history page, every group page with its funds' stated date, each
//     pair once chosen, its explicit pending classification and its JSON
// The pair selector on every page: no pair figure, pair section or matrix in the page or its accessibility tree until
// two different funds are chosen; two labelled selectors (every registered fund on /investment/ and the history, the
// page's own funds elsewhere); each pair from its newest verified date on /investment/ (a weekly cut, then a group, then
// the two-fund archive at one date), with its source date, the two issuer sources, the shared securities and the weight
// by role of both funds; a pair without a verified shared date says so; the same fund twice shows nothing; the status
// line announces the result; the keyboard chooses a pair; an older #etf-pair-<a>-<b> link only scrolls to the blank
// selector and chooses nothing; without JavaScript a
// note and the fund directory replace the selectors.
// With a four-fund snapshot listed (data/investment/etf-overlap/index.json, or the fixture): the four cards, the
// pairs, the citations with their funds, keyboard order and three profiles on the four-fund weights; the two-fund
// checks below then run on the dated archive page. Without one, the two-fund checks run on /investment/.
// Two-fund checks: the section and its link in the page navigation; the category bars on one 0–100% scale; the totals shown equal the data; all 17 shared rows with
// their minimums; the same page without JavaScript; keyboard access to every link and to the classification sources;
// every source and portfolio link is https; and no horizontal overflow at 320, 390 and 1280 px on /investment/ and on
// three profiles (both weights, KOID only, BOTZ only). Requests to other hosts are blocked. With --shots, the sticky
// page header is unpinned for the section screenshots (deviceScaleFactor 2) so it does not cover their first lines.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORY_IDS, FUNDS, formatBp } from './etf-overlap.mjs';
import { NO_POSITION, etfPairSources, longDate, precisionText, shortDate } from './etf-overlap-view.mjs';
import { FUNDS4, FUND_REGISTRY, REGISTRY_ORDER, etf2Dir, formatExactU, formatU, readActiveEtf2 } from './etf-overlap-schema2.mjs';
import { HISTORY_PATH, cutChange, cutPath, readHistory } from './etf-overlap-history.mjs';
import { groupPath, groupsDirOf, readGroups } from './etf-overlap-groups.mjs';
import { createHash } from 'node:crypto';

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
// --fixtures: build every page in memory with the synthetic four-fund snapshot listed, and serve those pages over the
// checkout (assets and everything else from disk).
// --history: the same in-memory build with the synthetic dated cuts of tools/fixtures/etf-overlap/history (2026-12-01,
// 2026-12-02 and 2026-12-09), for the date list, the change since the previous cut, every dated page and the history.
const history = process.argv.includes('--history');
const fixtures = process.argv.includes('--fixtures') || history;
if (fixtures && base) throw new Error('--fixtures serves an in-memory build of this checkout; it cannot be combined with --base');
const ARCHIVE = `/investment/etf-overlap/${x.as_of}/`;
const PROFILES4 = [['tesla', 'NASDAQ:TSLA'], ['unitree', 'SHA:688836'], ['intuitive-surgical', 'NASDAQ:ISRG']];
let built = null;
let four = null;
if (fixtures) {
  process.env.ETF_OVERLAP_DIR = history ? 'tools/fixtures/etf-overlap/history' : 'tools/fixtures/etf-overlap/site';
  four = readActiveEtf2();
  built = (await import('./build-pages.mjs')).buildPages().files;
} else four = readActiveEtf2();
// The dated four-fund cuts (newest last) and their pages: the comparator links each of them and the history page.
const CUTS = four ? readHistory(etf2Dir()) : [];
const CUT_PATHS = new Set(CUTS.map((c) => cutPath(c.as_of)));
// The exact-date groups (none until a group is listed) and their pages.
const GROUPS = four ? readGroups(groupsDirOf(etf2Dir())) : [];
const GROUP_PATHS = new Set(GROUPS.map((g) => groupPath(g.as_of, g.group_id)));
// Where the two-fund snapshot is shown: its dated archive once a four-fund snapshot is current, else /investment/.
const S1 = four ? ARCHIVE : '/investment/';
if (!base) {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
  server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const mem = built?.get(`${path.slice(1)}${path.endsWith('/') ? 'index.html' : ''}`);
    if (mem !== undefined) { res.writeHead(200, { 'content-type': types[extname(path.endsWith('/') ? 'index.html' : path)] ?? 'text/html; charset=utf-8' }); res.end(mem); return; }
    let p = join(root, path);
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
// The pair selector. A pair's figures wait in an inert <template> until two different funds are chosen, so the DOM
// queries below (which never see template content) find no pair figure, no pair section and no matrix before a choice.
const pairFigures = (p) => p.$$eval('[data-overlap-u], [data-overlap-bp], .etf-pair:not(.etf-pair-none), #etf-matrix', (es) => es.length);
const keyOf = (a, b) => `${a}-${b}`.toLowerCase();
const overlapUOf = (src) => (src.kind === 'archive' ? src.q.overlap_bp * 1000 : src.q.overlap_u);
async function pick(p, a, b) {
  await p.selectOption('#etf-selector-a', a.toLowerCase());
  await p.selectOption('#etf-selector-b', b.toLowerCase());
  return p.evaluate(() => {
    const r = document.querySelector('.etf-sel-result');
    const fig = r.querySelector('[data-overlap-u], [data-overlap-bp]');
    return { status: document.querySelector('.etf-sel-status').textContent, h: r.querySelector('h4')?.textContent ?? null, u: fig ? Number(fig.dataset.overlapU ?? Number(fig.dataset.overlapBp) * 1000) : null, hash: location.hash, sections: r.querySelectorAll('section').length };
  });
}
// The state before any choice: with JavaScript the two labelled selectors (blank) and the status line; without it the
// note that replaces them. Neither shows a pair figure, in the page or in its accessibility tree.
async function blankState(p, js, tag, funds, names = FUND_REGISTRY) {
  check(await pairFigures(p) === 0, `${tag}: no pair figure, pair section or matrix before a choice`);
  const aria = await p.locator('#etf-selector').ariaSnapshot();
  check(!/Weighted overlap|\d\.\d\d%/.test(aria), `${tag}: no pair figure in the accessibility tree of the selector`);
  if (js) {
    const st = await p.evaluate(() => ({ form: !document.querySelector('.etf-sel-form').hidden, nojs: document.querySelector('.etf-sel-nojs').hidden, a: document.querySelector('#etf-selector-a').value, b: document.querySelector('#etf-selector-b').value, la: document.querySelector('label[for="etf-selector-a"]')?.textContent, lb: document.querySelector('label[for="etf-selector-b"]')?.textContent, opts: [...document.querySelector('#etf-selector-a').options].map((o) => o.textContent), optsB: [...document.querySelector('#etf-selector-b').options].map((o) => o.textContent), status: document.querySelector('.etf-sel-status').textContent, role: document.querySelector('.etf-sel-status').getAttribute('role'), empty: document.querySelector('.etf-sel-result').childElementCount === 0 }));
    const want = ['Choose a fund', ...funds.map((f) => `${f}, ${names[f].name}`)];
    check(st.form && st.nojs && st.a === '' && st.b === '' && st.empty, `${tag}: both selectors blank, nothing shown`);
    check(st.la === 'First fund' && st.lb === 'Second fund' && JSON.stringify(st.opts) === JSON.stringify(want) && JSON.stringify(st.optsB) === JSON.stringify(want), `${tag}: two labelled selectors, ${funds.length} funds by ticker and name`);
    check(st.status === 'Choose two different funds to compare them.' && st.role === 'status', `${tag}: the status line asks for two funds`);
  } else {
    check(!(await p.locator('.etf-sel-form').isVisible()) && await p.locator('.etf-sel-nojs').isVisible(), `${tag}: without JavaScript the selectors are hidden and a note says where the figures are`);
  }
}

async function finish(message) {
  await browser.close();
  if (server) server.close();
  const failed = results.filter(([ok]) => !ok);
  console.log(`${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exit(1);
  console.log(message);
  process.exit(0);
}

// 0. Four funds: the listed snapshot (committed, or with --fixtures the in-memory build of the synthetic one).
// Every verified source of every pair, newest first: the Investment page shows each pair from its first source.
const LANDING = four ? etfPairSources({ archive: { path: ARCHIVE, x }, cuts: CUTS, groups: GROUPS }) : new Map();
const DATED = new Set([ARCHIVE, ...CUT_PATHS, ...GROUP_PATHS]);
const knownHref = (h) => h.startsWith('https://') || h.startsWith('#etf-') || /^\/companies\/[a-z0-9-]+\/(#etf-holdings)?$/.test(h) || h === HISTORY_PATH || h === '/investment/#etf-comparator'
  || DATED.has(h.replace(/#etf-pair-[a-z]+-[a-z]+$/, '')) || /^\/(data\/investment\/etf-overlap|tools\/fixtures\/etf-overlap)\/[a-z0-9/-]+\.json$/.test(h);
if (four) {
  const y = four.x;
  for (const width of [320, 390, 1280]) {
    for (const js of [true, false]) {
      const ctx = await context(width, js);
      const { p, errors, status } = await open(ctx, '/investment/#etf-comparator');
      const tag = `${width} four funds${js ? '' : ' no-JS'}`;
      check(status === 200, `${tag}: 200`);
      check(await overflow(p) <= 0, `${tag}: no horizontal overflow (${await overflow(p)}px)`);
      check(errors.length === 0, `${tag}: no JavaScript errors ${errors.join('; ')}`);
      check((await p.locator('#etf-comparator h2').textContent()) === 'ETF Holdings & Overlap (KOID, BOTZ, ROBO and RBOT)', `${tag}: title names the four funds`);
      check(await p.locator('nav.jump a[href="#etf-comparator"]').count() === 1, `${tag}: link in the page navigation`);
      check(await p.locator(`.etf-archive-link a[href="${ARCHIVE}"]`).count() === 1, `${tag}: link to the dated two-fund archive`);
      for (const f of FUNDS4) {
        const card = await text(p, `#etf-fund-${f.toLowerCase()}`);
        const s = y.funds[f].stats;
        check(card.includes(precisionText(y.funds[f].published_decimals)) && card.includes(`${s.rows} rows · ${s.equity_rows} equity · ${s.non_equity_rows} other lines`) && card.includes(formatU(s.weight_u)), `${tag}: ${f} card, precision and totals`);
        // ROBO's issuer page is also its dated portfolio: one "Full portfolio" link per card, whatever the address.
        check(await p.locator(`#etf-fund-${f.toLowerCase()} a[href="${y.funds[f].holdings_url}"]`, { hasText: 'Full portfolio' }).count() === 1, `${tag}: ${f} dated portfolio link`);
        const cats = await p.$$eval(`#etf-fund-${f.toLowerCase()} .etf-cats tbody td.num`, (cs) => cs.map((c) => c.textContent));
        check(JSON.stringify(cats) === JSON.stringify(CATEGORY_IDS.map((k) => formatU(y.funds[f].category_u[k]))), `${tag}: ${f} seven category totals`);
      }
      // The selector of every registered fund: blank at first, then each pair from its newest verified date.
      await blankState(p, js, tag, REGISTRY_ORDER);
      if (!js) check(await p.locator('#etf-directory tbody tr').count() === REGISTRY_ORDER.length && await pairFigures(p) === 0, `${tag}: the fund directory lists the ${REGISTRY_ORDER.length} registered funds, without pair figures`);
      if (js) {
        for (const [key, srcs] of LANDING) {
          const [fa, fb] = key.split('-');
          const got = await pick(p, fa, fb);
          const src = srcs[0];
          check(got.u === overlapUOf(src) && got.h.includes(longDate(src.as_of)) && got.status.startsWith(`Showing ${got.h}.`) && !got.hash.startsWith('#etf-pair-'), `${tag}: ${key.toUpperCase()} from ${src.as_of} (${src.kind}), ${formatU(overlapUOf(src))}`);
          if (src.kind !== 'archive') {
            const rows = await p.$$eval('.etf-sel-result table.etf-shared tbody tr', (rs) => rs.map((r) => ({ isin: r.dataset.isin, cells: [...r.querySelectorAll('td.num')].map((c) => c.textContent) })));
            const [qa, qb] = src.q.funds;
            check(JSON.stringify(rows) === JSON.stringify(src.q.shared.map((r) => ({ isin: r.isin, cells: [r.weights_u[qa], r.weights_u[qb], r.min_u].map((u) => formatExactU(u)) }))), `${tag}: ${key.toUpperCase()} ${rows.length} shared securities`);
            const cats = await p.$$eval('.etf-sel-result table.etf-pair-cats tbody tr', (rs) => rs.map((r) => [...r.querySelectorAll('td.num')].map((c) => c.textContent)));
            check(JSON.stringify(cats) === JSON.stringify(CATEGORY_IDS.map((k) => [qa, qb].map((f) => formatU(src.x.funds[f].category_u[k])))), `${tag}: ${key.toUpperCase()} weight by role of both funds`);
            check(await p.locator('.etf-sel-result .etf-pair-src li').count() === 2 && await p.locator('.etf-sel-result .etf-pair-date').count() === 1, `${tag}: ${key.toUpperCase()} its source date and the two issuer sources`);
          }
          check(await overflow(p) <= 0, `${tag}: ${key.toUpperCase()} no horizontal overflow (${await overflow(p)}px)`);
        }
        const missing = REGISTRY_ORDER.flatMap((fa, i) => REGISTRY_ORDER.slice(i + 1).map((fb) => [fa, fb])).find(([fa, fb]) => !LANDING.has(keyOf(fa, fb)));
        if (missing) {
          const got = await pick(p, ...missing);
          check(got.u === null && got.h === `${missing[0]} and ${missing[1]}: no verified shared date` && got.status.includes('no holdings date is verified for both of them') && await pairFigures(p) === 0, `${tag}: ${missing.join('/')} says there is no verified shared date, with no figure`);
        }
        const same = await pick(p, 'KOID', 'KOID');
        check(same.u === null && same.status === 'Choose two different funds: the same fund is selected twice.' && same.sections === 0, `${tag}: the same fund twice shows nothing`);
        await pick(p, 'ROBO', 'RBOT');
        // The narrow-screen rule of pages.css that hides a table's fourth column must not hide ROBO or the identifiers.
        check(await p.$$eval('.etf-catcmp td, .etf-sel-result .etf-pair .etf-ids', (es) => es.every((e) => e.getBoundingClientRect().width > 0)), `${tag}: every fund column and every identifier cell is rendered`);
      }
      const hrefs = await p.$$eval('#etf-comparator a[href]', (as) => as.map((a) => a.getAttribute('href')));
      check(hrefs.every(knownHref), `${tag}: ${hrefs.length} links: https sources, in-page anchors, profiles, the archive, the dated cuts, their history, the exact-date groups and their data`);
      if (shots && js && width !== 320) await p.addStyleTag({ content: '.top{position:static!important}' }).then(async () => { await p.locator('#etf-comparator').screenshot({ path: `${shots}/four-funds-comparator-${width}.png` }); await p.locator('#etf-selector').screenshot({ path: `${shots}/selector-robo-rbot-${width}.png` }); });
      if (shots && js && width === 320) await p.addStyleTag({ content: '.top{position:static!important}' }).then(() => p.locator('#etf-selector').screenshot({ path: `${shots}/selector-robo-rbot-320.png` }));
      // Citations with fund membership: in the HTML, under the native disclosure, readable once open (no script needed).
      await p.click('details.etf-sources summary');
      const items = await p.$$eval('details.etf-sources ul.etf-src li', (ls) => ls.map((l) => { const r = l.getBoundingClientRect(); return { key: l.dataset.key, funds: l.dataset.funds, held: l.querySelector('.etf-held')?.textContent, href: l.querySelector('.etf-cite a')?.getAttribute('href'), cite: l.querySelector('.etf-cite')?.textContent, h: r.height, left: r.left, right: r.right, font: parseFloat(getComputedStyle(l.querySelector('.etf-held')).fontSize) }; }));
      const cites = y.classification_sources;
      const byKey = new Map(items.map((i) => [i.key, i]));
      check(items.length === cites.length && cites.every((c) => { const i = byKey.get(c.isin ?? `FIGI ${c.figi}`); return i && i.funds === c.funds.join(' ') && i.held === `Held by ${c.funds.join(', ')}` && i.href === c.url && (c.locator === null || i.cite.endsWith(`, ${c.locator}`)); }), `${tag}: ${items.length} citations, each with its category list, funds and locator`);
      check(items.every((i) => i.h > 0 && i.left >= -0.5 && i.right <= width + 0.5 && i.font >= 12), `${tag}: every citation visible inside the viewport, text at least 12 px`);
      check(await overflow(p) <= 0, `${tag}: no horizontal overflow with the citations open (${await overflow(p)}px)`);
      if (shots && js && width === 390) {
        await p.addStyleTag({ content: '.top{position:static!important}' });
        await p.locator('#etf-classification ul.etf-src').first().screenshot({ path: `${shots}/four-funds-citations-390.png` });
      }
      await p.click('details.etf-sources summary');
      await ctx.close();
    }
  }
  // Keyboard: Tab order through the section, the selectors among them; the arrow keys choose a pair and the status line
  // announces it; a link to #etf-pair-<a>-<b> opens with that pair chosen; a pair table scrolls from the keyboard.
  const FOCUSABLE = '#etf-comparator a[href], #etf-comparator summary, #etf-comparator [tabindex="0"], #etf-comparator select';
  for (const width of [320, 390, 1280]) {
    const tag = `${width} four funds keyboard`;
    const ctx = await context(width);
    const { p } = await open(ctx, '/investment/');
    const expected = await p.$$eval(FOCUSABLE, (es) => es.filter((e) => !e.closest('details:not([open])') || e.tagName === 'SUMMARY').map((e) => e.outerHTML.slice(0, 160)));
    await p.focus('#etf-comparator a');
    const seen = [await p.evaluate(() => document.activeElement.outerHTML.slice(0, 160))];
    for (let i = 0; i < expected.length - 1; i++) { await p.keyboard.press('Tab'); seen.push(await p.evaluate(() => document.activeElement.outerHTML.slice(0, 160))); }
    check(JSON.stringify(seen) === JSON.stringify(expected) && expected.filter((e) => e.startsWith('<select')).length === 2, `${tag}: Tab reaches the ${expected.length} links, selectors, regions and summary in document order`);
    const regions = await p.$$eval('#etf-comparator .scroll', (ds) => ds.map((d) => ({ tab: d.getAttribute('tabindex'), role: d.getAttribute('role'), name: document.getElementById(d.getAttribute('aria-labelledby') ?? '')?.tagName ?? null })));
    check(regions.length === 2 + (CUTS.length > 1 ? 1 : 0) && regions.every((r) => r.tab === '0' && r.role === 'region' && r.name === 'CAPTION'), `${tag}: ${regions.length} scroll regions before a choice (weight by role, fund directory${CUTS.length > 1 ? ', the change by role' : ''}) named by their captions`);
    // Choose KOID, then RBOT, with the keyboard only.
    await p.focus('#etf-selector-a');
    await p.keyboard.press('ArrowDown');
    check(await p.$eval('#etf-selector-a', (e) => e.value) === 'koid' && (await text(p, '.etf-sel-status')) === 'Choose a second fund to compare.', `${tag}: ArrowDown chooses KOID; the status line asks for a second fund`);
    await p.keyboard.press('Tab');
    check(await p.evaluate(() => document.activeElement.id) === 'etf-selector-b', `${tag}: Tab moves to the second selector`);
    for (let i = 0; i < REGISTRY_ORDER.indexOf('RBOT') + 1; i++) await p.keyboard.press('ArrowDown');
    const koidRbot = LANDING.get('koid-rbot')[0];
    const shown = await p.evaluate(() => ({ u: Number(document.querySelector('.etf-sel-result [data-overlap-u]')?.dataset.overlapU), status: document.querySelector('.etf-sel-status').textContent }));
    check(await p.$eval('#etf-selector-b', (e) => e.value) === 'rbot' && shown.u === overlapUOf(koidRbot) && shown.status.includes(`Weighted overlap: ${formatU(overlapUOf(koidRbot))}`), `${tag}: the keyboard chooses KOID and RBOT; the status line announces ${formatU(overlapUOf(koidRbot))}`);
    const outlineSel = await p.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; });
    check(outlineSel, `${tag}: the focused selector shows its outline`);
    // An older link that names a pair only brings the selector into view: both choices blank, nothing shown, whether
    // the page opens on it or the address changes to it.
    const legacy = (pg) => pg.evaluate(() => ({ a: document.querySelector('#etf-selector-a').value, b: document.querySelector('#etf-selector-b').value, top: document.querySelector('#etf-selector').getBoundingClientRect().top, empty: document.querySelector('.etf-sel-result').childElementCount === 0, status: document.querySelector('.etf-sel-status').textContent }));
    const fresh = await ctx.newPage();
    await fresh.goto(`${base}/investment/#etf-pair-robo-rbot`, { waitUntil: 'load' });
    const onLoad = await legacy(fresh);
    check(onLoad.a === '' && onLoad.b === '' && onLoad.empty && await pairFigures(fresh) === 0 && onLoad.status === 'Choose two different funds to compare them.' && onLoad.top > -2 && onLoad.top < 900, `${tag}: a direct link to #etf-pair-robo-rbot opens at the selector, both choices blank, no comparison`);
    await fresh.close();
    await p.goto(`${base}/investment/#etf-pair-koid-botz`, { waitUntil: 'load' });
    const onChange = await legacy(p);
    check(onChange.a === 'koid' && onChange.b === 'rbot' && onChange.top > -2 && onChange.top < 900 && await p.locator('.etf-sel-result h4').textContent() === `KOID and RBOT, holdings of ${longDate(koidRbot.as_of)}`, `${tag}: a change of address to #etf-pair-koid-botz only scrolls to the selector; the visitor's choice stays`);
    await pick(p, 'ROBO', 'RBOT');
    if (width < 1000) {
      const sel = '.etf-sel-result .scroll:has(> table.etf-shared)';
      await p.focus(sel);
      const start = await p.$eval(sel, (d) => d.scrollLeft);
      for (let i = 0; i < 40; i++) await p.keyboard.press('ArrowRight');
      check(await p.$eval(sel, (d) => d.scrollLeft) > start, `${tag}: ArrowRight scrolls a pair table inside its region`);
      const outline = await p.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; });
      check(outline, `${tag}: the focused region shows its outline`);
    }
    await ctx.close();
  }
  // The dated two-fund archive and the profiles of the four-fund snapshot.
  for (const width of [320, 390, 1280]) {
    for (const js of [true, false]) {
      const ctx = await context(width, js);
      const tag = `${width}${js ? '' : ' no-JS'}`;
      const a = await open(ctx, ARCHIVE);
      check(a.status === 200 && await overflow(a.p) <= 0 && a.errors.length === 0, `${tag} ${ARCHIVE}: 200, no overflow, no errors`);
      await blankState(a.p, js, `${tag} archive`, FUNDS, x.funds);
      if (js) {
        await pick(a.p, 'KOID', 'BOTZ');
        check((await text(a.p, '.etf-headline')) === `Weighted overlap: ${formatBp(pair.overlap_bp)} of net assets, from ${pair.shared.length} shared securities.` && await a.p.locator('#etf-shared tbody tr').count() === pair.shared.length, `${tag} archive: once chosen, ${formatBp(pair.overlap_bp)} and ${pair.shared.length} shared rows as published`);
      }
      check(await a.p.locator('nav.crumbs a[href="/investment/"]').count() === 1 && await a.p.locator('a[href="/investment/#etf-comparator"]').count() >= 1, `${tag} archive: breadcrumb and link back to the comparator`);
      if (shots && js && width === 390) await a.p.addStyleTag({ content: '.top{position:static!important}' }).then(() => a.p.locator('#etf-comparator').screenshot({ path: `${shots}/archive-two-funds-${width}.png` }));
      for (const [slug, key] of PROFILES4) {
        const w = y.profile_weights[key];
        const { p, errors, status } = await open(ctx, `/companies/${slug}/#etf-holdings`);
        check(status === 200 && await overflow(p) <= 0 && errors.length === 0, `${tag} /companies/${slug}/: 200, no overflow, no errors`);
        check((await p.locator('#etf-holdings h2').textContent()) === `ETF holdings (${shortDate(y.as_of)})`, `${tag} ${slug}: heading with the date of the newest cut`);
        if (CUTS.length > 1) check(await p.locator(`#etf-holdings a[href="${HISTORY_PATH}"]`).count() === 1, `${tag} ${slug}: link to the dated history`);
        const cells = await p.$$eval('#etf-holdings tbody tr', (rs) => rs.map((r) => r.querySelector('td.num').innerText.replace(/\s+/g, ' ').trim()));
        check(JSON.stringify(cells) === JSON.stringify(FUNDS4.map((f) => (w[f] === null ? `— ${NO_POSITION(y)}` : formatExactU(w[f])))), `${tag} ${slug}: ${cells.join(' | ')}`);
        if (shots && js && width === 390 && slug === 'unitree') await p.addStyleTag({ content: '.top{position:static!important}' }).then(() => p.locator('#etf-holdings').screenshot({ path: `${shots}/four-funds-profile-${slug}-${width}.png` }));
      }
      await ctx.close();
    }
  }
}

// 0b. The dated cuts: the date list on /investment/, every dated page and the history page, with and without
// JavaScript, at the three widths; the links work without JavaScript; each cut's JSON has its listed SHA-256.
if (four) {
  const newestFirst = [...CUTS].reverse().map((c) => cutPath(c.as_of));
  // A page's own pairs, chosen one by one: the overlap shown and, after the first cut, the change since the previous one.
  const choosePairs = async (p, xx) => { const out = []; for (const q of xx.pairs) { const got = await pick(p, ...q.funds); out.push({ u: got.u, change: await p.$$eval('.etf-sel-result .etf-pair-chg', (cs) => cs.map((c) => Number(c.dataset.changeU))) }); } return out; };
  for (const width of [320, 390, 1280]) {
    for (const js of [true, false]) {
      const ctx = await context(width, js);
      const tag = `${width} dated cuts${js ? '' : ' no-JS'}`;
      const inv = await open(ctx, '/investment/');
      const list = await inv.p.$$eval('#etf-dates ul:not(.etf-groups-list) a', (as) => as.map((a) => ({ href: a.getAttribute('href'), current: a.getAttribute('aria-current') })));
      check(JSON.stringify(list.map((l) => l.href)) === JSON.stringify(newestFirst) && list.every((l) => l.current === null), `${tag} /investment/: ${list.length} dates, newest first, none marked as the current page`);
      check((await text(inv.p, '#etf-dates ul:not(.etf-groups-list) li:first-child')).includes('(newest, shown here)') && await inv.p.locator(`#etf-dates a[href="${HISTORY_PATH}"]`).count() === 1, `${tag} /investment/: newest shown here, link to the history`);
      check(await inv.p.locator('#etf-change').count() === (CUTS.length > 1 ? 1 : 0), `${tag} /investment/: change since the previous cut ${CUTS.length > 1 ? 'shown' : 'absent with a single cut'}`);
      await inv.p.close();
      for (const [i, c] of CUTS.entries()) {
        const path = cutPath(c.as_of);
        const { p, errors, status } = await open(ctx, path);
        check(status === 200 && await overflow(p) <= 0 && errors.length === 0, `${tag} ${path}: 200, no overflow (${await overflow(p)}px), no errors`);
        check((await text(p, 'h1')) === `ETF Holdings & Overlap at the ${longDate(c.as_of)} close` && (await p.locator('#etf-comparator h2').textContent()) === 'ETF Holdings & Overlap (KOID, BOTZ, ROBO and RBOT)', `${tag} ${path}: four-fund title with its close`);
        await blankState(p, js, `${tag} ${path}`, FUNDS4, c.x.funds);
        const chosen = js ? await choosePairs(p, c.x) : null;
        if (js) check(JSON.stringify(chosen.map((r) => r.u)) === JSON.stringify(c.x.pairs.map((q) => q.overlap_u)), `${tag} ${path}: its own six pair overlaps, each once chosen`);
        const cats = await p.$$eval('#etf-fund-koid .etf-cats tbody td.num', (cs) => cs.map((e) => e.textContent));
        check(JSON.stringify(cats) === JSON.stringify(CATEGORY_IDS.map((k) => formatU(c.x.funds.KOID.category_u[k]))), `${tag} ${path}: its own KOID weights by role`);
        const cur = await p.$$eval('#etf-dates a[aria-current="page"]', (as) => as.map((a) => a.getAttribute('href')));
        check(JSON.stringify(cur) === JSON.stringify([path]) && JSON.stringify(await p.$$eval('#etf-dates ul:not(.etf-groups-list) a', (as) => as.map((a) => a.getAttribute('href')))) === JSON.stringify(newestFirst), `${tag} ${path}: every date listed, this one marked as the current page`);
        if (i === 0) check(await p.locator('#etf-change').count() === 0 && (!js || chosen.every((r) => r.change.length === 0)), `${tag} ${path}: no change on the first cut`);
        else {
          const ch = cutChange(CUTS[i - 1].x, c.x);
          check((await p.locator('#etf-change h3').textContent()) === `Change since ${longDate(CUTS[i - 1].as_of)}` && await p.locator('#etf-change [data-change-u]').count() === CATEGORY_IDS.length * FUNDS4.length, `${tag} ${path}: change by role since ${CUTS[i - 1].as_of}, no pair figure`);
          if (js) check(JSON.stringify(chosen.map((r) => r.change)) === JSON.stringify(ch.pairs.map((q) => [q.change_u])), `${tag} ${path}: each pair's exact change since ${CUTS[i - 1].as_of}, shown with the pair`);
        }
        const json = await p.$$eval('article.entity > p.key a', (as) => as.map((a) => a.getAttribute('href')).filter((h) => h.endsWith('.json')));
        const body = json.length === 1 ? await (await ctx.request.get(`${base}${json[0]}`)).body() : null;
        check(body !== null && createHash('sha256').update(body).digest('hex') === c.sha256, `${tag} ${path}: its JSON has the listed SHA-256`);
        if (c.as_of === x.as_of) check((await p.locator('.etf-headline').count()) === 0 && await p.locator('#etf-dates').count() === 1, `${tag} ${path}: a four-fund cut on the date of the two-fund archive keeps its own route`);
        if (shots && js && width === 390 && i === CUTS.length - 1) await p.addStyleTag({ content: '.top{position:static!important}' }).then(async () => { await p.locator('#etf-dates').screenshot({ path: `${shots}/dated-cut-dates-${width}.png` }); if (i > 0) await p.locator('#etf-change').screenshot({ path: `${shots}/dated-cut-change-${width}.png` }); });
        await p.close();
      }
      const h = await open(ctx, HISTORY_PATH);
      check(h.status === 200 && await overflow(h.p) <= 0 && h.errors.length === 0, `${tag} ${HISTORY_PATH}: 200, no overflow (${await overflow(h.p)}px), no errors`);
      await blankState(h.p, js, `${tag} history`, REGISTRY_ORDER);
      if (js) {
        // Each pair of the four funds over time: every weekly cut, newest first, besides its other verified dates.
        for (const q of CUTS.at(-1).x.pairs) {
          await pick(h.p, ...q.funds);
          const rows = await h.p.$$eval('.etf-sel-result table.etf-hist-pairs tbody tr', (rs) => rs.map((r) => ({ as_of: r.dataset.asOf, kind: r.dataset.kind, u: Number(r.querySelector('td[data-overlap-u]').dataset.overlapU) })));
          const srcs = LANDING.get(keyOf(...q.funds));
          check(JSON.stringify(rows) === JSON.stringify(srcs.map((src) => ({ as_of: src.as_of, kind: src.kind, u: overlapUOf(src) }))) && JSON.stringify(rows.filter((r) => r.kind === 'weekly').map((r) => r.u)) === JSON.stringify([...CUTS].reverse().map((c) => c.x.pairs.find((z) => z.funds.join() === q.funds.join()).overlap_u)), `${tag} history: ${q.funds.join('/')} on its ${rows.length} verified dates`);
        }
        check(await overflow(h.p) <= 0, `${tag} history: no overflow with a pair chosen`);
      } else check(await h.p.locator('#etf-directory tbody tr').count() === REGISTRY_ORDER.length, `${tag} history: the fund directory without JavaScript`);
      check(await h.p.locator('details.etf-hist-fund').count() === 4 && JSON.stringify(await h.p.$$eval('#etf-history > ul.etf-hist-list > li > a:first-child', (as) => as.map((a) => a.getAttribute('href')))) === JSON.stringify(newestFirst), `${tag} history: four fund tables and every dated page`);
      check(await h.p.locator(`a[href="${ARCHIVE}"]`).count() >= 1, `${tag} history: link to the two-fund archive`);
      if (shots && js && width === 1280) await h.p.addStyleTag({ content: '.top{position:static!important}' }).then(() => h.p.locator('#etf-history').screenshot({ path: `${shots}/history-${width}.png` }));
      await ctx.close();
    }
  }
  // Without JavaScript: from the comparator to the oldest cut and from the history to the newest, by following links.
  const ctx = await context(390, false);
  const { p } = await open(ctx, '/investment/');
  await p.click(`#etf-dates ul:not(.etf-groups-list) a[href="${newestFirst.at(-1)}"]`);
  check(new URL(p.url()).pathname === newestFirst.at(-1) && await p.locator('#etf-fund-koid').isVisible() && await p.locator('.etf-sel-nojs').isVisible(), `390 no-JS: the oldest date in the comparator opens ${newestFirst.at(-1)}`);
  await p.click(`nav.crumbs a[href="${HISTORY_PATH}"]`);
  check(new URL(p.url()).pathname === HISTORY_PATH, `390 no-JS: the breadcrumb opens the history`);
  await p.click(`ul.etf-hist-list a[href="${newestFirst[0]}"]`);
  check(new URL(p.url()).pathname === newestFirst[0] && await p.locator('#etf-fund-koid').isVisible() && await p.locator('.etf-sel-nojs').isVisible(), `390 no-JS: the history opens the newest cut`);
  await ctx.close();
}

// 0c. The exact-date groups: listed on /investment/ and on the history page, each page at the three widths with and
// without JavaScript, every fund at the group's one date, its own overlaps, a matrix that scrolls inside a focusable
// region on narrow screens, the pending classification stated per fund, links back, and its JSON with the listed SHA-256.
if (GROUPS.length) {
  const fundsList = (fs) => (fs.length <= 1 ? fs.join('') : `${fs.slice(0, -1).join(', ')} and ${fs.at(-1)}`);
  const newest = [...new Set(GROUPS.map((g) => g.as_of))].sort().reverse();
  const order = newest.flatMap((d) => GROUPS.filter((g) => g.as_of === d).map((g) => groupPath(g.as_of, g.group_id)));
  for (const width of [320, 390, 1280]) {
    for (const js of [true, false]) {
      const ctx = await context(width, js);
      const tag = `${width} groups${js ? '' : ' no-JS'}`;
      const inv = await open(ctx, '/investment/');
      check(JSON.stringify(await inv.p.$$eval('#etf-dates ul.etf-groups-list a', (as) => as.map((a) => a.getAttribute('href')))) === JSON.stringify(order), `${tag} /investment/: the ${GROUPS.length} groups listed, newest date first`);
      await inv.p.close();
      const h = await open(ctx, HISTORY_PATH);
      check(JSON.stringify(await h.p.$$eval('#etf-hist-groups li > a:first-child', (as) => as.map((a) => a.getAttribute('href')))) === JSON.stringify(order), `${tag} history: the ${GROUPS.length} groups with their pages`);
      await h.p.close();
      for (const g of GROUPS) {
        const path = groupPath(g.as_of, g.group_id);
        const fs = Object.keys(g.x.funds);
        const { p, errors, status } = await open(ctx, path);
        check(status === 200 && await overflow(p) <= 0 && errors.length === 0, `${tag} ${path}: 200, no overflow (${await overflow(p)}px), no errors`);
        check((await p.locator('#etf-comparator h2').textContent()) === `ETF Holdings & Overlap (${fundsList(fs)})` && (await text(p, 'h1')).includes(longDate(g.as_of)), `${tag} ${path}: title names its ${fs.length} funds and its close`);
        const dates = await p.$$eval('[data-holdings-as-of]', (ds) => ds.map((d) => d.dataset.holdingsAsOf));
        check(dates.length === fs.length && dates.every((d) => d === g.as_of), `${tag} ${path}: every fund card states the one date ${g.as_of}`);
        for (const f of fs) {
          const cats = await p.$$eval(`#etf-fund-${f.toLowerCase()} .etf-cats tbody td.num`, (cs) => cs.map((c) => c.textContent));
          check(JSON.stringify(cats) === JSON.stringify(CATEGORY_IDS.map((k) => formatU(g.x.funds[f].category_u[k]))), `${tag} ${path}: ${f} weight by role`);
        }
        await blankState(p, js, `${tag} ${path}`, fs, g.x.funds);
        if (js) {
          // Every pair of the group, chosen one by one: its overlap at the group's one date, its shared securities in a
          // named, focusable region that fits the page (scrolling sideways when wider), every identifier cell rendered.
          const got = [];
          for (const q of g.x.pairs) {
            const r = await pick(p, ...q.funds);
            got.push(r.u);
            check(r.h === `${q.funds[0]} and ${q.funds[1]}, holdings of ${longDate(g.as_of)}` && r.status.startsWith(`Showing ${r.h}.`), `${tag} ${path}: ${q.funds.join('/')} heading and announcement`);
            const n = await p.locator('.etf-sel-result table.etf-shared tbody tr').count();
            check(n === q.shared.length, `${tag} ${path}: ${q.funds.join('/')} ${n} shared securities`);
            if (q.shared.length) {
              const region = await p.locator('.etf-sel-result table.etf-shared').evaluate((t) => { const r = t.closest('[role=region]'); return r ? { tab: r.getAttribute('tabindex'), label: Boolean(document.getElementById(r.getAttribute('aria-labelledby'))), fits: r.getBoundingClientRect().right <= document.documentElement.clientWidth + 0.5 } : null; });
              check(region && region.tab === '0' && region.label && region.fits, `${tag} ${path}: ${q.funds.join('/')} table in a named, focusable region inside the page`);
            }
            check(await overflow(p) <= 0, `${tag} ${path}: ${q.funds.join('/')} no overflow (${await overflow(p)}px)`);
          }
          check(JSON.stringify(got) === JSON.stringify(g.x.pairs.map((q) => q.overlap_u)) && got.length === fs.length * (fs.length - 1) / 2, `${tag} ${path}: its ${got.length} pair overlaps, each once chosen`);
          check(await p.$$eval('.etf-catcmp td, .etf-sel-result .etf-pair .etf-ids', (es) => es.every((e) => e.getBoundingClientRect().width > 0)), `${tag} ${path}: every fund column and identifier cell is rendered`);
        }
        const pend = await text(p, '#etf-pending');
        check(fs.every((f) => pend.includes(`${f} ${formatU(g.x.funds[f].category_u.unclassified)}`)), `${tag} ${path}: pending classification stated for each fund`);
        check(await p.locator('a[href="/investment/#etf-comparator"]').count() >= 1 && await p.locator(`a[href="${HISTORY_PATH}"]`).count() >= 1 && JSON.stringify(await p.$$eval('#etf-dates a[aria-current="page"]', (as) => as.map((a) => a.getAttribute('href')))) === JSON.stringify([path]), `${tag} ${path}: links back to the comparator and the history, itself marked in the group list`);
        const hrefs = await p.$$eval('#etf-comparator a[href]', (as) => as.map((a) => a.getAttribute('href')));
        check(hrefs.every((u) => knownHref(u) || u === `/${g.file}`), `${tag} ${path}: ${hrefs.length} links, all expected`);
        const body = await (await ctx.request.get(`${base}/${g.file}`)).body();
        check(createHash('sha256').update(body).digest('hex') === g.sha256, `${tag} ${path}: its JSON has the listed SHA-256`);
        if (shots && js && (width === 320 || width === 1280) && fs.length === Math.max(...GROUPS.map((y) => y.funds.length))) await p.addStyleTag({ content: '.top{position:static!important}' }).then(() => p.locator('#etf-selector').screenshot({ path: `${shots}/group-${fs.length}-selector-${width}.png` }));
        if (shots && js && width === 390 && fs.length === 2) await p.addStyleTag({ content: '.top{position:static!important}' }).then(() => p.locator('#etf-comparator').screenshot({ path: `${shots}/group-${g.group_id}-${width}.png` }));
        await p.close();
      }
      await ctx.close();
    }
  }
  // Without JavaScript: from the comparator to a group and back, by following links; the matrix region takes focus.
  const ctx = await context(390, false);
  const { p } = await open(ctx, '/investment/');
  await p.click(`#etf-dates ul.etf-groups-list a[href="${order[0]}"]`);
  check(new URL(p.url()).pathname === order[0] && await p.locator('.etf-sel-nojs').isVisible() && await pairFigures(p) === 0, `390 no-JS: the comparator opens the group ${order[0]}, without pair figures`);
  await p.locator('table.etf-catcmp').evaluate((t) => t.closest('[role=region]').focus());
  check(await p.evaluate(() => document.activeElement?.getAttribute('role') === 'region' && Boolean(document.activeElement.querySelector('table.etf-catcmp'))), '390 no-JS: the weight-by-role region takes keyboard focus');
  await p.click('#etf-dates a[href="/investment/#etf-comparator"]');
  check(new URL(p.url()).pathname === '/investment/', '390 no-JS: the group links back to the comparator');
  await ctx.close();
}

// 1. /investment/ with and without JavaScript, at the three widths.
for (const width of [320, 390, 1280]) {
  for (const js of [true, false]) {
    const ctx = await context(width, js);
    const { p, errors, status } = await open(ctx, `${S1}#etf-comparator`);
    const tag = `${width} ${S1}${js ? '' : ' no-JS'}`;
    check(status === 200, `${tag}: 200`);
    check(await overflow(p) <= 0, `${tag}: no horizontal overflow (${await overflow(p)}px)`);
    check(errors.length === 0, `${tag}: no JavaScript errors ${errors.join('; ')}`);
    check(await p.locator('section#etf-comparator h2').isVisible() && (await p.locator('section#etf-comparator h2').textContent()).startsWith('ETF Holdings & Overlap'), `${tag}: section visible with its title`);
    const nav = p.locator('nav.jump a[href="#etf-comparator"]');
    if (!four) check(await nav.count() === 1 && await nav.isVisible(), `${tag}: link in the page navigation`);
    else check(await p.locator('nav.crumbs a[href="/investment/"]').count() === 1 && await p.locator('a[href="/investment/#etf-comparator"]').count() >= 1, `${tag}: breadcrumb and link back to the four-fund comparator`);
    check((await text(p, '.etf-scope')).includes('2 December 2026') && (await text(p, '.etf-scope')).includes('UCITS'), `${tag}: date and scope note`);
    await blankState(p, js, tag, FUNDS, x.funds);
    if (js) {
      const got = await pick(p, 'KOID', 'BOTZ');
      check(got.status === `Showing KOID and BOTZ, portfolios at the 2 December 2026 close. Weighted overlap: ${formatBp(pair.overlap_bp)} of net assets, from ${pair.shared.length} shared securities.`, `${tag}: the status line announces the pair`);
      check((await text(p, '.etf-headline')) === `Weighted overlap: ${formatBp(pair.overlap_bp)} of net assets, from ${pair.shared.length} shared securities.`, `${tag}: headline ${formatBp(pair.overlap_bp)}`);
      const rows = await p.$$eval('#etf-shared tbody tr', (rs) => rs.map((r) => ({ figi: r.dataset.figi, cells: [...r.querySelectorAll('td.num')].map((c) => c.textContent) })));
      check(rows.length === pair.shared.length, `${tag}: ${pair.shared.length} shared rows (${rows.length})`);
      check(JSON.stringify(rows) === JSON.stringify(pair.shared.map((r) => ({ figi: r.figi, cells: [r.weights_bp.KOID, r.weights_bp.BOTZ, r.min_bp].map(formatBp) }))), `${tag}: each row's weights and minimum equal the data`);
      const totals = await p.$$eval('#etf-shared tfoot td[data-total]', (cs) => cs.map((c) => c.textContent));
      check(JSON.stringify(totals) === JSON.stringify([x.funds.KOID.stats.shared_bp, x.funds.BOTZ.stats.shared_bp, pair.overlap_bp].map(formatBp)), `${tag}: totals row ${totals.join(' / ')}`);
      const cov = await p.$$eval('table.etf-cov tr', (rs) => rs.map((r) => [...r.querySelectorAll('td')].map((c) => c.textContent)).filter((r) => r.length));
      check(JSON.stringify(cov) === JSON.stringify(['shared_bp', 'unshared_equity_bp', 'unresolved_equity_bp', 'excluded_bp', 'derivative_bp', 'weight_bp'].map((k) => FUNDS.map((f) => formatBp(x.funds[f].stats[k])))), `${tag}: coverage table`);
    }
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
    check(external.length === 2 * 2 + (js ? 2 : 0) + x.classification_sources.length + 1 && external.every((h) => h.startsWith('https://')), `${tag}: ${external.length} source and portfolio links, all https`);
    check(hrefs.filter((h) => h.startsWith('/')).every((h) => (four ? /^\/companies\/[a-z0-9-]+\/$/.test(h) || h === '/investment/#etf-comparator' || DATED.has(h.replace(/#etf-pair-[a-z]+-[a-z]+$/, '')) : /^\/companies\/[a-z0-9-]+\/#etf-holdings$/.test(h))), `${tag}: internal links go to company profiles and to the pair's other verified dates`);
    if (!four) check(await p.locator('section#funding-history').count() === 1 && await p.locator('section#humanoid-exposure, #comparator').count() >= 1 && await p.locator('#inv-companies th', { hasText: 'ETF membership' }).count() === 1, `${tag}: the other Investment sections and the legacy ETF membership column remain`);
    if (shots && js && width !== 320 && !four) await p.addStyleTag({ content: '.top{position:static!important}' }).then(() => p.locator('#etf-comparator').screenshot({ path: `${shots}/investment-etf-comparator-${width}.png` }));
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
  const { p } = await open(ctx, S1);
  check(/width=device-width/.test(await p.getAttribute('meta[name="viewport"]', 'content') ?? ''), `${tag}: mobile viewport meta`);
  if (!four) {
    await p.focus('nav.jump a[href="#etf-comparator"]');
    await p.keyboard.press('Enter');
    check(new URL(p.url()).hash === '#etf-comparator', `${tag}: the navigation link leads to the section`);
  }
  await pick(p, 'KOID', 'BOTZ');
  const expected = await p.$$eval('#etf-comparator a[href], #etf-comparator summary, #etf-comparator [tabindex="0"], #etf-comparator select', (es) => es.filter((e) => !e.closest('details:not([open])') || e.tagName === 'SUMMARY').map((e) => e.outerHTML.slice(0, 160)));
  await p.focus('#etf-comparator .etf-links a');
  const seen = [await p.evaluate(() => document.activeElement.outerHTML.slice(0, 160))];
  for (let i = 0; i < expected.length - 1; i++) { await p.keyboard.press('Tab'); seen.push(await p.evaluate(() => document.activeElement.outerHTML.slice(0, 160))); }
  check(JSON.stringify(seen) === JSON.stringify(expected), `${tag}: Tab reaches the ${expected.length} links, selectors, scroll regions and the summary in order`);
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

// 3. Profiles on the two-fund weights (only while no four-fund snapshot is current): both weights, KOID only, BOTZ only;
// with and without JavaScript, at the three widths.
for (const [slug, key] of four ? [] : PROFILES) {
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

// Without a four-fund snapshot the dated archive page does not exist yet.
if (!four) { const ctx = await context(390); const a = await open(ctx, ARCHIVE); check(a.status === 404, `${ARCHIVE}: not published before the four-fund snapshot (${a.status})`); await ctx.close(); }
await finish(four
  ? `ETF Holdings & Overlap check passed (${fixtures ? 'synthetic fixture' : four.file}): four cards with precision and dated portfolios, a blank pair selector of the ${REGISTRY_ORDER.length} registered funds with no pair figure before a choice, ${LANDING.size} pairs each from its newest verified date with its shared securities and weight by role, the unavailable and same-fund states, keyboard choice, older #etf-pair links that only scroll to the blank selector, a note and fund directory without JavaScript, ${four.x.classification_sources.length} citations with their funds, keyboard order and anchors, three profiles with four weights, the two-fund archive at ${ARCHIVE} with its 17 shared rows${GROUPS.length ? `, and ${GROUPS.length} exact-date group page${GROUPS.length === 1 ? '' : 's'} (${GROUPS.map((g) => `${g.as_of} ${g.group_id}`).join(', ')}) with their dates, overlaps and links, with and without JavaScript` : ''}, at 320, 390 and 1280 px without overflow.`
  : 'ETF Holdings & Overlap check passed: section and navigation link, totals and 17 shared rows equal the data, no JavaScript, keyboard access to links and sources, https links, 320, 390 and 1280 px without overflow on /investment/ and three profiles.');
