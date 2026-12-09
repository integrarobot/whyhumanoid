// Power electronics and motor control supply chain (9 Dec 2026, WH-20261209-POWER-ELECTRONICS-SUPPLY-CHAIN): the pure
// contract shared by the exporter, the web generator, the HTTP API and the MCP tool. Three optional native master tabs;
// one public snapshot. Version 1 has one documented board, frozen to the manual revision that documents it: what sits
// between a DC bus and a motor's phases. Every node states its population on that board: fitted, not mounted, open by
// default, a function embedded in the controller IC, a function that depends on firmware, an alternative configuration
// or something outside the board. Unfitted, open and alternative items can never be joined as installed parts. A
// catalogue product is never the root of a branch and never contains the rest of the board. No filesystem, database,
// network or conversion. Contract: ops/power-electronics-supply-chain/master-contract.md.
import { isDate, isUrl, text, optText, isExportedAt, readTabs } from '../supply-chain/common.js';

export const FILE = 'data/components/power-electronics-motor-control-supply-chain.json';
export const ATLAS_ID = 'power-electronics-motor-control-supply-chain';
export const PAGE_PATH = '/components/power-electronics-motor-control-supply-chain/';

export const TABS = Object.freeze({
  branches: 'Power Electronics Supply Chain Branches',
  nodes: 'Power Electronics Supply Chain Nodes',
  relations: 'Power Electronics Supply Chain Relations',
});
export const HEADERS = Object.freeze({
  branches: 'branch_id|display_order|scope_type|name|summary|board_identity|document_revision|ic_document_revision|anchor_component_ids|context_component_ids|rights_note|rights_url|applies_to|not_universal|knowledge_gap|qualification_question|entry_node_id|checked_at|status'.split('|'),
  nodes: 'node_id|branch_id|display_order|node_type|population|name|function|designators|component_ids|organisation|revision_scope|sources|checked_at|limitations|open_questions|status'.split('|'),
  relations: 'relation_id|from_node_id|to_node_id|relation_type|evidence_status|claim|revision_scope|condition|source_url|source_publisher|source_locator|source_revision|source_date|checked_at|limitations|status'.split('|'),
});

export const SCOPE_TYPES = Object.freeze({
  documented_board: { label: 'Documented board', text: 'One evaluation board as its manufacturer documents it, frozen to that manual revision. Its bill of materials establishes the composition of that revision only: not a current supply relationship, a qualified substitution, a complete robot drive or a humanoid installation.' },
});
// How each item exists on the documented board. Only fitted items are installed parts of it.
export const POPULATIONS = Object.freeze({
  system: { label: 'System boundary', text: 'The documented board as a whole.' },
  fitted: { label: 'Fitted', text: 'Listed as mounted on the documented board.' },
  not_mounted: { label: 'Not mounted', text: 'A position or predisposition that the documented board leaves unfitted. Not an installed part.' },
  open_by_default: { label: 'Open by default', text: 'A jumper position left open as supplied. Not an installed conductive link.' },
  embedded_in_ic: { label: 'Inside the controller IC', text: 'A function of the system-in-package, not a separate board part.' },
  firmware_dependent: { label: 'Depends on firmware', text: 'A function or software requiring firmware configuration. An installed binary or active settings are not established unless the cited source says so.' },
  alternative_configuration: { label: 'Alternative configuration', text: 'A reconfiguration of the board, not its default population.' },
  external: { label: 'Outside the board', text: 'Needed to use the board but outside it and its bill of materials.' },
});
export const NODE_TYPES = Object.freeze({
  design_root: 'System',
  component_reference: 'Catalogue product',
  embedded_function: 'Function inside the IC',
  functional_block: 'Functional block',
  part: 'Board part',
  interface: 'Connector or interface',
  firmware_software: 'Software',
  external_equipment: 'External equipment',
});
// Which populations each node type admits.
const POPULATIONS_BY_TYPE = Object.freeze({
  design_root: ['system'],
  component_reference: ['fitted'],
  embedded_function: ['embedded_in_ic', 'firmware_dependent'],
  functional_block: ['fitted', 'not_mounted', 'alternative_configuration'],
  part: ['fitted', 'not_mounted', 'open_by_default'],
  interface: ['fitted', 'not_mounted'],
  firmware_software: ['external', 'firmware_dependent'],
  external_equipment: ['external'],
});
export const RELATION_TYPES = Object.freeze({
  contains: 'contains',
  configured_as: 'is configured, as supplied, for',
  alternative_to: 'is an alternative configuration to',
  predisposed_for: 'has an unfitted or open position for',
  integrates: 'integrates',
  drives: 'drives',
  charges: 'charges',
  connected_to: 'is connected to',
  powers: 'powers',
  feeds: 'feeds a signal to',
  monitors: 'monitors',
  can_stop: 'can stop, once firmware enables it,',
  enabled_by: 'is enabled only by',
  configures: 'sets the mode of',
  placed_near: 'is placed near',
  cools: 'cools',
  thermal_interface_for: 'is the thermal interface for',
  programs: 'programs and debugs',
  generated_by: 'is generated with',
  runs_on: 'runs on',
  distinct_from: 'is distinct from',
});
export const EVIDENCE = Object.freeze({
  documented_relationship: { label: 'Documented relationship', text: 'The cited manufacturer source states the relationship for the revision shown. It is the manufacturer\'s statement, not an independent test, and it does not establish a current supply relationship or an installation in any robot.' },
  general_dependency: { label: 'General technical dependency', text: 'Explains how this kind of motor drive generally works, not a statement of the cited board\'s documentation.' },
  hypothesis: { label: 'Not established', text: 'A hypothesis or open link that no reviewed source documents.' },
});
const STATUSES = ['published', 'draft'];
// Which node types each relation type may join (from, to).
const ENDS = Object.freeze({
  contains: [['design_root', 'functional_block'], ['part', 'functional_block', 'component_reference', 'interface']],
  configured_as: [['design_root'], ['functional_block']],
  alternative_to: [['functional_block'], ['functional_block']],
  predisposed_for: [['design_root'], ['part', 'functional_block', 'interface']],
  integrates: [['component_reference', 'embedded_function'], ['embedded_function']],
  drives: [['embedded_function'], ['functional_block']],
  charges: [['embedded_function'], ['part']],
  connected_to: [['part', 'functional_block', 'interface', 'embedded_function', 'external_equipment'], ['part', 'functional_block', 'interface', 'embedded_function', 'external_equipment']],
  powers: [['part', 'interface', 'functional_block', 'embedded_function', 'external_equipment'], ['part', 'functional_block', 'interface', 'embedded_function']],
  feeds: [['part', 'interface', 'functional_block', 'embedded_function'], ['embedded_function']],
  monitors: [['embedded_function'], ['functional_block']],
  can_stop: [['embedded_function'], ['embedded_function']],
  enabled_by: [['embedded_function'], ['firmware_software']],
  configures: [['part'], ['embedded_function']],
  placed_near: [['part'], ['functional_block']],
  cools: [['part'], ['functional_block']],
  thermal_interface_for: [['part'], ['part']],
  programs: [['functional_block'], ['embedded_function']],
  generated_by: [['firmware_software'], ['firmware_software']],
  runs_on: [['firmware_software'], ['embedded_function']],
  distinct_from: [['part', 'functional_block', 'interface', 'embedded_function', 'component_reference'], ['part', 'functional_block', 'interface', 'embedded_function', 'component_reference']],
});
// The only relation types that may touch an item that is not on the board as supplied. Nothing else can imply that an
// unfitted position, an open jumper or an alternative configuration is installed.
const NOT_INSTALLED_TYPES = Object.freeze({
  not_mounted: ['predisposed_for', 'distinct_from'],
  open_by_default: ['predisposed_for', 'configures', 'distinct_from'],
  alternative_configuration: ['alternative_to', 'distinct_from'],
});
// Relations whose ends must both be fitted (or the board itself).
const INSTALLED_ONLY = new Set(['contains', 'configured_as']);
// A distinction, a firmware dependency and a stop condition are statements of the source, never inferences.
const DOCUMENTED_ONLY = new Set(['distinct_from', 'can_stop', 'enabled_by', 'predisposed_for', 'alternative_to', 'configured_as']);
// These need their condition written out.
const NEEDS_CONDITION = new Set(['can_stop']);

const ID = { branches: /^pesc_b_[a-z0-9_]{2,60}$/, nodes: /^pesc_n_[a-z0-9_]{2,60}$/, relations: /^pesc_r_[a-z0-9_]{2,60}$/ };
export const NODE_ID = ID.nodes;
export const COMPONENT_ID = /^CMP-[A-Z]{3}-\d{3}$/;
const KEY = { branches: 'branch_id', nodes: 'node_id', relations: 'relation_id' };
const SOURCE_KEYS = 'locator,publisher,revision,source_date,url';

// Parse the tab rows of a private workbook export into the public snapshot. Returns null when none of the three tabs
// exists; throws when only some exist, or on any problem. `componentIds`: the published Components ids.
export function fromWorkbook(book, exportedAt, { componentIds } = {}) {
  const rows = readTabs(book, TABS, HEADERS, 'Power electronics and motor control supply chain');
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
  problems.push(...powerElectronicsProblems(snapshot, { componentIds }));
  // Draft rows get the same shape checks over the whole source (types, vocabularies, dates, sources, unique ids),
  // without requiring their products to be published or their order or relation to differ from a published row.
  for (const x of powerElectronicsProblems({ version: 1, exported_at: exportedAt, ...all, counts: countsOf(all) }, { source: true })) if (!problems.includes(x)) problems.push(`source rows: ${x}`);
  if (problems.length) throw new Error(problems.join('\n'));
  return snapshot;
}

export function countsOf({ branches, nodes, relations }) {
  const by = (list, f, keys) => Object.fromEntries(Object.keys(keys).map((k) => [k, list.filter((x) => x[f] === k).length]));
  return { branches: branches.length, branches_by_scope: by(branches, 'scope_type', SCOPE_TYPES), nodes: nodes.length, nodes_by_type: by(nodes, 'node_type', NODE_TYPES), nodes_by_population: by(nodes, 'population', POPULATIONS), relations: relations.length, relations_by_evidence: by(relations, 'evidence_status', EVIDENCE), relations_by_type: by(relations, 'relation_type', RELATION_TYPES) };
}

// Every problem of a public snapshot (empty when valid). Used by the exporter, CI, the generator and the Worker.
// `source: true` checks every source row (drafts included) for shape only.
export function powerElectronicsProblems(s, { componentIds, source = false } = {}) {
  const problems = [];
  if (!s || typeof s !== 'object' || Array.isArray(s) || s.version !== 1) return ['Invalid power electronics supply chain snapshot'];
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
    for (const f of ['name', 'summary', 'board_identity', 'document_revision', 'ic_document_revision', 'rights_note', 'applies_to', 'not_universal', 'knowledge_gap', 'qualification_question']) if (!text(b[f], f === 'name' ? 200 : 2000)) p('branches', b, `invalid ${f}`);
    if (b.rights_url !== '' && !isUrl(b.rights_url)) p('branches', b, 'invalid rights_url');
    const anchors = cidList(b.anchor_component_ids, 6);
    const context = cidList(b.context_component_ids, 6);
    if (!anchors) p('branches', b, 'anchor_component_ids must be a JSON array of up to 6 exact CMP ids');
    if (!context) p('branches', b, 'context_component_ids must be a JSON array of up to 6 exact CMP ids');
    if (anchors && context) {
      if (b.context_component_ids.some((c) => b.anchor_component_ids.includes(c))) p('branches', b, 'a product is either an identified constituent or context in a branch, never both');
      published('branches', b, [...b.anchor_component_ids, ...b.context_component_ids]);
    }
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
    if (!Object.hasOwn(POPULATIONS, n.population)) p('nodes', n, 'unknown population');
    else if (POPULATIONS_BY_TYPE[n.node_type] && !POPULATIONS_BY_TYPE[n.node_type].includes(n.population)) p('nodes', n, `a ${n.node_type} cannot have population ${n.population}`);
    if (!Number.isInteger(n.display_order) || n.display_order < 1 || n.display_order > 80) p('nodes', n, 'display_order must be an integer 1-80');
    const key = `${n.branch_id}:${n.display_order}`; if (!source && nodeOrder.has(key)) p('nodes', n, 'display_order repeated in its branch'); nodeOrder.add(key);
    for (const f of ['name', 'function', 'revision_scope', 'limitations']) if (!text(n[f], f === 'name' ? 160 : 2000)) p('nodes', n, `invalid ${f}`);
    if (!optText(n.organisation, 160)) p('nodes', n, 'invalid organisation');
    if (!optText(n.designators, 200)) p('nodes', n, 'invalid designators');
    // Board designators belong to board items only; a function inside the IC, software or outside equipment has none.
    if (n.designators !== '' && ['embedded_function', 'firmware_software', 'external_equipment', 'design_root'].includes(n.node_type)) p('nodes', n, 'only a board item carries board designators');
    if (n.node_type === 'design_root') { if (roots.has(n.branch_id)) p('nodes', n, 'a branch has exactly one design_root'); roots.set(n.branch_id, n.node_id); }
    if (!cidList(n.component_ids, 1)) p('nodes', n, 'component_ids must be a JSON array of at most one exact CMP id');
    else {
      if ((n.node_type === 'component_reference') !== (n.component_ids.length === 1)) p('nodes', n, 'only a component_reference names a Components product, and it names exactly one');
      if (n.component_ids.length && b && !b.anchor_component_ids?.includes?.(n.component_ids[0])) p('nodes', n, 'a catalogue product node must be one of its branch\'s anchor_component_ids');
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
    if (from.branch_id !== to.branch_id) p('relations', r, 'a relation joins two nodes of the same branch');
    const t = `${r.from_node_id}|${r.to_node_id}|${r.relation_type}`;
    if (!source && triples.has(t)) p('relations', r, 'duplicate relation'); triples.add(t);
    if (!Object.hasOwn(RELATION_TYPES, r.relation_type)) p('relations', r, 'unknown relation_type');
    else {
      const [fa, ta] = ENDS[r.relation_type];
      if (!fa.includes(from.node_type) || !ta.includes(to.node_type)) p('relations', r, `${r.relation_type} cannot join a ${from.node_type} to a ${to.node_type}`);
      for (const end of [from, to]) {
        const allowed = NOT_INSTALLED_TYPES[end.population];
        if (allowed && !allowed.includes(r.relation_type)) p('relations', r, `a ${end.population} item can only be joined by ${allowed.join(', ')}`);
      }
      if (INSTALLED_ONLY.has(r.relation_type) && ![from, to].every((x) => x.population === 'fitted' || x.population === 'system')) p('relations', r, `${r.relation_type} joins only the board and its fitted items`);
      if (r.relation_type === 'predisposed_for' && !NOT_INSTALLED_TYPES[to.population]?.includes('predisposed_for')) p('relations', r, 'predisposed_for points only at a not-mounted or open item');
      if (r.relation_type === 'alternative_to' && (from.population !== 'alternative_configuration' || to.population !== 'fitted')) p('relations', r, 'alternative_to goes from an alternative configuration to the fitted default');
      if (r.relation_type === 'configures' && from.population !== 'open_by_default' && from.population !== 'fitted') p('relations', r, 'configures needs a jumper or a fitted part');
      if (NEEDS_CONDITION.has(r.relation_type) && r.condition === '') p('relations', r, `${r.relation_type} needs its condition`);
    }
    if (!Object.hasOwn(EVIDENCE, r.evidence_status)) p('relations', r, 'unknown evidence_status');
    if (DOCUMENTED_ONLY.has(r.relation_type) && r.evidence_status !== 'documented_relationship') p('relations', r, `${r.relation_type} must be stated by its source`);
    if (r.relation_type === 'contains' && to.node_type === 'component_reference' && from.node_type === 'design_root' && r.evidence_status === 'documented_relationship') contained.add(r.to_node_id);
    // A catalogue product never contains board parts: it only integrates its own functions.
    if (from.node_type === 'component_reference' && r.relation_type !== 'integrates' && r.relation_type !== 'distinct_from') p('relations', r, 'a catalogue product only integrates its own functions; it never contains, drives or powers board parts');
    for (const f of ['claim', 'revision_scope', 'limitations']) if (!text(r[f])) p('relations', r, `invalid ${f}`);
    if (!optText(r.condition)) p('relations', r, 'invalid condition');
    const sourced = r.source_url !== '' || r.source_publisher !== '' || r.source_locator !== '' || r.source_revision !== '';
    if (r.evidence_status !== 'hypothesis' || sourced) {
      if (!isUrl(r.source_url) || !text(r.source_publisher, 160) || !text(r.source_locator, 300) || !text(r.source_revision, 200)) p('relations', r, 'documented and general relations need a https source, publisher, locator and revision');
    }
    if (r.source_date !== '' && !isDate(r.source_date)) p('relations', r, 'invalid source_date');
  }
  // An identified catalogue product is on the board because the source lists it there.
  if (!source) for (const n of nodes.values()) if (n.node_type === 'component_reference' && !contained.has(n.node_id)) p('nodes', n, 'a catalogue product node needs a documented contains relation from its board');
  if (JSON.stringify(s.counts) !== JSON.stringify(countsOf(s))) problems.push('counts do not match the rows');
  return problems;
}

export class PowerElectronicsQueryError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}

// The public answer for the HTTP route, MCP tool and CLI: the whole snapshot, or one node or component filter. A
// component filter matches identified catalogue product nodes (their role on that board and the functions they
// integrate, never the board's other parts as the product's own) and the branches' context products (the branch only).
export function queryPowerElectronics(s, { node, component } = {}) {
  if (node !== undefined && component !== undefined) throw new PowerElectronicsQueryError('unsupported_atlas_parameters', 400);
  const meta = { version: s.version, exported_at: s.exported_at, scope_types: SCOPE_TYPES, populations: POPULATIONS, evidence_statuses: EVIDENCE, counts: s.counts };
  if (node === undefined && component === undefined) return { atlas: ATLAS_ID, ...meta, filter: null, branches: s.branches, nodes: s.nodes, relations: s.relations };
  if (node !== undefined) {
    if (typeof node !== 'string' || !NODE_ID.test(node)) throw new PowerElectronicsQueryError('unsupported_atlas_parameters', 400);
    if (!s.nodes.some((n) => n.node_id === node)) throw new PowerElectronicsQueryError('unknown_node', 404);
    return { atlas: ATLAS_ID, ...meta, filter: { node }, ...neighbourhood(s, new Set([node])) };
  }
  if (typeof component !== 'string' || !COMPONENT_ID.test(component)) throw new PowerElectronicsQueryError('unsupported_atlas_parameters', 400);
  const seeds = new Set(s.nodes.filter((n) => n.component_ids.includes(component)).map((n) => n.node_id));
  const context = s.branches.filter((b) => b.context_component_ids.includes(component));
  if (!seeds.size && !context.length) throw new PowerElectronicsQueryError('unknown_component', 404);
  const out = neighbourhood(s, seeds);
  // A context product returns its branches only, with no nodes or relations: it receives no part of the board.
  const branches = s.branches.filter((b) => out.branches.includes(b) || context.includes(b));
  const role = seeds.size ? 'identified_constituent' : 'context_only';
  return { atlas: ATLAS_ID, ...meta, filter: { component }, component_role: role, context_only: !seeds.size, branches, nodes: out.nodes, relations: out.relations };
}

// The neighbourhood of a set of nodes: the nodes, every relation touching them, the nodes at the other end and their
// branch. Every node carries exactly one branch_id (a string, as in the force/torque pilot), so the shared helper in
// ../supply-chain/common.js, which reads branch_ids arrays, is deliberately not used. Same order as the snapshot.
function neighbourhood(s, seeds) {
  const relations = s.relations.filter((r) => seeds.has(r.from_node_id) || seeds.has(r.to_node_id));
  const keep = new Set([...seeds, ...relations.flatMap((r) => [r.from_node_id, r.to_node_id])]);
  const nodes = s.nodes.filter((n) => keep.has(n.node_id));
  const branchIds = new Set(nodes.map((n) => n.branch_id));
  return { branches: s.branches.filter((b) => branchIds.has(b.branch_id)), nodes, relations };
}
