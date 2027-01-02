// Robotics challenges (WH-CHALLENGES-20261228): three short guided experiments inside existing public labs.
// One source for the copy: the build renders the /simulators/#challenges list and the no-JavaScript sections from it,
// and the browser flow reads the same entries. Measured numbers are never written here: completion and results come
// from each lab's own records, and copy that quotes a measurement is filled from data at build time or in the browser.
export const CHALLENGE_SCHEMA = 'whyhumanoid.robotics-challenge.brief';
export const CHALLENGE_VERSION = '1.0.0';
export const SITE = 'https://whyhumanoid.com';
export const STAGES = [['predict', 'Predict'], ['test', 'Test'], ['explain', 'Explain'], ['takeaway', 'Take away']];
export const UNSURE = ['unsure', "I'm not sure"];

export const CHALLENGES = [
  {
    id: 'delivery',
    lab: 'humanoid-skills',
    labId: 'skills',
    labName: 'Unitree G1 skills lab',
    title: 'What counts as a delivery?',
    minutes: 'About 3 to 5 minutes',
    mode: 'Recorded MuJoCo simulations',
    summary: 'Separate a pickup from a delivery the packing station would accept, then choose the number a supplier test should report.',
    task: 'Compare pickups with accepted deliveries on the same {attempts} recorded attempts, then find two starting positions that differ only in X, both pick up the box and end differently.',
    rule: 'A delivery is accepted only if the box ends upright (tilt at most 10°), released, resting on the floor, settled and with its whole footprint inside the default 50 × 50 cm zone, and every final check holds over the last 0.5 s.',
    prediction: {
      question: 'The robot picked up {pickups} boxes in {attempts} attempts. How many deliveries would the packing station accept?',
      options: [['under-50', 'Under 50'], ['50-79', '50 to 79'], ['80-93', '80 to 93']],
    },
    comparisonPrompt: 'Switch the same {attempts} marks between pickup and accepted delivery.',
    taskPrompt: 'Can you find two starting positions that differ only in X, both pass pickup and give different delivery results?',
    definitions: [{ summary: 'What counts as a pickup?', text: 'The box rises more than {liftCm} cm above its starting height with hand contact for more than {holdS} continuous seconds, the robot does not fall and motor effort stays within its caps. A brief lift is not a pickup.' }],
    hint: 'Compare X −5 cm and X 0 cm. Look at the final angle of each box: 0° in one run and 90° in the other.',
    manual: [
      'Read the outcome table below: every attempt is a missed pickup, a pickup without an accepted delivery or an accepted delivery, never two of these.',
      'Open the Compare tab, choose two of the five recorded starting positions for A and B (same Y offset, mass and friction; only X differs) and read Release and Final tilt for each.',
      'Look for a pair where both runs pick up the box but only one delivery is accepted.',
      'Decide which count belongs in a supplier test: accepted deliveries out of all attempts.',
    ],
    interpretation: {
      question: 'Which result would you put in the supplier test?',
      correct: 'deliveries',
    },
    limits: 'Recorded simulations of one robot model, one controller and one box task. The starting positions were sampled together with box mass, Y offset and friction, so the X pattern is an association in this sample, not a universal cutoff. Nothing here measures a real robot, a real packing station or a supplier.',
    nextTest: [
      'Use a representative distribution of starting positions, box masses and surfaces from your own line.',
      'Count every attempt, including rejected attempts, retries and operator interventions.',
      'Record damage to boxes and contents, and the reason for each rejection.',
      'Report accepted units per scheduled hour, with the denominator of attempts.',
    ],
  },
  {
    id: 'gripper',
    lab: 'rapier',
    labId: 'rapier',
    labName: 'Rapier grip test',
    title: 'Can the gripper move without the box?',
    minutes: 'About 3 to 5 minutes',
    mode: 'Live physics in your browser (Rapier 3D)',
    summary: 'See that finger travel is not part travel, then restore a hold on a low-friction surface.',
    // Task definition (inputs, not results): the two conditions differ only in friction.
    fixed: { mass: 0.5, force: 10, offset: 0 },
    conditions: [['firm', 'Firm grip', 0.65], ['slippery', 'Slippery', 0.08]],
    frictionMax: 0.35,
    task: 'Run Firm grip and Slippery with the same load, force and offset, compare finger rise with cube lift, then restore the hold while friction stays at or below 0.35.',
    rule: 'A hold counts only if the cube rises at least 160 mm and both fingers keep contact force above 0.01 N for the final 0.5 s.',
    prediction: {
      question: 'If both fingers rise 180 mm, how far does the cube rise on a slippery surface?',
      options: [['about-180', 'About 180 mm'], ['about-90', 'About 90 mm'], ['about-0', 'About 0 mm']],
    },
    comparisonPrompt: 'Run both conditions. Only friction changes, from 0.65 to 0.08; mass 0.5 kg, force 10 N per finger and offset 0 mm stay fixed.',
    taskPrompt: 'Restore the hold while keeping friction at or below 0.35 and the same load, force and offset.',
    hint: 'Raise friction a little at a time from the slippery value and release the slider to calculate each trial. Keep mass, force and offset where they are.',
    manual: [
      'In the Task tab choose Firm grip, then Slippery, and read the result after each calculation.',
      'Compare how far the fingers rise with how far the cube rises.',
      'From Slippery, move only Friction (at most 0.35) until the result reports a hold.',
      'Check that the hold comes with cube lift and contact on both fingers, not finger travel alone.',
    ],
    interpretation: {
      question: 'What tells you the part actually travelled?',
      correct: 'lift-contact',
    },
    definitions: [{ summary: 'What is finger rise, and what is cube lift?', text: 'Finger rise is how far each finger moved up from its starting height. Cube lift is how far the cube itself ended above its starting height. A hold needs the cube, not the fingers, to travel.' }],
    limits: 'One rigid cube, two parallel fingers and a constant squeeze force in a Rapier 3D simulation, calculated in your browser. Friction is a single model coefficient, not a measured surface, and there is no deformation, wear or damage model. It is not a gripper rating and not a supplier result.',
    nextTest: [
      'Test the real gripper on representative surfaces, including oily, dusty, wet or coated parts.',
      'Use the real range of part masses and the grasp positions your process allows.',
      'Agree damage limits for parts and finishes before the test.',
      'Record slips, drops and accepted transfers out of all attempts.',
    ],
  },
  {
    id: 'dispatch',
    lab: 'palletizing-flow',
    labId: 'palletizing',
    labName: 'Palletizing flow lab',
    title: 'Which change gets more pallets to dispatch?',
    minutes: 'About 3 to 5 minutes',
    mode: 'Illustrative process model with invented timings',
    summary: 'Find the bottleneck in a two-minute palletizing flow before buying a faster robot.',
    // Task definition (inputs, not results): the lab's own three presets, and the task's fixed stacking time.
    conditions: [['baseline', 'Baseline', 6, 42], ['stack', 'Stack faster', 3, 42], ['move', 'Move pallets faster', 6, 18]],
    fixed: { secondsPerBox: 6 },
    target: { pallets: 4, blockedS: 0 },
    horizonS: 120,
    task: 'Compare two changes with the baseline, then find an AMR cycle that delivers at least four pallets with no blocked time.',
    rule: 'Only pallets that arrive at dispatch within 120 seconds count, not full pallets waiting or still in transit.',
    prediction: {
      question: "You can halve stacking time or shorten the mobile robot's round trip. Which gets more pallets to dispatch in 120 seconds?",
      options: [['stack', 'Halve stacking time'], ['move', "Shorten the AMR's round trip"], ['same', 'Both give the same']],
    },
    comparisonPrompt: 'Run each option against the same baseline: four boxes per pallet, one loading position and one AMR.',
    taskPrompt: 'Keep stacking at 6 seconds per box. Find an AMR cycle that delivers at least four pallets with no blocked time.',
    hint: 'Leave stacking at 6 seconds per box and shorten the AMR cycle until no full pallet waits at the loading position.',
    manual: [
      'In the Task tab choose Baseline, then Stack faster, and read the Results tab after each.',
      'Return to Baseline, then choose Move pallets faster and read the results again.',
      'With stacking at 6 seconds per box, move the AMR cycle until at least four pallets reach dispatch and blocked time is 0 s.',
      'Compare full pallets with pallets at dispatch: only arrivals count.',
    ],
    interpretation: {
      question: 'Why did faster stacking leave dispatch unchanged?',
      correct: 'waits-for-amr',
    },
    definitions: [
      { summary: 'What are an AMR and blocked time?', text: 'An AMR (autonomous mobile robot) is a wheeled vehicle that drives itself. Here it collects a full pallet from the loading position, carries it to dispatch and comes back; its cycle is that round trip. Blocked time is the seconds in which a full pallet waits at the only loading position for the AMR, so the robot cannot start the next pallet.' },
    ],
    limits: 'An illustrative two-minute model with invented timings: one loading position, one AMR and four boxes per pallet. It has no robot dynamics and says nothing about a real shift, a specific site such as LOXXESS, or a specific robot.',
    nextTest: [
      'Time actual pallet fill on your line, from first box to full pallet.',
      'Time AMR collection, travel, drop-off and return, and how long full pallets wait.',
      'Record when each pallet arrives at dispatch, not when it is picked up.',
      'Repeat across shifts before changing robots or vehicles.',
    ],
  },
];

export const byLab = (lab) => CHALLENGES.find((c) => c.lab === lab) ?? null;
export const byLabId = (labId) => CHALLENGES.find((c) => c.labId === labId) ?? null;
export const nextChallenge = (id) => { const i = CHALLENGES.findIndex((c) => c.id === id); return i >= 0 && i < CHALLENGES.length - 1 ? CHALLENGES[i + 1] : null; };
export const challengeUrl = (c) => `/simulators/labs/${c.lab}/#challenge`;
export const canonicalUrl = (c) => `${SITE}${challengeUrl(c)}`;
/** Fills {name} placeholders; a missing value is an error, so copy never shows a raw placeholder. */
export function fill(text, values = {}) {
  return String(text).replace(/\{(\w+)\}/g, (_, k) => {
    if (values[k] == null) throw new Error(`Challenge copy needs a value for {${k}}`);
    return String(values[k]);
  });
}
