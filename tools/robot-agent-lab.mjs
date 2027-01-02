#!/usr/bin/env node
// Robot Agent Lab fixtures and reference checks (WH-RAL-20261229).
//   node --no-warnings tools/robot-agent-lab.mjs record     regenerate the recorded fixtures from the pinned engine
//   node --no-warnings tools/robot-agent-lab.mjs --check    recompute and fail if any fixture differs
//   node --no-warnings tools/robot-agent-lab.mjs sweep [--mass 0.5 --friction 0.23 --offset 0]
// Every value in a fixture is computed by the engine here; nothing is typed in by hand.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { canonical, makeTask, runStrategy, SCHEMA, SCHEMA_VERSION } from '../simulators/assets/robot-agent-lab/contract.js';
import * as grip from '../simulators/assets/robot-agent-lab/grip.js';
import { directGripEngine } from '../simulators/assets/robot-agent-lab/engines.js';
import { compact } from '../simulators/assets/robot-agent-lab/replay.js';
import { runSuite } from '../simulators/assets/robot-agent-lab/suite.js';

const root = new URL('../', import.meta.url);
export const GRIP_FIXTURE = 'simulators/assets/robot-agent-lab/fixtures/grip-reference.json';
export const SUITE_FIXTURE = 'simulators/assets/robot-agent-lab/fixtures/grip-suite-v1.json';
const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? Number(process.argv[i + 1]) : d; };

export async function gripEngine() {
  const physics = await import('../simulators/assets/rapier/physics.js');
  return directGripEngine(physics, await physics.init());
}
export const fixedClock = () => { let t = 0; return () => t; };

export async function sweep(engine, task) {
  const { min, max } = task.actionSpace.fields[0];
  const rows = [];
  for (let f = min; f <= max; f++) {
    const inputs = grip.inputs(task, { forceN: f });
    const g = grip.grade(task, inputs, await engine.run(inputs));
    rows.push({ forceN: f, pass: g.verdict.pass, minLiftMm: g.measurements.minLiftMm, minContactN: g.measurements.minContactN, firstFailureS: g.measurements.firstFailure?.tS ?? null });
  }
  return rows;
}

export async function buildGripFixture(engine) {
  const task = makeTask(grip.adapter, grip.REFERENCE);
  const runs = [];
  for (const forceN of [11, 12]) {
    const inputs = grip.inputs(task, { forceN });
    const record = await engine.run(inputs);
    const g = grip.grade(task, inputs, record);
    runs.push({ label: `${forceN} N per jaw`, action: { forceN }, measurements: g.measurements, verdict: g.verdict, recording: compact(record) });
  }
  const run = (strategy) => runStrategy({ adapter: grip.adapter, task, strategy, engine, clock: fixedClock() });
  const codex = await run(grip.recordedDecisions(grip.CODEX_REFERENCE.forces, grip.CODEX_REFERENCE.actor));
  const fixed = await run(grip.fixedForce(10));
  const interval = await run(grip.intervalSearch());
  return {
    schema: SCHEMA, schemaVersion: SCHEMA_VERSION, kind: 'fixture', name: 'grip-reference',
    generatedBy: 'node --no-warnings tools/robot-agent-lab.mjs record', engine: engine.describe(),
    note: 'Recorded simulation. Every number was computed by the pinned Rapier engine with the lab physics module; wall times are not recorded in fixtures.',
    task, comparison: runs,
    episodes: { codex, fixed, interval },
    sweep: { note: 'Every allowed force on the reference case. Answers, never shown to an actor during an episode.', rows: await sweep(engine, task) },
  };
}

/** Suite results without wall times, so a fresh computation can be compared byte for byte. */
export async function buildSuiteFixture(engine) {
  const t0 = performance.now();
  const results = await runSuite({ engine, clock: fixedClock() });
  const wallMs = performance.now() - t0;
  for (const c of results.cases) for (const s of Object.values(c.strategies)) delete s.engineWallMs;
  return { fixture: { ...results, engine: engine.describe(), generatedBy: 'node --no-warnings tools/robot-agent-lab.mjs suite' }, wallMs };
}

export const serialise = (value) => JSON.stringify(value) + '\n';
export const sha256 = (text) => createHash('sha256').update(text).digest('hex');

if (import.meta.url === `file://${process.argv[1]}`) {
  const engine = await gripEngine();
  const mode = process.argv[2];
  if (mode === 'sweep') {
    const task = makeTask(grip.adapter, { ...grip.REFERENCE, massKg: arg('mass', 0.5), friction: arg('friction', 0.23), offsetMm: arg('offset', 0) });
    for (const r of await sweep(engine, task)) console.log(`${String(r.forceN).padStart(2)} N  ${r.pass ? 'held    ' : 'not held'}  min lift ${r.minLiftMm.toFixed(3)} mm  min contact ${Math.min(...r.minContactN).toFixed(4)} N`);
  } else if (mode === 'suite' || (mode === '--check' && process.argv.includes('--suite'))) {
    const { fixture, wallMs } = await buildSuiteFixture(engine);
    const out = serialise(fixture);
    const file = new URL(SUITE_FIXTURE, root);
    const s = fixture.summary;
    console.log(`Suite ${fixture.suite.id}: ${fixture.cases.length} cases, ${s.feasible.cases} feasible, ${s.infeasible.cases} infeasible, ${s.incompletePairs.length} incomplete pairs, non-monotone ${s.nonMonotone.length}. Wall time ${Math.round(wallMs)} ms (not stored).`);
    if (mode === '--check') {
      if (readFileSync(file, 'utf8') !== out) throw new Error(`${SUITE_FIXTURE} differs from a fresh computation.`);
      console.log(`${SUITE_FIXTURE} matches a fresh computation (sha256 ${sha256(out).slice(0, 16)}).`);
    } else { writeFileSync(file, out); console.log(`Wrote ${SUITE_FIXTURE} (sha256 ${sha256(out).slice(0, 16)}, ${out.length} bytes).`); }
  } else {
    const out = serialise(await buildGripFixture(engine));
    const file = new URL(GRIP_FIXTURE, root);
    if (process.argv.includes('--check')) {
      const current = readFileSync(file, 'utf8');
      if (current !== out) throw new Error(`${GRIP_FIXTURE} differs from a fresh computation. Run node --no-warnings tools/robot-agent-lab.mjs record and review the change.`);
      console.log(`${GRIP_FIXTURE} matches a fresh computation (sha256 ${sha256(out).slice(0, 16)}, ${out.length} bytes).`);
    } else if (mode === 'record') {
      writeFileSync(file, out);
      console.log(`Wrote ${GRIP_FIXTURE} (sha256 ${sha256(out).slice(0, 16)}, ${out.length} bytes).`);
    } else throw new Error('Usage: robot-agent-lab.mjs record | --check | sweep');
  }
}
