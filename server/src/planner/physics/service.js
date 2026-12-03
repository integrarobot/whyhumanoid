import { HttpError } from '../../http.js';
import { newId, sha256Hex } from '../../crypto.js';
import { commit, writeItem } from '../service.js';
import { evidenceRecords } from '../vision/service.js';
import { preparePhysics, recordPhysics, pilotBrief, stable, isPhysics, physicsSnapshot } from './model.js';

export async function physicsItems(db, caseId) {
  return (await db.prepare("SELECT id, kind, status, data_json FROM planner_items WHERE case_id = ? AND kind IN ('task','option') AND deleted_at IS NULL ORDER BY id").bind(caseId).all()).results.map(r => ({ id: r.id, kind: r.kind, status: r.status, data: JSON.parse(r.data_json) }));
}
function revision(row, body) {
  if (!Number.isInteger(body?.revision)) throw new HttpError(400, 'revision_required');
  if (row.archived_at) throw new HttpError(409, 'case_archived');
  if (body.revision !== row.revision) throw Object.assign(new HttpError(409, 'revision_conflict'), { body: { revision: row.revision } });
}
export async function prepareComparison(db, row, body) {
  revision(row, body);
  const plan = preparePhysics(await evidenceRecords(db, row.id), await physicsItems(db, row.id), body.plan);
  return { case_id: row.id, case_revision: row.revision, execution_id: newId('px'), plan, plan_hash: await sha256Hex(stable(plan)) };
}
export async function saveComparison(db, account, row, body, now) {
  if (!Number.isInteger(body?.revision)) throw new HttpError(400, 'revision_required');
  if (row.archived_at) throw new HttpError(409, 'case_archived');
  const prior = (await evidenceRecords(db,row.id)).find(r=>isPhysics(r.data)&&r.data.execution_id===body.execution_id);
  if (prior) {
    const fingerprint=await sha256Hex(stable({plan:body.plan,plan_hash:body.plan_hash,runs:body.runs}));
    if (fingerprint!==prior.data.request_fingerprint) throw new HttpError(409,'physics_execution_changed');
    return {saved:true,already:true,revision:row.revision,record:prior};
  }
  const data = await evaluateComparison(db, row, body);
  const records = await evidenceRecords(db, row.id);
  if (records.length >= 200 || records.filter(r => isPhysics(r.data)).length >= 8) throw new HttpError(409, 'physics_comparison_limit');
  data.case_revision = row.revision; data.computed_at = new Date(now * 1000).toISOString();
  if (new TextEncoder().encode(JSON.stringify(data)).length > 120000) throw new HttpError(413, 'physics_result_too_large');
  const id = newId('pev');
  const { revision: savedRevision } = await commit(db, { caseId: row.id, accountId: account.accountId, expected: body.revision, now,
    statements: ({ guard, args }) => [db.prepare("INSERT INTO planner_vision_records (id, case_id, kind, data_json, created_at, updated_at) SELECT ?, ?, 'scenario', ?, ?, ? WHERE " + guard).bind(id, row.id, JSON.stringify(data), now, now, ...args)],
    events: [{ kind: 'operation_physics_saved', summary: 'Recorded physical comparison: ' + data.inputs.title }],
  });
  return { saved: true, revision: savedRevision, record: { id, kind: 'scenario', data, created_at: now, updated_at: now } };
}
export async function evaluateComparison(db, row, body) {
  if (!/^px_[A-Za-z0-9_-]{6,64}$/.test(body?.execution_id??'')) throw new HttpError(422,'physics_execution_id_required');
  const prepared = await prepareComparison(db, row, body);
  if (body.plan_hash !== prepared.plan_hash) throw new HttpError(409, 'physics_plan_changed');
  const data = recordPhysics(prepared.plan, body.runs);
  data.plan_hash = prepared.plan_hash;
  data.execution_id=body.execution_id;
  data.request_fingerprint=await sha256Hex(stable({plan:body.plan,plan_hash:body.plan_hash,runs:body.runs}));
  return data;
}
export async function comparisonPilot(db, account, row, body, now, config, preview = false) {
  revision(row, body);
  const records = await evidenceRecords(db, row.id), r = records.find(r => r.id === body.comparison_ref && isPhysics(r.data));
  if (!r) throw new HttpError(404, 'physics_comparison_not_found');
  if (r.runtime_changed) throw new HttpError(409, 'physics_runtime_changed');
  if (stable(physicsSnapshot(records, await physicsItems(db, row.id), r.data.inputs)) !== stable(r.data.source_snapshot)) throw new HttpError(409, 'physics_evidence_changed');
  if (!r.data.results.some(r => r.metrics)) throw new HttpError(422, 'physics_no_completed_run');
  const existing = await db.prepare("SELECT id FROM planner_items WHERE case_id = ? AND kind = 'pilot' AND deleted_at IS NULL").bind(row.id).first();
  const draft = pilotBrief(r.data);
  draft.scope += ` Recorded comparison: ${r.id}.`;
  if (preview) return { draft, comparison_ref: r.id, existing_pilot: Boolean(existing) };
  if (existing) throw new HttpError(409, 'pilot_already_exists');
  // The explicit action creates a planned pilot. It never accepts a requirement or selects a solution.
  return writeItem(db, account, row.id, null, { revision: body.revision, kind: 'pilot', status: 'draft', data: draft }, now, { config });
}
