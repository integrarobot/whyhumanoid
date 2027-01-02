import {disclose} from '../company-studies/profile.mjs';
import {h,kicker,dl,intro,section,jumpbar,note,fine,table,tile,cards,callouts,rows,search,chapters,date,cases,directory,media,stats,interested,go,jump,project,byId,place,refs,label,ref,lines,fieldNames,download,picture,results,split,totalSources} from './kit.mjs';
export function overview(){
 return `<header class="ir-hero cs-case-intro"><div>${kicker('Industrial automation  /  Field study 02')}
 <h2>Should the lathe run at night?</h2>
 <p class="ir-lead">A machine shop can sell more parts than it makes. The lathe stands idle at night. Should the owner buy a robot, hire for the third shift or change how the machine is fed?</p>
 <div class="ir-actions">${go('cnc','Follow the part','primary')}${go('cases','Explore the projects')}</div></div>
 </header>`+
 callouts([[stats.operators,'Organisations','Across '+stats.countries+' named countries and one regional record.'],[cases.length,'Tasks reviewed',stats.running+' in production at the time described.'],[stats.direct,'Operator sources','Includes one plan, one research task and Linatex repeating UR’s text.'],[directory.length,'Case pages','English manufacturer directory. A separate discovery index.']])+
 section('find','Search the study','Find a job, company, component, destination or source. Try “gripper”, “CNC”, “UR5e” or “Teradyne”.',
 search('find','Search by keyword','Part, company, market or model',['Collection'])+results('find')+
 `<noscript><p>Search needs JavaScript. All projects and chapter links are readable below or in the ${jump('cases','project register')}.</p></noscript>`)+
 disclose('From part to production','Buyer questions, two projects and a guide to all 13 chapters')+
 section('decide','Where would you start?','The workpiece, the cost of the cell and the accounts of the manufacturer answer different questions.',
 cards([
  tile('Factory manager','Which operation is worth changing?','Look at the order book, the work between two cuts and the number of times a person returns to the machine. Then decide which alternatives deserve a trial.',go('cnc','Compare machine shops')),
  tile('Process engineer','Which equipment fits?','A small payload can still need a long reach. Include the fingers, the second part, the chuck, the light and the cable in the review.',go('models','Compare arms')+' '+go('cell','Build the cell')),
  tile('Purchasing team','What should a supplier commit to?','Ask for a second part, a changeover and an approved first piece. Agree who deals with a failed load after the integrator leaves.',go('buying','Prepare a request')+' '+go('costs','Test the numbers')),
  tile('Investor','Who earns money on the project?','The machine shop pays several firms. Only part of that spend reaches the arm manufacturer. The public parent also reports another robotics business in the segment.',go('investment','Read the accounts'))
 ],2))+
 section('order','What happens if the order disappears?','WST Fab had the equipment and lost the intended job. The people who could change the tooling and the program became part of the value of the purchase.',
 split(dl(lines([
  ['Wisconsin · UR10e','PCC Robotics provided the cell and taught the team. WST adapted the gripper fingers and how the work was held. The new job took days to set up. '+project('wst','See what the team changed.'),'wst'],
  ['Michigan · UR5e','JC Gibbons tried a loaned arm before investing. The public adviser lists $80,000 including integration. '+project('gibbons','Read what the bill covers.'),'gibbons','jgnist']
 ])),note('The question for a second quote','Give the supplier another part number, chosen by the machinist. Find out who can change the cell, how much the change costs and when the next batch can ship. '+jump('buying','Use the same test for each offer.'))))+
 section('read','Read by chapter','Start with a decision, then follow it to the account, drawing, award or filing behind it.',`<ol class="ur-index">${chapters.slice(1).map(([id,name,title,desc],i)=>`<li><span>${String(i+2).padStart(2,'0')} / ${h(name)}</span><div>${jump(id,title)}<p>${h(desc)}</p></div></li>`).join('')}</ol>`)+
 '</details>'+
 note('What the numbers cover',`${totalSources} distinct source URLs across the selected records and the manufacturer directory. The project sample is purposive. It cannot establish the size, utilisation or results of the installed fleet. ${jump('method','How we counted.')}`);
}

const taskRow=(id,title,observation,ask)=>[byId(id).model,title,observation,`<p class="ur-ask">${ask} ${project(id,'Read the record')}</p>`+refs(...byId(id).facts[5][1])];
export function cnc(){
 return intro('01 / Machine tending','Should the lathe run a third shift?','First find out when the machine waits for someone and when someone waits for the machine. A long cut can leave room to tend another machine. It can also leave a very expensive arm doing very little.',go('cases','CNC projects','primary','#lookup=tasks&q=&f0=CNC')+go('costs','Model one job'))+
 jumpbar([['toolcraft','Toolcraft'],['route','The part'],['mix','Other shops'],['cycles','What to measure'],['neighbours','EVCO']])+
 section('toolcraft','A third shift at Toolcraft','A medical component needed three machining operations. Demand justified more hours, but recruiting for the additional shift was difficult.',
 callouts([['255 → 370','Parts per week','Weekly counts reported by the supplier.'],['+45.1%','Our calculation','115 more parts divided by 255, rounded.'],['43%','Published headline','The accounts give no reconciliation.']])+
 split(dl(lines([
  ['What changed','Rapid Design Solutions integrated a UR5e. The cell operated on the third shift. Toolcraft also used the time between cuts to rinse, dry and rack parts.','tool','rds'],
  ['What the headline misses','The report places the increase about six months into the project. Its weekly output includes the change in hours. It gives no matched series for first-pass yield or pieces per machine hour.','tool','tc43']
 ])),dl(lines([
  ['Six minutes of a 56-minute cycle','Roughly 11% of that cycle went to tending. The other 50 minutes do not automatically belong to a second machine. Check the cleaning task, travel and collisions between requests.','tool'],
  ['What the owner can sell','A reported 23% reduction in production costs needs a cost breakdown. A roughly one-year payback was an expectation. The value of seven weeks freed on the calendar depends on another order.','tool']
 ])))+`<div class="ir-actions">${go('cases','Toolcraft field record','','#toolcraft')}${go('media','Original film and context','','#toolvid')}</div>`)+
 section('route','Follow one blank to an accepted part','Use this walk through the shop to scope an integrator’s proposal. Adapt the checks to the machine builder’s instructions and the site risk assessment.',
 table(['Step','Equipment and people','Evidence to request'],[
 ['Present the blank','Operator, drawer or fixed nest. Confirm material, orientation and mixed lots.','Time to replenish a full run. Test an empty pocket and the last part in a tray.'],
 ['Pick and locate','Tool, fingers and fixture. A dual gripper may carry both a finished part and a blank.','Retention with oil and chips, usable load at the actual offset and clearance at the chuck.'],
 ['Exchange at the machine','Machine builder and integrator agree signals for door, clamp, part seated, cycle complete and faults.','A signed interface list and validated failure responses. Ordinary input signals alone cannot establish safe access.'],
 ['Cut and wait','Trace tool life, swarf removal and coolant. Decide whether the arm can reach other work while cutting.','A time trace of the machine, operator and arm on the same clock, including overlapping calls.'],
 ['Clean and inspect','Define who measures the first piece, who checks the gauge and who releases the lot.','Results by part number, including rework and scrap. Record lots waiting for a human decision.'],
 ['Clear the output','Make space for accepted, suspect and rejected parts. Give one shift owner responsibility for exceptions.','Record the first reason a planned unmanned period ended and who restored normal production.']
 ],'Proposed evidence for a machine tending trial')+refs('tool','ergo','optimas','risk','osha')+fine('These are questions for the qualified team. The sequence and safeguards depend on the machine, tooling, control interfaces and local requirements.'))+
 section('mix','The same arm can solve a different problem','Start with the constraint in each shop. Read the source and the limits before carrying a percentage into a budget.',
 rows([
  taskRow('linatex','Linatex needed flexibility','The first sale in December 2008 went to a Danish plastics company. It worked in batches of 10,000 and wanted to reach 50. The small batch was a target.','Count fixture changes and first pieces.'),
  taskRow('hee-cnc','Heemskerk shared the work','A UR5 blew residue off parts. UR reports five UR10s loading CNCs. The operator’s figure of 13 robot-loaded machines is a different count, across a wider shop. '+project('hee-clean','Check the blower separately.'),'Find the queue when two mills finish together.'),
  taskRow('wst','WST Fab lost the original order','The gripper fingers, fixtures and programs changed. Management’s comparison with a hypothetical $550,000 fixed system is insufficient to reconstruct the invoice.','Price a second part and a return to the original job.'),
  taskRow('ergoseal','Ergoseal increased time between visits','A tray, a hook and automated drawers changed the operation. The company reports 51% more pieces per day and 30% lower cost after the line upgrade.','Request the original daily counts and hours.'),
  taskRow('optimas','Optimas brought work inside','The operator describes one UR10e serving two CNCs. Its move from 576 to 900 pieces per shift was a forecast.','Compare invoices for outside work before and after the change.'),
  taskRow('gibbons','JC Gibbons borrowed before buying','The assessment and loan led to a purchase. The shop confirms production use. The precise machine assignment remains open.','Ask what the loan ruled out.'),
  taskRow('rss-bender','RSS found the next bottleneck','The valve order and a later tube-bending job are separate. The bender overheated when automatic feeding raised its duty cycle. '+project('rss','See the original valve order.'),'Verify continuous-duty limits with the machine supplier.')
 ]))+
 section('cycles','Decide whether to pay for a trial','The same number of good parts must be available to sell in each comparison.',
 cards([
 tile('Keep the current process','The machine already runs when needed','Try a better fixture, a bar feeder, a larger tray, a change in shifts or subcontracting. A short repeat job may pay for a dedicated loader before a flexible arm.'),
 tile('Fund a witnessed trial','Attendance limits output','Choose an ordinary lot and a difficult one. Time the entire shift. Ask a trained employee to show a permitted recovery and a change of part number. Charge their time to the project.'),
 tile('Hold the order','Demand or recovery is unclear','A run with no operator present has little value if the first fault stops the shift. Resolve safe access, spare parts and responsibility for rejected loads before signing.')
 ])+'<div class="ir-cross">'+jump('costs','Compare capacity, cash and cost per accepted unit.')+jump('operations','Who is authorised to restart the cell?')+'</div>')+
 section('neighbours','EVCO serves machines too','The DeForest project helps explain how to automate a handoff. Its published examples concern polymer printers, gearboxes and packaging.',
 rows(['evco-print','evco-assembly','evco-pack'].map(id=>{const r=byId(id);return [r.task,r.title,h(r.facts[1][0]),`<p class="ur-ask">${project(id,r.model+' · See evidence and limits')}</p>`]}))+refs('evco','evadd','ft'));
}

function caseFile(r){
 const film=media.videos.find(v=>v.case===r.id),where=place(r);
 const related=cases.filter(x=>x.org===r.org&&x!==r);
 const body=dl(r.facts.map(([text,keys],i)=>[fieldNames[i],h(text)+refs(...keys)]));
 return `<details class="ir-detail" id="${h(r.id)}" data-record="${h(r.id+' '+r.country)}" data-filter="${h([r.task,r.stage,r.evidence,r.country,r.model].join('|'))}">
 <summary><span>${h(r.task)}<br>${h(r.model)}</span><b>${h(r.org)} · ${h(r.title)}<small data-status>${h(where)} · ${h(r.stage)} · ${h(r.evidence)}</small></b></summary>
 <div class="ir-in">${body}${note('What we would test next',h(r.test))}
 <div class="ir-actions">${project(r.id,'Link to this task')}${film?jump('media','Original video and evidence','#'+film.ref):''}${related.map(x=>project(x.id,x.title)).join(' ')}${jump('buying','Prepare a trial','#brief')}</div></div></details>`;
}
export function projects(){
 return intro('Project register','A task at a time','A plant can use the same robot on two machines, put several arms on one line or try new software on an existing arm. Each record follows a piece of work. Expand it to see the equipment, operator, result and source for each field.')+
 callouts([[stats.running,'Production','Use reported at the time. Current activity is unknown.'],[stats.directProduction,'Production · operator source','Part of the production count. One operator republishes UR’s text.'],['1 + 1 + 1','Other settings','One software trial, one planned pairing and one research task.']])+
 section('records',cases.length+' tasks at '+stats.operators+' organisations','Choose a task, a stage or the origin of the account. The model filter preserves ambiguous families. Search text also covers suppliers and notes.',
 search('tasks','Search all fields','Shop, city, tool or model',['Task','Stage','Evidence','Country or region','Model as reported'])+
 `<div data-cards="tasks">${cases.map(caseFile).join('')}</div>`+
 fine(download('tasks.csv','Download all task fields and sources (CSV)')+' · '+download('study.json','Open evidence model (JSON)')+' · '+jump('library','Search the wider directory','#directory')))+
 section('evidence','How close is the source?','A customer speaking on the supplier’s site is valuable testimony. The supplier still controls publication.',
 table(['Account','Tasks','Production subset','What counts'],[...new Set(cases.map(r=>r.evidence))].map((e,i)=>{
   const group=cases.filter(r=>r.evidence===e);
   return [h(e),group.length,group.filter(r=>r.stage==='Production').length,h({
    'Operator identifies project':'The organisation identifies this work itself. Includes Linatex repeating the manufacturer’s anniversary text.',
    'Operator gives partial context':'A customer page supports part of the context. The detailed assignment still depends on a third party.',
    'Quoted by a supplier':'The manufacturer, tool vendor or integrator publishes an employee or manager account. A corporate page may establish the location.',
    'Supplier or integrator only':'A technical participant describes the project. No operator statement identified for this task.'
   }[e])];
 }),'Mutually exclusive groups by task')+fine(jump('voices','Read selected voices')+' · '+jump('method','How the sample was constructed')));
}
export function voices(){
 const list=['natura','ergoseal','gibbons','wst','shad','schaeffler','ford-es','sartex','rss-bender','assa'];
 return intro('Working conditions and skills','What changed for the operator?','A buyer can learn as much from the machine that overheated as from a faster cycle. Ask who noticed it, who had to intervene and whose budget paid for the correction. These are paraphrases of published accounts.')+
 section('accounts','From the person doing the work to the person signing the order','Follow each account to the original publisher. A manager can explain a decision without speaking for everyone on the shift.',
 rows(list.map(id=>{
  const r=byId(id);
  return [r.evidence,r.org+' · '+r.model,h(r.facts[6][0]),refs(...r.facts[6][1])+`<p class="ur-ask">${project(id,'Read the task and limits')}</p>`];
 })))+
 section('check','What is missing from those accounts?','Speak to the people who will inherit the cell. Give the night shift a chance to describe its own work.',
 dl([
 ['Machine operator','Which job disappeared? Which new checks interrupt the next machine? Walk through the last rejected piece and the last time you had to call somebody.'],
 ['Setter and maintenance lead','Who can change fingers, adjust a recipe, restore the program or call the supplier? Time a return to the previous job. Which approval is needed after a change?'],
 ['Quality and safety representatives','What does a near miss look like here? Compare comparable shifts, record exposure hours and agree how to deal with disputed inspections. Keep the reports independent of sales targets.'],
 ['Production planner','If a person moves to another line, which orders ship sooner? Can you trace that to accepted output, overtime avoided or a stopped subcontract invoice?'],
 ['Buyer','Ask for a customer who moved the cell and one who reduced its use. A published success story rarely contains the cost of a failed deployment.']
 ])+note('A gap in the sample','We do not have a representative employee survey or matched safety logs. The published accounts here cannot establish the prevalence of a benefit or a failure. '+jump('cases','All '+cases.length+' tasks and open questions.')));
}

export function images(){
 return intro('Photographs, diagrams and original films','What a picture can tell us','The space around an arm explains why a tool, a fixture or a cabinet belongs in the budget. A short sequence rarely tells us how often the operator returns.',
 go('media','Images','primary','#images')+go('media','Original films','','#films'))+
 section('images','Look beyond the wrist','The date identifies the credited file or publication. Equipment identity follows the original description. Installation dates require separate evidence.',
 media.images.map(v=>`<article class="ur-visual" id="${v.ref}">${split(picture(v.ref),kicker(v.kind+' / '+v.model)+`<h3>${h(v.headline)}</h3><p>${h(v.note)}</p>`+refs([v.ref,'Original, author and licence'])+(v.ref==='photo5'?`<p>${project('alab','Read about the laboratory workflow')}</p>`:''))}</article>`).join(''))+
 section('films','Follow the work to its source','These links open the original publisher in a new tab. They load no video player or third-party thumbnail here. Check the host for captions, availability, consent and terms. The text below gives the context without requiring playback.',
 cards(media.videos.map(v=>{
  const s=label(v.ref),r=byId(v.case),location=place(r);
  return tile(r.stage+' / '+r.model,v.headline,`<strong>${h(location)}</strong><br>${h(v.note)}`,
    `<div class="ir-refs">${ref(v.ref,'Open original'+(v.duration?' · '+v.duration:''))}${project(r.id,'Written case')}</div>`+
    fine(h(s.publisher)+' · '+h(s.published||'Date unavailable')+' · '+h(s.access)),v.ref);
 }),2))+
 note('What we checked','We matched the host metadata or research supplement to the written project. The notes identify what to examine. We have not audited every frame, soundtrack, caption or player, or derived cycle times from edited footage. Dates refer to publication. '+download('media.csv','Download credits and links.'));
}
