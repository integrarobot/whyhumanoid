// Deployment Updates (1 Dec 2026, ops/deployments/history-contract.md, sections 1 and 7): reader and validator of the
// optional master tab "Deployment Updates". One row is a milestone: it groups existing Deployments records about one
// event of one case, with its change types, the sources and source publication dates of those records, an optional
// event date stated by a source, a subscriber summary and limitations, its origin (historical backfill or product
// update), its review state and the editorial receipt time. Shared by the Worker import (full and scoped), the static
// exporter (tools/export-deployment-updates.mjs) and the tests.
//
// Rules (every failure is a located problem; nothing here throws on a malformed cell):
// - exact headers (17, snake_case, in contract order); update_id `du_` + 12 lowercase hex, unique;
// - strict JSON list cells (change_types, record_ids, previous_record_ids, source_ids, source_publication_dates, and
//   prior_revisions, which may be left empty when not required); closed vocabularies; real partial dates;
// - no markup in any cell;
// - reviewed rows only (the only ones any reader sees) are checked against the Deployments records: the case exists,
//   record_ids are records of that case, source_ids and source_publication_dates equal the sets of those records'
//   source_id and publication_date values (same precision), previous_record_ids are other records of the same case,
//   never the row's own records, and the follow graph has no cycle; within a case that has a reviewed milestone, every
//   record belongs to exactly one reviewed milestone (a superseded row is withdrawn, so it never counts);
// - draft and withdrawn rows are checked for shape only: they reach no reader and may cite records that changed since;
// - supersedes_update_id names an existing withdrawn row of the same case, superseded once; correction_reason is
//   required with it and with catalogue_correction; prior_revisions [{record_id, sha256}] are required with
//   catalogue_correction, name records of the row and well-formed hashes. Whether those revisions exist in D1 and differ
//   from the current record is checked by priorRevisionProblems (it needs the private revision store).

import { sourcePeriod } from '../public/status.js';
import { SHA256 } from './records.js';

export const UPDATES_TAB = 'Deployment Updates';
export const UPDATE_HEADERS = Object.freeze([
  'update_id', 'deployment_id', 'change_types', 'record_ids', 'previous_record_ids', 'source_ids',
  'source_publication_dates', 'event_date', 'event_date_basis', 'summary', 'limitations', 'origin', 'review_state',
  'recorded_at', 'supersedes_update_id', 'correction_reason', 'prior_revisions',
]);
export const CHANGE_TYPES = Object.freeze([
  'additional_evidence', 'documented_stage_change', 'new_task_or_expansion', 'additional_corroboration',
  'reported_results', 'catalogue_correction', 'reported_pause_or_closure',
]);
export const ORIGINS = Object.freeze(['historical_backfill', 'product_update']);
export const REVIEW_STATES = Object.freeze(['reviewed', 'draft', 'withdrawn']);
export const EVENT_DATE_BASES = Object.freeze(['stated_in_source', 'not_established_for_this_group']);
// JSON list columns. prior_revisions is the only one that may be an empty cell (when no correction needs it).
export const LIST_FIELDS = Object.freeze(['change_types', 'record_ids', 'previous_record_ids', 'source_ids', 'source_publication_dates', 'prior_revisions']);

export const UPDATE_ID = /^du_[0-9a-f]{12}$/;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
// Markup: an HTML tag, a Markdown link or image, a script URL. Cells are plain text.
const MARKUP = /<\/?[a-z!][^>]*>|!?\[[^\]]*\]\([^)]*\)|javascript:/i;

const has = (v) => v !== undefined && v !== null && String(v).trim() !== '';
const str = (v) => (has(v) ? String(v).trim() : '');
export const isPartialDate = (v) => Boolean(sourcePeriod(v)) && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(String(v).trim());
export const isIsoUtc = (v) => {
  const s = str(v);
  if (!ISO_UTC.test(s)) return false;
  const d = new Date(s);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 19) === s.slice(0, 19);
};

// Strict JSON list: { value: array } or { problem }. Element shape is checked by the caller.
export function parseList(cell, { allowEmptyCell = false } = {}) {
  if (!has(cell)) return allowEmptyCell ? { value: [] } : { problem: 'is empty; write a JSON list such as []' };
  let value;
  try { value = JSON.parse(String(cell).trim()); } catch { return { problem: 'is not valid JSON' }; }
  if (!Array.isArray(value)) return { problem: 'is not a JSON list' };
  return { value };
}

// A row of the tab as parsed lists (invalid lists become []), for readers once the tab has been validated.
export function parseUpdate(row) {
  const out = {};
  for (const h of UPDATE_HEADERS) {
    if (LIST_FIELDS.includes(h)) {
      const p = parseList(row?.[h], { allowEmptyCell: true });
      out[h] = Array.isArray(p.value) ? p.value : [];
    } else out[h] = has(row?.[h]) ? String(row[h]).trim() : null;
  }
  return out;
}

// Reads the tab from a workbook export ({ [tab]: rows, header first }). Absent tab: { present: false, rows: null }.
export function readUpdatesTab(values) {
  const table = values?.[UPDATES_TAB];
  if (!table) return { present: false, rows: null, problems: [] };
  if (!Array.isArray(table) || !table.length) return { present: true, rows: null, problems: [`${UPDATES_TAB}: the tab is empty; it needs its header row`] };
  const header = (table[0] ?? []).map((h) => String(h ?? '').trim());
  while (header.length && header.at(-1) === '') header.pop();
  if (header.length !== UPDATE_HEADERS.length || header.some((h, i) => h !== UPDATE_HEADERS[i])) {
    return { present: true, rows: null, problems: [`${UPDATES_TAB}: header drift. Expected ${JSON.stringify(UPDATE_HEADERS)}, got ${JSON.stringify(header)}`] };
  }
  const rows = [];
  table.slice(1).forEach((r, i) => {
    if (!Array.isArray(r) || !r.some((v) => has(v))) return;
    rows.push({ sheet_row: i + 2, ...Object.fromEntries(UPDATE_HEADERS.map((h, c) => [h, has(r[c]) ? String(r[c]).trim() : ''])) });
  });
  return { present: true, rows, problems: [] };
}

const where = (row) => `${UPDATES_TAB}, sheet row ${row.sheet_row ?? '?'}${UPDATE_ID.test(str(row.update_id)) ? ` (${str(row.update_id)})` : ''}`;
const setEq = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
const listText = (xs) => [...xs].sort().join(', ') || 'none';

// rows: objects keyed by UPDATE_HEADERS (+ sheet_row). deployments: the Deployments records the rows must resolve to
// (full rows: record_id, deployment_id, source_id, publication_date), or null to skip the reference checks (shape only).
export function updateProblems(rows, { deployments = null } = {}) {
  const problems = [];
  const add = (row, msg) => problems.push(`${where(row)}: ${msg}`);
  if (!Array.isArray(rows)) return [`${UPDATES_TAB}: no rows`];
  const parsed = [];
  const ids = new Map();

  // 1. Shape of every row, whatever its review state.
  for (const row of rows) {
    if (!row || typeof row !== 'object') { problems.push(`${UPDATES_TAB}: a row is not an object`); continue; }
    const p = { row, lists: {} };
    const id = str(row.update_id);
    if (!UPDATE_ID.test(id)) add(row, `update_id "${id}" is not du_ followed by 12 lowercase hex characters`);
    else if (ids.has(id)) add(row, `update_id ${id} is used twice (also sheet row ${ids.get(id).sheet_row ?? '?'})`);
    else ids.set(id, row);
    for (const h of UPDATE_HEADERS) {
      if (has(row[h]) && MARKUP.test(String(row[h]))) add(row, `${h} contains markup; cells are plain text`);
    }
    if (!has(row.deployment_id)) add(row, 'deployment_id is empty');
    for (const h of LIST_FIELDS) {
      const r = parseList(row[h], { allowEmptyCell: h === 'prior_revisions' });
      if (r.problem) { add(row, `${h} ${r.problem}`); p.lists[h] = null; continue; }
      p.lists[h] = r.value;
      if (h === 'prior_revisions') {
        r.value.forEach((x, i) => {
          if (!x || typeof x !== 'object' || Array.isArray(x)) { add(row, `prior_revisions[${i}] is not an object {"record_id","sha256"}`); return; }
          const keys = Object.keys(x).sort().join(',');
          if (keys !== 'record_id,sha256') add(row, `prior_revisions[${i}] must have exactly record_id and sha256, got ${keys || 'no keys'}`);
          if (typeof x.record_id !== 'string' || !x.record_id.trim()) add(row, `prior_revisions[${i}].record_id is empty`);
          if (typeof x.sha256 !== 'string' || !SHA256.test(x.sha256)) add(row, `prior_revisions[${i}].sha256 is not 64 lowercase hex characters`);
        });
        continue;
      }
      if (r.value.some((x) => typeof x !== 'string' || !x.trim() || x !== x.trim())) { add(row, `${h} must list non-empty trimmed strings`); p.lists[h] = null; continue; }
      if (new Set(r.value).size !== r.value.length) add(row, `${h} lists a value twice`);
    }
    const L = p.lists;
    if (L.change_types) {
      if (!L.change_types.length) add(row, 'change_types is empty; give at least one change type');
      for (const t of L.change_types) if (!CHANGE_TYPES.includes(t)) add(row, `change_types: "${t}" is not in the vocabulary (${CHANGE_TYPES.join(', ')}); a new value needs review first`);
    }
    if (L.record_ids && !L.record_ids.length) add(row, 'record_ids is empty; a milestone groups at least one record');
    if (L.source_publication_dates) for (const d of L.source_publication_dates) if (!isPartialDate(d)) add(row, `source_publication_dates: "${d}" is not a real YYYY, YYYY-MM or YYYY-MM-DD date`);
    if (L.record_ids && L.previous_record_ids) {
      for (const r of L.previous_record_ids) if (L.record_ids.includes(r)) add(row, `previous_record_ids lists ${r}, one of its own record_ids: a milestone never follows itself (a correction of the same record uses prior_revisions)`);
    }
    if (has(row.event_date) && !isPartialDate(row.event_date)) add(row, `event_date "${str(row.event_date)}" is not a real YYYY, YYYY-MM or YYYY-MM-DD date`);
    const basis = str(row.event_date_basis);
    if (!EVENT_DATE_BASES.includes(basis)) add(row, `event_date_basis "${basis}" is not one of ${EVENT_DATE_BASES.join(', ')}`);
    else if (basis === 'stated_in_source' && !has(row.event_date)) add(row, 'event_date_basis stated_in_source needs an event_date');
    else if (basis === 'not_established_for_this_group' && has(row.event_date)) add(row, 'event_date must be empty when event_date_basis is not_established_for_this_group');
    if (!has(row.summary)) add(row, 'summary is required');
    if (!has(row.limitations)) add(row, 'limitations is required');
    if (!ORIGINS.includes(str(row.origin))) add(row, `origin "${str(row.origin)}" is not one of ${ORIGINS.join(', ')}`);
    if (!REVIEW_STATES.includes(str(row.review_state))) add(row, `review_state "${str(row.review_state)}" is not one of ${REVIEW_STATES.join(', ')}`);
    if (!isIsoUtc(row.recorded_at)) add(row, `recorded_at "${str(row.recorded_at)}" is not an ISO 8601 UTC time (YYYY-MM-DDTHH:MM:SSZ)`);
    const sup = str(row.supersedes_update_id);
    if (sup && !UPDATE_ID.test(sup)) add(row, `supersedes_update_id "${sup}" is not a du_ id`);
    if (sup && sup === id) add(row, 'supersedes_update_id names the row itself');
    const correction = (L.change_types ?? []).includes('catalogue_correction');
    if ((sup || correction) && !has(row.correction_reason)) add(row, `correction_reason is required with ${sup ? 'supersedes_update_id' : 'change type catalogue_correction'}`);
    if (L.prior_revisions) {
      if (correction && !L.prior_revisions.length) add(row, 'prior_revisions is required with catalogue_correction: [{"record_id","sha256"}] of the revisions the correction relies on');
      for (const x of L.prior_revisions) if (x && typeof x.record_id === 'string' && L.record_ids && !L.record_ids.includes(x.record_id)) add(row, `prior_revisions names ${x.record_id}, which is not in record_ids`);
    }
    parsed.push(p);
  }

  // 2. Supersession: an existing withdrawn row of the same case, superseded once.
  const supersededBy = new Map();
  for (const { row } of parsed) {
    const sup = str(row.supersedes_update_id);
    if (!sup || !UPDATE_ID.test(sup) || sup === str(row.update_id)) continue;
    const target = ids.get(sup);
    if (!target) { add(row, `supersedes_update_id ${sup} is not a row of the tab`); continue; }
    if (str(target.review_state) !== 'withdrawn') add(row, `supersedes_update_id ${sup} must be withdrawn (it is ${str(target.review_state) || 'empty'})`);
    if (str(target.deployment_id) !== str(row.deployment_id)) add(row, `supersedes_update_id ${sup} belongs to another case (${str(target.deployment_id)})`);
    if (supersededBy.has(sup)) add(row, `supersedes_update_id ${sup} is already superseded by ${supersededBy.get(sup)}`);
    else supersededBy.set(sup, str(row.update_id));
  }

  if (!deployments) return problems;

  // 3. References of reviewed rows against the Deployments records.
  const records = new Map();
  const byCase = new Map();
  for (const d of deployments) {
    const rid = str(d?.record_id);
    if (!rid) continue;
    records.set(rid, d);
    const dep = str(d.deployment_id);
    if (dep) { if (!byCase.has(dep)) byCase.set(dep, []); byCase.get(dep).push(rid); }
  }
  const reviewed = parsed.filter(({ row }) => str(row.review_state) === 'reviewed');
  for (const { row, lists: L } of reviewed) {
    const dep = str(row.deployment_id);
    if (!byCase.has(dep)) { add(row, `deployment_id ${dep} is not a deployment_id of the Deployments tab`); continue; }
    const own = (L.record_ids ?? []).filter((r) => {
      const rec = records.get(r);
      if (!rec) { add(row, `record_ids: ${r} is not a record of the Deployments tab`); return false; }
      if (str(rec.deployment_id) !== dep) { add(row, `record_ids: ${r} belongs to ${str(rec.deployment_id) || 'no case'}, not ${dep}`); return false; }
      return true;
    });
    for (const r of L.previous_record_ids ?? []) {
      const rec = records.get(r);
      if (!rec) add(row, `previous_record_ids: ${r} is not a record of the Deployments tab`);
      else if (str(rec.deployment_id) !== dep) add(row, `previous_record_ids: ${r} belongs to ${str(rec.deployment_id) || 'no case'}, not ${dep}; a milestone follows records of its own case only`);
    }
    if (L.record_ids && own.length === L.record_ids.length) {
      const sources = new Set(own.map((r) => str(records.get(r).source_id)).filter(Boolean));
      const dates = new Set(own.map((r) => str(records.get(r).publication_date)).filter(Boolean));
      if (L.source_ids && !setEq(new Set(L.source_ids), sources)) add(row, `source_ids [${listText(new Set(L.source_ids))}] differ from the source_id values of its records [${listText(sources)}]`);
      if (L.source_publication_dates && !setEq(new Set(L.source_publication_dates), dates)) add(row, `source_publication_dates [${listText(new Set(L.source_publication_dates))}] differ from the publication_date values of its records [${listText(dates)}] (same precision required)`);
    }
  }

  // 4. Coverage: in a case with a reviewed milestone, each record is in exactly one reviewed milestone.
  const memberOf = new Map();
  for (const { row, lists: L } of reviewed) for (const r of L.record_ids ?? []) {
    if (!memberOf.has(r)) memberOf.set(r, []);
    memberOf.get(r).push(str(row.update_id));
  }
  const reviewedCases = new Set(reviewed.map(({ row }) => str(row.deployment_id)).filter((d) => byCase.has(d)));
  for (const dep of [...reviewedCases].sort()) {
    for (const r of byCase.get(dep)) {
      const m = memberOf.get(r) ?? [];
      if (!m.length) problems.push(`${UPDATES_TAB}: record ${r} of reviewed case ${dep} is in no reviewed milestone; every record of a reviewed case belongs to exactly one`);
      else if (m.length > 1) problems.push(`${UPDATES_TAB}: record ${r} of case ${dep} is in ${m.length} reviewed milestones (${m.join(', ')}); it belongs to exactly one`);
    }
  }

  // 5. The follow graph (previous record -> record) of reviewed milestones has no cycle.
  const edges = new Map();
  for (const { lists: L } of reviewed) for (const p of L.previous_record_ids ?? []) for (const r of L.record_ids ?? []) {
    if (p === r) continue; // reported above as a self-reference
    if (!edges.has(p)) edges.set(p, new Set());
    edges.get(p).add(r);
  }
  const state = new Map();
  const cycle = [];
  const visit = (n, path) => {
    state.set(n, 1);
    for (const m of edges.get(n) ?? []) {
      if (state.get(m) === 1) { if (!cycle.length) cycle.push(...path.slice(path.indexOf(m)), n, m); continue; }
      if (!state.get(m)) visit(m, [...path, n]);
    }
    state.set(n, 2);
  };
  for (const n of [...edges.keys()].sort()) if (!state.get(n)) visit(n, []);
  if (cycle.length) problems.push(`${UPDATES_TAB}: previous_record_ids form a cycle (${[...new Set(cycle)].join(' -> ')} -> ...); milestones follow earlier records only`);

  return problems;
}

// The private revision checks of reviewed corrections (section 7.2): each prior revision exists in the store, and the
// record's current revision differs from it. stored: Set of `${record_id}|${sha256}`; current: Map record_id -> sha256.
export function priorRevisionProblems(rows, { stored, current }) {
  const problems = [];
  for (const row of rows ?? []) {
    if (str(row.review_state) !== 'reviewed') continue;
    const p = parseList(row.prior_revisions, { allowEmptyCell: true });
    for (const x of Array.isArray(p.value) ? p.value : []) {
      if (!x || typeof x.record_id !== 'string' || typeof x.sha256 !== 'string') continue;
      if (!stored.has(`${x.record_id}|${x.sha256}`)) problems.push(`${where(row)}: prior_revisions ${x.record_id} ${x.sha256.slice(0, 12)}… is not a stored revision of that record`);
      else if (current.get(x.record_id) === x.sha256) problems.push(`${where(row)}: prior_revisions ${x.record_id} ${x.sha256.slice(0, 12)}… is the record's current revision; a correction cites the revision before it`);
    }
  }
  return problems;
}

// Every record a reviewed row references (record_ids and previous_record_ids), for the live-revision cross-check.
export function referencedRecords(rows) {
  const out = new Set();
  for (const row of rows ?? []) {
    if (str(row.review_state) !== 'reviewed') continue;
    const u = parseUpdate(row);
    for (const r of [...u.record_ids, ...u.previous_record_ids]) if (typeof r === 'string') out.add(r);
  }
  return out;
}
