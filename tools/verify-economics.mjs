// Real-browser check of the robot economics guide and calculator on /deployments/#economics (1 Dec 2026), locally or
// in production.
//   node tools/verify-economics.mjs                        serves this checkout on 127.0.0.1
//   node tools/verify-economics.mjs --base https://whyhumanoid.com [--shots <dir>]
// At 320, 390, 768 and 1440 px, closed and with the fictional example: no page overflow, the case listing still
// reachable. Keyboard: open the calculator, load the example, validation with its summary link. Results equal the
// shared core. JSON download, round-trip import, malformed import, markup in a label rendered as text. Without
// JavaScript: the guide reads and no dead form shows. Reduced motion. No request leaves with the inputs.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const E = require('../assets/economics-core.js');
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
const URL_ = `${base}/deployments/`;
const results = [];
const check = (ok, label) => { results.push([ok, label]); if (!ok) console.log(`FAIL ${label}`); };
const browser = await chromium.launch(server || !process.env.HTTPS_PROXY ? {} : { proxy: { server: process.env.HTTPS_PROXY } });
const ignored = (u) => /cloudflareinsights|fonts\.g/.test(u);
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const open = async (p) => { await p.click('#economics-calculator > summary'); await p.waitForSelector('#econ-form:not([hidden])'); };
const example = async (p) => { await p.click('[data-econ-action=example]'); await p.waitForSelector('#econ-results:not([hidden])'); };

for (const width of [320, 390, 768, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 800 ? 900 : 844 }, deviceScaleFactor: shots ? 2 : 1 });
  const p = await ctx.newPage();
  const errors = [], outbound = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('requestfailed', (r) => { if (!ignored(r.url())) errors.push(`failed ${r.url()}`); });
  const r = await p.goto(`${URL_}#economics`, { waitUntil: 'networkidle' });
  check(r.status() === 200, `${width}px: HTTP 200`);
  check(await overflow(p) <= 0, `${width}px: no overflow with the calculator closed`);
  check(await p.isVisible('#economics .econ-guide') && await p.isVisible('#economics-calculator > summary'), `${width}px: guide and calculator summary visible`);
  check(/rgb\(11, 12, 14\)/.test(await p.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)), `${width}px: native ink background`);
  // The case listing stays close: from the top of the economics section to the case list while the form is closed.
  const gap = await p.evaluate(() => document.getElementById('cases').getBoundingClientRect().top - document.getElementById('economics').getBoundingClientRect().top);
  check(gap < (width < 500 ? 4200 : 2200), `${width}px: case listing ${Math.round(gap)} px below the section start, calculator closed`);
  p.on('request', (q) => { if (q.method() !== 'GET' || /[?&](demand|cost|value)=/i.test(q.url())) outbound.push(q.url()); });
  // The opener is the sixth card of the guide grid: the size of a guide card while closed, the full grid when open.
  const geo = () => p.evaluate(() => { const r = (x) => x.getBoundingClientRect(); const grid = document.querySelector('.econ-guide'); return { grid: r(grid).width, card: r(document.getElementById('economics-calculator')).width, step: r(grid.querySelector('article')).width, inGrid: document.getElementById('economics-calculator').parentElement === grid }; });
  const closed = await geo();
  check(closed.inGrid && Math.abs(closed.card - closed.step) < 1.5, `${width}px: closed calculator card as wide as a guide card (${Math.round(closed.card)} vs ${Math.round(closed.step)})`);
  check(await p.isVisible('#economics-calculator .econ-calc-icon svg') && (await p.textContent('#economics-calculator .econ-calc-title')) === 'Open the ROI Calculator', `${width}px: card title and calculator icon`);
  await open(p);
  await example(p);
  check(await overflow(p) <= 0, `${width}px: no overflow with the example results`);
  const opened = await geo();
  check(Math.abs(opened.card - opened.grid) < 1.5, `${width}px: open calculator spans the grid (${Math.round(opened.card)} of ${Math.round(opened.grid)})`);
  check(await p.locator('.econ-card').count() === 2, `${width}px: two scenario results`);
  check(await p.isVisible('.econ-chart svg') && await p.locator('.econ-chart + .econ-scroll table').count() === 1, `${width}px: chart with its data table`);
  if (shots) await p.screenshot({ path: `${shots}/economics-${width}.png`, fullPage: false });
  check(!outbound.length, `${width}px: no request carries the inputs (${outbound.join(' ')})`);
  check(!errors.length, `${width}px: no page errors ${errors.join(' ')}`);
  await ctx.close();
}

// Results equal the shared core for the fictional example; the labels say what they are.
{
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(URL_ + '#economics', { waitUntil: 'networkidle' });
  await open(p); await example(p);
  const shown = await p.$$eval('.econ-card', (cards) => cards.map((c) => Object.fromEntries([...c.querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling.textContent]))));
  check(/€16,000/.test(shown[0]['Annual net cash, steady state']) && /-€20,000/.test(shown[0]['Net cash over 5 years']) && shown[0]['Scenario ROI over 5 years (net benefit / total incremental cash cost)'] === '-10%', 'example A matches the reference fixture (0.5)');
  check(/Not recovered within the horizon/.test(shown[0]['Recovery of initial cash']), 'example A: not recovered within five years');
  const sens = await p.$$eval('.econ-card:first-child tbody tr', (trs) => trs.map((tr) => [...tr.children].map((td) => td.textContent)));
  check(JSON.stringify(sens.map((r) => r[4])) === JSON.stringify(['-55%', '-10%', '35%']) && sens[2][5] === 'month 35.29', 'sensitivity -55% / -10% / 35%, recovery month 35.29');
  check(await p.isVisible('.econ-badge') && /Scenario based on your inputs/.test(await p.textContent('.econ-badge')), 'results labelled as a scenario of the inputs');
  check(/inspection cycle/.test(await p.inputValue('#econ-task-name')) && !/tote|box/i.test(await p.inputValue('#econ-task-name')), 'neutral fictional example: an inspection cycle');
  // Download the JSON, then import it back after clearing.
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-econ-action=export]')]);
  const text = readFileSync(await dl.path(), 'utf8');
  const exported = JSON.parse(text);
  check(exported.schema_version === E.SCHEMA_VERSION && exported.model_version === E.MODEL_VERSION && exported.results.length === 2, 'download: versions and results');
  check(exported.inputs.scenarios[0].purchase.equipment.basis === 'illustrative' && /Fictional example/.test(exported.inputs.scenarios[0].purchase.equipment.source), 'download: provenance of each value');
  const core = E.computeAll(exported.inputs).results;
  check(JSON.stringify(core) === JSON.stringify(exported.results), 'download: browser results equal the core for the same inputs');
  await p.click('[data-econ-action=clear]');
  check(await p.inputValue('#econ-task-demand') === '' && await p.isHidden('#econ-results'), 'clear empties the form');
  const tmp = join(tmpdir(), `econ-${process.pid}.json`);
  const marked = structuredClone(exported); marked.inputs.scenarios[0].label = '<img src=x onerror="window.__xss=1">Imported A';
  writeFileSync(tmp, JSON.stringify(marked));
  await p.setInputFiles('[data-econ-action=import]', tmp);
  await p.waitForSelector('#econ-results:not([hidden])');
  check(await p.inputValue('#econ-task-demand') === '6000' && await p.inputValue('#econ-A-purchase-equipment') === '80000', 'import restores the values');
  check(await p.evaluate(() => !window.__xss && !document.querySelector('.econ-card img')) && (await p.textContent('.econ-card h4')).startsWith('<img'), 'markup in an imported label is shown as text');
  // Structured provenance survives the real browser round trip, and editing one number keeps the rest of its field and
  // every unrelated field (Codex review of 56ca3fa).
  const prov = structuredClone(exported.inputs);
  prov.scenarios[0].purchase.equipment = { value: 100000, unit: 'EUR', basis: 'quoted', source: 'Quote Q-1', date: '2026-11-30', conditions: 'ex works', range: [90000, 110000], reviewer_note: 'kept as is' };
  prov.scenarios[0].purchase.setup = { ...prov.scenarios[0].purchase.setup, conditions: 'site survey included', range: [12000, 18000], reviewer_note: 'untouched field' };
  writeFileSync(tmp, JSON.stringify(prov));
  await p.setInputFiles('[data-econ-action=import]', tmp);
  await p.waitForFunction(() => document.getElementById('econ-A-purchase-equipment').value === '100000');
  const download = async () => { const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-econ-action=export]')]); return JSON.parse(readFileSync(await d.path(), 'utf8')).inputs; };
  const same = await download();
  check(JSON.stringify(same.scenarios[0].purchase.equipment) === JSON.stringify(prov.scenarios[0].purchase.equipment), 'round trip keeps source, date, conditions, range and extra properties unchanged');
  check(JSON.stringify(same) === JSON.stringify(prov), 'round trip without edits returns the imported inputs exactly');
  check(await p.inputValue('#econ-A-purchase-equipment-d') === '2026-11-30' && await p.inputValue('#econ-A-purchase-equipment-c') === 'ex works' && await p.inputValue('#econ-A-purchase-equipment-lo') === '90000' && await p.inputValue('#econ-A-purchase-equipment-hi') === '110000', 'date, conditions and range shown in their own controls');
  await p.fill('#econ-A-purchase-equipment', '120000');
  await p.waitForTimeout(400);
  const edited = await download();
  const eq = edited.scenarios[0].purchase.equipment;
  check(eq.value === 120000 && eq.basis === 'quoted' && eq.source === 'Quote Q-1' && eq.date === '2026-11-30' && eq.conditions === 'ex works' && JSON.stringify(eq.range) === '[90000,110000]' && eq.reviewer_note === 'kept as is', 'editing the number keeps the rest of its metadata');
  check(JSON.stringify(edited.scenarios[0].purchase.setup) === JSON.stringify(prov.scenarios[0].purchase.setup), 'an unrelated field is not touched by the edit');
  await p.click('.econ-field[data-scope=A][data-path="purchase.equipment"] .econ-prov > summary');
  await p.fill('#econ-A-purchase-equipment-hi', '80000');
  await p.waitForSelector('#econ-errors:not([hidden])');
  check(/ordered/.test(await p.textContent('#econ-errors')), 'an unordered range from the controls is refused');
  await p.fill('#econ-A-purchase-equipment-hi', '110000');
  writeFileSync(tmp, '{"schema_version":"whyhumanoid.economics-scenario/0.1","currency":"EUR","task":{"demand":{"value":-5}},"scenarios":[{"id":"A","kind":"purchase","capacity_mode":"observed"}]}');
  await p.setInputFiles('[data-econ-action=import]', tmp);
  await p.waitForFunction(() => { const e = document.getElementById('econ-errors'); return e && !e.hidden && /zero or more/.test(e.textContent); }, null, { timeout: 5000 }).catch(() => {});
  check(await p.isVisible('#econ-errors') && /zero or more/.test(await p.textContent('#econ-errors')), 'malformed import refused with the reason');
  writeFileSync(tmp, 'not json');
  await p.setInputFiles('[data-econ-action=import]', tmp);
  check(await p.waitForFunction(() => /not valid JSON/.test(document.getElementById('econ-errors').textContent), null, { timeout: 5000 }).then(() => true, () => false), 'non-JSON import refused');
  await p.close();
}

// Keyboard and accessible validation.
{
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(`${URL_}#economics`, { waitUntil: 'networkidle' });
  await p.focus('#economics-calculator > summary');
  await p.keyboard.press('Enter');
  check(await p.isVisible('#econ-form'), 'keyboard: Enter opens the calculator');
  await p.focus('[data-econ-action=example]');
  await p.keyboard.press('Enter');
  await p.waitForSelector('#econ-results:not([hidden])');
  check(await p.locator('.econ-card').count() === 2, 'keyboard: the example loads');
  await p.click('[data-econ-scenario=B] > summary');
  await p.fill('#econ-B-capacity-availability', '1.5');
  await p.waitForSelector('#econ-errors:not([hidden])');
  check(await p.getAttribute('#econ-B-capacity-availability', 'aria-invalid') === 'true', 'invalid input marked aria-invalid');
  check(await p.getAttribute('#econ-errors', 'role') === 'alert' && /between 0 and 1/.test(await p.textContent('#econ-errors')), 'error summary announced');
  check(/between 0 and 1/.test(await p.textContent('#econ-B-capacity-availability-e')) && (await p.getAttribute('#econ-B-capacity-availability', 'aria-describedby')).includes('econ-B-capacity-availability-e'), 'field error described');
  await p.click('#econ-errors a');
  check(await p.evaluate(() => document.activeElement.id) === 'econ-B-capacity-availability', 'summary link moves focus to the field');
  await p.fill('#econ-B-capacity-availability', '0.9');
  await p.waitForSelector('#econ-errors', { state: 'hidden' });
  // A blank required value: dependent outputs say what is missing; known outputs stay.
  await p.fill('#econ-A-operation-other', '');
  await p.waitForTimeout(400);
  const a = await p.$$eval('.econ-card:first-child dd', (dds) => dds.map((d) => d.textContent));
  check(a.some((t) => /Not estimable: missing Insurance and other operating costs/.test(t)) && a.some((t) => /3,000 h/.test(t)), 'blank value: not estimable with the missing input; known outputs kept');
  check(await p.$$eval('#econ-form input:not([type=radio]):not([type=file]), #econ-form select, #econ-form textarea', (xs) => xs.every((x) => document.querySelector(`label[for="${x.id}"]`))), 'every control has a label');
  await p.close();
}

// Without JavaScript and with reduced motion.
{
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(URL_, { waitUntil: 'load' });
  await p.click('details.dk-drawer:has(#economics) > summary');
  await p.click('#economics-calculator > summary');
  check(await p.isVisible('[data-econ-nojs]') && await p.isHidden('#econ-form'), 'no JS: notice instead of a dead form');
  check(await p.locator('#economics .econ-guide article').count() === 5 && await p.isVisible('#economics .econ-formula'), 'no JS: the guide and formula read');
  check(await overflow(p) <= 0, 'no JS: no overflow');
  await ctx.close();
  const rm = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 768, height: 900 } });
  const q = await rm.newPage();
  await q.goto(URL_ + '#economics', { waitUntil: 'networkidle' });
  await open(q); await example(q);
  const anim = await q.$$eval('#economics *', (xs) => xs.filter((x) => { const s = getComputedStyle(x); return parseFloat(s.transitionDuration) > 0 || s.animationName !== 'none'; }).length);
  check(anim === 0, `reduced motion: no transitions or animations in the section (${anim})`);
  await rm.close();
}

await browser.close();
server?.close();
const failed = results.filter(([ok]) => !ok);
console.log(`Economics browser checks against ${base}: ${results.length - failed.length} of ${results.length} passed.`);
process.exit(failed.length ? 1 : 0);
