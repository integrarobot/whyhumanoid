// One search from the home page to its hits (17 Dec 2026): the home form opens the app's search, and the app shows a lone
// Software hit with its catalogue description, read by exact id, as text, and never over a newer search.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { buildApp } from './build-app.mjs';
import { NO_PRICE, PRICES, compactAmount, priceLabel } from './home-prices.mjs';

const root = new URL('../', import.meta.url);
const ID = 'sw_f04QrQCpcHix66su';
const DESCRIPTION = 'Company developing <img src=x onerror=alert(1)> data infrastructure & tools.';
const hit = (title, id) => ({ category: 'software', category_title: 'Software', id, title, link: `software/${id}`, snippet: { label: 'url', text: '…home/20261209071256/en/LatentWorlds-Raises', marks: [[27, 39]] } });
const until = async (f) => { for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); return f(); };

// net is read on every request, so a test can bring the service back (search: 200 | a status | 'throw') or a site file.
function open(url, { hits = { LatentWorlds: [hit('LatentWorlds', ID)] }, rows = [{ id: `${ID}x`, description: 'Near id' }, { id: ID, description: DESCRIPTION }], hold = {}, net = {}, pages = null } = {}) {
  net = { search: 200, datasets: 200, list: [], files: {}, ...net };
  let html = buildApp()['index.html'];
  if (pages) html = html.replace(/(<script[^>]*id="wh-pages"[^>]*>)[\s\S]*?(<\/script>)/, (_, a, b) => a + JSON.stringify(pages) + b);
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, calls = [];
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.scrollTo = () => {};
  w.fetch = async (path) => {
    const u = new URL(path, w.location.href);
    calls.push(u);
    const q = u.searchParams.get('q');
    if (hold[q ?? u.pathname]) await hold[q ?? u.pathname];
    if (u.pathname === '/v1/search' && net.search === 'throw') throw new TypeError('Failed to fetch');
    const results = hits[q] ?? [];
    const [status, body] = u.pathname === '/v1/datasets' ? (net.datasets === 200 ? [200, { datasets: net.list }] : [net.datasets, {}])
      : u.pathname === '/v1/me' ? [401, {}]
      : u.pathname === '/v1/search' ? (net.search === 200 ? [200, { scope: 'preview', total: results.length, page: 1, pages: 1, page_size: 20, active: [], category: null, facets: [], categories: [], results }] : [net.search, { error: 'unavailable' }])
      : u.pathname === '/v1/datasets/software/preview' ? (rows ? [200, { rows, total_rows: rows.length }] : [503, {}])
      : net.files[u.pathname] ? [200, net.files[u.pathname]]
      : [503, {}];
    return { status, json: async () => body };
  };
  w.eval(readFileSync(new URL('app/premium.js', root), 'utf8'));
  return { w, d: w.document, calls, net };
}

test('the home form is the only search in the hero and opens /app/?q=', () => {
  const d = new JSDOM(readFileSync(new URL('index.html', root), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '')).window.document;
  const form = d.querySelector('.hero form[role="search"]');
  assert.equal(form.getAttribute('action'), '/app/');
  assert.equal(form.getAttribute('method'), 'get');
  assert.equal(form.querySelector('input[type="search"]').name, 'q');
  assert.equal(form.querySelector('button.primary[type="submit"]').textContent, 'Search');
  assert.equal(d.querySelectorAll('.hero a[href^="/app/#search"]').length, 0);
});

for (const url of ['https://whyhumanoid.com/app/?q=LatentWorlds', 'https://whyhumanoid.com/app/#search?q=LatentWorlds']) {
  test(`a lone Software hit shows its description as text: ${new URL(url).search || new URL(url).hash}`, async () => {
    const { w, d, calls } = open(url);
    try {
      assert(await until(() => d.querySelector('.gs-res .gs-desc')));
      assert.equal(d.querySelector('.gs-desc').textContent, DESCRIPTION);
      assert.equal(d.querySelector('.gs-desc').children.length, 0);
      assert.equal(d.querySelector('.gs-snip'), null);
      assert.equal(d.querySelector('.gs-title').getAttribute('href'), `#software/${ID}`);
      assert.equal(w.location.hash, '#search?q=LatentWorlds');
      assert.equal(d.querySelector('#gs-q').value, 'LatentWorlds');
      assert.equal(d.querySelector('#gs-head').textContent, '1 result for “LatentWorlds”');
      assert.equal(calls.filter((u) => u.pathname === '/v1/search').length, 1);
    } finally { w.close(); }
  });
}

test('without an exact id, or without the public data, the snippet stays', async () => {
  for (const rows of [[{ id: `${ID}x`, description: 'Near id' }], null]) {
    const { w, d, calls } = open('https://whyhumanoid.com/app/#search?q=LatentWorlds', { rows });
    try {
      assert(await until(() => calls.some((u) => u.pathname === '/v1/datasets/software/preview')));
      await new Promise((r) => setTimeout(r, 30));
      assert(d.querySelector('.gs-snip'));
      assert.equal(d.querySelector('.gs-desc'), null);
    } finally { w.close(); }
  }
});

test('a late description never lands on a newer search, nor a late answer on one served from memory', async () => {
  let releaseRows, releaseSlow;
  const hold = { '/v1/datasets/software/preview': new Promise((r) => { releaseRows = r; }), slow: new Promise((r) => { releaseSlow = r; }) };
  const other = { ...hit('Other', 'x'), category: 'humanoids', link: 'humanoids/x' };
  const { w, d } = open('https://whyhumanoid.com/app/#search?q=LatentWorlds', { hold, hits: { LatentWorlds: [hit('LatentWorlds', ID)], other: [other], slow: [{ ...other, title: 'Slow' }] } });
  const title = () => d.querySelector('.gs-title')?.textContent;
  const search = (q) => { d.querySelector('#gs-q').value = q; d.querySelector('#gs-form').dispatchEvent(new w.Event('submit', { cancelable: true })); };
  try {
    assert(await until(() => title() === 'LatentWorlds'));
    search('other');
    assert(await until(() => title() === 'Other'));
    releaseRows();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(d.querySelector('.gs-desc'), null);
    search('slow');
    search('other'); // kept in memory
    releaseSlow();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(title(), 'Other');
  } finally { w.close(); }
});

// Outage fallback (17 Dec 2026): the search service fails (D1 quota), so an unfiltered query gets a labelled name search
// over the public files the site already ships.
const SOFTWARE_URL = 'https://latentworlds.example/about';
const FILES = () => ({
  '/data/preview/software.json': { rows: [
    { name: 'LatentWorlds', description: DESCRIPTION, canonical: true, url: SOFTWARE_URL },
    { name: 'LatentWorlds', description: DESCRIPTION, canonical: false, url: SOFTWARE_URL }, // the same entry in a second list
    { name: 'LatentWorlds Studio', description: 'Another tool.', url: 'javascript:alert(1)' },
    { name: 'Latent', description: 'Not this one.', url: 'https://latent.example/' },
  ] },
  '/data/humanoids-catalogue.json': { records: [{ id: 1, Lab: '1X', Robot: 'NEO' }, { id: 2, Lab: 'Acme', Robot: '1X2' }, { id: 3, Lab: 'LatentWorlds', Robot: 'Unpublished' }] },
  '/data/pages.json': { robots: { 1: '/humanoids/1x-neo-1/', 2: '/humanoids/acme-1x2-2/' } },
  '/data/public/projection.json': { companies: [{ id: 'mfr_1x', name: '1X' }, { id: 'org_1x_partners', name: '1X Partners' }, { id: 'mfr_acme', name: 'Acme' }] },
});
const PAGES = { companies: { mfr_1x: '/companies/1x/', mfr_acme: '/companies/acme/' } };
const LIST = [{ id: 'deployments', title: 'Deployments' }, { id: 'software', title: 'Software' }];
const head = (d) => d.querySelector('#gs-head')?.textContent;
const siteCalls = (calls) => calls.filter((u) => u.pathname.startsWith('/data/'));
const previewCalls = (calls) => calls.filter((u) => /^\/v1\/datasets\/[^/]+\/preview$/.test(u.pathname));

for (const [label, url, net] of [
  ['#search, 500', 'https://whyhumanoid.com/app/#search?q=LatentWorlds', { search: 500, list: LIST }],
  ['/app/?q=, no answer, no category list', 'https://whyhumanoid.com/app/?q=LatentWorlds', { search: 'throw', datasets: 503 }],
]) {
  test(`a failed search gives a labelled public name search: ${label}`, async () => {
    const { w, d, calls } = open(url, { net: { ...net, files: FILES() }, pages: PAGES });
    try {
      assert(await until(() => head(d)?.startsWith('Limited')));
      assert.equal(head(d), 'Limited name search for “LatentWorlds”');
      assert.equal(w.location.hash, '#search?q=LatentWorlds');
      assert.equal(d.querySelector('#gs-q').value, 'LatentWorlds');
      const items = [...d.querySelectorAll('.gs-res li')];
      // The exact name first; the membership row is not a second entry; no partial word, no robot without a public page.
      assert.deepEqual(items.map((li) => li.querySelector('.gs-title').textContent), ['LatentWorlds', 'LatentWorlds Studio']);
      assert.deepEqual(items.map((li) => li.querySelector('.lbl').textContent), ['Software', 'Software']);
      // The public description as text, its source linked by domain, and no made-up record link.
      assert.equal(items[0].querySelector('.gs-desc').textContent, DESCRIPTION);
      assert.equal(items[0].querySelector('.gs-desc').children.length, 0);
      assert.equal(items[0].querySelector('.gs-src a').href, SOFTWARE_URL);
      assert.equal(items[0].querySelector('.gs-src a').textContent, 'latentworlds.example');
      assert.equal(d.querySelector('#db-panel').querySelectorAll('img, a[href^="#"], a[href^="javascript"]').length, 0);
      assert.equal(items[1].querySelector('.gs-src'), null);
      // An honest notice after the matches, no totals, no filters.
      const note = d.querySelector('.gs-outage');
      assert(note && items[1].compareDocumentPosition(note) & w.Node.DOCUMENT_POSITION_FOLLOWING);
      assert.match(note.textContent, /temporarily unavailable.*Only public humanoid, company and software names/);
      assert.doesNotMatch(d.querySelector('#db-panel').textContent, /\d+ results?\b|\bof \d+/);
      assert.equal(d.querySelector('.gs-filters'), null);
      // Fallback files only, each once; no category previews while the service is down.
      assert.equal(siteCalls(calls).length, 4);
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(previewCalls(calls).length, 0);
    } finally { w.close(); }
  });
}

test('companies and robots link only to their exact public pages, exact names first, no word conflation', async () => {
  const { w, d } = open('https://whyhumanoid.com/app/#search?q=1X', { net: { search: 503, files: FILES() }, pages: PAGES });
  try {
    assert(await until(() => d.querySelector('.gs-res')));
    const items = [...d.querySelectorAll('.gs-res li')];
    assert.deepEqual(items.map((li) => [li.querySelector('.lbl').textContent, li.querySelector('.gs-title').textContent, li.querySelector('.gs-title').href]), [
      ['Company', '1X', 'https://whyhumanoid.com/companies/1x/'],
      ['Humanoid robot', 'NEO by 1X', 'https://whyhumanoid.com/humanoids/1x-neo-1/'],
    ]);
  } finally { w.close(); }
});

test('never on 401 or 403, never on a valid empty answer, never with filters', async () => {
  for (const [url, search, text] of [
    ['https://whyhumanoid.com/app/#search?q=LatentWorlds', 401, 'Search is not available right now. Try again in a moment.'],
    ['https://whyhumanoid.com/app/#search?q=LatentWorlds', 403, 'Search is not available right now. Try again in a moment.'],
    ['https://whyhumanoid.com/app/#search?q=Nothing', 200, 'No results for “Nothing”'],
    ['https://whyhumanoid.com/app/#search?q=LatentWorlds&category=software', 500, 'Search is not available right now. Try again in a moment.'],
    ['https://whyhumanoid.com/app/#search?q=LatentWorlds&tags=x', 500, 'Search is not available right now. Try again in a moment.'],
  ]) {
    const { w, d, calls } = open(url, { net: { search, files: FILES() }, pages: PAGES });
    try {
      assert(await until(() => d.querySelector('#db-panel').textContent.includes(text)), `${search} ${url}`);
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(siteCalls(calls).length, 0);
      assert.equal(d.querySelector('.gs-outage'), null);
    } finally { w.close(); }
  }
});

test('retry returns to the normal search; a list that failed is read again; a loaded one is not', async () => {
  const files = FILES();
  const software = files['/data/preview/software.json'];
  delete files['/data/preview/software.json'];
  const { w, d, calls, net } = open('https://whyhumanoid.com/app/#search?q=LatentWorlds', { net: { search: 500, files }, pages: PAGES });
  const retry = () => d.querySelector('[data-retry]').click();
  try {
    // Partial: nothing matches in the lists that were read, said after the (empty) matches, with a retry.
    assert(await until(() => d.querySelector('.gs-outage')));
    assert.equal(d.querySelector('.gs-none').textContent, 'No matching name found in the available lists.');
    assert.match(d.querySelector('.gs-outage').textContent, /could not be read/);
    net.files['/data/preview/software.json'] = software;
    retry();
    assert(await until(() => d.querySelector('.gs-res li')));
    assert.equal(siteCalls(calls).filter((u) => u.pathname === '/data/preview/software.json').length, 2);
    assert.equal(siteCalls(calls).filter((u) => u.pathname === '/data/pages.json').length, 1);
    assert.doesNotMatch(d.querySelector('.gs-outage').textContent, /could not be read/);
    net.search = 200;
    retry();
    assert(await until(() => head(d) === '1 result for “LatentWorlds”'));
    assert.equal(d.querySelector('.gs-outage'), null);
    assert.equal(d.querySelector('.gs-title').getAttribute('href'), `#software/${ID}`);
  } finally { w.close(); }
});

test('a slow fallback never overwrites a newer search', async () => {
  let release;
  const hold = { '/data/pages.json': new Promise((r) => { release = r; }) };
  const other = { ...hit('Other', 'x'), category: 'humanoids', link: 'humanoids/x' };
  const { w, d, net } = open('https://whyhumanoid.com/app/#search?q=LatentWorlds', { hold, hits: { other: [other] }, net: { search: 500, files: FILES() }, pages: PAGES });
  try {
    await new Promise((r) => setTimeout(r, 30));
    net.search = 200;
    d.querySelector('#gs-q').value = 'other';
    d.querySelector('#gs-form').dispatchEvent(new w.Event('submit', { cancelable: true }));
    assert(await until(() => d.querySelector('.gs-title')?.textContent === 'Other'));
    release();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(d.querySelector('.gs-title').textContent, 'Other');
    assert.equal(d.querySelector('.gs-outage'), null);
  } finally { w.close(); }
});

test('one match needs no directory or filters and keeps the full source URL behind its domain', async () => {
  const url = 'https://www.example.org/articles/robot-data?one=1&two=2';
  const { w, d } = open('https://whyhumanoid.com/app/#search?q=LatentWorlds', {
    rows: [{ id: ID, description: 'Public description. Source: ' + url + ' (reviewed 2026-12-10).' }]
  });
  try {
    const source = await until(() => d.querySelector('.gs-desc a'));
    assert.equal(source.href, url);
    assert.equal(source.textContent, 'example.org');
    assert.equal(d.querySelector('.gs-filters'), null);
    assert.equal(d.querySelector('#db-index').closest('details').open, false);
  } finally { w.close(); }
});

// Home copy and card prices (26 Dec 2026).
const site = (f) => readFileSync(new URL(f, root), 'utf8');
const records = () => JSON.parse(site('data/humanoids-catalogue.json')).records;

test('card prices are derived from the literal record text, in its own currency', () => {
  assert.equal(priceLabel(142, 'Robots Europa (retailer) lists EUR 124,182.12, tax basis not stated'), '€124k');
  assert.equal(priceLabel(138, 'USD 13.5K for G1 base (tax excluded)'), '$13.5k');
  assert.equal(priceLabel(1, 'USD 20,000 purchase or USD 499/month subscription'), '$20k or $499/month');
  assert.equal(priceLabel(173, 'About JPY 18 million (ITmedia)'), 'About ¥18M');
  assert.equal(priceLabel(23, 'Offered as robot-as-a-service (maker)'), 'RaaS');
  // No public price: nothing is shown.
  for (const s of ['', null, 'Not disclosed', 'Contact sales', 'Delivery in 2027']) assert.equal(priceLabel(9999, s), null);
  assert.equal(priceLabel(161, 'Store shows USD 999,999.00, which looks like a placeholder'), null);
  // A changed or unreviewed amount is never repeated as a figure.
  assert.equal(priceLabel(142, 'Robots Europa (retailer) lists EUR 99,000'), 'See terms');
  assert.equal(priceLabel(161, 'USD 50,000'), 'See terms');
  assert.equal(priceLabel(9999, 'EUR 5,000'), 'See terms');
  assert.deepEqual([499, 1688, 13500, 35823.14, 124182.12, 18e6].map(compactAmount), ['499', '1.69k', '13.5k', '35.8k', '124k', '18M']);
  for (const id of Object.keys(PRICES)) assert.ok(!NO_PRICE[id], `${id} is both priced and unpriced`);
});

test('every home card keeps the exact recorded price text beside its label, and no card shows an empty price', () => {
  const d = new JSDOM(site('index.html')).window.document;
  const byId = new Map(records().map((r) => [String(r.id), r]));
  const cards = [...d.querySelectorAll('#robot-index .rf-card')];
  let priced = 0;
  for (const card of cards) {
    const id = /-(\d+)\/(?:#|$)/.exec(card.querySelector('.rf-open').getAttribute('href'))[1];
    const digit = card.querySelector('.rf-name').textContent === 'Digit';
    const text = byId.get(id)['Price / availability'];
    const label = digit ? 'RaaS' : priceLabel(Number(id), text);
    assert.equal(card.querySelector('.rf-price')?.textContent ?? null, label, id);
    if (label && !digit) { priced++; assert.equal(card.querySelector('.rf-terms p').textContent, text, id); }
    assert.ok(!label || card.querySelector('.rf-terms a[href$="#sources-checks"]'), id);
    assert.doesNotMatch(card.textContent, /price (undisclosed|unverified)|no confirmed price/i, id);
  }
  assert.ok(priced > 50, `${priced} priced cards`);
  d.defaultView.close();
});

test('the growth chart closes with one line whose figures come from the chart data, and keeps its controls', () => {
  const d = new JSDOM(site('index.html')).window.document;
  const c = JSON.parse(site('data/evolution/charts.json')).charts.find((x) => x.id === 'humanoids');
  const slide = d.querySelector('#evo-s-0'), years = c.columns.filter((x) => x.value).map((x) => x.key);
  const dated = c.columns.reduce((n, x) => n + x.value, 0);
  assert.equal(d.getElementById('evo-car-h').textContent, 'Growth over time');
  assert.equal(slide.querySelector('h3').textContent, 'Models introduced per year');
  assert.equal(slide.querySelector('.evo-foot').textContent, `${dated} dated models (${years[0]}–${years.at(-1)}) · ${c.undated.models} without date · View all humanoids →`);
  assert.equal(slide.querySelectorAll('.evo-sum, .evo-go, .evo-cov, .evo-unknown-n').length, 1);
  assert.equal(dated + c.undated.models, c.final.total);
  for (const s of ['.evo-prev', '.evo-pp', '.evo-next', '.evo-track']) assert.ok(d.querySelector(`#evo-car ${s}`), s);
  d.defaultView.close();
});
