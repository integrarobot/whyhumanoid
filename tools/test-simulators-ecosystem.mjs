// Simulators ecosystem: registry validation, preservation of the existing catalogue and the static views.
// Run from the repository root: node --no-warnings --test tools/test-simulators-ecosystem.mjs
// Contract: ops/simulators/ecosystem/README.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { buildEcosystem, loadEcosystemSource, workbenchAdapterIds } from './simulators-ecosystem.mjs';
import { renderChooser, renderLayers, renderPathway, renderRecipes, renderTryALab, pathwayPath } from './simulators-ecosystem-view.mjs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const atlas = JSON.parse(read('data/simulators/atlas.json'));
const source = loadEcosystemSource();
const clone = (v) => structuredClone(v);
const ORIGINAL_ADAPTERS = ['g1', 'asimov', 'physical', 'guided', 'bambot', 'reachy', 'uaibot', 'native', 'forecast', 'calvin', 'ramp', 'newton', 'palletizing'];
const ORIGINAL_SLUGS = ['mujoco', 'newton', 'isaac-sim', 'genesis-world', 'gazebo', 'uaibot', 'bambot', 'reachy-2', 'lucky-engine', 'abb-robotstudio', 'simulink', 'robotic-world-model', 'webots', 'pybullet', 'drake', 'coppeliasim', 'sapien', 'maniskill', 'unity-robotics', 'unreal-engine', 'physx'];

test('the published ecosystem is exactly the validated registry', async () => {
  const ids = await workbenchAdapterIds();
  const built = buildEcosystem(atlas, source, { workbenchIds: ids });
  assert.deepEqual(JSON.parse(JSON.stringify(built)), atlas.ecosystem);
});

test('every original profile, resource and adapter is preserved', async () => {
  const slugs = atlas.simulators.map((s) => s.slug);
  for (const slug of ORIGINAL_SLUGS) assert.ok(slugs.includes(slug), slug);
  assert.deepEqual(atlas.resources.map((r) => r.id).sort(), ['resource_directory', 'resource_pick_and_place']);
  const ids = await workbenchAdapterIds();
  for (const id of ORIGINAL_ADAPTERS) assert.ok(ids.includes(id), id);
  const adapters = atlas.ecosystem.experiences.filter((e) => e.adapterId).map((e) => e.adapterId).sort();
  assert.deepEqual(adapters, [...ids].sort());
});

test('the catalogue has 36 tools, including the seven added on 2026-12-17, each with a role, setup route and pathway', () => {
  const added = {
    rapier: ['Rapier', 'physics-engine'], lerobot: ['LeRobot', 'learning-framework'], pythonrobotics: ['PythonRobotics', 'teaching-tool'],
    pinocchio: ['Pinocchio', 'engineering-toolbox'], rerun: ['Rerun', 'telemetry'],
    'differentialequations-jl': ['DifferentialEquations.jl', 'numerical-solver'], openmodelica: ['OpenModelica', 'engineering-toolbox'],
  };
  assert.equal(atlas.simulators.length, 36);
  assert.equal(new Set(atlas.simulators.map((s) => s.slug)).size, 36);
  assert.equal(source.projects.length, 38, '36 tools and 2 resources');
  assert.equal(Object.keys(source.setupRoutes).length, 36);
  for (const [slug, [name, role]] of Object.entries(added)) {
    const id = `sim_${slug.replaceAll('-', '_')}`;
    const record = atlas.simulators.find((s) => s.slug === slug);
    assert.equal(record?.id, id, slug);
    assert.equal(record.name, name);
    const local = ['rapier','pythonrobotics','pinocchio','lerobot','rerun'].includes(slug);
    assert.deepEqual(record.availability, local ? {mode:'Runs in browser',path:({rerun:'/simulators/rerun/#viewer',lerobot:'/simulators/lerobot/#episodes'})[slug] ?? '/simulators/labs/'+slug+'/'} : { mode: 'Provider access', path: null }, slug);
    if(local) assert.ok(atlas.ecosystem.experiences.some(e=>e.projectIds.includes(id)&&e.routes.some(r=>r.path===record.availability.path&&r.mode==='browser-local')));
    assert.ok(source.projects.find((p) => p.id === id).roles.includes(role), `${slug}: ${role}`);
    assert.ok(source.workflows.some((w) => w.nextOutside?.includes(id)), `${slug}: pathway`);
    const setup = atlas.ecosystem.experiences.find((e) => e.id === `setup-${slug}`);
    assert.equal(setup?.routes[0].support, 'documented', slug);
    assert.ok(!setup.routes.some((r) => ['browser-local', 'recorded-output'].includes(r.mode)), `${slug}: setup is separate from local trials`);
  }
});

test('the validator rejects invented links, orphans and false labels', async () => {
  const ids = await workbenchAdapterIds();
  const run = (mutate) => { const s = clone(source); mutate(s); return () => buildEcosystem(atlas, s, { workbenchIds: ids }); };
  assert.throws(run((s) => { s.experiences[0].routes[0].path = '/simulators/no-such-page/'; }), /unpublished pages/);
  assert.throws(run((s) => { s.experiences[0].routes[0].path = '/simulators/#no-such-anchor'; }), /has no #no-such-anchor/);
  assert.throws(run((s) => { s.experiences[0].routes[0].url = 'http://example.com/'; }), /exactly one of path or url/);
  assert.throws(run((s) => { s.relations[0].to = 'sim_unknown'; }), /unknown endpoint/);
  assert.throws(run((s) => { s.projects.pop(); }), /no ecosystem role/);
  assert.throws(run((s) => { s.experiences = s.experiences.filter((e) => e.adapterId !== 'newton'); s.workflows.forEach((w) => { w.steps = w.steps.filter((x) => x.experienceId !== 'newton-cloth'); }); }), /adapter newton|unknown/);
  assert.throws(run((s) => { const r = s.recipes.find((x) => x.status === 'not-executed'); r.testedAt = '2026-12-16'; }), /no test date/);
  assert.throws(run((s) => { const e = s.experiences.find((x) => x.routes.every((r) => r.mode === 'recorded-output')); e.title = `Live ${e.title}`; }), /recorded output titled live/);
  assert.throws(run((s) => { s.workflows = s.workflows.filter((w) => w.goal !== 'aerial'); }), /goal aerial has no pathway/);
});

test('recorded and not-executed work is never presented as a live or tested run', () => {
  for (const r of atlas.ecosystem.recipes) {
    if (r.status === 'not-executed') assert.ok(r.blocker && r.testedAt === null, r.id);
    else assert.ok(r.observed && r.testedAt, r.id);
  }
  const lab = atlas.ecosystem.experiences.find((e) => e.adapterId === 'manipulation');
  assert.ok(lab.routes.every((r) => ['recorded-output', 'local-install'].includes(r.mode)) && !lab.routes.some((r) => r.mode === 'browser-local'));
  assert.doesNotMatch(lab.title, /live/i);
  for (const file of ['simulators/assets/robosuite/lift-runs.json', 'simulators/assets/maniskill/pickcube-runs.json']) {
    const data = JSON.parse(read(file));
    assert.ok(data.producer.version && data.runs.length === 6, file);
    for (const run of data.runs) {
      assert.equal(run.succeeded, run.successStep !== null);
      assert.equal(run.successAtEnd, run.frames.at(-1).success);
      assert.equal(run.successFrames, run.frames.filter((f) => f.success).length);
    }
  }
});

test('the chooser lists every experience without JavaScript and ranks nothing', () => {
  const d = new JSDOM(renderChooser(atlas.ecosystem, atlas)).window.document;
  const items = [...d.querySelectorAll('[data-chooser-item]')];
  assert.equal(items.length, atlas.ecosystem.experiences.length);
  for (const item of items) assert.doesNotThrow(() => JSON.parse(item.getAttribute('data-chooser-item')));
  assert.match(d.body.textContent, /There is no score/);
  assert.doesNotMatch(d.body.textContent, /\b(ranked|best simulator|winner|top pick)\b/i);
});

test('pathways, recipes, layers and the lab list link only to real routes', () => {
  const html = [renderTryALab(atlas.ecosystem, atlas), renderRecipes(atlas.ecosystem, atlas), renderLayers(atlas.ecosystem, atlas),
    ...atlas.ecosystem.workflows.map((w) => renderPathway(atlas.ecosystem, atlas, w))].join('\n');
  const d = new JSDOM(html).window.document;
  for (const a of d.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href');
    if (/^https:\/\//.test(href) || href.startsWith('#')) continue;
    const url = new URL(href, 'https://whyhumanoid.com');
    assert.ok(url.pathname.endsWith('/') || /\.(json|py|glb|zip|txt)$/.test(url.pathname), href);
    if (url.pathname.endsWith('/')) assert.doesNotThrow(() => read(`${url.pathname.slice(1)}index.html`), href);
  }
  for (const w of atlas.ecosystem.workflows) assert.doesNotThrow(() => read(`${pathwayPath(w.id).slice(1)}index.html`), w.id);
});

test('unresolved input links are recorded, not invented', () => {
  assert.deepEqual(atlas.ecosystem.inputLinks.unresolved, [1, 2, 6]);
  assert.deepEqual(atlas.ecosystem.inputLinks.ambiguous, [4]);
});

test('G1 stays before Asimov on the landing page', () => {
  const html = read('simulators/index.html');
  const g1 = html.indexOf('data-workbench-adapter="g1"') >= 0 ? html.indexOf('data-workbench-adapter="g1"') : html.indexOf('G1');
  const asimov = html.indexOf('Asimov');
  assert.ok(g1 >= 0 && asimov > g1);
});
