// Deployment case history (1 Dec 2026, ops/deployments/history-contract.md, sections 4 and 7): the one model that
// groups, orders and filters the reviewed milestones of the "Deployment Updates" tab. Used by the Worker (HTTP rows,
// MCP get_rows, the subscriber case history) and by tools/ (the static export and the /deployments/ pages), so every
// surface answers the same question the same way.
//
// - Three separate times: the event date (only when a source states it; subscribers), the source publication dates
//   (with their own precision) and the product publication time (first_published_at, only from an import receipt).
// - Order: by source publication interval (a month covers its days, a year its months), then update_id. Overlapping
//   intervals are flagged "order not established", never forced into a sequence. Undated milestones form their own group.
// - Backfill is not news: a historical_backfill row has no product publication time and never matches basis=product.
// - Scope: 'public' keeps only DEPLOYMENT_UPDATES_PUBLIC (server/src/access/fields.js) and joins only public
//   Deployments fields; 'full' keeps every field. The model of a scope never holds a value the scope may not read, so
//   q and the other filters can never match a hidden value.

import { DEPLOYMENT_UPDATES_PUBLIC, DEPLOYMENTS_PUBLIC } from '../access/fields.js';
import { deploymentCountries, sourcePeriod } from '../public/status.js';
import { CHANGE_TYPES, LIST_FIELDS, UPDATE_HEADERS, isPartialDate, parseUpdate } from './updates.js';

export const CHANGE_TYPE_LABELS = Object.freeze({
  additional_evidence: 'Additional evidence',
  documented_stage_change: 'Documented stage change',
  new_task_or_expansion: 'New task or expansion',
  additional_corroboration: 'Additional corroboration',
  reported_results: 'Reported results',
  catalogue_correction: 'Catalogue correction',
  reported_pause_or_closure: 'Reported pause or closure',
});
export const ORIGIN_LABELS = Object.freeze({ historical_backfill: 'Historical backfill', product_update: 'Product update' });
export const BASIS_LABELS = Object.freeze({ stated_in_source: 'Event date stated in a source', not_established_for_this_group: 'Event date not established for this group' });
export const FILTER_KEYS = Object.freeze(['deployment_id', 'change_type', 'basis', 'from', 'to', 'include_uncertain', 'company', 'robot', 'sector', 'country', 'q', 'limit', 'offset']);
export const LIMITS = Object.freeze({ limit: { min: 1, max: 100, fallback: 25 }, offset: { min: 0, max: 100000, fallback: 0 } });

const str = (v) => (v === undefined || v === null ? '' : String(v).trim());
const lower = (v) => str(v).toLowerCase();
const human = (v) => lower(v).replace(/_/g, ' ');

// The periods of a list of source publication dates (a day, a month or a year each); invalid dates are left out.
export const sourcePeriods = (dates) => (dates ?? []).map((d) => sourcePeriod(d)).filter(Boolean).map(({ start, end }) => ({ start, end }));
// The envelope of those periods (earliest start to latest end), used only to order and display; null when none is real.
// Date filters match the periods themselves, never the envelope (a 2020 source and a 2026 source say nothing of 2023).
export function sourceInterval(dates) {
  const periods = sourcePeriods(dates);
  if (!periods.length) return null;
  return { start: periods.map((p) => p.start).sort()[0], end: periods.map((p) => p.end).sort().at(-1) };
}
const overlaps = (a, b) => a && b && a.start <= b.end && b.start <= a.end;

// Fields a public entry keeps: the public projection and the derived ordering aids, nothing else. A public model never
// holds a paid value, so no accessor (entries, cases, latestOf, filterUpdates, caseSummary) can return one.
const PUBLIC_ENTRY = new Set([...DEPLOYMENT_UPDATES_PUBLIC, 'source_periods', 'source_interval', 'order']);

// One reviewed row as an entry of the model, already reduced to the scope. Lists may arrive as JSON text (D1, the
// workbook) or arrays (a snapshot).
function entryOf(row, publication, scope) {
  const raw = {};
  for (const h of UPDATE_HEADERS) raw[h] = LIST_FIELDS.includes(h) && Array.isArray(row?.[h]) ? JSON.stringify(row[h]) : row?.[h];
  const u = parseUpdate(raw);
  // A product update gets its publication time only from an import receipt; backfill never has one.
  const first = u.origin === 'product_update' ? (publication?.first_published_at ?? row?.first_published_at ?? null) : null;
  const e = { ...u, first_published_at: first || null, source_periods: sourcePeriods(u.source_publication_dates), source_interval: sourceInterval(u.source_publication_dates) };
  return scope === 'full' ? e : Object.fromEntries(Object.entries(e).filter(([k]) => PUBLIC_ENTRY.has(k)));
}

const project = (entry, scope) => {
  if (scope === 'full') {
    const { source_interval, source_periods, ...rest } = entry;
    return rest;
  }
  return Object.fromEntries(DEPLOYMENT_UPDATES_PUBLIC.map((f) => [f, entry[f] ?? null]));
};

// updates: reviewed rows (any row whose review_state is present and not 'reviewed' is left out). deployments: the
// Deployments rows the scope may read (public rows for 'public'). publications: Map or array of
// { update_id, first_published_at }. withheld: update_ids not served as current interpretation (their records changed
// since review, server/src/deployments/import.js); they are left out and counted per case.
// underReview: deployment ids whose withheld milestones are not in the input (the public static snapshot omits them).
export function buildHistory({ updates = [], deployments = [], publications = [], scope = 'public', withheld = [], underReview = [] } = {}) {
  if (!['public', 'full'].includes(scope)) throw new Error(`unknown scope ${scope}`);
  const pubs = publications instanceof Map ? publications : new Map((publications ?? []).map((p) => [p.update_id, p]));
  const hold = new Set(withheld ?? []);
  const fields = scope === 'full' ? null : DEPLOYMENTS_PUBLIC;
  const records = new Map();
  const caseRecords = new Map();
  for (const d of deployments ?? []) {
    const rid = str(d?.record_id);
    if (!rid) continue;
    const rec = fields ? Object.fromEntries(fields.filter((f) => f in d).map((f) => [f, d[f]])) : { ...d };
    records.set(rid, rec);
    const dep = str(d.deployment_id) || `record:${rid}`;
    if (!caseRecords.has(dep)) caseRecords.set(dep, []);
    caseRecords.get(dep).push(rid);
  }
  const reviewed = (updates ?? []).filter((r) => r && (r.review_state === undefined || r.review_state === null || str(r.review_state) === 'reviewed'));
  const heldByCase = new Map();
  for (const r of reviewed) if (hold.has(str(r.update_id))) heldByCase.set(str(r.deployment_id), (heldByCase.get(str(r.deployment_id)) ?? 0) + 1);
  for (const dep of underReview ?? []) heldByCase.set(str(dep), Math.max(1, heldByCase.get(str(dep)) ?? 0));
  const entries = reviewed.filter((r) => !hold.has(str(r.update_id))).map((r) => entryOf(r, pubs.get(str(r.update_id)), scope));
  // Per case: dated milestones by envelope then update_id, overlaps flagged; undated apart.
  const cases = new Map();
  for (const e of entries) {
    if (!cases.has(e.deployment_id)) cases.set(e.deployment_id, []);
    cases.get(e.deployment_id).push(e);
  }
  for (const [dep, list] of cases) {
    const dated = list.filter((e) => e.source_interval).sort((a, b) => a.source_interval.start.localeCompare(b.source_interval.start) || a.source_interval.end.localeCompare(b.source_interval.end) || a.update_id.localeCompare(b.update_id));
    const undated = list.filter((e) => !e.source_interval).sort((a, b) => a.update_id.localeCompare(b.update_id));
    for (const e of dated) e.order = dated.some((o) => o !== e && overlaps(o.source_interval, e.source_interval)) ? 'not_established' : 'clear';
    for (const e of undated) e.order = 'undated';
    cases.set(dep, { dated, undated });
  }
  const views = new Map(entries.map((e) => [e.update_id, { entry: e, row: project(e, scope), records: e.record_ids.map((r) => records.get(r)).filter(Boolean) }]));
  return { scope, entries, views, cases, records, caseRecords, heldByCase };
}

// History coverage of one case, from its number of records and of served milestones. A case with a milestone withheld
// for re-review says so instead of claiming a reviewed history.
export function coverage(model, deploymentId) {
  const c = model.cases.get(deploymentId);
  const n = c ? c.dated.length + c.undated.length : 0;
  const records = (model.caseRecords.get(deploymentId) ?? []).length;
  if (model.heldByCase?.get(deploymentId)) return { key: 'under_review', milestones: n, label: 'History under review after a source change' };
  if (n) return { key: 'reviewed', milestones: n, label: `History reviewed (${n} milestone${n === 1 ? '' : 's'})` };
  if (records === 1) return { key: 'single_record', milestones: 0, label: 'Single evidence record' };
  return { key: 'not_reviewed', milestones: 0, label: 'History not yet reviewed' };
}

// The latest milestone of a case by source publication, never forced: the candidates are every dated milestone that could
// be the most recent (its envelope ends on or after the latest start among them). established is true only when exactly
// one candidate remains. With no dated milestone the undated ones are the candidates, and nothing is established.
// Returns { established, candidates: [entries] } (entries of the model's own scope), or null for a case without one.
export function latestOf(model, deploymentId) {
  const c = model.cases.get(deploymentId);
  if (!c || !(c.dated.length + c.undated.length)) return null;
  if (!c.dated.length) return { established: false, candidates: [...c.undated] };
  const maxStart = c.dated.map((e) => e.source_interval.start).sort().at(-1);
  const candidates = c.dated.filter((e) => e.source_interval.end >= maxStart);
  return { established: candidates.length === 1, candidates };
}

// What any reader may know of one case: its coverage and its latest milestone (ids, change types and source dates of the
// candidates, public fields only). The same for the web, the API and MCP.
export function caseSummary(model, deploymentId) {
  const latest = latestOf(model, deploymentId);
  return {
    deployment_id: deploymentId,
    coverage: coverage(model, deploymentId),
    latest: latest ? { established: latest.established, candidates: latest.candidates.map((e) => project(e, 'public')) } : null,
  };
}

// The subscriber case history: every milestone in model order, with the order flag and the records it groups. Only
// for a 'full' model; a public model has no history to give.
export function caseHistory(model, deploymentId) {
  if (model.scope !== 'full') return null;
  const c = model.cases.get(deploymentId) ?? { dated: [], undated: [] };
  const item = (e) => ({ ...project(e, 'full'), order: e.order, source_interval: e.source_interval });
  const latest = latestOf(model, deploymentId);
  return {
    deployment_id: deploymentId,
    coverage: coverage(model, deploymentId),
    latest: latest ? { established: latest.established, update_ids: latest.candidates.map((e) => e.update_id) } : null,
    milestones: c.dated.map(item),
    undated: c.undated.map(item),
    order: 'By source publication interval, then update_id. A partial date is an interval; overlapping intervals are marked order not_established, never sequenced. Undated milestones are listed apart.',
  };
}

// Query parameters (URLSearchParams) as filter params: change_type repeatable, the others single.
export function paramsFromSearch(search) {
  const out = {};
  for (const k of FILTER_KEYS) {
    if (k === 'change_type') { const all = search.getAll(k); if (all.length) out[k] = all; continue; }
    if (search.has(k)) out[k] = search.get(k);
  }
  return out;
}
// True when any history filter is present (a call without them behaves as the plain rows call).
export const hasHistoryFilters = (params) => FILTER_KEYS.some((k) => params?.[k] !== undefined && params?.[k] !== null);

const bad = (detail) => ({ ok: false, error: 'invalid_filter', detail });
const textParam = (v, max) => (v === undefined || v === null ? '' : typeof v === 'string' && v.length <= max ? v.trim() : null);
const intParam = (v, { min, max, fallback }) => {
  if (v === undefined || v === null || v === '') return fallback;
  const n = typeof v === 'number' ? v : /^\d+$/.test(String(v)) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

// Validates the params and returns { ok, total, rows, limit, offset, filters } or { ok: false, error: 'invalid_filter' }.
export function filterUpdates(model, params = {}) {
  const p = params ?? {};
  const deploymentId = textParam(p.deployment_id, 200);
  if (deploymentId === null) return bad('deployment_id must be text of up to 200 characters');
  const types = p.change_type === undefined || p.change_type === null ? [] : [].concat(p.change_type);
  if (types.some((t) => typeof t !== 'string' || !CHANGE_TYPES.includes(t))) return bad(`change_type must be one of ${CHANGE_TYPES.join(', ')}`);
  const basis = p.basis === undefined || p.basis === null || p.basis === '' ? null : p.basis;
  if (basis !== null && !['product', 'source'].includes(basis)) return bad('basis must be product or source');
  const fromRaw = textParam(p.from, 10);
  const toRaw = textParam(p.to, 10);
  if (fromRaw === null || (fromRaw && !isPartialDate(fromRaw))) return bad('from must be YYYY, YYYY-MM or YYYY-MM-DD');
  if (toRaw === null || (toRaw && !isPartialDate(toRaw))) return bad('to must be YYYY, YYYY-MM or YYYY-MM-DD');
  if ((fromRaw || toRaw) && !basis) return bad('from and to need basis=product or basis=source');
  const from = fromRaw ? sourcePeriod(fromRaw) : null;
  const to = toRaw ? sourcePeriod(toRaw) : null;
  if (from && to && from.start > to.end) return bad('from is after to');
  let includeUncertain = true;
  if (p.include_uncertain !== undefined && p.include_uncertain !== null && p.include_uncertain !== '') {
    if (p.include_uncertain === true || p.include_uncertain === 'true') includeUncertain = true;
    else if (p.include_uncertain === false || p.include_uncertain === 'false') includeUncertain = false;
    else return bad('include_uncertain must be true or false');
  }
  const text = {};
  for (const k of ['company', 'robot', 'sector', 'country']) {
    const v = textParam(p[k], 200);
    if (v === null) return bad(`${k} must be text of up to 200 characters`);
    text[k] = v.toLowerCase();
  }
  const q = textParam(p.q, 100);
  if (q === null) return bad('q must be text of up to 100 characters');
  const limit = intParam(p.limit, LIMITS.limit);
  const offset = intParam(p.offset, LIMITS.offset);
  if (limit === null) return bad(`limit must be an integer from ${LIMITS.limit.min} to ${LIMITS.limit.max}`);
  if (offset === null) return bad(`offset must be an integer from ${LIMITS.offset.min} to ${LIMITS.offset.max}`);

  const lo = from?.start ?? '0000-01-01';
  const hi = to?.end ?? '9999-12-31';
  const ql = q.toLowerCase();
  const matches = [];
  for (const e of model.entries) {
    const view = model.views.get(e.update_id);
    if (deploymentId && e.deployment_id !== deploymentId) continue;
    if (types.length && !types.some((t) => e.change_types.includes(t))) continue;
    const recs = view.records;
    if (text.company && !recs.some((r) => lower(r.organization_name).includes(text.company) || lower(r.organization_id) === text.company || lower(r.manufacturer).includes(text.company))) continue;
    if (text.robot && !recs.some((r) => lower(r.robot_model).includes(text.robot) || `${lower(r.manufacturer)} ${lower(r.robot_model)}`.includes(text.robot))) continue;
    if (text.sector && !recs.some((r) => human(r.sector) === human(text.sector))) continue;
    if (text.country && !recs.some((r) => deploymentCountries(r.country).countries.some((c) => c.toLowerCase() === text.country))) continue;
    if (ql && !JSON.stringify([view.row, recs]).toLowerCase().includes(ql)) continue;
    let match = 'certain';
    if (basis === 'product') {
      // Product publication time: exact, so never uncertain. Backfill has none and never matches.
      if (e.origin !== 'product_update' || !e.first_published_at) continue;
      const day = String(e.first_published_at).slice(0, 10);
      if (day < lo || day > hi) continue;
    } else if (basis === 'source' && (from || to)) {
      // Each source date is its own period: certain when one lies wholly in the window, uncertain when none does but one
      // overlaps a boundary, no match otherwise. The envelope of several sources is never matched.
      const periods = e.source_periods ?? [];
      if (periods.some((x) => x.start >= lo && x.end <= hi)) match = 'certain';
      else if (periods.some((x) => x.end >= lo && x.start <= hi)) {
        if (!includeUncertain) continue;
        match = 'uncertain';
      } else continue;
    }
    matches.push({ e, view, match });
  }
  // Feeds are newest first: by product publication time for basis=product, by source interval otherwise (undated last).
  if (basis === 'product') {
    matches.sort((a, b) => String(b.e.first_published_at).localeCompare(String(a.e.first_published_at)) || a.e.update_id.localeCompare(b.e.update_id));
  } else {
    const key = (x) => x.e.source_interval;
    matches.sort((a, b) => (key(a) ? 0 : 1) - (key(b) ? 0 : 1)
      || (key(a) && key(b) ? key(b).start.localeCompare(key(a).start) || key(b).end.localeCompare(key(a).end) : 0)
      || a.e.update_id.localeCompare(b.e.update_id));
  }
  // id: the row key every dataset route returns (the update_id), as for the other tables.
  const rows = matches.slice(offset, offset + limit).map(({ view, match }) => (match === 'uncertain' ? { id: view.entry.update_id, ...view.row, match } : { id: view.entry.update_id, ...view.row }));
  const filters = Object.fromEntries(Object.entries({ deployment_id: deploymentId || null, change_type: types.length ? types : null, basis, from: fromRaw || null, to: toRaw || null, include_uncertain: includeUncertain, company: str(p.company) || null, robot: str(p.robot) || null, sector: str(p.sector) || null, country: str(p.country) || null, q: q || null }).filter(([, v]) => v !== null));
  return { ok: true, total: matches.length, rows, limit, offset, filters };
}
