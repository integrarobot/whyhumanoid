// Commercial offers as a watchlist source (WH-AGENTS P2). The events are the ones the published offer service already
// reports (offerChanges, server/src/offers/service.js): one per immutable offer version. Nothing is stored or derived
// beyond the validated public snapshot.
//
// Publication state, never mixed:
// - published: the version has first_published_at (stamped after a verified release). Only these can be new.
// - recorded_only: the research recorded it, but no publication time is known. History, never dated by its record time.
// - unknown: neither time is known.
import { OFFER_STATUS } from '../offers/contract.js';
import { CHANGES_LIMIT, currentVersion, offerChanges, offerGaps, offerPath, validityAt, versionNumber } from '../offers/service.js';
import { sourceInterval, sourcePeriods } from '../deployments/history.js';
import { IMPACT_NOTE, SITE, impactView } from './impact.js';

const GONE = new Set(['withdrawn', 'unavailable']);
const isGone = (v) => GONE.has(v.offer_status);
const PUBLICATION = Object.freeze({
  published: 'Publication time known',
  recorded_only: 'Recorded by the research; publication time not known',
  unknown: 'Neither the recording nor the publication time is known',
});
const publicationOf = (v) => (v.first_published_at ? 'published' : v.recorded_at ? 'recorded_only' : 'unknown');

// Compared fields of two versions, with the decisions each one feeds.
const FIELDS = [
  ['provider_name', 'Provider', ['commercial_route']],
  ['offer_status', 'Offer status', ['commercial_route', 'economics']],
  ['modality', 'Way of buying', ['economics', 'commercial_route']],
  ['task_ref', 'Task', ['technical_fit']],
  ['task_description', 'Task description', ['technical_fit']],
  ['environment', 'Environment', ['technical_fit']],
  ['deliverable', 'Deliverable', ['technical_fit', 'economics']],
  ['acceptance_criteria', 'Acceptance criteria', ['technical_fit', 'economics']],
  ['model_refs', 'Robot models', ['technical_fit']],
  ['model_scope', 'Model scope', ['technical_fit']],
  ['configuration_notes', 'Configuration', ['technical_fit']],
  ['site_requirements', 'Site requirements', ['technical_fit', 'economics']],
  ['customer_inputs', 'What the customer provides', ['responsibilities', 'economics']],
  ['territories', 'Territories', ['commercial_route']],
  ['territory_basis', 'Basis of the territories', ['commercial_route']],
  ['customer_eligibility', 'Customer eligibility', ['commercial_route']],
  ['minimum_term_months', 'Minimum term (months)', ['economics']],
  ['exit_terms', 'Exit terms', ['economics']],
  ['asset_ownership_terms', 'Ownership terms', ['economics']],
  ['valid_from', 'Valid from', ['commercial_route', 'economics']],
  ['valid_to', 'Valid to', ['commercial_route', 'economics']],
  ['limitations', 'Stated limitations', ['technical_fit', 'commercial_route']],
];
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
// Child rows of two versions have different ids by contract, so they are compared without them.
const chargeView = ({ charge_id: _c, offer_version_id: _v, covers_responsibility_ids: _r, ...rest }) => rest;
const responsibilityView = ({ responsibility_id: _r, offer_version_id: _v, ...rest }) => rest;
const onlyIn = (a, b) => { const other = new Set(b.map((x) => JSON.stringify(x))); return a.filter((x) => !other.has(JSON.stringify(x))); };

export function versionDiff(ix, prev, next) {
  const out = FIELDS.filter(([f]) => !same(prev[f], next[f])).map(([field, label, affects]) => ({ field, label, prior: prev[field] ?? null, new: next[field] ?? null, affects }));
  for (const [kind, label, view, affects] of [['charges', 'Supplier charges', chargeView, ['economics']], ['responsibilities', 'Responsibilities', responsibilityView, ['responsibilities', 'economics']]]) {
    const a = (ix[kind].get(prev.offer_version_id) ?? []).map(view);
    const b = (ix[kind].get(next.offer_version_id) ?? []).map(view);
    const prior = onlyIn(a, b);
    const fresh = onlyIn(b, a);
    if (prior.length || fresh.length) out.push({ field: kind, label, prior, new: fresh, affects });
  }
  return out;
}

// The end of an offer reopens the economics and the route. It says nothing about what the robot did, so earlier technical
// evidence is never dropped or downgraded by it.
export function offerImpact(v, prev, changes) {
  if (isGone(v)) {
    return [
      { decision: 'economics', action: 'revisit', reason: 'This offer no longer supports a price or terms. Rerun any economic case that relies on it with a current offer.' },
      { decision: 'commercial_route', action: 'revisit', reason: 'Confirm with the provider what replaces it, or compare other offers for the same task.' },
      { decision: 'technical_fit', action: 'no_change', reason: 'The end of an offer is not evidence about the robot. Earlier technical evidence and earlier versions stay on record.' },
    ];
  }
  if (!prev) return [{ decision: 'commercial_route', action: 'recheck', reason: 'An offer to compare with the ones you have considered. It does not change an earlier conclusion by itself.' }];
  const by = new Map();
  for (const c of changes) for (const d of c.affects) by.set(d, [...(by.get(d) ?? []), c.label]);
  const rows = [...by].map(([decision, labels]) => ({ decision, action: 'revisit', reason: `Changed since the previous version: ${labels.join(', ')}.` }));
  if (!rows.length) return [{ decision: 'commercial_route', action: 'no_change', reason: 'A new version was recorded without a difference in the compared terms.' }];
  if (!by.has('technical_fit')) rows.push({ decision: 'technical_fit', action: 'no_change', reason: 'No technical term of the offer changed. Earlier technical evidence stays on record.' });
  return rows;
}

const sourcesOf = (ix, id) => {
  const out = new Map();
  for (const e of ix.evidence.get(id) ?? []) {
    const k = `${e.source_url}|${e.support_relation}`;
    if (!out.has(k)) out.set(k, { url: e.source_url, publisher: e.source_publisher, published: e.source_publication_date ?? null, checked_at: e.checked_at, relation: e.support_relation, claim: e.claim_text });
  }
  return [...out.values()];
};

// Current offers, as things to follow: exact offer ids only.
export function offerTargets(ix) {
  return new Map([...(ix?.offers.keys() ?? [])].map((id) => { const v = currentVersion(ix, id); return [id, { id, name: `${v.title} (${v.provider_name})`, url: `${SITE}${offerPath(id)}` }]; }));
}

export function offerEntries(ix) {
  if (!ix) return [];
  const changes = [];
  for (let offset = 0; ; offset += CHANGES_LIMIT.max) {
    const page = offerChanges(ix, { basis: 'recorded', limit: CHANGES_LIMIT.max, offset });
    changes.push(...page.changes);
    if (!page.changes.length || changes.length >= page.total) break;
  }
  return changes.map((change) => {
    const dates = [...new Set((ix.evidence.get(change.offer_version_id) ?? []).map((e) => e.source_publication_date).filter(Boolean))].sort();
    return {
      kind: 'offer',
      update_id: change.offer_version_id,
      deployment_id: null,
      offer_id: change.offer_id,
      // Only a known publication may enter the review ledger and count as new.
      origin: change.first_published_at ? 'product_update' : 'recorded_only',
      first_published_at: change.first_published_at ?? null,
      source_publication_dates: dates,
      source_periods: sourcePeriods(dates),
      source_interval: sourceInterval(dates),
      change,
      ix,
    };
  });
}

export function offerItemOf({ entry }, { today }) {
  const { ix, change } = entry;
  const v = ix.versions.get(change.offer_version_id);
  const prev = change.supersedes ? ix.versions.get(change.supersedes) : null;
  const current = currentVersion(ix, v.offer_id);
  const changes = prev ? versionDiff(ix, prev, v) : [];
  const gone = isGone(v);
  const state = publicationOf(v);
  const label = v.offer_status === 'withdrawn' ? 'Offer withdrawn' : gone ? 'Offer no longer available' : prev ? 'New version of the offer' : 'Offer recorded';
  return {
    event_id: v.offer_version_id,
    source: 'commercial-offer-changes',
    offer_id: v.offer_id,
    offer_version_id: v.offer_version_id,
    title: v.title,
    provider_name: v.provider_name,
    url: `${SITE}${offerPath(v.offer_id)}`,
    change: { id: change.change, label },
    what_changed: `${label}: version ${versionNumber(v)}${prev ? `, after version ${versionNumber(prev)}` : ''}.${changes.length ? ` Changed: ${changes.map((c) => c.label).join(', ')}.` : ''}`,
    correction: false,
    regressive: gone,
    offer_status: { id: v.offer_status, label: OFFER_STATUS[v.offer_status] },
    supersedes_event_id: change.supersedes,
    current_version: { event_id: current.offer_version_id, is_this: current === v, offer_status: current.offer_status, offer_status_label: OFFER_STATUS[current.offer_status] },
    validity: { as_of: today, state: validityAt(v, today) },
    origin: entry.origin,
    origin_label: PUBLICATION[state],
    publication: { state, label: PUBLICATION[state] },
    dates: {
      source_publication_dates: entry.source_publication_dates,
      recorded_at: v.recorded_at ?? null,
      last_checked_at: v.last_checked_at ?? null,
      first_published_at: entry.first_published_at,
      first_published_note: state === 'published' ? 'When whyhumanoid first published this version.' : 'No publication time is recorded for this version, so it is history and never counts as new.',
    },
    changes: changes.map(({ affects: _a, ...c }) => c),
    decision_impact: impactView(offerImpact(v, prev, changes)),
    impact_note: IMPACT_NOTE,
    earlier_evidence: 'retained',
    missing_evidence: offerGaps(ix, v),
    next_check: { on: v.review_due_at ?? null, trigger: gone ? 'Ask the provider whether the offer returns or what replaces it before using its price or terms.' : 'Confirm price, terms and availability with the provider before relying on this version.' },
    sources: sourcesOf(ix, v.offer_version_id),
    evidence_status: 'What the cited sources state on the dates given: not a quotation, an availability check or a recommendation.',
  };
}
