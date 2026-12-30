// Industrial diversification campaign (WH-DIVERSIFICATION-ES-20261216): the ten cases and their translation, the copy,
// the gates, the generated pages and the order terms of the service.
//   node --no-warnings --test tools/test-diversification.mjs
import { test } from 'node:test';
import './test-evidence-series.mjs'; // runs in CI with this file
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { casebookProblems, copyProblems, loadCasos, loadLogos } from './diversification/model.mjs';
import { COPY, GATES, ORDER_URLS, PATHS, PDF_PATHS, PRICE, SAMPLE_PDF, isOrderable } from './diversification/offer.mjs';
import { BEFORE_PAYMENT, DIVERSIFICATION_BEFORE_PAYMENT, DIVERSIFICATION_PRICE, REPORT_PRICE, checkReportPrice, reportDeliveryHours, reportPrice } from '../server/src/orders/services.js';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
const html = (s) => s.replace(/&/g, '&amp;').replace(/'/g, '&#39;');

test('the ten cases: Javier\'s order, Schaeffler first, translation parity, https sources, logo provenance', () => {
  assert.deepEqual(casebookProblems(), []);
  const es = loadCasos('es');
  const broken = structuredClone(es); broken[1].fuentes = ['http://example.com'];
  const en = loadCasos('en'); const wrong = structuredClone(en); wrong[0].contexto = wrong[0].contexto.replace('2026', '2025');
  assert.ok(casebookProblems(broken, en).some((p) => /not https|sources missing or different/.test(p)));
  assert.ok(casebookProblems(es, wrong).some((p) => /figures differ/.test(p)));
  for (const l of Object.values(loadLogos())) assert.match(l.source_page, /^https:\/\//);
});

test('bilingual copy has the same shape, euros only, no unverified volume', () => {
  assert.deepEqual(copyProblems(), []);
});

test('order terms: diversification is EUR 1,000 and 7 days for new orders; the diagnostic follows the same terms', () => {
  assert.deepEqual({ ...reportPrice('component-manufacturing-study') }, { ...DIVERSIFICATION_PRICE });
  assert.equal(DIVERSIFICATION_PRICE.currency, 'eur');
  assert.equal(DIVERSIFICATION_PRICE.unitAmount, PRICE.unitAmount);
  assert.equal(reportDeliveryHours('component-manufacturing-study'), 7 * 24);
  assert.equal(reportDeliveryHours('component-manufacturing-study', 'usd'), 24, 'an earlier USD order keeps its 24 hours');
  assert.equal(reportPrice('humanoid-adoption-assessment'), REPORT_PRICE);
  assert.equal(reportDeliveryHours('humanoid-adoption-assessment'), 168);
  assert.equal(reportDeliveryHours('humanoid-adoption-assessment','usd'), 24);
  assert.equal(REPORT_PRICE.currency, 'eur');
  assert.match(BEFORE_PAYMENT, /^EUR 1,000 plus VAT per company · one-off payment/);
  assert.match(DIVERSIFICATION_BEFORE_PAYMENT, /^EUR 1,000 per company, excluding applicable taxes · one-off payment.*within 7 days of receiving your completed questionnaire\.$/);
  const usd = { active: true, type: 'one_time', currency: 'usd', unit_amount: 100000, livemode: false };
  assert.ok(checkReportPrice(usd, { mode: 'test', service: 'component-manufacturing-study' }).length, 'the USD price cannot charge the EUR offer');
  assert.deepEqual(checkReportPrice({ ...usd, currency: 'eur', tax_behavior: 'exclusive' }, { mode: 'test', service: 'component-manufacturing-study' }), []);
  assert.ok(checkReportPrice({ ...usd, currency: 'eur', tax_behavior: 'inclusive' }, { mode: 'test', service: 'component-manufacturing-study' }).length, 'EUR 1,000 is before taxes: an inclusive price never matches');
});

test('the pages: payment gated, individual PDFs, sample downloadable, no link to a missing asset', () => {
  assert.equal(GATES.scopeRequest, true);
  assert.equal(isOrderable(), false, 'payment stays closed until EUR checkout, the sector report and the agent exist');
  assert.ok(existsSync(new URL(SAMPLE_PDF.slice(1), root)));
  const sitemap = read('sitemap.xml');
  for (const lang of ['en', 'es']) {
    const page = read(`${PATHS[lang].slice(1)}index.html`);
    const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
    assert.match(page, new RegExp(`<html lang="${lang}">`));
    assert.match(page, /<link rel="alternate" hreflang="es" href="https:\/\/whyhumanoid.com\/es\/diversificacion-industrial\/">/);
    assert.doesNotMatch(page, /<meta name="robots" content="noindex">/);
    assert.ok(sitemap.includes(`https://whyhumanoid.com${PATHS[lang]}`));
    const requestTarget = 'https://estudios.integrarobot.com/diversificacion-industrial/#solicitar';
    assert.equal(ORDER_URLS[lang],requestTarget);
    assert.doesNotMatch(main,/Península|Baleares|mainland Spain|Balearic Islands|separate sector opportunities report|por separado, el informe general/);
    assert.match(main,lang==='es'?/plan de 90 días/i:/90-day plan/i);
    assert.match(main,lang==='es'?/siguen en validación y quedan fuera/:/under validation and are not included/);
    assert.doesNotMatch(main.split('<aside class="svc-price">')[1].split('</aside>')[0],/agent|sector report|informe general/i);
    if(lang==='en') assert.ok(main.includes('href="'+requestTarget+'">Request in Spanish</a>'));
    if(GATES.spanishForm) assert.ok(main.includes(`href="${requestTarget}"`));
    else assert.ok(!main.includes('>Comprar el informe<'));
    assert.ok(main.includes(html(PRICE.tax[lang])), 'price before taxes, applicable taxes added');
    assert.match(main,/class="dv-icon"/);
    assert.ok(main.includes(lang==='es'?'transferencia':'bank transfer'));
    assert.ok(main.includes(`href="${SAMPLE_PDF}?v=`), 'sample link');
    assert.ok(main.includes(PRICE.display[lang]));
    assert.doesNotMatch(main, /US\$|USD/, 'no dollar amount beside the euro offer');
    for (const href of main.match(/href="\/assets\/[^"?]+/g) ?? []) assert.ok(existsSync(new URL(href.slice(7), root)), `${lang}: ${href} exists`);
    assert.doesNotMatch(main,/mailto:|gratis|gratuit|\bfree\b/i);
    assert.equal((main.match(/class="dv-sheet" href="\/assets\/industrial-cases\/[a-z]+-(es|en)\.pdf"/g)||[]).length,10);
    assert.ok(main.includes(lang==='es'?'1.000 € + IVA':'applicable taxes'));
    assert.ok(!main.includes('/app/#reports?service=component-manufacturing-study'));
    assert.doesNotMatch(main, /-diez-fichas-es\.pdf|ten-case-sheets-en\.pdf/);
    if (!GATES.casebookPdf) assert.ok(!main.includes(PDF_PATHS[lang]), 'no casebook PDF link before the sheets are complete');
    for (const c of loadCasos(lang)) assert.ok(main.includes(html(c.titular)), `${lang}: case ${c.numero}`);
    assert.doesNotMatch(main, /fecha_prevista|2026-12-1[89]|2026-12-2/, 'publication dates stay internal');
  }
  // Codex visual review of 653168d0: the Spanish page explains directly what is analysed, its example is the sample.
  assert.doesNotMatch(COPY.es.lede, /^No se trata/);
  assert.match(COPY.es.exampleIntro, /taller ficticio de Toledo/);
  assert.ok(COPY.es.example.some(([, v]) => /Mecanizados Valdeoliva/.test(v)) && COPY.en.example.some(([, v]) => /Mecanizados Valdeoliva/.test(v)));
  for (const f of ['reports/index.html', 'components/index.html']) {
    const page = read(f);
    assert.ok(page.includes(`href="${PATHS.en}"`) && page.includes(`href="${PATHS.es}"`), `${f} links both pages`);
  }
});

test('Spanish route: header, footer and request page in Spanish; the form is the server definition; no English journey', async () => {
  const { DV_ES_FIELDS } = await import('../server/src/orders/intake-es.js');
  const { REQUEST_PATH_ES } = await import('./diversification/offer.mjs');
  for (const path of [PATHS.es, REQUEST_PATH_ES]) {
    const page = read(`${path.slice(1)}index.html`);
    const chrome = page.slice(0, page.indexOf('<main')) + page.slice(page.indexOf('</main>'));
    assert.match(page, /<html lang="es">/);
    for (const en of ['>Categories<', '>Sign in<', '>Reports<', '>About<', '>Contact<', '>Your account<', '>Privacy<', 'Public values as recorded', 'aria-label="Breadcrumb"']) assert.ok(!page.includes(en), `${path}: no English chrome label ${en}`);
    assert.match(chrome, /aria-label="Categorías del catálogo \(en inglés\)" lang="en"/, 'catalogue links say they are in English');
    assert.match(chrome, /El catálogo y el resto de secciones están en inglés/);
    if (GATES.spanishForm) {
      assert.ok(chrome.includes('class="session-link" href="/app/#reports" hreflang="en"'), 'account navigation stays separate');
      assert.ok(chrome.includes('href="'+ORDER_URLS.es+'">Solicitar estudio'));
    }
    else assert.ok(!chrome.includes(`href="${REQUEST_PATH_ES}"`), `${path}: the form page stays unlinked`);
  }
  if (!GATES.spanishForm) assert.ok(!read(`${PATHS.es.slice(1)}index.html`).includes(`href="${REQUEST_PATH_ES}"`), 'the form page stays unlinked until its Worker is deployed');
  const page = read(`${REQUEST_PATH_ES.slice(1)}index.html`);
  const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
  assert.match(page, /<meta name="robots" content="noindex">/);
  assert.match(page, /<script src="\/assets\/dv-solicitud\.js\?v=[0-9a-f]+" defer><\/script>/);
  for (const f of DV_ES_FIELDS) assert.ok(main.includes(`name="${f.id}"`) && main.includes(html(f.label)), `field ${f.id}`);
  assert.ok(main.includes(html(PRICE.full.es)));
  assert.doesNotMatch(main, /id="dv-lead"/);
  assert.ok(main.includes('href="'+ORDER_URLS.es+'"'));
  assert.ok(main.includes('https://estudios.integrarobot.com/privacidad/'));
  assert.match(main, /recibamos el cuestionario/);
  assert.doesNotMatch(main, /210 €|1\.210|confirmación del pago/);
  assert.doesNotMatch(main,/dv-buy|Pagar 1.210/);
  assert.doesNotMatch(main, /href="\/app\//, 'the request stays on the Spanish page');
  const js = read('assets/dv-solicitud.js');
  assert.match(js, /return_to: 'diversificacion-es'/);
  assert.doesNotMatch(js, /purchase_es|checkout\.stripe/);
  assert.ok(!js.includes("api('contact'"));
  assert.match(js, /params\(\).get\('pedido'\)/);
  assert.match(js, /if\(!o.paid_at\)/);
});

test('both campaign pages lead with the competitor map, source each example and link to the sample appendix', () => {
  for (const lang of ['es', 'en']) {
    const page = read(PATHS[lang].slice(1) + 'index.html');
    const hero = page.split('<header class="svc-hero">')[1].split('</header>')[0];
    const section = page.split('<section id="competitors"')[1].split('</section>')[0];
    assert.equal((hero.match(/href="#competitors"/g) || []).length, 2);
    assert.ok(hero.includes(html(COPY[lang].competitors.title)));
    assert.ok(page.indexOf('id="competitors"') < page.indexOf('id="deliverables"'));
    for (const name of ['M-Lathe', 'Java Machining', 'Schaeffler', 'Hexagon Robotics']) assert.ok(section.includes(name));
    assert.ok(section.includes(lang === 'es' ? 'Sede en Alemania' : 'Headquarters in Germany'));
    assert.deepEqual(COPY.es.competitors.rows.map(r => r.slice(0, 2)), COPY.en.competitors.rows.map(r => r.slice(0, 2)));
    assert.equal((section.match(/href="https:\/\/(?!estudios\.integrarobot\.com)/g)||[]).length, 3);
    assert.ok(section.includes(SAMPLE_PDF+'?v=') && section.includes('#page=21"'));
    assert.ok(section.includes(ORDER_URLS[lang]));
  }
  assert.ok(read('reports/index.html').includes('Competitor map by component'));
});

test('the worked example links to the Planner demo as another fictional plant; sample and request stay', async () => {
  const { createRequire } = await import('node:module');
  const Examples = createRequire(import.meta.url)('../assets/industrial-planner/examples.js');
  for (const lang of ['en', 'es']) {
    // The demo linked from the page exists and keeps the shaft and the housing as two separate parts.
    const plant = Examples[lang].machining();
    assert.equal(plant.synthetic, true);
    assert.deepEqual(plant.opportunities.slice(0, 2).map((o) => o.id), ['mec-eje', 'mec-alojamiento']);
    const example = read(PATHS[lang].slice(1) + 'index.html').split('<section id="example"')[1].split('</section>')[0];
    assert.equal(example.split('href="/app/#industrial/example-machining"').length, 2, lang);
    assert.match(example, lang === 'es' ? /otra planta ficticia de mecanizado, distinta de Valdeoliva/ : /another fictional machining plant, separate from Valdeoliva/);
    assert.match(example, lang === 'es' ? /no representan pedidos ni demuestran que una pieza sea viable/ : /not orders and do not show that a part is viable/);
    assert.ok(example.includes(`href="${SAMPLE_PDF}?v=`) && example.includes(html(COPY[lang].casebookCta)), `${lang}: sample CTA`);
    assert.ok(read(PATHS[lang].slice(1) + 'index.html').includes(`href="${ORDER_URLS[lang]}">${COPY[lang].orderCta}</a>`), `${lang}: request CTA`);
  }
});

test('Reports distinguishes included work from prototypes and checks Planner access', () => {
  const page = read('reports/index.html');
  assert.match(page,/Sector analysis within your report and a 90-day plan/);
  assert.match(page,/under validation and are not included/);
  assert.match(page,/recipient’s right to access/);
  assert.doesNotMatch(page,/General sector opportunity report and decision AI agent|mainland Spain/);
});

test('shared study offers retain price, invoice and delivery terms without the English form restriction', () => {
  const conditions = BEFORE_PAYMENT.split(' Businesses with a tax address')[0];
  assert.ok(conditions.endsWith('within 7 days of receiving your completed questionnaire.'));
  for (const [file, count] of [['index.html',1], ['deployment-planner/index.html',1], ['components/index.html',1], ['deployments/index.html',2]]) {
    const page = read(file);
    assert.equal(page.split(conditions).length - 1, count, file);
    assert.doesNotMatch(page, /mainland Spain|Balearic Islands|Península|Baleares/i, file);
    if (file === 'components/index.html' || file === 'deployments/index.html') {
      const offer = page.split('id="offer"')[1].split('</section>')[0];
      for (const value of [conditions, 'initial enquiry carries no charge', 'href="/planner/"', 'href="/reports/"', 'href="/industrial-diversification/"']) assert.ok(offer.includes(value), file + ': ' + value);
    }
  }
  assert.ok(read('components/index.html').includes('href="'+ORDER_URLS.en+'" hreflang="es">Request in Spanish</a>'));
  assert.ok(read('deployments/index.html').includes('href="/robot-deployment-report/#enquiry"'));
  assert.match(read('robot-deployment-report/index.html'), /This English form accepts tax addresses in mainland Spain and the Balearic Islands/);
  const oldAnchor = read('es/despliegue-de-robots/index.html').split('id="enquiry"')[1].split('</section>')[0];
  assert.ok(oldAnchor.includes('href="https://estudios.integrarobot.com/despliegue-de-robots/#solicitar"'));
  assert.ok(read('reports/index.html').includes('href="/app/#reports">Open your reports</a>'));
  assert.ok(read('planner/index.html').includes('href="/app/#planner">Open your Planner</a>'));
});
