// Humanoid Skills Lab (WH-HSL-20261218): engine-backed checks with the real MuJoCo WebAssembly build.
// A fresh rerun reproduces a recorded preset run exactly; replay poses come from recorded qpos only;
// cancellation, a missing model and the push are handled without inventing results. About a minute.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const core = await import(new URL('simulators/assets/humanoid-skills-core.js', root));
const { createSkillRun, createPoseSolver } = await import(new URL('simulators/assets/humanoid-skills-sim.js', root));
const preset = JSON.parse(readFileSync(new URL('simulators/assets/humanoid-skills/preset-x-offsets.json', root), 'utf8'));
const byLabel = Object.fromEntries(preset.runs.map((r) => [r.label, r]));
const pageProvenance = JSON.parse(readFileSync(new URL('simulators/assets/humanoid-skills/provenance.json', root), 'utf8'));
// Exports are JSON: compare after a JSON round trip (which maps -0 to 0); every other value stays exact.
const asJSON = (v) => JSON.parse(JSON.stringify(v));
const fetchAsset = async (url) => {
  const u = new URL(url, 'https://local.invalid');
  try { return new Response(readFileSync(u.protocol === 'file:' ? u : new URL(u.pathname.slice(1), root))); } catch { return new Response('missing', { status: 404 }); }
};

test('a fresh rerun of X=-5 cm reproduces the recorded outcome and trace exactly', { timeout: 240000 }, async () => {
  const recorded = byLabel['X -5 cm'];
  const run = await createSkillRun({ inputs: recorded.run.inputs, target: recorded.run.target, fetchAsset });
  try {
    while (!run.advance(1000).done) { /* every step */ }
    const fresh = run.result();
    assert.deepEqual(asJSON(fresh.outcome), recorded.run.outcome);
    for (const f of [...core.TRACE_FIELDS, 'basePos', 'baseQuat']) assert.deepEqual(asJSON(fresh.trace[f]), recorded.trace[f], `trace ${f}`);
    assert.equal(run.provenance().engine.version, recorded.provenance.engine.version);
  } finally { run.dispose(); }
});

test('cancelling stops stepping, is never scored and cannot be exported as a result', { timeout: 60000 }, async () => {
  const run = await createSkillRun({ inputs: {}, fetchAsset });
  try {
    assert.equal(run.advance(300).step, 300);
    run.cancel();
    assert.equal(run.advance(300).step, 300, 'no step after cancel');
    const r = run.result();
    assert.equal(r.outcome.status, 'cancelled');
    assert.equal(r.outcome.scored, false);
    assert.equal(r.outcome.pickup, undefined);
    const body = core.sealExport({ schema: core.RUN_SCHEMA, schemaVersion: 1, provenance: { ...pageProvenance, files: undefined, ...run.provenance() }, run: { status: r.outcome.status, inputs: r.inputs, target: r.target, outcome: r.outcome }, trace: r.trace });
    assert.throws(() => core.readExport(JSON.stringify(body)), /The run is cancelled/);
    assert.throws(() => core.readExport(JSON.stringify(body), { provenance: { ...pageProvenance, engineVersion: '4.0.1' } }), /The run is cancelled/);
  } finally { run.dispose(); }
  assert.throws(() => run.advance(1), /disposed/);
});

test('replay poses come from recorded qpos through kinematics and match the recorded box pose', { timeout: 60000 }, async () => {
  const solver = await createPoseSolver({ fetchAsset });
  try {
    const tr = byLabel['X 0 cm'].trace, n = solver.geometry.length, box = solver.geometry.findIndex((g) => g.name === 'obj');
    assert.ok(box >= 0);
    const poses = solver.poses(tr.qpos);
    assert.equal(poses.length, tr.t.length * n * 7);
    for (let f = 0; f < tr.t.length; f++) {
      const o = (f * n + box) * 7;
      for (let k = 0; k < 3; k++) assert.ok(Math.abs(poses[o + k] - tr.box[f][k]) < 1e-4, `frame ${f} position ${k}`);
      const dot = Math.abs(tr.boxQuat[f].reduce((s, v, k) => s + v * poses[o + 3 + k], 0));
      assert.ok(dot > 1 - 1e-4, `frame ${f} orientation`);
    }
    assert.throws(() => solver.poses([[1, 2, 3]]), /does not match the model/);
    assert.throws(() => solver.poses([tr.qpos[0].map(() => Number.NaN)]), /does not match the model/);
  } finally { solver.dispose(); }
});

test('a missing model file fails to load with a clear error and no result', { timeout: 60000 }, async () => {
  const broken = (url) => (String(url).includes('ground_box.xml') ? Promise.resolve(new Response('', { status: 404 })) : fetchAsset(url));
  await assert.rejects(createSkillRun({ inputs: {}, fetchAsset: broken }), /could not be loaded/);
});

test('the push is applied to the pelvis along world +Y for exactly its duration, and logged', { timeout: 60000 }, async () => {
  const run = await createSkillRun({ inputs: {}, push: { forceN: 80, startS: 0.5, durationS: 0.1, recoveryWindowS: 0.2 }, fetchAsset, recordTrace: false });
  try {
    run.advance(900);
    const pushed = run.result().outcome;
    assert.equal(pushed.status, 'incomplete');
    const log = run.result().push;
    assert.equal(log.appliedSteps, 100);
    assert.ok(Math.abs(log.appliedFromS - 0.5) < 1e-9);
    assert.ok(Math.abs(log.appliedToS - 0.6) < 1e-9);
    assert.equal(log.fallWithinRecovery, false, '80 N for 0.1 s at 0.5 s did not topple the robot within 0.2 s');
    assert.equal(run.world.data.xfrc_applied.reduce((s, v) => s + Math.abs(v), 0), 0, 'no residual force');
  } finally { run.dispose(); }
});

test('disposing a run removes its in-memory model files, so repeated runs in one worker do not accumulate', { timeout: 60000 }, async () => {
  const { vfsFileCount } = await import(new URL('simulators/assets/humanoid-skills-sim.js', root));
  const baseline = await vfsFileCount();
  for (let i = 0; i < 2; i++) {
    const run = await createSkillRun({ inputs: {}, fetchAsset, recordTrace: false });
    assert.ok(await vfsFileCount() > baseline, 'the world wrote its files');
    run.dispose();
    assert.equal(await vfsFileCount(), baseline);
  }
});
