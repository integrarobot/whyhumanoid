// Components explorer (23 Nov 2026; complete public listing since 24 Nov 2026): the static HTML of /components/ and of
// every product address, built from the public summary of every product (data/preview/hardware.json and
// component-software.json: the fields of server/src/access/fields.js), the coverage counts
// (data/components/coverage.json) and the reviewed public makers (tools/components-makers.json). The product view
// comes from assets/components-core.js, the same code the browser runs for subscribers: public rows carry
// _summary: true, so every paid field says "With the subscription" instead of pretending the source lacks it.
//
// Nothing beyond the public fields reaches these pages: the full passports render only after sign-in
// (assets/components.js asks the API with the visitor's own session, and the server checks the subscription).

import { existsSync, readFileSync } from 'node:fs';
import { componentsCore } from './export-components.mjs';
import { anatomyContent, renderAnatomy } from './anatomy-view.mjs';
import { loadWiki } from './wiki-model.mjs';
import { renderEvidenceSummary } from './evidence-summary-view.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const W = componentsCore();
const esc = W.esc;

// Organisations of the public products that are not this tool's to decide: a reviewed file, public products only.
export function componentsModel() {
  const hw = read('data/preview/hardware.json');
  const sw = read('data/preview/component-software.json');
  const index = read('data/preview/index.json').tabs;
  const coverage = read('data/components/coverage.json');
  const cfg = read('tools/components-makers.json');
  // Public summaries: flagged so the shared renderer marks every absent paid field as such.
  const products = hw.rows.map((r) => ({ ...r, _summary: true }));
  const software = sw.rows.map((r) => ({ ...r, _summary: true }));
  const publicIds = new Set([...products, ...software].map((r) => r.component_id));
  for (const id of Object.keys(cfg.makers)) if (!publicIds.has(id)) throw new Error(`tools/components-makers.json names ${id}, which is not a public Components row`);
  for (const r of [...products, ...software]) if (!cfg.makers[r.component_id]?.length) throw new Error(`tools/components-makers.json has no reviewed maker for public product ${r.component_id} (${r.name})`);
  for (const rel of cfg.related) if (!publicIds.has(rel.from) || !publicIds.has(rel.to)) throw new Error(`tools/components-makers.json: related ${rel.from} -> ${rel.to} is not between public rows`);
  for (const id of publicIds) if (![...coverage.ids.products, ...coverage.ids.software].includes(id)) throw new Error(`coverage.json does not list public row ${id}`);
  const meta = index.find((t) => t.id === 'hardware');
  // An ID-scoped addition keeps the earlier rows and their snapshot. Its new products have their own dated export.
  const productSnapshots = Object.fromEntries((meta?.additions ?? []).flatMap((a) => a.ids.map((id) => [id, a.snapshot])));
  const coverageSnapshot = [coverage.snapshot.exported_at, ...(coverage.snapshot.additions ?? []).map((a) => a.exported_at)]
    .filter((date) => Number.isFinite(Date.parse(date))).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1);
  // Mechanical classification and documented robot relations (30 Nov 2026, tools/export-component-links.mjs), once
  // published: the public facets join each classified product; a product without a row stays unclassified.
  const classification = existsSync(new URL('data/components/classification.json', root)) ? read('data/components/classification.json') : null;
  const relations = existsSync(new URL('data/components/robot-relations.json', root)) ? read('data/components/robot-relations.json') : null;
  const facets = new Map((classification?.rows ?? []).map((r) => [r.component_id, r]));
  for (const id of facets.keys()) if (!products.some((p) => p.component_id === id)) throw new Error(`classification.json classifies ${id}, which is not a public product`);
  for (const r of products) if (facets.has(r.component_id)) Object.assign(r, { product_type: facets.get(r.component_id).product_type, transmission_mechanism: facets.get(r.component_id).transmission_mechanism, output_motion: facets.get(r.component_id).output_motion });
  // Robot Hardware Facts (1 Dec 2026, tools/export-robot-hardware.mjs): facts that name a catalogue part point to its
  // relation, so the component page links the same reviewed edge on the robot page.
  const hardwareFacts = existsSync(new URL('data/robots/hardware-facts.json', root)) ? read('data/robots/hardware-facts.json').facts : [];
  return { hardwareFacts, products, software, coverage, makers: cfg.makers, related: cfg.related, snapshot: meta?.snapshot ?? hw.snapshot, productSnapshots, coverageSnapshot, total: coverage.counts.products, classification, relations: relations?.relations ?? [], linkVocab: { ...(classification?.vocabulary ?? {}), ...(relations ? { evidence_status: relations.vocabulary.evidence_status, configuration_kind: relations.vocabulary.configuration_kind } : {}) } };
}
const labelOf = (cm, facet, id) => cm.linkVocab?.[facet]?.find((v) => v.id === id)?.label ?? String(id ?? '').replace(/_/g, ' ');
// The documented relations of one product, or of one robot (catalogue id), as published.
export const relationsOfComponent = (cm, id) => cm.relations.filter((r) => r.component_id === id);
export const relationsOfRobot = (cm, robotId) => cm.relations.filter((r) => String(r.robot_model_id) === String(robotId));
const relationLine = (cm, r, side) => {
  const dash = '<span class="na">Not documented</span>';
  const part = r.component_id ? `<a href="${esc(r.component_path)}">${esc(r.component_name ?? r.component_id)}</a>` : `${esc(labelOf(cm, 'transmission_mechanism', r.transmission_mechanism))} <span class="dim">(technology only, no part named)</span>`;
  const robot = r.robot_path ? `<a href="${esc(r.robot_path)}">${esc(r.robot_name ?? `Robot ${r.robot_model_id}`)}</a>` : esc(r.robot_name ?? `Robot ${r.robot_model_id}`);
  const facts = side === 'component' && r.robot_path ? (cm.hardwareFacts ?? []).filter((f) => f.relation_id === r.relation_id) : [];
  const factLinks = facts.length ? `<p class="crr-more">${facts.map((f) => `<a href="${esc(r.robot_path)}#${esc(f.fact_id)}">Internal hardware on the robot page: ${esc(f.subsystem)}</a>`).join(' · ')}</p>` : '';
  return `<li class="crr" id="${esc(r.relation_id)}"><p class="crr-h">${side === 'component' ? robot : part} <span class="crr-st">${esc(labelOf(cm, 'evidence_status', r.evidence_status))}</span></p>${factLinks}
<dl class="crr-kv"><dt>Robot version</dt><dd>${r.robot_version ? esc(r.robot_version) : dash}</dd><dt>Subsystem or joint</dt><dd>${r.joint_or_subsystem ? esc(r.joint_or_subsystem) : dash}</dd><dt>Configuration</dt><dd>${r.configuration_kind ? esc(labelOf(cm, 'configuration_kind', r.configuration_kind)) : dash}</dd>${r.transmission_mechanism && r.component_id ? `<dt>Mechanism</dt><dd>${esc(labelOf(cm, 'transmission_mechanism', r.transmission_mechanism))}</dd>` : ''}<dt>Evidence date</dt><dd>${r.evidence_date ? esc(r.evidence_date) : '<span class="na">Not documented</span>'}</dd><dt>Limits</dt><dd>${r.limitations ? esc(r.limitations) : dash}</dd><dt>${r.sources.length === 1 ? 'Source' : 'Sources'}</dt><dd>${r.sources.map((s) => `<a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>${s.locator ? ` <span class="dim">${esc(s.locator)}</span>` : ''}`).join('<br>')}<br><span class="dim">Checked ${esc(r.checked_at)} · ${esc(r.relation_id)}</span></dd></dl></li>`;
};
// "Robots documented to use it" on a component page; "Components documented on this robot" on a robot page.
export function componentRobotsSection(cm, id) {
  if (!cm.relations) return '';
  const list = relationsOfComponent(cm, id);
  return `<section class="pp-sec" id="sec-robots"><h2>Documented use in robots</h2>${list.length ? `<ul class="crrs">${list.map((r) => relationLine(cm, r, 'component')).join('')}</ul><p class="crr-note">Each relation covers what its sources show, on the robot and configuration named, and nothing more.</p>` : '<p class="na">No documented use in the catalogue.</p>'}</section>`;
}
export function robotComponentsSection(cm, robotId) {
  const list = relationsOfRobot(cm, robotId);
  if (!list.length) return '';
  return `<section id="components"><h2>Documented components</h2>${robotComponentsList(cm, robotId)}</section>`;
}
// The documented relations of a robot, without their section, for the Internal hardware section (1 Dec 2026), which
// keeps the #components anchor on the block that holds them.
export function robotComponentsList(cm, robotId) {
  const list = relationsOfRobot(cm, robotId);
  if (!list.length) return '';
  return `<ul class="crrs">${list.map((r) => relationLine(cm, r, 'robot')).join('')}</ul><p class="key">From the <a href="/components/">Components</a> category: each relation covers what its sources show, on the configuration named. A research team's modification is not the factory robot.</p>`;
}
export function classificationHtml(cm, r) {
  if (!r.product_type) return '';
  return `<dl class="pp-kv cx-class"><dt>Product type</dt><dd>${esc(labelOf(cm, 'product_type', r.product_type))}</dd><dt>Transmission mechanism</dt><dd>${esc(labelOf(cm, 'transmission_mechanism', r.transmission_mechanism))}</dd><dt>Output motion</dt><dd>${esc(labelOf(cm, 'output_motion', r.output_motion))}</dd><dt>Stages and source</dt><dd id="cx-class-paid"><span class="na">The ordered transmission stages, the source of this classification and its check date come with the data subscription.</span></dd></dl>`;
}

const makersHtml = (cm, id, companyPath) => (cm.makers[id] ?? []).map((m) => {
  const path = companyPath(m.name);
  return `${path ? `<a href="${path}">${esc(m.name)}</a>` : esc(m.name)} <small>(${esc(m.role)})</small>`;
}).join(', ');

const fmtDay = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'not recorded' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};

const REVIEW_GROUPS = [
  { key: 'checked', label: 'Reviewed', meaning: 'Primary sources checked for the scope stated in the record.' },
  { key: 'partial', label: 'Partially reviewed', meaning: 'Identity and selected specifications checked against primary sources.' },
  { key: 'pending', label: 'Pending review', meaning: 'Original-source review is pending or has no recorded status.' },
];

const componentReviewAnchor = (key) => `component-review-${key}`;

function componentReviewGroups(products) {
  const grouped = Map.groupBy(products, (r) => {
    const state = W.reviewState(r);
    return state === 'unknown' ? 'pending' : state;
  });
  return REVIEW_GROUPS.map((group) => ({ ...group, entries: grouped.get(group.key) ?? [] }));
}

const reviewDate = (date) => `<time datetime="${esc(String(date).slice(0, 10))}">${esc(fmtDay(date))}</time>`;
const reviewCutoff = (cm) => {
  const date = cm.coverageSnapshot ?? cm.coverage.snapshot.exported_at ?? cm.snapshot;
  return date ? `Data as of ${reviewDate(date)}` : 'Snapshot date not recorded';
};

export function renderComponentReviewSummary(cm, { home = false, groups = componentReviewGroups(cm.products) } = {}) {
  return renderEvidenceSummary({
    id: 'component-reviews', title: 'Component reviews', action: 'View components',
    cutoff: `${reviewCutoff(cm)} · ${cm.products.length} public component records`,
    metrics: groups.map(({ key, label, meaning, entries }) => ({
      key, label, meaning, count: entries.length, href: `${home ? '/components/' : ''}#${componentReviewAnchor(key)}`,
    })),
  });
}

function renderComponentReviewLists(cm, groups) {
  return groups.map(({ key, label, meaning, entries }) => {
    const id = componentReviewAnchor(key);
    return `<section class="atlas-sec component-review-list" id="${id}" aria-labelledby="${id}-h">
<div class="sec-h"><h2 id="${id}-h" tabindex="-1">${label} · ${entries.length} ${entries.length === 1 ? 'component' : 'components'}</h2><p>${reviewCutoff(cm)}. ${meaning}</p></div>
${entries.length ? `<ol class="component-review-links">${entries.map((r) => {
      const source = r.main_source_url ? W.linkify(r.main_source_url) : 'Link not recorded';
      const date = r.checked_at ? `Review date: ${reviewDate(r.checked_at)}` : 'Review date not recorded';
      return `<li><a href="${esc(W.pathOf(r.component_id))}">${esc(r.name)}</a>
<p class="fine">${date} · <b>${key === 'pending' ? 'Source listed in the record' : 'Main source'}:</b> ${source}</p></li>`;
    }).join('')}</ol>` : '<p>No component records in this group at the cutoff.</p>'}
</section>`;
  }).join('\n');
}

// Families: the researched ones from the counts, then the families this release has not researched (coverage gaps,
// never entries).
// Since 26 Nov 2026 the families are the controlled COMPONENT_CLASS vocabulary: a family without entries is a gap.
const famCounts = (cm) => cm.coverage.counts.by_component_class ?? Object.fromEntries(Object.entries(cm.coverage.counts.by_family).map(([f, k]) => [W.familyOf({ family: f }), k]));
const plural = (k, n) => (n === 1 ? W.FAMILIES[k]?.label ?? W.familyLabel(k) : W.FAMILIES[k]?.plural ?? W.familyLabel(k)).toLowerCase();

function head(cm, c) {
  const n = cm.coverage.counts;
  const cls = (k) => n.by_class[k] ?? 0;
  const pub = cm.products.length;
  return `<header class="cx-head">
<p class="kicker">Category ${c.index} of ${c.total} · Components${c.badge}</p>
<h1>Components</h1>
<p class="lede">The building blocks of embodied intelligence.</p>
<p class="ask">What each part does, how it is specified and what constrains it: ${W.FAMILY_ORDER.filter((k) => famCounts(cm)[k]).map((k) => `${famCounts(cm)[k]} ${esc(plural(k, famCounts(cm)[k]))}`).join(', ')}. Families without entries are listed as gaps, not filled in.</p>
<dl class="cx-counts">
<div><dt>Physical products</dt><dd>${n.products}</dd></div>
<div><dt>Commercial</dt><dd>${cls('commercial')}</dd><small>${cls('early_access')} more in early access</small></div>
<div><dt>Research or open hardware</dt><dd>${cls('research')}</dd></div>
<div><dt>Discontinued</dt><dd>${cls('discontinued')}</dd></div>
<div><dt>Related software</dt><dd>${n.software}</dd><small>not counted as hardware</small></div>
<div><dt>Families covered</dt><dd>${W.FAMILY_ORDER.filter((k) => famCounts(cm)[k]).length}</dd><small>of ${W.FAMILY_ORDER.length} in the vocabulary</small></div>
<div><dt>Source references</dt><dd>${n.references}</dd><small>entries, not all independent</small></div>
</dl>
<p class="cx-access" id="cx-access" data-public="${pub}" data-total="${n.products}"><b>All ${n.products} products</b> are listed with a public summary: family, maker, country, year, status, what the part does, the kind of evidence behind its record and the main source. The full technical passports (every specification with its unit, conditions, source and check date, integration requirements, limitations, prices and the source of each claim) and the side-by-side comparison of figures come with the <a href="/subscribe/">subscription</a>.</p>
<nav class="views" aria-label="Components views"><a href="#anatomy">Anatomy</a><a href="#explore">Explore</a><a href="#families">Families</a><a href="#catalogue">Catalogue</a><a href="#approaches">Touch sensing approaches</a><a href="#compare">Compare</a><a href="#software">Related software</a><a href="#component-reviews-h">Component reviews</a><a href="#method">Coverage and method</a></nav>
</header>`;
}

// The five functional areas of the explorer (27 Nov 2026, Javier via Codex): each groups families of the reviewed
// vocabulary (W.FAMILIES); counts come from the catalogue's coverage counts at build time, never from a list here.
export const EXPLORER_AREAS = Object.freeze([
  { key: 'perception', label: 'Perception', sub: 'Vision and depth sensors', families: ['vision_sensor'],
    text: 'Cameras and depth sensors that let the robot see its surroundings and the objects it handles.' },
  { key: 'manipulation', label: 'Manipulation and touch', sub: 'Hands, grippers and tactile sensors', families: ['dexterous_hand', 'gripper', 'tactile_sensor', 'tactile_hand'],
    text: 'Hands and grippers that hold and use objects, and the tactile sensors that feel contact.' },
  { key: 'motion', label: 'Motion and feedback', sub: 'Actuators, reducers, bearings, encoders, force-torque sensing and controllers', families: ['actuator', 'motor_drive', 'reducer', 'bearing', 'encoder', 'force_torque_sensor', 'motion_controller'],
    text: 'Actuators, motors, drives, reducers and bearings that move and carry each joint; encoders, force-torque sensors and controllers that measure the motion and close the loop.' },
  { key: 'compute', label: 'Onboard compute', sub: 'Compute modules', families: ['compute_module'],
    text: 'The processors that run perception, planning and control on the robot itself.' },
  { key: 'energy', label: 'Energy', sub: 'Cells, battery parts and power electronics', families: ['power_battery'],
    text: 'Cells, battery parts and power electronics that store and supply the robot\'s energy.' },
]);

// An original, schematic humanoid: one shape group per area. Pointer and touch select an area; the labelled HTML
// buttons beside it are the keyboard and screen-reader controls, so the drawing itself takes no focus.
// Our illustration of Wandercraft's Calvin (27 Nov 2026, Javier's reference; named so on 1 Dec 2026): a broad torso with
// an integrated top sensor instead of a head, round shoulder and hip joints, articulated limbs and complete feet. Not
// Wandercraft's CAD and no bill of materials; the 3D anatomy (assets/anatomy-calvin.js) and the Simulators lab use the
// same contours. Zones (.hx-z) are the clickable functional areas.
const side = (f) => f(1) + f(-1);
const mx = (x, s) => (s === 1 ? x : 240 - x);
// A polygon given by its left-side points, mirrored for the right side when s = -1.
const poly = (pts, s, cls = '') => `<polygon${cls ? ` class="${cls}"` : ''} points="${pts.map(([x, y]) => `${mx(x, s)},${y}`).join(' ')}"/>`;
const explorerSvg = () => `<svg class="hx-fig" viewBox="0 0 240 430" role="img" aria-labelledby="hx-fig-t" focusable="false">
<title id="hx-fig-t">Illustration based on Wandercraft's Calvin marking five functional areas: perception at the top sensor, manipulation and touch at the hands, motion and feedback at the joints, onboard compute in the upper chest and energy in the lower torso</title>
<defs><linearGradient id="hx-sh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" class="hx-s0"/><stop offset=".55" class="hx-s1"/><stop offset="1" class="hx-s2"/></linearGradient></defs>
<g class="hx-body" aria-hidden="true">
<path d="M48 50 Q50 32 72 30 L168 30 Q190 32 192 50 L190 70 Q176 80 160 80 L80 80 Q64 80 50 70 Z"/>
<path d="M76 74 L164 74 L166 160 Q164 182 146 186 L94 186 Q76 182 74 160 Z"/>
<rect x="102" y="184" width="36" height="16" rx="5"/>
<path d="M78 196 Q120 184 162 196 L160 214 Q120 204 80 214 Z"/>
${side((s) => poly([[36, 78], [62, 78], [59, 168], [39, 168]], s)
  + poly([[39, 182], [59, 182], [57, 282], [41, 282]], s)
  + poly([[75, 222], [109, 222], [104, 296], [80, 296]], s)
  + poly([[86, 314], [98, 314], [97, 386], [87, 386]], s)
  + poly([[70, 398], [112, 398], [116, 410], [68, 410]], s)
  + `<path class="hx-l" d="M${mx(49, s)} 96 L${mx(49, s)} 156 M${mx(92, s)} 232 L${mx(92, s)} 288"/>`)}
</g>
<g class="hx-z" data-area="perception"><rect x="94" y="38" width="52" height="20" rx="8"/><path class="hx-d" d="M104 48 L136 48"/></g>
<g class="hx-z" data-area="compute"><rect x="88" y="86" width="64" height="44" rx="7"/><path class="hx-d" d="M99 99 L141 99 M99 108 L141 108 M99 117 L127 117"/></g>
<g class="hx-z" data-area="energy"><rect x="90" y="136" width="60" height="38" rx="6"/><path class="hx-d" d="M102 147 L102 163 M115 147 L115 163 M128 147 L128 163 M141 147 L141 163"/></g>
<g class="hx-z" data-area="manipulation">${side((s) => `<rect x="${s === 1 ? 37 : 240 - 37 - 24}" y="284" width="24" height="34" rx="9"/>`)}</g>
<g class="hx-z" data-area="motion">${side((s) => `<circle cx="${mx(49, s)}" cy="62" r="20"/><circle cx="${mx(49, s)}" cy="175" r="10"/><circle cx="${mx(92, s)}" cy="212" r="17"/><circle cx="${mx(92, s)}" cy="305" r="11"/><circle cx="${mx(92, s)}" cy="392" r="6"/>`)}</g>
</svg>`;

// The explorer (27 Nov 2026) grew into the anatomy section (1 Dec 2026, tools/anatomy-view.mjs): the same five areas and
// family links, a 3D whole body and joint (assets/anatomy.js) over the original drawing, which stays the 2D fallback.
const robotPages = () => JSON.parse(readFileSync(new URL('data/pages.json', root), 'utf8')).robots;
export function anatomyOf(cm) {
  const robots = robotPages();
  return anatomyContent({ wiki: loadWiki(), counts: famCounts(cm), families: W.FAMILIES, areas: EXPLORER_AREAS, facts: cm.hardwareFacts ?? [], relations: cm.relations ?? [], robotPath: (id) => robots[String(id)] ?? null });
}
function explorer(cm) {
  return renderAnatomy(anatomyOf(cm), { bodySvg: explorerSvg() });
}

function families(cm) {
  const counts = famCounts(cm);
  const on = W.FAMILY_ORDER.filter((k) => counts[k]);
  const gaps = W.FAMILY_ORDER.filter((k) => !counts[k]);
  return `<section class="cx-fam" id="families" aria-labelledby="fam-h"><h2 id="fam-h" class="sr">Component families</h2>
<ul class="fams">${on.map((k) => `<li class="fam on"><a href="/components/?fam=${k}#catalogue"><b>${counts[k]}</b><span>${esc(W.FAMILIES[k][counts[k] === 1 ? 'label' : 'plural'])}</span></a><small>Researched</small></li>`).join('')}${gaps.map((k) => `<li class="fam gap"><b aria-hidden="true">–</b><span>${esc(W.FAMILIES[k].plural)}</span><small>Not yet researched: no entries</small></li>`).join('')}</ul></section>`;
}

function approaches(cm, companyPath) {
  const n = cm.coverage.counts;
  const total = n.products;
  const touch = Object.entries(n.by_principle).filter(([k]) => k !== 'not_applicable').reduce((a, [, v]) => a + v, 0);
  const bar = W.CLASS_ORDER.filter((k) => n.by_class[k]).map((k) => `<span class="seg cls-${k}" style="flex:${n.by_class[k]} 0 0" title="${esc(W.CLASS_LABEL[k])}: ${n.by_class[k]}"></span>`).join('');
  const legend = W.CLASS_ORDER.filter((k) => n.by_class[k]).map((k) => `<li><i class="sw cls-${k}" aria-hidden="true"></i>${esc(W.CLASS_LABEL[k])} <b>${n.by_class[k]}</b></li>`).join('');
  const cards = W.PRINCIPLES.filter((p) => p.key !== 'simulation' && n.by_principle[p.key]).sort((a, z) => n.by_principle[z.key] - n.by_principle[a.key]).map((p) => {
    const pub = cm.products.filter((r) => W.principleOf(r.principle) === p.key);
    const more = n.by_principle[p.key] - pub.length;
    return `<li class="ap" data-principle="${p.key}"><h3>${esc(p.label)} <span class="cn">${n.by_principle[p.key]} of ${touch}</span></h3>
<dl><dt>What it gives</dt><dd>${esc(p.gives)}</dd><dt>What to watch</dt><dd>${esc(p.limits)}</dd></dl>
<p class="ap-p">${pub.map((r) => `<a href="${W.pathOf(r.component_id)}">${esc(r.name)}</a>`).join(', ') || '<span class="na">No public passport</span>'}${more > 0 ? ` <span class="locked" data-more="${more}">+ ${more} with the subscription</span>` : ''}</p></li>`;
  }).join('');
  return `<section class="atlas-sec" id="approaches" aria-labelledby="ap-h">
<div class="sec-h"><h2 id="ap-h">Touch sensing: how each approach senses</h2>
<p>The ${touch} touch-sensing products, grouped by the sensing principle the record states. Other families are not grouped by sensing principle. The notes summarise what this kind of sensor gives and what constrains it in the records of this catalogue; they are not a ranking, and a product's own passport always takes precedence.</p></div>
<div class="avail" aria-labelledby="av-h"><h3 id="av-h">Availability of the ${total} products</h3>
<div class="avbar" role="img" aria-label="${esc(W.CLASS_ORDER.filter((k) => n.by_class[k]).map((k) => `${W.CLASS_LABEL[k]}: ${n.by_class[k]}`).join(', '))}">${bar}</div>
<ul class="avleg">${legend}</ul>
<p class="dim">Early access is not open sale, research hardware is mostly self-built, and a discontinued product is kept for reference. Not every product can be bought.</p></div>
<ul class="aps">${cards}</ul></section>`;
}

// Product type and transmission mechanism (30 Nov 2026): facets of the reviewed mechanical products only. "Any" shows
// every product, classified or not; a facet value shows the products classified with it.
function mechFilters(cm, sel, opt) {
  if (!cm.classification?.rows.length) return '';
  const count = (f, v) => cm.products.filter((p) => p[f] === v).length;
  const opts = (f) => (cm.linkVocab[f] ?? []).filter((v) => count(f, v.id)).map((v) => opt(v.id, `${v.label} (${count(f, v.id)})`)).join('');
  return `${sel('f-pt', 'Product type', 'Any product type', opts('product_type'))}
${sel('f-mech', 'Transmission mechanism', 'Any mechanism', opts('transmission_mechanism'))}
`;
}

function catalogue(cm, companyPath) {
  const opt = (v, l) => `<option value="${esc(v)}">${esc(l)}</option>`;
  const sel = (id, label, all, opts) => `<label class="fsel"><span class="fl">${label}</span><select id="${id}" data-f="${id.slice(2)}"><option value="">${all}</option>${opts}</select></label>`;
  // Technical filters read paid fields: they appear for subscribers, once the full rows have loaded.
  const adv = (html) => html.replace('<label class="fsel">', '<label class="fsel adv" hidden>');
  const cards = cm.products.map((r) => W.cardHtml(r, makersHtml(cm, r.component_id, companyPath))).join('');
  const locked = cm.total - cm.products.length;
  return `<section class="atlas-sec" id="catalogue" aria-labelledby="cat-h">
<div class="sec-h"><h2 id="cat-h">Catalogue</h2>
<p>One product, model or version per entry; the manufacturer or laboratory is an attribute, and a part is never a whole robot. The family comes from each record's reviewed class. The touch filters use explicit rules over each record's own words: "mentions shear" means the measured quantities mention it, not that it is calibrated.</p></div>
<div class="cx-filters" id="cx-filters" hidden>
<label class="fsel fsearch"><span class="fl">Search</span><input type="search" id="f-q" placeholder="Name, maker, principle, quantity" autocomplete="off"></label>
${sel('f-fam', 'Family', 'Any family', W.FAMILY_ORDER.filter((k) => famCounts(cm)[k]).map((k) => opt(k, `${W.FAMILIES[k].plural} (${famCounts(cm)[k]})`)).join(''))}
${sel('f-class', 'Availability', 'Any availability', W.CLASS_ORDER.filter((k) => k !== 'software').map((k) => opt(k, W.CLASS_LABEL[k])).join(''))}
${sel('f-principle', 'Touch sensing approach', 'Any approach', W.PRINCIPLES.filter((p) => p.key !== 'simulation').map((p) => opt(p.key, p.label)).join(''))}
${sel('f-q2', 'Mentions', 'Any quantity', W.QUANTITIES.map((q) => opt(q.key, q.label)).join(''))}
${mechFilters(cm, sel, opt)}${adv(sel('f-if', 'Interface', 'Any interface', W.INTERFACES.filter((i) => i.key !== 'library').map((i) => opt(i.key, i.label)).join('')))}
${adv(sel('f-ros', 'ROS', 'Any', Object.entries(W.ROS_LABEL).map(([k, l]) => opt(k, l)).join('')))}
${adv(sel('f-licence', 'Licence', 'Any licence', Object.entries(W.LICENCE_LABEL).map(([k, l]) => opt(k, l)).join('')))}
<button type="button" class="clear-f" id="f-clear">Clear</button>
</div>
<p class="fstat" id="f-stat" role="status" aria-live="polite">${cm.products.length} public products${locked > 0 ? `; ${locked} more with the subscription` : ''}.</p>
<ul class="pcs" id="pcs">${cards}</ul>
<p class="empty" id="pcs-empty" hidden>No product matches every filter. Clear a filter to see more.</p>
${locked > 0 ? `<div class="pc-lock" id="pc-lock"><p><b>${locked} more products</b> with full passports, specifications and sources are in the complete Components category.</p><p><a class="btn" href="/subscribe/">See the subscription</a> <a href="/app/">Sign in</a></p></div>` : ''}
</section>`;
}

const DEFAULT_COMPARE = ['CMP-TAC-001', 'CMP-TAC-004', 'CMP-TAC-006'];
function compare(cm) {
  const ids = DEFAULT_COMPARE.filter((id) => cm.products.some((r) => r.component_id === id));
  const rows = ids.map((id) => cm.products.find((r) => r.component_id === id));
  const options = (sel) => `<option value="">None</option>${[...cm.products].sort((a, b) => a.name.localeCompare(b.name)).map((r) => `<option value="${esc(r.component_id)}"${r.component_id === sel ? ' selected' : ''}>${esc(r.name)}</option>`).join('')}`;
  return `<section class="atlas-sec" id="compare" aria-labelledby="cmp-h">
<div class="sec-h"><h2 id="cmp-h">Compare up to three</h2>
<p>Products of one family are compared on that family's figures, each with its unit and conditions; products of different families only on the fields they share. Every field side by side, grouped by meaning, with each value's state: not available in the source, not applicable, varying by model, stated by the maker, or measured under paper conditions. There is no chart: across these products units, configurations, streams and conditions differ, so a single scale would mislead. Nothing is ranked by pixels, rate or price.</p></div>
<div class="pick" role="group" aria-label="Products to compare">
${[0, 1, 2].map((i) => `<label><span class="fl">Product ${i + 1}</span><select class="cmp-s" data-i="${i}">${options(ids[i])}</select></label>`).join('')}
</div>
<div class="cmp-wrap" role="region" aria-label="Comparison table; on small screens each field lists the products one under another" tabindex="0" id="cmp-out">${W.compareHtml(rows)}</div>
</section>`;
}

function softwareSection(cm) {
  return `<section class="atlas-sec" id="software" aria-labelledby="sw-h">
<div class="sec-h"><h2 id="sw-h">Related software</h2><p>Software that works with these products. It is not a physical component and is not counted in the products above.</p></div>
<ul class="sws">${cm.software.map((r) => {
    const rel = cm.related.filter((x) => x.from === r.component_id).map((x) => {
      const to = cm.products.find((p) => p.component_id === x.to);
      return `${esc(x.label)} <a href="${W.pathOf(x.to)}">${esc(to?.name ?? x.to)}</a>`;
    });
    return `<li class="sw-card"><p class="pc-k"><span class="cls cls-software">Related software</span><span>${esc(W.principleLabel(W.principleOf(r.principle)))}</span></p>
<h3><a href="${W.pathOf(r.component_id)}">${esc(r.name)}</a></h3><p>${esc(r.measured ?? '')}</p>${rel.length ? `<p class="dim">${rel.join('; ')}. Other sensors named in its record are listed there.</p>` : ''}</li>`;
  }).join('')}</ul></section>`;
}

function method(cm) {
  const n = cm.coverage.counts;
  return `<section class="atlas-sec atlas-method" id="method" aria-labelledby="m-h">
<div class="sec-h"><h2 id="m-h">Coverage and method</h2><p>Data as of ${esc(fmtDay(cm.coverageSnapshot ?? cm.coverage.snapshot.exported_at))}: ${n.products} physical products and ${n.software} related software in the Components table, with ${n.references} reference entries.</p></div>
<div class="cols">
<div><h3>What the records are</h3><ul class="fine">
<li>One product, model or version per record. A family entry that spans several models keeps each figure with the model it names, and is flagged as varying.</li>
<li>Each record states its review scope: imported research still pending, checked against primary sources for its identity and selected figures, or checked. Specifications, prices, integrations and licences are as the sources state them.</li>
<li>A figure checked against the maker's datasheet or the paper is that maker's or author's statement under their conditions, not an independent performance test. Customers, prices, certifications and supply to humanoid makers are recorded only when a source states them.</li>
<li>A component is a part: a cell or a battery-management chip is not a robot battery pack, a reducer is not an actuator, and a sensor module is not a robot.</li>
<li>Advantages and drawbacks are the compilation's summary, attributed as such, not an independent assessment.</li></ul></div>
<div><h3>Reading the numbers</h3><ul class="fine">
<li>Camera pixels are not calibrated taxels. Spatial resolution, localisation error, force resolution and force accuracy are different quantities.</li>
<li>A rate can belong to a different stream or mode: internal sampling is not output rate, and a paper's frame rate is not the default interface's.</li>
<li>List prices, distributor figures, third-party estimates and author BOM estimates stay separate, in their original currency and with their date; nothing is converted or ranked.</li>
<li>"Not available" means the source does not give the value; "not applicable" means it does not apply; neither is zero.</li></ul></div>
<div><h3>Known gaps</h3><ul class="fine">
<li>Weight is missing for most touch sensors.</li>
<li>Optical sensors rarely publish a force range or resolution, because they are not sold force-calibrated.</li>
<li>Several prices are on request or not public, several research sensors publish no sampling rate, and some hardware licences are not stated.</li>
<li>${W.FAMILY_ORDER.filter((k) => !famCounts(cm)[k]).length ? `Families not yet researched (${esc(W.FAMILY_ORDER.filter((k) => !famCounts(cm)[k]).map((k) => W.FAMILIES[k].plural.toLowerCase()).join(', '))}) are gaps, not empty markets.` : 'Every family of the vocabulary has entries; within each, coverage is a selection of specific models, not the whole market.'}</li></ul></div>
</div></section>`;
}

// afterExplorer: HTML placed right after the explorer (the page's offer), so the order is evolution chart, explorer, offer.
export function renderComponentsCategory(cm, c, companyPath, apiOrigin, afterExplorer = '') {
  const reviews = componentReviewGroups(cm.products);
  const json = JSON.stringify({ products: cm.products, software: cm.software, makers: cm.makers, total: cm.total, classification: Object.fromEntries((cm.classification?.rows ?? []).map((r) => [r.component_id, r])) }).replace(/</g, '\\u003c');
  return `<div class="cx" id="cx" data-api="${esc(apiOrigin)}">
${head(cm, c)}
${renderComponentReviewSummary(cm, { groups: reviews })}
${explorer(cm)}
${afterExplorer}${families(cm)}
${approaches(cm, companyPath)}
${catalogue(cm, companyPath)}
${compare(cm)}
${softwareSection(cm)}
${method(cm)}
${renderComponentReviewLists(cm, reviews)}
<p class="atlas-error" id="cx-error" role="alert" hidden>The interactive catalogue could not start. Every public product and its passport are still listed on this page.</p>
<script type="application/json" id="cx-data">${json}</script>
</div>`;
}

// A public product's (or the related software's) own page.
// apiOrigin: the API the page asks, with the visitor's own session, for the full passport (the server checks the
// subscription); without it the upgrade would ask this site, which has no API.
export function renderProductPage(cm, r, companyPath, apiOrigin) {
  if (apiOrigin == null) throw new Error('renderProductPage needs the API origin ("" for the site itself)');
  const sw = cm.software.some((x) => x.component_id === r.component_id);
  const f = W.facetsOf(r);
  const related = cm.related.filter((x) => x.from === r.component_id || x.to === r.component_id).map((x) => {
    const otherId = x.from === r.component_id ? x.to : x.from;
    const other = [...cm.products, ...cm.software].find((p) => p.component_id === otherId);
    return `<li>${x.from === r.component_id ? esc(x.label) : `${esc(x.label)} by`} <a href="${W.pathOf(otherId)}">${esc(other?.name ?? otherId)}</a> <small>${esc(x.basis)}</small></li>`;
  });
  return `<div class="cx cx-prod" id="cx" data-id="${esc(r.component_id)}" data-api="${esc(apiOrigin)}">
<header class="cx-head">
<p class="kicker">${sw ? 'Related software' : 'Component'} · ${esc(f.fam === 'unclassified' ? r.family ?? 'Family not recorded' : W.familyLabel(f.fam))} · <span class="cls cls-${f.cls}">${esc(W.CLASS_LABEL[f.cls])}</span></p>
<h1>${esc(r.name)}</h1>
<p class="lede">${esc(r.function ?? r.principle ?? 'What it does is not recorded')}</p>
<p class="pc-m">${makersHtml(cm, r.component_id, companyPath)}</p>
${sw ? '<p class="cx-ev">Software, not a physical component: it is not counted in the Components products.</p>' : ''}
<p class="cx-ev pp-access">${W.reviewBadge(r)} Public summary: values as the sources state them; the full passport is with the subscription.</p>
<nav class="views" aria-label="On this page">${W.sectionsFor(r).map((s) => `<a href="#sec-${s.key}">${esc(s.title)}</a>`).join('')}<a href="#sec-sources">Sources</a></nav>
</header>
${classificationHtml(cm, r) ? `<section class="pp-sec" id="sec-mechanics"><h2>Mechanical classification</h2>${classificationHtml(cm, r)}</section>` : ''}
${W.passportHtml(r, { level: 2 }).replace(/<section class="pp-sec" data-sec="([a-z]+)">/g, '<section class="pp-sec" data-sec="$1" id="sec-$1">')}
${sw ? '' : componentRobotsSection(cm, r.component_id)}
<aside class="pp-lockbox" aria-label="Full passport"><p><b>Public summary.</b> The full technical passport of ${esc(r.name)} (every specification with its conditions and units, interfaces and software, prices and BOM estimates with currency and date, papers, users, advantages and drawbacks, uncertainties and the source of every field) comes with the data subscription. Subscribers see it on this page after signing in.</p><p><a class="btn" href="/subscribe/">See the subscription</a> <a href="/app/">Sign in</a></p></aside>
${related.length ? `<section class="pp-sec"><h2>Related</h2><ul class="rel">${related.join('')}</ul></section>` : ''}
<p class="pp-acts">${sw ? '' : `<a href="/components/?cmp=${esc(r.component_id)}#compare">Compare with other products</a> · `}<a href="/components/">All components</a></p>
<p class="meta">Component ID ${esc(r.component_id)} · snapshot ${esc(fmtDay(cm.productSnapshots?.[r.component_id] ?? cm.snapshot))}.</p>
</div>`;
}

// The address of a subscriber-only product: its id only. The passport renders after sign-in, from the API.
export function renderLockedPage(id, apiOrigin) {
  return `<div class="cx cx-prod cx-locked" id="cx" data-id="${esc(id)}" data-api="${esc(apiOrigin)}">
<header class="cx-head">
<p class="kicker">Component · subscription</p>
<h1 id="cx-title">Component ${esc(id)}</h1>
<p class="lede" id="cx-lede">This product passport is part of the complete Components category.</p>
<p class="cx-access" id="cx-access">Subscribers see it here after signing in: identity, specifications with their conditions, interfaces, availability, price and sources. <a href="/subscribe/">See the subscription</a> · <a href="/app/">Sign in</a> · <a href="/components/">Public products</a></p>
</header>
<div id="cx-pp"></div>
<p class="atlas-error" id="cx-error" role="alert" hidden>The passport could not be loaded. Reload the page, or sign in again in the subscriber app.</p>
</div>`;
}
