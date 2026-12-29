/* Link out by default. Local images require a specific licence, source and alt text. */
import {h,base,root,ref,photoInfo,attribution,credit,intro,section,jumpbar,fine,kicker,source,note,jump,go} from './kit.mjs';
const date='2026-12-29';
export const videoRecords=[
 ['herrin','Arrival','Arrival at Herrin Hospital','da Vinci Xi','Herrin, Illinois, US','2024-07-29','Southern Illinois Healthcare','mgherrin','Vimeo · 37 seconds','The hospital published an arrival film. Its September release separately identifies the Xi. Ask for the receipt, commissioning and first operating list. The upload date alone establishes none of them.','mgils','Hospital announcement · 16 September'],
 ['lemans','Introduction','The X enters a French operating department','da Vinci X','Le Mans, France','2024-09-23','Centre Hospitalier du Mans','mglemans','YouTube · French','The hospital presents its new system. Its written report dates entry into service to 17 September and describes early urology work and changed staff roles. Use the report for the clinical claim.','mgfr3','Hospital service report'],
 ['valencia','Simulation','A hospital builds a training environment','Research simulator','Valencia, Spain','2021-11-29','Hospital General de València','mgsim','YouTube · Spanish','The hospital describes a 3D research simulator for console practice. Its announcement is evidence of training development. It cannot establish a manufacturer qualification or permission to operate on patients.'],
 ['ion-kit','Equipment','What a bronchoscopy team needs','Ion','Teaching resource · site unspecified','2023-03-13','American Association for Bronchology and Interventional Pulmonology','mgionset','YouTube · English','AABIP introduces the equipment used to set up the Ion platform. Use the inventory to ask what else the hospital provides. A setup demonstration cannot establish diagnostic yield or patient outcomes.'],
 ['bristol','Demonstration','A grape at Southmead Hospital','da Vinci · generation unspecified','Bristol, UK','2011-09-29','North Bristol NHS Trust','mgso','YouTube · English','A urology fellow demonstrated fine control on a grape at a public event on 28 September. The setting matters. The task says little about theatre turnover, team readiness or the patient experience.'],
 ['tampa','Demonstration','A demonstration at the university centre','da Vinci Si','Tampa, Florida, US','2009-08-10','USF Health','mgusf','YouTube · English','The medical school identifies the Si and describes a grape exercise at a launch with Intuitive. Compare the demonstration with Bristol. Neither exercise compares surgical outcomes.'],
 ['eindhoven','Public event','A demonstration system in the main hall','da Vinci Xi','Eindhoven, Netherlands','2019-04-25','Catharina Ziekenhuis','mgcat','YouTube · Dutch','The hospital describes a three-day public event on 15–17 April 2019. A demonstration model was in the hall. Counting it as an additional installed clinical system would inflate the fleet.'],
 ['factory','Manufacturer','Before the equipment reaches a hospital','da Vinci · family','Intuitive factory · site unspecified','2020-09-15','Intuitive','mgplant','YouTube · English','Intuitive presents the people and production process behind assembly. This supplier tour does not establish a particular unit’s quality checks, delivery route or acceptance.']
];
export const hospitalPhotos=[
 ['conquest','Delivery','Team with the newly arrived equipment','da Vinci Xi','Conquest Hospital · Hastings, UK','2024-05-03','East Sussex Healthcare NHS Trust','mgcon','The caption places the team and equipment together on arrival. The article still treats installation, staff training and first use as future steps. The later activity record answers a different question.','conquest'],
 ['doncaster','Installation','The ribbon-cutting demonstration','da Vinci Xi','Doncaster Royal Infirmary · UK','2024-05-28','Doncaster and Bassetlaw Teaching Hospitals','doncrb','The operator describes a ceremonial demonstration. The freedom of information response dates the order and receipt. Later clinical reporting establishes use.','doncaster-install'],
 ['creteil','Staff preparation','From installation to a first list','da Vinci Xi','Créteil, France','2022-11-16','Centre Hospitalier Intercommunal de Créteil','mgfr2','The article describes installation in early September, staff training and first procedures. The photos illustrate the programme. The sequence comes from the operator’s text.','creteil'],
 ['santander','Testing','A third system, still in testing','da Vinci SP','Valdecilla · Santander, Spain','2026-02-17','Hospital Universitario Marqués de Valdecilla','valspop','The operator presents the single-port platform beside an established X and Xi programme. At publication, first use was still planned. A surgeon later described a colorectal series.','val-sp-test'],
 ['blackpool','Clinical service','Two consoles and four specialties','da Vinci 5','Blackpool Victoria Hospital · UK','2026-09-30','Blackpool Teaching Hospitals','mgblk','The trust’s group photo accompanies a report of delivery in April, training and testing, and clinical work from June. The dates come from the trust. The image alone cannot verify a case or the number of active consoles.','blackpool-first']
];
const equipment=[
 ['DV5','da Vinci 5','Compare the surgeon console, controls and integrated feedback features. Ask which instruments support the proposed configuration.'],
 ['X','da Vinci X','View the arm layout and extended arms. Ask for the room drawing for the quoted configuration.'],
 ['Xi','da Vinci Xi','Compare the side view of the extended arms with the hospital photographs below. Allow for staff, imaging and access around the table.'],
 ['SP','da Vinci SP','Inspect the single-port cart and instrument arrangement. Verify local indications, arm clearance and compatible instruments.'],
 ['ion','Ion','Compare the catheter equipment with the wider imaging suite. Check which imaging, pathology and navigation resources the price includes.'],
 ['sim','SimNow','The exercise and score screens illustrate simulation. Local privileges require a separate clinical decision.']
];
const vesoul=[
 ['02','Cart and working space','Identify the patient-side unit and consider the room needed to move it. The operating table and team need their own clearance.'],
 ['03','Read the model on the unit','The label supports Xi identification. A serial, service record and software configuration would identify the individual asset.'],
 ['04','Four arms, one patient cart','Count the complete system once. The arm arrangement in a display does not establish a safe clinical setup.'],
 ['11','Where the instruments attach','Ask which interfaces, accessories, inspections and exchanges staff must manage for the selected procedure.'],
 ['08','Controls at the surgeon’s feet','The console adds a training and ergonomic requirement. The picture does not establish operator competence.'],
 ['15','Objects in a practice box','A training task can demonstrate manipulation. Completion on a model cannot establish clinical performance.']
];
const cambridge=[
 ['mgcam1','Demonstration setup','A da Vinci system over a training tray, with a display and a separate control station. The image documents the demonstration layout.'],
 ['mgcam2','Console detail','A close view of the operator station and hand controls. The demonstration does not identify a clinical user, procedure or specific generation.']
];
const article=(id,label,where,when,title,body,links)=>`<article class="ir-visual-record" id="visual-${id}">
 <div>${kicker(label)}<h3>${h(title)}</h3><span class="ir-visual-meta">${h(where)}<br>${h(when)}</span></div>
 <div><p>${h(body)}</p><div class="ir-refs">${links}</div></div></article>`;
const external=(k,label)=>`<a class="ir-go ir-view-original" href="${h(ref[k])}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${h(label)} <span aria-hidden="true">↗</span></a>`;
const local=(id,title,body)=>`<figure class="ir-visual-figure" id="visual-xi-${id}">
 <a class="ir-visual-still" href="${base}vesoul-${id}.jpg" target="_blank" rel="noopener noreferrer" aria-label="View a larger photograph of ${h(title.toLowerCase())} in a new tab"><img loading="lazy" decoding="async" src="${base}vesoul-${id}.jpg" alt="${h(photoInfo[id][0])}"><span aria-hidden="true">↗</span></a>
 <figcaption>${kicker('da Vinci Xi  /  Vesoul  ·  23 Sep 2023')}<h3>${h(title)}</h3><p>${h(body)}</p>${fine(attribution(id))}</figcaption></figure>`;
export function mediaGuide(){
 return intro('03  /  Visual evidence','Photos and videos','See what arrives, who learns to use it and how to tell a demonstration from a working service. Start with a hospital film or inspect the equipment piece by piece.')+
 jumpbar([['videos','Original videos'],['reports','Hospital photographs'],['official','Official product images'],['gallery','The Xi up close'],['rights','Sources and privacy']])+
 `<div class="ir-visual-lead">${local(...vesoul[5])}<div>${kicker('A useful first distinction')}<h2>What happens after delivery?</h2>
 <p>Southern Illinois Healthcare published a 37-second film about the arrival of da Vinci at Herrin Hospital. Its later announcement identifies the Xi. Across the Atlantic, Conquest Hospital photographed its own team with a newly arrived Xi, before it expected to start operating.</p>
 <div class="ir-actions">${external('mgherrin','Watch the Herrin arrival')}<a class="ir-go" href="#visual-conquest">See the Conquest record ↓</a></div>
 ${fine('The photograph shows a different setting, a practice task at Vesoul in France.')}
 </div></div>`+
 section('videos','Eight original videos','Open each film on its publisher’s channel. The notes summarise the publisher’s description and any linked written account. We verified publisher metadata. We have not reviewed each scene.',
 videoRecords.map(([id,stage,title,model,place,when,publisher,key,format,body,support,label])=>
 article(id,stage+' · '+model,place,when+' · '+format,title,body,external(key,'Watch · '+publisher)+(support?source(support,label):''))).join('')+
 fine('Dates are publication or upload dates. Use the source player for available captions, transcripts and playback controls. The written summaries are available without opening a player. Caption availability and spoken language can vary.'))+
 section('reports','What the hospital documented','Each link opens the hospital’s illustrated account in its original language. Use the accompanying record to follow the evidence and its limits.',
 hospitalPhotos.map(([id,stage,title,model,place,when,publisher,key,body,claim])=>article(id,stage+' · '+model,place,when,title,body,external(key,'Photos · '+publisher)+jump('hospitals','Read the evidence','#record-'+claim))).join('')+
 detailCambridge()+
 `<div class="ir-cross">${jump('hospitals','Match an order to clinical activity','#traces')}${jump('buying','Review delivery and acceptance','#handoff')}</div>`)+
 section('official','Compare the manufacturer’s images','US product pages checked on 29 December 2026. Image dates and shooting locations are unspecified. These images illustrate equipment and options. Availability, what ships and local permissions depend on the written offer and jurisdiction.',
 `<div class="ir-product-sources">${equipment.map(([key,name,body])=>`<article id="visual-product-${key}">${kicker('Intuitive · US product page')}<h3>${source(key,name+' images')}</h3><p>${h(body)}</p></article>`).join('')}</div>`+
 note('Check what is actually included',`The ${source('mgpressus','Intuitive media library')} groups official photographs of the systems, instruments, components and simulator. Use the product page for a first look. The manufacturer’s media downloads can be large. ${jump('systems','Compare the platforms','#platforms')}.`))+
 section('gallery','A closer look at the Xi','Centre hospitalier de Vesoul, France · 23 September 2023. A.BourgeoisP photographed the system in a demonstration setting. Select a photograph to open its larger version.',
 `<div class="ir-visual-grid">${vesoul.slice(0,5).map(v=>local(...v)).join('')}<div class="ir-visual-last">${kicker('06  /  Practice')}<h3>What was the task?</h3><p>The sixth photograph shows instruments handling coloured objects. A team can use a practice task to test coordination before the clinical release process.</p><div class="ir-refs"><a href="#visual-xi-15">Inspect the practice box ↑</a>${jump('buying','Who signs off training?','#training')}</div></div></div>`)+
 section('rights','How to use these records','The local gallery contains six licensed stills. All videos and the other photography open on external sites. No external player, tracking image, soundtrack or automatic playback is included in this chapter.',
 fine(`The Vesoul photographs are unchanged Wikimedia renditions, credited with individual file links under CC BY-SA 4.0. See ${jump('library','file credits','#photographs')}. The linked films and photographs remain with their publishers. This guide does not establish permission to reuse them. We do not display patient photographs or surgical footage. External sites control their own material and privacy settings.`)+
 `<div class="ir-cross"><a href="${root}data/visual-evidence.csv" download>Sources, dates and limits ↓</a>${jump('method','Review evidence rules','#rules')}</div>`);
}
function detailCambridge(){
 return `<h3>Cambridge Science Festival, 2015</h3>`+fine('Addenbrooke’s Treatment Centre · Cambridge, UK. Cmglee documented a da Vinci demonstration. The files are linked on Wikimedia Commons under CC BY-SA 3.0.')+cambridge.map(([key,title,body])=>article(key,'Public demonstration','Cambridge, UK','2015 · festival year',title,body,external(key,'Photo · '+title))).join('');
}
export const visualRecords=[
 ...videoRecords.map(([id,stage,title,model,place,when,publisher,key,format,body,support])=>[id,'Video',stage,title,model,place,when,'Published or uploaded',publisher,ref[key],body,'Publisher link only',format,support?ref[support]:'']),
 ...hospitalPhotos.map(([id,stage,title,model,place,when,publisher,key,body,claim])=>[id,'Hospital photo story',stage,title,model,place,when,'Article date',publisher,ref[key],body,'Publisher link only','',root+'hospitals/#record-'+claim]),
 ...equipment.map(([key,name,body])=>['product-'+key,'Product images','Manufacturer',name+' images',name,'US product page',date,'Access date','Intuitive',ref[key],body,'Publisher link only','','']),
 ...vesoul.map(([id,title,body])=>['xi-'+id,'Photograph','Equipment display',title,'da Vinci Xi','Vesoul, France','2023-09-23','Photo date','A.BourgeoisP',credit(id),body,'CC BY-SA 4.0 · unchanged Commons rendition','','https://creativecommons.org/licenses/by-sa/4.0/']),
 ...cambridge.map(([key,title,body])=>[key,'Photograph','Demonstration',title,'da Vinci · model unspecified','Cambridge, UK','2015','Event year','Cmglee',ref[key],body,'CC BY-SA 3.0 · link only','','https://creativecommons.org/licenses/by-sa/3.0/'])
];
const fields=['Record','Type','Stage','Title','Equipment','Place or market','Date','Date basis','Publisher or creator','Original','Evidence and limits','Use','Player or language','Related source, record or licence'];
for(const row of visualRecords)if(row.length!==fields.length||!row[9]?.startsWith('https://')||row.some(x=>x==null))throw Error('Missing media source '+row[0]);
export const mediaCsv='\ufeff'+[fields,...visualRecords].map(row=>row.map(x=>'"'+x.replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
