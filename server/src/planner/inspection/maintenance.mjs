// Trusted maintenance only. No HTTP handler. Bind case IDs from the approved lifecycle.
export async function clean(db,id,{erase=false}={}){
 if(!/^case_[\w-]{6,64}$/.test(id))throw Error('case');
 const when=erase?'':' AND expires<=unixepoch()-86400+60';
 const tickets='SELECT ticket FROM lab_consent WHERE case_id=?'+when;
 const queries=[
 'DELETE FROM lab_dispatch WHERE ticket IN ('+tickets+')',
 'DELETE FROM lab_receipts WHERE ticket IN ('+tickets+')',
 'DELETE FROM lab_consent WHERE case_id=?'+when,
 'DELETE FROM lab_views WHERE case_id=?'+(erase?'':" AND NOT EXISTS(SELECT 1 FROM credentials s WHERE s.token_hash=lab_views.session_hash AND s.revoked_at IS NULL AND s.expires_at>unixepoch())")
 ];
 return db.batch(queries.map(q=>db.prepare(q).bind(id)))
}
