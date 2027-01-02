// Browser check of the global search: home and content forms -> /app/ -> first hit visible without scrolling, on a
// desktop and on phones down to 320 px. Served from this checkout with synthetic API answers; no outside request.
//   cd tools && node verify-home-search.mjs [--shots <dir>]
import { chromium } from 'playwright';
import { existsSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const BASE = 'https://search.example';
const failures = [];
const check = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failures.push(text); };

const ID = 'sw_f04QrQCpcHix66su';
const TEXT = 'Company developing infrastructure to collect, store, retrieve and prepare multimodal robot recordings for training.';
const datasets = ['deployments', 'humanoids', 'software', 'hardware', 'integrators', 'datasets', 'stocks', 'entities', 'other-robots'].map((id) => ({ id, title: id }));
function answer(u) {
  const q = u.searchParams.get('q'), page = Number(u.searchParams.get('page') || 1);
  if (u.pathname === '/v1/datasets') return { datasets };
  if (u.pathname === '/v1/billing/plan') return { plan: { price: 'US$100 per year' } };
  if (u.pathname === '/v1/datasets/software/preview') return { rows: [{ id: ID, list: 'software', name: 'LatentWorlds', description: TEXT, canonical: true }], total_rows: 1, entries: 1 };
  // Back must follow an actual hit. A 401 on either of the detail requests
  // would change the access scope and intentionally invalidate the scroll key.
  if (u.pathname === '/v1/relations') return { scope: 'full', robots: [], companies: [], records: [] };
  if (u.pathname === '/v1/datasets/deployments') return { rows: [{ id: 'd15', task: 'Move totes between two stations' }], total: 1 };
  if (u.pathname.endsWith('/preview')) return { rows: [], total_rows: 0 };
  if (u.pathname !== '/v1/search') return null;
  const lone = q === 'LatentWorlds';
  const total = lone ? 1 : 45;
  const results = lone
    ? [{ category: 'software', category_title: 'Software', id: ID, title: 'LatentWorlds', link: `software/${ID}`, snippet: { label: 'url', text: '…20261209071256/en/LatentWorlds-Raises', marks: [[21, 33]] } }]
    : Array.from({ length: page === 3 ? 5 : 20 }, (_, i) => ({ category: 'deployments', category_title: 'Deployments', id: `d${i}`, title: `${q} result ${(page - 1) * 20 + i + 1}`, subtitle: 'Synthetic', link: `deployments/d${i}`, snippet: { label: 'task', text: 'Move totes between two stations', marks: [[0, 4]] } }));
  return {
    scope: 'preview', total, page, pages: Math.ceil(total / 20), page_size: 20, results, active: [], category: null,
    categories: datasets.map((d) => ({ id: d.id, title: d.title, count: 5, active: false })),
    facets: ['Country', 'Sector', 'Type'].map((label) => ({ id: label, label, values: Array.from({ length: 12 }, (_, i) => ({ id: `${label}:${i}`, label: `${label} ${i}`, count: 2, active: false })) })),
  };
}

const browser = await chromium.launch();
try {
  for (const [w, h, touch] of [[1440, 900, false], [390, 844, true], [320, 568, true]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
    await ctx.route('**/*', (route) => {
      const u = new URL(route.request().url());
      if (u.origin !== BASE) return route.abort();
      if (!u.pathname.startsWith('/v1/')) {
        const path = join(root, u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname);
        if (!path.startsWith(root + sep) || !existsSync(path) || !statSync(path).isFile()) return route.abort();
        return route.fulfill({ path });
      }
      const body = answer(u);
      return route.fulfill({ status: body ? 200 : 401, contentType: 'application/json', body: JSON.stringify(body ?? {}) });
    });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const shot = (name) => shots && p.screenshot({ path: join(shots, `${w}-${name}.png`) });
    const overflow = () => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    // The first title and its text are fully on screen, below the sticky header.
    const visible = () => p.evaluate(() => {
      const head = document.querySelector('header').getBoundingClientRect().bottom;
      const on = (n) => { const r = n?.getBoundingClientRect(); return Boolean(r && r.height && r.top >= head - 1 && r.bottom <= innerHeight); };
      const li = document.querySelector('.gs-res li');
      return on(document.querySelector('#gs-q')) && on(li?.querySelector('.gs-title')) && on(li?.querySelector('.gs-desc, .gs-snip'));
    });
    const hits = (text) => p.waitForFunction((t) => document.querySelector('.gs-res .gs-title')?.textContent.includes(t), text);

    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    const form = await p.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const b = r('#home-search button[type=submit]'), q = r('#q');
      return { beside: b.left >= q.right && Math.abs(b.top + b.height / 2 - q.top - q.height / 2) < 4, width: q.width, height: b.height, right: b.right };
    });
    check(form.beside && form.height >= 44 && form.right <= w && form.width >= 120, `${w}: home box and Search button side by side (${Math.round(form.width)} px box)`);
    check(await overflow() <= 0, `${w}: home without sideways scroll`);
    if (!touch) { await p.keyboard.press('/'); check(await p.evaluate(() => document.activeElement.id) === 'q', `${w}: / reaches the box`); }
    await p.fill('#q', 'LatentWorlds');
    await p.locator('#home-search').scrollIntoViewIfNeeded();
    await shot('home');
    if (touch) await p.tap('#home-search button[type=submit]'); else await p.press('#q', 'Enter');
    await p.waitForSelector('.gs-desc');
    check(p.url() === `${BASE}/app/#search?q=LatentWorlds` && await p.textContent('.gs-desc') === TEXT, `${w}: ${touch ? 'the button' : 'Enter'} opens the search with the description`);
    await p.waitForTimeout(400);
    check(await visible(), `${w}: from home, box, first title and text on screen`);
    check(await overflow() <= 0, `${w}: results without sideways scroll`);
    await shot('latentworlds');
    await p.goBack();
    check(new URL(p.url()).pathname === '/', `${w}: Back returns home`);

    for (const path of ['/humanoids/unitree-g1-138/', '/news/', '/insurance/', '/status/', '/es/despliegue-de-robots/']) {
      await p.goto(BASE + path);
      const label = `${w} ${path}`, es = path.startsWith('/es/');
      const box = p.locator('#wh-catalogue-q'), submit = p.locator('#wh-catalogue-search button[type=submit]');
      check(await p.locator('form[action="/app/"] input[name=q]').count() === 1 &&
        await box.isVisible() && (await submit.innerText()).trim().toLowerCase() === (es ? 'buscar' : 'search'),
      `${label}: one global search in the page language`);
      const field = await box.boundingBox(), button = await submit.boundingBox();
      check(field.x >= 0 && field.width >= 120 && button.height >= 44 && button.x + button.width <= w &&
        button.y + button.height <= h && await overflow() <= 0, `${label}: visible controls without sideways scroll`);
      if (path === '/news/') {
        await p.press('#ed-q', '/');
        check(await p.inputValue('#ed-q') === '/' && await box.inputValue() === '', `${label}: / stays in the local filter`);
      }
      if (path.startsWith('/humanoids/')) {
        await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await p.keyboard.press('/');
        check(await box.evaluate(q => document.activeElement === q && q.getBoundingClientRect().top >=
          document.querySelector('header.top').getBoundingClientRect().bottom && q.getBoundingClientRect().bottom <= innerHeight),
        `${label}: / focuses the field in view below the sticky header`);
        await box.fill('G1');
        await box.press('Escape');
        check(await box.inputValue() === '', `${label}: Escape clears the field`);
      }
      if (es || path.startsWith('/humanoids/')) {
        await shot(es ? 'search-es' : 'search-profile');
        await box.fill('  LatentWorlds  ');
        if (touch) await submit.tap(); else await box.press('Enter');
        await p.waitForSelector('.gs-desc');
        check(p.url() === `${BASE}/app/#search?q=LatentWorlds` && await visible(), `${label}: direct result from content`);
      }
    }

    await p.goto('about:blank');
    await p.goto(`${BASE}/app/#search?q=LatentWorlds`);
    await p.waitForSelector('.gs-desc');
    check(await visible(), `${w}: direct #search address, first title and text on screen`);

    // Search again from far down the results, then pages and Back.
    await p.fill('#gs-q', 'totes');
    await p.press('#gs-q', 'Enter');
    await hits('totes result 1');
    await p.waitForTimeout(400);
    check(await visible(), `${w}: a new search shows its first hit`);
    check(!touch || await p.evaluate(() => document.activeElement.id) !== 'gs-q', `${w}: on touch the keyboard leaves the hits uncovered`);
    check(await p.evaluate(() => !document.querySelector('.gs-filters').open), `${w}: filters closed`);
    await shot('many');
    await p.locator('.gs-filters summary').click();
    check(await p.locator('[data-tag]').first().isVisible(), `${w}: filters open on request`);
    await p.locator('.gs-filters summary').click();
    await p.locator('[data-page="2"]').click();
    await hits('totes result 21');
    await p.waitForTimeout(200);
    check(await visible(), `${w}: page 2 shows its first hit`);
    await p.locator('.gs-res li').nth(15).scrollIntoViewIfNeeded();
    const y = await p.evaluate(() => scrollY);
    await p.locator('.gs-res .gs-title').nth(15).click();
    await p.waitForSelector('#db-dlg[open]');
    await p.goBack();
    await hits('totes result 21');
    await p.waitForTimeout(300);
    const back = await p.evaluate(() => scrollY);
    check(Math.abs(back - y) <= 60, `${w}: Back returns to the same hit (${Math.round(y)} -> ${Math.round(back)})`);
    check(!errors.length, `${w}: no script errors ${errors.join('; ')}`);
    await ctx.close();
  }
} finally { await browser.close(); }
if (failures.length) { console.error(`\nFAILED (${failures.length})`); process.exit(1); }
console.log('\nHome and content search checks passed');
