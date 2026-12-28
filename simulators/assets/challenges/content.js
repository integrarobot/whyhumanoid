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
