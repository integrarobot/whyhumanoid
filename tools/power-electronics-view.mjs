// Power electronics and motor control supply chain page (/components/power-electronics-motor-control-supply-chain/,
// 9 Dec 2026): one documented three-phase motor-drive evaluation board, the ST EVSPIN32G4 with heatsink as UM2850 Rev 1
// documents it, built only from the public snapshot data/components/power-electronics-motor-control-supply-chain.json
// (server/src/power-electronics/contract.js). Every node carries its population (fitted, not mounted, open by default,
// inside the IC, firmware-dependent, alternative configuration, outside the board), so an unfitted, open or alternative
// item never reads as installed. Static and complete without JavaScript; it reuses the actuation pilot's markup, styles
// and script (assets/actuation.css, assets/actuation.js): selection, neighbour highlighting, deep links, reset.
import { NODE_TYPES, RELATION_TYPES, EVIDENCE, SCOPE_TYPES, POPULATIONS, PAGE_PATH, FILE, ATLAS_ID } from '../server/src/power-electronics/contract.js';
import { PAGE_PATH as ACTUATION_PAGE } from '../server/src/actuation/contract.js';

export { PAGE_PATH };
const esc = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const ext = (url, label) => `<a href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(label)} <span aria-hidden="true">↗</span></a>`;
const EV_CLASS = { documented_relationship: 'doc', general_dependency: 'gen', hypothesis: 'hyp' };
const evBadge = (k) => `<span class="asc-ev asc-ev-${EV_CLASS[k]}"><span class="asc-ev-mark" aria-hidden="true"></span>${esc(EVIDENCE[k].label)}</span>`;
const typeBadge = (k) => `<span class="asc-type asc-type-${esc(k)}">${esc(NODE_TYPES[k])}</span>`;
const popBadge = (k) => `<span class="asc-type pesc-pop pesc-pop-${esc(k)}">${esc(POPULATIONS[k].label)}</span>`;
const PLURAL = { design_root: ['system', 'systems'], component_reference: ['catalogue product', 'catalogue products'], embedded_function: ['function inside the IC', 'functions inside the IC'], functional_block: ['functional block', 'functional blocks'], part: ['board part', 'board parts'], interface: ['connector or interface', 'connectors and interfaces'], firmware_software: ['software resource', 'software resources'], external_equipment: ['external equipment item', 'external equipment items'] };
// Populations that are not part of the default fitted board: shown with a dashed outline and a note in the detail.
const NOT_INSTALLED = new Set(['not_mounted', 'open_by_default', 'alternative_configuration', 'external']);

// Entry links from the hardware stack's motion block and the anatomy joint's encoder and feedback part
// (tools/components-view.mjs). Each names a branch of the snapshot, or the page; the build fails if a named branch is
// not published.
export const ENTRY_BRANCHES = Object.freeze({ motion: null, encoder: null });
export function entryHref(snapshot, key) {
  if (!snapshot) return null;
  const b = ENTRY_BRANCHES[key];
  if (b === undefined) throw new Error(`power-electronics: unknown entry ${key}`);
  if (b === null) return PAGE_PATH;
  if (!snapshot.branches.some((x) => x.branch_id === b)) throw new Error(`power-electronics: entry ${key} names ${b}, which is not a published branch`);
  return `${PAGE_PATH}#${b}`;
}

// Back links on the passports of the identified catalogue products: component id -> list of { role, branch, target }.
// An anchor links to its own node on the board; a context product (none in version 1) would link to its branch only.
export function backlinkTargets(snapshot) {
  const out = new Map();
  if (!snapshot) return out;
  const add = (id, x) => out.set(id, [...(out.get(id) ?? []), x]);
  for (const b of [...snapshot.branches].sort((x, y) => x.display_order - y.display_order)) {
    for (const id of b.anchor_component_ids) {
      const n = snapshot.nodes.find((x) => x.branch_id === b.branch_id && x.node_type === 'component_reference' && x.component_ids[0] === id);
      add(id, { role: 'identified_constituent', branch_id: b.branch_id, branch: b.name, target: n.node_id, designators: n.designators });
    }
    for (const id of b.context_component_ids) add(id, { role: 'context_only', branch_id: b.branch_id, branch: b.name, target: b.branch_id, designators: '' });
  }
  return out;
}
const ROLE_TEXT = {
  identified_constituent: 'This IC is identified on a documented evaluation board. The link shows its board-level role and the functions inside it; the board\'s power MOSFETs, shunts, connectors, heatsink, programmer and other parts are not parts of this IC, and the board is not a robot drive.',
  context_only: 'Shown for orientation only. The page does not establish this product\'s construction, board population, firmware or suppliers, and gives it none of the board\'s items.',
};
export const componentBacklink = (list) => (list?.length
  ? `<aside class="asc-backlink" aria-label="Power electronics and motor control supply chain"><p><b>Power electronics and motor control supply chain pilot:</b> ${list.map((x) => `<a href="${PAGE_PATH}#${esc(x.target)}">${esc(x.branch)}</a> <span class="asc-dim">(${x.role === 'context_only' ? 'context only' : `identified constituent${x.designators ? `, ${esc(x.designators)}` : ''}`})</span>.`).join(' ')} ${[...new Set(list.map((x) => x.role))].map((k) => esc(ROLE_TEXT[k])).join(' ')}</p></aside>`
  : '');

export function renderPowerElectronicsPage(snapshot, { products, makers = {} }) {
  const byId = new Map(products.map((r) => [r.component_id, r]));
  const nodes = new Map(snapshot.nodes.map((n) => [n.node_id, n]));
  const branchOf = new Map(snapshot.branches.map((b) => [b.branch_id, b]));
  const branches = [...snapshot.branches].sort((a, b) => a.display_order - b.display_order);
  const c = snapshot.counts;
  const neighbours = (id) => [...new Set(snapshot.relations.flatMap((r) => (r.from_node_id === id ? [r.to_node_id] : r.to_node_id === id ? [r.from_node_id] : [])))];
  const productLink = (id) => {
    const r = byId.get(id);
    if (!r) throw new Error(`power-electronics: ${id} is not a published Components product`);
    const maker = makers[id]?.[0]?.name;
    return `<a href="/components/${esc(id.toLowerCase())}/">${esc(r.name)}</a> <span class="asc-dim">${esc(id)}${maker ? ` · ${esc(maker)}` : ''}</span>`;
  };
  const nodeName = (n, here) => (n.node_id === here ? `<b>${esc(n.name)}</b>` : `<a href="#${esc(n.node_id)}" data-asc-go="${esc(n.node_id)}">${esc(n.name)}</a>`);
  const relLine = (r, here) => {
    const src = r.source_url ? `<p class="asc-src">Source: ${ext(r.source_url, r.source_publisher)} · ${esc(r.source_locator)} · ${esc(r.source_revision)}${r.source_date ? ` · ${esc(r.source_date)}` : ''} · checked ${esc(r.checked_at)}</p>` : `<p class="asc-src">No source establishes this link. Checked ${esc(r.checked_at)}.</p>`;
    return `<li class="asc-rel asc-rel-${EV_CLASS[r.evidence_status]}"${r.from_node_id === here ? ` id="${esc(r.relation_id)}"` : ''} data-evidence="${esc(r.evidence_status)}" data-relation-type="${esc(r.relation_type)}">
<p class="asc-rel-h">${evBadge(r.evidence_status)} ${nodeName(nodes.get(r.from_node_id), here)} <span class="asc-verb">${esc(RELATION_TYPES[r.relation_type])}</span> ${nodeName(nodes.get(r.to_node_id), here)}</p>
<p>${esc(r.claim)}</p>${r.condition ? `<p class="tsc-cond"><b>Condition:</b> ${esc(r.condition)}</p>` : ''}<p class="asc-dim">Revision: ${esc(r.revision_scope)}</p><p class="asc-lim">${esc(r.limitations)}</p>${src}</li>`;
  };
  const detail = (n) => {
    const b = branchOf.get(n.branch_id);
    const out = snapshot.relations.filter((r) => r.from_node_id === n.node_id);
    const inc = snapshot.relations.filter((r) => r.to_node_id === n.node_id);
    const product = n.component_ids.length ? `<dt>Catalogue product</dt><dd>${n.component_ids.map(productLink).join('<br>')}<br><span class="asc-dim">Identified on this board. The board's other parts are not parts of this product.</span></dd>` : '';
    const designators = n.designators ? `<dt>Board designators</dt><dd><code>${esc(n.designators)}</code></dd>` : '';
    return `<article class="asc-detail" id="${esc(n.node_id)}" data-node="${esc(n.node_id)}" data-population="${esc(n.population)}" aria-labelledby="${esc(n.node_id)}-h">
<header><p class="asc-eye">${typeBadge(n.node_type)} ${popBadge(n.population)}${n.organisation ? ` <span class="asc-dim">${esc(n.organisation)}</span>` : ''}</p><h4 id="${esc(n.node_id)}-h" tabindex="-1">${esc(n.name)}</h4></header>
<p class="asc-fn">${esc(n.function)}</p>
<dl class="asc-kv">${product}${designators}<dt>Population</dt><dd>${esc(POPULATIONS[n.population].label)}. ${esc(POPULATIONS[n.population].text)}</dd><dt>Scope</dt><dd>${esc(SCOPE_TYPES[b.scope_type].label)}: ${esc(b.board_identity)}</dd><dt>Revision</dt><dd>${esc(n.revision_scope)}</dd><dt>Rights</dt><dd class="tsc-licence">${esc(b.rights_note)}</dd><dt>Limitations</dt><dd>${esc(n.limitations)}</dd><dt>Checked</dt><dd>${esc(n.checked_at)}</dd></dl>
${out.length || inc.length ? `<h5>Links</h5><ul class="asc-rels">${[...out, ...inc].map((r) => relLine(r, n.node_id)).join('\n')}</ul>` : ''}
${n.open_questions.length ? `<h5>Open questions</h5><ul class="asc-q">${n.open_questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}
<h5>Sources</h5><ul class="asc-srcs">${n.sources.map((s) => `<li>${ext(s.url, s.publisher)} · ${esc(s.locator)} · ${esc(s.revision)}${s.source_date ? ` · ${esc(s.source_date)}` : ''}</li>`).join('')}</ul>
<p class="asc-back"><a href="#${esc(b.branch_id)}-map">Back to the ${esc(b.name)} map</a></p>
</article>`;
  };
  const branchHtml = (b) => {
    const list = snapshot.nodes.filter((n) => n.branch_id === b.branch_id).sort((x, y) => x.display_order - y.display_order);
    const card = (n) => `<li><a class="asc-node asc-node-${esc(n.node_type)}${NOT_INSTALLED.has(n.population) ? ' pesc-off' : ''}" href="#${esc(n.node_id)}" data-asc-node="${esc(n.node_id)}" data-population="${esc(n.population)}" data-links="${esc(neighbours(n.node_id).join(' '))}">${typeBadge(n.node_type)}${popBadge(n.population)}<span class="asc-node-n">${esc(n.name)}</span>${n.component_ids.length ? `<span class="asc-node-c">${esc(n.component_ids.join(', '))}</span>` : ''}</a></li>`;
    const anchors = b.anchor_component_ids.length ? `<dt>Identified catalogue products</dt><dd>${b.anchor_component_ids.map(productLink).join('<br>')}</dd>` : '';
    const context = b.context_component_ids.length ? `<dt>Context only</dt><dd>${b.context_component_ids.map(productLink).join('<br>')}<br><span class="asc-dim">Related catalogue products shown for orientation. They receive none of this board's items.</span></dd>` : '';
    const rights = b.rights_url ? `${ext(b.rights_url, 'Rights statement')}<br>${esc(b.rights_note)}` : esc(b.rights_note);
    return `<section class="asc-branch" id="${esc(b.branch_id)}" aria-labelledby="${esc(b.branch_id)}-h" data-scope="${esc(b.scope_type)}">
<h3 id="${esc(b.branch_id)}-h">${esc(b.name)}</h3>
<p class="asc-eye"><span class="asc-type asc-type-scope-${esc(b.scope_type)}">${esc(SCOPE_TYPES[b.scope_type].label)}</span></p>
<p class="asc-sum">${esc(b.summary)}</p>
<dl class="asc-kv asc-scope"><dt>Identity</dt><dd>${esc(b.board_identity)}</dd><dt>What this scope means</dt><dd>${esc(SCOPE_TYPES[b.scope_type].text)}</dd><dt>Board documents</dt><dd>${esc(b.document_revision)}</dd><dt>IC documents</dt><dd>${esc(b.ic_document_revision)}</dd>${anchors}<dt>Rights</dt><dd class="tsc-licence">${rights}</dd><dt>Applies to</dt><dd>${esc(b.applies_to)}</dd><dt>Not universal</dt><dd>${esc(b.not_universal)}</dd>${context}</dl>
<div class="asc-grid">
<nav class="asc-map" id="${esc(b.branch_id)}-map" aria-label="${esc(b.name)}: nodes, from the board to its parts, the functions inside the IC, software and external equipment"><ol>${list.map(card).join('\n')}</ol></nav>
<div class="asc-details" data-asc-details>${list.map(detail).join('\n')}
<p class="asc-hint" data-asc-hint hidden>Choose a node to see what it is, whether it is fitted, its links, sources and open questions.</p></div>
</div>
<div class="asc-gap"><h4>Knowledge gap</h4><p>${esc(b.knowledge_gap)}</p><h4>Qualification question</h4><p>${esc(b.qualification_question)}</p></div>
</section>`;
  };
  const nTypes = Object.entries(c.nodes_by_type).filter(([, v]) => v).map(([k, v]) => `${v} ${PLURAL[k][v === 1 ? 0 : 1]}`).join(', ');
  const html = `<header class="cx-head asc-head">
<p class="kicker">Components · Pilot</p>
<h1>Power electronics and motor control supply chain</h1>
<p class="lede">What sits between a DC bus and a three-phase motor in one documented motor-drive evaluation board: the STSPIN32G4 controller with its gate driver, the external power MOSFET stage, current, voltage and temperature sensing, protection, board supply, cooling, programming and the firmware it depends on. Each item says whether it is fitted, left unfitted or open, inside the IC, dependent on firmware, an alternative configuration or outside the board.</p>
<p class="ask">For companies assessing whether they could build, supply, integrate or check parts of a motor-drive power stage. Each link says what the cited manual or datasheet revision documents and what is general. Nothing here is a bill of materials, a supplier list, a qualified product, a robot joint drive, a humanoid installation or a safety function, and nothing is a wiring, flashing, start-up or test procedure.</p>
<nav class="views" aria-label="Power electronics and motor control supply chain"><a href="#asc-evidence">How to read it</a>${branches.map((b) => `<a href="#${esc(b.branch_id)}">${esc(b.name.split(',')[0])}</a>`).join('')}<a href="#pesc-actuation">Actuation pilot</a><a href="#asc-method">Scope and method</a><a href="/components/#families">Hardware stack</a><a href="/components/#anatomy">Anatomy</a></nav>
</header>
<section class="asc-legend" id="asc-evidence" aria-labelledby="asc-evidence-h">
<h2 id="asc-evidence-h">How to read it</h2>
<ul>${Object.keys(EVIDENCE).map((k) => `<li>${evBadge(k)} <span>${esc(EVIDENCE[k].text)}</span> <b class="asc-n">${c.relations_by_evidence[k]}</b></li>`).join('')}</ul>
<p class="asc-dim">${Object.keys(SCOPE_TYPES).map((k) => `<b>${esc(SCOPE_TYPES[k].label)}:</b> ${esc(SCOPE_TYPES[k].text)}`).join(' ')} The branch starts from the board itself, never from a catalogue product.</p>
<ul class="pesc-pops">${Object.keys(POPULATIONS).map((k) => `<li>${popBadge(k)} <span>${esc(POPULATIONS[k].text)}</span> <b class="asc-n">${c.nodes_by_population[k]}</b></li>`).join('')}</ul>
<p class="asc-dim">An unfitted position, an open jumper or an alternative configuration is never shown as installed: it links to the board only as a position or an alternative. No supplier relationship, rating, efficiency or price is documented in this pilot.</p>
</section>
<div class="asc-root" data-asc>
<p class="asc-tools" data-asc-tools hidden><button type="button" class="asc-reset" data-asc-reset>Reset selection</button> <span class="asc-dim" data-asc-status aria-live="polite"></span></p>
${branches.map(branchHtml).join('\n')}
</div>
<section class="asc-legend pesc-related" id="pesc-actuation" aria-labelledby="pesc-actuation-h">
<h2 id="pesc-actuation-h">Related pilot: the actuation supply chain</h2>
<p>This board drives a three-phase motor that sits outside it. Where the parts of a permanent-magnet motor and a geared transmission come from, from materials and processes to equipment, is the subject of <a href="${ACTUATION_PAGE}">the actuation supply chain pilot</a>.</p>
<p class="asc-dim">The two pilots are separate scopes. The actuation pilot does not describe the motor used with this board, and this board is not the drive of any motor or joint described there.</p>
</section>
<section class="asc-method" id="asc-method" aria-labelledby="asc-method-h">
<h2 id="asc-method-h">Scope and method</h2>
<p>This pilot holds ${c.branches} branch and ${c.nodes} nodes (${esc(nTypes)}) with ${c.relations} links. The board, its parts, the functions inside its controller IC, software and external equipment are counted separately from the ${products.length} product records of the Components catalogue, which this pilot does not change.</p>
<p>It covers one evaluation board, the EVSPIN32G4 with heatsink, frozen to the user manual revision it names. The bill of materials and schematics of that revision establish what is fitted, unfitted or open as supplied; the current IC datasheet is cited only for functions inside the STSPIN32G4. The catalogue STSPIN32G4 is an identified constituent: its own record receives the IC's functions, never the board's other parts. Variants without a heatsink, dual-motor boards, later design files and robot drives are not merged.</p>
<p>There are no current, voltage or power ratings, switching frequencies, efficiencies, thermal resistances, component values, prices or firmware settings here. Firmware versions and settings on any particular board are not established. Missing information is left out, never filled in. Protection circuitry described here does not make a safety-rated system.</p>
<p>The ST user manual and datasheet are linked, not reproduced: they are copyrighted publisher documents, all rights reserved, and downloadable design files are not an open-hardware licence.</p>
<p>The same data is available as JSON: <a href="/${esc(FILE)}">the published snapshot</a>, <code>GET /v1/atlases/${esc(ATLAS_ID)}</code> (optional <code>node</code> or <code>component</code>) and the MCP tool <code>get_atlas</code> with <code>name=${esc(ATLAS_ID)}</code>. Exported ${esc(snapshot.exported_at.slice(0, 10))}.</p>
</section>`;
  const description = `Power electronics and motor control supply chain pilot: the ST EVSPIN32G4 motor-drive evaluation board as UM2850 Rev 1 documents it, with ${c.nodes} sourced nodes. Fitted, unfitted, embedded, firmware-dependent and external items are kept apart.`;
  return { html, description };
}
