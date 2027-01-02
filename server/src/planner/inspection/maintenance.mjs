// Trusted maintenance only. No HTTP handler or schedule. Bind IDs from an approved lifecycle.
export async function clean(db, id, { erase = false, now = Math.floor(Date.now() / 1000) } = {}) {
  if (!/^case_[\w-]{6,64}$/.test(id) || typeof erase !== 'boolean' || !Number.isSafeInteger(now) || now < 0) throw Error('case');
  // One fixed boundary for the whole child-first batch, even across a clock tick.
  const when = erase ? '' : ' AND expires<=?', args = erase ? [id] : [id, now - 86400 + 60];
  const tickets = 'SELECT ticket FROM lab_consent WHERE case_id=?' + when;
  const statements = [
    // A removed receipt can reset/reuse the trace number. Invalidate every case
    // view atomically BEFORE removing it, including still-live sessions.
    db.prepare('DELETE FROM lab_views WHERE case_id=? AND EXISTS(SELECT 1 FROM lab_receipts WHERE ticket IN (' + tickets + '))').bind(id, ...args),
    db.prepare('DELETE FROM lab_dispatch WHERE ticket IN (' + tickets + ')').bind(...args),
    db.prepare('DELETE FROM lab_receipts WHERE ticket IN (' + tickets + ')').bind(...args),
    db.prepare('DELETE FROM lab_consent WHERE case_id=?' + when).bind(...args),
    db.prepare('DELETE FROM lab_views WHERE case_id=?' + (erase ? '' : ' AND NOT EXISTS(SELECT 1 FROM credentials s WHERE s.token_hash=lab_views.session_hash AND s.revoked_at IS NULL AND s.expires_at>?)'))
      .bind(id, ...(erase ? [] : [now])),
  ];
  return db.batch(statements);
}
