// Robot Hardware Facts (Javier, 1 Dec 2026): reader and validator of the optional master tab "Robot Hardware Facts",
// one atomic sourced statement per row about the internal hardware of one catalogue robot: its actuators, motors,
// transmissions, encoders or bearings. Shared by the static exporter (tools/export-robot-hardware.mjs) and its tests;
// the Worker import does not read this tab, and a workbook without it stays valid everywhere else.
//
// Why a tab of its own: Component Robot Relations (server/src/components/links.js) records a named catalogue part on a
// robot, or a transmission technology without a part. It cannot say "the joint motors are PMSM", "dual encoder" or
// "crossed roller bearings", nor name a part that is not (yet) a Components product. Actual use of a catalogue part
// stays a relation there; a fact here that names that part must point to that same relation, so the robot page and the
// component page show one reviewed edge.
//
// Rules, enforced here rather than read from prose:
// - Exact headers; ids RHF-000 unique; closed vocabularies; https sources with a locator; checked date.
// - The robot id and its recorded Robot cell must match the catalogue, so a fact cannot drift to another model or
//   generation. Nothing is inherited between robots or versions.
// - fact_status keeps "documented" (the source states it), "not_documented" (the checked source does not say) and
//   "not_applicable" apart. Only a documented fact may name a part or carry an evidence type of documentation.
// - A component_id must be a published Components product whose name is the named part, and must come with the
//   relation_id of the published Component Robot Relation of that part on that robot.
// - A part's own product or listing page, and a reviewed technology overview, are not evidence of an installation.
// - Only review_status "published" reaches a reader; "unverified" and "internal" rows stay in the workbook.

import { CONFIGURATION_KINDS, NOT_INSTALLATION_EVIDENCE } from '../components/links.js';

export const TAB = 'Robot Hardware Facts';
export const HEADERS = Object.freeze([
  'fact_id', 'robot_model_id', 'robot_recorded', 'robot_version', 'configuration_kind', 'subsystem', 'hardware_aspect',
  'fact_status', 'statement', 'named_part', 'component_id', 'relation_id', 'evidence_type', 'source_url',
  'source_locator', 'source_date', 'checked_at', 'limitations', 'review_status',
]);

export const HARDWARE_ASPECTS = Object.freeze({
  actuator: 'Actuator',
  motor: 'Motor',
  transmission: 'Transmission or reducer',
  encoder: 'Encoder or position feedback',
  bearing: 'Bearing',
});
export const FACT_STATUSES = Object.freeze({
  documented: 'Documented',
  not_documented: 'Not documented in the checked source',
  not_applicable: 'Not applicable',
});
export const EVIDENCE_TYPES = Object.freeze({
  maker_declaration: 'Maker’s own documentation',
  author_documented_build: 'Build documented by its authors (research or project)',
  measured: 'Measured and reported',
});
export const REVIEW_STATUSES = Object.freeze({ published: 'Published', unverified: 'Unverified', internal: 'Internal note' });
export { CONFIGURATION_KINDS };

const FACT_ID = /^RHF-\d{3,}$/;
const COMPONENT_ID = /^CMP-[A-Z]{3}-\d{3,}$/;
const RELATION_ID = /^CRR-\d{3,}$/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const PARTIAL_DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const PRIVATE = /docs\.google\.com|drive\.google\.com|\/spreadsheets\/d\/|mailto:|@[a-z0-9-]+\.[a-z]{2,}/i;
const text = (v) => (v === null || v === undefined ? '' : String(v).trim());
const own = (vocab, key) => typeof key === 'string' && Object.hasOwn(vocab, key);
// A real calendar day (never throws): 2026-99-01 and 2026-02-30 are refused, not crashed on.
const realDay = (y, m, d) => { const t = Date.UTC(y, m - 1, d); if (!Number.isFinite(t)) return false; const x = new Date(t); return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d; };
export const validDay = (s) => { const m = ISO_DAY.exec(String(s)) && String(s).split('-').map(Number); return Boolean(m) && realDay(m[0], m[1], m[2]); };
// YYYY, YYYY-MM or YYYY-MM-DD, each part real.
export const validPartialDate = (s) => {
  if (!PARTIAL_DATE.test(String(s))) return false;
  const [y, m, d] = String(s).split('-').map(Number);
  if (y < 1900 || y > 2100) return false;
  if (m !== undefined && (m < 1 || m > 12)) return false;
  return d === undefined || realDay(y, m, d);
};
const sameUrl = (a, b) => String(a).replace(/[#?].*$/, '').replace(/\/$/, '').toLowerCase() === String(b).replace(/[#?].*$/, '').replace(/\/$/, '').toLowerCase();
export function safeUrl(value) {
  let u;
  try { u = new URL(value); } catch { return null; }
  return u.protocol === 'https:' && !u.username && !u.password && !/\s/.test(value) && !/[<>"'`]/.test(value) ? u.href : null;
}

// Rows of the tab: exact header (unknown extra headers fail), then one record per non-empty row. Only this exact title
// is read. An absent tab returns rows: null.
export function readHardwareFacts(workbook) {
  const values = workbook?.[TAB];
  if (!values) return { rows: null, problems: [] };
  const header = (values[0] ?? []).map(text);
  while (header.length > HEADERS.length && header[header.length - 1] === '') header.pop();
  if (header.length !== HEADERS.length || header.some((h, i) => h !== HEADERS[i])) return { rows: [], problems: [`${TAB}: header must be exactly ${HEADERS.join(' | ')}`] };
  const rows = [];
  const problems = [];
  values.slice(1).forEach((r, i) => {
    const cells = HEADERS.map((_, k) => text(r?.[k]));
    const extra = (r ?? []).slice(HEADERS.length).map(text).filter(Boolean);
    if (cells.every((c) => c === '') && !extra.length) return;
    if (extra.length) problems.push(`${TAB} row ${i + 2}: values beyond the ${HEADERS.length} contract columns`);
    rows.push({ sheet_row: i + 2, ...Object.fromEntries(HEADERS.map((h, k) => [h, cells[k]])) });
  });
  return { rows, problems };
}

// refs: robots Map(id string -> { Robot, Lab }); components Map(component_id -> { name, main_source_url, sources });
// relations Map(relation_id -> published relation { robot_model_id, component_id }).
export function hardwareFactProblems(rows, { robots, components, relations }) {
  const problems = [];
  const p = (m) => problems.push(m);
  const ids = new Set();
  for (const r of rows ?? []) {
    const at = `${TAB} row ${r.sheet_row} (${r.fact_id || 'no id'})`;
    if (!FACT_ID.test(r.fact_id)) p(`${at}: fact_id must look like RHF-000`);
    else if (ids.has(r.fact_id)) p(`${at}: duplicate fact_id`);
    ids.add(r.fact_id);
    if (!own(REVIEW_STATUSES, r.review_status)) { p(`${at}: review_status "${r.review_status}" is not in the vocabulary`); continue; }
    if (r.review_status !== 'published') continue; // kept in the workbook, never read further
    for (const f of ['robot_model_id', 'robot_recorded', 'configuration_kind', 'subsystem', 'hardware_aspect', 'fact_status', 'statement', 'source_url', 'source_locator', 'checked_at', 'limitations']) if (!r[f]) p(`${at}: ${f} is required`);
    const robot = robots.get(r.robot_model_id);
    if (r.robot_model_id && !/^\d+$/.test(r.robot_model_id)) p(`${at}: robot_model_id must be a Humanoids catalogue id`);
    else if (r.robot_model_id && !robot) p(`${at}: no robot ${r.robot_model_id} in the Humanoids catalogue`);
    else if (robot && r.robot_recorded !== robot.Robot) p(`${at}: robot_recorded "${r.robot_recorded}" is not the catalogue Robot cell "${robot.Robot}" of record ${r.robot_model_id}`);
    if (r.configuration_kind && !own(CONFIGURATION_KINDS, r.configuration_kind)) p(`${at}: configuration_kind "${r.configuration_kind}" is not in the vocabulary`);
    if (r.hardware_aspect && !own(HARDWARE_ASPECTS, r.hardware_aspect)) p(`${at}: hardware_aspect "${r.hardware_aspect}" is not in the vocabulary`);
    if (r.fact_status && !own(FACT_STATUSES, r.fact_status)) p(`${at}: fact_status "${r.fact_status}" is not in the vocabulary`);
    if (r.fact_status === 'documented') {
      if (!own(EVIDENCE_TYPES, r.evidence_type)) p(`${at}: a documented fact needs an evidence_type of the vocabulary`);
    } else if (r.fact_status) {
      if (r.evidence_type) p(`${at}: a ${r.fact_status} row carries no evidence_type`);
      if (r.named_part || r.component_id || r.relation_id) p(`${at}: a ${r.fact_status} row names no part, component or relation`);
    }
    // A catalogue part: the published product of that exact name, through the published relation on this robot.
    if (r.component_id) {
      const c = components.get(r.component_id);
      if (!COMPONENT_ID.test(r.component_id)) p(`${at}: component_id must look like CMP-XXX-000`);
      else if (!c) p(`${at}: no published Components product ${r.component_id}`);
      else if (text(c.name).toLowerCase() !== r.named_part.toLowerCase()) p(`${at}: named_part "${r.named_part}" is not the name of ${r.component_id} ("${c.name}")`);
      const rel = relations.get(r.relation_id);
      if (!RELATION_ID.test(r.relation_id)) p(`${at}: a component_id needs the relation_id (CRR-000) of its published Component Robot Relation`);
      else if (!rel) p(`${at}: no published Component Robot Relation ${r.relation_id}`);
      else if (String(rel.robot_model_id) !== r.robot_model_id || rel.component_id !== r.component_id) p(`${at}: relation ${r.relation_id} is ${rel.component_id} on robot ${rel.robot_model_id}, not ${r.component_id} on robot ${r.robot_model_id}`);
      else {
        // The fact and its relation describe the same scope: configuration, robot version and subsystem, as written.
        // A relation for another generation or another joint cannot stand behind this fact; unknown stays unknown.
        const scope = (v) => text(v);
        if (scope(rel.configuration_kind) !== r.configuration_kind) p(`${at}: configuration_kind ${r.configuration_kind} differs from relation ${r.relation_id} (${scope(rel.configuration_kind) || 'blank'})`);
        if (scope(rel.robot_version) !== r.robot_version) p(`${at}: robot_version "${r.robot_version}" differs from relation ${r.relation_id} ("${scope(rel.robot_version)}")`);
        if (scope(rel.joint_or_subsystem) !== r.subsystem) p(`${at}: subsystem "${r.subsystem}" differs from relation ${r.relation_id} ("${scope(rel.joint_or_subsystem)}")`);
      }
    } else if (r.relation_id) p(`${at}: relation_id without the component_id it links`);
    if (r.source_url) {
      if (!safeUrl(r.source_url)) p(`${at}: source_url must be one https link without credentials or markup`);
      if (NOT_INSTALLATION_EVIDENCE.some((u) => sameUrl(u, r.source_url))) p(`${at}: ${r.source_url} is a reviewed technology overview, not evidence of hardware on this robot`);
      const c = components.get(r.component_id);
      if (c && [c.main_source_url, ...String(c.sources ?? '').split(/\s+/)].filter((u) => /^https?:\/\//.test(u ?? '')).some((u) => sameUrl(u, r.source_url))) p(`${at}: ${r.source_url} is the part's own product or listing page, not evidence of its use on this robot`);
    }
    if (r.checked_at && !validDay(r.checked_at)) p(`${at}: checked_at must be YYYY-MM-DD`);
    if (r.source_date && !validPartialDate(r.source_date)) p(`${at}: source_date must be a real YYYY, YYYY-MM or YYYY-MM-DD`);
    for (const f of ['robot_version', 'subsystem', 'statement', 'named_part', 'source_locator', 'limitations']) if (/[<>]/.test(r[f])) p(`${at}: ${f} must be plain text`);
    if ((r.statement ?? '').length > 400) p(`${at}: statement is longer than 400 characters; split it into atomic facts`);
    if (PRIVATE.test(Object.values(r).join(' '))) p(`${at}: holds a private link or contact`);
  }
  // One fact per robot, version, configuration, subsystem, aspect and part: a repeated claim is one row with its sources.
  const seen = new Map();
  for (const r of (rows ?? []).filter((x) => x.review_status === 'published')) {
    const key = [r.robot_model_id, r.robot_version, r.configuration_kind, r.subsystem, r.hardware_aspect, r.named_part, r.fact_status].join('|').toLowerCase();
    if (seen.has(key)) p(`${TAB} row ${r.sheet_row}: the same fact as ${seen.get(key)}`);
    seen.set(key, r.fact_id);
  }
  return problems;
}

// The public shape: published rows only, in the tab's order, without workbook row numbers or review status.
export const publicFacts = (rows) => (rows ?? []).filter((r) => r.review_status === 'published').map(({ sheet_row, review_status, ...rest }) => ({ ...rest, robot_model_id: Number(rest.robot_model_id) }));
