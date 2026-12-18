// Humanoid Skills Lab offline runner (WH-HSL-20261218). Same engine adapter and scoring as the browser.
//
//   node --no-warnings ops/simulators/humanoid-skills/run.mjs provenance [--check]
//   node --no-warnings ops/simulators/humanoid-skills/run.mjs case '<json {inputs,target,push,trace}>'
//   node --no-warnings ops/simulators/humanoid-skills/run.mjs preset [--concurrency 4]
//   node --no-warnings ops/simulators/humanoid-skills/run.mjs batch --seed 20261218 --count 100 [--concurrency 4] --out <file>
//   node --no-warnings ops/simulators/humanoid-skills/run.mjs push [--force 60] [--start 4.5]
//
// Each case runs in its own child process, so the WebAssembly heap and its in-memory files are released
// between runs and a crash is recorded as an error, never as a task result.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const root = new URL('../../../', import.meta.url);
const here = fileURLToPath(import.meta.url);
const core = await import(new URL('simulators/assets/humanoid-skills-core.js', root));
const PROVENANCE = new URL('simulators/assets/humanoid-skills/provenance.json', root);
const PRESET = new URL('simulators/assets/humanoid-skills/preset-x-offsets.json', root);

export const PROVENANCE_FILES = {
  model: ['simulators/assets/physical-models/g1_box/manifest.json', 'simulators/assets/physical-models/g1_box/g1_29dof_dummyhands.xml', 'simulators/assets/physical-models/g1_box/ground_box.xml'],
  policy: ['simulators/assets/physical-controllers/g1-lsy-box.f32', 'simulators/assets/physical-controllers/g1-lsy-box.json', 'simulators/assets/physical-controllers/g1-lsy-motion.json'],
  engine: ['simulators/assets/vendor/mujoco/mujoco.wasm', 'simulators/assets/vendor/mujoco/mujoco.js'],
  code: ['simulators/assets/humanoid-skills-core.js', 'simulators/assets/humanoid-skills-sim.js', 'simulators/assets/physical-g1.js', 'simulators/assets/physical-controllers.js', 'ops/simulators/humanoid-skills/run.mjs'],
};
const sha = (path) => createHash('sha256').update(readFileSync(new URL(path, root))).digest('hex');
export function computeProvenance() {
  const files = Object.fromEntries(Object.entries(PROVENANCE_FILES).map(([k, list]) => [k, list.map((path) => ({ path, sha256: sha(path) }))]));
  const group = (k) => createHash('sha256').update(files[k].map((f) => `${f.path}:${f.sha256}`).join('\n')).digest('hex');
  return { schema: 'whyhumanoid.humanoid-skills.provenance', schemaVersion: 1, coreVersion: core.CORE_VERSION, modelSha256: group('model'), policySha256: group('policy'), engineSha256: group('engine'), codeSha256: group('code'), source: { repository: 'https://github.com/learnsyslab/g1-mocap-free-box-locomanipulation', commit: '9c0213de26f92fa924fbf69497fc701f750b394c' }, files };
}

const fetchAsset = async (url) => { const u = new URL(url, 'https://local.invalid'); return new Response(readFileSync(u.protocol === 'file:' ? u : new URL(u.pathname.slice(1), root))); };

async function runCase(spec) {
  const { createSkillRun } = await import(new URL('simulators/assets/humanoid-skills-sim.js', root));
  const started = performance.now();
  const run = await createSkillRun({ inputs: spec.inputs, target: spec.target, push: spec.push ?? null, fetchAsset, recordTrace: spec.trace !== false });
  const loadedMs = performance.now() - started;
  try {
    while (!run.advance(500).done) { /* full duration, every step scored */ }
    const r = run.result();
    return { ...r, provenanceEngine: run.provenance().engine, timing: { loadMs: Math.round(loadedMs), simulateMs: Math.round(performance.now() - started - loadedMs) } };
  } finally { run.dispose(); }
}

function child(spec, timeoutMs = 300000) {
  return new Promise((resolve) => {
    const started = Date.now();
    const p = spawn(process.execPath, ['--no-warnings', here, 'case', JSON.stringify(spec)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    const timer = setTimeout(() => p.kill('SIGKILL'), timeoutMs);
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('close', (code, signal) => {
      clearTimeout(timer);
      const wallMs = Date.now() - started;
      if (code !== 0) return resolve({ status: signal === 'SIGKILL' ? 'aborted' : 'error', reason: signal === 'SIGKILL' ? `Timed out after ${timeoutMs} ms.` : (err.trim().split('\n').at(-1) || `Exit ${code}`), wallMs });
      try { resolve({ ...JSON.parse(out.trim().split('\n').at(-1)), wallMs }); } catch { resolve({ status: 'error', reason: 'Unreadable child output.', wallMs }); }
    });
  });
}
async function pool(items, concurrency, fn, onDone = () => {}) {
  const results = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => { while (next < items.length) { const i = next++; results[i] = await fn(items[i], i); onDone(results[i], i); } }));
  return results;
}
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const concurrency = Number(arg('concurrency', Math.max(1, Math.min(4, os.cpus().length))));
const compactOutcome = (r) => r.outcome ? { status: r.outcome.status, scored: r.outcome.scored, pickup: r.outcome.pickup?.passed ?? null, delivered: r.outcome.delivery?.passed ?? null, deliveryEvaluated: r.outcome.delivery?.evaluated ?? null, fell: r.outcome.fall?.fell ?? null, reasons: r.outcome.reasons ?? [], peakRiseM: r.outcome.pickup?.criteria.liftOver30cm.value ?? null, holdS: r.outcome.pickup?.criteria.holdOver30cmFor2s.value ?? null, finalTiltDeg: r.outcome.final?.tiltDeg ?? null, finalBox: r.outcome.final?.boxPosition ?? null, transportM: r.outcome.transport?.distanceM ?? null, releaseAtS: r.outcome.transport?.releaseAtS ?? null, reason: r.outcome.reason ?? null } : { status: r.status, scored: false, reason: r.reason };

const [command] = process.argv.slice(2);
if (command === 'case') {
  const r = await runCase(JSON.parse(process.argv[3]));
  process.stdout.write(`${JSON.stringify(r)}\n`);
} else if (command === 'provenance') {
  const p = computeProvenance();
  if (process.argv.includes('--check')) {
    const saved = JSON.parse(readFileSync(PROVENANCE, 'utf8'));
    if (core.stableStringify(saved) !== core.stableStringify(p)) { console.error('humanoid-skills provenance.json is stale; run: node --no-warnings ops/simulators/humanoid-skills/run.mjs provenance'); process.exit(1); }
    // The published preset and the static results must come from this exact code, model, policy and engine.
    const expect = { modelSha256: p.modelSha256, policySha256: p.policySha256, engineSha256: p.engineSha256, codeSha256: p.codeSha256, engineVersion: core.ENGINE_VERSION };
    try {
      const preset = JSON.parse(readFileSync(PRESET, 'utf8'));
      if (preset.schema !== 'whyhumanoid.humanoid-skills.preset' || preset.runs?.length !== 5) throw new Error('not the five-position preset');
      for (const r of preset.runs) core.readExport(r, { provenance: expect });
    } catch (error) { console.error(`humanoid-skills preset is stale or invalid (${error.message}); run: node --no-warnings ops/simulators/humanoid-skills/run.mjs preset`); process.exit(1); }
    const page = new URL('simulators/labs/humanoid-skills/index.html', root);
    if (!existsSync(page) || !readFileSync(page, 'utf8').includes(`code ${p.codeSha256.slice(0, 12)}`)) { console.error('The generated lab page does not carry the current code hash; rebuild with tools/build-pages.mjs.'); process.exit(1); }
    console.log('humanoid-skills provenance, preset and static results are current.');
  } else { mkdirSync(new URL('.', PROVENANCE), { recursive: true }); writeFileSync(PROVENANCE, `${JSON.stringify(p, null, 2)}\n`); console.log(`Wrote ${fileURLToPath(PROVENANCE)}`); }
} else if (command === 'preset') {
  const provenance = computeProvenance(), offsets = [-10, -5, 0, 5, 10];
  const started = Date.now();
  const results = await pool(offsets, concurrency, (x) => child({ inputs: { offsetXcm: x }, trace: true }), (r, i) => console.error(`X=${offsets[i]} cm: ${r.outcome?.status ?? r.status} in ${r.wallMs} ms`));
  const bad = results.find((r) => r.outcome?.status !== 'complete');
  if (bad) { console.error('A preset run did not complete:', bad.reason ?? bad.outcome?.reason); process.exit(1); }
  const runs = results.map((r, i) => core.sealExport({ schema: core.RUN_SCHEMA, schemaVersion: core.SCHEMA_VERSION, kind: 'recorded-preset', label: `X ${offsets[i] > 0 ? '+' : ''}${offsets[i]} cm`, recordedAt: new Date().toISOString(), provenance: { ...provenance, files: undefined, engine: r.provenanceEngine, coreVersion: core.CORE_VERSION, timestepS: 0.001, sampleHz: core.SAMPLE_HZ, durationS: core.DURATION_S, command: [0.35, 0, 0], generator: 'ops/simulators/humanoid-skills/run.mjs preset', runtime: `Node ${process.version} on ${os.platform()} ${os.arch()}` }, units: { length: 'm', angle: 'deg', time: 's', mass: 'kg', force: 'N', torque: 'N·m', speed: 'm/s', angularSpeed: 'rad/s' }, run: { status: 'complete', inputs: r.inputs, target: r.target, push: r.push, outcome: r.outcome, timing: r.timing }, trace: r.trace }));
  writeFileSync(PRESET, `${JSON.stringify({ schema: 'whyhumanoid.humanoid-skills.preset', schemaVersion: 1, generatedAt: new Date().toISOString(), wallMs: Date.now() - started, runs })}\n`);
  for (const r of runs) console.log(`${r.label}: rise ${(r.run.outcome.pickup.criteria.liftOver30cm.value * 100).toFixed(2)} cm, hold ${r.run.outcome.pickup.criteria.holdOver30cmFor2s.value} s, final tilt ${r.run.outcome.final.tiltDeg}°, delivered ${r.run.outcome.delivery.passed}`);
} else if (command === 'batch' || command === 'push') {
  const provenance = computeProvenance(), started = Date.now();
  let specs;
  if (command === 'batch') {
    const plan = core.sampleBatch({ seed: Number(arg('seed', 20261218)), count: Number(arg('count', 100)), ranges: JSON.parse(arg('ranges', JSON.stringify({ offsetXcm: { min: -10, max: 10 }, offsetYcm: { min: -5, max: 5 }, massKg: { min: 0.4, max: 1.2 }, friction: { min: 0.4, max: 1 } }))) });
    specs = plan.cases.map((c) => ({ index: c.index, inputs: c.inputs, trace: false }));
    specs.plan = plan;
  } else {
    const push = { forceN: Number(arg('force', 60)), startS: Number(arg('start', 4.5)), durationS: Number(arg('duration', 0.1)), recoveryWindowS: Number(arg('recovery', 1)) };
    specs = [{ index: 0, label: 'control', inputs: {}, trace: false }, { index: 1, label: 'push', inputs: {}, push, trace: false }];
  }
  const out = arg('out', null);
  const rows = [];
  const write = () => { if (!out) return; const body = core.sealExport({ schema: core.BATCH_SCHEMA, schemaVersion: core.SCHEMA_VERSION, kind: command === 'batch' ? 'seeded-batch' : 'push-and-control', provenance: { ...provenance, files: undefined, engine: rows.find((r) => r.engine)?.engine ?? null, runner: `Node ${process.version}, ${concurrency} child processes on ${os.cpus().length} CPUs (${os.cpus()[0]?.model ?? 'unknown'})` }, seed: specs.plan?.seed ?? null, ranges: specs.plan?.ranges ?? null, requested: specs.length, rows: rows.slice().sort((a, b) => a.index - b.index), counts: core.batchCounts(rows, specs.length), wallMs: Date.now() - started, finishedAt: core.batchCounts(rows, specs.length).allRun ? new Date().toISOString() : null }); writeFileSync(out, `${JSON.stringify(body, null, 1)}\n`); };
  await pool(specs, concurrency, (s) => child(s), (r, i) => {
    rows.push({ index: specs[i].index, label: specs[i].label ?? null, inputs: core.normalizeInputs(specs[i].inputs), push: r.push ?? null, engine: r.provenanceEngine ?? null, wallMs: r.wallMs, timing: r.timing ?? null, ...compactOutcome(r) });
    console.error(`${rows.length}/${specs.length} #${specs[i].index}: ${rows.at(-1).status} pickup=${rows.at(-1).pickup} delivered=${rows.at(-1).delivered} ${r.wallMs} ms`);
    write();
  });
  write();
  console.log(JSON.stringify(core.batchCounts(rows, specs.length)));
} else {
  console.error('Usage: run.mjs provenance|case|preset|batch|push');
  process.exit(2);
}
