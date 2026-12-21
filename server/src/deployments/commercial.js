// Buyer and supplier relationships behind the public Deployments cases (21 Dec 2026): what each side has committed to,
// kept apart from operation and from what changed later. Pure and shared: the exporter, the page and any later API, alert
// or economics consumer read the same contract. Inputs are PUBLIC only: the public case rows, the public programme
// snapshot and reviewed events that each paraphrase a public statement. No paid Deployments field is an input, so none
// can be an output; a site is named only where the public case or its source title already names it.
import { currentStatus, sourcePeriod } from '../public/status.js';
import { statusKey } from '../public/projection.js';
import { STATUS_DETAIL, publicCases } from '../public/cases.js';

export const COMMERCIAL_FILE = 'data/deployments/commercial.json';
export const COMMERCIAL_PATH = '/deployments/buyers/';
export const COMMERCIAL_VERSION = 1;
export const OUTCOME_STAGES = Object.freeze({
  trial: 'Trial reported', operating: 'In use', expanded: 'Use expanded', ended: 'Phase ended',
  paused: 'Paused', planned: 'Planned', unclear: 'Unresolved',
});
export const PRICE_BASES = Object.freeze({
  paid: 'Payment reported', quoted: 'Quoted rate', contract: 'Contract value', estimate: 'Estimate',
  other: 'Other amount', unknown: 'Amount unknown',
});

// One kind per event. A commitment never implies operation, and operation never implies a purchase.
export const EVENT_KINDS = Object.freeze({
  signed_agreement: { axis: 'commitment', label: 'Signed agreement' },
  order: { axis: 'commitment', label: 'Order or supply contract' },
  award: { axis: 'commitment', label: 'Public contract award' },
  purchase_intent: { axis: 'commitment', label: 'Stated intention to buy' },
  letter_of_intent: { axis: 'commitment', label: 'Letter of intent' },
  pilot_agreement: { axis: 'commitment', label: 'Agreement to run a pilot' },
  partnership: { axis: 'commitment', label: 'Partnership, no order stated' },
  pilot: { axis: 'operation', label: 'Pilot or test' },
  operation: { axis: 'operation', label: 'Work reported' },
  repeat_purchase: { axis: 'change', label: 'Repeat purchase' },
  renewal: { axis: 'change', label: 'Renewal' },
  extension: { axis: 'change', label: 'Extension reported' },
  new_task: { axis: 'change', label: 'New task reported' },
  planned_expansion: { axis: 'change', label: 'Expansion planned' },
  closure: { axis: 'change', label: 'Pilot or phase closed' },
  replacement: { axis: 'change', label: 'Robot replaced' },
  uncertainty: { axis: 'open', label: 'Open question' },
});
// Most binding first: which statement heads a relationship. A reading order, not a score.
export const COMMITMENT_ORDER = Object.freeze(['order', 'signed_agreement', 'award', 'purchase_intent', 'letter_of_intent', 'pilot_agreement', 'partnership']);
export const CONTRACT_KINDS = Object.freeze(['order', 'signed_agreement', 'award']);
export const NO_COMMITMENT = Object.freeze({ not_established: 'No order or contract stated', own_operations: 'Manufacturer’s own operations', not_reviewed: 'Commercial terms not reviewed' });
export const QUANTITY_STAGES = Object.freeze({
  contracted: 'Contracted, as stated', deployed: 'In place, as stated', announced: 'Announced', planned: 'Planned', target: 'Target', ceiling: 'Maximum, not an order',
});
// Which quantity stages each kind may carry. This is what keeps a plan, a target or a ceiling out of contracted units.
const PLAN = ['planned', 'target', 'ceiling'];
const STAGES_BY_KIND = Object.freeze({
  order: ['contracted'], signed_agreement: ['contracted', ...PLAN], award: ['contracted', ...PLAN],
  purchase_intent: PLAN, letter_of_intent: PLAN, pilot_agreement: PLAN, partnership: [...PLAN, 'announced'], planned_expansion: PLAN,
  pilot: ['deployed'], operation: ['deployed'], extension: ['deployed', 'announced'], new_task: ['deployed'], closure: ['deployed'], replacement: ['deployed'],
  repeat_purchase: ['contracted'], renewal: ['contracted'], uncertainty: [],
});
export const SPEAKERS = Object.freeze({ customer: 'Buyer or operator', supplier: 'Supplier', partner: 'Partner', media: 'Media', public_authority: 'Public authority' });
export const MODELS = Object.freeze({ raas: 'Robots as a service', purchase: 'Purchase', services_contract: 'Services contract' });
export const ROLES = Object.freeze({
  buyer: 'Buyer or operator', own_operator: 'Manufacturer operating its own robots', supplier: 'Robot supplier', prime_contractor: 'Prime contractor', end_client: 'Client of the site operator',
  investor: 'Also an investor in the supplier', shared_investor: 'Investor in both parties', component_supplier: 'Also supplies the robot maker', platform_partner: 'Platform partner', development_partner: 'Development partner', related_group: 'Same corporate group as the supplier',
});
const VERIFICATION_SPEAKER = Object.freeze({ customer_confirmed: 'customer', vendor_reported: 'supplier', partner_reported: 'partner', media_reported: 'media', regulator_reported: 'public_authority' });

const exact = (v, required, optional = []) => v && typeof v === 'object' && !Array.isArray(v) && required.every((k) => Object.hasOwn(v, k)) && Object.keys(v).every((k) => required.includes(k) || optional.includes(k));
const text = (v, max = 700) => typeof v === 'string' && v.trim() === v && v.length > 0 && v.length <= max && !/[<>\u0000-\u001f—]/.test(v);
const texts = (v) => Array.isArray(v) && v.every((x) => text(x)) && new Set(v).size === v.length;
const httpsUrl = (v) => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password && !/(^|\.)(docs|drive)\.google\.com$/.test(u.hostname); } catch { return false; } };
const day = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '') && sourcePeriod(v) !== null;
const numeric = (v) => v === null || (typeof v === 'number' && Number.isFinite(v) && v > 0);
const QUALIFIERS = ['exact', 'about', 'more_than', 'at_least', 'up_to', 'unspecified'];

// review: tools/commercial-evidence.json. rows: public Deployments rows. programmes: data/deployments/programs.json.
export function reviewProblems(review, rows, programmes) {
  const out = [];
  if (!exact(review, ['version', 'reviewed_on', 'relationships', 'supplier_statements', 'outcomes']) || review.version !== COMMERCIAL_VERSION || !Array.isArray(review.relationships) || !Array.isArray(review.supplier_statements)) return ['Invalid commercial review'];
  if (!day(review.reviewed_on)) out.push('Invalid review date');
  const cases = new Set(rows.map((r) => r.deployment_id).filter(Boolean));
  const records = new Map(rows.map((r) => [r.record_id, r]));
  const followed = new Set();
  if (!Array.isArray(review.outcomes)) return ['Invalid outcomes'];
  for (const x of review.outcomes) {
    if (!exact(x, ['case_id','stage','after','price_type','price','result','reason','support','sources','checked_on'])
      || !cases.has(x.case_id) || followed.has(x.case_id) || !Object.hasOwn(OUTCOME_STAGES, x.stage)
      || !Object.hasOwn(PRICE_BASES, x.price_type) || !Object.hasOwn(SPEAKERS, x.support)
      || !day(x.checked_on) || x.checked_on > review.reviewed_on || !text(x.after, 450)
      || (x.price_type === 'unknown') !== (x.price === null)
      || [x.price,x.result,x.reason].some(v => v !== null && !text(v, 350))
      || !Array.isArray(x.sources) || !x.sources.length || x.sources.some(s =>
        !exact(s, ['url','publisher','date']) || !httpsUrl(s.url) || !text(s.publisher, 160)
        || (s.date !== null && (!sourcePeriod(s.date) || sourcePeriod(s.date).start > x.checked_on)))) {
      out.push('Invalid follow-up: ' + x?.case_id);
      continue;
    }
    followed.add(x.case_id);
  }
  const programmeById = new Map(programmes.programs.map((p) => [p.program_id, p]));
  const ids = new Set(), eventIds = new Set(), casesSeen = new Map(), programmesSeen = new Set();
  const source = (s, at) => {
    if (!exact(s, ['url', 'publisher', 'title', 'published', 'speaker'], ['customer_quoted']) || !httpsUrl(s.url) || !text(s.publisher, 120) || !text(s.title, 240) || !Object.hasOwn(SPEAKERS, s.speaker) || (s.customer_quoted !== undefined && s.customer_quoted !== true)) out.push(`${at}: invalid source`);
    else if (s.published !== null && (!sourcePeriod(s.published) || sourcePeriod(s.published).start > review.reviewed_on)) out.push(`${at}: invalid publication date`);
  };
  for (const r of review.relationships) {
    const at = r?.relationship_id ?? 'relationship';
    if (!exact(r, ['relationship_id', 'buyer', 'supplier', 'case_ids', 'programme_id', 'context', 'parties', 'events', 'gaps', 'next_checks'], ['outside_programme'])) { out.push(`${at}: unexpected fields`); continue; }
    if (!/^cr_[a-z0-9_]+$/.test(at) || ids.has(at)) out.push(`${at}: invalid or repeated id`);
    ids.add(at);
    if (!text(r.buyer, 120) || !text(r.supplier, 120) || !['named_buyer', 'undisclosed_buyer', 'own_operations', 'related_group', 'development_partner'].includes(r.context)) out.push(`${at}: invalid parties or context`);
    if (!texts(r.case_ids) || !r.case_ids.length || r.case_ids.some((id) => !cases.has(id))) { out.push(`${at}: unknown case`); continue; }
    for (const id of r.case_ids) { if (casesSeen.has(id)) out.push(`${at}: ${id} is already in ${casesSeen.get(id)}`); casesSeen.set(id, at); }
    const outside = r.outside_programme ?? [];
    if (!texts(outside) || outside.some(id => !r.case_ids.includes(id)) || (outside.length && !r.programme_id)) { out.push(`${at}: invalid additional case scope`); continue; }
    if (r.programme_id !== null) {
      const p = programmeById.get(r.programme_id);
      if (!p || programmesSeen.has(r.programme_id)) out.push(`${at}: unknown or repeated programme`);
      else if ([...p.case_ids].sort().join() !== r.case_ids.filter(id => !outside.includes(id)).sort().join()) out.push(`${at}: cases differ from ${r.programme_id}`);
      programmesSeen.add(r.programme_id);
    }
    if (!texts(r.gaps) || !r.gaps.length || !texts(r.next_checks) || !r.next_checks.length) out.push(`${at}: gaps and next checks are required`);
    const own = new Set((r.events ?? []).map((e) => e?.event_id));
    if (!Array.isArray(r.parties) || !r.parties.length) out.push(`${at}: parties required`);
    else for (const p of r.parties) {
      if (!exact(p, ['name', 'role', 'basis']) || !text(p.name, 120) || !Object.hasOwn(ROLES, p.role)) { out.push(`${at}: invalid party`); continue; }
      const rec = records.get(p.basis);
      if (!own.has(p.basis) && !(rec && r.case_ids.includes(rec.deployment_id))) out.push(`${at}: ${p.name} has no evidence in this relationship`);
    }
    if (!Array.isArray(r.events)) { out.push(`${at}: events required`); continue; }
    for (const e of r.events) {
      const where = `${at}/${e?.event_id ?? 'event'}`;
      if (!exact(e, ['event_id', 'kind', 'case_ids', 'statement', 'source', 'checked_on'], ['quantities', 'value', 'terms', 'model'])) { out.push(`${where}: unexpected fields`); continue; }
      if (!/^cev_[a-z0-9_]+$/.test(e.event_id) || eventIds.has(e.event_id)) out.push(`${where}: invalid or repeated id`);
      eventIds.add(e.event_id);
      if (!Object.hasOwn(EVENT_KINDS, e.kind)) { out.push(`${where}: unknown kind`); continue; }
      if (!texts(e.case_ids) || !e.case_ids.length || e.case_ids.some((id) => !r.case_ids.includes(id))) out.push(`${where}: case outside the relationship`);
      if (!text(e.statement) || !day(e.checked_on) || e.checked_on > review.reviewed_on) out.push(`${where}: invalid statement or check date`);
      source(e.source, where);
      if (['renewal', 'repeat_purchase'].includes(e.kind) && !(e.source?.speaker === 'customer' || e.source?.customer_quoted)) out.push(`${where}: a renewal or repeat purchase needs the buyer's own statement`);
      if (e.model !== undefined && (!Object.hasOwn(MODELS, e.model) || !(EVENT_KINDS[e.kind].axis === 'commitment'))) out.push(`${where}: invalid commercial model`);
      if (e.terms !== undefined && !text(e.terms, 300)) out.push(`${where}: invalid terms`);
      for (const q of e.quantities ?? []) {
        if (!exact(q, ['text', 'number', 'qualifier', 'unit', 'stage']) || !text(q.text, 160) || !numeric(q.number) || !QUALIFIERS.includes(q.qualifier) || q.unit !== 'robots' || !Object.hasOwn(QUANTITY_STAGES, q.stage)) { out.push(`${where}: invalid quantity`); continue; }
        if (!STAGES_BY_KIND[e.kind].includes(q.stage)) out.push(`${where}: a quantity of ${e.kind} cannot be ${q.stage}`);
        if (q.qualifier === 'up_to' && q.stage !== 'ceiling') out.push(`${where}: an "up to" quantity is a ceiling`);
      }
      if (e.value !== undefined && (!exact(e.value, ['text', 'amount', 'currency', 'basis']) || !text(e.value.text, 200) || !numeric(e.value.amount) || !/^[A-Z]{3}$/.test(e.value.currency) || !['stated_contract_value', 'supplier_estimate'].includes(e.value.basis) || !CONTRACT_KINDS.includes(e.kind))) out.push(`${where}: invalid value`);
    }
  }
  for (const p of programmes.programs) if (!programmesSeen.has(p.program_id)) out.push(`${p.program_id}: programme without a commercial record`);
  for (const s of review.supplier_statements) {
    if (!exact(s, ['statement_id', 'supplier', 'statement', 'limitation', 'source', 'checked_on']) || !/^css_[a-z0-9_]+$/.test(s.statement_id) || !text(s.supplier, 120) || !text(s.statement) || !text(s.limitation) || !day(s.checked_on)) { out.push('Invalid supplier statement'); continue; }
    source(s.source, s.statement_id);
  }
  return out;
}

const start = (d) => sourcePeriod(d)?.start ?? '';
const byDate = (a, b) => start(a.source.published).localeCompare(start(b.source.published));
const commitmentOf = (events) => events.filter((e) => EVENT_KINDS[e.kind].axis === 'commitment')
  .sort((a, b) => COMMITMENT_ORDER.indexOf(a.kind) - COMMITMENT_ORDER.indexOf(b.kind) || byDate(b, a))[0] ?? null;
const recordEvidence = (r) => ({ kind: 'catalogue_record', id: r.record_id, case_id: r.deployment_id, status: r.operational_status, label: STATUS_DETAIL[r.operational_status] ?? 'Status not established', speaker: VERIFICATION_SPEAKER[r.verification_status] ?? null, published: r.publication_date ?? null, publisher: r.source_publisher ?? null, url: /^https?:\/\/\S+$/.test(r.source_url ?? '') ? r.source_url : null });
const STATUS_ORDER = ['operational', 'pilot', 'testing', 'planned'];
// The buyer's own most advanced public report, then the most recent. An old customer confirmation is shown next to the
// latest report, never merged with it.
export function strongestCustomerEvidence(records) {
  return records.filter((r) => r.verification_status === 'customer_confirmed' && STATUS_ORDER.includes(r.operational_status))
    .sort((a, b) => STATUS_ORDER.indexOf(a.operational_status) - STATUS_ORDER.indexOf(b.operational_status) || start(b.publication_date).localeCompare(start(a.publication_date)) || a.record_id.localeCompare(b.record_id)).map(recordEvidence)[0] ?? null;
}
function latestReport(records, events) {
  const xs = records.filter((r) => start(r.publication_date));
  const rec = xs.length ? recordEvidence(currentStatus(xs, (r) => statusKey(r.operational_status)).record) : null;
  const ev = [...events].filter((e) => e.kind !== 'uncertainty' && e.source.published).sort(byDate).at(-1);
  if (ev && (!rec || start(ev.source.published) > sourcePeriod(rec.published).end)) return { kind: 'reviewed_event', id: ev.event_id, case_id: ev.case_ids.length === 1 ? ev.case_ids[0] : null, status: null, label: EVENT_KINDS[ev.kind].label, speaker: ev.source.speaker, published: ev.source.published, publisher: ev.source.publisher, url: ev.source.url };
  return rec;
}

export function buildCommercial(review, rows, programmes) {
  const problems = reviewProblems(review, rows, programmes);
  if (problems.length) throw new Error(`Commercial evidence:\n- ${problems.join('\n- ')}`);
  const cases = publicCases(rows);
  const caseById = new Map(cases.map((c) => [c.id, c]));
  const programmeById = new Map(programmes.programs.map((p) => [p.program_id, p]));
  const recordById = new Map(rows.map((r) => [r.record_id, r]));
  const relationships = review.relationships.map((r) => {
    const own = r.case_ids.map((id) => caseById.get(id));
    const records = own.flatMap((c) => c.public_records);
    const events = [...r.events].sort(byDate).map((e) => ({ ...e, axis: EVENT_KINDS[e.kind].axis, model: e.model ?? null, terms: e.terms ?? null, quantities: e.quantities ?? [], value: e.value ?? null }));
    const head = commitmentOf(events);
    return {
      relationship_id: r.relationship_id, buyer: r.buyer, supplier: r.supplier, context: r.context, programme_id: r.programme_id, parties: r.parties,
      commitment: head ? { state: head.kind, event_id: head.event_id, published: head.source.published, speaker: head.source.speaker } : { state: r.context === 'own_operations' ? 'own_operations' : 'not_established', event_id: null, published: null, speaker: null },
      changes: [...new Set(events.filter((e) => e.axis === 'change').map((e) => e.kind))],
      cases: own.map((c) => ({ case_id: c.id, ...(r.outside_programme?.includes(c.id) ? { outside_programme: true } : {}), path: `/deployments/${c.slug}/`, status: c.status.key, status_detail: c.status.detail, status_as_of: c.status.as_of })),
      strongest_customer_evidence: strongestCustomerEvidence(records), latest_report: latestReport(records, r.events),
      events,
      programme_markers: r.programme_id ? programmeById.get(r.programme_id).milestones.map((m) => ({ phase: m.phase, evidence: m.record_ids.map((id) => recordEvidence(recordById.get(id))) })) : [],
      gaps: r.gaps, next_checks: r.next_checks,
    };
  });
  const relByCase = new Map(relationships.flatMap((r) => r.cases.map((c) => [c.case_id, r])));
  const outcomes = new Map(review.outcomes.map(o => [o.case_id, o]));
  const listed = cases.map((c) => {
    const rel = relByCase.get(c.id) ?? null;
    const events = rel?.events.filter((e) => e.case_ids.includes(c.id)) ?? [];
    const head = commitmentOf(events);
    return {
      case_id: c.id, outcome: outcomes.get(c.id) ?? null, path: `/deployments/${c.slug}/`,
      organisations: c.organisations.map((o) => ({ id: o.id, name: o.name, role: o.role })),
      suppliers: [...new Set(c.robots.map((x) => x.manufacturer).filter(Boolean))],
      robots: [...new Set(c.robots.map((x) => x.model).filter(Boolean))],
      countries: c.countries, status: c.status.key, status_detail: c.status.detail, status_as_of: c.status.as_of, reported_by: c.review.key,
      relationship_id: rel?.relationship_id ?? null,
      commitment: head?.kind ?? (!rel ? 'not_reviewed' : rel.context === 'own_operations' ? 'own_operations' : 'not_established'),
      changes: [...new Set(events.filter((e) => e.axis === 'change').map((e) => e.kind))],
    };
  });
  const count = (keys, f) => Object.fromEntries(keys.map((k) => [k, relationships.filter((r) => f(r, k)).length]));
  return {
    version: COMMERCIAL_VERSION, reviewed_on: review.reviewed_on,
    counts: {
      cases: listed.length, followed: outcomes.size, relationships: relationships.length, programmes: programmes.programs.length, cases_reviewed: relByCase.size,
      commitment: count([...COMMITMENT_ORDER, 'own_operations', 'not_established'], (r, k) => r.commitment.state === k),
      changes: count(Object.keys(EVENT_KINDS).filter((k) => EVENT_KINDS[k].axis === 'change'), (r, k) => r.changes.includes(k)),
    },
    relationships, cases: listed, supplier_statements: review.supplier_statements,
  };
}

// The same selection the page offers, for later API, MCP and alert consumers. Unknown values are refused, not ignored.
export function outcomeFlags(o) {
  return o ? [o.result && 'result', o.reason && 'reason', o.support === 'customer' && 'buyer', o.price && 'amount'].filter(Boolean) : [];
}
export function filterCommercial(snapshot, { buyer, supplier, status, commitment, change, stage, price, evidence } = {}) {
  if ((stage !== undefined && !Object.hasOwn(OUTCOME_STAGES,stage)) || (price !== undefined && !Object.hasOwn(PRICE_BASES,price)) || (evidence !== undefined && !['result','reason','buyer','amount'].includes(evidence))) throw new Error('unsupported_commercial_filter');
  const states = [...COMMITMENT_ORDER, ...Object.keys(NO_COMMITMENT)];
  if ((status !== undefined && !['op', 'pilot', 'unc', 'ann'].includes(status)) || (commitment !== undefined && !states.includes(commitment)) || (change !== undefined && EVENT_KINDS[change]?.axis !== 'change')) throw new Error('unsupported_commercial_filter');
  const has = (xs, q) => q === undefined || xs.some((x) => String(x ?? '').toLowerCase().includes(String(q).trim().toLowerCase()));
  const relById = new Map(snapshot.relationships.map((r) => [r.relationship_id, r]));
  const cases = snapshot.cases.filter((c) => {
    const rel = relById.get(c.relationship_id);
    const o = c.outcome;
    if (stage && o?.stage !== stage || price && o?.price_type !== price || evidence && !outcomeFlags(o).includes(evidence)) return false;
    return has([...c.organisations.map((o) => o.name), rel?.buyer], buyer) && has([...c.suppliers, rel?.supplier], supplier) && (status === undefined || c.status === status) && (commitment === undefined || c.commitment === commitment) && (change === undefined || c.changes.includes(change));
  });
  const ids = new Set(cases.map((c) => c.relationship_id));
  return { cases, relationships: snapshot.relationships.filter((r) => ids.has(r.relationship_id)) };
}
