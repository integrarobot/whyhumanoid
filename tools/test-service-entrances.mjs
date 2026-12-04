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
  for (const [file, current] of [['index.html', null], ['planner/index.html', '/planner/'], ['reports/index.html', '/reports/'], ['research/index.html', null], ['app/index.html', null]]) {
    const d = doc(file), nav = d.querySelector('header .service-nav');
    assert.deepEqual([...nav.querySelectorAll('a')].map(a => [a.textContent, a.getAttribute('href')]), [['Planner', '/planner/'], ['Reports', '/reports/']], file);
    assert.equal(nav.querySelector('[aria-current]')?.getAttribute('href') ?? null, current, file);
    assert.ok(nav.closest('.brand-services').querySelector('.brand'), file);
    if (file !== 'app/index.html') assert.deepEqual([...d.querySelectorAll('#cat-menu a')].map(a => a.getAttribute('href')), CATEGORIES.map(c => c.path), file);
    d.defaultView.close();
  }
  const matrix = publicMatrix();
  assert.deepEqual(matrix.subscription.unlocks, ['deployments', 'planner', 'agents']);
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
  assert.match(planner.querySelector('.svc-price').textContent, /US\$100/);
  assert.match(planner.querySelector('.svc-price').textContent, /Billed annually · no free trial/);
  assert.ok(planner.querySelector('a[href="/app/#subscribe"]'));
  assert.ok(planner.querySelector('a[href="/app/#planner"]'));
  assert.equal(REPORT_PRICE.unitAmount, 100000); assert.equal(INVESTMENT_THESIS_PRICE.unitAmount, 10000);
  for (const service of REPORT_SERVICES) {
    const card = reports.getElementById(`report-${service.id}`);
    assert.match(card.textContent, /US\$1,000/);
    assert.ok(card.querySelector(`a[href="/app/#reports?service=${service.id}"]`));
  }
  assert.ok(reports.querySelector('a[href="/app/#reports"]'));
  assert.ok(reports.querySelector('a[href="/app/#reports?service=investment-thesis"]'));
  assert.match(reports.body.textContent, /within 72 hours/);
  assert.match(reports.body.textContent, /integration diagnostic uses AI/);
  planner.defaultView.close(); reports.defaultView.close();
});

test('rebuilding shared branding keeps one service menu and one external navigation script', () => {
  const raw = read('server/public/index.html'), once = applyBrand(raw, { app: true }), twice = applyBrand(once, { app: true });
  assert.equal(twice, once);
  const d = new JSDOM(twice).window.document;
  assert.equal(d.querySelectorAll('.service-nav').length, 1);
  assert.equal(d.querySelectorAll('#wh-service-nav-script').length, 1);
  d.defaultView.close();
});
