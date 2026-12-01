// Deployment history at import time (1 Dec 2026, ops/deployments/history-contract.md, sections 2, 3 and 7.3). Shared by
// the full import (server/src/import/run.js) and the scoped imports (server/src/import/scoped.js):
// - private record revisions: each new (record_id, sha256) of a Deployments import, with its canonical payload,
//   INSERT OR IGNORE into deployment_record_revisions (never served, never deleted);
// - publication receipts: the first successful import that contains a reviewed product_update row records its
//   completion time and run id in deployment_update_publications, INSERT OR IGNORE (a retry keeps the first value;
//   historical_backfill never gets one);
// - the validation of the Deployment Updates rows against the Deployments records and the revision store.
// Every statement returned here joins the import's single batch, after every validation, so a failed import writes
// nothing.

import { canonicalPayload, recordHash } from './records.js';
import { parseUpdate, priorRevisionProblems, referencedRecords, updateProblems } from './updates.js';

// D1 binds at most 100 parameters per statement: 5 columns, 20 rows per insert.
const CHUNK = 20;
// Rows D1 writes per new row (the table and its primary key index), for the scoped write estimate.
export const HISTORY_WRITES = { revision: 2, publication: 2, association: 2, stale: 2, unstale: 2 };

// rows: Deployments data objects. Returns [{ record_id, sha256, payload }] (rows without a record_id are skipped).
export async function revisionsOf(rows) {
  const out = [];
  for (const d of rows ?? []) {
    if (!d?.record_id) continue;
    out.push({ record_id: String(d.record_id), sha256: await recordHash(d), payload: canonicalPayload(d) });
  }
  return out;
}

export async function storedRevisionKeys(db) {
  const res = await db.prepare('SELECT record_id, sha256 FROM deployment_record_revisions').all();
  return new Set((res.results ?? []).map((r) => `${r.record_id}|${r.sha256}`));
}

// The new revisions (not yet stored) as chunked INSERT OR IGNORE statements.
export function revisionStatements(db, revisions, { stored, now, runId }) {
  const seen = new Set();
  const fresh = revisions.filter((r) => {
    const k = `${r.record_id}|${r.sha256}`;
    if (stored.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const at = new Date(now * 1000).toISOString();
  const statements = [];
  for (let i = 0; i < fresh.length; i += CHUNK) {
    const chunk = fresh.slice(i, i + CHUNK);
    statements.push(db.prepare(`INSERT OR IGNORE INTO deployment_record_revisions (record_id, sha256, payload_json, first_seen_at, import_run) VALUES ${chunk.map(() => '(?, ?, ?, ?, ?)').join(', ')}`)
      .bind(...chunk.flatMap((r) => [r.record_id, r.sha256, r.payload, at, runId])));
  }
  return { statements, inserted: fresh.length };
}

export async function storedPublications(db) {
  const res = await db.prepare('SELECT update_id, first_published_at, import_run FROM deployment_update_publications').all();
  return new Map((res.results ?? []).map((r) => [r.update_id, r]));
}

// updates: the customer (reviewed) Deployment Updates data objects of this import. A reviewed product_update without a
// receipt gets one; backfill never does; an existing receipt is kept as it is.
export function publicationStatements(db, updates, { published, now, runId }) {
  const at = new Date(now * 1000).toISOString();
  const added = [];
  let kept = 0;
  for (const u of updates ?? []) {
    if (u?.review_state !== 'reviewed' || u?.origin !== 'product_update') continue;
    if (published.has(u.update_id)) { kept += 1; continue; }
    added.push({ update_id: u.update_id, first_published_at: at, import_run: runId });
  }
  const statements = [];
  for (let i = 0; i < added.length; i += CHUNK) {
    const chunk = added.slice(i, i + CHUNK);
    statements.push(db.prepare(`INSERT OR IGNORE INTO deployment_update_publications (update_id, first_published_at, import_run) VALUES ${chunk.map(() => '(?, ?, ?)').join(', ')}`)
      .bind(...chunk.flatMap((p) => [p.update_id, p.first_published_at, p.import_run])));
  }
  return { statements, added, kept };
}

// Every check of an imported Updates tab: the rows (all review states, with sheet_row) against the Deployments records
// the import leaves in place, and the reviewed corrections against the revision store. currentRevisions: the revisions
// of those Deployments records.
export function updatesImportProblems(updateRows, { deployments, currentRevisions, stored }) {
  const current = new Map(currentRevisions.map((r) => [r.record_id, r.sha256]));
  return [...updateProblems(updateRows, { deployments }), ...priorRevisionProblems(updateRows, { stored, current })];
}

// The live-revision cross-check of the scoped import (section 7.3): every record a reviewed row references has the same
// revision in the workbook export as in the copy D1 serves now.
export function liveRevisionProblems(updateRows, { exportRevisions, servedRevisions }) {
  const exp = new Map(exportRevisions.map((r) => [r.record_id, r.sha256]));
  const live = new Map(servedRevisions.map((r) => [r.record_id, r.sha256]));
  const problems = [];
  for (const rid of [...referencedRecords(updateRows)].sort()) {
    if (!live.has(rid)) continue; // reported by the validator: not a record D1 serves
    if (!exp.has(rid)) problems.push(`record ${rid} is served by D1 but missing from the workbook's Deployments tab`);
    else if (exp.get(rid) !== live.get(rid)) problems.push(`record ${rid} differs between the workbook and the copy D1 serves; run the deployments scope (dry run first), then deployment-updates`);
  }
  return problems;
}

// ---- Review associations (Codex review, 1 Dec 2026): never attach an old interpretation to a new record payload.

export async function storedAssociations(db) {
  const res = await db.prepare('SELECT update_id, record_id, sha256 FROM deployment_update_record_revisions').all();
  const out = new Map();
  for (const r of res.results ?? []) {
    if (!out.has(r.update_id)) out.set(r.update_id, new Map());
    out.get(r.update_id).set(r.record_id, r.sha256);
  }
  return out;
}

const reviewedRows = (rows) => (rows ?? []).filter((r) => r?.review_state === 'reviewed');

// A reviewed milestone already accepted against a record revision that has since changed (or gone) fails the import
// of the Updates tab: it must be superseded by a re-reviewed row with its correction_reason.
export function driftProblems(updateRows, { currentRevisions, associations }) {
  const current = new Map(currentRevisions.map((r) => [r.record_id, r.sha256]));
  const problems = [];
  for (const row of reviewedRows(updateRows)) {
    const seen = associations.get(row.update_id);
    if (!seen) continue;
    for (const rid of parseUpdate(row).record_ids) {
      if (!seen.has(rid)) continue;
      if (!current.has(rid)) problems.push(`${row.update_id}: record ${rid} was reviewed with this milestone and is no longer served; supersede the milestone with a re-reviewed row`);
      else if (current.get(rid) !== seen.get(rid)) problems.push(`${row.update_id}: record ${rid} changed after this milestone was reviewed; supersede it with a re-reviewed row and its correction_reason`);
    }
  }
  return problems;
}

// A reviewed milestone is immutable (Codex review, 1 Dec 2026): every field except the editorial receipt time
// (recorded_at) and its review state keeps its accepted value, canonicalised (trimmed; lists whose order carries no
// meaning sorted). It stays in the tab, never deleted and never moved back to draft; it may only be withdrawn when a
// reviewed row of the same tab supersedes it with a correction_reason (the validator checks that row's case).
const SET_LISTS = ['change_types', 'record_ids', 'previous_record_ids', 'source_ids', 'source_publication_dates'];
const IMMUTABLE = ['deployment_id', ...SET_LISTS, 'event_date', 'event_date_basis', 'summary', 'limitations', 'origin', 'supersedes_update_id', 'correction_reason', 'prior_revisions'];
export function canonicalMilestone(row) {
  const u = parseUpdate(row);
  const out = {};
  for (const f of IMMUTABLE) {
    if (SET_LISTS.includes(f)) out[f] = [...u[f]].map(String).sort();
    else if (f === 'prior_revisions') out[f] = u[f].map((x) => JSON.stringify([x?.record_id ?? null, x?.sha256 ?? null])).sort();
    else out[f] = u[f] ?? null;
  }
  return out;
}
// incoming: every row of the imported tab; held: the reviewed rows D1 holds (accepted by an earlier import).
export function inPlaceProblems(incoming, held) {
  const rows = new Map((incoming ?? []).map((r) => [r.update_id, r]));
  const superseders = new Map();
  for (const r of incoming ?? []) if (r.review_state === 'reviewed' && r.supersedes_update_id) superseders.set(r.supersedes_update_id, r);
  const problems = [];
  for (const prev of reviewedRows(held)) {
    const id = prev.update_id;
    const now = rows.get(id);
    if (!now) { problems.push(`${id}: a reviewed milestone was removed from the tab; it stays, and is withdrawn only by a superseding row with correction_reason`); continue; }
    const a = canonicalMilestone(prev);
    const b = canonicalMilestone(now);
    const changed = IMMUTABLE.filter((f) => JSON.stringify(a[f]) !== JSON.stringify(b[f]));
    if (changed.length) problems.push(`${id}: a reviewed milestone changed in place (${changed.join(', ')}); withdraw it and add a superseding row with correction_reason`);
    if (now.review_state === 'draft') problems.push(`${id}: a reviewed milestone cannot move back to draft`);
    else if (now.review_state === 'withdrawn') {
      const by = superseders.get(id);
      if (!by) problems.push(`${id}: a reviewed milestone is withdrawn only when a reviewed row supersedes it (supersedes_update_id) with correction_reason`);
      else if (!String(by.correction_reason ?? '').trim()) problems.push(`${id}: the row superseding it (${by.update_id}) needs a correction_reason`);
      else if (by.deployment_id !== prev.deployment_id) problems.push(`${id}: the row superseding it (${by.update_id}) belongs to another case`);
    }
  }
  return problems;
}

// After an accepted Updates import: each reviewed milestone's record revisions (once per pair), and its stale mark
// cleared (it was just validated against the records D1 serves).
export function associationStatements(db, updateRows, { currentRevisions, associations, stale, now, runId }) {
  const current = new Map(currentRevisions.map((r) => [r.record_id, r.sha256]));
  const at = new Date(now * 1000).toISOString();
  const fresh = [];
  const unstale = [];
  for (const row of reviewedRows(updateRows)) {
    const seen = associations.get(row.update_id) ?? new Map();
    for (const rid of parseUpdate(row).record_ids) if (!seen.has(rid) && current.has(rid)) fresh.push([row.update_id, rid, current.get(rid), at, runId]);
    if (stale.has(row.update_id)) unstale.push(row.update_id);
  }
  const statements = [];
  for (let i = 0; i < fresh.length; i += CHUNK) {
    const chunk = fresh.slice(i, i + CHUNK);
    statements.push(db.prepare(`INSERT OR IGNORE INTO deployment_update_record_revisions (update_id, record_id, sha256, first_seen_at, import_run) VALUES ${chunk.map(() => '(?, ?, ?, ?, ?)').join(', ')}`).bind(...chunk.flat()));
  }
  for (const id of unstale) statements.push(db.prepare('DELETE FROM deployment_update_stale WHERE update_id = ?').bind(id));
  return { statements, inserted: fresh.length, cleared: unstale.length, clearedIds: unstale };
}

export async function storedStale(db) {
  const res = await db.prepare('SELECT update_id FROM deployment_update_stale').all();
  return new Set((res.results ?? []).map((r) => r.update_id));
}

// A Deployments import that does not import the Updates tab: every milestone accepted against a record revision that
// this import changes or removes is marked stale (left out of every reader until re-reviewed).
export function staleStatements(db, { currentRevisions, associations, stale, now, runId }) {
  const current = new Map(currentRevisions.map((r) => [r.record_id, r.sha256]));
  const at = new Date(now * 1000).toISOString();
  const marked = [];
  for (const [updateId, recs] of associations) {
    if (stale.has(updateId)) continue;
    const changed = [...recs].find(([rid, sha]) => current.get(rid) !== sha);
    if (changed) marked.push([updateId, changed[0], at, runId]);
  }
  const statements = marked.map((m) => db.prepare('INSERT OR IGNORE INTO deployment_update_stale (update_id, record_id, detected_at, import_run) VALUES (?, ?, ?, ?)').bind(...m));
  return { statements, marked: marked.map((m) => m[0]) };
}

// Everything the import needs from the private history tables and the held milestones, in one D1 call (an import keeps
// a fixed number of calls whatever the number of rows): revision keys, review associations, stale marks, receipts and
// the reviewed Deployment Updates rows D1 serves.
export async function loadHistoryState(db) {
  const res = await db.prepare(`
    SELECT 'rev' AS k, record_id AS a, sha256 AS b, NULL AS c FROM deployment_record_revisions
    UNION ALL SELECT 'assoc', update_id, record_id, sha256 FROM deployment_update_record_revisions
    UNION ALL SELECT 'stale', update_id, NULL, NULL FROM deployment_update_stale
    UNION ALL SELECT 'pub', update_id, first_published_at, import_run FROM deployment_update_publications
    UNION ALL SELECT 'held', row_id, data, NULL FROM premium_rows WHERE dataset = 'deployment-updates' AND visibility = 'customer'`).all();
  const state = { stored: new Set(), associations: new Map(), stale: new Set(), published: new Map(), held: [] };
  for (const r of res.results ?? []) {
    if (r.k === 'rev') state.stored.add(`${r.a}|${r.b}`);
    else if (r.k === 'assoc') { if (!state.associations.has(r.a)) state.associations.set(r.a, new Map()); state.associations.get(r.a).set(r.b, r.c); }
    else if (r.k === 'stale') state.stale.add(r.a);
    else if (r.k === 'pub') state.published.set(r.a, { update_id: r.a, first_published_at: r.b, import_run: r.c });
    else if (r.k === 'held') state.held.push(JSON.parse(r.b));
  }
  return state;
}

// The public review state after an import (Codex review, 1 Dec 2026): which reviewed milestones are withheld and which
// cases are under review. Ids only, never hashes or payloads. Printed in the import log and appended by the release PR
// to data/deployments/update-review-state.json, so the static site withholds exactly what the API and MCP withhold.
export function reviewState({ reviewed, staleBefore, clearedIds = [], marked = [], now }) {
  const stale = new Set([...staleBefore].filter((id) => !clearedIds.includes(id)));
  for (const id of marked) stale.add(id);
  const rows = reviewedRows(reviewed);
  const withheld = rows.filter((r) => stale.has(r.update_id));
  return {
    at: new Date(now * 1000).toISOString(),
    withheld_update_ids: withheld.map((r) => r.update_id).sort(),
    under_review_deployment_ids: [...new Set(withheld.map((r) => r.deployment_id))].sort(),
  };
}
