import test from 'node:test';
import assert from 'node:assert/strict';
import { HEADERS, TAB, CONTRACT, suppliersFromExport, supplierProblems, snapshotProblems, renderSupplierDirectory, renderSupplierSummary, readSuppliers } from './component-suppliers.mjs';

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
  for (const url of ['javascript:alert(1)', 'http://example.org/', 'https://a:b@example.org/', 'https://docs.google.com/document/d/private']) {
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

test('the published cohort has sources, unique permanent anchors and no invented product rows', () => {
  const snap = readSuppliers(); if (!snap) return;
  assert.deepEqual(snapshotProblems(snap), []);
  const html = renderSupplierDirectory(snap);
  for (const r of snap.suppliers) {
    assert.ok(html.includes(`id="${r.supplier_id.replace(/^csp_/, '').replace(/_/g, '-')}"`));
    for (const s of r.sources) assert.ok(html.includes(s.url.replaceAll('&', '&amp;')));
  }
});
