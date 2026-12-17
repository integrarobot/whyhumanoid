// Brief projection of the two large capability answers (17 Dec 2026). Pure: it reads one answer of service.js and returns
// a new object; every other operation passes through untouched. It never rewrites a statement: texts are the service's
// own, shown once, and whatever is left out is named in full_detail. Discovery shows what exists, its limits and its
// citations; the assessment also shows each claim, the offer terms and the limits of every record.
const SITE = 'https://whyhumanoid.com';

const unique = (list) => [...new Set(list)];
const filled = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)));
const citeOf = (claim) => claim.source_id ?? claim.record;
const isFamily = (link) => link.role === 'robot_family';

// ---- One capability.
// The statements that may be unknown. Those not stated are covered once for the whole answer by `unstated`.
const STATEMENTS = {
  enabled_version: (c) => c.enabled_version,
  commercial: (c) => c.commercial,
  skill_reuse: (c) => c.portability.skill,
  licence: (c) => c.portability.licence,
  human_work: (c) => c.human_work,
  installation: (c) => c.economics.installation,
  runtime: (c) => c.economics.runtime,
};
const UNSTATED = Object.freeze({
  status: 'not_established',
  fields: Object.keys(STATEMENTS),
  note: 'Absent from an entry\'s stated and not_applicable means unknown, never zero or included. permission not_applicable: not about control by an external agent.',
});
const statementsWith = (c, status) => Object.entries(STATEMENTS).filter(([, read]) => read(c).status === status);

const capabilityBase = (c) => {
  const stated = statementsWith(c, 'stated').map(([field, read]) => [field, read(c).text]);
  return filled({
    id: c.id,
    evidence_stage: c.evidence_stage.id,
    interface: c.agent_interface?.id,
    robots: c.robot_scope.names,
    robot_scope: c.robot_scope.note,
    permission: c.permission.status === 'not_applicable' ? { status: 'not_applicable' } : { status: c.permission.status, text: c.permission.text },
    stated: stated.length ? Object.fromEntries(stated) : undefined,
    not_applicable: statementsWith(c, 'not_applicable').map(([field]) => field),
    unknowns: c.unknowns.map((u) => u.text),
  });
};

// ---- Records and sources, once per answer.
const linksOf = (capabilities) => [...new Map(capabilities.flatMap((c) => c.records).map((l) => [l.ref, l])).values()];
// Every record that is missing, changed or awaiting publication, whatever its role.
function recordAlerts(capabilities) {
  const texts = new Map(capabilities.flatMap((c) => c.gaps).map((g) => [g.ref, g.text]));
  return linksOf(capabilities).filter((l) => l.state !== 'resolved').map((l) => ({ ref: l.ref, state: l.state, text: texts.get(l.ref) }));
}
const sourceDates = (s) => ({ published_at: s.published_at, ...(s.updated_at ? { updated_at: s.updated_at } : {}), checked_at: s.checked_at });
const sourceMap = (sources) => Object.fromEntries(sources.map((s) => [s.id, { url: s.url, ...sourceDates(s) }]));

const snapshotView = (s) => ({ reviewed_at: s.reviewed_at, records_exported_at: Object.fromEntries(Object.entries(s.records).map(([k, r]) => [k, r.exported_at])) });

const fullDetail = (omitted) => ({
  how: 'Repeat with detail=full. By id: get_capability_history (cap-...), get_offer (off_...), get_atlas other-robots or software (other records).',
  omitted,
});

// ---- find_capabilities.
// Dates of the claims that cite a record. A reviewed source carries its own dates in `sources`.
function claimDates(capabilities, ref) {
  const dates = {};
  for (const k of capabilities.flatMap((c) => c.claims)) if (k.record === ref) dates[k.as_of.basis] = unique([...(dates[k.as_of.basis] ?? []), k.as_of.date]).sort();
  return Object.keys(dates).length ? dates : undefined;
}
function briefDiscovery(a) {
  const shown = new Set(a.capabilities.map((c) => c.task_id));
  const otherTasks = a.supported_tasks.filter((t) => !shown.has(t.id)).map((t) => t.id);
  const offersWith = (c, role) => c.records.filter((l) => l.role === role).map((l) => l.ref);
  return {
    operation: a.operation,
    detail: 'brief',
    request: a.request,
    total: a.total,
    capabilities: a.capabilities.map((c) => {
      const { id, ...base } = capabilityBase(c);
      return filled({
        id, task_id: c.task_id, summary: c.summary, ...base,
        cites: unique(c.claims.map(citeOf)),
        offers: offersWith(c, 'offer'),
        // The offer exists, but whether it includes this capability is not established.
        offers_inclusion_unknown: offersWith(c, 'offer_inclusion_unknown'),
      });
    }),
    unstated: UNSTATED,
    ...(otherTasks.length ? { other_supported_tasks: otherTasks } : {}),
    record_alerts: recordAlerts(a.capabilities),
    records: Object.fromEntries(linksOf(a.capabilities).filter((l) => !isFamily(l)).map((l) => [l.ref, filled({ path: l.record?.path ?? null, claim_dates: claimDates(a.capabilities, l.ref) })])),
    sources: sourceMap(a.sources),
    note: a.note,
    snapshot: snapshotView(a.snapshot),
    full_detail: fullDetail('Titles, claim texts, actions, observations, dependencies, wording of unstated fields, robot families, record limitations and requirements, source locators.'),
  };
}

// ---- assess_task_feasibility.
// Gaps of these offer fields already show in the offer itself, as null, an empty list or a status.
const SHOWN_OFFER_FIELDS = ['territories', 'model_refs', 'charges', 'acceptance_criteria', 'minimum_term_months'];
function groupBy(list, key, value) {
  const groups = {};
  for (const x of list) (groups[key(x)] ??= []).push(value(x));
  return groups;
}
function offerView(o, candidates) {
  if (!o.gaps) return o; // { ref, state: 'missing' }
  const of = (prefix) => o.gaps.filter((g) => g.field.startsWith(prefix));
  const other = o.gaps.filter((g) => !/^(charge|responsibility):/.test(g.field) && !SHOWN_OFFER_FIELDS.includes(g.field));
  return filled({
    ref: o.ref,
    candidates: candidates.filter((c) => c.records.some((l) => l.ref === o.ref && l.role === 'offer')).map((c) => c.id),
    path: o.path,
    modality: o.modality,
    offer_status: o.offer_status,
    model_scope: o.model_scope,
    territory_basis: o.territory_basis,
    territories: o.territories?.length ? o.territories : null,
    territory_match: o.territory_match,
    price_status: o.price.status,
    charge_gaps: unique(of('charge:').map((g) => g.reason)),
    acceptance_criteria: o.acceptance_criteria,
    minimum_term_months: o.minimum_term_months,
    responsibility_gaps: groupBy(of('responsibility:'), (g) => g.reason, (g) => g.field.slice('responsibility:'.length)),
    other_gaps: other,
    last_checked_at: o.last_checked_at,
  });
}
// Values that every offer shares are written once, in `common`.
function shareCommon(rows) {
  if (rows.length < 2) return { common: {}, rows };
  const same = Object.keys(rows[0]).filter((k) => rows.every((r) => Object.hasOwn(r, k) && JSON.stringify(r[k]) === JSON.stringify(rows[0][k])));
  return {
    common: Object.fromEntries(same.map((k) => [k, rows[0][k]])),
    rows: rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !same.includes(k)))),
  };
}
function offersView(offers, candidates) {
  const { common, rows } = shareCommon(offers.map((o) => offerView(o, candidates)));
  const limits = groupBy(offers.filter((o) => o.limitations), (o) => o.limitations, (o) => o.ref);
  return { common, list: rows, limitations: Object.entries(limits).map(([text, refs]) => ({ refs, text })) };
}
// The limits of a robot, case or software record. Offers have their own section.
function recordView(link) {
  const r = link.record;
  if (!r) return { path: null };
  const isCase = link.role === 'case';
  return filled({
    path: r.path,
    ...(isCase ? { status: r.status, site: r.site, country: r.country, reported_date: r.reported_date } : {}),
    version: r.version ?? r.version_scope ?? undefined,
    requirements: r.requirements,
    licence: r.licence,
    limitations: r.limitations ?? undefined,
    // A case is direct evidence, so its outside sources stay here. Other records list theirs on their page.
    source_urls: isCase ? unique(r.sources.map((s) => s.url)).filter((u) => !u.startsWith(`${SITE}/`)) : undefined,
  });
}
function briefAssessment(a) {
  const links = linksOf(a.candidates);
  const offerRefs = new Set(a.offers.map((o) => o.ref));
  // Unknowns, record states and territory matches have their own place. Any other gap stays whole.
  const gaps = a.gaps.filter((g) => !g.unknown_id && !g.code.startsWith('record_') && !(g.topic === 'territory' && offerRefs.has(g.ref)));
  return {
    operation: a.operation,
    detail: 'brief',
    request: a.request,
    task: { id: a.task.id, label: a.task.label },
    feasibility: a.feasibility,
    ...(a.territory ? { territory: a.territory } : {}),
    candidates: a.candidates.map((c) => ({
      ...capabilityBase(c),
      claims: c.claims.map((k) => ({ id: k.id, kind: k.kind, text: k.text, date: k.as_of.date, date_basis: k.as_of.basis, cites: citeOf(k) })),
    })),
    unstated: UNSTATED,
    ...(a.offers.length ? { offers: offersView(a.offers, a.candidates) } : {}),
    gaps,
    record_alerts: recordAlerts(a.candidates),
    validation: a.validation,
    next_checks: a.next_checks.map((c) => c.text),
    total_customer_cost: a.total_customer_cost,
    records: Object.fromEntries(links.filter((l) => !isFamily(l) && !l.ref.startsWith('offer:')).map((l) => [l.ref, recordView(l)])),
    context_records: links.filter(isFamily).map((l) => l.ref),
    sources: sourceMap(a.sources),
    note: a.note,
    snapshot: snapshotView(a.snapshot),
    full_detail: fullDetail('Titles, summaries, actions, observations, dependencies, wording of unstated fields, robot family requirements and limits, offer versions and providers, robot control modes and human assistance, source locators.'),
  };
}

const BRIEF = { find_capabilities: briefDiscovery, assess_task_feasibility: briefAssessment };

// The default projection of a capability answer. An operation without one, or an answer already brief, is returned as is.
export function briefCapabilityAnswer(answer) {
  const op = answer?.operation;
  if (typeof op !== 'string' || !Object.hasOwn(BRIEF, op) || answer.detail === 'brief') return answer;
  return BRIEF[op](answer);
}
