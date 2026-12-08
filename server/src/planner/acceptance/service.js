// Planner acceptance-trial drafts (WH-EVAL3-20261207). A private draft of how a company would run its own acceptance
// trial for one task of one case, started from a published benchmark result. Rules:
// - one live draft per case and task;
// - the evidence reference is resolved by the server from the validated public snapshot and frozen; a client never
//   supplies evidence fields, and on every read its status is unchanged, changed, withdrawn or unavailable (a loader
//   failure is unavailable, never unchanged);
// - suggested defaults carry their provenance and are never thresholds: thresholds, conditions and notes are entered by
//   the owner (or an agent with an explicit planner write grant) and no source result becomes one;
// - a draft never accepts or validates a task and never transfers a benchmark result to the customer's site;
// - writes use the case revision guard; agent API keys need the write scope, read-only keys never write;
// - the task context is frozen too: on every read it is unchanged, changed or removed; a changed task is never rebound
//   implicitly (only an explicit acknowledge_task_change refreezes it) and a removed task's draft can be read, exported
//   and removed but no longer edited;
// - private content (thresholds, notes, task names) stays out of event summaries, URLs and public files.
import { HttpError } from '../../http.js';
import { newId } from '../../crypto.js';
import { commit, conflict, findCase, readableCase } from '../service.js';
import { requirePlanner } from '../export.js';
import { intakeAccess } from '../intake/service.js';
import { evidenceReference, readEvaluations } from '../../benchmarks/public.js';
import { fingerprint } from '../../benchmarks/events.js';

export const ACCEPTANCE_CONTRACT = 'whyhumanoid.acceptance-trial-draft/2';
export const ACCEPTANCE_LIMITS = Object.freeze({ perCase: 50 });
const missingTable = (e) => /no such table/i.test(String(e?.message ?? e));
const unavailable = () => Object.assign(new HttpError(503, 'acceptance_trials_unavailable'), { body: { detail: 'Acceptance-trial drafts are not available yet.' } });
const fail = (code, status = 400, body = undefined) => { throw Object.assign(new HttpError(status, code), body ? { body } : {}); };
const object = (v) => v && typeof v === 'object' && !Array.isArray(v);
const RESULT_ID = /^res-[a-z0-9-]{1,200}$/;
const TRIAL_ID = /^pat_[A-Za-z0-9_-]{6,64}$/;
const ITEM_ID = /^itm_[A-Za-z0-9_-]{6,64}$/;

export const STATUS_NOTE = Object.freeze({
  unchanged: 'The published result is the one this draft started from.',
  changed: 'The published result changed after this draft started from it; review the differences before relying on the reference.',
  withdrawn: 'The result is no longer published. The draft keeps the reference as it was, for the record only.',
  unavailable: 'The published evidence cannot be read right now; its status is unknown, not unchanged.',
});
export const DRAFT_NOTE = 'A private draft for planning your own acceptance trial. It does not accept or validate the task, and the source result does not transfer to your robot, site or task: it is a reference for how one source measured something comparable.';

// Owner-entered fields, in the order of an acceptance-trial plan, each with a prompt shared by the app, HTTP and MCP.
// A threshold or target time is the owner's own criterion; nothing here is filled from the source. Unknown is absent
// (null clears), never zero.
export const FIELD_GUIDE = Object.freeze([
  { id: 'title', label: 'Draft title', kind: 'text', max: 160, prompt: 'A short name for this trial.' },
  { id: 'objective', label: 'What the trial must show', kind: 'text', max: 2000, prompt: 'The decision this trial informs and what it must demonstrate.' },
  { id: 'required_output', label: 'Required output', kind: 'text', max: 2000, prompt: 'The output each trial must produce for your process, and how it is checked.' },
  { id: 'objects_variations', label: 'Objects and variations', kind: 'text', max: 4000, prompt: 'Every object, material and variation the trial must cover: sizes, weights, packaging, positions, lighting, exceptions.' },
  { id: 'action_sequence', label: 'Full action sequence', kind: 'text', max: 4000, prompt: 'Each step from the start state to the accepted output, including handovers, in order.' },
  { id: 'target_time', label: 'Target time', kind: 'duration', prompt: 'Your target time per completed task, with its unit. Leave empty if not decided.' },
  { id: 'measure', label: 'Your measure', kind: 'text', max: 300, prompt: 'What you will count or measure in each trial.' },
  { id: 'threshold', label: 'Acceptance threshold', kind: 'threshold', prompt: 'Your own criterion (at least or at most, value, unit). Not the source value.' },
  { id: 'trials_planned', label: 'Trials planned', kind: 'count', prompt: 'How many trials you plan to run.' },
  // WH-AGENTIC3: how each trial's outcome is decided, and the attempt, reset and time rules of the criterion.
  { id: 'assessor_kind', label: 'Who decides each outcome', kind: 'choice', options: [['human', 'A person'], ['instrument', 'An instrument or scripted check'], ['model', 'A model-based judge'], ['other', 'Other']], prompt: 'Who or what decides whether a trial passed.' },
  { id: 'assessor', label: 'Evidence and assessor', kind: 'text', max: 1000, prompt: 'Who checks, with which evidence (count, scan, photo, log), and how a disagreement is settled.' },
  { id: 'attempt_policy', label: 'Attempts', kind: 'choice', options: [['first_attempt_only', 'First attempt only'], ['retries_allowed', 'Retries allowed']], prompt: 'Whether only the first attempt counts, or a retry can still pass the trial.' },
  { id: 'max_retries', label: 'Retry budget', kind: 'count', prompt: 'The most retries allowed, if retries are allowed.' },
  { id: 'retry_scope', label: 'Retry scope', kind: 'choice', options: [['per_trial', 'Per trial'], ['per_step', 'Per step of a trial']], prompt: 'Whether the retry budget applies to the whole trial or to each step.' },
  { id: 'reset_policy', label: 'Reset between trials', kind: 'text', max: 2000, prompt: 'How the scene is reset between trials, by whom, and whether reset time counts.' },
  { id: 'time_window', label: 'Time window', kind: 'text', max: 300, prompt: 'The period the trials cover (for example one 8-hour shift on three days).' },
  { id: 'human_preparation', label: 'Human preparation', kind: 'text', max: 2000, prompt: 'What people prepare before each trial: staging, resets, calibration, materials.' },
  { id: 'allowed_interventions', label: 'Allowed interventions', kind: 'text', max: 2000, prompt: 'Which human interventions are allowed during a trial, and how each one is counted.' },
  { id: 'recovery', label: 'Recovery', kind: 'text', max: 2000, prompt: 'How the robot must recover from a failed grasp, drop or fault, and whether a recovered trial still counts.' },
  { id: 'damage_rejection_criteria', label: 'Damage and rejection criteria', kind: 'text', max: 2000, prompt: 'Damage to objects, the robot or the site, and any other outcome that rejects a trial.' },
  { id: 'conditions', label: 'Site conditions', kind: 'text', max: 4000, prompt: 'Your site conditions, and how they differ from the source.' },
  { id: 'stop_criteria', label: 'Stop criteria', kind: 'text', max: 2000, prompt: 'When the trial run is stopped (safety, repeated failures, time).' },
  { id: 'unanswered_questions', label: 'Unanswered questions', kind: 'text', max: 4000, prompt: 'Questions still open before this trial can be run.' },
  { id: 'notes', label: 'Notes', kind: 'text', max: 4000, prompt: 'Anything else.' },
]);
const GUIDE = new Map(FIELD_GUIDE.map((f) => [f.id, f]));
// The structured plan fields; an empty one is listed as open (a planning aid, never an acceptance test).
const PLAN_FIELDS = ['required_output', 'objects_variations', 'action_sequence', 'target_time', 'measure', 'threshold', 'trials_planned', 'assessor_kind', 'attempt_policy', 'human_preparation', 'allowed_interventions', 'recovery', 'damage_rejection_criteria', 'stop_criteria'];
// WH-AGENTIC3: the one canonical acceptance criterion of a draft is this set of owner fields (no parallel threshold).
// The server versions it: every change of any of them (including clearing one) starts a new version and keeps the
// previous one in the history. A client can neither send nor clear the version or the history.
export const CRITERION_FIELDS = Object.freeze(['required_output', 'objects_variations', 'action_sequence', 'conditions', 'measure', 'threshold', 'target_time', 'trials_planned', 'assessor_kind', 'assessor', 'attempt_policy', 'max_retries', 'retry_scope', 'reset_policy', 'time_window', 'human_preparation', 'allowed_interventions', 'recovery', 'damage_rejection_criteria', 'stop_criteria']);
export const CRITERION_NOTE = 'Your acceptance criterion: the required output, objects and variations, action sequence and site conditions, the measure, threshold, evidence and assessor, attempt and retry rules, preparation and reset, time window, interventions, recovery, rejection and stop rules. Every change starts a new version and the previous one is kept. It is still a draft: nothing is accepted.';
const MAX_CRITERION_HISTORY = 100;
const COMPARATORS = ['at_least', 'at_most'];
const TIME_UNITS = ['seconds', 'minutes', 'hours'];
export const DATA_FIELDS = Object.freeze(FIELD_GUIDE.map((f) => f.id));
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/;
function validData(raw, prev = {}) {
  if (!object(raw)) fail('invalid_data', 422);
  const unknown = Object.keys(raw).filter((k) => !GUIDE.has(k));
  if (unknown.length) fail('invalid_data', 422, { problems: unknown.map((field) => ({ field, problem: 'unknown_field' })) });
  const out = { ...prev };
  const problems = [];
  for (const [k, v] of Object.entries(raw)) {
    if (v === null || v === '') { delete out[k]; continue; }
    const g = GUIDE.get(k);
    if (g.kind === 'text') {
      if (typeof v !== 'string' || !v.trim() || v.trim().length > g.max || CONTROL.test(v)) problems.push({ field: k, problem: `text_up_to_${g.max}` });
      else out[k] = v.trim();
    } else if (g.kind === 'choice') {
      if (!g.options.some(([o]) => o === v)) problems.push({ field: k, problem: `one_of_${g.options.map(([o]) => o).join('_')}` });
      else out[k] = v;
    } else if (g.kind === 'count') {
      if (!Number.isInteger(v) || v < 1 || v > 1_000_000) problems.push({ field: k, problem: 'whole_number_1_to_1000000' });
      else out[k] = v;
    } else if (g.kind === 'duration') {
      if (!object(v) || Object.keys(v).some((x) => !['value', 'unit'].includes(x))) { problems.push({ field: k, problem: 'object_with_value_unit' }); continue; }
      if (v.value == null && v.unit == null) { delete out[k]; continue; }
      if (typeof v.value !== 'number' || !Number.isFinite(v.value) || v.value <= 0 || v.value > 1_000_000) problems.push({ field: 'target_time.value', problem: 'positive_number' });
      if (!TIME_UNITS.includes(v.unit)) problems.push({ field: 'target_time.unit', problem: TIME_UNITS.join('_or_') });
      if (!problems.some((p) => p.field.startsWith('target_time'))) out[k] = { value: v.value, unit: v.unit };
    } else if (g.kind === 'threshold') {
      if (!object(v) || Object.keys(v).some((x) => !['comparator', 'value', 'unit'].includes(x))) { problems.push({ field: k, problem: 'object_with_comparator_value_unit' }); continue; }
      const t = {};
      if (v.comparator != null) { if (!COMPARATORS.includes(v.comparator)) problems.push({ field: 'threshold.comparator', problem: 'at_least_or_at_most' }); else t.comparator = v.comparator; }
      if (v.value != null) { if (typeof v.value !== 'number' || !Number.isFinite(v.value)) problems.push({ field: 'threshold.value', problem: 'number' }); else t.value = v.value; }
      if (v.unit != null) { if (typeof v.unit !== 'string' || !v.unit.trim() || v.unit.length > 40 || CONTROL.test(v.unit)) problems.push({ field: 'threshold.unit', problem: 'text_up_to_40' }); else t.unit = v.unit.trim(); }
      if (Object.keys(t).length) out[k] = t; else delete out[k];
    }
  }
  if (out.attempt_policy === 'first_attempt_only' && (out.max_retries !== undefined || out.retry_scope !== undefined)) problems.push({ field: 'attempt_policy', problem: 'first_attempt_only_has_no_retry_budget_or_scope' });
  if (problems.length) fail('invalid_data', 422, { problems });
  return out;
}

// ---- The versioned criterion -----------------------------------------------------------------------------------------
const criterionOf = (data) => Object.fromEntries(CRITERION_FIELDS.filter((k) => data[k] !== undefined).map((k) => [k, data[k]]));
const splitStored = (json) => { const { _criterion: meta = null, ...fields } = JSON.parse(json); return { meta, fields }; };
// A draft saved before criterion versioning has no meta: its criterion, if any, is version 1 since the draft was created.
const baseMeta = (meta, fields, createdAt) => meta ?? (Object.keys(criterionOf(fields)).length ? { version: 1, since: Number(createdAt), by: null, history: [], legacy: true } : { version: 0, since: null, by: null, history: [] });
function nextCriterion(meta, before, after, now, by) {
  const a = criterionOf(before);
  const b = criterionOf(after);
  if (JSON.stringify(a) === JSON.stringify(b)) return meta;
  const changed = CRITERION_FIELDS.filter((k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null));
  const history = meta.version > 0 ? [...meta.history, { version: meta.version, fields: a, from: meta.since, to: now, by: meta.by ?? null }] : meta.history;
  if (history.length > MAX_CRITERION_HISTORY) fail('criterion_history_full', 409, { detail: 'This draft has reached its criterion history limit. Start a new draft to keep revising.' });
  return { version: meta.version + 1, since: now, by, changed, history };
}
const iso = (t) => (t == null ? null : new Date(Number(t) * 1000).toISOString());

// How the owner's criterion relates to how the frozen source result was verified. Never "comparable": a draft cannot
// establish that; it can only show where they differ or what is not established.
export function criterionVersusSource(data, ref) {
  const v = ref?.context?.verification ?? null;
  const reasons = [];
  if (!v) return { comparable_to_source: null, status: 'source_verification_not_established', reasons: ['The source result has no documented verification method, so how its outcomes were decided is not established.'] };
  const ap = v.fields.attempt_policy;
  const rb = v.fields.retry_budget;
  const as = v.fields.assessor;
  if (data.attempt_policy && ap.basis === 'source_stated') {
    const sourceRetries = ap.kind !== 'first_attempt';
    const ownerRetries = data.attempt_policy === 'retries_allowed';
    if (sourceRetries && !ownerRetries) reasons.push(`The source counts outcomes after retries (${ap.value}${rb.basis === 'source_stated' ? `; ${rb.value}` : ''}); your criterion counts the first attempt only. The source value is not a first-attempt rate.`);
    if (!sourceRetries && ownerRetries) reasons.push(`The source counts the first attempt only (${ap.value}); your criterion allows retries.`);
    if (sourceRetries && ownerRetries) reasons.push(`Both allow retries: the source ${rb.basis === 'source_stated' ? rb.value : 'with a retry budget that is not established'}; yours ${data.max_retries ? `up to ${data.max_retries} ${data.retry_scope === 'per_step' ? 'per step' : data.retry_scope === 'per_trial' ? 'per trial' : '(scope not set)'}` : 'with no budget set'}. Different budgets or scopes are not comparable.`);
  } else if (data.attempt_policy) reasons.push('The source attempt policy is not established.');
  if (data.assessor_kind && as.basis === 'source_stated' && as.kind && as.kind !== data.assessor_kind && !(as.kind === 'self_declaration')) reasons.push(`The source outcome is decided by ${as.value}; yours by ${data.assessor_kind.replace(/_/g, ' ')}.`);
  if (data.assessor_kind && as.basis === 'source_stated' && as.kind === 'self_declaration') reasons.push(`The source outcome is the agent's own declaration (${as.value}); a self-declared outcome is not an independent check.`);
  const differs = reasons.some((r) => !/not established/.test(r));
  return { comparable_to_source: differs ? false : null, status: differs ? 'differs_from_source' : 'not_established', reasons: reasons.length ? reasons : ['Set your attempt policy and assessor to see how they differ from the source.'] };
}

// The task context frozen with the draft: the task's recorded fields at creation (or at an explicit acknowledgement).
export const TASK_NOTE = Object.freeze({
  unchanged: 'The task is as it was when this draft was planned against it.',
  changed: 'The task changed after this draft was planned against it. Review the draft against the task as it is now; it is not rebound automatically.',
  removed: 'The task was removed from the case. The draft is kept for the record and can be read, exported or removed, but no longer edited.',
});
const taskContext = (item) => { const data = JSON.parse(item.data_json); return { item_id: item.id, title: data.title ?? null, status: item.status ?? null, data }; };
const taskFingerprint = (ctx) => fingerprint({ status: ctx.status, data: ctx.data });
function taskStatus(stored, current) {
  if (!current) return { status: 'removed', note: TASK_NOTE.removed, current_title: null, differences: null };
  const now = taskContext(current);
  if (!stored) return { status: 'changed', note: TASK_NOTE.changed, current_title: now.title, differences: ['task_context_not_recorded'] };
  if (taskFingerprint(now) === stored.fp) return { status: 'unchanged', note: TASK_NOTE.unchanged, current_title: now.title, differences: [] };
  const keys = [...new Set([...Object.keys(stored.ctx.data), ...Object.keys(now.data)])];
  const differences = [...(stored.ctx.status !== now.status ? ['status'] : []), ...keys.filter((k) => JSON.stringify(stored.ctx.data[k] ?? null) !== JSON.stringify(now.data[k] ?? null))];
  return { status: 'changed', note: TASK_NOTE.changed, current_title: now.title, differences };
}

// The frozen reference and its fingerprint (the reference without the build time).
const refFingerprint = (ref) => { const { snapshot_built_at: _ignored, ...rest } = ref; return fingerprint(rest); };

// Suggested defaults: what the source did, each with where it comes from. None is a threshold or a recommendation.
export function suggestions(ref) {
  const prov = (fields) => ({ source: 'benchmark-result', result_id: ref.result_id, fields });
  const out = [
    { field: 'measure', value: `${ref.metric}${ref.measure_kind ? ` (${ref.measure_kind.replace(/_/g, ' ')})` : ''}`, provenance: prov(['metric', 'measure_kind']), note: 'How the source measured. Your trial may need a different measure; progress is not completion and preference is not success.' },
    { field: 'direction', value: ref.direction, provenance: prov(['direction']), note: 'The direction the source treats as better.' },
    { field: 'task_scope', value: ref.task_scope ?? ref.task, provenance: prov(['task', 'task_scope']), note: 'The source task. It is not your task; record how yours differs.' },
  ];
  if (ref.n_evals != null) out.push({ field: 'source_evaluations', value: ref.n_evals, provenance: prov(['n_evals']), note: 'Evaluations in the source. Not a recommended sample size for your trial.' });
  const v = ref.context?.verification;
  if (v) {
    const vp = { source: 'benchmark-verification', result_id: ref.result_id, verification_id: v.id, fields: ['assessor', 'attempt_policy', 'retry_budget', 'metric_denominator'] };
    const cell = (f) => (f.basis === 'source_stated' ? f.value : `not established (${f.missing_reason})`);
    out.push({ field: 'source_verification', value: { assessor: cell(v.fields.assessor), attempt_policy: cell(v.fields.attempt_policy), retry_budget: cell(v.fields.retry_budget), metric_denominator: cell(v.fields.metric_denominator) }, provenance: vp, note: 'How the source decided outcomes. Not a threshold: a value counted after retries is not a first-attempt rate, and a self-declared outcome is not an independent check.' });
  }
  if (ref.factors) {
    const stated = Object.entries(ref.factors).filter(([, f]) => f.basis === 'source_stated').map(([k, f]) => `${k}: ${f.value}`);
    const unknown = Object.entries(ref.factors).filter(([, f]) => f.basis === 'not_established').map(([k]) => k);
    out.push({ field: 'conditions_to_record', value: { stated, not_established: unknown }, provenance: { ...prov(['configuration_id']), configuration_id: ref.configuration_id }, note: 'Conditions the source states, and those it does not establish. Record your own for each.' });
  }
  return out;
}

async function currentSnapshot(fetchPublic) {
  try { return fetchPublic ? await readEvaluations(fetchPublic) : null; } catch { return null; }
}
export function evidenceStatus(stored, snapshot) {
  if (!snapshot) return { status: 'unavailable', note: STATUS_NOTE.unavailable, current: null, differences: null };
  const now = evidenceReference(snapshot, stored.result_id);
  if (!now) return { status: 'withdrawn', note: STATUS_NOTE.withdrawn, current: null, differences: null };
  if (refFingerprint(now) === stored.fp) return { status: 'unchanged', note: STATUS_NOTE.unchanged, current: null, differences: [] };
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  // Reported field by field on the frozen context (result.*, protocol.*, configuration.*, comparisons); the flat summary
  // fields of the reference are derived from it.
  const differences = [];
  const was = stored.ref.context ?? {};
  for (const part of ['result', 'protocol', 'configuration', 'operations', 'verification']) {
    const a = was[part] ?? null, b = now.context[part] ?? null;
    if (!a || !b) { if (!same(a, b)) differences.push(part); continue; }
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])]) if (!same(a[k], b[k])) differences.push(`${part}.${k}`);
  }
  if (!same(was.comparisons, now.context.comparisons)) differences.push('comparisons');
  // Derived metrics, metric by metric and input by input (an input's own source change is reported by its path).
  const wasD = new Map((was.derived ?? []).map((d) => [d.id, d]));
  const nowD = new Map((now.context.derived ?? []).map((d) => [d.id, d]));
  for (const id of [...new Set([...wasD.keys(), ...nowD.keys()])]) {
    const a = wasD.get(id), b = nowD.get(id);
    if (!a || !b) { differences.push(`derived.${id}`); continue; }
    const { inputs: ai = [], ...ra } = a;
    const { inputs: bi = [], ...rb } = b;
    for (const k of [...new Set([...Object.keys(ra), ...Object.keys(rb)])]) if (!same(ra[k], rb[k])) differences.push(`derived.${id}.${k}`);
    const ia = new Map(ai.map((x) => [x.id, x])), ib = new Map(bi.map((x) => [x.id, x]));
    for (const rid of [...new Set([...ia.keys(), ...ib.keys()])]) {
      const x = ia.get(rid), y = ib.get(rid);
      if (!x || !y) { differences.push(`derived.${id}.inputs.${rid}`); continue; }
      for (const k of [...new Set([...Object.keys(x), ...Object.keys(y)])]) if (!same(x[k], y[k])) differences.push(`derived.${id}.inputs.${rid}.${k}`);
    }
  }
  return { status: 'changed', note: STATUS_NOTE.changed, current: now, differences };
}

// Read access: the owner's session, or a key or OAuth connection with planner:read on this case. Write access: the owner's
// session, or an agent with the explicit planner write scope on this case (read-only keys never write).
async function caseFor(db, config, account, caseId, mode, now) {
  let row;
  if (mode === 'read') row = await readableCase(db, account, caseId);
  else if (account.kind === 'session' && !account.oauthScopes) row = await findCase(db, caseId, account.accountId);
  else row = await intakeAccess(db, config, account, caseId, 'write', now);
  if (mode !== 'read' && row.archived_at) fail('case_archived', 409);
  await requirePlanner(db, row, now, config);
  return row;
}
const rowsOf = async (db, caseId) => {
  try { return (await db.prepare('SELECT * FROM planner_acceptance_trials WHERE case_id = ? AND deleted_at IS NULL ORDER BY created_at, rowid').bind(caseId).all()).results ?? []; } catch (e) { if (missingTable(e)) throw unavailable(); throw e; }
};
const taskOf = (db, caseId, itemId) => db.prepare("SELECT id, status, data_json FROM planner_items WHERE id = ? AND case_id = ? AND kind = 'task' AND deleted_at IS NULL").bind(itemId, caseId).first();

function view(r, snapshot, tasks) {
  const stored = JSON.parse(r.evidence_json);
  const frozenTask = r.task_json ? JSON.parse(r.task_json) : null;
  const task = taskStatus(frozenTask, tasks.get(r.task_item_id));
  const { meta, fields: data } = splitStored(r.data_json);
  const crit = baseMeta(meta, data, r.created_at);
  return {
    id: r.id,
    task_item_id: r.task_item_id,
    // The task this draft was planned against (frozen), and its status now. Never silently the current title.
    task_title: frozenTask?.ctx.title ?? null,
    task_removed: task.status === 'removed',
    task: { ...task, frozen: frozenTask?.ctx ?? null, frozen_at: frozenTask ? new Date(Number(frozenTask.at) * 1000).toISOString() : null },
    editable: task.status !== 'removed',
    status: 'draft',
    acceptance: { established: false, note: DRAFT_NOTE },
    data,
    open_fields: PLAN_FIELDS.filter((k) => data[k] === undefined),
    criterion: {
      version: crit.version,
      since: iso(crit.since),
      set_by: crit.by ?? null,
      changed: crit.changed ?? [],
      fields: criterionOf(data),
      field_ids: CRITERION_FIELDS,
      legacy_unversioned: !meta && crit.version > 0,
      history: crit.history.map((h) => ({ version: h.version, fields: h.fields, from: iso(h.from), to: iso(h.to), by: h.by ?? null })),
      note: CRITERION_NOTE,
      source: criterionVersusSource(data, stored.ref),
    },
    evidence: { reference: stored.ref, frozen_at: new Date(Number(r.created_at) * 1000).toISOString(), ...evidenceStatus(stored, snapshot) },
    suggestions: suggestions(stored.ref),
    created_by: r.created_by,
    created_at: new Date(Number(r.created_at) * 1000).toISOString(),
    updated_at: new Date(Number(r.updated_at) * 1000).toISOString(),
  };
}

export async function listTrials(db, config, account, caseId, now, { fetchPublic = null } = {}) {
  const row = await caseFor(db, config, account, caseId, 'read', now);
  const rows = await rowsOf(db, row.id);
  const snapshot = rows.length ? await currentSnapshot(fetchPublic) : null;
  const tasks = new Map(((await db.prepare("SELECT id, status, data_json FROM planner_items WHERE case_id = ? AND kind = 'task' AND deleted_at IS NULL").bind(row.id).all()).results ?? []).map((t) => [t.id, t]));
  return { contract: ACCEPTANCE_CONTRACT, case_id: row.id, revision: row.revision, note: DRAFT_NOTE, limits: ACCEPTANCE_LIMITS, fields: FIELD_GUIDE, trials: rows.map((r) => view(r, snapshot, tasks)), evidence: rows.length ? (snapshot ? 'available' : 'unavailable') : 'not_needed' };
}
async function one(db, config, account, caseId, trialId, now, fetchPublic) {
  const list = await listTrials(db, config, account, caseId, now, { fetchPublic });
  const t = list.trials.find((x) => x.id === trialId);
  if (!t) fail('acceptance_trial_not_found', 404);
  return { revision: list.revision, trial: t };
}

const expect = (body) => (Number.isInteger(body?.revision) && body.revision >= 0 ? body.revision : fail('revision_required'));
const actorOf = (account) => (account.kind === 'session' && !account.oauthScopes ? 'owner' : 'agent');

// body: { revision, task_item_id, result_id, data? }. Evidence fields are never accepted from the client.
export async function createTrial(db, config, account, caseId, body, now, { fetchPublic = null } = {}) {
  if (!object(body)) fail('invalid_request');
  const unknown = Object.keys(body).filter((k) => !['revision', 'task_item_id', 'result_id', 'data'].includes(k));
  if (unknown.length) fail('invalid_request', 400, { detail: `unsupported fields: ${unknown.join(', ')}. The evidence reference is resolved by the server from the result id.` });
  const row = await caseFor(db, config, account, caseId, 'write', now);
  const expected = expect(body);
  if (typeof body.task_item_id !== 'string' || !ITEM_ID.test(body.task_item_id)) fail('invalid_task');
  if (typeof body.result_id !== 'string' || !RESULT_ID.test(body.result_id)) fail('invalid_result');
  const fields = body.data === undefined ? {} : validData(body.data);
  const data = { ...fields, _criterion: nextCriterion({ version: 0, since: null, by: null, history: [] }, {}, fields, now, actorOf(account)) };
  // Another case's task answers like a missing one.
  const task = await taskOf(db, row.id, body.task_item_id);
  if (!task) fail('task_not_found', 404);
  const ctx = taskContext(task);
  const frozenTask = JSON.stringify({ ctx, fp: taskFingerprint(ctx), at: now });
  const existing = await rowsOf(db, row.id);
  const dup = existing.find((r) => r.task_item_id === body.task_item_id);
  if (dup) fail('acceptance_trial_exists', 409, { trial_id: dup.id, detail: 'This task already has an acceptance-trial draft. Edit it, or remove it first.' });
  if (existing.length >= ACCEPTANCE_LIMITS.perCase) fail('acceptance_trial_limit_reached', 409);
  const snapshot = await currentSnapshot(fetchPublic);
  if (!snapshot) fail('benchmark_evidence_unavailable', 503, { detail: 'The published evidence cannot be read right now, so no reference can be resolved. Nothing was saved.' });
  const ref = evidenceReference(snapshot, body.result_id);
  if (!ref) fail('result_not_found', 404, { detail: 'No published evaluated-configuration result has this id.' });
  if (row.revision !== expected) throw conflict(row.revision);
  const id = newId('pat');
  try {
    const { revision } = await commit(db, {
      caseId: row.id, accountId: account.accountId, expected, now,
      // No task name, threshold or note in the summary.
      events: [{ kind: 'acceptance_trial_created', summary: `Acceptance-trial draft started from a published benchmark result${actorOf(account) === 'agent' ? ' (agent draft)' : ''}. Not an acceptance.`, itemId: body.task_item_id }],
      statements: ({ guard, args }) => [db.prepare(`INSERT INTO planner_acceptance_trials (id, case_id, task_item_id, result_id, evidence_json, evidence_fp, task_json, data_json, created_by, created_at, updated_at) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${guard}`)
        .bind(id, row.id, body.task_item_id, ref.result_id, JSON.stringify({ result_id: ref.result_id, fp: refFingerprint(ref), ref }), refFingerprint(ref), frozenTask, JSON.stringify(data), actorOf(account), now, now, ...args)],
    });
    return { saved: true, revision, ...(await one(db, config, account, row.id, id, now, fetchPublic)) };
  } catch (e) {
    if (/UNIQUE/i.test(String(e?.message))) fail('acceptance_trial_exists', 409);
    if (missingTable(e)) throw unavailable();
    throw e;
  }
}

// body: { revision, data?, acknowledge_task_change? }: owner fields only (null or "" clears one). A removed task's draft
// cannot be edited. acknowledge_task_change: true refreezes the task context as it is now (an explicit rebind, recorded).
export async function updateTrial(db, config, account, caseId, trialId, body, now, { fetchPublic = null } = {}) {
  if (!TRIAL_ID.test(trialId)) fail('acceptance_trial_not_found', 404);
  if (!object(body) || Object.keys(body).some((k) => !['revision', 'data', 'acknowledge_task_change'].includes(k))) fail('invalid_request', 400, { detail: 'Only revision, data and acknowledge_task_change can be sent. The evidence reference cannot be edited.' });
  if (body.acknowledge_task_change !== undefined && body.acknowledge_task_change !== true) fail('invalid_request', 400, { detail: 'acknowledge_task_change is true or absent.' });
  if (body.data === undefined && !body.acknowledge_task_change) fail('invalid_data', 422);
  const row = await caseFor(db, config, account, caseId, 'write', now);
  const expected = expect(body);
  const r = (await rowsOf(db, row.id)).find((x) => x.id === trialId) ?? fail('acceptance_trial_not_found', 404);
  const task = await taskOf(db, row.id, r.task_item_id);
  if (!task) fail('task_removed', 409, { detail: 'The task of this draft was removed. The draft can be read, exported or removed, but no longer edited. Start a new draft from a current task.' });
  const stored = splitStored(r.data_json);
  const fields = body.data === undefined ? stored.fields : validData(body.data, stored.fields);
  const meta = nextCriterion(baseMeta(stored.meta, stored.fields, r.created_at), stored.fields, fields, now, actorOf(account));
  const data = { ...fields, _criterion: meta };
  let frozenTask = r.task_json;
  if (body.acknowledge_task_change) { const ctx = taskContext(task); frozenTask = JSON.stringify({ ctx, fp: taskFingerprint(ctx), at: now }); }
  if (row.revision !== expected) throw conflict(row.revision);
  const events = [];
  const revised = meta.version !== baseMeta(stored.meta, stored.fields, r.created_at).version;
  if (body.data !== undefined) events.push({ kind: 'acceptance_trial_updated', summary: `Acceptance-trial draft edited${revised ? `; acceptance criterion now version ${meta.version}` : ''}${actorOf(account) === 'agent' ? ' (agent draft)' : ''}.`, itemId: r.task_item_id });
  if (body.acknowledge_task_change) events.push({ kind: 'acceptance_trial_task_acknowledged', summary: `Acceptance-trial draft reviewed against the task as it is now${actorOf(account) === 'agent' ? ' (agent draft)' : ''}.`, itemId: r.task_item_id });
  const { revision } = await commit(db, {
    caseId: row.id, accountId: account.accountId, expected, now, events,
    statements: ({ guard, args }) => [db.prepare(`UPDATE planner_acceptance_trials SET data_json = ?, task_json = ?, updated_at = ? WHERE id = ? AND case_id = ? AND deleted_at IS NULL AND ${guard}`).bind(JSON.stringify(data), frozenTask, now, trialId, row.id, ...args)],
  });
  return { saved: true, revision, ...(await one(db, config, account, row.id, trialId, now, fetchPublic)) };
}

export async function deleteTrial(db, config, account, caseId, trialId, body, now) {
  if (!TRIAL_ID.test(trialId)) fail('acceptance_trial_not_found', 404);
  if (!object(body) || Object.keys(body).some((k) => k !== 'revision')) fail('invalid_request');
  const row = await caseFor(db, config, account, caseId, 'write', now);
  const expected = expect(body);
  const r = (await rowsOf(db, row.id)).find((x) => x.id === trialId) ?? fail('acceptance_trial_not_found', 404);
  if (row.revision !== expected) throw conflict(row.revision);
  const { revision } = await commit(db, {
    caseId: row.id, accountId: account.accountId, expected, now,
    events: [{ kind: 'acceptance_trial_removed', summary: 'Acceptance-trial draft removed.', itemId: r.task_item_id }],
    statements: ({ guard, args }) => [db.prepare(`UPDATE planner_acceptance_trials SET deleted_at = ?, updated_at = ? WHERE id = ? AND case_id = ? AND deleted_at IS NULL AND ${guard}`).bind(now, now, trialId, row.id, ...args)],
  });
  return { saved: true, revision, deleted: trialId };
}

// The private export of a case's drafts (owner session or planner:read): frozen references with their current status.
export async function exportTrials(db, config, account, caseId, now, { fetchPublic = null } = {}) {
  const list = await listTrials(db, config, account, caseId, now, { fetchPublic });
  return { schema_version: ACCEPTANCE_CONTRACT, exported_at: new Date(now * 1000).toISOString(), ...list };
}
