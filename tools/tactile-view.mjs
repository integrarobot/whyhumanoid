// Tactile sensing supply chain page (/components/tactile-sensing-supply-chain/, 8 Dec 2026): two bounded reference
// designs, DIGIT and AnySkin, built only from the public snapshot data/components/tactile-sensing-supply-chain.json
// (server/src/tactile/contract.js). Static and complete without JavaScript. It reuses the markup, styles and script of
// the actuation pilot (assets/actuation.css, assets/actuation.js): selection, neighbour highlighting, deep links, reset.
import { NODE_TYPES, RELATION_TYPES, EVIDENCE, PAGE_PATH, FILE, ATLAS_ID } from '../server/src/tactile/contract.js';

export { PAGE_PATH };
const esc = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const ext = (url, label) => `<a href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(label)} <span aria-hidden="true">↗</span></a>`;
const EV_CLASS = { documented_relationship: 'doc', general_dependency: 'gen', hypothesis: 'hyp' };
const evBadge = (k) => `<span class="asc-ev asc-ev-${EV_CLASS[k]}"><span class="asc-ev-mark" aria-hidden="true"></span>${esc(EVIDENCE[k].label)}</span>`;
const typeBadge = (k) => `<span class="asc-type asc-type-${esc(k)}">${esc(NODE_TYPES[k])}</span>`;
const PLURAL = { component_reference: ['catalogue product', 'catalogue products'], subassembly: ['subassembly', 'subassemblies'], part: ['part', 'parts'], material: ['material', 'materials'], composite: ['composite material', 'composite materials'], process: ['process', 'processes'], equipment: ['equipment or tooling item', 'equipment or tooling items'], firmware_software: ['firmware or software item', 'firmware or software items'], signal_output: ['sensor output', 'sensor outputs'], signal_processing: ['signal-processing step', 'signal-processing steps'] };

// Entry links from the hardware stack and the anatomy (tools/components-view.mjs, tools/anatomy-view.mjs). Each names
// a branch of the snapshot, or the page; the build fails if a named branch is not published.
export const ENTRY_BRANCHES = Object.freeze({ perception: null, manipulation: null, touch: null });
export function entryHref(snapshot, key) {
  if (!snapshot) return null;
  const b = ENTRY_BRANCHES[key];
  if (b === undefined) throw new Error(`tactile: unknown entry ${key}`);
  if (b === null) return PAGE_PATH;
  if (!snapshot.branches.some((x) => x.branch_id === b)) throw new Error(`tactile: entry ${key} names ${b}, which is not a published branch`);
  return `${PAGE_PATH}#${b}`;
}
// Back links on the passports of the branches' reference products only (not lineage or context products):
// component id -> { branch, node }.
export function referenceNodes(snapshot) {
  const out = new Map();
  if (!snapshot) return out;
  for (const b of snapshot.branches) {
    const n = snapshot.nodes.find((x) => x.node_id === b.entry_node_id);
    out.set(b.reference_component_id, { branch_id: b.branch_id, branch: b.name, node_id: n.node_id });
  }
  return out;
}
export const componentBacklink = (x) => (x
  ? `<aside class="asc-backlink" aria-label="Tactile sensing supply chain"><p><b>Tactile sensing supply chain pilot:</b> <a href="${PAGE_PATH}#${esc(x.branch_id)}">${esc(x.branch)}</a>. It shows what the published reference design is made of, how it is made and checked, and what is documented or not established; it does not establish a commercial supplier or a part installed in any robot.</p></aside>`
  : '');

export function renderTactilePage(snapshot, { products, makers = {} }) {
  const byId = new Map(products.map((r) => [r.component_id, r]));
  const nodes = new Map(snapshot.nodes.map((n) => [n.node_id, n]));
  const branches = [...snapshot.branches].sort((a, b) => a.display_order - b.display_order);
  const c = snapshot.counts;
  const neighbours = (id) => [...new Set(snapshot.relations.flatMap((r) => (r.from_node_id === id ? [r.to_node_id] : r.to_node_id === id ? [r.from_node_id] : [])))];
  const productLink = (id) => {
    const r = byId.get(id);
    if (!r) throw new Error(`tactile: ${id} is not a published Components product`);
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
  // The licence and rights note of each branch the node belongs to, readable in the selected detail itself.
  const licences = (n) => n.branch_ids.map((id) => snapshot.branches.find((x) => x.branch_id === id)).map((b) => `${n.branch_ids.length > 1 ? `${esc(b.name)}: ` : ''}${esc(b.licence)}. ${esc(b.rights_note)}`).join('<br>');
  const detail = (n, branch) => {
    // A node in two branches is described once, in its first branch; the other branch links to it.
    if (n.branch_ids[0] !== branch.branch_id) return '';
    const out = snapshot.relations.filter((r) => r.from_node_id === n.node_id);
    const inc = snapshot.relations.filter((r) => r.to_node_id === n.node_id);
    const other = n.branch_ids.filter((b) => b !== branch.branch_id).map((b) => snapshot.branches.find((x) => x.branch_id === b));
    const products = n.component_ids.length ? `<dt>Catalogue product</dt><dd>${n.component_ids.map(productLink).join('<br>')}</dd>` : '';
    return `<article class="asc-detail" id="${esc(n.node_id)}" data-node="${esc(n.node_id)}" aria-labelledby="${esc(n.node_id)}-h">
<header><p class="asc-eye">${typeBadge(n.node_type)}${n.organisation ? ` <span class="asc-dim">${esc(n.organisation)}</span>` : ''}</p><h4 id="${esc(n.node_id)}-h" tabindex="-1">${esc(n.name)}</h4></header>
<p class="asc-fn">${esc(n.function)}</p>
<dl class="asc-kv">${products}<dt>Revision</dt><dd>${esc(n.revision_scope)}</dd>${other.length ? `<dt>Also in</dt><dd>${other.map((b) => `<a href="#${esc(b.branch_id)}">${esc(b.name)}</a>`).join(', ')}</dd>` : ''}<dt>Design licence</dt><dd class="tsc-licence">${licences(n)}</dd><dt>Limitations</dt><dd>${esc(n.limitations)}</dd><dt>Checked</dt><dd>${esc(n.checked_at)}</dd></dl>
${out.length || inc.length ? `<h5>Links</h5><ul class="asc-rels">${[...out, ...inc].map((r) => relLine(r, n.node_id)).join('\n')}</ul>` : ''}
${n.open_questions.length ? `<h5>Open questions</h5><ul class="asc-q">${n.open_questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}
<h5>Sources</h5><ul class="asc-srcs">${n.sources.map((s) => `<li>${ext(s.url, s.publisher)} · ${esc(s.locator)} · ${esc(s.revision)}${s.source_date ? ` · ${esc(s.source_date)}` : ''}</li>`).join('')}</ul>
<p class="asc-back"><a href="#${esc(branch.branch_id)}-map">Back to the ${esc(branch.name)} map</a></p>
</article>`;
  };
  const branchHtml = (b) => {
    const list = snapshot.nodes.filter((n) => n.branch_ids.includes(b.branch_id)).sort((x, y) => x.display_order - y.display_order);
    const card = (n) => `<li><a class="asc-node asc-node-${esc(n.node_type)}" href="#${esc(n.node_id)}" data-asc-node="${esc(n.node_id)}" data-links="${esc(neighbours(n.node_id).join(' '))}">${typeBadge(n.node_type)}<span class="asc-node-n">${esc(n.name)}</span>${n.component_ids.length ? `<span class="asc-node-c">${esc(n.component_ids.join(', '))}</span>` : ''}</a></li>`;
    const context = b.context_component_ids.length ? `<dt>Context only</dt><dd>${b.context_component_ids.map(productLink).join('<br>')}<br><span class="asc-dim">Related catalogue products shown for orientation. They do not receive this design's parts, materials or processes.</span></dd>` : '';
    return `<section class="asc-branch" id="${esc(b.branch_id)}" aria-labelledby="${esc(b.branch_id)}-h">
<h3 id="${esc(b.branch_id)}-h">${esc(b.name)}</h3>
<p class="asc-sum">${esc(b.summary)}</p>
<dl class="asc-kv asc-scope"><dt>Reference design</dt><dd>${productLink(b.reference_component_id)}</dd><dt>Revision</dt><dd>${esc(b.design_revision)}</dd><dt>Licence</dt><dd>${ext(b.licence_url, b.licence)}<br>${esc(b.rights_note)}</dd><dt>Applies to</dt><dd>${esc(b.applies_to)}</dd><dt>Not universal</dt><dd>${esc(b.not_universal)}</dd>${context}</dl>
<div class="asc-grid">
<nav class="asc-map" id="${esc(b.branch_id)}-map" aria-label="${esc(b.name)}: nodes, from the catalogue product to its parts, materials, processes and signal"><ol>${list.map(card).join('\n')}</ol></nav>
<div class="asc-details" data-asc-details>${list.map((n) => detail(n, b)).join('\n')}
<p class="asc-hint" data-asc-hint hidden>Choose a node to see what it is, its links, revision, sources and open questions.</p></div>
</div>
<div class="asc-gap"><h4>Knowledge gap</h4><p>${esc(b.knowledge_gap)}</p><h4>Qualification question</h4><p>${esc(b.qualification_question)}</p></div>
</section>`;
  };
  const nTypes = Object.entries(c.nodes_by_type).filter(([, v]) => v).map(([k, v]) => `${v} ${PLURAL[k][v === 1 ? 0 : 1]}`).join(', ');
  const shared = snapshot.nodes.filter((n) => n.branch_ids.length > 1).length;
  const suppliers = c.relations_by_type.documented_supplier_of;
  const html = `<header class="cx-head asc-head">
<p class="kicker">Components · Pilot</p>
<h1>Tactile sensing supply chain</h1>
<p class="lede">What two published tactile sensor designs are made of and how they are made: an optical sensor, DIGIT, and a magnetic skin, AnySkin, each traced from the catalogue product to its parts, materials, processes, equipment and signal.</p>
<p class="ask">For companies assessing whether they could make, assemble or check tactile sensing parts. Each link says what the cited revision documents, what is general and what is not established. A public design is not a commercial bill of materials, a supplier or a part installed in any robot.</p>
<nav class="views" aria-label="Tactile sensing supply chain"><a href="#asc-evidence">How to read it</a>${branches.map((b) => `<a href="#${esc(b.branch_id)}">${esc(b.name)}</a>`).join('')}<a href="#asc-method">Scope and method</a><a href="/components/#families">Hardware stack</a><a href="/components/#anatomy">Anatomy</a></nav>
</header>
<section class="asc-legend" id="asc-evidence" aria-labelledby="asc-evidence-h">
<h2 id="asc-evidence-h">How to read it</h2>
<ul>${Object.keys(EVIDENCE).map((k) => `<li>${evBadge(k)} <span>${esc(EVIDENCE[k].text)}</span> <b class="asc-n">${c.relations_by_evidence[k]}</b></li>`).join('')}</ul>
<p class="asc-dim">Two reference designs, not a chain that every tactile sensor follows: optical and magnetic sensors use different parts, and resistive, capacitive or piezoresistive sensors are not covered. A substitution or replacement holds only under the condition shown with it. A sensor output, a zero re-adjustment, a learned model and a calibrated force are different things and are kept apart. ${suppliers ? `${suppliers} supplier ${suppliers === 1 ? 'relationship is' : 'relationships are'} documented.` : 'No supplier relationship is documented in this pilot.'}</p>
</section>
<div class="asc-root" data-asc>
<p class="asc-tools" data-asc-tools hidden><button type="button" class="asc-reset" data-asc-reset>Reset selection</button> <span class="asc-dim" data-asc-status aria-live="polite"></span></p>
${branches.map(branchHtml).join('\n')}
</div>
<section class="asc-method" id="asc-method" aria-labelledby="asc-method-h">
<h2 id="asc-method-h">Scope and method</h2>
<p>This pilot holds ${c.branches} branches and ${c.nodes} nodes (${esc(nTypes)}) with ${c.relations} links${shared ? `; ${shared} ${shared === 1 ? 'node is' : 'nodes are'} shared by both branches and described once` : ''}. Parts, materials, processes, equipment, firmware and signal steps are counted separately from the ${products.length} product records of the Components catalogue, which this pilot does not change.</p>
<p>Each branch is frozen to the source revisions it names. A published reference design documents what that version is made of and how its authors made it; it does not describe a current commercial unit, establish who supplies its parts, prove that a substitute is equivalent or show that any part is installed in Calvin, G1, Optimus or any other robot. Licences are stated as published; a public design is not permission to manufacture or sell it.</p>
<p>There are no market sizes, risk scores, yields, lead times or unit costs here: none is documented for these designs with a dated source and denominator. Missing information is left out, never filled in.</p>
<p>The same data is available as JSON: <a href="/${esc(FILE)}">the published snapshot</a>, <code>GET /v1/atlases/${esc(ATLAS_ID)}</code> (optional <code>node</code> or <code>component</code>) and the MCP tool <code>get_atlas</code> with <code>name=${esc(ATLAS_ID)}</code>. Exported ${esc(snapshot.exported_at.slice(0, 10))}.</p>
</section>`;
  const description = `Tactile sensing supply chain pilot: the DIGIT optical and AnySkin magnetic reference designs, with ${c.nodes} sourced nodes from catalogue product to parts, materials, processes, equipment and signal. Documented and not established links are kept apart.`;
  return { html, description };
}
