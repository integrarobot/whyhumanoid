#!/usr/bin/env node
// Deployment case history, public snapshot (1 Dec 2026, ops/deployments/history-contract.md). Reads the optional tab
// "Deployment Updates" of a PRIVATE workbook export (kept outside Git: an object mapping exact tab names to arrays of
// rows, header first), validates it with server/src/deployments/updates.js against the export's Deployments tab, and
// writes ONLY the public projection of the reviewed milestones (DEPLOYMENT_UPDATES_PUBLIC: update_id, deployment_id,
// change_types, record_ids, source_publication_dates, origin, first_published_at) to data/deployments/updates.json.
// Summaries, limitations, previous records, event dates, source ids and corrections never leave the export.
//
// first_published_at comes only from the append-only receipts ledger data/deployments/update-receipts.json, appended
// from a successful import log (--add-receipts), never from a source date or a message time. Backfill has none. The same
// log appends the public review state (data/deployments/update-review-state.json): the milestones the database withholds
// because their records changed after review. The export applies the latest one and refuses to run without it, so the
// static site never shows an interpretation the API and MCP withhold.
//
// Order: run the scoped import first (deployments if records changed, then deployment-updates), publish the Deployments
// preview of the same export, then this snapshot, then node tools/build-pages.mjs. A workbook without the tab writes
// nothing: the site then shows no history block, exactly as before.
//
//   node --no-warnings tools/export-deployment-updates.mjs --from <export.json> --exported-at <ISO>
//   node --no-warnings tools/export-deployment-updates.mjs --add-receipts <import-result.json>   (receipts and review state)
//   node --no-warnings tools/export-deployment-updates.mjs --check [--from <export.json>]

import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DEPLOYMENT_UPDATES_PUBLIC } from '../server/src/access/fields.js';
import { DEPLOYMENT_HEADERS } from '../server/src/deployments/records.js';
import { CHANGE_TYPES, ORIGINS, UPDATE_ID, isIsoUtc, isPartialDate, parseUpdate, readUpdatesTab, updateProblems } from '../server/src/deployments/updates.js';
import { buildHistory } from '../server/src/deployments/history.js';

const root = new URL('../', import.meta.url);
export const UPDATES_FILE = 'data/deployments/updates.json';
export const RECEIPTS_FILE = 'data/deployments/update-receipts.json';
export const REVIEW_STATE_FILE = 'data/deployments/update-review-state.json';
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const json = (v) => `${JSON.stringify(v, null, 1)}\n`;
const NOTE = 'Reviewed milestones of deployment cases, public fields only: which existing records each groups, its change types, the publication dates of its sources (with their own precision), its origin and, for a product update, when Why Humanoid? first published it. Historical backfill has no product publication time. Summaries, limitations and the interpreted timeline come with the data subscription. Records are claims as their sources state them, not verified facts.';
export const RECEIPTS_NOTE = 'Append-only ledger of product publication receipts: update_id, first_published_at and import_run, copied from the log of a successful import into the Why Humanoid? database. It records what Why Humanoid? published and when; it is not a source date and does not establish general historical knowledge time.';
export const REVIEW_STATE_NOTE = 'Append-only ledger of the public review state after each import that wrote Deployments or the Deployment Updates tab: which reviewed milestones the database withholds because their records changed after review, and which cases are therefore under review. Copied from the import log; ids only, never record contents or hashes. The static site applies the latest entry, so it withholds exactly what the API and MCP withhold.';
const RUN_ID = /^imp_[A-Za-z0-9_-]{4,64}$/;
const DEP_ID = /^[A-Za-z0-9_.:-]{1,200}$/;

export const emptyReceipts = () => ({ version: 1, note: RECEIPTS_NOTE, receipts: [] });
export const emptyReviewState = () => ({ version: 1, note: REVIEW_STATE_NOTE, states: [] });
export const readReviewState = () => (existsSync(new URL(REVIEW_STATE_FILE, root)) ? read(REVIEW_STATE_FILE) : emptyReviewState());
export const latestReviewState = (ledger) => ledger?.states?.at(-1) ?? null;

export function reviewStateProblems(ledger, publicCaseIds = null) {
  if (!ledger || ledger.version !== 1 || ledger.note !== REVIEW_STATE_NOTE || !Array.isArray(ledger.states)) return ['review state ledger shape is not version 1 with its note'];
  const problems = [];
  if (Object.keys(ledger).sort().join(',') !== 'note,states,version') problems.push('unexpected review state ledger fields');
  ledger.states.forEach((x, i) => {
    if (Object.keys(x ?? {}).join(',') !== 'import_run,at,withheld_update_ids,under_review_deployment_ids') problems.push(`state ${i}: fields must be import_run, at, withheld_update_ids, under_review_deployment_ids`);
    if (!RUN_ID.test(x?.import_run ?? '')) problems.push(`state ${i}: import_run is not an import run id`);
    if (!isIsoUtc(String(x?.at ?? '').replace(/\.\d+Z$/, 'Z'))) problems.push(`state ${i}: at is not an ISO UTC time`);
    if (!Array.isArray(x?.withheld_update_ids) || x.withheld_update_ids.some((id) => !UPDATE_ID.test(id))) problems.push(`state ${i}: withheld_update_ids must list du_ ids`);
    if (!Array.isArray(x?.under_review_deployment_ids) || x.under_review_deployment_ids.some((id) => typeof id !== 'string' || !DEP_ID.test(id))) problems.push(`state ${i}: under_review_deployment_ids must list case ids`);
    else if (publicCaseIds && x.under_review_deployment_ids.some((id) => !publicCaseIds.has(id))) problems.push(`state ${i}: case absent from the public Deployments projection`);
    if (i && String(x?.at) < String(ledger.states[i - 1]?.at)) problems.push(`state ${i}: earlier than the state before it`);
  });
  return problems;
}
export const reviewStateAppendOnlyProblems = (previous, next) => {
  const before = previous?.states ?? [];
  const after = next?.states ?? [];
  if (after.length < before.length) return ['review states were removed from the ledger'];
  return before.some((r, i) => JSON.stringify(r) !== JSON.stringify(after[i])) ? ['an earlier review state was changed or moved'] : [];
};
export const readReceipts = () => (existsSync(new URL(RECEIPTS_FILE, root)) ? read(RECEIPTS_FILE) : emptyReceipts());
export const readUpdatesSnapshot = () => (existsSync(new URL(UPDATES_FILE, root)) ? read(UPDATES_FILE) : null);
const publicDeployments = () => read('data/preview/deployments.json').rows;

export function receiptsProblems(ledger) {
  if (!ledger || ledger.version !== 1 || ledger.note !== RECEIPTS_NOTE || !Array.isArray(ledger.receipts)) return ['receipts ledger shape is not version 1 with its note'];
  const problems = [];
  const seen = new Set();
  ledger.receipts.forEach((r, i) => {
    const keys = Object.keys(r ?? {}).join(',');
    if (keys !== 'update_id,first_published_at,import_run') problems.push(`receipt ${i}: fields must be update_id, first_published_at, import_run (got ${keys})`);
    if (!UPDATE_ID.test(r?.update_id ?? '')) problems.push(`receipt ${i}: update_id is not a du_ id`);
    if (seen.has(r?.update_id)) problems.push(`receipt ${i}: ${r.update_id} listed twice`);
    seen.add(r?.update_id);
    if (!isIsoUtc(String(r?.first_published_at ?? '').replace(/\.\d+Z$/, 'Z'))) problems.push(`receipt ${i}: first_published_at is not an ISO UTC time`);
    if (!RUN_ID.test(r?.import_run ?? '')) problems.push(`receipt ${i}: import_run is not an import run id`);
  });
  return problems;
}
// Append-only: every earlier receipt is kept as it was, in place.
export function receiptsAppendOnlyProblems(previous, next) {
  const before = previous?.receipts ?? [];
  const after = next?.receipts ?? [];
  if (after.length < before.length) return ['receipts were removed from the ledger'];
  return before.some((r, i) => JSON.stringify(r) !== JSON.stringify(after[i])) ? ['an earlier receipt was changed or moved'] : [];
}

// The snapshot of reviewed rows: the public projection, in model order (cases by deployment_id, then source order).
// review: the latest public review state; its withheld milestones are left out and their cases listed as under review.
export function buildUpdatesSnapshot(rows, { exportedAt, receipts, review }) {
  const pubs = new Map((receipts?.receipts ?? []).map((r) => [r.update_id, r]));
  const withheld = new Set(review?.withheld_update_ids ?? []);
  const model = buildHistory({ updates: rows.filter((r) => !withheld.has(r.update_id)), publications: pubs, scope: 'public' });
  const updates = [];
  for (const dep of [...model.cases.keys()].sort()) {
    const c = model.cases.get(dep);
    for (const e of [...c.dated, ...c.undated]) updates.push(Object.fromEntries(DEPLOYMENT_UPDATES_PUBLIC.map((f) => [f, e[f] ?? null])));
  }
  return {
    title: 'Deployment case history', version: 1, note: NOTE, exported_at: exportedAt,
    counts: { updates: updates.length, cases: new Set(updates.map((u) => u.deployment_id)).size, product_updates: updates.filter((u) => u.origin === 'product_update').length, published: updates.filter((u) => u.first_published_at).length, withheld: withheld.size },
    review_state: { import_run: review?.import_run ?? null, at: review?.at ?? null, under_review_deployment_ids: [...(review?.under_review_deployment_ids ?? [])] },
    updates,
  };
}

const rowsOfTab = (values, tab) => {
  const t = values?.[tab];
  if (!Array.isArray(t) || !t.length) return null;
  return t.slice(1).filter((r) => Array.isArray(r) && r.some((v) => String(v ?? '').trim())).map((r) => Object.fromEntries(DEPLOYMENT_HEADERS.map((h, i) => [h, String(r[i] ?? '').trim() || null])));
};

// Validates the export (tab against its own Deployments tab, and every referenced record published in the public
// Deployments preview with the same case and date) and returns the snapshot, or throws with every problem.
export function updatesFromExport(values, { exportedAt, receipts = readReceipts(), reviewLedger = readReviewState(), published = publicDeployments() }) {
  const tab = readUpdatesTab(values);
  if (!tab.present) throw new Error('The workbook export has no "Deployment Updates" tab: nothing to publish (the site keeps showing no history block).');
  const deployments = rowsOfTab(values, 'Deployments');
  if (!deployments) throw new Error('The workbook export has no Deployments tab to validate the milestones against.');
  const header = (values.Deployments[0] ?? []).map((h) => String(h ?? '').trim());
  if (DEPLOYMENT_HEADERS.some((h, i) => header[i] !== h)) throw new Error('Deployments: header drift in the export.');
  const problems = [...tab.problems, ...(tab.rows ? updateProblems(tab.rows, { deployments }) : [])];
  const reviewed = (tab.rows ?? []).filter((r) => r.review_state === 'reviewed');
  // Fail closed: the static site follows the review state the database accepted, never the master alone.
  const review = latestReviewState(reviewLedger);
  problems.push(...reviewStateProblems(reviewLedger));
  if (!review) problems.push(`${REVIEW_STATE_FILE} has no review state yet: append the one printed by the last import (--add-receipts <import log>) before exporting`);
  else {
    const ids = new Set(reviewed.map((r) => r.update_id));
    for (const id of review.withheld_update_ids) if (!ids.has(id)) problems.push(`the database withholds ${id}, which is not a reviewed row of this export: export the workbook the database imported`);
    const cases = new Set(reviewed.filter((r) => review.withheld_update_ids.includes(r.update_id)).map((r) => r.deployment_id));
    if ([...cases].sort().join() !== [...review.under_review_deployment_ids].sort().join()) problems.push('the review state lists cases under review that do not match its withheld milestones in this export');
  }
  const snap = problems.length ? null : buildUpdatesSnapshot(reviewed, { exportedAt, receipts, review });
  if (snap) problems.push(...snapshotProblems(snap, { receipts, reviewLedger, published }));
  if (problems.length) throw new Error(`Deployment Updates is not valid:\n- ${problems.join('\n- ')}`);
  return snap;
}

// Re-validates a committed snapshot under the public rules: exact public fields, vocabularies, real dates, records that
// are published Deployments rows of the same case with exactly those publication dates, receipts from the ledger only,
// and exactly what its own rows produce.
export function snapshotProblems(snap, { receipts = readReceipts(), reviewLedger = readReviewState(), published = publicDeployments() } = {}) {
  if (!snap || snap.version !== 1 || !Array.isArray(snap.updates) || snap.note !== NOTE || !snap.review_state) return ['snapshot shape is not version 1 with its note and review state'];
  if (Number.isNaN(Date.parse(snap.exported_at))) return ['exported_at is not a date'];
  const problems = [];
  const records = new Map(published.map((r) => [r.record_id, r]));
  const ledger = new Map((receipts?.receipts ?? []).map((r) => [r.update_id, r.first_published_at]));
  const ids = new Set();
  snap.updates.forEach((u, i) => {
    const at = `update ${i} (${u?.update_id})`;
    if (Object.keys(u ?? {}).join(',') !== DEPLOYMENT_UPDATES_PUBLIC.join(',')) { problems.push(`${at}: fields must be exactly ${DEPLOYMENT_UPDATES_PUBLIC.join(', ')}`); return; }
    if (!UPDATE_ID.test(u.update_id) || ids.has(u.update_id)) problems.push(`${at}: update_id missing, malformed or repeated`);
    ids.add(u.update_id);
    if (!Array.isArray(u.change_types) || !u.change_types.length || u.change_types.some((t) => !CHANGE_TYPES.includes(t))) problems.push(`${at}: change_types outside the vocabulary`);
    if (!ORIGINS.includes(u.origin)) problems.push(`${at}: origin outside the vocabulary`);
    if (!Array.isArray(u.record_ids) || !u.record_ids.length) problems.push(`${at}: record_ids empty`);
    if (!Array.isArray(u.source_publication_dates) || u.source_publication_dates.some((d) => !isPartialDate(d))) problems.push(`${at}: source_publication_dates not real partial dates`);
    const recs = (u.record_ids ?? []).map((r) => records.get(r));
    if (recs.some((r) => !r)) problems.push(`${at}: a record is not a published Deployments row (publish the Deployments preview of the same export first)`);
    else {
      if (recs.some((r) => r.deployment_id !== u.deployment_id)) problems.push(`${at}: a record belongs to another case`);
      const dates = new Set(recs.map((r) => r.publication_date).filter(Boolean));
      const given = new Set(u.source_publication_dates ?? []);
      if (dates.size !== given.size || [...dates].some((d) => !given.has(d))) problems.push(`${at}: source_publication_dates differ from the published records`);
    }
    const expected = u.origin === 'product_update' ? (ledger.get(u.update_id) ?? null) : null;
    if (u.first_published_at !== expected) problems.push(`${at}: first_published_at must come from the receipts ledger (${expected ?? 'none'})${u.origin === 'historical_backfill' ? '; backfill never has one' : ''}`);
  });
  // The snapshot follows the latest review state: none of its withheld milestones, the same cases under review.
  const review = latestReviewState(reviewLedger);
  if (!review) problems.push(`${REVIEW_STATE_FILE} has no review state for this snapshot`);
  else {
    if (snap.review_state.import_run !== review.import_run) problems.push(`snapshot follows review state ${snap.review_state.import_run}, the latest is ${review.import_run}: export again`);
    for (const id of review.withheld_update_ids) if (ids.has(id)) problems.push(`${id} is withheld by the database and must not be published`);
  }
  if (problems.length) return problems;
  const again = buildUpdatesSnapshot(snap.updates, { exportedAt: snap.exported_at, receipts, review });
  if (json(again) !== json(snap)) problems.push('snapshot differs from the one its own rows produce (hand edits, order or counts)');
  return problems;
}

// Appends the receipts of a successful import log ({ ok: true, dry_run: false, run_id, publications: [...] }).
export function addReceipts(ledger, log) {
  if (!log || log.ok !== true || log.dry_run === true) throw new Error('Only the log of a successful, non-dry-run import can add receipts.');
  if (!RUN_ID.test(log.run_id ?? '')) throw new Error('The import log has no run_id.');
  const next = { ...ledger, receipts: [...ledger.receipts] };
  const have = new Map(next.receipts.map((r) => [r.update_id, r]));
  for (const p of log.publications ?? []) {
    if (p.import_run !== log.run_id) throw new Error(`${p.update_id}: import_run ${p.import_run} is not this run`);
    const r = { update_id: p.update_id, first_published_at: p.first_published_at, import_run: p.import_run };
    if (have.has(r.update_id)) {
      if (JSON.stringify(have.get(r.update_id)) !== JSON.stringify(r)) throw new Error(`${r.update_id} already has a receipt (${have.get(r.update_id).first_published_at}); a receipt is never moved`);
      continue;
    }
    next.receipts.push(r);
    have.set(r.update_id, r);
  }
  const problems = receiptsProblems(next);
  if (problems.length) throw new Error(problems.join('\n'));
  return next;
}

// Appends the review state of a successful import log (history.review_state with run_id).
export function addReviewState(ledger, log) {
  if (!log || log.ok !== true || log.dry_run === true) throw new Error('Only the log of a successful, non-dry-run import can add a review state.');
  const rs = log.history?.review_state;
  if (!rs) return ledger;
  if (!RUN_ID.test(log.run_id ?? '')) throw new Error('The import log has no run_id.');
  if (ledger.states.some((x) => x.import_run === log.run_id)) return ledger;
  const next = { ...ledger, states: [...ledger.states, { import_run: log.run_id, at: rs.at, withheld_update_ids: [...rs.withheld_update_ids], under_review_deployment_ids: [...rs.under_review_deployment_ids] }] };
  const problems = reviewStateProblems(next);
  if (problems.length) throw new Error(problems.join('\n'));
  return next;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const from = arg('--from');
  try {
    if (process.argv.includes('--check')) {
      const ledger = readReceipts();
      const problems = receiptsProblems(ledger).map((p) => `${RECEIPTS_FILE}: ${p}`);
      if (!existsSync(new URL(RECEIPTS_FILE, root))) problems.push(`${RECEIPTS_FILE} is missing`);
      const reviewLedger = readReviewState();
      if (!existsSync(new URL(REVIEW_STATE_FILE, root))) problems.push(`${REVIEW_STATE_FILE} is missing`);
      problems.push(...reviewStateProblems(reviewLedger).map((p) => `${REVIEW_STATE_FILE}: ${p}`));
      const snap = readUpdatesSnapshot();
      if (snap) problems.push(...snapshotProblems(snap, { receipts: ledger, reviewLedger }).map((p) => `${UPDATES_FILE}: ${p}`));
      if (problems.length) throw new Error(`Deployment history check FAILED:\n- ${problems.join('\n- ')}`);
      if (from) {
        if (!snap) throw new Error(`${UPDATES_FILE} is absent; run --from <export> --exported-at <ISO> to publish it.`);
        const fresh = updatesFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: snap.exported_at, receipts: ledger, reviewLedger });
        if (json(fresh) !== json(snap)) throw new Error(`The workbook's Deployment Updates differ from ${UPDATES_FILE}: run --from with this export.`);
      }
      console.log(snap ? `${UPDATES_FILE} is valid: ${snap.counts.updates} milestones in ${snap.counts.cases} cases, ${snap.counts.published} published product updates; ${ledger.receipts.length} receipts.` : `No ${UPDATES_FILE} yet (the site shows no history block); ${RECEIPTS_FILE} is valid with ${ledger.receipts.length} receipts and ${REVIEW_STATE_FILE} with ${reviewLedger.states.length} review states.`);
    } else if (arg('--add-receipts')) {
      const log = JSON.parse(readFileSync(arg('--add-receipts'), 'utf8'));
      const next = addReceipts(readReceipts(), log);
      const states = addReviewState(readReviewState(), log);
      mkdirSync(new URL('data/deployments/', root), { recursive: true });
      writeFileSync(new URL(RECEIPTS_FILE, root), json(next));
      writeFileSync(new URL(REVIEW_STATE_FILE, root), json(states));
      console.log(`${RECEIPTS_FILE}: ${next.receipts.length} receipts; ${REVIEW_STATE_FILE}: ${states.states.length} review states. Next: export again from the workbook the database imported (--from), then node tools/build-pages.mjs.`);
    } else if (from) {
      const exportedAt = arg('--exported-at');
      if (!exportedAt || Number.isNaN(Date.parse(exportedAt))) { console.error('--exported-at <ISO time of the workbook export> is required'); process.exit(2); }
      const snap = updatesFromExport(JSON.parse(readFileSync(from, 'utf8')), { exportedAt: new Date(exportedAt).toISOString() });
      mkdirSync(new URL('data/deployments/', root), { recursive: true });
      writeFileSync(new URL(UPDATES_FILE, root), json(snap));

      console.log(`Wrote ${UPDATES_FILE}: ${snap.counts.updates} milestones in ${snap.counts.cases} cases. Next: node tools/build-pages.mjs.`);
    } else {
      console.error('usage: node --no-warnings tools/export-deployment-updates.mjs --from <export.json> --exported-at <ISO> | --add-receipts <import-result.json> | --check [--from <export.json>]');
      process.exit(2);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
