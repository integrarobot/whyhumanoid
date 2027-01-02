// Pure rules for the G1 delivery challenge, shared by the browser adapter and the Node tests. No DOM, no physics:
// they read the lab's frozen slot copies ({key, id, kind, label, inputs, target, push, outcome}) and decide whether a
// pair is a valid, matched experiment that isolates the starting X offset.

/** Sources that count for the pair task: the five original recordings and the visitor's own unpushed fresh runs. */
export const COUNTED_SOURCES = Object.freeze({ recorded: 'one of the five recorded starts', fresh: 'a fresh run computed in this browser' });
/** Sources that stay usable in the lab but never count here, with the reason given to the visitor. */
export const OTHER_SOURCES = Object.freeze({
  file: 'a run loaded from a file',
  recomputed: 'a batch attempt recomputed in this browser',
  push: 'a run from the push test',
});
const EPS = 1e-9;
const same = (p, q) => Number.isFinite(p) && Number.isFinite(q) && Math.abs(p - q) < EPS;
const TARGET_KEYS = ['centerXm', 'centerYm', 'halfWidthXm', 'halfWidthYm', 'tiltToleranceDeg', 'dwellS'];
export const sameTarget = (t, reference) => Boolean(t && reference) && TARGET_KEYS.every((k) => same(Number(t[k]), Number(reference[k])));

/** One slot's own validity, before it is compared with the other. */
function slotProblem(s, reference) {
  const K = s.key.toUpperCase();
  if (!s.outcome) return { state: 'busy', message: `Run ${K} is still computing. Wait for it to finish, or cancel it in the Fresh run tab.` };
  if (s.outcome.status !== 'complete' || s.outcome.scored !== true) return { state: 'invalid', message: `Run ${K} did not finish (${s.outcome.status}), so it has no score. That is a calculation problem, not a failed delivery. Choose another run.` };
  if (!COUNTED_SOURCES[s.kind] || (s.kind === 'recorded' && !String(s.id).startsWith('preset:'))) {
    return { state: 'invalid', message: `Run ${K} is ${OTHER_SOURCES[s.kind] ?? 'from a source this challenge cannot verify'}. It stays available in the lab, but this challenge counts only the five recorded starts and your own fresh runs without a push. Choose one of those.` };
  }
  if (s.push != null) return { state: 'invalid', message: `Run ${K} had a push applied during the run, so a difference could come from the disturbance rather than the starting position. Choose an undisturbed run.` };
  if (!sameTarget(s.target, reference)) return { state: 'invalid', message: `Run ${K} was scored against an edited target zone. This challenge uses the default 50 × 50 cm zone; reset it in the Target tab and run again, or choose a recorded run.` };
  if (!s.inputs || !['offsetXcm', 'offsetYcm', 'massKg', 'friction'].every((k) => Number.isFinite(s.inputs[k]))) return { state: 'invalid', message: `Run ${K} has incomplete inputs, so it cannot be compared. Choose another run.` };
  return null;
}

/**
 * The pair rule, from numeric records only.
 *   pass       both pick up, exactly one delivery accepted, and the runs differ only in X
 *   fail       a matched, valid experiment that does not meet the goal (counts as an attempt; earns the hint)
 *   unmatched  the runs differ in more than X: not an experiment on X (no attempt counted)
 *   invalid    unverified source, push, edited target, failed calculation (no attempt counted)
 *   busy / missing
 */
export function pairVerdict(a, b, reference, snapshot = (s) => s) {
  if (!a || !b) return { state: 'missing', message: 'Choose a run for A and for B.' };
  for (const s of [a, b]) { const p = slotProblem(s, reference); if (p) return p; }
  const differs = [
    !same(a.inputs.offsetYcm, b.inputs.offsetYcm) && 'Y offset',
    !same(a.inputs.massKg, b.inputs.massKg) && 'box mass',
    !same(a.inputs.friction, b.inputs.friction) && 'friction',
  ].filter(Boolean);
  if (differs.length) return { state: 'unmatched', message: `A and B also differ in ${differs.join(' and ')}, so a different result could come from that rather than X. Compare two runs with the same Y offset, mass and friction and a different X offset.` };
  if (same(a.inputs.offsetXcm, b.inputs.offsetXcm)) return { state: 'unmatched', message: 'A and B start from the same X offset. Choose two runs with different X offsets.' };
  const sa = snapshot(a), sb = snapshot(b);
  const missed = [[a, sa], [b, sb]].filter(([s]) => s.outcome.pickup?.passed !== true);
  if (missed.length) return { state: 'fail', message: `Run ${missed.map(([s]) => s.key.toUpperCase()).join(' and ')} did not pass pickup. The task needs two pickups.`, a: sa, b: sb };
  const da = a.outcome.delivery?.passed === true, db = b.outcome.delivery?.passed === true;
  if (da === db) return { state: 'fail', message: da ? 'Both deliveries were accepted. Find a pair where only one is.' : 'Neither delivery was accepted. Find a pair where one is.', a: sa, b: sb };
  return { state: 'pass', message: `Both runs passed pickup and differ only in X, but only run ${(da ? a : b).key.toUpperCase()} delivered the box.`, a: sa, b: sb };
}

/** The illustrative minimum in Take away: a whole number from 1 to max, or a reason it cannot be used. */
export function thresholdCheck(raw, max) {
  const text = String(raw ?? '').trim();
  if (!/^\d+$/.test(text)) return { ok: false, message: `Enter a whole number from 1 to ${max}. The test brief is unavailable until then.` };
  const v = Number(text);
  if (v < 1 || v > max) return { ok: false, message: `Enter a whole number from 1 to ${max}. The test brief is unavailable until then.` };
  return { ok: true, value: v };
}
