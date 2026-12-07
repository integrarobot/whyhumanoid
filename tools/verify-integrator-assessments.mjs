// Browser check of /integrators/evidence-review/ and the links into it, against the local build (headless, requests
// intercepted and served from the checkout; no listening server or visible window), or against --base <url>.
//   node tools/verify-integrator-assessments.mjs [--base https://whyhumanoid.com]
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const bi = process.argv.indexOf('--base');
const base = bi >= 0 ? process.argv[bi + 1].replace(/\/$/, '') : 'https://review-preview.invalid';
const local = bi < 0;
const data = JSON.parse(await readFile(resolve(root, 'data/integrators/decision-assessments.json'), 'utf8'));
const browser = await chromium.launch({ headless: true, ...(process.env.WH_DECISION_BROWSER ? { executablePath: process.env.WH_DECISION_BROWSER } : {}) });
let checks = 0;
const check = (c, label) => { assert.ok(c, label); checks += 1; };
const errors = [];
async function open(path, options = {}) {
  const ctx = await browser.newContext(options);
  if (local) await ctx.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== base) { await route.abort(); return; }
    const p = resolve(root, `.${decodeURIComponent(u.pathname)}${u.pathname.endsWith('/') ? 'index.html' : ''}`);
    if (!p.startsWith(root + sep)) { await route.abort(); return; }
    try { await route.fulfill({ status: 200, body: await readFile(p), contentType: { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }[extname(p)] ?? 'application/octet-stream' }); } catch { await route.fulfill({ status: 404, body: 'Not found' }); }
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const res = await page.goto(base + path);
  return { ctx, page, res };
}
try {
  const { ctx, page, res } = await open('/integrators/evidence-review/', { viewport: { width: 1280, height: 900 } });
  check(res.status() === 200, 'review page served');
  check(await page.locator('h1').textContent() === 'Integrator evidence review', 'heading');
  check(await page.locator('section.ar-provider').count() === data.counts.providers, 'every provider shown');
  check(await page.locator('details.ar-rec').count() === data.counts.records, 'every record shown');
  check(await page.locator('.ar-matrix tbody tr').count() === data.counts.providers, 'matrix rows');
  const names = await page.locator('.ar-matrix tbody th a').allTextContents();
  check(JSON.stringify(names) === JSON.stringify(data.providers.map((p) => p.name)), 'alphabetical, same order as the JSON');
  check(await page.locator('#ar-filters').isVisible(), 'filters revealed with JavaScript');
  const p = data.providers.find((x) => x.criteria.some((r) => r.coverage === 'limited')) ?? data.providers[0];
  await page.selectOption('#ar-provider', p.id);
  check(await page.locator('section.ar-provider:not([hidden])').count() === 1, 'provider filter');
  await page.selectOption('#ar-criterion', 'fleet_performance');
  check(await page.locator('details.ar-rec:not([hidden])').count() === 1, 'criterion filter');
  await page.selectOption('#ar-provider', '');
  await page.selectOption('#ar-coverage', 'unknown');
  const unknownFleet = data.providers.filter((x) => x.criteria.find((r) => r.criterion === 'fleet_performance').coverage === 'unknown').length;
  check(await page.locator('details.ar-rec:not([hidden])').count() === unknownFleet, 'coverage filter');
  await page.selectOption('#ar-coverage', ''); await page.selectOption('#ar-criterion', '');
  const anchor = `p-${p.id.replace(/^int_/, '').replace(/_/g, '-')}-paid-repetition`;
  await page.locator(`.ar-matrix a[href="#${anchor}"]`).click();
  check(await page.locator(`#${anchor}`).evaluate((d) => d.open), 'matrix link opens its record');
  check(await page.locator('a[href="/data/integrators/decision-assessments.json"][download]').count() === 1, 'JSON download link');
  const json = await page.evaluate(async () => (await fetch('/data/integrators/decision-assessments.json')).json());
  check(json.counts.records === data.counts.records && json.providers.length === data.providers.length, 'JSON served and matches');
  check(!/\b(score|ranking|winner)s?\b/i.test((await page.locator('main, body').first().innerText()).replace(/no scores or ranking|no scores, ranks or winners/gi, '')), 'no score or ranking language');
  await ctx.close();

  const m = await open('/integrators/evidence-review/', { viewport: { width: 375, height: 800 }, isMobile: true });
  check(await m.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'no horizontal page overflow on mobile');
  await m.ctx.close();

  const n = await open('/integrators/evidence-review/', { javaScriptEnabled: false, viewport: { width: 1000, height: 800 } });
  check(await n.page.locator('#ar-filters').isHidden(), 'filters stay hidden without JavaScript');
  check(await n.page.locator('details.ar-rec').count() === data.counts.records, 'all records readable without JavaScript');
  await n.ctx.close();

  const fw = await open('/integrators/', { viewport: { width: 1280, height: 900 } });
  check(await fw.page.locator('#decision-framework a[href="/integrators/evidence-review/"]').count() === 1, 'linked from the decision method');
  await fw.ctx.close();
  const prof = await open('/companies/agility-robotics/', { viewport: { width: 1280, height: 900 } });
  check(await prof.page.locator('#evidence-review').count() === 1, 'profile carries the evidence review block');
  check(await prof.page.locator('a[href^="/integrators/evidence-review/#p-agility-robotics"]').count() >= 8, 'profile links into the review');
  await prof.ctx.close();
  check(errors.length === 0, `no page errors: ${errors.join('; ')}`);
  console.log(`integrator evidence review: ${checks} checks passed (${local ? 'local build' : base})`);
} finally { await browser.close(); }
