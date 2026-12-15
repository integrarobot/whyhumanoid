// Robot Simulator Builder: download page and landing entry (Javier, 15 December 2026).
// The ZIP is built and tested in integrarobot/robotics-agents. A published ZIP never changes: a correction is a new version with a new file.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const SIMULATOR_BUILDER_PATH = '/simulators/builder/';
export const SIMULATOR_BUILDER_STYLE = 'simulators/assets/builder/builder.css';

export function builderReleases() {
  const { releases } = JSON.parse(readFileSync(new URL('tools/simulators/builder/releases.json', root), 'utf8'));
  if (!releases?.length) throw new Error('Robot Simulator Builder has no release.');
  for (const r of releases) {
    const path = `simulators/builder/${r.file}`;
    if (r.file !== `robot-simulator-builder-${r.version}.zip` || !existsSync(new URL(path, root))) throw new Error(`Missing release file ${path}`);
    const bytes = readFileSync(new URL(path, root));
    if (bytes.length !== r.bytes || createHash('sha256').update(bytes).digest('hex') !== r.sha256) throw new Error(`${path} differs from its published SHA-256. Publish a new version instead of changing a release.`);
    if (readFileSync(new URL(`${path}.sha256`, root), 'utf8') !== `${r.sha256}  ${r.file}\n`) throw new Error(`${path}.sha256 is not the checksum of the release.`);
  }
  return releases;
}

const download = (r, label) => `<a class="simulator-launch" data-builder-download href="${SIMULATOR_BUILDER_PATH}${escape(r.file)}" download>${escape(label)}</a>`;
const notice = (r, level) => (r.notice ? `<aside class="builder-notice" role="note" data-builder-notice><h${level}>${escape(r.notice.title)}</h${level}><p>${escape(r.notice.text)}</p></aside>` : '');
const size = (r) => `${(r.bytes / 1e6).toFixed(1)} MB`;

export function simulatorBuilderEntry() {
  const r = builderReleases()[0];
  return `<section class="method builder-entry" id="create-your-own" aria-labelledby="create-your-own-title"><div><p class="eyebrow">For your own robot and cell · Free download</p><h2 id="create-your-own-title">Create your own robot simulator</h2>
<p>An agent for Claude Code and Codex. Describe your robot, your layout and your task. It builds an editable Blender scene and a simulator that runs in your browser, and shows which steps the robot reaches.</p>
<p>It checks reach, joint limits and joint speeds. It does not simulate forces or grasping.</p>
${notice(r, 3)}
<p class="builder-actions">${download(r, `Download version ${r.version}`)} <a href="${SIMULATOR_BUILDER_PATH}">What you need and how it works</a></p></div>
<img src="/simulators/assets/builder/example-cell.jpg" alt="Example cell made with the agent: a fictional six-joint arm moves lenses between two trays and an inspection station" width="960" height="640" loading="lazy"></section>`;
}

export function simulatorBuilderPage() {
  const releases = builderReleases(), r = releases[0];
  const rows = (items) => items.map((cells) => `<tr>${cells.map((c, i) => (i ? `<td>${escape(c)}</td>` : `<th scope="row">${escape(c)}</th>`)).join('')}</tr>`).join('');
  const table = (label, head, items) => `<div class="builder-table" tabindex="0" role="region" aria-label="${escape(label)}"><table><thead><tr>${head.map((h) => `<th scope="col">${escape(h)}</th>`).join('')}</tr></thead><tbody>${rows(items)}</tbody></table></div>`;
  return {
    title: 'Create your own robot simulator: free agent for Claude Code and Codex · whyhumanoid',
    description: 'Download an agent that builds a simulator of your own robot workcell: an editable Blender scene and a browser simulator, with reach, joint limits and joint speeds checked.',
    body: `<article class="entity simulator-profile simulator-builder">
<header class="builder-hero"><div><p class="kicker">Simulators · Free download</p><h1>Create your own robot simulator</h1>
<p class="lede">Tell an AI agent about your robot, your layout and your task. You get a Blender scene you can edit and a simulator that opens in your browser.</p>
${notice(r, 2)}
<p class="builder-actions">${download(r, `Download version ${r.version} · ${size(r)}`)}</p>
<p class="builder-hash">SHA-256 <code>${escape(r.sha256)}</code> <a href="${SIMULATOR_BUILDER_PATH}${escape(r.file)}.sha256">Checksum file</a></p></div>
<img src="/simulators/assets/builder/example-cell.jpg" alt="Example cell made with the agent: a fictional six-joint arm moves lenses between two trays and an inspection station" width="960" height="640"></header>
<section aria-labelledby="b-start"><h2 id="b-start">Start in three steps</h2>
<ol><li><strong>Unzip</strong> the package into a folder you will keep.</li><li><strong>Open that folder</strong> in Claude Code or Codex.</li><li><strong>Write:</strong> “I want to build a simulator of our robot cell.”</li></ol>
<p>To try it first, write “Build the lens inspection example.” It uses a fictional robot and needs no other download. The agent answers in your language, and the package includes a quick start in Spanish.</p></section>
<section aria-labelledby="b-need"><h2 id="b-need">What you need</h2>
<ul><li><strong>Claude Code or Codex</strong>, with your own account. No AI subscription is included.</li><li><strong>Node.js 20 or later</strong>, free.</li><li><strong>Blender 4.2 or later</strong>, free. Without it you still get the browser simulator. Codex on macOS asks you to let Blender run outside its sandbox.</li><li><strong>About your cell:</strong> the robot and gripper, the size and position of tables and fixtures, the size of the parts and the steps.</li></ul>
<p>Two robots come ready: a fictional demo arm, and a Unitree G1 with Dex1-1 grippers, downloaded from Unitree when you agree. For any other robot you need its URDF file with STL meshes.</p></section>
<section aria-labelledby="b-how"><h2 id="b-how">How it works</h2>
<a href="/simulators/assets/builder/workflow.svg"><img class="builder-diagram" src="/simulators/assets/builder/workflow.svg" alt="Six stages: start, understand, robot, build, check and decide. Changes make a new version. A private project record keeps the work between conversations." width="1120" height="640" loading="lazy"></a>
<p>The agent asks and explains. A program in the package calculates the motion, builds the files and checks them. You decide. Each project is saved on your computer, so you can continue another day in a new conversation.</p></section>
<section aria-labelledby="b-checks"><h2 id="b-checks">What it checks</h2>
${table('What the simulator checks', ['Question', 'Answer'], [['Can the tool reach every position?', 'Yes, in samples along the motion'], ['Do the joints stay inside their limits and speeds?', r.notice ? 'In samples along the motion. See the known defect above' : 'Yes, in samples along the motion'], ['What changes if I move a fixture?', 'Recalculated at once in the browser'], ['Does the arm hit the table or an obstacle?', 'Partly. It checks a line through the joints, not the thickness of the arm'], ['Will the gripper hold the part?', 'No. That needs contact physics and real tests'], ['How long is the real cycle? Is the cell safe?', 'No. Times are your inputs, and safety needs a qualified risk assessment']])}
<p>It refuses physics, AI policies and control of real robots, and explains why. To explore those, use the <a href="/simulators/#engines">simulator library</a>.</p></section>
<section aria-labelledby="b-tested"><h2 id="b-tested">What has been tested</h2>
${table('Tested environments', ['Environment', 'Program', 'Conversation'], r.tested)}
<p>${escape(r.evidence)}</p>
${table('Evidence status', ['Status', 'Version ' + r.version], r.status)}</section>
<section aria-labelledby="b-inside"><h2 id="b-inside">What is in the package</h2>
<ul><li>Agent instructions, seven skills and the program that calculates, builds and checks.</li><li>A finished example with its Blender scene and browser simulator, and the inputs of a second one with the G1.</li><li>Requirements, checklist, operation and diagram documents, with their evidence.</li><li>Instructions to update, check the download and uninstall.</li></ul>
<p>Your projects stay on your computer. What you write, and the files the agent reads, go to your AI provider under the terms of your account.</p></section>
<section aria-labelledby="b-licence"><h2 id="b-licence">Licence and versions</h2>
<p>Programs under MIT, text under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. You can use it commercially, and the simulators you build are yours. Each robot keeps its maker’s licence. Made by <a href="https://integrarobot.com">Integrarobot</a> for whyhumanoid, following the agent development method of <a href="https://timeforimportant.com">Time for Important</a>.</p>
<ul>${releases.map((x) => `<li><a href="${SIMULATOR_BUILDER_PATH}${escape(x.file)}" download>Version ${escape(x.version)}</a>, ${escape(x.date)}, ${size(x)}${x.notice ? `. ${escape(x.notice.title)}: ${escape(x.notice.short)}` : ''}</li>`).join('')}</ul>
<p class="builder-actions"><a href="/contact/">Tell us about a problem</a> <a href="/simulators/">Back to Simulators</a></p></section>
</article>`,
  };
}
