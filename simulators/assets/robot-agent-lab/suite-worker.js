// Runs the grip suite off the page thread. Started only when the visitor asks; terminated on cancel.
import { init, simulate } from '../rapier/physics.js';
import { directGripEngine } from './engines.js';
import { runSuite } from './suite.js';

self.onmessage = async (e) => {
  if (e.data?.type !== 'run') return;
  try {
    const engine = directGripEngine({ simulate }, await init());
    const t0 = performance.now();
    const results = await runSuite({ engine, clock: () => 0, onProgress: (p) => postMessage({ type: 'progress', ...p }) });
    postMessage({ type: 'done', results: { ...results, engine: engine.describe() }, wallMs: Math.round(performance.now() - t0) });
  } catch (error) {
    postMessage({ type: 'error', error: String(error?.message ?? error) });
  }
};
