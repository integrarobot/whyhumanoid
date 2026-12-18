// Robot task and agent capability decisions (17 Dec 2026): five deterministic, read-only operations shared by HTTP, MCP
// and the CLI. They read the reviewed relation file and the live published records it references (offers, Other Robots,
// software profiles). Strict parameters, exact phrases and ids only. No score, ranking, recommendation or feasibility
// verdict: an unknown stays an unknown with the question that would close it.
import { currentVersion, findOffers, offerChanges, offerGaps, offerSummary, territoryMatch } from '../offers/service.js';
import { COUNTRY_CODES, taskLabel } from '../offers/contract.js';
import { normalizePhrase, taskForPhrase } from '../offers/task-aliases.js';
import { CAPABILITY_ID, EVIDENCE_STAGES, REF, TASK_ID, realDay, refId, refKind } from './contract.js';

// The two long answers are brief by default (brief.js); detail=full returns everything.
export const DETAILS = Object.freeze(['brief', 'full']);
export const OPERATIONS = Object.freeze({
  find_capabilities: { params: ['task', 'interface', 'robot', 'detail'], required: [], summary: 'Documented robot capabilities and agent interfaces, filtered by task, interface or robot.' },
  check_agent_compatibility: { params: ['interface', 'robot'], required: ['interface', 'robot'], summary: 'What is documented for one agent interface on one robot: actions, observations, permission, version and gaps.' },
  get_capability_history: { params: ['capability'], required: ['capability'], summary: 'Dated claims of one capability (baseline history), separate from dated product updates.' },
  assess_task_feasibility: { params: ['task', 'robot', 'territory', 'detail'], required: ['task'], summary: 'Evidence, requirements, offers, gaps, validation and next checks for one task. Never a verdict.' },
  get_relevant_changes: { params: ['since', 'task', 'capability'], required: ['since'], summary: 'Product updates and offer changes published since a date, apart from source dates already in the baseline.' },
});

export class CapabilityInputError extends Error {
  constructor(code, detail) { super(code); this.code = code; this.detail = detail; }
}
const fail = (code, detail) => { throw new CapabilityInputError(code, detail); };

// ---- Parameters.
export function checkParams(op, params) {
  if (typeof op !== 'string' || !Object.hasOwn(OPERATIONS, op)) fail('unsupported_operation', { supported: Object.keys(OPERATIONS) });
  const spec = OPERATIONS[op];
  const given = Object.entries(params ?? {}).filter(([, v]) => v !== undefined);
  const extra = given.map(([k]) => k).filter((k) => !spec.params.includes(k));
  if (extra.length) fail('unsupported_parameter', { parameters: extra, supported: spec.params });
  const bad = given.filter(([, v]) => typeof v !== 'string' || !v.trim() || v.length > 100).map(([k]) => k);
  if (bad.length) fail('invalid_parameter', { parameters: bad, expected: 'text of 1 to 100 characters' });
  const p = Object.fromEntries(given.map(([k, v]) => [k, v.trim()]));
  const missing = spec.required.filter((k) => !Object.hasOwn(p, k));
  if (missing.length) fail('missing_parameter', { parameters: missing });
  if (p.territory !== undefined) { p.territory = p.territory.toUpperCase(); if (!COUNTRY_CODES.has(p.territory)) fail('invalid_parameter', { parameters: ['territory'], expected: 'an ISO 3166-1 alpha-2 country code, e.g. ES' }); }
  if (p.since !== undefined && !realDay(p.since)) fail('invalid_parameter', { parameters: ['since'], expected: 'a real calendar date, YYYY-MM-DD' });
  if (p.detail !== undefined && !DETAILS.includes(p.detail)) fail('invalid_parameter', { parameters: ['detail'], expected: DETAILS.join(' or ') });
  return p;
}

const taskList = (file) => file.tasks.map((t) => ({ id: t.id, label: t.label, label_es: t.label_es }));
// An exact task id or an exact reviewed phrase. A task that Commercial offers knows but this review does not cover says so.
function resolveTask(file, value) {
  const byId = file.tasks.find((t) => t.id === value);
  if (byId) return { task: byId, method: 'task_id' };
  const phrase = normalizePhrase(value);
  const named = file.tasks.find((t) => [t.label, t.label_es, ...t.phrases].some((x) => normalizePhrase(x) === phrase));
  if (named) return { task: named, method: 'reviewed_exact_phrase' };
  const other = taskForPhrase(value);
  const covered = file.tasks.find((t) => t.id === other);
  if (covered) return { task: covered, method: 'reviewed_exact_phrase' };
  if (other) fail('task_not_covered', { task: other, label: taskLabel(other), supported_tasks: taskList(file) });
  return fail(TASK_ID.test(value) ? 'task_not_covered' : 'unsupported_task', { supported_tasks: taskList(file) });
}
function resolveInterface(file, value) {
  const phrase = normalizePhrase(value);
  return file.interfaces.find((i) => i.id === value || (i.software_profile && (i.software_profile === value || `software_profile:${i.software_profile}` === value)) || normalizePhrase(i.name) === phrase)
    ?? fail('unsupported_interface', { supported_interfaces: file.interfaces.map(({ id, name }) => ({ id, name })) });
}
const resolveCapability = (file, value) => file.capabilities.find((c) => c.id === value)
  ?? fail(CAPABILITY_ID.test(value) ? 'not_found' : 'invalid_parameter', { supported_capabilities: file.capabilities.map(({ id, title }) => ({ id, title })) });
// Makers whose source names no model, with the reviewed phrases that mean the same maker-level question.
const MAKER_PHRASES = Object.freeze({ 'Universal Robots': ['Universal Robots cobots', 'cobots de Universal Robots'] });
const unidentifiedMakers = (file) => [...new Set(file.capabilities.filter((c) => c.robot_scope.kind === 'not_identified').map((c) => c.robot_scope.manufacturer))];
// A robot is an exact catalogue reference or the exact name a reviewed scope uses: "ANYmal" is not "ANYmal X". Only a
// compatibility check also takes the exact maker of a scope without models; that never selects one of its models.
function resolveRobot(file, value, op) {
  if (REF.test(value) && refKind(value) === 'other_robot_model') return { ref: value, name: null };
  const phrase = normalizePhrase(value);
  for (const c of file.capabilities) {
    const name = c.robot_scope.names.find((n) => normalizePhrase(n) === phrase);
    if (name) return { ref: c.robot_scope.refs[0] ?? null, name };
  }
  const makers = op === 'check_agent_compatibility' ? unidentifiedMakers(file) : [];
  const manufacturer = makers.find((m) => [m, ...(MAKER_PHRASES[m] ?? [])].some((x) => normalizePhrase(x) === phrase));
  if (manufacturer) return { ref: null, name: null, manufacturer };
  return fail('unsupported_robot', { expected: 'other_robot_model:OR-M-... or an exact robot name', names: [...new Set(file.capabilities.flatMap((c) => c.robot_scope.names))], ...(makers.length ? { manufacturers: makers } : {}) });
}
const scopeHas = (scope, robot) => (robot.ref ? scope.refs.includes(robot.ref) : scope.names.includes(robot.name));

// What a request selects, decided from the relation file alone, so a bad request never depends on another snapshot.
export function plan(file, op, params) {
  const p = checkParams(op, params);
  const q = { op, params: p };
  if (p.task !== undefined) { const r = resolveTask(file, p.task); q.task = r.task; q.task_method = r.method; }
  if (p.interface !== undefined) q.interface = resolveInterface(file, p.interface);
  if (p.robot !== undefined) q.robot = resolveRobot(file, p.robot, op);
  if (p.capability !== undefined) q.capability = resolveCapability(file, p.capability);
  q.selected = file.capabilities.filter((c) => (!q.task || c.task_id === q.task.id) && (!q.capability || c.id === q.capability.id) && (!q.interface || c.interface_id === q.interface.id)
    // A compatibility check keeps the interface's entries, to explain why a robot is outside their scope.
    && (!q.robot || op === 'check_agent_compatibility' || scopeHas(c.robot_scope, q.robot)));
  q.atlases = new Set(q.selected.flatMap((c) => c.refs.map((r) => refKind(r.ref).startsWith('other_robot') ? 'other_robots' : refKind(r.ref) === 'offer' ? 'offers' : 'software')));
  if (q.robot?.ref) q.atlases.add('other_robots');
  if (op === 'assess_task_feasibility') q.atlases.add('offers');
  return q;
}

// ---- Live records behind the references.
const latest = (dates) => dates.filter(Boolean).sort().at(-1) ?? null;
const modelPath = (id) => `/other-robots/models/${id.replace(/^OR-M-/, '').toLowerCase()}/`;
const citations = (sources) => sources.map((s) => ({ url: s.url, title: s.title, publisher: s.publisher ?? null, published_at: s.published_at ?? null, checked_at: s.checked_at ?? s.accessed ?? null, locator: s.locator }));
// { record, marker }: the compact public projection of one referenced record and the value that tells whether it changed
// since the relation was reviewed. Null when the published data does not hold it.
export function readRef(live, ref) {
  const id = refId(ref);
  if (refKind(ref) === 'offer') {
    const v = live.offers && currentVersion(live.offers, id);
    if (!v) return null;
    const s = offerSummary(live.offers, v);
    return { marker: v.offer_version_id, record: { id, offer_version_id: v.offer_version_id, title: v.title, path: s.path, provider: s.provider, modality: v.modality, offer_status: v.offer_status, model_scope: v.model_scope, territory_basis: v.territory_basis, territories: v.territories, price: s.price, acceptance_criteria: v.acceptance_criteria, minimum_term_months: v.minimum_term_months, last_checked_at: v.last_checked_at, limitations: v.limitations } };
  }
  if (refKind(ref) === 'software_profile') {
    const p = live.software?.profiles.find((x) => x.id === id);
    if (!p) return null;
    return { marker: p.reviewed_at, record: { id, name: p.name, path: `/software/${id}/`, provider: p.provider, version_scope: p.version_scope, requirements: p.facts.requirements.map((f) => f.text), licence: p.facts.license.map((f) => f.text), limitations: p.facts.limitations.map((f) => f.text).join(' '), reviewed_at: p.reviewed_at, sources: citations(p.sources) } };
  }
  const a = live.other_robots;
  if (refKind(ref) === 'other_robot_model') {
    const m = a?.models.find((x) => x.model_id === id);
    return m ? { marker: latest(m.sources.map((s) => s.checked_at)), record: { id, name: m.name, version: m.version, manufacturer: m.manufacturer, path: modelPath(id), availability: m.availability, control_mode: m.control_mode, human_assistance: m.human_assistance, requirements: m.requirements, limitations: m.limitations, sources: citations(m.sources) } } : null;
  }
  if (refKind(ref) === 'other_robot_case') {
    const c = a?.cases.find((x) => x.case_id === id);
    return c ? { marker: c.reported_date, record: { id, title: c.title, path: `/other-robots/cases/#${id}`, operator: c.operator, site: c.site, country: c.country, status: c.status, control_mode: c.control_mode, evidence_origin: c.evidence_origin, reported_date: c.reported_date, limitations: c.limitations, sources: citations(c.sources) } } : null;
  }
  const f = a?.families.find((x) => x.family_id === id);
  return f ? { marker: null, record: { id, title: f.title, path: `/other-robots/families/${id}/`, requirements: f.requirements, limitations: f.limitations } } : null;
}
// resolved, changed_since_review, pending_publication (a planned software profile) or missing.
export function linkState(live, r) {
  const found = readRef(live, r.ref);
  if (!found) return { state: r.pending ? 'pending_publication' : 'missing', record: null };
  return { state: r.reviewed === null || found.marker === r.reviewed ? 'resolved' : 'changed_since_review', record: found.record };
}

// ---- Views.
const citedSources = (file, caps) => { const ids = new Set(caps.flatMap((c) => c.claims.map((k) => k.source_id)).filter(Boolean)); return file.sources.filter((s) => ids.has(s.id)); };
const stage = (id) => ({ id, label: EVIDENCE_STAGES[id] });
const interfaceOf = (file, c) => { const i = file.interfaces.find((x) => x.id === c.interface_id); return i ? { id: i.id, name: i.name, provider: i.provider } : null; };
const linkGaps = (links) => links.filter((l) => l.state !== 'resolved').map((l) => ({ topic: 'catalogue_record', code: `record_${l.state}`, ref: l.ref, text: { pending_publication: 'The catalogue profile is approved but not published yet. The cited sources support this entry.', missing: 'The referenced record is no longer in the published data.', changed_since_review: 'The record has changed since this relation was reviewed. Read the record first.' }[l.state] }));
const unknownGaps = (c) => c.unknowns.map((u) => ({ topic: u.topic, code: 'not_established', unknown_id: u.id, capability_id: c.id, text: u.text }));

function capabilityView(file, live, c) {
  const links = c.refs.map((r) => ({ ref: r.ref, role: r.role, ...linkState(live, r) }));
  return {
    id: c.id, title: c.title, summary: c.summary, kind: c.kind, task_id: c.task_id,
    agent_interface: interfaceOf(file, c), robot_scope: c.robot_scope, evidence_stage: stage(c.evidence_stage),
    actions: c.actions, observations: c.observations, permission: c.permission, enabled_version: c.enabled_version,
    commercial: c.commercial, dependencies: c.dependencies, portability: c.portability, human_work: c.human_work, economics: c.economics,
    claims: c.claims, unknowns: c.unknowns, records: links, gaps: linkGaps(links),
  };
}

const snapshotOf = (file, live) => ({
  contract: file.contract, reviewed_at: file.reviewed_at,
  records: {
    ...(live.offers ? { offers: { exported_at: live.offers.snap.exported_at, content_sha256: live.offers.snap.content_sha256 } } : {}),
    ...(live.other_robots ? { other_robots: { exported_at: live.other_robots.exported_at, content_sha256: live.other_robots.content_sha256 } } : {}),
    ...(live.software ? { software: { exported_at: live.software.snapshot } } : {}),
  },
});

// Other agent interfaces the reviewed file documents for the same exact requested model (catalogue ref or exact scope
// name; never a maker-level query, another model or an entry without an interface). Separate leads only: they do not
// enter status, checks, gaps or sources of the interface asked about, and the caller checks each one on its own.
function otherInterfaceLeads(file, q) {
  if (q.robot.manufacturer || (!q.robot.ref && !q.robot.name)) return {};
  const leads = file.capabilities
    .filter((c) => c.interface_id && c.interface_id !== q.interface.id && scopeHas(c.robot_scope, q.robot))
    .map((c) => ({ capability_id: c.id, interface_id: c.interface_id, title: c.title, evidence_stage: c.evidence_stage, check_with: { op: 'check_agent_compatibility', interface: c.interface_id, robot: q.params.robot } }));
  return leads.length ? {
    other_interfaces_for_this_robot: {
      leads,
      independent_of_this_check: true,
      grants_permission: false,
      note: 'Other interfaces documented for this exact robot. Each is separate from the interface asked about: it does not change this status, establishes no compatibility or permission and is not direct control. Check each with check_with.',
    },
  } : {};
}

// The territory count and the listed offers are different populations (18 Dec 2026). The count is the catalogue search
// for the task across all models (no robot filter, withdrawn removed first); the list is the offers linked to the
// selected entries, not filtered by territory. The overlap is decided per offer id with the same rule as the count:
// current version, not withdrawn, same task_ref and a stated territory that leaves out the code. Coverage that is not
// established is never outside.
function territoryPopulations(live, t, code, offers) {
  const inCount = (o) => { const v = currentVersion(live.offers, refId(o.ref)); return Boolean(v) && v.offer_status !== 'withdrawn' && v.task_ref === t.id && territoryMatch(v, code) === 'outside_stated_territory'; };
  const overlap = offers.filter(inCount).map((o) => o.ref);
  const n = offers.length;
  return {
    count_scope: { search: 'catalogue_task', task_ref: t.id, models: 'all', robot_filter_applied: false, withdrawn: 'removed' },
    linked_offers: { shown: n, coverage_not_established: offers.filter((o) => ['project_country_only', 'not_established'].includes(o.territory_match)).length, also_in_count: overlap.length, also_in_count_refs: overlap },
    meaning: `For ${code} the task-wide count covers all models. Of ${n} linked offer${n === 1 ? '' : 's'} shown, ${overlap.length} ${overlap.length === 1 ? 'is' : 'are'} in that count. Unknown coverage is never an exclusion.`,
  };
}

const RUN = {
  find_capabilities(file, live, q) {
    return { total: q.selected.length, capabilities: q.selected.map((c) => capabilityView(file, live, c)), supported_tasks: taskList(file), note: 'In review order, not ranked. The evidence stage says what is documented, not how well it works.' };
  },

  check_agent_compatibility(file, live, q) {
    const model = q.robot.ref ? readRef(live, q.robot.ref)?.record ?? null : null;
    const manufacturer = model?.manufacturer ?? q.robot.manufacturer ?? null;
    const rows = q.selected.map((c) => {
      const s = c.robot_scope;
      const status = scopeHas(s, q.robot)
        ? { provider_described: 'documented_by_provider', source_code_available: 'named_by_provider', experimental_demo: 'experimental_only', proof_of_concept: 'experimental_only' }[c.evidence_stage] ?? 'documented_by_provider'
        // The source names the maker but not the models: one model of that maker is neither confirmed nor ruled out.
        : s.kind === 'not_identified' && manufacturer === s.manufacturer ? 'model_not_identified_by_source' : 'not_documented';
      const inScope = !['not_documented', 'model_not_identified_by_source'].includes(status);
      const scopeNote = q.robot.manufacturer && status === 'model_not_identified_by_source'
        ? 'The source names this manufacturer but no exact model. The entry below does not transfer to any specific model.'
        : 'The entry below is documented for its own robot scope, not for the robot you asked about.';
      return { capability_id: c.id, status, ...(inScope ? {} : { documented_scope_note: scopeNote }), ...capabilityView(file, live, c) };
    });
    return {
      agent_interface: { id: q.interface.id, name: q.interface.name, provider: q.interface.provider },
      robot: { ref: q.robot.ref, name: model?.name ?? q.robot.name, manufacturer, query_level: q.robot.manufacturer ? 'manufacturer' : 'model' },
      status: rows.map((r) => r.status).find((s) => s !== 'not_documented') ?? 'not_documented',
      compatibility_established: false,
      checks: rows,
      // The unknowns of an entry about another robot are not this robot's gaps: its gap is that nothing covers it.
      gaps: rows.flatMap((r, i) => (r.status === 'not_documented'
        ? [{ topic: 'robot_identity', code: 'robot_outside_documented_scope', capability_id: r.capability_id, text: 'The reviewed sources do not document this interface on this robot.' }]
        : [...unknownGaps(q.selected[i]), ...r.gaps])),
      ...otherInterfaceLeads(file, q),
      note: 'Documented scope only. Compatibility with your robot, software version, permissions and contract is never established here. not_documented means not found in the reviewed sources, not impossible.',
    };
  },

  get_capability_history(file, live, q) {
    const c = q.capability;
    const updates = file.updates.filter((u) => u.capability_ids.includes(c.id));
    const added = new Set(updates.flatMap((u) => u.claim_ids));
    const row = (k) => ({ claim_id: k.id, kind: k.kind, text: k.text, date: k.as_of.date, date_basis: k.as_of.basis, source_id: k.source_id, record: k.record });
    return {
      capability: { id: c.id, title: c.title, evidence_stage: stage(c.evidence_stage) },
      baseline: { recorded_at: file.baseline.recorded_at, note: file.baseline.note, claims: c.claims.filter((k) => !added.has(k.id)).map(row).sort((a, b) => a.date.localeCompare(b.date) || a.claim_id.localeCompare(b.claim_id)) },
      product_updates: updates.map((u) => ({ id: u.id, kind: u.kind, summary: u.summary, first_published_at: u.first_published_at, claims: c.claims.filter((k) => u.claim_ids.includes(k.id)).map(row) })).sort((a, b) => a.first_published_at.localeCompare(b.first_published_at)),
      records: c.refs.map((r) => ({ ref: r.ref, role: r.role, ...linkState(live, r) })),
      unknowns: c.unknowns,
      note: 'Claim dates are source, record or checking dates, as date_basis says. They are not dates when a capability started, nor product updates.',
    };
  },

  assess_task_feasibility(file, live, q) {
    const t = q.task;
    const territory = q.params.territory;
    const candidates = q.selected.map((c) => capabilityView(file, live, c));
    const records = candidates.flatMap((c) => c.records).filter((l) => l.record);
    const requirements = [...new Map(records.flatMap((l) => (Array.isArray(l.record.requirements) ? l.record.requirements.map((x) => [`${l.ref}|${x}`, { text: x, ref: l.ref }]) : []))).values()];
    const offers = [...new Set(q.selected.flatMap((c) => c.refs.filter((r) => r.role === 'offer').map((r) => r.ref)))].map((ref) => {
      const v = currentVersion(live.offers, refId(ref));
      if (!v) return { ref, state: 'missing' };
      return { ref, ...readRef(live, ref).record, ...(territory ? { territory_match: territoryMatch(v, territory) } : {}), gaps: offerGaps(live.offers, v) };
    });
    const found = findOffers(live.offers, { task: t.id, ...(territory ? { territory } : {}) });
    const gaps = [
      ...q.selected.flatMap(unknownGaps),
      ...candidates.flatMap((c) => c.gaps),
      ...(territory ? offers.filter((o) => o.territory_match && o.territory_match !== 'stated' && o.territory_match !== 'region_stated').map((o) => ({ topic: 'territory', code: `territory_${o.territory_match}`, ref: o.ref, text: `${o.title}: the source does not establish supply in ${territory}.` })) : []),
      ...(offers.length ? [] : [{ topic: 'commercial', code: 'no_linked_offer', text: 'No reviewed commercial offer is linked to these entries.' }]),
      ...(q.selected.length ? [] : [{ topic: 'robot_identity', code: 'robot_not_documented_for_task', text: 'No reviewed entry covers this robot for this task.' }]),
    ];
    const open = new Set(q.selected.flatMap((c) => c.unknowns.map((u) => u.id)));
    return {
      task: { id: t.id, label: t.label, label_es: t.label_es, summary: t.summary },
      feasibility: 'not_established',
      documented_stages: [...new Set(q.selected.map((c) => c.evidence_stage))].map(stage),
      candidates,
      requirements,
      offers,
      ...(territory ? { territory: { code: territory, offers_excluded_by_stated_territory: found.excluded.outside_stated_territory, ...territoryPopulations(live, t, territory, offers) } } : {}),
      gaps,
      validation: t.validation,
      next_checks: t.next_checks.map((c) => ({ ...c, closes: c.closes.filter((u) => open.has(u)) })).filter((c) => c.closes.length),
      total_customer_cost: null,
      note: 'Evidence from another site, robot or demonstration does not establish feasibility at yours. Offers are enquiry routes, not local availability. Validation and next checks are editorial suggestions.',
    };
  },

  get_relevant_changes(file, live, q) {
    const since = q.params.since;
    const ids = new Set(q.selected.map((c) => c.id));
    const offers = [...new Set(q.selected.flatMap((c) => c.refs.filter((r) => refKind(r.ref) === 'offer').map((r) => refId(r.ref))))];
    return {
      since,
      product_updates: file.updates.filter((u) => u.first_published_at.slice(0, 10) >= since && u.capability_ids.some((c) => ids.has(c))).sort((a, b) => b.first_published_at.localeCompare(a.first_published_at) || a.id.localeCompare(b.id)),
      offer_changes: offers.filter((o) => currentVersion(live.offers, o)).flatMap((offer) => offerChanges(live.offers, { offer, basis: 'published', since }).changes),
      records_changed_since_review: q.selected.flatMap((c) => c.refs.map((r) => ({ capability_id: c.id, ref: r.ref, reviewed: r.reviewed, ...linkState(live, r) }))).filter((l) => ['changed_since_review', 'missing'].includes(l.state)).map(({ record, ...l }) => l),
      baseline_history: { recorded_at: file.baseline.recorded_at, note: file.baseline.note, claims_dated_since: q.selected.flatMap((c) => c.claims.filter((k) => k.as_of.date >= since && k.as_of.basis !== 'source_checked' && k.as_of.basis !== 'record_checked').map((k) => ({ capability_id: c.id, claim_id: k.id, text: k.text, date: k.as_of.date, date_basis: k.as_of.basis, source_id: k.source_id, record: k.record }))) },
      note: 'product_updates and offer_changes count from their publication time on whyhumanoid. baseline_history lists recent source dates already entered in the first review; they are not new product updates.',
    };
  },
};

// live: { offers: offerIndex | undefined, other_robots, software }, holding at least q.atlases.
export function answer(file, live, q) {
  if (q.robot?.ref && !readRef(live, q.robot.ref)) fail('not_found', { robot: q.robot.ref });
  const result = RUN[q.op](file, live, q);
  return {
    operation: q.op,
    request: { ...q.params, ...(q.task ? { resolved_task: q.task.id, task_resolution: q.task_method } : {}) },
    ...result,
    sources: citedSources(file, q.selected),
    snapshot: snapshotOf(file, live),
  };
}

// The operations and the exact values they accept, for a request without an operation.
export const describe = (file) => ({
  title: file.title, note: file.note, reviewed_at: file.reviewed_at,
  operations: Object.entries(OPERATIONS).map(([op, o]) => ({ op, summary: o.summary, parameters: o.params, required: o.required })),
  detail: { values: DETAILS, default: 'brief', operations: Object.keys(OPERATIONS).filter((op) => OPERATIONS[op].params.includes('detail')) },
  manufacturer_queries: { operation: 'check_agent_compatibility', manufacturers: unidentifiedMakers(file) },
  tasks: file.tasks.map((t) => ({ id: t.id, label: t.label, label_es: t.label_es, phrases: t.phrases })),
  interfaces: file.interfaces.map(({ id, name }) => ({ id, name })),
  capabilities: file.capabilities.map((c) => ({ id: c.id, title: c.title, task_id: c.task_id, interface_id: c.interface_id, robots: [...c.robot_scope.refs, ...c.robot_scope.names] })),
});
