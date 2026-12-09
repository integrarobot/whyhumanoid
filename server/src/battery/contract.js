// Battery supply chain (9 Dec 2026, WH-20261209-BATTERY-SUPPLY-CHAIN): the pure contract shared by the exporter, the
// web generator, the HTTP API and the MCP tool. Three optional native master tabs; one public snapshot. Cell-to-pack
// integration only. Two scopes that never mix: an illustrative pack-integration architecture (generic, never a product's
// bill of materials) and one documented BMS reference design (a board with its own identity, frozen to the guide, BOM and
// schematic revisions it states). A catalogue product is never the root of a branch: inside a reference design it is an
// identified constituent, and it never contains anything. No filesystem, database, network or conversion.
// Contract: ops/battery-supply-chain/master-contract.md.
import { isDate, isUrl, text, optText, isExportedAt, readTabs } from '../supply-chain/common.js';

export const FILE = 'data/components/battery-supply-chain.json';
export const ATLAS_ID = 'battery-supply-chain';
export const PAGE_PATH = '/components/battery-supply-chain/';

export const TABS = Object.freeze({
  branches: 'Battery Supply Chain Branches',
  nodes: 'Battery Supply Chain Nodes',
  relations: 'Battery Supply Chain Relations',
});
export const HEADERS = Object.freeze({
  branches: 'branch_id|display_order|scope_type|name|summary|reference_identity|design_revision|anchor_component_ids|context_component_ids|rights_note|rights_url|applies_to|not_universal|knowledge_gap|qualification_question|entry_node_id|checked_at|status'.split('|'),
  nodes: 'node_id|branch_id|display_order|node_type|name|function|component_ids|organisation|designators|revision_scope|sources|checked_at|limitations|open_questions|status'.split('|'),
  relations: 'relation_id|from_node_id|to_node_id|relation_type|evidence_status|claim|revision_scope|condition|source_url|source_publisher|source_locator|source_revision|source_date|checked_at|limitations|status'.split('|'),
});

export const SCOPE_TYPES = Object.freeze({
  illustrative_architecture: { label: 'Illustrative architecture', text: 'Generic cell-to-pack dependencies with sourced processes. Not the bill of materials, supplier list or construction of any product, including the catalogue products shown as context.' },
  reference_design: { label: 'Documented reference design', text: 'One published electronics reference design, frozen to the guide, BOM and schematic revisions shown. It documents that board version, not a qualified pack, a humanoid battery or a commercial product.' },
});
export const NODE_TYPES = Object.freeze({
  design_root: 'Design',
  component_reference: 'Catalogue product',
  subassembly: 'Functional block',
  part: 'Part',
  material: 'Material',
  process: 'Process',
  equipment: 'Equipment',
  firmware_software: 'Software resource',
  interface: 'Interface',
});
export const RELATION_TYPES = Object.freeze({
  contains: 'contains',
  measures: 'measures through',
  drives: 'drives',
  communicates_with: 'communicates with',
  does_not_provide: 'does not provide',
  used_with_externally: 'is used with, outside the design,',
  checked_by: 'is checked by',
  made_by_process: 'is made by',
  made_from_material: 'is made from',
  process_uses_equipment: 'is carried out with',
});
export const EVIDENCE = Object.freeze({
  documented_relationship: { label: 'Documented relationship', text: 'The cited source states the relationship for the revision shown. A reference design documents that board version, not a qualified pack, a current commercial supplier or a part installed in any robot.' },
  general_dependency: { label: 'General technical dependency', text: 'Explains how cell-to-pack integration generally works, not a product\'s bill of materials, construction or commercial supplier.' },
  hypothesis: { label: 'Not established', text: 'A hypothesis or open link that no reviewed source documents.' },
});
const STATUSES = ['published', 'draft'];
// Which node types each relation type may join (from, to). A catalogue product is never a container or a design root.
const ENDS = Object.freeze({
  contains: [['design_root', 'subassembly'], ['subassembly', 'part', 'component_reference', 'interface']],
  measures: [['component_reference', 'part', 'subassembly'], ['part', 'subassembly']],
  drives: [['component_reference', 'part'], ['part', 'subassembly']],
  communicates_with: [['component_reference', 'part', 'subassembly'], ['component_reference', 'part', 'interface']],
  does_not_provide: [['design_root'], ['interface', 'part', 'subassembly', 'firmware_software']],
  used_with_externally: [['design_root'], ['subassembly', 'part', 'equipment', 'firmware_software']],
  checked_by: [['design_root', 'subassembly', 'part'], ['process']],
  made_by_process: [['subassembly', 'part'], ['process']],
  made_from_material: [['subassembly', 'part'], ['material']],
  process_uses_equipment: [['process'], ['equipment']],
});
// A documented absence is a statement of the source, never an inference from silence.
const DOCUMENTED_ONLY = new Set(['does_not_provide']);

const ID = { branches: /^bsc_b_[a-z0-9_]{2,60}$/, nodes: /^bsc_n_[a-z0-9_]{2,60}$/, relations: /^bsc_r_[a-z0-9_]{2,60}$/ };
export const NODE_ID = ID.nodes;
export const COMPONENT_ID = /^CMP-[A-Z]{3}-\d{3}$/;
const KEY = { branches: 'branch_id', nodes: 'node_id', relations: 'relation_id' };
const SOURCE_KEYS = 'locator,publisher,revision,source_date,url';

// Parse the tab rows of a private workbook export into the public snapshot. Returns null when none of the three tabs
// exists; throws when only some exist, or on any problem. `componentIds`: the published Components ids.
export function fromWorkbook(book, exportedAt, { componentIds } = {}) {
  const rows = readTabs(book, TABS, HEADERS, 'Battery supply chain');
  if (!rows) return null;
  const problems = [];
  const parse = (tab, id, field, v) => { try { return JSON.parse(v); } catch { problems.push(`${tab} ${id}: ${field} is not strict JSON`); return null; } };
  const num = (v) => (typeof v === 'number' ? v : /^-?\d+$/.test(String(v).trim()) ? Number(v) : NaN);
  const str = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? String(v) : v]));
  const all = {
    branches: rows.branches.map((r) => ({ ...str(r), display_order: num(r.display_order),
      anchor_component_ids: parse(TABS.branches, r.branch_id, 'anchor_component_ids', r.anchor_component_ids),
      context_component_ids: parse(TABS.branches, r.branch_id, 'context_component_ids', r.context_component_ids) })),
    nodes: rows.nodes.map((r) => ({ ...str(r), display_order: num(r.display_order),
      component_ids: parse(TABS.nodes, r.node_id, 'component_ids', r.component_ids),
      sources: parse(TABS.nodes, r.node_id, 'sources', r.sources), open_questions: parse(TABS.nodes, r.node_id, 'open_questions', r.open_questions) })),
    relations: rows.relations.map(str),
  };
  if (problems.length) throw new Error(problems.join('\n'));
  for (const k of Object.keys(all)) for (const r of all[k]) if (!STATUSES.includes(r.status)) problems.push(`${TABS[k]} ${r[KEY[k]]}: unknown status`);
  const pub = Object.fromEntries(Object.entries(all).map(([k, list]) => [k, list.filter((r) => r.status === 'published')]));
  const snapshot = { version: 1, exported_at: exportedAt, ...pub, counts: countsOf(pub) };
  problems.push(...batteryProblems(snapshot, { componentIds }));
  // Draft rows get the same shape checks over the whole source (types, vocabularies, dates, sources, unique ids),
  // without requiring their products to be published or their order or relation to differ from a published row.
  for (const x of batteryProblems({ version: 1, exported_at: exportedAt, ...all, counts: countsOf(all) }, { source: true })) if (!problems.includes(x)) problems.push(`source rows: ${x}`);
  if (problems.length) throw new Error(problems.join('\n'));
  return snapshot;
}

export function countsOf({ branches, nodes, relations }) {
  const by = (list, f, keys) => Object.fromEntries(Object.keys(keys).map((k) => [k, list.filter((x) => x[f] === k).length]));
  return { branches: branches.length, branches_by_scope: by(branches, 'scope_type', SCOPE_TYPES), nodes: nodes.length, nodes_by_type: by(nodes, 'node_type', NODE_TYPES), relations: relations.length, relations_by_evidence: by(relations, 'evidence_status', EVIDENCE), relations_by_type: by(relations, 'relation_type', RELATION_TYPES) };
}

// Every problem of a public snapshot (empty when valid). Used by the exporter, CI, the generator and the Worker.
// `source: true` checks every source row (drafts included) for shape only.
export function batteryProblems(s, { componentIds, source = false } = {}) {
  const problems = [];
  if (!s || typeof s !== 'object' || Array.isArray(s) || s.version !== 1) return ['Invalid battery supply chain snapshot'];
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
  const branches = new Map();
  const orders = new Set();
  for (const b of s.branches) {
    if (!shape('branches', b) || !seen('branches', b)) continue;
    branches.set(b.branch_id, b);
    if (!Object.hasOwn(SCOPE_TYPES, b.scope_type)) p('branches', b, 'unknown scope_type');
    if (!Number.isInteger(b.display_order) || b.display_order < 1 || b.display_order > 20 || (!source && orders.has(b.display_order))) p('branches', b, 'display_order must be a unique integer 1-20');
    orders.add(b.display_order);
    for (const f of ['name', 'summary', 'reference_identity', 'design_revision', 'rights_note', 'applies_to', 'not_universal', 'knowledge_gap', 'qualification_question']) if (!text(b[f], f === 'name' || f === 'reference_identity' ? 200 : 2000)) p('branches', b, `invalid ${f}`);
    if (b.rights_url !== '' && !isUrl(b.rights_url)) p('branches', b, 'invalid rights_url');
    const anchors = cidList(b.anchor_component_ids, 6);
    const context = cidList(b.context_component_ids, 6);
    if (!anchors) p('branches', b, 'anchor_component_ids must be a JSON array of up to 6 exact CMP ids');
    if (!context) p('branches', b, 'context_component_ids must be a JSON array of up to 6 exact CMP ids');
    if (anchors && context) {
      if (b.context_component_ids.some((c) => b.anchor_component_ids.includes(c))) p('branches', b, 'a product is either an identified constituent or context in a branch, never both');
      published('branches', b, [...b.anchor_component_ids, ...b.context_component_ids]);
    }
    // An illustrative architecture never identifies a catalogue product as one of its parts.
    if (b.scope_type === 'illustrative_architecture' && anchors && b.anchor_component_ids.length) p('branches', b, 'an illustrative architecture has no identified catalogue constituents; products appear only as context');
  }
  const nodes = new Map();
  const nodeOrder = new Set();
  const roots = new Map();
  for (const n of s.nodes) {
    if (!shape('nodes', n) || !seen('nodes', n)) continue;
    nodes.set(n.node_id, n);
    const b = branches.get(n.branch_id);
    if (!Object.hasOwn(NODE_TYPES, n.node_type)) p('nodes', n, 'unknown node_type');
    if (!b) p('nodes', n, 'branch_id must be a published branch');
    if (!Number.isInteger(n.display_order) || n.display_order < 1 || n.display_order > 60) p('nodes', n, 'display_order must be an integer 1-60');
    const key = `${n.branch_id}:${n.display_order}`; if (!source && nodeOrder.has(key)) p('nodes', n, 'display_order repeated in its branch'); nodeOrder.add(key);
    for (const f of ['name', 'function', 'revision_scope', 'limitations']) if (!text(n[f], f === 'name' ? 160 : 2000)) p('nodes', n, `invalid ${f}`);
    if (!optText(n.organisation, 160)) p('nodes', n, 'invalid organisation');
    if (!optText(n.designators, 300)) p('nodes', n, 'invalid designators');
    if (n.node_type === 'design_root') { if (roots.has(n.branch_id)) p('nodes', n, 'a branch has exactly one design_root'); roots.set(n.branch_id, n.node_id); }
    if (!cidList(n.component_ids, 1)) p('nodes', n, 'component_ids must be a JSON array of at most one exact CMP id');
    else {
      if ((n.node_type === 'component_reference') !== (n.component_ids.length === 1)) p('nodes', n, 'only a component_reference names a Components product, and it names exactly one');
      if (n.component_ids.length && b) {
        if (b.scope_type !== 'reference_design') p('nodes', n, 'a catalogue product node belongs only to a reference design branch');
        if (!b.anchor_component_ids?.includes?.(n.component_ids[0])) p('nodes', n, 'a catalogue product node must be one of its branch\'s anchor_component_ids');
      }
      published('nodes', n, n.component_ids);
    }
    // Reference designators come from the stated BOM of a reference design; a generic node has none.
    if (n.designators !== '' && b && b.scope_type !== 'reference_design') p('nodes', n, 'only a reference design node lists BOM designators');
    if (!Array.isArray(n.sources) || n.sources.length < 1 || n.sources.length > 6) p('nodes', n, 'sources must list 1-6 sources');
    else for (const src of n.sources) {
      if (!src || typeof src !== 'object' || Array.isArray(src) || Object.keys(src).sort().join() !== SOURCE_KEYS) { p('nodes', n, 'each source needs exactly url, publisher, locator, revision and source_date'); continue; }
      if (!isUrl(src.url) || !text(src.publisher, 160) || !text(src.locator, 300) || !text(src.revision, 200) || (src.source_date !== '' && !isDate(src.source_date))) p('nodes', n, 'invalid source');
    }
    if (!Array.isArray(n.open_questions) || n.open_questions.length > 6 || n.open_questions.some((q) => !text(q, 400))) p('nodes', n, 'open_questions must be a JSON array of up to 6 strings');
  }
  for (const b of s.branches) {
    if (!branches.has(b.branch_id)) continue;
    const entry = nodes.get(b.entry_node_id);
    if (!entry || entry.branch_id !== b.branch_id || entry.node_type !== 'design_root') p('branches', b, 'entry_node_id must be the branch\'s own design_root node, never a catalogue product');
    if (!source && Array.isArray(b.anchor_component_ids)) for (const c of b.anchor_component_ids) {
      if (![...nodes.values()].some((n) => n.branch_id === b.branch_id && n.node_type === 'component_reference' && n.component_ids?.[0] === c)) p('branches', b, `${c} is an anchor without its catalogue product node`);
    }
  }
  const triples = new Set();
  const contained = new Set();
  for (const r of s.relations) {
    if (!shape('relations', r) || !seen('relations', r)) continue;
    const from = nodes.get(r.from_node_id);
    const to = nodes.get(r.to_node_id);
    if (!from || !to) { p('relations', r, 'both ends must be published nodes'); continue; }
    if (r.from_node_id === r.to_node_id) p('relations', r, 'self-relation');
    // The two scopes never mix: a relation stays inside one branch.
    if (from.branch_id !== to.branch_id) p('relations', r, 'a relation joins two nodes of the same branch');
    const t = `${r.from_node_id}|${r.to_node_id}|${r.relation_type}`;
    if (!source && triples.has(t)) p('relations', r, 'duplicate relation'); triples.add(t);
    if (!Object.hasOwn(RELATION_TYPES, r.relation_type)) p('relations', r, 'unknown relation_type');
    else {
      const [fa, ta] = ENDS[r.relation_type];
      if (!fa.includes(from.node_type) || !ta.includes(to.node_type)) p('relations', r, `${r.relation_type} cannot join a ${from.node_type} to a ${to.node_type}`);
    }
    if (!Object.hasOwn(EVIDENCE, r.evidence_status)) p('relations', r, 'unknown evidence_status');
    if (DOCUMENTED_ONLY.has(r.relation_type) && r.evidence_status !== 'documented_relationship') p('relations', r, 'a documented absence must be stated by its source');
    if (r.relation_type === 'contains' && to.node_type === 'component_reference' && r.evidence_status === 'documented_relationship') contained.add(r.to_node_id);
    for (const f of ['claim', 'revision_scope', 'limitations']) if (!text(r[f])) p('relations', r, `invalid ${f}`);
    if (!optText(r.condition)) p('relations', r, 'invalid condition');
    const sourced = r.source_url !== '' || r.source_publisher !== '' || r.source_locator !== '' || r.source_revision !== '';
    if (r.evidence_status !== 'hypothesis' || sourced) {
      if (!isUrl(r.source_url) || !text(r.source_publisher, 160) || !text(r.source_locator, 300) || !text(r.source_revision, 200)) p('relations', r, 'documented and general relations need a https source, publisher, locator and revision');
    }
    if (r.source_date !== '' && !isDate(r.source_date)) p('relations', r, 'invalid source_date');
  }
  // An identified catalogue product is in the design because the source lists it there.
  if (!source) for (const n of nodes.values()) if (n.node_type === 'component_reference' && !contained.has(n.node_id)) p('nodes', n, 'a catalogue product node needs a documented contains relation from its design');
  if (JSON.stringify(s.counts) !== JSON.stringify(countsOf(s))) problems.push('counts do not match the rows');
  return problems;
}

export class BatteryQueryError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}

// The public answer for the HTTP route, MCP tool and CLI: the whole snapshot, or one node or component filter. A
// component filter matches the identified catalogue product nodes of a reference design (their role in that design,
// never the design's BOM as the product's own parts) and the branches' context products (the branch only, no nodes).
export function queryBattery(s, { node, component } = {}) {
  if (node !== undefined && component !== undefined) throw new BatteryQueryError('unsupported_atlas_parameters', 400);
  const meta = { version: s.version, exported_at: s.exported_at, scope_types: SCOPE_TYPES, evidence_statuses: EVIDENCE, counts: s.counts };
  if (node === undefined && component === undefined) return { atlas: ATLAS_ID, ...meta, filter: null, branches: s.branches, nodes: s.nodes, relations: s.relations };
  if (node !== undefined) {
    if (typeof node !== 'string' || !NODE_ID.test(node)) throw new BatteryQueryError('unsupported_atlas_parameters', 400);
    if (!s.nodes.some((n) => n.node_id === node)) throw new BatteryQueryError('unknown_node', 404);
    return { atlas: ATLAS_ID, ...meta, filter: { node }, ...neighbourhood(s, new Set([node])) };
  }
  if (typeof component !== 'string' || !COMPONENT_ID.test(component)) throw new BatteryQueryError('unsupported_atlas_parameters', 400);
  const seeds = new Set(s.nodes.filter((n) => n.component_ids.includes(component)).map((n) => n.node_id));
  const context = s.branches.filter((b) => b.context_component_ids.includes(component));
  if (!seeds.size && !context.length) throw new BatteryQueryError('unknown_component', 404);
  const out = neighbourhood(s, seeds);
  // A context product returns its branch only, with no nodes or relations: it does not receive any part of the design.
  const branches = s.branches.filter((b) => out.branches.includes(b) || context.includes(b));
  const role = seeds.size ? 'identified_constituent' : 'context_only';
  return { atlas: ATLAS_ID, ...meta, filter: { component }, component_role: role, context_only: !seeds.size, branches, nodes: out.nodes, relations: out.relations };
}

// The neighbourhood of a set of nodes: the nodes, every relation touching them, the nodes at the other end and their
// branch (battery nodes carry one branch_id, so a neighbourhood never crosses scopes). Same order as the snapshot.
function neighbourhood(s, seeds) {
  const relations = s.relations.filter((r) => seeds.has(r.from_node_id) || seeds.has(r.to_node_id));
  const keep = new Set([...seeds, ...relations.flatMap((r) => [r.from_node_id, r.to_node_id])]);
  const nodes = s.nodes.filter((n) => keep.has(n.node_id));
  const branchIds = new Set(nodes.map((n) => n.branch_id));
  return { branches: s.branches.filter((b) => branchIds.has(b.branch_id)), nodes, relations };
}
