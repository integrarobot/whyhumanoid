// An unmounted review proposal. Identity comes from trusted session authentication.
import { requireOk, InspectionFault } from './errors.mjs';

const hex = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
export async function digest(value) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map(v => v.toString(16).padStart(2, '0')).join('');
}
export function compact(value) {
  requireOk(value && Object.getPrototypeOf(value) === Object.prototype && Object.keys(value).sort().join(',') === 'FN,FP,TN,TP,generator,offset,provider,rejected,report,result,seed,tool');
  const { report, generator, provider, seed, tool, result, TP, TN, FP, FN, offset, rejected } = value;
  requireOk(hex(report) && generator === 'ceramic-crossed/2.0' && ['fixture', 'external-review'].includes(provider));
  requireOk(Number.isInteger(seed) && seed > 0 && seed <= 9999 && ['S1.fixed', 'S1.relative', 'S1.median'].includes(tool));
  requireOk([TP, TN, FP, FN, offset, rejected].every(x => Number.isInteger(x) && x >= 0 && x <= 32) && offset <= TP);
  const n = TP + TN + FP + FN + rejected;
  requireOk([16, 32].includes(n) && TP + FN <= n / 2 && TN + FP <= n / 2);
  requireOk(result === 'ABSTAIN' || (n === 32 && result === (TP === 16 && TN === 16 && !offset ? 'PASS' : 'FAIL')));
  return JSON.stringify({ report, generator, provider, seed, tool, result, TP, TN, FP, FN, offset, rejected });
}

// Renewal keeps the native OAuth meter identity; a new authorization does not.
// Every statement still checks the CURRENT grant, key, session and action scope.
export const connectionSql = "CASE WHEN o.access_hash IS NULL THEN 'grant:' || g.id ELSE 'oauth:' || o.meter_id END";
const identity = `
 FROM (SELECT ? AS sid,? AS owner,? AS cid,? AS nonce,? AS gid,? AS connection_id,? AS action,? AS digest,? AS file_id,? AS internal,? AS invited,? AS email) x
 JOIN credentials s ON s.token_hash=x.sid AND s.account_id=x.owner AND s.kind='session'
 JOIN planner_cases c ON c.id=x.cid AND c.account_id=x.owner
 JOIN planner_grants g ON g.id=x.gid AND g.account_id=x.owner AND g.case_id=x.cid AND g.scope='planner:read'
 JOIN credentials k ON k.token_hash=g.credential_id AND k.account_id=x.owner AND k.kind='api_key'
 LEFT JOIN mcp_oauth_tokens o ON o.access_hash=k.token_hash`;
const guard = identity + `
 JOIN lab_views v ON v.session_hash=x.sid AND v.nonce=x.nonce AND v.case_id=x.cid AND v.connection_id=x.connection_id`;
const active = `
 s.revoked_at IS NULL AND s.expires_at>unixepoch() AND k.revoked_at IS NULL AND (k.expires_at IS NULL OR k.expires_at>unixepoch())
 AND g.revoked_at IS NULL AND c.archived_at IS NULL
 AND x.connection_id=${connectionSql}
 AND (o.access_hash IS NULL OR (o.spent_at IS NULL AND o.grant_id=g.id AND o.case_id=x.cid))
 AND NOT EXISTS(SELECT 1 FROM planner_releases r WHERE r.case_id=x.cid AND r.status='issued')
 AND (EXISTS(SELECT 1 FROM accounts u WHERE u.id=x.owner AND u.email=x.email AND (x.internal=1 OR (x.invited=1 AND EXISTS(SELECT 1 FROM community_grants cg WHERE cg.account_id=x.owner AND cg.revoked_at IS NULL AND cg.activated_at<=unixepoch() AND cg.expires_at>unixepoch()))))
 OR EXISTS(SELECT 1 FROM entitlements e WHERE e.account_id=x.owner AND e.product='premium' AND e.status='active' AND e.current_period_end>unixepoch())
 OR EXISTS(SELECT 1 FROM planner_entitlements e WHERE e.case_id=x.cid AND e.account_id=x.owner AND e.status='active' AND (e.term_ends_at IS NULL OR e.term_ends_at>unixepoch())))
 AND (x.action IN ('json','js') OR EXISTS(SELECT 1 FROM planner_agent_scopes p WHERE p.grant_id=g.id AND p.scope=CASE WHEN x.action='draft' THEN 'write' ELSE 'media' END))
 AND (x.action!='original' OR EXISTS(SELECT 1 FROM planner_media m WHERE m.id=x.file_id AND m.case_id=x.cid AND m.account_id=x.owner AND m.sha256=x.digest AND m.status='complete' AND m.mime='image/png' AND m.bytes BETWEEN 1 AND 1048576))`;
const match = ` JOIN lab_consent a ON a.session_hash=x.sid AND a.account_id=x.owner AND a.case_id=x.cid AND a.nonce=x.nonce AND a.connection_id=x.connection_id AND a.action=x.action AND a.digest=x.digest AND a.file_id=x.file_id AND a.ticket=?`;
const head = '(SELECT COALESCE(MAX(t.trace_seq),0) FROM lab_receipts t WHERE t.case_id=x.cid)';
const flags = u => [Number(u.internal === true), Number(u.invited === true), u.email || ''];
const connectionOf = u => u.connectionId ?? 'grant:' + u.grantId;
const valid = u => u.kind === 'session' && hex(u.tokenHash) && typeof u.grantId === 'string' && typeof connectionOf(u) === 'string';
const argsFor = (u, id, view, action, hash = '', file = '') => [u.tokenHash, u.accountId, id, view, u.grantId, connectionOf(u), action, hash, file, ...flags(u)];

export async function openView(db, auth, id) {
  requireOk(valid(auth) && /^case_[\w-]{6,64}$/.test(id));
  const nonce = crypto.randomUUID();
  // Capture and return the revision/head in the same statement as the view.
  const row = await db.prepare(`INSERT INTO lab_views(session_hash,case_id,nonce,connection_id,case_rev,trace_rev)
 SELECT x.sid,x.cid,x.nonce,x.connection_id,c.revision,${head} ${identity} WHERE ${active}
 ON CONFLICT(session_hash) DO UPDATE SET nonce=excluded.nonce,case_id=excluded.case_id,connection_id=excluded.connection_id,case_rev=excluded.case_rev,trace_rev=excluded.trace_rev
 RETURNING case_rev,trace_rev`).bind(...argsFor(auth, id, nonce, 'json')).first();
  requireOk(row);
  return { view: nonce, revision: row.case_rev, trace: row.trace_rev };
}

async function pageCursor(auth, id, view, ref) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(auth.tokenHash), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const data = encoder.encode(JSON.stringify(['inspection-history/2', auth.accountId, id, view, connectionOf(auth), ref]));
  const tag = await crypto.subtle.sign('HMAC', key, data);
  return ref + '.' + Array.from(new Uint8Array(tag), x => x.toString(16).padStart(2, '0')).join('');
}
export async function recent(db, auth, { id, view, cursor = null }) {
  requireOk(valid(auth) && /^case_[\w-]{6,64}$/.test(id) && typeof view === 'string');
  const args = argsFor(auth, id, view, 'json');
  const filter = active.replaceAll('x.action', 'a.action').replaceAll('x.file_id', 'a.file_id').replaceAll('x.digest', 'a.digest');
  let anchor = '', seek = '';
  if (cursor !== null) {
    requireOk(typeof cursor === 'string' && /^[0-9a-f]{64}\.[0-9a-f]{64}$/.test(cursor));
    const ref = cursor.slice(0, 64);
    requireOk(cursor === await pageCursor(auth, id, view, ref));
    args.push(ref);
    anchor = ` JOIN lab_consent prev ON prev.ticket=? AND prev.case_id=x.cid AND prev.account_id=x.owner
 AND prev.connection_id=x.connection_id AND prev.expires>unixepoch()-86400+60 AND ${filter.replaceAll('a.', 'prev.')}`;
    seek = ' AND (a.expires,a.rowid)<(prev.expires,prev.rowid)';
  }
  const { results } = await db.prepare(`SELECT a.ticket AS ref,a.action,a.digest,a.expires,a.withdrawn,a.renewed_from,
 t.committed,t.trace_seq,t.output,d.started,
 CASE WHEN a.action='draft' AND a.trace_rev<>${head} THEN 1 ELSE 0 END AS obsolete,
 CASE WHEN a.nonce=x.nonce AND a.session_hash=x.sid AND a.case_rev=c.revision AND a.expires>unixepoch() THEN 1 ELSE 0 END AS current
 ${guard} ${anchor}
 LEFT JOIN lab_consent a ON a.case_id=x.cid AND a.account_id=x.owner AND a.connection_id=x.connection_id
 AND a.expires>unixepoch()-86400+60 AND ${filter} ${seek}
 LEFT JOIN lab_receipts t ON t.ticket=a.ticket LEFT JOIN lab_dispatch d ON d.ticket=a.ticket
 WHERE ${active} ORDER BY a.expires DESC,a.rowid DESC LIMIT 21`).bind(...args).all();
  requireOk(results.length);
  const nextCursor = results.length > 20 ? await pageCursor(auth, id, view, results[19].ref) : null;
  return { nextCursor, operations: results.slice(0, 20).filter(row => row.ref).map(row => ({
    ref: row.ref, action: row.action, digest: row.digest, at: row.expires - 60, consumed: row.committed,
    state: row.committed ? 'consumed' : row.withdrawn ? 'withdrawn' : !row.current ? 'inactive' : row.obsolete ? 'obsolete' : 'pending',
    started: row.started, receipt: 'unconfirmed', trace: row.trace_seq, summary: row.output ? JSON.parse(row.output) : null,
    renewed_from: row.renewed_from,
  })) };
}

// Called only after reading and verifying the complete original, before returning it.
export async function beginTransfer(db, auth, body) {
  requireOk(valid(auth) && body.action === 'original');
  const row = await db.prepare(`INSERT INTO lab_dispatch SELECT a.ticket,unixepoch() ${guard} ${match}
 JOIN lab_receipts t ON t.ticket=a.ticket WHERE ${active} AND a.case_rev=c.revision AND a.expires>unixepoch()
 AND a.withdrawn IS NULL AND NOT EXISTS(SELECT 1 FROM lab_dispatch d WHERE d.ticket=t.ticket)`)
    .bind(...argsFor(auth, body.id, body.view, 'original', body.digest, auth.mediaId), await digest(body.ticket)).run();
  requireOk(row.meta.changes === 1);
}

export async function operate(db, auth, op, body) {
  const { id, view, action, ticket } = body;
  requireOk(valid(auth) && hex(body.digest) && ['draft', 'original', 'json', 'js'].includes(action));
  requireOk(typeof id === 'string' && /^case_[\w-]{6,64}$/.test(id) && typeof view === 'string');
  const file = action === 'original' ? auth.mediaId : action;
  requireOk(typeof file === 'string');
  const args = argsFor(auth, id, view, action, body.digest, file);
  const output = action === 'draft' && ['consent', 'use'].includes(op) ? compact(body.output) : null;
  if (output) requireOk(await digest(output) === body.digest);
  if (op === 'recover') {
    requireOk(action === 'draft');
    const row = await db.prepare(`SELECT t.trace_seq,t.output,t.committed,a.case_rev ${guard}
 JOIN lab_consent a ON a.session_hash=x.sid AND a.account_id=x.owner AND a.case_id=x.cid AND a.connection_id=x.connection_id AND a.digest=x.digest AND a.action='draft'
 JOIN lab_receipts t ON t.ticket=a.ticket WHERE ${active} AND a.expires>unixepoch()-86400+60`).bind(...args).first();
    requireOk(row);
    return { revision: row.case_rev, trace: row.trace_seq, output: JSON.parse(row.output), digest: body.digest, committed: row.committed, replayed: true };
  }
  if (op === 'consent') {
    const token = crypto.randomUUID(), prior = body.renew ?? null;
    requireOk(prior === null || (action === 'original' && hex(prior)));
    const row = await db.prepare(`INSERT INTO lab_consent(ticket,session_hash,account_id,case_id,nonce,grant_id,connection_id,action,digest,file_id,case_rev,trace_rev,expires,withdrawn,renewed_from)
 SELECT ?,x.sid,x.owner,x.cid,x.nonce,x.gid,x.connection_id,x.action,x.digest,x.file_id,v.case_rev,${head},unixepoch()+60,NULL,? ${guard} WHERE ${active}
 AND v.case_rev=c.revision AND (x.action!='draft' OR v.trace_rev=${head})
 AND (SELECT COUNT(*) FROM lab_consent WHERE case_id=x.cid)<120
 AND (x.action!='draft' OR NOT EXISTS(SELECT 1 FROM lab_receipts t WHERE t.case_id=x.cid AND t.report_id=?))
 AND (? IS NULL OR EXISTS(SELECT 1 FROM lab_consent prev JOIN lab_receipts pr ON pr.ticket=prev.ticket WHERE prev.ticket=? AND prev.account_id=x.owner AND prev.connection_id=x.connection_id AND prev.case_id=x.cid AND prev.action=x.action AND prev.file_id=x.file_id AND prev.digest=x.digest AND prev.expires>unixepoch()-86400+60))
 AND (x.action!='original' OR ? IS NOT NULL OR NOT EXISTS(SELECT 1 FROM lab_consent prev JOIN lab_receipts pr ON pr.ticket=prev.ticket WHERE prev.account_id=x.owner AND prev.connection_id=x.connection_id AND prev.case_id=x.cid AND prev.action='original' AND prev.file_id=x.file_id AND prev.digest=x.digest AND prev.expires>unixepoch()-86400+60))`)
      .bind(await digest(token), prior, ...args, output ? body.output.report : null, prior, prior, prior).run();
    requireOk(row.meta.changes === 1);
    return { ticket: token };
  }
  requireOk(typeof ticket === 'string' && ticket.length === 36);
  const key = await digest(ticket);
  if (op === 'withdraw') {
    const row = await db.prepare(`UPDATE lab_consent SET withdrawn=unixepoch() WHERE ticket IN (
 SELECT a.ticket ${guard} ${match} WHERE ${active} AND a.withdrawn IS NULL
 AND NOT EXISTS(SELECT 1 FROM lab_receipts t WHERE t.ticket=a.ticket))`).bind(...args, key).run();
    requireOk(row.meta.changes === 1);
    return { withdrawn: true };
  }
  requireOk(op === 'use' || op === 'receipt');
  let changed = 0;
  if (op === 'use') {
    // The guarded insert is both consumption and, for drafts, the immutable retained trace.
    const row = await db.prepare(`INSERT INTO lab_receipts(ticket,case_id,trace_seq,report_id,output,committed)
 SELECT a.ticket,x.cid,CASE WHEN x.action='draft' THEN a.trace_rev+1 END,?,?,unixepoch()
 ${guard} ${match} WHERE ${active} AND a.withdrawn IS NULL AND a.expires>unixepoch()
 AND c.revision=a.case_rev AND (x.action!='draft' OR a.trace_rev=${head})
 AND NOT EXISTS(SELECT 1 FROM lab_receipts t WHERE t.ticket=a.ticket)`)
      .bind(output ? body.output.report : null, output, ...args, key).run();
    changed = row.meta.changes;
  }
  try {
    const row = await db.prepare(`SELECT t.trace_seq,t.output,t.committed,a.case_rev ${guard} ${match}
   JOIN lab_receipts t ON t.ticket=a.ticket WHERE ${active} AND a.expires>unixepoch()-86400+60`).bind(...args, key).first();
    requireOk(row);
    if (action !== 'draft' && op === 'use') requireOk(changed === 1);
    return { revision: row.case_rev, trace: row.trace_seq, output: row.output ? JSON.parse(row.output) : null, digest: body.digest, committed: row.committed, replayed: !changed };
  } catch (error) {
    if (op === 'use' && changed === 1) throw new InspectionFault(action === 'original' ? 'original_transfer' : 'consumption_readback');
    throw error;
  }
}
