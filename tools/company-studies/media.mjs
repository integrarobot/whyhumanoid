import {h,cite,openSource,link,go,model,ref,csv,url,sources,filter,date} from './optimus.mjs';
import {intro,jumpbar,section,rows,fine,note,kicker,dl} from '../decision-research/kit.mjs';
export const photos=[
 ['pic1','Exhibition · location unspecified','Dark head, silver torso and exposed shoulder and hip assemblies behind an exhibition barrier.',849,'Public domain','https://commons.wikimedia.org/wiki/Template:PD-self','7eed3e324be2104bca435ecf8e30d6c8c04976aa7beb206a2843b9541eef9b39'],
 ['pic9','Shinsaibashi · Japan','White and black Tesla Bot displayed behind a barrier in a lighted window at Shinsaibashi.',667,'CC BY 4.0','https://creativecommons.org/licenses/by/4.0/','94b3c9873c31a4b215253bf608c863ea7ea9db1082f4b4c99e8c8a0393c1f0b8'],
 ['pic4','Ontario · Canada','Optimus with white arm and leg covers on a black display plinth in a Tesla showroom.',889,'CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/','4ad0ced9675a4461d7949c33d6f7cc3703150d580d4d1d0ea6d29dbcde9fb7ac']
];
export function photo([id,place,alt,height,terms,licence]){
 const s=ref(id);
 return `<figure class="ot-photo"><img src="/assets/company-studies/optimus-${id.slice(3)}.jpg" alt="${h(alt)}" width="500" height="${height}" loading="lazy" decoding="async">
<figcaption><strong>${h(place)}</strong>${s.date} · Optimus display<br>
${openSource(id,s.publisher)} · <a href="${h(licence)}" rel="noopener noreferrer">${h(terms)}</a><br>Unchanged Wikimedia thumbnail ${cite(id)}</figcaption></figure>`;
}
export const screenings=[
 ['ai21','Concept · California','Start at the Tesla Bot segment. Compare the body outline with the person in costume. The demonstration precedes the hardware.','technology','versions',7514,''],
 ['ai22','Engineering · California','The 2022 actuators and hand. Check the difference between designs, installed drives and axes of movement.','technology','drive',2564,'ai22tx'],
 ['piano','Test fixture · location unspecified','A loaded actuator on a rig. A machine carrying a payload while walking would require a different test.','technology','drive',0,''],
 ['actfilm','Engineering team · location unspecified','The roles involved in making a drive. No manufacturing yield or service life follows.','technology','drive',0,''],
 ['assembly','Development robots · location unspecified','Walking and manipulation examples before the Gen 2 reveal.','technology','versions',0,''],
 ['sort','Sorting demonstration · location unspecified','Watch the table layout. Tesla claims autonomous sorting under the conditions shown.','tasks','task-sort',0,''],
 ['gen2','Gen 2 · location unspecified','Separate the labelled mass and walking comparisons from the egg-handling demonstration.','technology','gen-2',0,''],
 ['cells','Factory test · site unspecified','Watch the speed labels and the person moving cells. Throughput cannot be timed from this edit.','tasks','task-cells',0,''],
 ['agm24','Shareholder meeting · Fremont discussed','Listen for the specific number of robots and the work described. The transcript places the passage around 01:26:49. The meeting does not time the operation.','tasks','factory-use',0,'agm24tx'],
 ['wefilm','Event · California','A public presentation. A separate report identifies assistance during guest interactions.','tasks','task-event',0,'we wetx'],
 ['nav','Indoor route · location unspecified','Watch the tray, the direction of approach to the dock and the obstacles. These are different tasks.','tasks','task-dock',0,''],
 ['catch','Laboratory · location unspecified','The later hand catches a ball. Read the engineer’s identification of real-time teleoperation before interpreting the clip.','tasks','task-catch',0,'hand'],
 ['stumble','Outdoor terrain · location unspecified','A walking recovery in selected footage. No fall frequency can be calculated.','tasks','task-stumble',0,''],
 ['q424call','Results call · online','Listen for the original timing estimate for external deliveries and the volume condition on manufacturing cost.','investment','claims',0,'q424tx'],
 ['walk','Gait demonstration · location unspecified','A short view of the gait. There is no matched energy or speed comparison.','tasks','task-gait',0,''],
 ['diner','Tesla Diner · United States','Popcorn at a service counter. The upload does not specify the degree of assistance.','tasks','task-diner',0,''],
 ['pilot','Pilot line · Fremont','Read the accompanying text about the line, internal tests and the cost goal.','manufacturing','lines',0,''],
 ['run','Laboratory · location unspecified','A short run with no calibrated course.','tasks','task-run',0,''],
 ['q4call','Results call · online','Listen to the question on active factory use and the distinction between basic tasks and material production work.','tasks','factory-use',2211,'q4arc q4tx'],
 ['q3call','Results call · online','Early ramp and external delivery timing. Return to 19:24 for training and 46:54 for hand engineering.','manufacturing','hand',291,'q3arc fool'],
 ['baronhost','Conference · United States','At 30:23–30:48 in the archive, Musk tentatively favours renting. The host recording can have a different lead-in.','buying','access',0,'baron'],
 ['agmvideo','Shareholder meeting · Texas','Musk gave a rough percentage for long-term revenue and a separate view of Tesla’s value. At about 55:23 a shareholder raises a component estimate. Listen for who supplies the number.','investment','claims',2013,'transcript textagm'],
 ['texasvideo','Outside observer · Giga Texas','The creator describes ongoing construction. An aerial view cannot identify completed robots inside the building.','manufacturing','lines',0,'']
];
const timestamp=n=>[Math.floor(n/3600),Math.floor(n/60)%60,n%60].slice(n>=3600?0:1).map(x=>String(x).padStart(2,'0')).join(':');
export function media(){
 return intro('Optimus  /  Visual evidence','What the camera establishes',
 'A display identifies visible hardware. A selected clip may show a completed action. Who controlled it, what happened before it and how often the action failed require separate records.')+
 jumpbar([['photos','Photographs'],['fremont','Fremont line'],['recordings','Recordings'],['rights','Rights and access']])+
 section('photos','Three public displays','The photographs document external features on the dates credited. The photographers do not establish the internal revision, the control mode or a working deployment.',
 `<div class="ot-photo-grid">${photos.map(photo).join('')}</div>`+
 fine('The Ontario location comes from the Commons categories. The Shinsaibashi location comes from the file description. Dates are the dates listed by the photographers.'))+
 section('fremont','Inside the Fremont plant','Tesla published two photographs of the Optimus production line in California on 22 July 2026. Its caption identifies the first generation of the line. It does not identify a robot generation, count accepted units or establish a production rate. '+cite('q226'),
 `<p class="ot-links">${[18,19].map(page=>`<a href="${h(ref('q226').url)}#page=${page}" rel="noopener noreferrer">Tesla · PDF page ${page} ↗</a>`).join(' ')} ${link('manufacturing','Compare the factory records','lines')}</p>`+
 fine('Both links open the original investor update. If the viewer starts at the front, use the printed page number.'))+
 section('recordings','Go to the original recording',
 'Each entry has a reading note and a link to the relevant evidence. Source dates identify announcements or uploads. A date on a video alone cannot establish the date of work.',
 filter('screenings','Find a recording','Hand, factory, training, Tesla Diner…',screenings.map(r=>ref(r[0]).type))+
 `<div class="ot-register" id="screenings">${screenings.map(([id,place,note,chapter,section,seconds,other])=>{
  const s=ref(id);
  return `<article id="film-${id}" data-group="${s.type}"><div>${kicker(s.date+' · '+place)}<h3>${h(s.title)}</h3><span class="ot-type">${h(s.publisher)}</span></div><div><p>${h(note)} ${cite(other?id+' '+other:id)}</p><p class="ot-links">${openSource(id,seconds?'Open at '+timestamp(seconds):'Open the original',seconds)} ${link(chapter,'Read the evidence',section)}</p></div></article>`;
 }).join('')}</div>`)+
 section('rights','Rights and access','No video player, remote thumbnail or audio loads here. Each link opens the publisher’s site, where sign-in, availability and captions can vary.',
 dl([
 ['Images','The local photographs are unchanged 500-pixel renditions provided by Wikimedia Commons. Each original file page and its terms are linked below the photograph. The earlier exhibition photograph was released into the public domain by its author.'],
 ['Recordings','No copy of the recording is hosted here. Each note summarises the relevant issue. For calls and long presentations, see the linked transcript aids for context and approximate times.'],
 ['Limits','The presence of an original recording confirms its provenance. Without the full run, controls and intervention log, a clip cannot quantify reliability.']
 ])+`<div class="ir-actions">${go('sources','Check source locations')}${go('tasks','Compare the tasks')}</div>`);
}
export function sourcesCsv(){
 return csv([['Reference','Group','Publisher','Source','Date or event','Locator','What it supports','URL','Register cut-off','Evidence checked','Access method'],...sources.map((s,i)=>[i+1,s.type,s.publisher,s.title,s.date||'Undated',s.locator,s.scope,s.url,'2026-12-29',s.accessed,s.access])]);
}
export function register(){
 return intro('Optimus  /  Sources and method','Check the evidence',
 `This register contains ${sources.length} distinct links. The number describes references, including reading aids and photographs. Several cover the same event. The company record and the model history keep their own dated sources.`)+
 jumpbar([['reading','How to read'],['find','Sources'],['limits','Limits']])+
 section('reading','The unit of evidence','Keep the company, robot family, physical revision, site, task, source date and operating period together.',
 dl([
 ['First-hand material','A manufacturer filing establishes what Tesla reported. A demonstration can support an observation in a specific setting. Neither by itself measures independent customer performance.'],
 ['Originals and reading aids','For long recordings, the analysis uses the indexed recording, event documents and available transcript passages. Times are approximate. Transcripts can mishear a number, speaker or name. They share the event’s provenance.'],
 ['Outside records','City statements, project registrations, journalism and observers have different scopes. An outlet summarising a Tesla call does not turn it into two independent accounts. An interested supplier can clarify its own disclosure.'],
 ['Counting','An action in a video, a linked deployment case, a unit produced, a unit delivered and a robot still operating are five different observations. Never add these registers together.']
 ] )+fine(`${link('','Company sources','company-sources')} · ${link('','Earlier robotics map','ts-sources')} · ${model('Model timeline and references','history')} · <a href="/companies/intuitive-surgical/method/#workbench">Common evidence method</a>`))+
 section('find','Find the original','The item date is the filing, event, upload, document or photograph date, as applicable. Undated entries carry the date and type of evidence checked. A check may cover an archived record, an index or a transcript. It does not establish that a vacancy remains open or a video is still available. Register cut-off · '+date+'.',
 filter('ot-register','Search references','Issuer, term, document, date or source number…',sources.map(s=>s.type))+
 `<p class="ot-links"><a href="${url('sources')}references.csv" download>Download the register ↓</a></p>
<ol id="ot-register" class="ot-refs">${sources.map((s,i)=>`<li data-group="${h(s.type)}" id="ref-${s.id}"><span class="ot-no">[${i+1}]</span><div>
${kicker(s.type+' · '+(s.date||'Undated'))}<h3>${openSource(s.id,s.title)}</h3><p>${h(s.publisher)} · ${h(s.locator)}</p><p>${h(s.scope)}</p><p class="ir-fine">${h(s.access)} · checked ${h(s.accessed)}</p></div></li>`).join('')}</ol>`)+
 section('limits','Where the record ends','No independent full-shift dataset, named outside acceptance report, validated price list or programme-specific margin was established by this review.',
 note('Access and timing','Earlier work on the company and model was checked on 7 December 2026. This review retains those records, including the text of earlier posts where current access to X is restricted. Vacancies and social media can disappear or require sign-in. Selected passages and metadata were reviewed, without a new full playback of every film.')+
 fine('A newer company disclosure, a site-level acceptance report or a measured intervention log would change the relevant assessment. Recheck the date, robot revision and scope first.'));
}
