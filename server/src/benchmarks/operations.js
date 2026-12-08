// Agent roles, operating dependencies, outcome verification and derived metrics (WH-AGENTIC3-20261208,
// ops/agentic-operations/README.md). Contract version 1 of three optional native master tabs that extend the evaluated
// configurations (configurations.js). Pure: no I/O. Shared by the exporter, the Worker readers and the tests.
//
// - Configuration Operations: per evaluated configuration, which roles an agent plays (code generation, policy training,
//   online orchestration, action production), separately in development and at runtime, and eight operating
//   dependencies. Each cell is stated by the source (with a locator), not established or not applicable (with a reason).
//   Nothing is inferred: generated code does not make a runtime offline, no frontier model at runtime does not mean no
//   neural model, and a model name shared by two configurations never carries a dependency from one to the other.
// - Verification Methods: how the source decided each result (assessor, signal, criterion, metric and denominator,
//   attempt policy, retry budget and scope, time window, preparation and reset, verdict quality), scoped to explicit
//   result ids. Each result has at most one published method, so applicability is deterministic.
// - Derived Metrics: a share computed from source counts kept as Benchmark Results rows (never typed here), with its
//   formula, numerator and denominator, scope and population. The inputs are cells of one reviewed partition: the source
//   reports them as mutually exclusive categories of one population of stated size (distinct ids alone never prove
//   that). Each cell keeps its own atlas comparability group and metric (the atlas group contract is unchanged); the
//   partition requires one protocol, benchmark version and unit, whole counts, the same owner (one configuration or
//   none: a pooled count never belongs to one agent) and cells that add up to the population. The numerator is a subset
//   of the denominator, which is a subset of the partition. Zero, missing or withdrawn inputs make the metric not
//   computable, never zero.

export const OPERATIONS_CONTRACT_VERSION = 1;
export const OPERATIONS_TAB = 'Configuration Operations';
export const VERIFICATION_TAB = 'Verification Methods';
export const DERIVED_TAB = 'Derived Metrics';

export const OPERATIONS_HEADERS = Object.freeze(['CONFIGURATION_ID', 'ROLES', 'DEPENDENCIES', 'SOURCE_URL', 'SOURCE_LOCATOR', 'CHECKED_AT', 'LIMITATIONS', 'STATUS']);
export const VERIFICATION_HEADERS = Object.freeze(['VERIFICATION_ID', 'PROTOCOL_ID', 'RESULT_IDS', 'SCOPE', 'FIELDS', 'SOURCE_URL', 'SOURCE_LOCATOR', 'CHECKED_AT', 'LIMITATIONS', 'STATUS']);
export const DERIVED_HEADERS = Object.freeze(['DERIVED_ID', 'PROTOCOL_ID', 'VERIFICATION_ID', 'LABEL', 'FORMULA', 'NUMERATOR_RESULT_IDS', 'DENOMINATOR_RESULT_IDS', 'PARTITION_RESULT_IDS', 'POPULATION', 'POPULATION_SIZE', 'PARTITION_BASIS', 'PARTITION_LOCATOR', 'SOURCE_URL', 'SOURCE_LOCATOR', 'CHECKED_AT', 'LIMITATIONS', 'STATUS']);

export const ROLES = Object.freeze([
  { key: 'code_generation', label: 'Generates code or programs' },
  { key: 'policy_training', label: 'Trains or improves a policy' },
  { key: 'online_orchestration', label: 'Orchestrates skills or tools online' },
  { key: 'action_production', label: 'Produces robot actions directly' },
]);
export const ROLE_KEYS = Object.freeze(ROLES.map((r) => r.key));
export const ROLE_LABELS = Object.freeze(Object.fromEntries(ROLES.map((r) => [r.key, r.label])));
export const PHASES = Object.freeze({ development: 'Development (before the evaluated runs)', runtime: 'Runtime (during the evaluated runs)' });
export const PHASE_KEYS = Object.freeze(Object.keys(PHASES));

export const DEPENDENCIES = Object.freeze([
  { key: 'runtime_models', label: 'Models running at runtime' },
  { key: 'compute_placement', label: 'Where compute runs (robot, edge, cloud)' },
  { key: 'frontier_model_at_runtime', label: 'Frontier model called at runtime' },
  { key: 'network_offline', label: 'Network needed or offline operation' },
  { key: 'skills_tools_planner', label: 'Skills, tools and planner' },
  { key: 'sensors_calibration', label: 'Sensors and calibration' },
  { key: 'human_setup_supervision_reset', label: 'Human setup, supervision and reset' },
  { key: 'tested_variation', label: 'Variation actually tested' },
]);
export const DEPENDENCY_KEYS = Object.freeze(DEPENDENCIES.map((d) => d.key));
export const DEPENDENCY_LABELS = Object.freeze(Object.fromEntries(DEPENDENCIES.map((d) => [d.key, d.label])));

export const VERIFICATION_FIELDS = Object.freeze([
  { key: 'assessor', label: 'Who or what decides the outcome' },
  { key: 'signal', label: 'Signal the decision is based on' },
  { key: 'criterion', label: 'Success criterion' },
  { key: 'metric_denominator', label: 'Metric and denominator' },
  { key: 'attempt_policy', label: 'First attempt or retries' },
  { key: 'retry_budget', label: 'Retry budget and scope' },
  { key: 'time_window', label: 'Time window' },
  { key: 'preparation_reset', label: 'Preparation and reset' },
  { key: 'verdict_quality', label: 'Agreement or false-positive and false-negative measures' },
]);
export const VERIFICATION_KEYS = Object.freeze(VERIFICATION_FIELDS.map((f) => f.key));
export const VERIFICATION_LABELS = Object.freeze(Object.fromEntries(VERIFICATION_FIELDS.map((f) => [f.key, f.label])));
export const ASSESSOR_KINDS = Object.freeze({ human: 'Human assessor', instrument: 'Instrument or scripted check', model: 'Model-based judge', self_declaration: 'The agent declares its own outcome', other: 'Other assessor' });
export const ATTEMPT_POLICIES = Object.freeze({
  first_attempt: 'First attempt only',
  retries_within_rollout: 'Retries allowed within one rollout',
  independent_samples: 'Best of several independent samples',
  other: 'Other attempt policy',
});
// The verification fields that must match before two results are compared directly. Unknown on either side is not a match.
export const VERIFICATION_COMPARE_KEYS = Object.freeze(['assessor', 'attempt_policy', 'retry_budget', 'metric_denominator']);
export const FORMULAS = Object.freeze({ share: 'Share: sum of numerator counts divided by sum of denominator counts, as a percentage' });
export const PARTITION_BASES = Object.freeze({ source_joint_distribution: 'The source reports these counts as mutually exclusive categories of one population' });

// The shared partition semantics, applied to the master rows and to the served snapshot alike. look(id) returns the
// input as { protocol_id, measure_kind, value, unit, benchmark_version, n_evals, owner } or null when not published.
export function partitionProblems(at, d, look, coveredBy) {
  const problems = [];
  const { numerator: num, denominator: den, partition: part, population_size: size } = d;
  if (!Array.isArray(num) || !num.length || !Array.isArray(den) || !den.length || !Array.isArray(part) || part.length < 2) return [`${at}: numerator, denominator and a partition of at least two cells are required`];
  for (const [name, xs] of [['numerator', num], ['denominator', den], ['partition', part]]) if (new Set(xs).size !== xs.length) problems.push(`${at}: the ${name} lists a result twice`);
  if (num.some((x) => !den.includes(x))) problems.push(`${at}: the numerator must be a subset of the denominator`);
  if (num.length >= den.length) problems.push(`${at}: the denominator must include counts outside the numerator`);
  if (den.some((x) => !part.includes(x))) problems.push(`${at}: the denominator must be a subset of the partition`);
  if (!Number.isSafeInteger(size) || size <= 0) problems.push(`${at}: the population size must be a positive whole number`);
  const rows = part.map((id) => [id, look(id)]);
  const present = rows.filter(([, r]) => r);
  for (const [id, r] of present) {
    if (r.protocol_id !== d.protocol_id) problems.push(`${at}: input ${id} belongs to another protocol`);
    if (r.measure_kind !== 'count') problems.push(`${at}: input ${id} is not a count`);
    if (r.value !== null && !(Number.isSafeInteger(r.value) && r.value >= 0)) problems.push(`${at}: input ${id} is not a whole count`);
    if (r.n_evals !== null && r.n_evals !== undefined && r.n_evals !== size) problems.push(`${at}: input ${id} states a population of ${r.n_evals}, not ${size}`);
    if (coveredBy && !coveredBy.includes(id)) problems.push(`${at}: input ${id} is not covered by its verification method`);
  }
  const same = (k) => new Set(present.map(([, r]) => r[k] ?? null)).size <= 1;
  if (!same('benchmark_version')) problems.push(`${at}: inputs come from different benchmark versions`);
  if (!same('unit')) problems.push(`${at}: inputs have different units`);
  if (!same('owner')) problems.push(`${at}: inputs belong to different configurations (or some to none); a pooled count never belongs to one configuration`);
  return problems;
}
export const OP_BASES = Object.freeze({ source_stated: 'Stated by the source', not_established: 'Not established', not_applicable: 'Not applicable' });

const ID = { configuration: /^cfg-[a-z0-9]+(-[a-z0-9]+)*$/, verification: /^vm-[a-z0-9]+(-[a-z0-9]+)*$/, derived: /^dm-[a-z0-9]+(-[a-z0-9]+)*$/, protocol: /^bp-[a-z0-9]+(-[a-z0-9]+)*$/, result: /^res-[a-z0-9]+(-[a-z0-9]+)*$/ };
export const OPERATION_IDS = ID;
const STATUSES = ['published', 'draft', 'withdrawn'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PRIVATE_LINK = /docs\.google\.com|drive\.google\.com|\/spreadsheets\/d\//i;
const MARKUP = /[<>]/;
const text = (v) => (v === null || v === undefined ? '' : String(v).trim());
const validDate = (s) => typeof s === 'string' && DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const httpsUrl = (v) => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password && !PRIVATE_LINK.test(v) && !/\s/.test(v); } catch { return false; } };
const plain = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max && !MARKUP.test(v);
function jsonCell(v) {
  const s = text(v);
  if (!s) return { ok: true, value: null };
  try { return { ok: true, value: JSON.parse(s) }; } catch { return { ok: false, value: null }; }
}
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

// ---- Cells -----------------------------------------------------------------------------------------------------------

// One stated-or-missing cell. extra: additional allowed keys with their check (stated cells only).
function cellProblems(at, f, { extra = {}, valueMax = 600 } = {}) {
  const problems = [];
  if (!isObj(f)) return [`${at} must be an object with basis and value, locator or missing_reason`];
  const allowed = ['basis', 'value', 'locator', 'missing_reason', ...Object.keys(extra)];
  const bad = Object.keys(f).filter((k) => !allowed.includes(k));
  if (bad.length) problems.push(`${at} has unsupported fields ${bad.join(', ')}`);
  if (!Object.hasOwn(OP_BASES, f.basis ?? '')) { problems.push(`${at}.basis must be one of ${Object.keys(OP_BASES).join(', ')}`); return problems; }
  if (f.basis === 'source_stated') {
    if (!plain(f.value, valueMax)) problems.push(`${at} stated by the source needs a plain-text value of up to ${valueMax} characters`);
    if (!plain(f.locator, 300)) problems.push(`${at} stated by the source needs a locator`);
    if (f.missing_reason !== undefined) problems.push(`${at} is stated; missing_reason does not apply`);
    for (const [k, check] of Object.entries(extra)) { const p = check(f[k], true); if (p) problems.push(`${at}.${k} ${p}`); }
  } else {
    if (f.value !== null && f.value !== undefined) problems.push(`${at} is ${f.basis}; its value must be null, never a guess or zero`);
    if (!plain(f.missing_reason, 400)) problems.push(`${at} is ${f.basis}; say why in missing_reason`);
    if (f.locator !== undefined && !plain(f.locator, 300)) problems.push(`${at}.locator must be plain text`);
    for (const [k, check] of Object.entries(extra)) { const p = check(f[k], false); if (p) problems.push(`${at}.${k} ${p}`); }
  }
  return problems;
}
const normCell = (f, label, extraKeys = []) => ({
  label,
  basis: f.basis,
  value: f.basis === 'source_stated' ? f.value.trim() : null,
  ...Object.fromEntries(extraKeys.map((k) => [k, f.basis === 'source_stated' ? f[k] : null])),
  ...(f.locator ? { locator: f.locator.trim() } : {}),
  ...(f.missing_reason ? { missing_reason: f.missing_reason.trim() } : {}),
});

const performsCheck = (v, stated) => (stated ? (typeof v === 'boolean' ? null : 'must be true or false when the source states the role') : (v === null || v === undefined ? null : 'must be null when the role is not stated'));
const enumCheck = (vocab) => (v, stated) => (stated ? (Object.hasOwn(vocab, v ?? '') ? null : `must be one of ${Object.keys(vocab).join(', ')}`) : (v === null || v === undefined ? null : 'must be null when the field is not stated'));

function rolesProblems(at, roles) {
  if (!isObj(roles)) return [`${at}: ROLES must be a JSON object keyed by ${ROLE_KEYS.join(', ')}`];
  const problems = Object.keys(roles).filter((k) => !ROLE_KEYS.includes(k)).map((k) => `${at}: unknown role "${k}"`);
  for (const k of ROLE_KEYS) {
    const r = roles[k];
    if (!isObj(r)) { problems.push(`${at}: role ${k} needs development and runtime cells (not_established when the source does not say)`); continue; }
    const extra = Object.keys(r).filter((x) => !PHASE_KEYS.includes(x));
    if (extra.length) problems.push(`${at}: role ${k} has unsupported phases ${extra.join(', ')}`);
    for (const ph of PHASE_KEYS) problems.push(...cellProblems(`${at}: role ${k}.${ph}`, r[ph], { extra: { performs: performsCheck }, valueMax: 400 }));
  }
  return problems;
}
function dependenciesProblems(at, deps) {
  if (!isObj(deps)) return [`${at}: DEPENDENCIES must be a JSON object keyed by ${DEPENDENCY_KEYS.join(', ')}`];
  const problems = Object.keys(deps).filter((k) => !DEPENDENCY_KEYS.includes(k)).map((k) => `${at}: unknown dependency "${k}"`);
  for (const k of DEPENDENCY_KEYS) problems.push(...cellProblems(`${at}: dependency ${k}`, deps[k], { valueMax: 600 }));
  return problems;
}
const VERIFICATION_EXTRA = { assessor: { kind: enumCheck(ASSESSOR_KINDS) }, attempt_policy: { kind: enumCheck(ATTEMPT_POLICIES) } };
function verificationFieldsProblems(at, fields) {
  if (!isObj(fields)) return [`${at}: FIELDS must be a JSON object keyed by ${VERIFICATION_KEYS.join(', ')}`];
  const problems = Object.keys(fields).filter((k) => !VERIFICATION_KEYS.includes(k)).map((k) => `${at}: unknown verification field "${k}"`);
  for (const k of VERIFICATION_KEYS) problems.push(...cellProblems(`${at}: ${k}`, fields[k], { extra: VERIFICATION_EXTRA[k] ?? {}, valueMax: 800 }));
  problems.push(...attemptPolicyProblems(at, fields.attempt_policy, fields.retry_budget));
  return problems;
}
// Shared by the master validation and the served snapshot: a first-attempt policy has no retry budget to state; a retry
// policy needs its budget stated or explicitly unknown.
export function attemptPolicyProblems(at, ap, rb) {
  const problems = [];
  if (ap?.basis === 'source_stated' && ap.kind === 'first_attempt' && rb?.basis === 'source_stated') problems.push(`${at}: a first-attempt policy has no retry budget (use not_applicable)`);
  if (ap?.basis === 'source_stated' && ap.kind !== 'first_attempt' && rb?.basis === 'not_applicable') problems.push(`${at}: a retry policy needs its retry budget stated or not_established, never not_applicable`);
  return problems;
}

// ---- Tabs ------------------------------------------------------------------------------------------------------------

export function readOperationTabs(values, readTab) {
  return {
    operations: readTab(values, OPERATIONS_TAB, OPERATIONS_HEADERS) ?? [],
    verification_methods: readTab(values, VERIFICATION_TAB, VERIFICATION_HEADERS) ?? [],
    derived_metrics: readTab(values, DERIVED_TAB, DERIVED_HEADERS) ?? [],
  };
}

const commonProblems = (at, row) => {
  const problems = [];
  if (!STATUSES.includes(text(row.status))) problems.push(`${at}: STATUS must be one of ${STATUSES.join(', ')}`);
  if (!httpsUrl(text(row.source_url))) problems.push(`${at}: SOURCE_URL must be a public https link`);
  if (!text(row.source_locator) || MARKUP.test(text(row.source_locator))) problems.push(`${at}: SOURCE_LOCATOR is required plain text`);
  if (!validDate(text(row.checked_at))) problems.push(`${at}: CHECKED_AT must be YYYY-MM-DD`);
  if (!text(row.limitations) || MARKUP.test(text(row.limitations))) problems.push(`${at}: LIMITATIONS is required plain text`);
  return problems;
};

// ctx: { protocols: Map id -> master row, configurations: Map id -> master row, results: Map id -> atlas row,
//        protocolOfResult(r) -> protocol id or null, measureKind(protocolId, metric) -> kind or null,
//        ownerOf: Map result id -> published configuration id }.
export function operationProblems({ operations, verification_methods: methods, derived_metrics: derived }, ctx) {
  const problems = [];
  const live = (r) => text(r.status) === 'published';

  const opOwner = new Map();
  for (const o of operations) {
    const id = text(o.configuration_id);
    const at = `${OPERATIONS_TAB} ${id || '(no id)'}`;
    problems.push(...commonProblems(at, o));
    if (!ID.configuration.test(id)) { problems.push(`${at}: CONFIGURATION_ID must look like cfg-<slug>`); continue; }
    const c = ctx.configurations.get(id);
    if (!c) problems.push(`${at}: CONFIGURATION_ID is not a configuration`);
    else if (live(o) && text(c.status) !== 'published') problems.push(`${at}: its configuration is ${text(c.status)}, not published`);
    if (live(o)) { if (opOwner.has(id)) problems.push(`${at}: a configuration has at most one published operations row`); opOwner.set(id, true); }
    const roles = jsonCell(o.roles);
    if (!roles.ok) problems.push(`${at}: ROLES is not valid JSON`); else problems.push(...rolesProblems(at, roles.value));
    const deps = jsonCell(o.dependencies);
    if (!deps.ok) problems.push(`${at}: DEPENDENCIES is not valid JSON`); else problems.push(...dependenciesProblems(at, deps.value));
  }

  const vIds = new Map();
  const methodOf = new Map();
  for (const m of methods) {
    const id = text(m.verification_id);
    const at = `${VERIFICATION_TAB} ${id || '(no id)'}`;
    problems.push(...commonProblems(at, m));
    if (!ID.verification.test(id)) problems.push(`${at}: VERIFICATION_ID must look like vm-<slug>`);
    if (vIds.has(id)) problems.push(`${at}: duplicate VERIFICATION_ID`);
    vIds.set(id, m);
    const pid = text(m.protocol_id);
    const p = ctx.protocols.get(pid);
    if (!p) problems.push(`${at}: PROTOCOL_ID is not a protocol`);
    else if (live(m) && text(p.status) !== 'published') problems.push(`${at}: its protocol is not published`);
    if (!plain(text(m.scope), 600)) problems.push(`${at}: SCOPE is required plain text of up to 600 characters (which results and population the method covers)`);
    const ids = jsonCell(m.result_ids);
    if (!ids.ok || !Array.isArray(ids.value) || !ids.value.length || new Set(ids.value).size !== ids.value.length) problems.push(`${at}: RESULT_IDS must be a non-empty JSON list of distinct result ids`);
    else for (const rid of ids.value) {
      if (typeof rid !== 'string' || !ID.result.test(rid)) { problems.push(`${at}: ${JSON.stringify(rid)} is not a result id`); continue; }
      const r = ctx.results.get(rid);
      if (!r) { if (live(m)) problems.push(`${at}: result ${rid} is not in the published atlas`); continue; }
      if (ctx.protocolOfResult(r) !== pid) problems.push(`${at}: result ${rid} is not a result of protocol ${pid}`);
      if (live(m)) { if (methodOf.has(rid)) problems.push(`${at}: result ${rid} is already covered by ${methodOf.get(rid)}; one published method per result`); methodOf.set(rid, id); }
    }
    const fields = jsonCell(m.fields);
    if (!fields.ok) problems.push(`${at}: FIELDS is not valid JSON`); else problems.push(...verificationFieldsProblems(at, fields.value));
  }

  const dIds = new Set();
  for (const d of derived) {
    const id = text(d.derived_id);
    const at = `${DERIVED_TAB} ${id || '(no id)'}`;
    problems.push(...commonProblems(at, d));
    if (!ID.derived.test(id)) problems.push(`${at}: DERIVED_ID must look like dm-<slug>`);
    if (dIds.has(id)) problems.push(`${at}: duplicate DERIVED_ID`);
    dIds.add(id);
    const pid = text(d.protocol_id);
    const p = ctx.protocols.get(pid);
    if (!p) problems.push(`${at}: PROTOCOL_ID is not a protocol`);
    else if (live(d) && text(p.status) !== 'published') problems.push(`${at}: its protocol is not published`);
    const vid = text(d.verification_id);
    if (vid) {
      const m = vIds.get(vid);
      if (!m) problems.push(`${at}: VERIFICATION_ID ${vid} is not a verification method`);
      else if (text(m.protocol_id) !== pid) problems.push(`${at}: VERIFICATION_ID ${vid} belongs to another protocol`);
      else if (live(d) && !live(m)) problems.push(`${at}: VERIFICATION_ID ${vid} is not published`);
    }
    if (!plain(text(d.label), 160)) problems.push(`${at}: LABEL is required plain text of up to 160 characters`);
    if (!Object.hasOwn(FORMULAS, text(d.formula))) problems.push(`${at}: FORMULA must be one of ${Object.keys(FORMULAS).join(', ')}`);
    if (!plain(text(d.population), 600)) problems.push(`${at}: POPULATION is required plain text (what is counted, and over which agents, runs or episodes)`);
    if (!Object.hasOwn(PARTITION_BASES, text(d.partition_basis))) problems.push(`${at}: PARTITION_BASIS must be one of ${Object.keys(PARTITION_BASES).join(', ')} (a reviewed statement that the cells are mutually exclusive)`);
    if (!plain(text(d.partition_locator), 300)) problems.push(`${at}: PARTITION_LOCATOR is required (where the source gives the categories and the population)`);
    const size = /^\d+$/.test(text(d.population_size)) ? Number(text(d.population_size)) : NaN;
    const num = jsonCell(d.numerator_result_ids);
    const den = jsonCell(d.denominator_result_ids);
    const list = (c, name) => {
      if (!c.ok || !Array.isArray(c.value) || !c.value.length || c.value.some((x) => typeof x !== 'string' || !ID.result.test(x))) { problems.push(`${at}: ${name} must be a non-empty JSON list of result ids`); return null; }
      if (new Set(c.value).size !== c.value.length) { problems.push(`${at}: ${name} lists a result twice`); return null; }
      return c.value;
    };
    const n = list(num, 'NUMERATOR_RESULT_IDS');
    const dn = list(den, 'DENOMINATOR_RESULT_IDS');
    const pt = list(jsonCell(d.partition_result_ids), 'PARTITION_RESULT_IDS');
    if (!n || !dn || !pt) continue;
    const look = (rid) => { const r = ctx.results.get(rid); return r ? { protocol_id: ctx.protocolOfResult(r), measure_kind: ctx.measureKind(ctx.protocolOfResult(r), r.metric), value: r.value, unit: r.unit ?? null, benchmark_version: r.benchmark_version, n_evals: r.n_evals ?? null, owner: ctx.ownerOf.get(rid) ?? null } : null; };
    const covered = vid && vIds.has(vid) ? (jsonCell(vIds.get(vid).result_ids).value ?? []) : null;
    problems.push(...partitionProblems(at, { protocol_id: pid, numerator: n, denominator: dn, partition: pt, population_size: size }, look, covered));
    if (!live(d)) continue;
    const missing = pt.filter((rid) => !ctx.results.get(rid));
    for (const rid of missing) problems.push(`${at}: result ${rid} is not in the published atlas`);
    if (!missing.length && pt.every((rid) => Number.isSafeInteger(ctx.results.get(rid).value)) && pt.reduce((a, rid) => a + ctx.results.get(rid).value, 0) !== size) problems.push(`${at}: the partition cells add up to ${pt.reduce((a, rid) => a + ctx.results.get(rid).value, 0)}, not the population size ${size}`);
  }
  return problems;
}

// ---- Public projection ------------------------------------------------------------------------------------------------

export function normOperations(o) {
  const roles = jsonCell(o.roles).value;
  const deps = jsonCell(o.dependencies).value;
  return {
    roles: Object.fromEntries(ROLE_KEYS.map((k) => [k, { label: ROLE_LABELS[k], ...Object.fromEntries(PHASE_KEYS.map((ph) => [ph, normCell(roles[k][ph], PHASES[ph], ['performs'])])) }])),
    dependencies: Object.fromEntries(DEPENDENCY_KEYS.map((k) => [k, normCell(deps[k], DEPENDENCY_LABELS[k])])),
    source_url: text(o.source_url),
    source_locator: text(o.source_locator),
    checked_at: text(o.checked_at),
    limitations: text(o.limitations),
  };
}

export function normVerification(m) {
  const fields = jsonCell(m.fields).value;
  return {
    id: text(m.verification_id),
    protocol_id: text(m.protocol_id),
    result_ids: jsonCell(m.result_ids).value,
    scope: text(m.scope),
    fields: Object.fromEntries(VERIFICATION_KEYS.map((k) => [k, normCell(fields[k], VERIFICATION_LABELS[k], VERIFICATION_EXTRA[k] ? ['kind'] : [])])),
    source_url: text(m.source_url),
    source_locator: text(m.source_locator),
    checked_at: text(m.checked_at),
    limitations: text(m.limitations),
  };
}

const NOT_COMPUTABLE = 'not_computable';
// Computes a share from published counts. Missing, withdrawn, null and zero-denominator inputs give not_computable with a
// reason, never zero.
export function computeDerived(d, resultsById) {
  const num = d.numerator_result_ids;
  const den = d.denominator_result_ids;
  const part = d.partition_result_ids;
  const missing = part.filter((id) => !resultsById.has(id));
  if (missing.length) return { status: NOT_COMPUTABLE, value: null, numerator: null, denominator: null, reason: `Input not published: ${missing.join(', ')}.` };
  const unknown = part.filter((id) => !Number.isSafeInteger(resultsById.get(id).value));
  if (unknown.length) return { status: NOT_COMPUTABLE, value: null, numerator: null, denominator: null, reason: `Input value not reported: ${unknown.join(', ')}.` };
  const total = part.reduce((a, id) => a + resultsById.get(id).value, 0);
  if (total !== d.population_size) return { status: NOT_COMPUTABLE, value: null, numerator: null, denominator: null, reason: `The partition cells add up to ${total}, not the stated population of ${d.population_size}.` };
  const sum = (ids) => ids.reduce((s, id) => s + resultsById.get(id).value, 0);
  const n = sum(num);
  const dn = sum(den);
  if (dn === 0) return { status: NOT_COMPUTABLE, value: null, numerator: n, denominator: 0, reason: 'The denominator is zero.' };
  return { status: 'computed', value: Math.round((n / dn) * 10000) / 100, numerator: n, denominator: dn, reason: null };
}

export function normDerived(d, resultsById) {
  const out = {
    id: text(d.derived_id),
    protocol_id: text(d.protocol_id),
    verification_id: text(d.verification_id) || null,
    label: text(d.label),
    formula: text(d.formula),
    formula_label: FORMULAS[text(d.formula)],
    numerator_result_ids: jsonCell(d.numerator_result_ids).value,
    denominator_result_ids: jsonCell(d.denominator_result_ids).value,
    partition_result_ids: jsonCell(d.partition_result_ids).value,
    population: text(d.population),
    population_size: Number(text(d.population_size)),
    partition_basis: text(d.partition_basis),
    partition_basis_label: PARTITION_BASES[text(d.partition_basis)],
    partition_locator: text(d.partition_locator),
    unit: '%',
  };
  return { ...out, ...computeDerived(out, resultsById), source_url: text(d.source_url), source_locator: text(d.source_locator), checked_at: text(d.checked_at), limitations: text(d.limitations) };
}

export const OPERATIONS_VOCABULARY = Object.freeze({
  roles: ROLES, phases: PHASES, dependencies: DEPENDENCIES, verification_fields: VERIFICATION_FIELDS,
  assessor_kinds: ASSESSOR_KINDS, attempt_policies: ATTEMPT_POLICIES, verification_compare_keys: VERIFICATION_COMPARE_KEYS, formulas: FORMULAS, partition_bases: PARTITION_BASES, bases: OP_BASES,
});

// ---- Strict public shape ----------------------------------------------------------------------------------------------

const cellSpec = (label, extra = {}) => ({ obj: { label: { equals: label }, basis: { enum: Object.keys(OP_BASES) }, value: 'str?', ...extra, locator: 'str', missing_reason: 'str' }, optional: ['locator', 'missing_reason'] });
export const OPERATIONS_SPEC = {
  nullable: {
    obj: {
      roles: { obj: Object.fromEntries(ROLE_KEYS.map((k) => [k, { obj: { label: { equals: ROLE_LABELS[k] }, ...Object.fromEntries(PHASE_KEYS.map((ph) => [ph, cellSpec(PHASES[ph], { performs: 'bool?' })])) } }])) },
      dependencies: { obj: Object.fromEntries(DEPENDENCY_KEYS.map((k) => [k, cellSpec(DEPENDENCY_LABELS[k])])) },
      source_url: 'https', source_locator: 'str', checked_at: 'day', limitations: 'str',
    },
  },
};
export const VERIFICATION_SPEC = {
  obj: {
    id: 'verification', protocol_id: 'protocol', result_ids: { list: 'result' }, scope: 'str',
    fields: { obj: Object.fromEntries(VERIFICATION_KEYS.map((k) => [k, cellSpec(VERIFICATION_LABELS[k], k === 'assessor' ? { kind: { enum: Object.keys(ASSESSOR_KINDS), nullOk: true } } : k === 'attempt_policy' ? { kind: { enum: Object.keys(ATTEMPT_POLICIES), nullOk: true } } : {})])) },
    source_url: 'https', source_locator: 'str', checked_at: 'day', limitations: 'str',
  },
};
export const DERIVED_SPEC = {
  obj: {
    id: 'derived', protocol_id: 'protocol', verification_id: 'verification?', label: 'str', formula: { enum: Object.keys(FORMULAS) }, formula_label: 'str',
    numerator_result_ids: { list: 'result' }, denominator_result_ids: { list: 'result' }, partition_result_ids: { list: 'result' },
    population: 'str', population_size: 'int', partition_basis: { enum: Object.keys(PARTITION_BASES) }, partition_basis_label: 'str', partition_locator: 'str', unit: { equals: '%' },
    status: { enum: ['computed', NOT_COMPUTABLE] }, value: 'num?', numerator: 'int?', denominator: 'int?', reason: 'str?',
    source_url: 'https', source_locator: 'str', checked_at: 'day', limitations: 'str',
  },
};

// Cross-record checks of a served snapshot (after the shape check).
export function operationSnapshotProblems(s) {
  const problems = [];
  const protocols = new Set(s.protocols.map((p) => p.id));
  const results = new Map(s.results.map((r) => [r.id, r]));
  const methodOf = new Map();
  for (const c of s.configurations) {
    if (!c.operations) continue;
    for (const k of ROLE_KEYS) for (const ph of PHASE_KEYS) {
      const f = c.operations.roles[k][ph];
      if (f.basis === 'source_stated' ? (typeof f.performs !== 'boolean' || f.value === null || !f.locator) : (f.performs !== null || f.value !== null || !f.missing_reason)) problems.push(`configuration ${c.id}: role ${k}.${ph} is inconsistent with its basis`);
    }
    for (const k of DEPENDENCY_KEYS) {
      const f = c.operations.dependencies[k];
      if (f.basis === 'source_stated' ? (f.value === null || !f.locator) : (f.value !== null || !f.missing_reason)) problems.push(`configuration ${c.id}: dependency ${k} is inconsistent with its basis`);
    }
  }
  if (new Set(s.verification_methods.map((m) => m.id)).size !== s.verification_methods.length) problems.push('duplicate verification method id');
  for (const m of s.verification_methods) {
    if (!protocols.has(m.protocol_id)) problems.push(`verification ${m.id}: unknown protocol`);
    if (!m.result_ids.length || new Set(m.result_ids).size !== m.result_ids.length) problems.push(`verification ${m.id}: result ids must be a non-empty list of distinct ids`);
    for (const rid of m.result_ids) {
      if (results.get(rid)?.protocol_id !== m.protocol_id) problems.push(`verification ${m.id}: result ${rid} is not a result of its protocol`);
      if (methodOf.has(rid)) problems.push(`verification ${m.id}: result ${rid} is covered twice`);
      methodOf.set(rid, m.id);
    }
    for (const k of VERIFICATION_KEYS) {
      const f = m.fields[k];
      if (f.basis === 'source_stated' ? (f.value === null || !f.locator) : (f.value !== null || !f.missing_reason)) problems.push(`verification ${m.id}: ${k} is inconsistent with its basis`);
      if ((k === 'assessor' || k === 'attempt_policy') && (f.basis === 'source_stated') !== (f.kind !== null)) problems.push(`verification ${m.id}: ${k} kind is inconsistent with its basis`);
    }
    problems.push(...attemptPolicyProblems(`verification ${m.id}`, m.fields.attempt_policy, m.fields.retry_budget));
  }
  if (new Set(s.derived_metrics.map((d) => d.id)).size !== s.derived_metrics.length) problems.push('duplicate derived metric id');
  const measureKind = (pid, metric) => s.protocols.find((p) => p.id === pid)?.measures.find((m) => m.metric === metric)?.kind ?? null;
  for (const d of s.derived_metrics) {
    // The same partition semantics as the master validation, on what is served: inputs are whole counts of this
    // protocol, one benchmark version and unit, owned by one configuration or by none, and covered by the named method
    // (each cell keeps its own comparability group). An input that is no longer published only makes the value not
    // computable; it never admits an unrelated input.
    if (!protocols.has(d.protocol_id)) problems.push(`derived ${d.id}: unknown protocol`);
    const method = d.verification_id ? s.verification_methods.find((m) => m.id === d.verification_id) : null;
    if (d.verification_id && !method) problems.push(`derived ${d.id}: unknown verification method`);
    if (method && method.protocol_id !== d.protocol_id) problems.push(`derived ${d.id}: its verification method belongs to another protocol`);
    const look = (id) => { const r = results.get(id); return r ? { protocol_id: r.protocol_id, measure_kind: r.measure_kind === 'count' && measureKind(r.protocol_id, r.metric) === 'count' ? 'count' : r.measure_kind, value: r.value, unit: r.unit ?? null, benchmark_version: r.benchmark_version, n_evals: r.n_evals ?? null, owner: r.configuration_id ?? null } : null; };
    problems.push(...partitionProblems(`derived ${d.id}`, { protocol_id: d.protocol_id, numerator: d.numerator_result_ids, denominator: d.denominator_result_ids, partition: d.partition_result_ids, population_size: d.population_size }, look, method ? method.result_ids : null));
    if (d.partition_basis_label !== PARTITION_BASES[d.partition_basis]) problems.push(`derived ${d.id}: partition label differs from the vocabulary`);
    if (d.formula_label !== FORMULAS[d.formula]) problems.push(`derived ${d.id}: formula label differs from the vocabulary`);
    // The served value must be the one recomputed from the served counts.
    const again = computeDerived(d, results);
    for (const k of ['status', 'value', 'numerator', 'denominator']) if (again[k] !== d[k]) problems.push(`derived ${d.id}: ${k} is not the value recomputed from its inputs`);
  }
  return problems;
}

// ---- Verification match for comparisons ------------------------------------------------------------------------------

export const methodForResult = (snapshot, resultId) => (snapshot.verification_methods ?? []).find((m) => m.result_ids.includes(resultId)) ?? null;

// same_method: both results are covered by one method. differs: a stated field differs (blocks a direct comparison).
// not_established: a field is missing on either side, or a result has no method; unknown on both sides is not a match.
export function verificationMatch(snapshot, a, b) {
  const ma = methodForResult(snapshot, a.id);
  const mb = methodForResult(snapshot, b.id);
  const summary = (m) => (m ? { verification_id: m.id, ...Object.fromEntries(VERIFICATION_COMPARE_KEYS.map((k) => [k, { basis: m.fields[k].basis, value: m.fields[k].value, ...(m.fields[k].kind !== undefined ? { kind: m.fields[k].kind } : {}) }])) } : null);
  const base = { a: summary(ma), b: summary(mb) };
  if (!ma || !mb) return { status: 'not_established', ...base, differences: [], unknown: [...VERIFICATION_COMPARE_KEYS] };
  // One shared method establishes only what it states: its unknown fields stay unknown for both results.
  if (ma.id === mb.id) {
    const unknown = VERIFICATION_COMPARE_KEYS.filter((k) => ma.fields[k].basis === 'not_established');
    return { status: unknown.length ? 'not_established' : 'same_method', same_method_id: ma.id, ...base, differences: [], unknown };
  }
  const differences = [];
  const unknown = [];
  for (const k of VERIFICATION_COMPARE_KEYS) {
    const fa = ma.fields[k];
    const fb = mb.fields[k];
    if (fa.basis !== 'source_stated' || fb.basis !== 'source_stated') { if (fa.basis === 'not_applicable' && fb.basis === 'not_applicable') continue; unknown.push(k); continue; }
    if (fa.value !== fb.value || (fa.kind ?? null) !== (fb.kind ?? null)) differences.push({ field: k, label: VERIFICATION_LABELS[k], a: fa.kind ? `${fa.kind}: ${fa.value}` : fa.value, b: fb.kind ? `${fb.kind}: ${fb.value}` : fb.value });
  }
  return { status: differences.length ? 'differs' : unknown.length ? 'not_established' : 'same_declared', ...base, differences, unknown };
}
