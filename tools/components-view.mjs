import { ORDER_URL as diversificationRequest } from './diversification/offer.mjs';
import { sourcingSection, jointComparisons } from './component-sourcing.mjs';
// Components is free in full (Javier, 3 Dec 2026). Static passports, filters and
// comparisons use the full published customer records and retain their original provenance.

import { existsSync, readFileSync } from 'node:fs';
import { componentsCore } from './export-components.mjs';
import { anatomyContent, renderAnatomy } from './anatomy-view.mjs';
import { loadWiki } from './wiki-model.mjs';
import { renderEvidenceSummary } from './evidence-summary-view.mjs';
import { readSuppliers, renderSupplierSummary, snapshotProblems as supplierSnapshotProblems } from './component-suppliers.mjs';
import { readManufacturing, manufacturingProblems, manufacturingModel, renderManufacturingSection, renderProductManufacturing, renderSameMakerLinks } from './component-manufacturing.mjs';
import { entryHref } from './actuation-view.mjs';
import { FILE as ACTUATION_FILE } from '../server/src/actuation/contract.js';
import { entryHref as tactileHref } from './tactile-view.mjs';
import { FILE as TACTILE_FILE } from '../server/src/tactile/contract.js';
import { entryHref as batteryHref } from './battery-view.mjs';
import { FILE as BATTERY_FILE } from '../server/src/battery/contract.js';
import { entryHref as forceTorqueHref } from './force-torque-view.mjs';
import { FILE as FORCE_TORQUE_FILE } from '../server/src/force-torque/contract.js';
import { entryHref as powerElectronicsHref } from './power-electronics-view.mjs';
import { FILE as POWER_ELECTRONICS_FILE } from '../server/src/power-electronics/contract.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
// The actuation supply chain pilot (8 Dec 2026): entry links appear only once its public snapshot exists.
export const actuationSnapshot = () => (existsSync(new URL(ACTUATION_FILE, root)) ? read(ACTUATION_FILE) : null);
// The tactile sensing supply chain pilot (8 Dec 2026): same pattern, for the perception and manipulation blocks.
export const tactileSnapshot = () => (existsSync(new URL(TACTILE_FILE, root)) ? read(TACTILE_FILE) : null);
// The battery supply chain pilot (9 Dec 2026): same pattern, for the energy block and the anatomy's energy area.
export const batterySnapshot = () => (existsSync(new URL(BATTERY_FILE, root)) ? read(BATTERY_FILE) : null);
const BATTERY_ENTRY = { energy: ['Battery supply chain', 'From cells to a pack: an illustrative architecture and a documented BMS reference design.'] };
// The force/torque sensing supply chain pilot (9 Dec 2026): same pattern, for the sensing block and the anatomy's motion
// and feedback area, where force-torque sensors sit.
export const forceTorqueSnapshot = () => (existsSync(new URL(FORCE_TORQUE_FILE, root)) ? read(FORCE_TORQUE_FILE) : null);
const FORCE_TORQUE_ENTRY = { perception: ['Force/torque sensing supply chain', 'How a six-axis strain-gauge sensor turns load into forces and torques, from transducer to host.'] };
// The power electronics and motor control supply chain pilot (9 Dec 2026): same pattern, for the motion block (which
// holds the controllers) and the anatomy joint's encoder and feedback part, whose signal runs to the drive electronics.
export const powerElectronicsSnapshot = () => (existsSync(new URL(POWER_ELECTRONICS_FILE, root)) ? read(POWER_ELECTRONICS_FILE) : null);
const POWER_ELECTRONICS_ENTRY = { motion: ['Power electronics and motor control supply chain', 'One documented motor-drive board: controller, gate driver, power stage, sensing, protection and firmware.'] };
const TACTILE_ENTRY = { perception: ['Tactile sensing supply chain', 'Follow DIGIT and AnySkin back to their parts, materials, processes and checks.'], manipulation: ['Where fingertip touch sensors come from', 'Optical and magnetic reference designs in the tactile sensing supply chain pilot.'] };
const ACTUATION_ENTRY = { motion: ['Actuation supply chain', 'Follow a motor and a reducer back to their materials, processes and equipment.'], materials: ['Magnet and electrical-steel routes', 'See where these materials sit in the actuation supply chain pilot.'] };
const W = componentsCore();
const esc = W.esc;

// Organisations of the public products that are not this tool's to decide: a reviewed file, public products only.
export function componentsModel() {
  const suppliers = readSuppliers();
  if (suppliers) { const errors = supplierSnapshotProblems(suppliers); if (errors.length) throw new Error(errors.join('\n')); }
  const hw = read('data/preview/hardware.json');
  const sw = read('data/preview/component-software.json');
  const index = read('data/preview/index.json').tabs;
  const coverage = read('data/components/coverage.json');
  const cfg = read('tools/components-makers.json');
  // Every published passport is public, including technical fields and sources.
  const products = hw.rows.map((r) => ({ ...r }));
  const software = sw.rows.map((r) => ({ ...r }));
  const publicIds = new Set([...products, ...software].map((r) => r.component_id));
  for (const id of Object.keys(cfg.makers)) if (!publicIds.has(id)) throw new Error(`tools/components-makers.json names ${id}, which is not a public Components row`);
  for (const r of [...products, ...software]) if (!cfg.makers[r.component_id]?.length) throw new Error(`tools/components-makers.json has no reviewed maker for public product ${r.component_id} (${r.name})`);
  for (const rel of cfg.related) if (!publicIds.has(rel.from) || !publicIds.has(rel.to)) throw new Error(`tools/components-makers.json: related ${rel.from} -> ${rel.to} is not between public rows`);
  for (const id of publicIds) if (![...coverage.ids.products, ...coverage.ids.software].includes(id)) throw new Error(`coverage.json does not list public row ${id}`);
  const meta = index.find((t) => t.id === 'hardware');
  // An ID-scoped addition keeps the earlier rows and their snapshot. Its new products have their own dated export.
  const productSnapshots = Object.fromEntries([...(meta?.additions ?? []), ...(meta?.revisions ?? [])].flatMap((a) => a.ids.map((id) => [id, a.snapshot])));
  const coverageSnapshot = [coverage.snapshot.exported_at, ...(coverage.snapshot.additions ?? []).map((a) => a.exported_at), ...(coverage.snapshot.revisions ?? []).map((a) => a.exported_at)]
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
  // Manufacturing evidence (18 Dec 2026, tools/component-manufacturing.json), once provided: exact public product ids only.
  const mfProfiles = readManufacturing();
  if (mfProfiles) { const errors = manufacturingProblems(mfProfiles, products); if (errors.length) throw new Error(`tools/component-manufacturing.json:\n${errors.join('\n')}`); }
  const manufacturing = mfProfiles ? manufacturingModel(mfProfiles, products) : null;
  return { suppliers, manufacturing, hardwareFacts, products, software, coverage, makers: cfg.makers, related: cfg.related, snapshot: meta?.snapshot ?? hw.snapshot, productSnapshots, coverageSnapshot, total: coverage.counts.products, classification, relations: relations?.relations ?? [], linkVocab: { ...(classification?.vocabulary ?? {}), ...(relations ? { evidence_status: relations.vocabulary.evidence_status, configuration_kind: relations.vocabulary.configuration_kind } : {}) } };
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
  return `<section class="pp-sec" id="sec-robots"><h2>Documented use in robots</h2>${list.length ? `<ul class="crrs">${list.map((r) => relationLine(cm, r, 'component')).join('')}</ul><p class="crr-note">Each relation covers what its sources show, on the robot and configuration named, and nothing more.</p>` : '<p class="na">No linked robot record in this section.</p>'}</section>`;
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
// Ordered stages in the labels of the mechanism vocabulary. A code outside it, or a value that is not a list, is
// shown exactly as recorded.
const stagesText = (cm, value) => {
  if (value == null || value === '' || value === 'unknown') return 'Not documented';
  if (value === 'not_applicable') return 'Not applicable';
  let stages = value;
  if (typeof value === 'string') { try { stages = JSON.parse(value); } catch { return value; } }
  if (!Array.isArray(stages) || !stages.length) return typeof value === 'string' ? value : JSON.stringify(value);
  return stages.map((s) => cm.linkVocab?.transmission_mechanism?.find((v) => v.id === s)?.label ?? (typeof s === 'string' ? s : JSON.stringify(s))).join(' → ');
};
export function classificationHtml(cm, r) {
  if (!r.product_type) return '';
  const detail = cm.classification?.rows.find(c => c.component_id === r.component_id) ?? {};
  return `<dl class="pp-kv cx-class"><dt>Product type</dt><dd>${esc(labelOf(cm, 'product_type', r.product_type))}</dd><dt>Transmission mechanism</dt><dd>${esc(labelOf(cm, 'transmission_mechanism', r.transmission_mechanism))}</dd><dt>Output motion</dt><dd>${esc(labelOf(cm, 'output_motion', r.output_motion))}</dd><dt>Stages and source</dt><dd><span class="val">${esc(stagesText(cm, detail.transmission_stages))}</span>${detail.source_url ? `<small class="cond"><a href="${esc(detail.source_url)}" rel="noopener noreferrer">Source</a>${detail.source_locator ? `, ${esc(detail.source_locator)}` : ''}; checked ${esc(detail.checked_at)}</small>` : ''}</dd></dl>`;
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
  const pub = cm.products.length;
  return `<header class="cx-head">
<div class="cx-intro"><div>
<p class="kicker">Category ${c.index} of ${c.total} · Components${c.badge}</p>
<h1>Components</h1>
<p class="lede">The building blocks of embodied intelligence.</p>
<p class="ask">Compare parts by function, check the conditions behind each rating and see which manufacturing sites and processes the sources identify.</p>
<p class="cx-access" id="cx-access" data-public="${pub}" data-total="${n.products}"><b>All ${n.products} products are free.</b> Explore full technical passports, specifications with their conditions and sources, integration requirements, limitations, prices, technical filters and side-by-side comparison. No account is needed.</p>
<p class="cx-companies"><a href="/companies/?role=component_maker">Browse component makers in Companies</a></p>
</div>
<aside class="cx-report" aria-labelledby="cx-report-title">
<h2 id="cx-report-title">Industrial diversification report</h2>
<p>Which robot parts could your factory make with its existing equipment? Identify potential buyers and see who already supplies them.</p>
<div><a class="cx-request" href="${diversificationRequest}" hreflang="es">Request in Spanish</a><a href="/industrial-diversification/">Scope and pricing</a></div>
</aside>
</div>
<nav class="views" aria-label="Components views"><a href="#families">By function</a><a href="#anatomy">Anatomy</a><a href="#explore">Explore</a>${cm.manufacturing?.profiles.length ? '<a href="#manufacturing">Manufacturing</a>' : ''}<a href="#catalogue">Catalogue</a>${cm.suppliers?.suppliers.length ? '<a href="#suppliers">Suppliers</a>' : ''}<a href="#approaches">Touch sensing approaches</a><a href="#compare">Compare</a><a href="#software">Related software</a><a href="#component-reviews-h">Component reviews</a><a href="#method">Coverage and method</a></nav>
</header>`;
}

// The five functional areas of the explorer (27 Nov 2026, Javier via Codex): each groups families of the reviewed
// vocabulary (W.FAMILIES); counts come from the catalogue's coverage counts at build time, never from a list here.
export const EXPLORER_AREAS = Object.freeze([
  { key: 'perception', label: 'Perception', sub: 'Vision, depth and ultrasonic sensors', families: ['vision_sensor', 'ultrasonic_sensor'],
    text: 'Cameras, depth sensors and acoustic sensors that detect the surroundings and nearby objects.' },
  { key: 'manipulation', label: 'Manipulation and touch', sub: 'Hands, grippers and tactile sensors', families: ['dexterous_hand', 'gripper', 'tactile_sensor', 'tactile_hand'],
    text: 'Hands and grippers that hold and use objects, and the tactile sensors that feel contact.' },
  { key: 'motion', label: 'Motion and feedback', sub: 'Actuators, reducers, bearings, encoders, force-torque sensing and controllers', families: ['actuator', 'motor_drive', 'reducer', 'bearing', 'encoder', 'force_torque_sensor', 'motion_controller'],
    text: 'Actuators, motors, drives, reducers and bearings that move and carry each joint; encoders, force-torque sensors and controllers that measure the motion and close the loop.' },
  { key: 'compute', label: 'Compute', sub: 'Onboard, industrial edge and data-centre compute', families: ['compute_module'],
    text: 'Onboard processors run robot applications; industrial-edge platforms support nearby systems; data-centre hardware trains models and runs offboard workloads.' },
  { key: 'energy', label: 'Energy', sub: 'Cells, battery parts and power electronics', families: ['power_battery'],
    text: 'Cells, battery parts and power electronics that store and supply the robot\'s energy.' },
]);

// The six functional blocks of the hardware stack (7 Dec 2026, Javier's approved supply-chain design via Codex).
// Every family of the vocabulary belongs to exactly one block; counts come from the published rows at build time and
// a block without entries is shown as not yet catalogued, never with a number. Icons are decorative outline drawings.
export const SUPPLY_BLOCKS = Object.freeze([
  { key: 'perception', label: 'Perception & feedback', purpose: 'See the scene. Sense contact. Measure motion.',
    families: { vision_sensor: 'Vision & depth', ultrasonic_sensor: 'Ultrasonic sensors', tactile_sensor: 'Tactile sensors', force_torque_sensor: 'Force & torque', encoder: 'Encoders', strain_sensor: 'Strain sensors', temperature_sensor: 'Temperature sensors' },
    icon: '<path d="M3 16s5-9 13-9 13 9 13 9-5 9-13 9S3 16 3 16Z"/><circle cx="16" cy="16" r="4"/>' },
  { key: 'manipulation', label: 'Hands & manipulation', purpose: 'Turn contact into a useful grasp.',
    families: { dexterous_hand: 'Dexterous hands', tactile_hand: 'Tactile robotic hands', gripper: 'Grippers & fingers' },
    icon: '<path d="M8 17V9a2 2 0 0 1 4 0v7-11a2 2 0 0 1 4 0v11-9a2 2 0 0 1 4 0v9-6a2 2 0 0 1 4 0v12c0 5-3 8-8 8-4 0-5-2-7-5l-4-6a2 2 0 0 1 3-2l4 4"/>' },
  { key: 'motion', label: 'Motion & transmission', purpose: 'Create, transmit and control movement.',
    families: { actuator: 'Actuators', motor_drive: 'Motors & drives', reducer: 'Reducers', screw: 'Screw drives', bearing: 'Bearings', motion_controller: 'Controllers' },
    icon: '<circle cx="16" cy="16" r="5"/><path d="m13 3 6 0 1 4 3 2 4-1 3 6-3 3v3l2 3-4 5-4-1-3 2-1 3h-6l-1-4-3-1-4 1-3-6 3-3v-3L1 13l4-5 4 1 3-2Z" transform="translate(1 0) scale(.93)"/>' },
  { key: 'compute', label: 'Compute', purpose: 'Run perception, policies and control software, on the robot or beside it.',
    families: { compute_module: 'Compute, processors & development kits', industrial_gateway: 'Industrial gateways' },
    icon: '<rect x="7" y="7" width="18" height="18" rx="2"/><rect x="12" y="12" width="8" height="8"/><path d="M11 2v5m5-5v5m5-5v5M11 25v5m5-5v5m5-5v5M2 11h5m-5 5h5m-5 5h5m18-10h5m-5 5h5m-5 5h5"/>' },
  { key: 'energy', label: 'Energy & power', purpose: 'Store energy. Distribute it. Monitor the pack.',
    families: { power_battery: 'Cells, packs & power electronics', connector: 'Electrical connectors' },
    icon: '<rect x="4" y="8" width="23" height="16" rx="3"/><path d="M28 13h2v6h-2M12 12l-3 5h5l-2 4m7-8v7"/>' },
  { key: 'materials', label: 'Materials, structures & thermal systems', purpose: 'Materials, enclosure parts, thermal interfaces, heaters and fluid-handling parts.',
    families: { structural_part: 'Structural & enclosure parts', material: 'Materials', thermal_material: 'Thermal-interface materials', heater: 'Heaters', fluid_component: 'Fluid-handling parts' },
    icon: '<path d="m16 3 12 7-12 7L4 10l12-7Zm-12 14 12 7 12-7M4 23l12 7 12-7"/>' },
]);
{
  const seen = SUPPLY_BLOCKS.flatMap((b) => Object.keys(b.families));
  const missing = W.FAMILY_ORDER.filter((k) => !seen.includes(k));
  const extra = seen.filter((k, i) => !W.FAMILY_ORDER.includes(k) || seen.indexOf(k) !== i);
  if (missing.length || extra.length) throw new Error(`SUPPLY_BLOCKS must cover every family exactly once (missing ${missing.join(', ') || 'none'}; unknown or repeated ${extra.join(', ') || 'none'})`);
}
export const supplyGroups = () => Object.fromEntries(SUPPLY_BLOCKS.map((b) => [b.key, Object.keys(b.families)]));

// Sourced maker examples (tools/components-supply-examples.json): a public product of the block, shown with its first
// reviewed organisation and linked to its passport. Not a ranking.
function supplyExamples(cm) {
  const cfg = read('tools/components-supply-examples.json').examples;
  const byId = new Map(cm.products.map((r) => [r.component_id, r]));
  for (const k of Object.keys(cfg)) if (!SUPPLY_BLOCKS.some((b) => b.key === k)) throw new Error(`components-supply-examples.json: unknown block ${k}`);
  return Object.fromEntries(SUPPLY_BLOCKS.map((b) => [b.key, (cfg[b.key] ?? []).map((id) => {
    const r = byId.get(id);
    if (!r) throw new Error(`components-supply-examples.json: ${id} is not a public product`);
    if (!(W.familyOf(r) in b.families)) throw new Error(`components-supply-examples.json: ${id} is not in the ${b.key} block`);
    const maker = cm.makers[id]?.[0]?.name;
    if (!maker) throw new Error(`components-supply-examples.json: ${id} has no reviewed maker`);
    return { id, maker, name: r.name };
  })]));
}

const ECOSYSTEM = [['/software/', 'AI & software'], ['/simulators/', 'Simulators'], ['/humanoids/', 'Humanoids'], ['/other-robots/', 'Other robots'], ['/deployments/', 'Deployments'], ['/integrators/', 'Integrators']];

function actuationEntry(key) {
  const href = ACTUATION_ENTRY[key] ? entryHref(actuationSnapshot(), key) : null;
  const t = TACTILE_ENTRY[key] ? tactileHref(tactileSnapshot(), key) : null;
  const bt = BATTERY_ENTRY[key] ? batteryHref(batterySnapshot(), key) : null;
  const ft = FORCE_TORQUE_ENTRY[key] ? forceTorqueHref(forceTorqueSnapshot(), key) : null;
  const pe = POWER_ELECTRONICS_ENTRY[key] ? powerElectronicsHref(powerElectronicsSnapshot(), key) : null;
  const link = (h, [title, text]) => `<p class="sc-asc"><a href="${h}"><b>${esc(title)} <span aria-hidden="true">→</span></b><span>${esc(text)}</span></a></p>`;
  return `${href ? link(href, ACTUATION_ENTRY[key]) : ''}${t ? link(t, TACTILE_ENTRY[key]) : ''}${bt ? link(bt, BATTERY_ENTRY[key]) : ''}${ft ? link(ft, FORCE_TORQUE_ENTRY[key]) : ''}${pe ? link(pe, POWER_ELECTRONICS_ENTRY[key]) : ''}`;
}
function supplyStack(cm) {
  const counts = famCounts(cm);
  const n = cm.coverage.counts;
  const examples = supplyExamples(cm);
  const covered = W.FAMILY_ORDER.filter((k) => counts[k]).length;
  const icon = (b) => `<span class="sc-sym" aria-hidden="true"><svg viewBox="0 0 32 32" focusable="false">${b.icon}</svg></span>`;
  const layer = (b, i) => {
    const fams = Object.entries(b.families).filter(([k]) => counts[k]);
    const total = fams.reduce((a, [k]) => a + counts[k], 0);
    const eye = `<span class="sc-eye">${String(i + 1).padStart(2, '0')} · Function</span>`;
    if (!total) return `<li class="sc-gap" id="sc-${b.key}">${icon(b)}<div class="sc-mean">${eye}<h3>${esc(b.label)}</h3><p>${esc(b.purpose)}</p></div><p class="sc-tag">Not yet catalogued</p></li>`;
    const ex = examples[b.key];
    return `<li class="sc-layer" id="sc-${b.key}">${icon(b)}<div class="sc-mean">${eye}<h3>${esc(b.label)}</h3><p>${esc(b.purpose)}</p>${actuationEntry(b.key)}</div>
<div class="sc-cov"><a class="sc-total" href="/components/?grp=${b.key}#catalogue" aria-label="${total} ${total === 1 ? 'product' : 'products'} in ${esc(b.label)}"><b>${total}</b><span>${total === 1 ? 'product' : 'products'}</span></a>
<ul class="sc-fams">${fams.map(([k, label]) => `<li><a href="/components/?fam=${k}#catalogue"><span>${esc(label)}</span><b>${counts[k]}</b></a></li>`).join('')}</ul></div>
${ex.length ? `<div class="sc-ex"><span class="sc-eye">Examples in the catalogue</span><ul class="sc-makers">${ex.map((e) => `<li><a href="/components/${e.id.toLowerCase()}/">${esc(e.maker)}<small>${esc(e.name)}</small></a></li>`).join('')}</ul></div>` : ''}</li>`;
  };
  const rendered = SUPPLY_BLOCKS.map(layer);
  const active = rendered.filter((x) => !x.startsWith('<li class="sc-gap"'));
  const gaps = rendered.filter((x) => x.startsWith('<li class="sc-gap"'));
  return `<section class="sc" id="families" aria-labelledby="sc-h">
<div class="sc-intro"><h2 id="sc-h">The hardware stack, by function</h2><p>The parts that turn computation into physical work, grouped by what they do. Each count and family opens the catalogue filtered to it.</p></div>
<p class="sc-meta"><span><b>${n.products}</b> physical products</span><span><b>${covered}</b> of ${W.FAMILY_ORDER.length} families covered</span><span><b>${n.software}</b> related software, not counted as hardware</span><span><b>${n.references}</b> source references, not all independent</span></p>
<ol class="sc-stack">${active.join('\n')}</ol>${gaps.length ? `\n<ul class="sc-gaps">${gaps.join('\n')}</ul>` : ''}
<p class="sc-note">Company names are examples, not rankings or endorsements. One company can serve several families. A product listing does not establish use in a particular humanoid.</p>
<nav class="sc-eco" aria-labelledby="sc-eco-h"><h3 id="sc-eco-h">Follow the rest of the ecosystem</h3><p>Models, simulation, complete robots and deployment evidence have their own sections.</p><ul>${ECOSYSTEM.map(([href, label]) => `<li><a href="${href}">${esc(label)}</a></li>`).join('')}</ul></nav>
</section>`;
}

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
  const snap = actuationSnapshot();
  const supply = snap ? { motor: entryHref(snap, 'motor'), reducer: entryHref(snap, 'reducer') } : {};
  const tsc = tactileSnapshot();
  if (tsc) supply.manipulation = tactileHref(tsc, 'touch');
  const bsc = batterySnapshot();
  if (bsc) supply.energy = batteryHref(bsc, 'anatomy');
  const ftsc = forceTorqueSnapshot();
  if (ftsc) supply.motion = forceTorqueHref(ftsc, 'anatomy');
  const pesc = powerElectronicsSnapshot();
  if (pesc) supply.encoder = powerElectronicsHref(pesc, 'encoder');
  return anatomyContent({ wiki: loadWiki(), counts: famCounts(cm), families: W.FAMILIES, areas: EXPLORER_AREAS, facts: cm.hardwareFacts ?? [], relations: cm.relations ?? [], robotPath: (id) => robots[String(id)] ?? null, supply });
}
function explorer(cm) {
  return renderAnatomy(anatomyOf(cm), { bodySvg: explorerSvg() });
}

function approaches(cm, companyPath) {
  const n = cm.coverage.counts;
  const total = n.products;
  const touch = Object.entries(n.by_principle).filter(([k]) => k !== 'not_applicable').reduce((a, [, v]) => a + v, 0);
  const bar = W.CLASS_ORDER.filter((k) => n.by_class[k]).map((k) => `<span class="seg cls-${k}" style="flex:${n.by_class[k]} 0 0" title="${esc(W.CLASS_LABEL[k])}: ${n.by_class[k]}"></span>`).join('');
  const legend = W.CLASS_ORDER.filter((k) => n.by_class[k]).map((k) => `<li><i class="sw cls-${k}" aria-hidden="true"></i>${esc(W.CLASS_LABEL[k])} <b>${n.by_class[k]}</b></li>`).join('');
  const cards = W.PRINCIPLES.filter((p) => p.key !== 'simulation' && n.by_principle[p.key]).sort((a, z) => n.by_principle[z.key] - n.by_principle[a.key]).map((p) => {
    const pub = cm.products.filter((r) => W.facetsOf(r).principle === p.key);
    const more = n.by_principle[p.key] - pub.length;
    return `<li class="ap" data-principle="${p.key}"><h3>${esc(p.label)} <span class="cn">${n.by_principle[p.key]} of ${touch}</span></h3>
<dl><dt>What it gives</dt><dd>${esc(p.gives)}</dd><dt>What to watch</dt><dd>${esc(p.limits)}</dd></dl>
<p class="ap-p">${pub.map((r) => `<a href="${W.pathOf(r.component_id)}">${esc(r.name)}</a>`).join(', ') || '<span class="na">No public passport</span>'}${more > 0 ? ` <span class="locked" data-more="${more}">+ ${more} public product details not yet available</span>` : ''}</p></li>`;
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

// Actuator filters (15 Dec 2026): derived from the structured figures (assets/components-core.js, ACTUATOR_FILTERS). An
// option appears only when a published product has it; choosing one leaves the actuators whose record states it.
function actuatorFilters(cm, sel, opt) {
  const facets = cm.products.filter((p) => W.familyOf(p) === 'actuator').map((p) => W.actuatorFacets(p));
  return W.ACTUATOR_FILTERS.map((f) => {
    const opts = f.options.map(([id, label]) => [id, label, facets.filter((x) => x[f.key].includes(id)).length]).filter(([, , n]) => n);
    return opts.length ? sel(`f-${f.key}`, f.label, f.all, opts.map(([id, label, n]) => opt(id, `${label} (${n})`)).join('')) : '';
  }).filter(Boolean).join('\n');
}

function catalogue(cm, companyPath) {
  const opt = (v, l) => `<option value="${esc(v)}">${esc(l)}</option>`;
  const sel = (id, label, all, opts) => `<label class="fsel"><span class="fl">${label}</span><select id="${id}" data-f="${id.slice(2)}"><option value="">${all}</option>${opts}</select></label>`;
  // Technical filters use the complete public records.
  const adv = (html) => html;
  const cards = cm.products.map((r) => W.cardHtml(r, makersHtml(cm, r.component_id, companyPath))).join('');
  const locked = cm.total - cm.products.length;
  return `<section class="atlas-sec" id="catalogue" aria-labelledby="cat-h">
<div class="sec-h"><h2 id="cat-h">Catalogue</h2>
<p>One product, model or version per entry; the manufacturer or laboratory is an attribute, and a part is never a whole robot. The family comes from each record's reviewed class. The touch filters use explicit rules over each record's own words: "mentions shear" means the measured quantities mention it, not that it is calibrated.</p></div>
<div class="cx-filters" id="cx-filters" hidden>
<label class="fsel fsearch"><span class="fl">Search</span><input type="search" id="f-q" placeholder="Name, maker, principle, quantity" autocomplete="off"></label>
${sel('f-grp', 'Function', 'Any function', SUPPLY_BLOCKS.map((b) => [b, Object.keys(b.families).reduce((a, k) => a + (famCounts(cm)[k] ?? 0), 0)]).filter(([, n]) => n).map(([b, n]) => opt(b.key, `${b.label} (${n})`)).join(''))}
${sel('f-fam', 'Family', 'Any family', W.FAMILY_ORDER.filter((k) => famCounts(cm)[k]).map((k) => opt(k, `${W.FAMILIES[k].plural} (${famCounts(cm)[k]})`)).join(''))}
${sel('f-compute', 'Compute location', 'Any compute location', Object.entries(W.COMPUTE_LOCATIONS).map(([k,l]) => opt(k,l)).join(''))}
${sel('f-class', 'Availability', 'Any availability', W.CLASS_ORDER.filter((k) => k !== 'software').map((k) => opt(k, W.CLASS_LABEL[k])).join(''))}
${sel('f-principle', 'Touch sensing approach', 'Any approach', W.PRINCIPLES.filter((p) => p.key !== 'simulation').map((p) => opt(p.key, p.label)).join(''))}
${sel('f-q2', 'Mentions', 'Any quantity', W.QUANTITIES.map((q) => opt(q.key, q.label)).join(''))}
${mechFilters(cm, sel, opt)}${adv(sel('f-if', 'Interface', 'Any interface', W.INTERFACES.filter((i) => i.key !== 'library').map((i) => opt(i.key, i.label)).join('')))}
${adv(sel('f-ros', 'ROS', 'Any', Object.entries(W.ROS_LABEL).map(([k, l]) => opt(k, l)).join('')))}
${adv(sel('f-licence', 'Licence', 'Any licence', Object.entries(W.LICENCE_LABEL).map(([k, l]) => opt(k, l)).join('')))}
<details class="cx-act" id="cx-act"><summary>Actuator filters</summary>
<p class="dim">For actuators only, from each record's structured figures. A product with no recorded figure never matches; peak torque keeps the maker's own definition (peak, maximum or stall) in its passport. Supply voltage matches a rated value or a stated range.</p>
<div class="cx-act-g">${actuatorFilters(cm, sel, opt)}</div></details>
<button type="button" class="clear-f" id="f-clear">Clear</button>
</div>
<p class="fstat" id="f-stat" role="status" aria-live="polite">${cm.products.length} public products${locked > 0 ? `; ${locked} public product details not yet available` : ''}.</p>
<ul class="pcs" id="pcs">${cards}</ul>
<p class="empty" id="pcs-empty" hidden>No product matches every filter. Clear a filter to see more.</p>
${locked > 0 ? `<div class="pc-lock" id="pc-lock"><p><b>${locked} public product details</b> are not currently available. Components is free in full and does not require an account.</p></div>` : ''}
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
<div class="sec-h"><h2 id="m-h">Coverage and method</h2><p>Data as of ${esc(fmtDay(cm.coverageSnapshot ?? cm.coverage.snapshot.exported_at))}: ${n.products} physical products and ${n.software} related software in the Components table (${n.by_class.commercial ?? 0} commercial, ${n.by_class.early_access ?? 0} in early access, ${n.by_class.research ?? 0} research or open hardware, ${n.by_class.discontinued ?? 0} discontinued), with ${n.references} reference entries.</p></div>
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
  const json = JSON.stringify({ products: cm.products, software: cm.software, makers: cm.makers, total: cm.total, groups: supplyGroups(), classification: Object.fromEntries((cm.classification?.rows ?? []).map((r) => [r.component_id, r])) }).replace(/</g, '\\u003c');
  return `<div class="cx" id="cx" data-api="${esc(apiOrigin)}">
${head(cm, c)}
${supplyStack(cm)}
${renderManufacturingSection(cm.manufacturing, { pathOf: W.pathOf })}
${jointComparisons(cm.products, W)}
${renderComponentReviewSummary(cm, { groups: reviews })}
${explorer(cm)}
${afterExplorer}${approaches(cm, companyPath)}
${catalogue(cm, companyPath)}
${renderSupplierSummary(cm.suppliers)}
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
  // Manufacturing details (exact id only) and other part numbers by the same reviewed maker and role.
  const mfHtml = sw ? '' : renderProductManufacturing(cm.manufacturing, r.component_id, { pathOf: W.pathOf });
  const sameMakerHtml = renderSameMakerLinks(cm.makers, cm.products, r.component_id, { pathOf: W.pathOf, companyPath });
  return `<div class="cx cx-prod" id="cx" data-id="${esc(r.component_id)}" data-api="${esc(apiOrigin)}">
<header class="cx-head">
<p class="kicker">${sw ? 'Related software' : 'Component'} · ${esc(f.fam === 'unclassified' ? r.family ?? 'Family not recorded' : W.familyLabel(f.fam))} · <span class="cls cls-${f.cls}">${esc(W.CLASS_LABEL[f.cls])}</span></p>
<h1>${esc(r.name)}</h1>
<p class="lede">${esc(r.function ?? r.principle ?? 'What it does is not recorded')}</p>
<p class="pc-m">${makersHtml(cm, r.component_id, companyPath)}</p>
${sw ? '<p class="cx-ev">Software, not a physical component: it is not counted in the Components products.</p>' : ''}
<p class="cx-ev pp-access">${W.reviewBadge(r)} Full public passport: values as the sources state them. No account is needed.</p>
<nav class="views" aria-label="On this page">${mfHtml ? '<a href="#sec-manufacturing">Manufacturing</a>' : ''}${W.sectionsFor(r).map((s) => `<a href="#sec-${s.key}">${esc(s.title)}</a>`).join('')}<a href="#sec-sources">Sources</a>${sw ? '' : '<a href="#sec-qualification">Qualification</a>'}${sameMakerHtml ? '<a href="#sec-same-maker">Same maker</a>' : ''}</nav>
</header>
${mfHtml}
${classificationHtml(cm, r) ? `<section class="pp-sec" id="sec-mechanics"><h2>Mechanical classification</h2>${classificationHtml(cm, r)}</section>` : ''}
${W.passportHtml(r, { level: 2 }).replace(/<section class="pp-sec" data-sec="([a-z]+)">/g, '<section class="pp-sec" data-sec="$1" id="sec-$1">')}
${sw ? '' : componentRobotsSection(cm, r.component_id)}

${sw ? '' : sourcingSection(r, cm.suppliers)}
${sameMakerHtml}
${related.length ? `<section class="pp-sec"><h2>Related</h2><ul class="rel">${related.join('')}</ul></section>` : ''}
<p class="pp-acts">${sw ? '' : `<a href="/components/?cmp=${esc(r.component_id)}#compare">Compare with other products</a> · `}<a href="/components/">All components</a></p>
<p class="meta">Component ID ${esc(r.component_id)} · snapshot ${esc(fmtDay(cm.productSnapshots?.[r.component_id] ?? cm.snapshot))}.</p>
</div>`;
}
