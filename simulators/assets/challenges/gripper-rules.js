// Pure rules for the Rapier gripper challenge, shared by the browser adapter and the Node tests. They read one
// calculated record from the lab controller ({engine, dt, params, frames, peak, end, held}) and never run physics.
// The hold verdict is the engine's own `held` flag; the window figures are read from the same frames for display.

const EPS = 1e-9;
export const same = (p, q) => Number.isFinite(p) && Number.isFinite(q) && Math.abs(p - q) < EPS;

/** Validates a record and summarises it from its own frames. Returns {ok:false, message} for a calculation problem. */
export function summarize(record, liveParams = null) {
  if (!record) return { ok: false, stale: true, message: 'No calculated trial: the settings are being edited. Release the control to calculate.' };
  const f = record.frames;
  const p = record.params;
  if (!Array.isArray(f) || f.length < 2 || !p || typeof record.held !== 'boolean' || !Number.isFinite(record.end) || !Number.isFinite(record.dt) || record.dt <= 0) return { ok: false, message: 'The trial record is incomplete, so it cannot be used. That is a calculation problem, not a failed grip.' };
  for (const k of ['mass', 'friction', 'force', 'offset']) if (!Number.isFinite(p[k])) return { ok: false, message: `The trial record has no ${k}. That is a calculation problem, not a failed grip.` };
  const first = f[0], last = f.at(-1);
  const finite = (fr) => [fr.lift, fr.left?.y, fr.right?.y, ...(fr.contacts ?? [])].every(Number.isFinite) && fr.contacts?.length === 2;
  if (!f.every(finite)) return { ok: false, message: 'The trial record has missing or non-finite values. That is a calculation problem, not a failed grip.' };
  if (!same(last.lift, record.end)) return { ok: false, message: 'The trial record disagrees with itself. That is a calculation problem, not a failed grip.' };
  // Inputs attached to the result: a record that no longer matches the controls on screen is stale.
  if (liveParams && !['mass', 'friction', 'force', 'offset'].every((k) => same(Number(liveParams[k]), p[k]))) return { ok: false, stale: true, message: 'The controls no longer match the last calculated trial. Release the control to calculate it.' };
  const windowStart = last.t - 0.5 - EPS;
  const win = f.filter((fr) => fr.t >= windowStart);
  return {
    ok: true,
    engine: record.engine,
    dtS: record.dt,
    durationS: last.t,
    params: { mass: p.mass, friction: p.friction, force: p.force, offset: p.offset },
    fingerRiseLeftMm: (last.left.y - first.left.y) * 1000,
    fingerRiseRightMm: (last.right.y - first.right.y) * 1000,
    cubeLiftMm: record.end, // signed, as calculated
    peakLiftMm: record.peak,
    windowS: 0.5,
    windowMinLiftMm: Math.min(...win.map((fr) => fr.lift)),
    windowMinContactN: Math.min(...win.flatMap((fr) => fr.contacts)),
    finalContactsN: [...last.contacts],
    held: record.held,
  };
}

/**
 * Classifies a valid summary against the challenge definition.
 *   condition  one of the two comparison conditions (by its exact inputs)
 *   solved     fixed load, force and offset, friction at or below the limit, held, after the slippery trial
 *   attempt    the same, not held: a valid experiment that missed (counts, earns the hint)
 *   changed    load, force or offset differ from the task: unsolved, with a reset offered
 *   over       friction above the limit: outside the task
 *   early      a low-friction trial before the slippery comparison was run
 */
export function classify(s, challenge, { slipperyDone }) {
  const fx = challenge.fixed;
  const fixedOk = same(s.params.mass, fx.mass) && same(s.params.force, fx.force) && same(s.params.offset, fx.offset);
  const cond = challenge.conditions.find(([, , friction]) => fixedOk && same(s.params.friction, friction));
  if (cond) return { kind: 'condition', id: cond[0], label: cond[1] };
  if (!fixedOk) {
    const changed = [!same(s.params.mass, fx.mass) && 'mass', !same(s.params.force, fx.force) && 'force', !same(s.params.offset, fx.offset) && 'offset'].filter(Boolean);
    return { kind: 'changed', changed, message: `This trial changed ${changed.join(' and ')}, so it does not answer the task: the load, force and offset must stay at ${fx.mass} kg, ${fx.force} N per finger and ${fx.offset} mm.` };
  }
  if (s.params.friction > challenge.frictionMax + EPS) return { kind: 'over', message: `Friction ${s.params.friction} is above the ${challenge.frictionMax} limit of this task, so it does not count.` };
  if (!slipperyDone) return { kind: 'early', message: 'Run the Slippery condition first, then change friction from there.' };
  return s.held ? { kind: 'solved' } : { kind: 'attempt' };
}

/** Lift shown to the reader; the export keeps the signed value. */
export function liftText(mm) {
  if (!Number.isFinite(mm)) return 'n/a';
  if (Math.abs(mm) < 0.5) return mm < 0 ? '≈0 mm, slight settling' : '≈0 mm';
  return `${mm.toFixed(1)} mm`;
}
