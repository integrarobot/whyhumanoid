// Pure rules for the Rapier gripper challenge, shared by the browser adapter and the Node tests. They read one
// calculated record from the lab controller ({engine, dt, params, frames, peak, end, held}) and never run physics.
// The hold verdict is the engine's own `held` flag; the window figures are read from the same frames for display.

const EPS = 1e-9;
export const same = (p, q) => Number.isFinite(p) && Number.isFinite(q) && Math.abs(p - q) < EPS;

// The lab's trial (simulators/assets/rapier/physics.js): samples at t = i·dt for i = 0..720, dt = 1/240 s (0 to 3 s
// inclusive, 721 samples); peak = max(0, every lift); held = the last 121 samples (0.5 s) all lift ≥ 160 mm with both
// contacts > 0.01 N. A record is accepted only in exactly that shape, and only if its own peak, end and held agree
// with its frames; the engine's held flag stays the verdict, it is never promoted.
export const TRIAL = { dt: 1 / 240, samples: 721, durationS: 3, windowSamples: 121, liftMm: 160, contactN: 0.01 };

/** Validates a record and summarises it from its own frames. Returns {ok:false, message} for a calculation problem. */
export function summarize(record, liveParams = null) {
  if (!record) return { ok: false, stale: true, message: 'No calculated trial: the settings are being edited. Release the control to calculate.' };
  const calc = (what) => ({ ok: false, message: `The trial record ${what}, so it cannot be used. That is a calculation problem, not a failed grip.` });
  const f = record.frames;
  const p = record.params;
  if (!p || typeof record.held !== 'boolean' || !Number.isFinite(record.end) || !Number.isFinite(record.peak)) return calc('is incomplete');
  if (!same(record.dt, TRIAL.dt)) return calc('has an unexpected time step');
  if (!Array.isArray(f) || f.length !== TRIAL.samples) return calc(`does not cover the full ${TRIAL.durationS} s trial`);
  for (const k of ['mass', 'friction', 'force', 'offset']) if (!Number.isFinite(p[k])) return calc(`has no ${k}`);
  const finite = (fr) => fr && [fr.t, fr.lift, fr.left?.y, fr.right?.y].every(Number.isFinite) && Array.isArray(fr.contacts) && fr.contacts.length === 2 && fr.contacts.every(Number.isFinite);
  for (let i = 0; i < f.length; i++) {
    if (!finite(f[i])) return calc('has missing or non-finite values');
    if (Math.abs(f[i].t - i * TRIAL.dt) > 1e-9) return calc('has missing or out-of-order samples');
  }
  const first = f[0], last = f.at(-1);
  const win = f.slice(-TRIAL.windowSamples);
  const heldFromFrames = win.every((fr) => fr.lift >= TRIAL.liftMm && fr.contacts.every((x) => x > TRIAL.contactN));
  const peakFromFrames = Math.max(0, ...f.map((fr) => fr.lift));
  if (!same(last.lift, record.end) || !same(peakFromFrames, record.peak) || heldFromFrames !== record.held) return calc('disagrees with itself');
  // Inputs attached to the result: a record that no longer matches the controls on screen is stale.
  if (liveParams && !['mass', 'friction', 'force', 'offset'].every((k) => same(Number(liveParams[k]), p[k]))) return { ok: false, stale: true, message: 'The controls no longer match the last calculated trial. Release the control to calculate it.' };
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
