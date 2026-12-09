// Force/torque sensing supply chain page (/components/force-torque-sensing-supply-chain/, 9 Dec 2026): six-axis
// force/torque sensing with silicon strain gauges in two scopes that never mix, ATI's family architecture and the DAQ
// F/T system as manual 9620-05-DAQ-25 Figure 2.1 illustrates it, built only from the public snapshot
// data/components/force-torque-sensing-supply-chain.json (server/src/force-torque/contract.js). Static and complete
// without JavaScript. It reuses the markup, styles and script of the actuation pilot (assets/actuation.css,
// assets/actuation.js): selection, neighbour highlighting, deep links, reset.
import { NODE_TYPES, RELATION_TYPES, EVIDENCE, SCOPE_TYPES, SCOPE_LEVELS, PAGE_PATH, FILE, ATLAS_ID } from '../server/src/force-torque/contract.js';

export { PAGE_PATH };
const esc = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const ext = (url, label) => `<a href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(label)} <span aria-hidden="true">↗</span></a>`;
const EV_CLASS = { documented_relationship: 'doc', general_dependency: 'gen', hypothesis: 'hyp' };
const evBadge = (k) => `<span class="asc-ev asc-ev-${EV_CLASS[k]}"><span class="asc-ev-mark" aria-hidden="true"></span>${esc(EVIDENCE[k].label)}</span>`;
const typeBadge = (k) => `<span class="asc-type asc-type-${esc(k)}">${esc(NODE_TYPES[k])}</span>`;
const levelBadge = (k) => `<span class="asc-type ftsc-level ftsc-level-${esc(k)}">${esc(SCOPE_LEVELS[k].label)}</span>`;
const PLURAL = { design_root: ['system', 'systems'], component_reference: ['catalogue product', 'catalogue products'], subassembly: ['functional block', 'functional blocks'], part: ['part', 'parts'], process: ['operation', 'operations'], equipment: ['equipment item', 'equipment items'], firmware_software: ['software resource', 'software resources'], interface: ['signal or interface', 'signals and interfaces'], data_artifact: ['calibration data item', 'calibration data items'], operating_condition: ['operating limit', 'operating limits'] };

// Entry links from the hardware stack's sensing block and the anatomy (tools/components-view.mjs). Each names a branch
// of the snapshot, or the page; the build fails if a named branch is not published.
export const ENTRY_BRANCHES = Object.freeze({ perception: null, anatomy: null });
export function entryHref(snapshot, key) {
  if (!snapshot) return null;
  const b = ENTRY_BRANCHES[key];
  if (b === undefined) throw new Error(`force-torque: unknown entry ${key}`);
  if (b === null) return PAGE_PATH;
  if (!snapshot.branches.some((x) => x.branch_id === b)) throw new Error(`force-torque: entry ${key} names ${b}, which is not a published branch`);
  return `${PAGE_PATH}#${b}`;
}

// The measurement path of the documented configuration, in the order the manual describes the data flowing: each step
// is one published relation, rendered from its own claim and condition. The order is fixed here because display_order
// lists the items of the figure, not the data path; the build fails if a step's relation is missing or changed ends.
// The bias vector is subtracted from the six channel values before the matrix conversion (DAQ-25 Figure 3.4, p. 18;
// Section 3.3.2, p. 19); gain correction is not a step of the Figure 2.1 system.
export const MEASUREMENT_PATH = Object.freeze([
  ['ftsc_r_cfg_transducer_ifps', 'ftsc_n_cfg_transducer', 'ftsc_n_cfg_ifps'],
  ['ftsc_r_cfg_ifps_channels', 'ftsc_n_cfg_ifps', 'ftsc_n_cfg_channels'],
  ['ftsc_r_cfg_channels_daq', 'ftsc_n_cfg_channels', 'ftsc_n_cfg_daq'],
  ['ftsc_r_cfg_bias_channels', 'ftsc_n_cfg_bias', 'ftsc_n_cfg_channels'],
  ['ftsc_r_cfg_channels_convert', 'ftsc_n_cfg_channels', 'ftsc_n_cfg_convert'],
  ['ftsc_r_cfg_convert_calfile', 'ftsc_n_cfg_convert', 'ftsc_n_cfg_calfile'],
  ['ftsc_r_cfg_convert_wrench', 'ftsc_n_cfg_convert', 'ftsc_n_cfg_wrench'],
  ['ftsc_r_cfg_transform_wrench', 'ftsc_n_cfg_transform', 'ftsc_n_cfg_wrench'],
]);
export function measurementPath(snapshot) {
  const rel = new Map(snapshot.relations.map((r) => [r.relation_id, r]));
  return MEASUREMENT_PATH.map(([id, from, to]) => {
    const r = rel.get(id);
    if (!r || r.from_node_id !== from || r.to_node_id !== to) throw new Error(`force-torque: measurement path step ${id} is not published as ${from} -> ${to}`);
    return r;
  });
}

// Back links on the passports of the context products: component id -> list of { role, branch, target }. A context
// product links to its branch only; an anchor (none in version 1) would link to its own node.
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
  identified_constituent: 'This product is identified in a documented configuration. The link shows its role there; the configuration\'s other items are not parts of this product.',
  context_only: 'Shown for orientation only. The page does not establish this product\'s construction, gauges, electronics, interface, calibration file or suppliers, and gives it none of the branch\'s items.',
};
export const componentBacklink = (list) => (list?.length
  ? `<aside class="asc-backlink" aria-label="Force/torque sensing supply chain"><p><b>Force/torque sensing supply chain pilot:</b> ${list.map((x) => `<a href="${PAGE_PATH}#${esc(x.target)}">${esc(x.branch)}</a> <span class="asc-dim">(${x.role === 'context_only' ? 'context only' : 'identified constituent'})</span>.`).join(' ')} ${[...new Set(list.map((x) => x.role))].map((k) => esc(ROLE_TEXT[k])).join(' ')}</p></aside>`
  : '');

export function renderForceTorquePage(snapshot, { products, makers = {} }) {
  const byId = new Map(products.map((r) => [r.component_id, r]));
  const nodes = new Map(snapshot.nodes.map((n) => [n.node_id, n]));
  const branchOf = new Map(snapshot.branches.map((b) => [b.branch_id, b]));
  const branches = [...snapshot.branches].sort((a, b) => a.display_order - b.display_order);
  const c = snapshot.counts;
  const neighbours = (id) => [...new Set(snapshot.relations.flatMap((r) => (r.from_node_id === id ? [r.to_node_id] : r.to_node_id === id ? [r.from_node_id] : [])))];
  const productLink = (id) => {
    const r = byId.get(id);
    if (!r) throw new Error(`force-torque: ${id} is not a published Components product`);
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
    const product = n.component_ids.length ? `<dt>Catalogue product</dt><dd>${n.component_ids.map(productLink).join('<br>')}<br><span class="asc-dim">Identified in this configuration. Its other items are not parts of this product.</span></dd>` : '';
    return `<article class="asc-detail" id="${esc(n.node_id)}" data-node="${esc(n.node_id)}" aria-labelledby="${esc(n.node_id)}-h">
<header><p class="asc-eye">${typeBadge(n.node_type)} ${levelBadge(n.scope_level)}${n.organisation ? ` <span class="asc-dim">${esc(n.organisation)}</span>` : ''}</p><h4 id="${esc(n.node_id)}-h" tabindex="-1">${esc(n.name)}</h4></header>
<p class="asc-fn">${esc(n.function)}</p>
<dl class="asc-kv">${product}<dt>Scope</dt><dd>${esc(SCOPE_TYPES[b.scope_type].label)}: ${esc(b.reference_identity)}</dd><dt>Applies at</dt><dd>${esc(SCOPE_LEVELS[n.scope_level].label)}. ${esc(SCOPE_LEVELS[n.scope_level].text)}</dd><dt>Revision</dt><dd>${esc(n.revision_scope)}</dd><dt>Rights</dt><dd class="tsc-licence">${esc(b.rights_note)}</dd><dt>Limitations</dt><dd>${esc(n.limitations)}</dd><dt>Checked</dt><dd>${esc(n.checked_at)}</dd></dl>
${out.length || inc.length ? `<h5>Links</h5><ul class="asc-rels">${[...out, ...inc].map((r) => relLine(r, n.node_id)).join('\n')}</ul>` : ''}
${n.open_questions.length ? `<h5>Open questions</h5><ul class="asc-q">${n.open_questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}
<h5>Sources</h5><ul class="asc-srcs">${n.sources.map((s) => `<li>${ext(s.url, s.publisher)} · ${esc(s.locator)} · ${esc(s.revision)}${s.source_date ? ` · ${esc(s.source_date)}` : ''}</li>`).join('')}</ul>
<p class="asc-back"><a href="#${esc(b.branch_id)}-map">Back to the ${esc(b.name)} map</a></p>
</article>`;
  };
  const path = snapshot.branches.some((b) => b.scope_type === 'documented_configuration') ? measurementPath(snapshot) : [];
  const pathHtml = (b) => {
    const steps = path.filter((r) => nodes.get(r.from_node_id).branch_id === b.branch_id);
    if (!steps.length) return '';
    return `<div class="ftsc-path" id="${esc(b.branch_id)}-path"><h4>Measurement path, in order</h4>
<p class="asc-dim">From the transducer to the six-axis output, as the cited manual describes the data flowing. Each step is one link below, with its condition. Applying the coefficients is not calibrating the sensor.</p>
<ol>${steps.map((r) => `<li data-relation="${esc(r.relation_id)}"><p>${nodeName(nodes.get(r.from_node_id))} <span class="asc-verb">${esc(RELATION_TYPES[r.relation_type])}</span> ${nodeName(nodes.get(r.to_node_id))}</p><p>${esc(r.claim)}${r.condition ? ` <span class="asc-dim">${esc(r.condition)}</span>` : ''}</p></li>`).join('\n')}</ol></div>`;
  };
  const branchHtml = (b) => {
    const list = snapshot.nodes.filter((n) => n.branch_id === b.branch_id).sort((x, y) => x.display_order - y.display_order);
    const card = (n) => `<li><a class="asc-node asc-node-${esc(n.node_type)}" href="#${esc(n.node_id)}" data-asc-node="${esc(n.node_id)}" data-scope-level="${esc(n.scope_level)}" data-links="${esc(neighbours(n.node_id).join(' '))}">${typeBadge(n.node_type)}<span class="asc-node-n">${esc(n.name)}</span>${n.component_ids.length ? `<span class="asc-node-c">${esc(n.component_ids.join(', '))}</span>` : n.scope_level === 'serial_specific' ? `<span class="asc-node-c">${esc(SCOPE_LEVELS.serial_specific.label)}</span>` : ''}</a></li>`;
    const anchors = b.anchor_component_ids.length ? `<dt>Identified catalogue products</dt><dd>${b.anchor_component_ids.map(productLink).join('<br>')}</dd>` : '';
    const context = b.context_component_ids.length ? `<dt>Context only</dt><dd>${b.context_component_ids.map(productLink).join('<br>')}<br><span class="asc-dim">Related catalogue sensors shown for orientation. They receive none of this branch's items, and their construction, interface and calibration file are not established here.</span></dd>` : '';
    const rights = b.rights_url ? `${ext(b.rights_url, 'Rights statement')}<br>${esc(b.rights_note)}` : esc(b.rights_note);
    return `<section class="asc-branch" id="${esc(b.branch_id)}" aria-labelledby="${esc(b.branch_id)}-h" data-scope="${esc(b.scope_type)}">
<h3 id="${esc(b.branch_id)}-h">${esc(b.name)}</h3>
<p class="asc-eye"><span class="asc-type asc-type-scope-${esc(b.scope_type)}">${esc(SCOPE_TYPES[b.scope_type].label)}</span></p>
<p class="asc-sum">${esc(b.summary)}</p>
<dl class="asc-kv asc-scope"><dt>Identity</dt><dd>${esc(b.reference_identity)}</dd><dt>What this scope means</dt><dd>${esc(SCOPE_TYPES[b.scope_type].text)}</dd><dt>Documents</dt><dd>${esc(b.document_revision)}</dd>${anchors}<dt>Rights</dt><dd class="tsc-licence">${rights}</dd><dt>Applies to</dt><dd>${esc(b.applies_to)}</dd><dt>Not universal</dt><dd>${esc(b.not_universal)}</dd>${context}</dl>
${pathHtml(b)}
<div class="asc-grid">
<nav class="asc-map" id="${esc(b.branch_id)}-map" aria-label="${esc(b.name)}: nodes, from the system to its parts, signals, operations and limits"><ol>${list.map(card).join('\n')}</ol></nav>
<div class="asc-details" data-asc-details>${list.map(detail).join('\n')}
<p class="asc-hint" data-asc-hint hidden>Choose a node to see what it is, where it applies, its links, sources and open questions.</p></div>
</div>
<div class="asc-gap"><h4>Knowledge gap</h4><p>${esc(b.knowledge_gap)}</p><h4>Qualification question</h4><p>${esc(b.qualification_question)}</p></div>
</section>`;
  };
  const nTypes = Object.entries(c.nodes_by_type).filter(([, v]) => v).map(([k, v]) => `${v} ${PLURAL[k][v === 1 ? 0 : 1]}`).join(', ');
  const html = `<header class="cx-head asc-head">
<p class="kicker">Components · Pilot</p>
<h1>Force/torque sensing supply chain</h1>
<p class="lede">How a six-axis force/torque sensor with silicon strain gauges turns load into three forces and three torques: the machined body and its gauges, conditioning electronics and cables, adapters, the sensor frame, and the path from six gauge channels through a serial-specific calibration matrix to the output. Two scopes kept apart: ATI's family architecture and one DAQ F/T system as an ATI manual illustrates it.</p>
<p class="ask">For companies assessing whether they could build, supply, integrate or check parts of a force/torque measurement chain. Each link says what the cited manual revision documents, what is general and what is not established. Nothing here is a bill of materials, a supplier list, a qualified product, a humanoid installation or a safety function, and nothing is a gauge-bonding, wiring or calibration procedure.</p>
<nav class="views" aria-label="Force/torque sensing supply chain"><a href="#asc-evidence">How to read it</a>${branches.map((b) => `<a href="#${esc(b.branch_id)}">${esc(b.name.split(':')[0])}</a>`).join('')}<a href="#asc-method">Scope and method</a><a href="/components/#families">Hardware stack</a><a href="/components/#anatomy">Anatomy</a></nav>
</header>
<section class="asc-legend" id="asc-evidence" aria-labelledby="asc-evidence-h">
<h2 id="asc-evidence-h">How to read it</h2>
<ul>${Object.keys(EVIDENCE).map((k) => `<li>${evBadge(k)} <span>${esc(EVIDENCE[k].text)}</span> <b class="asc-n">${c.relations_by_evidence[k]}</b></li>`).join('')}</ul>
<p class="asc-dim">${Object.keys(SCOPE_TYPES).map((k) => `<b>${esc(SCOPE_TYPES[k].label)}:</b> ${esc(SCOPE_TYPES[k].text)}`).join(' ')} Each branch starts from its own system, never from a catalogue product, and no link crosses from one scope to the other.</p>
<ul class="ftsc-levels">${Object.keys(SCOPE_LEVELS).map((k) => `<li>${levelBadge(k)} <span>${esc(SCOPE_LEVELS[k].text)}</span> <b class="asc-n">${c.nodes_by_scope_level[k]}</b></li>`).join('')}</ul>
<p class="asc-dim">No supplier relationship and no measurement value are documented in this pilot.</p>
</section>
<div class="asc-root" data-asc>
<p class="asc-tools" data-asc-tools hidden><button type="button" class="asc-reset" data-asc-reset>Reset selection</button> <span class="asc-dim" data-asc-status aria-live="polite"></span></p>
${branches.map(branchHtml).join('\n')}
</div>
<section class="asc-method" id="asc-method" aria-labelledby="asc-method-h">
<h2 id="asc-method-h">Scope and method</h2>
<p>This pilot holds ${c.branches} branches and ${c.nodes} nodes (${esc(nTypes)}) with ${c.relations} links. Systems, blocks, parts, signals, operations, software, calibration data and operating limits are counted separately from the ${products.length} product records of the Components catalogue, which this pilot does not change.</p>
<p>It covers six-axis force/torque sensing with silicon strain gauges, from the transducer to a host computer, as one manufacturer documents it: not other sensing principles, tactile pressure images, single-axis load cells, joint torque sensors or motor-current torque estimates, and not the sensor market. The configuration is frozen to the manual revision and figure it names; the manual's other interface systems are alternatives, not installed parts of it. Catalogue sensors appear only as context: their construction, interface, calibration file and suppliers are not established. A sensor using another principle receives nothing from this page.</p>
<p>There are no ranges, overload ratings, accuracies, resolutions, sampling rates, voltages, prices or calibration coefficients here. Calibration values exist for each sensor serial number and are not reproduced or inferred. Missing information is left out, never filled in.</p>
<p>The ATI manuals and web page are linked, not reproduced: they are copyrighted publisher documents, all rights reserved, and not an open-hardware licence.</p>
<p>The same data is available as JSON: <a href="/${esc(FILE)}">the published snapshot</a>, <code>GET /v1/atlases/${esc(ATLAS_ID)}</code> (optional <code>node</code> or <code>component</code>) and the MCP tool <code>get_atlas</code> with <code>name=${esc(ATLAS_ID)}</code>. Exported ${esc(snapshot.exported_at.slice(0, 10))}.</p>
</section>`;
  const description = `Force/torque sensing supply chain pilot: ATI's silicon-strain-gauge family architecture and the DAQ F/T system of manual 9620-05-DAQ-25, with ${c.nodes} sourced nodes. Documented, general and not established links are kept apart.`;
  return { html, description };
}
