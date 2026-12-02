// Explicit recordings: no browser or server code here runs PyBullet.
const root = document.querySelector('[data-task-lab]');
if (root) {
  const block = root.querySelector('[data-task-native]');
  const button = root.querySelector('[data-task-native-load]');
  const preset = root.querySelector('[data-task-native-preset]');
  const status = root.querySelector('[data-task-native-status]');
  const run = root.querySelector('[data-task-run]');
  let serial = 0, controller, applying = false;
  const active = () => root.querySelector('[data-task-engine="pybullet"]')?.getAttribute('aria-pressed') === 'true';
  const cancel = () => { serial++; controller?.abort(); controller = null; button.disabled = false; };
  const show = () => { cancel(); block.hidden = !active(); run.hidden = active(); };
  root.addEventListener('tasklab:engine',show);
  root.addEventListener('tasklab:ready',show);
  root.addEventListener('tasklab:config',()=>{ if (!applying && active() && (controller || !root.taskLab?.getRecord())) {cancel();status.textContent='Settings changed. Load a recorded preset to inspect its measured result.';} });
  preset.addEventListener('change',()=>{cancel();root.taskLab?.reset();status.textContent='Load this preset to replace the scene with its recorded conditions.';});
  button.addEventListener('click',async()=>{
    cancel(); const mine = serial;
    controller = new AbortController();button.disabled=true;
    status.textContent='Loading measured PyBullet output…';
    try {
      const response = await fetch(new URL('./task-traces/pybullet.json',import.meta.url),{signal:controller.signal});
      if (!response.ok) throw new Error('The recorded output is unavailable.');
      const bundle = await response.json();
      const record = bundle.runs?.find((r)=>r.id === preset.value);
      if (!record || record.engine?.id !== 'pybullet') throw new Error('The requested PyBullet recording was not found.');
      await root.taskLab.ready;
      if (mine !== serial || !active()) return;
      applying=true;
      root.taskLab.loadRecording(record);
      root.dispatchEvent(new CustomEvent('tasklab:config',{detail:root.taskLab.getConfiguration()}));
      applying=false;
      root.querySelector('[data-task-replay]').click();
      status.textContent=`Recorded ${record.engine.id} ${record.engine.version} CPU output · ${record.parameters.mass} kg · ${record.parameters.grip} N limit. Replay does not recalculate physics.`;
    } catch (error) {
      applying=false;
      if (mine === serial && error.name !== 'AbortError') status.textContent=error.message;
    } finally { if (mine === serial) {controller=null;button.disabled=false;} }
  });
  show();
}
