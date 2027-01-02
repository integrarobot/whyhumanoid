/* Editorial exercises assembled from public observations. No private hospital files. */
import {data,go,jump,section,root,h,note,tile,cards,fine} from './kit.mjs';
import M from '../../assets/decision-research/core.js';
const {db,stories}=data('programmes');
const cases=[
 {id:'forth',name:'Forth Valley',label:'From approval to the next service',tag:'01 · Scotland',
  question:'Should the hospital extend access beyond the first two trained surgeons?',
  title:'Forth Valley · expanding colorectal and general surgery on Xi',
  comparator:'Existing local surgery, referral or travel by a local surgeon and patient to a trained service',
  measure:'Eligible patients treated locally, outcomes and waiting time by indication, staffed sessions and net cash per completed procedure.',
  proposal:'Test an additional operating list before expanding to another service. Reconcile who will staff it, the full recurring budget and actual outcomes from the first six weeks. The published plans do not establish later delivery.',
  holds:[3,5,9],
  evidence:[
   ['forth-choice','The board weighed local access against limited capacity elsewhere. Quantify avoidable travel and waits by indication.'],
   ['forth-patients','Positive accounts from two patients suggest what to measure. Compare all consecutive cases with equivalent local and referred patients.'],
   ['forth-list','Nineteen in six weeks averages 3.17 per week. Reaching 200 in a 52-week year would need 181 more over 46 weeks, about 3.93 a week. Check actual staffed weeks and specialty mix.'],
   ['forth-choice','Obtain written receiving capacity, transport and follow-up costs for each alternative. Confirm the continuing role of local conventional surgery.'],
   ['forth-money','Test the £2.6m capital plan and separate commissioning funds from recurring costs. Do not book all anticipated bed days as cash savings.'],
   ['forth-money','Seek the actual purchase and service schedules, decontamination scope and exclusions. Board approval alone does not price the signed offer.'],
   ['forth-delivery','Theatre 3 was selected for a dual-console Xi. Check decontamination flow and the staffing of a second concurrent service.'],
   ['forth-delivery','Installation by 31 March was reported. Obtain acceptance, version, maintenance and support records for the complete configuration.'],
   ['forth-governance','Two colorectal surgeons completed training according to the July account. Confirm supervising privileges, funded sessions and a succession plan before adding another service.'],
   ['forth-governance','Look for a multi-role rehearsal record and named escalation responsibilities. No completed rehearsal is inferred.'],
   ['forth-list','Separate hernia and bowel work. Retrieve the actual first list and its post-list review, cancellations and conversions.'],
   ['forth-reuse','No surgical equipment was to be decommissioned under action 125. Check actual avoided expenses, retained equipment costs and quarterly performance before expansion.']
  ]},
 {id:'valdecilla-sp',name:'Valdecilla SP',label:'From award to the first ten cases',tag:'02 · Spain',
  question:'Does the evidence support extending single-port surgery to another indication?',
  title:'Valdecilla · single-port colorectal programme and incremental capacity',
  comparator:'Existing X and Xi service and the locally appropriate non-robotic approach for comparable cases',
  measure:'Incremental cases, occupied theatre hours, total costs, complications and time to recovery for comparable patients.',
  proposal:'Reconcile technical receipt and the first case series. Ask for the eligible cohort by indication before extending the programme. A supplier obligation is not a hospital sign-off.',
  holds:[2,6,9],
  evidence:[
   ['val-sp-need','Identify which cases face a specific access limitation with the existing service and quantify that unmet need.'],
   ['val-sp-colorectal','Ten initial cases with a reported mean postoperative stay of two days support feasibility. Compare matched cases and include readmission and complications before claiming an improvement.'],
   ['val-sp-baseline','The 718 procedures in 2025 preceded this SP. Split the new service into transferred work and net additional capacity by staff and list.'],
   ['val-sp-award','The authority justified a technical route and received one offer. Compare the cost of the same pathway using existing equipment.'],
   ['val-sp-contract','Reconcile €2.3m plus €483,000 VAT with the capital authorisation. Obtain actual paid amounts and recurring instrument, staffing and service costs separately.'],
   ['val-sp-clock','Resolve the one-month and two-month wording in writing. Check the agreed start event, final delivery promise, signatories, and remedy for delay.'],
   ['val-sp-it','Obtain the engineer’s route, room and interface acceptance records. Identify which data actually pass to local systems or remote support.'],
   ['val-sp-test','The equipment was in testing in February. Obtain signed conformity, serial numbers, installed software, payment date and the effective warranty start.'],
   ['val-sp-training','At least two weeks per system, including one in person, was specified. Verify attendance, supervised experience and independent local permissions by role.'],
   ['val-sp-service','Confirm out-of-hours cover, restoration commitments, sterile backup and rehearsal of loss of availability. A response deadline is different from restoration.'],
   ['val-sp-colorectal','The clinical team describes the first ten cases. Check the dated first-list record and whether the same cases are counted in another service.'],
   ['val-sp-service','Identify who services the equipment after the change in distribution, compare response with downtime and review the cost per additional completed case.']
  ]},
 {id:'melilla',name:'Melilla',label:'When a start remains uncertain',tag:'03 · Spain',
  question:'Which record would establish that a funded system is in routine use?',
  title:'Melilla · reconciling procurement, commissioning and clinical activity',
  comparator:'Locally available conventional surgery and referral arrangements, to be documented',
  measure:'The first accepted system, first authorised case and sustained staffed activity, with dates and actual cash commitments.',
  proposal:'Reconstruct the timeline before attributing delay or approving further spending. Keep the alternative pathway available. The public record reviewed here does not settle the present operating state.',
  holds:[6,8,11],
  evidence:[
   ['melilla-award','Identify the original service gap and check how the eligible cohort changed while the new hospital was prepared.'],
   ['melilla-use','Obtain current outcomes and access for patients using the existing pathway. An account of a delay supplies no comparative result.'],
   ['melilla-management','Request staffed theatre and sterile-processing schedules for the intended service. The date the building opened is not a count of available sessions.'],
   ['melilla-award','Reconstruct the original comparison and confirm the current cost and capacity of referral and local alternatives.'],
   ['melilla-award','Reconcile the reported €2.1m offer with signed value, taxes, payments, service start, storage and consumable expiry. Do not infer idle cash expense from an award.'],
   ['melilla-award','Obtain the effective contract, change orders and signed timing trigger before testing the announced three-month execution period.'],
   ['melilla-management','Check room surveys and utilities, sterile services, interfaces, the engineering handover and the support route. Identify which items remain open.'],
   ['melilla-award','Request delivery, storage and technical acceptance records by serial number. Do not assign a cause to the gap before those dates are known.'],
   ['melilla-management','Obtain the active team, supervision roster and authority to start. Confirm whether any training has to be renewed.'],
   ['melilla-use','Check the site rehearsal and fallback pathway. No causal connection to a missing rehearsal is established.'],
   ['melilla-management','A December 2026 management account and subsequent union report described pending service. Obtain the dated first list or a more recent status record.'],
   ['melilla-use','Compare paid commitments, available weeks and results against the updated business case. Record correction, continued hold or exit separately.']
  ]}
];
export function boardExercises(gates){
 const readings={},files={};
 for(const c of cases){
  const story=stories.find(x=>x.id===c.id);
  if(!story||c.evidence.length!==gates.length)throw Error('Missing programme or stage');
  const items=c.evidence.map(([id,text],i)=>{
    const claim=db.claims.find(x=>x.id===id);
    if(!claim||!story.links.includes(id))throw Error('Missing observation '+id);
    const sources=claim.sourceIds.map(k=>db.sources.find(s=>s.id===k));
    readings[id]={id,title:claim.scope.task,urls:sources.map(s=>s.url),by:sources.map(s=>s.publisher)};
    return {stage:gates[i][0],sequence:i+1,question:gates[i][1],owner:gates[i][2],evidence:'['+id+'] '+claim.scope.task+' · '+claim.observedPeriod,
      notes:text,unresolved:c.holds.includes(i+1),reviewed:false,due:'',references:readings[id].urls};
  });
  const doc={version:M.reviewVersion,template:'hospital',scope:'Independent public-record exercise by whyhumanoid. This is neither a hospital record nor an approval.',asOf:db.asOf,
   context:{date:db.asOf,title:'Worked review · '+c.title,comparator:c.comparator,measure:c.measure,proposal:'Editorial exercise from public sources. '+c.proposal},items,budget:null,comparison:null};
  M.readReview(doc,'hospital',gates.map(x=>x[0]));files[c.id]=doc;
 }
 return {readings,files};
}
export function exampleSection(){
 return section('exercises','Try a decision with real records','These three editable exercises use dated public evidence. Each poses a different decision. The proposed roles, actions and three highlighted gaps per exercise are our assessment. No local review, deadline or approval is assumed.',
 cards(cases.map(c=>tile(c.tag,c.name,c.question,
   `<div class="ir-actions"><button type="button" class="ir-btn" data-example-board="${c.id}" hidden>Open worked review</button></div><div class="ir-refs">${jump('hospitals',c.label,'#history-'+c.id)}<a href="${root}data/board-${c.id}.json" download>Download file ↓</a></div>`)))+
 fine('Opening an exercise replaces the current review, budget and offers. Export your work first. Undo restores the previous entries. Nothing is transmitted. The gaps highlight questions for a reviewer. They do not prove that the hospital omitted a step.')+
 `<div class="ir-actions">${go('buying','Use the blank form','','#journey')}${go('costs','Estimate the cost')}${go('procurement','Find a comparable contract')}</div>`);
}
