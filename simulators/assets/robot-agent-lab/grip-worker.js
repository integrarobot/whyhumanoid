// Rapier grip trials off the page thread. Loads the vendored engine once; each message is a fresh trial.
import { init, simulate } from '../rapier/physics.js';
const ready = init();
ready.then((version) => postMessage({ type: 'ready', ok: true, version }), (error) => postMessage({ type: 'ready', ok: false, error: String(error?.message ?? error) }));
self.onmessage = async (e) => {
  const { id, inputs } = e.data ?? {};
  try { await ready; postMessage({ id, ok: true, record: simulate(inputs) }); }
  catch (error) { postMessage({ id, ok: false, error: String(error?.message ?? error) }); }
};
