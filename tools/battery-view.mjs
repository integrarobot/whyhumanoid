// Battery supply chain page (/components/battery-supply-chain/, 9 Dec 2026): cell-to-pack integration in two scopes
// that never mix, an illustrative architecture and the TI TIDA-010208 BMS reference design, built only from the public
// snapshot data/components/battery-supply-chain.json (server/src/battery/contract.js). Static and complete without
// JavaScript. It reuses the markup, styles and script of the actuation pilot (assets/actuation.css, assets/actuation.js):
// selection, neighbour highlighting, deep links, reset.
import { NODE_TYPES, RELATION_TYPES, EVIDENCE, SCOPE_TYPES, PAGE_PATH, FILE, ATLAS_ID } from '../server/src/battery/contract.js';

export { PAGE_PATH };
const esc = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const ext = (url, label) => `<a href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(label)} <span aria-hidden="true">↗</span></a>`;
const EV_CLASS = { documented_relationship: 'doc', general_dependency: 'gen', hypothesis: 'hyp' };
const evBadge = (k) => `<span class="asc-ev asc-ev-${EV_CLASS[k]}"><span class="asc-ev-mark" aria-hidden="true"></span>${esc(EVIDENCE[k].label)}</span>`;
const typeBadge = (k) => `<span class="asc-type asc-type-${esc(k)}">${esc(NODE_TYPES[k])}</span>`;
const PLURAL = { design_root: ['design', 'designs'], component_reference: ['catalogue product', 'catalogue products'], subassembly: ['functional block', 'functional blocks'], part: ['part', 'parts'], material: ['material', 'materials'], process: ['process', 'processes'], equipment: ['equipment item', 'equipment items'], firmware_software: ['software resource', 'software resources'], interface: ['interface', 'interfaces'] };

// Entry links from the hardware stack and the anatomy (tools/components-view.mjs, tools/anatomy-view.mjs). Each names
// a branch of the snapshot, or the page; the build fails if a named branch is not published.
export const ENTRY_BRANCHES = Object.freeze({ energy: null, anatomy: null });
export function entryHref(snapshot, key) {
  if (!snapshot) return null;
  const b = ENTRY_BRANCHES[key];
  if (b === undefined) throw new Error(`battery: unknown entry ${key}`);
  if (b === null) return PAGE_PATH;
  if (!snapshot.branches.some((x) => x.branch_id === b)) throw new Error(`battery: entry ${key} names ${b}, which is not a published branch`);
  return `${PAGE_PATH}#${b}`;
}

// Back links on the passports of the anchor and context products: component id -> list of { role, branch, target }.
// An anchor links to its own node in the reference design; a context product links to its branch only.
export function backlinkTargets(snapshot) {
  const out = new Map();
  if (!snapshot) return out;
  const add = (id, x) => out.set(id, [...(out.get(id) ?? []), x]);
  for (const b of [...snapshot.branches].sort((x, y) => x.display_order - y.display_order)) {
    for (const id of b.anchor_component_ids) {
      const n = snapshot.nodes.find((x) => x.branch_id === b.branch_id && x.node_type === 'component_reference' && x.component_ids[0] === id);
      add(id, { role: 'identified_constituent', branch_id: b.branch_id, branch: b.name, target: n.node_id });
    }
    for (const id of b.context_component_ids) add(id, { role: 'context_only', branch_id: b.branch_id, branch: b.name, target: b.branch_id });
  }
  return out;
}
const ROLE_TEXT = {
  identified_constituent: 'This product is identified in a documented reference design. The link shows its role on that board revision; the board\'s other parts are not parts of this product, and the design is not a qualified pack or a humanoid battery.',
  context_only: 'Shown for orientation only. The page does not establish this product\'s internal cells, ICs, interconnects or suppliers, and gives it none of the architecture\'s generic parts.',
};
export const componentBacklink = (list) => (list?.length
  ? `<aside class="asc-backlink" aria-label="Battery supply chain"><p><b>Battery supply chain pilot:</b> ${list.map((x) => `<a href="${PAGE_PATH}#${esc(x.target)}">${esc(x.branch)}</a> <span class="asc-dim">(${x.role === 'context_only' ? 'context only' : 'identified constituent'})</span>. ${esc(ROLE_TEXT[x.role])}`).join(' ')}</p></aside>`
  : '');

export function renderBatteryPage(snapshot, { products, makers = {} }) {
  const byId = new Map(products.map((r) => [r.component_id, r]));
  const nodes = new Map(snapshot.nodes.map((n) => [n.node_id, n]));
  const branchOf = new Map(snapshot.branches.map((b) => [b.branch_id, b]));
  const branches = [...snapshot.branches].sort((a, b) => a.display_order - b.display_order);
  const c = snapshot.counts;
  const neighbours = (id) => [...new Set(snapshot.relations.flatMap((r) => (r.from_node_id === id ? [r.to_node_id] : r.to_node_id === id ? [r.from_node_id] : [])))];
  const productLink = (id) => {
    const r = byId.get(id);
    if (!r) throw new Error(`battery: ${id} is not a published Components product`);
    const maker = makers[id]?.[0]?.name;
    return `<a href="/components/${esc(id.toLowerCase())}/">${esc(r.name)}</a> <span class="asc-dim">${esc(id)}${maker ? ` · ${esc(maker)}` : ''}</span>`;
  };
  const relLine = (r, here) => {
    const from = nodes.get(r.from_node_id);
    const to = nodes.get(r.to_node_id);
    const name = (n) => (n.node_id === here ? `<b>${esc(n.name)}</b>` : `<a href="#${esc(n.node_id)}" data-asc-go="${esc(n.node_id)}">${esc(n.name)}</a>`);
    const src = r.source_url ? `<p class="asc-src">Source: ${ext(r.source_url, r.source_publisher)} · ${esc(r.source_locator)} · ${esc(r.source_revision)}${r.source_date ? ` · ${esc(r.source_date)}` : ''} · checked ${esc(r.checked_at)}</p>` : `<p class="asc-src">No source establishes this link. Checked ${esc(r.checked_at)}.</p>`;
    return `<li class="asc-rel asc-rel-${EV_CLASS[r.evidence_status]}"${r.from_node_id === here ? ` id="${esc(r.relation_id)}"` : ''} data-evidence="${esc(r.evidence_status)}" data-relation-type="${esc(r.relation_type)}">
<p class="asc-rel-h">${evBadge(r.evidence_status)} ${name(from)} <span class="asc-verb">${esc(RELATION_TYPES[r.relation_type])}</span> ${name(to)}</p>
<p>${esc(r.claim)}</p>${r.condition ? `<p class="tsc-cond"><b>Condition:</b> ${esc(r.condition)}</p>` : ''}<p class="asc-dim">Revision: ${esc(r.revision_scope)}</p><p class="asc-lim">${esc(r.limitations)}</p>${src}</li>`;
  };
  const detail = (n) => {
    const b = branchOf.get(n.branch_id);
    const out = snapshot.relations.filter((r) => r.from_node_id === n.node_id);
    const inc = snapshot.relations.filter((r) => r.to_node_id === n.node_id);
    const product = n.component_ids.length ? `<dt>Catalogue product</dt><dd>${n.component_ids.map(productLink).join('<br>')}<br><span class="asc-dim">Identified on this board. The board's other parts are not parts of this product.</span></dd>` : '';
    return `<article class="asc-detail" id="${esc(n.node_id)}" data-node="${esc(n.node_id)}" aria-labelledby="${esc(n.node_id)}-h">
<header><p class="asc-eye">${typeBadge(n.node_type)}${n.organisation ? ` <span class="asc-dim">${esc(n.organisation)}</span>` : ''}</p><h4 id="${esc(n.node_id)}-h" tabindex="-1">${esc(n.name)}</h4></header>
<p class="asc-fn">${esc(n.function)}</p>
<dl class="asc-kv">${product}<dt>Scope</dt><dd>${esc(SCOPE_TYPES[b.scope_type].label)}: ${esc(b.reference_identity)}</dd>${n.designators ? `<dt>BOM designators</dt><dd>${esc(n.designators)}</dd>` : ''}<dt>Revision</dt><dd>${esc(n.revision_scope)}</dd><dt>Rights</dt><dd class="tsc-licence">${esc(b.rights_note)}</dd><dt>Limitations</dt><dd>${esc(n.limitations)}</dd><dt>Checked</dt><dd>${esc(n.checked_at)}</dd></dl>
${out.length || inc.length ? `<h5>Links</h5><ul class="asc-rels">${[...out, ...inc].map((r) => relLine(r, n.node_id)).join('\n')}</ul>` : ''}
${n.open_questions.length ? `<h5>Open questions</h5><ul class="asc-q">${n.open_questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}
<h5>Sources</h5><ul class="asc-srcs">${n.sources.map((s) => `<li>${ext(s.url, s.publisher)} · ${esc(s.locator)} · ${esc(s.revision)}${s.source_date ? ` · ${esc(s.source_date)}` : ''}</li>`).join('')}</ul>
<p class="asc-back"><a href="#${esc(b.branch_id)}-map">Back to the ${esc(b.name)} map</a></p>
</article>`;
  };
  const branchHtml = (b) => {
    const list = snapshot.nodes.filter((n) => n.branch_id === b.branch_id).sort((x, y) => x.display_order - y.display_order);
    const card = (n) => `<li><a class="asc-node asc-node-${esc(n.node_type)}" href="#${esc(n.node_id)}" data-asc-node="${esc(n.node_id)}" data-links="${esc(neighbours(n.node_id).join(' '))}">${typeBadge(n.node_type)}<span class="asc-node-n">${esc(n.name)}</span>${n.component_ids.length ? `<span class="asc-node-c">${esc(n.component_ids.join(', '))}</span>` : n.designators ? `<span class="asc-node-c">${esc(n.designators)}</span>` : ''}</a></li>`;
    const anchors = b.anchor_component_ids.length ? `<dt>Identified catalogue products</dt><dd>${b.anchor_component_ids.map(productLink).join('<br>')}<br><span class="asc-dim">Listed in this design's BOM. Each is one constituent of the board, not the board itself.</span></dd>` : '';
    const context = b.context_component_ids.length ? `<dt>Context only</dt><dd>${b.context_component_ids.map(productLink).join('<br>')}<br><span class="asc-dim">Related catalogue products shown for orientation. They receive none of this branch's parts, processes or checks, and their internal construction is not established here.</span></dd>` : '';
    const rights = b.rights_url ? `${ext(b.rights_url, 'Terms')}<br>${esc(b.rights_note)}` : esc(b.rights_note);
    return `<section class="asc-branch" id="${esc(b.branch_id)}" aria-labelledby="${esc(b.branch_id)}-h" data-scope="${esc(b.scope_type)}">
<h3 id="${esc(b.branch_id)}-h">${esc(b.name)}</h3>
<p class="asc-eye"><span class="asc-type asc-type-scope-${esc(b.scope_type)}">${esc(SCOPE_TYPES[b.scope_type].label)}</span></p>
<p class="asc-sum">${esc(b.summary)}</p>
<dl class="asc-kv asc-scope"><dt>Identity</dt><dd>${esc(b.reference_identity)}</dd><dt>What this scope means</dt><dd>${esc(SCOPE_TYPES[b.scope_type].text)}</dd><dt>Revision</dt><dd>${esc(b.design_revision)}</dd>${anchors}<dt>Rights</dt><dd>${rights}</dd><dt>Applies to</dt><dd>${esc(b.applies_to)}</dd><dt>Not universal</dt><dd>${esc(b.not_universal)}</dd>${context}</dl>
<div class="asc-grid">
<nav class="asc-map" id="${esc(b.branch_id)}-map" aria-label="${esc(b.name)}: nodes, from the design to its blocks, parts, interfaces and checks"><ol>${list.map(card).join('\n')}</ol></nav>
<div class="asc-details" data-asc-details>${list.map(detail).join('\n')}
<p class="asc-hint" data-asc-hint hidden>Choose a node to see what it is, its links, revision, sources and open questions.</p></div>
</div>
<div class="asc-gap"><h4>Knowledge gap</h4><p>${esc(b.knowledge_gap)}</p><h4>Qualification question</h4><p>${esc(b.qualification_question)}</p></div>
</section>`;
  };
  const nTypes = Object.entries(c.nodes_by_type).filter(([, v]) => v).map(([k, v]) => `${v} ${PLURAL[k][v === 1 ? 0 : 1]}`).join(', ');
  const html = `<header class="cx-head asc-head">
<p class="kicker">Components · Pilot</p>
<h1>Battery supply chain</h1>
<p class="lede">What sits between individual cells and a finished battery pack: cell groups and interconnects, sensing, protection and switching, balancing, host and charger interfaces, and the checks made during assembly. Two scopes kept apart: an illustrative architecture and one documented BMS reference design, TI TIDA-010208.</p>
<p class="ask">For companies assessing whether they could build, assemble or check battery pack parts. Each link says what the cited revision documents, what is general and what is not established. A reference design is not a qualified pack, a humanoid robot battery or a commercial bill of materials, and nothing here is an assembly, welding or charging procedure.</p>
<nav class="views" aria-label="Battery supply chain"><a href="#asc-evidence">How to read it</a>${branches.map((b) => `<a href="#${esc(b.branch_id)}">${esc(b.name)}</a>`).join('')}<a href="#asc-method">Scope and method</a><a href="/components/#families">Hardware stack</a><a href="/components/#anatomy">Anatomy</a></nav>
</header>
<section class="asc-legend" id="asc-evidence" aria-labelledby="asc-evidence-h">
<h2 id="asc-evidence-h">How to read it</h2>
<ul>${Object.keys(EVIDENCE).map((k) => `<li>${evBadge(k)} <span>${esc(EVIDENCE[k].text)}</span> <b class="asc-n">${c.relations_by_evidence[k]}</b></li>`).join('')}</ul>
<p class="asc-dim">${Object.keys(SCOPE_TYPES).map((k) => `<b>${esc(SCOPE_TYPES[k].label)}:</b> ${esc(SCOPE_TYPES[k].text)}`).join(' ')} Each branch starts from its own design, never from a catalogue product, and no link crosses from one scope to the other. No supplier relationship is documented in this pilot.</p>
</section>
<div class="asc-root" data-asc>
<p class="asc-tools" data-asc-tools hidden><button type="button" class="asc-reset" data-asc-reset>Reset selection</button> <span class="asc-dim" data-asc-status aria-live="polite"></span></p>
${branches.map(branchHtml).join('\n')}
</div>
<section class="asc-method" id="asc-method" aria-labelledby="asc-method-h">
<h2 id="asc-method-h">Scope and method</h2>
<p>This pilot holds ${c.branches} branches and ${c.nodes} nodes (${esc(nTypes)}) with ${c.relations} links. Designs, blocks, parts, processes, equipment, software and interfaces are counted separately from the ${products.length} product records of the Components catalogue, which this pilot does not change.</p>
<p>It covers cell-to-pack integration only: not mining, electrochemistry, active-material manufacture, recycling or the battery market. The reference design is frozen to the guide, BOM and schematic revisions it names and documents that board, not a current commercial unit, a qualified pack or a battery installed in any robot. Catalogue cells and packs appear only as context: their internal cells, ICs and suppliers are not established, and no equivalence between products is implied.</p>
<p>There are no voltages, capacities, energies, currents, costs, yields, lead times, lifetimes, runtimes, chemistry grades, safety ratings or certifications here, and no series or parallel arithmetic. Missing information is left out, never filled in.</p>
<p>The same data is available as JSON: <a href="/${esc(FILE)}">the published snapshot</a>, <code>GET /v1/atlases/${esc(ATLAS_ID)}</code> (optional <code>node</code> or <code>component</code>) and the MCP tool <code>get_atlas</code> with <code>name=${esc(ATLAS_ID)}</code>. Exported ${esc(snapshot.exported_at.slice(0, 10))}.</p>
</section>`;
  const description = `Battery supply chain pilot: an illustrative cell-to-pack architecture and the TI TIDA-010208 BMS reference design, with ${c.nodes} sourced nodes. Documented, general and not established links are kept apart.`;
  return { html, description };
}
