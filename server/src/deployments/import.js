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
import { priorRevisionProblems, referencedRecords, updateProblems } from './updates.js';

// D1 binds at most 100 parameters per statement: 5 columns, 20 rows per insert.
const CHUNK = 20;
// Rows D1 writes per new row (the table and its primary key index), for the scoped write estimate.
export const HISTORY_WRITES = { revision: 2, publication: 2 };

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
