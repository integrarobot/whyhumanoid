// Force/torque sensing supply chain (9 Dec 2026, WH-20261209-FORCE-TORQUE-SUPPLY-CHAIN): the pure contract shared by the
// exporter, the web generator, the HTTP API and the MCP tool. Three optional native master tabs; one public snapshot.
// Two scopes that never mix: a manufacturer's family-level transduction and integration architecture (silicon strain
// gauges on a machined elastic body; never the bill of materials of a model) and one documented measurement
// configuration, pinned to the manual revision and figure that illustrate it (its alternatives are not installed parts).
// Every node states how far it applies: to the family, to the illustrated configuration, or to each individual sensor
// (serial-specific calibration data, whose values are never published). A catalogue product is never the root of a
// branch. No filesystem, database, network or conversion. Contract: ops/force-torque-supply-chain/master-contract.md.
import { isDate, isUrl, text, optText, isExportedAt, readTabs } from '../supply-chain/common.js';

export const FILE = 'data/components/force-torque-sensing-supply-chain.json';
export const ATLAS_ID = 'force-torque-sensing-supply-chain';
export const PAGE_PATH = '/components/force-torque-sensing-supply-chain/';

export const TABS = Object.freeze({
  branches: 'Force Torque Supply Chain Branches',
  nodes: 'Force Torque Supply Chain Nodes',
  relations: 'Force Torque Supply Chain Relations',
});
export const HEADERS = Object.freeze({
  branches: 'branch_id|display_order|scope_type|name|summary|reference_identity|document_revision|anchor_component_ids|context_component_ids|rights_note|rights_url|applies_to|not_universal|knowledge_gap|qualification_question|entry_node_id|checked_at|status'.split('|'),
  nodes: 'node_id|branch_id|display_order|node_type|scope_level|name|function|component_ids|organisation|revision_scope|sources|checked_at|limitations|open_questions|status'.split('|'),
  relations: 'relation_id|from_node_id|to_node_id|relation_type|evidence_status|claim|revision_scope|condition|source_url|source_publisher|source_locator|source_revision|source_date|checked_at|limitations|status'.split('|'),
});

export const SCOPE_TYPES = Object.freeze({
  family_architecture: { label: 'Family architecture', text: 'How one manufacturer describes the transduction and integration architecture of a sensor family. It is not the bill of materials, construction or supplier list of any model, and it does not describe other sensing principles.' },
  documented_configuration: { label: 'Documented configuration', text: 'One measurement system as a manufacturer manual illustrates it, frozen to that manual revision. Its alternative interfaces are not installed parts of it, and it is not a qualified product, a humanoid installation or a safety function.' },
});
// How far a node applies. The family level is never a model's composition; an illustrated configuration node is that
// figure's item; serial-specific data exist for each individual sensor and are never published or inferred.
export const SCOPE_LEVELS = Object.freeze({
  family: { label: 'Family level', text: 'Described for the sensor family, not established for a particular model.' },
  illustrated_configuration: { label: 'Illustrated configuration', text: 'An item of the configuration as the cited manual illustrates it.' },
  serial_specific: { label: 'Each individual sensor', text: 'Exists separately for each sensor serial number. No values are published here.' },
});
export const NODE_TYPES = Object.freeze({
  design_root: 'System',
  component_reference: 'Catalogue product',
  subassembly: 'Functional block',
  part: 'Part',
  process: 'Operation',
  equipment: 'Equipment',
  firmware_software: 'Software',
  interface: 'Signal or interface',
  data_artifact: 'Calibration data',
  operating_condition: 'Operating limit',
});
export const RELATION_TYPES = Object.freeze({
  contains: 'contains',
  mounted_on: 'is mounted on',
  connected_to: 'is connected to',
  powers: 'powers',
  feeds: 'feeds',
  runs_on: 'runs on',
  carried_out_by: 'is carried out by',
  produces: 'produces',
  uses_data: 'uses',
  applies_to: 'applies to',
  limited_by: 'is limited by',
  distinct_from: 'is distinct from',
  used_with_externally: 'can be used with, outside the configuration,',
});
export const EVIDENCE = Object.freeze({
  documented_relationship: { label: 'Documented relationship', text: 'The cited manufacturer source states the relationship for the revision shown. It is the manufacturer\'s statement, not an independent test, and it does not establish a model\'s bill of materials or an installation in any robot.' },
  general_dependency: { label: 'General technical dependency', text: 'Explains how this kind of measurement system generally works, not a model\'s bill of materials, construction or commercial supplier.' },
  hypothesis: { label: 'Not established', text: 'A hypothesis or open link that no reviewed source documents.' },
});
const STATUSES = ['published', 'draft'];
// Which node types each relation type may join (from, to). A catalogue product is never a container or a system root.
const ENDS = Object.freeze({
  contains: [['design_root', 'subassembly'], ['subassembly', 'part', 'component_reference', 'interface', 'equipment', 'firmware_software']],
  mounted_on: [['part'], ['part', 'subassembly']],
  connected_to: [['part', 'subassembly', 'component_reference'], ['part', 'subassembly', 'component_reference', 'equipment']],
  // A powered interface box is a functional block (IFPS-1 powers a Nano or Mini transducer, DAQ-25 Section 2.6).
  powers: [['part', 'subassembly', 'equipment'], ['part', 'subassembly', 'component_reference']],
  feeds: [['part', 'subassembly', 'component_reference', 'interface'], ['subassembly', 'part', 'interface', 'process', 'equipment']],
  runs_on: [['firmware_software'], ['equipment']],
  carried_out_by: [['process'], ['firmware_software', 'equipment']],
  produces: [['process', 'subassembly'], ['data_artifact', 'interface']],
  uses_data: [['process', 'firmware_software'], ['data_artifact']],
  applies_to: [['process'], ['interface']],
  limited_by: [['part', 'subassembly', 'component_reference', 'interface', 'process'], ['operating_condition']],
  distinct_from: [['process'], ['process']],
  used_with_externally: [['design_root'], ['process', 'part', 'equipment', 'firmware_software']],
});
// A distinction between operations is a statement of the source, never an inference.
const DOCUMENTED_ONLY = new Set(['distinct_from']);
// Which scope levels each branch scope admits.
const LEVELS_BY_SCOPE = Object.freeze({ family_architecture: ['family'], documented_configuration: ['illustrated_configuration', 'serial_specific'] });
// Serial-specific nodes are the individual calibration and its data, never hardware.
const SERIAL_TYPES = new Set(['process', 'data_artifact']);

const ID = { branches: /^ftsc_b_[a-z0-9_]{2,60}$/, nodes: /^ftsc_n_[a-z0-9_]{2,60}$/, relations: /^ftsc_r_[a-z0-9_]{2,60}$/ };
export const NODE_ID = ID.nodes;
export const COMPONENT_ID = /^CMP-[A-Z]{3}-\d{3}$/;
const KEY = { branches: 'branch_id', nodes: 'node_id', relations: 'relation_id' };
const SOURCE_KEYS = 'locator,publisher,revision,source_date,url';

// Parse the tab rows of a private workbook export into the public snapshot. Returns null when none of the three tabs
// exists; throws when only some exist, or on any problem. `componentIds`: the published Components ids.
export function fromWorkbook(book, exportedAt, { componentIds } = {}) {
  const rows = readTabs(book, TABS, HEADERS, 'Force/torque sensing supply chain');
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
  problems.push(...forceTorqueProblems(snapshot, { componentIds }));
  // Draft rows get the same shape checks over the whole source (types, vocabularies, dates, sources, unique ids),
  // without requiring their products to be published or their order or relation to differ from a published row.
  for (const x of forceTorqueProblems({ version: 1, exported_at: exportedAt, ...all, counts: countsOf(all) }, { source: true })) if (!problems.includes(x)) problems.push(`source rows: ${x}`);
  if (problems.length) throw new Error(problems.join('\n'));
  return snapshot;
}

export function countsOf({ branches, nodes, relations }) {
  const by = (list, f, keys) => Object.fromEntries(Object.keys(keys).map((k) => [k, list.filter((x) => x[f] === k).length]));
  return { branches: branches.length, branches_by_scope: by(branches, 'scope_type', SCOPE_TYPES), nodes: nodes.length, nodes_by_type: by(nodes, 'node_type', NODE_TYPES), nodes_by_scope_level: by(nodes, 'scope_level', SCOPE_LEVELS), relations: relations.length, relations_by_evidence: by(relations, 'evidence_status', EVIDENCE), relations_by_type: by(relations, 'relation_type', RELATION_TYPES) };
}

// Every problem of a public snapshot (empty when valid). Used by the exporter, CI, the generator and the Worker.
// `source: true` checks every source row (drafts included) for shape only.
export function forceTorqueProblems(s, { componentIds, source = false } = {}) {
  const problems = [];
  if (!s || typeof s !== 'object' || Array.isArray(s) || s.version !== 1) return ['Invalid force/torque sensing supply chain snapshot'];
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
    for (const f of ['name', 'summary', 'reference_identity', 'document_revision', 'rights_note', 'applies_to', 'not_universal', 'knowledge_gap', 'qualification_question']) if (!text(b[f], f === 'name' || f === 'reference_identity' ? 200 : 2000)) p('branches', b, `invalid ${f}`);
    if (b.rights_url !== '' && !isUrl(b.rights_url)) p('branches', b, 'invalid rights_url');
    const anchors = cidList(b.anchor_component_ids, 6);
    const context = cidList(b.context_component_ids, 6);
    if (!anchors) p('branches', b, 'anchor_component_ids must be a JSON array of up to 6 exact CMP ids');
    if (!context) p('branches', b, 'context_component_ids must be a JSON array of up to 6 exact CMP ids');
    if (anchors && context) {
      if (b.context_component_ids.some((c) => b.anchor_component_ids.includes(c))) p('branches', b, 'a product is either an identified constituent or context in a branch, never both');
      published('branches', b, [...b.anchor_component_ids, ...b.context_component_ids]);
    }
    // A family architecture never identifies a catalogue product as one of its parts.
    if (b.scope_type === 'family_architecture' && anchors && b.anchor_component_ids.length) p('branches', b, 'a family architecture has no identified catalogue constituents; products appear only as context');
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
    if (!Object.hasOwn(SCOPE_LEVELS, n.scope_level)) p('nodes', n, 'unknown scope_level');
    else {
      if (b && LEVELS_BY_SCOPE[b.scope_type] && !LEVELS_BY_SCOPE[b.scope_type].includes(n.scope_level)) p('nodes', n, `scope_level ${n.scope_level} does not belong to a ${b.scope_type} branch`);
      if (n.scope_level === 'serial_specific' && !SERIAL_TYPES.has(n.node_type)) p('nodes', n, 'only a calibration operation or its data is serial-specific');
    }
    if (!Number.isInteger(n.display_order) || n.display_order < 1 || n.display_order > 60) p('nodes', n, 'display_order must be an integer 1-60');
    const key = `${n.branch_id}:${n.display_order}`; if (!source && nodeOrder.has(key)) p('nodes', n, 'display_order repeated in its branch'); nodeOrder.add(key);
    for (const f of ['name', 'function', 'revision_scope', 'limitations']) if (!text(n[f], f === 'name' ? 160 : 2000)) p('nodes', n, `invalid ${f}`);
    if (!optText(n.organisation, 160)) p('nodes', n, 'invalid organisation');
    if (n.node_type === 'design_root') { if (roots.has(n.branch_id)) p('nodes', n, 'a branch has exactly one design_root'); roots.set(n.branch_id, n.node_id); }
    if (!cidList(n.component_ids, 1)) p('nodes', n, 'component_ids must be a JSON array of at most one exact CMP id');
    else {
      if ((n.node_type === 'component_reference') !== (n.component_ids.length === 1)) p('nodes', n, 'only a component_reference names a Components product, and it names exactly one');
      if (n.component_ids.length && b) {
        if (b.scope_type !== 'documented_configuration') p('nodes', n, 'a catalogue product node belongs only to a documented configuration branch');
        if (!b.anchor_component_ids?.includes?.(n.component_ids[0])) p('nodes', n, 'a catalogue product node must be one of its branch\'s anchor_component_ids');
      }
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
    if (DOCUMENTED_ONLY.has(r.relation_type) && r.evidence_status !== 'documented_relationship') p('relations', r, 'a distinction between operations must be stated by its source');
    if (r.relation_type === 'contains' && to.node_type === 'component_reference' && r.evidence_status === 'documented_relationship') contained.add(r.to_node_id);
    for (const f of ['claim', 'revision_scope', 'limitations']) if (!text(r[f])) p('relations', r, `invalid ${f}`);
    if (!optText(r.condition)) p('relations', r, 'invalid condition');
    const sourced = r.source_url !== '' || r.source_publisher !== '' || r.source_locator !== '' || r.source_revision !== '';
    if (r.evidence_status !== 'hypothesis' || sourced) {
      if (!isUrl(r.source_url) || !text(r.source_publisher, 160) || !text(r.source_locator, 300) || !text(r.source_revision, 200)) p('relations', r, 'documented and general relations need a https source, publisher, locator and revision');
    }
    if (r.source_date !== '' && !isDate(r.source_date)) p('relations', r, 'invalid source_date');
  }
  // An identified catalogue product is in the configuration because the source lists it there.
  if (!source) for (const n of nodes.values()) if (n.node_type === 'component_reference' && !contained.has(n.node_id)) p('nodes', n, 'a catalogue product node needs a documented contains relation from its system');
  if (JSON.stringify(s.counts) !== JSON.stringify(countsOf(s))) problems.push('counts do not match the rows');
  return problems;
}

export class ForceTorqueQueryError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}

// The public answer for the HTTP route, MCP tool and CLI: the whole snapshot, or one node or component filter. A
// component filter matches identified catalogue product nodes (their role in that configuration, never the system's
// other items as the product's own parts) and the branches' context products (the branch only, no nodes).
export function queryForceTorque(s, { node, component } = {}) {
  if (node !== undefined && component !== undefined) throw new ForceTorqueQueryError('unsupported_atlas_parameters', 400);
  const meta = { version: s.version, exported_at: s.exported_at, scope_types: SCOPE_TYPES, scope_levels: SCOPE_LEVELS, evidence_statuses: EVIDENCE, counts: s.counts };
  if (node === undefined && component === undefined) return { atlas: ATLAS_ID, ...meta, filter: null, branches: s.branches, nodes: s.nodes, relations: s.relations };
  if (node !== undefined) {
    if (typeof node !== 'string' || !NODE_ID.test(node)) throw new ForceTorqueQueryError('unsupported_atlas_parameters', 400);
    if (!s.nodes.some((n) => n.node_id === node)) throw new ForceTorqueQueryError('unknown_node', 404);
    return { atlas: ATLAS_ID, ...meta, filter: { node }, ...neighbourhood(s, new Set([node])) };
  }
  if (typeof component !== 'string' || !COMPONENT_ID.test(component)) throw new ForceTorqueQueryError('unsupported_atlas_parameters', 400);
  const seeds = new Set(s.nodes.filter((n) => n.component_ids.includes(component)).map((n) => n.node_id));
  const context = s.branches.filter((b) => b.context_component_ids.includes(component));
  if (!seeds.size && !context.length) throw new ForceTorqueQueryError('unknown_component', 404);
  const out = neighbourhood(s, seeds);
  // A context product returns its branches only, with no nodes or relations: it receives no part of the system.
  const branches = s.branches.filter((b) => out.branches.includes(b) || context.includes(b));
  const role = seeds.size ? 'identified_constituent' : 'context_only';
  return { atlas: ATLAS_ID, ...meta, filter: { component }, component_role: role, context_only: !seeds.size, branches, nodes: out.nodes, relations: out.relations };
}

// The neighbourhood of a set of nodes: the nodes, every relation touching them, the nodes at the other end and their
// branch. Nodes carry one branch_id (no node is shared between scopes), so a neighbourhood never crosses scopes. This
// is deliberately local: the shared helper in ../supply-chain/common.js reads branch_ids arrays. Same order as the snapshot.
function neighbourhood(s, seeds) {
  const relations = s.relations.filter((r) => seeds.has(r.from_node_id) || seeds.has(r.to_node_id));
  const keep = new Set([...seeds, ...relations.flatMap((r) => [r.from_node_id, r.to_node_id])]);
  const nodes = s.nodes.filter((n) => keep.has(n.node_id));
  const branchIds = new Set(nodes.map((n) => n.branch_id));
  return { branches: s.branches.filter((b) => branchIds.has(b.branch_id)), nodes, relations };
}
