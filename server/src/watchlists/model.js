// Watchlists and relevant change summaries (WH-WATCHLISTS-20261207): the pure model, shared by the HTTP routes, MCP and
// the tests. No database access here: the service (server/src/watchlists/service.js) loads the deployment history model
// (server/src/deployments/history.js), the public relations graph and the review ledger, and passes them in.
//
// Contract (ops/watchlists/README.md):
// - A watchlist follows criteria grounded in current stable identities and public fields: a company (relations graph
//   company id: catalogue maker or Deployments organisation), a catalogue robot model (catalogue id; only records the
//   relations graph links at model level), a Deployments case (deployment_id), a sector, a task category and a
//   deployment country, each as recorded in the public Deployments values. Nothing else is accepted: an unknown type,
//   a region instead of a country or a value that does not exist is refused, never broadened.
// - match "any": a change matches when at least one criterion matches; "all": when every criterion matches. A criterion
//   matches a milestone when one of its records satisfies it (all records of a milestone belong to one case).
// - Summary coverage: reviewed Deployments case history milestones (the Deployment Updates tab), benchmark evidence
//   milestones, reviewed software events and commercial offer versions. Other catalogue categories have no versioned
//   change stream yet and are never reported as tracked.
// - Matching reads only public values and identities, so it is the same for every account; what an item shows follows
//   the reader's catalogue access (full or public), and a public item never holds a paid value.
// - New since review: a product update the server's review ledger has sequenced after the list's review boundary.
//   Historical backfill is never new. Reading never moves the boundary; only an explicit review with a server-issued
//   token does, and only up to that token.

import { CHANGE_TYPE_LABELS, ORIGIN_LABELS, sourceInterval, sourcePeriods } from '../deployments/history.js';
import { CHANGE_CLASSES, CHANGE_KINDS, fingerprint, servedMilestones } from '../benchmarks/events.js';
import { deploymentCountries, sourcePeriod } from '../public/status.js';
import { caseSlug } from '../public/cases.js';
import { SITE } from './impact.js';
import { offerEntries, offerItemOf, offerTargets } from './offer-events.js';
import { softwareEntries, softwareItemOf } from './software-events.js';

// Families of criteria: Deployments criteria match Deployments case history milestones; benchmark criteria (WH-EVAL3)
// match published benchmark evidence milestones; a software profile (WH-AGENTS P2) matches its reviewed software events and
// a commercial offer its published versions. A criterion never matches another family, so "all" across families is refused
// rather than silently matching nothing.
export const DEPLOYMENT_CRITERIA = Object.freeze(['company', 'robot', 'deployment', 'sector', 'task_category', 'country']);
export const BENCHMARK_CRITERIA = Object.freeze(['benchmark', 'benchmark_protocol', 'evaluated_configuration', 'evaluation_task']);
export const CRITERION_TYPES = Object.freeze([...DEPLOYMENT_CRITERIA, ...BENCHMARK_CRITERIA, 'software_profile', 'commercial_offer']);
export const CRITERION_LABELS = Object.freeze({ company: 'Company', robot: 'Robot model', deployment: 'Deployment case', sector: 'Sector', task_category: 'Task category', country: 'Deployment country', benchmark: 'Benchmark', benchmark_protocol: 'Benchmark protocol', evaluated_configuration: 'Evaluated configuration', evaluation_task: 'Benchmark task', software_profile: 'Software or agent capability', commercial_offer: 'Commercial offer' });
const familyOf = (type) => (BENCHMARK_CRITERIA.includes(type) ? 'benchmark' : type === 'software_profile' ? 'software' : type === 'commercial_offer' ? 'offer' : 'deployment');
// The published source each family needs beyond Deployments: its flag in the targets and its bounded 503.
const SOURCES = Object.freeze({
  benchmark: { flag: 'evidence', code: 'benchmark_evidence_unavailable', name: 'Benchmark evidence' },
  software: { flag: 'software', code: 'software_events_unavailable', name: 'Software events' },
  offer: { flag: 'offers', code: 'commercial_offers_unavailable', name: 'Commercial offers' },
});
// The families a (possibly unvalidated) list of criteria refers to, so only the sources it needs are read.
export const familiesOf = (criteria) => new Set((Array.isArray(criteria) ? criteria : []).map((c) => familyOf(c?.type)));
// The first source these criteria need that could not be read, or null.
export function missingSource(criteria, targets) {
  for (const f of familiesOf(criteria)) if (SOURCES[f] && !targets[SOURCES[f].flag]) return SOURCES[f];
  return null;
}
export const MATCH_MODES = Object.freeze(['any', 'all']);
export const LIMITS = Object.freeze({ lists: 20, criteria: 25, name: 80, page: { min: 1, max: 50, fallback: 20 }, targets: 50 });
export { SITE };

export const COVERAGE = Object.freeze({
  source: 'deployment-updates',
  sources: ['deployment-updates', 'benchmark-evidence-events', 'software-decision-events', 'commercial-offer-changes'],
  tracked: 'Reviewed milestones of Deployments case histories (new evidence, stage changes, new tasks or expansions, corroboration, reported results, catalogue corrections and reported pauses or closures), published benchmark evidence milestones of the Robotics Evaluation Atlas and its evaluated configurations (new coverage, measured changes within one protocol, configuration and task, corrections, revisions and withdrawals), reviewed software, interface and capability events of software profiles, and the recorded versions of commercial offers (new terms, withdrawals).',
  not_tracked: 'Changes to robot, company, component, integrator, dataset, report and news pages are not tracked here yet. Deployments records without a reviewed history milestone, benchmark text that changes no published record, and software profile edits without a reviewed event are not tracked either.',
  scope_note: 'A summary covers what whyhumanoid has published. It does not claim that nothing else happened in the industry. Benchmark results are reported by their sources, not replicated; a change is never a ranking, a cause or proof that a robot is ready. A change can reopen a conclusion of your assessment; it never approves one.',
});

const REGION = /^(europe|europa|european union|eu|ue|asia|africa|áfrica|oceania|oceanía|america|américa|americas|north america|norteamérica|norteamerica|south america|sudamérica|sudamerica|latin america|latinoamérica|latinoamerica|emea|apac|worldwide|global|middle east)$/i;
const CONTROL = /[\u0000-\u001f\u007f<>]/;
const str = (v) => (v === undefined || v === null ? '' : String(v).trim());
const human = (v) => str(v).toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ');

export class WatchInputError extends Error {
  constructor(code, detail, status = 400) {
    super(code);
    this.code = code;
    this.detail = detail;
    this.status = status;
  }
}
const fail = (code, detail, status) => { throw new WatchInputError(code, detail, status); };

// ---- Targets: what can be followed, from public values only ----------------------------------------------------------

// graph: the public ('preview') relations graph, or null. records: the public Deployments rows (DEPLOYMENTS_PUBLIC).
// Returns the identity index used to validate criteria, offer choices and explain matches.
// software: readSoftwareSource (software-events.js) or null. offers: the offer index of the published snapshot, or null.
export function buildTargets({ graph = null, records = [], events = null, software = null, offers = null } = {}) {
  const byRecord = new Map();
  for (const r of graph?.records ?? []) if (r?.record_id) byRecord.set(String(r.record_id), r);
  const companies = new Map();
  for (const c of graph?.companies ?? []) companies.set(String(c.id), { id: String(c.id), name: str(c.name) || String(c.id), identity: c.identity ?? null });
  const robots = new Map();
  for (const r of graph?.robots ?? []) robots.set(String(r.id), { id: String(r.id), name: [str(r.Lab), str(r.Robot)].filter(Boolean).join(' '), slug: r.slug ?? null, maker: r.maker ?? null });
  const cases = new Map();
  const sectors = new Map();
  const tasks = new Map();
  const countries = new Map();
  const add = (map, value) => { const v = str(value); if (!v) return; const k = human(v); if (!map.has(k)) map.set(k, { id: v, name: v.replace(/_/g, ' ') }); };
  for (const r of records ?? []) {
    const dep = str(r.deployment_id);
    if (dep && !cases.has(dep)) cases.set(dep, { id: dep, name: caseName([r]), url: caseUrl(dep) });
    add(sectors, r.sector);
    add(tasks, r.task_category);
    for (const c of deploymentCountries(r.country).countries) add(countries, c);
  }
  // Benchmark identities: from the published evidence-events catalogue only (ids, never names or substrings).
  const cat = events?.catalogue ?? {};
  const benchmarks = new Map(Object.entries(cat.benchmarks ?? {}).map(([id, b]) => [id, { id, name: b.name, url: `${SITE}/benchmarks/` }]));
  const protocols = new Map(Object.entries(cat.protocols ?? {}).map(([id, p]) => [id, { id, name: p.name }]));
  const configurations = new Map(Object.entries(cat.configurations ?? {}).map(([id, c]) => [id, { id, name: `${c.name} (${cat.protocols?.[c.protocol_id]?.name ?? c.protocol_id})` }]));
  const evalTasks = new Map(Object.entries(cat.tasks ?? {}).map(([id, t]) => [id, { id, name: `${cat.benchmarks?.[t.benchmark_id]?.name ?? t.benchmark_id}: ${t.task || 'all tasks'}` }]));
  return { graph: Boolean(graph), evidence: Boolean(events), software: Boolean(software), offers: Boolean(offers), byRecord, companies, robots, cases, sectors, tasks, countries, benchmarks, protocols, configurations, evalTasks, softwareProfiles: software?.profiles ?? new Map(), commercialOffers: offerTargets(offers) };
}

// The benchmark evidence milestones as watch entries: served view only (withdrawn values already removed). Baseline
// milestones are history (origin historical_backfill for the shared rules); a product update counts only once sealed.
export function benchmarkEntries(eventsFile) {
  if (!eventsFile) return [];
  return servedMilestones(eventsFile).map((m) => ({
    kind: 'benchmark',
    update_id: m.event_id,
    deployment_id: null,
    benchmark_id: m.benchmark_id,
    origin: m.origin === 'historical_baseline' ? 'historical_backfill' : 'product_update',
    first_published_at: m.first_published_at ?? null,
    source_publication_dates: m.source_publication_dates ?? [],
    source_periods: sourcePeriods(m.source_publication_dates),
    source_interval: sourceInterval(m.source_publication_dates),
    milestone: m,
    benchmark_name: eventsFile.catalogue?.benchmarks?.[m.benchmark_id]?.name ?? m.benchmark_id,
  }));
}
// Deployments history model plus the other sources' entries: one list for matching, windows and the review ledger.
export function combineModels(model, eventsFile, { software = null, offers = null } = {}) {
  return { ...model, entries: [...model.entries, ...benchmarkEntries(eventsFile), ...softwareEntries(software), ...offerEntries(offers)] };
}
// The published state the history cursors are bound to: every source read for this request together.
export function combinedSnapshot(snapshot, eventsFile, { software = null, offers = null } = {}) {
  const more = software || offers ? `|x:${fingerprint([software?.state ?? null, offers?.snap.content_sha256 ?? null])}` : '';
  return `${String(snapshot ?? '').slice(0, 150)}|be:${eventsFile ? fingerprint(eventsFile.state ?? null) : 'none'}${more}`;
}

export const caseUrl = (dep) => `${SITE}/deployments/${caseSlug(dep)}/`;
function caseName(records) {
  const r = records[0] ?? {};
  const org = str(r.organization_name);
  const robot = [str(r.manufacturer), str(r.robot_model)].filter((x) => x && !/^not disclosed$/i.test(x)).join(' ');
  return [org, robot].filter(Boolean).join(' · ') || str(r.deployment_id);
}

const TARGET_MAP = { company: 'companies', robot: 'robots', deployment: 'cases', sector: 'sectors', task_category: 'tasks', country: 'countries', benchmark: 'benchmarks', benchmark_protocol: 'protocols', evaluated_configuration: 'configurations', evaluation_task: 'evalTasks', software_profile: 'softwareProfiles', commercial_offer: 'commercialOffers' };
const needSource = (type, targets) => { const s = missingSource([{ type }], targets); if (s) fail(s.code, `${s.name} cannot be read right now; try again later.`, 503); };
const keyOf = (type, value) => (['sector', 'task_category', 'country'].includes(type) ? human(value) : str(value));

// Choices for a picker: at most LIMITS.targets, filtered by a case-insensitive substring of the name or id.
export function findTargets(targets, { type, q = '' } = {}) {
  if (!CRITERION_TYPES.includes(type)) fail('unsupported_predicate', `type must be one of ${CRITERION_TYPES.join(', ')}`);
  const query = str(q).toLowerCase();
  if (query.length > 100) fail('invalid_query', 'q is at most 100 characters');
  if ((type === 'company' || type === 'robot') && !targets.graph) fail('identity_index_unavailable', 'Company and robot identities are not available right now.', 503);
  needSource(type, targets);
  const all = [...targets[TARGET_MAP[type]].values()];
  const hits = all.filter((t) => !query || t.name.toLowerCase().includes(query) || t.id.toLowerCase().includes(query))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return { type, label: CRITERION_LABELS[type], q: query || null, total: hits.length, targets: hits.slice(0, LIMITS.targets).map(({ id, name, url }) => ({ id, name, ...(url ? { url } : {}) })) };
}

// ---- Validation -------------------------------------------------------------------------------------------------------

export function validName(raw) {
  if (typeof raw !== 'string') fail('invalid_name', 'name is required text');
  const name = raw.replace(/\s+/g, ' ').trim();
  if (!name || name.length > LIMITS.name) fail('invalid_name', `name is 1 to ${LIMITS.name} characters`);
  if (CONTROL.test(name)) fail('invalid_name', 'name is plain text without < > or control characters');
  return name;
}
export function validMatch(raw) {
  if (raw === undefined || raw === null) return 'any';
  if (!MATCH_MODES.includes(raw)) fail('invalid_match', 'match is "any" (at least one criterion) or "all" (every criterion)');
  return raw;
}

// criteria: [{ type, value }]. Returns the stored form [{ type, value, label }], sorted and de-duplicated, or throws.
export function validCriteria(raw, targets) {
  if (!Array.isArray(raw) || !raw.length) fail('invalid_criteria', 'criteria is a non-empty list of { type, value }');
  if (raw.length > LIMITS.criteria) fail('invalid_criteria', `at most ${LIMITS.criteria} criteria`);
  const out = new Map();
  raw.forEach((c, i) => {
    if (!c || typeof c !== 'object' || Array.isArray(c)) fail('invalid_criteria', `criteria[${i}] is not an object`);
    const extra = Object.keys(c).filter((k) => !['type', 'value', 'label'].includes(k));
    if (extra.length) fail('invalid_criteria', `criteria[${i}] has unsupported fields: ${extra.join(', ')}`);
    if (!CRITERION_TYPES.includes(c.type)) fail('unsupported_predicate', `criteria[${i}].type "${str(c.type)}" is not supported; use one of ${CRITERION_TYPES.join(', ')}`);
    const value = typeof c.value === 'number' && c.type === 'robot' ? String(c.value) : c.value;
    if (typeof value !== 'string' || !value.trim() || value.length > 200 || CONTROL.test(value)) fail('invalid_criteria', `criteria[${i}].value is required plain text of up to 200 characters`);
    if (c.type === 'country' && REGION.test(value.trim())) fail('unsupported_predicate', `criteria[${i}]: "${value.trim()}" is a region. Watchlists match recorded deployment countries only; add each country instead.`);
    if ((c.type === 'company' || c.type === 'robot') && !targets.graph) fail('identity_index_unavailable', 'Company and robot identities are not available right now.', 503);
    needSource(c.type, targets);
    const target = targets[TARGET_MAP[c.type]].get(keyOf(c.type, value));
    if (!target) fail('unknown_target', `criteria[${i}]: no ${CRITERION_LABELS[c.type].toLowerCase()} "${value.trim()}" in the current catalogue. Use GET /v1/watchlists/targets?type=${c.type} to choose one.`);
    out.set(`${c.type}|${target.id}`, { type: c.type, value: target.id, label: target.name });
  });
  return [...out.values()].sort((a, b) => CRITERION_TYPES.indexOf(a.type) - CRITERION_TYPES.indexOf(b.type) || a.value.localeCompare(b.value));
}

// match "all" needs one change to satisfy every criterion. Changes of different families are different records, and a
// software event or an offer version belongs to exactly one profile or offer, so these combinations could never match and
// are refused.
export function checkCombination(criteria, match) {
  if (match !== 'all') return criteria;
  const families = familiesOf(criteria);
  if (families.size > 1) fail('incompatible_criteria', 'match "all" cannot combine Deployments criteria (company, robot, deployment, sector, task_category, country), benchmark criteria (benchmark, benchmark_protocol, evaluated_configuration, evaluation_task), software_profile and commercial_offer with each other: no single change is both. Use match "any", or separate lists.');
  if (criteria.length > 1 && (families.has('software') || families.has('offer'))) fail('incompatible_criteria', 'match "all" cannot hold two software profiles or two commercial offers: each change belongs to one. Use match "any".');
  return criteria;
}

// ---- Matching ---------------------------------------------------------------------------------------------------------

// Why one criterion matches one milestone: { record_ids, via } or null. records: the milestone's records (public fields
// are all that is read). Company and robot use the relations graph identities, never names or substrings.
function benchmarkMatch(c, entry) {
  const m = entry.milestone;
  switch (c.type) {
    case 'benchmark': return m.benchmark_id === c.value ? { via: 'benchmark', record_ids: [] } : null;
    case 'benchmark_protocol': return m.protocol_ids.includes(c.value) ? { via: 'protocol', record_ids: [] } : null;
    case 'evaluated_configuration': return m.configuration_ids.includes(c.value) ? { via: 'evaluated configuration', record_ids: [] } : null;
    case 'evaluation_task': return m.task_keys.includes(c.value) ? { via: 'benchmark task', record_ids: [] } : null;
    default: return null;
  }
}
function criterionMatch(c, entry, records, targets) {
  if (entry.kind === 'benchmark') return benchmarkMatch(c, entry);
  if (entry.kind === 'software') return c.type === 'software_profile' && entry.profile_id === c.value ? { via: 'software profile', record_ids: [] } : null;
  if (entry.kind === 'offer') return c.type === 'commercial_offer' && entry.offer_id === c.value ? { via: 'commercial offer', record_ids: [] } : null;
  if (familyOf(c.type) !== 'deployment') return null;
  const hit = (via, ids) => (ids.length ? { via, record_ids: ids } : null);
  const ids = (pred) => records.filter(pred).map((r) => str(r.record_id));
  switch (c.type) {
    case 'deployment': return entry.deployment_id === c.value ? { via: 'deployment case', record_ids: records.map((r) => str(r.record_id)) } : null;
    case 'sector': return hit('sector', ids((r) => human(r.sector) === human(c.value)));
    case 'task_category': return hit('task category', ids((r) => human(r.task_category) === human(c.value)));
    case 'country': return hit('deployment country', ids((r) => deploymentCountries(r.country).countries.some((x) => human(x) === human(c.value))));
    case 'company': {
      const maker = ids((r) => targets.byRecord.get(str(r.record_id))?.maker === c.value);
      const org = ids((r) => targets.byRecord.get(str(r.record_id))?.operator === c.value);
      if (maker.length && org.length) return { via: 'maker and organisation', record_ids: [...new Set([...maker, ...org])] };
      return hit('maker', maker) ?? hit('organisation', org);
    }
    case 'robot': return hit('robot model', ids((r) => { const g = targets.byRecord.get(str(r.record_id)); return g?.level === 'model' && String(g.robot) === c.value; }));
    default: return null;
  }
}

// The milestones of a history model that match a list, each once, with every reason (one milestone matched by three
// criteria is one item with three reasons; distinct milestones of one case stay distinct items).
export function matchEntries(model, watchlist, targets) {
  const out = [];
  for (const e of model.entries) {
    const view = model.views.get(e.update_id) ?? { records: [] };
    const reasons = [];
    for (const c of watchlist.criteria) {
      const m = criterionMatch(c, e, view.records, targets);
      if (m) reasons.push({ type: c.type, value: c.value, label: c.label, via: m.via, record_ids: m.record_ids });
    }
    const ok = watchlist.match === 'all' ? reasons.length === watchlist.criteria.length : reasons.length > 0;
    if (ok) out.push({ entry: e, view, reasons });
  }
  return out;
}

// Criteria with no reviewed milestone in the current history (followed, but nothing in the summary can reach them yet).
export function followedWithoutHistory(model, watchlist, targets) {
  return watchlist.criteria.filter((c) => !model.entries.some((e) => criterionMatch(c, e, (model.views.get(e.update_id) ?? { records: [] }).records, targets)))
    .map(({ type, value, label }) => ({ type, value, label }));
}

// ---- Items ------------------------------------------------------------------------------------------------------------

const WHAT = {
  additional_evidence: 'New evidence was recorded for this case.',
  documented_stage_change: 'Sources document a change of stage for this case.',
  new_task_or_expansion: 'Sources report a new task or an expansion.',
  additional_corroboration: 'Another source corroborates earlier evidence.',
  reported_results: 'Sources report results.',
  catalogue_correction: 'Why Humanoid? corrected catalogue records of this case.',
  reported_pause_or_closure: 'Sources report a pause or a closure.',
};
const ACCESS_NOTE = 'The milestone summary, limitations, event date, previous records, correction reason and open questions come with the Deployments data subscription.';

// One benchmark evidence item: public data only (the Atlas is free), the same for every scope.
const BENCHMARK_NOTE = 'Results as reported by their sources, not replicated. A change is not a ranking, a cause, a transfer to another robot or a readiness claim. Progress is not completion; preference is not success.';
function benchmarkItemOf({ entry, reasons }, { seq, reviewedSeq }) {
  const m = entry.milestone;
  return {
    event_id: m.event_id,
    source: 'benchmark-evidence-events',
    benchmark_id: m.benchmark_id,
    benchmark_name: entry.benchmark_name,
    benchmark_url: `${SITE}/benchmarks/`,
    change_class: { id: m.change_class, label: CHANGE_CLASSES[m.change_class] ?? m.change_class },
    changes: m.changes.map((c) => ({ kind: c.kind, label: CHANGE_KINDS[c.kind] ?? c.kind, ...(c.ids ? { ids: c.ids } : {}), ...(c.count !== undefined ? { count: c.count } : {}) })),
    what_changed: m.summary,
    correction: m.change_class === 'correction',
    regressive: m.change_class === 'withdrawal',
    origin: entry.origin,
    origin_label: entry.origin === 'historical_backfill' ? 'Published before benchmark change tracking began (history)' : 'Product update',
    new_since_review: seq !== null && seq > reviewedSeq,
    dates: {
      source_publication_dates: m.source_publication_dates,
      first_published_at: m.first_published_at ?? null,
      first_published_note: entry.origin === 'historical_backfill' ? 'History: published before change tracking began, not a new event.' : m.first_published_at ? 'When Why Humanoid? first published this change (publication receipt).' : 'Not yet published: no publication receipt.',
      detected_at: m.batch?.detected_at ?? null,
    },
    protocol_ids: m.protocol_ids,
    configuration_ids: m.configuration_ids,
    task_keys: m.task_keys,
    observations: m.observations.map(({ fp, ...o }) => o),
    measured_changes: m.measured_changes.map((x) => ({ ...x, before: (({ fp, ...r }) => r)(x.before), after: (({ fp, ...r }) => r)(x.after) })),
    superseded_result_ids: m.superseded_result_ids ?? [],
    evidence_status: BENCHMARK_NOTE,
    matched_because: reasons.map((r) => ({ type: r.type, value: r.value, label: r.label, via: r.via, record_ids: r.record_ids })),
  };
}

// One summary item. scope 'full' adds the subscriber fields; 'public' never reads them (the model holds none).
// today: the day an offer's stated validity is read at.
export function itemOf({ entry, view, reasons }, { scope, seq = null, reviewedSeq = 0, today = null }) {
  if (entry.kind === 'benchmark') return benchmarkItemOf({ entry, reasons }, { seq, reviewedSeq });
  // Software events and offers are public data, the same for every scope.
  if (entry.kind === 'software' || entry.kind === 'offer') {
    const item = entry.kind === 'offer' ? offerItemOf({ entry }, { today }) : softwareItemOf({ entry });
    return { ...item, new_since_review: seq !== null && seq > reviewedSeq, matched_because: reasons.map((r) => ({ type: r.type, value: r.value, label: r.label, via: r.via, record_ids: r.record_ids })) };
  }
  const e = entry;
  const recs = view.records;
  const full = scope === 'full';
  const what = e.change_types.map((t) => WHAT[t]).filter(Boolean);
  const n = e.record_ids.length;
  what.push(`${n} evidence record${n === 1 ? '' : 's'} grouped in this milestone.`);
  return {
    event_id: e.update_id,
    deployment_id: e.deployment_id,
    case_name: caseName(recs.length ? recs : [{ deployment_id: e.deployment_id }]),
    case_url: caseUrl(e.deployment_id),
    change_types: e.change_types.map((t) => ({ id: t, label: CHANGE_TYPE_LABELS[t] ?? t })),
    what_changed: what.join(' '),
    correction: e.change_types.includes('catalogue_correction'),
    regressive: e.change_types.includes('reported_pause_or_closure'),
    origin: e.origin,
    origin_label: ORIGIN_LABELS[e.origin] ?? e.origin,
    new_since_review: seq !== null && seq > reviewedSeq,
    dates: {
      source_publication_dates: e.source_publication_dates,
      first_published_at: e.first_published_at ?? null,
      first_published_note: e.origin === 'historical_backfill' ? 'Historical backfill: recorded when the case history was first reviewed, not a new event.' : e.first_published_at ? 'When Why Humanoid? first published this milestone.' : 'Not yet published by an import.',
      event_date: full ? e.event_date ?? null : null,
      event_date_basis: full ? e.event_date_basis ?? null : null,
      order: e.order ?? null,
    },
    evidence: recs.map((r) => ({
      record_id: str(r.record_id) || null,
      source_title: str(r.source_title) || null,
      source_url: /^https:\/\//.test(str(r.source_url)) ? str(r.source_url) : null,
      source_publisher: str(r.source_publisher) || null,
      publication_date: str(r.publication_date) || null,
      verification_status: str(r.verification_status) || null,
      operational_status: str(r.operational_status) || null,
      ...(full ? { open_questions: str(r.open_questions_notes) || null } : {}),
    })),
    before_after: {
      established: false,
      note: 'This milestone adds or groups evidence records. It does not state the previous values, so no before-and-after transition is shown.',
      ...(full ? { previous_record_ids: e.previous_record_ids ?? [] } : {}),
    },
    ...(full ? {
      summary: e.summary ?? null,
      limitations: e.limitations ?? null,
      supersedes_event_id: e.supersedes_update_id ?? null,
      correction_reason: e.correction_reason ?? null,
    } : { subscriber_detail: ACCESS_NOTE }),
    evidence_status: 'Records are claims as recorded from public sources, not verified facts.',
    matched_because: reasons.map((r) => ({ type: r.type, value: r.value, label: r.label, via: r.via, record_ids: r.record_ids })),
  };
}

// ---- Ordering, windows, cursors and review tokens ----------------------------------------------------------------------

// History order: newest source interval first, undated last, then update_id (total, so pages never overlap).
const histKey = (e) => ({ d: e.source_interval ? 0 : 1, s: e.source_interval?.start ?? '', t: e.source_interval?.end ?? '', id: e.update_id });
export function histCompare(a, b) {
  return a.d - b.d || b.s.localeCompare(a.s) || b.t.localeCompare(a.t) || a.id.localeCompare(b.id);
}

// from/to: YYYY, YYYY-MM or YYYY-MM-DD on source publication dates (history only). A milestone is in the window when
// one of its source dates overlaps it; partial when none lies wholly inside. Undated milestones are only in an
// unbounded window.
export function windowOf({ from, to }, today) {
  const f = str(from);
  const t = str(to);
  const pf = f ? sourcePeriod(f) : null;
  const pt = t ? sourcePeriod(t) : null;
  if ((f && (!pf || !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(f))) || (t && (!pt || !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(t)))) fail('invalid_window', 'from and to are YYYY, YYYY-MM or YYYY-MM-DD');
  if (pf && pt && pf.start > pt.end) fail('invalid_window', 'from is after to');
  return { basis: 'source_publication_date', from: f || null, to: t || null, lo: pf?.start ?? null, hi: pt?.end ?? null, as_of: today };
}
export function inWindow(entry, w) {
  if (!w.lo && !w.hi) return 'in';
  const lo = w.lo ?? '0000-01-01';
  const hi = w.hi ?? '9999-12-31';
  const periods = entry.source_periods ?? [];
  if (periods.some((p) => p.start >= lo && p.end <= hi)) return 'in';
  if (periods.some((p) => p.end >= lo && p.start <= hi)) return 'partial';
  return null;
}

// Cursors and review tokens are signed by the service with a private per-list key (service.js); the model only builds
// and checks their payloads. A payload is accepted only with the exact shape issued here.
const SEQ = (n) => Number.isSafeInteger(n) && n >= 0;
const KEY_TEXT = (v, max) => typeof v === 'string' && v.length <= max;
// cursor payload: { v, r, s } (since_review) or { v, r, f, t, n, k: { d, s, t, id } } (history; n is the snapshot).
export function cursorState({ view, revision, seq, window, snapshot, key }) {
  return view === 'since_review' ? { v: view, r: revision, s: seq } : { v: view, r: revision, f: window.from, t: window.to, n: snapshot ?? null, k: key };
}
const bad = () => fail('invalid_cursor', 'The cursor is not one this server issued for this list, view and window; start again without a cursor.');
// c: the verified payload. Anything not exactly issued for this list, view, window and revision is refused, so a page
// never mixes two matching rules or two catalogue snapshots.
export function checkCursor(c, { view, revision, window, snapshot }) {
  if (!c || typeof c !== 'object' || Array.isArray(c) || c.v !== view || !Number.isSafeInteger(c.r) || c.r < 1) bad();
  const keys = Object.keys(c).sort().join(',');
  if (view === 'since_review') {
    if (keys !== 'r,s,v' || !SEQ(c.s)) bad();
  } else {
    if (keys !== 'f,k,n,r,t,v' || c.f !== window.from || c.t !== window.to || !(c.n === null || KEY_TEXT(c.n, 200))) bad();
    const k = c.k;
    if (!k || typeof k !== 'object' || Array.isArray(k) || Object.keys(k).sort().join(',') !== 'd,id,s,t' || (k.d !== 0 && k.d !== 1)
      || !KEY_TEXT(k.s, 10) || !KEY_TEXT(k.t, 10) || !KEY_TEXT(k.id, 100) || !k.id) bad();
  }
  if (c.r !== revision) fail('watchlist_changed', 'The watchlist criteria changed since this page; start again without a cursor.', 409);
  if (view === 'history' && c.n !== (snapshot ?? null)) fail('snapshot_changed', 'The published history changed since this page; start again without a cursor.', 409);
  return c;
}

// Review token: "wr2.<revision>.<seq>.<signature>", issued only by a since_review page for the sequence of its last
// item. parseReviewToken checks the form; the service checks the signature for this account, list and revision.
// The longest token parseReviewToken accepts (9-digit revision, 15-digit sequence): one bound for every client.
export const REVIEW_TOKEN_MAX = 80;
export function parseReviewToken(raw) {
  const m = /^wr2\.(\d{1,9})\.(\d{1,15})\.([0-9a-f]{32})$/.exec(typeof raw === 'string' ? raw : '');
  if (!m || !SEQ(Number(m[2]))) fail('invalid_review_token', 'review_token is the value returned by a since_review page');
  return { revision: Number(m[1]), seq: Number(m[2]), sig: m[3] };
}

export function pageLimit(raw) {
  const { min, max, fallback } = LIMITS.page;
  if (raw === undefined || raw === null || raw === '') return fallback;
  const n = typeof raw === 'number' ? raw : /^\d+$/.test(String(raw)) ? Number(raw) : NaN;
  if (!Number.isInteger(n) || n < min || n > max) fail('invalid_limit', `limit is an integer from ${min} to ${max}`);
  return n;
}

// ---- The summary ------------------------------------------------------------------------------------------------------

// matched: matchEntries output. seqOf: Map update_id -> ledger sequence (product updates only). watchlist: the stored
// list ({ revision, reviewed_seq, ... }). Returns the response body without the watchlist header.
// The creation baseline: a change whose product publication (its receipt's first_published_at) is not after the list
// was created is history for that list, even when its receipt became visible later (the two-phase Pages-then-seal
// publication). Later publications stay unread whatever the review time. createdAt: epoch seconds.
export function publishedAfterCreation(entry, createdAt) {
  if (createdAt === undefined || createdAt === null) return true;
  const t = Date.parse(entry.first_published_at ?? '');
  return Number.isFinite(t) && t > Number(createdAt) * 1000;
}
// The ledger sequence of a matched change for this list: null when it is history for the list.
export const listSeq = (seqOf, entry, watchlist) => (seqOf.has(entry.update_id) && publishedAfterCreation(entry, watchlist.created_at) ? seqOf.get(entry.update_id) : null);
export function unreadOf(matched, seqOf, watchlist) {
  const reviewed = Number(watchlist.reviewed_seq ?? 0);
  return matched.map((m) => ({ ...m, seq: listSeq(seqOf, m.entry, watchlist) })).filter((m) => m.seq !== null && m.seq > reviewed).sort((a, b) => a.seq - b.seq);
}

export function summarise({ matched, seqOf, watchlist, scope, view, window, limit, cursor, today, snapshot }) {
  const reviewed = Number(watchlist.reviewed_seq ?? 0);
  const unread = unreadOf(matched, seqOf, watchlist);
  let items = [];
  let next = null;
  let token = null;
  let total;
  if (view === 'since_review') {
    total = unread.length;
    const after = cursor ? Number(cursor.s) : 0;
    const rest = unread.filter((m) => m.seq > after);
    const page = rest.slice(0, limit);
    items = page.map((m) => itemOf(m, { scope, seq: m.seq, reviewedSeq: reviewed, today }));
    if (page.length) token = page.at(-1).seq;
    if (rest.length > limit) next = cursorState({ view, revision: watchlist.revision, seq: page.at(-1).seq });
  } else {
    const inside = matched.map((m) => ({ ...m, w: inWindow(m.entry, window), k: histKey(m.entry) })).filter((m) => m.w).sort((a, b) => histCompare(a.k, b.k));
    total = inside.length;
    const rest = cursor ? inside.filter((m) => histCompare(m.k, cursor.k) > 0) : inside;
    const page = rest.slice(0, limit);
    items = page.map((m) => ({ ...itemOf(m, { scope, seq: listSeq(seqOf, m.entry, watchlist), reviewedSeq: reviewed, today }), ...(m.w === 'partial' ? { window_match: 'partial' } : {}) }));
    if (rest.length > limit) next = cursorState({ view, revision: watchlist.revision, window, snapshot, key: page.at(-1).k });
  }
  const span = window.from || window.to ? `source dates ${window.from ?? 'from the earliest'} to ${window.to ?? today}` : `all source dates up to ${today}`;
  const empty = view === 'since_review'
    ? `No matching published changes since your last review (as of ${today}). Earlier matching changes are in the history view.`
    : `No matching published changes in this window (${span}). This covers the sources listed under coverage only; it does not mean nothing happened in the industry.`;
  return {
    view,
    scope,
    window: view === 'history' ? { basis: window.basis, from: window.from, to: window.to, as_of: today } : { basis: 'review_ledger', as_of: today },
    counts: { matched: matched.length, since_review: unread.length, in_view: total },
    items,
    next_cursor: next,
    review_token: view === 'since_review' ? token : null,
    review_token_note: view === 'since_review'
      ? 'Marking reviewed with this token covers the items of this page and earlier pages only. Changes that arrive later, or that are on later pages, stay unread.'
      : 'History pages do not mark anything reviewed. Use the since_review view to review new changes.',
    ...(items.length ? {} : { empty_message: empty }),
  };
}
