// Humanoid Skills Lab: pure scoring, sampling and export contract (WH-HSL-20261218).
// No DOM, engine or network. Shared by the browser worker, the Node runner and the tests,
// so rendering, scoring and exports apply exactly the same rules.

export const CORE_VERSION = 'humanoid-skills-core/1.0.0';
export const RUN_SCHEMA = 'whyhumanoid.humanoid-skills.run';
export const BATCH_SCHEMA = 'whyhumanoid.humanoid-skills.batch';
export const SCHEMA_VERSION = 1;
export const SAMPLE_HZ = 50;
export const ENGINE_VERSION = '4.0.1'; // the vendored MuJoCo WebAssembly build; any other build is refused

// Box half extents from the pinned source scene (ground_box.xml, geom "obj").
export const BOX_HALF_EXTENTS_M = Object.freeze([0.1025, 0.0625, 0.14]);

export const INPUT_RANGES = Object.freeze({
  offsetXcm: { min: -10, max: 10, default: 0, unit: 'cm', label: 'Box offset X', changes: 'Initial box centre along world X, added to the source position before the first step.' },
  offsetYcm: { min: -10, max: 10, default: 0, unit: 'cm', label: 'Box offset Y', changes: 'Initial box centre along world Y, added to the source position before the first step.' },
  massKg: { min: 0.2, max: 2, default: 0.6, unit: 'kg', label: 'Box mass', changes: 'Mass of the box geom "obj" only.' },
  friction: { min: 0.2, max: 1.2, default: 0.6, unit: 'coefficient', label: 'Floor and box friction', changes: 'Sliding friction of the floor plane and the box. Hand and foot geoms keep their source friction.' },
});

export const TARGET_RANGES = Object.freeze({
  centerXm: { min: -2, max: 0.5, default: -1.05, unit: 'm' },
  centerYm: { min: -1.5, max: 0.5, default: -0.7, unit: 'm' },
  halfWidthXm: { min: 0.1, max: 0.6, default: 0.25, unit: 'm' },
  halfWidthYm: { min: 0.1, max: 0.6, default: 0.25, unit: 'm' },
  tiltToleranceDeg: { min: 2, max: 30, default: 10, unit: 'deg' },
  dwellS: { min: 0.2, max: 2, default: 0.5, unit: 's' },
});

export const PUSH_RANGES = Object.freeze({
  forceN: { min: 0, max: 150, default: 60, unit: 'N' },
  startS: { min: 0.5, max: 9, default: 4.5, unit: 's' },
  durationS: { min: 0.02, max: 0.5, default: 0.1, unit: 's' },
  recoveryWindowS: { min: 0.2, max: 3, default: 1, unit: 's' },
});

// Fixed thresholds. Pickup thresholds are those of the existing physical pickup task.
export const THRESHOLDS = Object.freeze({
  pickupLiftM: 0.3,
  pickupHoldS: 2,
  fallPelvisHeightM: 0.35,
  fallBaseTiltDeg: 85,
  groundClearanceM: 0.01,
  settledLinearSpeedMps: 0.05,
  settledAngularSpeedRadps: 0.5,
  effortToleranceNm: 1e-4,
});

export const DURATION_S = 9.9;
export const TIMESTEP_S = 0.001;
export const FULL_STEPS = Math.round(DURATION_S / TIMESTEP_S); // 9900 scored integration steps
export const TRACE_SAMPLES = Math.round(DURATION_S * SAMPLE_HZ); // 495 recorded frames
// Dimensions of the pinned G1 box scene (free base 7 + 29 joints + free box 7; 29 actuators).
export const MODEL_DIMS = Object.freeze({ nq: 43, nu: 29 });
export const PHASES = Object.freeze(['approach', 'contact', 'carrying', 'released', 'fallen']);

const finite = (x) => typeof x === 'number' && Number.isFinite(x);
// Delivery comparisons of the form 'at most' allow 1e-9 for floating-point noise (a 10° tilt computes as
// 10.000000000000012°). Pickup comparisons keep the existing task's strict rules unchanged.
export const EPSILON = 1e-9;
const round = (x, d = 6) => (finite(x) ? Math.round(x * 10 ** d) / 10 ** d : x);

function bounded(value, range, name) {
  const v = Number(value ?? range.default);
  if (!finite(v) || v < range.min - 1e-9 || v > range.max + 1e-9) throw new RangeError(`${name} must be between ${range.min} and ${range.max} ${range.unit}.`);
  return v;
}

export function normalizeInputs(inputs = {}) {
  const out = {};
  for (const [k, r] of Object.entries(INPUT_RANGES)) out[k] = bounded(inputs[k], r, r.label);
  return out;
}

export function normalizeTarget(target = {}) {
  const out = {};
  for (const [k, r] of Object.entries(TARGET_RANGES)) out[k] = bounded(target[k], r, k);
  return out;
}

export function normalizePush(push) {
  if (!push || push.enabled === false) return null;
  const out = { enabled: true, body: 'pelvis', direction: 'world +Y (lateral)' };
  for (const [k, r] of Object.entries(PUSH_RANGES)) out[k] = bounded(push[k], r, `Push ${k}`);
  if (out.startS + out.durationS > DURATION_S) throw new RangeError('The push must end before the run ends.');
  return out;
}

// --- geometry -----------------------------------------------------------
export function rotate(q, v) { // q = [x,y,z,w]
  const [x, y, z, w] = q, [vx, vy, vz] = v;
  const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
  return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
}
export function boxCorners(position, quaternionXyzw, half = BOX_HALF_EXTENTS_M) {
  const corners = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const r = rotate(quaternionXyzw, [sx * half[0], sy * half[1], sz * half[2]]);
    corners.push([position[0] + r[0], position[1] + r[1], position[2] + r[2]]);
  }
  return corners;
}
// Tilt of the box's local Z axis from world Z, in degrees. 0 = upright as placed in the source scene.
export function tiltDeg(q) {
  const c = 1 - 2 * (q[0] ** 2 + q[1] ** 2);
  return Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI;
}
export function zoneRect(target) {
  return { minX: target.centerXm - target.halfWidthXm, maxX: target.centerXm + target.halfWidthXm, minY: target.centerYm - target.halfWidthYm, maxY: target.centerYm + target.halfWidthYm };
}
// Footprint rule: all eight corners projected to the floor must lie inside the zone (edges inclusive).
// The renderer draws the same projected corners with the same function.
export function footprint(position, quaternionXyzw, half = BOX_HALF_EXTENTS_M) {
  return boxCorners(position, quaternionXyzw, half).map(([x, y]) => [x, y]);
}
export function footprintInZone(points, target) {
  const r = zoneRect(target);
  let worst = Infinity; // signed margin to the nearest edge, negative when outside
  for (const [x, y] of points) worst = Math.min(worst, x - r.minX, r.maxX - x, y - r.minY, r.maxY - y);
  return { inside: worst >= -EPSILON, marginM: worst };
}

// --- seeded sampling ------------------------------------------------------
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const MAX_BATCH = 100;
export function normalizeBatchRanges(ranges = {}) {
  const out = {};
  for (const [k, r] of Object.entries(INPUT_RANGES)) {
    const span = ranges[k] ?? { min: r.default, max: r.default };
    const min = bounded(span.min, r, `${r.label} minimum`), max = bounded(span.max, r, `${r.label} maximum`);
    if (min > max) throw new RangeError(`${r.label}: the minimum exceeds the maximum.`);
    out[k] = { min, max };
  }
  return out;
}
export function sampleBatch({ seed, count, ranges }) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xFFFFFFFF) throw new RangeError('The seed must be an integer from 0 to 4294967295.');
  if (!Number.isInteger(count) || count < 1 || count > MAX_BATCH) throw new RangeError(`Choose 1 to ${MAX_BATCH} runs.`);
  const r = normalizeBatchRanges(ranges), rand = mulberry32(seed), cases = [];
  for (let i = 0; i < count; i++) {
    const inputs = {};
    // Fixed key order keeps the draw sequence reproducible. Values are rounded to the display precision.
    for (const k of Object.keys(INPUT_RANGES)) { const u = rand(); inputs[k] = round(r[k].min + u * (r[k].max - r[k].min), k === 'massKg' || k === 'friction' ? 3 : 2); }
    cases.push({ index: i, inputs: normalizeInputs(inputs) });
  }
  return { seed, count, ranges: r, cases };
}

// --- per-step evaluator ---------------------------------------------------
const isPoint = (p, n) => Array.isArray(p) && p.length === n && p.every(finite);
// Returns a reason when a measurement is unusable, so it is rejected before any criterion reads it.
export function stateProblem(m) {
  if (!m || typeof m !== 'object') return 'The engine returned no state.';
  const nums = ['time', 'liftM', 'minCornerZ', 'tiltDeg', 'linearSpeed', 'angularSpeed', 'pelvisHeight', 'baseTiltDeg'];
  for (const k of nums) if (!finite(m[k])) return `The engine returned a non-finite or missing ${k}.`;
  if (!isPoint(m.boxPosition, 3)) return 'The box position is missing or not finite.';
  if (m.initialBoxPosition !== undefined && !isPoint(m.initialBoxPosition, 3)) return 'The initial box position is not finite.';
  if (!Array.isArray(m.footprint) || m.footprint.length !== 8 || !m.footprint.every((p) => isPoint(p, 2))) return 'The box footprint must have eight finite corners.';
  for (const k of ['handContactLeft', 'handContactRight', 'floorContact', 'bodyOnFloor']) if (typeof m[k] !== 'boolean') return `Contact flag ${k} is missing.`;
  if (!Array.isArray(m.effortViolations)) return 'The motor effort check is missing.';
  if (m.time < 0 || m.tiltDeg < 0 || m.tiltDeg > 180 || m.linearSpeed < 0 || m.angularSpeed < 0) return 'The engine returned an impossible state.';
  return null;
}
// observe() must be called once per integration step with a measurement taken from the engine:
// {time, liftM, handContactLeft, handContactRight, floorContact, minCornerZ, tiltDeg, linearSpeed, angularSpeed,
//  boxPosition, footprint, pelvisHeight, baseTiltDeg, bodyOnFloor, effortViolations}
export function createEvaluator({ target: targetInput, durationS = DURATION_S, timestepS = TIMESTEP_S } = {}) {
  const target = normalizeTarget(targetInput), T = THRESHOLDS;
  const expectedSteps = Math.round(durationS / timestepS);
  const windowStart = durationS - target.dwellS;
  const s = {
    steps: 0, lastTime: -Infinity, invalid: null,
    maxLift: 0, maxLiftAt: null, handContactObserved: false, holdStart: null, maxHold: 0, holdMetAt: null,
    fallAt: null, fallEvidence: null, effortAt: null, effortJoints: new Set(),
    lastHandContactAt: null, initialBox: null, boxAtRelease: null, tipAfterRelease: null,
    window: { ground: null, released: null, upright: null, inZone: null, settled: null },
    worst: { tilt: 0, margin: Infinity, linear: 0, angular: 0, clearance: 0 },
    final: null,
  };
  const note = (key, time, value, threshold, extra = {}) => { if (!s.window[key]) s.window[key] = { time, value, threshold, ...extra }; };
  function observe(m) {
    if (s.invalid) return;
    const problem = stateProblem(m);
    if (problem) { s.invalid = { time: finite(m?.time) ? m.time : null, reason: problem }; return; }
    // Every integration step must be observed, in order, from t = 0: a sparse or gapped trace is never scored.
    const expected = s.steps * timestepS;
    if (m.time <= s.lastTime) { s.invalid = { time: m.time, reason: 'Simulation time did not advance.' }; return; }
    if (Math.abs(m.time - expected) > timestepS * 1e-3) { s.invalid = { time: m.time, reason: `Expected the step at ${round(expected, 6)} s, received ${m.time} s. Every step must be observed.` }; return; }
    s.steps++; s.lastTime = m.time; s.initialBox ??= m.initialBoxPosition ?? m.boxPosition;
    const hand = !!(m.handContactLeft || m.handContactRight);
    if (m.liftM > s.maxLift) { s.maxLift = m.liftM; s.maxLiftAt = m.time; }
    if (hand) { s.handContactObserved = true; s.lastHandContactAt = m.time; s.boxAtRelease = null; s.tipAfterRelease = null; }
    else if (s.boxAtRelease === null && s.lastHandContactAt !== null) s.boxAtRelease = { time: m.time, position: m.boxPosition.slice(), tiltDeg: round(m.tiltDeg, 2) };
    if (!hand && s.lastHandContactAt !== null && s.tipAfterRelease === null && m.tiltDeg > target.tiltToleranceDeg + EPSILON) s.tipAfterRelease = { time: m.time, tiltDeg: round(m.tiltDeg, 2) };
    const holding = m.liftM > T.pickupLiftM && hand;
    if (holding && s.holdStart === null) s.holdStart = m.time;
    if (!holding) s.holdStart = null;
    if (s.holdStart !== null) { s.maxHold = Math.max(s.maxHold, m.time - s.holdStart); if (s.holdMetAt === null && m.time - s.holdStart > T.pickupHoldS) s.holdMetAt = m.time; }
    if (s.fallAt === null && (m.pelvisHeight < T.fallPelvisHeightM || m.bodyOnFloor || m.baseTiltDeg > T.fallBaseTiltDeg)) {
      s.fallAt = m.time; s.fallEvidence = m.pelvisHeight < T.fallPelvisHeightM ? `Pelvis height ${m.pelvisHeight.toFixed(3)} m, below ${T.fallPelvisHeightM} m.` : m.bodyOnFloor ? 'Pelvis, torso or head touched the floor.' : `Base tilt ${m.baseTiltDeg.toFixed(1)}°, above ${T.fallBaseTiltDeg}°.`;
    }
    if (m.effortViolations?.length) { s.effortAt ??= m.time; m.effortViolations.forEach((j) => s.effortJoints.add(j)); }
    if (m.time >= windowStart - 1e-9) {
      const zone = footprintInZone(m.footprint, target), clearance = m.minCornerZ;
      s.worst.tilt = Math.max(s.worst.tilt, m.tiltDeg); s.worst.margin = Math.min(s.worst.margin, zone.marginM);
      s.worst.linear = Math.max(s.worst.linear, m.linearSpeed); s.worst.angular = Math.max(s.worst.angular, m.angularSpeed); s.worst.clearance = Math.max(s.worst.clearance, clearance);
      if (!(clearance <= T.groundClearanceM + EPSILON && m.floorContact)) note('ground', m.time, round(clearance, 4), T.groundClearanceM, { floorContact: !!m.floorContact });
      if (hand) note('released', m.time, true, false);
      if (m.tiltDeg > target.tiltToleranceDeg + EPSILON) note('upright', m.time, round(m.tiltDeg, 2), target.tiltToleranceDeg);
      if (!zone.inside) note('inZone', m.time, round(zone.marginM, 4), 0);
      if (!(m.linearSpeed <= T.settledLinearSpeedMps + EPSILON && m.angularSpeed <= T.settledAngularSpeedRadps + EPSILON)) note('settled', m.time, { linear: round(m.linearSpeed, 4), angular: round(m.angularSpeed, 4) }, { linear: T.settledLinearSpeedMps, angular: T.settledAngularSpeedRadps });
    }
    s.final = { time: m.time, boxPosition: m.boxPosition.slice(), tiltDeg: m.tiltDeg, hand };
  }
  function finish({ status = 'complete', reason = null } = {}) {
    const T2 = THRESHOLDS;
    if (s.invalid) return { status: 'invalid', reason: s.invalid.reason, invalidAt: s.invalid.time, scored: false };
    if (status !== 'complete') return { status, reason: reason ?? `Run ${status}.`, scored: false, observedUntilS: s.final?.time ?? 0 };
    // The last step starts at durationS - 1 ms; measurements are stamped with step start times.
    if (!s.final || s.steps !== expectedSteps || s.final.time < durationS - timestepS * 1.5) return { status: 'incomplete', reason: 'The run ended before its full duration; it is not scored.', scored: false, observedUntilS: s.final?.time ?? 0 };
    const noFall = s.fallAt === null, effort = s.effortAt === null;
    const pickupCriteria = {
      liftOver30cm: { passed: s.maxLift > T2.pickupLiftM, value: round(s.maxLift, 4), threshold: T2.pickupLiftM, unit: 'm', time: s.maxLiftAt },
      handContact: { passed: s.handContactObserved, value: s.handContactObserved },
      holdOver30cmFor2s: { passed: s.maxHold > T2.pickupHoldS, value: round(s.maxHold, 3), threshold: T2.pickupHoldS, unit: 's', time: s.holdMetAt },
      robotStayedUpright: { passed: noFall, time: s.fallAt, evidence: s.fallEvidence },
      motorEffortWithinCaps: { passed: effort, time: s.effortAt, joints: [...s.effortJoints] },
    };
    const pickup = Object.values(pickupCriteria).every((c) => c.passed);
    const releasedForGood = s.final && !s.final.hand && s.lastHandContactAt !== null;
    const releaseAt = releasedForGood ? s.boxAtRelease?.time ?? null : null;
    const releaseAfterHold = pickup && releaseAt !== null && s.holdMetAt !== null && releaseAt > s.holdMetAt;
    const transportM = s.boxAtRelease && s.initialBox ? Math.hypot(s.boxAtRelease.position[0] - s.initialBox[0], s.boxAtRelease.position[1] - s.initialBox[1]) : null;
    const w = s.window, wStart = round(windowStart, 3);
    const windowCrit = (key, label, unit, passMsg) => ({ passed: !w[key], label, unit, windowStartS: wStart, ...(w[key] ? { time: w[key].time, value: w[key].value, threshold: w[key].threshold, ...(w[key].floorContact !== undefined ? { floorContact: w[key].floorContact } : {}) } : { evidence: passMsg }) });
    const deliveryCriteria = {
      onGround: windowCrit('ground', 'Box resting on the floor', 'm', `Lowest corner at most ${T2.groundClearanceM} m with floor contact over the final ${target.dwellS} s.`),
      handsReleased: windowCrit('released', 'Hands released', null, 'No hand contact over the final window.'),
      upright: windowCrit('upright', `Tilt at most ${target.tiltToleranceDeg}°`, 'deg', `Worst tilt ${round(s.worst.tilt, 2)}°.`),
      inZone: windowCrit('inZone', 'Footprint inside the zone', 'm', `Smallest margin ${round(s.worst.margin, 3)} m.`),
      settled: windowCrit('settled', 'Box settled', 'm/s, rad/s', `Worst speeds ${round(s.worst.linear, 3)} m/s and ${round(s.worst.angular, 3)} rad/s.`),
    };
    const deliveryEvaluated = pickup && releaseAfterHold && noFall;
    const delivered = deliveryEvaluated && Object.values(deliveryCriteria).every((c) => c.passed);
    // Unstable release: the box was released after the hold but tipped past the tolerance afterwards.
    const unstableRelease = releaseAfterHold && !deliveryCriteria.upright.passed && s.tipAfterRelease !== null;
    const reasons = [];
    for (const [k, c] of Object.entries(pickupCriteria)) if (!c.passed) reasons.push({ stage: 'pickup', criterion: k, time: c.time ?? null });
    if (pickup && !releaseAfterHold) reasons.push({ stage: 'release', criterion: releasedForGood ? 'releaseBeforeHoldMet' : 'notReleased', time: releaseAt });
    if (deliveryEvaluated) for (const [k, c] of Object.entries(deliveryCriteria)) if (!c.passed) reasons.push({ stage: 'delivery', criterion: k, time: c.time });
    if (unstableRelease) {
      const atRelease = s.tipAfterRelease.time === releaseAt;
      const evidence = atRelease
        ? `The box was already tilted ${s.boxAtRelease.tiltDeg}° when the hands released at ${releaseAt.toFixed(3)} s; it ended at ${round(s.final.tiltDeg, 1)}°.`
        : `The hands released at ${releaseAt?.toFixed(3)} s with the box at ${s.boxAtRelease?.tiltDeg}°; tilt passed ${target.tiltToleranceDeg}° at ${s.tipAfterRelease.time.toFixed(3)} s and ended at ${round(s.final.tiltDeg, 1)}°.`;
      reasons.push({ stage: 'delivery', criterion: 'unstableRelease', time: s.tipAfterRelease.time, evidence });
    }
    return {
      status: 'complete', scored: true, steps: s.steps, durationS: round(s.final.time, 3),
      pickup: { passed: pickup, criteria: pickupCriteria },
      transport: { distanceM: round(transportM, 4), releaseAtS: releaseAt === null ? null : round(releaseAt, 3), tiltAtReleaseDeg: releaseAt === null ? null : s.boxAtRelease.tiltDeg, releaseAfterHold, holdMetAtS: s.holdMetAt === null ? null : round(s.holdMetAt, 3) },
      delivery: { evaluated: deliveryEvaluated, passed: delivered, criteria: deliveryEvaluated ? deliveryCriteria : null, notEvaluatedBecause: deliveryEvaluated ? null : !pickup ? 'Pickup did not pass.' : !noFall ? 'The robot fell.' : 'The box was not released after the hold.' },
      fall: { fell: !noFall, atS: s.fallAt, evidence: s.fallEvidence },
      unstableRelease, tippedAfterRelease: s.tipAfterRelease,
      final: { boxPosition: s.final.boxPosition.map((v) => round(v, 4)), tiltDeg: round(s.final.tiltDeg, 2), handContact: s.final.hand },
      reasons,
      target,
    };
  }
  return { observe, finish, target, windowStart };
}

// --- export contract ----------------------------------------------------
export function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().filter((k) => value[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
  return JSON.stringify(value);
}
// FNV-1a 64-bit over the canonical JSON. A content digest to detect corruption, not a security signature.
export function digest(value) {
  const text = stableStringify(value);
  let h1 = 0xcbf29ce4 >>> 0, h2 = 0x84222325 >>> 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h2 ^= c & 0xff; h1 ^= c >>> 8;
    const lo = Math.imul(h2, 0x1b3) >>> 0, carry = Math.floor((h2 * 0x1b3) / 4294967296);
    h1 = (Math.imul(h1, 0x1b3) + Math.imul(h2, 0x100) + carry) >>> 0; h2 = lo;
  }
  return `fnv1a64:${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export const TRACE_FIELDS = Object.freeze(['t', 'qpos', 'action', 'box', 'boxQuat', 'boxLinVel', 'boxAngVel', 'contacts', 'phase']);
export const CONTACT_FLAGS = Object.freeze(['leftHand', 'rightHand', 'floor']);

export function sealExport(body) {
  const { digest: _ignored, ...content } = body;
  return { ...content, digest: digest(content) };
}

export class ExportError extends Error {}

// Fail closed: every check must pass before a file is shown as a recorded run or batch.
// `provenance` is what this page runs: {modelSha256, policySha256, engineSha256, codeSha256, engineVersion}.
// Hashes are required; a file recorded with other code, model, policy or engine is stale, never relabelled.
export const PROVENANCE_KEYS = Object.freeze(['modelSha256', 'policySha256', 'engineSha256', 'codeSha256']);
const HEX64 = /^[0-9a-f]{64}$/;
const fail = (message) => { throw new ExportError(message); };
const sameJSON = (a, b) => stableStringify(a) === stableStringify(b);
function checkProvenance(p, expected) {
  if (!p || typeof p !== 'object') fail('Provenance is missing.');
  if (!p.engine?.version || !p.coreVersion) fail('Engine or scoring versions are missing.');
  if (p.coreVersion !== CORE_VERSION) fail(`Scored with ${p.coreVersion}; this page uses ${CORE_VERSION}.`);
  for (const k of PROVENANCE_KEYS) if (!HEX64.test(p[k] ?? '')) fail(`Provenance ${k} is missing or malformed.`);
  if (!expected) return;
  const names = { modelSha256: 'model', policySha256: 'policy', engineSha256: 'engine build', codeSha256: 'scoring and simulation code' };
  for (const k of PROVENANCE_KEYS) {
    if (!HEX64.test(expected[k] ?? '')) fail(`This page does not know its own ${names[k]} hash, so it cannot check the file.`);
    if (p[k] !== expected[k]) fail(`The ${names[k]} differs from the one this page runs. The export is stale.`);
  }
  if (!expected.engineVersion) fail('This page does not know its engine version.');
  if (p.engine.version !== expected.engineVersion) fail(`Recorded with MuJoCo ${p.engine.version}; this page runs ${expected.engineVersion}.`);
}
function checkOutcome(o, where) {
  if (!o || typeof o !== 'object') fail(`${where}: the outcome is missing.`);
  if (o.status !== 'complete' || o.scored !== true) fail(`${where}: the outcome is not a complete, scored run.`);
  if (o.steps !== FULL_STEPS) fail(`${where}: ${o.steps} steps were scored; a full run has ${FULL_STEPS}.`);
  if (!o.pickup?.criteria || typeof o.pickup.passed !== 'boolean') fail(`${where}: pickup criteria are missing.`);
  for (const k of ['liftOver30cm', 'handContact', 'holdOver30cmFor2s', 'robotStayedUpright', 'motorEffortWithinCaps']) if (typeof o.pickup.criteria[k]?.passed !== 'boolean') fail(`${where}: pickup criterion ${k} is missing.`);
  if (o.pickup.passed !== Object.values(o.pickup.criteria).every((c) => c.passed)) fail(`${where}: the pickup result does not follow from its criteria.`);
  if (!o.delivery || typeof o.delivery.evaluated !== 'boolean' || typeof o.delivery.passed !== 'boolean') fail(`${where}: the delivery result is missing.`);
  if (o.delivery.evaluated) {
    for (const k of ['onGround', 'handsReleased', 'upright', 'inZone', 'settled']) if (typeof o.delivery.criteria?.[k]?.passed !== 'boolean') fail(`${where}: delivery criterion ${k} is missing.`);
    if (o.delivery.passed !== Object.values(o.delivery.criteria).every((c) => c.passed)) fail(`${where}: the delivery result does not follow from its criteria.`);
  } else if (o.delivery.passed) fail(`${where}: a delivery that was not evaluated cannot pass.`);
  if (!o.transport || !o.fall || typeof o.fall.fell !== 'boolean' || !Array.isArray(o.reasons)) fail(`${where}: transport, fall or reasons are missing.`);
  if (!isPoint(o.final?.boxPosition, 3) || !finite(o.final?.tiltDeg)) fail(`${where}: the final state is missing.`);
}
function checkInputs(inputs, target, where) {
  try {
    if (!sameJSON(normalizeInputs(inputs), inputs)) fail(`${where}: inputs are incomplete.`);
    if (target !== undefined && !sameJSON(normalizeTarget(target), target)) fail(`${where}: the target is incomplete.`);
  } catch (e) { if (e instanceof ExportError) throw e; fail(`${where}: ${e.message}`); }
}
const unit = (q) => isPoint(q, 4) && Math.abs(Math.hypot(...q) - 1) < 1e-3;
function checkTrace(tr) {
  if (!tr || typeof tr !== 'object') fail('The trace is missing.');
  for (const f of TRACE_FIELDS) if (!Array.isArray(tr[f])) fail(`The trace is missing ${f}.`);
  const n = tr.t.length;
  if (n !== TRACE_SAMPLES) fail(`The trace has ${n} frames; a full run records ${TRACE_SAMPLES} at ${SAMPLE_HZ} Hz.`);
  for (const f of [...TRACE_FIELDS, ...['basePos', 'baseQuat'].filter((k) => tr[k] !== undefined)]) if (!Array.isArray(tr[f]) || tr[f].length !== n) fail('The trace columns have different lengths.');
  const rows = { qpos: (v) => isPoint(v, MODEL_DIMS.nq), action: (v) => isPoint(v, MODEL_DIMS.nu), box: (v) => isPoint(v, 3), boxQuat: unit, boxLinVel: (v) => isPoint(v, 3), boxAngVel: (v) => isPoint(v, 3), contacts: (v) => Array.isArray(v) && v.length === 3 && v.every((c) => c === 0 || c === 1), phase: (v) => PHASES.includes(v), basePos: (v) => isPoint(v, 3), baseQuat: unit };
  for (let i = 0; i < n; i++) {
    if (!finite(tr.t[i]) || Math.abs(tr.t[i] - i / SAMPLE_HZ) > 1e-6) fail(`Trace time ${i} is ${tr.t[i]}; frames must be every ${1000 / SAMPLE_HZ} ms from 0.`);
    for (const [f, ok] of Object.entries(rows)) if (tr[f] !== undefined && !ok(tr[f][i])) fail(`Trace ${f} frame ${i} is missing, has the wrong size or is not finite.`);
  }
}
export function readExport(text, { expect = RUN_SCHEMA, provenance = null } = {}) {
  let data;
  try { data = typeof text === 'string' ? JSON.parse(text) : text; } catch { fail('The file is not valid JSON.'); }
  if (!data || typeof data !== 'object') fail('The file is empty.');
  if (data.schema !== expect) fail(`Expected ${expect}, found ${data.schema ?? 'no schema'}.`);
  if (data.schemaVersion !== SCHEMA_VERSION) fail(`Unsupported schema version ${data.schemaVersion}.`);
  const { digest: d, ...content } = data;
  if (!d || digest(content) !== d) fail('The content digest does not match. The file is corrupt or was edited.');
  checkProvenance(data.provenance, provenance);
  if (expect === RUN_SCHEMA) {
    if (data.run?.status !== 'complete') fail(`The run is ${data.run?.status ?? 'missing'}; only complete runs can be replayed as results.`);
    checkInputs(data.run.inputs, data.run.target, 'Run');
    if (data.run.push !== null && data.run.push !== undefined) { try { normalizePush(data.run.push); } catch (e) { fail(`Run: ${e.message}`); } }
    checkOutcome(data.run.outcome, 'Run');
    if (!sameJSON(data.run.outcome.target, data.run.target)) fail('Run: the outcome was scored against a different target.');
    checkTrace(data.trace);
  } else if (expect === BATCH_SCHEMA) {
    const rows = data.rows;
    if (!Array.isArray(rows) || !Number.isInteger(data.requested) || data.requested < 1 || data.requested > MAX_BATCH) fail('The batch rows or requested count are missing.');
    if (rows.length > data.requested) fail('The batch has more rows than it requested.');
    const seen = new Set();
    for (const r of rows) {
      if (!Number.isInteger(r?.index) || r.index < 0 || r.index >= data.requested || seen.has(r.index)) fail(`Batch row index ${r?.index} is missing, out of range or repeated.`);
      seen.add(r.index);
      if (!RUN_STATUSES.includes(r.status)) fail(`Batch row ${r.index} has an unknown status.`);
      if (r.scored !== (r.status === 'complete')) fail(`Batch row ${r.index}: only complete runs are scored.`);
      if (r.scored && (typeof r.pickup !== 'boolean' || typeof r.delivered !== 'boolean' || typeof r.deliveryEvaluated !== 'boolean' || !Array.isArray(r.reasons))) fail(`Batch row ${r.index}: the scored result is incomplete.`);
      checkInputs(r.inputs, undefined, `Batch row ${r.index}`);
    }
    if (data.seed !== null && data.seed !== undefined) {
      let plan;
      try { plan = sampleBatch({ seed: data.seed, count: data.requested, ranges: data.ranges }); } catch (e) { fail(`The batch seed or ranges are invalid: ${e.message}`); }
      for (const r of rows) if (!sameJSON(plan.cases[r.index].inputs, r.inputs)) fail(`Batch row ${r.index}: its inputs are not the ones its seed draws.`);
    }
    if (!sameJSON(batchCounts(rows, data.requested), data.counts)) fail('The batch counts do not match its rows.');
    if (data.finishedAt != null && !batchCounts(rows, data.requested).allRun) fail('The batch says it finished, but runs are still cancelled or not started.');
  }
  return data;
}
export const RUN_STATUSES = Object.freeze(['complete', 'cancelled', 'aborted', 'invalid', 'incomplete', 'error']);

// Phase labels come from measured state only.
export function phaseOf({ liftM, hand, released, holdMet, fell }) {
  if (fell) return 'fallen';
  if (released && holdMet) return 'released';
  if (hand && liftM > THRESHOLDS.pickupLiftM) return 'carrying';
  if (hand) return 'contact';
  return holdMet ? 'released' : 'approach';
}

// Batch denominators: errors, aborted, cancelled and pending runs are never counted as task results.
export function batchCounts(rows, requested) {
  const by = (f) => rows.filter(f).length;
  const scored = rows.filter((r) => r.scored);
  const reasons = {};
  for (const r of scored) for (const x of r.reasons ?? []) reasons[`${x.stage}:${x.criterion}`] = (reasons[`${x.stage}:${x.criterion}`] ?? 0) + 1;
  return {
    // recorded: rows in the file. finished: runs that reached an end of their own (complete, aborted, invalid, error);
    // a cancelled run did not finish. notStarted: never ran. toRun: what a resume would still compute (not started
    // plus cancelled). allRun: nothing left to run; only then is a batch complete as a batch.
    requested, recorded: rows.length, finished: rows.length - by((r) => r.status === 'cancelled'), notStarted: requested - rows.length,
    toRun: requested - rows.length + by((r) => r.status === 'cancelled'), allRun: requested - rows.length + by((r) => r.status === 'cancelled') === 0,
    complete: by((r) => r.status === 'complete'), cancelled: by((r) => r.status === 'cancelled'), aborted: by((r) => r.status === 'aborted'),
    invalid: by((r) => r.status === 'invalid' || r.status === 'incomplete'), error: by((r) => r.status === 'error'),
    scored: scored.length,
    pickupPassed: scored.filter((r) => r.pickup).length, pickupFailed: scored.filter((r) => r.pickup === false).length,
    deliveryEvaluated: scored.filter((r) => r.deliveryEvaluated).length,
    delivered: scored.filter((r) => r.delivered).length, notDelivered: scored.filter((r) => r.delivered === false).length,
    fell: scored.filter((r) => r.fell).length,
    failureReasons: reasons,
  };
}
