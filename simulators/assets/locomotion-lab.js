import { createLocomotionWorld } from './locomotion-world.js';
import { createPhysicalViewport } from './simulator-physical-viewport.js?v=3.0.0';

const root = document.querySelector('[data-locomotion-lab]');
if (root) {
  const find = (name) => root.querySelector(`[data-loco-${name}]`);
  const status = find('status'), load = find('load'), controls = [...root.querySelectorAll('[data-needs-model]')];
  const preview = find('preview'), loading = find('loading'), progress = find('progress'), progressBar = find('progress-bar'), retry = find('retry');
  const settings = [find('policy'), find('friction')];
  let world, view, playing = false, previousTime = 0, budget = 0, busy = false, playbackSpeed = 1;
  function showProgress(text) { status.textContent = text; progress.textContent = text; }
  function command() { return ['vx', 'vy', 'wz'].map((name) => Number(find(name).value)); }
  function updateLabels() {
    for (const name of ['vx', 'vy', 'wz', 'friction', 'force']) find(`${name}-value`).textContent = Number(find(name).value).toFixed(name === 'force' ? 0 : 2);
  }
  function setPlaying(value) {
    playing = value; previousTime = 0; budget = 0;
    find('run').textContent = playing ? 'Pause' : 'Run policy';
    find('run').setAttribute('aria-pressed', String(playing));
    root.dataset.state = world ? playing ? 'running' : 'paused' : 'idle';
  }
  function display(frame) {
    find('time').textContent = `${frame.time.toFixed(2)} s`;
    find('height').textContent = `${frame.basePosition[2].toFixed(3)} m`;
    find('tilt').textContent = `${frame.tiltDeg.toFixed(1)}°`;
    find('speed').textContent = `${frame.velocityBody[0].toFixed(2)} m/s`;
    find('travel').textContent = `${Math.hypot(frame.basePosition[0], frame.basePosition[1]).toFixed(2)} m`;
    find('torque').textContent = `${frame.peakTorqueNm.toFixed(1)} N·m`;
    find('contacts').textContent = String(frame.contacts);
    if (view) view.update(world.poses());
    const frames = world.trace();
    const canvas = find('chart'), ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#77736b'; ctx.beginPath(); ctx.moveTo(0, canvas.height / 2); ctx.lineTo(canvas.width, canvas.height / 2); ctx.stroke();
      ctx.strokeStyle = getComputedStyle(root).getPropertyValue('--amber').trim(); ctx.lineWidth = 2; ctx.beginPath();
      const recent = frames.slice(-500);
      recent.forEach((f, i) => { const x = i / 499 * canvas.width, y = canvas.height / 2 - f.vx * canvas.height / 2; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke();
    }
  }
  function error(error) {
    setPlaying(false); root.dataset.state = 'error'; showProgress(error.message);
    find('loading-title').textContent = 'Asimov could not be displayed';
    loading.hidden = false; progressBar.hidden = true; retry.hidden = false;
    controls.forEach((c) => { c.disabled = true; });
    load.textContent = 'Retry loading Asimov';
  }
  function settingsChanged() {
    if (!world) return;
    setPlaying(false);
    controls.forEach((c) => { if (c !== find('export')) c.disabled = true; });
    status.textContent = 'Settings changed. Reload the model to start a new experiment; the previous run can still be exported.';
  }
  async function loadModel() {
    if (busy) return;
    busy = true; setPlaying(false); root.dataset.state = 'loading';
    load.disabled = true; load.textContent = 'Loading Asimov…';
    preview.setAttribute('aria-busy', 'true');
    loading.hidden = false; progressBar.hidden = false; retry.hidden = true;
    find('loading-title').textContent = 'Loading Asimov';
    showProgress('Preparing the robot model and policy. About 45 MB will load in this browser.');
    settings.forEach((c) => { c.disabled = true; });
    controls.forEach((c) => { c.disabled = true; });
    try {
      world?.dispose(); world = null;
      view?.dispose(); view = null;
      world = await createLocomotionWorld({ policyId: find('policy').value, friction: Number(find('friction').value), progress: showProgress });
      view = createPhysicalViewport(find('viewport')); view.setup(world.geometry()); view.zoom(.5); find('viewport').simulatorCamera?.saveHome();
      world.setCommand(command()); display(world.sample());
      find('mass').textContent = `${world.massKg.toFixed(3)} kg in this model`;
      find('interface').textContent = `${world.config.inputSize} observations → ${world.config.outputSize} actions · 50 Hz`;
      status.textContent = 'Asimov is ready. Choose a command and press Run policy to begin.';
      loading.hidden = true;
      root.dataset.state = 'ready'; controls.forEach((c) => { c.disabled = false; }); load.textContent = 'Reload model with settings';
    } catch (e) {
      world?.dispose(); world = null; view?.dispose(); view = null;
      find('viewport').replaceChildren(); error(e);
    } finally {
      busy = false; load.disabled = false; preview.setAttribute('aria-busy', 'false');
      settings.forEach((c) => { c.disabled = false; });
    }
  }
  function tick() {
    const frame = world.step();
    if (world.fallen || frame.time >= 60) { setPlaying(false); status.textContent = world.fallen ? 'Fall threshold reached. The measured run is preserved. Reset to try again.' : '60 s experiment complete. Export or reset to run again.'; }
    return frame;
  }
  function animate(now) {
    try {
      if (playing && world) {
        if (previousTime) budget += Math.min((now - previousTime) / 1000, .08) * playbackSpeed;
        previousTime = now;
        let steps = 0;
        let frame;
        while (budget >= .02 && steps++ < 4 && playing) { frame = tick(); budget -= .02; }
        if (frame) display(frame);
      }
    } catch (e) { error(e); }
    requestAnimationFrame(animate);
  }
  load.addEventListener('click', loadModel);
  retry.addEventListener('click', loadModel);
  find('run').addEventListener('click', () => { if (world) { setPlaying(!playing); status.textContent = playing ? 'Fresh policy inference and physics in this browser.' : 'Paused; measurements preserved.'; } });
  find('step').addEventListener('click', () => { setPlaying(false); try { display(tick()); } catch (e) { error(e); } });
  find('reset').addEventListener('click', () => { setPlaying(false); world.reset(); world.setCommand(command()); display(world.sample()); status.textContent = 'Initial conditions restored. Press Run policy.'; });
  for (const name of ['vx', 'vy', 'wz']) find(name).addEventListener('input', () => { updateLabels(); if (world) world.setCommand(command()); });
  for (const name of ['friction', 'force']) find(name).addEventListener('input', () => { updateLabels(); if (name === 'friction') settingsChanged(); });
  find('policy').addEventListener('change', settingsChanged);
  root.querySelectorAll('[data-command]').forEach((button) => button.addEventListener('click', () => {
    const values = button.dataset.command.split(',').map(Number);
    ['vx', 'vy', 'wz'].forEach((name, i) => { find(name).value = String(values[i]); }); updateLabels(); if (world) world.setCommand(values);
  }));
  find('push').addEventListener('click', () => { world.push(Number(find('force').value), Number(find('axis').value), .15); status.textContent = '150 ms world-frame force queued at the pelvis centre of mass.'; });
  root.querySelectorAll('[data-camera]').forEach((button) => button.addEventListener('click', () => view?.camera(button.dataset.camera)));
  find('export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(world.record(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = `asimov-1-${world.config.id}-experiment.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) { setPlaying(false); status.textContent = 'Paused while this page is hidden.'; } });
  window.addEventListener('pagehide', () => { setPlaying(false); world?.dispose(); view?.dispose(); });
  // Read-only access for reproducible browser verification and experiment export.
  root.simulatorController = { setSpeed: value => { playbackSpeed=value; }, get running() { return playing; } };
  root.locomotionLab = { getRecord: () => world?.record(), advance: (ticks = 1) => {
    if (!Number.isInteger(ticks) || ticks < 1 || ticks > 100) throw new Error('Choose 1 to 100 policy ticks.');
    setPlaying(false); let frame;
    for (let i = 0; i < ticks; i++) frame = tick();
    display(frame); return frame;
  } };
  updateLabels(); requestAnimationFrame(animate);
  void loadModel();
}
