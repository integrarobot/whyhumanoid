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
import { DEPLOYMENT_DATA_PILOT } from '../server/src/deployments/data-pilot.js';
import { UPDATES_TAB, UPDATE_HEADERS } from '../server/src/deployments/updates.js';
import { DEPLOYMENT_UPDATES_PUBLIC, DEPLOYMENTS_PUBLIC } from '../server/src/access/fields.js';
import { publicCases } from '../server/src/public/cases.js';
import { addReceipts, addReviewState, buildUpdatesSnapshot, emptyReceipts, emptyReviewState, receiptsAppendOnlyProblems, receiptsProblems, reviewStateAppendOnlyProblems, reviewStateProblems, snapshotProblems, updatesFromExport } from './export-deployment-updates.mjs';
import { caseHistoryLine, publicHistory, renderWhatChanged } from './deployment-updates-view.mjs';
import { coverage } from '../server/src/deployments/history.js';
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
const state = (withheld = [], cases = [], run = RUN) => ({ import_run: run, at: AT, withheld_update_ids: withheld, under_review_deployment_ids: cases });
const REVIEW = { ...emptyReviewState(), states: [state()] };

test('field data pilot: six sourced examples and reciprocal public links', () => {
  const documentAt = (path) => new JSDOM(readFileSync(new URL(path, root), 'utf8')).window.document;
  const deployments = documentAt('deployments/index.html');
  const block = deployments.querySelector('#deployment-data');
  assert.ok(deployments.querySelector('.dc-jump a[href="#deployment-data"]'));
  const examples = [...block.querySelectorAll('article')];
  assert.deepEqual(examples.map(({ id }) => id), ['data-pilot-mecka', 'data-pilot-xdof', 'data-pilot-tesla', 'data-pilot-mind-rivian', 'data-pilot-xpeng', 'data-pilot-bmw-figure']);
  for (const entry of DEPLOYMENT_DATA_PILOT.cases) {
    const example = deployments.getElementById(new URL(entry.source_page).hash.slice(1));
    assert.equal(example.querySelector('h3').textContent, entry.name);
    assert.equal(example.querySelector('.meta').textContent, entry.evidence_status);
    assert.deepEqual([...example.querySelectorAll('dd')].map((node) => node.textContent), [entry.what_is_documented, entry.what_remains_open]);
    assert.deepEqual([...example.querySelectorAll('a[href^="https://"]')].map((a) => ({ label: a.textContent, url: a.getAttribute('href') })), entry.sources);
  }
  for (const link of block.querySelectorAll('article a[href^="/deployments/"]')) {
    assert.ok(documentAt(link.getAttribute('href').slice(1) + 'index.html').querySelector('h1'));
  }
  assert.equal(block.querySelectorAll('article a[href^="/deployments/"]').length, 2);
  assert.ok(block.querySelector('a[href="/app/#planner"]'));
  assert.ok(block.querySelector('a[href="/datasets/#deployment-data-origins"]'));
  assert.ok(documentAt('datasets/index.html').querySelector('#deployment-data-origins a[href="/deployments/#deployment-data"]'));
});

test('snapshot: public projection of reviewed rows only, reproducible, receipts from the ledger only', () => {
  const snap = updatesFromExport(exportOf(), { exportedAt: AT, receipts: emptyReceipts(), reviewLedger: REVIEW, published });
  assert.equal(snap.counts.updates, 4, 'the draft is left out');
  assert.equal(snap.counts.published, 0);
  assert.ok(!JSON.stringify(snap).includes(MARK), 'no subscriber value in the snapshot');
  for (const u of snap.updates) assert.deepEqual(Object.keys(u), [...DEPLOYMENT_UPDATES_PUBLIC]);
  assert.deepEqual(snapshotProblems(snap, { receipts: emptyReceipts(), reviewLedger: REVIEW, published }), []);
  // Hand edits fail; a receipt that is not in the ledger fails; a record that is not published fails.
  const edited = structuredClone(snap); edited.updates[0].first_published_at = '2026-12-02T00:00:00.000Z';
  assert.match(snapshotProblems(edited, { receipts: emptyReceipts(), reviewLedger: REVIEW, published }).join(), /receipts ledger/);
  const extra = structuredClone(snap); extra.updates[0].summary = 'x';
  assert.match(snapshotProblems(extra, { receipts: emptyReceipts(), reviewLedger: REVIEW, published }).join(), /fields must be exactly/);
  assert.match(snapshotProblems(snap, { receipts: emptyReceipts(), reviewLedger: REVIEW, published: published.slice(1) }).join(), /not a published Deployments row/);
  assert.throws(() => updatesFromExport({ Deployments: exportOf().Deployments }, { exportedAt: AT, receipts: emptyReceipts(), reviewLedger: REVIEW, published }), /no "Deployment Updates" tab/);
  assert.throws(() => updatesFromExport(exportOf(UPDATES.map((u) => ({ ...u, origin: 'news' }))), { exportedAt: AT, receipts: emptyReceipts(), reviewLedger: REVIEW, published }), /origin "news"/);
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
  const snap = updatesFromExport(exportOf(), { exportedAt: AT, receipts: ledger, reviewLedger: REVIEW, published });
  assert.equal(snap.updates.find((u) => u.update_id === 'du_a00000000002').first_published_at, '2026-12-03T09:00:00.000Z');
  assert.ok(snap.updates.filter((u) => u.origin === 'historical_backfill').every((u) => u.first_published_at === null));
  assert.deepEqual(snapshotProblems(snap, { receipts: ledger, reviewLedger: REVIEW, published }), []);
  // A backfill row named in a receipt still has no product time.
  const wrong = addReceipts(ledger, { ok: true, run_id: RUN, publications: [{ update_id: 'du_a00000000001', first_published_at: '2026-12-03T09:00:00.000Z', import_run: RUN }] });
  assert.equal(buildUpdatesSnapshot(snap.updates, { exportedAt: AT, receipts: wrong, review: REVIEW.states[0] }).updates.find((u) => u.update_id === 'du_a00000000001').first_published_at, null);
});

test('web: What changed sits just before the cases, product mode empty state, source history, no private value, readable without JS', () => {
  const snap = updatesFromExport(exportOf(), { exportedAt: AT, receipts: emptyReceipts(), reviewLedger: REVIEW, published });
  const cases = publicCases(published);
  const block = renderWhatChanged(snap, published, cases);
  assert.match(block, /No product updates published yet\. <a href="#wc-source" data-wc-mode="source">/);
  assert.match(block, /History by source publication date/);
  assert.match(block, /Source published 10 Jan 2025/);
  assert.match(block, /href="\/deployments\/fx-dep-alpha\/"/);
  assert.ok(!block.includes(MARK));
  assert.equal(renderWhatChanged(null, published, cases), '', 'no snapshot, no block');
  // Each entry opens its own milestone in the app; the two lists repeat entries, never a DOM id.
  assert.match(block, /<a class="wc-open" href="\/app\/#case\/fx_dep_alpha\/du_a00000000002">Open this update<\/a>/);
  const ids = [...block.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
  assert.ok(!ids.some((id) => id.startsWith('du_')), 'entries carry data-update, not ids');
  assert.equal((block.match(/data-update="du_a00000000002"/g) ?? []).length, 1, 'a backfill or unpublished update appears in the source list only');
  const args = { cases, records: published.length, organisations: 4, links: { company: () => null, robots: () => [] }, offer: '', head: '', snapshot: AT };
  const page = renderDeploymentsCategory({ ...args, whatChanged: block });
  assert.ok(page.indexOf('id="what-changed"') < page.indexOf('id="cases"') && page.indexOf('id="what-changed"') > page.indexOf('id="economics"'));
  assert.match(page, /<nav class="views dc-jump" aria-label="On this page"><a href="#what-changed">What changed<\/a>/);
  assert.equal(renderDeploymentsCategory(args), renderDeploymentsCategory({ ...args, whatChanged: '' }), 'without the block the page is the same as before');
  assert.ok(!renderDeploymentsCategory(args).includes('what-changed'));
  // With a receipt the product list shows it, newest first, never backfill.
  const ledger = addReceipts(emptyReceipts(), { ok: true, run_id: RUN, publications: [{ update_id: 'du_a00000000002', first_published_at: '2026-12-03T09:00:00.000Z', import_run: RUN }] });
  const withPub = renderWhatChanged(updatesFromExport(exportOf(), { exportedAt: AT, receipts: ledger, reviewLedger: REVIEW, published }), published, cases);
  const productPart = withPub.slice(withPub.indexOf('id="wc-product"'), withPub.indexOf('id="wc-source"'));
  assert.match(productPart, /Published on Why Humanoid\? 3 Dec 2026/);
  assert.equal((productPart.match(/class="wc-i"/g) ?? []).length, 1);
});

test('web: the client script switches mode and change type, keeps both in the address, works from the keyboard', async () => {
  const snap = updatesFromExport(exportOf(), { exportedAt: AT, receipts: emptyReceipts(), reviewLedger: REVIEW, published });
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
  const snap = updatesFromExport(exportOf(), { exportedAt: AT, receipts: emptyReceipts(), reviewLedger: REVIEW, published });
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

test('review state: the export requires it, omits withheld milestones and shows their cases as under review', () => {
  assert.throws(() => updatesFromExport(exportOf(), { exportedAt: AT, receipts: emptyReceipts(), reviewLedger: emptyReviewState(), published }), /has no review state yet/);
  const held = { ...emptyReviewState(), states: [state(), state(['du_a00000000002'], ['fx_dep_alpha'], 'imp_fixtureRun02')] };
  assert.deepEqual(reviewStateProblems(held), []);
  const snap = updatesFromExport(exportOf(), { exportedAt: AT, receipts: emptyReceipts(), reviewLedger: held, published });
  assert.ok(!snap.updates.some((u) => u.update_id === 'du_a00000000002'), 'the withheld milestone is not published');
  assert.deepEqual(snap.review_state.under_review_deployment_ids, ['fx_dep_alpha']);
  const model = publicHistory(snap, published);
  assert.equal(coverage(model, 'fx_dep_alpha').key, 'under_review');
  assert.match(caseHistoryLine(snap, model, 'fx_dep_alpha'), /History under review after a source change/);
  // A snapshot that ignores a newer review state, or publishes a withheld milestone, fails the check.
  const old = updatesFromExport(exportOf(), { exportedAt: AT, receipts: emptyReceipts(), reviewLedger: REVIEW, published });
  assert.match(snapshotProblems(old, { receipts: emptyReceipts(), reviewLedger: held, published }).join(), /latest is imp_fixtureRun02|withheld by the database/);
  // Inconsistent state (a withheld id the export does not hold, or a wrong case) refuses the export.
  assert.throws(() => updatesFromExport(exportOf(), { exportedAt: AT, receipts: emptyReceipts(), reviewLedger: { ...emptyReviewState(), states: [state(['du_ffffffffffff'], [])] }, published }), /not a reviewed row of this export/);
  assert.throws(() => updatesFromExport(exportOf(), { exportedAt: AT, receipts: emptyReceipts(), reviewLedger: { ...emptyReviewState(), states: [state(['du_a00000000002'], ['fx_dep_beta'])] }, published }), /do not match/);
  // From an import log; append-only.
  const log = { ok: true, run_id: 'imp_fixtureRun03', history: { review_state: { at: '2026-12-02T00:00:00.000Z', withheld_update_ids: [], under_review_deployment_ids: [] } }, publications: [] };
  const next = addReviewState(held, log);
  assert.equal(next.states.length, 3);
  assert.deepEqual(addReviewState(next, log), next, 'idempotent');
  assert.deepEqual(reviewStateAppendOnlyProblems(next, held), ['review states were removed from the ledger']);
  assert.throws(() => addReviewState(held, { ...log, dry_run: true }), /non-dry-run/);
  const committed = JSON.parse(readFileSync(new URL('data/deployments/update-review-state.json', root), 'utf8'));
  assert.deepEqual(reviewStateProblems(committed), []);
});

test('What changed: the product feed filters the whole set before taking six; a seventh match is shown; the explorer link keeps the state', async () => {
  // Nine product updates on one synthetic case, newest first; only the seventh and ninth are reported results.
  const many = Array.from({ length: 9 }, (_, i) => ({ record_id: `fx_rec_m${i}`, deployment_id: 'fx_dep_many', source_id: `fx_src_m${i}`, publication_date: `2025-0${i + 1}-01` }));
  const pubRows = [...published, ...many.map((r) => ({ ...r, organization_name: 'Example Org Many', manufacturer: 'Example Robotics', robot_model: 'Strider' }))];
  const fullMany = [...full, ...many];
  const rows = many.map((r, i) => upd({ update_id: `du_e0000000000${i}`, deployment_id: 'fx_dep_many', change_types: J([i === 2 || i === 0 ? 'reported_results' : 'additional_evidence']), record_ids: J([r.record_id]), source_ids: J([r.source_id]), source_publication_dates: J([r.publication_date]), origin: 'product_update' }));
  const ledger = addReceipts(emptyReceipts(), { ok: true, run_id: RUN, publications: rows.map((r, i) => ({ update_id: r.update_id, first_published_at: `2026-12-0${i + 1}T09:00:00.000Z`, import_run: RUN })) });
  const exp = { Deployments: [[...DEPLOYMENT_HEADERS], ...fullMany.map((r) => DEPLOYMENT_HEADERS.map((h) => r[h] ?? ''))], [UPDATES_TAB]: [[...UPDATE_HEADERS], ...rows.map((o) => UPDATE_HEADERS.map((h) => o[h] ?? ''))] };
  const snap = updatesFromExport(exp, { exportedAt: AT, receipts: ledger, reviewLedger: REVIEW, published: pubRows });
  const html = `<!doctype html><body>${renderWhatChanged(snap, pubRows, publicCases(pubRows))}</body>`;
  assert.equal((html.match(/class="wc-i/g) ?? []).length, 18, 'every product update and every source entry is in the HTML');
  assert.match(html, /<a id="wc-explore" href="\/app\/#deployment-updates\?basis=product">Explore all updates and filters<\/a>/);
  const dom = new JSDOM(html, { url: 'https://whyhumanoid.com/deployments/', runScripts: 'outside-only' });
  dom.window.eval(readFileSync(new URL('assets/deployment-updates.js', root), 'utf8'));
  const d = dom.window.document;
  const visible = () => [...d.querySelectorAll('#wc-product .wc-i')].filter((li) => !li.hidden);
  assert.equal(visible().length, 6, 'six by default');
  assert.equal(d.getElementById('wc-more-p').hidden, false);
  // Reported results: the 7th (du_e..2, published 3 Dec) and 9th (du_e..0, 1 Dec) newest are both matches and shown.
  d.querySelector('select[name="wct"]').value = 'reported_results';
  d.getElementById('wc-filters').dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.equal(visible().length, 2, 'a match beyond the first six is never reported as absent');
  assert.equal(d.getElementById('wc-empty').hidden, true);
  assert.equal(d.getElementById('wc-explore').getAttribute('href'), '/app/#deployment-updates?basis=product&change_type=reported_results');
  d.querySelector('select[name="wct"]').value = '';
  d.getElementById('wc-filters').dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  d.getElementById('wc-more').click();
  assert.equal(visible().length, 9, 'the button shows every matching product update');
  d.querySelector('input[name="wc"][value="source"]').checked = true;
  d.getElementById('wc-filters').dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.equal(d.getElementById('wc-explore').getAttribute('href'), '/app/#deployment-updates?basis=source');
});

test('case pages: every case gets the contextual app link to its own timeline and records', () => {
  const held = { ...emptyReviewState(), states: [state(['du_a00000000002'], ['fx_dep_alpha'])] };
  const snap = updatesFromExport(exportOf(), { exportedAt: AT, receipts: emptyReceipts(), reviewLedger: held, published });
  const model = publicHistory(snap, published);
  const expect = { fx_dep_alpha: /History under review after a source change\. <span class="dim">[^<]*<\/span> <a class="dc-history" href="\/app\/#case\/fx_dep_alpha">Open this case&#39;s records in the app<\/a>/, fx_dep_beta: /History reviewed \(2 milestones\)[\s\S]*href="\/app\/#case\/fx_dep_beta">Open this case&#39;s timeline and records in the app/, fx_dep_gamma: /Single evidence record\. <a class="dc-history" href="\/app\/#case\/fx_dep_gamma">Open this case&#39;s record in the app/, fx_dep_delta: /History not yet reviewed\. <a class="dc-history" href="\/app\/#case\/fx_dep_delta">Open this case&#39;s records in the app/ };
  for (const c of publicCases(published)) {
    const line = caseHistoryLine(snap, model, c.id);
    assert.match(line, expect[c.id], c.id);
    assert.equal((line.match(/class="dc-history"/g) ?? []).length, 1);
    assert.doesNotMatch(line.replace(/href="[^"]*"/g, ''), /fx_dep_/, 'the reader never needs the technical id');
  }
});


test('private export history uses authentic payloads without importing historical current rows', async () => {
  const {mkdtempSync,writeFileSync,rmSync} = await import('node:fs');
  const {tmpdir} = await import('node:os');
  const {join} = await import('node:path');
  const {createTestDb,fixtureWorkbook} = await import('../server/test/helpers.js');
  const {seedPrivateExportHistory,historyFilesFromArgs} = await import('./private-export-history.mjs');
  const {recordHash,canonicalPayload} = await import('../server/src/deployments/records.js');
  const {DATASETS_BY_ID,tabValues} = await import('../server/src/datasets.js');
  const {normalizeTab} = await import('../server/src/import/normalize.js');
  const folder=mkdtempSync(join(tmpdir(),'wh-private-history-'));
  try {
    const file=join(folder,'prior.json'),book=fixtureWorkbook(),db=createTestDb();writeFileSync(file,JSON.stringify(book));
    const result=await seedPrivateExportHistory(db,[file,file],1700000000);
    const spec=DATASETS_BY_ID.get('deployments'),rows=normalizeTab(spec,tabValues(book,spec)).rows.filter(r=>r.visibility==='customer').map(r=>r.data);
    assert.equal(result.revisions,rows.length);
    const cached=(await db.prepare('SELECT record_id, sha256, payload_json FROM deployment_record_revisions').all()).results;
    for(const row of rows){const found=cached.find(x=>x.record_id===row.record_id);assert.equal(found.sha256,await recordHash(row));assert.equal(found.payload_json,canonicalPayload(row));}
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM premium_rows').first()).n,0);
    assert.deepEqual(historyFilesFromArgs(['node','--history-from',file,'--history-from',file]),[file,file]);
    assert.throws(()=>historyFilesFromArgs(['--history-from','--check']),/needs a private/);
    const bad=join(folder,'invalid.json');writeFileSync(bad,JSON.stringify({Deployments:[['wrong header']]}));
    const empty=createTestDb();await assert.rejects(seedPrivateExportHistory(empty,[file,bad],1700000000));
    assert.equal((await empty.prepare('SELECT COUNT(*) AS n FROM deployment_record_revisions').first()).n,0);
  } finally {rmSync(folder,{recursive:true,force:true});}
});
