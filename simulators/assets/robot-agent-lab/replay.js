// Compact engine frames for recorded replay. Lift, contact forces and jaw heights keep full precision (they are
// graded or measured); horizontal positions and the cube angle keep 1 µm or 1 µrad for drawing. Replay never recomputes physics or re-asks an actor.
export const FRAME_FIELDS = ['liftMm', 'leftContactN', 'rightContactN', 'cubeX', 'cubeY', 'cubeAngle', 'leftX', 'leftY', 'rightX', 'rightY'];
const um = (n) => Math.round(n * 1e6) / 1e6;
export function compact(record) {
  return {
    header: { engine: record.engine, dt: record.dt, params: record.params, peak: record.peak, end: record.end, held: record.held },
    fields: FRAME_FIELDS,
    frames: record.frames.map((f) => [f.lift, f.contacts[0], f.contacts[1], um(f.p.x), um(f.p.y), um(2 * Math.atan2(f.q.z, f.q.w)), um(f.left.x), f.left.y, um(f.right.x), f.right.y]),
  };
}
export function expand(c) {
  if (!c?.header || !Array.isArray(c.frames) || c.fields?.join() !== FRAME_FIELDS.join()) throw new Error('Not a compact grip recording.');
  const { dt } = c.header;
  return { ...c.header, recorded: true, frames: c.frames.map((r, i) => ({ t: i * dt, lift: r[0], contacts: [r[1], r[2]], p: { x: r[3], y: r[4] }, angle: r[5], left: { x: r[6], y: r[7] }, right: { x: r[8], y: r[9] } })) };
}
/** Frame index for a simulated time, clamped to the recording. */
export const indexAt = (record, tS) => Math.max(0, Math.min(record.frames.length - 1, Math.round(tS / record.dt)));
