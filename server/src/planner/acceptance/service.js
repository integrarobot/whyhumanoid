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
// - private content (thresholds, notes, task names) stays out of event summaries, URLs and public files.
import { HttpError } from '../../http.js';
import { newId } from '../../crypto.js';
import { commit, conflict, findCase, readableCase } from '../service.js';
import { requirePlanner } from '../export.js';
import { intakeAccess } from '../intake/service.js';
import { evidenceReference, readEvaluations } from '../../benchmarks/public.js';
import { fingerprint } from '../../benchmarks/events.js';

export const ACCEPTANCE_CONTRACT = 'whyhumanoid.acceptance-trial-draft/1';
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

// Owner-entered fields. A threshold is the owner's own criterion; nothing here is filled from the source.
const TEXT_FIELDS = { title: 160, objective: 2000, measure: 300, conditions: 4000, stop_criteria: 2000, notes: 4000 };
const COMPARATORS = ['at_least', 'at_most'];
export const DATA_FIELDS = Object.freeze([...Object.keys(TEXT_FIELDS), 'threshold', 'trials_planned']);
function validData(raw, prev = {}) {
  if (!object(raw)) fail('invalid_data', 422);
  const unknown = Object.keys(raw).filter((k) => !DATA_FIELDS.includes(k));
  if (unknown.length) fail('invalid_data', 422, { problems: unknown.map((field) => ({ field, problem: 'unknown_field' })) });
  const out = { ...prev };
  const problems = [];
  for (const [k, v] of Object.entries(raw)) {
    if (v === null || v === '') { delete out[k]; continue; }
    if (Object.hasOwn(TEXT_FIELDS, k)) {
      if (typeof v !== 'string' || v.trim().length > TEXT_FIELDS[k] || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)) problems.push({ field: k, problem: 'text' });
      else out[k] = v.trim();
    } else if (k === 'trials_planned') {
      if (!Number.isInteger(v) || v < 1 || v > 1_000_000) problems.push({ field: k, problem: 'whole_number_1_to_1000000' });
      else out[k] = v;
    } else if (k === 'threshold') {
      if (!object(v) || Object.keys(v).some((x) => !['comparator', 'value', 'unit'].includes(x))) { problems.push({ field: k, problem: 'object_with_comparator_value_unit' }); continue; }
      const t = {};
      if (v.comparator != null) { if (!COMPARATORS.includes(v.comparator)) problems.push({ field: 'threshold.comparator', problem: 'at_least_or_at_most' }); else t.comparator = v.comparator; }
      if (v.value != null) { if (typeof v.value !== 'number' || !Number.isFinite(v.value)) problems.push({ field: 'threshold.value', problem: 'number' }); else t.value = v.value; }
      if (v.unit != null) { if (typeof v.unit !== 'string' || !v.unit.trim() || v.unit.length > 40) problems.push({ field: 'threshold.unit', problem: 'text_up_to_40' }); else t.unit = v.unit.trim(); }
      if (Object.keys(t).length) out[k] = t; else delete out[k];
    }
  }
  if (problems.length) fail('invalid_data', 422, { problems });
  return out;
}

// The frozen reference and its fingerprint (the reference without the build time).
const refFingerprint = (ref) => { const { snapshot_built_at: _ignored, ...rest } = ref; return fingerprint(rest); };
const COMPARED = ['protocol_id', 'protocol', 'configuration_id', 'configuration_label', 'factors', 'model', 'model_configuration', 'task', 'task_scope', 'metric', 'measure_kind', 'value', 'unit', 'n_evals', 'direction', 'comparability_group', 'source_url', 'source_locator', 'result_date', 'date_meaning', 'limitations'];

// Suggested defaults: what the source did, each with where it comes from. None is a threshold or a recommendation.
export function suggestions(ref) {
  const prov = (fields) => ({ source: 'benchmark-result', result_id: ref.result_id, fields });
  const out = [
    { field: 'measure', value: `${ref.metric}${ref.measure_kind ? ` (${ref.measure_kind.replace(/_/g, ' ')})` : ''}`, provenance: prov(['metric', 'measure_kind']), note: 'How the source measured. Your trial may need a different measure; progress is not completion and preference is not success.' },
    { field: 'direction', value: ref.direction, provenance: prov(['direction']), note: 'The direction the source treats as better.' },
    { field: 'task_scope', value: ref.task_scope ?? ref.task, provenance: prov(['task', 'task_scope']), note: 'The source task. It is not your task; record how yours differs.' },
  ];
  if (ref.n_evals != null) out.push({ field: 'source_evaluations', value: ref.n_evals, provenance: prov(['n_evals']), note: 'Evaluations in the source. Not a recommended sample size for your trial.' });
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
  const differences = COMPARED.filter((k) => JSON.stringify(now[k] ?? null) !== JSON.stringify(stored.ref[k] ?? null));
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
const taskOf = (db, caseId, itemId) => db.prepare("SELECT id, data_json FROM planner_items WHERE id = ? AND case_id = ? AND kind = 'task' AND deleted_at IS NULL").bind(itemId, caseId).first();

function view(r, snapshot, tasks) {
  const stored = JSON.parse(r.evidence_json);
  const task = tasks.get(r.task_item_id);
  return {
    id: r.id,
    task_item_id: r.task_item_id,
    task_title: task ? (JSON.parse(task.data_json).title ?? null) : null,
    task_removed: !task,
    status: 'draft',
    acceptance: { established: false, note: DRAFT_NOTE },
    data: JSON.parse(r.data_json),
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
  const tasks = new Map(((await db.prepare("SELECT id, data_json FROM planner_items WHERE case_id = ? AND kind = 'task' AND deleted_at IS NULL").bind(row.id).all()).results ?? []).map((t) => [t.id, t]));
  return { contract: ACCEPTANCE_CONTRACT, case_id: row.id, revision: row.revision, note: DRAFT_NOTE, limits: ACCEPTANCE_LIMITS, trials: rows.map((r) => view(r, snapshot, tasks)), evidence: rows.length ? (snapshot ? 'available' : 'unavailable') : 'not_needed' };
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
  const data = body.data === undefined ? {} : validData(body.data);
  // Another case's task answers like a missing one.
  if (!(await taskOf(db, row.id, body.task_item_id))) fail('task_not_found', 404);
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
      statements: ({ guard, args }) => [db.prepare(`INSERT INTO planner_acceptance_trials (id, case_id, task_item_id, result_id, evidence_json, evidence_fp, data_json, created_by, created_at, updated_at) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${guard}`)
        .bind(id, row.id, body.task_item_id, ref.result_id, JSON.stringify({ result_id: ref.result_id, fp: refFingerprint(ref), ref }), refFingerprint(ref), JSON.stringify(data), actorOf(account), now, now, ...args)],
    });
    return { saved: true, revision, ...(await one(db, config, account, row.id, id, now, fetchPublic)) };
  } catch (e) {
    if (/UNIQUE/i.test(String(e?.message))) fail('acceptance_trial_exists', 409);
    if (missingTable(e)) throw unavailable();
    throw e;
  }
}

// body: { revision, data }: owner fields only (null or "" clears one).
export async function updateTrial(db, config, account, caseId, trialId, body, now, { fetchPublic = null } = {}) {
  if (!TRIAL_ID.test(trialId)) fail('acceptance_trial_not_found', 404);
  if (!object(body) || Object.keys(body).some((k) => !['revision', 'data'].includes(k))) fail('invalid_request', 400, { detail: 'Only revision and data can be sent. The evidence reference cannot be edited.' });
  const row = await caseFor(db, config, account, caseId, 'write', now);
  const expected = expect(body);
  const r = (await rowsOf(db, row.id)).find((x) => x.id === trialId) ?? fail('acceptance_trial_not_found', 404);
  const data = validData(body.data ?? fail('invalid_data', 422), JSON.parse(r.data_json));
  if (row.revision !== expected) throw conflict(row.revision);
  const { revision } = await commit(db, {
    caseId: row.id, accountId: account.accountId, expected, now,
    events: [{ kind: 'acceptance_trial_updated', summary: `Acceptance-trial draft edited${actorOf(account) === 'agent' ? ' (agent draft)' : ''}.`, itemId: r.task_item_id }],
    statements: ({ guard, args }) => [db.prepare(`UPDATE planner_acceptance_trials SET data_json = ?, updated_at = ? WHERE id = ? AND case_id = ? AND deleted_at IS NULL AND ${guard}`).bind(JSON.stringify(data), now, trialId, row.id, ...args)],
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
