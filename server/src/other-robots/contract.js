// Portable Other Robots source/snapshot contract. No Node imports: the Worker uses Web Crypto for its hash,
// while atlas.js is the backwards-compatible Node hashing facade used by the static tools.
// Other Robots atlas, contract version 1 (Javier, 1 Dec 2026): reader and validator of six optional native master tabs
// that hold the reviewed research behind the task-led Other Robots section. Shared by the static exporter
// (tools/export-other-robots.mjs), the page generator and the tests. The Worker import and the API do not read these
// tabs; the legacy "Other Robots" tab (A:C other robots, E:G educational robots) is never read or rewritten here, and a
// workbook without the six tabs stays valid everywhere else.
//
// Tabs (exact titles, exact header rows, one record per row; list cells hold strict JSON):
//   Other Robot Models     OR-M-  one robot model or version
//   Other Robot Cases      OR-C-  one documented use of a model at an operator
//   Other Robot Providers  OR-P-  one provider (maker, integrator, distributor, RaaS, service)
//   Other Robot Links      OR-L-  one typed relation between two records, or to a site page or external page
//   Other Robot Families   one row per reviewed family id (vocabulary below)
//   Other Robot Scenarios  OR-S-  one workflow: task -> robot or person -> handoff -> exception and oversight
//
// Rules:
// - Unknown is null (an empty cell), never a zero, a default capability or an inferred value.
// - Every vocabulary value is reviewed below; a new value fails the export until it is reviewed here.
// - Every record cites at least one source {url, title, publisher, published_at, locator, checked_at, claim_scope}.
// - Every reference resolves: model, case, provider and scenario ids, and site paths that must be current pages.
// - A provider's territory comes only from what it states or from a documented project country, never from its
//   headquarters. Platform support is a listed model with sources, never inferred from a family.
// - A case that is an existing Deployments case links to it and copies none of its paid detail (site, description).
// - A scenario is conceptual unless a documented case of this atlas stands behind it.
// - Only rows marked REVIEW STATUS = published reach any reader.

export const VERSION = 1;

export const TABS = Object.freeze({
  models: 'Other Robot Models',
  cases: 'Other Robot Cases',
  providers: 'Other Robot Providers',
  links: 'Other Robot Links',
  families: 'Other Robot Families',
  scenarios: 'Other Robot Scenarios',
});

export const HEADERS = Object.freeze({
  models: Object.freeze([
    'MODEL ID', 'NAME', 'VERSION', 'MANUFACTURER', 'FAMILIES', 'ARCHITECTURE', 'PURPOSES', 'TASKS', 'ENVIRONMENTS',
    'CONTROL MODE', 'HUMAN ASSISTANCE', 'CAPABILITIES', 'AVAILABILITY', 'COMMERCIAL TERMS', 'REQUIREMENTS',
    'HUMANOID RELATIONSHIP', 'CANONICAL CATALOGUE URL', 'LEGACY NAME', 'OFFICIAL URL', 'SOURCES', 'LIMITATIONS',
    'REVIEW STATUS',
  ]),
  cases: Object.freeze([
    'CASE ID', 'TITLE', 'OPERATOR', 'SITE', 'COUNTRY', 'MODEL IDS', 'FAMILIES', 'TASK', 'SECTOR', 'STATUS', 'CONTROL MODE',
    'EVIDENCE ORIGIN', 'REPORTED DATE', 'EXISTING DEPLOYMENT URL', 'DESCRIPTION', 'HUMANOID COEXISTENCE', 'SOURCES',
    'LIMITATIONS', 'REVIEW STATUS',
  ]),
  providers: Object.freeze([
    'PROVIDER ID', 'NAME', 'ROLES', 'FAMILIES', 'PLATFORMS', 'TASKS', 'SERVICE TERRITORIES', 'TERRITORY BASIS',
    'EXISTING INTEGRATOR URL', 'OFFICIAL URL', 'PROJECT EVIDENCE', 'SOURCES', 'LIMITATIONS', 'REVIEW STATUS',
  ]),
  links: Object.freeze([
    'LINK ID', 'FROM ID', 'RELATION', 'TO ID OR URL', 'LABEL', 'EVIDENCE STATUS', 'SOURCES', 'LIMITATIONS',
    'REVIEW STATUS',
  ]),
  families: Object.freeze([
    'FAMILY ID', 'TITLE', 'OVERVIEW', 'USE CASES', 'HUMANOID QUESTION', 'REQUIREMENTS', 'LIMITATIONS', 'REVIEW STATUS',
  ]),
  scenarios: Object.freeze([
    'SCENARIO ID', 'TITLE', 'SECTOR', 'STATUS', 'STEPS', 'HUMANOID ROLE', 'EXCEPTIONS', 'ORCHESTRATION', 'READINESS',
    'RELATED IDS', 'SOURCES', 'LIMITATIONS', 'REVIEW STATUS',
  ]),
});

const field = (h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_');

// ---- Reviewed vocabularies, with reader-facing labels.
export const FAMILIES = Object.freeze({
  'transport-logistics': 'Transport & Logistics Robots',
  'arms-workcells': 'Robot Arms & Workcells',
  'mobile-manipulators': 'Mobile Manipulators',
  'service-robots': 'Service Robots',
  'legged-inspection': 'Legged & Inspection Robots',
  'drones-delivery': 'Drones & Delivery Robots',
  // Added 1 Dec 2026 for teleoperated underwater vehicles (ROVs); published once its family row is reviewed.
  'underwater-robots': 'Underwater Robots',
});
// The six families of phase 1 (1 Dec 2026): always published.
export const CORE_FAMILIES = Object.freeze(['transport-logistics', 'arms-workcells', 'mobile-manipulators', 'service-robots', 'legged-inspection', 'drones-delivery']);
export const TASKS = Object.freeze({
  transport: 'Transport',
  manipulate: 'Manipulate',
  clean: 'Clean',
  inspect: 'Inspect',
  deliver: 'Deliver',
  learn: 'Learn and research',
  // Added 1 Dec 2026 for guide, reception and companion robots; the six earlier task ids and their links stay valid.
  interact: 'Guide and interact',
  cultivate: 'Seed, weed and treat crops',
});
export const ARCHITECTURES = Object.freeze({
  fixed_arm: 'Fixed robot arm',
  cartesian_gantry: 'Cartesian or gantry system',
  wheeled_base: 'Wheeled mobile base',
  tracked_base: 'Tracked mobile base',
  wheeled_base_with_arm: 'Wheeled base with arm',
  legged: 'Legged',
  legged_with_arm: 'Legged with arm',
  aerial: 'Aerial (drone)',
  underwater_rov: 'Underwater remotely operated vehicle (ROV)',
  fixed_installation: 'Fixed installation (cell or station)',
  modular_kit: 'Modular kit',
});
export const PURPOSES = Object.freeze({
  commercial: 'Commercial operations',
  industrial: 'Industrial production',
  research: 'Research',
  education: 'Education',
  consumer: 'Consumer and home',
});
export const ENVIRONMENTS = Object.freeze({
  warehouse: 'Warehouse and distribution',
  factory: 'Factory',
  hospital: 'Hospital and care',
  hospitality: 'Hotels and restaurants',
  retail: 'Retail',
  office: 'Office and public buildings',
  home: 'Home',
  outdoor_urban: 'Outdoor, urban',
  outdoor_industrial: 'Outdoor, industrial sites',
  energy_utilities: 'Energy and utilities',
  agriculture: 'Agriculture',
  construction: 'Construction',
  laboratory: 'Laboratory',
  classroom: 'Classroom',
  underwater: 'Underwater',
});
export const CONTROL_MODES = Object.freeze({
  autonomous: 'Autonomous within a defined area and task',
  supervised_autonomy: 'Autonomous with remote or on-site supervision',
  shared_control: 'Shared control between operator and robot',
  teleoperated: 'Teleoperated',
  preprogrammed: 'Programmed sequence',
});
export const AVAILABILITY = Object.freeze({
  commercially_available: 'Commercially available',
  limited_or_pilot: 'Limited release or pilot programme',
  in_development: 'In development',
  research_platform: 'Research platform',
  discontinued: 'Discontinued',
});
export const HUMANOID_RELATIONSHIP = Object.freeze({
  coexistence_documented: 'Documented working alongside a humanoid',
  complement_conceptual: 'Could work alongside humanoids (conceptual)',
  alternative_for_task: 'Another way to do a task humanoids target',
  shared_technology: 'Shares technology with humanoids',
  none_stated: 'No relationship stated',
});
export const CASE_STATUS = Object.freeze({
  announced: 'Announced',
  pilot: 'Pilot',
  operation: 'Operation reported',
  research: 'Research',
  unconfirmed: 'Unconfirmed',
});
export const SECTORS = Object.freeze({
  logistics: 'Logistics',
  manufacturing: 'Manufacturing',
  healthcare: 'Healthcare',
  hospitality: 'Hospitality',
  retail: 'Retail',
  home: 'Home',
  agriculture: 'Agriculture',
  energy_utilities: 'Energy and utilities',
  construction: 'Construction',
  public_services: 'Public services',
  education_research: 'Education and research',
});
export const EVIDENCE_ORIGIN = Object.freeze({
  operator: 'Operator',
  maker: 'Manufacturer',
  provider: 'Integrator or provider',
  independent_media: 'Independent media',
  academic: 'Academic publication',
  public_authority: 'Public authority',
});
export const COEXISTENCE = Object.freeze({
  documented: 'Documented with a humanoid',
  conceptual: 'Conceptual',
  none_reported: 'None reported',
});
export const PROVIDER_ROLES = Object.freeze({
  manufacturer: 'Manufacturer',
  integrator: 'Integrator',
  distributor: 'Distributor or reseller',
  rental_raas: 'Rental or robots as a service',
  service_maintenance: 'Service and maintenance',
  software_platform: 'Fleet or orchestration software',
});
export const TERRITORY_BASIS = Object.freeze({
  provider_stated: 'Service coverage stated by the provider',
  documented_projects: 'Countries of documented projects only',
  not_established: 'Not established',
});
export const LINK_RELATIONS = Object.freeze({
  works_with: 'Documented working with',
  supplied_by: 'Supplied or integrated by',
  uses_component: 'Uses component',
  runs_software: 'Runs software',
  successor_of: 'Successor of',
  related_deployment: 'Related deployment case',
  related_page: 'Related Why Humanoid? page',
  related_source: 'Related external page',
});
export const LINK_EVIDENCE = Object.freeze({
  documented: 'Documented',
  announced: 'Announced',
  conceptual: 'Conceptual',
});
export const SCENARIO_STATUS = Object.freeze({
  conceptual: 'Conceptual workflow',
  documented: 'Documented workflow',
});
export const ACTOR_KINDS = Object.freeze({
  robot_model: 'Robot model',
  robot_family: 'Robot family',
  humanoid: 'Humanoid robot',
  person: 'Person',
  system: 'Software system',
});
export const READINESS = Object.freeze({
  process_measurement: 'Process measurement',
  task_exceptions: 'Task exceptions',
  handoffs: 'Handoffs',
  access_doors_elevators: 'Access, doors and elevators',
  charging: 'Charging',
  connectivity: 'Connectivity',
  wms_mes_erp: 'WMS, MES or ERP integration',
  risk_assessment: 'Risk assessment',
  training: 'Training of people',
  maintenance: 'Maintenance',
});
export const REVIEW_STATUS = Object.freeze({ published: 'Published', unverified: 'Unverified', internal: 'Internal' });

// ---- Shapes.
const ID = {
  models: /^OR-M-[A-Z0-9]+(?:-[A-Z0-9]+)*$/,
  cases: /^OR-C-[A-Z0-9]+(?:-[A-Z0-9]+)*$/,
  providers: /^OR-P-[A-Z0-9]+(?:-[A-Z0-9]+)*$/,
  links: /^OR-L-[A-Z0-9]+(?:-[A-Z0-9]+)*$/,
  scenarios: /^OR-S-[A-Z0-9]+(?:-[A-Z0-9]+)*$/,
};
const ID_FIELD = { models: 'model_id', cases: 'case_id', providers: 'provider_id', links: 'link_id', families: 'family_id', scenarios: 'scenario_id' };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PARTIAL = /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/;
// Internal paths a record may point to. Each must also be a current page (checked by the exporter).
export const SITE_PATH = /^\/(?:humanoids|companies|deployments|other-robots|components|software|simulators|datasets|benchmarks|investment|reports|blog|news|wiki|integrators)(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*\/(?:#[A-Za-z0-9_-]+)?$/;
const MARKUP = /<[a-z!/?][^>]*>|\]\(|javascript:|data:text/i;

const text = (v) => (v === null || v === undefined ? '' : String(v).trim());
// A nested JSON value that must be a string: anything else reads as empty, so an object never passes as text.
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const realDay = (y, m, d) => { const t = Date.UTC(y, m - 1, d); if (!Number.isFinite(t)) return false; const x = new Date(t); return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d; };
export const validDay = (s) => DAY.test(String(s)) && realDay(...String(s).split('-').map(Number));
export const validPartialDate = (s) => {
  if (!PARTIAL.test(String(s))) return false;
  const [y, m, d] = String(s).split('-').map(Number);
  if (y < 1900 || y > 2100) return false;
  if (m !== undefined && (m < 1 || m > 12)) return false;
  return d === undefined || realDay(y, m, d);
};
export function safeUrl(value) {
  let u;
  try { u = new URL(value); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || /\s/.test(value)) return null;
  // No referral or tracking parameters on a published link.
  for (const k of u.searchParams.keys()) if (/^(utm_|ref$|referrer$|aff|affiliate|partner$|fbclid$|gclid$)/i.test(k)) return null;
  return u.href;
}

// Field kinds per tab: list (strict JSON array), json (strict JSON object or array), or plain text.
const LISTS = {
  models: ['families', 'purposes', 'tasks', 'environments', 'capabilities', 'requirements', 'sources', 'commercial_terms'],
  cases: ['model_ids', 'families', 'sources'],
  providers: ['roles', 'families', 'platforms', 'tasks', 'service_territories', 'project_evidence', 'sources'],
  links: ['sources'],
  families: ['use_cases', 'requirements'],
  scenarios: ['steps', 'exceptions', 'readiness', 'related_ids', 'sources'],
};
const OBJECTS = { models: ['humanoid_relationship'], cases: ['humanoid_coexistence'] };

function parseCell(tab, key, raw, at, p) {
  if (raw === '') return null;
  const isList = LISTS[tab]?.includes(key);
  const isObject = OBJECTS[tab]?.includes(key);
  if (!isList && !isObject) return raw;
  let v;
  try { v = JSON.parse(raw); } catch { p(`${at}: ${key.toUpperCase().replace(/_/g, ' ')} is not strict JSON`); return null; }
  if (isList && !Array.isArray(v)) { p(`${at}: ${key.toUpperCase().replace(/_/g, ' ')} must be a JSON array`); return null; }
  if (isObject && (v === null || typeof v !== 'object' || Array.isArray(v))) { p(`${at}: ${key.toUpperCase().replace(/_/g, ' ')} must be a JSON object`); return null; }
  return v;
}

function rowsOf(values, tab) {
  const headers = HEADERS[tab];
  const title = TABS[tab];
  const problems = [];
  const header = (values?.[0] ?? []).map(text);
  while (header.length > headers.length && header[header.length - 1] === '') header.pop();
  if (header.length !== headers.length || header.some((h, i) => h !== headers[i])) {
    problems.push(`${title}: header must be exactly ${headers.join(' | ')}`);
    return { rows: [], problems };
  }
  const rows = [];
  (values ?? []).slice(1).forEach((r, i) => {
    const cells = headers.map((_, k) => text(r?.[k]));
    const extra = (r ?? []).slice(headers.length).map(text).filter(Boolean);
    if (cells.every((c) => c === '') && !extra.length) return;
    const at = `${title} row ${i + 2}`;
    const p = (m) => problems.push(m);
    if (extra.length) p(`${at}: values beyond the ${headers.length} contract columns`);
    const rec = { sheet_row: i + 2 };
    headers.forEach((h, k) => { rec[field(h)] = parseCell(tab, field(h), cells[k], at, p); });
    rows.push(rec);
  });
  return { rows, problems };
}

// Read the six tabs from a workbook export ({ exact tab title: rows of cells, header first }). Only these exact titles are
// read. All six are needed to publish: a partial set returns the missing titles as problems.
export function readOtherRobots(workbook) {
  const out = { problems: [] };
  const missing = Object.entries(TABS).filter(([, t]) => !workbook?.[t]).map(([, t]) => t);
  if (missing.length) return { ...Object.fromEntries(Object.keys(TABS).map((k) => [k, null])), problems: missing.map((t) => `${t} tab is absent`) };
  for (const [k, t] of Object.entries(TABS)) {
    const r = rowsOf(workbook[t], k);
    out[k] = r.rows;
    out.problems.push(...r.problems);
  }
  return out;
}

// ---- Validation.
function sourceProblems(list, at, p, { required = true } = {}) {
  if (!list || !list.length) { if (required) p(`${at}: SOURCES needs at least one source`); return; }
  list.forEach((s, i) => {
    const sa = `${at} source ${i + 1}`;
    if (!isObject(s)) { p(`${sa}: must be an object`); return; }
    const keys = ['url', 'title', 'publisher', 'published_at', 'locator', 'checked_at', 'claim_scope'];
    for (const k of Object.keys(s)) if (!keys.includes(k)) p(`${sa}: unknown key ${k}`);
    if (!safeUrl(s.url)) p(`${sa}: url must be https without credentials or referral parameters`);
    for (const k of ['title', 'publisher', 'locator', 'claim_scope']) if (!str(s[k])) p(`${sa}: ${k} is required`);
    if (s.published_at !== null && s.published_at !== undefined && (typeof s.published_at !== 'string' || !validPartialDate(s.published_at))) p(`${sa}: published_at must be a real YYYY, YYYY-MM or YYYY-MM-DD, or null`);
    if (typeof s.checked_at !== 'string' || !validDay(s.checked_at)) p(`${sa}: checked_at must be a real YYYY-MM-DD`);
  });
}
// A nested list that may be missing; anything else than an array is a reported problem, read as empty (never iterated).
const listOf = (v, name, p) => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) { p(`${name} must be a JSON list`); return []; }
  return v;
};
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const strings = (list, at, name, p, { min = 0 } = {}) => {
  if (list === null) { if (min) p(`${at}: ${name} is required`); return; }
  if (list.length < min) p(`${at}: ${name} needs at least ${min} value${min === 1 ? '' : 's'}`);
  if (list.some((v) => typeof v !== 'string' || !text(v))) p(`${at}: ${name} must be a list of non-empty strings`);
  if (new Set(list).size !== list.length) p(`${at}: ${name} repeats a value`);
};
const vocabList = (list, vocab, at, name, p, opts) => {
  strings(list, at, name, p, opts);
  for (const v of list ?? []) if (typeof v === 'string' && !(v in vocab)) p(`${at}: unknown ${name} value "${v}"`);
};
const vocabOne = (v, vocab, at, name, p, { required = false } = {}) => {
  if (v === null) { if (required) p(`${at}: ${name} is required`); return; }
  if (!(v in vocab)) p(`${at}: unknown ${name} "${v}"`);
};
function markupProblems(rec, at, p) {
  const walk = (v, path) => {
    if (typeof v === 'string') { if (MARKUP.test(v) && !/^https:\/\//.test(v)) p(`${at}: ${path} contains markup or a script link`); }
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
  };
  for (const [k, v] of Object.entries(rec)) if (k !== 'sheet_row') walk(v, k.toUpperCase().replace(/_/g, ' '));
}

// Every reason a reader could be misled; empty when the six tabs can be published. countries: a Set of the reviewed
// country and region names in lower case (placeNames()); COUNTRY takes a country, SERVICE TERRITORIES also a region.
export function otherRobotsProblems(tabs, { countries = null } = {}) {
  const out = [];
  const ids = {};
  for (const tab of Object.keys(TABS)) {
    ids[tab] = new Map();
    for (const r of tabs[tab] ?? []) {
      const id = r[ID_FIELD[tab]];
      const at = `${TABS[tab]} row ${r.sheet_row}${id ? ` (${id})` : ''}`;
      const p = (m) => out.push(`${at}: ${m.replace(`${at}: `, '')}`);
      if (!id) { p(`${ID_FIELD[tab].toUpperCase().replace(/_/g, ' ')} is required`); continue; }
      if (tab === 'families' ? !(id in FAMILIES) : !ID[tab].test(id)) p(`malformed id "${id}"`);
      if (ids[tab].has(id)) p(`duplicate id ${id}`);
      ids[tab].set(id, r);
      vocabOne(r.review_status, REVIEW_STATUS, at, 'REVIEW STATUS', p, { required: true });
      markupProblems(r, at, p);
    }
  }
  const pub = (tab) => [...ids[tab].values()].filter((r) => r.review_status === 'published');
  const pubIds = Object.fromEntries(Object.keys(TABS).map((t) => [t, new Set(pub(t).map((r) => r[ID_FIELD[t]]))]));
  const anyId = (id) => Object.values(pubIds).some((s) => s.has(id));
  const at = (tab, r) => `${TABS[tab]} row ${r.sheet_row} (${r[ID_FIELD[tab]]})`;

  // Families: the six phase-1 families are always published; a family added later is published once its row is
  // reviewed, and every family a record names must be published.
  for (const f of CORE_FAMILIES) if (!pubIds.families.has(f)) out.push(`${TABS.families}: family ${f} is missing or not published`);
  const named = new Set([
    ...pub('models').flatMap((r) => (Array.isArray(r.families) ? r.families : [])),
    ...pub('cases').flatMap((r) => (Array.isArray(r.families) ? r.families : [])),
    ...pub('providers').flatMap((r) => (Array.isArray(r.families) ? r.families : [])),
  ]);
  for (const f of named) if (f in FAMILIES && !pubIds.families.has(f)) out.push(`${TABS.families}: family ${f} is named by a published record but is missing or not published`);
  for (const r of pub('families')) {
    const a = at('families', r);
    const p = (m) => out.push(m.startsWith(`${a}: `) ? m : `${a}: ${m}`);
    for (const k of ['title', 'overview', 'humanoid_question', 'limitations']) if (!r[k]) p(`${k.toUpperCase().replace(/_/g, ' ')} is required`);
    strings(r.use_cases, a, 'USE CASES', p, { min: 1 });
    strings(r.requirements, a, 'REQUIREMENTS', p);
  }

  for (const r of pub('models')) {
    const a = at('models', r);
    const p = (m) => out.push(m.startsWith(`${a}: `) ? m : `${a}: ${m}`);
    for (const k of ['name', 'manufacturer', 'limitations']) if (!r[k]) p(`${k.toUpperCase()} is required`);
    vocabList(r.families, FAMILIES, a, 'FAMILIES', p, { min: 1 });
    vocabOne(r.architecture, ARCHITECTURES, a, 'ARCHITECTURE', p);
    vocabList(r.purposes, PURPOSES, a, 'PURPOSES', p);
    vocabList(r.tasks, TASKS, a, 'TASKS', p, { min: 1 });
    vocabList(r.environments, ENVIRONMENTS, a, 'ENVIRONMENTS', p);
    vocabOne(r.control_mode, CONTROL_MODES, a, 'CONTROL MODE', p);
    vocabOne(r.availability, AVAILABILITY, a, 'AVAILABILITY', p);
    strings(r.capabilities, a, 'CAPABILITIES', p);
    strings(r.requirements, a, 'REQUIREMENTS', p);
    for (const [i, t] of (r.commercial_terms ?? []).entries()) {
      if (!isObject(t)) { p(`COMMERCIAL TERMS ${i + 1} must be an object {terms, as_of, source_url}`); continue; }
      for (const k of Object.keys(t)) if (!['terms', 'as_of', 'source_url'].includes(k)) p(`COMMERCIAL TERMS ${i + 1}: unknown key ${k}`);
      if (!str(t.terms)) p(`COMMERCIAL TERMS ${i + 1}: terms is required`);
      if (typeof t.as_of !== 'string' || !validPartialDate(t.as_of)) p(`COMMERCIAL TERMS ${i + 1}: as_of must be a real date (terms are dated)`);
      if (!safeUrl(t.source_url)) p(`COMMERCIAL TERMS ${i + 1}: source_url must be https`);
    }
    const hr = r.humanoid_relationship;
    if (!hr) p('HUMANOID RELATIONSHIP is required ({"kind": …, "note": …}); use kind none_stated when sources say nothing');
    else {
      for (const k of Object.keys(hr)) if (!['kind', 'note', 'case_ids'].includes(k)) p(`HUMANOID RELATIONSHIP: unknown key ${k}`);
      vocabOne(hr.kind ?? null, HUMANOID_RELATIONSHIP, a, 'HUMANOID RELATIONSHIP kind', p, { required: true });
      if (hr.kind !== 'none_stated' && !str(hr.note)) p('HUMANOID RELATIONSHIP note is required');
      const caseIds = listOf(hr.case_ids, 'HUMANOID RELATIONSHIP case_ids', p);
      for (const c of caseIds) if (!pubIds.cases.has(c)) p(`HUMANOID RELATIONSHIP case ${String(c)} is not a published case`);
      if (hr.kind === 'coexistence_documented') {
        // Documented coexistence stands only on a published case, in pilot or operation, that documents a humanoid and
        // names this model. An announcement, a research arrangement or a case of another model never upgrades it.
        if (!caseIds.length) p('coexistence_documented needs case_ids of a case that documents coexistence with this model');
        for (const c of caseIds) {
          const k = ids.cases.get(c);
          if (!k || k.review_status !== 'published') continue;
          if (!(Array.isArray(k.model_ids) && k.model_ids.includes(r.model_id))) p(`HUMANOID RELATIONSHIP case ${c} does not name this model in MODEL IDS`);
          if (k.humanoid_coexistence?.kind !== 'documented') p(`HUMANOID RELATIONSHIP case ${c} does not document coexistence with a humanoid (its kind is ${k.humanoid_coexistence?.kind ?? 'missing'})`);
          if (!['pilot', 'operation'].includes(k.status)) p(`HUMANOID RELATIONSHIP case ${c} is ${k.status ?? 'without status'}; documented coexistence needs a pilot or an operation`);
        }
      }
    }
    // A page that already IS this model: a humanoid catalogue entry or a legacy Other Robots entry. A maker's or company
    // page is never a model page (LEGACY NAME relates a model to such an entry without relabelling it).
    if (r.canonical_catalogue_url && !/^\/(?:humanoids|other-robots)\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(r.canonical_catalogue_url)) p('CANONICAL CATALOGUE URL must be a site path /humanoids/<slug>/ or /other-robots/<slug>/ that already is this model');
    if (r.official_url && !safeUrl(r.official_url)) p('OFFICIAL URL must be https without credentials or referral parameters');
    sourceProblems(r.sources, a, p);
  }

  for (const r of pub('cases')) {
    const a = at('cases', r);
    const p = (m) => out.push(m.startsWith(`${a}: `) ? m : `${a}: ${m}`);
    for (const k of ['title', 'operator', 'limitations']) if (!r[k]) p(`${k.toUpperCase()} is required`);
    // Scope: exact models (MODEL IDS) and/or reviewed families (FAMILIES, 1 Dec 2026). A case whose source does not name
    // the exact model or generation keeps MODEL IDS empty and its families; it is never evidence for a model it does not
    // name.
    strings(r.model_ids, a, 'MODEL IDS', p);
    for (const m of r.model_ids ?? []) if (!pubIds.models.has(m)) p(`MODEL IDS: ${String(m)} is not a published model`);
    vocabList(r.families, FAMILIES, a, 'FAMILIES', p);
    if (!(r.model_ids ?? []).length && !(r.families ?? []).length) p('MODEL IDS or FAMILIES needs at least one value (an exact model, or the reviewed families of a case whose model is not documented)');
    vocabOne(r.task, TASKS, a, 'TASK', p, { required: true });
    vocabOne(r.sector, SECTORS, a, 'SECTOR', p, { required: true });
    vocabOne(r.status, CASE_STATUS, a, 'STATUS', p, { required: true });
    vocabOne(r.control_mode, CONTROL_MODES, a, 'CONTROL MODE', p);
    vocabOne(r.evidence_origin, EVIDENCE_ORIGIN, a, 'EVIDENCE ORIGIN', p, { required: true });
    if (r.reported_date !== null && !validPartialDate(r.reported_date)) p('REPORTED DATE must be a real YYYY, YYYY-MM or YYYY-MM-DD');
    if (r.country !== null && countries && !countries.has(r.country.toLowerCase())) p(`COUNTRY "${r.country}" is not a reviewed country name`);
    if (r.existing_deployment_url) {
      if (!/^\/deployments\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(r.existing_deployment_url)) p('EXISTING DEPLOYMENT URL must be a site path /deployments/<slug>/');
      // The Deployments case keeps its paid detail: this atlas copies neither its site nor its task description.
      if (r.site || r.description) p('a case that is an existing Deployments case leaves SITE and DESCRIPTION empty (its detail stays in Deployments)');
    } else if (!r.description) p('DESCRIPTION is required for a case that is not an existing Deployments case');
    const hc = r.humanoid_coexistence;
    if (!hc) p('HUMANOID COEXISTENCE is required ({"kind": …}); use none_reported when sources say nothing');
    else {
      for (const k of Object.keys(hc)) if (!['kind', 'note', 'humanoid_path', 'reported_humanoid'].includes(k)) p(`HUMANOID COEXISTENCE: unknown key ${k}`);
      vocabOne(hc.kind ?? null, COEXISTENCE, a, 'HUMANOID COEXISTENCE kind', p, { required: true });
      // humanoid_path only for an exact catalogue match of the reported robot and generation. When the source names a
      // humanoid that has no exact catalogue page (another generation, say), the path stays null and reported_humanoid
      // says what the source reports; the identity stays unresolved and is never linked to a near match.
      if (hc.kind === 'documented' && !str(hc.note)) p('documented coexistence needs a note');
      if (hc.kind === 'documented' && !str(hc.humanoid_path) && !str(hc.reported_humanoid)) p('documented coexistence needs the exact humanoid_path, or reported_humanoid (maker, model and generation as the source reports them) when no exact catalogue match exists');
      if (hc.reported_humanoid !== undefined && hc.reported_humanoid !== null && !str(hc.reported_humanoid)) p('HUMANOID COEXISTENCE reported_humanoid is empty; use null');
      if (hc.humanoid_path !== undefined && hc.humanoid_path !== null && !/^\/humanoids\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(hc.humanoid_path)) p('HUMANOID COEXISTENCE humanoid_path must be /humanoids/<slug>/');
      if (hc.kind === 'documented' && r.status === 'unconfirmed') p('an unconfirmed case cannot document coexistence');
    }
    sourceProblems(r.sources, a, p);
  }

  for (const r of pub('providers')) {
    const a = at('providers', r);
    const p = (m) => out.push(m.startsWith(`${a}: `) ? m : `${a}: ${m}`);
    for (const k of ['name', 'limitations']) if (!r[k]) p(`${k.toUpperCase()} is required`);
    vocabList(r.roles, PROVIDER_ROLES, a, 'ROLES', p, { min: 1 });
    vocabList(r.families, FAMILIES, a, 'FAMILIES', p, { min: 1 });
    vocabList(r.tasks, TASKS, a, 'TASKS', p);
    strings(r.platforms, a, 'PLATFORMS', p);
    for (const m of r.platforms ?? []) if (!pubIds.models.has(m)) p(`PLATFORMS: ${m} is not a published model`);
    strings(r.service_territories, a, 'SERVICE TERRITORIES', p);
    vocabOne(r.territory_basis, TERRITORY_BASIS, a, 'TERRITORY BASIS', p, { required: true });
    if (r.territory_basis === 'not_established' && (r.service_territories ?? []).length) p('SERVICE TERRITORIES must be empty when TERRITORY BASIS is not_established');
    if (r.territory_basis && r.territory_basis !== 'not_established' && !(r.service_territories ?? []).length) p('SERVICE TERRITORIES is required unless TERRITORY BASIS is not_established');
    if (countries) for (const t of r.service_territories ?? []) if (typeof t === 'string' && !countries.has(t.toLowerCase())) p(`SERVICE TERRITORIES "${t}" is not a reviewed country or region name`);
    if (r.existing_integrator_url && !/^\/companies\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(r.existing_integrator_url)) p('EXISTING INTEGRATOR URL must be a site path /companies/<slug>/');
    if (r.official_url && !safeUrl(r.official_url)) p('OFFICIAL URL must be https without credentials or referral parameters');
    for (const [i, e] of (r.project_evidence ?? []).entries()) {
      if (!isObject(e)) { p(`PROJECT EVIDENCE ${i + 1} must be an object {text, case_id, source_url}`); continue; }
      for (const k of Object.keys(e)) if (!['text', 'case_id', 'source_url'].includes(k)) p(`PROJECT EVIDENCE ${i + 1}: unknown key ${k}`);
      if (!str(e.text)) p(`PROJECT EVIDENCE ${i + 1}: text is required`);
      if (e.case_id && !pubIds.cases.has(e.case_id)) p(`PROJECT EVIDENCE ${i + 1}: ${e.case_id} is not a published case`);
      if (!e.case_id && !safeUrl(e.source_url)) p(`PROJECT EVIDENCE ${i + 1}: a case_id or an https source_url is required`);
    }
    sourceProblems(r.sources, a, p);
  }

  for (const r of pub('links')) {
    const a = at('links', r);
    const p = (m) => out.push(m.startsWith(`${a}: `) ? m : `${a}: ${m}`);
    if (!anyId(r.from_id)) p(`FROM ID ${r.from_id} is not a published record of this atlas`);
    vocabOne(r.relation, LINK_RELATIONS, a, 'RELATION', p, { required: true });
    vocabOne(r.evidence_status, LINK_EVIDENCE, a, 'EVIDENCE STATUS', p, { required: true });
    if (!r.label) p('LABEL is required');
    if (!r.limitations) p('LIMITATIONS is required');
    const to = r.to_id_or_url ?? '';
    if (!to) p('TO ID OR URL is required');
    else if (/^OR-/.test(to)) { if (!anyId(to)) p(`TO ID ${to} is not a published record of this atlas`); }
    else if (to.startsWith('/')) { if (!SITE_PATH.test(to)) p(`TO path ${to} is not a site path`); }
    else if (!safeUrl(to)) p('TO URL must be https without credentials or referral parameters');
    if (r.relation === 'related_source' && !safeUrl(to)) p('related_source points to an https page');
    if (r.relation === 'related_deployment' && !/^\/deployments\/[a-z0-9-]+\/$/.test(to)) p('related_deployment points to /deployments/<slug>/');
    if (r.from_id === to) p('a record cannot link to itself');
    sourceProblems(r.sources, a, p, { required: r.evidence_status !== 'conceptual' });
  }

  for (const r of pub('scenarios')) {
    const a = at('scenarios', r);
    const p = (m) => out.push(m.startsWith(`${a}: `) ? m : `${a}: ${m}`);
    for (const k of ['title', 'humanoid_role', 'orchestration', 'limitations']) if (!r[k]) p(`${k.toUpperCase().replace(/_/g, ' ')} is required`);
    vocabOne(r.sector, SECTORS, a, 'SECTOR', p, { required: true });
    vocabOne(r.status, SCENARIO_STATUS, a, 'STATUS', p, { required: true });
    if (!(r.steps ?? []).length) p('STEPS needs at least one step');
    for (const [i, s] of (r.steps ?? []).entries()) {
      const sa = `STEP ${i + 1}`;
      if (!isObject(s)) { p(`${sa} must be an object`); continue; }
      for (const k of Object.keys(s)) if (!['task', 'actor', 'handoff', 'exception', 'oversight'].includes(k)) p(`${sa}: unknown key ${k}`);
      if (!str(s.task)) p(`${sa}: task is required`);
      const ac = s.actor;
      if (!isObject(ac)) { p(`${sa}: actor {kind, label, ref} is required`); continue; }
      for (const k of Object.keys(ac)) if (!['kind', 'label', 'ref'].includes(k)) p(`${sa}: unknown actor key ${k}`);
      vocabOne(ac.kind ?? null, ACTOR_KINDS, a, `${sa} actor kind`, p, { required: true });
      if (!str(ac.label)) p(`${sa}: actor label is required`);
      if (ac.kind === 'robot_model' && !pubIds.models.has(ac.ref)) p(`${sa}: actor ref ${ac.ref} is not a published model`);
      if (ac.kind === 'robot_family' && !(ac.ref in FAMILIES)) p(`${sa}: actor ref ${ac.ref} is not a family`);
      if (ac.kind === 'humanoid' && ac.ref !== undefined && ac.ref !== null && ac.ref !== '' && !/^\/humanoids\/[a-z0-9-]+\/$/.test(ac.ref)) p(`${sa}: a humanoid actor ref is /humanoids/<slug>/ or empty`);
      for (const k of ['handoff', 'exception', 'oversight']) if (s[k] !== undefined && s[k] !== null && !str(s[k])) p(`${sa}: ${k} is empty; use null`);
    }
    strings(r.exceptions, a, 'EXCEPTIONS', p, { min: 1 });
    vocabList(r.readiness, READINESS, a, 'READINESS', p, { min: 1 });
    strings(r.related_ids, a, 'RELATED IDS', p);
    for (const id of r.related_ids ?? []) if (!anyId(id) && !(id in FAMILIES)) p(`RELATED IDS: ${id} is not a published record or family`);
    if (r.status === 'documented') {
      const docCase = (r.related_ids ?? []).some((id) => pubIds.cases.has(id) && ['pilot', 'operation'].includes(ids.cases.get(id)?.status));
      if (!docCase) p('a documented scenario needs a related case in pilot or operation; otherwise it is conceptual');
      sourceProblems(r.sources, a, p);
    } else sourceProblems(r.sources, a, p, { required: false });
  }
  return out;
}

// The published records only, as readers get them (sheet rows and review status dropped).
export function publicOtherRobots(tabs) {
  const keep = (r) => { const { sheet_row: _s, review_status: _r, ...rest } = r; return rest; };
  return Object.fromEntries(Object.keys(TABS).map((t) => [t, (tabs[t] ?? []).filter((r) => r.review_status === 'published').map(keep)]));
}

export const VOCAB = Object.freeze({
  families: FAMILIES, tasks: TASKS, architectures: ARCHITECTURES, purposes: PURPOSES, environments: ENVIRONMENTS,
  control_modes: CONTROL_MODES, availability: AVAILABILITY, humanoid_relationship: HUMANOID_RELATIONSHIP,
  case_status: CASE_STATUS, sectors: SECTORS, evidence_origin: EVIDENCE_ORIGIN, coexistence: COEXISTENCE,
  provider_roles: PROVIDER_ROLES, territory_basis: TERRITORY_BASIS, link_relations: LINK_RELATIONS,
  link_evidence: LINK_EVIDENCE, scenario_status: SCENARIO_STATUS, actor_kinds: ACTOR_KINDS, readiness: READINESS,
});

// Reviewed place names in lower case: every country of the regional search geography (server/src/search/geo.js) in
// plain English, its search aliases, and the region labels (Europe, European Union, Asia…). A new country is added to
// geo.js with its explicit region first.
export function placeNames({ COUNTRY_GEO, REGIONS }, { COUNTRY_KEYS }) {
  const out = new Set();
  for (const k of Object.keys(COUNTRY_GEO)) out.add(k.replace(/_/g, ' '));
  for (const [alias] of COUNTRY_KEYS) out.add(alias);
  for (const label of Object.values(REGIONS)) out.add(label.toLowerCase());
  out.add('turkey');
  return out;
}

// ---- Public snapshot (data/other-robots/atlas.json).
export const SNAPSHOT_KEYS = Object.freeze(['families', 'models', 'cases', 'providers', 'links', 'scenarios']);
const canonical = (v) => JSON.stringify(v);
export const snapshotContent = (snap) => Object.fromEntries(SNAPSHOT_KEYS.map((k) => [k, snap[k]]));

// The published records in workbook order, with the content hash and counts. exportedAt is the workbook export time.
export function buildSnapshotWithHash(tabs, { exportedAt, contentSha256 }) {
  const pub = publicOtherRobots(tabs);
  const content = Object.fromEntries(SNAPSHOT_KEYS.map((k) => [k, pub[k]]));
  return {
    title: 'Other Robots atlas',
    note: 'Reviewed research of the six optional master tabs (contract version 1, server/src/other-robots/atlas.js), published rows only. Records are claims as their sources state them, not verified facts; unknown values are null. Generated by tools/export-other-robots.mjs; never edited by hand.',
    version: VERSION,
    exported_at: exportedAt,
    tabs: Object.values(TABS),
    content_sha256: contentSha256,
    counts: Object.fromEntries(SNAPSHOT_KEYS.map((k) => [k, content[k].length])),
    ...content,
  };
}

// Rebuild sheet-like rows from snapshot records, so the snapshot is validated by the same rules as the workbook.
export function tabsFromSnapshot(snap) {
  return Object.fromEntries(SNAPSHOT_KEYS.map((k) => [k, (snap[k] ?? []).map((r, i) => ({ sheet_row: i + 2, ...r, review_status: 'published' }))]));
}

export function snapshotShapeProblems(snap, opts = {}) {
  if (!snap || snap.version !== VERSION || SNAPSHOT_KEYS.some((k) => !Array.isArray(snap[k]))) return [`snapshot shape is not version ${VERSION}`];
  if (Number.isNaN(Date.parse(snap.exported_at))) return ['exported_at is not a date'];
  const problems = [];
  for (const k of SNAPSHOT_KEYS) {
    const want = HEADERS[k].filter((h) => h !== 'REVIEW STATUS').map(field);
    for (const r of snap[k]) if (Object.keys(r).join('|') !== want.join('|')) { problems.push(`${k} ${r[ID_FIELD[k]] ?? '?'}: fields differ from the contract`); break; }
  }
  const tabs = tabsFromSnapshot(snap);
  problems.push(...otherRobotsProblems(tabs, opts));
  const again = buildSnapshotWithHash(tabs, { exportedAt: snap.exported_at, contentSha256: snap.content_sha256 });
  if (!/^[a-f0-9]{64}$/.test(snap.content_sha256 ?? '') || canonical(again) !== canonical(snap)) problems.push('snapshot differs from the one its own records produce (hand edits, extra fields or a stale hash)');
  return problems;
}

// The families of a case: its reviewed FAMILIES plus the families of its exact models. A family-only case appears in its
// families, never as evidence for an individual model it does not name.
export function caseFamilies(c, modelsById) {
  const out = new Set(c.families ?? []);
  for (const id of c.model_ids ?? []) for (const f of modelsById.get(id)?.families ?? []) out.add(f);
  return Object.keys(FAMILIES).filter((f) => out.has(f));
}
