// Industrial diversification campaign drafts (WH-DIVERSIFICATION-ES-20261216, revision 2): casebook source, bilingual
// copy, generated pages and PDFs. node --no-warnings --test tools/test-diversification.mjs (after build-pages).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { casebookProblems, copyProblems, loadCases, companyName } from './diversification/model.mjs';
import { CASEBOOK_TITLE, casebookPageCount, renderCasebookHtml } from './diversification/casebook-view.mjs';
import { COPY, GATES, ORDER_URL, PATHS, PDF_PATHS, PRICE, isOrderable } from './diversification/offer.mjs';
import { BEFORE_PAYMENT, REPORT_PRICE, reportDeliveryHours } from '../server/src/orders/services.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('the casebook source is complete, sourced and in parity', () => {
  assert.deepEqual(casebookProblems(), []);
  const book = loadCases();
  assert.equal(book.cases.length, 10);
  assert.equal(book.cases[0].id, 'schaeffler');
  // Robotics-adjacent cases (own robot) are labelled apart from supply to humanoids.
  assert.ok(book.cases.some((c) => c.relation === 'robot_maker') && book.cases.some((c) => c.relation !== 'robot_maker'));
});

test('a broken source or a missing translation is reported', () => {
  const book = structuredClone(loadCases());
  book.cases[1].sources[0].url = 'http://example.com';
  delete book.cases[2].lesson.es;
  book.cases[3].limits.es = book.cases[3].limits.es.replace('1961', '1962');
  book.cases[4].product.en += ' — crucial';
  const p = casebookProblems(book).join('\n');
  assert.match(p, /not https/);
  assert.match(p, /lesson: missing es/);
  assert.match(p, /em dash/);
  assert.match(p, /crucial/);
});

test('bilingual copy has the same shape, euros only, no unverified volume', () => {
  assert.deepEqual(copyProblems(), []);
  assert.equal(PRICE.currency, 'eur');
  assert.equal(PRICE.unitAmount, 100000);
});

test('the live service is unchanged: USD price, review before payment, 24 hours', () => {
  assert.equal(REPORT_PRICE.currency, 'usd');
  assert.equal(REPORT_PRICE.unitAmount, 100000);
  assert.equal(reportDeliveryHours('component-manufacturing-study'), 24);
  assert.match(BEFORE_PAYMENT, /^US\$1,000 · one-off payment/);
});

test('while a gate is closed the pages are noindex, unordered and outside the sitemap', () => {
  assert.equal(isOrderable(), Object.values(GATES).every(Boolean));
  const sitemap = read('sitemap.xml');
  for (const lang of ['en', 'es']) {
    const html = read(`${PATHS[lang].slice(1)}index.html`);
    assert.match(html, new RegExp(`<html lang="${lang}">`));
    assert.match(html, /<link rel="alternate" hreflang="en" href="https:\/\/whyhumanoid.com\/industrial-diversification\/">/);
    assert.match(html, /<link rel="alternate" hreflang="es" href="https:\/\/whyhumanoid.com\/es\/diversificacion-industrial\/">/);
    assert.ok(html.includes(`href="${PATHS[lang === 'en' ? 'es' : 'en']}"`), 'language link');
    assert.ok(html.includes(PDF_PATHS[lang]), 'casebook link');
    assert.ok(html.includes(PRICE.display[lang]));
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    assert.doesNotMatch(main, /US\$|USD/, 'no dollar amount beside the euro offer');
    if (!isOrderable()) {
      assert.match(html, /<meta name="robots" content="noindex">/);
      assert.ok(!main.includes(ORDER_URL) && !main.includes('#reports?service'), 'no order link before EUR checkout and deliverables exist');
      assert.ok(main.includes(COPY[lang].notOrderable.replace(/'/g, '&#39;')));
      assert.ok(!sitemap.includes(PATHS[lang]));
    }
    for (const c of loadCases().cases) assert.ok(main.includes(companyName(c, lang).replace(/&/g, '&amp;')), `${lang}: ${c.id}`);
  }
  for (const f of ['reports/index.html', 'components/index.html']) {
    const html = read(f);
    assert.ok(html.includes(`href="${PATHS.en}"`) && html.includes(`href="${PATHS.es}"`), `${f} links both pages`);
  }
});

test('the casebook HTML embeds the approved logo unchanged and cites every source', () => {
  const logo = readFileSync(new URL('assets/whyhumanoid-logo.svg', root)).toString('base64');
  for (const lang of ['en', 'es']) {
    const html = renderCasebookHtml(lang);
    assert.ok(html.includes(`data:image/svg+xml;base64,${logo}`));
    assert.match(html, new RegExp(`<html lang="${lang}">`));
    for (const c of loadCases().cases) for (const s of c.sources) assert.ok(html.includes(s.url.replace(/&/g, '&amp;')), s.url);
    assert.equal((html.match(/class="sheet/g) ?? []).length, casebookPageCount());
  }
});

test('both casebook PDFs exist and match their source', async () => {
  for (const lang of ['en', 'es']) {
    const file = new URL(PDF_PATHS[lang].slice(1), root);
    assert.ok(existsSync(file), PDF_PATHS[lang]);
    const bytes = readFileSync(file);
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
    let PDFDocument;
    try { ({ PDFDocument } = createRequire(new URL('../server/package.json', import.meta.url))('pdf-lib')); } catch { continue; }
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    assert.equal(pdf.getPageCount(), casebookPageCount());
    assert.equal(pdf.getTitle(), CASEBOOK_TITLE[lang]);
    assert.equal(pdf.getSubject(), `Casebook source SHA-256 ${createHash('sha256').update(renderCasebookHtml(lang)).digest('hex')}`, 'PDF is stale: run node tools/build-diversification-pdf.mjs');
  }
});
