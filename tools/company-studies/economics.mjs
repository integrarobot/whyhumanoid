import trial from '../../assets/company-studies/trial.js';
import {h,cite,go,claim,url,csv,ref} from './optimus.mjs';
import {intro,jumpbar,section,rows,dl,fine,note,table,cards,tile} from '../decision-research/kit.mjs';
export const blankTrial=()=>csv([['Observation','Unit','Your value','Period, source and qualification'],...trial.fields.map(([,label,unit])=>[label,unit,'',''])]);
const worksheet=()=>`<form class="ot-trial" data-trial autocomplete="off" hidden>
<fieldset><legend>One period, one currency</legend><div class="ir-fields">${trial.fields.map(([id,label,unit])=>
 `<label>${h(label)} <span>${h(unit)}</span><input type="number" inputmode="${unit==='whole jobs'?'numeric':'decimal'}" min="0" max="1000000000000" step="${unit==='whole jobs'?'1':'any'}" name="${id}" required></label>`
).join('')}</div></fieldset><div class="ir-actions"><button type="submit" class="ir-btn">Calculate</button><button type="reset" class="ir-btn">Clear</button></div>
<output aria-live="polite" aria-atomic="true"></output></form>
<p class="ot-links"><a href="${url('buying')}trial.csv" download>Download the blank worksheet ↓</a> <a href="${url('tasks')}observations.csv" download>Task register ↓</a></p>`;
export function buying(){
 return intro('Optimus  /  Procurement','Would a trial make sense?',
 'As of 29 December 2026, the sources reviewed here do not establish a sales channel, an order price, an authorised integrator or a service commitment for a full-size Optimus. A factory can still decide which job merits a trial.')+
 jumpbar([['access','Availability'],['cost','Cost claims'],['trial','Trial design'],['handover','Site and support'],['markets','Markets'],['worksheet','Cost worksheet']])+
 section('access','What can you order?',
 'Ask for a dated offer naming the legal seller, the country, the revision, the included software, the acceptance test and the responsible service team.',
 dl([
 ['Tesla shop',claim('The Puerto Rico store entry checked on 29 December 2026 described the Factory Edition 2.5 as a 1:10 action figure. Its price, availability and points of articulation belong to a collectible.','figure')],
 ['Reservations',claim('Drive Tesla reported that Musk rejected a claim about orders opening in December. A reported denial of one date gives no confirmed launch date.','dateclaim')],
 ['Access model',claim('Asked about renting or selling at the November Baron conference, Musk tentatively favoured rental. The archive places the exchange at 30:23–30:48. The conversation gives neither a rate nor a contract. Ask about minimum terms, hours, permitted tasks and who bears downtime.','baronhost baron reservations')],
 ['Outside customers',claim('The October call put possible outside deliveries around the end of 2027. In December Musk suggested roughly a year for personal availability. He separately expected a useful robot at scale around Q4 2027, without assigning that estimate to one factory. These forecasts describe different events.','q3call fool agmvideo transcript textagm')]
 ] )+note('If a job needs a solution now','Ask for a comparable quote on the existing process and the simplest feasible alternative. Include a fixture or feeder, a fixed arm, a mobile base or a change to the work sequence. A mobile humanoid needs to justify the extra tasks or access it can provide.'))+
 section('cost','Which dollar figure belongs in a budget?',
 'None of these statements supplies a delivered and commissioned price for a particular site.',
 table(['When','Statement, US dollars','Interpretation'],[
 ['Sep 2022','Below $20,000. '+cite('ai22 ai22tx'),'Early estimate at AI Day. No dated quotation.'],
 ['Oct 2024','$20,000 to $30,000 in the longer run at scale. '+cite('wefilm wetx'),'A possible future purchase price, without country, terms or a delivery slot.'],
 ['Jan 2025','Production cost below $20,000 around a million units a year. '+cite('q424call q424tx'),'A conditional unit manufacturing cost. It depends on volume and excludes the buyer’s integration costs.'],
 ['Nov 2025','$20,000 cost of goods per unit at scale. '+cite('pilot'),'A company goal. No realised cost, selling price or gross margin follows.'],
 ['Nov 2026','Possible rental. '+cite('baronhost baron'),'No payment frequency, price, included maintenance or service availability established.']
 ],'What Tesla and its CEO discussed'))+
 section('trial','Define the pass condition before the demonstration',
 'Start with one repeatable job and one responsible operator. For a tray movement, agree the destination, orientation, damage limit, route and conditions for a successful handover.',
 rows([
 ['01 · Baseline','Observe the current job','Count attempts, accepted units, defects, waiting, changeovers, workload, labour and interruptions over comparable shifts. Include the cases the team finds awkward.'],
 ['02 · Alternatives','Give each supplier the same job','Compare the changes needed to the tray, fixture, route and handover. Record what moves between stations and what can stay fixed. Include the option of keeping the current method.'],
 ['03 · Controls','Specify who can intervene','Agree how to declare remote assistance and when to stop. Require an assessed trial plan from the supplier and site safety team before any physical trial. Keep supervision, fault recovery and autonomous actions distinct.'],
 ['04 · Acceptance','Count every scheduled run','Fix the revision and the acceptance rules. Keep failures in the denominator. Record every input by a person, the time lost and the first verified recovery. Compare shifts, parts and exceptions before expanding.']
 ])+fine(`For a mature fixed-arm comparison, see <a href="/companies/universal-robots/cnc/">CNC machine tending</a> and <a href="/companies/universal-robots/costs/">cell economics</a>. Their results apply to the installations studied.`))+
 section('handover','Who owns the job after delivery?','Use these requests in procurement. They describe the evidence a buyer needs, rather than services promised by Tesla.',
 cards([
 tile('Before signing','The complete offer','Identify the manufacturer, local entity, integrator and end user. Get separate prices for the robot, hands, charging, software, site work, training and service. Check cancellation if site acceptance fails.'),
 tile('Before shipment','The exact build','Record the serial numbers and hardware and software revisions tested at the supplier. Agree freight, access, unloading, battery handling, custody and who inspects for damage. Obtain the actual manuals.'),
 tile('Before operation','People and site','Assign a competent site team to review routes, people, floor conditions, dropped loads, charging and maintenance hazards. Require validation, documented training and sign-off on the actual configuration.'),
 tile('Before remote access','Data and supervision','Identify who can see or control the robot, from where and for which tasks. Agree retention of audio, video and logs, access rights, software changes, disconnection procedures and incident notification.'),
 tile('After acceptance','Support and spares','Ask who holds hands, cables, drives and batteries locally. Agree response and repair times, remote support hours, replacement equipment, exclusions, warranty and training for a second shift.'),
 tile('At the next revision','Repeat the checks','Compare incidents, assistance and cost per accepted job with the signed baseline. Agree when a new hand or software release triggers another assessment. Retain the option to stop the trial.')
 ],2))+
 section('markets','Can one pilot travel to another country?',
 'A demonstration in the United States says little about a service contract in another market. Confirm the local entity, operating language, legal classification and site-specific requirements with competent advisers.',
 dl([
 ['United States',claim('OSHA’s technical manual discusses industrial robot applications and risk assessments. Use it to frame the site questions and confirm which requirements cover the proposed work.','osha')],
 ['European Union',claim('The Commission describes the change from the Machinery Directive to Regulation 2023/1230 on 20 January 2027. Establish the date of market placement, intended use and any substantial modification before choosing the applicable process.','eu')],
 ['Great Britain',claim('HSE’s work equipment guidance covers suitability, training and inspection where safety depends on installation. Ask the employer and supplier to assign those duties explicitly.','hse')]
 ])+fine('These references do not establish product conformity or permission to operate at a site. See the <a href="/deployments/safety/">deployment safety guide</a>.'))+
 section('worksheet','What does one accepted job cost?',
 'Enter your measurements for a single period. Include local staff and remote support. Use one currency throughout. No Tesla price or performance is assumed. The calculation runs in your browser.',
 worksheet()+
 dl([
 ['Total cost','Multiply person-hours by the fully loaded rate. Add equipment, integration and other costs allocated to the same period. Count each cost once. Use a weighted average if rates differ.'],
 ['Accepted output','Divide accepted jobs by scheduled hours, including downtime. Within accepted jobs, record how many required help. The remaining jobs describe the log. They cannot establish general autonomy.'],
 ['Unit cost','Divide total cost by accepted jobs. With zero accepted jobs the cost per accepted unit is undefined. Include staff time on failed attempts in the numerator.'],
 ['Room for equipment','Multiply current cost per accepted job by trial acceptances, then deduct staff and other costs. This gives the maximum equipment and integration spend for the same period at cost parity. A negative result means the other costs already exceed the baseline.'],
 ['Before scaling','Match output quality and task mix. Allocate purchase, site work, capital costs, leases and end-of-life costs consistently. Test low utilisation, downtime and replacement parts separately. This trial calculation gives no lifetime return.']
 ]));
}

// USD millions as filed. Positive investing amounts below denote spending.
// FY uses the 10-K. The two nine-month rows use the same comparative 10-Q.
export const accounts=[
 ['FY 2025',94827,6411,14747,8527,'sec-k'],
 ['Jan–Sep 2025',69926,4628,10934,6134,'sec-q3'],
 ['Jan–Jun 2026',50623,4317,8634,8282,'sec-q2'],
 ['Jan–Sep 2026',78669,7078,14897,13014,'sec-q3']
];
// IDs belong to the cited Inline XBRL filing. The same number can appear
// with several contexts. Only the displayed periods and scopes are used here.
const filed=[
 ['2025-01-01','2025-12-31',1,154,178,402,405],
 ['2025-01-01','2025-09-30',35,139,171,452,454],
 ['2026-01-01','2026-06-30',1,138,170,459,461],
 ['2026-01-01','2026-09-30',1,138,170,451,453]
];
const concepts=['RevenueFromContractWithCustomerExcludingAssessedTax','ResearchAndDevelopmentExpense','NetCashProvidedByUsedInOperatingActivities','PaymentsToAcquirePropertyPlantAndEquipment'];
const fact=(doc,from,to,ctx,id,concept,value,member='')=>({
 context:'c-'+ctx,unit:'usd',scale:6,decimals:-6,
 doc,from,to,id:'f-'+id,concept:'us-gaap:'+concept,value,member,
 url:ref(doc).url+'#f-'+id
});
export const facts=[
 ...accounts.flatMap((row,i)=>concepts.map((c,k)=>fact(row[5],filed[i][0],filed[i][1],filed[i][2],filed[i][k+3],c,row[k+1]))),
 fact('sec-q3','2026-07-01','2026-09-30',33,136,concepts[0],28046),
 fact('sec-q3','2026-07-01','2026-09-30',33,168,concepts[1],2761),
 fact('sec-q3','2026-01-01','2026-09-30',357,1195,'Revenues',70241,'tsla:AutomotiveSegmentMember'),
 fact('sec-q3','2026-01-01','2026-09-30',361,1207,'Revenues',8428,'tsla:EnergyGenerationAndStorageSegmentMember')
];
// The issuer tags its total differently from its segment disclosures. Note 1
// provides a second check, with the two leasing lines kept explicit.
export const revenueNote=[
 [106,522,77191,'tsla:SalesAndServicesMember'],
 [19,526,1098,'tsla:AutomotiveLeasingMember'],
 [110,530,380,'tsla:EnergyGenerationAndStorageLeasingMember'],
 [1,534,78669,'']
].map(([ctx,id,value,product])=>({...fact('sec-q3','2026-01-01','2026-09-30',ctx,id,concepts[0],value),product}));
export const cells=[...facts,...revenueNote];
export const factCsv=()=>csv([['Issuer','Filing','Period start','Period end','Concept','Scope','Segment member','USD millions','Inline XBRL ID','SEC source','contextRef','unitRef','Scale','Decimals','Product or service member','Location'],
 ...cells.map((f,i)=>['Tesla, Inc.',ref(f.doc).title,f.from,f.to,f.concept,f.member?'Segment':f.product?'Product or service':'Consolidated',f.member,f.value,f.id,f.url,f.context,f.unit,f.scale,f.decimals,f.product||'',f.member?'Note 14':i>=facts.length?'Note 1':'Consolidated statements'])]);
const num=n=>n.toLocaleString('en-US');
const amount=(index,label='')=>{
 const f=cells[index];
 return `<a class="ot-amount" href="${h(f.url)}" rel="noopener noreferrer" title="${h(ref(f.doc).title+' · '+f.id)}" aria-label="${h(label+num(f.value)+(label?' million · ':' million US dollars · ')+ref(f.doc).title+' · '+f.id)}">${label}${num(f.value)}</a>`;
};
export const operatingResidual=r=>r[3]-r[4];
export const ratio=r=>(r[2]/r[1]*100).toFixed(1)+'%';
const headers=['Period','Revenue','R&D','R&D / revenue','Operating cash','Capital spend','Cash less spend'];
export const accountsCsv=()=>csv([['Entity',...headers,'Currency and scale','Source','Calculated fields'],...accounts.map(r=>[
 'Tesla, consolidated',r[0],r[1],r[2],ratio(r),r[3],r[4],operatingResidual(r), 'USD millions, except ratio',ref(r[5]).url,'R&D share and cash less capital spend'
])]);
export function investment(){
 const [,before,half,now]=accounts, q3=now.map((x,i)=>typeof x==='number'?x-half[i]:x);
 if(revenueNote.slice(0,3).reduce((sum,f)=>sum+f.value,0)!==revenueNote[3].value||revenueNote[3].value!==now[1]||revenueNote.some(f=>f.concept!==facts[12].concept))throw Error('Tesla leasing reconciliation failed');
 if(q3[1]!==facts[16].value || q3[2]!==facts[17].value || now[1]!==facts[18].value+facts[19].value)throw Error('Tesla filing reconciliation failed');
 const diff=i=>num(now[i]-before[i]);
 return intro('TSLA  /  Investment','What can an investor measure?',
 'Tesla publishes its consolidated accounts. It reports automotive and energy generation and storage as its two segments. Investors can track spending and the evidence of a product reaching customers. These accounts do not isolate an Optimus profit and loss statement. '+cite('sec-k sec-q3'))+
 jumpbar([['accounts','Financial record'],['award','Delivery definition'],['claims','Management expectations'],['model','Valuation inputs'],['monitor','Next filing']])+
 section('accounts','How much cash remains after capital spending?',
 'Compare the same nine months of each year. The full-year and half-year rows provide context and are not additive.',
 table(headers,accounts.map((r,i)=>[
   r[0]+' '+cite(r[5]),amount(i*4),amount(i*4+1),ratio(r),amount(i*4+2),amount(i*4+3),num(operatingResidual(r))
 ]),'Tesla consolidated · US$ millions except percentages')+
 fine(`Capital spend is cash paid for property and equipment excluding finance leases and net of sales, shown as a positive outflow. The R&D ratio and final column are whyhumanoid calculations. Follow a linked amount to its SEC filing. If the filing opens at the top, use the period and concept in the source file.`)+
 `<p class="ot-links"><a href="${url('investment')}accounts.csv" download>Download the figures ↓</a> <a href="${url('investment')}source-cells.csv" download>Check the ${cells.length} filing entries ↓</a></p>`+
 dl([
 ['Nine months',`Operating cash flow rose by $${diff(3)} million, while capital spending rose by $${diff(4)} million. The difference between the two cash-flow lines fell from $${num(operatingResidual(before))} million to $${num(operatingResidual(now))} million. It measures the whole company. ${cite('sec-q3')}`],
 ['Quarter check',`Deducting the first half from the first nine months gives Q3 revenue of ${amount(16,'$')} million, R&D of ${amount(17,'$')} million, operating cash of $${num(q3[3])} million and capital spending of $${num(q3[4])} million. The quarterly income statement confirms the first two figures. The cash amounts are differences between cumulative periods. ${cite('sec-q2 sec-q3')}`],
 ['Attribution',`Nine-month R&D rose by $${diff(2)} million. Tesla discusses Optimus alongside silicon, batteries, new vehicles, other technology and compensation. The filing supplies no programme allocation for this bridge. ${cite('sec-q3')}`],
 ['Revenue including leases',claim(`For January to September 2026, note 1 reports ${amount(20,'$')} million in sales and services, ${amount(21,'$')} million in automotive leasing and ${amount(22,'$')} million in energy leasing. Together they equal the ${amount(23,'$')} million shown as total revenue in the note and in the consolidated income statement.`,'sec-q3')],
 ['Segment check',claim(`Nine-month automotive revenue of ${amount(18,'$')} million and energy revenue of ${amount(19,'$')} million reconcile to $${num(now[1])} million. Note 14 has no separate Optimus revenue line. This does not establish a zero balance.`,'sec-q3')]
 ])+fine('The filing uses Revenue<wbr>From<wbr>Contract<wbr>With<wbr>Customer<wbr>Excluding<wbr>Assessed<wbr>Tax for the consolidated total (f-138) and the repeated total in note 1 (f-534). It uses Revenues for the two segments (f-1195 and f-1207). Both sums reconcile by amount and period. The export preserves the different tags, contexts and scopes, including both appearances of the same total.')+
 `<div class="ir-actions">${go('','See the TSLA chart','quote')}${go('','Read investment theses','theses')}</div>`)+
 section('award','The million in the compensation agreement',
 'A target for one year of factory output and a cumulative delivery test can carry the same number.',
 rows([
 ['Unit','What qualifies as a bot?',claim('Section III.B of the 2025 agreement covers physical products “with mobility using artificial intelligence” made by or for Tesla, including Optimus and qualifying successors. It excludes vehicles. The term is broader than any particular Optimus generation.','award')],
 ['Clock','When does counting begin?',claim('For bots, section III.B counts one million qualifying deliveries “from the Date of Grant”, 3 September 2025 in Part I. The vehicle count starts with the first vehicle delivery. The 2026 proxy repeats the milestone. Separate market-value and vesting conditions also matter.','award proxy26')],
 ['Transfer','What is delivery?',claim('For bots, section III.B (i) and (iii) cover the first transfer of control “to a third party” or a similar recognition measure consistent with Tesla’s financial reporting. The agreement also has a specific rule for Tesla vehicles entering Robotaxi service. A machine built for internal training alone does not demonstrate a qualifying bot delivery.','award')],
 ['Accounts','What do the accounts say?',claim('In note 9 of its September 2026 10-Q, Tesla identified the 20 million vehicle milestone as probable for expense recognition. The separate one million bot target remains a goal in the materials reviewed. Neither the award nor the accounting estimate constitutes a shipment report.','sec-q3 proxy26')]
 ]))+
 section('claims','Revisit an expectation when a new one appears',
 'Keep each forecast with the speaker, date and test that would resolve it.',
 cards([
 tile('January 2025','First outside deliveries',claim('On the FY 2024 call, Musk tentatively pointed to the second half of 2026. By October 2026 he was discussing the end of 2027. Evidence of a customer accepting a unit would carry more weight than either estimate.','q424call q424tx q3call fool')),
 tile('December 2026','The long-run revenue mix',claim('At about 33:33 in the annual meeting, Musk gave a rough long-term estimate. Both transcripts record “Optimus is probably 80% of Tesla’s revenue”. He separately expected Optimus to account for most of Tesla’s value. He gave no target year. The estimate stays outside the financial table.','agmvideo transcript textagm')),
 tile('December 2026','A vote is a different record',claim('The December 8-K records the shareholder meeting and the votes. It does not validate production, hands, deliveries or the CEO’s long-run estimates.','events'))
 ]))+
 section('model','What would support a valuation?',
 'First identify the commercial contract. A sale and a rental distribute cash, service obligations and asset risk differently.',
 dl([
 ['Unit sale','Start with outside units accepted on contractual terms and realised net price. Obtain the actual cost of components, assembly, scrap, warranty, distribution and service. Separate an order from recognised revenue.'],
 ['Rental','Start with the average billable fleet, contracted rate, utilisation and credits for downtime. Include financing, depreciation, remote labour, repairs, parts, insurance and collection at the end of the term.'],
 ['Internal use','Measure avoided cash costs or the contribution from additional good output against the real alternative. Do not book a sale to an external party for redeploying a machine inside the same group.'],
 ['Capital and risk','Track line investment, inventories, customer deposits, support obligations, working capital and capital tied up in any retained fleet. Keep the hardware revision and delivery cohort with each estimate.']
 ])+note('Where the model stops','With no independently verified customer price, delivered volume, recurring billings or unit margin in this review, a separate per-share value would depend on assumed economics. The cash table shows Tesla’s funding context only.'))+
 section('monitor','What would change the assessment?',
 'Check the next manufacturing table against customer records and financial recognition.',
 table(['If you see','Check before changing a forecast'],[
 ['A higher line target','Accepted output per week over a stated period, yields and installed bottlenecks.'],
 ['A shipment or lease announcement','Named customer, delivered configuration, acceptance terms, cancellation rights and billing start.'],
 ['A claim of lower labour cost','Paid assistance, baseline utilisation, replacement parts and rejected work by shift.'],
 ['A segment or expense disclosure','Whether the scope is Optimus, robotics, an AI portfolio or the whole group. Reconcile to reported totals.']
 ],'Next evidence to seek')+
 `<div class="ir-actions">${go('manufacturing','Inspect the manufacturing record')}${go('buying','Evaluate customer economics')}${go('sources','Open the source register')}</div>`);
}
