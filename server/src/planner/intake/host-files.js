import { HttpError } from '../../http.js';
import { sha256Hex, toHex } from '../../crypto.js';
import { INTAKE_LIMITS, intakeAccess, beginMedia, finishMedia } from './service.js';

const fail=(code,status=422)=>{throw new HttpError(status,code);};
// Regional storage account observed in ChatGPT's native fileParams handoff (4 Dec 2026).
// Pin the account exactly: other Azure tenants can register similar-looking account names.
const OPENAI_BLOB_FILE_HOSTS=new Set(['oaisdmntprdenmarkeast.blob.core.windows.net']);
const trustedFileHost=host=>host==='oaiusercontent.com'||host.endsWith('.oaiusercontent.com')||host==='files.openai.com'||OPENAI_BLOB_FILE_HOSTS.has(host);
// Only the host's file service. User URLs, redirects and credentials never reach this fetch.
function fileUrl(value){
  // Report only the source origin shape, never a signed path/query or user information.
  // This lets a host integration diagnose an unsupported native file source safely.
  let u;try{u=new URL(value);}catch{const e=new HttpError(422,'unsupported_file_host');e.body={file_source:{reason:'invalid_url',scheme:null,hostname:null}};throw e;}
  const reason=u.protocol!=='https:'?'unsupported_protocol':u.username||u.password?'credentials':u.hash?'fragment':u.port?'port':!trustedFileHost(u.hostname)?'hostname':null;
  if(reason){const e=new HttpError(422,'unsupported_file_host');e.body={file_source:{reason,scheme:u.protocol.slice(0,-1).slice(0,32),hostname:u.hostname.slice(0,253)||null}};throw e;}
  return u.href;
}
function mediaType(b){
  const at=(s,n=0)=>[...s].every((c,i)=>b[n+i]===c.charCodeAt(0));
  if(b[0]===137&&at('PNG\r\n\x1a\n',1))return ['image/png','png'];
  if(b[0]===255&&b[1]===216&&b[2]===255)return ['image/jpeg','jpg'];
  if(at('RIFF')&&at('WEBP',8))return ['image/webp','webp'];
  if(b[0]===26&&b[1]===69&&b[2]===223&&b[3]===163)return ['video/webm','webm'];
  if(at('ftyp',4))return at('qt  ',8)?['video/quicktime','mov']:['video/mp4','mp4'];
  fail('unsupported_media_content');
}
async function download(url,fetchFile){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  let reader;
  try{
    const response=await fetchFile(url,{redirect:'manual',signal:controller.signal,credentials:'omit',headers:{accept:'image/*, video/*'}});
    if(response.status!==200){await response.body?.cancel().catch(()=>{});fail('file_download_failed');}
    const length=response.headers.get('content-length');
    if(length!==null&&(!/^\d+$/.test(length)||Number(length)>INTAKE_LIMITS.fileBytes)){await response.body?.cancel().catch(()=>{});fail('media_too_large',413);}
    if(!response.body)fail('file_download_failed');
    reader=response.body.getReader();const bytes=new Uint8Array(INTAKE_LIMITS.fileBytes);let size=0;
    for(;;){const {done,value}=await reader.read();if(done)break;if(size+value.length>bytes.length){await reader.cancel().catch(()=>{});fail('media_too_large',413);}bytes.set(value,size);size+=value.length;}
    if(!size)fail('unsupported_media_content');
    return bytes.subarray(0,size);
  }catch(e){if(e instanceof HttpError)throw e;fail('file_download_failed');}
  finally{clearTimeout(timer);reader?.releaseLock();}
}

// Native ChatGPT file input. The transient URL is neither persisted nor returned.
export async function attachHostFile(db,config,account,caseId,body,now,fetchFile=fetch){
  const row=await intakeAccess(db,config,account,caseId,'media',now);
  const {file,operation_id:key,task_ref:task,source_note:note,revision}=body;
  if(!/^[A-Za-z0-9_-]{8,100}$/.test(key)||typeof note!=='string'||!note.trim()||note.trim().length>800||typeof file?.file_id!=='string'||!file.file_id.trim()||file.file_id.length>500)fail('invalid_media');
  if(!await db.prepare("SELECT 1 FROM planner_items WHERE id=? AND case_id=? AND kind='task' AND deleted_at IS NULL").bind(task,caseId).first())fail('unknown_task');
  const source_note=`${note.trim()}\nChatGPT file reference SHA-256 ${await sha256Hex(file.file_id)}`;
  const actor=account.oauthMeter??account.tokenHash??account.accountId;
  const old=await db.prepare('SELECT * FROM planner_media WHERE case_id=? AND operation_id=?').bind(caseId,key).first();
  if(old&&(old.credential_id!==actor||old.task_ref!==task||old.source_note!==source_note||(file.file_name&&old.filename!==file.file_name.trim())||(file.mime_type&&old.mime!==file.mime_type)))fail('operation_id_reused',409);
  const result=m=>({media_id:m.id,filename:m.filename,mime:m.mime,bytes:m.bytes,sha256:m.sha256});
  // Replays still recheck access/task. A renewed or expired signed URL does not change file identity.
  if(old?.status==='complete')return {...result(old),saved:true,replayed:true,revision:row.revision};
  if(!Number.isInteger(revision)||revision!==row.revision)throw new HttpError(409,'revision_conflict');
  let bytes=await download(fileUrl(file.download_url),fetchFile);const [detected,extension]=mediaType(bytes);
  const mime=file.mime_type??detected;
  if(mime!==detected&&!(detected==='video/mp4'&&mime==='video/quicktime'))fail('media_content_mismatch');
  const sha256=toHex(await crypto.subtle.digest('SHA-256',bytes));
  const metadata={operation_id:key,filename:file.file_name??`chat-attachment.${extension}`,mime,bytes:bytes.length,sha256,task_ref:task,source_note};
  const media=await beginMedia(db,config,account,caseId,metadata,now);
  // 32 chunks per statement: <=66 bindings and <=1 MiB binary, even at the 20 MiB boundary.
  // Completion rechecks every byte/hash; INSERT OR IGNORE cannot silently replace a conflicting chunk.
  const chunks=Math.ceil(bytes.length/INTAKE_LIMITS.chunkBytes);
  const statements=[];
  for(let start=0;start<chunks;start+=32){
    const n=Math.min(32,chunks-start),args=[];
    for(let i=0;i<n;i++){const seq=start+i;args.push(seq,bytes.slice(seq*INTAKE_LIMITS.chunkBytes,(seq+1)*INTAKE_LIMITS.chunkBytes));}
    args.push(media.media_id,media.media_id);
    statements.push(db.prepare(`WITH c(seq,data) AS (VALUES ${Array.from({length:n},()=> '(?,?)').join(',')}) INSERT OR IGNORE INTO planner_media_chunks(media_id,seq,data) SELECT ?,c.seq,c.data FROM c WHERE EXISTS(SELECT 1 FROM planner_media WHERE id=? AND status='uploading')`).bind(...args));
    // D1 expands BLOB bindings into number arrays. Never retain all of a large video's expanded writes.
    if(statements.length===2||start+32>=chunks){await db.batch(statements);statements.length=0;}
  }
  bytes=null;
  return {...result({...metadata,id:media.media_id}),...await finishMedia(db,config,account,caseId,{media_id:media.media_id,revision},now)};
}
