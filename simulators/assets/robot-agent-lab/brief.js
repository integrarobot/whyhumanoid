// Supplier test brief and structured results (WH-RAL-20261229). Pure: the browser and Node build the same text from
// the same task and evidence. It describes a simulated test and the questions a physical pilot must answer; it is
// not a supplier result, a rating or a recommendation.
import { SCHEMA, SCHEMA_VERSION } from './contract.js';

const line = (k, v) => `${k}: ${v}`;

/** evidence: { kind: 'session'|'suite'|'none', episode?, suite? } */
export function buildBrief(task, evidence = { kind: 'none' }) {
  const a = task.acceptance, f = task.actionSpace.fields[0];
  const configuration = {
    template: `${task.template} ${task.templateVersion}`, taskRevision: task.id, engine: `${task.engine.name} ${task.engine.version}`,
    object: `rigid cube, ${task.params.massKg.toFixed(3)} kg, 80 mm side, grasp offset ${task.params.offsetMm} mm above centre`,
    decision: `${f.label ?? f.name}, whole ${f.unit} from ${f.min} to ${f.max}`,
    controller: task.engine.controller, hiddenInputs: task.observation.hidden,
  };
  if (evidence.kind === 'suite' && evidence.suite) {
    const sp = evidence.suite.suite;
    configuration.object = `${sp.cases} rigid 80 mm cubes, mass ${sp.sampling.massKg[0]} to ${sp.sampling.massKg[1]} kg, grasp offset ${sp.sampling.offsetMm[0]} to ${sp.sampling.offsetMm[1]} mm, friction ${sp.strata.map((x) => x.friction.join(' to ')).join(', ')} (suite ${sp.id}, seed ${sp.seed})`;
  }
  const trials = { perAttempt: `one fresh ${task.engine.durationS} s trial at ${Math.round(1 / task.engine.dtS)} Hz (${task.engine.samples} samples)`, attemptsAllowed: task.budget.attempts, reset: 'every attempt starts from the same initial state' };
  const measurement = `${a.rule} Graded on unrounded engine values; the first failing sample and its reason are reported.`;
  let results = null, denominators = null, failures = [];
  if (evidence.kind === 'session' && evidence.episode) {
    const ep = evidence.episode;
    results = ep.attempts.map((x) => ({ attempt: x.index + 1, forceN: x.action.forceN, minLiftMm: round(x.measurements.minLiftMm), minContactN: round(Math.min(...x.measurements.minContactN)), pass: x.verdict.pass }));
    denominators = { attempts: ep.attempts.length, holds: ep.attempts.filter((x) => x.verdict.pass).length, cases: 1 };
    failures = ep.attempts.filter((x) => !x.verdict.pass).map((x) => `Attempt ${x.index + 1} at ${x.action.forceN} N: ${x.verdict.reason}`);
  } else if (evidence.kind === 'suite' && evidence.suite) {
    const s = evidence.suite.summary;
    denominators = { cases: s.all.cases, feasibleBySweep: s.feasible.cases, infeasibleBySweep: s.infeasible.cases, completePairs: s.all.complete, missing: s.incompletePairs.length };
    results = Object.fromEntries(evidence.suite.suite.strategies.map((sid) => [sid, { successesOnFeasible: `${s.feasible[sid].successes} of ${s.feasible[sid].runs}`, attempts: s.all[sid].attempts, failedAttempts: s.all[sid].failures }]));
    failures = [`${s.infeasible.cases} cases hold at no force from 1 to 16 N; both strategies fail them, as they must.`];
  }
  const limits = [
    'Simulated rigid-body contact with one friction coefficient; no pad deformation, wear, sensing or actuator model beyond the closing force.',
    'A simulated hold is not a gripper rating, a supplier result or a safety, throughput or reliability claim.',
    'Results hold only for this task revision; a changed rule or input is a new revision.',
  ];
  const questions = [
    'Which objects, masses and surface conditions (dust, oil, film, wear) will the gripper meet, and how were they measured?',
    'What closing force or current limit does the controller command, and how is it verified on the actual gripper?',
    'How is slip detected on the real cell: lift height, tactile, force/torque or vision, and at what sample rate?',
    'What is the acceptance window, the number of trials and the failure definition in the physical test?',
    'What happens after a slip: stop, retry, alarm? Who resets, and how long does it take?',
    'Which trials will be repeated with fresh resets, and how are failed trials kept in the record?',
  ];
  const structured = { schema: SCHEMA, schemaVersion: SCHEMA_VERSION, kind: 'supplier-brief', purpose: task.purpose, title: task.title, configuration, trials, denominators, results, failures, measurementProcedure: measurement, limits, physicalPilotQuestions: questions, evidenceKind: evidence.kind };
  const text = [
    `whyhumanoid Robot Agent Lab: supplier test brief`,
    `Task: ${task.title}`,
    `Purpose: ${task.purpose}`,
    '', 'Configuration',
    ...Object.entries(configuration).map(([k, v]) => line(`- ${k}`, Array.isArray(v) ? v.join(', ') : v)),
    '', 'Trials',
    ...Object.entries(trials).map(([k, v]) => line(`- ${k}`, v)),
    '', 'Measurement procedure', measurement,
    '', 'Simulated evidence',
    ...(evidence.kind === 'none' ? ['None attached: this brief describes the test only.'] : evidenceLines(evidence.kind, denominators, results)),
    ...(failures.length ? ['', 'Failures kept in the record', ...failures.map((x) => `- ${x}`)] : []),
    '', 'Limits', ...limits.map((x) => `- ${x}`),
    '', 'Questions for a physical pilot', ...questions.map((x, i) => `${i + 1}. ${x}`),
    '', 'Generated locally in the browser. Nothing was sent or stored.',
  ].join('\n');
  return { text, structured };
}
const round = (n) => Math.round(n * 1000) / 1000;
function evidenceLines(kind, denominators, results) {
  const d = Object.entries(denominators).map(([k, v]) => `${k} ${v}`).join(', ');
  if (kind === 'session') return [`Denominators: ${d}.`, ...results.map((r) => `- Attempt ${r.attempt}: ${r.forceN} N, minimum lift ${r.minLiftMm} mm, minimum contact ${r.minContactN} N, ${r.pass ? 'held' : 'not held'}.`)];
  return [`Denominators: ${d}.`, ...Object.entries(results).map(([sid, r]) => `- ${sid}: held on ${r.successesOnFeasible} feasible cases; ${r.attempts} attempts, ${r.failedAttempts} failed.`)];
}
