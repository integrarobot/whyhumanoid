// Component classification and component-robot relations (Javier, 30 Nov 2026). Two optional workbook tabs next to
// Components, keyed by stable ids, written by Codex from primary sources. Shared by the Worker import (server/src/
// datasets.js, server/src/import/scoped.js) and the build tools, so every layer reads and validates them the same way.
//
// Component Classification: one row per reviewed product (component_id). Product type, dominant transmission mechanism
// and output motion are independent facets. Ordered transmission stages are kept only where the source names them
// (Nabtesco RV-E: spur gear, then cycloidal); otherwise "unknown". "unknown" (the source does not say) and
// "not_applicable" (the facet does not apply) stay distinct. A product without a row is simply not classified.
//
// Component Robot Relations: one row per relationship (relation_id), however many sources support it.
//   documented_use: a named part, a named robot model and specific evidence of that part on that robot.
//   mechanism_only: a robot documented to use a technology, with no commercial part named (component_id empty).
//   unverified, internal: kept in the workbook only; never stored for any reader.
// A component's own product page or a generic listing is not evidence that a given robot uses it, and a reviewed
// classification article (EMAG on actuators) names technologies, not installations: both are refused as evidence.

export const CLASSIFICATION_TAB = 'Component Classification';
export const CLASSIFICATION_HEADERS = Object.freeze(['component_id', 'product_type', 'transmission_mechanism', 'output_motion', 'transmission_stages', 'source_url', 'source_locator', 'checked_at']);
export const RELATIONS_TAB = 'Component Robot Relations';
export const RELATION_HEADERS = Object.freeze(['relation_id', 'component_id', 'robot_model_id', 'robot_version', 'configuration_kind', 'joint_or_subsystem', 'evidence_status', 'transmission_mechanism', 'source_url', 'source_locator', 'evidence_date', 'checked_at', 'limitations']);

// Facet vocabularies (labels as shown to readers). Extended only by review.
export const PRODUCT_TYPES = Object.freeze({
  integrated_actuator: 'Integrated actuator',
  reducer: 'Reducer',
  reducer_component_set: 'Reducer component set',
  screw: 'Screw drive',
});
export const MECHANISMS = Object.freeze({
  planetary_gear: 'Planetary gear',
  strain_wave: 'Strain wave',
  cycloidal: 'Cycloidal',
  spur_gear: 'Spur gear',
  ball_screw: 'Ball screw',
  roller_screw: 'Roller screw',
  inverted_planetary_roller_screw: 'Inverted planetary roller screw',
  direct_drive: 'Direct drive',
  unknown: 'Not stated by the source',
  not_applicable: 'Not applicable',
});
export const OUTPUT_MOTIONS = Object.freeze({ rotary: 'Rotary', linear: 'Linear', unknown: 'Not stated by the source', not_applicable: 'Not applicable' });
export const CONFIGURATION_KINDS = Object.freeze({
  factory_default: 'Factory configuration',
  factory_option: 'Factory option',
  customer_custom: 'Customer modification',
  research_custom: 'Research team modification',
  unknown: 'Configuration not stated',
});
export const EVIDENCE_STATUSES = Object.freeze({
  documented_use: 'Documented use',
  mechanism_only: 'Technology only, no part named',
  unverified: 'Unverified',
  internal: 'Internal note',
});
// Only these reach any reader (web, API, MCP, subscribers included).
export const PUBLISHED_STATUSES = Object.freeze(['documented_use', 'mechanism_only']);
// Reviewed sources that name technologies or sell parts, never evidence of an installation on a given robot.
export const NOT_INSTALLATION_EVIDENCE = Object.freeze(['https://www.emag.com/blog/en/humanoid-robots-why-actuators-are-the-mechanical-bottleneck/']);

const blank = (v) => v === null || v === undefined || String(v).trim() === '';
const str = (v) => (blank(v) ? '' : String(v).trim());
const own = (vocab, key) => typeof key === 'string' && Object.hasOwn(vocab, key);
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const PARTIAL_DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const HTTPS = /^https:\/\/\S+$/;
const PRIVATE = /docs\.google\.com|drive\.google\.com|\/spreadsheets\/d\/|mailto:|@[a-z0-9-]+\.[a-z]{2,}/i;
const COMPONENT_ID = /^CMP-[A-Z]{3}-\d{3,}$/;
export const RELATION_ID = /^CRR-\d{3,}$/;
const lines = (v) => str(v).split('\n').map((l) => l.trim()).filter(Boolean);
const sameUrl = (a, b) => String(a).replace(/[#?].*$/, '').replace(/\/$/, '').toLowerCase() === String(b).replace(/[#?].*$/, '').replace(/\/$/, '').toLowerCase();

// "unknown", "not_applicable" or a JSON array of mechanisms in order. An empty cell is read as unknown.
export function parseStages(cell) {
  const v = str(cell);
  if (v === '' || v === 'unknown') return { value: 'unknown', problem: null };
  if (v === 'not_applicable') return { value: 'not_applicable', problem: null };
  let parsed;
  try { parsed = JSON.parse(v); } catch { return { value: null, problem: 'transmission_stages is neither unknown, not_applicable nor a JSON array' }; }
  if (!Array.isArray(parsed) || !parsed.length) return { value: null, problem: 'transmission_stages must be a non-empty JSON array of mechanisms' };
  const bad = parsed.find((m) => !own(MECHANISMS, m) || m === 'unknown' || m === 'not_applicable');
  if (bad !== undefined) return { value: null, problem: `transmission_stages has "${bad}", not a mechanism of the vocabulary` };
  return { value: parsed, problem: null };
}

// rows: objects with CLASSIFICATION_HEADERS keys. components: Map(component_id -> component row data) of the catalogue
// the classification is checked against (D1 rows in the Worker, the published preview in the tools).
export function classificationProblems(rows, components) {
  const problems = [];
  const seen = new Set();
  for (const r of rows) {
    const id = str(r.component_id);
    const at = `${CLASSIFICATION_TAB} ${id || '(no component_id)'}`;
    if (!COMPONENT_ID.test(id)) problems.push(`${at}: component_id must look like CMP-XXX-000`);
    else if (seen.has(id)) problems.push(`${at}: one row per component`);
    seen.add(id);
    if (COMPONENT_ID.test(id) && !components.has(id)) problems.push(`${at}: no such product in the Components catalogue`);
    const c = components.get(id);
    if (c && /software/i.test(String(c.group ?? ''))) problems.push(`${at}: related software is not a mechanical product`);
    if (!own(PRODUCT_TYPES, r.product_type)) problems.push(`${at}: product_type "${r.product_type ?? ''}" is not in the vocabulary`);
    if (!own(MECHANISMS, r.transmission_mechanism)) problems.push(`${at}: transmission_mechanism "${r.transmission_mechanism ?? ''}" is not in the vocabulary`);
    if (!own(OUTPUT_MOTIONS, r.output_motion)) problems.push(`${at}: output_motion "${r.output_motion ?? ''}" is not in the vocabulary`);
    const stages = parseStages(r.transmission_stages);
    if (stages.problem) problems.push(`${at}: ${stages.problem}`);
    if (Array.isArray(stages.value) && own(MECHANISMS, r.transmission_mechanism) && !stages.value.includes(r.transmission_mechanism)) problems.push(`${at}: the dominant mechanism ${r.transmission_mechanism} is not one of its stages`);
    // A screw is not an actuator; a rotary reducer is not a linear drive.
    if (r.product_type === 'screw' && !['ball_screw', 'roller_screw', 'inverted_planetary_roller_screw', 'unknown'].includes(r.transmission_mechanism)) problems.push(`${at}: a screw drive takes a screw mechanism`);
    if (r.product_type === 'screw' && c && c.component_class && c.component_class !== 'screw') problems.push(`${at}: a screw drive must not carry the catalogue class ${c.component_class}`);
    if (!HTTPS.test(str(r.source_url))) problems.push(`${at}: source_url must be one https link`);
    if (blank(r.source_locator)) problems.push(`${at}: source_locator is empty`);
    if (!ISO_DAY.test(str(r.checked_at))) problems.push(`${at}: checked_at "${r.checked_at ?? ''}" is not YYYY-MM-DD`);
    if (PRIVATE.test(Object.values(r).join(' '))) problems.push(`${at}: holds a private link or contact`);
  }
  return problems;
}

// The relation's sources: one https link per line, each with its locator on the same line of source_locator. Lines
// are paired by position, blank lines included, so a blank line never shifts a locator onto another source; only
// trailing blank lines are ignored.
const positional = (v) => { const xs = String(v ?? '').split('\n').map((l) => l.trim()); while (xs.length && xs[xs.length - 1] === '') xs.pop(); return xs; };
export function relationSources(r) {
  const urls = positional(r.source_url);
  const locs = positional(r.source_locator);
  return urls.map((url, i) => ({ url, locator: locs[i] || null })).filter((s) => s.url);
}

// rows: objects with RELATION_HEADERS keys. components: Map(component_id -> row data with `sources`/`main_source_url`);
// robots: Map(robot_model_id (string) -> { id, name, lab }) of the Humanoids catalogue.
export function relationProblems(rows, components, robots) {
  const problems = [];
  const seen = new Set();
  const pairs = new Map();
  for (const r of rows) {
    const id = str(r.relation_id);
    const at = `${RELATIONS_TAB} ${id || '(no relation_id)'}`;
    if (!RELATION_ID.test(id)) problems.push(`${at}: relation_id must look like CRR-000`);
    else if (seen.has(id)) problems.push(`${at}: duplicate relation_id`);
    seen.add(id);
    const status = str(r.evidence_status);
    if (!own(EVIDENCE_STATUSES, status)) { problems.push(`${at}: evidence_status "${status}" is not in the vocabulary`); continue; }
    const robot = str(r.robot_model_id);
    if (!/^\d+$/.test(robot)) problems.push(`${at}: robot_model_id must be a Humanoids catalogue id`);
    else if (!robots.has(robot)) problems.push(`${at}: no robot ${robot} in the Humanoids catalogue`);
    if (!blank(r.configuration_kind) && !own(CONFIGURATION_KINDS, r.configuration_kind)) problems.push(`${at}: configuration_kind "${r.configuration_kind}" is not in the vocabulary`);
    if (!blank(r.transmission_mechanism) && !own(MECHANISMS, r.transmission_mechanism)) problems.push(`${at}: transmission_mechanism "${r.transmission_mechanism}" is not in the vocabulary`);
    if (!ISO_DAY.test(str(r.checked_at))) problems.push(`${at}: checked_at "${r.checked_at ?? ''}" is not YYYY-MM-DD`);
    if (!blank(r.evidence_date) && !PARTIAL_DATE.test(str(r.evidence_date))) problems.push(`${at}: evidence_date "${r.evidence_date}" is not YYYY, YYYY-MM or YYYY-MM-DD`);
    if (PRIVATE.test(Object.values(r).join(' '))) problems.push(`${at}: holds a private link or contact`);
    const sources = relationSources(r);
    if (!PUBLISHED_STATUSES.includes(status)) continue; // kept in the workbook, never read further
    const component = str(r.component_id);
    if (status === 'documented_use') {
      if (!COMPONENT_ID.test(component)) problems.push(`${at}: documented use names a catalogue part (component_id)`);
      else if (!components.has(component)) problems.push(`${at}: no such product ${component} in the Components catalogue`);
      if (blank(r.configuration_kind)) problems.push(`${at}: documented use states the configuration kind (unknown if the source does not say)`);
    }
    if (status === 'mechanism_only') {
      if (!blank(component)) problems.push(`${at}: mechanism only must not name a commercial part`);
      if (blank(r.transmission_mechanism) || ['unknown', 'not_applicable'].includes(r.transmission_mechanism)) problems.push(`${at}: mechanism only names the technology`);
    }
    if (!sources.length) problems.push(`${at}: at least one source`);
    const urlLines = positional(r.source_url);
    const locLines = positional(r.source_locator);
    if (urlLines.length !== locLines.length || urlLines.some((u, i) => !u !== !locLines[i])) problems.push(`${at}: source_url and source_locator must pair line by line (one locator on the line of each source, blank lines alike)`);
    for (const s of sources) {
      if (!HTTPS.test(s.url)) problems.push(`${at}: source "${s.url}" is not an https link`);
      if (!s.locator) problems.push(`${at}: source ${s.url} has no locator`);
      if (NOT_INSTALLATION_EVIDENCE.some((u) => sameUrl(u, s.url))) problems.push(`${at}: ${s.url} is a reviewed technology overview, not evidence of a part on this robot`);
      const c = components.get(component);
      if (c && [c.main_source_url, ...String(c.sources ?? '').split(/\s+/).filter((x) => /^https?:\/\//.test(x))].filter(Boolean).some((u) => sameUrl(u, s.url))) problems.push(`${at}: ${s.url} is the part's own product or listing page, not evidence of use on this robot`);
    }
    // One edge per part (or, without a part, per technology) on one robot, version, subsystem and configuration.
    const key = `${status === 'mechanism_only' ? `mechanism:${str(r.transmission_mechanism)}` : component}|${robot}|${str(r.robot_version)}|${str(r.joint_or_subsystem)}|${str(r.configuration_kind)}`;
    if (pairs.has(key)) problems.push(`${at}: the same relationship as ${pairs.get(key)}; list its sources on one row`);
    pairs.set(key, id);
  }
  return problems;
}

export const publishedRelation = (r) => PUBLISHED_STATUSES.includes(str(r.evidence_status));

// The public projection of a published relation: the reviewed fields only, as written, with its sources split.
export function relationView(r, { components = new Map(), robots = new Map() } = {}) {
  const c = components.get(str(r.component_id));
  const robot = robots.get(str(r.robot_model_id));
  return {
    relation_id: str(r.relation_id),
    evidence_status: str(r.evidence_status),
    component_id: str(r.component_id) || null,
    component_name: c?.name ?? null,
    robot_model_id: str(r.robot_model_id),
    robot_name: robot ? `${robot.lab} ${robot.name}`.trim() : null,
    robot_version: str(r.robot_version) || null,
    configuration_kind: str(r.configuration_kind) || null,
    joint_or_subsystem: str(r.joint_or_subsystem) || null,
    transmission_mechanism: str(r.transmission_mechanism) || null,
    sources: relationSources(r),
    evidence_date: str(r.evidence_date) || null,
    checked_at: str(r.checked_at),
    limitations: str(r.limitations) || null,
  };
}

// Every cross-table problem of the two optional tabs against the catalogues they point to. hardware and software are
// Components row data; classification and relations their own rows (null when there is nothing to check); catalogue the
// Humanoids catalogue entries [{ id, Lab, Robot }] (the relations config in the Worker, data/humanoids-catalogue.json in
// the tools). A relation's robot is checked only when a catalogue is known.
export function linkProblems({ hardware = [], software = [], classification = null, relations = null, catalogue = null }) {
  const components = new Map([...hardware, ...software].map((r) => [r.component_id, r]));
  const robots = new Map((catalogue ?? []).map((c) => [String(c.id), { id: c.id, lab: c.Lab ?? c.lab ?? '', name: c.Robot ?? c.robot ?? '' }]));
  const problems = [];
  if (classification) problems.push(...classificationProblems(classification, components));
  if (relations) {
    const rp = relationProblems(relations, components, catalogue ? robots : { has: () => true, get: () => null });
    problems.push(...rp);
  }
  return problems;
}
