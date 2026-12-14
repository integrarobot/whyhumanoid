// Reviewed launch routes are a presentation layer; catalogue identities and source facts stay in the atlas.
const escape = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
const access = {
  mujoco: ['Browser physics', 'Run articulated robot tasks, change the load and inspect measured contacts.', 'code', 'Official MuJoCo setup', 'The lab computes new physics here. The full MuJoCo package and robot models are available separately.'],
  pybullet: ['Bullet browser physics', 'Try real Bullet dynamics with a physical robot and object. Python PyBullet is a separate runtime.', 'project', 'Official PyBullet examples', 'The live lab uses Bullet through Ammo/WASM. The earlier PyBullet task runs are explicitly labelled recordings.'],
  uaibot: ['Browser kinematics', 'Move a two-joint arm toward a target and test what happens beyond its reach.', 'quick', 'Official UAIbotJS quickstart', 'Runs UAIbotJS kinematics here; forces and contact dynamics are outside this experiment.'],
  bambot: ['Browser via MuJoCo', 'Change wheel commands and drive a small robot using its source joint geometry.', 'site', 'Official BamBot scenes', 'The local experiment uses MuJoCo and an idealised model adapted from the BamBot URDF.'],
  'reachy-2': ['Browser via MuJoCo', 'Set a neck target and measure the official Reachy 2 model’s response.', 'container', 'Official Reachy 2 setup', 'The local neck experiment runs in MuJoCo. The provider’s full simulation uses a separate container.'],
  'robotic-world-model': ['Browser prediction', 'Change a quadruped’s velocity command and calculate a new eight-step forecast.', 'rwm-lite', 'Official model and setup', 'Runs the published RWM-U Lite model for ANYmal D. It predicts states rather than integrating a contact-physics model.'],
  newton: ['Recorded CPU output', 'Replay a block’s drop and slide, compare four friction conditions and inspect engine output.', 'install', 'Install Newton', 'The interactive replay is recorded Newton output. New parameters require your own native Newton run.'],
  'genesis-world': ['Recorded CPU output', 'Inspect a native Genesis ramp experiment and compare recorded friction settings.', 'install', 'Install Genesis World', 'The replay shows genuine CPU output. Install Genesis to calculate new experiments.'],
  gazebo: ['Recorded DART output', 'Scrub a native Gazebo ramp run and inspect how friction changes displacement.', 'install', 'Install Gazebo', 'The replay shows Gazebo with DART. Install the native simulator to change the experiment.'],
  'isaac-sim': ['Official environment', 'Build USD robot worlds with physics, rendered sensors and robot-control workflows.', 'req', 'Open Isaac Sim setup', 'Requires a supported installation and GPU. Check NVIDIA’s hardware requirements and applicable access terms before starting.', 'https://docs.isaacsim.omniverse.nvidia.com/latest/installation/index.html'],
  'lucky-engine': ['Install to run', 'Build scenes in Lucky Editor and run robot physics in the native application.', 'download', 'Get Lucky Engine', 'The provider currently offers an Ubuntu application. Check its GPU requirements and EULA.'],
  'abb-robotstudio': ['Provider account', 'Program and inspect ABB industrial robot cells in the provider’s environment.', 'cloud', 'Open RobotStudio Cloud access', 'The provider controls account and licence access. This is an ABB industrial-robot workflow, rather than a walking-humanoid lab.'],
  simulink: ['Provider account', 'Build dynamic-system models and test controller behaviour with Simulink.', 'online', 'Open Simulink Online access', 'Sign in with a MathWorks account and the required product access. Robotics models may require additional toolboxes.', 'https://matlab.mathworks.com/'],
  webots: ['Official environment', 'Explore robot worlds, device controllers and the provider’s cloud examples.', 'cloud', 'Explore Webots cloud', 'Cloud simulations depend on an available provider server. Install Webots locally when a cloud session is unavailable.', 'https://webots.cloud/simulation'],
  drake: ['Install to run', 'Study multibody dynamics, planning and control using the official Python tutorials.', 'installation', 'Install Drake', 'Install the supported Python/C++ package, then run the official Jupyter examples.'],
  coppeliasim: ['Install to run', 'Open robot scenes and control joints using scripts or a remote API.', 'licensing', 'Get CoppeliaSim', 'Choose the licence that applies to your use, install the simulator, then open a supplied example scene.', 'https://www.coppeliarobotics.com/'],
  sapien: ['Install to run', 'Create articulated robots and inspect drives, materials and contact physics.', 'installation', 'Open SAPIEN setup', 'Requires a supported native Python environment. Check the release-specific rendering and GPU requirements.'],
  maniskill: ['Install to run', 'Run manipulation tasks with defined observations, actions and episode outcomes.', 'project', 'Open ManiSkill quickstart', 'Install ManiSkill and its rendering dependencies, then run a supplied demo. Assets have separate terms.', 'https://maniskill.readthedocs.io/en/latest/user_guide/getting_started/quickstart.html'],
  'unity-robotics': ['Engine setup', 'Import robots, connect ROS and build robot simulation scenes in Unity.', 'provider', 'Open Unity robotics setup', 'Requires a compatible Unity installation and the packages specified by the official robotics project.'],
  'unreal-engine': ['Engine setup', 'Build rendered robot environments with an engine and robotics integration.', 'provider', 'Open Unreal Engine setup', 'Install Unreal Engine through the official setup guide. Robotics simulation also needs an appropriate robot integration and assets.', 'https://dev.epicgames.com/documentation/en-us/unreal-engine/installing-unreal-engine'],
  physx: ['SDK setup', 'Develop rigid-body and articulation simulations with NVIDIA’s physics SDK.', 'provider', 'Open PhysX SDK access', 'PhysX is an SDK. Use the official implementation and examples in a compatible development environment.'],
};

export function simulatorAccess(record, runtime) {
  const entry = access[record.slug];
  if (!entry) throw new Error(`Missing reviewed simulator access: ${record.slug}`);
  const [label, description, sourceId, setupLabel, note, override] = entry;
  const source = record.sources.find((s) => s.id === sourceId);
  if (!source) throw new Error(`Missing access source: ${record.slug}/${sourceId}`);
  const setupUrl = override ?? source.url;
  if (new URL(setupUrl).protocol !== 'https:') throw new Error(`Invalid official access URL: ${record.slug}`);
  const mode = runtime ? ['newton', 'genesis-world', 'gazebo'].includes(record.slug) ? 'recorded' : 'browser' : 'external';
  return { mode, label, description, setupLabel, setupUrl, note, runtime };
}

export function renderSimulatorAccess(record, runtime, { expanded = false } = {}) {
  const a = simulatorAccess(record, runtime);
  const external = `<a class="simulator-official" href="${escape(a.setupUrl)}" target="_blank" rel="noopener noreferrer">${escape(a.setupLabel)} <span aria-label="opens in a new tab">↗</span></a>`;
  const launch = runtime ? `<a class="simulator-launch" data-simulator-launch href="${escape(runtime[0])}">${escape(runtime[1])} <span aria-hidden="true">→</span></a>` : external.replace('class="simulator-official"', 'class="simulator-launch" data-simulator-launch');
  return `<div class="simulator-access"><p class="simulator-launch-row">${launch}</p><p class="simulator-access-note">${escape(a.note)}</p><details class="simulator-requirements"${expanded ? ' open' : ''}><summary>Before you start</summary><ul>${record.requirements.map((r) => `<li>${escape(r.text)}</li>`).join('')}</ul>${runtime ? `<p>${external}</p>` : ''}<p><a href="/simulators/${escape(record.slug)}/#licence-and-access">Licence and access details</a></p></details></div>`;
}

export function renderSimulatorLibrary(atlas, runtimes) {
  const order = { browser: 0, recorded: 1, external: 2 };
  const entries = atlas.simulators.map((record) => ({ record, a: simulatorAccess(record, runtimes[record.slug]) })).sort((x, y) => order[x.a.mode] - order[y.a.mode]);
  const filters = [['all', 'All simulators'], ['browser', 'Try here'], ['recorded', 'Recorded experiments'], ['external', 'Official setup']];
  return `<section id="engines" class="library simulator-library" aria-labelledby="library-title"><header><p class="eyebrow">Explore the simulators</p><h2 id="library-title">Choose your next experiment</h2><p>Try a working browser lab, inspect a recorded experiment or open the official environment. Check the access label before you start.</p></header>
<div class="simulator-library-tools" data-library-tools hidden><div class="simulator-filters" role="group" aria-label="Filter simulators by access">${filters.map(([id, name]) => `<button type="button" data-library-filter="${id}" aria-pressed="${id === 'all'}" aria-controls="engine-grid">${name} <span>${id === 'all' ? entries.length : entries.filter((e) => e.a.mode === id).length}</span></button>`).join('')}</div><label class="simulator-search" for="simulator-search">Find a simulator<input id="simulator-search" type="search" placeholder="Name, task or engine…" data-library-search></label></div>
<p class="simulator-library-count" data-library-count role="status" aria-live="polite">${entries.length} simulators · ${entries.filter((e) => e.a.mode === 'browser').length} browser labs · ${entries.filter((e) => e.a.mode === 'recorded').length} recorded experiments · ${entries.filter((e) => e.a.mode === 'external').length} official setup routes</p>
<div id="engine-grid" class="engine-grid">${entries.map(({ record, a }) => `<article class="engine" data-simulator="${escape(record.slug)}" data-access="${a.mode}"><p class="mode simulator-access-label">${escape(a.label)}</p><h3><a href="/simulators/${escape(record.slug)}/">${escape(record.name)}</a></h3><p class="simulator-description">${escape(a.description)}</p>${renderSimulatorAccess(record, a.runtime)}<p class="simulator-profile-link"><a href="/simulators/${escape(record.slug)}/">Full profile and sources</a></p></article>`).join('\n')}</div><div class="simulator-empty" data-library-empty hidden><p>No simulators match these filters.</p><button type="button" data-library-reset>Show all simulators</button></div><noscript><p>All simulator profiles and access links are shown above. Enable JavaScript for search and filters.</p></noscript></section>`;
}
