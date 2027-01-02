// Supplier test brief and structured results (WH-RAL-20261229). Pure: the browser and Node build the same text from
// the same task and evidence. It describes a simulated test and the questions a physical pilot must answer; it is
// not a supplier result, a rating or a recommendation.
import { SCHEMA, SCHEMA_VERSION } from './contract.js';

const line = (k, v) => `${k}: ${v}`;

/** evidence: { kind: 'session'|'suite'|'none', episode?, suite? } for grip; { kind: 'episodes'|'none', episodes? } for the
 * G1 delivery and pallet dispatch templates (several actors on the same task revision). */
export function buildBrief(task, evidence = { kind: 'none' }) {
  if (task.template === 'g1-delivery') return g1Brief(task, evidence);
  if (task.template === 'palletizing-dispatch') return dispatchBrief(task, evidence);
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
  return assemble(task, evidence.kind, { configuration, trials, denominators, results, failures, measurement, limits, questions, evidenceText: evidence.kind === 'none' ? null : evidenceLines(evidence.kind, denominators, results) });
}

function assemble(task, evidenceKind, { configuration, trials, denominators, results, failures, measurement, limits, questions, evidenceText }) {
  const structured = { schema: SCHEMA, schemaVersion: SCHEMA_VERSION, kind: 'supplier-brief', template: `${task.template} ${task.templateVersion}`, taskRevision: task.id, purpose: task.purpose, title: task.title, configuration, trials, denominators, results, failures, measurementProcedure: measurement, limits, physicalPilotQuestions: questions, evidenceKind };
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
    ...(evidenceText ?? ['None attached: this brief describes the test only.']),
    ...(failures.length ? ['', 'Failures kept in the record', ...failures.map((x) => `- ${x}`)] : []),
    '', 'Limits', ...limits.map((x) => `- ${x}`),
    '', 'Questions for a physical pilot', ...questions.map((x, i) => `${i + 1}. ${x}`),
    '', 'Generated locally in the browser. Nothing was sent or stored.',
  ].join('\n');
  return { text, structured };
}
const round = (n) => Math.round(n * 1000) / 1000;

// Several actors on one task revision: each episode keeps its own actor, decisions and graded outcome.
function episodeRows(task, episodes, describe) {
  const own = (episodes ?? []).filter((e) => e && e.taskId === task.id);
  return own.map((e) => ({ actor: `${e.actor.name} (${e.actor.type}, version ${e.actor.version}, identity ${e.actor.identity ?? 'self-reported'})`, episode: e.id, ...describe(e) }));
}

function g1Brief(task, evidence) {
  const p = task.params, t = p.target, i = p.inputs;
  const configuration = {
    template: `${task.template} ${task.templateVersion}`, taskRevision: task.id, engine: task.engine.build,
    robotAndPolicy: task.engine.controller,
    box: `offset ${i.offsetXcm} cm in X and ${i.offsetYcm} cm in Y from the default start, ${i.massKg} kg, friction ${i.friction}`,
    zone: `centred at (${t.centerXm}, ${t.centerYm}) m, half widths ${t.halfWidthXm} m by ${t.halfWidthYm} m, tilt tolerance ${t.tiltToleranceDeg}°, final window ${t.dwellS} s`,
    decision: `the inspector requests evidence (${task.actionSpace.fields[0].values.join(', ')}; ${task.acceptance.order}) and reports ${task.acceptance.report}; it never steers the robot`,
    hiddenInputs: task.observation.hidden,
  };
  const trials = { perEpisode: 'one recorded run, unchanged; each request reveals one evidence item once', requestsAllowed: task.budget.attempts, reset: 'every inspector reads the same recorded run' };
  const measurement = `${task.acceptance.rule} The graded verdict comes from the full-step evaluator and is revealed only after the report.`;
  let results = null, denominators = null, failures = [];
  if (evidence.kind === 'episodes') {
    results = episodeRows(task, evidence.episodes, (e) => ({ requests: e.outcome.requests.join(', ') || 'none', report: e.report?.decision ?? 'none', delivered: e.revealed?.delivered ?? null, classification: e.outcome.classification }));
    denominators = { recordedRuns: 1, inspectors: results.length, correct: results.filter((r) => r.classification.startsWith('correct')).length };
    failures = results.filter((r) => /false|unresolved/.test(r.classification)).map((r) => `${r.actor}: reported ${r.report}, ${r.classification}.`);
    const truth = (evidence.episodes ?? []).find((e) => e.taskId === task.id)?.revealed;
    if (truth && !truth.delivered) failures.unshift(`Robot outcome: not delivered (${truth.reasons.map((x) => `${x.stage} ${x.criterion}${x.time == null ? '' : ` at ${x.time} s`}`).join('; ')}). The inspector's report is graded separately from this outcome.`);
  }
  const limits = [
    'One published research policy in simulation, recorded once. It does not establish industrial reliability, safety or how the real G1 would handle a box.',
    'The inspector decides from evidence; it does not change the robot outcome. A correct rejection is not a delivery.',
    'Results hold only for this task revision; a changed zone, input or rule is a new revision.',
  ];
  const questions = [
    'How is the delivery zone defined on the floor, and with what tolerance is the box footprint measured?',
    'Which sensor confirms release, final pose and settling on the real cell, at what rate, and who reviews it?',
    'What tilt and margin are acceptable for the next process step, and what happens to a box that misses?',
    'Which box masses, frictions and start positions will the pilot sample, and how many runs per condition?',
    'How are false acceptances found after the fact, and who pays for a box accepted in error?',
    'Which runs will be repeated with fresh resets, and how are failed runs kept in the record?',
  ];
  return assemble(task, evidence.kind, { configuration, trials, denominators, results, failures, measurement, limits, questions,
    evidenceText: evidence.kind === 'episodes' ? [`Denominators: ${Object.entries(denominators).map(([k, v]) => `${k} ${v}`).join(', ')}.`, ...results.map((r) => `- ${r.actor}: requested ${r.requests}; reported ${r.report}; ${r.classification}.`)] : null });
}

function dispatchBrief(task, evidence) {
  const p = task.params, f = task.actionSpace.fields[0];
  const configuration = {
    template: `${task.template} ${task.templateVersion}`, taskRevision: task.id, engine: task.engine.build,
    process: `illustrative process with invented timings: ${p.positions} loading position, ${p.amrs} AMR, ${p.boxesPerPallet} boxes per pallet, ${p.secondsPerBox} s per box, ${p.horizonS} s horizon`,
    decision: `${f.label}, whole ${f.unit} from ${f.min} to ${f.max}`,
    hiddenInputs: task.observation.hidden.length ? task.observation.hidden : ['none'],
  };
  const trials = { perAttempt: task.budget.trial, attemptsAllowed: task.budget.attempts, reset: 'every attempt starts from an empty position' };
  const measurement = `${task.acceptance.rule} Completed, in-transit, delivered and blocked seconds are counted separately and checked against an independent event count.`;
  let results = null, denominators = null, failures = [];
  if (evidence.kind === 'episodes') {
    results = episodeRows(task, evidence.episodes, (e) => ({ cyclesTriedS: e.outcome.cyclesTriedS.join(', '), attemptsUsed: e.outcome.attemptsUsed, success: e.outcome.success, attempts: e.attempts.map((x) => ({ attempt: x.index + 1, amrCycleS: x.action.amrCycleS, completed: x.measurements.completed, delivered: x.measurements.delivered, inTransit: x.measurements.inTransit, blockedS: x.measurements.blockedS, pass: x.verdict.pass })) }));
    denominators = { strategies: results.length, attempts: results.reduce((n, r) => n + r.attemptsUsed, 0), succeeded: results.filter((r) => r.success).length };
    failures = (evidence.episodes ?? []).filter((e) => e.taskId === task.id).flatMap((e) => e.attempts.filter((x) => !x.verdict.pass).map((x) => `${e.actor.name}, attempt ${x.index + 1} at ${x.action.amrCycleS} s: ${x.verdict.reason}`));
  }
  const limits = [
    'Invented timings and a counting model. It does not measure robot performance or validate safety or return on investment.',
    'A pass here says only that this cycle meets this rule in this model; real cycles vary and need measured distributions.',
    'Results hold only for this task revision; a changed timing or rule is a new revision.',
  ];
  const questions = [
    'What are the measured stacking time per box and the AMR round trip, as distributions, on the real site?',
    'How many pallets must reach dispatch per shift, and how long may a full pallet wait?',
    'What else shares the AMR, the aisle or the dispatch point, and how is congestion measured?',
    'What happens when the AMR is late: does the robot stop, buffer or switch task?',
    'Which counts will the pilot log separately: completed, in transit, delivered and blocked time?',
    'How many shifts and which conditions will the pilot sample before a decision?',
  ];
  return assemble(task, evidence.kind, { configuration, trials, denominators, results, failures, measurement, limits, questions,
    evidenceText: evidence.kind === 'episodes' ? [`Denominators: ${Object.entries(denominators).map(([k, v]) => `${k} ${v}`).join(', ')}.`, ...results.flatMap((r) => [`- ${r.actor}: cycles tried ${r.cyclesTriedS} s; ${r.success ? 'met the rule' : 'did not meet the rule'} in ${r.attemptsUsed} attempt${r.attemptsUsed === 1 ? '' : 's'}.`, ...r.attempts.map((x) => `  attempt ${x.attempt}: ${x.amrCycleS} s, ${x.completed} completed, ${x.delivered} delivered, ${x.inTransit} in transit, ${x.blockedS} s blocked, ${x.pass ? 'met' : 'not met'}.`)])] : null });
}
function evidenceLines(kind, denominators, results) {
  const d = Object.entries(denominators).map(([k, v]) => `${k} ${v}`).join(', ');
  if (kind === 'session') return [`Denominators: ${d}.`, ...results.map((r) => `- Attempt ${r.attempt}: ${r.forceN} N, minimum lift ${r.minLiftMm} mm, minimum contact ${r.minContactN} N, ${r.pass ? 'held' : 'not held'}.`)];
  return [`Denominators: ${d}.`, ...Object.entries(results).map(([sid, r]) => `- ${sid}: held on ${r.successesOnFeasible} feasible cases; ${r.attempts} attempts, ${r.failedAttempts} failed.`)];
}
