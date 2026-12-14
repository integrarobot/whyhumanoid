import { HttpError } from '../../http.js';
import { newId } from '../../crypto.js';
import { commit } from '../service.js';
import { validateMedia, validateObservation, capacityScenario, VISION_LIMITS as L } from './model.js';
import { isPhysics, physicsSnapshot, stable } from '../physics/model.js';
import { PHYSICS_CATALOGUE } from '../physics/catalogue.js';

export async function evidenceRecords(db, caseId) {
  const records = (await db.prepare('SELECT * FROM planner_vision_records WHERE case_id = ? AND deleted_at IS NULL ORDER BY created_at, id').bind(caseId).all()).results.map(r => ({ id: r.id, kind: r.kind, data: JSON.parse(r.data_json), created_at: r.created_at, updated_at: r.updated_at }));
  const physical = records.some(r=>isPhysics(r.data));
  const items = physical ? (await db.prepare("SELECT id, kind, status, data_json FROM planner_items WHERE case_id = ? AND kind IN ('task','option') AND deleted_at IS NULL ORDER BY id").bind(caseId).all()).results.map(r=>({id:r.id,kind:r.kind,status:r.status,data:JSON.parse(r.data_json)})) : [];
  for(const record of records.filter(r=>r.kind==='scenario')){
    if(isPhysics(record.data)){record.source_changed=stable(physicsSnapshot(records,items,record.data.inputs))!==stable(record.data.source_snapshot);record.runtime_changed=record.data.runtime_revision!==PHYSICS_CATALOGUE.runtime_revision;continue;}
    const intervals=records.filter(r=>r.kind==='observation'&&r.data.media_ref===record.data.inputs.media_ref&&r.data.type==='cycle'&&r.data.status==='reviewed'&&r.data.basis==='manual_observation').sort((a,b)=>a.data.start_s-b.data.start_s).map(r=>({id:r.id,start_s:r.data.start_s,end_s:r.data.end_s,review_note:r.data.review_note}));
    record.source_changed=JSON.stringify(intervals)!==JSON.stringify(record.data.sample?.reviewed_intervals??[]);
  }
  return records;
}
export async function saveEvidence(db, account, row, body, now) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'invalid_request');
  if (!Number.isInteger(body.revision) || body.revision < 0) throw new HttpError(400, 'revision_required');
  const records = await evidenceRecords(db, row.id);
  const old = body.id ? records.find(r => r.id === body.id) : null;
  if (body.id && !old) throw new HttpError(404, 'evidence_not_found');
  if (!old && records.length >= L.records) throw new HttpError(409, 'evidence_limit_reached');
  const kind = old?.kind ?? body.kind;
  let data;
  if (kind === 'media') {
    if (old) throw new HttpError(409, 'source_immutable');
    data = validateMedia(body.data);
    if (!await db.prepare("SELECT id FROM planner_items WHERE id = ? AND case_id = ? AND kind = 'task' AND deleted_at IS NULL").bind(data.task_ref, row.id).first()) throw new HttpError(422, 'unknown_task');
  } else if (kind === 'observation') {
    const m = records.find(r => r.id === body.data?.media_ref && r.kind === 'media');
    data = validateObservation(body.data, m?.data);
    if (data.basis === 'computer_vision' && !await db.prepare("SELECT id FROM planner_items WHERE id = ? AND case_id = ? AND kind = 'task' AND deleted_at IS NULL").bind(data.task_ref, row.id).first()) throw new HttpError(422, 'unknown_task');
    // Review updates preserve the submitted AI interpretation, timestamps, provenance and source. Correct by
    // rejecting and adding a new manual observation, rather than silently rewriting what the model said.
    if (old) {
      const { status, review_note, ...a } = old.data, { status: s, review_note: n, ...b } = data;
      if (JSON.stringify(a) !== JSON.stringify(b)) throw new HttpError(409, 'observation_immutable');
    }
  } else if (kind === 'scenario') {
    if (old) throw new HttpError(409, 'scenario_immutable');
    data = capacityScenario(records, body.data ?? {});
    data.case_revision = body.revision;
    data.computed_at = new Date(now * 1000).toISOString();
  } else throw new HttpError(400, 'unknown_evidence_kind');
  const id = old?.id ?? newId('pev');
  const { revision } = await commit(db, { caseId: row.id, accountId: account.accountId, expected: body.revision, now,
    statements: ({ guard, args }) => [old
      ? db.prepare(`UPDATE planner_vision_records SET data_json = ?, updated_at = ? WHERE id = ? AND case_id = ? AND ${guard}`).bind(JSON.stringify(data), now, id, row.id, ...args)
      : db.prepare(`INSERT INTO planner_vision_records (id, case_id, kind, data_json, created_at, updated_at) SELECT ?, ?, ?, ?, ?, ? WHERE ${guard}`).bind(id, row.id, kind, JSON.stringify(data), now, now, ...args)],
    events: [{ kind: 'operation_evidence_saved', summary: `${old ? 'Reviewed' : 'Added'} operation ${kind}: ${data.title ?? 'capacity scenario'}` }],
  });
  return { saved: true, revision, record: { id, kind, data, created_at: old?.created_at ?? now, updated_at: now } };
}

export async function removeSource(db, account, row, body, now) {
  if (!Number.isInteger(body?.revision) || body.revision < 0) throw new HttpError(400, 'revision_required');
  const records = await evidenceRecords(db, row.id), source = records.find(r => r.id === body.id && r.kind === 'media');
  if (!source) throw new HttpError(404, 'evidence_not_found');
  const ids = records.filter(r => r.id === source.id || r.data.media_ref === source.id || r.data.inputs?.media_ref === source.id).map(r => r.id);
  const {revision} = await commit(db,{caseId:row.id,accountId:account.accountId,expected:body.revision,now,
    statements:({guard,args})=>ids.map(id=>db.prepare(`DELETE FROM planner_vision_records WHERE id = ? AND case_id = ? AND ${guard}`).bind(id,row.id,...args)),
    events:[{kind:'operation_source_removed',summary:'Removed an operation source and its observations and capacity scenarios'}],
  });
  return {saved:true,revision,removed:ids};
}
