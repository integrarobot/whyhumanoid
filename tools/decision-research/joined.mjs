import {section,table,rows,note,callouts,fine,refs,go,jump,dl} from './kit.mjs';
export function joinedWork(to,docs){
 return section('joined','Two robots, one operation','In an April 2026 account from Epworth Eastern in Melbourne, a respiratory physician and a thoracic surgeon used two devices to treat the same person in one visit. A separate account of a repeat biopsy at the same hospital describes another patient.',
 callouts([['1','Operation','The unit for a whole-pathway cost comparison.'],['2','Platform steps','Each has its own team, time and instruments.'],['3','Observations','Localisation, resection and the patient’s account.']])+
 table(['Part of the record','What Epworth reports','How to count it'],[
 [to('ep-mark','Ion · localisation'),'The respiratory team located and marked a 6 mm lung lesion.','One use of diagnostic resources. Include imaging and handover time.'],
 [to('ep-remove','da Vinci Xi · resection'),'The surgeon removed the marked lesion during the same operation.','One surgical step. Allocate the same room and anaesthesia once, using their actual duration.'],
 [to('ep-choice','Patient experience'),'The patient described feeling nervous and preferring a single operation.','One perspective on that operation. It adds no further procedure.']
 ])+docs('iozlink','iau0')+
 note('The comparison to commission','The hospital describes a second anaesthetic avoided. Compare with the real alternative available at the site, including patients who could already complete both steps in a single visit. Measure failed transitions, occupied room minutes, delayed lists and follow-up for everyone selected. The reported episode cannot price the difference.')+
 fine(`The evidence file links the three observations under <code>epworth-relay</code>. A step number labels work. An account adds evidence without creating a new step. At ${to('evkb-ion','Evangelisches Klinikum Bethel')} there is evidence of both services, without an identified joint operation. Leave those records separate. ${jump('method','Use this method for a factory cell','#workbench')}.`))+
 section('ion-programmes','What would sustain an Ion programme?','The platform adds a diagnostic service. A surgical purchasing model needs a new numerator, a referral pathway, imaging capacity, pathology, diagnostic follow-up and a budget for repeat tests.',
 rows([
 ['Rouen · France','Look beyond co-funding of the launch',`The first cases took place in June 2026. A foundation appeal sought €200,000 a year for three years after the service began. Its €3,500 illustration per patient is a fundraising example. Neither amount establishes procurement cost, reimbursement or cash received. ${to('rouen-gap','Inspect the funding record')}`,docs('ifr1','ifr3','ifr4')],
 ['Winterthur · Switzerland','Find the team that supported the first two cases',`The operator describes two cases with a visiting proctor from Zurich. A lung centre shared with another provider can have one operating site. Check access to oversight on later lists. ${to('ksw-proctor','Check the site and supervision')}`,docs('ide1')],
 ['Shanghai · China','Investigate the work before delivery',`An installation and two cases were reported for 6 September 2024. The institution also describes feasibility research from 2021. Its apparent zero-day interval is unsuitable as a default lead time. ${to('chest-first','Read the operator and partner accounts')}`,docs('icn3','icnf')],
 ['North Tees · England','Check the funding period and referring hospitals',`The funder says it part-funded the pilot. Three local chest physicians worked with a surgeon based elsewhere. Track the cost and time of both teams, the previous diagnostic route and travel. ${to('tees-mix','Inspect the staffing record')}`,docs('iuk1','inz')]
 ])+
 table(['Question','Published result','What the denominator means'],[
 [to('fjd-yield','Madrid · initial experience'),'9 of 10 · 90%','Patients receiving a diagnosis in the first ten. The hospital calls for a larger series.'],
 [to('ulsan-read','Ulsan · per patient'),'100 of 111 · 90.1%','Patients in a single-centre cohort with mobile cone-beam CT available. The protocol and sample differ from Madrid.'],
 [to('ulsan-read','Ulsan · per nodule'),'119 of 140 · 85.0%','Nodules in the same Korean series. This does not add another 140 patients.'],
 [to('ulsan-plan','Ulsan · planned enrolment'),'100 · estimate','Registry snapshot from February 2026. No posted registry results in the snapshot. The publisher reports a cohort of 111.']
 ],'Similar percentages do not establish similar performance.')+docs('isp0','ias4','ikrreg')+
 note('Check the patient consequences too',`The Korean paper reports pneumothorax in 4.5% and chest tube insertion in 2.7% of patients. Its integrated workflow and case selection matter. Compare the ${jump('outcomes','UK study with three different endpoints','#bronchoscopy')} before choosing a service measure. A diagnostic yield is distinct from sensitivity.`)+
 fine(`US milestones carry the same risk. ${to('hartford-ion','Hartford')} and ${to('desmoines-ion','Des Moines')} reported 1,000 procedures. ${to('hackensack-ion','Hackensack')} reported more than 1,000 patients. These totals have different time windows and units.`))+
 section('paediatrics','Why half the work went to one hospital','One paediatric surgery department reported 108 robotic operations at four Madrid hospitals from late June 2024 to its December 2026 report. This comparison concerns one service in a larger surgical programme.',
 table(['Site','Operations','Share','Fleet in the detailed breakdown'],[
 [to('q-paed-fjd','Fundación Jiménez Díaz'),'54','50.0%','Two Xi and one da Vinci 5'],
 [to('q-paed-rey','Rey Juan Carlos'),'34','31.5%','Two Xi and one da Vinci 5'],
 [to('q-paed-villalba','General de Villalba'),'12','11.1%','One system'],
 [to('q-paed-elena','Infanta Elena'),'8','7.4%','One system'],
 [to('q-paed','Network total'),'108','100%','Eight systems at publication']
 ],'Programme totals include the site counts. The fleet is a later snapshot.')+
 dl([
 ['Clinical resources','The lead links part of the concentration at Fundación Jiménez Díaz to its paediatric intensive care unit. Compare referral rules and complexity before treating a smaller subtotal as unused capacity.'],
 ['Equipment',`The release calls all eight systems Xi at the start. Later it explicitly identifies two da Vinci 5 systems, supported by the two hospitals’ announcements. The number of systems reconciles. ${to('q-models','Keep the model conflict visible')}.`],
 ['Readiness',`Both ${to('fjd-first','Fundación Jiménez Díaz')} and ${to('rey-xi','Rey Juan Carlos')} describe parallel use of two theatres after adding a second system in November 2024. Neither account assigns these paediatric operations to specific units. A third platform alone cannot establish staffing for three concurrent rooms.`],
 ['Outcomes','The operator reports no complications or conversions in the 108 procedures. Check definitions, surveillance period, missed events and case selection. The observation does not establish zero future risk.']
 ])+docs('esfjdnew','esfjd','esrjc4')+
 go('costs','Test staffed capacity','','#ir-calendar'));
}
