import {openView,recent,operate,beginTransfer} from './trace.mjs';
function check(ok){if(!ok)throw Error('Denied')}
export const primary=db=>db.withSession?db.withSession('first-primary'):db;
export async function resolve(db,session,id,rights){
 check(session.kind==='session'&&/^case_[\w-]{6,64}$/.test(id));
 const {results}=await db.prepare(`SELECT g.id FROM planner_grants g JOIN credentials k ON k.token_hash=g.credential_id AND k.account_id=g.account_id
 JOIN planner_cases c ON c.id=g.case_id AND c.account_id=g.account_id
 WHERE g.account_id=? AND g.case_id=? AND g.scope='planner:read' AND g.revoked_at IS NULL AND k.kind='api_key'
 AND k.revoked_at IS NULL AND (k.expires_at IS NULL OR k.expires_at>unixepoch()) LIMIT 2`).bind(session.accountId,id).all();
 check(results.length===1); // ambiguous grants require explicit trusted selection
 const {config,isInternalEmail,invited}=rights;
 return {...session,grantId:results[0].id,internal:isInternalEmail(config,session.email),invited:invited(config,session.email)}
}
export async function handle(db,session,op,b,rights){
 check(rights.config?.plannerIntakeEnabled===true);
 const auth=await resolve(db,session,b.id,rights);
 if(op==='view')return openView(db,auth,b.id);
 if(op==='recent')return recent(db,auth,b);
 if(b.action==='original'){
  const {results}=await db.prepare("SELECT id FROM planner_media WHERE account_id=? AND case_id=? AND sha256=? AND mime='image/png' AND bytes<=1048576 AND status='complete' LIMIT 2").bind(session.accountId,b.id,b.digest).all();
  check(results.length===1);auth.mediaId=results[0].id;
 }
 const receipt=await operate(db,auth,op,b);
 if(op!=='use'||b.action!=='original')return receipt;
 const {bytes}=await rights.readMedia(db,rights.config,session,b.id,auth.mediaId,Math.floor(Date.now()/1000));
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 check(hash===b.digest);
 const response=new Response(bytes,{headers:{'Cache-Control':'private, no-store','Content-Type':'image/png','Content-Disposition':'attachment; filename="original.png"','X-Content-Type-Options':'nosniff'}});
 await beginTransfer(db,auth,b);
 return response
}
