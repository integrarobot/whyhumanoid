import test from 'node:test';
import assert from 'node:assert/strict';
import { HEADERS, TAB, CONTRACT, suppliersFromExport, supplierProblems, snapshotProblems, renderSupplierDirectory, renderSupplierSummary, readSuppliers, supplierBasis, supplierCounts, supplierPageMeta, POTENTIAL_LABEL } from './component-suppliers.mjs';

const reviewedAt = '2026-12-14';
const product = { component_id: 'CMP-ACT-900', name: 'Test actuator' };
const supplier = (extra = {}) => ({ supplier_id: 'csp_test', name: 'Test Supplier', website: 'https://example.org/', offering_kind: 'custom_manufacturing', areas: ['motion'], offering: 'Manufactures parts to drawing.', named_products: [], component_ids: [], humanoid_scope: 'Association lists this supplier; no robot installation established.', limitations: 'Exact specification and supply terms need confirmation.', sources: [{ url: 'https://example.org/association/test', title: 'Association profile', locator: 'Description', kind: 'association_profile' }], reviewed_at: reviewedAt, status: 'published', ...extra });
const book = list => ({ [TAB]: [HEADERS, ...list.map(r => HEADERS.map(h => typeof r[h.toLowerCase()] === 'string' ? r[h.toLowerCase()] : JSON.stringify(r[h.toLowerCase()]))) ] });
const exportOf = list => suppliersFromExport(book(list), { exportedAt: '2026-12-14T10:00:00Z', products: [product] });

test('suppliers remain separate from products; only published rows are projected', () => {
  const snap = exportOf([supplier(), supplier({ supplier_id: 'csp_draft', name: 'Unpublished', status: 'draft' })]);
  assert.equal(snap.contract, CONTRACT);
  assert.equal(snap.suppliers.length, 1);
  assert.deepEqual(snap.suppliers[0].component_ids, []);
  assert.equal('products' in snap, false);
  assert.deepEqual(snapshotProblems(snap, [product]), []);
  assert.equal(JSON.stringify(snap), JSON.stringify(exportOf([supplier(), supplier({ supplier_id: 'csp_draft', name: 'Unpublished', status: 'draft' })])));
});

test('unknown columns, duplicate identities and invalid list cells stop publication', () => {
  assert.throws(() => exportOf([supplier(), supplier()]), /duplicate/);
  assert.throws(() => exportOf([supplier(), supplier({ supplier_id: 'csp_other', name: 'TEST supplier' })]), /duplicate name/);
  const x = book([supplier()]); x[TAB][0] = [...HEADERS, 'INTERNAL'];
  assert.throws(() => suppliersFromExport(x, { exportedAt: '2026-12-14T10:00:00Z', products: [] }), /headers/);
  assert.throws(() => suppliersFromExport({}, { exportedAt: '2026-12-14T10:00:00Z' }), /absent/);
  const bad = book([supplier()]); bad[TAB][1][HEADERS.indexOf('AREAS')] = 'motion';
  assert.throws(() => suppliersFromExport(bad, { exportedAt: '2026-12-14T10:00:00Z', products: [] }), /JSON list/);
});

test('unsafe sources, unsupported named products and unpublished part links are rejected', () => {
  for (const url of ['javascript:alert(1)', 'http://example.org/', 'https://a:b@example.org/']) {
    assert.ok(supplierProblems([supplier({ website: url })], []).some(e => /https/.test(e)));
    assert.ok(supplierProblems([supplier({ sources: [{ ...supplier().sources[0], url }] })], []).some(e => /https/.test(e)));
  }
  assert.ok(supplierProblems([supplier({ named_products: ['Unsubstantiated model'] })], []).some(e => /manufacturer source/.test(e)));
  assert.ok(supplierProblems([supplier({ component_ids: ['CMP-ACT-900'] })], []).some(e => /unpublished component/.test(e)));
  assert.ok(supplierProblems([supplier({ reviewed_at: '2026-02-30' })], []).some(e => /reviewed_at/.test(e)));
  assert.ok(supplierProblems([supplier({ reviewed_at: '2026-99-99' })], []).some(e => /reviewed_at/.test(e)));
  assert.ok(supplierProblems([supplier({ sources: {} })], []).length);
  assert.ok(snapshotProblems({ ...exportOf([supplier()]), private_note: 'private' }, []).length);
});

test('evidence limits, existing part links and escaped text are readable without JavaScript', () => {
  const snap = exportOf([supplier({ name: 'Supplier <script>alert(1)</script>', component_ids: ['CMP-ACT-900'] })]);
  const html = renderSupplierDirectory(snap, [product]);
  assert.ok(html.includes('Supplier &lt;script&gt;'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('/components/cmp-act-900/'));
  assert.ok(html.includes('does not establish a supply contract'));
  assert.ok(html.includes('Supplier profiles are separate from product counts.'));
  assert.ok(html.includes('Exact specification and supply terms need confirmation.'));
  assert.ok(renderSupplierSummary(snap).includes('/components/suppliers/#test'));
});

const page = (path, title) => ({ url: `https://www.maker.example/${path}`, title, locator: 'Capabilities', kind: 'manufacturer_webpage' });
const potential = (extra = {}) => supplier({ supplier_id: 'csp_potential_maker', name: 'Potential Maker', website: 'https://maker.example/', areas: ['structures'], humanoid_scope: 'Potential supplier for humanoid robots. Its website describes machining to drawing; no humanoid supply is documented.', sources: [page('machining', 'Machining'), page('assembly', 'Assembly'), page('quality', 'Quality')], ...extra });

test('a well documented potential custom supplier is accepted without association provenance', () => {
  assert.deepEqual(supplierProblems([potential()], []), []);
  assert.deepEqual(supplierProblems([potential({ sources: [page('a', 'A'), { ...page('b', 'B'), url: 'https://shop.maker.example/b' }] })], []), []);
  const snap = exportOf([supplier(), potential()]);
  assert.deepEqual(snapshotProblems(snap, [product]), []);
  assert.equal(supplierBasis(snap.suppliers[0]), 'association');
  assert.equal(supplierBasis(snap.suppliers[1]), 'potential');
  assert.deepEqual(supplierCounts(snap), { total: 2, association: 1, potential: 1 });
});

test('the potential supplier path stays narrow', () => {
  const rejects = (extra, re) => assert.ok(supplierProblems([potential(extra)], [product]).some(e => re.test(e)), String(re));
  rejects({ sources: [page('machining', 'Machining')] }, /at least 2 distinct first-party/);
  rejects({ sources: [page('machining', 'Machining'), page('machining', 'Machining again'), page('machining#top', 'Anchor'), page('machining?ref=2', 'Tracking parameter')] }, /at least 2 distinct first-party/);
  rejects({ sources: [page('a', 'A'), { ...page('b', 'B'), url: 'https://elsewhere.example/b' }] }, /on the supplier website/);
  rejects({ sources: [page('a', 'A'), { ...page('b', 'B'), url: 'https://notmaker.example/b' }] }, /on the supplier website/);
  rejects({ sources: [page('a', 'A'), { ...page('b', 'B'), url: 'http://maker.example/b' }] }, /https/);
  rejects({ sources: [page('a', 'A'), { ...page('b', 'B'), kind: 'association_profile' }] }, /cannot be labelled a potential supplier/);
  rejects({ offering_kind: 'product_range' }, /custom_manufacturing/);
  rejects({ humanoid_scope: 'Supplies humanoid robot makers.' }, /association provenance required/);
  rejects({ named_products: ['Frame X'] }, /named products or component IDs/);
  rejects({ component_ids: ['CMP-ACT-900'] }, /named products or component IDs/);
  assert.ok(supplierProblems([supplier({ sources: [page('a', 'A'), page('b', 'B')] })], []).some(e => /association provenance required/.test(e)));
});

test('potential suppliers are labelled and never counted as association members', () => {
  const snap = exportOf([supplier(), potential()]);
  const html = renderSupplierDirectory(snap, [product]), summary = renderSupplierSummary(snap), meta = supplierPageMeta(snap);
  for (const out of [html, summary]) assert.ok(out.includes(POTENTIAL_LABEL));
  assert.ok(html.includes('id="potential-maker"') && summary.includes('/components/suppliers/#potential-maker'));
  assert.ok(html.includes('1 component manufacturer from <a'));
  assert.ok(summary.includes('1 component manufacturer from ÁNIMA') && summary.includes('Explore all 2 supplier profiles'));
  const candidate = html.split('id="potential-maker"')[1].split('</article>')[0];
  assert.ok(candidate.includes('Possible humanoid application') && !candidate.includes('Humanoid evidence'));
  assert.ok(candidate.includes('From the manufacturer’s website'));
  assert.ok(!html.includes('not an association member'));
  for (const s of potential().sources) assert.ok(html.includes(s.url));
  assert.ok(!/2 (?:companies|component supplier profiles)[^.]*ÁNIMA/.test(html + summary + meta.description));
  assert.match(meta.description, /1 component manufacturer from ÁNIMA’s directory and 1 potential supplier/);
  assert.doesNotMatch(meta.title, /ÁNIMA/);
  const only = exportOf([supplier()]);
  assert.doesNotMatch(supplierPageMeta(only).description, /potential supplier/);
  assert.ok(!renderSupplierDirectory(only, [product]).includes(POTENTIAL_LABEL));
  const alone = supplierPageMeta(exportOf([potential()]));
  assert.ok(!/ÁNIMA members|from ÁNIMA/.test(alone.title + alone.description));
});

test('the published cohort has sources, unique permanent anchors and no invented product rows', () => {
  const snap = readSuppliers(); if (!snap) return;
  assert.deepEqual(snapshotProblems(snap), []);
  const html = renderSupplierDirectory(snap);
  for (const r of snap.suppliers) {
    assert.ok(html.includes(`id="${r.supplier_id.replace(/^csp_/, '').replace(/_/g, '-')}"`));
    for (const s of r.sources) assert.ok(html.includes(s.url.replaceAll('&', '&amp;')));
  }
});
