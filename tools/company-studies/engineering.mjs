import {h,cite,openSource,link,go,model,claim,ref} from './optimus.mjs';
import {intro,jumpbar,section,rows,dl,fine,note,table,cards,tile} from '../decision-research/kit.mjs';

const patents=[
 ['motor','Which joints need different actuators?','The application allocates six actuator types to different joint positions.','Ask for the supported loads and joint temperatures at the duty cycle you need.'],
 ['knee','How does the knee transmit force?','Links rotate about different pivots to transmit leg motion.','Measure backlash and wear on starts, stops and stairs.'],
 ['fingers','How many joints does a cable move?','A cable engages the distal part of an articulated finger. Several joints can move with one input.','Test a loose grip, a jammed finger and a cable change.'],
 ['patent','What happens as the wrist turns?','The layout of control cables changes across the wrist joint.','Measure grip force across wrist angles and after repeated bending.'],
 ['joint','How is a wrist constrained?','A flexible member couples curved contact surfaces. The axis can move as the joint pivots.','Review lateral loading, play and inspection limits.'],
 ['appendage','Where can the drive sit?','An actuator on the forearm can move a finger segment through a tensile member in the palm.','Ask how the team inspects, tensions and replaces transmission parts.']
];
export function technology(){
 return intro('Optimus  /  Engineering','Which Optimus?',
 'The robot that walked on stage in 2022 and the robot Tesla showed next to it were different machines. The distinction matters whenever a specification is carried from one demonstration to the next.')+
 jumpbar([['versions','Versions'],['gen-2','Gen 2'],['drive','Actuators'],['policy','Learning and control'],['patents','Patent applications']])+
 section('versions','A name is only the first identifier','Ask for the hardware build, hand revision, software release and date of the demonstration.',
 rows([
 ['2021 · concept','Tesla Bot',claim('Tesla proposed a biped for repetitive or hazardous work. A person in a suit stood in for the concept. Keep the proposed dimensions, load and walking speed with that concept.', 'ai21')],
 ['2022 · prototypes','Bumblebee and an integrated design',claim('Bumblebee walked on stage using partly off-the-shelf actuators. The second machine had a more integrated design with Tesla-built actuation, power and control hardware. It was presented without a walking demonstration.','ai22 ai22tx')],
 ['2023 · development','A sequence of engineering tests',claim('The May update covers walking, torque control, mapping and manipulation learned from people. The September sorting clip predates the December Gen 2 presentation. The chronology alone cannot identify the hardware in both clips.','assembly sort gen2')],
 ['December 2023','Optimus Gen 2',claim('The manufacturer names the generation and labels the changes in the presentation. Keep these figures with this model.','gen2'),model('Open Optimus Gen 2','history-optimus-2023-12-13-gen-2')],
 ['November 2024','A later hand and forearm',claim('Milan Kovac describes 22 degrees of freedom in the hand plus three in the wrist and forearm. A person teleoperated the catch in real time. That count describes possible motion, not the number of motors.','hand catch'),go('tasks','Review the catch','task-catch')],
 ['January 2026','Gen 2.5 and planned Gen 3',claim('Tesla referred to version 2.5 and planned a Q1 reveal of Gen 3, its first design intended for mass production. The sources reviewed through 29 December 2026 do not establish that Tesla unveiled Gen 3 or identify the revision built in Fremont.','q425 q326 agmvideo textagm ec')]
 ]))+
 section('gen-2','What changed in Gen 2?',`These are the manufacturer’s labels in the ${openSource('gen2','December 2023 original')}. No test protocol accompanies the comparisons.`,
 table(['Area','What Tesla showed or claimed','Limit on comparison'],[
 ['Mass and gait','10 kg lighter and walking 30% faster.','The clip does not give a new absolute mass, standard speed or repeatable course.'],
 ['Head and body','A neck with two degrees of freedom, Tesla-designed sensors and actuators with integrated electronics.','No complete sensor list, field of view or released electrical diagram.'],
 ['Hands','11 degrees of freedom and touch sensing on every finger. Handling an egg illustrates the intended dexterity.','No rated grip force, sensor resolution, cycle life or breakage distribution.'],
 ['Feet','Force and torque sensing at the foot and articulated toes.','No independently measured slope, slip rate or maximum floor gap.']
 ],'Gen 2 only · 13 December 2023')+
 fine(`${cite('gen2')} ${model('Model specifications and attribute checks','key-facts')} · ${link('tasks','A later tray demonstration','task-carry')}`))+
 section('drive','Why the actuator matters','A load held on a bench, a load carried at the wrist and a load carried while walking place different demands on the machine.',
 cards([
 tile('2022 design','Joint selection',claim('Engineers described analysing torque and speed over a movement and balancing efficiency with reusing parts across joints. They presented three rotary and three linear actuator designs. This counts designs rather than installed units.','ai22 ai22tx actfilm')),
 tile('2022 design','Transmission',claim('The presentation described a clutch in a rotary drive and planetary rollers in an inverted screw arrangement in the linear drive. In a separate test, a leg actuator lifted a piano. That load belongs to the test apparatus.','ai22 piano')),
 tile('2022 design','Stored energy',claim('The 2022 presentation placed a 2.3 kWh pack in the torso. A capacity figure alone cannot tell an operator how many hours a later robot will work with a tray or how much time it will spend charging.','ai22 ai22tx')),
 tile('2022 design','Finger motion',claim('The team described six actuators and 11 degrees of freedom for its hand. A linkage or tendon can move several joints together. Ask how precisely each finger can control force with the wrist bent.','ai22 ai22tx fingers'))
 ],2))+
 section('policy','How learning meets a physical task','A demonstration tests one combination of hardware, software, environment and human help. Ask which part changed between two recordings.',
 dl([
 ['Perception and motion',claim('Tesla describes camera-based perception, obstacle avoidance and a shared view of a route. Whole-body control is a separate engineering problem. A person may still set the destination or intervene.','nav controls')],
 ['Manipulation',claim('The sorting release describes an end-to-end network from video to control outputs. The later battery-cell video shows a particular workstation. Neither publishes a success distribution on unseen fixtures.','sort cells')],
 ['Training',claim('Tesla described Optimus Academy as a way to collect training data from initial builds. On the Q3 call Musk discussed a possible need for 10,000 to 20,000 robots for self-play. That was a proposed training scale. No Academy fleet count accompanied it.','q226 q3call q3arc fool')],
 ['Deployment',claim('Recruitment notices point to work on reinforcement learning and model optimisation. They leave the released policy, controller interfaces, rollback procedure and update cadence open.','rlrole modelflow')],
 ['Computing',claim('Tesla presents overlap with its driving work. In December Musk discussed AI5 as a future source of inference capacity. A vehicle chip specification or a target date cannot identify the processor in an individual Optimus.','si plan agmvideo transcript textagm')]
 ] )+note('A useful retest','Keep the same fixture, task mix and acceptance rules. Change one build at a time. Compare all attempts, the number of interventions and the time needed to return to a good part.'))+
 section('patents','Six engineering questions from patent filings',
 'These are published applications assigned to Tesla. A filing describes a possible design. It does not identify a production robot, a granted claim or a supplier.',
 rows(patents.map(([id,q,reading,check])=>[
   ref(id).date,q,claim(reading,id)+' '+h(check),fine(openSource(id,ref(id).locator.split('.')[0]))
 ]))+`<div class="ir-actions">${go('manufacturing','Follow the supply chain','suppliers')}${go('tasks','Compare controls')}</div>`);
}

export function factories(){
 return intro('Optimus  /  Manufacturing','What came off the line?',
 `Tesla described the first robots from high-volume production in Fremont as production quality. Its third-quarter update left the unit count blank. The same table marked Texas as under construction. ${cite('q326')}`)+
 jumpbar([['lines','Two factories'],['capacity','Capacity'],['hand','Durability'],['suppliers','Supply chain'],['uncertain','Claims to check']])+
 section('lines','Two factories on different schedules',
 'A pilot can run while a larger line is being installed at the same site. The first and second line designs mentioned by Tesla are factory projects, separate from the generation names of the robots.',
 `<div class="ot-timeline">${[
 ['Nov 2025','Tesla said the pilot was running. A larger line was planned for 2026.','No Texas robot output follows from that announcement.','pilot'],
 ['Jan 2026','The city welcomed the new line. Tesla planned to replace the Model S and Model X lines. Model 3 and Model Y production would continue.','The city statement applies to Fremont only.','fremont q425 q4call'],
 ['Apr 2026','Tesla put a design goal of one million robots a year on the first large production line.','The second line design aimed at ten million a year over the long term.','q126'],
 ['Jul 2026','Tesla reported decommissioning the S and X lines and installing Optimus equipment. Early builds were intended for training and development.','Building construction was under way, according to Tesla.','q226'],
 ['Oct 2026','The company reported early production on its high-volume lines, with hardware and process changes continuing.','The capacity table still described construction and gave no volume.','q326 q3call report'],
 ['Dec 2026','Musk described bringing up the Fremont line and reiterated its eventual design goal of one million units a year.','A 28 December flight report describes exterior work. It cannot establish line acceptance, output or internal use.','agmvideo transcript textagm texasvideo']
 ].map(([date,ca,tx,ids])=>`<article><div><h3>${date}</h3>${cite(ids)}</div><p><strong>Fremont, California</strong>${h(ca)}</p><p><strong>Giga Texas</strong>${h(tx)}</p></article>`).join('')}</div>`+
 fine(`Compare these dated observations with the ${link('','catalogue manufacturing records','manufacturing')}. A later statement about one site does not update the other.`)+
 fine('At the December meeting, Musk also forecast a useful robot at scale around Q4 2027. He did not assign that forecast to one site or specify an output rate for that quarter. '+cite('agmvideo transcript textagm')))+
 section('capacity','What does one million measure?',
 'Four questions require four different records.',
 table(['Question','Evidence available','Missing evidence'],[
 ['How large was the design?','Fremont, 1 million per year. Texas, 10 million per year over the long term. '+cite('q126'),'Equipment acceptance, shifts, bottlenecks and a demonstrated rate for each facility.'],
 ['What was the ramp objective?','In October Musk discussed roughly 20,000 a week after at least a year. Multiplying by 52 gives 1.04 million a year, close to the stated design scale. '+cite('q3call q3arc fool'),'Actual weeks worked, downtime and a reported run of accepted units. The arithmetic is a unit conversion.'],
 ['What was built?','A qualitative statement from Tesla about the first production-quality units in Fremont. '+cite('q326'),'Units completed by revision, first-pass yield, rework and scrap.'],
 ['What did customers receive?','The CEO discussed potential delivery outside Tesla around the end of 2027. '+cite('q3call fool'),'Delivery terms, named recipient, commissioning, acceptance and a dated operating log.']
 ],'Production, design capacity and delivery status')+
 note('Why the figures stay separate','The two sites have different schedules. Adding their targets would hide those differences. Dividing a delivery milestone by a design rate would also assume that the full output reached outside customers.'))+
 section('hand','How long does a hand last?',
 'The presentation can show a catch. A factory needs to know what happens on the ten-thousandth grip.',
 rows([
 ['Electromechanics','Precision and wear',claim('On the Q3 call Tesla engineers identified the hand and some bespoke gears as outstanding work. The team was building robots while hand development continued.','q3call q3arc fool')],
 ['Hands in service','A practical test','Keep the object, contamination, grip and wrist angle fixed. Record failures, drift, damaged parts, actuator temperature, replacement time and recalibration. Repeat across the actual product mix.'],
 ['Engineering roles','What recruitment can establish',claim('Indexed vacancy records checked on 29 December 2026 advertised hand validation and actuator testing in Palo Alto and production planning in Fremont. A vacancy establishes the named function. It supplies neither a test result nor a staff count.','handval acttest planner')]
 ] )+fine(`Compare ${link('technology','six mechanical applications','patents')} with ${link('tasks','the teleoperated hand','task-catch')}. None supplies a mean time between failures.`))+
 section('suppliers','Who makes which part?',
 'Trace the difference between designing equipment, producing a component and supplying it for a specific revision.',
 dl([
 ['Tesla engineering',claim('In the December meeting Musk discussed precision gear production, Tesla-designed machinery and the role of the automation engineering team in Germany. The answer does not identify a vendor for each gear.','agmvideo transcript textagm')],
 ['Outside sourcing',claim('Indexed listings checked on 29 December 2026 advertised supplier industrialisation and supplier quality work in low- and high-voltage electronics. An engineering role establishes an area of work. It does not award a contract.','supplyrole powerrole')],
 ['Evidence for a named supplier','Request a customer-specific disclosure that identifies the part, robot revision, site and stage. Separate developing a sample from qualifying it, receiving a production order and shipping accepted parts.']
 ]))+
 section('uncertain','Three claims that stay outside the parts list',
 'Each can be checked against its original context.',
 cards([
 tile('China · October 2025','A disputed order',claim('Zhejiang Sanhua denied a rumour of a large robot order in disclosure 2025-093, signed 15 October. The notice names no customer. On 16 October, Economic Information Daily linked the earlier rumour to Optimus linear actuators and reported that Sanhua had responded the previous evening. Neither establishes a broader supply relationship.','sanhua denial')),
 tile('Annual meeting · December 2026','Who estimated the drive count?',claim('An attendee estimated roughly 14 million harmonic drives for a million robots. Musk discussed the manufacturing challenge. His answer does not validate a parts count per robot or identify a supplier.','agmvideo transcript textagm')),
 tile('Texas · August 2026','A project with the right owner',claim('The state accessibility register lists Tesla as owner of North Campus Manufacturing. The record does not tie the project to Optimus. Its budget and completion date stay outside this factory timeline.','texas'))
 ] )+`<div class="ir-actions">${go('investment','Examine the accounts')}${go('buying','Ask for a service plan','handover')}</div>`);
}
