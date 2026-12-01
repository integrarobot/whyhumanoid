// Deployment case history on the public site (1 Dec 2026, ops/deployments/history-contract.md): the reproducible public
// snapshot, the receipts ledger, the "What changed" block and the case page line. Synthetic rows only, in memory: no
// real pilot text, nothing here writes data or pages. PRIVATE_FIXTURE marks subscriber-only values, which must never
// reach the snapshot or the HTML.
// Run: node --no-warnings --test tools/test-deployment-updates.mjs   (CI runs it from tools/)

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { DEPLOYMENT_HEADERS } from '../server/src/deployments/records.js';
import { UPDATES_TAB, UPDATE_HEADERS } from '../server/src/deployments/updates.js';
import { DEPLOYMENT_UPDATES_PUBLIC, DEPLOYMENTS_PUBLIC } from '../server/src/access/fields.js';
import { publicCases } from '../server/src/public/cases.js';
import { addReceipts, buildUpdatesSnapshot, emptyReceipts, receiptsAppendOnlyProblems, receiptsProblems, snapshotProblems, updatesFromExport } from './export-deployment-updates.mjs';
import { caseHistoryLine, publicHistory, renderWhatChanged } from './deployment-updates-view.mjs';
import { renderCasePage, renderDeploymentsCategory } from './deployments-view.mjs';

const root = new URL('../', import.meta.url);
const MARK = 'PRIVATE_FIXTURE';
const REC = [
  ['fx_rec_a1', 'fx_dep_alpha', 'fx_src_a1', '2024-03'], ['fx_rec_a2', 'fx_dep_alpha', 'fx_src_a2', '2025-01-10'],
  ['fx_rec_b1', 'fx_dep_beta', 'fx_src_b1', '2025'], ['fx_rec_b2', 'fx_dep_beta', 'fx_src_b2', '2025-06-01'],
  ['fx_rec_g1', 'fx_dep_gamma', 'fx_src_g1', '2025-02-02'], ['fx_rec_d1', 'fx_dep_delta', 'fx_src_d1', '2023'], ['fx_rec_d2', 'fx_dep_delta', 'fx_src_d2', '2024'],
];
const full = REC.map(([record_id, deployment_id, source_id, publication_date]) => ({
  record_id, deployment_id, source_id, publication_date, organization_name: `Example Org ${deployment_id.slice(7)}`, organization_role: 'customer_operator',
  manufacturer: 'Example Robotics', robot_model: 'Strider', sector: 'logistics', country: 'Germany', operational_status: 'pilot', verification_status: 'vendor_reported',
  source_url: `https://news.example.com/${record_id}`, source_publisher: 'Example News', claim_text: `${MARK}_CLAIM`, site_name: `${MARK}_SITE`,
}));
const published = full.map((r) => Object.fromEntries(DEPLOYMENTS_PUBLIC.filter((f) => f in r).map((f) => [f, r[f]])));
const J = JSON.stringify;
const upd = (o) => ({ previous_record_ids: '[]', event_date: '', event_date_basis: 'not_established_for_this_group', summary: `${MARK}_SUMMARY`, limitations: `${MARK}_LIMITS`, origin: 'historical_backfill', review_state: 'reviewed', recorded_at: '2026-12-01T10:00:00Z', supersedes_update_id: '', correction_reason: '', prior_revisions: '', ...o });
const UPDATES = [
  upd({ update_id: 'du_a00000000001', deployment_id: 'fx_dep_alpha', change_types: J(['additional_evidence']), record_ids: J(['fx_rec_a1']), source_ids: J(['fx_src_a1']), source_publication_dates: J(['2024-03']) }),
  upd({ update_id: 'du_a00000000002', deployment_id: 'fx_dep_alpha', change_types: J(['reported_results']), record_ids: J(['fx_rec_a2']), previous_record_ids: J(['fx_rec_a1']), source_ids: J(['fx_src_a2']), source_publication_dates: J(['2025-01-10']), event_date: '2025-01', event_date_basis: 'stated_in_source', origin: 'product_update' }),
  upd({ update_id: 'du_b00000000001', deployment_id: 'fx_dep_beta', change_types: J(['documented_stage_change']), record_ids: J(['fx_rec_b1']), source_ids: J(['fx_src_b1']), source_publication_dates: J(['2025']) }),
  upd({ update_id: 'du_b00000000002', deployment_id: 'fx_dep_beta', change_types: J(['new_task_or_expansion']), record_ids: J(['fx_rec_b2']), previous_record_ids: J(['fx_rec_b1']), source_ids: J(['fx_src_b2']), source_publication_dates: J(['2025-06-01']) }),
  upd({ update_id: 'du_c00000000001', deployment_id: 'fx_dep_delta', change_types: J(['additional_evidence']), record_ids: J(['fx_rec_d1']), source_ids: J(['fx_src_d1']), source_publication_dates: J(['2023']), review_state: 'draft' }),
];
const exportOf = (updates = UPDATES) => ({
  Deployments: [[...DEPLOYMENT_HEADERS], ...full.map((r) => DEPLOYMENT_HEADERS.map((h) => r[h] ?? ''))],
  [UPDATES_TAB]: [[...UPDATE_HEADERS], ...updates.map((o) => UPDATE_HEADERS.map((h) => o[h] ?? ''))],
});
const AT = '2026-12-01T12:00:00.000Z';
const RUN = 'imp_fixtureRun01';

test('snapshot: public projection of reviewed rows only, reproducible, receipts from the ledger only', () => {
  const snap = updatesFromExport(exportOf(), { exportedAt: AT, receipts: emptyReceipts(), published });
  assert.equal(snap.counts.updates, 4, 'the draft is left out');
  assert.equal(snap.counts.published, 0);
  assert.ok(!JSON.stringify(snap).includes(MARK), 'no subscriber value in the snapshot');
  for (const u of snap.updates) assert.deepEqual(Object.keys(u), [...DEPLOYMENT_UPDATES_PUBLIC]);
  assert.deepEqual(snapshotProblems(snap, { receipts: emptyReceipts(), published }), []);
  // Hand edits fail; a receipt that is not in the ledger fails; a record that is not published fails.
  const edited = structuredClone(snap); edited.updates[0].first_published_at = '2026-12-02T00:00:00.000Z';
  assert.match(snapshotProblems(edited, { receipts: emptyReceipts(), published }).join(), /receipts ledger/);
  const extra = structuredClone(snap); extra.updates[0].summary = 'x';
  assert.match(snapshotProblems(extra, { receipts: emptyReceipts(), published }).join(), /fields must be exactly/);
  assert.match(snapshotProblems(snap, { receipts: emptyReceipts(), published: published.slice(1) }).join(), /not a published Deployments row/);
  assert.throws(() => updatesFromExport({ Deployments: exportOf().Deployments }, { exportedAt: AT, receipts: emptyReceipts(), published }), /no "Deployment Updates" tab/);
  assert.throws(() => updatesFromExport(exportOf(UPDATES.map((u) => ({ ...u, origin: 'news' }))), { exportedAt: AT, receipts: emptyReceipts(), published }), /origin "news"/);
});

test('receipts: appended only from a successful import log, never moved; backfill never gets one', () => {
  const log = { ok: true, dry_run: false, run_id: RUN, publications: [{ update_id: 'du_a00000000002', first_published_at: '2026-12-03T09:00:00.000Z', import_run: RUN }] };
  const ledger = addReceipts(emptyReceipts(), log);
  assert.deepEqual(receiptsProblems(ledger), []);
  assert.equal(ledger.receipts.length, 1);
  assert.deepEqual(addReceipts(ledger, log), ledger, 'idempotent');
  assert.throws(() => addReceipts(ledger, { ...log, dry_run: true }), /successful, non-dry-run/);
  assert.throws(() => addReceipts(ledger, { ...log, run_id: 'imp_other0001', publications: [{ ...log.publications[0], first_published_at: '2026-12-04T09:00:00.000Z', import_run: 'imp_other0001' }] }), /never moved/);
  assert.deepEqual(receiptsAppendOnlyProblems(ledger, emptyReceipts()), ['receipts were removed from the ledger']);
  assert.deepEqual(receiptsAppendOnlyProblems(emptyReceipts(), ledger), []);
  const committed = JSON.parse(readFileSync(new URL('data/deployments/update-receipts.json', root), 'utf8'));
  assert.deepEqual(receiptsProblems(committed), []);
  const snap = updatesFromExport(exportOf(), { exportedAt: AT, receipts: ledger, published });
  assert.equal(snap.updates.find((u) => u.update_id === 'du_a00000000002').first_published_at, '2026-12-03T09:00:00.000Z');
  assert.ok(snap.updates.filter((u) => u.origin === 'historical_backfill').every((u) => u.first_published_at === null));
  assert.deepEqual(snapshotProblems(snap, { receipts: ledger, published }), []);
  // A backfill row named in a receipt still has no product time.
  const wrong = addReceipts(ledger, { ok: true, run_id: RUN, publications: [{ update_id: 'du_a00000000001', first_published_at: '2026-12-03T09:00:00.000Z', import_run: RUN }] });
  assert.equal(buildUpdatesSnapshot(snap.updates, { exportedAt: AT, receipts: wrong }).updates.find((u) => u.update_id === 'du_a00000000001').first_published_at, null);
});

test('web: What changed sits just before the cases, product mode empty state, source history, no private value, readable without JS', () => {
  const snap = updatesFromExport(exportOf(), { exportedAt: AT, receipts: emptyReceipts(), published });
  const cases = publicCases(published);
  const block = renderWhatChanged(snap, published, cases);
  assert.match(block, /No product updates published yet\. <a href="#wc-source" data-wc-mode="source">/);
  assert.match(block, /History by source publication date/);
  assert.match(block, /Source published 10 Jan 2025/);
  assert.match(block, /href="\/deployments\/fx-dep-alpha\/"/);
  assert.ok(!block.includes(MARK));
  assert.equal(renderWhatChanged(null, published, cases), '', 'no snapshot, no block');
  const args = { cases, records: published.length, organisations: 4, links: { company: () => null, robots: () => [] }, offer: '', head: '', snapshot: AT };
  const page = renderDeploymentsCategory({ ...args, whatChanged: block });
  assert.ok(page.indexOf('id="what-changed"') < page.indexOf('id="cases"') && page.indexOf('id="what-changed"') > page.indexOf('id="economics"'));
  assert.match(page, /<nav class="views dc-jump" aria-label="On this page"><a href="#what-changed">What changed<\/a>/);
  assert.equal(renderDeploymentsCategory(args), renderDeploymentsCategory({ ...args, whatChanged: '' }), 'without the block the page is the same as before');
  assert.ok(!renderDeploymentsCategory(args).includes('what-changed'));
  // With a receipt the product list shows it, newest first, never backfill.
  const ledger = addReceipts(emptyReceipts(), { ok: true, run_id: RUN, publications: [{ update_id: 'du_a00000000002', first_published_at: '2026-12-03T09:00:00.000Z', import_run: RUN }] });
  const withPub = renderWhatChanged(updatesFromExport(exportOf(), { exportedAt: AT, receipts: ledger, published }), published, cases);
  const productPart = withPub.slice(withPub.indexOf('id="wc-product"'), withPub.indexOf('id="wc-source"'));
  assert.match(productPart, /Published on Why Humanoid\? 3 Dec 2026/);
  assert.equal((productPart.match(/class="wc-i"/g) ?? []).length, 1);
});

test('web: the client script switches mode and change type, keeps both in the address, works from the keyboard', async () => {
  const snap = updatesFromExport(exportOf(), { exportedAt: AT, receipts: emptyReceipts(), published });
  const html = `<!doctype html><body>${renderWhatChanged(snap, published, publicCases(published))}</body>`;
  const dom = new JSDOM(html, { url: 'https://whyhumanoid.com/deployments/?wct=documented_stage_change', runScripts: 'outside-only' });
  dom.window.eval(readFileSync(new URL('assets/deployment-updates.js', root), 'utf8'));
  const d = dom.window.document;
  assert.equal(d.getElementById('wc-filters').hidden, false);
  assert.equal(d.getElementById('wc-product').hidden, false);
  assert.equal(d.getElementById('wc-source').hidden, true);
  // The empty-state link switches to source history and moves focus into the form.
  d.querySelector('[data-wc-mode="source"]').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.equal(d.getElementById('wc-source').hidden, false);
  assert.equal(new URL(dom.window.location.href).searchParams.get('wc'), 'source');
  assert.equal(d.activeElement.value, 'source');
  const visible = [...d.querySelectorAll('#wc-source .wc-i')].filter((li) => !li.hidden);
  assert.equal(visible.length, 1, 'filtered by the change type from the address');
  assert.match(d.getElementById('wc-count').textContent, /1 of 4 updates match/);
  d.querySelector('select[name="wct"]').value = 'reported_results';
  d.getElementById('wc-filters').dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.equal(new URL(dom.window.location.href).searchParams.get('wct'), 'reported_results');
  d.querySelector('select[name="wct"]').value = 'catalogue_correction';
  assert.equal(d.querySelector('select[name="wct"]').value, '', 'only change types in use are offered');
});

test('case page: coverage label and latest update, qualified when source dates overlap; nothing private', () => {
  const snap = updatesFromExport(exportOf(), { exportedAt: AT, receipts: emptyReceipts(), published });
  const model = publicHistory(snap, published);
  const cases = new Map(publicCases(published).map((c) => [c.id, c]));
  const alpha = caseHistoryLine(snap, model, 'fx_dep_alpha');
  assert.match(alpha, /History reviewed \(2 milestones\)\. Latest update: Reported results \(source published 10 jan 2025\)\./);
  const beta = caseHistoryLine(snap, model, 'fx_dep_beta');
  assert.match(beta, /Latest updates, in no established order by their source dates: Documented stage change \(source published 2025\); New task or expansion \(source published 1 jun 2025\)\./);
  assert.doesNotMatch(beta, /Latest update:/);
  assert.match(caseHistoryLine(snap, model, 'fx_dep_gamma'), /Single evidence record/);
  assert.match(caseHistoryLine(snap, model, 'fx_dep_delta'), /History not yet reviewed/);
  assert.equal(caseHistoryLine(null, null, 'fx_dep_alpha'), '');
  const links = { company: () => null, robots: () => [] };
  const page = renderCasePage(cases.get('fx_dep_beta'), links, { historyLine: beta });
  assert.ok(page.includes('<dt>History</dt>') && !page.includes(MARK));
  assert.equal(renderCasePage(cases.get('fx_dep_beta'), links), renderCasePage(cases.get('fx_dep_beta'), links, { historyLine: '' }));
});
