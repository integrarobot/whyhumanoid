// Actuation supply chain (8 Dec 2026, WH-20261208-ACTUATION-SUPPLY-CHAIN): the pure contract shared by the exporter,
// the web generator, the HTTP API and the MCP tool. Four optional native master tabs; one public snapshot. No
// filesystem, database, network or conversion. Contract: ops/actuation-supply-chain/master-contract.md.

export const FILE = 'data/components/actuation-supply-chain.json';
export const ATLAS_ID = 'actuation-supply-chain';
export const PAGE_PATH = '/components/actuation-supply-chain/';

export const TABS = Object.freeze({
  branches: 'Actuation Supply Chain Branches',
  nodes: 'Actuation Supply Chain Nodes',
  relations: 'Actuation Supply Chain Relations',
  metrics: 'Actuation Supply Chain Metrics',
});
export const HEADERS = Object.freeze({
  branches: 'branch_id|display_order|name|summary|applies_to|not_universal|knowledge_gap|qualification_question|entry_node_id|checked_at|status'.split('|'),
  nodes: 'node_id|branch_ids|display_order|node_type|name|function|component_ids|organisation|architecture_scope|sources|checked_at|limitations|open_questions|status'.split('|'),
  relations: 'relation_id|from_node_id|to_node_id|relation_type|evidence_status|claim|scope|source_url|source_publisher|source_locator|source_date|checked_at|limitations|status'.split('|'),
  metrics: 'metric_id|node_id|metric_kind|value|unit|qualifier|period|geography|denominator|method|source_url|source_publisher|source_locator|source_date|checked_at|limitations|status'.split('|'),
});

export const NODE_TYPES = Object.freeze({
  component_reference: 'Catalogue product',
  material_family: 'Material family',
  part_family: 'Part family',
  process: 'Process',
  equipment: 'Equipment',
});
export const RELATION_TYPES = Object.freeze({
  contains: 'contains',
  requires_material: 'requires material',
  made_by_process: 'is made by',
  inspected_by: 'is inspected by',
  process_supported_by_equipment: 'is carried out with',
  documented_supplier_of: 'is a documented supplier of',
});
export const EVIDENCE = Object.freeze({
  documented_relationship: { label: 'Documented relationship', text: 'The source explicitly supports the parties and the relationship within the stated scope.' },
  general_dependency: { label: 'General technical dependency', text: 'Explains a family or architecture, not a product\'s bill of materials or commercial supplier.' },
  hypothesis: { label: 'Not established', text: 'A hypothesis or open link. Not a supply relationship.' },
});
export const METRIC_KINDS = Object.freeze({
  geographic_concentration: 'Geographical concentration',
  capacity: 'Stated capacity',
  realised_production: 'Realised production',
  planned_target: 'Planned target',
  lead_time: 'Lead time',
  attributed_estimate: 'Attributed estimate',
});
export const QUALIFIERS = Object.freeze(['exact', 'approximately', 'up_to', 'at_least', 'not_disclosed']);
const STATUSES = ['published', 'draft'];

const ID = { branches: /^asc_b_[a-z0-9_]{2,60}$/, nodes: /^asc_n_[a-z0-9_]{2,60}$/, relations: /^asc_r_[a-z0-9_]{2,60}$/, metrics: /^asc_m_[a-z0-9_]{2,60}$/ };
export const NODE_ID = ID.nodes;
export const COMPONENT_ID = /^CMP-[A-Z]{3}-\d{3}$/;
const KEY = { branches: 'branch_id', nodes: 'node_id', relations: 'relation_id', metrics: 'metric_id' };

const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const isUrl = (v) => {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.username && !u.password && !/[\s<>"'`]/.test(v) && !/(^|\.)(docs|drive|sheets)\.google\.com$/.test(u.hostname);
  } catch { return false; }
};
const text = (v, max = 2000) => typeof v === 'string' && v.trim() === v && v.length > 0 && v.length <= max && !/[<>\u0000-\u0008]/.test(v);
const optText = (v, max = 2000) => v === '' || text(v, max);

// Parse the tab rows of a private workbook export into the public snapshot. Returns null when none of the four tabs
// exists; throws when only some exist, or on any problem. `componentIds`: the published Components ids.
export function fromWorkbook(book, exportedAt, { componentIds } = {}) {
  const present = Object.entries(TABS).filter(([, t]) => Object.hasOwn(book, t));
  if (!present.length) return null;
  if (present.length !== 4) throw new Error(`Actuation supply chain: all four tabs are required (found ${present.map(([, t]) => t).join(', ')})`);
  const rows = {};
  for (const [k, tab] of Object.entries(TABS)) {
    const table = book[tab];
    if (!Array.isArray(table) || !table.length) throw new Error(`${tab}: empty tab`);
    const head = table[0].map((h) => String(h ?? '').trim());
    while (head.length > HEADERS[k].length && head.at(-1) === '') head.pop();
    if (JSON.stringify(head) !== JSON.stringify(HEADERS[k])) throw new Error(`${tab}: headers differ from the contract`);
    rows[k] = table.slice(1).map((r) => r.map((v) => (v === null || v === undefined ? '' : typeof v === 'number' ? v : String(v)))).filter((r) => r.some((v) => String(v).trim() !== '')).map((r, i) => {
      if (r.slice(HEADERS[k].length).some((v) => String(v).trim() !== '')) throw new Error(`${tab} row ${i + 2}: value outside the contract columns`);
      return Object.fromEntries(HEADERS[k].map((h, j) => [h, r[j] ?? '']));
    });
  }
  const problems = [];
  const parse = (tab, id, field, v) => { try { return JSON.parse(v); } catch { problems.push(`${tab} ${id}: ${field} is not strict JSON`); return null; } };
  const num = (v) => (typeof v === 'number' ? v : /^-?\d+(\.\d+)?$/.test(String(v).trim()) ? Number(v) : NaN);
  const str = (v) => (typeof v === 'number' ? String(v) : v);
  const all = {
    branches: rows.branches.map((r) => ({ ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, str(v)])), display_order: num(r.display_order) })),
    nodes: rows.nodes.map((r) => ({ ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, str(v)])), display_order: num(r.display_order),
      branch_ids: parse(TABS.nodes, r.node_id, 'branch_ids', r.branch_ids), component_ids: parse(TABS.nodes, r.node_id, 'component_ids', r.component_ids),
      sources: parse(TABS.nodes, r.node_id, 'sources', r.sources), open_questions: parse(TABS.nodes, r.node_id, 'open_questions', r.open_questions) })),
    relations: rows.relations.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, str(v)]))),
    metrics: rows.metrics.map((r) => ({ ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, str(v)])), value: String(r.value).trim() === '' ? null : num(r.value) })),
  };
  if (problems.length) throw new Error(problems.join('\n'));
  // Shape of every row (drafts included), then publish only `published`.
  for (const k of Object.keys(all)) for (const r of all[k]) if (!STATUSES.includes(r.status)) problems.push(`${TABS[k]} ${r[KEY[k]]}: unknown status`);
  const pub = Object.fromEntries(Object.entries(all).map(([k, list]) => [k, list.filter((r) => r.status === 'published')]));
  const snapshot = { version: 1, exported_at: exportedAt, ...pub, counts: countsOf(pub) };
  problems.push(...actuationProblems(snapshot, { componentIds }));
  // Draft rows get the same shape checks (types, vocabularies, dates, sources, unique ids) over the whole source,
  // without requiring their products to be published yet or their order to differ from the published rows.
  for (const x of actuationProblems({ version: 1, exported_at: exportedAt, ...all, counts: countsOf(all) }, { source: true })) if (!problems.includes(x)) problems.push(`source rows: ${x}`);
  if (problems.length) throw new Error(problems.join('\n'));
  return snapshot;
}

export function countsOf({ branches, nodes, relations, metrics }) {
  const by = (list, f, keys) => Object.fromEntries(Object.keys(keys).map((k) => [k, list.filter((x) => x[f] === k).length]));
  return { branches: branches.length, nodes: nodes.length, nodes_by_type: by(nodes, 'node_type', NODE_TYPES), relations: relations.length, relations_by_evidence: by(relations, 'evidence_status', EVIDENCE), metrics: metrics.length };
}

// Every problem of a public snapshot (empty when valid). Used by the exporter, CI, the generator and the Worker.
export function actuationProblems(s, { componentIds, source = false } = {}) {
  const problems = [];
  if (!s || typeof s !== 'object' || Array.isArray(s) || s.version !== 1) return ['Invalid actuation supply chain snapshot'];
  if (Object.keys(s).sort().join() !== ['branches', 'counts', 'exported_at', 'metrics', 'nodes', 'relations', 'version'].sort().join()) problems.push('Unexpected snapshot fields');
  if (typeof s.exported_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(s.exported_at) || Number.isNaN(Date.parse(s.exported_at))) problems.push('Missing or invalid export date');
  for (const k of ['branches', 'nodes', 'relations', 'metrics']) if (!Array.isArray(s[k]) || s[k].length > 500) return [...problems, `Invalid ${k}`];
  if (!s.branches.length || !s.nodes.length) problems.push('A published snapshot needs at least one branch and one node');
  const ids = new Set();
  const seen = (k, r) => {
    const id = r?.[KEY[k]];
    if (!ID[k].test(id ?? '')) { problems.push(`${TABS[k]}: invalid id ${String(id).slice(0, 80)}`); return false; }
    if (ids.has(id)) problems.push(`${TABS[k]}: duplicate id ${id}`);
    ids.add(id);
    return true;
  };
  const shape = (k, r) => {
    if (!r || typeof r !== 'object' || Array.isArray(r) || Object.keys(r).sort().join() !== [...HEADERS[k]].sort().join()) { problems.push(`${TABS[k]} ${r?.[KEY[k]] ?? '?'}: unexpected or missing fields`); return false; }
    if (source ? !STATUSES.includes(r.status) : r.status !== 'published') problems.push(`${TABS[k]} ${r[KEY[k]]}: ${source ? 'unknown status' : 'only published rows are public'}`);
    if (!isDate(r.checked_at) || (s.exported_at && r.checked_at > s.exported_at.slice(0, 10))) problems.push(`${TABS[k]} ${r[KEY[k]]}: invalid checked_at`);
    return true;
  };
  const p = (k, r, m) => problems.push(`${TABS[k]} ${r[KEY[k]]}: ${m}`);
  const branchIds = new Set();
  const orders = new Set();
  for (const b of s.branches) {
    if (!shape('branches', b) || !seen('branches', b)) continue;
    branchIds.add(b.branch_id);
    if (!Number.isInteger(b.display_order) || b.display_order < 1 || b.display_order > 20 || (!source && orders.has(b.display_order))) p('branches', b, 'display_order must be a unique integer 1-20');
    orders.add(b.display_order);
    for (const f of ['name', 'summary', 'applies_to', 'not_universal', 'knowledge_gap', 'qualification_question']) if (!text(b[f])) p('branches', b, `invalid ${f}`);
  }
  const nodes = new Map();
  const nodeOrder = new Set();
  for (const n of s.nodes) {
    if (!shape('nodes', n) || !seen('nodes', n)) continue;
    nodes.set(n.node_id, n);
    if (!Object.hasOwn(NODE_TYPES, n.node_type)) p('nodes', n, 'unknown node_type');
    if (!Array.isArray(n.branch_ids) || n.branch_ids.length < 1 || n.branch_ids.length > 2 || new Set(n.branch_ids).size !== n.branch_ids.length || n.branch_ids.some((b) => !branchIds.has(b))) p('nodes', n, 'branch_ids must list 1-2 published branches');
    if (!Number.isInteger(n.display_order) || n.display_order < 1 || n.display_order > 50) p('nodes', n, 'display_order must be an integer 1-50');
    for (const b of Array.isArray(n.branch_ids) ? n.branch_ids : []) { const key = `${b}:${n.display_order}`; if (!source && nodeOrder.has(key)) p('nodes', n, 'display_order repeated in its branch'); nodeOrder.add(key); }
    for (const f of ['name', 'function', 'architecture_scope', 'limitations']) if (!text(f === 'name' ? n[f] : n[f], f === 'name' ? 160 : 2000)) p('nodes', n, `invalid ${f}`);
    if (!optText(n.organisation, 160)) p('nodes', n, 'invalid organisation');
    const cids = n.component_ids;
    if (!Array.isArray(cids) || cids.length > 10 || new Set(cids).size !== cids.length || cids.some((c) => typeof c !== 'string' || !COMPONENT_ID.test(c))) p('nodes', n, 'component_ids must be a JSON array of exact CMP ids');
    else {
      if (n.node_type === 'component_reference' && cids.length !== 1) p('nodes', n, 'a component_reference names exactly one component');
      if (['part_family', 'process', 'equipment'].includes(n.node_type) && cids.length) p('nodes', n, `a ${n.node_type} node is never a Components product`);
      if (componentIds && !source) for (const c of cids) if (!componentIds.has(c)) p('nodes', n, `${c} is not a published Components product`);
    }
    if (!Array.isArray(n.sources) || n.sources.length < 1 || n.sources.length > 6) p('nodes', n, 'sources must list 1-6 sources');
    else for (const src of n.sources) {
      if (!src || typeof src !== 'object' || Array.isArray(src) || Object.keys(src).sort().join() !== 'locator,publisher,source_date,url') { p('nodes', n, 'each source needs exactly url, publisher, locator and source_date'); continue; }
      if (!isUrl(src.url) || !text(src.publisher, 160) || !text(src.locator, 300) || (src.source_date !== '' && !isDate(src.source_date))) p('nodes', n, 'invalid source');
    }
    if (!Array.isArray(n.open_questions) || n.open_questions.length > 6 || n.open_questions.some((q) => !text(q, 400))) p('nodes', n, 'open_questions must be a JSON array of up to 6 strings');
  }
  for (const b of s.branches) {
    const entry = nodes.get(b.entry_node_id);
    if (!entry || !entry.branch_ids?.includes(b.branch_id)) p('branches', b, 'entry_node_id must be a published node of the branch');
  }
  const triples = new Set();
  for (const r of s.relations) {
    if (!shape('relations', r) || !seen('relations', r)) continue;
    const from = nodes.get(r.from_node_id);
    const to = nodes.get(r.to_node_id);
    if (!from || !to) { p('relations', r, 'both ends must be published nodes'); continue; }
    if (r.from_node_id === r.to_node_id) p('relations', r, 'self-relation');
    const t = `${r.from_node_id}|${r.to_node_id}|${r.relation_type}`;
    if (!source && triples.has(t)) p('relations', r, 'duplicate relation'); triples.add(t);
    if (!Object.hasOwn(RELATION_TYPES, r.relation_type)) p('relations', r, 'unknown relation_type');
    if (!Object.hasOwn(EVIDENCE, r.evidence_status)) p('relations', r, 'unknown evidence_status');
    if (r.relation_type === 'documented_supplier_of' && r.evidence_status !== 'documented_relationship') p('relations', r, 'a supplier relationship must be documented; a hypothesis or general dependency never asserts supply');
    if (r.relation_type === 'process_supported_by_equipment' && (from.node_type !== 'process' || to.node_type !== 'equipment')) p('relations', r, 'process_supported_by_equipment goes from a process to equipment');
    if (['made_by_process', 'inspected_by'].includes(r.relation_type) && to.node_type !== 'process') p('relations', r, `${r.relation_type} must end at a process`);
    if (r.relation_type === 'requires_material' && to.node_type !== 'material_family') p('relations', r, 'requires_material must end at a material family');
    for (const f of ['claim', 'scope', 'limitations']) if (!text(r[f])) p('relations', r, `invalid ${f}`);
    const sourced = r.source_url !== '' || r.source_publisher !== '' || r.source_locator !== '';
    if (r.evidence_status !== 'hypothesis' || sourced) {
      if (!isUrl(r.source_url) || !text(r.source_publisher, 160) || !text(r.source_locator, 300)) p('relations', r, 'documented and general relations need a https source, publisher and locator');
    }
    if (r.source_date !== '' && !isDate(r.source_date)) p('relations', r, 'invalid source_date');
  }
  for (const m of s.metrics) {
    if (!shape('metrics', m) || !seen('metrics', m)) continue;
    if (!nodes.has(m.node_id)) p('metrics', m, 'node_id must be a published node');
    if (!Object.hasOwn(METRIC_KINDS, m.metric_kind)) p('metrics', m, 'unknown metric_kind');
    if (!QUALIFIERS.includes(m.qualifier)) p('metrics', m, 'unknown qualifier');
    if (m.value === null) { if (m.qualifier !== 'not_disclosed') p('metrics', m, 'an unknown value is null with qualifier not_disclosed, never zero'); }
    else if (typeof m.value !== 'number' || !Number.isFinite(m.value) || m.qualifier === 'not_disclosed') p('metrics', m, 'value must be a finite number with a qualifier');
    if (m.unit === 'percent' && m.value !== null && (m.value < 0 || m.value > 100)) p('metrics', m, 'percent out of range');
    for (const f of ['unit', 'period', 'geography', 'denominator', 'method', 'source_publisher', 'source_locator', 'limitations']) if (!text(m[f])) p('metrics', m, `invalid ${f}`);
    if (!isUrl(m.source_url)) p('metrics', m, 'invalid source_url');
    if (m.source_date !== '' && !isDate(m.source_date)) p('metrics', m, 'invalid source_date');
  }
  if (JSON.stringify(s.counts) !== JSON.stringify(countsOf(s))) problems.push('counts do not match the rows');
  return problems;
}

// The neighbourhood of a set of nodes: the nodes, every relation touching them, the nodes at the other end, the
// metrics of all those nodes and their branches. Same order as the snapshot.
function neighbourhood(s, seeds) {
  const rel = s.relations.filter((r) => seeds.has(r.from_node_id) || seeds.has(r.to_node_id));
  const keep = new Set([...seeds, ...rel.flatMap((r) => [r.from_node_id, r.to_node_id])]);
  const nodes = s.nodes.filter((n) => keep.has(n.node_id));
  const branches = new Set(nodes.flatMap((n) => n.branch_ids));
  return { branches: s.branches.filter((b) => branches.has(b.branch_id)), nodes, relations: rel, metrics: s.metrics.filter((m) => keep.has(m.node_id)) };
}

export class ActuationQueryError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}

// The public answer for the HTTP route, MCP tool and CLI: the whole snapshot, or one node or component filter.
export function queryActuation(s, { node, component } = {}) {
  if (node !== undefined && component !== undefined) throw new ActuationQueryError('unsupported_atlas_parameters', 400);
  const meta = { version: s.version, exported_at: s.exported_at, evidence_statuses: EVIDENCE, counts: s.counts };
  if (node === undefined && component === undefined) return { atlas: ATLAS_ID, ...meta, filter: null, branches: s.branches, nodes: s.nodes, relations: s.relations, metrics: s.metrics };
  if (node !== undefined) {
    if (typeof node !== 'string' || !NODE_ID.test(node)) throw new ActuationQueryError('unsupported_atlas_parameters', 400);
    if (!s.nodes.some((n) => n.node_id === node)) throw new ActuationQueryError('unknown_node', 404);
    return { atlas: ATLAS_ID, ...meta, filter: { node }, ...neighbourhood(s, new Set([node])) };
  }
  if (typeof component !== 'string' || !COMPONENT_ID.test(component)) throw new ActuationQueryError('unsupported_atlas_parameters', 400);
  const seeds = new Set(s.nodes.filter((n) => n.component_ids.includes(component)).map((n) => n.node_id));
  if (!seeds.size) throw new ActuationQueryError('unknown_component', 404);
  return { atlas: ATLAS_ID, ...meta, filter: { component }, ...neighbourhood(s, seeds) };
}
