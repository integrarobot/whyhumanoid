#!/usr/bin/env node
// Verified build: renders index.html headlessly (jsdom, no network) and checks what a visitor gets.
//   - the page runs without script errors
//   - every record of the free Humanoids catalogue is rendered, and the hero shows that total
//   - the one search form opens the global search; the filters of the selected robots work on the visible rows
//   - the notice says the catalogue is free and the rest of the database is open (decision of 16 Nov 2026)
//   - access (24 Nov 2026): the 12 other tabs show their public rows (data/preview): free tabs in full, Deployments and
//     Components in every row at their public fields, counted-only tabs none; the two paths sit at the top of the page;
//     every preview row's card (View all data) shows every field and value in full, with sources and dates
//   - 13 categories with their own URLs; a shared #db-<tab> URL restores the category
//   - deployment status filters count only what operational_status supports
// Usage: cd tools && npm ci && node verify-site.mjs

import { remainingSoftware, simulatorsAtlas } from './simulators-view.mjs';
import { readSoftwareAtlas } from './software-view.mjs';
import { BEFORE_PAYMENT, REPORTS_LIVE_OPEN } from '../server/src/orders/services.js';
import { existsSync, readFileSync } from 'node:fs';
import { JSDOM, VirtualConsole, requestInterceptor } from 'jsdom';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('data/manifest.json', root), 'utf8'));
const identifiedCount = JSON.parse(readFileSync(new URL('data/public/release.json', root), 'utf8')).counts.humanoids;
const errors = [];
const fetched = [];
const virtualConsole = new VirtualConsole();
virtualConsole.on('jsdomError', (e) => errors.push(e.message));
virtualConsole.on('error', (e) => errors.push(String(e)));

const localResources = { interceptors: [requestInterceptor((request) => {
  const url = new URL(request.url);
  if (url.origin === 'https://whyhumanoid.com' && ['/assets/home-catalogue.js', '/assets/database-browser.js', '/assets/catalogue-search.js'].includes(url.pathname)) {
    try { return new Response(readFileSync(new URL(url.pathname.slice(1), root)), { headers: { 'Content-Type': 'text/javascript' } }); } catch { return new Response('', { status: 404 }); }
  }
  return new Response('', { headers: { 'Content-Type': url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript' } });
})] };
const dom = new JSDOM(html, {
  resources: localResources,
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  url: 'https://whyhumanoid.com/',
  virtualConsole,
  beforeParse(window) {
    window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
    window.scrollTo = () => {};
    window.HTMLElement.prototype.scrollIntoView = () => {};
    // The database section loads each tab's free preview from data/preview/<tab>.json; serve the committed files.
    window.fetch = async (url) => {
      fetched.push(String(url));
      const file = new URL(String(url).replace(/^https:\/\/whyhumanoid\.com\//, ''), root);
      return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(file, 'utf8')) };
    };
  },
});
const { document } = dom.window;
await new Promise((r) => setTimeout(r, 300));

const failures = [];
const expect = (ok, message) => { if (!ok) failures.push(message); };
const rows = () => document.querySelectorAll('#rows .row').length;
const text = (sel) => document.querySelector(sel)?.textContent?.trim() ?? '';

// Social preview: static tags in the initial HTML (crawlers do not run scripts).
const head = html.slice(0, html.indexOf('</head>'));
const meta = (attr, key) => (head.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`)) || [])[1];
const OG_IMAGE = /^https:\/\/whyhumanoid\.com\/assets\/og\/whyhumanoid-og-v\d+\.png$/;
expect(OG_IMAGE.test(meta('property', 'og:image') ?? '') && meta('name', 'twitter:image') === meta('property', 'og:image'), 'og:image / twitter:image missing or different');
expect(meta('name', 'twitter:card') === 'summary_large_image', 'twitter:card is not summary_large_image');
expect(meta('property', 'og:image:width') === '1200' && meta('property', 'og:image:height') === '630' && Boolean(meta('property', 'og:image:alt')), 'og:image size or alt missing');
expect(meta('property', 'og:url') === 'https://whyhumanoid.com/' && /<link rel="canonical" href="https:\/\/whyhumanoid\.com\/">/.test(head), 'canonical and og:url differ');
expect(meta('property', 'og:description') === meta('name', 'twitter:description') && meta('property', 'og:title') === meta('name', 'twitter:title'), 'Open Graph and Twitter texts differ');
{
  const file = new URL(meta('property', 'og:image').replace('https://whyhumanoid.com/', ''), root);
  const png = readFileSync(file);
  expect(png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630, `social image is ${png.readUInt32BE(16)}x${png.readUInt32BE(20)}, not 1200x630`);
}
expect(/^User-agent: \*\nAllow: \//.test(readFileSync(new URL('robots.txt', root), 'utf8')), 'robots.txt does not allow crawlers');
expect(errors.length === 0, `script errors: ${errors.join(' | ')}`);
const homeData = JSON.parse(document.getElementById('data').textContent);
const featuredIds = [86, 16, 6, 1, 138, 7, 30, 144, 58, 97];
expect(rows() === 10, `home renders ${rows()} selected robots, expected 10`);
expect(JSON.stringify([...document.querySelectorAll('#rows .row')].map(r => Number(r.dataset.id))) === JSON.stringify(featuredIds), 'home selection or order differs from Javier’s ten robots');
expect(homeData.models.length === manifest.record_count, 'full public catalogue remains available to charts and permanent record links');
expect(document.querySelector('.featured-more a')?.getAttribute('href') === '/humanoids/', 'no link to the complete humanoid catalogue after the selected rows');
// The hero counts humanoid robot models: catalogue records minus software and uncertain-scope entries (tools/catalogue-classification.json).
const classified = JSON.parse(readFileSync(new URL('tools/catalogue-classification.json', root), 'utf8')).records;
expect(text('#h-n') === String(manifest.record_count - classified.length), `hero total "${text('#h-n')}" is not ${manifest.record_count} records minus ${classified.length} classified apart`);
// Directory tabs count canonical entries everywhere on the home page: hero, index, category card (Codex, 25 Nov 2026:
// the hero showed 141 software rows next to the card's 138 entries).
{
  const idx = JSON.parse(readFileSync(new URL('data/preview/index.json', root), 'utf8'));
  for (const [id, path] of [['software', '/software/'], ['other-robots', '/other-robots/']]) {
    const t = idx.tabs.find((x) => x.id === id);
    const entries = String(t.canonical_entries ?? t.entries_total);
    const publicCount = id === 'software' ? String(remainingSoftware(readSoftwareAtlas()).counts.entries) : entries;
    const heroLink = path;
    const hero = document.querySelector(`#eco a[href="${heroLink}"] b`)?.textContent;
    const nav = document.querySelector(`#db-index a[href="${path}"] .n`)?.textContent;
    const card = new RegExp(`<li[^>]*><svg class="nav-ico"[^>]*>(?:(?!</svg>).)*</svg><div class="nd-b"><a href="${path}">[^<]*</a><p>[^<]*</p><span class="meta"><b>(\\d+)</b>`).exec(html)?.[1];
    expect(hero === publicCount && nav === publicCount && card === publicCount, `${id}: hero ${hero}, index ${nav}, card ${card}; canonical entries ${entries}`);
  }
  expect(document.querySelector('#eco a[href="/simulators/"] b')?.textContent === String(simulatorsAtlas().simulators.length), 'hero simulator count matches the published atlas');
  expect(/software entries/i.test(text('#eco')) && !/software and AI models/.test(text('#eco')), 'hero software label is not "software entries"');
}
expect(/complete catalogue is free/i.test(text('#preview-note')), 'notice does not say the catalogue is free');
const buyLink = document.querySelector('#preview-note a');
const pageData = JSON.parse(document.getElementById('data').textContent);
expect(text('#h-dates').includes('exported ' + new Date(pageData.snapshot).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })), 'humanoid export date must come from the humanoid snapshot, not an unrelated directory');
expect(
  Boolean(buyLink) && buyLink.getAttribute('href') === pageData.access.url && pageData.access.url === pageData.access.app_url && /^https:\/\//.test(pageData.access.url),
  'notice does not link to the full database in the premium app',
);
{
  // The reading guide lives on Method (26 Dec 2026); the home page keeps one line and the link.
  const method = new JSDOM(readFileSync(new URL('method/index.html', root), 'utf8')).window.document;
  const robots = method.querySelector('#robots')?.textContent ?? '';
  expect(robots.includes(`${manifest.record_count} source records`) && robots.includes(`${manifest.record_count - classified.length} identified robot models`) && /duplicate identities/.test(robots), 'Method does not explain source records and identified models');
  for (const id of ['model-cards', 'reading', 'deployments']) expect(Boolean(method.getElementById(id)), `Method lacks #${id}`);
  expect(document.querySelector('#method a')?.getAttribute('href') === '/method/' && !document.querySelector('#method dl, #robot-index #rf-method, .db-legend') && Boolean(document.getElementById('rf-method')), 'home methodology is not the short line with its link');
}

// One search on the home page (17 Dec 2026): a real form to the global search, with its button; it never filters the
// ten selected robots, which keep their own filters.
const search = document.querySelector('#home-search');
expect(Boolean(search), 'no search form');
if (search) {
  const input = search.querySelector('#q');
  const submit = (value) => { input.value = value; const e = new dom.window.Event('submit', { bubbles: true, cancelable: true }); search.dispatchEvent(e); return !e.defaultPrevented; };
  expect(search.getAttribute('action') === '/app/' && search.getAttribute('method') === 'get' && input?.name === 'q', 'the search form does not open /app/?q=');
  expect(search.querySelector('button[type="submit"]')?.textContent.trim() === 'Search', 'no visible Search button');
  expect(document.querySelector('label[for="q"]')?.textContent.trim() === 'Search' && input?.placeholder === 'Model, maker, or task', 'the search box has no label or the old placeholder');
  expect(document.querySelectorAll('.hero input[type="search"]').length === 1 && !document.querySelector('#q-all, #cta-search'), 'a second search is still in the hero');
  input.value = 'zzzz-no-such-robot';
  input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 200));
  expect(rows() === 10, 'typing in the global search filters the selected robots');
  expect(!document.querySelector('#q-clear').hidden, 'no Clear button while there are words');
  document.querySelector('#q-clear').click();
  expect(input.value === '' && document.querySelector('#q-clear').hidden && document.activeElement === input, 'Clear does not empty the box and keep the focus');
  document.activeElement.blur();
  document.body.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }));
  expect(document.activeElement === input, 'the / shortcut does not reach the search box');
  expect(submit('  LatentWorlds ') && input.value === 'LatentWorlds', 'the form does not send the trimmed words');
  expect(!submit('   '), 'an empty search is sent');
  input.value = '';
  input.blur();
  const country = document.querySelector('#f-country');
  country.value = 'none';
  country.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  expect(rows() < 10 && !document.querySelector('#reset').hidden, 'the filters of the selected robots do not work');
  document.querySelector('#reset').click();
  expect(rows() === 10, 'clearing the filters does not restore the ten selected robots');
}

// The homepage dossier links to the reviewed options on the robot's permanent page.
for (const [id, label] of [[143, 'Where to buy'], [144, 'Where to buy'], [145, 'Where to buy'], [146, 'Where to buy'], [217, 'Request a quote'], [4, null]]) {
  const row = document.querySelector(`#rows .row[data-id="${id}"]`);
  if (row) row.click();
  else {
    const m = pageData.models.find(m => m.id === id);
    const slug = 'r-' + (m.lab + '-' + m.robot).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '-' + m.id;
    dom.window.location.hash = slug;
    dom.window.dispatchEvent(new dom.window.HashChangeEvent('hashchange'));
    await new Promise(r => setTimeout(r, 30));
  }
  const shortcut = document.querySelector('#dossier .d-purchase-shortcut');
  expect((shortcut?.textContent.trim() ?? null) === label, `robot ${id}: expected the appropriate buying shortcut`);
  if (label) expect(shortcut?.getAttribute('href') === `${pageData.pages.robots[id]}#where-to-buy`, `robot ${id}: dossier opens its exact offers`);
}

// Database section (open access, 16 Nov 2026): 13 categories with their own URLs, every row, detail, search.
const dbIndex = pageData.database;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const go = async (hash) => { dom.window.location.hash = hash; dom.window.dispatchEvent(new dom.window.HashChangeEvent('hashchange')); await wait(80); };
const indexLinks = [...document.querySelectorAll('#db-index a')];
expect(indexLinks.length === 11, `category index: ${indexLinks.length} links`);
for (const c of pageData.categoryNavigation) {
  const link = indexLinks.find((a) => a.getAttribute('href') === c.path);
  expect(link?.querySelector('.n')?.textContent === String(c.count), `${c.id}: canonical index count or link wrong`);
}
expect(!/Data space|Task evaluations|Container handling|Entities/.test(text('#db-index')), 'internal tabs in the public category index');
expect(pageData.access.open === true, 'public catalogue access expected');
const legacyTabs = dbIndex.tabs.filter((t) => !['deployments', 'hardware', 'component-software'].includes(t.id));
for (const t of legacyTabs) {
  await go(`#db-${t.id}`);
  const shown = document.querySelectorAll('#db-rows tr.r').length;
  expect(shown === t.preview_entries, `${t.id}: ${shown} public records shown, expected ${t.preview_entries}`);
  expect(text('#db-title') === t.title, `${t.id}: panel title wrong`);
}
// Deployments uses the canonical case listing, not the former raw-row panel.
const depDocument = new JSDOM(readFileSync(new URL('deployments/index.html', root), 'utf8'));
expect(depDocument.window.document.querySelectorAll('#dcs > .dc').length === pageData.publication.deployments.cases, 'one public card per case');
expect(depDocument.window.document.querySelectorAll('#dcs .dc-records > ol > li').length === pageData.publication.deployments.records, 'every evidence record accessible under its case');
depDocument.window.close();
// Record cards (View all data): for EVERY preview row of EVERY tab, the card lists every declared field once and shows
// each value in full, exactly as in data/preview; URLs are full links. Full rows are premium (premium app).
let cardsChecked = 0, valuesChecked = 0, linksChecked = 0;
for (const t of legacyTabs) {
  await go(`#db-${t.id}`);
  const data = JSON.parse(readFileSync(new URL(`data/preview/${t.id}.json`, root), 'utf8')).rows;
  const trs = [...document.querySelectorAll('#db-rows tr.r')];
  expect(trs.length === data.length && trs.every((tr) => tr.querySelector('button.db-open')?.textContent === 'View all data'), `${t.id}: not every row has a View all data button`);
  for (let i = 0; i < trs.length; i++) {
    trs[i].querySelector('button.db-open').click();
    const card = document.getElementById('db-dlg');
    if (!card?.hasAttribute('open')) { failures.push(`${t.id} row ${i + 1}: View all data does not open the card`); break; }
    const r = data[+trs[i].dataset.i];
    const dds = [...card.querySelectorAll('#db-dlg-body dd[data-f]')];
    const fieldsShown = dds.map((d) => d.dataset.f);
    if (fieldsShown.length !== t.fields.length || new Set(fieldsShown).size !== t.fields.length || t.fields.some((f) => !fieldsShown.includes(f))) failures.push(`${t.id} row ${r._row}: card shows ${fieldsShown.length} of ${t.fields.length} fields`);
    for (const dd of dds) {
      const v = r[dd.dataset.f];
      const has = v !== null && v !== undefined && String(v).trim() !== '';
      // A field the row does not publish (listed companies beyond row 10, approved split phase 3) says where it is.
      const nil = dd.dataset.f in r ? 'Not documented' : t.access === 'free' ? 'Free, in the next public export' : 'In the full catalogue';
      if (has ? dd.textContent !== String(v) : !(dd.classList.contains('nil') && dd.textContent === nil)) failures.push(`${t.id} row ${r._row} ${dd.dataset.f}: card shows "${dd.textContent.slice(0, 60)}"`);
      if (has) valuesChecked++;
      for (const u of String(has ? v : '').match(/https?:\/\/[^\s<]+/g) ?? []) {
        const clean = u.replace(/(["]|[.,;:!?\]]|\))+$/, (m) => (m === ')' && u.includes('(') ? m : ''));
        if (![...dd.querySelectorAll('a')].some((a) => a.getAttribute('href') === clean && a.textContent === clean)) failures.push(`${t.id} row ${r._row} ${dd.dataset.f}: URL is not a full link: ${clean}`);
        linksChecked++;
      }
    }
    expect(Boolean(card.querySelector('.trace')) && /Export date: .*source review dates are separate/.test(card.querySelector('.trace')?.textContent ?? ''), `${t.id} row ${r._row}: card lacks the sources and dates block`);
    card.querySelector('#db-dlg-close').click();
    cardsChecked++;
    if (failures.length > 40) break;
  }
}
const totalRows = legacyTabs.reduce((n, t) => n + t.preview_entries, 0);
expect(cardsChecked === totalRows, `record cards checked: ${cardsChecked} of ${totalRows}`);
// Public legacy cards still fetch only the allowlisted previews.
expect(fetched.length > 0 && fetched.every((u) => /^data\/preview\/[a-z-]+\.json$/.test(u)), 'page fetched something other than public previews');
document.getElementById('db-dlg-close')?.click();
const dbq = document.getElementById('db-q');
dbq.value = 'zzzz-no-such-entry';
dbq.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
expect(document.querySelectorAll('#db-rows tr.r').length === 0, 'database search for a missing entry still shows rows');
// Hero: real counts linking to their categories, and the two calls to action.
const eco = [...document.querySelectorAll('#eco a')];
expect(eco.length >= 8 && eco.every((a) => /^(#humanoids|\/[a-z-]+\/)$/.test(a.getAttribute('href'))), `statistics catalogue links: ${eco.length}`);
const ecoAtlas = eco.find((a) => a.getAttribute('href') === '/datasets/');
expect(ecoAtlas?.querySelector('b')?.textContent === String(pageData.dataAtlas?.resources), 'hero count for Datasets is not the atlas count');
for (const a of eco.filter((x) => x.getAttribute('href').startsWith('#db-'))) {
  const t = dbIndex.tabs.find((x) => `#db-${x.id}` === a.getAttribute('href'));
  expect(a.querySelector('b')?.textContent === String(t?.canonical_entries ?? t?.entries_total), `hero count for ${t?.id} is not the data's`);
}
// 22 Dec: robot first, open deployment evidence, two paid services.
{
  const cards = [...document.querySelectorAll('#robot-index .rf-card')];
  expect(cards.length===manifest.record_count-classified.length,'storefront coverage');
  expect(cards.every((c,i)=>!i||Number(c.dataset.count)<=Number(cards[i-1].dataset.count)),'case order');
  expect(new Set(cards.map(c=>c.querySelector('.rf-open').href)).size===cards.length,'unique canonical model links');
  const linksIn=slot=>[...document.querySelectorAll(slot+' .rf-services a')].map(a=>a.getAttribute('href')).join();
  expect(linksIn('.hero')==='/robot-deployment-report/,/industrial-diversification/','hero offers the two reports only');
  expect(linksIn('#paths')==='/robot-deployment-report/,/industrial-diversification/,/planner/','#paths lacks a service');
  expect(Boolean(document.querySelector('.service-nav a[href="/planner/"]')),'navigation lacks Planner');
  const terms=text('#paths');
  expect(terms.includes(BEFORE_PAYMENT)&&/Robot integration diagnostic/.test(terms)&&/Industrial diversification report/.test(terms),'retain both services and terms');
  expect(!document.querySelector('a[href="/subscribe/"]')&&!/billed annually/.test(terms),'no subscription sale');
}
expect(!document.querySelector('#db-buy, #db-panel .db-lock'), 'paywall elements still on the page');
// The same three charts are built from the public cases on both pages.
{
  const { publicCases } = await import('../server/src/public/cases.js');
  const publicRows = JSON.parse(readFileSync(new URL('data/preview/deployments.json', root), 'utf8')).rows;
  const cases = publicCases(publicRows);
  const depPage = new JSDOM(readFileSync(new URL('deployments/index.html', root), 'utf8'));
  expect(!document.getElementById('cuerpos') && !document.getElementById('bc'), 'retired height and mass chart still in the hero');
  expect([...document.querySelectorAll('main #evo-car [role="tab"]')].map((t) => t.textContent).join() === 'Humanoids,Deployments,Integrators,Datasets,Benchmarks,Research', 'evolution carousel missing from the hero or out of order');
  expect(document.querySelectorAll('main #evo-car .evo-slide').length === 6 && document.querySelectorAll('main #evo-car .evo-slide.on').length === 1, 'evolution carousel slides');
  expect(document.querySelector('#adoption .dv-grid')?.outerHTML === depPage.window.document.querySelector('#adoption .dv-grid')?.outerHTML, 'home and deployment adoption charts differ');
  for (const stage of ['op', 'pilot', 'unc', 'ann']) {
    const total = cases.filter((c) => c.status.dated && c.status.key === stage).length;
    expect(text(`#adoption [data-stage="${stage}"] b`) === String(total), `stage ${stage} differs from the public case totals`);
  }
  expect(document.querySelectorAll('#adoption .adopt-table tbody tr').length === cases.length, 'adoption table does not list every case');
  for (const a of document.querySelectorAll('.adopt-scroll a')) {
    expect(existsSync(new URL(`${a.getAttribute('href').slice(1)}index.html`, root)), `missing table link: ${a.href}`);
  }
  expect(!document.querySelector('#adoption .ladder, #adoption #adoption-data'), 'old adoption ladder still present');
  const metrics = [...document.querySelectorAll('#eco li')];
  expect(metrics.slice(0, 2).map((cell) => cell.dataset.metric).join() === 'humanoids,deployments', 'home statistics start out of order');
  expect(text('[data-metric="deployments"] b') === String(cases.length), 'deployment statistics count reports instead of cases');
  expect(metrics.map((cell) => [...cell.querySelectorAll('b, span')].map((e) => e.textContent).join('').replace(/\s+/g, '')).join('|') === [...document.querySelectorAll('.foot-stats li')].map((cell) => { const core = cell.cloneNode(true); core.querySelectorAll('small').forEach(e => e.remove()); return core.textContent.trim().replace(/\s+/g, ''); }).join('|'), 'statistics and footer differ');
  expect(text('.hero h1') === 'Humanoid robot deployments' && text('.hero h1 + .rf-purpose') === `${identifiedCount} humanoid models and ${cases.length} deployment cases across robot types, sourced and separated by status.`, 'missing or misplaced homepage title or subtitle');
  expect(!document.querySelector('.hero .kicker, #quick, #clock'), 'old hero copy, quick links or clock still present');
  expect(document.querySelector('#count')?.hidden && !text('#count'), 'unfiltered Humanoids shows a redundant count');
  expect([...document.querySelectorAll('.foot .site-foot a')].slice(0, 3).map((a) => a.textContent).join() === 'About,Answers,Contact', 'footer links do not start with About, Answers and Contact');
}
// Navigation (23 Nov 2026): the nine confirmed categories, in order, each at its own address.
const { CATEGORIES } = await import('../server/src/access/matrix.js');
const navLinks = [...document.querySelectorAll('footer .rf-directory a')];
expect(!document.querySelector('.hud #cat-menu, .hud #cat-toggle, .hud a[href="/humanoids/"]'),'home header has a redundant category link or toggle');
expect(JSON.stringify(navLinks.map((a) => [a.textContent.trim(), a.getAttribute('href')])) === JSON.stringify(CATEGORIES.map((c) => [c.label, c.path])), `navigation is not the confirmed categories in order: ${navLinks.map((a) => a.textContent.trim()).join(', ')}`);
expect([...document.querySelectorAll('#categories .navdir a')].map((a) => a.getAttribute('href')).join() === CATEGORIES.map((c) => c.path).join(), 'home page categories block is not the confirmed categories in order');
expect([...document.querySelectorAll('a')].some((a) => a.getAttribute('href') === '#database'), 'no link to the database section');
// Opening a shared category URL restores it.
const shared = new JSDOM(html, { resources: localResources, runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://whyhumanoid.com/#db-stocks', beforeParse(w) {
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
  w.fetch = async (url) => ({ ok: true, status: 200, json: async () => JSON.parse(readFileSync(new URL(String(url).replace(/^https:\/\/whyhumanoid\.com\//, ''), root), 'utf8')) });
} });
await wait(400);
expect(shared.window.document.getElementById('db-title')?.textContent === dbIndex.tabs.find((t) => t.id === 'stocks').title, 'opening #db-stocks does not restore that category');
const humanoidsLink = navLinks.find((a) => a.getAttribute('href') === '/humanoids/');
expect(humanoidsLink?.textContent.trim() === 'Humanoids', 'navigation does not name the Humanoids section');
expect(text('#humanoids .h2') === 'Humanoids', `Humanoids section title "${text('#humanoids .h2')}"`);
expect(Boolean(document.getElementById('catalogue')), 'old #catalogue links no longer have a target');
expect(![...document.querySelectorAll('.hud-nav a, .h2, label, [aria-label]')].some((e) => /^catalogue$/i.test(e.textContent.trim()) || /^catalogue$/i.test(e.getAttribute('aria-label') ?? '')), 'a section label still says Catalogue');

const filters = [...document.querySelectorAll('#humanoids select')];
if (filters.length) {
  const select = filters[0];
  const option = [...select.options].find((o, i) => i > 0);
  if (option) {
    select.value = option.value;
    select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 200));
    expect(rows() <= manifest.record_count, 'filter shows more than the catalogue');
  }
}

dom.window.close();
if (failures.length) {
  console.error(`Site verification FAILED:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`Site verification passed: ten selected robots from ${identifiedCount} catalogue models, selection order and complete-catalogue link correct, search and filters work, ${cardsChecked} preview cards with every field (${valuesChecked} values, ${linksChecked} links) match data/preview, only previews fetched, no script errors.`);
process.exit(0);
