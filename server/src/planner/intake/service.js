import { HttpError } from '../../http.js';
import { newId, sha256Hex } from '../../crypto.js';
import { commit, conflict, findCase, validateContext, economicsCheck } from '../service.js';
import { requirePlanner } from '../export.js';
import { KINDS, validateItem, validDate, MAX_ITEMS_PER_CASE, splitManaged, withManaged } from '../model.js';

export const INTAKE_LIMITS = Object.freeze({ items:20, files:12, fileBytes:20*1024*1024, caseBytes:64*1024*1024, accountBytes:128*1024*1024, serviceBytes:512*1024*1024, chunkBytes:32768 });
const fail = (code, status=400) => { throw new HttpError(status, code); };
export const intakeEnabled = config => config?.plannerIntakeEnabled === true;
const object = v => v && typeof v === 'object' && !Array.isArray(v);
const clean = (v, max=200) => typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : fail('invalid_text');
const operation = v => typeof v === 'string' && /^[A-Za-z0-9_-]{8,100}$/.test(v) ? v : fail('invalid_operation_id');
const revision = v => Number.isInteger(v) && v >= 0 ? v : fail('revision_required');
const canon = v => Array.isArray(v) ? v.map(canon) : object(v) ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])) : v;
const hash = v => sha256Hex(JSON.stringify(canon(v)));
export async function intakeAccess(db,config,account,caseId,scope,now) {
  if(account.oauthScopes && (account.oauthCase!==caseId || !account.oauthScopes.includes('planner:'+scope))) fail('planner_scope_required',403);
  if (!intakeEnabled(config)) fail('planner_intake_unavailable',503);
  const row=await findCase(db,caseId,account.accountId);
  if(row.archived_at) fail('case_archived',409);
  await requirePlanner(db,row,now,config);
  if(account.kind !== 'session') {
    const g=await db.prepare('SELECT g.id FROM planner_grants g JOIN planner_agent_scopes s ON s.grant_id=g.id WHERE g.case_id=? AND g.account_id=? AND g.credential_id=? AND g.revoked_at IS NULL AND s.scope=?').bind(caseId,account.accountId,account.tokenHash,scope).first();
    if(!g) fail('planner_scope_required',403);
  }
  return row;
}
export async function mediaList(db,caseId) {
  return (await db.prepare("SELECT id, filename, mime, bytes, sha256, task_ref, source_note, completed_at FROM planner_media WHERE case_id=? AND status='complete' ORDER BY created_at,id").bind(caseId).all()).results;
}
// All changes in one revision-guarded transaction. Retry keys are bound to actor AND canonical payload.
export async function editDraft(db,config,account,caseId,body,now) {
  const row=await intakeAccess(db,config,account,caseId,'write',now);
  if(!object(body)||Object.keys(body).some(k=>!['revision','operation_id','source_note','context','items'].includes(k))) fail('invalid_patch');
  const key=operation(body.operation_id), expected=revision(body.revision), source=clean(body.source_note,1000);
  const actor=account.oauthMeter ?? account.tokenHash ?? account.accountId, digest=await hash(body);
  const replay=async()=>{
    const old=await db.prepare('SELECT * FROM planner_intake_ops WHERE case_id=? AND operation_id=?').bind(caseId,key).first();
    if(!old) return null;
    if(old.credential_id!==actor || old.request_hash!==digest) fail('operation_id_reused',409);
    return {...JSON.parse(old.result_json),replayed:true};
  };
  const previous=await replay(); if(previous) return previous;
  if(row.revision!==expected) throw conflict(row.revision);
  if(body.context!==undefined && !object(body.context)) fail('invalid_context');
  const context={...JSON.parse(row.context_json),...(body.context??{})};
  for(const [k,v] of Object.entries(context)) if(v===null||v==='') delete context[k];
  const checked=validateContext(context);
  if(checked.error) throw Object.assign(new HttpError(422,'invalid_context'),{body:{problems:checked.problems}});
  const raw=body.items??[];
  if(!Array.isArray(raw)||raw.length>INTAKE_LIMITS.items||(!raw.length&&!body.context)) fail('invalid_items');
  const current=(await db.prepare('SELECT * FROM planner_items WHERE case_id=? AND deleted_at IS NULL').bind(caseId).all()).results;
  const ids=new Map(), seen=new Set(), mapped=raw.map(x=>{
    if(!object(x)||Object.keys(x).some(k=>!['id','client_id','kind','data','due_on'].includes(k))) fail('invalid_item');
    const existing=x.id?current.find(i=>i.id===x.id):null;
    if(x.id&&!existing) fail('item_not_found',404);
    const id=existing?.id??newId('itm');
    if(seen.has(id)) fail('duplicate_item');seen.add(id);
    if(x.client_id){ if(!/^[A-Za-z0-9_-]{1,60}$/.test(x.client_id)||ids.has(x.client_id)) fail('invalid_client_id');ids.set(x.client_id,id); }
    const kind=existing?.kind??x.kind;
    // Draft editing cannot manufacture an acceptance, completed action or a dated client decision.
    if(!KINDS[kind]||kind==='decision') fail('draft_kind_required');
    return {raw:x,id,kind,existing};
  });
  if(current.length+mapped.filter(x=>!x.existing).length>MAX_ITEMS_PER_CASE) fail('item_limit_reached',409);
  const universe=new Map([...current.map(i=>[i.id,i.kind]),...mapped.map(i=>[i.id,i.kind])]);
  for(const m of mapped){
    const spec=KINDS[m.kind];
    if(spec.single && !m.existing && (current.some(x=>x.kind===m.kind)||mapped.some(x=>x!==m&&x.kind===m.kind))) fail(m.kind+'_exists',409);
    if(!object(m.raw.data)) fail('invalid_data',422);
    const [prev,managed]=m.existing?splitManaged(JSON.parse(m.existing.data_json)):[{},undefined];const data={...prev,...m.raw.data};m.managed=managed;
    for(const f of spec.fields.filter(f=>f.kind==='ref')){
      if(typeof data[f.id]==='string'&&data[f.id].startsWith('@')) data[f.id]=ids.get(data[f.id].slice(1))??fail('unknown_reference',422);
      if(data[f.id] && (universe.get(data[f.id])!==f.refKind||data[f.id]===m.id)) fail('unknown_reference',422);
    }
    if(m.kind==='pilot' && data.progress!==undefined) fail('declared_progress_requires_owner',422);
    const v=validateItem(m.kind,data,{economics:economicsCheck});
    if(v.error) throw Object.assign(new HttpError(422,'invalid_data'),{body:{problems:v.problems}});
    m.data=withManaged(v.data,m.managed);m.due=m.raw.due_on===undefined?m.existing?.due_on??null:m.raw.due_on;
    if(m.due!==null&&(!spec.dated||!validDate(m.due))) fail('invalid_due_on',422);
  }
  const result={saved:true,revision:expected+1,items:mapped.map(m=>({id:m.id,client_id:m.raw.client_id??null,kind:m.kind})),source_note:source};
  try { await commit(db,{caseId,accountId:account.accountId,expected,now,
    events:[{kind:'agent_draft_saved',summary:`Draft prepared: ${mapped.length} records; ${body.context?'context; ':''}${source}`}],
    statements:({guard,args})=>[
      db.prepare(`UPDATE planner_cases SET context_json=?,context_updated_at=? WHERE id=? AND ${guard}`).bind(JSON.stringify(checked.context),now,caseId,...args),
      ...mapped.map((m,i)=>m.existing?
        db.prepare(`UPDATE planner_items SET data_json=?,due_on=?,updated_at=?,status=? WHERE id=? AND case_id=? AND ${guard}`).bind(JSON.stringify(m.data),m.due,now,KINDS[m.kind].defaultStatus,m.id,caseId,...args):
        db.prepare(`INSERT INTO planner_items (id,case_id,kind,data_json,status,due_on,position,origin,created_at,updated_at) SELECT ?,?,?,?,?,?,?,'owner',?,? WHERE ${guard}`).bind(m.id,caseId,m.kind,JSON.stringify(m.data),KINDS[m.kind].defaultStatus,m.due,current.length+i+1,now,now,...args)),
      db.prepare(`INSERT INTO planner_intake_ops (case_id,operation_id,credential_id,request_hash,result_json,source_note,created_at) SELECT ?,?,?,?,?,?,? WHERE ${guard}`).bind(caseId,key,actor,digest,JSON.stringify(result),source,now,...args),
    ]});
  }catch(e){if(e.status===409){const r=await replay();if(r)return r;}throw e;}
  return result;
}

const MIMES=['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime'];
export async function beginMedia(db,config,account,caseId,body,now){
  await intakeAccess(db,config,account,caseId,'media',now);
  if(!object(body)||Object.keys(body).some(k=>!['operation_id','filename','mime','bytes','sha256','task_ref','source_note'].includes(k))) fail('invalid_media');
  const key=operation(body.operation_id),data={filename:clean(body.filename),mime:body.mime,bytes:body.bytes,sha256:body.sha256,task_ref:clean(body.task_ref),source_note:clean(body.source_note,1000)};
  if(!MIMES.includes(data.mime)||!Number.isInteger(data.bytes)||data.bytes<1||data.bytes>INTAKE_LIMITS.fileBytes||!(/^[a-f0-9]{64}$/.test(data.sha256))) fail('invalid_media',422);
  if(!await db.prepare("SELECT 1 FROM planner_items WHERE id=? AND case_id=? AND kind='task' AND deleted_at IS NULL").bind(data.task_ref,caseId).first()) fail('unknown_task',422);
  const actor=account.oauthMeter??account.tokenHash??account.accountId;
  const old=await db.prepare('SELECT * FROM planner_media WHERE case_id=? AND operation_id=?').bind(caseId,key).first();
  if(old){if(old.credential_id!==actor||Object.entries(data).some(([k,v])=>old[k]!==v)) fail('operation_id_reused',409);return {media_id:old.id,status:old.status,chunk_bytes:INTAKE_LIMITS.chunkBytes,replayed:true};}
  const id=newId('pm');
  const n=await db.prepare("INSERT OR IGNORE INTO planner_media (id,case_id,operation_id,account_id,credential_id,filename,mime,bytes,sha256,task_ref,source_note,status,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,'uploading',? WHERE (SELECT COUNT(*) FROM planner_media WHERE case_id=?)<? AND COALESCE((SELECT SUM(bytes) FROM planner_media WHERE case_id=?),0)+?<=? AND COALESCE((SELECT SUM(bytes) FROM planner_media WHERE account_id=?),0)+?<=? AND COALESCE((SELECT SUM(bytes) FROM planner_media),0)+?<=?")
    .bind(id,caseId,key,account.accountId,actor,data.filename,data.mime,data.bytes,data.sha256,data.task_ref,data.source_note,now,caseId,INTAKE_LIMITS.files,caseId,data.bytes,INTAKE_LIMITS.caseBytes,account.accountId,data.bytes,INTAKE_LIMITS.accountBytes,data.bytes,INTAKE_LIMITS.serviceBytes).run();
  if(!n.meta.changes) fail('media_quota_or_concurrent_upload',409);
  return {media_id:id,status:'uploading',chunk_bytes:INTAKE_LIMITS.chunkBytes};
}
async function source(db,caseId,id){if(typeof id!=='string'||!/^pm_[A-Za-z0-9_-]{6,64}$/.test(id))fail('invalid_media_id');const m=await db.prepare('SELECT * FROM planner_media WHERE id=? AND case_id=?').bind(id,caseId).first();if(!m)fail('media_not_found',404);return m;}
export async function appendMedia(db,config,account,caseId,body,now){
  await intakeAccess(db,config,account,caseId,'media',now);
  if(!object(body)||Object.keys(body).some(k=>!['media_id','seq','data_base64'].includes(k)))fail('invalid_chunk');
  const m=await source(db,caseId,body.media_id);
  if(m.status!=='uploading') fail('media_complete',409);
  const seq=body.seq, b64=body.data_base64;
  if(!Number.isInteger(seq)||seq<0||seq>=Math.ceil(m.bytes/INTAKE_LIMITS.chunkBytes)||typeof b64!=='string'||b64.length>Math.ceil(INTAKE_LIMITS.chunkBytes/3)*4||!(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(b64))) fail('invalid_chunk');
  let bytes;try{bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));}catch{fail('invalid_chunk');}
  const length=Math.min(INTAKE_LIMITS.chunkBytes,m.bytes-seq*INTAKE_LIMITS.chunkBytes);
  if(bytes.length!==length) fail('invalid_chunk_length',422);
  await db.prepare('INSERT OR IGNORE INTO planner_media_chunks(media_id,seq,data) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM planner_media WHERE id=? AND status=\'uploading\')').bind(m.id,seq,bytes,m.id).run();
  const old=await db.prepare('SELECT data FROM planner_media_chunks WHERE media_id=? AND seq=?').bind(m.id,seq).first();
  if(!old||await hashBytes(new Uint8Array(old.data))!==await hashBytes(bytes)) fail('chunk_conflict',409);
  return {saved:true,media_id:m.id,seq};
}
const hashBytes=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
async function mediaBytes(db,m){
  const count=Math.ceil(m.bytes/INTAKE_LIMITS.chunkBytes);
  const total=await db.prepare('SELECT COUNT(*) AS n,COALESCE(SUM(length(data)),0) AS bytes FROM planner_media_chunks WHERE media_id=?').bind(m.id).first();
  if(total.n!==count||total.bytes!==m.bytes)fail('upload_incomplete',409);
  const bytes=new Uint8Array(m.bytes);let offset=0;
  // Bound each D1 result to 1 MiB of binary rather than retaining every chunk result beside
  // a large video's final buffer.
  for(let start=0;start<count;start+=32){
    const chunks=(await db.prepare('SELECT seq,data FROM planner_media_chunks WHERE media_id=? AND seq>=? AND seq<? ORDER BY seq').bind(m.id,start,start+32).all()).results;
    if(chunks.length!==Math.min(32,count-start)||chunks.some((c,i)=>c.seq!==start+i))fail('upload_incomplete',409);
    for(const c of chunks){const b=new Uint8Array(c.data),expected=Math.min(INTAKE_LIMITS.chunkBytes,m.bytes-offset);if(b.length!==expected)fail('invalid_media',422);bytes.set(b,offset);offset+=b.length;}
  }
  if(offset!==m.bytes)fail('upload_incomplete',409);
  return bytes;
}
function signature(b,mime){
  const at=(s,n=0)=>[...s].every((c,i)=>b[n+i]===c.charCodeAt(0));
  if(mime==='image/png')return b[0]===137&&at('PNG\r\n\x1a\n',1);
  if(mime==='image/jpeg')return b[0]===255&&b[1]===216&&b[2]===255;
  if(mime==='image/webp')return at('RIFF')&&at('WEBP',8);
  if(mime==='video/webm')return b[0]===26&&b[1]===69&&b[2]===223&&b[3]===163;
  return at('ftyp',4);
}
export async function finishMedia(db,config,account,caseId,body,now){
  if(!object(body)||Object.keys(body).some(k=>!['media_id','revision'].includes(k)))fail('invalid_media');
  const row=await intakeAccess(db,config,account,caseId,'media',now),m=await source(db,caseId,body?.media_id);
  if(m.status==='complete')return {saved:true,replayed:true,media_id:m.id,revision:row.revision};
  const expected=revision(body.revision);if(expected!==row.revision)throw conflict(row.revision);
  const bytes=await mediaBytes(db,m);if(await hashBytes(bytes)!==m.sha256||!signature(bytes,m.mime))fail('media_content_mismatch',422);
  await commit(db,{caseId,accountId:account.accountId,expected,now,events:[{kind:'media_attached',summary:`Private media attached: ${m.filename}. ${m.source_note}`}],statements:({guard,args})=>[
    db.prepare(`UPDATE planner_media SET status='complete',completed_at=? WHERE id=? AND status='uploading' AND ${guard}`).bind(now,m.id,...args),
  ]});
  return {saved:true,media_id:m.id,revision:expected+1};
}
export async function readMedia(db,config,account,caseId,id,now){
  await intakeAccess(db,config,account,caseId,'media',now);const m=await source(db,caseId,id);
  if(m.status!=='complete')fail('media_not_found',404);
  return {media:m,bytes:await mediaBytes(db,m)};
}

// A report reviewer may read only files belonging to this request AND present in its frozen submitted revision.
export async function reportMedia(db,config,requestId,mediaId){
  if(!intakeEnabled(config))fail('planner_intake_unavailable',503);
  const req=await db.prepare('SELECT case_id,account_id,submitted_json FROM report_requests WHERE id=? AND submitted_json IS NOT NULL').bind(requestId).first();
  if(!req)fail('media_not_found',404);
  const m=await source(db,req.case_id,mediaId);
  const manifest=JSON.parse(req.submitted_json).uploaded_media_manifest??'';
  if(m.account_id!==req.account_id||m.status!=='complete'||!manifest.split('\n').some(line=>line.startsWith(m.id+' |')&&line.includes('SHA-256 '+m.sha256)))fail('media_not_found',404);
  return {media:m,bytes:await mediaBytes(db,m)};
}
