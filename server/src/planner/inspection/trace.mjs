// Test proposal. The caller supplies trusted session identity from authenticate(), never from the POST body.
function requireOk(ok){if(!ok)throw Error('Denied')}
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export async function digest(s){
 return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(v=>v.toString(16).padStart(2,'0')).join('')
}
export function compact(v){
 requireOk(v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).sort().join(',')==='FN,FP,TN,TP,generator,offset,provider,rejected,report,result,seed,tool');
 const {report,generator,provider,seed,tool,result,TP,TN,FP,FN,offset,rejected}=v;
 requireOk(hex(report)&&generator==='ceramic-crossed/2.0'&&['fixture','external-review'].includes(provider));
 requireOk(Number.isInteger(seed)&&seed>0&&seed<=9999&&['S1.fixed','S1.relative','S1.median'].includes(tool));
 requireOk([TP,TN,FP,FN,offset,rejected].every(x=>Number.isInteger(x)&&x>=0&&x<=32)&&offset<=TP);
 const n=TP+TN+FP+FN+rejected;
 requireOk([16,32].includes(n)&&TP+FN<=n/2&&TN+FP<=n/2);
 requireOk(result==='ABSTAIN'||(n===32&&result===(TP===16&&TN===16&&!offset?'PASS':'FAIL')));
 return JSON.stringify({report,generator,provider,seed,tool,result,TP,TN,FP,FN,offset,rejected});
}
const guard=`
 FROM (SELECT ? AS sid,? AS owner,? AS cid,? AS nonce,? AS gid,? AS action,? AS digest,? AS file_id,? AS internal,? AS invited,? AS email) x
 JOIN credentials s ON s.token_hash=x.sid AND s.account_id=x.owner AND s.kind='session'
 JOIN lab_views v ON v.session_hash=x.sid AND v.nonce=x.nonce AND v.case_id=x.cid
 JOIN planner_cases c ON c.id=x.cid AND c.account_id=x.owner
 JOIN planner_grants g ON g.id=x.gid AND g.account_id=x.owner AND g.case_id=x.cid AND g.scope='planner:read'
 JOIN credentials k ON k.token_hash=g.credential_id AND k.account_id=x.owner AND k.kind='api_key'`;
const active=`
 s.revoked_at IS NULL AND s.expires_at>unixepoch() AND k.revoked_at IS NULL AND (k.expires_at IS NULL OR k.expires_at>unixepoch())
 AND g.revoked_at IS NULL AND c.archived_at IS NULL
 AND NOT EXISTS(SELECT 1 FROM planner_releases r WHERE r.case_id=x.cid AND r.status='issued')
 AND (EXISTS(SELECT 1 FROM accounts u WHERE u.id=x.owner AND u.email=x.email AND (x.internal=1 OR (x.invited=1 AND EXISTS(SELECT 1 FROM community_grants cg WHERE cg.account_id=x.owner AND cg.revoked_at IS NULL AND cg.activated_at<=unixepoch() AND cg.expires_at>unixepoch()))))
 OR EXISTS(SELECT 1 FROM entitlements e WHERE e.account_id=x.owner AND e.product='premium' AND e.status='active' AND e.current_period_end>unixepoch())
 OR EXISTS(SELECT 1 FROM planner_entitlements e WHERE e.case_id=x.cid AND e.account_id=x.owner AND e.status='active' AND (e.term_ends_at IS NULL OR e.term_ends_at>unixepoch())))
 AND (x.action IN ('json','js') OR EXISTS(SELECT 1 FROM planner_agent_scopes p WHERE p.grant_id=g.id AND p.scope=CASE WHEN x.action='draft' THEN 'write' ELSE 'media' END))
 AND (x.action!='original' OR EXISTS(SELECT 1 FROM planner_media m WHERE m.id=x.file_id AND m.case_id=x.cid AND m.account_id=x.owner AND m.sha256=x.digest AND m.status='complete'))`;
const match=` JOIN lab_consent a ON a.session_hash=x.sid AND a.account_id=x.owner AND a.case_id=x.cid AND a.nonce=x.nonce AND a.grant_id=x.gid AND a.action=x.action AND a.digest=x.digest AND a.file_id=x.file_id AND a.ticket=?`;
const head='(SELECT COALESCE(MAX(t.trace_seq),0) FROM lab_receipts t WHERE t.case_id=x.cid)';
const flags=a=>[Number(a.internal===true),Number(a.invited===true),a.email||''];
const valid=a=>a.kind==='session'&&hex(a.tokenHash);
export async function openView(db,u,id){
 requireOk(valid(u)&&id.startsWith('case_'));
 const nonce=crypto.randomUUID();
 const query=guard.replace(/ JOIN lab_views [^\n]+/,'');
 const r=await db.prepare(`INSERT INTO lab_views SELECT x.sid,x.cid,x.nonce ${query} WHERE ${active}
 ON CONFLICT(session_hash) DO UPDATE SET nonce=excluded.nonce,case_id=excluded.case_id`)
 .bind(u.tokenHash,u.accountId,id,nonce,u.grantId,'json','','',...flags(u)).run();
 requireOk(r.meta.changes===1);return {view:nonce}
}
// Opaque anchor bound to the authenticated view. A cursor never substitutes for the live ACL.
async function pageCursor(u,id,view,ref){
 const enc=new TextEncoder();
 const key=await crypto.subtle.importKey('raw',enc.encode(u.tokenHash),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const data=enc.encode(JSON.stringify(['inspection-history/1',u.accountId,id,view,u.grantId,ref]));
 const tag=await crypto.subtle.sign('HMAC',key,data);
 return ref+'.'+Array.from(new Uint8Array(tag),x=>x.toString(16).padStart(2,'0')).join('')
}
export async function recent(db,u,{id,view,cursor=null}){
 requireOk(valid(u)&&id.startsWith('case_'));
 const args=[u.tokenHash,u.accountId,id,view,u.grantId,'json','','',...flags(u)];
 // LEFT JOIN gives an empty authorized history a distinct result from denied access.
 const filter=active.replaceAll('x.action','a.action').replaceAll('x.file_id','a.file_id').replaceAll('x.digest','a.digest');
 let anchor='',seek='';
 if(cursor!==null){
  requireOk(typeof cursor==='string'&&/^[0-9a-f]{64}\.[0-9a-f]{64}$/.test(cursor));
  const ref=cursor.slice(0,64);
  requireOk(cursor===await pageCursor(u,id,view,ref));
  args.push(ref);
  anchor=` JOIN lab_consent prev ON prev.ticket=? AND prev.case_id=x.cid AND prev.account_id=x.owner
     AND prev.grant_id=x.gid AND prev.expires>unixepoch()-86400+60 AND ${filter.replaceAll('a.','prev.')}`;
  seek=' AND (a.expires,a.rowid)<(prev.expires,prev.rowid)';
 }
 const {results}=await db.prepare(`SELECT a.ticket AS ref,a.action,a.digest,a.expires,a.withdrawn,
 t.committed,t.trace_seq,t.output,d.started,
 CASE WHEN a.action='draft' AND a.trace_rev<>${head} THEN 1 ELSE 0 END AS obsolete,
 CASE WHEN a.nonce=x.nonce AND a.session_hash=x.sid AND a.case_rev=c.revision AND a.expires>unixepoch() THEN 1 ELSE 0 END AS current
 ${guard} ${anchor}
 LEFT JOIN lab_consent a ON a.case_id=x.cid AND a.account_id=x.owner AND a.grant_id=x.gid
 AND a.expires>unixepoch()-86400+60 AND ${filter} ${seek}
 LEFT JOIN lab_receipts t ON t.ticket=a.ticket LEFT JOIN lab_dispatch d ON d.ticket=a.ticket
 WHERE ${active} ORDER BY a.expires DESC,a.rowid DESC LIMIT 21`).bind(...args).all();
 requireOk(results.length);
 const nextCursor=results.length>20?await pageCursor(u,id,view,results[19].ref):null;
 return {nextCursor,operations:results.slice(0,20).filter(r=>r.ref).map(r=>({
  ref:r.ref,action:r.action,digest:r.digest,at:r.expires-60,consumed:r.committed,
  state:r.committed?'consumed':r.withdrawn?'withdrawn':!r.current?'inactive':r.obsolete?'obsolete':'pending',
  started:r.started,receipt:'unconfirmed',trace:r.trace_seq,summary:r.output?JSON.parse(r.output):null
 }))}
}
// Internal call only, at the response boundary, after verifying the full original.
export async function beginTransfer(db,u,b){
 requireOk(valid(u)&&b.action==='original');
 const r=await db.prepare(`INSERT INTO lab_dispatch SELECT a.ticket,unixepoch() ${guard} ${match}
 JOIN lab_receipts t ON t.ticket=a.ticket WHERE ${active} AND a.case_rev=c.revision AND a.expires>unixepoch()
 AND a.withdrawn IS NULL AND NOT EXISTS(SELECT 1 FROM lab_dispatch d WHERE d.ticket=t.ticket)`)
 .bind(u.tokenHash,u.accountId,b.id,b.view,u.grantId,'original',b.digest,u.mediaId,...flags(u),await digest(b.ticket)).run();
 requireOk(r.meta.changes===1)
}
export async function operate(db,auth,op,b){
 const {tokenHash,accountId,grantId,mediaId}=auth;
 const {id,view,action,ticket}=b;
 requireOk(auth.kind==='session'&&hex(tokenHash)&&hex(b.digest)&&['draft','original','json','js'].includes(action));
 requireOk(typeof id==='string'&&id.startsWith('case_')&&typeof view==='string');
 const file=action==='original'?mediaId:action;
 requireOk(typeof file==='string');
 const args=[tokenHash,accountId,id,view,grantId,action,b.digest,file,...flags(auth)];
 const output=action==='draft'&&['consent','use'].includes(op)?compact(b.output):null;
 if(output)requireOk(await digest(output)===b.digest);
 if(op==='recover'){
  requireOk(action==='draft');
  const r=await db.prepare(`SELECT t.trace_seq,t.output,t.committed,a.case_rev ${guard}
    JOIN lab_consent a ON a.session_hash=x.sid AND a.account_id=x.owner AND a.case_id=x.cid AND a.grant_id=x.gid AND a.digest=x.digest AND a.action='draft'
    JOIN lab_receipts t ON t.ticket=a.ticket WHERE ${active} AND a.expires>unixepoch()-86400+60`).bind(...args).first();
  requireOk(r);return {revision:r.case_rev,trace:r.trace_seq,output:JSON.parse(r.output),digest:b.digest,committed:r.committed,replayed:true}
 }
 if(op==='consent'){
  const token=crypto.randomUUID();
  const prior=b.renew??null;
  requireOk(prior===null||(action==='original'&&hex(prior)));
  const r=await db.prepare(`INSERT INTO lab_consent SELECT ?,x.sid,x.owner,x.cid,x.nonce,x.gid,x.action,x.digest,x.file_id,c.revision,${head},unixepoch()+60,NULL ${guard} WHERE ${active}
   AND (SELECT COUNT(*) FROM lab_consent WHERE case_id=x.cid)<120
   AND (? IS NULL OR EXISTS(SELECT 1 FROM lab_consent prev JOIN lab_receipts pr ON pr.ticket=prev.ticket WHERE prev.ticket=? AND prev.account_id=x.owner AND prev.grant_id=x.gid AND prev.case_id=x.cid AND prev.action=x.action AND prev.file_id=x.file_id AND prev.digest=x.digest AND prev.expires>unixepoch()-86400+60))`).bind(await digest(token),...args,prior,prior).run();
  requireOk(r.meta.changes===1);return {ticket:token}
 }
 requireOk(typeof ticket==='string'&&ticket.length===36);
 const key=await digest(ticket);
 if(op==='withdraw'){
  const r=await db.prepare(`UPDATE lab_consent SET withdrawn=unixepoch() WHERE ticket=? AND session_hash=? AND account_id=? AND case_id=? AND nonce=? AND action=? AND digest=? AND withdrawn IS NULL AND NOT EXISTS(SELECT 1 FROM lab_receipts WHERE ticket=?)`).bind(key,tokenHash,accountId,id,view,action,b.digest,key).run();
  requireOk(r.meta.changes===1);return {withdrawn:true}
 }
 requireOk(op==='use'||op==='receipt');
 // Receipt existence IS consumption. For draft the receipt IS the immutable trace.
 // One guarded statement, no preliminary reservation, no separate write or artificial wait.
 let changed=0;
 if(op==='use'){
  const r=await db.prepare(`INSERT INTO lab_receipts(ticket,case_id,trace_seq,report_id,output,committed)
 SELECT a.ticket,x.cid,CASE WHEN x.action='draft' THEN a.trace_rev+1 END,?,?,unixepoch()
 ${guard} ${match} WHERE ${active} AND a.withdrawn IS NULL AND a.expires>unixepoch()
 AND c.revision=a.case_rev AND (x.action!='draft' OR a.trace_rev=${head})
 AND NOT EXISTS(SELECT 1 FROM lab_receipts t WHERE t.ticket=a.ticket)`).bind(output?b.output.report:null,output,...args,key).run();
  changed=r.meta.changes;
 }
 // Authenticated readback only. Never redeliver original bytes on retry.
 const r=await db.prepare(`SELECT t.trace_seq,t.output,t.committed,a.case_rev ${guard} ${match} JOIN lab_receipts t ON t.ticket=a.ticket WHERE ${active} AND a.expires>unixepoch()-86400+60`).bind(...args,key).first();
 requireOk(r);
 if(action!=='draft'&&op==='use')requireOk(changed===1);
 return {revision:r.case_rev,trace:r.trace_seq,output:r.output?JSON.parse(r.output):null,digest:b.digest,committed:r.committed,replayed:!changed}
}
