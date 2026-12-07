// Real-browser check of the Development history section on humanoid robot pages (7 Dec 2026), locally or in production.
//   node tools/verify-robot-history.mjs                        serves this checkout on 127.0.0.1
//   node tools/verify-robot-history.mjs --base https://whyhumanoid.com [--shots <dir>]
// Every robot page with a published history (data/robots/history.json), at 320, 390 and 1440 px: the section sits right
// before Market, the page never scrolls sideways while the rail does, the rail is a focusable region that moves with the
// keyboard (arrow keys, and Tab through the cards) and with a touch swipe, the year links jump along it, each card opens its limitations and sources with the
// keyboard, and the cards equal the public history.json (same events, order, dates and sources). Without JavaScript the
// whole section reads and the native details still open. Pending cards say so; draft rows never appear.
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
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.md': 'text/markdown; charset=utf-8' };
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
const browser = await chromium.launch({ ...(server || !process.env.HTTPS_PROXY ? {} : { proxy: { server: process.env.HTTPS_PROXY } }), ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}) });
const snapshot = JSON.parse(readFileSync(join(root, 'data/robots/history.json'), 'utf8'));
const drafts = new Set();
const rowsFile = join(root, 'ops/robot-history/optimus/rows.json');
if (existsSync(rowsFile)) {
  const rf = JSON.parse(readFileSync(rowsFile, 'utf8'));
  for (const r of rf.rows) if (r[rf.headers.indexOf('STATUS')] === 'draft') drafts.add(r[rf.headers.indexOf('EVENT_ID')]);
}
check(snapshot.robots.length > 0, 'the snapshot has at least one robot history');

for (const h of snapshot.robots) {
  const path = h.robot_path;
  // The public JSON: same events and fields as the snapshot entry, draft rows absent.
  const jr = await (await browser.newContext()).request.get(`${base}${path}history.json`);
  check(jr.status() === 200, `${path}history.json: 200`);
  const pub = await jr.json();
  check(JSON.stringify(pub.events) === JSON.stringify(h.events) && JSON.stringify(pub.sources) === JSON.stringify(h.sources), `${path}history.json: events and sources equal the snapshot`);
  check(pub.events.every((e) => !drafts.has(e.id)), `${path}history.json: no draft row`);

  for (const [width, js] of [[320, true], [390, true], [1440, true], [390, false], [1440, false]]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, javaScriptEnabled: js, hasTouch: width < 1000, isMobile: width < 1000 });
    const p = await ctx.newPage();
    const tag = `${width}${js ? '' : ' no-JS'} ${path}`;
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const res = await p.goto(base + path, { waitUntil: 'load' });
    check(res.status() === 200, `${tag}: 200`);
    check(errors.length === 0, `${tag}: no JavaScript errors ${errors.join('; ')}`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `${tag}: no page overflow (${over}px)`);
    check(await p.evaluate(() => { const s = document.getElementById('history'); const n = s?.nextElementSibling; return Boolean(n && n.tagName === 'SECTION' && n.querySelector('h2')?.textContent === 'Market'); }), `${tag}: section right before Market`);
    check(await p.evaluate(() => { const s = document.getElementById('history'); const v = document.getElementById('verification'); return !v || Boolean(v.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING); }), `${tag}: section after the verification profile`);
    // Parity: cards equal the public events, in order.
    const cards = await p.locator('#history li.rh-ev').evaluateAll((els) => els.map((el) => ({ id: el.id.replace(/^history-/, ''), date: el.querySelector('time').getAttribute('datetime'), title: el.querySelector('.rh-title').textContent, sources: [...el.querySelectorAll('.rh-srcs a')].map((a) => a.getAttribute('href')) })));
    const sources = new Map(h.sources.map((s) => [s.id, s.url]));
    check(JSON.stringify(cards) === JSON.stringify(h.events.map((e) => ({ id: e.id, date: e.date, title: e.title, sources: e.source_ids.map((id) => sources.get(id)) }))), `${tag}: ${cards.length} cards equal history.json (id, date, title, sources)`);
    check(cards.every((c) => !drafts.has(c.id)), `${tag}: no draft row on the page`);
    const pending = await p.locator('#history li.rh-pending').count();
    check(pending === h.counts.pending && await p.locator('#history li.rh-pending .rh-status').count() === pending, `${tag}: ${pending} pending cards labelled`);
    check(await p.locator('#history a[href]').evaluateAll((a) => a.every((x) => /^(https:\/\/|\/|#)/.test(x.getAttribute('href')))), `${tag}: links internal, anchors or https`);
    // The rail scrolls sideways, inside the page.
    const rail = p.locator('#history .rh-rail');
    const geo = await rail.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, ox: getComputedStyle(el).overflowX, role: el.getAttribute('role'), ti: el.getAttribute('tabindex'), label: el.getAttribute('aria-label'), right: el.getBoundingClientRect().right }));
    check(geo.ox === 'auto' && geo.sw > geo.cw, `${tag}: rail scrolls sideways (${geo.sw} > ${geo.cw})`);
    check(geo.role === 'region' && geo.ti === '0' && Boolean(geo.label), `${tag}: rail is a labelled, focusable region`);
    check(geo.right <= width + 0.5, `${tag}: rail fits the viewport`);
    // Native details: limitations and sources open with the keyboard.
    const first = p.locator('#history li.rh-ev').first();
    await first.locator('summary').focus();
    await p.keyboard.press('Enter');
    check(await first.locator('details').evaluate((d) => d.open) && await first.locator('.rh-lim').isVisible(), `${tag}: limitations and sources open with the keyboard`);
    await p.keyboard.press('Enter');
    if (js) {
      // Keyboard: Tab reaches the rail, arrows and End move it.
      await rail.evaluate((el) => { el.scrollLeft = 0; });
      await p.locator('#history .rh-years a').last().focus();
      await p.keyboard.press('Tab');
      check(await rail.evaluate((el) => document.activeElement === el), `${tag}: Tab from the year links reaches the rail`);
      const outline = await rail.evaluate((el) => getComputedStyle(el).outlineStyle);
      check(outline !== 'none', `${tag}: focused rail shows an outline (${outline})`);
      await p.keyboard.press('ArrowRight');
      await p.keyboard.press('ArrowRight');
      await p.waitForTimeout(400);
      const afterArrow = await rail.evaluate((el) => el.scrollLeft);
      check(afterArrow > 0, `${tag}: arrow keys scroll the rail (${afterArrow}px)`);
      // Tabbing on through the cards' summaries brings each card, up to the latest milestone, into the rail's view.
      let steps = 0;
      while (steps++ < 200 && !(await p.evaluate(() => document.activeElement === [...document.querySelectorAll('#history li.rh-ev summary')].pop()))) await p.keyboard.press('Tab');
      // The rail scrolls smoothly (unless reduced motion is preferred): wait for it to settle.
      const lastInView = await p.waitForFunction(() => { const r = document.querySelector('#history .rh-rail').getBoundingClientRect(); const c = [...document.querySelectorAll('#history li.rh-ev')].pop().getBoundingClientRect(); return c.left >= r.left - 1 && c.right <= r.right + 1; }, null, { timeout: 8000 }).then(() => true, () => false);
      check(lastInView, `${tag}: Tab reaches the latest milestone and the rail brings it into view (${steps} tabs; ${await p.evaluate(() => { const r = document.querySelector('#history .rh-rail'); const c = [...document.querySelectorAll('#history li.rh-ev')].pop().getBoundingClientRect(); const b = r.getBoundingClientRect(); return JSON.stringify({ focus: document.activeElement.tagName + '.' + document.activeElement.className, sl: r.scrollLeft, sw: r.scrollWidth, cw: r.clientWidth, rail: [b.left, b.right], card: [c.left, c.right] }); })})`);
      // Year link jumps along the rail.
      await rail.evaluate((el) => { el.scrollLeft = 0; });
      const lastYear = await p.locator('#history .rh-years a').last().getAttribute('href');
      await p.locator('#history .rh-years a').last().click();
      await p.waitForTimeout(600);
      check(await rail.evaluate((el) => el.scrollLeft > 0), `${tag}: year link ${lastYear} moves the rail`);
      if (width < 1000) {
        // Touch swipe (a real touch scroll gesture) moves the rail and not the page.
        await rail.evaluate((el) => { el.scrollLeft = 0; el.scrollIntoView({ block: 'center' }); });
        const box = await rail.boundingBox();
        const cdp = await ctx.newCDPSession(p);
        await cdp.send('Input.synthesizeScrollGesture', { x: Math.round(box.x + box.width * 0.8), y: Math.round(box.y + Math.min(box.height / 2, 200)), xDistance: -Math.round(box.width * 0.6), yDistance: 0, gestureSourceType: 'touch', speed: 800 });
        await p.waitForTimeout(500);
        const swiped = await rail.evaluate((el) => el.scrollLeft);
        check(swiped > 0, `${tag}: touch swipe scrolls the rail (${swiped}px)`);
        check(await p.evaluate(() => window.scrollX === 0), `${tag}: swipe leaves the page in place`);
      }
    }
    if (shots && (js || width === 390)) {
      await rail.evaluate((el) => { el.style.scrollBehavior = 'auto'; el.scrollLeft = 0; });
      await p.locator('#history').scrollIntoViewIfNeeded();
      await p.locator('#history').screenshot({ path: join(shots, `history-${width}${js ? '' : '-nojs'}.png`) });
      if (js && width === 390) {
        await first.locator('summary').click();
        await first.screenshot({ path: join(shots, `history-${width}-card-open.png`) });
      }
    }
    await ctx.close();
  }
}

await browser.close();
server?.close();
const failed = results.filter(([ok]) => !ok).length;
console.log(`${results.length - failed}/${results.length} checks passed${failed ? `, ${failed} FAILED` : ''}.`);
process.exit(failed ? 1 : 0);
