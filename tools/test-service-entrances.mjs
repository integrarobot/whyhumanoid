import { isOrderable as dvOrderable } from './diversification/offer.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { CATEGORIES, publicMatrix } from '../server/src/access/matrix.js';
import { PLAN } from '../server/src/pricing.js';
import { REPORT_PRICE, REPORT_SERVICES, INVESTMENT_THESIS_PRICE } from '../server/src/orders/services.js';
import { applyBrand } from './brand-view.mjs';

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
    assert.ok(bar.previousElementSibling.contains(d.getElementById('cat-menu')), file);
    assert.ok(nav.querySelector('.session-exit').hidden, file);
    assert.deepEqual([...d.querySelectorAll('#cat-menu a')].map(a => a.getAttribute('href')), ['/humanoids/'],file);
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

test('rebuilding the home page branding keeps one service menu and one external navigation script', () => {
  const once = applyBrand(read('index.html')), twice = applyBrand(once);
  assert.equal(twice, once);
  const d = new JSDOM(twice).window.document;
  assert.equal(d.querySelectorAll('.service-nav').length, 1);
  assert.equal(d.querySelectorAll('#wh-service-nav-script').length, 1);
  d.defaultView.close();
});
