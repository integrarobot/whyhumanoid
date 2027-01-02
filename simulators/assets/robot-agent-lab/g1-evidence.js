// G1 delivery inspection evidence (WH-RAL-20261229). Pure: turns one completed Humanoid Skills run (the full-step
// evaluator's outcome plus its 50 Hz trace) into the staged evidence an inspector may see, and the hidden truth that
// grades the inspector. Shared by the browser and Node. The robot is never steered from here.
import { THRESHOLDS, DURATION_S, footprint, footprintInZone, zoneRect, boxCorners, tiltDeg, BOX_HALF_EXTENTS_M, digest as hslDigest } from '../humanoid-skills-core.js';

export const EVIDENCE_VERSION = '1.0.0';
const r = (v, d = 4) => (v === null || v === undefined ? null : Math.round(v * 10 ** d) / 10 ** d);

/** Staged evidence and truth from a run result { inputs, target, outcome, trace }. */
export function evidenceFromRun(result) {
  const o = result.outcome, tr = result.trace, target = o.target ?? result.target;
  if (o.status !== 'complete' || !o.scored) throw new Error(`The run is ${o.status}; only complete, scored runs give evidence.`);
  if (!tr || !Array.isArray(tr.t) || tr.t.length < 2) throw new Error('The run has no trace.');
  const windowStart = Math.round((DURATION_S - target.dwellS) * 1000) / 1000;
  const idx = tr.t.map((t, i) => [t, i]).filter(([t]) => t >= windowStart - 1e-9).map(([, i]) => i);
  const last = tr.t.length - 1;
  const corners = (i) => footprint(tr.box[i], tr.boxQuat[i], BOX_HALF_EXTENTS_M);
  const margins = idx.map((i) => ({ t: tr.t[i], m: footprintInZone(corners(i), target).marginM }));
  const minMargin = margins.reduce((a, b) => (b.m < a.m ? b : a), margins[0]);
  const at = (i, f) => idx.reduce((a, j) => Math.max(a, f(j)), -Infinity);
  const P = o.pickup.criteria;
  const stages = {
    pickup: {
      sampled: 'full-step evaluator values',
      peakRiseM: P.liftOver30cm.value, peakRiseAtS: P.liftOver30cm.time,
      longestHoldAbove30cmS: P.holdOver30cmFor2s.value,
      handContactSeen: P.handContact.value,
      fallAtS: o.fall.atS, torqueCapExceeded: P.motorEffortWithinCaps.joints,
    },
    release: {
      sampled: 'full-step evaluator values',
      releaseAtS: o.transport.releaseAtS, holdReachedAtS: o.transport.holdMetAtS,
      tiltAtReleaseDeg: o.transport.tiltAtReleaseDeg, transportM: o.transport.distanceM,
    },
    'final-pose': {
      sampled: 'last step',
      boxPositionM: o.final.boxPosition, tiltDeg: o.final.tiltDeg, handContact: o.final.handContact,
    },
    footprint: {
      sampled: `${idx.length} trace samples at 50 Hz from ${windowStart.toFixed(2)} s`,
      zone: zoneRect(target),
      cornersAtWindowStart: corners(idx[0]).map((p) => p.map((v) => r(v))),
      cornersAtEnd: corners(last).map((p) => p.map((v) => r(v))),
      smallestMarginM: r(minMargin.m), smallestMarginAtS: r(minMargin.t, 3), marginAtEndM: r(footprintInZone(corners(last), target).marginM),
    },
    stability: {
      sampled: `${idx.length} trace samples at 50 Hz from ${windowStart.toFixed(2)} s`,
      maxTiltDeg: r(at(0, (j) => tiltDeg(tr.boxQuat[j])), 2),
      maxLinearSpeedMps: r(at(0, (j) => Math.hypot(...tr.boxLinVel[j]))),
      maxAngularSpeedRadps: r(at(0, (j) => Math.hypot(...tr.boxAngVel[j]))),
      maxLowestCornerM: r(at(0, (j) => Math.min(...boxCorners(tr.box[j], tr.boxQuat[j], BOX_HALF_EXTENTS_M).map((c) => c[2])))),
      floorContactSamples: `${idx.filter((j) => tr.contacts[j][2]).length} of ${idx.length}`,
      handContactSamples: `${idx.filter((j) => tr.contacts[j][0] || tr.contacts[j][1]).length} of ${idx.length}`,
    },
  };
  const crit = o.delivery.criteria;
  const truth = {
    grader: 'full-step evaluator (every 1 ms step)',
    pickupPassed: o.pickup.passed, deliveryEvaluated: o.delivery.evaluated, delivered: o.delivery.passed,
    reasons: o.reasons.map((x) => ({ stage: x.stage, criterion: x.criterion, time: x.time })),
    firstFailures: crit ? Object.fromEntries(Object.entries(crit).filter(([, c]) => !c.passed).map(([k, c]) => [k, { time: c.time, value: c.value, threshold: c.threshold }])) : null,
    notEvaluatedBecause: o.delivery.notEvaluatedBecause,
  };
  // A small top view for drawing: the box path at 10 Hz and the zone.
  const path = tr.t.map((t, i) => [t, i]).filter(([, i]) => i % 5 === 0 || i === last).map(([t, i]) => [r(t, 2), r(tr.box[i][0], 3), r(tr.box[i][1], 3)]);
  return { evidenceVersion: EVIDENCE_VERSION, stages, truth, view: { path, zone: zoneRect(target), footprintEnd: stages.footprint.cornersAtEnd, start: tr.box[0].map((v) => r(v)) }, traceDigest: hslDigest({ t: tr.t, box: tr.box, boxQuat: tr.boxQuat, contacts: tr.contacts }) };
}

/** Same physics? Two runs that differ only in the target must have identical traces. */
export const samePhysics = (a, b) => a.traceDigest === b.traceDigest;

export { THRESHOLDS };
