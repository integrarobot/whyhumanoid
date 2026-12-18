// Humanoid Skills Lab worker (WH-HSL-20261218). One job per worker: the page terminates it afterwards, so the
// WebAssembly heap is released between runs. Jobs:
//   run   - a fresh MuJoCo run, every 1 ms step scored; streams a live state about ten times a second;
//           cancel stops it between chunks and returns an unscored 'cancelled' result.
//   poses - replay poses rebuilt from recorded qpos through kinematics only (no dynamics, no scoring).
import { createSkillRun, createPoseSolver, readGeomPoses } from '../humanoid-skills-sim.js';

let active = null, cancelRequested = false;
const post = (message, transfer = []) => self.postMessage(message, transfer);
const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

async function runJob({ inputs, target, push, trace = true, live = true, poses = true }) {
  const started = performance.now();
  const run = await createSkillRun({ inputs, target, push, recordTrace: trace, progress: (text) => post({ type: 'loading', text: String(text ?? '') }) });
  active = run;
  const loadMs = performance.now() - started;
  const ids = run.geometry.map((g) => g.id);
  post({ type: 'ready', totalSteps: run.totalSteps, geometry: live ? run.geometry : null, engine: run.provenance().engine, loadMs: Math.round(loadMs) });
  let lastPost = 0;
  try {
    for (;;) {
      if (cancelRequested) run.cancel();
      const r = run.advance(100);
      const now = performance.now();
      if (live && (now - lastPost > 100 || r.done)) {
        lastPost = now;
        const m = run.measure();
        const frame = readGeomPoses(run.world.data, ids);
        post({ type: 'progress', step: r.step, totalSteps: r.totalSteps, time: r.time, live: { poses: frame, box: m.boxPosition, boxQuat: m.boxQuat, basePos: m.basePos, baseQuat: m.baseQuat, hand: [m.handContactLeft, m.handContactRight], floor: m.floorContact } }, [frame.buffer]);
      } else if (!live && (now - lastPost > 500 || r.done)) { lastPost = now; post({ type: 'progress', step: r.step, totalSteps: r.totalSteps, time: r.time }); }
      if (r.done || cancelRequested) break;
      await pause();
    }
    const result = run.result();
    const simulateMs = performance.now() - started - loadMs;
    post({ type: 'result', result, provenance: run.provenance(), timing: { loadMs: Math.round(loadMs), simulateMs: Math.round(simulateMs) } });
    if (poses && trace && result.outcome.status === 'complete') {
      run.dispose(); active = null;
      await posesJob({ traces: [{ key: 'fresh', qpos: result.trace.qpos }], geometry: false });
    }
  } finally { run.dispose(); active = null; }
}

async function posesJob({ traces, geometry = true }) {
  const solver = await createPoseSolver({ progress: (text) => post({ type: 'loading', text: String(text ?? '') }) });
  try {
    if (geometry) post({ type: 'geometry', geometry: solver.geometry });
    for (const t of traces) {
      const poses = solver.poses(t.qpos);
      post({ type: 'poses', key: t.key, geoms: solver.geometry.length, poses }, [poses.buffer]);
    }
  } finally { solver.dispose(); }
}

self.onmessage = async ({ data }) => {
  if (data?.type === 'cancel') { cancelRequested = true; active?.cancel(); return; }
  try {
    if (data?.type === 'run') await runJob(data);
    else if (data?.type === 'poses') await posesJob(data);
    else throw new Error('Unknown job.');
    post({ type: 'done' });
  } catch (error) {
    post({ type: 'error', message: error?.message ?? String(error) });
  }
};
