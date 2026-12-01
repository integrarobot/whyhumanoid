// Safety & Standards (Javier, 1 Dec 2026): reader and validator of the two optional master tabs "Safety Standards"
// (15 columns, one normative document per row) and "Safety Evidence" (24 columns, one source-backed safety statement
// per row). Shared by the static exporter (tools/export-safety.mjs) and its tests; the Worker import does not read
// these tabs, and a workbook without them stays valid everywhere else.
//
// Rules:
// - The header rows must be exactly the contract below; every id is well formed and unique; every vocabulary value is
//   known; every reference resolves; every URL is https without credentials; provenance (source title, URL, locator,
//   review date) is required. Anything else fails the export: nothing is published by accident.
// - Normative document status and evidence status are independent dimensions; neither is a verdict on a robot.
// - A certificate exists only when the row says so with an assessor, a certificate id and a validity date. Blank
//   assessor, certificate or validity is never read as a certificate.
// - Values are kept as the sheet states them. Unknown stays unknown.

export const STANDARD_TAB = 'Safety Standards';
export const EVIDENCE_TAB = 'Safety Evidence';

export const STANDARD_HEADERS = Object.freeze([
  'STANDARD ID', 'REFERENCE', 'TITLE', 'EDITION', 'STATUS', 'STAGE', 'APPLICATION', 'SCOPE', 'EXCLUSIONS',
  'OFFICIAL URL', 'SOURCE LOCATOR', 'REVIEWED AT', 'SUPERSEDES ID', 'REPLACED BY ID', 'NOTES',
]);
export const EVIDENCE_HEADERS = Object.freeze([
  'EVIDENCE ID', 'PROFILE ID', 'MAKER', 'ROBOT MODEL', 'MODEL SCOPE', 'HARDWARE SOFTWARE', 'EVIDENCE TYPE',
  'SAFETY FUNCTION', 'CLAIM', 'STANDARD IDS', 'ASSESSOR', 'DOCUMENT URL', 'SOURCE TITLE', 'SOURCE LOCATOR',
  'SOURCE DATE', 'REVIEWED AT', 'SITE SCOPE', 'TASK SCOPE', 'CONDITIONS', 'DOCUMENT STATUS', 'CERTIFICATE ID',
  'VALID UNTIL', 'RELATED ROBOT PATH', 'RELATED COMPANY PATH',
]);
const field = (h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_');

// Reviewed vocabularies with reader-facing labels. A new value fails the export until it is reviewed here.
export const STANDARD_STATUS = Object.freeze({
  committee_draft: 'Committee draft, under development',
  draft_international_standard: 'Draft International Standard, under development',
  final_draft: 'Final draft, under development',
  under_publication: 'Approved, under publication',
  published: 'Published International Standard',
  under_revision: 'Published, revision in development',
  withdrawn: 'Withdrawn',
});
export const MODEL_SCOPE = Object.freeze({
  named_model: 'Named model',
  model_family: 'Model family',
  unspecified_generation: 'Generation not identified in the source',
});
export const EVIDENCE_TYPE = Object.freeze({
  manufacturer_reported_assessment: 'Assessment reported by the manufacturer',
  manufacturer_claim: 'Manufacturer statement',
  development_target: 'Design or development target',
  third_party_test_report: 'Third-party test report',
  third_party_certificate: 'Third-party certificate',
});
export const DOCUMENT_STATUS = Object.freeze({
  source_page_only: 'Public source page only',
  report_not_provided: 'Report not provided',
  report_available: 'Report available',
  certificate_listed: 'Certificate listed',
});

const STD_ID = /^std_[a-z0-9]+(?:_[a-z0-9]+)*$/;
const EV_ID = /^safe_[a-z0-9]+(?:_[a-z0-9]+)*$/;
const PROFILE_ID = /^safety_[a-z0-9]+(?:_[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STAGE = /^\d{2}\.\d{2}$/;
const PATH = { robot: /^\/humanoids\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/, company: /^\/companies\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/ };
const text = (v) => (v === null || v === undefined ? '' : String(v).trim());

export function safeUrl(value) {
  let u;
  try { u = new URL(value); } catch { return null; }
  return u.protocol === 'https:' && !u.username && !u.password && !/\s/.test(value) ? u.href : null;
}
const validDate = (s) => DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

// Rows of one tab: exact header, then one record per non-empty row.
function rowsOf(values, headers, tab) {
  const problems = [];
  const header = (values?.[0] ?? []).map(text);
  while (header.length > headers.length && header[header.length - 1] === '') header.pop();
  if (header.length !== headers.length || header.some((h, i) => h !== headers[i])) {
    problems.push(`${tab}: header must be exactly ${headers.join(' | ')}`);
    return { rows: [], problems };
  }
  const rows = [];
  (values ?? []).slice(1).forEach((r, i) => {
    const cells = headers.map((_, k) => text(r?.[k]));
    const extra = (r ?? []).slice(headers.length).map(text).filter(Boolean);
    if (cells.every((c) => c === '') && !extra.length) return;
    if (extra.length) problems.push(`${tab} row ${i + 2}: values beyond the ${headers.length} contract columns`);
    rows.push({ sheet_row: i + 2, ...Object.fromEntries(headers.map((h, k) => [field(h), cells[k]])) });
  });
  return { rows, problems };
}

// Read both tabs from a workbook export ({ tab title: rows of cells }). Only these exact titles are read: archive or
// hidden copies with other titles never are. Absent tabs return null (the exporter then refuses to publish).
export function readSafety(workbook) {
  const st = workbook?.[STANDARD_TAB];
  const ev = workbook?.[EVIDENCE_TAB];
  if (!st || !ev) return { standards: null, evidence: null, problems: [`${!st ? STANDARD_TAB : EVIDENCE_TAB} tab is absent`] };
  const a = rowsOf(st, STANDARD_HEADERS, STANDARD_TAB);
  const b = rowsOf(ev, EVIDENCE_HEADERS, EVIDENCE_TAB);
  return { standards: a.rows, evidence: b.rows, problems: [...a.problems, ...b.problems] };
}

// Every reason a reader could be misled; empty when the two tabs can be published.
export function safetyProblems(standards, evidence) {
  const problems = [];
  const p = (m) => problems.push(m);
  const stdIds = new Set();
  for (const s of standards ?? []) {
    const at = `${STANDARD_TAB} row ${s.sheet_row} (${s.standard_id || 'no id'})`;
    if (!STD_ID.test(s.standard_id)) p(`${at}: invalid STANDARD ID`);
    else if (stdIds.has(s.standard_id)) p(`${at}: duplicate STANDARD ID`);
    stdIds.add(s.standard_id);
    for (const f of ['reference', 'title', 'edition', 'status', 'application', 'scope', 'exclusions', 'official_url', 'source_locator', 'reviewed_at']) if (!s[f]) p(`${at}: ${f.toUpperCase().replace(/_/g, ' ')} is required`);
    if (s.status && !(s.status in STANDARD_STATUS)) p(`${at}: unknown STATUS "${s.status}"`);
    if (s.stage && !STAGE.test(s.stage)) p(`${at}: STAGE must look like 60.60`);
    if (s.official_url && !safeUrl(s.official_url)) p(`${at}: OFFICIAL URL must be https without credentials`);
    if (s.reviewed_at && !validDate(s.reviewed_at)) p(`${at}: REVIEWED AT must be YYYY-MM-DD`);
  }
  for (const s of standards ?? []) {
    const at = `${STANDARD_TAB} row ${s.sheet_row} (${s.standard_id})`;
    for (const f of ['supersedes_id', 'replaced_by_id']) if (s[f] && (!stdIds.has(s[f]) || s[f] === s.standard_id)) p(`${at}: ${f.toUpperCase().replace(/_/g, ' ')} "${s[f]}" is not another listed standard`);
  }
  const evIds = new Set();
  for (const e of evidence ?? []) {
    const at = `${EVIDENCE_TAB} row ${e.sheet_row} (${e.evidence_id || 'no id'})`;
    if (!EV_ID.test(e.evidence_id)) p(`${at}: invalid EVIDENCE ID`);
    else if (evIds.has(e.evidence_id)) p(`${at}: duplicate EVIDENCE ID`);
    evIds.add(e.evidence_id);
    if (!PROFILE_ID.test(e.profile_id)) p(`${at}: invalid PROFILE ID`);
    for (const f of ['maker', 'robot_model', 'model_scope', 'evidence_type', 'safety_function', 'claim', 'document_url', 'source_title', 'source_locator', 'reviewed_at', 'conditions', 'document_status']) if (!e[f]) p(`${at}: ${f.toUpperCase().replace(/_/g, ' ')} is required`);
    if (e.model_scope && !(e.model_scope in MODEL_SCOPE)) p(`${at}: unknown MODEL SCOPE "${e.model_scope}"`);
    if (e.evidence_type && !(e.evidence_type in EVIDENCE_TYPE)) p(`${at}: unknown EVIDENCE TYPE "${e.evidence_type}"`);
    if (e.document_status && !(e.document_status in DOCUMENT_STATUS)) p(`${at}: unknown DOCUMENT STATUS "${e.document_status}"`);
    if (e.document_url && !safeUrl(e.document_url)) p(`${at}: DOCUMENT URL must be https without credentials`);
    for (const f of ['source_date', 'reviewed_at', 'valid_until']) if (e[f] && !validDate(e[f])) p(`${at}: ${f.toUpperCase().replace(/_/g, ' ')} must be YYYY-MM-DD`);
    let ids = null;
    try { ids = JSON.parse(e.standard_ids || 'null'); } catch { ids = null; }
    if (!Array.isArray(ids) || ids.some((x) => typeof x !== 'string')) p(`${at}: STANDARD IDS must be a JSON list of ids, such as []`);
    else {
      for (const id of ids) if (!stdIds.has(id)) p(`${at}: STANDARD IDS references unknown standard "${id}"`);
      if (new Set(ids).size !== ids.length) p(`${at}: STANDARD IDS repeats an id`);
    }
    // A certificate is EVIDENCE TYPE third_party_certificate and DOCUMENT STATUS certificate_listed together, with its
    // assessor, identifier and validity. One without the other contradicts itself; a blank field is never a certificate.
    const certType = e.evidence_type === 'third_party_certificate';
    const certListed = e.document_status === 'certificate_listed';
    if (certType && e.document_status && !certListed) p(`${at}: EVIDENCE TYPE third_party_certificate requires DOCUMENT STATUS certificate_listed`);
    if (certListed && e.evidence_type && !certType) p(`${at}: DOCUMENT STATUS certificate_listed requires EVIDENCE TYPE third_party_certificate`);
    const cert = certType || certListed;
    if (cert) for (const f of ['assessor', 'certificate_id', 'valid_until']) if (!e[f]) p(`${at}: a certificate needs ${f.toUpperCase().replace(/_/g, ' ')}`);
    if (!cert && e.certificate_id) p(`${at}: CERTIFICATE ID given without a certificate evidence type and status`);
    if (!cert && e.valid_until) p(`${at}: VALID UNTIL given without a certificate evidence type and status`);
    if (e.evidence_type === 'third_party_test_report' && !e.assessor) p(`${at}: a third-party test report needs ASSESSOR`);
    // A named model must say so; an unidentified generation can never be attached to a robot page.
    if (e.model_scope === 'unspecified_generation' && e.related_robot_path) p(`${at}: a record whose generation is not identified cannot be linked to a robot page`);
    if (e.related_robot_path && e.model_scope !== 'named_model') p(`${at}: RELATED ROBOT PATH requires MODEL SCOPE named_model`);
    if (e.related_robot_path && !PATH.robot.test(e.related_robot_path)) p(`${at}: RELATED ROBOT PATH must look like /humanoids/<slug>/`);
    if (e.related_company_path && !PATH.company.test(e.related_company_path)) p(`${at}: RELATED COMPANY PATH must look like /companies/<slug>/`);
  }
  // One maker per profile.
  const makers = new Map();
  for (const e of evidence ?? []) { if (!makers.has(e.profile_id)) makers.set(e.profile_id, e.maker); else if (makers.get(e.profile_id) !== e.maker) p(`${EVIDENCE_TAB} row ${e.sheet_row}: profile ${e.profile_id} mixes makers`); }
  return problems;
}

// The public shape: values as stated, plus parsed standard ids and the profile slug.
export const profileSlug = (profileId) => profileId.replace(/^safety_/, '').replace(/_/g, '-');
export function publicSafety(standards, evidence) {
  const strip = ({ sheet_row, ...rest }) => rest;
  return {
    standards: standards.map(strip),
    evidence: evidence.map((e) => ({ ...strip(e), standard_ids: JSON.parse(e.standard_ids) })),
  };
}

// The public snapshot (data/safety/atlas.json). Built only from the two tabs; the profile list is derived, never typed.
export const SNAPSHOT_TITLE = 'Safety & Standards';
export const SNAPSHOT_NOTE = 'Safety standards and source-backed safety statements about humanoid robots. A standard entry states its edition, status and scope, not that any robot complies. Each statement is recorded as its source states it: a manufacturer report is not an independent verification, a development target does not establish delivery, and missing documentation does not prove a function is absent. No ranking, score or certification. Free.';
export function buildSafetySnapshot(standards, evidence, { exportedAt }) {
  const pub = publicSafety(standards, evidence);
  const profiles = [];
  for (const e of pub.evidence) {
    let p = profiles.find((x) => x.profile_id === e.profile_id);
    if (!p) profiles.push(p = { profile_id: e.profile_id, slug: profileSlug(e.profile_id), maker: e.maker, company_path: '', evidence_ids: [] });
    p.evidence_ids.push(e.evidence_id);
    if (!p.company_path && e.related_company_path) p.company_path = e.related_company_path;
  }
  return {
    title: SNAPSHOT_TITLE, version: 1, note: SNAPSHOT_NOTE, exported_at: exportedAt,
    source: { tabs: [STANDARD_TAB, EVIDENCE_TAB] },
    counts: { standards: pub.standards.length, evidence: pub.evidence.length, profiles: profiles.length },
    standards: pub.standards, profiles, evidence: pub.evidence,
  };
}

// Re-validate a committed snapshot with the same rules as the tabs (CI), plus its derived parts.
export function snapshotProblems(snap) {
  if (!snap || snap.version !== 1 || !Array.isArray(snap.standards) || !Array.isArray(snap.evidence)) return ['snapshot shape is not version 1'];
  if (Number.isNaN(Date.parse(snap.exported_at))) return ['exported_at is not a date'];
  const back = (list, headers) => list.map((r, i) => ({ sheet_row: i + 2, ...Object.fromEntries(headers.map((h) => { const f = field(h); const v = r[f]; return [f, Array.isArray(v) ? JSON.stringify(v) : text(v)]; })) }));
  const standards = back(snap.standards, STANDARD_HEADERS);
  const evidence = back(snap.evidence, EVIDENCE_HEADERS);
  const problems = safetyProblems(standards, evidence);
  const again = buildSafetySnapshot(standards, evidence, { exportedAt: snap.exported_at });
  if (JSON.stringify(again) !== JSON.stringify(snap)) problems.push('snapshot differs from the one its own records produce (hand edits or extra fields)');
  return problems;
}
