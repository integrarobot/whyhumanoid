// Robot model explorer (1 Dec 2026): the reviewed list, the generated /simulators/ block and the robot page links.
//   node --no-warnings --test tools/test-robot-model-explorer.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_MODEL, EXPECTED, EXPLORER_ANCHOR, REVIEWED_LINKS, SPACE_URL, VIEWER_URL, explorerHref, readExplorer, renderModelExplorer, robotModelExplorerHtml, validateExplorer } from './robot-model-explorer-view.mjs';
import { buildPages } from './build-pages.mjs';
// The existing CI entry for the simulator page also covers its task controller and native recordings.
import './test-task-lab.mjs';
import './test-task-engines.mjs';
import './test-task-traces.mjs';
import './test-physical-models.mjs';
import './test-physical-tasks.mjs';
import './test-physical-lab.mjs';
import './test-source-task-controllers.mjs';
import './test-physical-lab-state.mjs';
import '../ops/simulators/physical-runtimes/verify-bullet.mjs';
import '../ops/simulators/physical-runtimes/verify-g1-bullet.mjs';
import '../ops/simulators/physical-runtimes/verify-policy-parity.mjs';
import '../ops/simulators/physical-runtimes/verify-bullet-articulated-inertia.mjs';
import '../ops/simulators/physical-runtimes/verify-bullet-coupled-dynamics.mjs';
import '../ops/simulators/physical-runtimes/verify-bullet-hulls.mjs';
import '../ops/simulators/physical-runtimes/verify-bullet-depth.mjs';
import '../ops/simulators/physical-runtimes/verify-bullet-worker-loader.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const robotPaths = new Set(Object.values(JSON.parse(read('data/pages.json')).robots));
const data = readExplorer({ robotPaths });
const { files } = buildPages();
const page = (p) => files.get(`${p.slice(1)}index.html`);
const html = page('/simulators/');
const section = html.slice(html.indexOf(`<section id="${EXPLORER_ANCHOR}"`));
const textOf = (s) => s.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const clone = () => structuredClone(data);

test('reviewed list: 30 models, the supplier families and per-model licences, as the dataset records them', () => {
  assert.equal(data.models.length, EXPECTED.models);
  const by = (k) => data.models.reduce((a, m) => ({ ...a, [m[k]]: (a[m[k]] ?? 0) + 1 }), {});
  assert.deepEqual(by('family'), EXPECTED.families);
  assert.deepEqual(by('licence'), EXPECTED.licences);
  assert.equal(data.models.filter((m) => m.family === 'humanoid').length, 9, 'never 30 humanoids');
  assert.equal(data.viewer.joint_sliders, 24);
  assert.equal(data.viewer.code_licence, null, 'the Space declares no code licence: it is embedded, never copied');
  for (const m of data.models) assert.ok(m.match.length > 20, `${m.id}: match note`);
});

test('exact identity matches only: H2 and R1 are linked, nothing is substituted', () => {
  const linked = Object.fromEntries(data.models.filter((m) => m.catalogue_path).map((m) => [m.id, m.catalogue_path]));
  assert.deepEqual(linked, REVIEWED_LINKS);
  for (const p of Object.values(linked)) assert.ok(robotPaths.has(p), `${p} is a current robot page`);
  assert.equal(data.models.find((m) => m.id === 'unitree_h1_2').catalogue_path, null, 'H1-2 is never H1');
  assert.ok(!Object.values(linked).includes('/humanoids/unitree-h2-x-140/'), 'H2 is never transferred to H2-X');
  assert.equal(data.models.find((m) => m.id === 'eve_r3').catalogue_path, null, 'EVE R3 is never NEO');
  // The validator refuses substitutions, unknown families or licences, bad ids and stale robot paths.
  const bad = [
    (d) => { d.models.find((m) => m.id === 'eve_r3').catalogue_path = '/humanoids/1x-neo-home-robot-1/'; },
    (d) => { d.models.find((m) => m.id === 'unitree_h2').catalogue_path = '/humanoids/unitree-h2-x-140/'; },
    (d) => { d.models[0].family = 'humanoids'; },
    (d) => { d.models[0].licence = 'GPL-3.0'; },
    (d) => { d.models[0].id = 'x"><script>'; },
    (d) => { d.models[1].id = d.models[0].id; },
    (d) => { d.models.pop(); },
    (d) => { d.viewer.joint_sliders = 30; },
    (d) => { d.viewer.url = 'https://codepawl-open-robots-glb-viewer.hf.space/'; },
  ];
  for (const change of bad) { const d = clone(); change(d); assert.throws(() => validateExplorer(d)); }
  assert.throws(() => validateExplorer(clone(), { robotPaths: new Set() }), /not a current robot page/);
});

test('generated block: a first-party card, no iframe in the HTML, allowlisted options and external links', () => {
  assert.equal((html.match(new RegExp(`id="${EXPLORER_ANCHOR}"`, 'g')) ?? []).length, 1);
  for (const [path, out] of files) if (path.endsWith('.html')) assert.ok(!/<iframe/i.test(out), `${path}: no iframe in static HTML`);
  assert.ok(!/src="https:\/\/codepawl/.test(html), 'nothing from the viewer host loads with the page');
  assert.doesNotMatch(section, /data-rme-open|Open 3D explorer|opens on request|loads only when/, 'no initial gate (Javier: show the robots directly)');
  assert.match(section, /data-rme-stage hidden>/, 'the stage is shown by the script at once, never by a click (hidden only without JavaScript)');
  assert.match(section, /<button type="button" data-rme-hide aria-controls="rme-frame">Hide 3D explorer<\/button><button type="button" data-rme-show aria-controls="rme-frame" hidden>Show 3D explorer<\/button>/);
  assert.match(section, /<button type="button" data-rme-retry hidden>Try again<\/button>/);
  assert.match(section, /<div class="rme-frame" id="rme-frame" data-rme-frame><\/div>/);
  assert.match(section, /<div class="rme-pick" data-rme-js hidden>/, 'controls that need JavaScript are hidden without it');
  assert.match(section, /<noscript>/);
  assert.ok(section.includes(`<a href="${SPACE_URL}" data-rme-space target="_blank" rel="noopener noreferrer">Open on Hugging Face ↗</a>`));
  // Default model (Javier, 1 Dec 2026): Unitree H2 itself on entry, never H2-X; the direct viewer links match it.
  assert.equal(DEFAULT_MODEL, 'unitree_h2');
  assert.match(section, /data-rme data-rme-viewer="[^"]+" data-rme-default="unitree_h2">/);
  assert.equal((section.match(new RegExp(`<a href="${VIEWER_URL}#unitree_h2" data-rme-full`, 'g')) ?? []).length, 2, 'both new-tab viewer links open H2');
  assert.ok(!section.includes(`<a href="${VIEWER_URL}" data-rme-full`), 'no collection-grid fallback link');
  assert.deepEqual([...section.matchAll(/<option value="([^"]*)" selected>/g)].map((m) => m[1]), ['unitree_h2'], 'H2 is the one preselected option');
  assert.match(section, /<option value="">Browse all 30 models<\/option>/, 'Browse all is kept');
  assert.doesNotMatch(section, /unitree_h2_x|h2-x-140/);
  const options = [...section.matchAll(/<option value="([^"]*)"(?: selected)?>/g)].map((m) => m[1]).filter(Boolean);
  assert.deepEqual(options.sort(), data.models.map((m) => m.id).sort(), 'the select is the allowlist');
  assert.equal((section.match(/<tbody>[\s\S]*?<\/tbody>/)[0].match(/<tr>/g) ?? []).length, 30);
  assert.match(section, /<script type="module" src="\/simulators\/assets\/model-explorer\.js\?v=[0-9a-f]{10}"><\/script>/);
  assert.ok(html.indexOf(`id="${EXPLORER_ANCHOR}"`) > html.indexOf('id="engines"') && html.indexOf(`id="${EXPLORER_ANCHOR}"`) > html.indexOf('id="method"'), 'the model explorer is at the bottom, after the simulator explanations');
  for (const id of ['humanoid', 'experiment', 'comparison', 'newton', 'engines', 'method']) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1, `#${id} kept`);
});

test('copy: kinematics, not physics; counts and licences per model; limits; attribution; no QA or process text', () => {
  const t = textOf(section);
  assert.ok(t.includes('Explore articulated robot models in 3D. Inspect geometry, move the available joints and play the supplied animation. Joint motion does not calculate balance, forces or physical contacts. Models converted by CodePawl from the credited robot descriptions.'));
  assert.match(t, /Kinematic model · not a physics simulation/);
  assert.match(t, /30 models , by the supplier's categories: 9 humanoid, 5 biped, 7 quadruped, 6 arm, 1 dual arm and 2 mobile manipulator\. Not all of them are humanoids\./);
  assert.match(t, /17 Apache-2\.0, 10 BSD-3-Clause and 3 MIT\. Each model keeps its own licence; the pack has no single licence\./);
  assert.match(t, /first 24 moving joints/);
  assert.match(t, /wireframe display of the supplied convex shapes, not computed contact/);
  assert.match(t, /not a validated digital twin, a maker's performance figure or the configuration of any shipped robot/);
  assert.match(t, /\/components\/#anatomy|Anatomy of a humanoid/);
  assert.ok(section.includes('href="/components/#anatomy"'));
  assert.ok(t.includes('The explorer is hosted by CodePawl on Hugging Face. If it does not load, open it on Hugging Face.'));
  assert.match(t, /Third-party viewer · hosted on Hugging Face/);
  assert.ok(t.includes('2016-2022 HangZhou YuShu TECHNOLOGY CO.,LTD. ("Unitree Robotics")'), 'original author credit kept');
  assert.doesNotMatch(t, /30 humanoids|digital twin of|validated model|crucial|emulation|Why Humanoid\? does not run|Codex|Claude/i);
  assert.ok(!section.includes('—'), 'no em dash');
  for (const m of data.models) assert.ok(t.includes(m.label), `${m.label} listed`);
});

test('robot pages: only H2 and R1 link their exact model, with the honest limit', () => {
  for (const [id, path] of Object.entries(REVIEWED_LINKS)) {
    const out = page(path);
    assert.ok(out.includes(`<section class="rme-robot" id="model-3d"`), path);
    assert.ok(out.includes(`href="${explorerHref(id)}"`), `${path} -> ${explorerHref(id)}`);
    assert.match(out, /no balance, forces or contact, and not a validated digital twin of shipped hardware/);
  }
  let others = 0;
  for (const p of robotPaths) {
    if (Object.values(REVIEWED_LINKS).includes(p)) continue;
    const out = page(p);
    assert.ok(out, p);
    assert.ok(!out.includes('id="model-3d"') && !out.includes('?model='), `${p}: no explorer link`);
    others++;
  }
  assert.ok(others > 200);
  assert.equal(robotModelExplorerHtml(data, '/humanoids/unitree-h2-x-140/', 'Unitree'), '');
  assert.equal(robotModelExplorerHtml(data, '/humanoids/unitree-h1-93/', 'Unitree'), '');
});

test('client script: allowlisted hash only, no copied viewer code, no fake controls over the frame', () => {
  const js = read('simulators/assets/model-explorer.js');
  assert.match(js, /allowed\.has\(id\) \? `\$\{VIEWER\}#\$\{id\}` : VIEWER/, 'only an allowlisted id becomes the hash');
  assert.match(js, /new URLSearchParams\(location\.search\)\.get\('model'\)/);
  assert.match(js, /const fallback = allowed\.has\(section\.dataset\.rmeDefault\) \? section\.dataset\.rmeDefault : '';/, 'the default comes from the markup and must be allowlisted');
  assert.match(js, /select\.value = requested !== null && allowed\.has\(requested\) \? requested : fallback;/, 'a valid ?model= overrides the default');
  assert.match(js, /That model is not in the explorer list\. Showing \$\{fallback \? label\(fallback\) : 'all models'\}\./, 'the unknown-id hint names what is shown');
  assert.doesNotMatch(js, /innerHTML|postMessage|contentWindow|eval\(/);
  assert.doesNotMatch(js, /three|GLTFLoader|joints-list|btn-reset/i, 'the viewer is embedded, never reimplemented');
  assert.match(js, /setAttribute\('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads'\)/);
  assert.match(js, /Explorer page opened for \$\{name\}\. If no model appears, open it on Hugging Face\./);
  assert.match(js, /function unload\(\) \{\n {4}attempt\+\+;/, 'every unload invalidates the attempt, so a late probe cannot revive the frame');
  // Shown directly: started by the viewport, never by a click; the deadline starts inside load(), never at page start.
  assert.match(js, /new IntersectionObserver\(/);
  assert.match(js, /if \(!started && !hidden\) load\(\);/);
  assert.doesNotMatch(js, /scrollIntoView|data-rme-open/, 'no page jump and no Open gate');
  assert.ok(js.indexOf('timer = setTimeout') > js.indexOf('function load()') && js.indexOf('timer = setTimeout') < js.indexOf("select.addEventListener('change'"), 'the deadline is set only inside load()');
  assert.equal((js.match(/\.focus\(\)/g) ?? []).length, 3, 'focus moves only after Hide, Show or Try again');
  assert.match(js, /if \(mine !== attempt \|\| !frame \|\| controller\.signal\.aborted\) return;/);
  // The rendered block with a different list keeps the same rules (nothing hard-coded in the markup).
  const d = clone();
  d.models.find((m) => m.id === 'unitree_r1').catalogue_path = null;
  assert.ok(!renderModelExplorer(d, {}).includes('/humanoids/unitree-r1-141/'));
});

test('CI runs this test', () => {
  assert.match(read('.github/workflows/ci.yml'), /test-robot-model-explorer\.mjs/);
});
