// Robot routes (1 Dec 2026): the Robot Commercial Links contract (action, availability and scope compatibility, robot
// and provider references, safe URLs, provenance), the shared route model over the real catalogue and atlas, and the
// generated robot pages. Bad rows are synthetic, in memory; nothing here writes data or pages.
// Run: node --no-warnings --test tools/test-robot-routes.mjs   (CI runs it from tools/)

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { HEADERS, PRICE_HEADER, TAB, commercialProblems, readCommercialLinks } from '../server/src/robots/commercial-links.js';
import { buildLinksSnapshot, linksFromExport, linksSnapshotProblems, readLinksSnapshot, references } from './export-robot-links.mjs';
import { routeCoverage, routeInputs, robotRoutes } from './robot-routes.mjs';
import { renderPurchaseOptions, renderRobotRoutes, renderRouteHero } from './robot-routes-view.mjs';
import { allRobotRoutes } from './build-pages.mjs';

const root = new URL('../', import.meta.url);
const file = (p) => readFileSync(new URL(p, root), 'utf8');
const catalogue = JSON.parse(file('data/humanoids-catalogue.json'));
const atlas = JSON.parse(file('data/integrators/atlas.json'));
const byId = new Map(catalogue.records.map((r) => [r.id, r]));
const pages = JSON.parse(file('data/pages.json'));
const refs = references();
const field = (h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_');
const NEO = byId.get(1), H1 = byId.get(93), DIGIT5 = byId.get(6);

const row = (o = {}) => ({ link_id: 'rcl_test_neo', robot_id: '1', robot: NEO.Robot, provider_id: '', role: 'maker', scope: 'exact_model', availability: 'reservation', action: 'reserve', target_url: 'https://www.1x.tech/order', target_redirect: '', source_url: 'https://www.1x.tech/neo', source_locator: 'Order section', source_date: '', reviewed_at: '2026-12-01', territory: '', limitations: 'A reservation is not a delivery date.', ...o });
const exportOf = (rows) => ({ [TAB]: [HEADERS, ...rows.map((r) => HEADERS.map((h) => r[field(h)] ?? ''))] });
const problemsOf = (rows) => { const r = readCommercialLinks(exportOf(rows)); return [...r.problems, ...commercialProblems(r.rows, refs)]; };
const rejects = (rows, re) => { const p = problemsOf(rows); assert.ok(p.some((m) => re.test(m)), `expected ${re} in:\n${p.join('\n')}`); };
const snapOf = (rows) => linksFromExport(exportOf(rows), { exportedAt: '2026-12-01T00:00:00.000Z', refs });

test('a valid synthetic set passes and exports reproducibly; an absent tab is valid and empty', () => {
  const rows = [row(), row({ link_id: 'rcl_test_h1_bravo', robot_id: '93', robot: H1.Robot, provider_id: 'int_bravo', role: 'distributor', availability: 'sales_enquiry', action: 'request_quote', territory: 'Spain', target_url: 'https://bravorobots.com/marcas/unitree', source_url: 'https://bravorobots.com/marcas/unitree' })];
  assert.deepEqual(problemsOf(rows), []);
  assert.equal(JSON.stringify(snapOf(rows)), JSON.stringify(snapOf(rows)));
  assert.deepEqual(linksSnapshotProblems(snapOf(rows), refs), []);
  const empty = linksFromExport({ Humanoids: [['Lab']] }, { exportedAt: '2026-12-01T00:00:00.000Z', refs });
  assert.equal(empty.source.present, false);
  assert.equal(empty.links.length, 0);
  assert.deepEqual(problemsOf([]), []);
});

test('a planned or retired model never gets Buy or Reserve; a reservation is labelled as such', () => {
  rejects([row({ robot_id: '6', robot: DIGIT5.Robot, availability: 'in_development', action: 'buy' })], /ACTION buy is not allowed for AVAILABILITY in_development/);
  rejects([row({ robot_id: '6', robot: DIGIT5.Robot, availability: 'in_development', action: 'reserve' })], /not allowed for AVAILABILITY in_development/);
  rejects([row({ availability: 'discontinued', action: 'contact_sales' })], /not allowed for AVAILABILITY discontinued/);
  rejects([row({ availability: 'unknown', action: 'buy' })], /not allowed for AVAILABILITY unknown/);
  rejects([row({ availability: 'reservation', action: 'buy' })], /ACTION buy is not allowed for AVAILABILITY reservation/);
  const s = snapOf([row()]);
  const m = route(byId.get(1), s);
  assert.equal(m.maker.hero.label, 'Reserve with 1X');
  const hero = renderRouteHero(m);
  assert.match(hero, />Reserve with 1X</);
  assert.match(hero, /Reservation or pre-order \(not delivery or stock\)/);
  assert.doesNotMatch(hero, /\bBuy\b/);
});

test('an exact-model row cannot drift to another generation or robot', () => {
  rejects([row({ robot: 'NEO Gamma' })], /is not the catalogue Robot cell/);
  rejects([row({ robot_id: '99999' })], /is not a current catalogue robot/);
  rejects([row({ robot_id: 'neo' })], /must be a catalogue record number/);
  const s = snapOf([row()]);
  assert.equal(route(byId.get(6), s).maker.actions.length, 0, 'a NEO row never shows on Digit 5');
});

test('maker or family scope never carries a purchase; providers must be humanoid-scope', () => {
  rejects([row({ link_id: 'rcl_t', robot_id: '93', robot: H1.Robot, provider_id: 'int_bravo', role: 'distributor', scope: 'maker', availability: 'orderable', action: 'buy' })], /ACTION buy needs SCOPE exact_model/);
  rejects([row({ scope: 'model_family' })], /a maker row is for its exact model/);
  rejects([row({ role: 'distributor', provider_id: 'int_bumerania', robot_id: '93', robot: H1.Robot, availability: 'sales_enquiry', action: 'contact_sales' })], /not a humanoid-scope provider \(status unconfirmed\)/);
  rejects([row({ role: 'integrator', provider_id: 'int_ca3', robot_id: '93', robot: H1.Robot, availability: 'sales_enquiry', action: 'contact_sales' })], /not a humanoid-scope provider \(status exception\)/);
  rejects([row({ role: 'distributor', provider_id: 'int_nobody', availability: 'reservation' })], /not in the Integrators atlas/);
  rejects([row({ role: 'distributor', provider_id: '' })], /needs a PROVIDER ID/);
  rejects([row({ provider_id: 'int_bravo' })], /a maker row has no PROVIDER ID/);
});

test('ids, vocabularies, URLs, markup and provenance are strict', () => {
  rejects([row({ link_id: 'RCL-1' })], /invalid LINK ID/);
  rejects([row(), row()], /duplicate LINK ID/);
  rejects([row({ availability: 'in_stock' })], /unknown AVAILABILITY/);
  rejects([row({ action: 'shop_now' })], /unknown ACTION/);
  rejects([row({ role: 'dealer' })], /unknown ROLE/);
  rejects([row({ target_url: 'http://example.com/order' })], /TARGET URL must be https/);
  rejects([row({ target_url: 'javascript:alert(1)' })], /TARGET URL must be https/);
  rejects([row({ target_url: 'https://user:pw@example.com/' })], /TARGET URL must be https/);
  rejects([row({ target_url: 'https://www.1x.tech/order?ref=partner42' })], /referral or tracking/);
  rejects([row({ limitations: '<script>x</script>' })], /LIMITATIONS must be plain text/);
  for (const h of ['source_url', 'source_locator', 'reviewed_at', 'limitations', 'target_url']) rejects([row({ [h]: '' })], new RegExp(`${h.toUpperCase().replace(/_/g, ' ')} is required`));
  rejects([row({ reviewed_at: '2026-13-01' })], /REVIEWED AT must be YYYY-MM-DD/);
  const x = exportOf([row()]);
  x[TAB][0] = HEADERS.slice(0, -1);
  assert.ok(readCommercialLinks(x).problems.some((m) => /header must be exactly/.test(m)));
});

test('marketplace routes keep the exact model and direct listing, including Other Robots', () => {
  const url = 'https://www.mediamarkt.es/es/product/_example-go2-pro-999001.html';
  const listing = row({ robot_id: 'OR-M-UNITREE-GO2', robot: 'Go2', role: 'marketplace', availability: 'orderable', action: 'buy', target_url: url, source_url: url });
  const secondUrl = url.replace('999001', '999002');
  const second = { ...listing, link_id: 'rcl_test_second_listing', target_url: secondUrl, source_url: secondUrl };
  assert.deepEqual(problemsOf([listing, second]), []);
  assert.equal(snapOf([listing]).links[0].robot_id, listing.robot_id);
  rejects([listing, { ...listing, link_id: 'rcl_test_duplicate_listing', robot_id: '1', robot: NEO.Robot }], /duplicate route/);
  rejects([{ ...listing, robot: 'Go2-W' }], /is not the catalogue Robot cell/);
  rejects([{ ...listing, role: 'maker' }], /must be a catalogue record number/);
  rejects([{ ...listing, scope: 'model_family' }], /needs SCOPE exact_model/);
  rejects([{ ...listing, target_url: `${url}?trk=unreviewed` }], /direct, canonical product URL/);
  rejects([{ ...listing, target_redirect: 'https://example.com' }], /direct, canonical product URL/);
  rejects([{ ...listing, target_url: url.replace('www.mediamarkt.es', 'www.mediamarkt.es.example.com') }], /direct, canonical product URL/);
});

test('Bipedal quotation stays distinct from direct purchase', () => {
  const url = 'https://www.bipedal.de/https/wwwbipedalde/Unitree-G1';
  const quote = row({ robot_id: '138', robot: byId.get(138).Robot, role: 'marketplace', scope: 'model_family',
    availability: 'sales_enquiry', action: 'request_quote', target_url: url, source_url: url, source_locator: 'Unitree G1' });
  assert.deepEqual(problemsOf([quote]), []);
  const doc = new JSDOM(renderPurchaseOptions(snapOf([quote]).links)).window.document;
  const button = doc.querySelector('#where-to-buy a');
  assert.equal(button.href, url);
  assert.match(button.textContent, /Request a quote from Bipedal for Unitree G1/);
  assert.equal(button.classList.contains('rt-btn-strong'), false);
  rejects([{ ...quote, action: 'buy' }], /ACTION buy is not allowed/);
  const store = 'https://www.bipedal.de/Humanoid';
  rejects([{ ...quote, target_url: store, source_url: store }], /direct, canonical product URL/);
});

test('reviewed retailer product routes reject lookalikes, categories, checkout and query redirects', () => {
  const url = 'https://www.generationrobots.com/en/404544-robot-humanoïde-unitree-g1-plus-2399.html';
  const offer = row({ robot_id: '138', robot: byId.get(138).Robot, role: 'marketplace', availability: 'sales_enquiry', action: 'request_quote', target_url: url, source_url: url });
  assert.deepEqual(problemsOf([offer]), []);
  for (const bad of [url.replace('.com/', '.com.example.org/'), `${url}?next=checkout.html`, 'https://funduino.com/collections/robotik', 'https://robostore.com/cart', 'https://www.robotlab.com/contact/']) {
    rejects([{ ...offer, target_url: bad, source_url: bad }], /direct, canonical product URL/);
  }
});

test('retailer pre-orders remain reservations in the visible purchase section', () => {
  const url = 'https://funduino.com/products/unitree-r1';
  const offer = row({ robot_id: '141', robot: byId.get(141).Robot, role: 'marketplace', availability: 'reservation', action: 'reserve', target_url: url, source_url: url, source_locator: 'Unitree R1' });
  assert.deepEqual(problemsOf([offer]), []);
  const doc = new JSDOM(renderPurchaseOptions(snapOf([offer]).links)).window.document;
  assert.match(doc.querySelector('#where-to-buy a').textContent, /Reserve Unitree R1 with Funduino/);
  assert.doesNotMatch(doc.querySelector('#where-to-buy a').textContent, /Buy/);
  rejects([{ ...offer, action: 'buy' }], /ACTION buy is not allowed/);
});

test('purchase options render direct labelled links and omit empty sections', () => {
  const url = 'https://www.mediamarkt.es/es/product/_example-go2-pro-999001.html';
  const listing = { target_url: url, source_locator: 'Go2 Pro', limitations: 'Sold and shipped by Example Robotics.', reviewed_at: '2026-12-03' };
  const doc = new JSDOM(renderPurchaseOptions([listing])).window.document;
  const link = doc.querySelector('#where-to-buy a');
  assert.equal(link.href, url);
  assert.match(link.textContent, /Buy Go2 Pro on MediaMarkt Spain/);
  assert.match(doc.querySelector('#where-to-buy').textContent, /Sold and shipped by Example Robotics\./);
  assert.equal(renderPurchaseOptions([]), '');
});

test('observed purchase prices are optional, round-trip and render beside their review date', () => {
  const url = 'https://www.mediamarkt.es/es/product/_example-go2-pro-999001.html';
  const listing = row({ robot_id: 'OR-M-UNITREE-GO2', robot: 'Go2', role: 'marketplace', availability: 'orderable', action: 'buy', target_url: url, source_url: url, source_locator: 'Go2 Pro' });
  const values = exportOf([listing]);
  values[TAB][0] = [...HEADERS, PRICE_HEADER];
  values[TAB][1].push('EUR 3781.27');
  const snapshot = linksFromExport(values, { exportedAt: '2026-12-03T00:00:00.000Z', refs });
  assert.equal(snapshot.links[0].observed_price, 'EUR 3781.27');
  assert.deepEqual(linksSnapshotProblems(snapshot, refs), []);
  assert.ok(!('observed_price' in snapOf([listing]).links[0]));
  const doc = new JSDOM(renderPurchaseOptions(snapshot.links)).window.document;
  assert.equal(doc.querySelector('.rt-avail b').textContent, '€3,781.27');
  assert.equal(doc.querySelector('time').dateTime, listing.reviewed_at);
  values[TAB][1][HEADERS.length] = 'EUR 0.00';
  assert.throws(() => linksFromExport(values, { exportedAt: '2026-12-03T00:00:00.000Z', refs }), /OBSERVED PRICE/);
});

// The route model over the real catalogue and atlas, with a given snapshot.
const inputsWith = (links) => routeInputs({ links });
const ctx = { providerCompany: (id) => (atlas.providers.some((p) => p.id === id) ? { path: `/companies/${id}/` } : null), companyByName: (n) => ({ name: n, key: n.toLowerCase() }), known: (v) => Boolean(v) && !/^(not disclosed|not verified|n\/a|-)$/i.test(String(v).trim()) };
function route(rec, links) {
  return robotRoutes({ id: rec.id, displayName: rec.Robot, lab: rec.Lab, record: rec, maker: { name: rec.Lab, path: null }, makerCompany: null, checked: '2026-10-29', uncertain: false }, inputsWith(links), ctx);
}

test('model over the real pages: exact providers need a confirmed platform; references and other scopes stay out', () => {
  const all = allRobotRoutes();
  assert.equal(all.length, catalogue.records.length, 'every robot page has a route model');
  const h1 = all.find((r) => r.robotId === 93);
  const exact = h1.providers.exact.map((p) => p.id);
  assert.ok(exact.includes('int_mybotshop'));
  // Reviewed rows decide placement: Bravo's row is maker-level, SAPHAI's names the H1 family; one card each.
  assert.ok(h1.providers.maker.some((p) => p.id === 'int_bravo' && p.actions.length === 1) && !exact.includes('int_bravo'));
  assert.deepEqual(h1.providers.family.map((p) => p.id), ['int_saphai']);
  const ids = [...h1.providers.exact, ...h1.providers.family, ...h1.providers.maker].map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'one card per provider');
  assert.equal(h1.references, 2, 'Reply and the minimal RoboSavvy shop listing remain references, not reviewed H1 supply routes');
  assert.ok(!exact.includes('int_robosavvy') && !h1.providers.maker.some((p) => p.id === 'int_robosavvy'), 'a shop listing does not establish a reviewed model-specific supply route');
  assert.ok(!exact.includes('int_reply') && !h1.providers.maker.some((p) => p.id === 'int_reply'), 'a provider that only references H1 is not a route');
  assert.ok(!exact.includes('int_generation_robots') && h1.providers.maker.some((p) => p.id === 'int_generation_robots'), 'an unconfirmed H1 mention stays at maker scope');
  const d5 = all.find((r) => r.robotId === 6);
  assert.ok(!d5.providers.maker.some((p) => p.id === 'int_ricoh_usa'), 'a support-only provider is not a supply route');
  assert.deepEqual(d5.maker.own.map((p) => p.id), ['int_agility_robotics'], 'the maker’s own listing sits with the maker');
  const excluded = new Set(atlas.providers.filter((p) => p.status !== 'humanoid').map((p) => p.id));
  for (const r of all) for (const p of [...r.providers.exact, ...r.providers.maker, ...r.maker.own]) assert.ok(!excluded.has(p.id), `${p.id} on robot ${r.robotId}`);
  for (const r of all) {
    for (const g of ['exact', 'family', 'maker']) { const names = r.providers[g].map((p) => p.name); assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })), 'alphabetical, no ranking'); }
  }
  const c = routeCoverage(all);
  assert.equal(c.robots, catalogue.records.length);
  assert.equal(c.maker_website + c.maker_website_missing + c.maker_website_insecure, catalogue.records.length);
  assert.equal(c.availability_recorded + c.availability_missing, catalogue.records.length);
  assert.equal(c.providers_exact + c.providers_family + c.providers_maker_scope + c.no_provider, catalogue.records.length);
  assert.equal(c.curated_maker_actions, 5);
});

test('every robot page: one routes section near Market, safe links, explicit empty states, no order button without a reviewed row', () => {
  const internal = new Set([...Object.values(pages.robots), ...Object.values(pages.companies), '/integrators/']);
  const heroRows = new Set((readLinksSnapshot()?.links ?? []).filter((l) => l.role === 'maker').map((l) => l.robot_id));
  for (const rec of catalogue.records) {
    const path = pages.robots[String(rec.id)];
    const d = new JSDOM(file(`${path.slice(1)}index.html`)).window.document;
    const sec = d.getElementById('routes');
    assert.ok(sec, `${path}: routes section`);
    const market = [...d.querySelectorAll('section h2')].find((h) => h.textContent === 'Market')?.parentElement;
    assert.equal(market?.nextElementSibling, sec, `${path}: routes follow Market`);
    for (const a of sec.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href');
      if (href.startsWith('/')) assert.ok(internal.has(href) && existsSync(new URL(`${href.slice(1)}index.html`, root)), `${path}: internal link ${href}`);
      else assert.match(href, /^https:\/\//, `${path}: external link ${href}`);
    }
    if (!sec.querySelector('.rt-maker a.rt-btn')) assert.match(sec.querySelector('.rt-maker').textContent, /not a secure \(https\) address|No website for this maker is recorded/);
    if (!sec.querySelector('.rt-provider')) assert.match(sec.textContent, /This does not mean none exist/);
    assert.match(sec.querySelector('.rt-avail').textContent, /as recorded|not recorded/);
    if (!heroRows.has(rec.id)) assert.equal(d.querySelector('a.order-btn'), null, `${path}: no order button without a reviewed maker row`);
  }
  const vanar = new JSDOM(file(`${pages.robots['95'].slice(1)}index.html`)).window.document.getElementById('routes');
  assert.match(vanar.textContent, /not a secure \(https\) address/);
  const unidentified = catalogue.records.find((r) => r.Robot === 'Not disclosed' && /^https:/.test(r.Web));
  assert.match(new JSDOM(file(`${pages.robots[String(unidentified.id)].slice(1)}index.html`)).window.document.getElementById('routes').textContent, /Company website[\s\S]*not a route to this robot/);
});

test('AgiBot dossiers surface only reviewed purchase and quote shortcuts next to the title', () => {
  const expected = new Map([[143, 'Where to buy'], [144, 'Where to buy'], [145, 'Where to buy'], [146, 'Where to buy'], [217, 'Request a quote'], [4, null]]);
  for (const [id, label] of expected) {
    const path = pages.robots[id];
    const { window } = new JSDOM(file(`${path.slice(1)}index.html`));
    const heading = window.document.querySelector('h1');
    const link = window.document.querySelector('a.purchase-shortcut');
    assert.equal(link?.textContent.trim().replace(/ ↓$/, '') ?? null, label, path);
    if (label) {
      assert.equal(heading.nextElementSibling?.querySelector('a'), link, path);
      assert.equal(link.getAttribute('href'), '#where-to-buy', path);
      assert.ok(window.document.querySelector('#where-to-buy a[href^="https://"]'), path);
    }
    window.close();
  }
});

test('rendering escapes text and never invents an action', () => {
  const evil = { ...NEO, Robot: '<img src=x onerror=alert(1)>', 'Price / availability': '<b>free</b>' };
  const m = robotRoutes({ id: 1, displayName: '<i>NEO</i>', lab: '1X', record: evil, maker: { name: '<1X>', path: null }, makerCompany: null, checked: '2026-10-29', uncertain: false }, inputsWith(buildLinksSnapshot([], { exportedAt: '2026-12-01T00:00:00.000Z', present: false })), ctx);
  const html = renderRobotRoutes(m);
  assert.doesNotMatch(html, /<img|<b>free|<i>NEO|<1X>/);
  assert.equal(renderRouteHero(m), '');
  assert.match(html, /check current availability there/);
});

test('the committed snapshot is valid against the current catalogue and atlas', () => {
  assert.deepEqual(linksSnapshotProblems(readLinksSnapshot(), refs), []);
});

test('review: destinations and sources belong to the maker or provider', () => {
  rejects([row({ target_url: 'https://unrelated.example/order', source_url: 'https://unrelated.example/order' })], /TARGET URL unrelated\.example is not on the maker’s site 1x\.tech/);
  rejects([row({ source_url: 'https://unrelated.example/news' })], /SOURCE URL unrelated\.example is neither 1x\.tech nor a source already recorded/);
  rejects([row({ target_redirect: 'https://checkout.unrelated.example/pay' })], /TARGET REDIRECT .* is not on the maker’s site/);
  rejects([row({ link_id: 'rcl_t', robot_id: '93', robot: H1.Robot, provider_id: 'int_bravo', role: 'distributor', scope: 'maker', availability: 'sales_enquiry', action: 'check_availability', target_url: 'https://www.unitree.com/h1/', source_url: 'https://bravorobots.com/marcas/unitree' })], /is not on the provider’s site bravorobots\.com/);
  assert.deepEqual(problemsOf([row({ target_url: 'https://shop.1x.tech/neo' })]), [], 'a subdomain of the maker’s site is the maker’s');
  assert.deepEqual(problemsOf([row({ target_url: 'https://1x.tech/order' })]), [], 'www is ignored');
  const insecure = catalogue.records.find((r) => /^http:\/\//.test(r.Web));
  rejects([row({ robot_id: String(insecure.id), robot: insecure.Robot, target_url: 'https://vanarrobots.com/', source_url: 'https://vanarrobots.com/' })], /ownership of the route cannot be established/);
});

test('review: a curated provider row passes the same eligibility as the automatic routes', () => {
  const h1 = { robot_id: '93', robot: H1.Robot, availability: 'orderable', target_url: 'https://www.reply.com/x', source_url: 'https://www.reply.com/x' };
  rejects([row({ ...h1, link_id: 'rcl_reply', provider_id: 'int_reply', role: 'distributor', scope: 'exact_model', action: 'buy' })], /int_reply has no validated distribution role/);
  rejects([row({ ...h1, link_id: 'rcl_reply', provider_id: 'int_reply', role: 'integrator', scope: 'exact_model', action: 'contact_sales' })], /int_reply does not have H1 among its confirmed platforms/);
  rejects([row({ ...h1, link_id: 'rcl_gr', provider_id: 'int_generation_robots', role: 'distributor', scope: 'exact_model', action: 'contact_sales', target_url: 'https://www.generationrobots.com/x', source_url: 'https://www.generationrobots.com/x' })], /does not have H1 among its confirmed platforms/);
  rejects([row({ robot_id: '6', robot: DIGIT5.Robot, link_id: 'rcl_bravo_d5', provider_id: 'int_bravo', role: 'distributor', scope: 'maker', availability: 'sales_enquiry', action: 'check_availability', target_url: 'https://bravorobots.com/x', source_url: 'https://bravorobots.com/x' })], /int_bravo has no confirmed platform of Agility/);
  assert.deepEqual(problemsOf([row({ ...h1, link_id: 'rcl_gr', provider_id: 'int_generation_robots', role: 'distributor', scope: 'maker', availability: 'sales_enquiry', action: 'check_availability', target_url: 'https://www.generationrobots.com/x', source_url: 'https://www.generationrobots.com/x' })]), [], 'a maker-level route for a provider with a confirmed platform of that maker');
});

test('review: a model in development may carry a documented sales enquiry, never a purchase or an open programme', () => {
  const d5 = { robot_id: '6', robot: DIGIT5.Robot, availability: 'in_development', target_url: 'https://www.agilityrobotics.com/sales', source_url: 'https://www.agilityrobotics.com/solutions/digit-5' };
  assert.deepEqual(problemsOf([row({ ...d5, action: 'contact_sales' })]), []);
  for (const a of ['buy', 'reserve', 'apply_pilot', 'request_quote']) rejects([row({ ...d5, action: a })], new RegExp(`ACTION ${a} is not allowed for AVAILABILITY in_development`));
});

test('review: the reviewed scope decides placement, promoting or narrowing an atlas candidate, one card each', () => {
  const synthetic = (rows) => buildLinksSnapshot(rows.map((r) => ({ ...r, sheet_row: 2 })), { exportedAt: '2026-12-01T00:00:00.000Z', present: true });
  const base = { robot_id: '93', robot: H1.Robot, availability: 'sales_enquiry', action: 'contact_sales', target_url: 'https://x.example/', target_redirect: '', source_url: 'https://x.example/', source_locator: 'x', source_date: '', reviewed_at: '2026-12-01', territory: '', limitations: 'x' };
  const UNITREE = { key: 'unitree' };
  const h1ctx = (links) => robotRoutes({ id: 93, displayName: 'H1', lab: 'Unitree', record: H1, maker: { name: 'Unitree', path: null }, makerCompany: UNITREE, checked: '2026-10-29', uncertain: false }, inputsWith(links), { ...ctx, providerCompany: () => null, companyByName: (n) => (/unitree/i.test(n) ? UNITREE : null) });
  const auto = h1ctx(synthetic([]));
  assert.ok(auto.providers.maker.some((p) => p.id === 'int_generation_robots'), 'atlas places Generation Robots at maker scope');
  assert.ok(auto.providers.exact.some((p) => p.id === 'int_mybotshop'), 'atlas places MYBOTSHOP as exact');
  const m = h1ctx(synthetic([
    { ...base, link_id: 'rcl_a', provider_id: 'int_generation_robots', role: 'distributor', scope: 'exact_model' },
    { ...base, link_id: 'rcl_b', provider_id: 'int_mybotshop', role: 'distributor', scope: 'model_family' },
  ]));
  assert.ok(m.providers.exact.some((p) => p.id === 'int_generation_robots') && !m.providers.maker.some((p) => p.id === 'int_generation_robots'), 'a new exact row promotes a maker candidate');
  assert.ok(m.providers.family.some((p) => p.id === 'int_mybotshop') && !m.providers.exact.some((p) => p.id === 'int_mybotshop'), 'a family row narrows an automatic exact candidate');
  const html = renderRobotRoutes(m);
  assert.match(html, /Providers of the H1 model family/);
  assert.match(html, /Providers of other Unitree robots/);
  const ids = [...m.providers.exact, ...m.providers.family, ...m.providers.maker].map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('review: empty states say no eligible commercial route is established, and mention non-commercial references', () => {
  const html = file(`${pages.robots['93'].slice(1)}index.html`);
  assert.doesNotMatch(html, /No provider in the Integrators directory names/);
  const none = catalogue.records.find((r) => allRobotRoutes().find((x) => x.robotId === r.id && !x.providers.exact.length && !x.providers.family.length && !x.providers.maker.length));
  assert.match(file(`${pages.robots[String(none.id)].slice(1)}index.html`), /No eligible commercial route is established for/);
});
