// Commercial offers, contract 1.0.0 (Javier, 2 Dec 2026). Portable reader, validator, public projection and snapshot
// of four optional native master tabs: how a customer can obtain a robot or a robot-delivered result (purchase,
// rental, RaaS, robotized service), with the conditions, charges, responsibilities and sources of each offer. No Node
// imports: the Worker hashes with Web Crypto (public.js), the static tools with node:crypto (atlas.js).
// Procedure and value contract: ops/commercial-offers/master-contract.md.
//
// Tabs (exact titles; first row = exact lowercase snake_case headers; one record per row):
//   Commercial Offers         36 columns  off_<slug> / ofv_<slug>_v<n>  one immutable version of an offer
//   Offer Charges             21 columns  och_<slug>                     one charge of a version
//   Offer Responsibilities    12 columns  orp_<slug>                     who does one activity in a version
//   Offer Evidence            19 columns  oev_<slug>                     one source statement about a field
//
// Rules:
// - Unknown is null (an empty cell). An absent amount is never zero; an absent price is not "free".
// - Ownership (asset_ownership responsibility), operation (day_to_day_operation) and billing basis (charges) are
//   independent: RaaS never implies provider operation, an hourly price never implies rental.
// - A version is immutable; a revision is a new version (_v2...). Every earlier version stays. Charges,
//   responsibilities and evidence belong to exactly one version and only reference records of that version.
// - Draft versions never reach a reader; reviewed and published versions do (product publication is
//   first_published_at, stamped only after a verified live release).
// - Territory is what the provider or its manufacturer partner states, or documented projects marked as such; a
//   project country is not service coverage. not_established means no territory is claimed.
// - Every substantive record has a source: the version itself, every charge, every responsibility whose inclusion is
//   known, every commitment. An absent public price is a research observation of the sources read, not a fact that no
//   price exists.

export const CONTRACT_VERSION = '1.0.0';

export const TABS = Object.freeze({
  offers: 'Commercial Offers',
  charges: 'Offer Charges',
  responsibilities: 'Offer Responsibilities',
  evidence: 'Offer Evidence',
});

export const HEADERS = Object.freeze({
  offers: Object.freeze(['offer_id', 'offer_version_id', 'title', 'provider_ref', 'provider_name', 'provider_url', 'modality', 'modality_label', 'offer_status', 'task_ref', 'task_description', 'sector', 'environment', 'deliverable', 'acceptance_criteria', 'model_refs', 'model_scope', 'configuration_notes', 'territories', 'territory_basis', 'customer_eligibility', 'site_requirements', 'customer_inputs', 'minimum_term_months', 'exit_terms', 'asset_ownership_terms', 'commercial_link_refs', 'enquiry_url', 'valid_from', 'valid_to', 'recorded_at', 'last_checked_at', 'review_due_at', 'first_published_at', 'review_state', 'limitations']),
  charges: Object.freeze(['charge_id', 'offer_version_id', 'charge_kind', 'description', 'price_status', 'amount', 'amount_max', 'currency', 'billing_unit', 'unit_definition', 'billing_period', 'included_quantity', 'minimum_billable_quantity', 'minimum_charge_amount', 'tier_conditions', 'tax_basis', 'refundable', 'refund_conditions', 'applies_when', 'covers_responsibility_ids', 'limitations']),
  responsibilities: Object.freeze(['responsibility_id', 'offer_version_id', 'activity', 'party_role', 'party_ref', 'inclusion_status', 'scope_notes', 'commitment_kind', 'commitment_value', 'commitment_unit', 'commitment_conditions', 'limitations']),
  evidence: Object.freeze(['evidence_id', 'offer_version_id', 'subject_type', 'subject_id', 'field_name', 'claim_text', 'support_relation', 'source_url', 'source_locator', 'source_publisher', 'source_role', 'source_publication_date', 'observed_at', 'checked_at', 'claim_scope', 'evidence_kind', 'related_record_refs', 'supersedes_evidence_id', 'limitations']),
});

// ---- Vocabularies, with reader-facing labels.
export const MODALITIES = Object.freeze({
  equipment_purchase: 'Buy the equipment',
  equipment_rental: 'Rent the equipment',
  raas: 'Robots as a service (RaaS)',
  robotized_service: 'Robot-delivered service',
  mixed: 'Mixed offer',
  unknown: 'Acquisition mode not established',
});
export const OFFER_STATUS = Object.freeze({
  provider_advertised: 'Advertised by the provider',
  enquiry_only: 'On enquiry only',
  pilot_only: 'Pilot only',
  reservation: 'Reservation',
  unavailable: 'Not available',
  withdrawn: 'Withdrawn',
  unknown: 'Status not established',
});
export const REVIEW_STATES = Object.freeze({ draft: 'Draft', reviewed: 'Reviewed', published: 'Published' });
export const MODEL_SCOPES = Object.freeze({
  exact_model: 'Exact model',
  model_family: 'Model family',
  mixed_system: 'Mixed system',
  undisclosed: 'Hardware not disclosed',
  unknown: 'Hardware not established',
});
export const TERRITORY_BASIS = Object.freeze({
  provider_stated: 'Stated by the provider',
  manufacturer_partner_stated: 'Stated by the manufacturer or a partner',
  documented_projects: 'Countries of documented projects (not stated coverage)',
  not_established: 'Not established',
});
// Tasks are reviewed task identities, task_<slug>_v<n> (e.g. task_industrial_inspection_rounds_v1): opaque ids that
// are never equated with each other (patrol, confined-space mapping, industrial rounds and integrity NDT stay distinct).
// The reader-facing label is the slug; task_description says what the source describes.
export const TASK_REF = /^task_([a-z0-9]+(?:_[a-z0-9]+)*)_v([1-9][0-9]*)$/;
export const taskLabel = (ref) => { const m = TASK_REF.exec(String(ref ?? '')); if (!m) return null; const t = m[1].replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
export const CHARGE_KINDS = Object.freeze({
  equipment: 'Equipment',
  setup: 'Setup',
  recurring_access: 'Recurring access or subscription',
  usage: 'Usage',
  transport: 'Transport',
  optional_support: 'Optional support',
  refundable_deposit: 'Refundable deposit',
  other: 'Other',
});
export const PRICE_STATUS = Object.freeze({
  fixed: 'Fixed price',
  from: 'Starting price',
  range: 'Price range',
  quote_required: 'Quote required',
  not_disclosed: 'Not disclosed in the sources read',
  unknown: 'Not established',
});
export const BILLING_UNITS = Object.freeze({
  robot_month: 'per robot per month',
  system_month: 'per system per month',
  system_hour: 'per system per hour',
  accepted_inspection: 'per accepted inspection',
  accepted_output: 'per accepted unit of output',
  project: 'per project',
  equipment_unit: 'per unit of equipment',
  not_established: 'unit not established',
});
export const BILLING_PERIODS = Object.freeze({
  one_time: 'one time',
  monthly: 'monthly',
  quarterly: 'quarterly',
  annual: 'annual',
  per_use: 'per use',
  not_established: 'period not established',
});
export const TAX_BASIS = Object.freeze({ included: 'tax included', excluded: 'tax excluded', exempt_as_stated: 'tax exempt as stated', unknown: 'tax basis not established' });
export const ACTIVITIES = Object.freeze({
  asset_ownership: 'Asset ownership',
  installation: 'Installation',
  systems_integration: 'Systems integration',
  permissions_safety: 'Permissions and safety',
  day_to_day_operation: 'Day-to-day operation',
  supervision: 'Supervision',
  exception_handling: 'Exception handling',
  maintenance: 'Maintenance',
  parts: 'Parts',
  software: 'Software',
  charging: 'Charging',
  transport: 'Transport',
  acceptance_rework: 'Acceptance and rework',
  support: 'Support',
  training: 'Training',
});
// Activities whose difference changes what a customer pays for: comparing totals needs them aligned.
export const MATERIAL_ACTIVITIES = Object.freeze(['day_to_day_operation', 'supervision', 'exception_handling', 'maintenance', 'parts', 'software', 'charging', 'acceptance_rework']);
export const PARTY_ROLES = Object.freeze({ provider: 'Provider', customer: 'Customer', third_party: 'Third party', shared: 'Shared', unknown: 'Not established' });
export const INCLUSION = Object.freeze({ included: 'Included', excluded: 'Not included', optional: 'Optional', unknown: 'Not established', not_applicable: 'Not applicable' });
export const COMMITMENT_KINDS = Object.freeze({
  response_time: 'Response time',
  resolution_time: 'Resolution time',
  uptime: 'Uptime',
  availability: 'Availability',
  // Added 2 Dec 2026 for the first master batch: a guarantee stated in marketing, conditions unknown; never a measurement.
  availability_marketing_guarantee: 'Availability guarantee (marketing statement)',
  delivery_time: 'Delivery time',
  other: 'Other commitment',
});
export const SUBJECT_TYPES = Object.freeze({ offer: 'Offer', charge: 'Charge', responsibility: 'Responsibility' });
export const SUPPORT_RELATIONS = Object.freeze({ supports: 'Supports', qualifies: 'Qualifies', contradicts: 'Contradicts', withdraws: 'Withdraws' });
export const SOURCE_ROLES = Object.freeze({ provider: 'Provider', manufacturer_partner: 'Manufacturer or partner', customer: 'Customer', independent: 'Independent', contractual_document: 'Contractual document' });
export const EVIDENCE_KINDS = Object.freeze({
  provider_claim: 'Provider claim',
  partner_claim: 'Partner claim',
  customer_report: 'Customer report',
  contract_document: 'Contract document',
  technical_document: 'Technical document',
  measured_result: 'Measured result',
  research_observation: 'Research observation',
});
export const PROVIDER_REF_KINDS = Object.freeze(['other_provider', 'integrator', 'organisation_url']);
export const MODEL_REF_KINDS = Object.freeze(['other_robot_model', 'humanoid']);
export const RELATED_REF_KINDS = Object.freeze(['offer', 'offer_version', 'other_robot_model', 'other_robot_case', 'other_robot_provider', 'humanoid', 'integrator', 'deployment_case', 'commercial_link']);
// ISO 3166-1 alpha-2.
export const COUNTRY_CODES = Object.freeze(new Set('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ')));
// Explicit regions an offer may state instead of countries; matched only by the same region, never expanded.
export const TERRITORY_REGIONS = Object.freeze({ 'region:eu': 'European Union', 'region:europe': 'Europe', 'region:north_america': 'North America', 'region:worldwide': 'Worldwide as stated' });

export const VOCAB = Object.freeze({ modality: MODALITIES, offer_status: OFFER_STATUS, review_state: REVIEW_STATES, model_scope: MODEL_SCOPES, territory_basis: TERRITORY_BASIS, charge_kind: CHARGE_KINDS, price_status: PRICE_STATUS, billing_unit: BILLING_UNITS, billing_period: BILLING_PERIODS, tax_basis: TAX_BASIS, activity: ACTIVITIES, party_role: PARTY_ROLES, inclusion_status: INCLUSION, commitment_kind: COMMITMENT_KINDS, subject_type: SUBJECT_TYPES, support_relation: SUPPORT_RELATIONS, source_role: SOURCE_ROLES, evidence_kind: EVIDENCE_KINDS });

// ---- Cell parsing.
const SLUG = '[a-z0-9]+(?:[-_][a-z0-9]+)*';
export const ID = Object.freeze({
  offer: new RegExp(`^off_(${SLUG})$`),
  version: new RegExp(`^ofv_(${SLUG})_v([1-9][0-9]*)$`),
  charge: new RegExp(`^och_${SLUG}$`),
  responsibility: new RegExp(`^orp_${SLUG}$`),
  evidence: new RegExp(`^oev_${SLUG}$`),
});
const ID_FIELD = { offers: 'offer_version_id', charges: 'charge_id', responsibilities: 'responsibility_id', evidence: 'evidence_id' };
const JSON_LISTS = { offers: ['model_refs', 'territories', 'site_requirements', 'customer_inputs', 'commercial_link_refs'], charges: ['covers_responsibility_ids'], responsibilities: [], evidence: ['related_record_refs'] };
const NUMBERS = { offers: ['minimum_term_months'], charges: ['amount', 'amount_max', 'included_quantity', 'minimum_billable_quantity', 'minimum_charge_amount'], responsibilities: ['commitment_value'], evidence: [] };
const BOOLEANS = { offers: [], charges: ['refundable'], responsibilities: [], evidence: [] };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PARTIAL = /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/;
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;
const MARKUP = /<[a-z!/?][^>]*>|\]\(|javascript:|data:text/i;
const realDay = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
export const validDay = (s) => DAY.test(String(s)) && realDay(...String(s).split('-').map(Number));
export const validPartialDate = (s) => {
  if (!PARTIAL.test(String(s))) return false;
  const [y, m = 1, d = 1] = String(s).split('-').map(Number);
  return m >= 1 && m <= 12 && realDay(y, m, d);
};
const validStamp = (s) => STAMP.test(String(s)) && validDay(String(s).slice(0, 10)) && !Number.isNaN(Date.parse(s));
export function safeUrl(value) {
  try {
    const u = new URL(String(value));
    if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.')) return false;
    if (/docs\.google|drive\.google|sheets\.google|\/spreadsheets\/d\//i.test(u.href)) return false;
    return true;
  } catch { return false; }
}
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return null; } };
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonEmpty = (v) => typeof v === 'string' && v.trim().length > 0;

function parseCell(tab, key, raw, at, p) {
  if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) return null;
  if (JSON_LISTS[tab].includes(key)) {
    try { const v = typeof raw === 'string' ? JSON.parse(raw) : raw; if (!Array.isArray(v)) throw new Error('not a list'); return v; } catch { p.push(`${at}: ${key} must be a JSON array`); return null; }
  }
  if (NUMBERS[tab].includes(key)) {
    const s = String(raw).trim();
    if (typeof raw === 'number' ? Number.isFinite(raw) : /^-?\d+(?:\.\d+)?$/.test(s)) return Number(raw);
    p.push(`${at}: ${key} must be a number (no units, separators or text)`);
    return null;
  }
  if (BOOLEANS[tab].includes(key)) {
    if (raw === true || raw === false) return raw;
    const s = String(raw).trim().toLowerCase();
    if (s === 'true' || s === 'false') return s === 'true';
    p.push(`${at}: ${key} must be true, false or empty`);
    return null;
  }
  return typeof raw === 'string' ? raw.trim() : String(raw);
}

function rowsOf(values, tab) {
  const p = [];
  const title = TABS[tab];
  if (!Array.isArray(values) || !values.length) return { rows: [], problems: [`${title}: no header row`] };
  const head = values[0].map((h) => String(h ?? '').trim());
  while (head.length && head[head.length - 1] === '') head.pop();
  if (head.join('|') !== HEADERS[tab].join('|')) return { rows: [], problems: [`${title}: the header row must be exactly ${HEADERS[tab].length} columns: ${HEADERS[tab].join(', ')}`] };
  const rows = [];
  values.slice(1).forEach((line, i) => {
    if (!Array.isArray(line) || line.every((c) => c === null || c === undefined || String(c).trim() === '')) return;
    const at = `${title} row ${i + 2}`;
    if (line.slice(HEADERS[tab].length).some((c) => c !== null && c !== undefined && String(c).trim() !== '')) p.push(`${at}: values beyond the ${HEADERS[tab].length} columns`);
    rows.push(Object.fromEntries(HEADERS[tab].map((k, j) => [k, parseCell(tab, k, line[j], `${at}`, p)])));
  });
  return { rows, problems: p };
}

// Reads the four tabs of a workbook export (exact titles -> rows with the header first). All four or none.
export function readOffers(workbook) {
  const present = Object.values(TABS).filter((t) => workbook?.[t]);
  if (!present.length) return { absent: true, offers: [], charges: [], responsibilities: [], evidence: [], problems: [] };
  const missing = Object.values(TABS).filter((t) => !workbook[t]);
  if (missing.length) return { absent: false, offers: [], charges: [], responsibilities: [], evidence: [], problems: missing.map((t) => `${t} tab is absent (the four offer tabs go together)`) };
  const out = { absent: false, problems: [] };
  for (const k of Object.keys(TABS)) {
    const r = rowsOf(workbook[TABS[k]], k);
    out[k] = r.rows;
    out.problems.push(...r.problems);
  }
  return out;
}

// ---- Validation.
// refs: what references resolve to: { otherProviders: Map(id -> {name, url}), integrators: Map(id -> {names: [], url}),
// otherModels: Set, humanoids: Set(number), commercialLinks: Set, otherCases: Set, deploymentCases: Set(slug) }.
// exportedAt bounds every date.
export function offersProblems(tabs, { refs = null, exportedAt = null } = {}) {
  const p = [];
  const limit = exportedAt ? String(exportedAt).slice(0, 10) : null;
  const notFuture = (d, at, k) => { if (limit && d && String(d).slice(0, 10) > limit) p.push(`${at}: ${k} ${d} is after the export date ${limit}`); };
  const vocab = (rec, k, at, { required = true } = {}) => {
    const v = rec[k];
    if (v === null) { if (required) p.push(`${at}: ${k} is required`); return; }
    if (!Object.hasOwn(VOCAB[k], v)) p.push(`${at}: ${k} "${v}" is not one of ${Object.keys(VOCAB[k]).join(', ')}`);
  };
  const markup = (rec, at) => { for (const [k, v] of Object.entries(rec)) if (typeof v === 'string' && MARKUP.test(v) && !/_url$/.test(k)) p.push(`${at}: ${k} carries markup or a Markdown link; write plain text`); };
  const strings = (list, at, k) => { if (list === null) return; if (!list.every(nonEmpty)) p.push(`${at}: ${k} must be a JSON array of non-empty strings`); };

  // Unique ids.
  for (const [tab, key] of Object.entries(ID_FIELD)) {
    const seen = new Set();
    for (const r of tabs[tab] ?? []) {
      if (seen.has(r[key])) p.push(`${TABS[tab]}: duplicate ${key} ${r[key]}`);
      seen.add(r[key]);
    }
  }

  // Versions and offers.
  const versions = new Map();
  const byOffer = new Map();
  const providers = new Map();
  for (const o of tabs.offers ?? []) {
    const at = `${TABS.offers} ${o.offer_version_id ?? '?'}`;
    markup(o, at);
    const om = ID.offer.exec(o.offer_id ?? '');
    const vm = ID.version.exec(o.offer_version_id ?? '');
    if (!om) p.push(`${at}: offer_id must be off_<slug>`);
    if (!vm) { p.push(`${at}: offer_version_id must be ofv_<slug>_v<n>`); continue; }
    if (om && om[1] !== vm[1]) p.push(`${at}: offer_version_id ${o.offer_version_id} does not belong to ${o.offer_id} (same slug required)`);
    versions.set(o.offer_version_id, { ...o, n: Number(vm[2]) });
    if (!byOffer.has(o.offer_id)) byOffer.set(o.offer_id, []);
    byOffer.get(o.offer_id).push(Number(vm[2]));
    for (const k of ['title', 'provider_ref', 'provider_name', 'provider_url', 'modality_label', 'recorded_at', 'last_checked_at', 'limitations']) if (!nonEmpty(o[k])) p.push(`${at}: ${k} is required`);
    for (const k of ['modality', 'offer_status', 'model_scope', 'territory_basis', 'review_state']) vocab(o, k, at);
    if (o.task_ref !== null && !TASK_REF.test(o.task_ref)) p.push(`${at}: task_ref must be a reviewed task id task_<slug>_v<n>`);
    if (o.task_ref === null && !nonEmpty(o.task_description)) p.push(`${at}: task_ref or task_description is required`);
    if (o.provider_url && !safeUrl(o.provider_url)) p.push(`${at}: provider_url must be a public https URL`);
    if (o.enquiry_url && !safeUrl(o.enquiry_url)) p.push(`${at}: enquiry_url must be a public https URL`);
    // Provider identity.
    const pr = /^([a-z_]+):(.+)$/.exec(o.provider_ref ?? '');
    if (!pr || !PROVIDER_REF_KINDS.includes(pr[1])) p.push(`${at}: provider_ref must be other_provider:OR-P-..., integrator:int_... or organisation_url:<https homepage>`);
    else {
      const [, kind, ref] = pr;
      if (kind === 'organisation_url') {
        if (!safeUrl(ref) || new URL(ref).pathname !== '/' || new URL(ref).search || new URL(ref).hash) p.push(`${at}: organisation_url must be the canonical https homepage (path /)`);
        if (ref !== o.provider_url) p.push(`${at}: organisation_url ${ref} must equal provider_url ${o.provider_url}`);
      } else if (kind === 'other_provider' && !/^OR-P-[A-Z0-9-]+$/.test(ref)) p.push(`${at}: other_provider ${ref} is not an OR-P- id`);
      else if (kind === 'integrator' && !/^int_[a-z0-9_.-]+$/.test(ref)) p.push(`${at}: integrator ${ref} is not an int_ id`);
      if (refs && kind === 'other_provider') {
        const x = refs.otherProviders?.get(ref);
        if (!x) p.push(`${at}: provider_ref ${o.provider_ref} is not a published Other Robots provider`);
        else if (x.name.toLowerCase() !== String(o.provider_name).toLowerCase() || hostOf(x.url) !== hostOf(o.provider_url)) p.push(`${at}: provider_name/provider_url disagree with ${o.provider_ref} (${x.name}, ${x.url})`);
      }
      if (refs && kind === 'integrator') {
        const x = refs.integrators?.get(ref);
        if (!x) p.push(`${at}: provider_ref ${o.provider_ref} is not a provider of the Integrators atlas`);
        else if (!x.names.map((n) => n.toLowerCase()).includes(String(o.provider_name).toLowerCase()) || hostOf(x.url) !== hostOf(o.provider_url)) p.push(`${at}: provider_name/provider_url disagree with ${o.provider_ref} (${x.names.join(' / ')}, ${x.url})`);
      }
      const seen = providers.get(o.provider_ref);
      if (seen && (seen.name !== o.provider_name || seen.url !== o.provider_url)) p.push(`${at}: ${o.provider_ref} has another provider_name or provider_url in ${seen.at}`);
      if (!seen) providers.set(o.provider_ref, { name: o.provider_name, url: o.provider_url, at });
    }
    // Models.
    if (o.model_refs === null) p.push(`${at}: model_refs is required ([] when no listed model is disclosed)`);
    for (const m of o.model_refs ?? []) {
      if (!isObject(m) || !MODEL_REF_KINDS.includes(m.kind) || !['exact_model', 'model_family'].includes(m.scope) || Object.keys(m).some((k) => !['kind', 'id', 'scope', 'note'].includes(k)) || (m.note !== undefined && !nonEmpty(m.note))) { p.push(`${at}: model_refs entries are {kind: other_robot_model|humanoid, id, scope: exact_model|model_family, note?}`); continue; }
      if (m.kind === 'humanoid' && !Number.isInteger(m.id)) p.push(`${at}: a humanoid model ref id is the catalogue id (an integer)`);
      if (m.kind === 'other_robot_model' && !/^OR-M-[A-Z0-9-]+$/.test(String(m.id))) p.push(`${at}: other_robot_model id ${m.id} is not an OR-M- id`);
      if (refs && m.kind === 'humanoid' && !refs.humanoids?.has(m.id)) p.push(`${at}: humanoid ${m.id} is not a catalogue robot`);
      if (refs && m.kind === 'other_robot_model' && !refs.otherModels?.has(m.id)) p.push(`${at}: other_robot_model ${m.id} is not a published Other Robots model`);
    }
    const scopes = (o.model_refs ?? []).map((m) => m?.scope);
    if (o.model_scope === 'exact_model' && (!scopes.length || scopes.some((s) => s !== 'exact_model'))) p.push(`${at}: model_scope exact_model needs exact_model refs only`);
    if (o.model_scope === 'model_family' && !scopes.includes('model_family')) p.push(`${at}: model_scope model_family needs a model_family ref`);
    if (['undisclosed', 'unknown'].includes(o.model_scope) && scopes.length) p.push(`${at}: model_scope ${o.model_scope} cannot list model refs`);
    if (['undisclosed', 'unknown', 'mixed_system', 'model_family'].includes(o.model_scope) && !nonEmpty(o.configuration_notes)) p.push(`${at}: configuration_notes must state what the source says about the hardware when the model is not exact`);
    // Territory.
    if (o.territories === null) p.push(`${at}: territories is required ([] when none is established)`);
    for (const t of o.territories ?? []) if (!(typeof t === 'string' && (COUNTRY_CODES.has(t) || Object.hasOwn(TERRITORY_REGIONS, t)))) p.push(`${at}: territory ${JSON.stringify(t)} is not an ISO 3166-1 alpha-2 code or a supported region (${Object.keys(TERRITORY_REGIONS).join(', ')})`);
    if (o.territory_basis === 'not_established' && (o.territories ?? []).length) p.push(`${at}: territory_basis not_established cannot list territories`);
    if (o.territory_basis && o.territory_basis !== 'not_established' && !(o.territories ?? []).length) p.push(`${at}: territory_basis ${o.territory_basis} needs territories`);
    strings(o.site_requirements, at, 'site_requirements');
    strings(o.customer_inputs, at, 'customer_inputs');
    if (o.site_requirements === null) p.push(`${at}: site_requirements is required ([] when the sources state none)`);
    if (o.customer_inputs === null) p.push(`${at}: customer_inputs is required ([] when the sources state none)`);
    if (o.minimum_term_months !== null && !(Number.isInteger(o.minimum_term_months) && o.minimum_term_months > 0)) p.push(`${at}: minimum_term_months must be a positive whole number`);
    if (o.commercial_link_refs === null) p.push(`${at}: commercial_link_refs is required ([] when none is established)`);
    for (const c of o.commercial_link_refs ?? []) {
      if (typeof c !== 'string' || !/^rcl_[a-z0-9_]+$/.test(c)) p.push(`${at}: commercial_link_refs holds rcl_ ids`);
      else if (refs && !refs.commercialLinks?.has(c)) p.push(`${at}: commercial link ${c} is not published`);
    }
    // Dates.
    // recorded_at may carry the time of the recording; last_checked_at is the day of the last check.
    if (o.recorded_at !== null && !(validDay(o.recorded_at) || validStamp(o.recorded_at))) p.push(`${at}: recorded_at must be YYYY-MM-DD or an ISO time`);
    if (o.last_checked_at !== null && !validDay(o.last_checked_at)) p.push(`${at}: last_checked_at must be YYYY-MM-DD`);
    for (const k of ['valid_from', 'valid_to', 'review_due_at']) if (o[k] !== null && !validDay(o[k])) p.push(`${at}: ${k} must be YYYY-MM-DD or empty`);
    if (o.first_published_at !== null && !(validDay(o.first_published_at) || validStamp(o.first_published_at))) p.push(`${at}: first_published_at must be a date or an ISO time, or empty until a verified release`);
    if (o.valid_from && o.valid_to && o.valid_to < o.valid_from) p.push(`${at}: valid_to is before valid_from`);
    if (o.recorded_at && o.last_checked_at && o.last_checked_at < String(o.recorded_at).slice(0, 10)) p.push(`${at}: last_checked_at is before recorded_at`);
    if (o.review_due_at && o.last_checked_at && o.review_due_at < o.last_checked_at) p.push(`${at}: review_due_at is before last_checked_at`);
    if (o.first_published_at && o.review_state === 'draft') p.push(`${at}: a draft is never published`);
    for (const k of ['recorded_at', 'last_checked_at', 'first_published_at']) notFuture(o[k], at, k);
  }
  for (const [offer, ns] of byOffer) {
    const sorted = [...ns].sort((a, b) => a - b);
    if (sorted.some((n, i) => n !== i + 1)) p.push(`${TABS.offers} ${offer}: versions must run v1, v2... without gaps (earlier versions are kept): ${sorted.join(', ')}`);
    // A later version cannot be recorded before an earlier one.
    const vs = sorted.map((n) => [...versions.values()].find((v) => v.offer_id === offer && v.n === n)).filter(Boolean);
    for (let i = 1; i < vs.length; i += 1) if (vs[i].recorded_at && vs[i - 1].recorded_at && vs[i].recorded_at < vs[i - 1].recorded_at) p.push(`${TABS.offers} ${vs[i].offer_version_id}: recorded before its predecessor`);
  }

  // Responsibilities.
  const resp = new Map();
  const respKeys = new Set();
  for (const r of tabs.responsibilities ?? []) {
    const at = `${TABS.responsibilities} ${r.responsibility_id ?? '?'}`;
    markup(r, at);
    if (!ID.responsibility.test(r.responsibility_id ?? '')) p.push(`${at}: responsibility_id must be orp_<slug>`);
    if (!versions.has(r.offer_version_id)) p.push(`${at}: offer_version_id ${r.offer_version_id} is not an offer version`);
    for (const k of ['activity', 'party_role', 'inclusion_status']) vocab(r, k, at);
    vocab(r, 'commitment_kind', at, { required: false });
    const key = `${r.offer_version_id}|${r.activity}|${r.party_role}`;
    if (respKeys.has(key)) p.push(`${at}: ${r.activity} by ${r.party_role} is already a row of ${r.offer_version_id}`);
    respKeys.add(key);
    if (r.party_ref !== null) {
      const pr = /^([a-z_]+):(.+)$/.exec(r.party_ref);
      if (!pr || !PROVIDER_REF_KINDS.includes(pr[1])) p.push(`${at}: party_ref must be a provider reference or empty`);
      else if (refs && pr[1] === 'other_provider' && !refs.otherProviders?.has(pr[2])) p.push(`${at}: party_ref ${r.party_ref} is not a published Other Robots provider`);
      else if (refs && pr[1] === 'integrator' && !refs.integrators?.has(pr[2])) p.push(`${at}: party_ref ${r.party_ref} is not an Integrators provider`);
      else if (pr[1] === 'organisation_url' && !safeUrl(pr[2])) p.push(`${at}: party_ref organisation_url must be https`);
    }
    if (r.commitment_kind !== null && r.commitment_value === null && !nonEmpty(r.commitment_conditions)) p.push(`${at}: a commitment needs its value or its conditions`);
    if (r.commitment_kind === null && (r.commitment_value !== null || r.commitment_unit !== null)) p.push(`${at}: commitment_value and commitment_unit need commitment_kind`);
    if (r.commitment_value !== null && !nonEmpty(r.commitment_unit)) p.push(`${at}: commitment_value needs commitment_unit`);
    if (r.inclusion_status === 'unknown' && r.party_role !== 'unknown' && r.party_role !== null) { /* a role may be known while inclusion is not */ }
    resp.set(r.responsibility_id, r);
  }

  // Charges.
  const charges = new Map();
  const covered = new Map();
  for (const c of tabs.charges ?? []) {
    const at = `${TABS.charges} ${c.charge_id ?? '?'}`;
    markup(c, at);
    if (!ID.charge.test(c.charge_id ?? '')) p.push(`${at}: charge_id must be och_<slug>`);
    if (!versions.has(c.offer_version_id)) p.push(`${at}: offer_version_id ${c.offer_version_id} is not an offer version`);
    for (const k of ['charge_kind', 'price_status', 'billing_unit', 'tax_basis']) vocab(c, k, at);
    vocab(c, 'billing_period', at, { required: false }); // empty: not established
    if (!nonEmpty(c.description)) p.push(`${at}: description is required`);
    const priced = ['fixed', 'from', 'range'].includes(c.price_status);
    if (priced && c.amount === null) p.push(`${at}: price_status ${c.price_status} needs amount`);
    if (!priced && (c.amount !== null || c.amount_max !== null)) p.push(`${at}: price_status ${c.price_status} has no amount (an unknown price is never a number)`);
    if (c.price_status === 'range' && !(c.amount_max !== null && c.amount !== null && c.amount_max > c.amount)) p.push(`${at}: a range needs amount_max above amount`);
    if (c.price_status !== 'range' && c.amount_max !== null) p.push(`${at}: amount_max belongs to a range`);
    for (const k of ['amount', 'amount_max', 'minimum_charge_amount', 'included_quantity', 'minimum_billable_quantity']) if (c[k] !== null && c[k] < 0) p.push(`${at}: ${k} cannot be negative`);
    const money = c.amount !== null || c.minimum_charge_amount !== null;
    if (money && c.currency === null) p.push(`${at}: an amount needs its ISO 4217 currency as the source states it`);
    // A currency may be stated without an amount (a lease in USD whose rent is order-specific).
    if (c.currency !== null && !/^[A-Z]{3}$/.test(c.currency)) p.push(`${at}: currency must be an ISO 4217 code`);
    if (priced && c.billing_unit === 'not_established' && c.billing_period !== 'one_time') p.push(`${at}: a priced charge needs its billing unit unless it is one time`);
    if (c.billing_unit === 'not_established' && nonEmpty(c.unit_definition)) { /* a definition of an unestablished unit is allowed as a note */ }
    if (['accepted_inspection', 'accepted_output'].includes(c.billing_unit) && !nonEmpty(c.unit_definition)) p.push(`${at}: ${c.billing_unit} needs unit_definition (what counts as accepted)`);
    if (c.charge_kind === 'refundable_deposit' && c.refundable !== true) p.push(`${at}: a refundable_deposit has refundable true`);
    if (c.refundable === true && !nonEmpty(c.refund_conditions) && c.charge_kind !== 'refundable_deposit') p.push(`${at}: refundable needs refund_conditions`);
    if (c.covers_responsibility_ids === null) p.push(`${at}: covers_responsibility_ids is required ([] when none)`);
    for (const id of c.covers_responsibility_ids ?? []) {
      const r = resp.get(id);
      if (!r) { p.push(`${at}: covers unknown responsibility ${id}`); continue; }
      if (r.offer_version_id !== c.offer_version_id) p.push(`${at}: covers ${id} of another version (${r.offer_version_id})`);
      if (r.inclusion_status === 'included') {
        if (covered.has(id)) p.push(`${at}: included responsibility ${id} is already paid by ${covered.get(id)}; an included activity is not counted twice`);
        covered.set(id, c.charge_id);
      }
    }
    charges.set(c.charge_id, c);
  }

  // Evidence.
  const evidence = new Map((tabs.evidence ?? []).map((e) => [e.evidence_id, e]));
  const cited = new Map();
  for (const e of tabs.evidence ?? []) {
    const at = `${TABS.evidence} ${e.evidence_id ?? '?'}`;
    markup(e, at);
    if (!ID.evidence.test(e.evidence_id ?? '')) p.push(`${at}: evidence_id must be oev_<slug>`);
    const v = versions.get(e.offer_version_id);
    if (!v) p.push(`${at}: offer_version_id ${e.offer_version_id} is not an offer version`);
    for (const k of ['subject_type', 'support_relation', 'source_role', 'evidence_kind']) vocab(e, k, at);
    for (const k of ['claim_text', 'source_url', 'source_publisher', 'checked_at', 'claim_scope']) if (!nonEmpty(e[k])) p.push(`${at}: ${k} is required`);
    if (e.source_url && !safeUrl(e.source_url)) p.push(`${at}: source_url must be a public https URL`);
    if (e.source_publication_date !== null && !validPartialDate(e.source_publication_date)) p.push(`${at}: source_publication_date must be YYYY, YYYY-MM or YYYY-MM-DD as the source gives it, or empty`);
    for (const k of ['observed_at', 'checked_at']) if (e[k] !== null && !validDay(e[k])) p.push(`${at}: ${k} must be YYYY-MM-DD`);
    for (const k of ['observed_at', 'checked_at', 'source_publication_date']) notFuture(e[k], at, k);
    // Subject in the same version.
    const subj = e.subject_type === 'offer' ? (e.subject_id === e.offer_version_id ? v : null)
      : e.subject_type === 'charge' ? charges.get(e.subject_id) : e.subject_type === 'responsibility' ? resp.get(e.subject_id) : null;
    if (!subj) p.push(`${at}: subject ${e.subject_type} ${e.subject_id} is not a record of ${e.offer_version_id}`);
    else if (e.subject_type !== 'offer' && subj.offer_version_id !== e.offer_version_id) p.push(`${at}: subject ${e.subject_id} belongs to another version`);
    const fields = { offer: HEADERS.offers, charge: HEADERS.charges, responsibility: HEADERS.responsibilities }[e.subject_type] ?? [];
    if (e.field_name !== '*' && !fields.includes(e.field_name)) p.push(`${at}: field_name ${e.field_name} is not a field of a ${e.subject_type} (or *)`);
    if (subj) {
      const k = `${e.subject_type}:${e.subject_id}`;
      if (!cited.has(k)) cited.set(k, new Set());
      cited.get(k).add(e.field_name);
    }
    // A commitment is a promise, never a measurement; a measured result is not a provider claim.
    if (e.subject_type === 'responsibility' && /^commitment_/.test(e.field_name ?? '') && e.evidence_kind === 'measured_result') p.push(`${at}: a commitment is supported by what was promised, not by a measured result`);
    if (e.evidence_kind === 'measured_result' && e.source_role === 'provider') p.push(`${at}: a provider's own figure is a provider_claim, not a measured_result`);
    if (e.related_record_refs === null) p.push(`${at}: related_record_refs is required ([] when none)`);
    for (const r of e.related_record_refs ?? []) {
      const m = /^([a-z_]+):(.+)$/.exec(String(r));
      if (!m || !RELATED_REF_KINDS.includes(m[1])) { p.push(`${at}: related ref ${JSON.stringify(r)} must be ${RELATED_REF_KINDS.map((k) => `${k}:<id>`).join(', ')}`); continue; }
      if (!refs) continue;
      const [, kind, id] = m;
      const ok = kind === 'offer' ? byOffer.has(id) : kind === 'offer_version' ? versions.has(id)
        : kind === 'other_robot_model' ? refs.otherModels?.has(id) : kind === 'other_robot_case' ? refs.otherCases?.has(id)
          : kind === 'other_robot_provider' ? refs.otherProviders?.has(id) : kind === 'humanoid' ? refs.humanoids?.has(Number(id))
            : kind === 'integrator' ? refs.integrators?.has(id) : kind === 'deployment_case' ? refs.deploymentCases?.has(id) : refs.commercialLinks?.has(id);
      if (!ok) p.push(`${at}: related ref ${r} does not resolve`);
    }
    if (e.supersedes_evidence_id !== null) {
      const s = evidence.get(e.supersedes_evidence_id);
      if (!s) p.push(`${at}: supersedes unknown evidence ${e.supersedes_evidence_id}`);
      else if (s.evidence_id === e.evidence_id) p.push(`${at}: supersedes itself`);
      else if (versions.get(s.offer_version_id)?.offer_id !== v?.offer_id) p.push(`${at}: supersedes evidence of another offer`);
    }
  }
  // Supersession cycles.
  for (const e of tabs.evidence ?? []) {
    const seen = new Set([e.evidence_id]);
    let cur = evidence.get(e.supersedes_evidence_id);
    while (cur) {
      if (seen.has(cur.evidence_id)) { p.push(`${TABS.evidence} ${e.evidence_id}: supersession cycle`); break; }
      seen.add(cur.evidence_id);
      cur = evidence.get(cur.supersedes_evidence_id);
    }
  }
  // Every substantive record has a source.
  for (const o of versions.values()) if (!cited.has(`offer:${o.offer_version_id}`)) p.push(`${TABS.offers} ${o.offer_version_id}: no evidence row supports this offer version`);
  for (const c of charges.values()) {
    const f = cited.get(`charge:${c.charge_id}`);
    if (!f) p.push(`${TABS.charges} ${c.charge_id}: no evidence row supports this charge`);
    else if (['fixed', 'from', 'range'].includes(c.price_status) && !f.has('*') && !f.has('amount')) p.push(`${TABS.charges} ${c.charge_id}: its amount has no evidence (field amount or *)`);
  }
  for (const r of resp.values()) {
    const f = cited.get(`responsibility:${r.responsibility_id}`);
    if (r.inclusion_status !== 'unknown' && !f) p.push(`${TABS.responsibilities} ${r.responsibility_id}: no evidence row supports this responsibility`);
    if (r.commitment_kind !== null && !(f && (f.has('*') || [...f].some((k) => k.startsWith('commitment_'))))) p.push(`${TABS.responsibilities} ${r.responsibility_id}: its commitment has no evidence`);
  }
  for (const c of charges.values()) if (c.price_status === 'not_disclosed') {
    const ok = (tabs.evidence ?? []).some((e) => e.subject_type === 'charge' && e.subject_id === c.charge_id && e.evidence_kind === 'research_observation');
    if (!ok) p.push(`${TABS.charges} ${c.charge_id}: not_disclosed needs a research_observation stating which sources were read`);
  }
  return p;
}

// ---- Public projection: every non-draft version with its children, in a stable order.
export const SNAPSHOT_KEYS = Object.freeze(['offers', 'charges', 'responsibilities', 'evidence']);
const byKey = (k) => (a, b) => String(a[k]).localeCompare(String(b[k]));
const versionOrder = (a, b) => String(a.offer_id).localeCompare(String(b.offer_id)) || Number(ID.version.exec(a.offer_version_id)?.[2]) - Number(ID.version.exec(b.offer_version_id)?.[2]);
export function publicOffers(tabs) {
  const offers = (tabs.offers ?? []).filter((o) => o.review_state !== 'draft').sort(versionOrder);
  const live = new Set(offers.map((o) => o.offer_version_id));
  const keep = (k) => (tabs[k] ?? []).filter((r) => live.has(r.offer_version_id)).sort(byKey(ID_FIELD[k]));
  return { offers, charges: keep('charges'), responsibilities: keep('responsibilities'), evidence: keep('evidence') };
}
export function buildSnapshotWithHash(tabs, { exportedAt, contentSha256, source = null }) {
  const pub = publicOffers(tabs);
  return {
    title: 'Commercial offers atlas',
    note: 'Reviewed research of the four optional master tabs (contract 1.0.0, server/src/offers/contract.js): non-draft versions only, with their charges, responsibilities and evidence. Records are what their sources state, not quotations, availability or recommendations; unknown values are null, never zero. Generated by tools/export-offers.mjs; never edited by hand.',
    contract_version: CONTRACT_VERSION,
    exported_at: exportedAt,
    source: source ?? { kind: 'native master tabs', tabs: Object.values(TABS) },
    content_sha256: contentSha256,
    counts: Object.fromEntries(SNAPSHOT_KEYS.map((k) => [k, pub[k].length])),
    ...pub,
  };
}
export const snapshotContent = (snap) => Object.fromEntries(SNAPSHOT_KEYS.map((k) => [k, snap[k]]));
export const tabsFromSnapshot = (snap) => Object.fromEntries(SNAPSHOT_KEYS.map((k) => [k, snap[k]]));
export function snapshotShapeProblems(snap, opts = {}) {
  if (!snap || snap.contract_version !== CONTRACT_VERSION || SNAPSHOT_KEYS.some((k) => !Array.isArray(snap[k]))) return [`snapshot shape is not contract ${CONTRACT_VERSION}`];
  if (Number.isNaN(Date.parse(snap.exported_at))) return ['exported_at is not a date'];
  const problems = [];
  for (const k of SNAPSHOT_KEYS) for (const r of snap[k]) if (Object.keys(r).join('|') !== HEADERS[k].join('|')) { problems.push(`${k} ${r[ID_FIELD[k]] ?? '?'}: fields differ from the contract`); break; }
  if (snap.offers.some((o) => o.review_state === 'draft')) problems.push('a draft version reached the snapshot');
  problems.push(...offersProblems(tabsFromSnapshot(snap), { ...opts, exportedAt: snap.exported_at }));
  const again = buildSnapshotWithHash(tabsFromSnapshot(snap), { exportedAt: snap.exported_at, contentSha256: snap.content_sha256, source: snap.source });
  if (!/^[a-f0-9]{64}$/.test(snap.content_sha256 ?? '') || JSON.stringify(again) !== JSON.stringify(snap)) problems.push('snapshot differs from the one its own records produce (hand edits, extra fields or a stale hash)');
  return problems;
}

// Versions already published stay as they were: a later export may only stamp first_published_at (empty -> time),
// update last_checked_at / review_due_at, move reviewed -> published, and add evidence rows. Anything else is a new
// version. Earlier versions are never removed.
export const MUTABLE_VERSION_FIELDS = Object.freeze(['first_published_at', 'last_checked_at', 'review_due_at', 'review_state']);
export function immutabilityProblems(previous, next) {
  if (!previous) return [];
  const p = [];
  const now = new Map(next.offers.map((o) => [o.offer_version_id, o]));
  for (const o of previous.offers) {
    const n = now.get(o.offer_version_id);
    if (!n) { p.push(`${o.offer_version_id}: a published version was removed (earlier versions are kept)`); continue; }
    for (const k of HEADERS.offers) {
      if (MUTABLE_VERSION_FIELDS.includes(k)) continue;
      if (JSON.stringify(o[k]) !== JSON.stringify(n[k])) p.push(`${o.offer_version_id}: ${k} changed; record a new version instead`);
    }
    if (o.first_published_at && o.first_published_at !== n.first_published_at) p.push(`${o.offer_version_id}: first_published_at cannot change once stamped`);
    if (o.review_state === 'published' && n.review_state !== 'published') p.push(`${o.offer_version_id}: review_state cannot go back from published`);
  }
  for (const k of ['charges', 'responsibilities', 'evidence']) {
    const nowRows = new Map(next[k].map((r) => [r[ID_FIELD[k]], r]));
    for (const r of previous[k]) {
      const n = nowRows.get(r[ID_FIELD[k]]);
      if (!n) p.push(`${k} ${r[ID_FIELD[k]]}: removed from a published version`);
      else if (JSON.stringify(n) !== JSON.stringify(r) && !(k === 'evidence' && JSON.stringify({ ...n, checked_at: null }) === JSON.stringify({ ...r, checked_at: null }))) p.push(`${k} ${r[ID_FIELD[k]]}: changed in a published version`);
    }
    if (k !== 'evidence') {
      const old = new Set(previous.offers.map((o) => o.offer_version_id));
      for (const r of next[k]) if (old.has(r.offer_version_id) && !previous[k].some((x) => x[ID_FIELD[k]] === r[ID_FIELD[k]])) p.push(`${k} ${r[ID_FIELD[k]]}: added to the existing version ${r.offer_version_id}`);
    }
  }
  return p;
}
