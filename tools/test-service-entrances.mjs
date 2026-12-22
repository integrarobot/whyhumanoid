import { isOrderable as dvOrderable } from './diversification/offer.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { CATEGORIES, publicMatrix } from '../server/src/access/matrix.js';
import { PLAN } from '../server/src/pricing.js';
import { REPORT_PRICE, REPORT_SERVICES, INVESTMENT_THESIS_PRICE } from '../server/src/orders/services.js';
import { applyBrand } from './brand-view.mjs';
import { removeHomeCategoryMenu } from './build-site.mjs';

const root = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const doc = f => new JSDOM(read(f)).window.document;

test('service entrances stay distinct from the ordered catalogue, including the subscriber app', () => {
  for (const [file, current] of [['index.html', null], ['planner/index.html', '/planner/'], ['reports/index.html', '/reports/'], ['research/index.html', null]]) {
    const d = doc(file), nav = d.querySelector('header .service-nav');
    assert.deepEqual([...nav.querySelectorAll('a')].map(a => [a.textContent, a.getAttribute('href')]), [['Planner', '/planner/'], ['Reports', '/reports/'], ['Sign in', '/app/']], file);
    assert.equal(nav.querySelector('[aria-current]')?.getAttribute('href') ?? null, current, file);
    const bar = nav.closest('.subscriber-bar');
    assert.ok(bar.previousElementSibling.contains(d.querySelector('header .brand')), file);
    assert.ok(nav.querySelector('.session-exit').hidden, file);
    if (file === 'index.html') {
      // Home only (22 Dec 2026): no category link, no Categories toggle and no empty category nav in the header.
      const header = d.querySelector('header.hud');
      assert.equal(d.getElementById('cat-menu'), null, file);
      assert.equal(d.getElementById('cat-toggle'), null, file);
      assert.equal(header.querySelectorAll('nav.cats, .hud-nav.cats, .cat-toggle, [aria-controls="cat-menu"]').length, 0, file);
      assert.ok(![...header.querySelectorAll('a')].some(a => CATEGORIES.some(c => a.getAttribute('href') === c.path)), file);
      assert.deepEqual([...header.querySelectorAll('nav')].map(n => n.className), ['service-nav'], file);
      for (const el of header.querySelectorAll('nav')) assert.ok(el.querySelector('a'), `${file}: no empty nav`);
      // Kept: logo, clock and checked date, services.
      assert.ok(bar.previousElementSibling.querySelector('.brand img.wh-logo'), file);
      assert.ok(bar.previousElementSibling.contains(d.getElementById('clock')), file);
      assert.match(d.getElementById('age').textContent, /^Humanoid records checked up to \d{1,2} [A-Z][a-z]{2} \d{4}$/, file);
    } else {
      // Inner pages keep their navigation as it is.
      assert.ok(bar.previousElementSibling.contains(d.getElementById('cat-menu')), file);
      assert.ok(d.getElementById('cat-toggle'), file);
      assert.deepEqual([...d.querySelectorAll('#cat-menu a')].map(a => a.getAttribute('href')), ['/humanoids/'], file);
    }
    assert.deepEqual([...d.querySelectorAll('footer .rf-directory a')].map(a => a.getAttribute('href')), CATEGORIES.map(c => c.path), file);
    d.defaultView.close();
  }
  const app = doc('app/index.html'), appNav = app.querySelector('header nav.subscriber-bar');
  assert.deepEqual([...appNav.querySelectorAll('a')].map(a => a.getAttribute('href')), ['#planner', '#reports', '#watchlists', '#keys']);
  assert.ok(appNav.querySelector('#signout'));
  assert.ok(appNav.querySelector('#nav-signin'));
  app.defaultView.close();
  const matrix = publicMatrix();
  assert.deepEqual(matrix.subscription.unlocks, ['planner', 'agents']);
  assert.equal(matrix.subscription.new_sales,false);
  assert.equal(matrix.categories.find(x=>x.id==='deployments').access,'free');
  assert.deepEqual(matrix.categories.find(c => c.id === 'reports'), { id: 'reports', label: 'Research', path: '/research/', access: 'free', datasets: [], service: null, gap: CATEGORIES.find(c => c.id === 'reports').gap });
});

test('Research retains every reviewed finding and permanent publication address', () => {
  const atlas = JSON.parse(read('data/reports/atlas.json')), research = doc('research/index.html'), reports = doc('reports/index.html');
  assert.equal(research.querySelector('h1').textContent, 'Research');
  assert.equal(research.querySelectorAll('.rp-ft tbody tr').length, atlas.findings.length);
  for (const publication of atlas.reports) assert.ok(existsSync(new URL(`reports/${publication.slug}/index.html`, root)), publication.id);
  assert.equal(reports.querySelectorAll('.rp-ft tbody tr').length, 0);
  const hashes = JSON.parse(reports.getElementById('research-legacy-hashes').textContent);
  assert.ok(hashes.includes('coverage') && hashes.includes('theme-market'));
  assert.ok(!hashes.includes('process') && !hashes.includes('report-options'));
  research.defaultView.close(); reports.defaultView.close();
});

test('published prices and service-specific entry links retain their existing contracts', () => {
  const planner = doc('planner/index.html'), reports = doc('reports/index.html');
  assert.equal(PLAN.currency, 'usd'); assert.equal(PLAN.unitAmount, 10000); assert.equal(PLAN.interval, 'year');
  // Access decision of 22 Dec 2026: no new subscriptions are sold; existing subscribers keep their Planner.
  assert.match(planner.querySelector('.svc-price').textContent, /Complete Deployments data: free/);
  assert.match(planner.querySelector('.svc-price').textContent, /New subscriptions are not on sale/);
  assert.ok(!planner.querySelector('a[href="/app/#subscribe"]'));
  assert.doesNotMatch(planner.body.textContent, /US\$100|Billed annually/);
  assert.ok(planner.querySelector('a[href="/app/#planner"]'));
  assert.equal(REPORT_PRICE.unitAmount, 100000); assert.equal(INVESTMENT_THESIS_PRICE.unitAmount, 10000);
  for (const service of REPORT_SERVICES) {
    const card = reports.getElementById(`report-${service.id}`);
    if (service.id === 'component-manufacturing-study') {
      // Revision 3 of WH-DIVERSIFICATION-ES-20261216 (draft): EUR 1,000 per company and seven days; until EUR
      // ordering opens the card leads to the package page and never to the USD checkout.
      assert.match(card.textContent, /EUR 1,000/);
      assert.doesNotMatch(card.textContent, /US\$|more than 30/);
      assert.match(card.textContent, /within 7 days of receiving your completed questionnaire/);
      // Sold only through its dedicated page (22 Dec 2026), whether or not EUR ordering is open.
      assert.ok(!card.querySelector(`a[href="/app/#reports?service=${service.id}"]`), `orderable: ${dvOrderable()}`);
      assert.ok(card.querySelector('a.svc-button[href="/industrial-diversification/"]'));
      continue;
    }
    assert.match(card.textContent, /EUR 1,000 plus VAT/);
    assert.ok(!card.querySelector(`a[href="/app/#reports?service=${service.id}"]`));
    for (const path of ['/robot-deployment-report/','/es/despliegue-de-robots/']) {
      assert.ok(card.querySelector(`a.svc-button[href="${path}"]`));
      assert.ok(reports.querySelector(`.svc-hero a[href="${path}"]`));
    }
    assert.match(card.textContent, /bank transfer.*within 7 days of receiving your completed questionnaire/s);
  }
  assert.ok(reports.querySelector('a[href="/app/#reports"]'));
  // Only the two custom reports are for sale on Reports (22 Dec 2026).
  assert.ok(!reports.querySelector('a[href="/app/#reports?service=investment-thesis"]'));
  assert.ok(!reports.querySelector('a[href="/app/#subscribe"]'));
  assert.match(reports.body.textContent, /integration diagnostic uses AI/);
  planner.defaultView.close(); reports.defaultView.close();
});

test('the home header generator removes only the category toggle and menu, idempotently', () => {
  const sample = `<p><a href="/humanoids/">Humanoids</a></p><header class="hud">
  <div class="page"><div class="wrap">
    <a class="brand" href="#top">Why Humanoid?</a>
    <button class="cat-toggle" id="cat-toggle" type="button" aria-expanded="false" aria-controls="cat-menu" hidden>Categories<span class="n">11</span><span class="chev" aria-hidden="true"></span></button>
    <nav class="hud-nav cats" id="cat-menu" aria-label="Categories">
      <a href="/humanoids/">Humanoids</a>
    </nav>
    <div class="hud-r"><span><b id="clock" class="tn">--:--:--</b> UTC</span><span class="age" id="age">Humanoid records checked up to 16 Dec 2026</span></div>
  </div></div>
  <div class="subscriber-bar"><nav class="service-nav" aria-label="Subscriber area"><a href="/planner/">Planner</a></nav></div>
</header><footer><nav class="rf-directory" aria-label="All categories"><a href="/humanoids/">Humanoids</a></nav></footer>`;
  const once = removeHomeCategoryMenu(sample);
  assert.equal(removeHomeCategoryMenu(once), once);
  assert.doesNotMatch(once, /cat-toggle|cat-menu|hud-nav/);
  assert.match(once, /<a class="brand" href="#top">Why Humanoid\?<\/a>\n    <div class="hud-r">/);
  for (const kept of ['id="clock"', 'id="age"', 'class="service-nav"']) assert.ok(once.includes(kept), kept);
  // Category links outside the home header (body, footer directory) are untouched.
  assert.equal(once.split('<a href="/humanoids/">Humanoids</a>').length - 1, 2);
  assert.throws(() => removeHomeCategoryMenu('<header class="top"></header>'), /no home header/);
  // The checked-in page is already in its built form.
  const home = read('index.html');
  assert.equal(removeHomeCategoryMenu(home), home);
});

test('inner pages keep the category toggle and menu the home header no longer has', () => {
  for (const file of ['humanoids/index.html', 'deployments/index.html', 'method/index.html']) {
    const d = doc(file), header = d.querySelector('header.top');
    assert.ok(header.querySelector('#cat-toggle[aria-controls="cat-menu"]'), file);
    assert.deepEqual([...header.querySelectorAll('#cat-menu a')].map(a => a.getAttribute('href')), ['/humanoids/'], file);
    d.defaultView.close();
  }
});

// The storefront script against a list of n cards, every fourth one "operating".
function storefront(n, extraOptions = '') {
  const cards = Array.from({ length: n }, (_, i) => `<article class="rf-card" data-operating="${i % 4 === 0 ? 1 : 0}"><a href="/robots/r${i}/">R${i}</a></article>`).join('');
  const dom = new JSDOM(`<section class="rf-store"><label hidden><select><option value="all">All</option><option value="operating">Operating</option>${extraOptions}</select></label><div class="rf-grid">${cards}</div><button hidden class="rf-more" type="button">Show more models</button><span class="rf-tally" role="status"></span></section>`, { runScripts: 'outside-only' });
  dom.window.eval(read('assets/robot-first.js'));
  const d = dom.window.document;
  const visible = () => [...d.querySelectorAll('.rf-card')].filter(c => !c.hidden).length;
  const select = d.querySelector('select'), more = d.querySelector('.rf-more'), tally = () => d.querySelector('.rf-tally').textContent;
  const choose = (value) => { select.value = value; select.dispatchEvent(new dom.window.Event('change')); };
  return { dom, d, visible, select, more, tally, choose };
}

test('the storefront shows nine cards first and after a filter reset, then 24 more per step', () => {
  const s = storefront(70);
  assert.equal(s.visible(), 9); assert.equal(s.tally(), '9 of 70 models'); assert.equal(s.more.hidden, false);
  assert.equal(s.select.closest('label').hidden, false);
  s.more.click(); assert.equal(s.visible(), 33); assert.equal(s.tally(), '33 of 70 models');
  assert.equal(s.d.activeElement.getAttribute('href'), '/robots/r9/', 'focus moves to the first newly shown card');
  s.more.click(); assert.equal(s.visible(), 57);
  s.more.click(); assert.equal(s.visible(), 70); assert.equal(s.more.hidden, true); assert.equal(s.tally(), '70 of 70 models');
  // A filter change resets to nine, whichever way it goes.
  s.choose('operating'); assert.equal(s.visible(), 9); assert.equal(s.tally(), '9 of 18 models');
  assert.ok([...s.d.querySelectorAll('.rf-card')].filter(c => !c.hidden).every(c => c.dataset.operating === '1'));
  s.more.click(); assert.equal(s.visible(), 18); assert.equal(s.more.hidden, true);
  s.choose('all'); assert.equal(s.visible(), 9); assert.equal(s.tally(), '9 of 70 models'); assert.equal(s.more.hidden, false);
  s.dom.window.close();
  // Exactly nine, or fewer: no Show more button.
  for (const n of [9, 5]) { const t = storefront(n); assert.equal(t.visible(), n); assert.equal(t.more.hidden, true); t.dom.window.close(); }
  const ten = storefront(10); assert.equal(ten.visible(), 9); assert.equal(ten.more.hidden, false); ten.more.click(); assert.equal(ten.visible(), 10); ten.dom.window.close();
});

test('the built home storefront opens on nine cards with the real list', () => {
  const dom = new JSDOM(read('index.html'), { runScripts: 'outside-only' }), d = dom.window.document;
  const cards = [...d.querySelectorAll('.rf-store .rf-card')];
  assert.ok(cards.length > 9, `${cards.length} cards`);
  assert.ok(d.querySelector('.rf-store a[href="/humanoids/#compare"]'), 'Compare models stays');
  dom.window.eval(read('assets/robot-first.js'));
  const first = cards.filter(c => !c.hidden);
  assert.equal(first.length, 9);
  for (const card of first) {
    const photo = card.querySelector('.rf-photo img');
    assert.ok(photo && photo.alt && photo.title && photo.getAttribute('src').startsWith('/assets/robots/'), card.querySelector('.rf-name').textContent);
  }
  const digit = first.find(c => c.querySelector('.rf-name').textContent === 'Digit');
  assert.ok(digit?.querySelector('.rf-stat[href$="#rf-family"]'));
  assert.match(digit.querySelector('.rf-photo img').alt, /Digit 5 by Agility Robotics/);
  assert.match(digit.textContent, /Digit 5 pictured/);
  assert.match(digit.textContent, /family deployment cases/);
  assert.equal(d.querySelector('.rf-more').hidden, false);
  dom.window.close();
});

test('the storefront grid is three across on desktop, then two, then one', () => {
  const css = read('assets/robot-first.css');
  const columns = (block) => [...block.matchAll(/\.rf-grid\{[^}]*grid-template-columns:([^;}]+)/g)].map(m => m[1]);
  const base = css.replace(/@media\([^)]*\)\{(?:[^{}]*\{[^}]*\})*[^{}]*\}/g, '');
  assert.deepEqual(columns(base), ['repeat(3,minmax(0,1fr))']);
  const media = Object.fromEntries([...css.matchAll(/@media\(max-width:(\d+)px\)\{((?:[^{}]*\{[^}]*\})*)[^{}]*\}/g)].map(m => [m[1], columns(m[2])]).filter(([, c]) => c.length));
  assert.deepEqual(media, { 800: ['repeat(2,minmax(0,1fr))'], 540: ['1fr'] });
});

test('rebuilding the home page branding keeps one service menu and one external navigation script', () => {
  const once = applyBrand(read('index.html')), twice = applyBrand(once);
  assert.equal(twice, once);
  const d = new JSDOM(twice).window.document;
  assert.equal(d.querySelectorAll('.service-nav').length, 1);
  assert.equal(d.querySelectorAll('#wh-service-nav-script').length, 1);
  d.defaultView.close();
});
