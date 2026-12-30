// The human workbook stays the inbox. Three readings by stable id: base (last approved), snapshot (frozen for review)
// and live (the workbook now). It only reports; nothing here writes to the workbook.
export function readTab(rows, idHeader) {
  const [headers, ...data] = rows, at = headers.indexOf(idHeader), byId = new Map(), problems = [];
  if (at < 0 || headers.lastIndexOf(idHeader) !== at) problems.push('id column missing or repeated');
  data.forEach((r, i) => {
    const id = r[at];
    if (!r.some((v) => v !== '' && v != null)) return;
    if (typeof id !== 'string' || !id) problems.push(`row ${i + 2}: no id`);
    else if (byId.has(id)) problems.push(`duplicate id ${id}`);
    else byId.set(id, headers.map((_, k) => r[k] ?? ''));
  });
  return { headers, byId, problems };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ready: the snapshot can go to review. inbox: ids edited after the freeze, kept for the next publication.
export function compareTab({ base, snapshot, live }, idHeader) {
  const [b, s, l] = [base, snapshot, live].map((t) => readTab(t, idHeader));
  const stop = [...new Set([...b.problems, ...s.problems, ...l.problems])];
  if (!same(b.headers, s.headers) || !same(s.headers, l.headers)) stop.push('headers changed');
  const added = [], changed = [], inbox = [];
  for (const [id, row] of s.byId) if (!b.byId.has(id)) added.push(id); else if (!same(row, b.byId.get(id))) changed.push(id);
  for (const id of b.byId.keys()) if (!s.byId.has(id)) stop.push(`deleted ${id}`);
  for (const id of new Set([...s.byId.keys(), ...l.byId.keys()])) {
    const [bv, sv, lv] = [b, s, l].map((t) => t.byId.get(id));
    if (same(sv, lv)) continue;
    // The freeze changed this row and the workbook now says a third thing: a person decides.
    if (!same(sv, bv) && !same(lv, bv)) stop.push(`conflict ${id}`); else inbox.push(id);
  }
  return { ready: stop.length === 0, stop, added, changed, inbox };
}
