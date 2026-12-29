// Versioned deterministic grip suite (WH-RAL-20261229), separate from the tutorial case. The specification
// (sampling, seed, strata and caps) is fixed in GRIP_SUITE before any result is computed; results are recomputed by
// the engine, never edited. A 16-setting sweep per case decides feasibility; its answers never reach a strategy.
import { makeTask, rng, runStrategy, SCHEMA, SCHEMA_VERSION } from './contract.js';
import * as grip from './grip.js';

export const GRIP_SUITE = Object.freeze({
  id: 'grip-suite-v1', version: '1.0.0', seed: 20261229, template: 'grip',
  cases: 30,
  strata: [
    { id: 'low-friction', count: 10, friction: [0.05, 0.15] },
    { id: 'mid-friction', count: 10, friction: [0.15, 0.35] },
    { id: 'high-friction', count: 10, friction: [0.35, 0.6] },
  ],
  sampling: { massKg: [0.2, 1.2, 3], offsetMm: [0, 40, 0], friction: 'stratum range, 2 decimals', order: 'one mulberry32 stream from the seed, per case: mass, offset, friction' },
  caps: { forceN: [1, 16], attempts: 3, repeats: 'not allowed', sweep: 'every whole newton 1 to 16' },
  acceptance: 'lab rule: lift at least 160 mm and both contacts above 0.01 N at every one of the 121 samples of the final 0.5 s',
  strategies: ['fixed-10', 'interval'],
  note: 'Specified before measuring. Interval search is a heuristic unless the sweep shows the passing forces form one upper interval for a case.',
});

const pick = (r, [lo, hi], dp) => { const f = 10 ** dp; return Math.round((lo + r() * (hi - lo)) * f) / f; };

/** The case list is a pure function of the specification. */
export function suiteCases(spec = GRIP_SUITE) {
  const r = rng(spec.seed);
  const out = [];
  for (const s of spec.strata) for (let k = 0; k < s.count; k++) {
    const massKg = pick(r, spec.sampling.massKg.slice(0, 2), spec.sampling.massKg[2]);
    const offsetMm = pick(r, spec.sampling.offsetMm.slice(0, 2), 0);
    const friction = pick(r, s.friction, 2);
    const caseId = `${spec.id}-${String(out.length + 1).padStart(2, '0')}`;
    out.push({ caseId, stratum: s.id, task: makeTask(grip.adapter, { ...grip.REFERENCE, title: `Suite case ${out.length + 1}`, caseId, seed: null, massKg, offsetMm, friction, attempts: spec.caps.attempts, forceMin: spec.caps.forceN[0], forceMax: spec.caps.forceN[1] }) });
  }
  return out;
}

export const strategyFor = (id) => ({ 'fixed-10': () => grip.fixedForce(10), interval: () => grip.intervalSearch() })[id]();

async function sweepCase(engine, task, signal) {
  const rows = [];
  for (let f = task.actionSpace.fields[0].min; f <= task.actionSpace.fields[0].max; f++) {
    if (signal?.aborted) return null;
    const inputs = grip.inputs(task, { forceN: f });
    const g = grip.grade(task, inputs, await engine.run(inputs, { signal }));
    rows.push({ forceN: f, pass: g.verdict.pass, minLiftMm: g.measurements.minLiftMm });
  }
  return rows;
}

/** Run the suite. Cancelling keeps finished cases and marks the rest missing; nothing is filled in. */
export async function runSuite({ engine, spec = GRIP_SUITE, signal, onProgress, clock }) {
  const cases = suiteCases(spec);
  const rows = [];
  let done = 0;
  const total = cases.length * (16 + spec.strategies.length);
  for (const c of cases) {
    const row = { caseId: c.caseId, stratum: c.stratum, taskId: c.task.id, inputs: { massKg: c.task.params.massKg, offsetMm: c.task.params.offsetMm, friction: c.task.hidden.friction }, sweep: null, runs: {} };
    rows.push(row);
    row.sweep = await sweepCase(engine, c.task, signal);
    if (!row.sweep) break;
    done += 16; onProgress?.({ done, total, caseId: c.caseId });
    for (const sid of spec.strategies) {
      if (signal?.aborted) break;
      try {
        const ep = await runStrategy({ adapter: grip.adapter, task: c.task, strategy: strategyFor(sid), engine, signal, clock });
        row.runs[sid] = { episodeId: ep.id, status: ep.status, actor: ep.actor, forces: ep.attempts.map((a) => a.action.forceN), verdicts: ep.attempts.map((a) => a.verdict.pass), outcome: ep.outcome, simulatedS: ep.timings.simulatedS, engineWallMs: ep.timings.engineWallMs };
      } catch (error) {
        if (error?.code === 'interrupted') break;
        row.runs[sid] = { status: 'invalid', error: error.message };
      }
      done += 1; onProgress?.({ done, total, caseId: c.caseId });
    }
  }
  return summarise(spec, cases, rows);
}

/** Per-case facts from the sweep and the two runs, then paired summaries. Missing runs stay missing. */
export function summarise(spec, cases, rows) {
  const byId = new Map(rows.map((r) => [r.caseId, r]));
  const out = cases.map((c) => {
    const r = byId.get(c.caseId) ?? { caseId: c.caseId, stratum: c.stratum, taskId: c.task.id, sweep: null, runs: {} };
    const passing = r.sweep ? r.sweep.filter((s) => s.pass).map((s) => s.forceN) : null;
    const feasible = passing ? passing.length > 0 : null;
    const lowest = passing?.length ? Math.min(...passing) : null;
    // Monotone: every force at or above the lowest passing force also passes.
    const monotone = passing ? (passing.length === 0 || passing.length === 17 - lowest) : null;
    const per = Object.fromEntries(spec.strategies.map((sid) => {
      const run = r.runs[sid];
      if (!run || run.status !== 'completed') return [sid, { missing: true, status: run?.status ?? 'missing' }];
      const best = run.outcome.bestSuccessfulForceN;
      return [sid, { missing: false, attempts: run.outcome.attemptsUsed, success: run.outcome.success, bestForceN: best, gapToLowestFeasibleN: best != null && lowest != null ? best - lowest : null, failures: run.outcome.failures, forces: run.forces, simulatedS: run.simulatedS }];
    }));
    const [a, b] = spec.strategies;
    const complete = !per[a].missing && !per[b].missing;
    return { caseId: c.caseId, stratum: c.stratum, taskId: c.task.id, inputs: r.inputs ?? null, sweepDone: Boolean(r.sweep), passingForcesN: passing, feasible, lowestFeasibleN: lowest, monotone, strategies: per, complete,
      paired: complete ? { attemptsBminusA: per[b].attempts - per[a].attempts, successA: per[a].success, successB: per[b].success, bestForceBminusA: per[a].bestForceN != null && per[b].bestForceN != null ? per[b].bestForceN - per[a].bestForceN : null } : null };
  });
  const group = (list) => {
    const stats = Object.fromEntries(spec.strategies.map((sid) => {
      const runs = list.map((c) => c.strategies[sid]).filter((s) => !s.missing);
      return [sid, { runs: runs.length, successes: runs.filter((s) => s.success).length, attempts: runs.reduce((n, s) => n + s.attempts, 0), failures: runs.reduce((n, s) => n + s.failures, 0), atLowestFeasible: runs.filter((s) => s.gapToLowestFeasibleN === 0).length }];
    }));
    return { cases: list.length, complete: list.filter((c) => c.complete).length, ...stats };
  };
  const feasibleCases = out.filter((c) => c.feasible === true), infeasible = out.filter((c) => c.feasible === false);
  return {
    schema: SCHEMA, schemaVersion: SCHEMA_VERSION, kind: 'suite-results', suite: { ...spec }, engine: null,
    cases: out,
    summary: {
      all: group(out), feasible: group(feasibleCases), infeasible: group(infeasible),
      missingSweeps: out.filter((c) => !c.sweepDone).map((c) => c.caseId),
      incompletePairs: out.filter((c) => !c.complete).map((c) => c.caseId),
      nonMonotone: out.filter((c) => c.monotone === false).map((c) => c.caseId),
    },
  };
}
