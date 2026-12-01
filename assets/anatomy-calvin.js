// The exterior of the anatomy body (/components/#anatomy): our illustration of Wandercraft's Calvin, the same drawing as
// the functional explorer (explorerSvg in tools/components-view.mjs, still the 2D fallback) and the Simulators lab
// (simulators/assets/calvin-illustration.js, PR #243): broad rounded upper torso, tapered lower torso, an integrated top
// perception sensor and no head or neck, round shoulder and hip joints, articulated limbs and complete feet.
//
// Pure data and arithmetic, no three.js: assets/anatomy.js builds the meshes from it and tools/test-anatomy.mjs checks
// it against the 2D drawing. Outlines are in the drawing's units (viewBox 0 0 240 430, y down); depths are the
// Simulators extrusions, scaled with the outline. The mapping is anatomy's basis: y up, the robot facing +z, feet on
// y = 0. This is an illustration, not Wandercraft's CAD: no engineering dimensions. The modules placed inside it by
// assets/anatomy.js and the enlarged joint are generic teaching drawings, not Calvin's hardware.

export const SCALE = 0.0045; // world units per drawing unit: about 1.7 units tall
const SIM_SCALE = 0.0039; // the Simulators illustration's scale, for its depths
export const depth = (simDepth) => simDepth * (SCALE / SIM_SCALE);
export const CENTRE_X = 120;
export const GROUND_Y = 410;
// A drawing point to anatomy's world (x right as seen from the front, y up).
export const toWorld = ([x, y]) => [(x - CENTRE_X) * SCALE, (GROUND_Y - y) * SCALE];
// The robot's right side is drawn on the viewer's left; its left side mirrors it.
export const mirror = (x) => 2 * CENTRE_X - x;

// Path commands: ['M'|'L', x, y] or ['Q', cx, cy, x, y].
export const polygon = (points) => points.map(([x, y], i) => [i ? 'L' : 'M', x, y]);
export function roundedRect(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  return [
    ['M', x + r, y], ['L', x + width - r, y], ['Q', x + width, y, x + width, y + r],
    ['L', x + width, y + height - r], ['Q', x + width, y + height, x + width - r, y + height],
    ['L', x + r, y + height], ['Q', x, y + height, x, y + height - r],
    ['L', x, y + r], ['Q', x, y, x + r, y],
  ];
}

// The drawing: the same contours, rectangles and joint circles as explorerSvg.
export const CALVIN = Object.freeze({
  upperTorso: [['M', 48, 50], ['Q', 50, 32, 72, 30], ['L', 168, 30], ['Q', 190, 32, 192, 50], ['L', 190, 70], ['Q', 176, 80, 160, 80], ['L', 80, 80], ['Q', 64, 80, 50, 70]],
  lowerTorso: [['M', 76, 74], ['L', 164, 74], ['L', 166, 160], ['Q', 164, 182, 146, 186], ['L', 94, 186], ['Q', 76, 182, 74, 160]],
  torsoPivot: [120, 74],
  sensor: { rect: [94, 38, 52, 20, 8], slit: [[104, 48], [136, 48]] },
  computePanel: { rect: [88, 86, 64, 44, 7], lines: [[[99, 99], [141, 99]], [[99, 108], [141, 108]], [[99, 117], [127, 117]]] },
  energyPanel: { rect: [90, 136, 60, 38, 6], lines: [102, 115, 128, 141].map((x) => [[x, 147], [x, 163]]) },
  waist: { rect: [102, 184, 36, 16, 5], pivot: [120, 184] },
  pelvis: { outline: [['M', 78, 196], ['Q', 120, 184, 162, 196], ['L', 160, 214], ['Q', 120, 204, 80, 214]], pivot: [120, 202] },
  // The robot's right side; the left mirrors every x.
  arm: {
    shoulder: { at: [49, 62], r: 20 },
    upper: [[36, 78], [62, 78], [59, 168], [39, 168]], upperLine: [[49, 96], [49, 156]],
    elbow: { at: [49, 175], r: 10 },
    fore: [[39, 182], [59, 182], [57, 282], [41, 282]],
    hand: { at: [49, 282], rect: [37, 284, 24, 34, 9] },
  },
  leg: {
    hip: { at: [92, 212], r: 17 },
    thigh: [[75, 222], [109, 222], [104, 296], [80, 296]], thighLine: [[92, 232], [92, 288]],
    knee: { at: [92, 305], r: 11 },
    shin: [[86, 314], [98, 314], [97, 386], [87, 386]],
    ankle: { at: [92, 392], r: 6 },
    foot: [[70, 398], [112, 398], [116, 410], [68, 410]],
  },
  // Front-to-back extrusions, in the Simulators illustration's units, with two changes for this view: the hip discs are
  // deeper than the pelvis band, so they sit in front of it as the drawing puts the hip circles on top of the band; and
  // the feet keep the drawing's low profile (its 12-unit height) with a shallower block that still reaches forward.
  depths: { torso: 0.15, waist: 0.12, pelvis: 0.19, shoulder: 0.16, upperArm: 0.11, elbow: 0.113, forearm: 0.095, hand: 0.1, hip: 0.215, thigh: 0.135, knee: 0.126, shin: 0.1, ankle: 0.105, foot: 0.1, footForward: 0.025 },
});

// Where each functional area is anchored and picked on the exterior (drawing units), on the robot's left side for the
// limbs, which faces the default 3/4 camera. Every anchor lies on a visible part of the drawing.
export const ANCHORS = Object.freeze({
  perception: [120, 48], // the integrated top sensor
  manipulation: [mirror(49), 301], // the left hand
  motion: [mirror(49), 62], // the left shoulder joint
  compute: [120, 108], // behind the upper panel of the lower torso
  energy: [120, 155], // behind the lower panel of the lower torso
});

// The parts the body is built from, by name: no head and no neck.
export const PART_NAMES = Object.freeze(['upperTorso', 'lowerTorso', 'sensor', 'computePanel', 'energyPanel', 'waist', 'pelvis', 'shoulder', 'upperArm', 'elbow', 'forearm', 'hand', 'hip', 'thigh', 'knee', 'shin', 'ankle', 'foot']);
