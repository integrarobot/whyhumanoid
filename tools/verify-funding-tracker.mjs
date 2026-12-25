// Real-browser check of the Humanoid Funding Tracker (/investment/#funding-history), locally or in production.
//   node tools/verify-funding-tracker.mjs                          serves this checkout on 127.0.0.1
//   node tools/verify-funding-tracker.mjs --base https://whyhumanoid.com [--shots <dir>]
// Three states of the same page: the published dataset as built, an injected empty dataset and the injected synthetic
// fixture (tools/fixtures/funding-tracker/pilots.json): the section is re-rendered with tools/funding-tracker-view.mjs
// and swapped into the served page, so the fixture never touches the published files. Checks: the empty state; the
// table without JavaScript; filters, the date sort and the drill-down from a bar, by mouse and keyboard; a deep link to a
// filtered-out event; and no page overflow at 320, 390 and 1280 px. Requests to other hosts are blocked.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderFundingTracker } from './funding-tracker-view.mjs';
import { EMPTY_MESSAGE, SCOPE_NOTE, dateKey, eventDate, quarterlyTotals, sortEvents } from './funding-tracker.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const root = fileURLToPath(new URL('../', import.meta.url));
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });
const published = JSON.parse(readFileSync(join(root, 'data/investment/funding-events.json'), 'utf8'));
const fixture = JSON.parse(readFileSync(join(root, 'tools/fixtures/funding-tracker/pilots.json'), 'utf8'));
const empty = { schema_version: 1, title: 'Humanoid Funding Tracker', scope_note: SCOPE_NOTE, reviewed_on: null, issuers: {}, events: [] };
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
const SECTION = /<section id="funding-history"[\s\S]*?<\/section>/;
// Serve /investment/ with the section rendered from `data` (null: as published). Other hosts are blocked.
async function context(width, data, js = true) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, javaScriptEnabled: js });
  await ctx.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (data && url.pathname === '/investment/') {
      const res = await route.fetch();
      const html = (await res.text()).replace(SECTION, () => renderFundingTracker(data));
      return route.fulfill({ response: res, body: html, headers: { ...res.headers(), 'content-type': 'text/html; charset=utf-8' } });
    }
    return route.continue();
  });
  return ctx;
}
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const visibleIds = (p) => p.$$eval('#fund-events tbody tr[data-event]', (rs) => rs.filter((r) => r.offsetParent !== null).map((r) => r.dataset.event));
async function open(ctx, hash = '#funding-history') {
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const res = await p.goto(`${base}/investment/${hash}`, { waitUntil: 'load' });
  return { p, errors, status: res.status() };
}

// 1. The published dataset as built, with and without JavaScript, at the three widths.
for (const width of [320, 390, 1280]) {
  for (const js of [true, false]) {
    const ctx = await context(width, null, js);
    const { p, errors, status } = await open(ctx);
    const tag = `${width} published${js ? '' : ' no-JS'}`;
    check(status === 200, `${tag}: 200`);
    check(await overflow(p) <= 0, `${tag}: no horizontal overflow (${await overflow(p)}px)`);
    check(errors.length === 0, `${tag}: no JavaScript errors ${errors.join('; ')}`);
    check((await p.locator('.fund-scope').innerText()).includes('not full market or full company fundraising totals'), `${tag}: scope note visible`);
    check(await p.locator('#fund-events tbody tr[data-event]').count() === published.events.length, `${tag}: ${published.events.length} rows`);
    check(await p.locator('nav.jump[aria-label="On this page"] a[href="#funding-history"]').isVisible() && await p.locator('nav.jump[aria-label="On this page"] a[href="#funding"]').isVisible(), `${tag}: both funding links in the page navigation`);
    check(await p.locator('section#funding h2').isVisible(), `${tag}: legacy funding reference kept`);
    if (!published.events.length) {
      check(await p.locator('.fund-empty').first().innerText() === EMPTY_MESSAGE && (await p.locator('#fund-events').innerText()).includes(EMPTY_MESSAGE), `${tag}: empty state in the chart and the table`);
      check(await p.locator('form.fund-filters').isHidden(), `${tag}: no filters without events`);
      if (shots && js) await p.locator('#funding-history').screenshot({ path: `${shots}/empty-${width}.png` });
    } else {
      const ids = await p.$$eval('#fund-events tbody tr[data-event]', (rs) => rs.map((r) => r.dataset.event));
      check(JSON.stringify(ids) === JSON.stringify(sortEvents(published.events).map((e) => e.event_id)), `${tag}: newest first by event date`);
      const bars = await p.$$eval('a.fund-bar', (as) => as.map((a) => a.dataset.q));
      check(JSON.stringify(bars) === JSON.stringify(quarterlyTotals(published).map((t) => t.key)), `${tag}: one bar per counted currency-quarter (${bars.length})`);
      check(await p.locator('form.fund-filters').isVisible() === js, `${tag}: filters ${js ? 'shown' : 'hidden'}`);
      if (shots && js && width !== 320) await p.locator('#funding-history').screenshot({ path: `${shots}/published-${width}.png` });
    }
    await ctx.close();
  }
}

// 2. An injected empty dataset: the empty state, whatever is published.
for (const width of [320, 1280]) {
  const ctx = await context(width, empty);
  const { p, errors } = await open(ctx);
  check((await p.locator('#funding-quarterly + p + .fund-empty').innerText()) === EMPTY_MESSAGE, `${width} empty: chart message`);
  check((await p.locator('#fund-events tbody').innerText()).trim() === EMPTY_MESSAGE, `${width} empty: table message`);
  check(await p.locator('a.fund-bar').count() === 0 && await p.locator('form.fund-filters').isHidden(), `${width} empty: no bars, no filters`);
  check(await overflow(p) <= 0 && errors.length === 0, `${width} empty: no overflow, no errors ${errors.join('; ')}`);
  if (shots) await p.locator('#funding-history').screenshot({ path: `${shots}/empty-${width}.png` });
  await ctx.close();
}

// 3. The synthetic fixture: filters, sort, drill-down, keyboard, deep link.
const all = sortEvents(fixture.events).map((e) => e.event_id);
const oldest = [...fixture.events].sort((a, b) => dateKey(eventDate(a)).localeCompare(dateKey(eventDate(b))) || a.event_id.localeCompare(b.event_id)).map((e) => e.event_id);
const usdQ1 = quarterlyTotals(fixture).find((t) => t.key === 'usd-2025q1').events;
for (const width of [320, 390, 1280]) {
  const ctx = await context(width, fixture);
  const { p, errors } = await open(ctx);
  const tag = `${width} fixture`;
  check(await overflow(p) <= 0, `${tag}: no horizontal overflow (${await overflow(p)}px)`);
  check(JSON.stringify(await visibleIds(p)) === JSON.stringify(all), `${tag}: all ${all.length} rows, newest first`);
  check(await p.locator('#fund-count').innerText() === `Showing all ${all.length} events`, `${tag}: count`);
  if (shots && width !== 320) await p.locator('#funding-history').screenshot({ path: `${shots}/fixture-${width}.png` });
  // Filters.
  await p.selectOption('#funding-history select[name="issuer"]', 'example-robotics-a');
  check(JSON.stringify(await visibleIds(p)) === JSON.stringify(all.filter((id) => id.startsWith('fund-example-robotics-a-'))), `${tag}: maker filter`);
  await p.selectOption('#funding-history select[name="issuer"]', 'example-robotics-b');
  await p.selectOption('#funding-history select[name="status"]', 'committed');
  check(JSON.stringify(await visibleIds(p)) === JSON.stringify(['fund-example-robotics-b-202606-1']) && await p.locator('#fund-count').innerText() === `Showing 1 of ${all.length} events`, `${tag}: maker and status filters combine`);
  await p.click('form.fund-filters button[type=reset]');
  await p.selectOption('#funding-history select[name="type"]', 'debt');
  check(JSON.stringify(await visibleIds(p)) === JSON.stringify(['fund-example-robotics-b-20260501-1']), `${tag}: type filter`);
  await p.click('form.fund-filters button[type=reset]');
  await p.waitForTimeout(50);
  check((await visibleIds(p)).length === all.length, `${tag}: clear filters`);
  // Sort toggle.
  await p.click('#fund-events th[data-sort="date"] button');
  check(JSON.stringify(await visibleIds(p)) === JSON.stringify(oldest) && await p.getAttribute('#fund-events th[data-sort="date"]', 'aria-sort') === 'ascending', `${tag}: oldest first`);
  await p.click('#fund-events th[data-sort="date"] button');
  check(JSON.stringify(await visibleIds(p)) === JSON.stringify(all) && await p.getAttribute('#fund-events th[data-sort="date"]', 'aria-sort') === 'descending', `${tag}: newest first again`);
  // Drill-down from a bar (mouse).
  await p.click('a.fund-bar[data-q="usd-2025q1"]');
  check(JSON.stringify(await visibleIds(p)) === JSON.stringify(all.filter((id) => usdQ1.includes(id))), `${tag}: the USD 2025 Q1 bar shows exactly its ${usdQ1.length} events`);
  check((await p.locator('#fund-drill-text').innerText()) === 'Showing the 2 events counted in USD 2025 Q1.' && await p.evaluate(() => document.activeElement?.id) === 'fund-drill', `${tag}: drill-down stated and focused`);
  check(await p.getAttribute('a.fund-bar[data-q="usd-2025q1"]', 'aria-current') === 'true', `${tag}: the bar is marked current`);
  await p.click('#fund-drill-clear');
  check((await visibleIds(p)).length === all.length && await p.locator('#fund-drill').isHidden(), `${tag}: show all events`);
  // Keyboard only: focus a bar, Enter; then the drill button by Tab and Enter; a select changed with the keyboard.
  await p.focus('a.fund-bar[data-q="eur-2025q1"]');
  await p.keyboard.press('Enter');
  check(JSON.stringify(await visibleIds(p)) === JSON.stringify(['fund-example-robotics-c-20250120-1']), `${tag}: keyboard drill-down on the EUR bar (EUR and USD never merged)`);
  await p.keyboard.press('Tab');
  check(await p.evaluate(() => document.activeElement?.id) === 'fund-drill-clear', `${tag}: Tab reaches Show all events`);
  await p.keyboard.press('Enter');
  check((await visibleIds(p)).length === all.length, `${tag}: keyboard clears the drill-down`);
  // Native type-ahead ("p" selects Primary equity) commits a change on every platform; ArrowDown alone does not on macOS.
  await p.focus('#funding-history select[name="type"]');
  await p.keyboard.press('p');
  await p.waitForTimeout(50);
  const firstType = await p.$eval('#funding-history select[name="type"]', (s) => s.value);
  check(firstType === 'primary_equity' && (await visibleIds(p)).every((id) => fixture.events.find((e) => e.event_id === id).event_type === 'primary_equity'), `${tag}: keyboard select filter (${firstType})`);
  await p.focus('#fund-events th[data-sort="date"] button');
  await p.keyboard.press('Enter');
  check((await visibleIds(p))[0] === 'fund-example-robotics-c-20250120-1', `${tag}: keyboard sort`);
  await p.keyboard.press('Enter');
  // A deep link to a hidden event shows it again.
  await p.selectOption('#funding-history select[name="issuer"]', 'example-robotics-d');
  await p.evaluate(() => { location.hash = '#funding-fund-example-robotics-a-20250213-1'; });
  await p.waitForTimeout(150);
  check(await p.locator('#funding-fund-example-robotics-a-20250213-1').isVisible() && (await visibleIds(p)).length === all.length, `${tag}: a deep link reveals a filtered-out event`);
  check(await overflow(p) <= 0, `${tag}: no overflow after interaction`);
  check(errors.length === 0, `${tag}: no JavaScript errors ${errors.join('; ')}`);
  await ctx.close();
}

// 4. The fixture without JavaScript: the full table, bars as links to the totals table that lists the events.
{
  const ctx = await context(390, fixture, false);
  const { p } = await open(ctx);
  check(JSON.stringify(await visibleIds(p)) === JSON.stringify(all), 'no-JS fixture: every row, newest first');
  check(await p.locator('form.fund-filters').isHidden(), 'no-JS fixture: filters hidden');
  await p.click('a.fund-bar[data-q="usd-2025q1"]');
  check(new URL(p.url()).hash === '#funding-q-usd-2025q1' && JSON.stringify(await p.$$eval('#funding-q-usd-2025q1 .fund-ids a', (as) => as.map((a) => a.textContent))) === JSON.stringify(usdQ1), 'no-JS fixture: the bar leads to its listed events');
  await ctx.close();
}

await browser.close();
if (server) server.close();
const failed = results.filter(([ok]) => !ok);
console.log(`${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
console.log('Humanoid Funding Tracker check passed: published, empty and fixture states; filters, sort and drill-down by mouse and keyboard; deep links; no JavaScript; 320, 390 and 1280 px without overflow.');
