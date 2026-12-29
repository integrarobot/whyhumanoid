import {h,cite,openSource,link,go,model,claim,filter,ref,csv,url} from './optimus.mjs';
import {intro,jumpbar,section,rows,dl,fine,note} from '../decision-research/kit.mjs';

// A row is a task or interaction in a particular source, never a deployment.
export const tasks=[
 ['sort','Object sorting','2023 demonstration','Tesla describes autonomous operation','sort',
 'On a table, the machine sorts objects. Tesla describes a neural network that maps video to control outputs.',
 'The clip predates the Gen 2 reveal. Ask which new objects, positions and interruptions the policy handled without a reset.'],
 ['egg','Handling an egg','Gen 2 reveal','Control unspecified','gen2',
 'The hand picks up an egg. The presentation identifies Gen 2 and reports touch sensing on the fingers.',
 'A single delicate object gives no force limit, breakage rate or evidence of food-safe handling. Repeat with objects that differ in size and position.'],
 ['shirt','Folding a shirt','Fixed table and a box','Assistance acknowledged','fold',
 'Musk explained that the robot could not yet fold the shirt on its own.',
 'The starting position and number of items matter. The post does not specify which joints a person controlled. Ask for the full loop, from a mixed pile to a verified fold, with interventions logged.'],
 ['cells','Sorting battery cells','Workstation and factory test','Tesla describes autonomous operation','cells',
 'Tesla shows cylindrical cells being moved into a tray. A person also moves cells. Selected sequences play at different speeds, including 1× and 20×.',
 'No line identifier, shift length or accepted-cell count is supplied. Include misoriented cells, replenishment and recovery in a timed test.'],
 ['event','Serving drinks and talking','We, Robot · California','Remote assistance reported','wefilm we',
 'Event footage and subsequent reporting describe robots walking among guests and interacting with them. TechCrunch reports remote human input in the interactions.',
 'Assess walking, dialogue, reaching and pouring separately. The reporting does not identify a control mode for every movement.'],
 ['navigate','Navigating around people','Indoor route','Tesla describes autonomous operation','nav',
 'Tesla describes onboard perception, obstacle avoidance and a shared picture of the surroundings across robots.',
 'The publication does not report crossings per hour, protective stops or interventions. Test blind corners and handovers in a controlled trial.'],
 ['carry','Moving a battery tray','Indoor route','Control unspecified','nav',
 'A tray identified as 11 kg is carried. The same upload also shows stairs and an exchange with a person.',
 'A demonstrated load is specific to the grip and path. Request a rated load envelope and a record of drops, placement errors and walking time under load.'],
 ['dock','Returning to charge','Charging station','Control unspecified','nav',
 'A robot positions its back at the charger. Tesla presents the rear camera as part of docking.',
 'Ask for failed approaches, charge time, energy per accepted job and time waiting for a shared dock. One docking sequence leaves all four unknown.'],
 ['catch','Catching a ball','Laboratory · later hand','Teleoperated','hand catch',
 'Milan Kovac identified the lab catch as real-time teleoperation. The Tesla upload a day later shows the same demonstration.',
 'A person supplied control. A test of autonomous catching would also have to establish when the robot detected the ball, planned the motion and closed the fingers.'],
 ['stumble','Recovering on uneven ground','Outdoor demonstration','Control unspecified','stumble',
 'Selected walking sequences show slips and recoveries on uneven ground.',
 'Request the complete route, attempts, falls, stops and any external support. A recovery in the clip gives no rate per kilometre.'],
 ['gait','Walking','Manufacturer demonstration','Control unspecified','walk',
 'The April 2025 clip provides another view of the gait and arm swing.',
 'To compare it with an earlier version, match the surface, carried load, distance and speed. A smoother appearance does not measure efficiency.'],
 ['diner','Serving popcorn','Tesla Diner · September upload','Control unspecified','diner',
 'Tesla shows a robot serving popcorn at the diner. The upload date does not date other reports about the same venue.',
 'Ask who filled the portions, selected the recipient and dealt with a failed handover. There is no customer throughput or duty roster.'],
 ['run','Running','Laboratory','Control unspecified','run',
 'A brief clip shows a run across a laboratory. Tesla Optimus calls it a personal record.',
 'There is no calibrated distance, surface specification or repeated trial. Keep the clip out of speed and endurance comparisons.']
];
// A newer hand alone cannot identify a complete hardware revision.
const revision=key=>key==='egg'?'Gen 2':'Not established';
const controlSource={sort:'Tesla',shirt:'Elon Musk',cells:'Tesla Optimus',event:'TechCrunch reporting',navigate:'Tesla',catch:'Milan Kovac'};
const attribution=key=>controlSource[key]||'Not established';
export const taskCsv=()=>csv([['Task key','Action','Setting or version','Control evidence','First source date','What is reported','Limit and next check','References','Unit','Hardware revision','Control mode attributed to'],...tasks.map(([key,title,place,control,ids,what,limit])=>[key,title,place,control,ref(ids.split(' ')[0]).date,what,limit,ids.split(' ').map(id=>ref(id).url).join(' | '),'Task observation',revision(key),attribution(key)])]);
export function taskPage(){
 const entries=tasks.map(([key,title,place,control,ids,what,limit])=>{
   const id=ids.split(' ')[0];
   return `<article id="task-${key}" data-group="${h(control)}">
<div><p class="ir-k">${h(ref(id).date)} · ${h(place)}</p><h3>${h(title)}</h3><span class="ot-type">${h(control)}</span></div>
<div><p>${h(what)} ${cite(ids)}</p><p class="ir-fine">Hardware revision · ${h(revision(key))} <br>Control attribution · ${h(attribution(key))}</p><p><strong>What to check</strong> ${h(limit)}</p>
<p class="ot-links">${openSource(id,id==='fold'?'Read the qualification':'Open original')} <a href="#task-${key}">Link to this task</a></p></div></article>`;
 }).join('');
 return intro('Optimus  /  Work and control','Who did the work?',
 'A robot can walk to a guest on its own while a person speaks for it. To assess a job, separate perception, movement, manipulation, judgement and recovery.')+
 jumpbar([['factory-use','Factory use'],['task-register','Task register'],['human-input','Human input'],['threshold','Acceptance']])+
 section('factory-use','Two different factory questions','One line makes robots. A different line would have to use them to make something else.',
 rows([
  ['May 2024','A workstation test',claim('The battery-cell sequence is evidence of a test. It gives no denominator for how many cells the system touched, damaged or put in the wrong slot.', 'cells'),go('tasks','Inspect the task','task-cells')],
  ['June 2024','Two robots, according to Musk',claim('At the annual meeting Musk said two Optimus robots at Fremont were moving cells from the end of a line into a shipping container. He did not give a shift length, an intervention log or a robot revision.','agm24 agm24tx')],
  ['July 2024','What the written record adds',claim('Tesla reported autonomous tasks on page 3 of its quarterly update and battery handling on page 8. Neither passage names the facility, the number of machines or the hardware revision. The catalogue labels the earlier pilot Gen 2. That version cannot be established from the update alone.','q224'),go('','See the catalogue case','tesla-optimus-internal-battery')],
  ['January 2025','An expectation for the year',claim('Musk expected several thousand robots to perform useful work by year-end. He also discussed using them inside Tesla before wider delivery.','q424call q424tx')],
  ['April 2025','Building robots for wider use',claim('The first-quarter update described plans for 2025 builds on a pilot line at Fremont. A build plan gives no count of robots working elsewhere in the factory.','q125')],
  ['January 2026','A limit on the earlier expectation',claim('Asked how many units were doing production work, Musk described basic tasks, retired prototypes and learning in factories. He said use was still immaterial. He gave no active count in that answer.','q4call q4arc q4tx')],
  ['July to December 2026','Production and training',claim('Tesla planned to use initial builds for data collection. It then reported a production start in Fremont. In December, management described teaching tasks at Optimus Academy. None of those statements measures accepted output at a customer site.','q226 q326 agmvideo transcript'),go('manufacturing','Follow the line')]
 ])+note('How to count the Fremont evidence','A video, an executive statement and a quarterly update may describe the same work. The records do not identify individual robots across dates. Keep the two machines mentioned in June as a dated claim. The later answer about limited use cannot tell us when any particular machine stopped.'))+
 section('task-register','Inspect one action at a time',
 `These ${tasks.length} entries describe actions in public material. Several come from a single recording. The same robot may appear more than once. The date identifies the source.`,
 filter('task-list','Find a task','Cells, docking, folding, hand…',tasks.map(t=>t[3]))+
 `<div class="ot-register" id="task-list">${entries}</div><div class="ir-actions"><a class="ir-go" href="${url('tasks')}observations.csv" download>Download the task register ↓</a>${go('media','Photos and original footage')}</div>`)+
 section('human-input','Where can a person be in the loop?','Log the work of the operator as carefully as the work of the robot.',
 dl([
 ['Before the run','A technician may place the tray, set the light, select the programme or label a target. Record that preparation even when the subsequent movement is autonomous.'],
 ['During the run','Record whether a person chose a destination, spoke for the robot, controlled a hand, approved a motion or only watched. Separate people physically present from remote operators.'],
 ['After a failure','Start a clock at the first missed pick. Stop it when a verified good part leaves the station. Record queueing, travel, reset, rework and any damaged parts.'],
 ['Between shifts','Count charging, calibration, tool changes, software changes and time spent reviewing video. These can reduce capacity even when no failure occurs.']
 ]))+
 section('threshold','What would change the assessment?','A named operator could provide an anonymised log for a fixed build and task, covering every scheduled shift in a stated period.',
 note('Evidence to request','Ask for attempted and accepted work, assistance by type, stoppages, safety events, uptime, energy use and rework. Compare with the same mix and staffing before the trial. A customer acceptance record would establish more than another edited demonstration.')+
 `<div class="ir-actions">${go('buying','Prepare a trial')}${go('buying','Calculate cost per accepted unit','worksheet')}</div>`+
 fine(`The ${link('','catalogue records','deployment-records')} and ${model('model history','history')} use different units and retain their original scope.`));
}
