// Task engine selection: catalogue coverage, honest execution labels, navigation and exported plans.
// Run from the repository root or tools/: node --no-warnings --test tools/test-task-engines.mjs
// The picker executes in jsdom with only its ESM import resolved by the test harness; no WebGL/engine mock
// pretends to validate physics. The native MuJoCo experiment needs separate engine/browser checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { engineWorkflows, workflowFor } from '../simulators/assets/task-engine-config.js';
import { renderTaskEngineButtons, renderTaskEngineDescription } from './task-engine-view.mjs';
import { simulatorLanding, simulatorsAtlas, simulatorPath } from './simulators-view.mjs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const atlas = simulatorsAtlas();
const expectedAdditions = ['webots', 'pybullet', 'drake', 'coppeliasim', 'sapien', 'maniskill'];
const pickerSource = read('simulators/assets/task-engine-picker.js');
const pickerBody = pickerSource.replace(/^import\s+\{\s*workflowFor\s*\}\s+from\s+['"]\.\/task-engine-config\.js['"];?\s*/u, '');
assert.notEqual(pickerBody, pickerSource, 'Resolve exactly the picker module import before executing its body.');
const rendered = () => `<section data-task-lab><div role="group" aria-label="Choose a simulator">${renderTaskEngineButtons(atlas)}</div></section>${renderTaskEngineDescription(atlas)}`;

function picker(query = '') {
  const dom = new JSDOM(rendered(), { url: `https://whyhumanoid.com/simulators/${query}`, runScripts: 'outside-only' });
  const { window } = dom;
  window.workflowFor = workflowFor;
  const laboratory = window.document.querySelector('[data-task-lab]');
  const emitted = [];
  laboratory.addEventListener('tasklab:engine', (e) => emitted.push({ ...e.detail }));
  let scene = { task: 'transport', mass: 2, visualModel: 'calvin' };
  laboratory.taskLab = { getConfiguration: () => structuredClone(scene) };
  const downloads = [];
  const blobs = [];
  const revocations = [];
  window.Blob = Blob;
  window.URL.createObjectURL = (blob) => { blobs.push(blob); return 'blob:task-engine-test'; };
  window.URL.revokeObjectURL = (url) => revocations.push(url);
  window.HTMLAnchorElement.prototype.click = function () { downloads.push({ href: this.href, filename: this.download }); };
  window.setTimeout = (fn) => { fn(); return 1; };
  window.eval(pickerBody);
  const doc = window.document;
  const plan = () => JSON.parse(doc.querySelector('[data-engine-plan]').textContent);
  const choose = (slug) => doc.querySelector(`[data-task-engine="${slug}"]`).click();
  return { dom, window, doc, laboratory, emitted, plan, choose, downloads, blobs, revocations,
    setScene(value) { scene = value; laboratory.dispatchEvent(new window.CustomEvent('tasklab:config')); },
    close() { dom.window.close(); } };
}

test('atlas identities, profile sources and availability agree with every selectable workflow', () => {
  const slugs = atlas.simulators.map((r) => r.slug);
  assert.deepEqual(new Set(slugs), new Set(Object.keys(engineWorkflows)), 'No orphan workflow or simulator silently using the generic fallback.');
  for (const slug of expectedAdditions) assert.ok(slugs.includes(slug), `${slug} is present in the published-source atlas`);
  const identities = new Set();
  for (const r of atlas.simulators) {
    assert.ok(!identities.has(r.id) && !identities.has(r.slug)); identities.add(r.id); identities.add(r.slug);
    assert.match(r.reviewedAt, /^\d{4}-\d{2}-\d{2}$/u);
    assert.ok(['Runs in browser', 'Recorded engine output', 'Provider access'].includes(r.availability.mode));
    if (r.availability.mode === 'Provider access') assert.equal(r.availability.path, null, `${r.slug}: unconnected native task has no fabricated experience`);
    else assert.match(r.availability.path, /^\/simulators\//u);
    const sources = new Set(r.sources.map((s) => s.id));
    assert.equal(sources.size, r.sources.length);
    for (const source of r.sources) {
      assert.equal(new URL(source.url).protocol, 'https:');
      assert.ok(source.title && source.locator);
    }
    for (const fact of [r.functioning, ...r.capabilities, ...r.limitations, ...r.requirements, ...r.licence]) {
      assert.ok(fact.text && fact.sourceIds.length);
      for (const id of fact.sourceIds) assert.ok(sources.has(id), `${r.slug}: missing ${id}`);
    }
    const w = workflowFor(r.slug);
    assert.ok(w.focus && w.format && w.steps.length >= 2);
    const fields = new Set();
    for (const [id, label, options] of w.fields) {
      assert.match(id, /^[a-z][a-z0-9-]*$/u); assert.ok(!fields.has(id)); fields.add(id);
      assert.ok(label && options.length >= 2 && new Set(options).size === options.length);
    }
  }
});

test('generated markup has one accessible button and profile panel per simulator and keeps real access routes', () => {
  const dom = new JSDOM(rendered());
  const d = dom.window.document;
  assert.equal(d.querySelectorAll('[data-task-engine]').length, atlas.simulators.length);
  assert.equal(d.querySelectorAll('[data-engine-panel]').length, atlas.simulators.length);
  assert.equal(d.querySelectorAll('[data-task-engine][aria-pressed="true"]').length, 1);
  assert.equal(d.querySelector('[data-task-engine][aria-pressed="true"]').dataset.taskEngine, 'mujoco');
  assert.equal(d.querySelectorAll('[data-engine-panel]:not([hidden])').length, 1);
  for (const r of atlas.simulators) {
    const button = d.querySelector(`[data-task-engine="${r.slug}"]`);
    const panel = d.querySelector(`[data-engine-panel="${r.slug}"]`);
    assert.equal(button.type, 'button'); assert.equal(button.textContent, r.name);
    assert.ok(d.getElementById(button.getAttribute('aria-controls')));
    assert.ok(panel.querySelector(`a[href="${simulatorPath(r.slug)}"]`), `${r.slug}: canonical profile route`);
    const existing = [...panel.querySelectorAll('a')].find((a) => a.textContent === 'Open existing experience');
    if (r.availability.path && r.slug !== 'mujoco') {
      assert.equal(existing?.getAttribute('href'), r.availability.path);
      assert.ok(panel.textContent.includes(r.availability.mode), `${r.slug}: preserve execution/replay mode`);
    } else assert.equal(existing, undefined);
    if (r.slug === 'pybullet') {
      assert.match(panel.textContent, /recorded task runs/u);
      assert.match(panel.textContent, /does not recalculate these recordings/u);
    } else if (r.slug !== 'mujoco') {
      assert.match(panel.textContent, /configuration plan/u);
      assert.match(panel.textContent, /runtime for this task is not connected here/u);
    }
  }
  assert.match(d.querySelector('.task-plan').textContent, /not an executable robot model or a completed native-engine test/u);
  dom.window.close();
});

test('landing actually injects the engine buttons and places descriptions and library before the final explorer', () => {
  const dom = new JSDOM(simulatorLanding(atlas, { explorer: '<section id="test-explorer">Robot model explorer</section>' }));
  const d = dom.window.document;
  assert.equal(d.querySelectorAll('[data-task-engine]').length, atlas.simulators.length, 'Template changes must not silently break the button injection.');
  const lab = d.querySelector('[data-task-lab]');
  const description = d.querySelector('[data-task-engine-description]');
  const library = d.querySelector('#engines');
  const explorer = d.querySelector('#test-explorer');
  assert.ok(lab && description && library && explorer);
  const physical = d.querySelector('[data-physical-lab]');
  assert.ok(physical);
  assert.equal(lab.closest('details').open, false, 'The earlier guided demo is secondary and closed initially.');
  for (const [a, b] of [[library, physical], [physical, lab], [lab, description], [description, explorer]]) {
    assert.ok(a.compareDocumentPosition(b) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
  }
  assert.equal(d.querySelectorAll('#engines').length, 1);
  assert.equal(d.querySelectorAll('#task-lab').length, 1);
  assert.equal(d.querySelectorAll('#task-engine-description').length, 1);
  dom.window.close();
});

test('rendering escapes catalogue text and preserves it as text, not markup', () => {
  const r = structuredClone(atlas.simulators.find((r) => r.slug === 'mujoco'));
  r.name = '<img src=x onerror=alert(1)> & "robot"';
  r.functioning.text = '<script>alert(1)</script> & physics';
  const dom = new JSDOM(`${renderTaskEngineButtons({ simulators: [r] })}${renderTaskEngineDescription({ simulators: [r] })}`);
  assert.equal(dom.window.document.querySelectorAll('img,script').length, 0);
  assert.equal(dom.window.document.querySelector('[data-task-engine]').textContent, r.name);
  assert.ok(dom.window.document.querySelector('[data-engine-panel]').textContent.includes(r.functioning.text));
  dom.window.close();
});

test('default, direct engine links and unknown URL choices initialize a usable plan', () => {
  for (const [query, expected] of [['', 'mujoco'], ['?engine=webots', 'webots'], ['?engine=not-an-engine', 'mujoco']]) {
    const h = picker(query);
    assert.equal(h.plan().engine.id, expected);
    assert.equal(h.doc.querySelector('[data-task-engine][aria-pressed="true"]').dataset.taskEngine, expected);
    assert.equal(h.emitted.at(-1).id, expected);
    h.close();
  }
});

test('selecting every engine updates a single panel and emits the engine event without claiming a native result', () => {
  const h = picker();
  for (const r of atlas.simulators) {
    h.choose(r.slug);
    assert.equal(h.doc.querySelectorAll('[data-task-engine][aria-pressed="true"]').length, 1);
    assert.equal(h.doc.querySelector('[data-task-engine][aria-pressed="true"]').dataset.taskEngine, r.slug);
    assert.equal(h.doc.querySelectorAll('[data-engine-panel]:not([hidden])').length, 1);
    assert.equal(h.doc.querySelector('[data-engine-panel]:not([hidden])').dataset.enginePanel, r.slug);
    assert.equal(h.doc.querySelector('[data-engine-title]').textContent, r.name);
    assert.deepEqual(h.emitted.at(-1), { id: r.slug, name: r.name });
    const p = h.plan();
    assert.equal(p.schemaVersion, 1); assert.equal(p.kind, 'task-configuration-plan'); assert.equal(p.computedResult, false);
    assert.equal(p.engine.browserTaskRuntimeSupported, r.slug === 'mujoco');
    assert.equal(p.engine.nativeTaskRuntimeConnected, undefined, 'Capability is not labelled as a verified running connection.');
    assert.equal(p.engine.format, workflowFor(r.slug).format);
    assert.match(p.scope, /does not provide robot-specific masses, inertias, actuators or validation/u);
    if (r.slug === 'pybullet') assert.match(h.doc.querySelector('[data-engine-mode]').textContent, /Recorded native CPU tasks/u);
    else if (r.slug !== 'mujoco') assert.match(h.doc.querySelector('[data-engine-mode]').textContent, /task runtime not connected/u);
  }
  h.close();
});

test('plans keep engine-specific choices separate and follow task/model changes without storing results', () => {
  const h = picker('?engine=newton');
  const newton = h.doc.querySelector('[data-engine-panel="newton"]');
  const solver = newton.querySelector('[data-engine-setting="solver"]');
  solver.selectedIndex = solver.options.length - 1;
  solver.dispatchEvent(new h.window.Event('change', { bubbles: true }));
  assert.equal(h.plan().engine.settings.solver, solver.value);
  h.setScene({ task: 'pickup', mass: 5, visualModel: 'h2', physics: 'generic-object-only' });
  assert.deepEqual(h.plan().scene, { task: 'pickup', mass: 5, visualModel: 'h2', physics: 'generic-object-only' });
  h.choose('webots');
  assert.ok(!('solver' in h.plan().engine.settings));
  assert.equal(h.plan().engine.settings.language, 'Python');
  h.choose('newton');
  assert.equal(h.plan().engine.settings.solver, solver.value, 'Switching panels retains the user\'s chosen workflow.');
  h.laboratory.dispatchEvent(new h.window.CustomEvent('tasklab:ready'));
  assert.equal(h.plan().engine.id, 'newton', 'Late scene startup does not reset a chosen native-engine plan to MuJoCo.');
  assert.equal(h.plan().computedResult, false);
  assert.equal(h.plan().frames, undefined);
  h.close();
});

test('export downloads the selected engine plan as JSON with current scene and revokes its object URL', async () => {
  const h = picker('?engine=sapien');
  h.setScene({ task: 'pickup', mass: 12, grip: 30, visualModel: 'calvin' });
  h.doc.querySelector('[data-engine-export]').click();
  assert.equal(h.blobs.length, 1);
  assert.equal(h.blobs[0].type, 'application/json');
  const p = JSON.parse(await h.blobs[0].text());
  assert.equal(p.engine.id, 'sapien'); assert.equal(p.computedResult, false);
  assert.deepEqual(p.scene, h.plan().scene);
  assert.equal(p.engine.browserTaskRuntimeSupported, false);
  assert.deepEqual(h.downloads, [{ href: 'blob:task-engine-test', filename: 'whyhumanoid-sapien-task-plan.json' }]);
  assert.deepEqual(h.revocations, ['blob:task-engine-test']);
  h.close();
});

test('Unity and Unreal have explicit provider-only configuration plans, never the generic fallback or a hosted runtime', () => {
  for (const slug of ['unity-robotics', 'unreal-engine']) {
    const r = atlas.simulators.find((x) => x.slug === slug);
    assert.ok(r, `${slug} is in the published-source atlas`);
    assert.deepEqual(r.availability, { mode: 'Provider access', path: null }, `${slug}: provider access only, no page of ours runs it`);
    assert.ok(Object.hasOwn(engineWorkflows, slug), `${slug} has an explicit workflow`);
    const w = engineWorkflows[slug];
    assert.notEqual(w.focus, 'Provider task configuration', `${slug} does not use the generic fallback`);
    assert.ok(w.steps.length >= 2);
    for (const [, , options] of w.fields) assert.ok(Array.isArray(options) && options.length >= 1, `${slug}: every option list is explicit`);
    assert.ok(!('route' in w), `${slug}: no in-browser route`);
  }
  assert.match(engineWorkflows['unity-robotics'].format, /^Unity project/u);
  assert.match(engineWorkflows['unreal-engine'].format, /^Unreal Engine project/u);
  // One definition per engine (merge of PR 640): a repeated key would silently replace the reviewed plan.
  const source = readFileSync(new URL('../simulators/assets/task-engine-config.js', import.meta.url), 'utf8');
  for (const slug of ['unity-robotics', 'unreal-engine', 'physx']) assert.equal(source.match(new RegExp(`^\\s*'?${slug}'?: \\{`, 'gmu'))?.length, 1, `${slug} is defined once`);
  const dom = new JSDOM(rendered());
  for (const slug of ['unity-robotics', 'unreal-engine']) {
    const button = dom.window.document.querySelector(`[data-task-engine="${slug}"]`);
    assert.ok(button, `${slug} is selectable`);
    const panel = dom.window.document.querySelector(`[data-engine-panel="${slug}"]`);
    assert.match(panel.textContent, /runtime for this task is not connected here/u);
    assert.doesNotMatch(panel.textContent, /Run the task here|recorded task runs/iu);
  }
  dom.window.close();
});
