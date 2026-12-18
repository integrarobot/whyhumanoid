// Commercial offers: the deterministic service shared by the HTTP API, the MCP tools, the CLI and the static pages.
// It reads only the validated public snapshot (contract.js). Inputs are strictly validated: an unknown parameter or
// value is an error, never ignored. Nothing here ranks offers or picks a winner: comparisons return technical fit,
// commercial eligibility and economic comparability separately, and an unknown never becomes an exclusion or a zero.
import { ACTIVITIES, BILLING_PERIODS, BILLING_UNITS, CHARGE_KINDS, COUNTRY_CODES, INCLUSION, MATERIAL_ACTIVITIES, MODALITIES, MODEL_SCOPES, OFFER_STATUS, PARTY_ROLES, PRICE_STATUS, TASK_REF, TERRITORY_BASIS, TERRITORY_REGIONS, ID, taskLabel } from './contract.js';
import { taskForPhrase } from './task-aliases.js';

export const FIND_LIMIT = Object.freeze({ default: 20, max: 50 });
export const COMPARE_SIZE = Object.freeze({ min: 2, max: 4 });
export const CHANGES_LIMIT = Object.freeze({ default: 50, max: 200 });
export const offerPath = (offerId) => `/offers/${offerId.replace(/^off_/, '').replace(/_/g, '-')}/`;

// Regions an offer may state, as the countries they contain (UN M49 for Europe and Northern America; the 27 EU states).
const EU = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' ');
const EUROPE = [...EU, 'AL', 'AD', 'BY', 'BA', 'FO', 'GI', 'GG', 'IS', 'IM', 'JE', 'XK', 'LI', 'MD', 'MC', 'ME', 'MK', 'NO', 'RU', 'SM', 'RS', 'SJ', 'CH', 'UA', 'GB', 'VA', 'AX'];
const NORTHERN_AMERICA = ['US', 'CA', 'BM', 'GL', 'PM'];
const REGION_COUNTRIES = { 'region:eu': EU, 'region:europe': EUROPE, 'region:north_america': NORTHERN_AMERICA };

export class OfferInputError extends Error {
  constructor(code, detail) { super(code); this.code = code; this.detail = detail; }
}
const fail = (code, detail) => { throw new OfferInputError(code, detail); };

// ---- Index of a snapshot.
export function offerIndex(snap) {
  const group = (rows) => { const m = new Map(); for (const r of rows) { if (!m.has(r.offer_version_id)) m.set(r.offer_version_id, []); m.get(r.offer_version_id).push(r); } return m; };
  const versions = new Map(snap.offers.map((o) => [o.offer_version_id, o]));
  const offers = new Map();
  for (const o of snap.offers) {
    if (!offers.has(o.offer_id)) offers.set(o.offer_id, []);
    offers.get(o.offer_id).push(o);
  }
  for (const list of offers.values()) list.sort((a, b) => versionNumber(a) - versionNumber(b));
  return { snap, versions, offers, charges: group(snap.charges), responsibilities: group(snap.responsibilities), evidence: group(snap.evidence) };
}
export const versionNumber = (v) => Number(ID.version.exec(v.offer_version_id)?.[2] ?? 0);
export const currentVersion = (ix, offerId) => ix.offers.get(offerId)?.at(-1) ?? null;

const party = (ix, v, activity) => {
  const rows = (ix.responsibilities.get(v.offer_version_id) ?? []).filter((r) => r.activity === activity);
  if (!rows.length) return { party_role: null, inclusion_status: null, recorded: false };
  return { party_role: rows.map((r) => r.party_role).join('+'), inclusion_status: rows.map((r) => r.inclusion_status).join('+'), recorded: true };
};
function priceSummary(ix, v) {
  const cs = ix.charges.get(v.offer_version_id) ?? [];
  const priced = cs.filter((c) => ['fixed', 'from', 'range'].includes(c.price_status));
  return { charges: cs.length, priced: priced.length, status: !cs.length ? 'no_charge_recorded' : priced.length === cs.length ? 'priced' : priced.length ? 'partly_priced' : 'not_priced', currencies: [...new Set(priced.map((c) => c.currency).filter(Boolean))] };
}
export function offerSummary(ix, v) {
  return {
    offer_id: v.offer_id,
    offer_version_id: v.offer_version_id,
    version: versionNumber(v),
    title: v.title,
    path: offerPath(v.offer_id),
    provider: { ref: v.provider_ref, name: v.provider_name, url: v.provider_url },
    modality: v.modality,
    modality_text: MODALITIES[v.modality],
    modality_label: v.modality_label,
    offer_status: v.offer_status,
    task_ref: v.task_ref,
    task_label: taskLabel(v.task_ref),
    task_description: v.task_description,
    sector: v.sector,
    environment: v.environment,
    model_scope: v.model_scope,
    model_refs: v.model_refs,
    territories: v.territories,
    territory_basis: v.territory_basis,
    asset_ownership: party(ix, v, 'asset_ownership'),
    day_to_day_operation: party(ix, v, 'day_to_day_operation'),
    price: priceSummary(ix, v),
    last_checked_at: v.last_checked_at,
    first_published_at: v.first_published_at,
  };
}

// ---- Matching.
export function territoryMatch(v, code) {
  const ts = v.territories ?? [];
  if (v.territory_basis === 'not_established') return 'not_established';
  if (v.territory_basis === 'documented_projects') return ts.includes(code) ? 'project_country_only' : 'not_established';
  if (ts.includes(code)) return 'stated';
  if (ts.includes('region:worldwide')) return 'region_stated';
  if (ts.some((t) => REGION_COUNTRIES[t]?.includes(code))) return 'region_stated';
  return 'outside_stated_territory';
}
export function modelMatch(v, ref) {
  for (const m of v.model_refs ?? []) if (`${m.kind}:${m.id}` === ref) return m.scope === 'exact_model' ? 'exact_model' : 'model_family';
  return ['undisclosed', 'unknown'].includes(v.model_scope) ? 'hardware_not_disclosed' : null;
}
const norm = (s) => String(s ?? '').toLowerCase();

// ---- Input validation helpers.
const ALLOWED = {
  find: ['q', 'task', 'modality', 'territory', 'provider', 'model', 'operation', 'status', 'include_withdrawn', 'as_of', 'limit', 'offset'],
  compare: ['offers', 'task', 'territory', 'period_months', 'robots', 'output_quantity', 'output_unit', 'operating_hours', 'as_of'],
  changes: ['offer', 'basis', 'since', 'limit', 'offset'],
};
function onlyKeys(params, kind) {
  if (params === null || typeof params !== 'object' || Array.isArray(params)) fail('invalid_parameters', 'an object of parameters is expected');
  const extra = Object.keys(params).filter((k) => !ALLOWED[kind].includes(k));
  if (extra.length) fail('unsupported_parameter', `${extra.join(', ')}; supported: ${ALLOWED[kind].join(', ')}`);
}
const taskParam = (v) => { if (v === undefined) return undefined; if (typeof v !== 'string' || !TASK_REF.test(v)) fail('invalid_parameter', 'task is a reviewed task id, task_<slug>_v<n> (find_offers lists them)'); return v; };
const vocabParam = (v, vocab, name) => { if (v === undefined) return undefined; if (typeof v !== 'string' || !Object.hasOwn(vocab, v)) fail('invalid_parameter', `${name} must be one of ${Object.keys(vocab).join(', ')}`); return v; };
const intParam = (v, name, min, max) => {
  if (v === undefined) return undefined;
  const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v;
  if (!Number.isInteger(n) || n < min || n > max) fail('invalid_parameter', `${name} must be a whole number from ${min} to ${max}`);
  return n;
};
const territoryParam = (v) => { if (v === undefined) return undefined; const t = String(v).toUpperCase(); if (!COUNTRY_CODES.has(t)) fail('invalid_parameter', 'territory must be an ISO 3166-1 alpha-2 country code'); return t; };
const realDay = (s) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const [y, m, d] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
const dayParam = (v, name) => { if (v === undefined) return undefined; const s = String(v); if (!realDay(s)) fail('invalid_parameter', `${name} must be a real calendar date, YYYY-MM-DD`); return s; };
// The as-of date of a request: given by the caller, or the day the snapshot was exported.
export const asOfDefault = (ix) => String(ix.snap.exported_at).slice(0, 10);
// Whether an offer's stated validity covers a date. Without a stated window the offer is not proven current or stale.
export function validityAt(v, day) {
  if (!v.valid_from && !v.valid_to) return 'no_validity_stated';
  if (v.valid_from && day < v.valid_from) return 'not_yet_valid';
  if (v.valid_to && day > v.valid_to) return 'expired';
  return 'current';
}
const boolParam = (v, name) => { if (v === undefined) return undefined; if (v === true || v === 'true') return true; if (v === false || v === 'false') return false; return fail('invalid_parameter', `${name} must be true or false`); };

// ---- find_offers.
export function findOffers(ix, params = {}) {
  onlyKeys(params, 'find');
  const q = params.q === undefined ? undefined : String(params.q).trim();
  if (q !== undefined && q.length > 100) fail('invalid_parameter', 'q is at most 100 characters');
  // A reviewed exact phrase (task-aliases.js, English or Spanish) names its task, in task or as the whole of q. Anything
  // else keeps its meaning: an unknown task is an error and any other q is a text search. A phrase in q resolves only to
  // a task of this snapshot, and every other filter still applies.
  const resolutions = [];
  const resolved = (parameter, phrase, ref) => { resolutions.push({ parameter, phrase, task_ref: ref, label: taskLabel(ref), method: 'reviewed_exact_phrase' }); return ref; };
  const namedTask = typeof params.task === 'string' && !TASK_REF.test(params.task) ? taskForPhrase(params.task) : null;
  const task = namedTask ? resolved('task', params.task, namedTask) : taskParam(params.task);
  const snapshotTasks = new Set([...ix.offers.keys()].map((id) => currentVersion(ix, id).task_ref).filter(Boolean));
  const qNamed = q ? taskForPhrase(q) : null;
  const qTask = qNamed && snapshotTasks.has(qNamed) ? resolved('q', q, qNamed) : null;
  const textMatch = (v) => {
    const hay = norm([v.title, v.provider_name, v.task_description, v.sector, v.environment, v.deliverable, v.modality_label, v.configuration_notes].join(' '));
    return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
  };
  const modality = vocabParam(params.modality, MODALITIES, 'modality');
  const status = vocabParam(params.status, OFFER_STATUS, 'status');
  const operation = vocabParam(params.operation, PARTY_ROLES, 'operation');
  const territory = territoryParam(params.territory);
  const provider = params.provider === undefined ? undefined : String(params.provider);
  if (provider !== undefined && !/^(other_provider|integrator|organisation_url):\S{1,200}$/.test(provider)) fail('invalid_parameter', 'provider is a provider_ref (other_provider:OR-P-..., integrator:int_..., organisation_url:https://...)');
  const model = params.model === undefined ? undefined : String(params.model);
  if (model !== undefined && !/^(humanoid:\d{1,6}|other_robot_model:OR-M-[A-Z0-9-]{1,80})$/.test(model)) fail('invalid_parameter', 'model is humanoid:<catalogue id> or other_robot_model:OR-M-...');
  const includeWithdrawn = boolParam(params.include_withdrawn, 'include_withdrawn') ?? false;
  const asOf = dayParam(params.as_of, 'as_of') ?? asOfDefault(ix);
  const limit = intParam(params.limit, 'limit', 1, FIND_LIMIT.max) ?? FIND_LIMIT.default;
  const offset = intParam(params.offset, 'offset', 0, 100000) ?? 0;

  const excluded = { withdrawn: 0, outside_stated_territory: 0, model_not_listed: 0 };
  const rows = [];
  for (const id of [...ix.offers.keys()].sort()) {
    const v = currentVersion(ix, id);
    if (!includeWithdrawn && v.offer_status === 'withdrawn') { excluded.withdrawn += 1; continue; }
    if (task && v.task_ref !== task) continue;
    // An offer without a reviewed task is never assigned one: it stays only if its own text holds every word.
    if (qTask && v.task_ref !== qTask && !(v.task_ref === null && textMatch(v))) continue;
    if (modality && v.modality !== modality) continue;
    if (status && v.offer_status !== status) continue;
    if (provider && v.provider_ref !== provider) continue;
    const op = party(ix, v, 'day_to_day_operation');
    if (operation && !op.party_role?.split('+').includes(operation)) continue;
    let tm = null;
    if (territory) { tm = territoryMatch(v, territory); if (tm === 'outside_stated_territory') { excluded.outside_stated_territory += 1; continue; } }
    let mm = null;
    if (model) { mm = modelMatch(v, model); if (!mm || mm === 'hardware_not_disclosed') { excluded.model_not_listed += 1; continue; } }
    if (q && !qTask && !textMatch(v)) continue;
    rows.push({ ...offerSummary(ix, v), validity: validityAt(v, asOf), ...(territory ? { territory_match: tm } : {}), ...(model ? { model_match: mm } : {}) });
  }
  const tasks = [...snapshotTasks].sort().map((t) => ({ task_ref: t, label: taskLabel(t) }));
  return {
    ...(resolutions.length ? { task_resolution: resolutions } : {}),
    total: rows.length,
    limit,
    offset,
    offers: rows.slice(offset, offset + limit),
    as_of: asOf,
    validity_counts: Object.fromEntries(['current', 'no_validity_stated', 'not_yet_valid', 'expired'].map((k) => [k, rows.filter((r) => r.validity === k).length])),
    tasks,
    excluded,
    ...(territory ? { territory_counts: territoryCounts(territory, rows, excluded, { task, qTask, q, modality, status, provider, operation, model, includeWithdrawn, offset, limit }) } : {}),
    note: 'Ordered by offer id, not ranked. validity says whether the stated validity window covers as_of (default: the snapshot date): current, expired, not_yet_valid or no_validity_stated (not proven current or stale; availability is a separate, unknown fact). territory_match: stated, region_stated, project_country_only (a documented project, not coverage) or not_established (kept, not excluded). Offers outside a stated territory and offers whose hardware is not disclosed are counted in excluded, not hidden silently.',
    snapshot: snapshotRef(ix.snap),
  };
}
// With a territory: kept offers by territory_match (all pages) against the OTHER offers excluded by their stated
// territory. The scope lists only the filters the request supplied, in the order findOffers applies them: an offer is
// counted as outside after the filters before it and is never checked against the ones after it.
const TERRITORY_MATCHES = ['stated', 'region_stated', 'project_country_only', 'not_established'];
function territoryCounts(code, rows, excluded, f) {
  const inTotal = Object.fromEntries(TERRITORY_MATCHES.map((k) => [k, rows.filter((r) => r.territory_match === k).length]));
  const unknown = (r) => r.territory_match === 'project_country_only' || r.territory_match === 'not_established';
  const pageRows = rows.slice(f.offset, f.offset + f.limit);
  const before = [
    ...(f.includeWithdrawn ? [] : ['withdrawn_removed_first']),
    // A reviewed task phrase (in task or as the whole of q) is the same task filter as a task id: one 'task' stage.
    ...(f.task || f.qTask ? ['task'] : []),
    ...['modality', 'status', 'provider', 'operation'].filter((k) => f[k] !== undefined),
  ];
  const after = [...(f.model ? ['model'] : []), ...(f.q && !f.qTask ? ['q'] : [])];
  return {
    territory: code,
    kept_by_match: inTotal,
    coverage_not_established_in_total: rows.filter(unknown).length,
    coverage_not_established_on_page: pageRows.filter(unknown).length,
    excluded_outside_stated_territory: excluded.outside_stated_territory,
    excluded_are_in_total_or_page: false,
    excluded_counted_after: before,
    excluded_not_checked_against: after,
    meaning: `kept_by_match sums to total, before pagination. coverage_not_established (project_country_only or not_established) offers are kept: in total, and in offers when on this page. excluded_outside_stated_territory counts OTHER offers whose stated territory leaves out ${code}; none is in total or offers. They passed excluded_counted_after and were not tested against excluded_not_checked_against.`,
  };
}
export const snapshotRef = (snap) => ({ contract_version: snap.contract_version, exported_at: snap.exported_at, content_sha256: snap.content_sha256 });

// ---- get_offer.
export function offerGaps(ix, v) {
  const gaps = [];
  const cs = ix.charges.get(v.offer_version_id) ?? [];
  const rs = ix.responsibilities.get(v.offer_version_id) ?? [];
  if (v.territory_basis === 'not_established') gaps.push({ field: 'territories', reason: 'territory_not_established' });
  if (v.territory_basis === 'documented_projects') gaps.push({ field: 'territories', reason: 'only_project_countries_documented' });
  if (['undisclosed', 'unknown'].includes(v.model_scope)) gaps.push({ field: 'model_refs', reason: `hardware_${v.model_scope === 'undisclosed' ? 'not_disclosed' : 'not_established'}` });
  if (!cs.length) gaps.push({ field: 'charges', reason: 'no_charge_recorded' });
  for (const c of cs) if (!['fixed', 'from', 'range'].includes(c.price_status)) gaps.push({ field: `charge:${c.charge_id}`, reason: `price_${c.price_status}` });
  for (const c of cs) if (c.tax_basis === 'unknown' && ['fixed', 'from', 'range'].includes(c.price_status)) gaps.push({ field: `charge:${c.charge_id}`, reason: 'tax_basis_unknown' });
  for (const a of Object.keys(ACTIVITIES)) {
    const rows = rs.filter((r) => r.activity === a);
    if (!rows.length) gaps.push({ field: `responsibility:${a}`, reason: 'not_recorded' });
    else if (rows.every((r) => r.inclusion_status === 'unknown' || r.party_role === 'unknown')) gaps.push({ field: `responsibility:${a}`, reason: 'not_established' });
  }
  if (['robotized_service', 'raas'].includes(v.modality) && !v.acceptance_criteria) gaps.push({ field: 'acceptance_criteria', reason: 'not_stated' });
  if (v.minimum_term_months === null && ['equipment_rental', 'raas', 'robotized_service'].includes(v.modality)) gaps.push({ field: 'minimum_term_months', reason: 'not_stated' });
  if (!v.first_published_at) gaps.push({ field: 'first_published_at', reason: 'publication_time_not_recorded' });
  return gaps;
}
export function getOffer(ix, id) {
  if (typeof id !== 'string' || !(ID.offer.test(id) || ID.version.test(id))) fail('invalid_parameter', 'id is an offer id (off_...) or an offer version id (ofv_..._v<n>)');
  const v = ID.version.test(id) ? ix.versions.get(id) : currentVersion(ix, id);
  if (!v) fail('not_found', id);
  const history = ix.offers.get(v.offer_id).map((x) => ({ offer_version_id: x.offer_version_id, version: versionNumber(x), offer_status: x.offer_status, review_state: x.review_state, recorded_at: x.recorded_at, first_published_at: x.first_published_at, current: x === currentVersion(ix, v.offer_id) }));
  return {
    offer: v,
    summary: offerSummary(ix, v),
    current: v === currentVersion(ix, v.offer_id),
    charges: ix.charges.get(v.offer_version_id) ?? [],
    responsibilities: ix.responsibilities.get(v.offer_version_id) ?? [],
    evidence: ix.evidence.get(v.offer_version_id) ?? [],
    history,
    gaps: offerGaps(ix, v),
    note: 'What the cited sources state on the dates given; not a quotation, an availability check or a recommendation. Commitments are promises of the provider, not measured performance.',
    snapshot: snapshotRef(ix.snap),
  };
}

// ---- compare_offers.
const PERIODS = { monthly: 1, quarterly: 3, annual: 12 };
// Supplier charges for one request: the charges the provider bills, computed only from fixed prices, with typed
// missing reasons. Version 1 never computes the customer's total cost: what the customer keeps doing (operation,
// supervision, charging...) is a cost this atlas does not model, listed as customer_retained_cost_not_modelled, never 0.
const CUSTOMER_SIDE = ['customer', 'shared', 'third_party'];
function economics(ix, v, req) {
  const cs = ix.charges.get(v.offer_version_id) ?? [];
  const rs = ix.responsibilities.get(v.offer_version_id) ?? [];
  const known = [];
  const missing = [];
  const optional = [];
  const deposits = [];
  const currencies = new Set();
  const taxes = new Set();
  if (!cs.length) missing.push({ subject: 'charges', reason: 'no_charge_recorded' });
  for (const c of cs) {
    if (c.charge_kind === 'optional_support') { optional.push({ charge_id: c.charge_id, description: c.description, price_status: c.price_status, amount: c.amount, currency: c.currency }); continue; }
    if (c.charge_kind === 'refundable_deposit') { deposits.push({ charge_id: c.charge_id, amount: c.amount, currency: c.currency, refund_conditions: c.refund_conditions }); continue; }
    if (c.price_status !== 'fixed') { missing.push({ subject: c.charge_id, description: c.description, reason: { from: 'starting_price_only', range: 'price_range_only' }[c.price_status] ?? `price_${c.price_status}` }); continue; }
    if (c.tier_conditions) { missing.push({ subject: c.charge_id, description: c.description, reason: 'tiered_or_conditional_price' }); continue; }
    currencies.add(c.currency);
    taxes.add(c.tax_basis);
    const r = chargeTotal(c, req);
    if (r.missing) missing.push({ subject: c.charge_id, description: c.description, reason: r.missing });
    else known.push({ charge_id: c.charge_id, charge_kind: c.charge_kind, description: c.description, amount: c.amount, currency: c.currency, billing_unit: c.billing_unit, billing_period: c.billing_period, tax_basis: c.tax_basis, computed: r.total, basis: r.basis });
  }
  if (currencies.size > 1) missing.push({ subject: 'charges', reason: 'mixed_currencies' });
  if (v.minimum_term_months !== null && req.period_months !== undefined && v.minimum_term_months > req.period_months) missing.push({ subject: 'minimum_term_months', reason: 'minimum_term_longer_than_period' });
  const complete = !missing.length && known.length > 0;
  // Who else bears cost: activities the customer (or a third party) keeps, and activities nobody has established.
  const retained = [];
  const unestablished = [];
  for (const a of Object.keys(ACTIVITIES)) {
    const rows = rs.filter((r) => r.activity === a);
    if (!rows.length || rows.some((r) => r.inclusion_status === 'unknown' || r.party_role === 'unknown')) { if (MATERIAL_ACTIVITIES.includes(a)) unestablished.push({ activity: a, reason: 'responsibility_not_established' }); continue; }
    // 'excluded' means outside the supplier's package, not free for the customer: a customer-side activity that is
    // included, optional or excluded stays a retained cost. Only not_applicable (the activity does not arise) is left out.
    const kept = rows.filter((r) => CUSTOMER_SIDE.includes(r.party_role) && ['included', 'optional', 'excluded'].includes(r.inclusion_status));
    if (kept.length) retained.push({ activity: a, party_role: rows.map((r) => r.party_role).join('+'), inclusion_status: kept.map((r) => r.inclusion_status).join('+'), reason: 'customer_retained_cost_not_modelled' });
  }
  return {
    supplier_charges: {
      status: complete ? 'complete' : known.length ? 'partial' : 'not_estimable',
      currency: currencies.size === 1 ? [...currencies][0] : null,
      tax_basis: taxes.size === 1 ? [...taxes][0] : taxes.size ? 'mixed' : null,
      known_components: known,
      optional_not_counted: optional,
      refundable_deposits_not_counted: deposits,
      missing,
      subtotal: complete ? Math.round(known.reduce((t, k) => t + k.computed, 0) * 100) / 100 : null,
    },
    customer_retained_costs: retained,
    responsibilities_not_established: unestablished,
    // Version 1 never models the customer's total cost; a known customer responsibility is not a zero cost.
    total_customer_cost: null,
  };
}
// The cost of one fixed charge for the requested volume and period, or the input that is missing.
function chargeTotal(c, req) {
  const months = req.period_months;
  if (c.billing_period === null) return { missing: 'billing_period_not_established' };
  const periods = c.billing_period === 'one_time' ? 1 : PERIODS[c.billing_period] ? (months === undefined ? null : months / PERIODS[c.billing_period]) : null;
  if (c.billing_period === null || c.billing_period === 'not_established') return { missing: 'billing_period_not_established' };
  if (c.billing_unit === 'not_established') return { missing: 'billing_unit_not_established' };
  if (periods === null && c.billing_period !== 'per_use') return { missing: 'period_months_required' };
  if (periods !== null && !Number.isInteger(periods)) return { missing: 'period_not_a_whole_number_of_billing_periods' };
  const minCharge = (x) => (c.minimum_charge_amount !== null ? Math.max(x, c.minimum_charge_amount) : x);
  switch (c.billing_unit) {
    case 'equipment_unit': {
      if (req.robots === undefined) return { missing: 'robots_required' };
      const units = Math.max(req.robots, c.minimum_billable_quantity ?? 0);
      const per = minCharge(c.amount * units);
      return { total: per * (c.billing_period === 'per_use' ? 1 : periods), basis: `${units} units × ${c.billing_period === 'one_time' ? 'once' : `${periods} ${c.billing_period} periods`}` };
    }
    case 'project': return c.billing_period === 'per_use' ? { missing: 'project_count_not_modelled' } : { total: minCharge(c.amount) * periods, basis: c.billing_period === 'one_time' ? 'once' : `${periods} periods` };
    case 'robot_month':
    case 'system_month': {
      if (req.robots === undefined) return { missing: 'robots_required' };
      if (months === undefined) return { missing: 'period_months_required' };
      const units = Math.max(req.robots, c.minimum_billable_quantity ?? 0);
      return { total: minCharge(c.amount * units) * months, basis: `${units} × ${months} months` };
    }
    case 'system_hour':
    case 'accepted_inspection':
    case 'accepted_output': {
      const need = c.billing_unit === 'system_hour' ? 'operating_hours' : 'output_quantity';
      const qty = c.billing_unit === 'system_hour' ? req.operating_hours : req.output_quantity;
      if (qty === undefined) return { missing: `${need}_required` };
      if (c.billing_unit !== 'system_hour' && req.output_unit !== c.billing_unit) return { missing: 'output_unit_differs' };
      const n = c.billing_period === 'per_use' || c.billing_period === 'one_time' ? 1 : periods;
      const perPeriod = qty / n;
      const billable = Math.max(perPeriod - (c.included_quantity ?? 0), c.minimum_billable_quantity ?? 0, 0);
      return { total: minCharge(c.amount * billable) * n, basis: `${billable} billable ${BILLING_UNITS[c.billing_unit]} × ${n} period${n === 1 ? '' : 's'}` };
    }
    default: return { missing: 'unit_not_supported' };
  }
}
export function compareOffers(ix, params = {}) {
  onlyKeys(params, 'compare');
  const ids = params.offers;
  if (!Array.isArray(ids) || ids.length < COMPARE_SIZE.min || ids.length > COMPARE_SIZE.max || new Set(ids).size !== ids.length) fail('invalid_parameter', `offers is a list of ${COMPARE_SIZE.min} to ${COMPARE_SIZE.max} different offer or version ids`);
  const req = {
    task: taskParam(params.task),
    territory: territoryParam(params.territory),
    period_months: intParam(params.period_months, 'period_months', 1, 240),
    robots: intParam(params.robots, 'robots', 1, 10000),
    output_quantity: intParam(params.output_quantity, 'output_quantity', 1, 100000000),
    output_unit: params.output_unit === undefined ? undefined : vocabParam(params.output_unit, { accepted_inspection: 1, accepted_output: 1 }, 'output_unit'),
    operating_hours: intParam(params.operating_hours, 'operating_hours', 1, 10000000),
    as_of: dayParam(params.as_of, 'as_of') ?? asOfDefault(ix),
  };
  if ((req.output_quantity === undefined) !== (req.output_unit === undefined)) fail('invalid_parameter', 'output_quantity and output_unit go together');
  const vs = ids.map((id) => getOffer(ix, id).offer);
  const rows = vs.map((v) => {
    const fitReasons = [];
    let fit = 'not_assessed';
    if (req.task) fit = v.task_ref === null ? 'task_not_established' : v.task_ref === req.task ? 'matches_task' : 'different_task';
    if (['undisclosed', 'unknown'].includes(v.model_scope)) fitReasons.push('hardware_not_disclosed');
    if (v.model_scope === 'model_family') fitReasons.push('model_family_only');
    const elig = [];
    if (req.territory) elig.push(`territory_${territoryMatch(v, req.territory)}`);
    if (['withdrawn', 'unavailable'].includes(v.offer_status)) elig.push(`status_${v.offer_status}`);
    if (['pilot_only', 'reservation', 'enquiry_only', 'unknown'].includes(v.offer_status)) elig.push(`status_${v.offer_status}`);
    if (v.customer_eligibility) elig.push('customer_eligibility_conditions_apply');
    return {
      ...offerSummary(ix, v),
      validity: validityAt(v, req.as_of),
      technical_fit: { status: fit, model_scope: v.model_scope, model_refs: v.model_refs, notes: fitReasons },
      commercial_eligibility: { notes: elig, customer_eligibility: v.customer_eligibility, minimum_term_months: v.minimum_term_months, site_requirements: v.site_requirements, customer_inputs: v.customer_inputs },
      economics: economics(ix, v, req),
      responsibilities: Object.fromEntries(Object.keys(ACTIVITIES).map((a) => [a, party(ix, v, a)])),
    };
  });
  // Charge comparability: the supplier subtotals answer the same request in the same terms.
  const sc = rows.map((r) => r.economics.supplier_charges);
  const charge = [];
  if (!req.task) charge.push('task_not_supplied');
  else if (vs.some((v) => v.task_ref !== req.task)) charge.push('task_differs_or_not_established');
  if (sc.some((x) => x.status !== 'complete')) charge.push('missing_or_incomplete_charges');
  if (new Set(sc.map((x) => x.currency)).size > 1) charge.push('currencies_differ');
  const tax = new Set(sc.map((x) => x.tax_basis));
  if (tax.size > 1 || tax.has('unknown') || tax.has('mixed')) charge.push('tax_basis_differs_or_unknown');
  for (const v of vs) if (['equipment_rental', 'raas'].includes(v.modality) && v.minimum_term_months === null) charge.push(`minimum_commitment_unknown:${v.offer_id}`);
  const units = new Set(vs.flatMap((v) => (ix.charges.get(v.offer_version_id) ?? []).filter((c) => ['accepted_inspection', 'accepted_output'].includes(c.billing_unit)).map((c) => `${c.billing_unit}:${c.unit_definition}`)));
  if (units.size > 1) charge.push('acceptance_definitions_differ');
  for (const r of rows) if (r.validity !== 'current' && r.validity !== 'no_validity_stated') charge.push(`validity_${r.validity}:${r.offer_id}`);
  const chargeComparable = !charge.length;
  if (!chargeComparable) for (const x of sc) x.subtotal = null;
  // Decision comparability (total cost of the outcome): never established by charges alone in version 1.
  const decision = ['total_customer_cost_not_modelled'];
  if (!req.task) decision.push('task_not_supplied');
  const scope = MATERIAL_ACTIVITIES.filter((a) => new Set(rows.map((r) => `${r.responsibilities[a].party_role}/${r.responsibilities[a].inclusion_status}`)).size > 1);
  decision.push(...scope.map((a) => `scope_differs:${a}`));
  if (rows.some((r) => r.economics.customer_retained_costs.length)) decision.push('customer_retained_costs_not_modelled');
  if (rows.some((r) => r.economics.responsibilities_not_established.length)) decision.push('responsibilities_not_established');
  if (vs.some((v) => !v.acceptance_criteria) || new Set(vs.map((v) => v.acceptance_criteria)).size > 1) decision.push('acceptance_or_workload_equivalence_not_established');
  for (const v of vs) if (['equipment_rental', 'raas'].includes(v.modality) && v.minimum_term_months === null) decision.push(`minimum_commitment_unknown:${v.offer_id}`);
  if (!chargeComparable) decision.push('supplier_charges_not_comparable');
  const notes = [];
  if (new Set(rows.map((r) => r.asset_ownership.party_role)).size > 1) notes.push('asset_ownership_differs: residual value, disposal and balance-sheet effects are not part of any subtotal');
  return {
    request: Object.fromEntries(Object.entries(req).filter(([, x]) => x !== undefined)),
    offers: rows,
    charge_comparability: { comparable: chargeComparable, reasons: charge, meaning: 'Supplier charge subtotals only: what the provider bills for this request. Not the customer cost.' },
    decision_comparability: { comparable: false, reasons: [...new Set(decision)], notes, meaning: 'The total cost of getting the work done, customer costs included. Version 1 never establishes it.' },
    note: 'No ranking and no winner. A supplier charge subtotal appears only when every offer is complete for this request and task, currency, tax basis, minimum commitment, acceptance units and validity agree; it is never the customer cost. What the customer keeps doing is listed as customer_retained_cost_not_modelled, never counted as zero. Optional support and refundable deposits are listed, not added.',
    snapshot: snapshotRef(ix.snap),
  };
}

// ---- offer_changes.
// How to read this public feed (client trials, 18 Dec 2026): clients counted a withdrawal and its impact as two alerts,
// missed `supersedes` and took the feed for a watchlist. Returned on every response, even with no events. It describes
// the fields already returned and the rules already applied (watchlists/offer-events.js, offerImpact); it adds no event,
// changes no logic and grants nothing. It covers commercial offer versions only.
export const OFFER_CHANGES_INTERPRETATION = Object.freeze({
  applies_to: 'commercial_offer_versions',
  fields_referenced: Object.freeze(['offer_version_id', 'supersedes', 'change', 'offer_status', 'recorded_at', 'first_published_at', 'publication_time_known']),
  event_key: 'offer_version_id',
  counting: 'Count each offer_version_id once across pages and calls.',
  withdrawal: Object.freeze({
    identified_by: Object.freeze({ field: 'change', value: 'withdrawn' }),
    prior_version_field: 'supersedes',
    prior_version: 'Use the ID in supersedes to retrieve the previous evidence with get_offer or /v1/offers/<offer_version_id>.',
    commercial_and_economic_impact: 'same_event',
    commercial_and_economic_impact_note: 'Count one withdrawal. Reconsider the commercial route and costs within that same event.',
    technical_evidence: 'unchanged_by_withdrawal_alone',
    technical_evidence_note: 'A withdrawal is not evidence about the robot. Earlier technical evidence is neither removed nor downgraded by it.',
    earlier_assessment: 'kept_separately',
    earlier_assessment_note: 'An assessment made on the version named in supersedes keeps its own date and basis. Record the withdrawal alongside the original assessment.',
  }),
  history: 'An event with publication_time_known false is recorded history, not a new publication. recorded_at is when the research recorded the version, never a publication date. Backfill alone is never a new event.',
  access: Object.freeze({
    feed: 'public_read_only',
    watchlist_read: false,
    watchlist_write: false,
    plan_edits: false,
    outbound_notifications: false,
    note: 'This public feed has no review state and sends nothing. Account watchlists (/v1/watchlists) are separate and keep their own access rules.',
  }),
});

export function offerChanges(ix, params = {}) {
  onlyKeys(params, 'changes');
  const basis = params.basis === undefined ? 'recorded' : vocabParam(params.basis, { recorded: 1, published: 1 }, 'basis');
  const since = params.since === undefined ? undefined : String(params.since);
  if (since !== undefined && !realDay(since)) fail('invalid_parameter', 'since must be a real calendar date, YYYY-MM-DD');
  const offer = params.offer === undefined ? undefined : String(params.offer);
  if (offer !== undefined && !ID.offer.test(offer)) fail('invalid_parameter', 'offer is an offer id (off_...)');
  const limit = intParam(params.limit, 'limit', 1, CHANGES_LIMIT.max) ?? CHANGES_LIMIT.default;
  const offset = intParam(params.offset, 'offset', 0, 100000) ?? 0;
  const events = [];
  let unknownPublication = 0;
  for (const [id, list] of ix.offers) {
    if (offer && id !== offer) continue;
    list.forEach((v, i) => {
      if (!v.first_published_at) unknownPublication += 1;
      const date = basis === 'recorded' ? v.recorded_at : v.first_published_at;
      if (since && (!date || String(date).slice(0, 10) < since)) return;
      if (basis === 'published' && !date) return;
      events.push({
        offer_id: id,
        offer_version_id: v.offer_version_id,
        version: versionNumber(v),
        change: i === 0 ? 'new_offer' : v.offer_status === 'withdrawn' ? 'withdrawn' : 'new_version',
        supersedes: i ? list[i - 1].offer_version_id : null,
        offer_status: v.offer_status,
        recorded_at: v.recorded_at,
        first_published_at: v.first_published_at,
        publication_time_known: Boolean(v.first_published_at),
      });
    });
  }
  events.sort((a, b) => String(b[basis === 'recorded' ? 'recorded_at' : 'first_published_at']).localeCompare(String(a[basis === 'recorded' ? 'recorded_at' : 'first_published_at'])) || a.offer_version_id.localeCompare(b.offer_version_id));
  return {
    basis,
    total: events.length,
    limit,
    offset,
    changes: events.slice(offset, offset + limit),
    versions_without_publication_time: unknownPublication,
    note: 'recorded_at is when the research recorded a version; first_published_at is when it was first verified live on Why Humanoid?. A version without a publication time is never dated by its source or build date.',
    interpretation: OFFER_CHANGES_INTERPRETATION,
    snapshot: snapshotRef(ix.snap),
  };
}
export const LABELS = Object.freeze({ MODALITIES, OFFER_STATUS, MODEL_SCOPES, TERRITORY_BASIS, CHARGE_KINDS, PRICE_STATUS, BILLING_UNITS, BILLING_PERIODS, ACTIVITIES, PARTY_ROLES, INCLUSION, TERRITORY_REGIONS });
