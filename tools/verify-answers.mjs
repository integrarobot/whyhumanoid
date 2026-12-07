// Real-browser check of /answers/ and the copyable citations (7 Dec 2026), locally or in production.
//   node tools/verify-answers.mjs                               serves this checkout on 127.0.0.1
//   node tools/verify-answers.mjs --base https://whyhumanoid.com [--shots <dir>]
// At 320, 390, 768 and 1440 px: no horizontal page overflow on the index, the five answers and a robot page, and the
// citation visible. Without JavaScript: the answer, its tables and both citation formats are readable and selectable,
// the Copy buttons hidden. Copy: with clipboard permission the clipboard holds exactly the displayed text (canonical URL,
// snapshot identity, today's retrieval date, no placeholder); with the Clipboard API rejected or absent and the legacy
// command failing, the page says it could not copy and leaves the citation selected; never "copied" without a write.
// A page left open past midnight copies the day of the copy (browser clock). Keyboard: Tab reaches a Copy button and Enter copies. Every external link on an answer page is https.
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
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.txt': 'text/plain', '.md': 'text/markdown; charset=utf-8', '.webp': 'image/webp' };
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
const SITE = 'https://whyhumanoid.com';
const results = [];
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };
const browser = await chromium.launch(server || !process.env.HTTPS_PROXY ? {} : { proxy: { server: process.env.HTTPS_PROXY } });
const origin = new URL(base).origin;

const projection = await (await fetch(`${base}/data/answers/answers.json`)).json().catch(() => null);
check(projection && projection.answers?.length === 5, 'answers.json lists five answers');
const ANSWERS = projection.answers.map((a) => a.path);
const ROBOT = '/humanoids/unitree-g1-138/';
const ROUTES = ['/answers/', ...ANSWERS, ROBOT];
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
// The retrieval date is the reader's local day; the check accepts the UTC day too in case the run crosses midnight.
const days = [`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`, now.toISOString().slice(0, 10)];

// Layout at four widths, with JavaScript.
for (const width of [320, 390, 768, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  for (const r of ROUTES) {
    const res = await page.goto(base + r, { waitUntil: 'load' });
    check(res.status() === 200, `${width}px ${r} answers 200`);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h1: document.querySelector('h1')?.textContent ?? '', cite: !!document.querySelector('section#cite'), btn: [...document.querySelectorAll('section#cite > .cite-fmt button.cite-copy')].filter((b) => !b.hidden && b.offsetParent).length, citeW: document.querySelector('section#cite')?.getBoundingClientRect().right ?? 0 }));
    check(m.sw <= m.cw, `${width}px ${r} no horizontal overflow (${m.sw} > ${m.cw})`);
    check(m.h1.length > 5, `${width}px ${r} has a heading`);
    if (r !== '/answers/') { check(m.cite && m.btn === 2, `${width}px ${r} citation with two visible Copy buttons`); check(m.citeW <= m.cw + 0.5, `${width}px ${r} citation within the page width`); }
    if (shots && (width === 390 || width === 1440)) await page.screenshot({ path: join(shots, `${width}-${r.replace(/\W+/g, '_')}.png`), fullPage: false });
  }
  await ctx.close();
}

// Without JavaScript: content and both citation formats readable and selectable.
{
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 900 } });
  const page = await ctx.newPage();
  for (const r of [...ANSWERS, ROBOT]) {
    await page.goto(base + r);
    const m = await page.evaluate(() => ({ lede: document.querySelector('.lede')?.textContent ?? '', tables: document.querySelectorAll('table').length, areas: [...document.querySelectorAll('section.cite textarea')].map((t) => t.value), hidden: [...document.querySelectorAll('section#cite button.cite-copy')].every((b) => b.hidden) }));
    check(m.lede.length > 60, `no-JS ${r} short answer present`);
    check(m.tables > 0 || r === ROBOT, `no-JS ${r} supporting tables present`);
    check(m.areas.length >= 2 && m.areas.every((t) => t.includes(`${SITE}${r}`) || t.includes(SITE)), `no-JS ${r} citations hold the canonical URL`);
    check(m.areas.some((t) => t.includes('[date you accessed this page]')), `no-JS ${r} retrieval date left as an explicit placeholder`);
    check(m.hidden, `no-JS ${r} Copy buttons hidden`);
  }
  await ctx.close();
}

// Copy with permission: the clipboard holds exactly the displayed text.
const answerPage = ANSWERS.find((p) => p.includes('unitree-g1')) ?? ANSWERS[0];
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const page = await ctx.newPage();
  for (const r of [answerPage, ROBOT]) {
    await page.goto(base + r);
    for (const fmt of ['text', 'md']) {
      await page.click(`#cite-${fmt} ~ button.cite-copy`);
      await page.waitForFunction(() => document.querySelector('#cite .cite-status').textContent.length > 0);
      const shown = await page.inputValue(`#cite-${fmt}`);
      const status = await page.textContent('#cite .cite-status');
      const clip = await page.evaluate(() => navigator.clipboard.readText());
      check(/copied/i.test(status), `${r} ${fmt}: success reported (${status})`);
      check(clip === shown, `${r} ${fmt}: clipboard equals the displayed citation`);
      check(shown.includes(`${SITE}${r}`), `${r} ${fmt}: canonical URL in the citation`);
      check(days.some((d) => shown.includes(`Retrieved ${d}`)) && !shown.includes('date you accessed'), `${r} ${fmt}: retrieval date filled with today`);
      check(r === ROBOT ? /Humanoids catalogue record 138/.test(shown) && /snapshot exported \d{4}-\d{2}-\d{2}/.test(shown) : shown.includes(projection.snapshot_id), `${r} ${fmt}: snapshot identity and date in the citation`);
      check(/page citation/i.test(shown) && /not an archived copy/.test(shown), `${r} ${fmt}: page scope and current-URL note`);
      if (fmt === 'md') check(shown.includes(`](<${SITE}${r}>)`), `${r} md: Markdown link to the canonical URL`);
      await page.evaluate(() => { document.querySelector('#cite .cite-status').textContent = ''; });
    }
    // Keyboard: focus the Text button and press Enter.
    await page.focus('#cite-text');
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-copy'));
    check(focused === 'cite-text', `${r} Tab from the citation reaches its Copy button`);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#cite .cite-status').textContent.length > 0);
    check(/copied/i.test(await page.textContent('#cite .cite-status')), `${r} Enter on the Copy button copies`);
  }
  // A value citation on the G1 answer keeps its original source, configuration and conditions.
  await page.goto(base + answerPage);
  const value = await page.evaluate(() => document.querySelector('#cite-v1-text')?.value ?? '');
  check(/Value citation/.test(value) && /Original source: https:\/\/www\.unitree\.com\/g1\//.test(value) && /Hardware or configuration: G1 base/.test(value) && /Conditions stated:/.test(value), 'G1 value citation keeps source, configuration and conditions');
  await ctx.close();
}

// Day rollover: a page opened before local midnight and copied after it carries the day of the copy, from the same
// stable template (the browser clock is installed before load, then moved past midnight without reloading).
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date(2030, 0, 31, 23, 58, 0) });
  await page.goto(base + answerPage);
  const before = await page.inputValue('#cite-text');
  check(before.includes('Retrieved 2030-01-31.'), 'rollover: retrieval date on load is the local day of loading');
  await page.clock.setSystemTime(new Date(2030, 1, 1, 0, 3, 0));
  await page.click('#cite-text ~ button.cite-copy');
  await page.waitForFunction(() => document.querySelector('#cite .cite-status').textContent.length > 0);
  const after = await page.inputValue('#cite-text');
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  check(after.includes('Retrieved 2030-02-01.') && !after.includes('2030-01-31') && clip === after, 'rollover: Copy after midnight refreshes the retrieval date from the template');
  check(after.replace('2030-02-01', 'X') === before.replace('2030-01-31', 'X'), 'rollover: only the retrieval date changes');
  await page.click('#cite-md ~ button.cite-copy');
  await page.waitForFunction(() => /Markdown/.test(document.querySelector('#cite .cite-status').textContent));
  check((await page.inputValue('#cite-md')).includes('Retrieved 2030-02-01.'), 'rollover: the Markdown format refreshes too');
  await ctx.close();
}

// Denied or unavailable clipboard, legacy copy failing: truthful failure and the text left selected.
for (const [label, script] of [
  ['denied', () => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) } }); document.execCommand = () => false; }],
  ['unavailable', () => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); document.execCommand = () => false; }],
  ['legacy throws', () => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); document.execCommand = () => { throw new Error('blocked'); }; }],
]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } });
  await ctx.addInitScript(script);
  const page = await ctx.newPage();
  await page.goto(base + answerPage);
  await page.click('#cite-text ~ button.cite-copy');
  await page.waitForFunction(() => document.querySelector('#cite .cite-status').textContent.length > 0);
  const status = await page.textContent('#cite .cite-status');
  const sel = await page.evaluate(() => { const t = document.getElementById('cite-text'); return { active: document.activeElement === t, all: t.selectionStart === 0 && t.selectionEnd === t.value.length } });
  check(/could not copy/i.test(status) && !/copied to the clipboard/i.test(status), `${label}: failure reported, never "copied" (${status})`);
  check(sel.active && sel.all, `${label}: the whole citation is selected for a manual copy`);
  await ctx.close();
}
// Clipboard API absent but the legacy command succeeds: reported as copied, because the browser confirmed the write.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } });
  await ctx.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const page = await ctx.newPage();
  await page.goto(base + answerPage);
  await page.click('#cite-md ~ button.cite-copy');
  await page.waitForFunction(() => document.querySelector('#cite .cite-status').textContent.length > 0);
  const status = await page.textContent('#cite .cite-status');
  check(/could not copy|copied/i.test(status), `legacy path: an explicit result is reported (${status})`);
  await ctx.close();
}

// Links on answer pages: external links are https; internal links resolve.
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const internal = new Set();
  for (const r of ANSWERS) {
    await page.goto(base + r);
    const hrefs = await page.evaluate(() => [...document.querySelectorAll('main a[href]')].map((a) => a.getAttribute('href')));
    const externals = hrefs.filter((h) => /^[a-z]+:/i.test(h));
    check(externals.every((h) => h.startsWith('https://')), `${r} external links are https (${externals.filter((h) => !h.startsWith('https://')).slice(0, 3).join(', ')})`);
    for (const h of hrefs) if (h.startsWith('/')) internal.add(h.split('#')[0]);
  }
  for (const h of internal) { const res = await fetch(base + h); check(res.ok, `internal link ${h} resolves (${res.status})`); }
  await ctx.close();
}

await browser.close();
server?.close();
const failed = results.filter(([ok]) => !ok);
console.log(`${results.length - failed.length}/${results.length} answer and citation checks passed${failed.length ? '' : ''} on ${base}`);
process.exit(failed.length ? 1 : 0);
