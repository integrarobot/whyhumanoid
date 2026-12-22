// Real-browser check of Safety & Standards (1 Dec 2026), locally or in production.
//   node tools/verify-safety.mjs                        serves this checkout on 127.0.0.1
//   node tools/verify-safety.mjs --base https://whyhumanoid.com [--shots <dir>]
// At 320, 390, 768 and 1440 px: /deployments/#safety (between AGENTE and economics, jump link, ROI guide intact), the
// hub /deployments/safety/, the Agility profile, the Digit 5 and Agility pages: no page overflow, headings, sources over
// https, three separate profile groups with the development notice first. Keyboard: the jump link and the profile card.
// Without JavaScript: the same content reads. Smoke check of the ROI calculator (opens, loads the example, shows results).
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const root = fileURLToPath(new URL('../', import.meta.url));
const profiles = JSON.parse(readFileSync(join(root, 'data/safety/atlas.json'), 'utf8')).profiles;
const safetyLinks = ['#guide', '#standards', ...profiles.map(p => p.slug + '/')].map(path => '/deployments/safety/' + path).sort();
const hasAllCards = async (p) => JSON.stringify(await p.locator('#safety .safe-card').evaluateAll(cards => cards.map(c => c.getAttribute('href')).sort())) === JSON.stringify(safetyLinks);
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
const PAGES = [
  ['deployments', '/deployments/'], ['hub', '/deployments/safety/'], ['agility-profile', '/deployments/safety/agility/'],
  ['digit5', '/humanoids/agility-digit-5-in-development-6/'], ['agility', '/companies/agility-robotics/'],
];

for (const width of [320, 390, 768, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  for (const [name, path] of PAGES) {
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const res = await p.goto(base + path, { waitUntil: 'load' });
    check(res.status() === 200, `${width} ${path}: 200`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `${width} ${path}: no horizontal overflow (${over}px)`);
    check(errors.length === 0, `${width} ${path}: no JavaScript errors ${errors.join('; ')}`);
    if (name === 'deployments') {
      for (const id of ['agente', 'safety', 'economics']) {
        await p.locator(`details.dk-drawer:has(#${id}) > summary`).click();
        check(await p.locator('#' + id).isVisible(), `${width} /deployments/: ${id} opens from its summary`);
      }
      const order = await p.evaluate(() => ['agente', 'safety', 'economics', 'cases'].map((id) => document.getElementById(id)?.getBoundingClientRect().top ?? null));
      check(order.every((v, i) => v !== null && (i === 0 || v > order[i - 1])), `${width} /deployments/: AGENTE, Safety, economics, cases in order`);
      check(await p.locator('.econ-guide > article').count() === 5 && await p.locator('.econ-guide > details#economics-calculator').count() === 1, `${width} /deployments/: five ROI cards and the calculator card`);
      check(await hasAllCards(p), `${width} /deployments/: guide, standards and every safety profile`);
      if (shots) await p.locator('#safety').screenshot({ path: `${shots}/section-${width}.png` });
    }
    if (name === 'hub') {
      check(await p.locator('h1').count() === 1, `${width} hub: one h1`);
      check(await p.locator('.safe-guide > li').count() === 13 && await p.locator('.safe-std').count() === 5, `${width} hub: 13 guide points and 5 standards`);
      // Stopping case and questions (1 Dec 2026): readable, linked, jumps work.
      check(await p.locator('#stopping-case').isVisible() && await p.locator('#stopping-evidence ol > li').count() === 6, `${width} hub: stopping case and six evidence questions`);
      const cb = await p.locator('#stopping-case').boundingBox(); const qb = await p.locator('#stopping-evidence').boundingBox();
      check(cb && qb && cb.x >= 0 && cb.x + cb.width <= width + 1 && qb.x + qb.width <= width + 1, `${width} hub: case and questions inside the page width`);
      check(await p.locator('#stopping-case h3').count() === 1 && await p.locator('#stopping-evidence h3').count() === 1, `${width} hub: one heading each, under the guide h2`);
      await p.locator('.safe-jump a[href="#stopping-evidence"]').click(); await p.waitForTimeout(200);
      const top = await p.locator('#stopping-evidence').boundingBox();
      check(top && top.y >= 0 && top.y < 300, `${width} hub: the local jump reaches the questions`);
      check(await p.locator('#stopping-case .safe-case-src a').getAttribute('href') === 'https://arxiv.org/abs/2611.15928v1', `${width} hub: versioned source link`);
      await p.locator('#guide-stop a[href="#stopping-case"]').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
      const ct = await p.locator('#stopping-case').boundingBox();
      check(ct && ct.y >= 0 && ct.y < 300, `${width} hub: keyboard Enter on the stop item link reaches the case`);
      if (shots) await p.locator('#stopping-case').screenshot({ path: `${shots}/stopping-case-${width}.png` });
      const hrefs = await p.locator('.safe-std .safe-src a').evaluateAll((a) => a.map((x) => x.href));
      check(hrefs.length === 5 && hrefs.every((h) => h.startsWith('https://www.iso.org/standard/')), `${width} hub: each standard links to its ISO page`);
    }
    if (name === 'agility-profile') {
      const ids = await p.locator('section.safe[id]').evaluateAll((s) => s.map((x) => x.id));
      check(ids.join() === 'site-assessments,unidentified-digit,model-digit-5,reading', `${width} profile: three scope groups (${ids.join()})`);
      check(await p.locator('#safe_agility_field_nrtl .safe-badge').innerText().then((t) => /^assessment reported by agility/i.test(t)), `${width} profile: the field evaluation is labelled as reported by Agility`);
      const dev = await p.locator('#model-digit-5 .safe-dev').boundingBox();
      const first = await p.locator('#model-digit-5 .safe-ev').first().boundingBox();
      check(dev && first && dev.y < first.y, `${width} profile: the development notice comes before the Digit 5 records`);
      const src = await p.locator('.safe-src a').evaluateAll((a) => a.map((x) => x.href));
      check(src.length === 10 && src.every((h) => h.startsWith('https://')), `${width} profile: ten https sources`);
    }
    if (name === 'digit5') check(await p.locator('#safety .safe-robot-list li').count() === 5 && !(await p.locator('#safety').innerText()).includes('NRTL'), `${width} Digit 5: five named-model records, no field evaluation`);
    if (name === 'agility') check(await p.locator('#safety a[href="/deployments/safety/agility/"]').count() === 1, `${width} Agility: link to the safety profile`);
    if (shots && name !== 'deployments') await p.screenshot({ path: `${shots}/${name}-${width}.png`, fullPage: true });
    await p.close();
  }
  await ctx.close();
}

// Keyboard: the jump link moves to #safety; the profile card is reachable and opens the profile.
{
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/deployments/`, { waitUntil: 'load' });
  const jump = p.locator('.dc-jump a[href="#safety"]');
  await jump.focus();
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => location.hash === '#safety');
  check(true, 'keyboard: the Safety jump link moves to #safety');
  const card = p.locator('#safety a.safe-card[href="/deployments/safety/agility/"]');
  await card.focus();
  check(await card.evaluate((a) => a === document.activeElement && getComputedStyle(a).outlineStyle !== 'none'), 'keyboard: the profile card takes focus with a visible outline');
  await Promise.all([p.waitForURL(/\/deployments\/safety\/agility\/$/), p.keyboard.press('Enter')]);
  check(true, 'keyboard: Enter on the card opens the profile');
  await p.close();
}

// Without JavaScript the guide, standards and profile read in full.
{
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(`${base}/deployments/safety/`, { waitUntil: 'load' });
  check(await p.locator('.safe-std').count() === 5 && await p.locator('.safe-guide > li').count() === 13, 'no JavaScript: hub content present');
  await p.goto(`${base}/deployments/safety/agility/`, { waitUntil: 'load' });
  check(await p.locator('.safe-ev').count() === 10, 'no JavaScript: ten profile records present');
  await p.goto(`${base}/deployments/`, { waitUntil: 'load' });
  check(await hasAllCards(p), 'no JavaScript: Safety section present on Deployments');
  await ctx.close();
}

// ROI smoke: the calculator still opens, loads the fictional example and shows results.
{
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(`${base}/deployments/#economics`, { waitUntil: 'load' });
  await p.locator('#economics-calculator > summary').click();
  await p.locator('[data-econ-action="example"]').click();
  await p.waitForSelector('#econ-results:not([hidden]) .econ-card');
  check(await p.locator('#econ-results .econ-card').count() >= 2, 'ROI smoke: the example produces scenario results');
  await p.close();
}

await browser.close();
if (server) server.close();
const failed = results.filter(([ok]) => !ok);
console.log(`${results.length - failed.length} of ${results.length} checks passed${failed.length ? '' : ' (Safety & Standards)'}.`);
process.exit(failed.length ? 1 : 0);
