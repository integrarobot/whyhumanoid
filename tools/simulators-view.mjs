import { readFileSync } from "node:fs";
import { renderStaticResults } from './humanoid-skills-view.mjs';
import { robotLabs } from './robot-labs-view.mjs';
import { simulatorAccess, renderSimulatorAccess, renderSimulatorLibrary } from './simulator-access-view.mjs';
import { simulatorBuilderEntry } from './simulator-builder-view.mjs';
import { renderTaskEngineButtons, renderTaskEngineDescription } from './task-engine-view.mjs';
import { renderBuildYourOwn, renderChooser, renderContinue, renderEcosystemNav, renderProfileEcosystem, renderTryALab } from './simulators-ecosystem-view.mjs';
import { editorial, labIdForPage, pageIntro, renderHero, renderHowItWorks, renderLabGuide, renderLabQuick, renderProfileUse, renderUses } from './simulators-editorial.mjs';
import { workbenchProfiles } from '../simulators/assets/simulator-workbench-profiles.js';
import { challengeFor, challengeHead, renderChallengeIndex, renderChallengeSection } from './challenges-view.mjs';

const editorialFor = (atlas) => editorial({ atlas, profiles: workbenchProfiles });

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const escape = (value) => String(value).replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

export function simulatorsAtlas() {
  const atlas = JSON.parse(read("data/simulators/atlas.json"));
  const unique = new Set();
  if (atlas.schemaVersion !== 1 || !Array.isArray(atlas.simulators) || !atlas.simulators.length) {
    throw new Error("Invalid simulator atlas.");
  }
  for (const simulator of atlas.simulators) {
    if (!/^sim_[a-z0-9_]+$/.test(simulator.id) || !/^[a-z0-9-]+$/.test(simulator.slug)
        || unique.has(simulator.id) || unique.has(simulator.slug) || !simulator.providers?.length) {
      throw new Error(`Invalid simulator identity: ${simulator.id}`);
    }
    unique.add(simulator.id);
    unique.add(simulator.slug);
    const sources = new Set();
    for (const { id, url, locator } of simulator.sources) {
      if (sources.has(id) || new URL(url).protocol !== "https:" || !locator) {
        throw new Error(`Invalid source ${simulator.id}: ${id}`);
      }
      sources.add(id);
    }
    for (const fact of [simulator.functioning, ...simulator.capabilities,
      ...simulator.limitations, ...simulator.requirements, ...simulator.licence]) {
      if (!fact.text || !fact.sourceIds?.length || fact.sourceIds.some((id) => !sources.has(id))) {
        throw new Error(`Unreferenced fact in ${simulator.id}.`);
      }
    }
  }
  return atlas;
}

export const versionedSimulatorReviews = () => JSON.parse(read("data/simulators/versioned-reviews.json"));

export const simulatorPath = (slug) => `/simulators/${slug}/`;
export const experimentPaths = {
  rerun: ["/simulators/rerun/#viewer", "Replay two grips in Rerun", "Local viewer · recorded data"],
  lerobot: ["/simulators/lerobot/#episodes", "Compare LeRobot episodes", "Local reader · recorded data"],
  pinocchio: ["/simulators/labs/pinocchio/", "Run the arm torque test", "Runs in your browser"],
  pythonrobotics: ["/simulators/labs/pythonrobotics/", "Run the PythonRobotics route planner", "Runs in your browser"],
  rapier: ["/simulators/labs/rapier/", "Run the Rapier grip test", "Runs in your browser"],
  mujoco: ["/simulators/#task-lab", "Run the MuJoCo task lab", "Runs in your browser"],
  pybullet: ["/simulators/?physical_engine=bullet#task-lab", "Run the Bullet physical lab", "Bullet / Ammo computes in your browser; PyBullet recordings are separate"],
  newton: ["/simulators/#newton", "Inspect Newton CPU output", "Recorded CPU run"],
  "genesis-world": ["/simulators/labs/native/?engine=genesis", "Inspect the Genesis ramp", "Recorded CPU run"],
  gazebo: ["/simulators/labs/native/?engine=gazebo", "Inspect the Gazebo ramp", "Recorded DART run"],
  uaibot: ["/simulators/labs/uaibot/", "Run the UAIbot kinematics lab", "Runs in your browser"],
  bambot: ["/simulators/labs/bambot/", "Run the BamBot drive lab", "Runs in your browser"],
  "robotic-world-model": ["/simulators/labs/rwm-lite/", "Run the RWM-U Lite forecast", "Runs in your browser"],
  "reachy-2": ["/simulators/labs/reachy/", "Run the official Reachy 2 model", "Runs in your browser via MuJoCo"],
  robosuite: ["/simulators/labs/manipulation-runs/?producer=robosuite", "Replay robosuite Lift runs", "Recorded CPU run"],
  maniskill: ["/simulators/labs/manipulation-runs/?producer=maniskill", "Replay ManiSkill PickCube runs", "Recorded CPU run"],
};

export const movedSoftware = new Map([
  ["/software/isaac-sim/", "/simulators/isaac-sim/"],
  ["/software/genesis/", "/simulators/genesis-world/"],
  ["/software/gazebo/", "/simulators/gazebo/"],
  ["/software/compare/isaac-sim-vs-genesis/", "/simulators/compare/isaac-sim-vs-genesis/"],
]);

const sections = [
  ["Capabilities", "capabilities"], ["Runtime requirements", "requirements"],
  ["Limits", "limitations"], ["Licence and access", "licence"],
];

export function simulatorProfile(record, reviewedAt, atlas = null) {
  const sources = new Map(record.sources.map((source, index) => [source.id, index + 1]));
  const fact = ({ text, sourceIds }) => `${escape(text)} ${sourceIds.map((id) =>
    `<a href="#source-${sources.get(id)}" aria-label="Source ${sources.get(id)}">[${sources.get(id)}]</a>`).join(" ")}`;
  return `<article class="entity simulator-profile">
<p class="kicker">${escape(record.type)}</p><h1>${escape(record.name)}</h1>
<p class="meta">${escape(record.providers.join(" · "))} · Sources reviewed ${escape(record.reviewedAt ?? reviewedAt)}</p>
<p class="lede">${fact(record.functioning)}</p>
${atlas ? renderProfileUse(editorialFor(atlas), record.slug) : ''}
${renderSimulatorAccess(record, experimentPaths[record.slug], { expanded: true })}
${record.slug === "robotic-world-model" ? learnedRun() :
  ["rerun", "lerobot"].includes(record.slug) ? read("tools/simulators/" + record.slug + "-viewer.html") :
  ["openmodelica", "differentialequations-jl"].includes(record.slug) ? read("tools/simulators/grip-response.html") : ""}
${atlas?.ecosystem ? renderProfileEcosystem(atlas.ecosystem, atlas, record) : ""}
${sections.map(([heading, field]) => `<section id="${heading.toLowerCase().replaceAll(' ', '-')}"><h2>${heading}</h2><ul>${record[field].map((value) =>
    `<li>${fact(value)}</li>`).join("")}</ul></section>`).join("\n")}
<section><h2>Official sources</h2><ol>${record.sources.map(({ title, url, locator }, index) =>
    `<li id="source-${index + 1}"><a href="${escape(url)}">${escape(title)}</a> · ${escape(locator)}</li>`).join("")}</ol></section>
<p><a href="/simulators/#robotics-tools">Diagnose a failed grasp with 12 tools</a> · <a href="/simulators/#engines">Back to the simulator library</a> · <a href="/simulators/#comparison">See the contact experiment</a></p>
</article>`;
}

export function simulatorLanding(atlas, { explorer = '' } = {}) {
  const ed = editorialFor(atlas);
  const prototype = read("tools/simulators/landing.html");
  const hero = /<main class="page">([\s\S]*?)<\/main>/.exec(prototype)?.[1];
  if (!hero) throw new Error("Simulators landing source has no main element.");
  // Fail the build if a new catalogue engine has no reviewed way to try or set it up.
  for (const record of atlas.simulators) simulatorAccess(record, experimentPaths[record.slug]);
  const taskLab = read('tools/simulators/task-lab.html').replace('id="task-lab"', 'id="guided-task-lab"')
    .replace(/<div data-task-engine-buttons[^>]*><\/div>/, `<div data-task-engine-buttons class="task-engine-buttons" role="group" aria-label="Simulator">${renderTaskEngineButtons(atlas)}</div>`)
    .replace('<p data-task-error', `<div class="task-native" data-task-native hidden><label for="task-native-preset">Recorded PyBullet test</label><select id="task-native-preset" data-task-native-preset><optgroup label="Pull a wheeled suitcase"><option value="transport-default">Standard load · 2 kg / 90 N</option><option value="transport-heavy-weak">Heavy load · 12 kg / 30 N</option></optgroup><optgroup label="Pick up from the floor"><option value="pickup-default">Standard load · 2 kg / 90 N</option><option value="pickup-heavy-weak">Heavy load · 12 kg / 30 N</option></optgroup></select><p>Replay an actual native CPU run. Loading a preset replaces the scene settings with those used in that recording. Edited settings require a new native run.</p><button type="button" data-task-native-load class="primary">Load and replay PyBullet test</button><p data-task-native-status role="status">Four recorded tests are available.</p></div><p data-task-error`);
  const library = renderSimulatorLibrary(atlas, experimentPaths);
  if (!taskLab.includes('data-task-engine="mujoco"')) throw new Error('Task laboratory is missing.');
  const physical = /<main>([\s\S]*?)<\/main>/.exec(read('tools/simulators/physical.html'))?.[1]?.replace('id="physical-lab"', 'id="task-lab"');
  if (!physical?.includes('data-physical-lab')) throw new Error('The articulated physical laboratory is missing.');
  const featured = /<section class="locomotion-lab"[\s\S]*?<\/section>/.exec(read('tools/simulators/asimov-1.html'))?.[0];
  if (!featured) throw new Error('The featured Asimov laboratory is missing.');
  const workcell = /<main>([\s\S]*?)<\/main>/.exec(read('tools/simulators/humanoid-workcell.html'))?.[1]?.replace('<h1>', '<h2>').replace('</h1>', '</h2>');
  if (!workcell?.includes('data-workcell')) throw new Error('The inline G1 planner is missing.');
  const extraRobots = robotLabs().experiments.filter((lab) => lab.id !== 'asimov-1').map((lab) => `<p><a href="${escape(lab.path)}">${escape(lab.name)}</a> · ${escape(lab.description)}</p>`).join('');
  const oldExperiments = hero.slice(hero.indexOf('<section id="humanoid"')).replace(/<section id="engines"[\s\S]*?<\/section>/, '')
    .replace('<section id="method"', '</details>\n<section id="method"')
    .replace(/(<button id="(?:humanoid-run|humanoid-compare|run|load-newton)"[^>]*)(>)/g, '$1 data-legacy-start disabled$2')
    .replace(/(<section id="(humanoid|experiment|newton)"[\s\S]*?)(<\/section>)/g, (all, open, id, close) => `${open}${atlas.ecosystem ? renderContinue(atlas.ecosystem, [{ humanoid: 'calvin', experiment: 'ramp', newton: 'newton' }[id]], { heading: 'h3' }) : ''}${close}\n${renderLabGuide(ed, { humanoid: 'calvin', experiment: 'ramp', newton: 'newton' }[id], { heading: 'h3' })}`);
  const content = `<div class="page simulators-lab">
<header class="hero simulator-hero"><div><p class="eyebrow kicker">Simulators <span class="badge">Free</span></p><h1>Robotics simulation lab</h1><p>${renderHero(ed, atlas.simulators.length)}</p></div></header>
<nav class="simulator-jumps" aria-label="Simulation sections"><a href="#workcell-planning">Unitree G1 workcell</a><a href="#robot-labs">Asimov walking lab</a><a href="#challenges">Challenges</a><a href="#skills-lab">G1 skills lab</a><a href="#create-your-own">Create your own</a><a href="#engines">All ${atlas.simulators.length} simulation tools</a><a href="#robotics-tools">12 tools for a grasp</a><a href="#how-it-works">How it works</a><a href="#business-uses">For companies</a><a href="#guide-g1">G1 guide</a>${atlas.ecosystem ? '<a href="#find-your-setup">Find your setup</a>' : ''}<a href="#task-lab">MuJoCo &amp; Bullet tasks</a></nav>
<section id="workcell-planning" class="featured-lab" aria-label="Unitree G1 workcell planner"><header class="featured-lab-heading"><h2>Unitree G1 workcell planner</h2></header>
${workcell}
${renderLabGuide(ed, 'g1', { heading: 'h3' })}
${atlas.ecosystem ? renderContinue(atlas.ecosystem, ['g1-workcell'], { heading: 'h3' }) : ''}
</section>
${atlas.ecosystem ? renderEcosystemNav(atlas.ecosystem, atlas) : ''}
<section id="robot-labs" class="featured-lab" aria-labelledby="featured-lab-title"><header class="featured-lab-heading"><div><p class="eyebrow">02 / Walking lab · Menlo Research source model</p><h2 id="featured-lab-title">Make Asimov walk</h2>${renderLabQuick(ed, 'asimov')}</div><p class="featured-mode">MuJoCo · live physics<br><span>No account or installation</span></p></header>
${featured}
<p class="featured-footnote">The model loads automatically (about 45 MB); physics starts when you press Run. Requires JavaScript and WebGL. This research experiment does not validate real robot performance. <a href="/simulators/labs/asimov-1/#experiment-method">Method and limits</a> · <a href="/simulators/labs/asimov-1/#source-guide">Models, policies and licences</a> · <a href="/simulators/labs/asimov-1/">Open the dedicated lab</a></p>${renderLabGuide(ed, 'asimov', { heading: 'h3' })}${extraRobots}${atlas.ecosystem ? renderContinue(atlas.ecosystem, ['asimov'], { heading: 'h3' }) : ''}</section>
${renderChallengeIndex()}
<section id="skills-lab" class="featured-lab" aria-labelledby="skills-lab-title"><header class="featured-lab-heading"><div><p class="eyebrow">03 / Skills lab · Unitree G1 with a free box</p><h2 id="skills-lab-title">Pick up, carry and deliver</h2></div><p class="featured-mode">MuJoCo · live physics<br><span>Recorded comparison first</span></p></header>
<p>The same published G1 policy lifts the box in all five recorded starting positions, yet the box does not always arrive upright inside the target zone, and across 100 seeded starts the pickup itself failed in 7. Watch two recorded runs on one clock, then compute your own: change the box position, mass and friction, set the target, run a seeded batch of up to 100 runs or a push test, and export every run. Pickup and delivery are scored separately at every 1 ms step.</p>
<p><a href="/simulators/labs/humanoid-skills/">Open the Humanoid Skills Lab</a> · <a href="/simulators/labs/humanoid-skills/#recorded-results">Recorded results, readable without JavaScript</a></p></section>
${simulatorBuilderEntry()}
${read("tools/simulators/robotics-tools.html")}
${atlas.ecosystem ? renderBuildYourOwn(atlas.ecosystem) + renderHowItWorks(ed) + renderUses(ed) + renderTryALab(atlas.ecosystem, atlas) + renderChooser(atlas.ecosystem, atlas) : ''}
<section class="method" id="deployment-labs" aria-labelledby="deployment-labs-title"><p class="eyebrow">From deployments to exercises</p><h2 id="deployment-labs-title">What slows down palletizing?</h2><p>Change how quickly a humanoid stacks boxes and how quickly a mobile robot removes pallets. See which step limits pallets reaching dispatch in an illustrative two-minute shift with invented timings.</p><p><a href="/simulators/labs/palletizing-flow/">Run the palletizing flow lab</a> · <a href="/deployments/ubtech-cruzr-s2-loxxess-bor-2026/">Read the pilot in Bor</a></p></section>
${library}
<section class="more-labs" aria-labelledby="more-labs-title"><p class="eyebrow">Keep experimenting</p><h2 id="more-labs-title">More whyhumanoid labs</h2><p>Open the experiment you want to use. Each lab describes what it calculates.</p>
<details class="secondary-labs" data-physical-details><summary>MuJoCo &amp; Bullet · physical robot laboratory</summary>${physical}${renderLabGuide(ed, 'physical', { heading: 'h3' })}</details>
<details class="secondary-labs"><summary>Earlier guided task demo · object physics and recorded PyBullet runs</summary><p>The illustrated robot follows a prescribed path. This earlier demo does not calculate the selected robot's body dynamics.</p>${taskLab}${renderTaskEngineDescription(atlas)}${renderLabGuide(ed, 'guided', { heading: 'h3' })}</details>
<details class="secondary-labs" id="more-experiments"><summary>Contact and perturbation experiments · live physics and labelled recordings</summary><p data-legacy-loading role="status">Preparing the additional experiments…</p>
${oldExperiments}</section>
`.replaceAll('./assets/', '/simulators/assets/')
    .replaceAll('./native/', '/simulators/labs/native/').replace(/[ \t]+\n/g, '\n').trim();
  return `${content}
<section class="method" id="physical-calibration"><h2>Calibrate simulation against physical tests</h2><p><a href="/benchmarks/robobuilder/">RoboBuilder: the same robot in simulation and on a real course</a> shows why a simulated pass needs physical checking, and how failure videos can guide simulator corrections and robot redesigns. Read the protocol, separate test conditions and paired-data limits.</p><p>This is a documented co-design evaluation, separate from the engines and interactive labs above.</p></section>
<section class="method"><h2>More simulation resources</h2><p><a href="/simulators/compare/isaac-sim-vs-genesis/">Isaac Sim vs Genesis World</a> · ${(atlas.resources ?? []).map(({ url, name }) => `<a href="${escape(url)}">${escape(name)}</a>`).join(" · ")}</p></section>
${explorer.replace('<div class="rme-body">', `${pageIntro(ed, 'explorer')}<div class="rme-body">`)}
</div>`;
}

export function simulatorLabPage(name) {
  const prototype = read(`tools/simulators/${name}.html`);
  const [, title] = prototype.match(/<title>([^<]+)<\/title>/) ?? [];
  const [, description] = prototype.match(/<meta name="description" content="([^"]+)">/) ?? [];
  const [, body] = prototype.match(/<main>([\s\S]*?)<\/main>/) ?? [];
  if (!title || !description || !body) throw new Error(`Invalid ${name} lab page.`);
  const head = prototype.match(/<(?:link rel="stylesheet"[^>]+>|script [^>]+><\/script>)/g)?.join("\n") ?? "";
  const ed = editorial();
  const id = labIdForPage(workbenchProfiles, name);
  // The quick start sits just above the working interface; the full guide follows it. The G1 page keeps its first
  // screen for the planner, so its guide is below only.
  const marker = labQuickMarkers[name];
  let main = body.trim();
  if (marker) {
    if (main.split(marker).length !== 2) throw new Error(`Lab ${name}: quick-start marker not found once.`);
    main = main.replace(marker, `${renderLabQuick(ed, id)}\n${marker}`);
  }
  if (name === 'humanoid-skills') {
    const marker = '<!-- hsl:static-results -->';
    if (main.split(marker).length !== 2) throw new Error('Lab humanoid-skills: static results marker not found once.');
    main = main.replace(marker, renderStaticResults());
  }
  // Robotics challenges (WH-CHALLENGES-20261228): the static section closes the lab root, so the workbench moves it
  // into its own Challenge tab; without JavaScript it reads as plain instructions after the lab.
  const challenge = challengeFor(name);
  if (challenge) main = closeSection(main, labQuickMarkers[name], renderChallengeSection(name));
  return { title, description, head: head + challengeHead(name), body: `<div class="simulator-workbench simulator-${name}">${main}\n${renderLabGuide(ed, id, challenge ? { challenge } : {})}</div>` };
}
/** Inserts html just before the closing tag of the section that opens at marker. */
function closeSection(html, marker, insert) {
  const start = html.indexOf(marker);
  if (start < 0 || html.indexOf(marker, start + 1) >= 0) throw new Error('Challenge: lab root marker not found once.');
  const tags = /<section\b|<\/section>/g;
  tags.lastIndex = start;
  let depth = 0, m;
  while ((m = tags.exec(html))) {
    depth += m[0] === '</section>' ? -1 : 1;
    if (depth === 0) return html.slice(0, m.index) + insert + '\n' + html.slice(m.index);
  }
  throw new Error('Challenge: lab root is not closed.');
}
const labQuickMarkers = {
  pinocchio: '<section class="bl-lab"',
  pythonrobotics: '<section class="bl-lab"',
  rapier: '<section class="bl-lab"',
  'asimov-1': '<section class="locomotion-lab"', 'humanoid-skills': '<section class="hsl" data-skills-lab', uaibot: '<div class="workbench">', bambot: '<div class="workbench">', reachy: '<div class="workbench">',
  native: '<section class="lab"', 'manipulation-runs': '<section class="lab"', 'rwm-lite': '<section class="panel forecast-panel"', 'palletizing-flow': '<section data-palletizing-lab',
};

const legacySimulatorNames = new Map([
  ["NVIDIA Isaac Sim", "https://developer.nvidia.com/isaac/sim"],
  ["Genesis", "https://genesis-embodied-ai.github.io/"],
  ["Newton", "https://github.com/newton-physics/newton"],
  ["NVIDIA Newton", "https://newton-physics.github.io/newton/stable/guide/overview.html"],
  ["Reachy Pollen Robotics", "https://hub.docker.com/r/pollenrobotics/reachy2"],
  ["Reachy", "https://hub.docker.com/r/pollenrobotics/reachy2"],
  ["Robot Simulators", "https://github.com/knmcguire/best-of-robot-simulators"],
  ["Legge Robotics", "https://github.com/leggedrobotics/robotic_world_model"],
  ["Bambot", "https://bambot.org/"],
  ["Gazebo", "https://gazebosim.org/"],
  ["ABB RobotStudio", "https://new.abb.com/products/robotics/es/software-y-digital/robotstudio"],
  ["Matlab Simulink", "https://es.mathworks.com/products/simulink.html"],
  ["Lucky Robots", "https://luckyrobots.com/download"],
  ["Robotics Pick and Place", "https://aistudio.google.com/apps/bundled/robotics_franka_pick_and_place?showPreview=true&showAssistant=true&linkId=47334046"],
  ["AUIbot", "https://uaibot.github.io/"],
]);
const retainedSoftwareInOldGroup = new Set(["Agibot", "Blueprint", "Articraft", "Lelab"]);

// Web projection during the source migration. Match reviewed names and URLs so new or revised records remain visible.
export function remainingSoftware(atlas) {
  const entries = atlas.entries.filter((entry) => legacySimulatorNames.get(entry.name) !== entry.url)
    .map((entry) => entry.group === "Simulators" && retainedSoftwareInOldGroup.has(entry.name)
      ? { ...entry, group: null } : entry);
  const identities = (test) => new Set(entries.filter(test).map((entry) => entry.identity)).size;
  const profiles = atlas.profiles.filter((profile) => !movedSoftware.has(`/software/${profile.id}/`));
  const comparisons = atlas.comparisons.filter((comparison) =>
    !movedSoftware.has(`/software/compare/${comparison.id}/`));
  const tasks = (entry) => [...entry.task_ids, ...entry.profile_task_ids];
  const recount = (items, matches) => items.map((item) => ({
    ...item, count: identities((entry) => matches(entry, item)),
  })).filter((item) => item.count > 0);
  return {
    ...atlas, entries, profiles, comparisons,
    counts: {
      entries: identities(() => true),
      memberships: entries.length,
      profiles: profiles.length,
      with_task: identities((entry) => tasks(entry).length > 0),
      without_task: identities((entry) => entry.no_task),
      classified: entries.filter((entry) => entry.classified).length,
      not_classified: entries.filter((entry) => !entry.classified).length,
      type_unknown: identities((entry) => !entry.resource_type || entry.resource_type === "unknown"),
    },
    tasks: atlas.tasks.map((task) => ({ ...task, count: identities((entry) => tasks(entry).includes(task.id)) })),
    types: recount(atlas.types, (entry, item) => entry.resource_type === item.id || entry.profile_type === item.id),
    access_tags: recount(atlas.access_tags, (entry, item) => entry.access_tags.includes(item.id)),
    relation_classes: recount(atlas.relation_classes, (entry, item) => entry.robots.some((robot) => robot.classes.includes(item.id))),
    robots: recount(atlas.robots, (entry, item) => entry.robots.some((robot) => robot.robot === item.robot)),
  };
}

function learnedRun() {
  const output = JSON.parse(read("simulators/assets/rwm-lite-output.json"));
  const rows = output.predictions.map((sample) => {
    const predicted = sample.predictedBodyLinearVelocityMps[0];
    const recorded = sample.recordedBodyLinearVelocityMps[0];
    return `<tr><th scope="row">${sample.ahead}</th><td>${predicted.toFixed(3)}</td><td>${recorded.toFixed(3)}</td><td>${Math.abs(predicted - recorded).toFixed(3)}</td></tr>`;
  }).join("");
  return `<section id="learned-run"><h2>Forecast eight steps for ANYmal D</h2>
<p>Recorded on Apple Silicon CPU with PyTorch ${escape(output.torch)}. The upstream checkpoint at iteration ${output.checkpointIteration} received ${output.warmupSteps} history steps. Its ${output.ensembleSize} recurrent model heads forecast body-frame velocity for the recorded actions. This is one rollout from the source dataset.</p>
<div class="scroll"><table class="dir"><caption>Body-frame X velocity in metres per second</caption><thead><tr><th scope="col">Step ahead</th><th scope="col">Predicted</th><th scope="col">Source trajectory</th><th scope="col">Absolute error</th></tr></thead><tbody>${rows}</tbody></table></div>
<p><a href="/simulators/assets/rwm-lite-output.json" download>Download the recorded model outputs</a> · <a href="/simulators/labs/rwm-lite/">Run the checkpoint in your browser</a></p></section>`;
}
