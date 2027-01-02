// Task C: palletizing dispatch (WH-RAL-20261229). The actor chooses the AMR cycle; the shared palletizing model
// (palletizing-model.js, the lab's own calculation) runs 120 one-second steps; an independent event count checks
// every result, including events in the last second. Illustrative process with invented timings.
import { ContractError, isInt } from './contract.js';
import { simulate, HORIZON_S, BOXES_PER_PALLET } from '../palletizing-model.js?v=1.0.0';

export const ID = 'palletizing-dispatch';
export const VERSION = '1.0.0';
export const MODEL = 'palletizing-model.js 1.0.0 (verbatim mirror of the Palletizing flow lab function)';
export const PRESETS = Object.freeze([{ id: 'baseline', label: 'Baseline', secondsPerBox: 6, amrCycleS: 42 }, { id: 'stack', label: 'Faster stacking', secondsPerBox: 3, amrCycleS: 42 }, { id: 'move', label: 'Faster AMR', secondsPerBox: 6, amrCycleS: 18 }]);
export const REFERENCE = Object.freeze({ title: 'Palletizing dispatch, reference case', secondsPerBox: 6, amrMin: 10, amrMax: 80, attempts: 3, minDelivered: 4, maxBlockedS: 0 });
const fail = (code, message) => { throw new ContractError(code, message); };
const intIn = (v, lo, hi, name) => { if (!isInt(v) || v < lo || v > hi) fail('out_of_range', `${name} must be a whole number from ${lo} to ${hi}.`); return v; };

export function normaliseTask(spec) {
  const p = spec.params ?? spec;
  if (typeof spec.title !== 'string' || !spec.title.trim() || spec.title.length > 80) fail('invalid_task', 'Title: a short text of up to 80 characters.');
  const secondsPerBox = intIn(p.secondsPerBox, 2, 12, 'Seconds per box');
  const fields = spec.actionSpace?.fields?.[0];
  const amrMin = intIn(fields?.min ?? p.amrMin, 10, 80, 'Shortest AMR cycle'), amrMax = intIn(fields?.max ?? p.amrMax, amrMin, 80, 'Longest AMR cycle');
  const attempts = intIn(spec.budget?.attempts ?? p.attempts, 1, 5, 'Attempts');
  const minDelivered = intIn(spec.acceptance?.minDelivered ?? p.minDelivered, 1, 10, 'Pallets needed at dispatch');
  const maxBlockedS = intIn(spec.acceptance?.maxBlockedS ?? p.maxBlockedS, 0, 60, 'Allowed blocked seconds');
  return {
    title: spec.title.trim(), seed: null,
    purpose: 'Choose the AMR cycle so that enough pallets reach dispatch within 120 s while a full pallet never waits for the AMR. Each attempt is a fresh 120 s run.',
    params: { secondsPerBox, boxesPerPallet: BOXES_PER_PALLET, horizonS: HORIZON_S, positions: 1, amrs: 1, deliveryShareOfCycle: 0.7 },
    hidden: {},
    actionSpace: { fields: [{ name: 'amrCycleS', type: 'integer', min: amrMin, max: amrMax, unit: 's', label: 'AMR round trip' }] },
    budget: { attempts, trial: 'one fresh 120 s run from an empty position, one-second steps' },
    acceptance: { minDelivered, maxBlockedS, rule: `At least ${minDelivered} pallets delivered at dispatch by 120 s, and a full pallet waits for the AMR for at most ${maxBlockedS} s (seconds 0 to 119).` },
    engine: { name: 'Palletizing flow model', version: '1.0.0', build: MODEL },
    observation: { visible: ['seconds per box', 'boxes per pallet', 'horizon', 'each attempt\'s counts and queue events'], hidden: [] },
  };
}

/**
 * An independent event count. It does not step seconds: it schedules each pallet's completion, pickup and arrival
 * from the same stated rules (pickup as soon as a pallet is full and the AMR is back; arrival after ceil(0.7 × cycle);
 * the AMR is free again after the full cycle) and counts events up to and including 120 s.
 */
export function eventCount(secondsPerBox, amrCycleS, horizonS = HORIZON_S) {
  let fillStart = 0, amrFree = 0, completed = 0, delivered = 0, blockedS = 0, firstBlockedAtS = null;
  const pallets = [];
  for (;;) {
    const fullAt = fillStart + BOXES_PER_PALLET * secondsPerBox;
    if (fullAt > horizonS) break;
    completed++;
    const pickupAt = Math.max(fullAt, amrFree);
    const wait = Math.max(0, Math.min(pickupAt, horizonS) - fullAt);
    if (wait > 0 && firstBlockedAtS === null) firstBlockedAtS = fullAt;
    blockedS += wait;
    if (pickupAt > horizonS) { pallets.push({ fullAt, pickupAt: null, arriveAt: null }); break; }
    const arriveAt = pickupAt + Math.ceil(0.7 * amrCycleS);
    if (arriveAt <= horizonS) delivered++;
    pallets.push({ fullAt, pickupAt, arriveAt: arriveAt <= horizonS ? arriveAt : null });
    amrFree = pickupAt + amrCycleS; fillStart = pickupAt;
  }
  const inTransit = pallets.filter((p) => p.pickupAt !== null && p.arriveAt === null).length;
  const waitingAtPosition = pallets.filter((p) => p.pickupAt === null).length;
  return { completed, delivered, inTransit, waitingAtPosition, blockedS, firstBlockedAtS, pallets };
}

export const inputs = (task, action) => ({ secondsPerBox: task.params.secondsPerBox, amrCycleS: action.amrCycleS });
export const simSeconds = (task) => task.params.horizonS;

/** The engine: the lab's own model. It returns the full 121-sample record. */
export const modelEngine = () => ({
  describe: () => ({ name: 'Palletizing flow model', version: '1.0.0', build: MODEL }),
  async run(inp, { signal } = {}) { if (signal?.aborted) { const e = new Error('Aborted'); e.name = 'AbortError'; throw e; } return { secondsPerBox: inp.secondsPerBox, amrCycleS: inp.amrCycleS, ...simulate(inp.secondsPerBox, inp.amrCycleS) }; },
});

export function checkRecord(record, input) {
  const f = record?.frames;
  if (!Array.isArray(f) || f.length !== HORIZON_S + 1) fail('missing_samples', `The record has ${f?.length ?? 0} samples; a full run has ${HORIZON_S + 1}.`);
  if (record.secondsPerBox !== input.secondsPerBox || record.amrCycleS !== input.amrCycleS) fail('provenance_mismatch', 'The record is for other settings.');
  f.forEach((s, i) => { if (s.t !== i || !isInt(s.boxes) || s.boxes > BOXES_PER_PALLET || typeof s.blocked !== 'boolean') fail('missing_samples', `Sample ${i} is missing or invalid.`); });
}

export function grade(task, input, record) {
  checkRecord(record, input);
  const f = record.frames, end = f.at(-1);
  const blockedS = f.filter((s) => s.t < HORIZON_S && s.blocked).length;
  const first = f.find((s) => s.t < HORIZON_S && s.blocked);
  const m = {
    completed: end.full, delivered: end.delivered, inTransit: end.loaded ? 1 : 0, waitingAtPosition: end.boxes === BOXES_PER_PALLET ? 1 : 0,
    blockedS, firstBlockedAtS: first ? first.t : null, boxesOnOpenPallet: end.boxes === BOXES_PER_PALLET ? 0 : end.boxes,
  };
  const ev = eventCount(input.secondsPerBox, input.amrCycleS);
  const agree = ['completed', 'delivered', 'inTransit', 'waitingAtPosition', 'blockedS', 'firstBlockedAtS'].every((k) => ev[k] === m[k]);
  if (!agree) fail('inconsistent', `The model and the independent event count disagree: model ${JSON.stringify(m)}, events ${JSON.stringify(ev)}.`);
  if (m.completed !== m.delivered + m.inTransit + m.waitingAtPosition) fail('inconsistent', 'Completed pallets must be delivered, in transit or waiting.');
  m.pickups = ev.pallets.filter((p) => p.pickupAt !== null).length;
  m.events = ev.pallets;
  const { minDelivered, maxBlockedS } = task.acceptance;
  const reasons = [];
  if (m.delivered < minDelivered) reasons.push(`${m.delivered} delivered, ${minDelivered} needed${m.completed >= minDelivered ? ` (${m.completed} completed: a completed pallet is not a delivery)` : ''}`);
  if (m.blockedS > maxBlockedS) reasons.push(`a full pallet waited ${m.blockedS} s for the AMR from ${m.firstBlockedAtS} s; ${maxBlockedS} s allowed`);
  const pass = reasons.length === 0;
  return { measurements: m, verdict: { pass, reason: pass ? `Met: ${m.delivered} delivered and ${m.blockedS} s blocked.` : `Not met: ${reasons.join('; ')}.` }, engine: MODEL };
}

export const visibleAttempt = (a) => ({ index: a.index, action: a.action, measurements: a.measurements, verdict: a.verdict });
export function observe(task, history, { attemptsLeft }) {
  return { kind: 'observation', template: ID, title: task.title, purpose: task.purpose, visible: { ...task.params }, actionSpace: task.actionSpace, acceptance: task.acceptance, budget: { attempts: task.budget.attempts, attemptsLeft }, history };
}
export const hidden = () => ({ appliesTo: 'nothing is hidden in this task' });
export function outcome(task, attempts) {
  const passes = attempts.filter((a) => a.verdict.pass);
  return { attemptsUsed: attempts.length, success: passes.length > 0, firstSuccessAttempt: passes.length ? passes[0].index + 1 : null, cyclesTriedS: attempts.map((a) => a.action.amrCycleS), failures: attempts.length - passes.length };
}
const NUM = ['completed', 'delivered', 'inTransit', 'waitingAtPosition', 'blockedS', 'firstBlockedAtS', 'pickups'];
export function compareMeasurements(a, b) { for (const k of NUM) if (a[k] !== b?.[k]) return `${k} recorded ${b?.[k]}, recomputed ${a[k]}`; return null; }
export const pairDifference = (a, b) => ({ attemptsUsed: b.attemptsUsed - a.attemptsUsed, success: a.success === b.success ? 'same' : b.success ? 'only B succeeded' : 'only A succeeded' });
export const adapter = { id: ID, version: VERSION, normaliseTask, inputs, simSeconds, grade, visibleAttempt, observe, hidden, outcome, compareMeasurements, pairDifference };

// ---- Strategies: they see observations only. ----
const rule = (name, version, config) => ({ type: 'rule', name, version, config, identity: 'built-in' });
export const fixedBaseline = (cycle = 42) => ({
  actor: rule('Fixed baseline', '1.0.0', { amrCycleS: cycle }),
  description: `Always runs the baseline AMR cycle of ${cycle} s. The model is deterministic, so it stops after one attempt: repeating a setting gives the same result.`,
  start: () => ({}),
  choose(obs) { return obs.history.length ? null : { amrCycleS: Math.max(obs.actionSpace.fields[0].min, Math.min(obs.actionSpace.fields[0].max, cycle)) }; },
});
export const queueObserver = (first = 42) => ({
  actor: rule('Queue-observation rule', '1.0.0', { firstCycleS: first, uses: 'fill interval and blocked time from the last attempt' }),
  description: 'Starts at the baseline cycle, then reads the queue: if a full pallet waited, the next cycle is the observed time to fill one pallet (pickup to next full pallet); if it fell short of the dispatch count without blocking, it shortens the cycle by the observed shortfall. Stops at the first success.',
  start: () => ({}),
  choose(obs) {
    const f = obs.actionSpace.fields[0], clamp = (v) => Math.max(f.min, Math.min(f.max, Math.round(v)));
    const h = obs.history;
    if (!h.length) return { amrCycleS: clamp(first) };
    const last = h.at(-1);
    if (last.verdict.pass) return null;
    const m = last.measurements, tried = h.map((x) => x.action.amrCycleS);
    const withPickup = m.events.filter((e) => e.pickupAt !== null);
    const next = m.events.find((e, i) => i > 0 && withPickup.includes(m.events[i - 1]));
    const fillInterval = next ? next.fullAt - m.events[m.events.indexOf(next) - 1].pickupAt : obs.visible.boxesPerPallet * obs.visible.secondsPerBox;
    let cycle = m.blockedS > 0 ? fillInterval : last.action.amrCycleS - Math.ceil((obs.acceptance.minDelivered - m.delivered) * last.action.amrCycleS / Math.max(1, obs.acceptance.minDelivered));
    cycle = clamp(cycle);
    while (tried.includes(cycle) && cycle > f.min) cycle--;
    return tried.includes(cycle) ? null : { amrCycleS: cycle };
  },
});
