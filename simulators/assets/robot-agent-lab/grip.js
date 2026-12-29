// Robot Agent Lab task A: grip a part. Fresh Rapier 3D physics from simulators/assets/rapier/physics.js, unchanged.
// The actor chooses an integer jaw force; a fixed controller closes and lifts the jaws; the engine computes the trial;
// this adapter grades the full engine record. Friction is a hidden case input until the episode ends.
import { ContractError, canonical, finite, isInt, rng } from './contract.js';

export const ID = 'grip';
export const VERSION = '1.0.0';
// The lab's own trial, fixed by physics.js: 240 Hz, 0 to 3 s inclusive.
export const TRIAL = Object.freeze({ dt: 1 / 240, samples: 721, durationS: 3 });
export const WINDOWS = Object.freeze({ 0.25: 61, 0.5: 121, 1: 241 });
// Engine build for provenance and import checks. tools/test-robot-agent-lab.mjs fails if physics.js or the vendored
// Rapier version change without this revision changing too, so stale recordings are rejected.
export const ENGINE = Object.freeze({ name: 'Rapier 3D', version: '0.21.0', physics: 'simulators/assets/rapier/physics.js', physicsSha256: '05daf753f9af' });
export const ENGINE_BUILD = `Rapier 3D ${ENGINE.version} · physics.js ${ENGINE.physicsSha256}`;
export const LAB_RULE = Object.freeze({ liftMm: 160, contactN: 0.01, windowS: 0.5 });

const fail = (code, message) => { throw new ContractError(code, message); };
const round = (n, d) => Number(n.toFixed(d));

/** The scored reference case: 0.500 kg, 0 mm offset, friction 0.23, integer 1 to 16 N per jaw, three attempts. */
export const REFERENCE = Object.freeze({
  title: 'Grip a half-kilogram cube', caseId: 'grip-reference-v1', seed: null,
  massKg: 0.5, offsetMm: 0, friction: 0.23, forceMin: 1, forceMax: 16, attempts: 3, ...LAB_RULE,
});

export function normaliseTask(spec) {
  const s = { ...REFERENCE, ...spec };
  if (spec.params) Object.assign(s, spec.params, spec.hidden ?? {}, spec.acceptance ?? {});
  if (spec.actionSpace) { const f = spec.actionSpace.fields?.[0] ?? {}; s.forceMin = f.min; s.forceMax = f.max; }
  if (spec.budget) s.attempts = spec.budget.attempts;
  const need = (ok, field, text) => { if (!ok) fail('invalid_task', `${field}: ${text}`); };
  need(typeof s.title === 'string' && s.title.trim().length > 0 && s.title.length <= 80, 'Title', 'a short text of up to 80 characters.');
  need(s.caseId === null || (typeof s.caseId === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(s.caseId)), 'Case id', 'lowercase letters, digits and hyphens.');
  need(s.seed === null || (isInt(s.seed) && s.seed >= 0 && s.seed <= 0xffffffff), 'Seed', 'a whole number from 0 to 4294967295, or none.');
  need(finite(s.massKg) && s.massKg >= 0.1 && s.massKg <= 2 && round(s.massKg, 3) === s.massKg, 'Cube mass', '0.1 to 2 kg, up to three decimals.');
  need(isInt(s.offsetMm) && s.offsetMm >= 0 && s.offsetMm <= 80, 'Grasp height offset', 'a whole number of millimetres from 0 to 80.');
  need(finite(s.friction) && s.friction >= 0.05 && s.friction <= 1 && round(s.friction, 2) === s.friction, 'Friction', '0.05 to 1.00, two decimals.');
  need(isInt(s.forceMin) && isInt(s.forceMax) && s.forceMin >= 1 && s.forceMax <= 30 && s.forceMin < s.forceMax, 'Force range', 'whole newtons from 1 to 30, minimum below maximum.');
  need(isInt(s.attempts) && s.attempts >= 1 && s.attempts <= 10, 'Attempts', 'a whole number from 1 to 10.');
  need(finite(s.liftMm) && s.liftMm >= 10 && s.liftMm <= 175 && round(s.liftMm, 1) === s.liftMm, 'Required lift', '10 to 175 mm (the jaws rise 180 mm).');
  need(finite(s.contactN) && s.contactN > 0 && s.contactN <= 5, 'Minimum contact', 'above 0 and up to 5 N.');
  need(Object.hasOwn(WINDOWS, String(s.windowS)), 'Hold window', '0.25, 0.5 or 1 s.');
  const windowSamples = WINDOWS[String(s.windowS)];
  return {
    title: s.title.trim(), caseId: s.caseId, seed: s.seed,
    purpose: 'Choose a jaw force. The cube must stay lifted with both jaws in contact through the hold window.',
    params: { massKg: s.massKg, offsetMm: s.offsetMm },
    hidden: { friction: s.friction, appliesTo: 'cube and both pads' },
    actionSpace: { fields: [{ name: 'forceN', type: 'integer', min: s.forceMin, max: s.forceMax, unit: 'N', label: 'Closing force per jaw' }] },
    budget: { attempts: s.attempts, trial: 'fresh reset' },
    acceptance: { liftMm: s.liftMm, contactN: s.contactN, windowS: s.windowS, windowSamples,
      rule: `Every one of the final ${windowSamples} samples (${s.windowS} s) keeps the cube at least ${s.liftMm} mm above its start and each jaw's contact force above ${s.contactN} N.` },
    engine: { ...ENGINE, build: ENGINE_BUILD, dtS: TRIAL.dt, durationS: TRIAL.durationS, samples: TRIAL.samples, controller: 'Fixed controller: the jaws close with the chosen force and rise 180 mm between 1.0 and 2.3 s.' },
    observation: { visible: ['massKg', 'offsetMm', 'actionSpace', 'budget', 'acceptance', 'history of earlier attempts'], hidden: ['friction'] },
  };
}

/** Sample a case friction from a seed, for task editing and the evaluation suite. */
export const sampleFriction = (seed, lo = 0.1, hi = 0.6) => round(lo + (hi - lo) * rng(seed)(), 2);

export const inputs = (task, action) => ({ mass: task.params.massKg, offset: task.params.offsetMm, friction: task.hidden.friction, force: action.forceN });
export const simSeconds = () => TRIAL.durationS;

/** Accept only the lab's full trial: 721 contiguous samples at 240 Hz with finite values and two contacts each. */
export function checkRecord(record, expectedInputs) {
  if (!record || !Array.isArray(record.frames)) fail('invalid_record', 'The engine returned no frames.');
  if (record.dt !== TRIAL.dt) fail('invalid_record', 'The record uses another time step.');
  const f = record.frames;
  if (f.length !== TRIAL.samples) fail('missing_samples', `The record has ${f.length} samples; a full trial has ${TRIAL.samples}.`);
  for (let i = 0; i < f.length; i++) {
    const s = f[i];
    if (!s || !finite(s.t) || Math.abs(s.t - i * TRIAL.dt) > 1e-9) fail('missing_samples', `Sample ${i} is missing, duplicated or out of order.`);
    if (!finite(s.lift) || !Array.isArray(s.contacts) || s.contacts.length !== 2 || !s.contacts.every(finite)) fail('invalid_number', `Sample ${i} has a missing or non-finite measurement.`);
    if (![s.left?.y, s.right?.y, s.left?.x, s.right?.x].every(finite)) fail('invalid_number', `Sample ${i} has a missing jaw position.`);
  }
  if (expectedInputs) for (const k of ['mass', 'friction', 'force', 'offset']) if (record.params?.[k] !== expectedInputs[k]) fail('provenance_mismatch', `The record's ${k} is not the requested input.`);
  if (record.end !== f.at(-1).lift || record.peak !== Math.max(0, ...f.map((s) => s.lift))) fail('inconsistent', 'The record summary disagrees with its frames.');
}

export function grade(task, input, record) {
  checkRecord(record, input);
  const { liftMm, contactN, windowSamples } = task.acceptance;
  const frames = record.frames;
  const start = frames.length - windowSamples;
  let first = null, minLift = Infinity, minLiftAt = start;
  const minContact = [Infinity, Infinity];
  for (let i = start; i < frames.length; i++) {
    const s = frames[i];
    if (s.lift < minLift) { minLift = s.lift; minLiftAt = i; }
    s.contacts.forEach((c, j) => { if (c < minContact[j]) minContact[j] = c; });
    if (!first) {
      const reasons = [];
      if (s.lift < liftMm) reasons.push(`cube lift ${s.lift.toFixed(2)} mm is below ${liftMm} mm`);
      s.contacts.forEach((c, j) => { if (!(c > contactN)) reasons.push(`${j ? 'right' : 'left'} jaw contact ${c.toFixed(3)} N is not above ${contactN} N`); });
      if (reasons.length) first = { sample: i, tS: Number(s.t.toFixed(6)), liftMm: s.lift, contactsN: [...s.contacts], reason: reasons.join('; ') };
    }
  }
  const pass = !first;
  // The engine's own held flag is authoritative for the lab's rule; a disagreement means a broken record.
  const labRule = liftMm === LAB_RULE.liftMm && contactN === LAB_RULE.contactN && windowSamples === WINDOWS['0.5'];
  if (labRule && record.held !== pass) fail('inconsistent', 'The grade disagrees with the engine held flag.');
  const f0 = frames[0], fl = frames.at(-1);
  return {
    measurements: {
      minLiftMm: minLift, minLiftAtS: Number(frames[minLiftAt].t.toFixed(6)), minContactN: minContact,
      peakLiftMm: record.peak, endLiftMm: record.end,
      jawRiseMm: [(fl.left.y - f0.left.y) * 1000, (fl.right.y - f0.right.y) * 1000],
      windowStartS: Number(frames[start].t.toFixed(6)), windowSamples, firstFailure: first,
    },
    verdict: { pass, reason: pass ? `Held: every sample of the final ${task.acceptance.windowS} s met the rule.` : `Not held at ${first.tS.toFixed(3)} s: ${first.reason}.` },
    engine: record.engine,
  };
}

export const visibleAttempt = (a) => ({ index: a.index, action: a.action, measurements: a.measurements, verdict: a.verdict });

export function observe(task, history, { attemptsLeft }) {
  return {
    kind: 'observation', taskId: task.id, template: ID, title: task.title, purpose: task.purpose,
    visible: { ...task.params }, actionSpace: task.actionSpace, acceptance: task.acceptance,
    budget: { attempts: task.budget.attempts, attemptsLeft }, history,
  };
}

export const hidden = (task) => ({ friction: task.hidden.friction, appliesTo: task.hidden.appliesTo });

export function outcome(task, attempts) {
  const passes = attempts.filter((a) => a.verdict.pass);
  return {
    attemptsUsed: attempts.length, success: passes.length > 0,
    firstSuccessAttempt: passes.length ? passes[0].index + 1 : null,
    bestSuccessfulForceN: passes.length ? Math.min(...passes.map((a) => a.action.forceN)) : null,
    failures: attempts.length - passes.length, forcesTriedN: attempts.map((a) => a.action.forceN),
    note: 'The lowest successful force is the lowest one this actor tried, not a global optimum unless a full sweep was run.',
  };
}

const NUMERIC = ['minLiftMm', 'minLiftAtS', 'peakLiftMm', 'endLiftMm', 'windowStartS'];
export function compareMeasurements(a, b) {
  if (!b) return 'missing measurements';
  for (const k of NUMERIC) if (!finite(b[k]) || Math.abs(a[k] - b[k]) > 1e-6) return `${k} recorded ${b[k]}, recomputed ${a[k]}`;
  for (const k of ['minContactN', 'jawRiseMm']) if (!Array.isArray(b[k]) || b[k].some((v, i) => !finite(v) || Math.abs(v - a[k][i]) > 1e-6)) return `${k} differs`;
  if (canonical(a.firstFailure?.sample ?? null) !== canonical(b.firstFailure?.sample ?? null)) return 'first failing sample differs';
  return null;
}

export const pairDifference = (a, b) => ({
  attemptsUsed: b.attemptsUsed - a.attemptsUsed,
  success: b.success === a.success ? 'same' : b.success ? 'only B succeeded' : 'only A succeeded',
  bestSuccessfulForceN: a.bestSuccessfulForceN != null && b.bestSuccessfulForceN != null ? b.bestSuccessfulForceN - a.bestSuccessfulForceN : null,
});

export const adapter = { id: ID, version: VERSION, normaliseTask, inputs, simSeconds, grade, visibleAttempt, observe, hidden, outcome, compareMeasurements, pairDifference };

// ---- Strategies. Each sees observations only: never friction, the engine or a sweep. ----
const builtIn = (name, version, config) => ({ type: 'rule', name, version, config, identity: 'built-in' });

export const fixedForce = (forceN = 10) => ({
  actor: builtIn(`Fixed ${forceN} N rule`, '1.0.0', { forceN }),
  description: `Always ${forceN} N. A repeat would be the same deterministic trial, so it stops after one attempt.`,
  choose(obs) { return obs.history.length ? null : { forceN: Math.min(obs.actionSpace.fields[0].max, Math.max(obs.actionSpace.fields[0].min, forceN)) }; },
});

/**
 * Bounded interval search. Heuristic: it assumes more force never loses the hold, which is not verified.
 * Start in the middle; after a failure probe the maximum once; then bisect between the highest failure and the
 * lowest success. Never repeats a tried force.
 */
export const intervalSearch = () => ({
  actor: builtIn('Interval search', '1.0.0', { order: 'middle, then maximum after a failure, then bisect' }),
  description: 'Middle first; after a failure, the maximum; then halves the gap between the highest failure and the lowest success. A heuristic that assumes more force never hurts.',
  choose(obs) {
    const { min, max } = obs.actionSpace.fields[0];
    const tried = new Set(obs.history.map((h) => h.action.forceN));
    const passes = obs.history.filter((h) => h.verdict.pass).map((h) => h.action.forceN);
    const fails = obs.history.filter((h) => !h.verdict.pass).map((h) => h.action.forceN);
    const low = passes.length ? Math.min(...passes) : null;
    const high = fails.length ? Math.max(...fails.filter((f) => low == null || f < low), min - 1) : min - 1;
    let next;
    if (!obs.history.length) next = Math.floor((min + max) / 2);
    else if (low == null) next = tried.has(max) ? null : max;
    else next = low - high <= 1 ? null : Math.floor((high + low) / 2);
    return next == null || tried.has(next) ? null : { forceN: next };
  },
});

/** Replay recorded decisions. This never calls a model: it plays back actions someone already chose. */
export const recordedDecisions = (forces, actor) => ({
  actor, description: `Recorded decisions: ${forces.join(', ')} N, played back in order.`,
  choose(obs) { const f = forces[obs.history.length]; return f === undefined ? null : { forceN: f }; },
});

/** Codex's reference sequence (29 December 2026): chosen from between-trial measurements; a fixed controller moved the jaws. */
export const CODEX_REFERENCE = Object.freeze({
  forces: [8, 16, 12],
  actor: { type: 'model-recorded', name: 'Codex', version: 'session of 29 December 2026', identity: 'self-reported',
    source: 'Decisions reported in the WH-RAL-20261229 brief; robot outcomes recomputed here with the pinned engine.',
    config: { observations: 'between-trial measurements only', control: 'fixed controller moved the jaws' } },
});
