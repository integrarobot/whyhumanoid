#!/usr/bin/env node
// Robot Agent Lab, tasks B and C fixtures (WH-RAL-20261229). No physics here: the G1 decisions are scored on the
// recorded MuJoCo runs (g1-delivery.json, g1-batch-evidence.json, made by tools/robot-agent-lab-g1.mjs) and the
// dispatch task runs the lab's palletizing model, which takes milliseconds.
//   node --no-warnings tools/robot-agent-lab-tasks.mjs [--check]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { makeTask, runStrategy, SCHEMA, SCHEMA_VERSION } from '../simulators/assets/robot-agent-lab/contract.js';
import * as g1 from '../simulators/assets/robot-agent-lab/g1.js';
import * as dispatch from '../simulators/assets/robot-agent-lab/dispatch.js';
import { normalizeTarget } from '../simulators/assets/humanoid-skills-core.js';
// The acceptance batch ran with the default delivery zone.
const batchTarget = (r) => r.target ?? normalizeTarget({});

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
export const G1_CASES = 'simulators/assets/robot-agent-lab/fixtures/g1-delivery.json';
export const G1_BATCH = 'simulators/assets/robot-agent-lab/fixtures/g1-batch-evidence.json';
export const G1_DECISIONS = 'simulators/assets/robot-agent-lab/fixtures/g1-decisions.json';
export const DISPATCH = 'simulators/assets/robot-agent-lab/fixtures/dispatch-reference.json';
const fixedClock = () => () => 0;
const sha256 = (t) => createHash('sha256').update(t).digest('hex');
const serialise = (v) => `${JSON.stringify(v)}\n`;
const CLASSES = ['correct acceptance', 'false acceptance', 'correct rejection', 'false rejection', 'unresolved'];

/** The store of recorded runs a page can verify against: the paired cases and every batch row. */
export function g1Store(cases, batch) {
  const store = {};
  for (const [k, c] of Object.entries(cases.cases)) store[`g1-paired-${k}`] = { inputs: c.inputs, target: c.target, evidence: c.evidence, title: k === 'original' ? 'G1 delivery, default zone' : 'G1 delivery, zone moved to x = -0.85 m' };
  for (const r of batch?.rows ?? []) if (r.evidence) store[`g1-batch-${String(r.index).padStart(3, '0')}`] = { inputs: r.inputs, target: batchTarget(r), evidence: r.evidence, title: `Acceptance batch row ${r.index}` };
  return store;
}
const taskFor = (id, c, build) => makeTask(g1.adapter, g1.taskSpec(id, c.title, c, build));

export async function buildG1Decisions() {
  const cases = JSON.parse(read(G1_CASES));
  const build = cases.provenance.engineBuild, engine = g1.evidenceEngine(build);
  const run = (task, strategy) => runStrategy({ adapter: g1.adapter, task, strategy, engine, clock: fixedClock() });
  const paired = {};
  for (const [k, c] of Object.entries(cases.cases)) {
    const task = taskFor(`g1-paired-${k}`, { ...c, title: k === 'original' ? 'G1 delivery, default zone' : 'G1 delivery, zone moved to x = -0.85 m' }, build);
    paired[k] = { taskId: task.id, episodes: { pickupOnly: await run(task, g1.pickupOnly()), evidenceAware: await run(task, g1.evidenceAware()) } };
  }
  let batch = null;
  if (existsSync(new URL(G1_BATCH, root))) {
    const text = read(G1_BATCH), b = JSON.parse(text);
    if (b.provenance.codeSha256 !== cases.provenance.codeSha256) throw new Error('The batch evidence and the paired runs use different Humanoid Skills code.');
    const rows = [], counts = { pickupOnly: Object.fromEntries(CLASSES.map((c) => [c, 0])), evidenceAware: Object.fromEntries(CLASSES.map((c) => [c, 0])) };
    for (const r of b.rows) {
      if (!r.evidence) { rows.push({ index: r.index, status: 'not scored', reason: r.reason }); continue; }
      const c = { inputs: r.inputs, target: batchTarget(r), evidence: r.evidence, title: `Acceptance batch row ${r.index}` };
      const task = taskFor(`g1-batch-${String(r.index).padStart(3, '0')}`, c, build);
      const a = await run(task, g1.pickupOnly()), e = await run(task, g1.evidenceAware());
      counts.pickupOnly[a.outcome.classification]++; counts.evidenceAware[e.outcome.classification]++;
      rows.push({ index: r.index, taskId: task.id, delivered: r.evidence.truth.delivered, pickupPassed: r.evidence.truth.pickupPassed, reasons: r.evidence.truth.reasons.map((x) => `${x.stage}:${x.criterion}`), pickupOnly: a.outcome.classification, evidenceAware: e.outcome.classification, evidenceAwareRequests: e.outcome.requests.length, evidenceAwareFirstFailedCheck: e.outcome.decision === 'reject' ? e.outcome.requests.at(-1) ?? 'pickup' : null });
    }
    batch = { source: { file: G1_BATCH, sha256: sha256(text), of: b.source }, recomputed: b.recomputed, counts, rows };
  }
  return { schema: SCHEMA, schemaVersion: SCHEMA_VERSION, kind: 'fixture', name: 'g1-decisions', generatedBy: 'node --no-warnings tools/robot-agent-lab-tasks.mjs', provenance: cases.provenance, paired, batch };
}

export async function buildDispatch() {
  const task = makeTask(dispatch.adapter, dispatch.REFERENCE), engine = dispatch.modelEngine();
  const grade = async (secondsPerBox, amrCycleS) => { const i = { secondsPerBox, amrCycleS }; const g = dispatch.grade(task, i, await engine.run(i)); return { secondsPerBox, amrCycleS, measurements: g.measurements, verdict: g.verdict }; };
  const presets = [];
  for (const p of dispatch.PRESETS) presets.push({ id: p.id, label: p.label, ...(await grade(p.secondsPerBox, p.amrCycleS)) });
  const run = (strategy) => runStrategy({ adapter: dispatch.adapter, task, strategy, engine, clock: fixedClock() });
  const sweep = [];
  for (let c = task.actionSpace.fields[0].min; c <= task.actionSpace.fields[0].max; c++) { const r = await grade(task.params.secondsPerBox, c); const m = r.measurements; sweep.push({ amrCycleS: c, completed: m.completed, delivered: m.delivered, inTransit: m.inTransit, waitingAtPosition: m.waitingAtPosition, blockedS: m.blockedS, pass: r.verdict.pass, eventAt120: m.events.some((e) => [e.fullAt, e.pickupAt, e.arriveAt].includes(120)) }); }
  return { schema: SCHEMA, schemaVersion: SCHEMA_VERSION, kind: 'fixture', name: 'dispatch-reference', generatedBy: 'node --no-warnings tools/robot-agent-lab-tasks.mjs', engine: engine.describe(), task, presets, episodes: { fixed: await run(dispatch.fixedBaseline()), queue: await run(dispatch.queueObserver()) }, sweep };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const check = process.argv.includes('--check');
  for (const [file, build] of [[G1_DECISIONS, buildG1Decisions], [DISPATCH, buildDispatch]]) {
    const out = serialise(await build());
    if (check) {
      if (read(file) !== out) { console.error(`${file} differs from a fresh computation.`); process.exit(1); }
      console.log(`${file} matches (sha256 ${sha256(out).slice(0, 16)}).`);
    } else { writeFileSync(new URL(file, root), out); console.log(`Wrote ${file} (sha256 ${sha256(out).slice(0, 16)}, ${out.length} bytes).`); }
  }
}
