import { workflowFor } from '../simulators/assets/task-engine-config.js';
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

export function renderTaskEngineButtons(atlas) {
  return atlas.simulators.map((r) => `<button type="button" data-task-engine="${esc(r.slug)}" data-engine-name="${esc(r.name)}" aria-pressed="${r.slug === 'mujoco'}" aria-controls="task-engine-description">${esc(r.name)}</button>`).join('\n');
}

export function renderTaskEngineDescription(atlas) {
  return `<section id="task-engine-description" class="task-engine-description" aria-labelledby="task-engine-title" data-task-engine-description>
<header><p class="eyebrow">Selected simulator</p><h2 id="task-engine-title" data-engine-title>MuJoCo</h2><p data-engine-focus>${esc(workflowFor('mujoco').focus)}</p><p class="status" data-engine-mode>Task physics runs in your browser</p></header>
${atlas.simulators.map((r) => {const w=workflowFor(r.slug);return `<div data-engine-panel="${esc(r.slug)}"${r.slug === 'mujoco' ? '' : ' hidden'}>
<p>${esc(r.functioning.text)} ${r.functioning.sourceIds.map((id) => {const s=r.sources.find((s)=>s.id===id);return `<a href="${esc(s.url)}">[source]</a>`;}).join(' ')}</p>
<ol class="task-engine-steps">${w.steps.map((s)=>`<li>${esc(s)}</li>`).join('')}</ol>
${r.slug === 'mujoco' ? `<p>${esc(w.route)}</p>` : r.slug === 'pybullet' ? `<p><strong>Four recorded task runs are available in the laboratory above.</strong> Choose a task preset to replay real PyBullet CPU output, inspect the timeline and export its samples. Changing parameters prepares a new configuration; it does not recalculate these recordings.</p>` : `<p><strong>This task is a configuration plan for ${esc(r.name)}.</strong> A runtime for this task is not connected here. Change the task parameters above, choose the workflow below and export a plan to implement in its own environment.</p>`}
${w.fields.length ? `<div class="task-engine-fields">${w.fields.map(([id,label,options])=>`<label>${esc(label)}<select data-engine-setting="${esc(id)}">${options.map((v)=>`<option>${esc(v)}</option>`).join('')}</select></label>`).join('')}</div>` : ''}
<p class="task-engine-links"><a href="/simulators/${esc(r.slug)}/">Full profile, requirements and licences</a>${r.availability?.path && r.slug !== 'mujoco' ? ` · <a href="${esc(r.availability.path)}">Open existing experience</a> <span>(${esc(r.availability.mode)})</span>` : ''}</p>
</div>`;}).join('\n')}
<details class="task-plan"><summary>Inspect the task configuration</summary><p>Generic scene and controller inputs plus simulator workflow choices. This JSON is an implementation brief; it is not an executable robot model or a completed native-engine test.</p><pre data-engine-plan></pre><button type="button" data-engine-export>Export task plan</button></details>
</section>`;
}
