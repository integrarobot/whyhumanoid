// Shared pure helpers of the supply chain pilots (actuation, 8 Dec 2026; tactile sensing, 8 Dec 2026). Each pilot keeps
// its own contract, tabs, vocabularies and rules; only these generic checks, the tab reader, and the neighbourhood query are shared
// here (the bounded public reader is in ./public.js). No filesystem, database or conversion.
export const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
export const isUrl = (v) => {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.username && !u.password && !/[\s<>"'`]/.test(v) && !/(^|\.)(docs|drive|sheets)\.google\.com$/.test(u.hostname);
  } catch { return false; }
};
export const text = (v, max = 2000) => typeof v === 'string' && v.trim() === v && v.length > 0 && v.length <= max && !/[<>\u0000-\u0008]/.test(v);
export const optText = (v, max = 2000) => v === '' || text(v, max);
export const isExportedAt = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(v) && !Number.isNaN(Date.parse(v));

// Read the named tabs of a private workbook export. Returns null when none exists; throws when only some exist, on
// headers that differ from the contract or on a value outside the contract columns. Rows are objects keyed by header,
// with null and undefined cells as '' and numbers kept as numbers.
export function readTabs(book, tabs, headers, title) {
  const present = Object.entries(tabs).filter(([, t]) => Object.hasOwn(book, t));
  if (!present.length) return null;
  const n = Object.keys(tabs).length;
  if (present.length !== n) throw new Error(`${title}: all ${n === 3 ? 'three' : n === 4 ? 'four' : n} tabs are required (found ${present.map(([, t]) => t).join(', ')})`);
  const rows = {};
  for (const [k, tab] of Object.entries(tabs)) {
    const table = book[tab];
    if (!Array.isArray(table) || !table.length) throw new Error(`${tab}: empty tab`);
    const head = table[0].map((h) => String(h ?? '').trim());
    while (head.length > headers[k].length && head.at(-1) === '') head.pop();
    if (JSON.stringify(head) !== JSON.stringify(headers[k])) throw new Error(`${tab}: headers differ from the contract`);
    rows[k] = table.slice(1).map((r) => r.map((v) => (v === null || v === undefined ? '' : typeof v === 'number' ? v : String(v)))).filter((r) => r.some((v) => String(v).trim() !== '')).map((r, i) => {
      if (r.slice(headers[k].length).some((v) => String(v).trim() !== '')) throw new Error(`${tab} row ${i + 2}: value outside the contract columns`);
      return Object.fromEntries(headers[k].map((h, j) => [h, r[j] ?? '']));
    });
  }
  return rows;
}

// The neighbourhood of a set of nodes: the nodes, every relation touching them, the nodes at the other end and their
// branches (and, when the snapshot has metrics, the metrics of all those nodes). Same order as the snapshot.
export function neighbourhood(s, seeds) {
  const rel = s.relations.filter((r) => seeds.has(r.from_node_id) || seeds.has(r.to_node_id));
  const keep = new Set([...seeds, ...rel.flatMap((r) => [r.from_node_id, r.to_node_id])]);
  const nodes = s.nodes.filter((n) => keep.has(n.node_id));
  const branches = new Set(nodes.flatMap((n) => n.branch_ids));
  const out = { branches: s.branches.filter((b) => branches.has(b.branch_id)), nodes, relations: rel };
  if (Array.isArray(s.metrics)) out.metrics = s.metrics.filter((m) => keep.has(m.node_id));
  return out;
}
