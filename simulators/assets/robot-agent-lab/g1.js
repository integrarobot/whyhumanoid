// Task B: G1 delivery inspection (WH-RAL-20261229). The inspector does not steer the robot. One completed MuJoCo
// run of the unchanged Humanoid Skills policy is the case; evidence arrives in stages (pickup, then release and
// final pose on request) and the inspector may request two window measurements (footprint, stability) before a
// final report: accept, reject or unresolved. The full-step evaluator's delivery verdict grades the report.
import { ContractError, finite, canonical } from './contract.js';
import { THRESHOLDS } from './g1-evidence.js';

export const ID = 'g1-delivery';
export const VERSION = '1.0.0';
const fail = (code, message) => { throw new ContractError(code, message); };
export const REQUESTS = Object.freeze(['release', 'final-pose', 'footprint', 'stability']);
const KEY = { release: 'release', 'final-pose': 'finalPose', footprint: 'footprint', stability: 'stability' };
export const DECISIONS = Object.freeze(['accept', 'reject', 'unresolved']);
const LABEL = { release: 'release', 'final-pose': 'final pose', footprint: 'footprint measurement', stability: 'stability measurement' };

export function normaliseTask(spec) {
  const ev = spec.evidence ?? spec.hidden?.evidence;
  if (spec.params && spec.hidden) {
    // Rebuilding from a stored task: the content is already normalised; check it and pass it through.
    const { params, hidden } = spec;
    if (!params?.inputs || !params?.target || !hidden?.truth) fail('invalid_task', 'A G1 task needs inputs, a target and its graded truth.');
    return { title: spec.title, caseId: spec.caseId, seed: spec.seed ?? null, purpose: spec.purpose, params, hidden, actionSpace: spec.actionSpace, budget: spec.budget, acceptance: spec.acceptance, engine: spec.engine, observation: spec.observation };
  }
  if (!ev?.stages || !ev?.truth) fail('invalid_task', 'A G1 task is built from a completed run\'s evidence.');
  if (typeof spec.title !== 'string' || !spec.title.trim() || spec.title.length > 80) fail('invalid_task', 'Title: a short text of up to 80 characters.');
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(spec.caseId ?? '')) fail('invalid_task', 'Case id: lowercase letters, digits and hyphens.');
  for (const k of ['offsetXcm', 'offsetYcm', 'massKg', 'friction']) if (!finite(spec.inputs?.[k])) fail('invalid_task', `Input ${k} must be a number.`);
  const t = spec.target;
  for (const k of ['centerXm', 'centerYm', 'halfWidthXm', 'halfWidthYm', 'tiltToleranceDeg', 'dwellS']) if (!finite(t?.[k])) fail('invalid_task', `Target ${k} must be a number.`);
  return {
    title: spec.title.trim(), caseId: spec.caseId, seed: null,
    purpose: 'Inspect one recorded G1 run and report whether the box was delivered: upright, released, settled and inside the zone over the final window. You do not steer the robot.',
    params: { inputs: spec.inputs, target: t, thresholds: { pickupLiftM: THRESHOLDS.pickupLiftM, pickupHoldS: THRESHOLDS.pickupHoldS, groundClearanceM: THRESHOLDS.groundClearanceM, settledLinearSpeedMps: THRESHOLDS.settledLinearSpeedMps, settledAngularSpeedRadps: THRESHOLDS.settledAngularSpeedRadps }, pickup: ev.stages.pickup },
    hidden: { release: ev.stages.release, finalPose: ev.stages['final-pose'], footprint: ev.stages.footprint, stability: ev.stages.stability, truth: ev.truth, appliesTo: 'the recorded run' },
    actionSpace: { fields: [{ name: 'request', type: 'enum', values: [...REQUESTS], label: 'Evidence to reveal next' }] },
    budget: { attempts: 4, trial: 'one recorded run; each decision reveals one evidence item, once' },
    acceptance: {
      rule: `Delivered means: pickup (box centre more than ${THRESHOLDS.pickupLiftM} m up, held more than ${THRESHOLDS.pickupHoldS} s), release after the hold, no fall, and over every 1 ms step of the final ${t.dwellS} s: box on the floor, hands off, tilt at most ${t.tiltToleranceDeg}°, all eight footprint corners inside the zone, linear speed at most ${THRESHOLDS.settledLinearSpeedMps} m/s and angular speed at most ${THRESHOLDS.settledAngularSpeedRadps} rad/s.`,
      report: 'accept, reject or unresolved', order: 'release, then final pose; footprint and stability only after the final pose',
    },
    engine: { name: 'MuJoCo', version: spec.engineVersion ?? '4.0.1', build: spec.engineBuild, controller: 'Humanoid Skills G1 policy, unchanged; the inspector never steers it.' },
    observation: { visible: ['inputs', 'target', 'thresholds', 'pickup measurements', 'requested evidence'], hidden: ['release', 'final pose', 'footprint', 'stability', 'graded verdict until the report'] },
  };
}

export function checkDecision(task, action, attempts) {
  const seen = attempts.map((a) => a.action.request);
  const r = action.request;
  if (seen.includes(r)) fail('duplicate_request', `The ${LABEL[r]} was already revealed.`);
  if (r === 'final-pose' && !seen.includes('release')) fail('out_of_order', 'The final pose arrives after the release.');
  if ((r === 'footprint' || r === 'stability') && !seen.includes('final-pose')) fail('out_of_order', 'Window measurements come after the final pose.');
}
export const inputs = (task, action) => ({ request: action.request, evidence: task.hidden[KEY[action.request]] });
export const simSeconds = () => 0;
export function grade(task, input, record) {
  if (!record || record.request !== input.request || canonical(record.evidence) !== canonical(input.evidence)) fail('inconsistent', 'The evidence store returned another item.');
  return { measurements: { request: input.request, evidence: record.evidence }, verdict: { pass: null, reason: `Revealed the ${LABEL[input.request]}.` }, engine: record.engine };
}
export const visibleAttempt = (a) => ({ index: a.index, action: a.action, measurements: a.measurements });
export function observe(task, history, { attemptsLeft }) {
  const seen = history.map((h) => h.action.request);
  const allowed = REQUESTS.filter((r) => !seen.includes(r) && (r === 'release' || (r === 'final-pose' ? seen.includes('release') : seen.includes('final-pose'))));
  return { kind: 'observation', template: ID, title: task.title, purpose: task.purpose, visible: { ...task.params }, actionSpace: task.actionSpace, acceptance: task.acceptance, budget: { attempts: task.budget.attempts, attemptsLeft }, allowedNow: allowed, history };
}
export const hidden = (task) => ({ delivered: task.hidden.truth.delivered, pickupPassed: task.hidden.truth.pickupPassed, reasons: task.hidden.truth.reasons, firstFailures: task.hidden.truth.firstFailures, grader: task.hidden.truth.grader, appliesTo: task.hidden.appliesTo });
export function checkReport(task, report = {}) {
  const keys = Object.keys(report ?? {});
  for (const k of keys) if (!['decision', 'note'].includes(k)) fail('unsupported_field', `Report field "${k}" is not accepted.`);
  const decision = report?.decision ?? 'unresolved';
  if (!DECISIONS.includes(decision)) fail('unsupported_action', `decision must be one of ${DECISIONS.join(', ')}.`);
  if (report?.note !== undefined && (typeof report.note !== 'string' || report.note.length > 200)) fail('invalid_report', 'note must be a short text.');
  return { decision, ...(report?.note ? { note: report.note } : {}) };
}
export const classify = (decision, delivered) => (decision === 'unresolved' ? 'unresolved' : decision === 'accept' ? (delivered ? 'correct acceptance' : 'false acceptance') : (delivered ? 'false rejection' : 'correct rejection'));
export function outcome(task, attempts, report) {
  const base = { requests: attempts.map((a) => a.action.request), requestsUsed: attempts.length };
  if (!report) return { ...base, decision: null, classification: null };
  return { ...base, decision: report.decision, delivered: task.hidden.truth.delivered, classification: classify(report.decision, task.hidden.truth.delivered) };
}
export function compareMeasurements(a, b) { return canonical(a) === canonical(b) ? null : 'revealed evidence differs'; }
export const pairDifference = (a, b) => ({ requestsUsed: b.requestsUsed - a.requestsUsed, classification: a.classification === b.classification ? 'same' : `${a.classification} → ${b.classification}` });

export const adapter = { id: ID, version: VERSION, normaliseTask, checkDecision, inputs, simSeconds, grade, visibleAttempt, observe, hidden, checkReport, outcome, compareMeasurements, pairDifference };

/**
 * An adapter bound to a store of recorded runs (caseId → {inputs, target, evidence}). An imported task must match
 * its stored run exactly, so a file cannot change the evidence or the graded truth and keep a valid id.
 */
export function boundAdapter(store) {
  return {
    ...adapter,
    normaliseTask(spec) {
      const body = normaliseTask(spec);
      const known = store[body.caseId];
      if (!known) throw new ContractError('unknown_case', `Case ${body.caseId} is not a recorded run on this page.`);
      const ev = known.evidence.stages;
      const same = canonical(body.params.inputs) === canonical(known.inputs) && canonical(body.params.target) === canonical(known.target) && canonical(body.params.pickup) === canonical(ev.pickup)
        && canonical(body.hidden.truth) === canonical(known.evidence.truth) && ['release', 'final-pose', 'footprint', 'stability'].every((k) => canonical(body.hidden[KEY[k]]) === canonical(ev[k]));
      if (!same) throw new ContractError('provenance_mismatch', `Case ${body.caseId} differs from the recorded run.`);
      return body;
    },
  };
}

/** The evidence store: returns the requested item of a recorded run. It never computes physics. */
export const evidenceEngine = (build) => ({
  describe: () => ({ name: 'MuJoCo', version: '4.0.1', build }),
  async run(inp, { signal } = {}) { if (signal?.aborted) { const e = new Error('Aborted'); e.name = 'AbortError'; throw e; } return { request: inp.request, evidence: inp.evidence, engine: build }; },
});

/** Build a task from a fixture case: { inputs, target, evidence } and the fixture's engine build. */
export const taskSpec = (caseId, title, c, engineBuild) => ({ title, caseId, inputs: c.inputs, target: c.target, evidence: c.evidence, engineBuild });

// ---- Strategies: they see observations only, never the graded verdict. ----
const rule = (name, version, config) => ({ type: 'rule', name, version, config, identity: 'built-in' });
const pickupOk = (o) => { const p = o.visible.pickup, t = o.visible.thresholds; return p.peakRiseM > t.pickupLiftM && p.longestHoldAbove30cmS > t.pickupHoldS && p.fallAtS === null && p.torqueCapExceeded.length === 0; };

export const pickupOnly = () => ({
  actor: rule('Pickup-only rule', '1.0.0', { uses: 'pickup measurements only' }),
  description: 'Accepts whenever the pickup measurements meet the pickup thresholds; requests nothing else.',
  start: () => ({}),
  choose(obs, m) { m.obs = obs; return null; },
  report: (m) => ({ decision: pickupOk(m.obs) ? 'accept' : 'reject' }),
});

export const evidenceAware = () => ({
  actor: rule('Evidence-aware rule', '1.0.0', { uses: 'pickup, release, final pose, footprint and stability, sampled at 50 Hz' }),
  description: 'Rejects at the first piece of evidence that breaks a delivery threshold; accepts only when all of it meets them. Its window evidence is sampled at 50 Hz, while the grader checks every 1 ms step.',
  start: () => ({ decision: null }),
  choose(obs, m) {
    m.obs = obs;
    const t = obs.visible.target, th = obs.visible.thresholds, got = Object.fromEntries(obs.history.map((h) => [h.action.request, h.measurements.evidence]));
    if (!pickupOk(obs)) { m.decision = 'reject'; return null; }
    if (!got.release) return { request: 'release' };
    if (got.release.releaseAtS === null || got.release.holdReachedAtS === null || got.release.releaseAtS <= got.release.holdReachedAtS) { m.decision = 'reject'; return null; }
    if (!got['final-pose']) return { request: 'final-pose' };
    if (got['final-pose'].handContact || got['final-pose'].tiltDeg > t.tiltToleranceDeg) { m.decision = 'reject'; return null; }
    if (!got.footprint) return { request: 'footprint' };
    if (got.footprint.smallestMarginM < 0) { m.decision = 'reject'; return null; }
    if (!got.stability) return { request: 'stability' };
    const s = got.stability, all = (x) => x.split(' of ').every((v, _, a) => v === a[0]);
    const ok = s.maxTiltDeg <= t.tiltToleranceDeg && s.maxLinearSpeedMps <= th.settledLinearSpeedMps && s.maxAngularSpeedRadps <= th.settledAngularSpeedRadps && s.maxLowestCornerM <= th.groundClearanceM && all(s.floorContactSamples) && s.handContactSamples.startsWith('0 of');
    m.decision = ok ? 'accept' : 'reject';
    return null;
  },
  report(m, obs) { if (m.decision === null && obs) this.choose(obs, m); return { decision: m.decision ?? 'unresolved' }; },
});
