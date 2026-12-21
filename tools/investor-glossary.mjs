// Investor glossary: fifteen robotics terms an investor meets in humanoid company materials.
// Static, accessible English HTML (native <details>, no JavaScript, no inline style), linking each term to an
// existing public company profile under /companies/<slug>/. Explanation only: no catalogue data, no paid fields,
// no scores, rankings or recommendations.

const TERMS = [
  {
    id: 'vla',
    term: 'Vision-language-action model (VLA)',
    definition: 'A neural network that takes camera images and a natural-language instruction and outputs robot actions directly, such as joint or gripper commands. It extends vision-language models so that one model can perceive, interpret a request and act.',
    question: 'Does the model reduce the cost of teaching each new task, or does every task still need its own data collection and tuning?',
    company: { slug: 'figure-ai', name: 'Figure AI', note: 'its profile records Helix, the company’s own robot control model.' },
    risk: 'Demonstrations show selected tasks in prepared settings. Success rates on new objects, sites and long shifts are rarely published, and model work can be matched by open or larger competitors.',
  },
  {
    id: 'world-models',
    term: 'World models',
    definition: 'Models that learn to predict how a scene will change in response to actions. They can generate synthetic training data, test a policy before it runs on hardware or help a robot plan.',
    question: 'Does the world model cut the cost of real-world data and testing, and who pays for the compute to train and run it?',
    company: { slug: 'nvidia', name: 'NVIDIA', note: 'its profile records robotics simulation and foundation model work.' },
    risk: 'Predicted video that looks plausible is not proof of physically correct behaviour. Benefits to real task success are hard to measure and training costs are high.',
  },
  {
    id: 'sim-to-real',
    term: 'Sim-to-real transfer',
    definition: 'Training a controller in simulation and then running it on a physical robot. Techniques such as randomising friction, mass and lighting try to close the gap between the simulated and the real world.',
    question: 'How much real-world data and engineering time does transfer still need per robot and per task?',
    company: { slug: 'meta-ai-fair', name: 'Meta AI (FAIR)', note: 'its profile records sim-to-real research.' },
    risk: 'Locomotion transfers better than contact-rich manipulation. A result in a research paper does not show reliability in a factory or warehouse.',
  },
  {
    id: 'teleoperation',
    term: 'Teleoperation',
    definition: 'A person controls the robot remotely, often with a headset, gloves or a leader arm. It is used to collect training demonstrations, to recover from failures and sometimes to perform the work itself.',
    question: 'What share of the robot’s working time still needs a remote operator, and what does that labour cost per hour of robot work?',
    company: { slug: '1x', name: '1X', note: 'its profile records teleoperation and world model work.' },
    risk: 'Autonomy claims can hide remote human control. If operators remain in the loop, the labour saving and the margin are smaller than the headline suggests.',
  },
  {
    id: 'egocentric-data',
    term: 'Egocentric data',
    definition: 'Video and sensor recordings taken from a first-person viewpoint, for example from head-mounted cameras worn by people doing tasks. It is used to teach robots how humans handle objects.',
    question: 'Is egocentric data cheaper per useful training hour than robot teleoperation, and does the company own the rights to use it?',
    company: { slug: 'unitree', name: 'Unitree', note: 'its profile records egocentric and teleoperation data references.' },
    risk: 'Human hands and bodies differ from robot hardware, so the data may not transfer. Consent, privacy and licensing terms can limit commercial use.',
  },
  {
    id: 'tactile-sensors',
    term: 'Tactile sensors',
    definition: 'Sensors on fingertips, palms or skin that measure contact, pressure, slip or shear. They let a robot grasp fragile or deformable objects that cameras alone cannot judge.',
    question: 'Do tactile sensors measurably raise grasp success or speed on a paid task, enough to justify their cost and maintenance?',
    company: { slug: 'sanctuary-ai', name: 'Sanctuary AI', note: 'its profile records tactile sensing in its hands.' },
    risk: 'Sensors wear and need calibration. Without software that uses the signal well, they add cost without improving results.',
  },
  {
    id: 'dexterous-hands',
    term: 'Dexterous hands',
    definition: 'Robot hands with many independently controlled joints, close to a human hand, as opposed to simple two-finger grippers.',
    question: 'Does the task actually need a dexterous hand, or would a cheaper gripper do the same work?',
    company: { slug: 'sharpa', name: 'Sharpa', note: 'its profile records dexterous robot hands.' },
    risk: 'Hands are among the most fragile and costly parts of a humanoid. Durability over thousands of cycles is rarely documented.',
  },
  {
    id: 'actuators',
    term: 'Actuators',
    definition: 'The units that move each joint, usually a motor combined with a gearbox or screw, an encoder and a driver. A humanoid can use dozens, and they are a large share of its hardware cost.',
    question: 'How much of the robot’s bill of materials sits in actuators, and is the cost falling with volume?',
    company: { slug: 'schaeffler', name: 'Schaeffler', note: 'its profile records humanoid actuator work.' },
    risk: 'Supplier capacity, pricing power and qualification time can constrain robot makers. Torque, heat and lifetime figures are usually manufacturer statements.',
  },
  {
    id: 'harmonic-reducers',
    term: 'Harmonic (strain wave) reducers',
    definition: 'Compact gearboxes that use a flexible toothed ring to give high reduction ratios with very little backlash. They are common in robot arms and humanoid joints.',
    question: 'Can supply scale to humanoid volumes at a lower unit price, and are cheaper alternatives taking share?',
    company: { slug: 'harmonic-drive-systems', name: 'Harmonic Drive Systems', note: 'its profile records its harmonic reducer and actuator products.' },
    risk: 'Demand could shift to other transmissions, such as planetary gears or quasi-direct drives. Price competition from new suppliers can compress margins.',
  },
  {
    id: 'precision-reducers',
    term: 'Precision (RV / cycloidal) reducers',
    definition: 'Robust gearboxes that use eccentric or cycloidal stages to carry high loads with high stiffness. They are typically used in heavier joints, such as hips, waists or industrial robot bases.',
    question: 'Will humanoid designs use these reducers at scale, or are they mainly a market for industrial arms?',
    company: { slug: 'nabtesco', name: 'Nabtesco', note: 'its profile records precision reducers.' },
    risk: 'Humanoid demand is uncertain and depends on design choices that are still changing. Industrial robot cycles also drive revenue.',
  },
  {
    id: 'raas',
    term: 'Robots-as-a-Service (RaaS)',
    definition: 'A commercial model in which the customer pays a recurring fee for robot work or availability instead of buying the robot. The fee may include maintenance, software and support.',
    question: 'Who carries the hardware cost, utilisation and depreciation, and what is the price per accepted task compared with the current process?',
    company: { slug: 'agility-robotics', name: 'Agility Robotics', note: 'its profile records a Robots-as-a-Service offer.' },
    risk: 'RaaS keeps capital on the provider’s balance sheet. Recurring revenue only becomes durable if robots stay utilised and contracts renew beyond the pilot.',
  },
  {
    id: 'pilot-vs-deployment',
    term: 'Pilot versus deployment',
    definition: 'A pilot is a time-limited trial at a site, often with a few robots and close vendor support. A deployment is ongoing paid operation in normal production.',
    question: 'How many pilots have converted into paid, ongoing operation, with how many robots and for how long?',
    company: { slug: 'boston-dynamics', name: 'Boston Dynamics', note: 'its profile records announced pilots and deployments.' },
    risk: 'Announcements, agreements and pilots are often presented as deployments. A partnership does not prove operation, volume or revenue.',
  },
  {
    id: 'manufacturing-capacity',
    term: 'Manufacturing capacity',
    definition: 'The number of robots a factory or supplier network says it can build in a period. It is different from units actually produced, delivered or in operation.',
    question: 'How does stated capacity compare with reported output and deliveries, and is there demand to fill it?',
    company: { slug: 'agibot', name: 'AgiBot', note: 'its profile records sourced manufacturing evidence.' },
    risk: 'Capacity and production targets are not output. Units, periods and denominators are often unclear, and idle capacity is a cost.',
  },
  {
    id: 'orders-vs-deliveries',
    term: 'Orders versus deliveries',
    definition: 'An order or framework agreement is a commitment or intention to buy. A delivery is a robot shipped to the customer; revenue and operation can come later still.',
    question: 'What share of announced orders has been delivered, invoiced and put into use?',
    company: { slug: 'ubtech', name: 'UBTech', note: 'its profile records order announcements and manufacturing evidence.' },
    risk: 'Orders can be cancelled, delayed or depend on conditions. Totals may mix robot types, years and customers that are not disclosed.',
  },
  {
    id: 'safety-standards',
    term: 'Safety standards and certification',
    definition: 'Published standards, such as ISO 10218 for industrial robots, set requirements for safe design and integration. A certificate is issued by a third party for a specific product and scope.',
    question: 'Can the robot work near people without fences, and what does compliance add to cost and time to market?',
    company: { slug: 'agility-robotics', name: 'Agility Robotics', note: 'its profile links to a reviewed safety profile for the company.' },
    risk: 'Standards for mobile humanoids are still developing. A cited standard is not a certificate, and each site still needs its own risk assessment.',
  },
];

const escape = (value) => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

function renderTerm(entry) {
  const href = `/companies/${encodeURIComponent(entry.company.slug)}/`;
  const prefix = `investor-glossary-${entry.id}`;
  return `<details class="glossary-term" id="${prefix}">
<summary><span class="glossary-name">${escape(entry.term)}</span></summary>
<dl class="glossary-detail" aria-label="${escape(entry.term)}">
<dt>Definition</dt>
<dd>${escape(entry.definition)}</dd>
<dt>Economic question</dt>
<dd>${escape(entry.question)}</dd>
<dt>Company profile</dt>
<dd><a href="${href}">${escape(entry.company.name)}</a>: ${escape(entry.company.note)}</dd>
<dt>Investor risk</dt>
<dd>${escape(entry.risk)}</dd>
</dl>
</details>`;
}

export const INVESTOR_GLOSSARY_TERMS = Object.freeze(TERMS.map((entry) => Object.freeze({ ...entry, company: Object.freeze({ ...entry.company }) })));

export function glossary() {
  const ids = new Set();
  for (const entry of TERMS) {
    if (ids.has(entry.id)) throw new Error(`Duplicate glossary term id: ${entry.id}`);
    ids.add(entry.id);
    if (!/^[a-z0-9-]+$/.test(entry.company.slug)) throw new Error(`Invalid company slug: ${entry.company.slug}`);
  }
  if (TERMS.length !== 15) throw new Error(`Expected 15 glossary terms, found ${TERMS.length}`);
  return `<section id="investor-glossary" class="investor-glossary" aria-labelledby="investor-glossary-title">
<h2 id="investor-glossary-title">Investor glossary</h2>
<p>Fifteen robotics terms you will meet in humanoid company materials. Each entry gives a plain definition, the economic question to ask, a company profile on this site where the term appears, and the main risk for an investor. Company links are examples for further reading, not endorsements, rankings or investment advice; profiles record claims as published by their sources.</p>
${TERMS.map(renderTerm).join('\n')}
</section>`;
}
