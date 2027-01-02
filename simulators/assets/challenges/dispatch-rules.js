// Pure rules for the palletizing dispatch challenge, shared by the browser adapter and the Node tests. They read one
// record from the lab controller (getRecord()) at the 120 s horizon; playback position and speed never enter.

const int = (v) => Number.isInteger(v) && v >= 0;
export const HORIZON_S = 120, BOXES_PER_PALLET = 4;

/** Validates a record and summarises its outcome at the horizon. {ok:false, stale?, message} when it cannot be used. */
export function summarize(record, live = null) {
  const calc = (what) => ({ ok: false, message: `The lab record ${what}, so it cannot be used. That is a calculation problem, not a result of the experiment.` });
  if (!record) return { ok: false, stale: true, message: 'No calculated scenario yet.' };
  if (record.schema !== 'whyhumanoid-palletizing-flow-v1') return calc('has an unknown format');
  const st = record.settings ?? {}, sc = record.scenario ?? {};
  if (![st.secondsPerBox, st.amrCycleSeconds].every((v) => Number.isInteger(v) && v > 0)) return calc('is missing its settings');
  // The lab's model: one run of exactly 120 one-second steps (121 samples, 0..120 s) with four boxes per pallet.
  if (st.horizonSeconds !== HORIZON_S || st.boxesPerPallet !== BOXES_PER_PALLET) return calc(`does not cover the lab's full ${HORIZON_S} s run`);
  const frames = sc.frames;
  if (!Array.isArray(frames) || frames.length !== st.horizonSeconds + 1 || sc.t !== st.horizonSeconds) return calc('does not reach the end of the run');
  if (![sc.full, sc.delivered, sc.waiting].every(int)) return calc('has missing or invalid counts');
  const end = frames.at(-1);
  const blocked = frames.filter((f) => f.t < st.horizonSeconds && f.blocked).length;
  if (end.delivered !== sc.delivered || end.full !== sc.full || blocked !== sc.waiting || sc.delivered > sc.full) return calc('disagrees with itself');
  if (frames.some((f, i) => !f || f.t !== i || f.secondsPerBox !== st.secondsPerBox || ![f.boxes, f.full, f.delivered].every(int) || f.boxes > BOXES_PER_PALLET || typeof f.blocked !== 'boolean')) return calc('has frames that do not match its settings');
  if (frames.some((f, i) => i > 0 && (f.full < frames[i - 1].full || f.delivered < frames[i - 1].delivered || f.delivered > f.full))) return calc('has counts that go backwards');
  if (live && (live.secondsPerBox !== st.secondsPerBox || live.amrCycleSeconds !== st.amrCycleSeconds)) return { ok: false, stale: true, message: 'The controls no longer match the last calculated scenario.' };
  const first = frames.find((f) => f.blocked);
  return { ok: true, secondsPerBox: st.secondsPerBox, amrCycleS: st.amrCycleSeconds, horizonS: st.horizonSeconds, boxesPerPallet: st.boxesPerPallet, full: sc.full, delivered: sc.delivered, blockedS: sc.waiting, firstBlockedS: first ? first.t : null };
}

/**
 * Classifies a valid summary. trigger is what produced it: 'preset' (one of the lab's three buttons) or 'choice'
 * (the visitor moved a slider). Comparison conditions come only from presets; the task only from a visitor's choice.
 */
export function classify(s, challenge, { trigger, comparisonDone }) {
  if (trigger === 'preset') {
    const c = challenge.conditions.find(([, , a, b]) => s.secondsPerBox === a && s.amrCycleS === b);
    return c ? { kind: 'condition', id: c[0], label: c[1] } : { kind: 'other' };
  }
  if (s.secondsPerBox !== challenge.fixed.secondsPerBox) return { kind: 'changed', message: `Stacking is set to ${s.secondsPerBox} s per box. The task keeps it at ${challenge.fixed.secondsPerBox} s, so this setting does not answer it.` };
  if (!comparisonDone) return { kind: 'early', message: 'Run the three options first, then choose an AMR cycle.' };
  const t = challenge.target;
  if (s.delivered >= t.pallets && s.blockedS <= t.blockedS) return { kind: 'solved' };
  if (s.full >= t.pallets && s.delivered < t.pallets) return { kind: 'attempt', reason: 'full-only', message: `${s.full} pallets were filled but only ${s.delivered} reached dispatch. Full pallets are not deliveries.` };
  if (s.delivered >= t.pallets) return { kind: 'attempt', reason: 'blocked', message: `${s.delivered} pallets reached dispatch, but a full pallet waited ${s.blockedS} s for the AMR. The task needs 0 s.` };
  return { kind: 'attempt', reason: 'short', message: `${s.delivered} pallets reached dispatch and a full pallet waited ${s.blockedS} s for the AMR.` };
}
