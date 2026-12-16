// Deployments by robot type (Javier, 16 Dec 2026, WH-DEPLOYMENTS-OTHER-ROBOTS-20261216-01): one public index that puts
// the Deployments cases and the Other Robots atlas cases side by side, with three entries (All robots, Humanoids, Other
// robots), shared filters (task, family, sector, country, status) and counts without duplicates. Pure: it receives the
// public Deployments cases (server/src/public/cases.js), the public relations graph, the reviewed programme snapshot,
// the published Other Robots atlas and the reviewed class table, and never reads a paid field.
//
// Rules, built into the data:
// - A case is "humanoid", "other" or both because of a documented basis, in this order: a Humanoids catalogue relation
//   of one of its records; the reviewed programme family of the Deployment Programs tab; an Other Robots atlas case that
//   names the Deployments case (EXISTING DEPLOYMENT URL); a reviewed reading of the robot exactly as recorded
//   (tools/deployment-robot-classes.json). Nothing is read from prose, and a maker alone never decides a class.
// - A case without any of these stays "class not established": counted in All robots only, never guessed.
// - An Other Robots case that names a Deployments case is the same case: one entry, both links, counted once.
// - Task, sector and status keep each source's own vocabulary. The task crosswalk only adds the broader Other Robots
//   task where the Deployments category is, by definition, a kind of it; "Material handling" stays on its own.
// - Class bases are labelled documented (catalogue relation, programme family, atlas case) or reading (the class table),
//   so a report can tell documented relations from hypotheses.

export const ROBOT_SCOPE_FILE = 'data/deployments/robot-scope.json';
export const ROBOT_SCOPE_VERSION = 1;
export const SCOPES = Object.freeze({ humanoid: 'Humanoids', other: 'Other robots' });
export const SCOPE_VIEWS = Object.freeze({ all: 'All robots', humanoid: 'Humanoids', other: 'Other robots' });
export const BASIS = Object.freeze({
  catalogue_relation: { label: 'A record resolves to a Humanoids catalogue robot', evidence: 'documented' },
  programme_family: { label: 'Reviewed programme family (Deployment Programs)', evidence: 'documented' },
  other_robots_case: { label: 'Other Robots atlas case that names this deployment case', evidence: 'documented' },
  reviewed_class: { label: 'Reviewed reading of the robot as recorded', evidence: 'reading' },
});
// Other Robots families, plus two programme families that the atlas does not have.
export const FAMILY_LABELS = Object.freeze({
  humanoid: 'Humanoids',
  'transport-logistics': 'Transport & Logistics Robots',
  'arms-workcells': 'Robot Arms & Workcells',
  'mobile-manipulators': 'Mobile Manipulators',
  'service-robots': 'Service Robots',
  'legged-inspection': 'Legged & Inspection Robots',
  'drones-delivery': 'Drones & Delivery Robots',
  'underwater-robots': 'Underwater robots',
  'industrial-robot': 'Industrial robots',
  'construction-machinery': 'Construction machinery',
});
const PROGRAMME_FAMILY = Object.freeze({
  bipedal_humanoid: ['humanoid', 'humanoid'], wheeled_humanoid: ['humanoid', 'humanoid'], humanoid_unspecified: ['humanoid', 'humanoid'],
  mobile_manipulator: ['other', 'mobile-manipulators'], robotic_arm: ['other', 'arms-workcells'],
  industrial_robot: ['other', 'industrial-robot'], construction_machinery: ['other', 'construction-machinery'],
  // A mixed fleet does not say which robots did what: no class.
  mixed_fleet: null,
});
export const TASK_LABELS = Object.freeze({
  transport: 'Transport', manipulate: 'Manipulate', clean: 'Clean', inspect: 'Inspect', deliver: 'Deliver',
  learn: 'Learn and research', interact: 'Guide and interact',
  material_handling: 'Material handling', machine_tending: 'Machine tending', internal_transport: 'Internal transport',
  assembly: 'Assembly', grinding: 'Grinding', not_specified: 'Task not specified in the sources',
});
// Deployments task category -> the Other Robots task it is a kind of, by definition. Material handling is not split.
export const TASK_CROSSWALK = Object.freeze({ internal_transport: 'transport', machine_tending: 'manipulate', assembly: 'manipulate', grinding: 'manipulate' });
export const STATUS_LABELS = Object.freeze({
  op: 'In operation', pilot: 'Pilot or trial', ann: 'Announced', unc: 'Unconfirmed', research: 'Research', undated: 'Source date unknown',
});
const OR_STATUS = Object.freeze({ operation: 'op', pilot: 'pilot', announced: 'ann', unconfirmed: 'unc', research: 'research' });
export const COUNTRY_UNKNOWN = 'Not disclosed or not confirmed';
export const COUNTRY_MULTIPLE = 'Multiple countries (not named)';

const has = (v) => v !== null && v !== undefined && String(v).trim() !== '';
const key = (v) => String(v ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '_');
const label = (v) => { const s = String(v ?? '').replace(/_/g, ' ').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; };
const uniq = (xs) => [...new Set(xs)];
const ORDER = ['humanoid', 'other'];
const sortScopes = (xs) => ORDER.filter((s) => xs.includes(s));
const robotName = (r) => {
  const m = r.manufacturer, x = r.model;
  return (m && x && x.toLowerCase().startsWith(m.toLowerCase()) ? x : [m, x].filter(Boolean).join(' ')) || 'Robot not recorded';
};
export const deploymentPath = (slug) => `/deployments/${slug}/`;
export const otherRobotsCasePath = (id) => `/other-robots/cases/#${id}`;
export const robotScopePath = (view) => (view === 'humanoid' ? '/deployments/humanoids/' : view === 'other' ? '/deployments/other-robots/' : '/deployments/all-robots/');

// classes: tools/deployment-robot-classes.json. Returns problems; entries match exact maker and model as recorded.
export function classTableProblems(table, { familyKeys = Object.keys(FAMILY_LABELS), orModelIds = null } = {}) {
  const out = [];
  if (!table || table.contract !== 'whyhumanoid/deployment-robot-classes@1' || !Array.isArray(table.entries)) return ['Invalid robot class table'];
  const seen = new Set();
  for (const e of table.entries) {
    const k = `${e.manufacturer}|${e.model}`;
    if (typeof e.manufacturer !== 'string' || !has(e.model)) out.push(`Class entry without a model: ${k}`);
    if (seen.has(k)) out.push(`Duplicate class entry: ${k}`);
    seen.add(k);
    if (!Object.hasOwn(SCOPES, e.class)) out.push(`Unknown class for ${k}: ${e.class}`);
    if (e.family !== null && !familyKeys.includes(e.family)) out.push(`Unknown family for ${k}: ${e.family}`);
    if (e.class === 'humanoid' && e.family !== 'humanoid') out.push(`A humanoid class needs the humanoid family: ${k}`);
    if (e.class === 'other' && e.family === 'humanoid') out.push(`An other-robot class cannot take the humanoid family: ${k}`);
    if (e.other_robots_model_id !== null && !/^OR-M-[A-Z0-9-]+$/.test(String(e.other_robots_model_id))) out.push(`Invalid Other Robots model id for ${k}`);
    if (orModelIds && e.other_robots_model_id && !orModelIds.has(e.other_robots_model_id)) out.push(`Other Robots model ${e.other_robots_model_id} is not published (${k})`);
    if (!has(e.basis) || String(e.basis).length > 400 || /[<>]/.test(e.basis)) out.push(`Class entry needs a short plain basis: ${k}`);
    if (!['proposed', 'reviewed'].includes(e.review_state)) out.push(`Invalid review state for ${k}`);
  }
  return out;
}

function deploymentTasks(c) {
  const out = [];
  for (const t of c.tasks) {
    const k = /not specified/i.test(t) ? 'not_specified' : key(t);
    out.push({ key: k, label: TASK_LABELS[k] ?? label(t), match: 'recorded' });
    if (TASK_CROSSWALK[k]) out.push({ key: TASK_CROSSWALK[k], label: TASK_LABELS[TASK_CROSSWALK[k]], match: 'crosswalk' });
  }
  return out.filter((t, i) => out.findIndex((x) => x.key === t.key) === i);
}

// cases: publicCases(rows); graphRecords: previewGraph().graph.records; robotPages: Map(robot id -> {path, name});
// programmes: data/deployments/programs.json; atlas: data/other-robots/atlas.json; classes: the reviewed class table;
// orModelPath: (OR model id) -> public page of that model.
const dedupeRobots = (xs) => xs.filter((r, i) => xs.findIndex((y) => y.name === r.name && y.other_robots_model_id === r.other_robots_model_id && y.page === r.page) === i);
export function buildRobotScope({ cases, deploymentsSnapshot = null, graphRecords, robotPages = new Map(), programmes, atlas, classes, orModelPath = () => null }) {
  const graph = new Map(graphRecords.map((g) => [g.record_id, g]));
  const programmeOf = new Map();
  for (const p of programmes?.programs ?? []) for (const id of p.case_ids) programmeOf.set(id, p);
  const classOf = new Map((classes?.entries ?? []).map((e) => [`${e.manufacturer}|${e.model}`, e]));
  const usedClasses = new Set();
  const orModels = new Map(atlas.models.map((m) => [m.model_id, m]));
  const orByDeployment = new Map();
  for (const oc of atlas.cases) if (oc.existing_deployment_url) orByDeployment.set(oc.existing_deployment_url, [...(orByDeployment.get(oc.existing_deployment_url) ?? []), oc]);
  const orCaseFamilies = (oc) => {
    const out = new Set(oc.families ?? []);
    for (const id of oc.model_ids ?? []) for (const f of orModels.get(id)?.families ?? []) out.add(f);
    return Object.keys(FAMILY_LABELS).filter((f) => out.has(f));
  };
  const orRobots = (oc) => (oc.model_ids ?? []).map((id) => orModels.get(id)).filter(Boolean)
    .map((m) => ({ name: `${m.manufacturer} ${m.name}${m.version ? ` (${m.version})` : ''}`, scope: 'other', families: m.families, page: orModelPath(m.model_id), other_robots_model_id: m.model_id }));

  const entries = [];
  const linkedOr = new Set();
  for (const c of cases) {
    const path = deploymentPath(c.slug);
    const bases = [];
    const families = new Set();
    const robots = [];
    // 1. Humanoids catalogue relations, record by record.
    const humanoidRobots = new Map();
    for (const id of c.record_ids) {
      const g = graph.get(id);
      if (g && g.robot !== null && g.robot !== undefined) humanoidRobots.set(g.robot, robotPages.get(g.robot) ?? { path: null, name: null });
    }
    if (humanoidRobots.size) { bases.push({ scope: 'humanoid', basis: 'catalogue_relation', ref: [...humanoidRobots.keys()].join(', ') }); families.add('humanoid'); }
    // 2. Reviewed programme family.
    const p = programmeOf.get(c.id);
    const pf = p ? PROGRAMME_FAMILY[p.family] : null;
    if (pf) { bases.push({ scope: pf[0], basis: 'programme_family', ref: p.program_id }); families.add(pf[1]); }
    // 3. Other Robots atlas cases that name this deployment case.
    const ors = orByDeployment.get(path) ?? [];
    for (const oc of ors) { linkedOr.add(oc.case_id); bases.push({ scope: 'other', basis: 'other_robots_case', ref: oc.case_id }); for (const f of orCaseFamilies(oc)) families.add(f); }
    // 4. Robot by robot: the catalogue page, or the reviewed reading of the robot exactly as recorded.
    for (const r of c.robots) {
      const k = `${r.manufacturer ?? ''}|${r.model ?? ''}`;
      const e = classOf.get(k);
      if (e) usedClasses.add(k);
      robots.push({ name: robotName(r), scope: e ? e.class : null, families: e?.family ? [e.family] : [], page: e?.other_robots_model_id ? orModelPath(e.other_robots_model_id) : null, other_robots_model_id: e?.other_robots_model_id ?? null });
      if (e && !bases.some((b) => b.basis === 'reviewed_class' && b.ref === k)) { bases.push({ scope: e.class, basis: 'reviewed_class', ref: k, review_state: e.review_state }); if (e.family) families.add(e.family); }
    }
    for (const [, rp] of humanoidRobots) if (rp.path && !robots.some((x) => x.page === rp.path)) robots.push({ name: rp.name, scope: 'humanoid', families: ['humanoid'], page: rp.path, other_robots_model_id: null });
    for (const oc of ors) for (const x of orRobots(oc)) if (!robots.some((y) => y.other_robots_model_id === x.other_robots_model_id)) robots.push(x);
    const scopes = sortScopes(uniq(bases.map((b) => b.scope)));
    const countries = [...c.countries, ...(c.country_multiple ? [COUNTRY_MULTIPLE] : []), ...(c.country_unknown && !c.country_multiple ? [COUNTRY_UNKNOWN] : [])];
    entries.push({
      entry_id: c.id,
      kind: 'deployment_case',
      title: `${c.organisations.map((o) => o.name).filter(Boolean).join(' and ') || 'Organisation not recorded'} · ${c.robots.map(robotName).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).join('; ') || 'Robot not recorded'}`,
      path,
      deployment_case: { deployment_id: c.id, path, records: c.records, sources: c.sources.length, reported_by: c.review.label },
      other_robots_cases: ors.map((oc) => ({ case_id: oc.case_id, path: otherRobotsCasePath(oc.case_id), title: oc.title, humanoid_coexistence: oc.humanoid_coexistence?.kind ?? null })),
      organisations: c.organisations.map((o) => o.name).filter(Boolean),
      robots: dedupeRobots(robots),
      scopes,
      class_established: scopes.length > 0,
      class_basis: bases.map((b) => ({ ...b, evidence: BASIS[b.basis].evidence })),
      families: Object.keys(FAMILY_LABELS).filter((f) => families.has(f)),
      tasks: [...deploymentTasks(c), ...ors.filter((oc) => oc.task).map((oc) => ({ key: oc.task, label: TASK_LABELS[oc.task], match: 'other_robots_case' }))].filter((t, i, a) => a.findIndex((x) => x.key === t.key) === i),
      sectors: uniq(c.sectors.map(key)),
      countries: uniq(countries),
      status: { key: c.status.dated ? c.status.key : 'undated', label: c.status.dated ? STATUS_LABELS[c.status.key] : STATUS_LABELS.undated, as_of: c.status.dated ? c.status.as_of : null, as_recorded: c.status.detail },
      first_date: c.first_date ?? null,
      last_date: c.last_date ?? null,
    });
  }
  // Other Robots atlas cases that are not already a Deployments case.
  for (const oc of atlas.cases) {
    if (linkedOr.has(oc.case_id)) continue;
    const st = OR_STATUS[oc.status];
    entries.push({
      entry_id: oc.case_id,
      kind: 'other_robots_case',
      title: oc.title,
      path: otherRobotsCasePath(oc.case_id),
      deployment_case: null,
      other_robots_cases: [{ case_id: oc.case_id, path: otherRobotsCasePath(oc.case_id), title: oc.title, humanoid_coexistence: oc.humanoid_coexistence?.kind ?? null }],
      organisations: [oc.operator].filter(Boolean),
      robots: orRobots(oc),
      scopes: ['other'],
      class_established: true,
      class_basis: [{ scope: 'other', basis: 'other_robots_case', ref: oc.case_id, evidence: 'documented' }],
      families: orCaseFamilies(oc),
      tasks: [{ key: oc.task, label: TASK_LABELS[oc.task], match: 'recorded' }],
      sectors: [key(oc.sector)],
      countries: [oc.country ?? COUNTRY_UNKNOWN],
      status: { key: st, label: STATUS_LABELS[st], as_of: oc.reported_date ?? null, as_recorded: { operation: 'Operation reported', pilot: 'Pilot', announced: 'Announced', research: 'Research', unconfirmed: 'Unconfirmed' }[oc.status] },
      first_date: oc.reported_date ?? null,
      last_date: oc.reported_date ?? null,
    });
  }
  const unused = (classes?.entries ?? []).filter((e) => !usedClasses.has(`${e.manufacturer}|${e.model}`)).map((e) => `${e.manufacturer}|${e.model}`);
  return {
    version: ROBOT_SCOPE_VERSION,
    note: 'Deployments cases and Other Robots atlas cases by robot type. Public fields only. A case is in Humanoids, Other robots or both because of the basis it lists; a case without one is counted in All robots only. Records are claims as their sources state them, not verified facts.',
    // Provenance and scope of each collection that feeds the entries (Javier, 16 Dec 2026).
    sources: [
      { id: 'deployments', title: 'Deployments cases', snapshot: deploymentsSnapshot, path: '/data/preview/deployments.json',
        scope: 'Cases of the Deployments tab, grouped by deployment id, public fields only. The Deployments aggregates (adoption, status and operation counts, evolution chart, programmes) cover these cases only, never the Other Robots atlas cases.' },
      { id: 'other-robots', title: 'Other Robots atlas cases', snapshot: atlas.exported_at, content_sha256: atlas.content_sha256, path: '/data/other-robots/atlas.json',
        scope: 'Published cases of the Other Robot Cases tab. A case that names an existing Deployments case is shown as that case and counted once; the others are added here only and are not part of any Deployments aggregate.' },
      { id: 'deployment-programs', title: 'Reviewed programme families', snapshot: programmes?.exported_at ?? null, path: '/data/deployments/programs.json',
        scope: 'Robot family of a reviewed programme (Deployment Programs tab), used as a documented class basis for its member cases. A programme groups cases; it is not a site.' },
      { id: 'robot-classes', title: 'Reviewed readings of the robot as recorded', snapshot: classes?.proposed_on ?? null, path: null,
        scope: 'Editorial reading of the manufacturer and model cells of Deployments records (tools/deployment-robot-classes.json), used only without a documented basis and labelled reading.' },
    ],
    counts: countEntries(entries),
    entries,
    unused_classes: unused,
  };
}

export function countEntries(entries) {
  const has2 = (e, s) => e.scopes.includes(s);
  return {
    all: entries.length,
    humanoid: entries.filter((e) => has2(e, 'humanoid')).length,
    other: entries.filter((e) => has2(e, 'other')).length,
    both: entries.filter((e) => has2(e, 'humanoid') && has2(e, 'other')).length,
    not_established: entries.filter((e) => !e.scopes.length).length,
    deployment_cases: entries.filter((e) => e.kind === 'deployment_case').length,
    other_robots_cases: entries.filter((e) => e.kind === 'other_robots_case').length,
    linked_other_robots_cases: entries.reduce((n, e) => n + (e.kind === 'deployment_case' ? e.other_robots_cases.length : 0), 0),
  };
}

export const FILTER_KEYS = Object.freeze(['scope', 'task', 'family', 'sector', 'country', 'status']);
// The same filter the pages run in the browser. Returns entries and their counts; unknown values are refused.
export function filterRobotScope(s, q = {}) {
  for (const k of Object.keys(q)) if (!FILTER_KEYS.includes(k)) throw new Error('unsupported_filter');
  if (q.scope !== undefined && !Object.hasOwn(SCOPE_VIEWS, q.scope)) throw new Error('unsupported_filter');
  if (q.status !== undefined && !Object.hasOwn(STATUS_LABELS, q.status)) throw new Error('unsupported_filter');
  if (q.family !== undefined && !Object.hasOwn(FAMILY_LABELS, q.family)) throw new Error('unsupported_filter');
  if (q.task !== undefined && !Object.hasOwn(TASK_LABELS, q.task)) throw new Error('unsupported_filter');
  for (const k of ['sector', 'country']) if (q[k] !== undefined && (typeof q[k] !== 'string' || q[k].length > 80)) throw new Error('unsupported_filter');
  const entries = s.entries.filter((e) => (!q.scope || q.scope === 'all' || e.scopes.includes(q.scope))
    && (!q.task || e.tasks.some((t) => t.key === q.task)) && (!q.family || e.families.includes(q.family))
    && (!q.sector || e.sectors.includes(q.sector)) && (!q.country || e.countries.includes(q.country))
    && (!q.status || e.status.key === q.status));
  return { ...s, filters: Object.fromEntries(FILTER_KEYS.filter((k) => q[k] !== undefined).map((k) => [k, q[k]])), counts: countEntries(entries), entries };
}

const ENTRY_KEYS = ['entry_id', 'kind', 'title', 'path', 'deployment_case', 'other_robots_cases', 'organisations', 'robots', 'scopes', 'class_established', 'class_basis', 'families', 'tasks', 'sectors', 'countries', 'status', 'first_date', 'last_date'];
const exact = (o, ks) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).sort().join() === [...ks].sort().join();
const safePath = (p) => typeof p === 'string' && /^\/[a-z0-9/#._-]*$/i.test(p) && !p.includes('//');
// Structural and boundary check of a published snapshot (pages, HTTP and MCP read the same file).
export function robotScopeProblems(s) {
  const out = [];
  if (!exact(s, ['version', 'note', 'sources', 'counts', 'entries', 'unused_classes']) || s.version !== ROBOT_SCOPE_VERSION || !Array.isArray(s.entries) || s.entries.length > 5000) return ['Invalid robot scope snapshot'];
  const ids = new Set();
  for (const e of s.entries) {
    if (!exact(e, ENTRY_KEYS)) { out.push(`Unexpected entry fields: ${e?.entry_id}`); continue; }
    if (ids.has(e.entry_id)) out.push(`Duplicate entry ${e.entry_id}`);
    ids.add(e.entry_id);
    if (!['deployment_case', 'other_robots_case'].includes(e.kind)) out.push(`Invalid kind ${e.entry_id}`);
    if (!safePath(e.path) || e.robots.some((r) => r.page !== null && !safePath(r.page))) out.push(`Invalid path ${e.entry_id}`);
    if (e.scopes.some((x) => !Object.hasOwn(SCOPES, x)) || e.class_established !== e.scopes.length > 0) out.push(`Invalid scope ${e.entry_id}`);
    if (e.class_basis.some((b) => !Object.hasOwn(BASIS, b.basis) || b.evidence !== BASIS[b.basis].evidence || !e.scopes.includes(b.scope))) out.push(`Invalid class basis ${e.entry_id}`);
    if (e.scopes.some((x) => !e.class_basis.some((b) => b.scope === x))) out.push(`Scope without basis ${e.entry_id}`);
    if (e.families.some((f) => !Object.hasOwn(FAMILY_LABELS, f))) out.push(`Invalid family ${e.entry_id}`);
    if (e.families.includes('humanoid') && !e.scopes.includes('humanoid')) out.push(`Humanoid family outside the humanoid scope ${e.entry_id}`);
    if (e.tasks.some((t) => !Object.hasOwn(TASK_LABELS, t.key) || !['recorded', 'crosswalk', 'other_robots_case'].includes(t.match))) out.push(`Invalid task ${e.entry_id}`);
    if (!Object.hasOwn(STATUS_LABELS, e.status?.key)) out.push(`Invalid status ${e.entry_id}`);
    if (e.kind === 'other_robots_case' && (e.deployment_case !== null || e.scopes.join() !== 'other')) out.push(`Invalid atlas entry ${e.entry_id}`);
  }
  for (const oc of s.entries.flatMap((e) => e.kind === 'deployment_case' ? e.other_robots_cases : [])) if (ids.has(oc.case_id)) out.push(`Other Robots case ${oc.case_id} counted twice`);
  if (JSON.stringify(countEntries(s.entries)) !== JSON.stringify(s.counts)) out.push('Counts differ from the entries');
  return out;
}
