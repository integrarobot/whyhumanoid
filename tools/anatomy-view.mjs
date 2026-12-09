// Anatomy of a humanoid (Javier, 1 Dec 2026): the interactive section of /components/ (#explore, with the 3D viewer
// at #anatomy). It extends the five-area functional explorer with a whole-body view and an enlarged rotary joint, and
// connects each area or joint part to its Components families (the existing
// filtered catalogue), the reviewed Wiki articles and the documented hardware of real robots.
//
// Truth boundaries, built into the markup:
// - Exterior reference, internal teaching (Javier, 1 Dec 2026): the body's exterior is our illustration of Wandercraft's
//   Calvin (assets/anatomy-calvin.js, the explorer drawing also used by the Simulators lab), not Wandercraft's CAD. The
//   modules inside it and the enlarged joint are generic teaching drawings: they do not describe Calvin's motors,
//   transmissions, encoders, compute, battery or installed products, and nothing is evidence that a catalogue part is
//   installed anywhere. No scale, no bill of materials, no ratio, power, torque, precision or performance figure.
// - The explanatory sentences are quoted from the reviewed Wiki articles (knowledge/wiki/articles.json), found by their
//   exact opening words at build time: a change in the Wiki that removes one fails the build instead of drifting.
// - Documented examples come only from the published snapshots data/robots/hardware-facts.json and
//   data/components/robot-relations.json, with their scope (factory or research configuration).
// - Without JavaScript or WebGL the 2D drawings, every area and part, their links and the examples stay readable.
//   assets/anatomy.js draws the 3D scene with the locally hosted three.js (MIT) of the Simulators lab.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { HARDWARE_ASPECTS } from '../server/src/robots/hardware-facts.js';
import { articlePath, plainText } from './wiki-model.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const ANATOMY_ANCHOR = 'anatomy';
export const ANATOMY_PATH = `/components/#${ANATOMY_ANCHOR}`;
export const THREE_MODULE = '/simulators/assets/vendor/three/three.module.min.js';
// The Calvin exterior (pure data shared by the 3D view and the tests), versioned like the other assets.
export const CALVIN_MODULE = '/assets/anatomy-calvin.js';
const calvinModuleUrl = () => `${CALVIN_MODULE}?v=${createHash('sha256').update(readFileSync(new URL(`..${CALVIN_MODULE}`, import.meta.url))).digest('hex').slice(0, 10)}`;

// Wiki quotes: [slug, opening words]. The full sentence (or the run of sentences given) is read from the article.
// Body areas: keys of the existing explorer areas (EXPLORER_AREAS in tools/components-view.mjs).
export const BODY_WIKI = Object.freeze({
  perception: { slugs: ['computer-vision', 'lidar', 'inertial-measurement-unit'], quote: ['computer-vision', 'Computer vision uses computational methods'] },
  manipulation: { slugs: ['end-effector', 'degrees-of-freedom'], quote: ['end-effector', 'An end effector is the working device'] },
  motion: { slugs: ['actuator', 'rotary-actuator', 'mechanical-transmission', 'backdrivability', 'degrees-of-freedom'], quote: ['actuator', 'An actuator converts supplied energy'] },
  compute: { slugs: ['physical-ai'], quote: ['physical-ai', 'Physical AI is an umbrella term'] },
  energy: { slugs: [], quote: null },
});

// The joint parts of the illustrative geared rotary joint. Families are Components families.
export const JOINT_PARTS = Object.freeze([
  { key: 'motor', label: 'Motor', sub: 'Electric motor: stator and rotor', families: ['actuator', 'motor_drive'],
    slugs: ['rotary-actuator', 'actuator'], quote: ['rotary-actuator', 'A rotary actuator produces torque and angular motion'] },
  { key: 'reducer', label: 'Reducer', sub: 'Transmission between motor and joint', families: ['reducer'],
    slugs: ['mechanical-transmission', 'gear-ratio', 'planetary-gearbox', 'strain-wave-gearing', 'cycloidal-drive'], quote: ['mechanical-transmission', 'A mechanical transmission carries motion and forces'] },
  { key: 'output', label: 'Output and joint', sub: 'Output flange, bearing and the moving link', families: ['bearing'],
    slugs: ['rotary-actuator', 'backdrivability', 'degrees-of-freedom'], quote: ['rotary-actuator', 'Its output is described by torque and angular speed'] },
  { key: 'encoder', label: 'Encoder and feedback', sub: 'Measurement sent to the controller', families: ['encoder', 'motion_controller'],
    slugs: ['rotary-actuator', 'strain-wave-gearing'], quote: ['rotary-actuator', 'A motor-side encoder reports motor rotation', 2], extra: ['strain-wave-gearing', 'Encoder placement, structural compliance and control'] },
]);
// The sentence that frames the whole joint, quoted from the Wiki.
export const JOINT_FRAME = ['rotary-actuator', 'The motor, reducer and joint axis may be packaged together'];

// Wiki articles the anatomy explains: each links back to it (tools/wiki-view.mjs), outside the reviewed article body.
export const ANATOMY_WIKI_SLUGS = Object.freeze([...new Set([...Object.values(BODY_WIKI).flatMap((w) => w.slugs), ...JOINT_PARTS.flatMap((p) => p.slugs)])]);
export const anatomyBacklink = () => `<aside class="wiki-anatomy" aria-label="Anatomy"><p><b>See it in 3D:</b> <a href="${ANATOMY_PATH}">Anatomy of a humanoid</a> shows where these parts sit in a humanoid body and how an illustrative geared joint fits together, with their families in Components.</p></aside>`;

// Every sentence of an article (summary and paragraphs), as plain text.
function sentencesOf(article, titles) {
  const blocks = [article.summary, ...article.sections.flatMap((s) => (s.blocks ?? []).filter((b) => b.type === 'paragraph').map((b) => b.text))];
  return blocks.flatMap((t) => plainText(t, titles).split(/(?<=[.!?])\s+(?=[A-Z])/));
}
// The sentence of `slug` that begins with `opening` (and the following n-1 sentences). Throws when absent.
export function wikiQuote(wiki, [slug, opening, n = 1]) {
  const titles = new Map(wiki.articles.map((a) => [a.slug, a.title]));
  const a = wiki.articles.find((x) => x.slug === slug);
  if (!a) throw new Error(`anatomy: Wiki article ${slug} does not exist`);
  const all = sentencesOf(a, titles);
  const i = all.findIndex((s) => s.startsWith(opening));
  if (i < 0) throw new Error(`anatomy: Wiki article ${slug} no longer has the sentence beginning "${opening}"`);
  return { slug, title: a.title, text: all.slice(i, i + n).join(' ') };
}

// The content model: areas and parts with their families (counts from the catalogue), Wiki links and quotes, and the
// documented examples. counts: products per family; robotPath(id) -> current robot page or null.
// The catalogue entry the exterior is drawn after: exact identity, by robot ID (Calvin-40 by Wandercraft).
// Supply chain links from a joint part (actuation pilot) or a body area (tactile, battery and force/torque pilots). None describes the parts of
// this illustrative drawing or of any named robot.
const SUPPLY_TEXT = Object.freeze({
  motor: (h) => `<a href="${h}">Where permanent-magnet motor parts come from: the actuation supply chain pilot</a>. A family-level route, not the parts of this illustrative joint or of any named robot.`,
  reducer: (h) => `<a href="${h}">Where reducer gears come from: the actuation supply chain pilot</a>. A family-level route, not the parts of this illustrative joint or of any named robot.`,
  manipulation: (h) => `<a href="${h}">What two published fingertip touch sensors are made of: the tactile sensing supply chain pilot</a>. Reference designs, not the sensors of this illustrative body or of any named robot.`,
  motion: (h) => `<a href="${h}">How a six-axis force/torque sensor measures contact loads: the force/torque sensing supply chain pilot</a>. A manufacturer's family architecture and one documented measurement system, not the sensors of this illustrative body or of any named robot.`,
  encoder: (h) => `<a href="${h}">What sits between a feedback signal and the motor phases in one documented drive: the power electronics and motor control supply chain pilot</a>. An evaluation board as its manual documents it, not the drive electronics of this illustrative joint or of any named robot.`,
  energy: (h) => `<a href="${h}">What sits between cells and a finished battery pack: the battery supply chain pilot</a>. An illustrative architecture and one BMS reference design, not the battery of this illustrative body or of any named robot.`,
});
export const CALVIN_ROBOT_ID = '97';
export function anatomyContent({ wiki, counts, families, areas, facts, relations, robotPath, supply = {} }) {
  const slugs = new Set(wiki.articles.map((a) => a.slug));
  const wikiLinks = (list) => list.map((s) => { if (!slugs.has(s)) throw new Error(`anatomy: Wiki article ${s} does not exist`); return { slug: s, path: articlePath(s), title: wiki.articles.find((a) => a.slug === s).title }; });
  const fams = (list) => list.map((k) => { if (!families[k]) throw new Error(`anatomy: unknown Components family ${k}`); return { key: k, n: counts[k] ?? 0, label: families[k][(counts[k] ?? 0) === 1 ? 'label' : 'plural'], plural: families[k].plural, href: `/components/?fam=${k}#catalogue` }; });
  const body = areas.map((a) => {
    const w = BODY_WIKI[a.key];
    if (!w) throw new Error(`anatomy: no Wiki mapping for area ${a.key}`);
    return { ...a, families: fams(a.families), wiki: wikiLinks(w.slugs), quote: w.quote ? wikiQuote(wiki, w.quote) : null, supply: supply[a.key] ?? null };
  });
  const joint = JOINT_PARTS.map((p) => ({ ...p, families: fams(p.families), wiki: wikiLinks(p.slugs), quote: wikiQuote(wiki, p.quote), extra: p.extra ? wikiQuote(wiki, p.extra) : null, supply: supply[p.key] ?? null }));
  // Documented examples: the robots with published hardware facts, and every published robot relation.
  const robots = [...new Set(facts.map((f) => f.robot_model_id))].map((id) => {
    const own = facts.filter((f) => f.robot_model_id === id);
    const path = robotPath(id);
    if (!path) throw new Error(`anatomy: robot ${id} of the hardware facts has no current page`);
    return { id, name: own[0].robot_recorded, path, facts: own.map((f) => ({ id: f.fact_id, aspect: f.hardware_aspect, subsystem: f.subsystem, documented: f.fact_status === 'documented', part: f.named_part ?? null, configuration: f.configuration_kind })) };
  });
  const rels = relations.map((r) => ({ id: r.relation_id, robot: r.robot_name ?? r.robot_recorded ?? `Robot ${r.robot_model_id}`, robotPath: r.robot_path, part: r.component_name, partPath: r.component_path ?? `/components/${String(r.component_id).toLowerCase()}/`, where: r.joint_or_subsystem, configuration: r.configuration_kind }));
  return { body, joint, frame: wikiQuote(wiki, JOINT_FRAME), robots, relations: rels, calvinPath: robotPath(CALVIN_ROBOT_ID) };
}

const famList = (list) => `<ul class="hx-fams">${list.map((f) => (f.n
  ? `<li><a href="${f.href}"><b>${f.n}</b><span>${esc(f.label)}</span></a></li>`
  : `<li class="gap"><b aria-hidden="true">–</b><span>${esc(f.plural)}</span><small>No entries yet</small></li>`)).join('')}</ul>`;
const wikiList = (list) => (list.length
  ? `<p class="an-wiki"><span>In the Wiki:</span> ${list.map((w) => `<a href="${w.path}">${esc(w.title)}</a>`).join(' · ')}</p>`
  : '<p class="an-wiki"><span>In the Wiki:</span> <span class="na">No article on this area yet.</span></p>');
const quoteHtml = (q) => (q ? `<blockquote class="an-q"><p>${esc(q.text)}</p><footer>From the Wiki: <a href="${articlePath(q.slug)}">${esc(q.title)}</a></footer></blockquote>` : '');

function panel(item, mode) {
  const total = item.families.reduce((s, f) => s + f.n, 0);
  return `<div class="hx-p" id="hx-p-${item.key}" data-area="${item.key}" data-mode="${mode}" role="region" aria-labelledby="hx-h-${item.key}">
<h3 id="hx-h-${item.key}">${esc(item.label)} <small>${total} ${total === 1 ? 'product' : 'products'} in Components</small></h3>
${item.text ? `<p>${esc(item.text)}</p>` : ''}${quoteHtml(item.quote)}${item.extra ? quoteHtml(item.extra) : ''}
${item.key === 'encoder' ? '<p class="an-nb">In this illustration the encoder reads the motor shaft at the back of the motor and sends its measurement to the drive electronics: an information path, not a part that carries torque. Real joints may measure at the motor, at the output, at both or elsewhere, and direct-drive, tendon or linear designs need not use this arrangement at all.</p>' : ''}
${famList(item.families)}
${wikiList(item.wiki)}${item.supply ? `\n<p class="an-asc">${SUPPLY_TEXT[item.key](esc(item.supply))}</p>` : ''}</div>`;
}
const buttons = (items, mode, label) => `<div class="hx-ctl" role="group" aria-label="${esc(label)}">
${items.map((a) => `<button type="button" class="hx-b" data-area="${a.key}" data-mode="${mode}" aria-controls="hx-p-${a.key}" aria-pressed="false"><span class="hx-bl">${esc(a.label)}</span><span class="hx-bs">${esc(a.sub)}</span></button>`).join('\n')}
</div>`;

// The 2D joint drawing: shown without JavaScript and whenever 3D is unavailable. Zones are the four parts.
export const jointSvg = () => `<svg class="an-jfig" viewBox="0 0 320 200" role="img" aria-labelledby="an-jfig-t" focusable="false">
<title id="an-jfig-t">Schematic section of an illustrative geared rotary joint: encoder at the back of the motor, motor, reducer and output flange on one axis, with the encoder signal running to the drive electronics</title>
<g class="an-jbody" aria-hidden="true"><rect x="30" y="58" width="236" height="84" rx="10"/><path class="hx-l" d="M20 100 L300 100"/></g>
<g class="hx-z" data-area="encoder"><rect x="36" y="74" width="22" height="52" rx="4"/><path class="an-sig" d="M47 74 L47 22 L150 22"/><rect x="150" y="12" width="56" height="20" rx="3"/></g>
<g class="hx-z" data-area="motor"><rect x="64" y="66" width="84" height="68" rx="6"/><path class="hx-d" d="M76 84 L136 84 M76 100 L136 100 M76 116 L136 116"/></g>
<g class="hx-z" data-area="reducer"><rect x="154" y="70" width="52" height="60" rx="6"/><circle cx="180" cy="100" r="12"/></g>
<g class="hx-z" data-area="output"><rect x="212" y="54" width="22" height="92" rx="4"/><path class="hx-d" d="M234 100 L298 100"/><rect x="262" y="88" width="40" height="24" rx="4"/></g>
<text x="47" y="150" class="an-t">Encoder</text><text x="106" y="150" class="an-t">Motor</text><text x="180" y="150" class="an-t">Reducer</text><text x="250" y="166" class="an-t">Output</text><text x="178" y="44" class="an-t">Drive</text>
</svg>`;

// The section: replaces the explorer's body, keeping #explore, the area buttons and panels and the family links.
export function renderAnatomy(content, { bodySvg }) {
  const docs = content.robots.map((r) => `<li><a class="an-rb" href="${r.path}#hardware">${esc(r.name)}</a> <span class="dim">${r.facts.length} sourced ${r.facts.length === 1 ? 'record' : 'records'}</span><ul>${r.facts.map((f) => `<li><a href="${r.path}#${esc(f.id)}">${esc(HARDWARE_ASPECTS[f.aspect] ?? f.aspect)}, ${esc(f.subsystem)}</a>${f.part ? ` <span class="dim">${esc(f.part)}</span>` : ''}${f.documented ? '' : ' <span class="dim">(not documented in the source)</span>'}</li>`).join('')}</ul></li>`).join('');
  const rels = content.relations.map((r) => `<li><a href="${esc(r.partPath)}">${esc(r.part)}</a> on <a href="${esc(r.robotPath)}#${esc(r.id)}">${esc(r.robot)}</a>, ${esc(r.where)} <span class="dim">(${r.configuration === 'factory_default' ? 'factory configuration' : r.configuration === 'research_custom' ? 'a research team’s modification, not the factory robot' : esc(String(r.configuration).replace(/_/g, ' '))})</span></li>`).join('');
  return `<section class="hx an" id="explore" aria-labelledby="hx-h">
<div class="sec-h"><h2 id="hx-h">Explore the anatomy of a humanoid</h2>
<p>Choose an area of the body, or switch to the joint to see how a geared rotary actuator is put together. Each area and part opens its families in the catalogue and the Wiki articles that explain it.</p></div>
<div class="an-wrap" id="${ANATOMY_ANCHOR}" data-three="${THREE_MODULE}" data-calvin="${calvinModuleUrl()}">
<div class="an-modes" role="group" aria-label="View" data-an-modes hidden><button type="button" class="an-m" data-an-mode="body" aria-pressed="true">Whole body</button><button type="button" class="an-m" data-an-mode="joint" aria-pressed="false">Joint detail</button></div>
<div class="hx-grid an-grid">
<div class="an-stage">
<div class="an-view" data-an-view hidden><canvas class="an-canvas" data-an-canvas aria-label="Three-dimensional illustration: the whole body, based on Wandercraft's Calvin, or an enlarged joint. Drag to rotate, tap or click an area to select it" role="img"></canvas><div class="an-label" data-an-label hidden></div></div>
<div class="hx-art an-static" data-an-static><div class="an-s" data-an-static-mode="body">${bodySvg}</div><div class="an-s" data-an-static-mode="joint">${jointSvg()}</div></div>
<div class="an-tools" data-an-tools hidden>
<div class="an-tg" role="group" aria-label="Camera"><button type="button" data-an-view-preset="three" aria-pressed="true">3/4</button><button type="button" data-an-view-preset="front" aria-pressed="false">Front</button><button type="button" data-an-view-preset="side" aria-pressed="false">Side</button><button type="button" data-an-rotate="-1" aria-label="Rotate left">◀</button><button type="button" data-an-rotate="1" aria-label="Rotate right">▶</button><button type="button" data-an-zoom="1" aria-label="Zoom in">+</button><button type="button" data-an-zoom="-1" aria-label="Zoom out">−</button></div>
<div class="an-tg" role="group" aria-label="Inside"><button type="button" data-an-casing aria-pressed="true">Casing on</button><label class="an-ex">Explode <input type="range" min="0" max="100" step="5" value="0" data-an-explode aria-valuetext="Assembled"></label><button type="button" data-an-play aria-pressed="false" hidden>Play motion</button><button type="button" data-an-reset>Reset</button></div>
</div>
<p class="an-status" data-an-status role="status">${'Showing the 2D drawing.'}</p>
<p class="an-cap">Exterior based on our illustration of Wandercraft's Calvin${content.calvinPath ? ` (<a href="${content.calvinPath}">Calvin-40 profile</a>)` : ''}. Internal modules and the enlarged joint are illustrative, not documented Calvin hardware. Not a scale drawing, a bill of materials or evidence that any catalogue part is installed in a robot; the joint is one illustrative geared arrangement, not a universal architecture or a validated design.</p>
</div>
<div class="hx-ui">
<div class="an-parts" data-an-parts="body"><h3 class="an-gh">Body areas</h3>${buttons(content.body, 'body', 'Body areas')}<div class="hx-ps">${content.body.map((a) => panel(a, 'body')).join('\n')}</div></div>
<div class="an-parts" data-an-parts="joint"><h3 class="an-gh">Joint parts</h3>${quoteHtml(content.frame)}${buttons(content.joint, 'joint', 'Joint parts')}<div class="hx-ps">${content.joint.map((p) => panel(p, 'joint')).join('\n')}</div></div>
</div></div>
<section class="an-docs" id="anatomy-examples" aria-labelledby="an-docs-h"><h3 id="an-docs-h">Documented examples</h3>
<p>Sourced internal hardware recorded for real robots, each for the version, configuration and subsystem its source covers. The drawings above are generic: none of these parts is shown fitted to them.</p>
<ul class="an-dl">${docs}</ul>
${rels ? `<p class="an-gh2">Documented component relations</p><ul class="an-dl an-rel">${rels}</ul>` : ''}</section>
<details class="an-about"><summary>About this illustration</summary><p>The body's exterior is our illustration of Wandercraft's Calvin, drawn for Why Humanoid? (the same drawing as the 2D explorer and the Simulators lab). It is not Wandercraft's CAD and has no engineering dimensions. The frame and modules inside the torso, where they sit, and the enlarged joint are generic teaching drawings: they do not describe Calvin's motors, transmissions, encoders, compute, battery or installed products. The joint shows one geared arrangement (motor, planetary-style reducer, output flange and a motor-side encoder) with an illustrative, unstated reduction; real joints differ. The 3D view uses three.js (MIT licence), hosted on this site under the <a href="/simulators/assets/vendor/three/LICENSE">three.js MIT licence</a>. Explanations are quoted from the reviewed <a href="/wiki/">Wiki</a> articles; examples come from the published hardware facts and component relations.</p></details>
</div>
<p class="hx-note">A functional overview, not the internal design of any robot: where each part sits varies from one robot to another, and a product listed here is shown neither to be compatible with nor to be used in any particular robot.</p>
</section>`;
}
