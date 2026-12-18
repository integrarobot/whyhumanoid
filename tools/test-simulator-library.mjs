import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { simulatorsAtlas, simulatorLanding, simulatorProfile, experimentPaths } from './simulators-view.mjs';
import { simulatorAccess, renderSimulatorLibrary } from './simulator-access-view.mjs';
const atlas = simulatorsAtlas();

test('the G1 planner is visible first, followed by the real Asimov lab and the complete library', () => {
  const { window } = new JSDOM(simulatorLanding(atlas));
  const d = window.document, labs = d.querySelectorAll('[data-locomotion-lab]');
  const g1 = d.querySelector('#workcell-planning');
  assert.equal(g1.tagName, 'SECTION');
  assert.equal(d.querySelectorAll('#workcell-planning').length, 1);
  assert.equal(g1.closest('details'), null, 'The planner is visible without opening a disclosure.');
  assert.ok(g1.querySelector('[data-workcell] [data-wc-canvas]'));
  assert.ok(g1.querySelector('[data-wc-play]'), 'The real planner is embedded on the landing page.');
  assert.equal(g1.querySelector('iframe'),null);
  assert.ok(g1.compareDocumentPosition(d.querySelector('#robot-labs')) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.deepEqual([...d.querySelectorAll('.simulator-jumps a')].slice(0, 2).map(a => a.hash), ['#workcell-planning', '#robot-labs']);
  assert.equal(labs.length, 1);
  assert.ok(d.querySelector('#robot-labs').contains(labs[0]));
  const library = d.querySelector('#engines'), physical = d.querySelector('[data-physical-lab]');
  assert.ok(labs[0].compareDocumentPosition(library) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.ok(library.compareDocumentPosition(physical) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.equal(physical.closest('details').open, false);
  assert.equal(d.querySelectorAll('#task-lab').length, 1);
  assert.ok(d.querySelector('[data-loco-run]') && d.querySelector('[data-loco-viewport]'));
  assert.equal(d.querySelectorAll('[data-legacy-start][disabled]').length, 4, 'Deferred legacy actions cannot be clicked before their handlers are loaded.');
  window.close();
});

test('every simulator has an honest launch mode, explicit prerequisites and a profile action', () => {
  const { window } = new JSDOM(renderSimulatorLibrary(atlas, experimentPaths));
  for (const record of atlas.simulators) {
    const a = simulatorAccess(record, experimentPaths[record.slug]);
    const card = window.document.querySelector(`[data-simulator="${record.slug}"]`);
    const launch = card.querySelector('[data-simulator-launch]');
    assert.ok(launch?.textContent.trim());
    assert.equal(card.dataset.access, a.mode);
    assert.equal(new URL(a.setupUrl).protocol, 'https:');
    assert.ok(card.textContent.includes(a.note));
    assert.equal(card.querySelectorAll('.simulator-requirements li').length, record.requirements.length);
    const profile = new JSDOM(simulatorProfile(record, atlas.reviewedAt));
    assert.ok(profile.window.document.querySelector('[data-simulator-launch]'));
    assert.ok(profile.window.document.getElementById('licence-and-access'));
    if (a.mode === 'external') {
      assert.equal(launch.getAttribute('href'), a.setupUrl);
      assert.equal(launch.target, '_blank');
    } else assert.equal(launch.getAttribute('href'), a.runtime[0]);
    profile.window.close();
  }
  assert.equal(window.document.querySelectorAll('[data-simulator]').length, atlas.simulators.length);
  assert.equal(atlas.simulators.length, 36);
  const added = { rapier: 'dimforge/rapier', lerobot: 'huggingface/lerobot', pythonrobotics: 'AtsushiSakai/PythonRobotics', pinocchio: 'stack-of-tasks/pinocchio', rerun: 'rerun-io/rerun', 'differentialequations-jl': 'SciML/DifferentialEquations.jl', openmodelica: 'OpenModelica/OpenModelica' };
  for (const [slug, repository] of Object.entries(added)) {
    const a = simulatorAccess(atlas.simulators.find((s) => s.slug === slug), experimentPaths[slug]);
    assert.equal(a.mode, ['rapier','pythonrobotics','pinocchio','lerobot','rerun'].includes(slug) ? 'browser' : 'external', slug);
    assert.equal(a.setupUrl, `https://github.com/${repository}`, slug);
  }
  assert.throws(() => simulatorAccess({ ...atlas.simulators[0], slug: 'unreviewed-engine' }), /Missing reviewed/);
  window.close();
});

test('filters and search combine, announce counts, handle no matches and restore all engines', () => {
  const { window } = new JSDOM(renderSimulatorLibrary(atlas, experimentPaths), { runScripts: 'outside-only', url: 'https://whyhumanoid.com/simulators/' });
  window.eval(readFileSync(new URL('../simulators/assets/simulator-library.js', import.meta.url), 'utf8'));
  const d = window.document, shown = () => [...d.querySelectorAll('[data-simulator]')].filter((c) => !c.hidden);
  const search = d.querySelector('[data-library-search]');
  assert.equal(d.querySelector('[data-library-tools]').hidden, false);
  d.querySelector('[data-library-filter="browser"]').click();
  assert.ok(shown().length > 0 && shown().every((c) => c.dataset.access === 'browser'));
  search.value = 'mujoco'; search.dispatchEvent(new window.Event('input'));
  assert.ok(shown().length > 0 && shown().every((c) => c.dataset.access === 'browser' && /mujoco/i.test(c.textContent)));
  search.value = 'no-engine-has-this-name'; search.dispatchEvent(new window.Event('input'));
  assert.equal(shown().length, 0);
  assert.equal(d.querySelector('[data-library-empty]').hidden, false);
  assert.match(d.querySelector('[data-library-count]').textContent, /^0 of /);
  d.querySelector('[data-library-reset]').click();
  assert.equal(shown().length, atlas.simulators.length);
  assert.equal(d.activeElement, search);
  for (const mode of ['recorded', 'external']) {
    d.querySelector(`[data-library-filter="${mode}"]`).click();
    assert.ok(shown().length > 0 && shown().every((c) => c.dataset.access === mode));
  }
  window.close();
});


test('existing physical model and task query URLs open the deferred laboratory without a fragment', () => {
  for (const query of ['physical_engine=bullet', 'physical_model=unitree_h2&physical_task=pickup', 'physical_task=transport']) {
    const { window } = new JSDOM('<details><summary>Physical lab</summary><section id="task-lab"></section></details>', { runScripts: 'outside-only', url: `https://whyhumanoid.com/simulators/?${query}` });
    window.requestAnimationFrame = (fn) => { fn(); return 1; };
    window.HTMLElement.prototype.scrollIntoView = () => {};
    window.eval(readFileSync(new URL('../simulators/assets/simulator-library.js', import.meta.url), 'utf8'));
    assert.equal(window.document.querySelector('details').open, true, query);
    window.close();
  }
});

test('the grasp guide links all twelve projects and distinguishes aggregate from individual speed', () => {
  const dom = new JSDOM(simulatorLanding(atlas), {url: 'https://whyhumanoid.com/simulators/', runScripts: 'outside-only'});
  const doc = dom.window.document;
  const guide = doc.querySelector('#robotics-tools');
  const slugs = [...guide.querySelectorAll('a')].map(a=>a.getAttribute('href')).filter(x=>/^\/simulators\/[a-z-]+\/$/.test(x));
  assert.equal(new Set(slugs).size, 12);
  for (const href of slugs) assert.ok(atlas.simulators.some(s => href === '/simulators/' + s.slug + '/'));
  const box = doc.querySelector('[data-sim-speed]');
  const out = doc.querySelector('[data-sim-speed-result]');
  dom.window.eval(readFileSync(new URL('../simulators/assets/simulator-ecosystem.js', import.meta.url), 'utf8'));
  assert.equal(box.hidden, false);
  assert.match(out.textContent, /430,000×.*14.33×/);
  const set = (rate, dt, count) => {
    Object.assign(box.elements.rate, {value: rate});
    box.elements.dt.value = dt;
    box.elements.count.value = count;
    box.dispatchEvent(new dom.window.Event('input'));
    return out.textContent;
  };
  assert.match(set(2000, 2, 4), /Total 4×.*1×/);
  for (const args of [[1,1,0],[1,1,1.5],['',2,1],[1,-1,1]]) assert.match(set(...args), /Enter a positive/);
  dom.window.close();
});

test('actual Rapier 3D contacts lift the loose cube, lose it on a slippery surface and respond to more force',async()=>{
  const {init,simulate}=await import('../simulators/assets/rapier/physics.js');
  assert.equal(await init(),'0.21.0');
  const normal=simulate();
  assert.equal(normal.frames.length,721);
  assert.ok(normal.held && normal.end>175 && normal.end<181);
  assert.ok(normal.frames.at(-1).contacts.every(n=>Math.abs(n-10)<.2));
  for (const p of [{friction:.08},{mass:2},{offset:75},{force:1}]) {
    const trial=simulate(p);
    assert.ok(!trial.held && trial.end<2,JSON.stringify(p));
  }
  assert.ok(simulate({mass:2,force:25}).held);
  assert.throws(()=>simulate({mass:Infinity}), RangeError);
});

test('the upstream PythonRobotics planner runs in WebAssembly and reports a detour and a blocked route', async()=>{
  const {loadMicroPython}=await import('../simulators/assets/vendor/micropython/micropython.mjs');
  const {presets,solve}=await import('../simulators/assets/pythonrobotics/route.js');
  const mp=await loadMicroPython({heapSize:2*1024*1024,stdout:()=>{}});
  mp.runPython(readFileSync(new URL('../simulators/assets/pythonrobotics/astar.py',import.meta.url),'utf8'));
  const planner=mp.globals.get('solve_lab');
  const [direct,detour,blocked]=presets.map(p=>solve(p,planner));
  assert.equal(direct.metres,18);
  assert.ok(detour.metres>21 && detour.metres<22);
  for(const path of [direct,detour]){
    assert.deepEqual(path.route[0],[3,8]);assert.deepEqual(path.route.at(-1),[21,8]);
    for(const [x,y] of path.route)assert.ok(path.walls.every(([a,b])=>Math.hypot(a-x,b-y)>path.params.radius));
  }
  assert.deepEqual(blocked.route,[]);
  assert.deepEqual(solve({...presets[0],gap:0},planner).route,[]);
});

test('Pinocchio gravity torques agree with the static moments of both links and the load at every pose',async()=>{
  const {createRequire}=await import('node:module');
  const pin=await createRequire(import.meta.url)('../simulators/assets/vendor/pinocchio/pinocchio.js')();
  const {presets,calculate}=await import('../simulators/assets/pinocchio/torque.js');
  const samples=[...presets,{mass:0,shoulder:10,elbow:90},{mass:3,shoulder:90,elbow:120}];
  for(const p of samples){
    const trial=calculate(pin,p);
    assert.equal(trial.frames.length,91);
    for(const {a,b,tau} of trial.frames){
      const elbow=-9.81*(.8*.15+p.mass*.30)*Math.cos(a+b);
      const shoulder=elbow-9.81*(.2+(.8+p.mass)*.4)*Math.cos(a);
      assert.ok(Math.abs(tau[0]-shoulder)<1e-8 && Math.abs(tau[1]-elbow)<1e-8);
    }
  }
});

test('the local grip readers keep the pinned viewer, recording and episode data together', async () => {
  const {createHash}=await import('node:crypto');
  const root=new URL('../',import.meta.url);
  const files=JSON.parse(readFileSync(new URL('ops/simulators/grip-viewers-2026-12-18.json',root))).sha256;
  for(const [path,digest] of Object.entries(files)) {
    assert.equal(createHash('sha256').update(readFileSync(new URL(path,root))).digest('hex'),digest,path);
  }
  const {LeRobotDataset}=await import('../simulators/assets/lerobot/reader.js');
  const base=new URL('simulators/assets/lerobot/',root);
  const dataset=new LeRobotDataset('whyhumanoid/grips',{endpoint:base.href,fetch:async url=>new Response(readFileSync(new URL(url)))});
  const episodes=await dataset.episodes();
  assert.equal(episodes.length,2);
  for(const episode of episodes){
    const frames=await dataset.frames(episode);
    assert.equal(frames.length,91);
    assert.equal(frames.series.action[0].at(-1),180);
    assert.equal(frames.series['observation.state'][0].at(-1).toFixed(2),episode.index===0?'179.53':'-0.07');
  }
});
