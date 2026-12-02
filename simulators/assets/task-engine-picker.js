import { workflowFor } from './task-engine-config.js';
const root = document.querySelector('[data-task-lab]');
const description = document.querySelector('[data-task-engine-description]');
if (root && description) {
  const buttons = [...root.querySelectorAll('[data-task-engine]')];
  const panels = [...description.querySelectorAll('[data-engine-panel]')];
  let active = 'mujoco';
  const config = () => ({ schemaVersion: 1, kind: 'task-configuration-plan', computedResult: false,
    engine: { id: active, name: buttons.find((b)=>b.dataset.taskEngine===active)?.dataset.engineName, format: workflowFor(active).format,
      settings: Object.fromEntries([...description.querySelector(`[data-engine-panel="${active}"]`).querySelectorAll('[data-engine-setting]')].map((s)=>[s.dataset.engineSetting,s.value])), browserTaskRuntimeSupported: active === 'mujoco' },
    scene: root.taskLab?.getConfiguration?.() ?? {state:'Task editor is loading'},
    scope: 'Guided generic controller. Selected robot appearance does not provide robot-specific masses, inertias, actuators or validation.' });
  const updatePlan = () => { description.querySelector('[data-engine-plan]').textContent = JSON.stringify(config(),null,2); };
  function choose(slug) {
    const b = buttons.find((b)=>b.dataset.taskEngine===slug);
    if (!b) return;
    active = slug;
    for (const other of buttons) other.setAttribute('aria-pressed',String(other===b));
    for (const p of panels) p.hidden = p.dataset.enginePanel !== slug;
    description.querySelector('[data-engine-title]').textContent = b.dataset.engineName;
    description.querySelector('[data-engine-focus]').textContent = workflowFor(slug).focus;
    description.querySelector('[data-engine-mode]').textContent = slug === 'mujoco' ? 'Task physics runs in your browser' : slug === 'pybullet' ? 'Recorded native CPU tasks + configuration workflow' : 'Task configuration · task runtime not connected';
    root.dispatchEvent(new CustomEvent('tasklab:engine',{detail:{id:slug,name:b.dataset.engineName}}));
    updatePlan();
  }
  for (const b of buttons) b.addEventListener('click',()=>choose(b.dataset.taskEngine));
  root.addEventListener('tasklab:request-engine',(event)=>choose(event.detail?.id));
  description.addEventListener('change',updatePlan);
  root.addEventListener('tasklab:config',updatePlan);
  root.addEventListener('tasklab:ready',()=>choose(active));
  description.querySelector('[data-engine-export]').addEventListener('click',()=>{
    const blob = new Blob([JSON.stringify(config(),null,2)+'\n'],{type:'application/json'});
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href=url; a.download=`whyhumanoid-${active}-task-plan.json`; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  const requested = new URLSearchParams(location.search).get('engine');
  choose(buttons.some((b)=>b.dataset.taskEngine===requested) ? requested : 'mujoco');
  const revealLegacy = () => { const id = location.hash.slice(1); const target = id ? document.getElementById(id) : null; const details = target?.closest('.secondary-labs'); if (details) details.open = true; };
  revealLegacy();
  window.addEventListener('hashchange',revealLegacy);
}
