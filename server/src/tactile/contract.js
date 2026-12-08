// Tactile sensing supply chain (8 Dec 2026, WH-20261208-TACTILE-SUPPLY-CHAIN): the pure contract shared by the
// exporter, the web generator, the HTTP API and the MCP tool. Three optional native master tabs; one public snapshot.
// Two bounded reference designs (DIGIT, AnySkin), each frozen to the source revisions it states. No filesystem,
// database, network or conversion. Contract: ops/tactile-supply-chain/master-contract.md.
import { isDate, isUrl, text, optText, isExportedAt, readTabs, neighbourhood } from '../supply-chain/common.js';

export const FILE = 'data/components/tactile-sensing-supply-chain.json';
export const ATLAS_ID = 'tactile-sensing-supply-chain';
export const PAGE_PATH = '/components/tactile-sensing-supply-chain/';

export const TABS = Object.freeze({
  branches: 'Tactile Supply Chain Branches',
  nodes: 'Tactile Supply Chain Nodes',
  relations: 'Tactile Supply Chain Relations',
});
export const HEADERS = Object.freeze({
  branches: 'branch_id|display_order|name|summary|reference_component_id|design_revision|licence|licence_url|rights_note|applies_to|not_universal|context_component_ids|knowledge_gap|qualification_question|entry_node_id|checked_at|status'.split('|'),
  nodes: 'node_id|branch_ids|display_order|node_type|name|function|component_ids|organisation|revision_scope|sources|checked_at|limitations|open_questions|status'.split('|'),
  relations: 'relation_id|from_node_id|to_node_id|relation_type|evidence_status|claim|revision_scope|condition|source_url|source_publisher|source_locator|source_revision|source_date|checked_at|limitations|status'.split('|'),
});

export const NODE_TYPES = Object.freeze({
  component_reference: 'Catalogue product',
  subassembly: 'Subassembly',
  part: 'Part',
  material: 'Material',
  composite: 'Composite material',
  process: 'Process',
  equipment: 'Equipment',
  firmware_software: 'Firmware or software',
  signal_output: 'Sensor output',
  signal_processing: 'Signal processing',
});
export const RELATION_TYPES = Object.freeze({
  contains: 'contains',
  made_from_material: 'is made from',
  process_uses_material: 'uses',
  made_by_process: 'is made by',
  process_uses_equipment: 'is carried out with',
  substitutes_with: 'may be substituted by',
  serviced_by: 'is fitted or replaced by',
  checked_by: 'is checked by',
  programmed_with: 'runs',
  produces_output: 'produces',
  processed_by: 'is processed by',
  derived_from: 'builds on',
  documented_supplier_of: 'is a documented supplier of',
});
export const EVIDENCE = Object.freeze({
  documented_relationship: { label: 'Documented relationship', text: 'The cited source states the relationship for the revision shown. A published reference design documents composition and use within that version, not a current commercial supplier or a part installed in any robot.' },
  general_dependency: { label: 'General technical dependency', text: 'Explains how this kind of sensor generally works, not a product\'s bill of materials or commercial supplier.' },
  hypothesis: { label: 'Not established', text: 'A hypothesis or open link that no reviewed source documents.' },
});
const STATUSES = ['published', 'draft'];
// Which node types each relation type may join. `null` allows any type at that end.
const ENDS = Object.freeze({
  contains: [['component_reference', 'subassembly'], ['subassembly', 'part']],
  made_from_material: [['component_reference', 'subassembly', 'part', 'composite'], ['material', 'composite']],
  process_uses_material: [['process'], ['material', 'composite']],
  made_by_process: [['component_reference', 'subassembly', 'part', 'composite'], ['process']],
  process_uses_equipment: [['process'], ['equipment']],
  substitutes_with: [['part', 'subassembly'], ['part', 'subassembly']],
  serviced_by: [['subassembly', 'part'], ['process']],
  checked_by: [['component_reference', 'subassembly', 'part'], ['process']],
  programmed_with: [['component_reference', 'subassembly', 'part'], ['firmware_software']],
  produces_output: [['component_reference', 'subassembly', 'part'], ['signal_output']],
  processed_by: [['signal_output'], ['signal_processing']],
  derived_from: [['component_reference'], ['component_reference']],
  documented_supplier_of: [null, null],
});
// A condition is part of the claim for these: a substitution or replacement is never unconditional.
const NEEDS_CONDITION = new Set(['substitutes_with', 'serviced_by']);

const ID = { branches: /^tsc_b_[a-z0-9_]{2,60}$/, nodes: /^tsc_n_[a-z0-9_]{2,60}$/, relations: /^tsc_r_[a-z0-9_]{2,60}$/ };
export const NODE_ID = ID.nodes;
export const COMPONENT_ID = /^CMP-[A-Z]{3}-\d{3}$/;
const KEY = { branches: 'branch_id', nodes: 'node_id', relations: 'relation_id' };
const SOURCE_KEYS = 'locator,publisher,revision,source_date,url';

// Parse the tab rows of a private workbook export into the public snapshot. Returns null when none of the three tabs
// exists; throws when only some exist, or on any problem. `componentIds`: the published Components ids.
export function fromWorkbook(book, exportedAt, { componentIds } = {}) {
  const rows = readTabs(book, TABS, HEADERS, 'Tactile sensing supply chain');
  if (!rows) return null;
  const problems = [];
  const parse = (tab, id, field, v) => { try { return JSON.parse(v); } catch { problems.push(`${tab} ${id}: ${field} is not strict JSON`); return null; } };
  const num = (v) => (typeof v === 'number' ? v : /^-?\d+$/.test(String(v).trim()) ? Number(v) : NaN);
  const str = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? String(v) : v]));
  const all = {
    branches: rows.branches.map((r) => ({ ...str(r), display_order: num(r.display_order), context_component_ids: parse(TABS.branches, r.branch_id, 'context_component_ids', r.context_component_ids) })),
    nodes: rows.nodes.map((r) => ({ ...str(r), display_order: num(r.display_order),
      branch_ids: parse(TABS.nodes, r.node_id, 'branch_ids', r.branch_ids), component_ids: parse(TABS.nodes, r.node_id, 'component_ids', r.component_ids),
      sources: parse(TABS.nodes, r.node_id, 'sources', r.sources), open_questions: parse(TABS.nodes, r.node_id, 'open_questions', r.open_questions) })),
    relations: rows.relations.map(str),
  };
  if (problems.length) throw new Error(problems.join('\n'));
  for (const k of Object.keys(all)) for (const r of all[k]) if (!STATUSES.includes(r.status)) problems.push(`${TABS[k]} ${r[KEY[k]]}: unknown status`);
  const pub = Object.fromEntries(Object.entries(all).map(([k, list]) => [k, list.filter((r) => r.status === 'published')]));
  const snapshot = { version: 1, exported_at: exportedAt, ...pub, counts: countsOf(pub) };
  problems.push(...tactileProblems(snapshot, { componentIds }));
  // Draft rows get the same shape checks over the whole source (types, vocabularies, dates, sources, unique ids),
  // without requiring their products to be published or their order or relation to differ from a published row.
  for (const x of tactileProblems({ version: 1, exported_at: exportedAt, ...all, counts: countsOf(all) }, { source: true })) if (!problems.includes(x)) problems.push(`source rows: ${x}`);
  if (problems.length) throw new Error(problems.join('\n'));
  return snapshot;
}

export function countsOf({ branches, nodes, relations }) {
  const by = (list, f, keys) => Object.fromEntries(Object.keys(keys).map((k) => [k, list.filter((x) => x[f] === k).length]));
  return { branches: branches.length, nodes: nodes.length, nodes_by_type: by(nodes, 'node_type', NODE_TYPES), relations: relations.length, relations_by_evidence: by(relations, 'evidence_status', EVIDENCE), relations_by_type: by(relations, 'relation_type', RELATION_TYPES) };
}

// Every problem of a public snapshot (empty when valid). Used by the exporter, CI, the generator and the Worker.
// `source: true` checks every source row (drafts included) for shape only.
export function tactileProblems(s, { componentIds, source = false } = {}) {
  const problems = [];
  if (!s || typeof s !== 'object' || Array.isArray(s) || s.version !== 1) return ['Invalid tactile sensing supply chain snapshot'];
  if (Object.keys(s).sort().join() !== ['branches', 'counts', 'exported_at', 'nodes', 'relations', 'version'].sort().join()) problems.push('Unexpected snapshot fields');
  if (!isExportedAt(s.exported_at)) problems.push('Missing or invalid export date');
  for (const k of ['branches', 'nodes', 'relations']) if (!Array.isArray(s[k]) || s[k].length > 500) return [...problems, `Invalid ${k}`];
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
  const cidList = (v, max) => Array.isArray(v) && v.length <= max && new Set(v).size === v.length && v.every((c) => typeof c === 'string' && COMPONENT_ID.test(c));
  const published = (k, r, cids) => { if (componentIds && !source) for (const c of cids) if (!componentIds.has(c)) p(k, r, `${c} is not a published Components product`); };
  const branchIds = new Set();
  const orders = new Set();
  for (const b of s.branches) {
    if (!shape('branches', b) || !seen('branches', b)) continue;
    branchIds.add(b.branch_id);
    if (!Number.isInteger(b.display_order) || b.display_order < 1 || b.display_order > 20 || (!source && orders.has(b.display_order))) p('branches', b, 'display_order must be a unique integer 1-20');
    orders.add(b.display_order);
    for (const f of ['name', 'summary', 'design_revision', 'licence', 'rights_note', 'applies_to', 'not_universal', 'knowledge_gap', 'qualification_question']) if (!text(b[f], f === 'name' ? 160 : 2000)) p('branches', b, `invalid ${f}`);
    if (!isUrl(b.licence_url)) p('branches', b, 'invalid licence_url');
    if (typeof b.reference_component_id !== 'string' || !COMPONENT_ID.test(b.reference_component_id)) p('branches', b, 'reference_component_id must be an exact CMP id');
    else published('branches', b, [b.reference_component_id]);
    if (!cidList(b.context_component_ids, 6)) p('branches', b, 'context_component_ids must be a JSON array of up to 6 exact CMP ids');
    else {
      if (b.context_component_ids.includes(b.reference_component_id)) p('branches', b, 'a context product is never the reference product');
      published('branches', b, b.context_component_ids);
    }
  }
  const nodes = new Map();
  const nodeOrder = new Set();
  for (const n of s.nodes) {
    if (!shape('nodes', n) || !seen('nodes', n)) continue;
    nodes.set(n.node_id, n);
    if (!Object.hasOwn(NODE_TYPES, n.node_type)) p('nodes', n, 'unknown node_type');
    if (!Array.isArray(n.branch_ids) || n.branch_ids.length < 1 || n.branch_ids.length > 2 || new Set(n.branch_ids).size !== n.branch_ids.length || n.branch_ids.some((b) => !branchIds.has(b))) p('nodes', n, 'branch_ids must list 1-2 published branches');
    if (!Number.isInteger(n.display_order) || n.display_order < 1 || n.display_order > 60) p('nodes', n, 'display_order must be an integer 1-60');
    for (const b of Array.isArray(n.branch_ids) ? n.branch_ids : []) { const key = `${b}:${n.display_order}`; if (!source && nodeOrder.has(key)) p('nodes', n, 'display_order repeated in its branch'); nodeOrder.add(key); }
    for (const f of ['name', 'function', 'revision_scope', 'limitations']) if (!text(n[f], f === 'name' ? 160 : 2000)) p('nodes', n, `invalid ${f}`);
    if (!optText(n.organisation, 160)) p('nodes', n, 'invalid organisation');
    if (!cidList(n.component_ids, 1)) p('nodes', n, 'component_ids must be a JSON array of at most one exact CMP id');
    else {
      if ((n.node_type === 'component_reference') !== (n.component_ids.length === 1)) p('nodes', n, 'only a component_reference names a Components product, and it names exactly one');
      published('nodes', n, n.component_ids);
    }
    if (!Array.isArray(n.sources) || n.sources.length < 1 || n.sources.length > 6) p('nodes', n, 'sources must list 1-6 sources');
    else for (const src of n.sources) {
      if (!src || typeof src !== 'object' || Array.isArray(src) || Object.keys(src).sort().join() !== SOURCE_KEYS) { p('nodes', n, 'each source needs exactly url, publisher, locator, revision and source_date'); continue; }
      if (!isUrl(src.url) || !text(src.publisher, 160) || !text(src.locator, 300) || !text(src.revision, 200) || (src.source_date !== '' && !isDate(src.source_date))) p('nodes', n, 'invalid source');
    }
    if (!Array.isArray(n.open_questions) || n.open_questions.length > 6 || n.open_questions.some((q) => !text(q, 400))) p('nodes', n, 'open_questions must be a JSON array of up to 6 strings');
  }
  for (const b of s.branches) {
    const entry = nodes.get(b.entry_node_id);
    if (!entry || !entry.branch_ids?.includes(b.branch_id) || entry.node_type !== 'component_reference' || entry.component_ids?.[0] !== b.reference_component_id) p('branches', b, 'entry_node_id must be the published catalogue product node of the branch\'s reference_component_id');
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
    else {
      const [fa, ta] = ENDS[r.relation_type];
      if ((fa && !fa.includes(from.node_type)) || (ta && !ta.includes(to.node_type))) p('relations', r, `${r.relation_type} cannot join a ${from.node_type} to a ${to.node_type}`);
    }
    if (!Object.hasOwn(EVIDENCE, r.evidence_status)) p('relations', r, 'unknown evidence_status');
    if (r.relation_type === 'documented_supplier_of' && r.evidence_status !== 'documented_relationship') p('relations', r, 'a supplier relationship must be documented; a hypothesis or general dependency never asserts supply');
    for (const f of ['claim', 'revision_scope', 'limitations']) if (!text(r[f])) p('relations', r, `invalid ${f}`);
    if (!optText(r.condition)) p('relations', r, 'invalid condition');
    if (NEEDS_CONDITION.has(r.relation_type) && r.condition === '') p('relations', r, `a ${r.relation_type} relation states its condition`);
    const sourced = r.source_url !== '' || r.source_publisher !== '' || r.source_locator !== '' || r.source_revision !== '';
    if (r.evidence_status !== 'hypothesis' || sourced) {
      if (!isUrl(r.source_url) || !text(r.source_publisher, 160) || !text(r.source_locator, 300) || !text(r.source_revision, 200)) p('relations', r, 'documented and general relations need a https source, publisher, locator and revision');
    }
    if (r.source_date !== '' && !isDate(r.source_date)) p('relations', r, 'invalid source_date');
  }
  if (JSON.stringify(s.counts) !== JSON.stringify(countsOf(s))) problems.push('counts do not match the rows');
  return problems;
}

export class TactileQueryError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}

// The public answer for the HTTP route, MCP tool and CLI: the whole snapshot, or one node or component filter. A
// component filter matches the catalogue product nodes and the branches' context products (the latter only as context).
export function queryTactile(s, { node, component } = {}) {
  if (node !== undefined && component !== undefined) throw new TactileQueryError('unsupported_atlas_parameters', 400);
  const meta = { version: s.version, exported_at: s.exported_at, evidence_statuses: EVIDENCE, counts: s.counts };
  if (node === undefined && component === undefined) return { atlas: ATLAS_ID, ...meta, filter: null, branches: s.branches, nodes: s.nodes, relations: s.relations };
  if (node !== undefined) {
    if (typeof node !== 'string' || !NODE_ID.test(node)) throw new TactileQueryError('unsupported_atlas_parameters', 400);
    if (!s.nodes.some((n) => n.node_id === node)) throw new TactileQueryError('unknown_node', 404);
    return { atlas: ATLAS_ID, ...meta, filter: { node }, ...neighbourhood(s, new Set([node])) };
  }
  if (typeof component !== 'string' || !COMPONENT_ID.test(component)) throw new TactileQueryError('unsupported_atlas_parameters', 400);
  const seeds = new Set(s.nodes.filter((n) => n.component_ids.includes(component)).map((n) => n.node_id));
  const context = s.branches.filter((b) => b.context_component_ids.includes(component));
  if (!seeds.size && !context.length) throw new TactileQueryError('unknown_component', 404);
  const out = neighbourhood(s, seeds);
  // A context product returns its branch only, with no nodes or relations: it does not receive the design's parts.
  const branches = s.branches.filter((b) => out.branches.includes(b) || context.includes(b));
  return { atlas: ATLAS_ID, ...meta, filter: { component }, context_only: !seeds.size, branches, nodes: out.nodes, relations: out.relations };
}
