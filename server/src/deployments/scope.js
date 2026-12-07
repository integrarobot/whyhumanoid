// Deployment Scope (WH-PD3-20261207, improvement 1, Deployments side): the operational scope of a published case.
// Optional native master tab "Deployment Scope", contract version 1, frozen on 7 Dec 2026 (ops/deployments/scope-contract.md).
//
// One atomic row per scope element of one case: which step of the job a source describes (inputs, preparation, the
// robot subtask, output check, exceptions, supervision, recovery, maintenance, other), who does it as the source states
// it (robot, people, shared, or not established), the attributed statement, its conditions and limitations, the
// existing Deployments records it rests on and the exact source of one of them. Rows never create case facts: every row
// cites records of the same case, and its source must be one of those records' sources.
//
// Every field is subscriber-only (PUBLIC_FIELDS['deployment-scope'] is empty): no value reaches a public page, JSON,
// search index or anonymous API response. Only reviewed rows reach a reader. A step with no reviewed row is shown as
// "not documented"; a row with responsibility "unknown" says the source was checked and does not establish it.

export const SCOPE_TAB = 'Deployment Scope';
export const SCOPE_CONTRACT_VERSION = 1;
export const SCOPE_HEADERS = Object.freeze([
  'scope_id', 'deployment_id', 'element', 'responsibility', 'statement', 'conditions', 'record_ids', 'source_url',
  'source_locator', 'attribution', 'limitations', 'review_state', 'reviewed_on',
]);
export const SCOPE_ELEMENTS = Object.freeze({
  input: 'Inputs arrive or are presented', preparation: 'Setup and preparation', robot_subtask: 'Robot subtask',
  output_check: 'Output check and acceptance', exception: 'Exceptions', supervision: 'Supervision', recovery: 'Error recovery',
  maintenance: 'Maintenance and cleaning', other: 'Other step',
});
export const SCOPE_RESPONSIBILITY = Object.freeze({ robot: 'Robot, as the source states it', human: 'People (retained work)', shared: 'Robot with human assistance', unknown: 'Not established by the source' });
export const SCOPE_ATTRIBUTION = Object.freeze({ manufacturer: 'Robot manufacturer', customer: 'Customer or site operator', integrator: 'Integrator or service provider', third_party: 'Independent third party', media: 'Media report', not_stated: 'Speaker not stated' });
export const SCOPE_REVIEW = Object.freeze(['draft', 'reviewed', 'withdrawn']);
// The reader state of a step. "stated" is a source statement, attributed; never a verification or a green light.
export const SCOPE_STATUS = Object.freeze({
  not_documented: 'Not documented: no reviewed source row for this step',
  not_established: 'Not established: the reviewed sources leave the responsibility open',
  partly_established: 'Partly established: one source attribution, other reviewed sources leave it open',
  differing_statements: 'Differing statements: reviewed sources attribute this step differently',
  stated: 'Stated by the cited source (attributed, not verified)',
});
// The steps every end-to-end job has; one without a reviewed row is shown as not documented.
export const SCOPE_EXPECTED = Object.freeze(['input', 'preparation', 'robot_subtask', 'output_check', 'exception', 'supervision', 'recovery']);
const ID = /^dos_[0-9a-f]{12}$/;
const DEP = /^dep_[a-z0-9_]+$/;
const REC = /^rec_[a-z0-9_]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// Compatibility amendment of 7 Dec 2026 (contract version 1, vocabulary unchanged): a genuine public source may be
// served only over HTTP (a legacy page whose HTTPS certificate is invalid). Never rewritten to https and never fetched
// with TLS checks disabled. The address must still equal the source_url of one cited record of the same case.
// Non-public IPv4 ranges rejected as a source host (IANA special-purpose registry): 0.0.0.0/8 "this network",
// 10.0.0.0/8, 100.64.0.0/10 shared, 127.0.0.0/8 loopback, 169.254.0.0/16 link-local, 172.16.0.0/12, 192.0.0.0/24
// protocol assignments, 192.0.2.0/24, 198.51.100.0/24 and 203.0.113.0/24 documentation, 192.168.0.0/16,
// 198.18.0.0/15 benchmarking, 224.0.0.0/4 multicast and 240.0.0.0/4 reserved (with 255.255.255.255).
export const SCOPE_NON_PUBLIC_V4 = Object.freeze(['0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4']);
const V4_RANGES = SCOPE_NON_PUBLIC_V4.map((c) => { const [ip, bits] = c.split('/'); const n = ip.split('.').reduce((a, x) => a * 256 + Number(x), 0); return [n, Number(bits)]; });
const PRIVATE_V4 = (h) => {
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const n = ((Number(m[1]) * 256 + Number(m[2])) * 256 + Number(m[3])) * 256 + Number(m[4]);
  return V4_RANGES.some(([base, bits]) => Math.floor(n / 2 ** (32 - bits)) === Math.floor(base / 2 ** (32 - bits)));
};
// Public http or https address, no credentials, no Google Docs or Drive, no IPv6 literal, no non-public IPv4 range above,
// no single-label host and no local suffix.
export function scopeSourceUrlValid(v) {
  if (typeof v !== 'string' || v.trim() !== v || !/^https?:\/\//i.test(v)) return false;
  let u;
  try { u = new URL(v); } catch { return false; }
  if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password) return false;
  // Validation only: the fully qualified form "host." (terminal DNS root dot) is checked as "host", so "localhost." or
  // "svc.internal." cannot pass as multi-label public names. The stored source_url keeps its original bytes.
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!h || h.split('.').some((label) => !label)) return false;
  if (/(^|\.)(docs|drive)\.google\.com$/.test(h)) return false;
  if (h.startsWith('[')) return false; // IPv6 literal: no public source needs one; covers ::1, fc00::/7, fe80::/10, mapped IPv4
  if (PRIVATE_V4(h)) return false;
  if (!h.includes('.') || /(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain|home\.arpa)$/.test(h)) return false;
  return true;
}
const validDate = (s) => { if (typeof s !== 'string' || !DATE.test(s)) return false; const t = Date.parse(s + 'T00:00:00Z'); return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s; };
const text = (v, max) => typeof v === 'string' && v.trim() !== '' && v.length <= max && !/[<>\u0000-\u0008]/.test(v);
const clean = (v) => (v === undefined || v === null ? '' : String(v).trim());

// A sheet row (array in header order) or an object keyed by the headers, to the stored form. record_ids is a JSON array.
export function parseScopeRow(row) {
  const get = (h, i) => clean(Array.isArray(row) ? row[i] : row?.[h]);
  const out = Object.fromEntries(SCOPE_HEADERS.map((h, i) => [h, get(h, i)]));
  let ids = null;
  try { ids = out.record_ids ? JSON.parse(out.record_ids) : null; } catch { ids = null; }
  return { ...out, record_ids: ids };
}

// Problems of a set of parsed rows. deployments: the Deployments rows D1 serves (record_id, deployment_id, source_url),
// all fields, server side only. exportedOn: the read date (no review date after it). Every problem stops the import.
export function scopeProblems(rows, deployments, { exportedOn = null } = {}) {
  const problems = [];
  const fail = (i, m) => problems.push(`Deployment Scope row ${i + 2}: ${m}`);
  const byRecord = new Map((deployments ?? []).map((r) => [r.record_id, r]));
  const cases = new Set((deployments ?? []).map((r) => r.deployment_id));
  const ids = new Set();
  rows.forEach((r, i) => {
    if (!ID.test(r.scope_id)) fail(i, 'scope_id must be dos_ followed by 12 lowercase hexadecimal characters');
    else if (ids.has(r.scope_id)) fail(i, `duplicate scope_id ${r.scope_id}`);
    ids.add(r.scope_id);
    if (!SCOPE_REVIEW.includes(r.review_state)) fail(i, `review_state must be one of ${SCOPE_REVIEW.join(', ')}`);
    if (!DEP.test(r.deployment_id) || !cases.has(r.deployment_id)) fail(i, 'deployment_id must be an existing Deployments case');
    if (!Object.hasOwn(SCOPE_ELEMENTS, r.element)) fail(i, `element must be one of ${Object.keys(SCOPE_ELEMENTS).join(', ')}`);
    if (!Object.hasOwn(SCOPE_RESPONSIBILITY, r.responsibility)) fail(i, `responsibility must be one of ${Object.keys(SCOPE_RESPONSIBILITY).join(', ')}`);
    if (!Object.hasOwn(SCOPE_ATTRIBUTION, r.attribution)) fail(i, `attribution must be one of ${Object.keys(SCOPE_ATTRIBUTION).join(', ')}`);
    if (!text(r.statement, 1000)) fail(i, 'statement is required (at most 1000 characters, no markup)');
    if (r.conditions && !text(r.conditions, 1000)) fail(i, 'conditions: at most 1000 characters, no markup');
    if (!text(r.limitations, 1000)) fail(i, 'limitations are required (at most 1000 characters, no markup)');
    if (!text(r.source_locator, 300)) fail(i, 'source_locator is required (at most 300 characters)');
    if (!scopeSourceUrlValid(r.source_url)) fail(i, 'source_url must be a public http or https address without credentials');
    if (!Array.isArray(r.record_ids) || !r.record_ids.length || r.record_ids.length > 50 || r.record_ids.some((x) => typeof x !== 'string' || !REC.test(x)) || new Set(r.record_ids).size !== r.record_ids.length) fail(i, 'record_ids must be a JSON array of distinct rec_ identifiers, for example ["rec_a","rec_b"]');
    else {
      const recs = r.record_ids.map((x) => byRecord.get(x));
      if (recs.some((x) => !x)) fail(i, 'every record_id must be an existing Deployments record');
      else if (recs.some((x) => x.deployment_id !== r.deployment_id)) fail(i, 'every record_id must belong to the same deployment_id');
      else if (!recs.some((x) => clean(x.source_url) === r.source_url)) fail(i, 'source_url must be the source_url of one of the cited records');
    }
    if (r.review_state === 'reviewed' || r.reviewed_on) {
      if (!validDate(r.reviewed_on)) fail(i, 'reviewed_on must be a date YYYY-MM-DD (required when reviewed)');
      else if (exportedOn && r.reviewed_on > exportedOn) fail(i, 'reviewed_on is after the read date');
    }
  });
  return problems;
}

// The subscriber view of one case: every expected step, documented by reviewed rows or "not documented". Paid content;
// call only after the server has checked Deployments access.
export function scopeView(deploymentId, rows) {
  const reviewed = rows.filter((r) => r.deployment_id === deploymentId && r.review_state === 'reviewed');
  const steps = [...SCOPE_EXPECTED, ...Object.keys(SCOPE_ELEMENTS).filter((k) => !SCOPE_EXPECTED.includes(k) && reviewed.some((r) => r.element === k))];
  return {
    deployment_id: deploymentId,
    contract_version: SCOPE_CONTRACT_VERSION,
    reviewed: reviewed.length > 0,
    steps: steps.map((s) => {
      const entries = reviewed.filter((r) => r.element === s).map((r) => ({ scope_id: r.scope_id, responsibility: r.responsibility, responsibility_label: SCOPE_RESPONSIBILITY[r.responsibility], statement: r.statement, conditions: r.conditions || null, attribution: r.attribution, attribution_label: SCOPE_ATTRIBUTION[r.attribution], record_ids: r.record_ids, source_url: r.source_url, source_locator: r.source_locator, limitations: r.limitations, reviewed_on: r.reviewed_on }));
      // Review is not completeness: a step whose reviewed rows all leave responsibility unknown is "not established";
      // rows that attribute it differently are "differing statements", each kept with its attribution.
      const kinds = [...new Set(entries.map((e) => e.responsibility))];
      const known = kinds.filter((k) => k !== 'unknown');
      const status = !entries.length ? 'not_documented' : !known.length ? 'not_established' : known.length > 1 ? 'differing_statements' : kinds.length > 1 ? 'partly_established' : 'stated';
      return { element: s, label: SCOPE_ELEMENTS[s], status, status_label: SCOPE_STATUS[status], responsibility: known.length === 1 ? known[0] : null, entries };
    }),
    note: 'Statements as their sources make them, attributed, not verified facts. A robot doing one step is not proof of an unattended shift or of the whole process. Steps without a reviewed row are not documented, which is not evidence that people or the robot do them.',
  };
}
