// Engine wrappers for Robot Agent Lab. Only the active engine is loaded, and only when a fresh run is requested.
// Browser: a module Web Worker per engine, so batches never block the page. Cancelling terminates the worker, so a
// late message cannot overwrite a newer result. Node: the same physics module, called directly.
import { ENGINE, ENGINE_BUILD, TRIAL } from './grip.js';

export const abortError = () => Object.assign(new Error('Cancelled'), { name: 'AbortError' });
export const describeGrip = () => ({ name: ENGINE.name, version: ENGINE.version, build: ENGINE_BUILD, dtS: TRIAL.dt });

/** Node, tests and the bridge: `physics` is simulators/assets/rapier/physics.js after init(). */
export function directGripEngine(physics, version) {
  if (version !== ENGINE.version) throw new Error(`Rapier ${version} is not the pinned ${ENGINE.version}.`);
  return {
    describe: describeGrip,
    async run(inputs, { signal } = {}) { if (signal?.aborted) throw abortError(); return physics.simulate(inputs); },
  };
}

/** Browser: lazily start the worker on the first fresh run. */
export function workerEngine(url, describe) {
  let worker = null, ready = null, next = 0;
  const pending = new Map();
  const start = () => {
    worker = new Worker(url, { type: 'module' });
    ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('The engine did not start within 30 s.')), 30000);
      worker.addEventListener('message', function first(e) {
        if (e.data?.type !== 'ready') return;
        clearTimeout(timer); worker.removeEventListener('message', first);
        e.data.ok ? resolve(e.data.version) : reject(new Error(e.data.error));
      });
      worker.addEventListener('error', (e) => { clearTimeout(timer); reject(new Error(e.message || 'The engine could not load.')); });
    });
    worker.addEventListener('message', (e) => {
      const job = pending.get(e.data?.id); if (!job) return; // late or cancelled: ignored
      pending.delete(e.data.id);
      e.data.ok ? job.resolve(e.data.record) : job.reject(new Error(e.data.error));
    });
  };
  const stop = () => { worker?.terminate(); worker = null; ready = null; for (const j of pending.values()) j.reject(abortError()); pending.clear(); };
  return {
    describe,
    get started() { return Boolean(worker); },
    async load() { if (!worker) start(); return ready; },
    async run(inputs, { signal } = {}) {
      if (signal?.aborted) throw abortError();
      if (!worker) start();
      await ready;
      const id = ++next;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        signal?.addEventListener('abort', () => { if (pending.has(id)) stop(); }, { once: true });
        worker.postMessage({ id, inputs });
      });
    },
    cancel: stop,
  };
}
