// Robot model explorer (Javier, 1 Dec 2026): a free block on /simulators/#robot-explorer that shows CodePawl's hosted
// Open Robots GLB viewer (a third-party Hugging Face Space) in an iframe, loaded without a click when the block nears
// the viewport (Javier asked the same day to show the robots directly; the earlier Open button is gone).
// The page never copies or patches the viewer: it embeds the hosted page and passes one value, a dataset id from the
// reviewed list tools/robot-model-explorer.json, as the URL hash the viewer reads when it loads.
// Robot pages link to it only for a reviewed exact identity match (catalogue_path).
// Default model (Javier, 1 Dec 2026): plain /simulators/ opens Unitree H2 itself, not the collection grid; an
// allowlisted ?model= id overrides it, and "Browse all" in the selector still shows the whole collection.
//   Tests: node --no-warnings --test tools/test-robot-model-explorer.mjs
//   Browser: node tools/verify-robot-model-explorer.mjs [--base <url>] [--live] [--shots <dir>]
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
export const EXPLORER_ANCHOR = 'robot-explorer';
export const EXPLORER_PATH = `/simulators/#${EXPLORER_ANCHOR}`;
export const VIEWER_URL = 'https://codepawl-open-robots-glb-viewer.static.hf.space/';
export const SPACE_URL = 'https://huggingface.co/spaces/codepawl/open-robots-glb-viewer';
export const DATASET_URL = 'https://huggingface.co/datasets/codepawl/open-robots-glb';
export const FAMILIES = ['humanoid', 'biped', 'quadruped', 'arm', 'dual arm', 'mobile manipulator'];
export const LICENCES = ['Apache-2.0', 'BSD-3-Clause', 'MIT'];
export const ID_PATTERN = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;
// Supplier's taxonomy, as the dataset records it (metadata.jsonl, field kind), and per-model licences (LICENSES.md).
export const EXPECTED = {
  models: 30,
  families: { humanoid: 9, biped: 5, quadruped: 7, arm: 6, 'dual arm': 1, 'mobile manipulator': 2 },
  licences: { 'Apache-2.0': 17, 'BSD-3-Clause': 10, MIT: 3 },
  sliders: 24,
};
// Exact identity matches reviewed on 1 Dec 2026 (Codex and Claude). Nothing else is linked from a catalogue page.
export const REVIEWED_LINKS = { unitree_h2: '/humanoids/unitree-h2-139/', unitree_r1: '/humanoids/unitree-r1-141/' };
// The model shown on entry: the exact H2 description (never H2-X), one of the reviewed links.
export const DEFAULT_MODEL = 'unitree_h2';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const count = (items, key) => items.reduce((acc, m) => ({ ...acc, [m[key]]: (acc[m[key]] ?? 0) + 1 }), {});

// The reviewed list, validated: every rule here is also a test (tools/test-robot-model-explorer.mjs).
export function validateExplorer(data, { robotPaths = null } = {}) {
  const fail = (m) => { throw new Error(`robot-model-explorer.json: ${m}`); };
  if (data?.viewer?.url !== VIEWER_URL || data?.viewer?.space !== SPACE_URL || data?.dataset?.url !== DATASET_URL) fail('viewer, Space or dataset URL changed');
  if (data.viewer.joint_sliders !== EXPECTED.sliders) fail('joint slider limit changed');
  const models = data.models;
  if (!Array.isArray(models) || models.length !== EXPECTED.models) fail(`expected ${EXPECTED.models} models`);
  const ids = new Set();
  for (const m of models) {
    if (!ID_PATTERN.test(m.id ?? '') || ids.has(m.id)) fail(`invalid or repeated id ${m.id}`);
    ids.add(m.id);
    if (!m.label || !m.authors || !m.match) fail(`${m.id}: label, authors and match note are required`);
    if (!FAMILIES.includes(m.family)) fail(`${m.id}: family ${m.family} is not in the supplier's taxonomy`);
    if (!LICENCES.includes(m.licence)) fail(`${m.id}: licence ${m.licence}`);
    if (!Number.isInteger(m.moving_joints) || m.moving_joints < 1) fail(`${m.id}: moving joints`);
    if ((REVIEWED_LINKS[m.id] ?? null) !== m.catalogue_path) fail(`${m.id}: catalogue_path must be a reviewed exact match or null`);
    if (m.catalogue_path && m.candidate_path) fail(`${m.id}: a linked model has no candidate`);
    for (const p of [m.catalogue_path, m.candidate_path].filter(Boolean)) if (!/^\/[a-z0-9/-]+\/$/.test(p)) fail(`${m.id}: path ${p}`);
    if (robotPaths && m.catalogue_path && !robotPaths.has(m.catalogue_path)) fail(`${m.id}: ${m.catalogue_path} is not a current robot page`);
  }
  if (models.find((m) => m.id === DEFAULT_MODEL)?.catalogue_path !== REVIEWED_LINKS[DEFAULT_MODEL]) fail(`default model ${DEFAULT_MODEL} must be in the list with its reviewed robot page`);
  const fam = count(models, 'family'), lic = count(models, 'licence');
  for (const [k, n] of Object.entries(EXPECTED.families)) if (fam[k] !== n) fail(`family ${k}: ${fam[k]} not ${n}`);
  for (const [k, n] of Object.entries(EXPECTED.licences)) if (lic[k] !== n) fail(`licence ${k}: ${lic[k]} not ${n}`);
  return data;
}

export const readExplorer = (opts) => validateExplorer(JSON.parse(readFileSync(new URL('tools/robot-model-explorer.json', root), 'utf8')), opts);
export const explorerHref = (id) => `/simulators/?model=${encodeURIComponent(id)}#${EXPLORER_ANCHOR}`;
export const modelByPath = (data, path) => data.models.find((m) => m.catalogue_path && m.catalogue_path === path) ?? null;

const familyText = (fam) => FAMILIES.map((k) => `${fam[k]} ${k}`).join(', ').replace(/, ([^,]+)$/, ' and $1');

export function renderModelExplorer(data, { scriptSrc, robotPath = (p) => p } = {}) {
  const models = data.models;
  const fam = count(models, 'family'), lic = count(models, 'licence');
  const byFamily = FAMILIES.map((k) => [k, models.filter((m) => m.family === k).sort((a, b) => a.label.localeCompare(b.label))]);
  const options = byFamily.map(([k, list]) => `<optgroup label="${esc(k[0].toUpperCase() + k.slice(1))}">${list.map((m) => `<option value="${esc(m.id)}"${m.id === DEFAULT_MODEL ? ' selected' : ''}>${esc(m.label)}</option>`).join('')}</optgroup>`).join('');
  const rows = byFamily.flatMap(([, list]) => list).map((m) => `<tr><th scope="row">${esc(m.label)}</th><td>${esc(m.family)}</td><td>${esc(m.licence)}</td><td>${esc(m.authors)}</td><td>${m.catalogue_path ? `<a href="${esc(robotPath(m.catalogue_path))}">Robot page</a>` : '<span class="rme-dim">None</span>'}</td><td><a href="${esc(VIEWER_URL)}#${esc(m.id)}" target="_blank" rel="noopener noreferrer">Open ↗<span class="rme-vh"> ${esc(m.label)} in a new tab</span></a></td></tr>`).join('\n');
  return `<section id="${EXPLORER_ANCHOR}" class="experiment model-explorer" aria-labelledby="rme-title" data-rme data-rme-viewer="${esc(VIEWER_URL)}" data-rme-default="${esc(DEFAULT_MODEL)}">
<div class="experiment-header">
<div><p class="eyebrow">Kinematic model · not a physics simulation</p><h2 id="rme-title">Robot model explorer</h2></div>
<div class="status">Third-party viewer · hosted on Hugging Face</div>
</div>
<div class="rme-body">
<div class="rme-card">
<p class="rme-lede">Explore articulated robot models in 3D. Inspect geometry, move the available joints and play the supplied animation. Joint motion does not calculate balance, forces or physical contacts. Models converted by <a href="https://huggingface.co/codepawl">CodePawl</a> from the credited robot descriptions.</p>
</div>
<div class="rme-controls">
<div class="rme-pick" data-rme-js hidden>
<label for="rme-model">Model shown</label>
<select id="rme-model" data-rme-select><option value="">Browse all ${models.length} models</option>${options}</select>
<p class="rme-hint" data-rme-hint hidden></p>
</div>
<noscript><p class="rme-hint">The inline 3D explorer needs JavaScript. The links below open the viewer on Hugging Face.</p></noscript>
<p class="rme-links"><a href="${esc(SPACE_URL)}" data-rme-space target="_blank" rel="noopener noreferrer">Open on Hugging Face ↗</a><a href="${esc(VIEWER_URL)}#${esc(DEFAULT_MODEL)}" data-rme-full target="_blank" rel="noopener noreferrer">Open the viewer in a new tab ↗</a></p>
<p class="rme-small">The explorer is hosted by CodePawl on Hugging Face. If it does not load, open it on Hugging Face.</p>
</div>
</div>
<div class="rme-stage" id="rme-stage" data-rme-stage hidden>
<div class="rme-bar"><p class="rme-msg" data-rme-msg role="status" aria-live="polite"></p><span class="rme-actions"><button type="button" data-rme-retry hidden>Try again</button><button type="button" data-rme-hide aria-controls="rme-frame">Hide 3D explorer</button><button type="button" data-rme-show aria-controls="rme-frame" hidden>Show 3D explorer</button></span></div>
<div class="rme-frame" id="rme-frame" data-rme-frame></div>
<p class="rme-small">Controls inside the frame belong to the third-party page. On a narrow screen, scroll inside the frame to reach its joint panel, or <a href="${esc(VIEWER_URL)}#${esc(DEFAULT_MODEL)}" data-rme-full target="_blank" rel="noopener noreferrer">open the viewer in a new tab ↗</a>.</p>
</div>
<details class="rme-about"><summary>About these models</summary>
<div class="rme-about-body">
<p>The experiments above compute physics with an engine. Here nothing is simulated: the viewer poses each joint directly. For where actuators, reducers and sensors sit inside a humanoid, see the generic <a href="/components/#anatomy">Anatomy of a humanoid</a> in Components.</p>
<ul class="rme-facts">
<li><b>${models.length} models</b>, by the supplier's categories: ${esc(familyText(fam))}. Not all of them are humanoids.</li>
<li><b>Licences per model:</b> ${LICENCES.map((k) => `${lic[k]} ${k}`).join(', ').replace(/, ([^,]+)$/, ' and $1')}. Each model keeps its own licence; the pack has no single licence. See <a href="${esc(data.dataset.licences)}">LICENSES.md</a>.</li>
<li><b>Joint sliders</b> cover the first ${data.viewer.joint_sliders} moving joints of a model. A model with more moving joints shows only those ${data.viewer.joint_sliders}.</li>
<li><b>Collision overlay:</b> a wireframe display of the supplied convex shapes, not computed contact.</li>
<li><b>Geometry</b> comes from each author's robot description (URDF), converted to glTF. It is not a validated digital twin, a maker's performance figure or the configuration of any shipped robot.</li>
</ul>
</div>
</details>
<details class="rme-list"><summary>All ${models.length} models, licences and credits</summary>
<div class="comparison-scroll" tabindex="0" aria-label="Models in the explorer, with family, licence and credited authors">
<table><thead><tr><th scope="col">Model</th><th scope="col">Family (supplier)</th><th scope="col">Licence</th><th scope="col">Credited authors</th><th scope="col">Why Humanoid?</th><th scope="col">Viewer</th></tr></thead>
<tbody>
${rows}
</tbody></table>
</div>
<p class="rme-small">Source descriptions: <a href="${esc(data.dataset.source)}">robot_descriptions.py</a>. Converted and packed by CodePawl in the <a href="${esc(DATASET_URL)}">Open Robots GLB dataset</a>; families and licences as the dataset records them, reviewed ${esc(data.reviewed_at)}. A robot page is linked only when its maker and model match exactly.</p>
</details>
${scriptSrc ? `<script type="module" src="${esc(scriptSrc)}"></script>` : ''}
</section>`;
}

// Contextual entry point on a robot page whose model matches exactly; '' otherwise.
export function robotModelExplorerHtml(data, path, maker) {
  const m = modelByPath(data, path);
  if (!m) return '';
  return `<section class="rme-robot" id="model-3d" aria-labelledby="model-3d-h"><h2 id="model-3d-h">3D model</h2>
<p>An articulated 3D model of ${esc(m.label)}, converted by CodePawl from ${esc(maker)}'s published robot description (${esc(m.licence)}), opens in the <a href="${esc(explorerHref(m.id))}">Robot model explorer</a>. It shows geometry and joint motion only: no balance, forces or contact, and not a validated digital twin of shipped hardware.</p>
</section>`;
}

export const explorerCounts = (data) => ({ models: data.models.length, families: count(data.models, 'family'), licences: count(data.models, 'licence'), linked: data.models.filter((m) => m.catalogue_path).map((m) => [m.id, m.catalogue_path]) });
