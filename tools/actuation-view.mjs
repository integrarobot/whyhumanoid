// Actuation supply chain page (/components/actuation-supply-chain/, 8 Dec 2026): two illustrative branches built only
// from the public snapshot data/components/actuation-supply-chain.json (server/src/actuation/contract.js). Static and
// complete without JavaScript: every branch and node is an anchored section with its sources and limitations;
// assets/actuation.js adds selection, neighbour highlighting, deep links and reset.
import { NODE_TYPES, RELATION_TYPES, EVIDENCE, METRIC_KINDS, PAGE_PATH } from '../server/src/actuation/contract.js';

export { PAGE_PATH };
const esc = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const ext = (url, label) => `<a href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(label)} <span aria-hidden="true">↗</span></a>`;
const EV_CLASS = { documented_relationship: 'doc', general_dependency: 'gen', hypothesis: 'hyp' };
const evBadge = (k) => `<span class="asc-ev asc-ev-${EV_CLASS[k]}"><span class="asc-ev-mark" aria-hidden="true"></span>${esc(EVIDENCE[k].label)}</span>`;
const typeBadge = (k) => `<span class="asc-type asc-type-${esc(k)}">${esc(NODE_TYPES[k])}</span>`;
const fmtNumber = (v) => new Intl.NumberFormat('en-GB').format(v);

// Entry links from the hardware stack and the anatomy joint (tools/components-view.mjs, tools/anatomy-view.mjs).
// Each names a branch of the snapshot; the build fails if a named branch is not published.
export const ENTRY_BRANCHES = Object.freeze({ motion: null, materials: 'asc_b_pm_motor', motor: 'asc_b_pm_motor', reducer: 'asc_b_geared_transmission' });
export function entryHref(snapshot, key) {
  if (!snapshot) return null;
  const b = ENTRY_BRANCHES[key];
  if (b === undefined) throw new Error(`actuation: unknown entry ${key}`);
  if (b === null) return PAGE_PATH;
  if (!snapshot.branches.some((x) => x.branch_id === b)) throw new Error(`actuation: entry ${key} names ${b}, which is not a published branch`);
  return `${PAGE_PATH}#${b}`;
}
// Component passports that the snapshot references: id -> [{ node_id, name, branch names }].
export function componentNodes(snapshot) {
  const out = new Map();
  if (!snapshot) return out;
  for (const n of snapshot.nodes) for (const c of n.component_ids) {
    if (!out.has(c)) out.set(c, []);
    out.get(c).push({ node_id: n.node_id, name: n.name, node_type: n.node_type });
  }
  return out;
}
export const componentBacklink = (list) => (list?.length
  ? `<aside class="asc-backlink" aria-label="Actuation supply chain"><p><b>Actuation supply chain pilot:</b> ${list.map((x) => `<a href="${PAGE_PATH}#${esc(x.node_id)}">${esc(x.name)}</a> (${esc(NODE_TYPES[x.node_type].toLowerCase())})`).join(', ')}. The pilot shows which upstream steps are documented, general or not established for this product; it does not establish a bill of materials or a supplier.</p></aside>`
  : '');

export function renderActuationPage(snapshot, { products, makers = {} }) {
  const byId = new Map(products.map((r) => [r.component_id, r]));
  const nodes = new Map(snapshot.nodes.map((n) => [n.node_id, n]));
  const branches = [...snapshot.branches].sort((a, b) => a.display_order - b.display_order);
  const c = snapshot.counts;
  const neighbours = (id) => [...new Set(snapshot.relations.flatMap((r) => (r.from_node_id === id ? [r.to_node_id] : r.to_node_id === id ? [r.from_node_id] : [])))];
  const productLink = (id) => {
    const r = byId.get(id);
    if (!r) throw new Error(`actuation: ${id} is not a published Components product`);
    const maker = makers[id]?.[0]?.name ?? r.manufacturer;
    return `<a href="/components/${esc(id.toLowerCase())}/">${esc(r.name)}</a> <span class="asc-dim">${esc(id)}${maker ? ` · ${esc(maker)}` : ''}</span>`;
  };
  const relLine = (r, here) => {
    const from = nodes.get(r.from_node_id);
    const to = nodes.get(r.to_node_id);
    const name = (n) => (n.node_id === here ? `<b>${esc(n.name)}</b>` : `<a href="#${esc(n.node_id)}" data-asc-go="${esc(n.node_id)}">${esc(n.name)}</a>`);
    const src = r.source_url ? `<p class="asc-src">Source: ${ext(r.source_url, r.source_publisher)} · ${esc(r.source_locator)}${r.source_date ? ` · ${esc(r.source_date)}` : ''} · checked ${esc(r.checked_at)}</p>` : `<p class="asc-src">No source establishes this link. Checked ${esc(r.checked_at)}.</p>`;
    return `<li class="asc-rel asc-rel-${EV_CLASS[r.evidence_status]}"${r.from_node_id === here ? ` id="${esc(r.relation_id)}"` : ''} data-evidence="${esc(r.evidence_status)}" data-relation-type="${esc(r.relation_type)}">
<p class="asc-rel-h">${evBadge(r.evidence_status)} ${name(from)} <span class="asc-verb">${esc(RELATION_TYPES[r.relation_type])}</span> ${name(to)}</p>
<p>${esc(r.claim)}</p><p class="asc-dim">Scope: ${esc(r.scope)}</p><p class="asc-lim">${esc(r.limitations)}</p>${src}</li>`;
  };
  const metricHtml = (m) => `<li class="asc-metric" id="${esc(m.metric_id)}"><p class="asc-rel-h"><span class="asc-type">${esc(METRIC_KINDS[m.metric_kind])}</span> <b>${m.value === null ? 'Not disclosed in this source' : `${m.qualifier === 'approximately' ? 'approximately ' : m.qualifier === 'up_to' ? 'up to ' : m.qualifier === 'at_least' ? 'at least ' : ''}${esc(fmtNumber(m.value))}${m.unit === 'percent' ? '%' : ` ${esc(m.unit)}`}`}</b> · ${esc(m.geography)} · ${esc(m.period)}</p>
<p>Of: ${esc(m.denominator)}. ${esc(m.method)}.</p><p class="asc-lim">${esc(m.limitations)}</p><p class="asc-src">Source: ${ext(m.source_url, m.source_publisher)} · ${esc(m.source_locator)}${m.source_date ? ` · ${esc(m.source_date)}` : ''} · checked ${esc(m.checked_at)}</p></li>`;
  const detail = (n, branch) => {
    const out = snapshot.relations.filter((r) => r.from_node_id === n.node_id);
    const inc = snapshot.relations.filter((r) => r.to_node_id === n.node_id);
    const metrics = snapshot.metrics.filter((m) => m.node_id === n.node_id);
    const other = n.branch_ids.filter((b) => b !== branch.branch_id).map((b) => snapshot.branches.find((x) => x.branch_id === b));
    const products = n.component_ids.length ? `<dt>${n.node_type === 'component_reference' ? 'Catalogue product' : 'Catalogue examples of this family'}</dt><dd>${n.component_ids.map(productLink).join('<br>')}${n.node_type === 'component_reference' ? '' : '<br><span class="asc-dim">An example of the family in Components, not a documented input of any product shown here.</span>'}</dd>` : '';
    // A node in two branches is described once, in its first branch; the other branch links to it.
    if (n.branch_ids[0] !== branch.branch_id) return '';
    return `<article class="asc-detail" id="${esc(n.node_id)}" data-node="${esc(n.node_id)}" aria-labelledby="${esc(n.node_id)}-h">
<header><p class="asc-eye">${typeBadge(n.node_type)}${n.organisation ? ` <span class="asc-dim">${esc(n.organisation)}</span>` : ''}</p><h4 id="${esc(n.node_id)}-h" tabindex="-1">${esc(n.name)}</h4></header>
<p class="asc-fn">${esc(n.function)}</p>
<dl class="asc-kv">${products}<dt>Architecture and scope</dt><dd>${esc(n.architecture_scope)}</dd>${other.length ? `<dt>Also in</dt><dd>${other.map((b) => `<a href="#${esc(b.branch_id)}">${esc(b.name)}</a>`).join(', ')}</dd>` : ''}<dt>Limitations</dt><dd>${esc(n.limitations)}</dd><dt>Checked</dt><dd>${esc(n.checked_at)}</dd></dl>
${out.length || inc.length ? `<h5>Links</h5><ul class="asc-rels">${[...out, ...inc].map((r) => relLine(r, n.node_id)).join('\n')}</ul>` : ''}
${metrics.length ? `<h5>Context figure</h5><ul class="asc-rels">${metrics.map(metricHtml).join('')}</ul>` : ''}
${n.open_questions.length ? `<h5>Open questions</h5><ul class="asc-q">${n.open_questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}
<h5>Sources</h5><ul class="asc-srcs">${n.sources.map((s) => `<li>${ext(s.url, s.publisher)} · ${esc(s.locator)}${s.source_date ? ` · ${esc(s.source_date)}` : ''}</li>`).join('')}</ul>
<p class="asc-back"><a href="#${esc(branch.branch_id)}-map">Back to the ${esc(branch.name.toLowerCase())} map</a></p>
</article>`;
  };
  const branchHtml = (b) => {
    const list = snapshot.nodes.filter((n) => n.branch_ids.includes(b.branch_id)).sort((x, y) => x.display_order - y.display_order);
    const card = (n) => `<li><a class="asc-node asc-node-${esc(n.node_type)}" href="#${esc(n.node_id)}" data-asc-node="${esc(n.node_id)}" data-links="${esc(neighbours(n.node_id).join(' '))}">${typeBadge(n.node_type)}<span class="asc-node-n">${esc(n.name)}</span>${n.component_ids.length ? `<span class="asc-node-c">${esc(n.component_ids.join(', '))}</span>` : ''}</a></li>`;
    return `<section class="asc-branch" id="${esc(b.branch_id)}" aria-labelledby="${esc(b.branch_id)}-h">
<h3 id="${esc(b.branch_id)}-h">${esc(b.name)}</h3>
<p class="asc-sum">${esc(b.summary)}</p>
<dl class="asc-kv asc-scope"><dt>Applies to</dt><dd>${esc(b.applies_to)}</dd><dt>Not universal</dt><dd>${esc(b.not_universal)}</dd></dl>
<div class="asc-grid">
<nav class="asc-map" id="${esc(b.branch_id)}-map" aria-label="${esc(b.name)}: nodes, from the catalogue product upstream"><ol>${list.map(card).join('\n')}</ol></nav>
<div class="asc-details" data-asc-details>${list.map((n) => detail(n, b)).join('\n')}
<p class="asc-hint" data-asc-hint hidden>Choose a node to see what it does, its links, sources and open questions.</p></div>
</div>
<div class="asc-gap"><h4>Knowledge gap</h4><p>${esc(b.knowledge_gap)}</p><h4>Qualification question</h4><p>${esc(b.qualification_question)}</p></div>
</section>`;
  };
  const PLURAL = { component_reference: ['catalogue product', 'catalogue products'], material_family: ['material family', 'material families'], part_family: ['part family', 'part families'], process: ['process', 'processes'], equipment: ['equipment example', 'equipment examples'] };
  const nTypes = Object.entries(c.nodes_by_type).filter(([, v]) => v).map(([k, v]) => `${v} ${PLURAL[k][v === 1 ? 0 : 1]}`).join(', ');
  const html = `<header class="cx-head asc-head">
<p class="kicker">Components · Pilot</p>
<h1>Actuation supply chain</h1>
<p class="lede">Where the parts of a robot joint come from: two illustrative routes, from a catalogue product back through materials, processes and the equipment that makes and measures them.</p>
<p class="ask">For companies assessing whether they could make, finish or inspect actuation parts. Each step says what is documented, what is a general technical dependency and what is not established. Buying a machine or a material does not make a qualified robot supplier.</p>
<nav class="views" aria-label="Actuation supply chain"><a href="#asc-evidence">How to read it</a>${branches.map((b) => `<a href="#${esc(b.branch_id)}">${esc(b.name)}</a>`).join('')}<a href="#asc-method">Scope and method</a><a href="/components/#families">Hardware stack</a><a href="/components/#anatomy">Anatomy</a></nav>
</header>
<section class="asc-legend" id="asc-evidence" aria-labelledby="asc-evidence-h">
<h2 id="asc-evidence-h">How to read it</h2>
<ul>${Object.keys(EVIDENCE).map((k) => `<li>${evBadge(k)} <span>${esc(EVIDENCE[k].text)}</span> <b class="asc-n">${c.relations_by_evidence[k]}</b></li>`).join('')}</ul>
<p class="asc-dim">Not a serial chain that every joint follows: direct-drive joints need no reducer, not every motor uses rare-earth magnets, and gear routes depend on geometry, material and tolerance. No supplier relationship is documented in this pilot. Manufacturer statements are attributed, not independent tests.</p>
</section>
<div class="asc-root" data-asc>
<p class="asc-tools" data-asc-tools hidden><button type="button" class="asc-reset" data-asc-reset>Reset selection</button> <span class="asc-dim" data-asc-status aria-live="polite"></span></p>
${branches.map(branchHtml).join('\n')}
</div>
<aside class="note" id="asc-next" aria-label="From the part to your factory"><p>Could your plant make parts like these? Open a fictional machining plant and compare two separate parts, a splined shaft and a bearing housing. Or see what an industrial diversification report covers, with another fictional workshop. Both use illustrative figures; neither shows orders or that a part is viable for you.</p>
<p class="views"><a href="/app/#industrial/example-machining">Explore a machining example</a><a href="/industrial-diversification/#example">Assess what your factory could supply</a></p></aside>
<section class="asc-method" id="asc-method" aria-labelledby="asc-method-h">
<h2 id="asc-method-h">Scope and method</h2>
<p>This pilot holds ${c.branches} branches and ${c.nodes} nodes (${esc(nTypes)}) with ${c.relations} links and ${c.metrics} context ${c.metrics === 1 ? 'figure' : 'figures'}. The pilot's generic family, process and equipment nodes are counted separately from the ${products.length} product records of the Components catalogue; the linked product and material examples, such as an electrical steel grade, keep their existing catalogue record.</p>
<p>The catalogue products shown are separate examples, not a compatible assembly: their coexistence here establishes no installed bill of materials, composition or supplier. The anatomy joint on the Components page stays an illustrative drawing; nothing here says these products are installed in Calvin, G1, Optimus or any other robot.</p>
<p>A context figure keeps its own period, geography and denominator; it is not a robot-specific dependency, a forecast or a risk score. Unknown values are left empty, never zero. Sources were checked on the dates shown; checking does not make an older statement current.</p>
<p>The same data is available as JSON: <a href="/${esc('data/components/actuation-supply-chain.json')}">the published snapshot</a>, <code>GET /v1/atlases/actuation-supply-chain</code> (optional <code>node</code> or <code>component</code>) and the MCP tool <code>get_atlas</code> with <code>name=actuation-supply-chain</code>. Exported ${esc(snapshot.exported_at.slice(0, 10))}.</p>
</section>`;
  const description = `Actuation supply chain pilot: ${c.branches} illustrative branches, permanent-magnet motor and geared transmission, with ${c.nodes} sourced nodes from catalogue products to materials, processes and equipment. Documented, general and not established links are kept apart.`;
  return { html, description };
}
