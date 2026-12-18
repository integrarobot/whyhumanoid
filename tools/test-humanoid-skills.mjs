// Humanoid Skills Lab (WH-HSL-20261218): scoring boundaries, negative cases, seeds, export contract and the
// recorded five-offset preset. Pure: no engine. Engine parity lives in tools/test-humanoid-skills-engine.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const core = await import(new URL('simulators/assets/humanoid-skills-core.js', root));
const {
  THRESHOLDS, DURATION_S, TIMESTEP_S, BOX_HALF_EXTENTS_M, createEvaluator, footprint, footprintInZone, tiltDeg, normalizeTarget,
  normalizeInputs, normalizePush, sampleBatch, batchCounts, sealExport, readExport, ExportError, RUN_SCHEMA, BATCH_SCHEMA, CORE_VERSION,
} = core;
const preset = JSON.parse(read('simulators/assets/humanoid-skills/preset-x-offsets.json'));
const provenance = JSON.parse(read('simulators/assets/humanoid-skills/provenance.json'));
const byLabel = Object.fromEntries(preset.runs.map((r) => [r.label, r]));

const DEFAULT = normalizeTarget({});
const ZH = BOX_HALF_EXTENTS_M[2];
const qAboutX = (deg) => { const t = (deg * Math.PI) / 180; return [Math.sin(t / 2), 0, 0, Math.cos(t / 2)]; };

// A scripted episode at 1 kHz. Everything defaults to a clean delivery at the zone centre.
function episode(opts = {}) {
  const o = {
    graspAt: 3, holdFor: 2.5, lift: 0.5, releaseHand: true, final: [DEFAULT.centerXm, DEFAULT.centerYm, ZH], finalTilt: 0,
    clearance: 0, floorContact: true, linear: 0, angular: 0, fallAt: null, fall: { pelvisHeight: 0.2 }, effortAt: null, touchAt: null,
    endAt: DURATION_S, target: {}, mutate: null, ...opts,
  };
  const ev = createEvaluator({ target: o.target });
  const steps = Math.round(o.endAt / TIMESTEP_S);
  const release = Math.round((o.graspAt + o.holdFor) * 1e6) / 1e6;
  for (let i = 0; i < steps; i++) {
    const time = Math.round(i * TIMESTEP_S * 1e6) / 1e6;
    const holding = time >= o.graspAt && time <= release;
    const after = time > release;
    const q = after ? qAboutX(o.finalTilt) : [0, 0, 0, 1];
    const pos = after ? o.final.slice() : [0, 0, holding ? ZH + o.lift : ZH];
    let hand = holding || (!o.releaseHand && after);
    if (o.touchAt !== null && Math.abs(time - o.touchAt) < 1e-9) hand = true;
    const fell = o.fallAt !== null && time >= o.fallAt;
    const m = {
      time, liftM: pos[2] - ZH, handContactLeft: hand, handContactRight: false, floorContact: after ? o.floorContact : !holding,
      minCornerZ: after ? o.clearance : 0, tiltDeg: tiltDeg(q), linearSpeed: after ? o.linear : 0, angularSpeed: after ? o.angular : 0,
      boxPosition: pos, footprint: footprint(pos, q), initialBoxPosition: [0, 0, ZH],
      pelvisHeight: fell && o.fall.pelvisHeight !== undefined ? o.fall.pelvisHeight : 0.75, bodyOnFloor: fell && !!o.fall.bodyOnFloor,
      baseTiltDeg: fell && o.fall.baseTiltDeg !== undefined ? o.fall.baseTiltDeg : 2,
      effortViolations: o.effortAt !== null && Math.abs(time - o.effortAt) < 1e-9 ? ['left_elbow_joint'] : [],
    };
    if (o.mutate) o.mutate(m, i);
    ev.observe(m);
  }
  return ev.finish(o.finish ?? {});
}
const crit = (r, k) => r.delivery.criteria[k];
const reasonKeys = (r) => r.reasons.map((x) => `${x.stage}:${x.criterion}`);

test('pickup thresholds and fall criteria are those of the existing physical pickup task', () => {
  const worker = read('simulators/assets/physical-worker.js');
  assert.equal(THRESHOLDS.pickupLiftM, 0.3);
  assert.equal(THRESHOLDS.pickupHoldS, 2);
  assert.match(worker, /maximumHoldOver30cmS > 2/);
  assert.match(worker, /baseTilt > 85/);
  assert.match(worker, /\.35\)/);
  assert.equal(THRESHOLDS.fallBaseTiltDeg, 85);
  assert.equal(THRESHOLDS.fallPelvisHeightM, 0.35);
  assert.match(read('simulators/assets/physical-g1.js'), /rp\[2\]<\.35\|\|contacts\.bodyOnFloor/);
});

test('a clean scripted delivery passes every pickup and delivery criterion', () => {
  const r = episode();
  assert.equal(r.status, 'complete');
  assert.equal(r.pickup.passed, true);
  assert.equal(r.delivery.evaluated, true);
  assert.equal(r.delivery.passed, true, JSON.stringify(r.reasons));
  assert.deepEqual(r.reasons, []);
  assert.equal(r.transport.releaseAfterHold, true);
  assert.equal(r.transport.releaseAtS, 5.501);
  assert.equal(r.transport.tiltAtReleaseDeg, 0);
  assert.ok(Math.abs(r.transport.distanceM - Math.hypot(DEFAULT.centerXm, DEFAULT.centerYm)) < 1e-4);
});

test('boundaries: a hold of exactly 2 s and a lift of exactly 0.30 m fail; anything above passes', () => {
  // Contact from 3.000 to 5.000 s inclusive gives a measured hold of exactly 2.000 s.
  const exact = episode({ holdFor: 2 });
  assert.equal(exact.pickup.criteria.holdOver30cmFor2s.value, 2);
  assert.equal(exact.pickup.criteria.holdOver30cmFor2s.passed, false);
  assert.equal(exact.delivery.evaluated, false);
  assert.equal(exact.delivery.notEvaluatedBecause, 'Pickup did not pass.');
  assert.equal(episode({ holdFor: 2.001 }).pickup.criteria.holdOver30cmFor2s.passed, true);
  const lift = episode({ lift: 0.3 });
  assert.equal(lift.pickup.criteria.liftOver30cm.passed, false);
  assert.equal(lift.pickup.criteria.holdOver30cmFor2s.passed, false);
  assert.equal(episode({ lift: 0.3001 }).pickup.passed, true);
});

test('boundaries: tilt exactly at the tolerance passes, just above fails, with time and value', () => {
  assert.ok(tiltDeg(qAboutX(10)) > 10, 'the raw value carries floating-point noise');
  assert.equal(crit(episode({ finalTilt: 10 }), 'upright').passed, true);
  const over = episode({ finalTilt: 10.01 });
  assert.equal(crit(over, 'upright').passed, false);
  assert.equal(crit(over, 'upright').value, 10.01);
  assert.equal(crit(over, 'upright').time, 9.4);
  assert.equal(crit(episode({ finalTilt: 20, target: { tiltToleranceDeg: 20 } }), 'upright').passed, true);
});

test('boundaries: footprint margin 0 is inside (edges inclusive); outside by 1 mm fails', () => {
  const r = { centerXm: -1, centerYm: 0, halfWidthXm: 0.5, halfWidthYm: 0.5 };
  assert.deepEqual(footprintInZone([[-0.5, 0.5], [-1.5, -0.5]], r), { inside: true, marginM: 0 });
  assert.equal(footprintInZone([[-0.499, 0]], r).inside, false);
  assert.ok(Math.abs(footprintInZone([[-0.499, 0]], r).marginM + 0.001) < 1e-12);
  // Full scripted episode with the box edge exactly on the zone edge along X.
  const x = DEFAULT.centerXm + DEFAULT.halfWidthXm - BOX_HALF_EXTENTS_M[0];
  assert.equal(crit(episode({ final: [x, DEFAULT.centerYm, ZH] }), 'inZone').passed, true);
  assert.equal(crit(episode({ final: [x + 0.001, DEFAULT.centerYm, ZH] }), 'inZone').passed, false);
});

test('boundaries: ground clearance of 0.010 m with floor contact passes; above it or without floor contact fails', () => {
  assert.equal(crit(episode({ clearance: 0.01 }), 'onGround').passed, true);
  assert.equal(crit(episode({ clearance: 0.0101 }), 'onGround').passed, false);
  const lifted = crit(episode({ floorContact: false }), 'onGround');
  assert.equal(lifted.passed, false);
  assert.equal(lifted.floorContact, false);
});

test('boundaries: settled speeds at the limits pass, above them fail', () => {
  assert.equal(crit(episode({ linear: 0.05, angular: 0.5 }), 'settled').passed, true);
  assert.equal(crit(episode({ linear: 0.0501 }), 'settled').passed, false);
  assert.equal(crit(episode({ angular: 0.501 }), 'settled').passed, false);
});

test('the dwell window is continuous: one bad step inside it fails with its time; outside it does not count', () => {
  const late = episode({ mutate: (m) => { if (m.time === 9.7) m.tiltDeg = 45; } });
  assert.equal(crit(late, 'upright').passed, false);
  assert.equal(crit(late, 'upright').time, 9.7);
  const early = episode({ mutate: (m) => { if (m.time === 9.3) m.tiltDeg = 45; } });
  assert.equal(crit(early, 'upright').passed, true);
  const longer = episode({ target: { dwellS: 1 }, mutate: (m) => { if (m.time === 9.3) m.tiltDeg = 45; } });
  assert.equal(crit(longer, 'upright').passed, false);
});

test('negative: a hand touch inside the final window fails "Hands released" at that time', () => {
  const r = episode({ touchAt: 9.6 });
  assert.equal(r.delivery.evaluated, true);
  assert.equal(crit(r, 'handsReleased').passed, false);
  assert.equal(crit(r, 'handsReleased').time, 9.6);
});

test('negative: a box still held at the end is not released, so delivery is not evaluated', () => {
  const r = episode({ releaseHand: false });
  assert.equal(r.pickup.passed, true);
  assert.equal(r.delivery.evaluated, false);
  assert.deepEqual(reasonKeys(r), ['release:notReleased']);
  assert.equal(r.delivery.criteria, null);
});

test('negative: a short hold followed by a release fails pickup; delivery is not evaluated even if the box lands in the zone', () => {
  const r = episode({ holdFor: 1.5 });
  assert.equal(r.pickup.passed, false);
  assert.equal(r.delivery.evaluated, false);
  assert.ok(reasonKeys(r).includes('pickup:holdOver30cmFor2s'));
});

test('negative: each fall criterion stops delivery evaluation and records time and evidence; 85° itself is not a fall', () => {
  for (const [fall, pattern] of [[{ pelvisHeight: 0.349 }, /Pelvis height 0\.349 m/], [{ bodyOnFloor: true }, /touched the floor/], [{ baseTiltDeg: 85.1 }, /Base tilt 85\.1°/]]) {
    const r = episode({ fallAt: 7, fall });
    assert.equal(r.fall.fell, true);
    assert.equal(r.fall.atS, 7);
    assert.match(r.fall.evidence, pattern);
    assert.equal(r.pickup.criteria.robotStayedUpright.passed, false);
    assert.equal(r.delivery.evaluated, false);
  }
  assert.equal(episode({ fallAt: 7, fall: { baseTiltDeg: 85 } }).fall.fell, false);
  assert.equal(episode({ fallAt: 7, fall: { pelvisHeight: 0.35 } }).fall.fell, false);
});

test('negative: an effort above a joint cap fails pickup and names the joint', () => {
  const r = episode({ effortAt: 4 });
  assert.equal(r.pickup.criteria.motorEffortWithinCaps.passed, false);
  assert.deepEqual(r.pickup.criteria.motorEffortWithinCaps.joints, ['left_elbow_joint']);
  assert.equal(r.pickup.criteria.motorEffortWithinCaps.time, 4);
});

test('negative: non-finite state, time that does not advance, cancelled and incomplete runs are never scored', () => {
  const nan = episode({ mutate: (m) => { if (m.time === 6) m.boxPosition = [Number.NaN, 0, 0]; } });
  assert.equal(nan.status, 'invalid');
  assert.equal(nan.scored, false);
  assert.equal(nan.invalidAt, 6);
  const stuck = episode({ mutate: (m) => { if (m.time === 6) m.time = 5.999; } });
  assert.equal(stuck.status, 'invalid');
  assert.match(stuck.reason, /did not advance/);
  const cancelled = episode({ endAt: 4, finish: { status: 'cancelled' } });
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.scored, false);
  assert.equal(cancelled.observedUntilS, 3.999);
  const short = episode({ endAt: 9 });
  assert.equal(short.status, 'incomplete');
  assert.equal(short.scored, false);
  const missing = episode({ mutate: (m) => { if (m.time === 2) delete m.footprint; } });
  assert.equal(missing.status, 'invalid');
});

test('several delivery failures are reported separately with their own time and evidence', () => {
  const r = episode({ final: [DEFAULT.centerXm, DEFAULT.centerYm + 0.22, 0.0625], finalTilt: 90, clearance: 0 });
  assert.equal(r.delivery.evaluated, true);
  assert.equal(r.delivery.passed, false);
  assert.ok(Math.abs(DEFAULT.centerYm + 0.22 - DEFAULT.centerYm) < DEFAULT.halfWidthYm, 'the centre is inside the zone');
  assert.equal(crit(r, 'upright').passed, false);
  assert.equal(crit(r, 'inZone').passed, false);
  assert.equal(crit(r, 'onGround').passed, true);
  assert.deepEqual(reasonKeys(r), ['delivery:upright', 'delivery:inZone', 'delivery:unstableRelease']);
  const unstable = r.reasons.find((x) => x.criterion === 'unstableRelease');
  assert.match(unstable.evidence, /already tilted 90° when the hands released at 5\.501 s/);
  assert.equal(r.unstableRelease, true);
});

test('inputs, targets and the push are bounded with units; out-of-range values are rejected, never clamped', () => {
  assert.deepEqual(normalizeInputs({}), { offsetXcm: 0, offsetYcm: 0, massKg: 0.6, friction: 0.6 });
  assert.throws(() => normalizeInputs({ offsetXcm: 10.5 }), /Box offset X must be between -10 and 10 cm/);
  assert.throws(() => normalizeInputs({ massKg: 'heavy' }), RangeError);
  assert.deepEqual(DEFAULT, { centerXm: -1.05, centerYm: -0.7, halfWidthXm: 0.25, halfWidthYm: 0.25, tiltToleranceDeg: 10, dwellS: 0.5 });
  assert.throws(() => normalizeTarget({ halfWidthXm: 0.05 }), RangeError);
  assert.equal(normalizePush(null), null);
  assert.equal(normalizePush({ enabled: false }), null);
  assert.deepEqual(normalizePush({}), { enabled: true, body: 'pelvis', direction: 'world +Y (lateral)', forceN: 60, startS: 4.5, durationS: 0.1, recoveryWindowS: 1 });
  assert.throws(() => normalizePush({ startS: 9.5 }), /Push startS must be between 0.5 and 9 s/);
  assert.throws(() => normalizePush({ forceN: -5 }), RangeError);
});

test('seeded sampling is reproducible, in range, rounded and bounded to 100 runs', () => {
  const ranges = { offsetXcm: { min: -10, max: 10 }, offsetYcm: { min: -5, max: 5 }, massKg: { min: 0.4, max: 1.2 }, friction: { min: 0.4, max: 1 } };
  const a = sampleBatch({ seed: 20261218, count: 100, ranges }), b = sampleBatch({ seed: 20261218, count: 100, ranges });
  assert.deepEqual(a, b);
  assert.notDeepEqual(sampleBatch({ seed: 20261219, count: 100, ranges }).cases, a.cases);
  assert.deepEqual(sampleBatch({ seed: 20261218, count: 10, ranges }).cases, a.cases.slice(0, 10), 'a smaller batch is a prefix of the larger one');
  for (const c of a.cases) for (const [k, r] of Object.entries(ranges)) {
    assert.ok(c.inputs[k] >= r.min && c.inputs[k] <= r.max, `${k} ${c.inputs[k]}`);
    const d = k === 'massKg' || k === 'friction' ? 3 : 2;
    assert.equal(c.inputs[k], Math.round(c.inputs[k] * 10 ** d) / 10 ** d);
  }
  assert.deepEqual(a.cases[0].inputs, sampleBatch({ seed: 20261218, count: 1, ranges }).cases[0].inputs);
  const fixed = sampleBatch({ seed: 1, count: 3, ranges: {} });
  for (const c of fixed.cases) assert.deepEqual(c.inputs, normalizeInputs({}), 'unspecified ranges hold the default');
  assert.throws(() => sampleBatch({ seed: 1, count: 101, ranges }), /1 to 100/);
  assert.throws(() => sampleBatch({ seed: 1, count: 0, ranges }), /1 to 100/);
  assert.throws(() => sampleBatch({ seed: -1, count: 1, ranges }), /seed/);
  assert.throws(() => sampleBatch({ seed: 1.5, count: 1, ranges }), /seed/);
  assert.throws(() => sampleBatch({ seed: 1, count: 1, ranges: { massKg: { min: 1, max: 0.5 } } }), /minimum exceeds/);
});

test('batch denominators never count errors, aborted, cancelled, invalid or pending runs as results', () => {
  const rows = [
    { status: 'complete', scored: true, pickup: true, deliveryEvaluated: true, delivered: true, reasons: [] },
    { status: 'complete', scored: true, pickup: true, deliveryEvaluated: true, delivered: false, reasons: [{ stage: 'delivery', criterion: 'upright' }, { stage: 'delivery', criterion: 'unstableRelease' }] },
    { status: 'complete', scored: true, pickup: false, deliveryEvaluated: false, delivered: false, fell: true, reasons: [{ stage: 'pickup', criterion: 'robotStayedUpright' }] },
    { status: 'error', scored: false }, { status: 'aborted', scored: false }, { status: 'cancelled', scored: false }, { status: 'invalid', scored: false }, { status: 'incomplete', scored: false },
  ];
  const c = batchCounts(rows, 10);
  assert.deepEqual({ ...c, failureReasons: undefined }, { requested: 10, recorded: 8, finished: 7, notStarted: 2, toRun: 3, allRun: false, complete: 3, cancelled: 1, aborted: 1, invalid: 2, error: 1, scored: 3, pickupPassed: 2, pickupFailed: 1, deliveryEvaluated: 2, delivered: 1, notDelivered: 2, fell: 1, failureReasons: undefined });
  assert.deepEqual(c.failureReasons, { 'delivery:upright': 1, 'delivery:unstableRelease': 1, 'pickup:robotStayedUpright': 1 });
});

test('a cancelled batch is never complete: cancelled runs are not finished and stay to run', () => {
  const cancelled = [{ status: 'cancelled', scored: false }, { status: 'cancelled', scored: false }];
  const c = batchCounts(cancelled, 2);
  assert.equal(c.finished, 0); assert.equal(c.complete, 0); assert.equal(c.toRun, 2); assert.equal(c.allRun, false); assert.equal(c.scored, 0);
  const done = batchCounts([{ status: 'complete', scored: true, pickup: true, deliveryEvaluated: true, delivered: true, reasons: [] }, { status: 'error', scored: false }], 2);
  assert.equal(done.allRun, true); assert.equal(done.toRun, 0); assert.equal(done.finished, 2);
});

// --- export contract ------------------------------------------------------
const presetRun = () => structuredClone(byLabel['X 0 cm']);
const expectNow = { modelSha256: provenance.modelSha256, policySha256: provenance.policySha256, engineSha256: provenance.engineSha256, codeSha256: provenance.codeSha256, engineVersion: '4.0.1' };

test('export: a sealed run reads back identically; tampering, stale hashes, versions and bad traces fail closed', () => {
  const ok = readExport(JSON.stringify(presetRun()), { provenance: expectNow });
  assert.deepEqual(ok, presetRun());
  const fails = (mutate, pattern, { reseal = true, opts = { provenance: expectNow } } = {}) => {
    const r = presetRun(); mutate(r);
    assert.throws(() => readExport(JSON.stringify(reseal ? sealExport(r) : r), opts), (e) => e instanceof ExportError && pattern.test(e.message));
  };
  fails((r) => { r.run.outcome.delivery.passed = true; }, /digest does not match/, { reseal: false });
  assert.throws(() => readExport('{"schema":'), /not valid JSON/);
  fails((r) => { r.schema = BATCH_SCHEMA; }, /Expected whyhumanoid\.humanoid-skills\.run/);
  fails((r) => { r.schemaVersion = 2; }, /Unsupported schema version 2/);
  fails((r) => { r.provenance.coreVersion = 'humanoid-skills-core/0.9.0'; }, /Scored with humanoid-skills-core\/0\.9\.0/);
  fails((r) => { delete r.provenance.engine.version; }, /Engine or scoring versions are missing/);
  fails((r) => { r.provenance.modelSha256 = '0'.repeat(64); }, /model differs .* stale/);
  fails((r) => { r.provenance.policySha256 = '0'.repeat(64); }, /policy differs .* stale/);
  fails((r) => { r.provenance.engine.version = '3.3.0'; }, /Recorded with MuJoCo 3\.3\.0/);
  fails((r) => { r.run.status = 'cancelled'; }, /The run is cancelled/);
  fails((r) => { r.trace.qpos.pop(); }, /columns have different lengths/);
  fails((r) => { delete r.trace.boxQuat; }, /trace is missing/);
  fails((r) => { [r.trace.t[3], r.trace.t[4]] = [r.trace.t[4], r.trace.t[3]]; }, /Trace time 3 /);
  assert.throws(() => readExport(''), /not valid JSON/);
  assert.throws(() => readExport('null'), /empty/);
});

test('export: the batch schema is checked separately and keeps its denominators', () => {
  const body = sealExport({ schema: BATCH_SCHEMA, schemaVersion: 1, provenance: { coreVersion: CORE_VERSION, engine: { version: '4.0.1' }, modelSha256: provenance.modelSha256, policySha256: provenance.policySha256, engineSha256: provenance.engineSha256, codeSha256: provenance.codeSha256 }, requested: 3, rows: [], counts: batchCounts([], 3) });
  assert.equal(readExport(JSON.stringify(body), { expect: BATCH_SCHEMA }).counts.notStarted, 3);
  assert.throws(() => readExport(JSON.stringify(body)), /Expected whyhumanoid\.humanoid-skills\.run/);
});

// --- recorded preset ----------------------------------------------------
test('the recorded preset is current: same model, policy, engine and code hashes as provenance.json', () => {
  assert.equal(preset.runs.length, 5);
  for (const r of preset.runs) {
    readExport(JSON.stringify(r), { provenance: expectNow });
    for (const k of ['modelSha256', 'policySha256', 'engineSha256', 'codeSha256']) assert.equal(r.provenance[k], provenance[k], `${r.label}: ${k} is stale`);
    assert.equal(r.provenance.engine.version, '4.0.1');
    assert.equal(r.provenance.source.commit, '9c0213de26f92fa924fbf69497fc701f750b394c');
    assert.equal(r.provenance.timestepS, 0.001);
    assert.equal(r.provenance.sampleHz, 50);
    assert.deepEqual(r.provenance.command, [0.35, 0, 0]);
    assert.equal(r.run.outcome.steps, 9900);
    assert.deepEqual(r.run.inputs, { ...normalizeInputs({}), offsetXcm: r.run.inputs.offsetXcm });
    assert.equal(r.trace.t.length, 495);
    assert.equal(r.trace.t[1] - r.trace.t[0], 0.02);
  }
});

// 17 December references: regression values only, read from the recorded preset, never hardcoded in the lab.
const REFERENCES = [
  ['X -10 cm', -10, 59.27, 2.885, 0], ['X -5 cm', -5, 58.05, 2.859, 0], ['X 0 cm', 0, 56.75, 2.862, 90], ['X +5 cm', 5, 55.34, 2.85, 90], ['X +10 cm', 10, 53.5, 2.83, 90],
];
test('the preset reproduces the 17 December references: rise, hold, final tilt, all five pickups pass', () => {
  for (const [label, x, riseCm, holdS, tilt] of REFERENCES) {
    const o = byLabel[label].run.outcome;
    assert.equal(byLabel[label].run.inputs.offsetXcm, x);
    assert.ok(Math.abs(o.pickup.criteria.liftOver30cm.value * 100 - riseCm) < 0.01, `${label} rise ${o.pickup.criteria.liftOver30cm.value}`);
    assert.ok(Math.abs(o.pickup.criteria.holdOver30cmFor2s.value - holdS) < 0.002, `${label} hold ${o.pickup.criteria.holdOver30cmFor2s.value}`);
    assert.ok(Math.abs(o.final.tiltDeg - tilt) < 0.5, `${label} final tilt ${o.final.tiltDeg}`);
    assert.equal(o.pickup.passed, true);
    assert.equal(o.fall.fell, false);
    assert.equal(o.delivery.evaluated, true);
  }
  const at = (label, time) => { const tr = byLabel[label].trace; return tiltDeg(tr.boxQuat[tr.t.findIndex((t) => t >= time - 1e-9)]); };
  assert.ok(Math.abs(at('X 0 cm', 6.5) - 50) < 3, `X=0 at 6.50 s: ${at('X 0 cm', 6.5)}`);
  assert.ok(Math.abs(at('X -5 cm', 6.5) - 22) < 3, `X=-5 at 6.50 s: ${at('X -5 cm', 6.5)}`);
});

test('Codex regression: X=+10 cm fails both tilt and zone although its centre is inside (Y margin about -0.02525 m)', () => {
  const o = byLabel['X +10 cm'].run.outcome;
  assert.equal(o.delivery.passed, false);
  assert.equal(o.delivery.criteria.upright.passed, false);
  assert.equal(o.delivery.criteria.inZone.passed, false);
  assert.ok(Math.abs(o.delivery.criteria.inZone.value - -0.02525) < 0.0005, `margin ${o.delivery.criteria.inZone.value}`);
  const [x, y] = o.final.boxPosition;
  assert.ok(Math.abs(x - DEFAULT.centerXm) < DEFAULT.halfWidthXm && Math.abs(y - DEFAULT.centerYm) < DEFAULT.halfWidthYm, 'centre inside');
  for (const k of ['delivery:upright', 'delivery:inZone', 'delivery:unstableRelease']) assert.ok(reasonKeys(o).includes(k), k);
  // The same rule from the recorded final pose (the renderer uses footprint() too).
  const tr = byLabel['X +10 cm'].trace, last = tr.t.length - 1;
  const z = footprintInZone(footprint(tr.box[last], tr.boxQuat[last]), DEFAULT);
  assert.equal(z.inside, false);
  assert.ok(Math.abs(z.marginM - -0.02525) < 0.0005);
});

test('Codex regression: X=-5 cm with 0.10 m half widths has its centre inside but its footprint outside', () => {
  const target = normalizeTarget({ halfWidthXm: 0.1, halfWidthYm: 0.1 });
  const tr = byLabel['X -5 cm'].trace, last = tr.t.length - 1, [x, y] = tr.box[last];
  assert.ok(Math.abs(x - target.centerXm) <= 0.1 && Math.abs(y - target.centerYm) <= 0.1, 'centre inside');
  assert.equal(footprintInZone(footprint(tr.box[last], tr.boxQuat[last]), target).inside, false);
  assert.equal(byLabel['X -5 cm'].run.outcome.delivery.passed, true, 'it is delivered under the default zone');
});

test('the X=0 and X=-5 cm comparison: both pick up; X=-5 delivers upright, X=0 ends on its side in the zone', () => {
  const zero = byLabel['X 0 cm'].run.outcome, minus5 = byLabel['X -5 cm'].run.outcome;
  assert.equal(minus5.delivery.passed, true);
  assert.equal(zero.delivery.passed, false);
  assert.equal(zero.delivery.criteria.inZone.passed, true);
  assert.equal(zero.delivery.criteria.upright.passed, false);
  assert.equal(zero.unstableRelease, true);
  assert.ok(zero.transport.releaseAfterHold && minus5.transport.releaseAfterHold);
});

// --- review corrections (Codex, 00704be52) --------------------------------
test('export counterexamples: every one is refused after re-sealing', () => {
  const fails = (mutate, pattern) => {
    const r = presetRun(); mutate(r);
    assert.throws(() => readExport(JSON.stringify(sealExport(r)), { provenance: expectNow }), (e) => e instanceof ExportError && pattern.test(e.message), String(mutate));
  };
  fails((r) => { r.provenance.codeSha256 = 'a'.repeat(64); }, /scoring and simulation code differs/);
  fails((r) => { r.provenance.engineSha256 = 'b'.repeat(64); }, /engine build differs/);
  fails((r) => { delete r.provenance.codeSha256; }, /codeSha256 is missing/);
  fails((r) => { delete r.run.outcome; }, /outcome is missing/);
  fails((r) => { for (const k of Object.keys(r.trace)) r.trace[k] = r.trace[k].slice(0, 1); }, /trace has 1 frames/);
  fails((r) => { r.trace.qpos[0] = [null]; }, /qpos frame 0/);
  fails((r) => { r.trace.action[0] = []; }, /action frame 0/);
  fails((r) => { r.trace.box[10][0] = null; }, /box frame 10/);
  fails((r) => { r.trace.boxQuat[5] = [0, 0, 0, 2]; }, /boxQuat frame 5/);
  fails((r) => { r.trace.contacts[7] = [0, 2, 0]; }, /contacts frame 7/);
  fails((r) => { r.trace.phase[7] = 'teleported'; }, /phase frame 7/);
  fails((r) => { r.trace.t = r.trace.t.map((t) => t * 2); }, /Trace time 1 /);
  fails((r) => { r.run.outcome.steps = 3; }, /3 steps were scored/);
  fails((r) => { r.run.outcome.delivery.passed = !r.run.outcome.delivery.passed; }, /does not follow from its criteria/);
  fails((r) => { r.run.outcome.pickup.passed = false; }, /pickup result does not follow/);
  fails((r) => { delete r.run.outcome.pickup.criteria.handContact; }, /handContact is missing/);
  fails((r) => { r.run.inputs.massKg = 5; }, /Box mass must be between/);
  fails((r) => { delete r.run.inputs.friction; }, /inputs are incomplete/);
  fails((r) => { r.run.target.halfWidthXm = 0.3; }, /different target/);
  fails((r) => { r.run.outcome.status = 'invalid'; }, /not a complete, scored run/);
  assert.throws(() => readExport(JSON.stringify(presetRun()), { provenance: { ...expectNow, codeSha256: undefined } }), /does not know its own scoring/);
});

test('a sparse or gapped observation stream is invalid, never scored as a full run', () => {
  const ev = createEvaluator({});
  const base = (time, extra) => ({ time, liftM: 0, minCornerZ: 0, tiltDeg: 0, linearSpeed: 0, angularSpeed: 0, pelvisHeight: 0.75, baseTiltDeg: 1, boxPosition: [-1.05, -0.7, ZH], footprint: [], handContactLeft: false, handContactRight: false, floorContact: true, bodyOnFloor: false, effortViolations: [], ...extra });
  ev.observe(base(0, { liftM: 0.5, handContactLeft: true }));
  ev.observe(base(2.1, { liftM: 0.5, handContactLeft: true }));
  ev.observe(base(9.899));
  const r = ev.finish();
  assert.equal(r.status, 'invalid');
  assert.equal(r.scored, false);
  // Even with valid footprints, a gap is refused at the step where it occurs.
  const gapped = episode({ mutate: (m, i) => { if (i === 5000) m.time = 5.002; } });
  assert.equal(gapped.status, 'invalid');
  assert.match(gapped.reason, /Expected the step at 5 s/);
  const late = createEvaluator({});
  late.observe(base(0.001, { footprint: footprint([-1.05, -0.7, ZH], [0, 0, 0, 1]) }));
  assert.equal(late.finish().status, 'invalid', 'the first observation must be t = 0');
});

test('invalid states are rejected before scoring: empty footprint, missing flags, NaN fall inputs, impossible values', () => {
  for (const [mutate, pattern] of [
    [(m) => { m.footprint = []; }, /eight finite corners/],
    [(m) => { m.footprint[3] = [0, Number.NaN]; }, /eight finite corners/],
    [(m) => { delete m.floorContact; }, /floorContact is missing/],
    [(m) => { m.bodyOnFloor = 'no'; }, /bodyOnFloor is missing/],
    [(m) => { m.baseTiltDeg = Number.NaN; }, /baseTiltDeg/],
    [(m) => { delete m.effortViolations; }, /effort check is missing/],
    [(m) => { m.linearSpeed = -1; }, /impossible state/],
  ]) {
    const r = episode({ mutate: (m) => { if (m.time === 7) mutate(m); } });
    assert.equal(r.status, 'invalid');
    assert.match(r.reason, pattern);
    assert.equal(r.invalidAt, 7);
  }
});

test('batch readback: counts, unique indices, seeded inputs and statuses are all checked', () => {
  const ranges = { offsetXcm: { min: -10, max: 10 }, offsetYcm: { min: -5, max: 5 }, massKg: { min: 0.4, max: 1.2 }, friction: { min: 0.4, max: 1 } };
  const plan = sampleBatch({ seed: 7, count: 4, ranges });
  const rows = [
    { index: 0, inputs: plan.cases[0].inputs, status: 'complete', scored: true, pickup: true, deliveryEvaluated: true, delivered: false, fell: false, reasons: [{ stage: 'delivery', criterion: 'upright' }] },
    { index: 2, inputs: plan.cases[2].inputs, status: 'error', scored: false, reason: 'Exit 1' },
  ];
  const prov = { coreVersion: CORE_VERSION, engine: { version: '4.0.1' }, modelSha256: provenance.modelSha256, policySha256: provenance.policySha256, engineSha256: provenance.engineSha256, codeSha256: provenance.codeSha256 };
  const make = (mutate = () => {}) => { const b = { schema: BATCH_SCHEMA, schemaVersion: 1, provenance: structuredClone(prov), seed: 7, ranges: plan.ranges, requested: 4, rows: structuredClone(rows) }; mutate(b); b.counts ??= batchCounts(b.rows, b.requested); return JSON.stringify(sealExport(b)); };
  const ok = readExport(make(), { expect: BATCH_SCHEMA, provenance: expectNow });
  assert.equal(ok.counts.notStarted, 2);
  assert.equal(ok.counts.toRun, 2);
  assert.equal(ok.counts.error, 1);
  assert.equal(ok.counts.scored, 1);
  const bad = (mutate, pattern) => assert.throws(() => readExport(make(mutate), { expect: BATCH_SCHEMA, provenance: expectNow }), pattern);
  bad((b) => { b.counts = { ...batchCounts(b.rows, 4), delivered: 1 }; }, /counts do not match/);
  bad((b) => { b.rows[1].index = 0; }, /repeated/);
  bad((b) => { b.rows[1].index = 9; }, /out of range/);
  bad((b) => { b.rows[0].inputs = plan.cases[1].inputs; }, /not the ones its seed draws/);
  bad((b) => { b.rows[1].scored = true; }, /only complete runs are scored/);
  bad((b) => { b.rows[1].status = 'skipped'; }, /unknown status/);
  bad((b) => { delete b.rows[0].delivered; }, /scored result is incomplete/);
  bad((b) => { b.requested = 101; }, /requested count/);
  bad((b) => { b.provenance.codeSha256 = 'c'.repeat(64); }, /stale/);
  bad((b) => { b.finishedAt = '2026-12-18T00:00:00.000Z'; }, /says it finished/);
});
