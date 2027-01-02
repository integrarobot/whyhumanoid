import hospitalText from '../../assets/decision-research/field.js';
import {traceReview} from './case-links.mjs';
import {joinedWork} from './joined.mjs';
import {siteProfiles,profilesHeader,profilesRow,useFilter,profilePath} from './facilities.mjs';
import {compactIndex,registerContracts,contractsPage} from './contracts.mjs';
import {transferView,payments,fields as transferFields,asCsv} from './transfer-view.mjs';
import {validate} from './model.mjs';
import {data as snapshot} from './kit.mjs';
import {root,graph,kicker,rows,detail,section,jumpbar,table,callouts,fine,refs,h,fmt,source,url,jump,note,cards,tile,search,go,dl} from './kit.mjs';
const {db,stats:st,additionalSources,liverActivity,liverCash,toda,komagome,fukuyamaQuarterly,ukPrices,priceReference,directories,trials,criteria,findings,stories}=snapshot('programmes');
const errors=validate(db);
if(errors.length)throw Error('Study schema: '+errors.join(', '));
const register=Object.fromEntries([...db.sources,...additionalSources].map(s=>[s.id,s]));
const sources=Object.fromEntries([...db.sources,...additionalSources].map(s=>[s.id,s.url]));
export const evidenceFiles=new Map();
const write=(k,s)=>{
 if(!k.startsWith('data/')||evidenceFiles.has(k)||typeof s!=='string')throw Error('Unexpected dataset '+k);
 evidenceFiles.set(root.slice(1)+k,s);
};
const csvCell=v=>{const s=String(v??'');return '"'+(typeof v==='string'&&/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'};
const csv=(head,r)=>'\ufeff'+[head,...r].map(l=>l.map(csvCell).join(',')).join('\n')+'\n';
import {registerLocal} from './markets.mjs';
registerLocal(write,csv);
import {ledger,outlook} from './outlook.mjs';
write('data/annual-outlook.csv',csv(['January release','Target year','Initial growth low %','Initial growth high %','Next January estimate %','Growth from annual counts %','Comparison','Source','Next estimate source','Withdrawal if any','Outcome filing','Previous year','Preliminary revenue USD m','Precision USD m','Reported revenue USD m','Previous annual filing'],ledger.map((r,i)=>[r.day,r.yr,...r.initial,r.reported,r.calculated,r.comparison,r.ref,r.next,r.yr===2020?outlook.withdrawn:'',ledger[i+1]?.priorYearRevenue.filing,r.yr-1,r.priorYearRevenue.est,r.priorYearRevenue.precision,r.priorYearRevenue.sales,r.priorYearRevenue.filing])));
write('data/outlook-updates.csv',csv(['Release','da Vinci growth low %','da Vinci growth high %','Adj. gross margin low %','Adj. gross margin high %','Adj. cost growth low %','Adj. cost growth high %','Tariff impact / sales %','Tariff impact tolerance pp','Release URL','Note'],outlook.updates.map(r=>[...r,r[7]===null?'Excludes new tariffs':r[0]==='2026-10-20'?'Excludes recognised refunds':'See release for assumptions'])));
import {received,referenceJoin,noticesData} from './surveillance.mjs';
import {ref} from './kit.mjs';
const mdrQuery=['all','malfunction','injury','death','other'].map(k=>noticesData.queries[k]);
write('data/fda-months.csv',csv(['Receipt month','Reports','Malfunction','Injury','Death','Other','Blank (residual)','Data update','Scope','All dates','Malfunction dates','Injury dates','Death dates','Other dates','FDA limitations'],
 received.filter(r=>r[0]>='2009').map(([mo,t,o,i,d,m,b])=>[mo,t,m,i,d,o,b,noticesData.sourceUpdate,'Intuitive Surgical manufacturer phrase. Reports only. No causal inference or rate.',...mdrQuery,ref.mdmaude])));
write('data/instrument-field-actions.csv',csv(['Reference','US device identifier (text)','US device name','Swiss grip appendix, Sep 2026','US grip record','US grip source','US pitch record','US pitch source','US catalogue pages','Swiss appendix source','Limitation'],referenceJoin.map(r=>[...r,ref.mdexp,'Check local notice, model, date, revision and lot. A missing match does not establish safety.'])));
const measures=Object.entries(findings).flatMap(([id,v])=>v.results.map((r,j)=>[id,j+1,...r]));
const measurements=measures.reduce((a,r)=>a+r.at(-1).length,0);
const events=Object.entries(findings).flatMap(([id,v])=>v.safety.map(r=>[id,v.posted,v.date,v.period,...r,'https://clinicaltrials.gov/study/'+id+'?tab=results']));
const byId=Object.fromEntries(db.claims.map(c=>[c.id,c]));
for(const {links,id,market} of stories){
 if(links.length<2||new Set(links).size!==links.length||links.some(i=>byId[i]?.scope.country!==market))throw Error('Programme scope '+id);
}
if(new Set(stories.map(s=>s.id)).size!==stories.length)throw Error('Programme IDs');
const references=new Set(stories.flatMap(s=>s.links));
st.programmeHistories=stories.length;st.linkedObservations=references.size;
write('data/programme-histories.csv',csv(['ID','Market','Programme or comparison','Topic','Question','Interpretation','Reading order','Observation'],stories.flatMap(s=>s.links.map((id,i)=>[s.id,s.market,s.title,s.topic,s.question,s.lesson,i+1,id]))));
st.teachingHospitalRecords=payments.length;st.cmsCertificationNumbers=new Set(payments.map(p=>p[6])).size;
const facilities=siteProfiles(db.claims);
const traces=traceReview(db);
write('data/record-links.csv',csv(traces.header,traces.rows));
if(facilities.length!==st.facilities)throw Error('Site name and market counts differ');
const withUse=facilities.filter(s=>s.signals.includes(useFilter));
const withIon=facilities.filter(s=>s.signals.includes('Ion · Clinical use'));
const withBoth=withIon.filter(s=>s.signals.includes(useFilter));
const withSeries=facilities.filter(s=>s.signals.includes('da Vinci · Repeat use or expansion'));
write('data/facilities.csv',csv(profilesHeader,facilities.map(profilesRow)));
export const hospitalStudy={db,st,facilities,profilesHeader,directories,trials,criteria,findings,stories,payments,transferFields};
const groupName=new Map();
for(const p of payments){
 if(!groupName.has(p[6]))groupName.set(p[6],[]);
 groupName.get(p[6]).push(p);
}
registerContracts(write,csv);
export const catalogueIndex=[
 ...compactIndex,
 ...facilities.map(g=>['Hospital profiles',g.facility,g.country+' · '+g.claims.length+' site record'+(g.claims.length===1?'':'s'),profilePath(g),[...g.devices,...g.signals,...g.claims.map(id=>byId[id].scope.task)].join(' ')]),
 ...stories.map(s=>['Programme histories',s.title,s.market+' · '+s.question,'hospitals#history-'+s.id,[s.topic,s.lesson,...s.links.map(i=>byId[i].scope.entity)].join(' ')]),
 ...db.claims.map(x=>['Hospital observations',x.scope.entity+' · '+x.scope.task,[x.scope.country,x.observedPeriod,x.stage,x.scope.level].join(' · '),'hospitals#record-'+x.id,[x.kind,x.status,x.scope.product,x.scope.version,x.assertion,x.limitations,...x.sourceIds.map(id=>register[id].publisher)].join(' ')]),
 ...trials.map(r=>['Clinical registries',r[1],[r[0],r[2],r[3],r[10]?'Results posted':'No posted results'].join(' · '),'hospitals#lookup=trials&q='+r[0],[r[12],r[14]].flat(3).join(' ')]),
 ...directories.map(([c,n,p,l,u,t,f])=>['Directory leads',n,[c,p,l,t].filter(Boolean).join(' · '),'hospitals#lookup=leads&q='+encodeURIComponent(n),f]),
 ...Array.from(groupName,([k,rs])=>['US transfers',rs[0][7],[rs[0][8],rs[0][9],'CCN '+k,rs.length+' disclosed records'].join(' · '),'hospitals#lookup=transfers&q=%23'+k,[...new Set(rs.map(r=>r[7]))].join(' ')+' CMS Open Payments teaching hospital'])
];
write('data/hospital-transfers.csv',csv(transferFields,payments.map(asCsv)));
if(Object.keys(findings).length!==trials.filter(t=>t[10]).length||trials.some(t=>t[10]&&findings[t[0]]?.date!==t[6]))throw Error('Study snapshot and posted results differ');
write('data/study-measures.csv',csv(['Study','Sequence','Type','Measure','Time frame','Unit','Parameter','Dispersion','Reporting status','Group','Denominators and units','Class','Category','Value','Lower limit','Upper limit','Spread','Comment','First posted','Last update','Source'],measures.flatMap(m=>(m.at(-1).length?m.at(-1):[[]]).map(r=>[...m.slice(0,-1),r[0],r[1]?.map(([k,v])=>v+' '+k).join(' | '),...Array.from({length:7},(_,i)=>r[2+i]),findings[m[0]].posted,findings[m[0]].date,'https://clinicaltrials.gov/study/'+m[0]+'?tab=results']))));
write('data/study-events.csv',csv(['Study','Results first posted','Last update','Time frame','Group','Deaths','Death denominator','People with serious events','Serious events denominator','People with other events','Other events denominator','Source'],events));
const dates=Object.fromEntries(db.claims.map(c=>[c.id,c.observedPeriod]));
write('data/hospital-evidence.json',JSON.stringify(db,null,2)+'\n');
write('data/hospital-records.csv',csv(['ID','Market','Organisation','Scope','Platform','Version','Stage','Evidence','Period','Task','Claim','Status','Limits','Next record','Sources','Episode','Shared unit','Step','Step or account'],db.claims.map(c=>[c.id,c.scope.country,c.scope.entity,c.scope.level,c.scope.product,c.scope.version,c.stage,c.kind,c.observedPeriod,c.scope.task,c.assertion,c.status,c.limitations,c.nextEvidence,c.sourceIds.map(s=>register[s].url).join(' | '),c.episode?.id,c.episode?.unit,c.episode?.step,c.episode?.label])));
write('data/hospital-metrics.csv',csv(['Claim','Organisation','Measure','Value','Unit','Numerator','Denominator','Period','Currency','Tax','Scope','Sources'],db.claims.flatMap(c=>c.metrics.map(m=>[c.id,c.scope.entity,...Object.values(m),c.sourceIds.map(s=>register[s].url).join(' | ')]))));
write('data/directory-leads.csv',csv(['Market','Facility as listed','Area','Publisher','URL','Evidence','Platform'],directories));
write('data/study-register.json',JSON.stringify({asOf:db.asOf,criteria,fields:['NCT','briefTitle','systemMention','overallStatus','start','completion','lastUpdatePosted','type','participants','countBasis','resultsPosted','whyStopped','primaryOutcomesUpToThree','firstPosted','locations'],locationFields:['country','city','facility','status'],records:trials})+'\n');
write('data/field-coverage.json',JSON.stringify(st,null,2)+'\n');
const docs=(...keys)=>refs(...keys.map(k=>[sources[k],register[k]?.publisher+(register[k]?.published?' · '+register[k].published:'')]));
const link=(f,n)=>`<a href="${root}data/${f}" download>${h(n)} ↓</a>`;
const to=(id,txt)=>`<a href="#record-${id}" data-claim="${id}">${h(txt)} ↗</a>`;
const tool=(key,label,name,opts,body='')=>search(key,label,name,opts,'<button class="ir-btn" data-download type="button">Export CSV</button>')+body+`<div data-show="${key}"></div><div class="ir-pages" data-nav="${key}" hidden></div>`;
const pounds=x=>typeof x==='number'?'£'+x.toLocaleString('en-GB'):x;
write('data/uk-price-examples.csv',csv(['Organisation','Reported platform','Year in use','Purchase GBP','Maintenance per year GBP or qualifier','Tax basis','Reported by','Reply cutoff','Source'],ukPrices.map(([n,v,y,a,b,tax='Net'])=>[n,'da Vinci '+v,y,a,b,tax,'Accu FOI survey, original response pending','2026-11-12',priceReference])));
export const hospitalEvidence=()=>jumpbar([['facilities','Find a hospital'],['traces','Purchase to use'],['forth','Board minutes'],['case','Two hospitals in Kent'],['test','Test the forecast'],['paid','Actual expenditure'],['prices','Reported prices'],['valdecilla','Signed purchase'],['fukuyama','Volume economics'],['switch','Platform shift'],['joined','Combined operations'],['ion-programmes','Ion programmes'],['paediatrics','Shared teams'],['histories','Programme histories'],['contrasts','Alternative paths'],['field','Search cases'],['directory','Other hospitals'],['payments','Hospital transfers'],['trials','Clinical studies'],['reported','Study results'],['survey','UK survey'],['definitions','Method']])+
 callouts([[st.assertions,'Reviewed observations',st.sources+' distinct source records · '+st.countries+' markets'],[st.facilities,'Site names','Across all stages, including proposals and comparators'],[st.leads,'Directory entries',st.markets+' markets, including some of the same sites']])+
 fine('Research snapshot · 29 December 2026. A hospital can appear more than once. We count source-backed observations separately from directory entries and research locations. The public installation figures cannot supply missing site names.')+
 `<div class="ir-actions">${go('hospitals','Find a hospital','primary','#facilities')}${go('hospitals','Explore programme histories','','#histories')}${go('hospitals','Search all observations','','#field')}${go('procurement','Search tenders and awards')}${go('hospitals','Find a trial site','','#trials')}</div>`+
 section('facilities','Which hospitals have used da Vinci or Ion?',`${withUse.length} of the ${st.facilities} site names have a record of clinical use on da Vinci. Of these, ${withSeries.length} include repeat activity or expansion. We found ${withIon.length} sites with reported use of Ion. The two sets share ${withBoth.length} site names. These counts describe the evidence found, including historical programmes and undated service pages. Current availability needs a fresh check.`,
 tool('facilities','Hospital, activity or system','Waterford, sterilisation, Ion…',['Market','Evidence on the same platform','Depth'],`<div class="ir-site-focus" id="site-focus"></div>`)+
 `<div class="ir-cross">${jump('media','Hospital photographs','#reports')}${link('facilities.csv','All site profiles')}${link('hospital-records.csv','Underlying observations')}${go('hospitals','Network and other evidence','','#field')}</div>`+
 detail('Method','What is counted as a hospital profile?',dl([
 ['Identity','One exact facility name in one market. A renamed hospital may appear twice. Campuses may share a name. The key is the first linked observation, retained as the file grows. Networks, contracts, studies, directories and payment rows stay in their own registers.'],
 ['Clinical use','At least one site observation coded as first use, use reported, repeat use or scale for the named family. A da Vinci procedure never establishes use of a different version in that hospital. A multi-platform total cannot pass this test.'],
 ['Availability','A gap means we have no observation at that step. A launch story can coexist with a later suspension. Delivery, acceptance, technical training and availability to patients have different owners. No profiles here certify current status.'],
 ['Filters','Evidence labels combine a platform with a milestone on one observation. Search terms can occur across the profile. A source may supply several reports. Multiple sources may repeat the same account.']
 ])),'Site records  /  One name per market')+
 traces.view()+
 section('forth','What did the board ask before saying yes?','Forth Valley Royal Hospital, Scotland. The meeting minutes, action log and follow-up show how a board evaluated alternatives and tracked delivery. Its published questions go beyond a supplier’s presentation.',
 callouts([['£2.60m','Capital estimate','Platform and local decontamination upgrades.'],['£0.60m','Recurring cost','Approximate annual net addition in the business case.'],['19','Patients in six weeks','Operator report of 15 July 2026.']])+
 rows([
 ['24 February 2026','Could another hospital do the work?','The status quo meant no local robotic option for colorectal patients. The board considered referring patients elsewhere or sending the surgeon too. Other centres lacked capacity. The travelling team also had a cost. Local purchase was the fourth option.',docs('fvplan','fvboardsrc')],
 ['Decision','Who will maintain the skills?','Members asked about training costs, lead time at the Golden Jubilee, succession and operating experience per surgeon. They limited initial access to concentrate experience. The board approved the acquisition subject to removing staffing implications from the business case. A one-post reduction had been questioned. Exclude that saving unless subsequently authorised.'],
 ['Control','When would the forecast be checked?','The minutes describe input through a committee, a board seminar and written comments. The plan was fortnightly financial monitoring and quarterly performance reviews. Request the actual returns, with cancellations, eligible referrals and outcomes by procedure.'],
 ['26–31 March','Was a system available on time?','The hospital announced delivery on 26 March. Board papers later confirmed a dual-console Xi in theatre 3 and the 31 March installation milestone. The first operations came later.',docs('fvdel')],
 ['28 April','What can we sell?','Members wanted to know what would happen to the old surgical equipment. The response to action 125 states that none would be decommissioned as a result. There is no sale receipt to assume.'],
 ['15 July','What was the first work?','The hospital described hernia repairs followed by bowel resection. Two colorectal surgeons had received detailed training. The plan called for about 200, 350 and 400 procedures in successive years. Local reporting used the same early figures.',docs('fvuse','fvreport')]
 ])+
 detail('Finance','Why two figures of £500,000 cannot be added',table(['Item','Amount','Treatment in a local model'],[
 ['Estimated capital','£2,600,000','£2.5m national and £100,000 local funding. The equipment line in a separate survey has a narrower scope.'],
 ['Running expenditure','≈ £600,000','Net additional annual expenditure as presented. Obtain the schedule of included efficiencies.'],
 ['2026/27 support','£500,000','Confirmed first-year support for running costs, explicitly non-recurring. The next years belong in the regional plan.'],
 ['Cost avoidance','£500,000','Annual forecast at maturity, when the estimate was 605 bed days released. Check for overlap with net expenditure. Bed days do not automatically release cash.']
 ],'February board minutes, item 9, PDF pages 11–13')+
 fine('If a full £600,000 applied in year one, £500,000 of support would leave £100,000 before any other funding. A partial operating year changes that arithmetic. The published figures cannot establish a recurring net saving or deficit after efficiencies.'))+
 note('The next test','A straight-line calculation gives 19 ÷ 6 × 52 ≈ 165 procedures. Reaching 200 over 52 weeks would require 181 more in 46 weeks, or 3.93 a week compared with 3.17 early on. These are illustrative rates. The release gives neither a complete year nor an agreed 52-week operating calendar.')+
 `<div class="ir-cross">${to('forth-money','Read the financial terms')}${to('forth-reuse','Follow the disposal question')}${to('forth-list','Check actual cases')}${to('forth-patients','Read the patients’ experience')}${jump('costs','Test a weekly schedule','#calculator')}</div>`,'Board decision  /  Scotland')+
 section('case','How two hospitals shared a new service','Maidstone and Tunbridge Wells NHS Trust, England. The first clinical list at a second hospital looked quick because another team in the trust was already operating and training.',
 rows([
 ['Decision','Start with capacity','Most of the target procedures were already being done by another route. The team expected faster recovery to release beds for more short-stay surgery. It also considered recruitment, training and retaining patients locally. The financial case depends on turning released capacity into additional work.',docs('board')],
 ['Commercial terms','Two Xi systems, three ways to pay','A purchase, a capitalised lease and a variable fee were modelled. The proposed seven-year per-use price spread system, service and interest over agreed volume, billed quarterly, with no minimum in the proposal. Intuitive retained the right to end the arrangement at any time. The paper favoured a lease if capital became available.',to('mtw-board','Read the procurement limits')],
 ['Before delivery','Size a whole sterile cycle','The plan allowed about £90,000 for prioritised works and £25,000 for servers and licences. Normal external decontamination took 24 hours. Some items needed a different process estimated at £109.84 versus £30–60. A hospital operating again the next morning needs the right number of ready sets, a fallback path and the actual billing unit.',to('mtw-decon','Check the processing assumptions')],
 ['Before a patient','Train a team on its own equipment','The plan described a supplier-funded tutor, 30 simulation hours per consultant after delivery and three staggered in-service days covering the theatre, fault response, positioning and roles. Device education is one input to local assessment, privileges and release.',to('mtw-training','Review the local plan')],
 ['September 2024','The first Xi reaches Maidstone','The trust reports delivery in September. By its announcement of a second launch it reported over 150 patients already treated at Maidstone. The interval between delivery, acceptance and first patient requires separate records.',docs('mtfirst')],
 ['4 April 2025','A first list at Tunbridge Wells','The trust describes a right hemicolectomy just days after delivery. Experience built at the first hospital matters when judging how long a new programme might take elsewhere.',to('mtw-2','Read the first-use record')],
 ['30 July 2025','More specialties join','The trust described a first robotic hysterectomy in the relevant programme and more than 340 patients treated across the service. This is a count of people at a different cut-off from the later surgical milestone.',docs('mtgyn')],
 ['28 August 2026','Over 1,000 operations','The trust later reported more than a thousand operations in under two years. This establishes sustained use across the programme. It leaves the signed financing route, utilisation of each system, additional procedures relative to baseline and actual margin unresolved.',docs('mt1000')]
 ])+
 note('The next document to ask for','Request the signed financial schedule and reconcile actual operating lists, bed days reused, income received and additional staffing with the business case. The July 2024 board book was available as indexed text. Its original PDF later returned 404. See ID935, internal pages 1–2 and 14–18. The milestones come from subsequent trust releases.'),
 '01  /  A programme over time')+
 section('test','Would the business case still work?','The trust’s projection compares changes against 2023/24. Each unit spans 84 months. Staggered starts cover eight fiscal years from 2024/25 to 2031/32. The figures below are undiscounted changes in income and expenditure, in £ thousands.',
 table(['Item · £000','Capital purchase','Pay per case','Capitalised lease'],[
 ['Projected income','22,842','22,842','22,842'],['Projected expenditure','17,803','21,730','17,227'],['Projected surplus','5,039','1,112','5,615'],
 ['Capital expenditure shown separately','4,230','377','377'],['Lease asset line','None','2,954','2,954']
 ],'MTW · two systems · figures as presented in the board papers','numeric')+
 fine('Costs as presented include VAT. The paper treats £180,000 for initial stock as a cash timing item for the two lease-based routes. The model already expenses supplies as consumed. Avoid adding capital and stock to the income statement a second time.')+
 note('Why the apparent £4.503m advantage needs review','The authors flag a possible double count in their proposed accounting for variable use payments and the revaluation of a right-of-use asset. They expected to revisit it after contract finalisation. The gap between the two forecast surpluses cannot be read as cash saved.')+
 `<div class="ir-result" id="mtw-lab"><h3>Stress the lease forecast</h3><p>Change the proportion of forecast income actually earned. The plan assumes private work fits existing sessions and includes no additional payroll for it.</p><div class="ir-fields">
 <label>Extra short-stay income retained (%)<input type="number" min="0" max="100" step="any" value="100" id="mtw-ss"></label>
 <label>Private income retained (%)<input type="number" min="0" max="100" step="any" value="100" id="mtw-private"></label>
 <label>Extra costs, net of savings (£000)<input type="number" min="-17227" max="100000" step="any" value="0" id="mtw-cost"></label>
 </div><div class="ir-actions"><button type="button" class="ir-btn" id="mtw-baseline">Board assumptions</button><button type="button" class="ir-btn" id="mtw-half">Half of added short stays</button><button type="button" class="ir-btn" id="mtw-none">No extra short stays</button></div><div id="mtw-impact" role="status"></div></div>`+
 fine('Start at £5.615m. Subtract the unearned shares of £11.019m of additional short-stay income and £4.464m of private income, then subtract net extra costs. Other items remain fixed unless entered. Enter a negative cost only for substantiated savings. This conservative sensitivity cannot predict staffing, marginal costs or actual cash. Figures use rounded source totals.')+
 docs('board')+`<div class="ir-actions">${go('costs','Model your local cash payments')}${to('mtw-finance','Audit the input figures')}</div>`,'02  /  Where the surplus comes from')+
 section('paid','Five years of spending after the purchase','Liverpool Heart and Chest Hospital NHS Foundation Trust. One disclosure provides actual outlays, clinical activity and staffing. The hospital lists a da Vinci X and a simulator purchased in November 2017.',
 callouts([['£1.50m','Reported purchase','Question 11. The scope of the simulator price is unclear.'],['£1.56m','Supplies and service','Five financial years only. More than the stated acquisition cost.'],['3 of 23','Consultants using robotics','Two in cardiac and one in thoracic surgery at the time of the reply.']])+
 table(['Financial year','Consumables','Maintenance','Combined'],[...liverCash.map(([y,c,m])=>[y,...[c,m,c+m].map(n=>'£'+n.toLocaleString('en-GB'))]),['Five years','£976,390','£582,000','£1,558,390']],'Reported spending in pounds · questions 12 and 13','numeric')+
 table(['Year reported','Cardiac','Thoracic','Combined'],[...liverActivity.map(([y,c,t])=>[y,c,t,c+t]),['Five years',107,174,281]],'Completed robotic procedures · question 8 · partial 2024 excluded','numeric')+
 fine('The figures above use only the completed years. Cardiac and thoracic procedures listed for 2024 came from a reply dated June. No emergency procedures were reported. The trust gives no denominator for all eligible patients.')+
 note('Why there is no cost per operation here','The financial years and the single-year activity labels cannot safely be aligned. Stock purchases can precede their use. Ask for monthly operating logs and inventory movements, determine which services are included and add personnel, facilities, training and the cost of the alternative. The two spending lines are not the full lifecycle.')+
 docs('foidisc')+
 `<div class="ir-cross">${to('liverpool-buy','Purchase')}${to('liverpool-use','Activity')}${to('liverpool-cost','Cash outlays')}${to('eastkent-care','A different service contract')}</div>`,'Actuals  /  Liverpool')+
 section('prices','What NHS organisations reported paying','UK freedom-of-information responses compiled by Accu as of 12 November 2026. These 14 da Vinci examples are secondary reports. Use them to request a like-for-like quote. They are outside the count of verified primary contracts.',
 table(['Organisation','System','In use','Purchase','Maintenance per year','VAT'],ukPrices.map(([n,v,y,a,b,t])=>[h(n),'da Vinci '+v,y,pounds(a),pounds(b),t==='Gross'?'Included':'Excluded']),'Prices in pounds sterling · year in use can differ from contract date')+
 fine('The publisher excluded rentals, leases and bundled maintenance from this price table. Forty-two organisations withheld some or all costs. The table cannot establish current offer prices or explain differences in accessories or capital works. Terms like “starts 2027/28” do not indicate a zero price.')+
 docs('gbbr')+
 rows([
 ['Forth Valley','£1,716,500 and £2.6m','The secondary table gives the equipment price. The earlier capital case included local decontamination upgrades. The difference of £883,500 cannot be assigned to building work without a reconciliation.',docs('fvboardsrc')],
 ['Rotherham','£2.6m and £2.7m','The survey names an Xi. The trust states its investment but does not name the model in the release. Match the invoices and asset numbers before treating this as a price difference.',docs('rothtrust')],
 ['Basingstoke','Charitable funding leaves a service question','Accu separately gives £262,800 per year for maintenance on the 5. The trust confirms purchase through fundraising. Recover the service contract to check coverage and VAT.',docs('gbha')]
 ])+
 `<div class="ir-cross">${link('uk-price-examples.csv','Download these observations')}${to('dg-first','Dumfries first use')}${to('basingstoke-service','Annual service source')}${jump('hospitals','Survey scope','#survey')}</div>`,'Benchmarks  /  United Kingdom')+
 section('valdecilla','What the hospital bought for €2.78 million','Hospital Universitario Marqués de Valdecilla, Santander, Spain. Follow da Vinci SP procurement HV 2025/4/0044 from a clinical request to a surgeon’s account of ten cases. The signed acceptance and payment dates remain open.',
 callouts([['€2.30m','One SP before VAT','One offer against a €2.40m net budget.'],['€483,000','VAT at 21%','€2,783,000 gross. The €115,000 security sits outside the price.'],['718','Robotic operations in 2025','Hospital-wide activity before the new SP.']])+
 rows([
 ['November 2025','Which cases need a different approach?','The buyer describes access difficulties with existing approaches and the need for collaborative work and teaching. The specification provides for a second console connection. Confirm the full inventory before counting two delivered consoles. The clinical rationale is the buyer’s own.',docs('vsppcap','vspppt')],
 ['26 December','One offer and three criteria','The authority justified negotiation without prior publication on technical grounds. Price carried eight points, warranty extension and faster installation one each. The €100,000 gap to the net budget is 4.17%. A competing market price is missing.',docs('vspadj','vspfor')],
 ['26 January 2026','Formalisation of contract 6637','The formalisation record names Abex-Excelencia Robótica and gives 28 January as the effective date. The signed price is fixed. Contract terms assign transport, room adaptation and commissioning to the contractor. Check who honours the warranty after the March change to direct distribution.',docs('vspcontract')+refs(['esnews','Distribution change'])],
 ['17 February','Equipment on test','The operator describes the new SP alongside an X and an Xi. The euro amount reconciles to the gross commitment. The first clinical list was expected the following week. The two public accounts cover one visit. They cannot establish a completed procedure.',docs('valspop','valspop2')],
 ['Clinical account','The first ten colorectal procedures','A surgeon at the hospital reports ten cases in the new SP programme, including three transanal procedures in week one. He describes a mean postoperative stay of two days. The account supports clinical use. It supplies neither the exact date of the first operation nor a comparison with other approaches, a signed acceptance or an invoice.',docs('valdoc1')]
 ])+
 note('Conflicting deadlines','Clause 4 of the signed instrument, administrative section 7.1 on p. 6, the bid form on p. 74 and the technical terms on p. 3 give two months. Administrative section 12 on p. 9 sets one month or better. The precedence rule on p. 18 favours the administrative terms, which contain both periods. Request the final offer and a written clarification. The delay provisions on p. 16 start at €500 a day and rise to €1,000 from day ten, subject to justification and limits. There is no evidence here of a penalty.')+
 table(['Point of control','What the documents require','Evidence still needed'],[
 ['Receipt and payment','Record defects and obtain correction or replacement. The 30-day payment period starts at documentary conformity. Administrative pp. 9 and 43.','Signed receiving report, final invoice and settlement.'],
 ['Service','Base warranty of 12 months from formal receipt. Document preventive work and respond to faults within 48 hours. Contract p. 2 and technical p. 4.','Any extension in the offer, time to restore service, cancelled lists and renewal price.'],
 ['Training','Supplier-funded role-specific training for at least two weeks per unit, at least one in person. Include upgrades. Technical pp. 4–5.','Who completed training, local assessment, supervised cases and release by specialty.'],
 ['Information systems','Contractor provision of agreed interfaces and licences. Report relevant security incidents to the designated health-service contact within 24 hours. Technical p. 15 and annex.','Accepted interface list, authorised access, validation after upgrades and evidence of actual data flows.']
 ],'Terms, milestones and outstanding evidence')+
 docs('vsppcap','vspppt','vspit')+
 detail('Earlier contracts','Where do instrument purchases belong?',`<p>The hospital also contracted for instruments in 2015 (€609,677.68) and 2017 (€1,553,581.27). Both predate this SP. The earlier notice labels both the €554,252.42 base and the higher award as totals. The tax basis needs checking. Neither amount can price an SP case without the relevant codes, contract years, activity and inventory.</p>${docs('valsp15','svaldoc')}`)+
 `<div class="ir-cross">${to('val-sp-contract','Follow the payment')}${to('val-sp-clock','Inspect the contradiction')}${to('val-sp-test','Check the test report')}${to('val-sp-colorectal','Read the clinical account')}${jump('buying','Build a sign-off checklist')}</div>`,'Contract  /  Santander')+
 section('fukuyama','A whole operation can change the answer','NHO Fukuyama Medical Center in Japan. The team shared one Xi, started with urology and trained a colorectal team under supervision. Quarterly activity rose as more specialties could book the system.',
 graph('Procedures on one Xi across all departments',fukuyamaQuarterly,'cases per quarter')+
 detail('Figure 1','See all ten quarters and reconcile the periods',table(['Quarter','All procedures'],fukuyamaQuarterly,'As plotted by Teraishi et al.','numeric')+
 fine('Calendar 2024 totals 150 and calendar 2025 totals 254. April 2025 to March 2026 totals 275, including 89 colorectal cases in Figure 2. Figure 1’s time axis extends through March 2026 even though its caption ends in December 2025. The authors count procedures per available weekday. Two operations in a day can produce a figure above 100% without exceeding the available theatre minutes.'))+
 `<p>The authors estimated ¥47.5 million a year for depreciation and maintenance. They assumed ¥650,000 more revenue per operation than under conventional laparoscopy in their setting. Each instrument scenario changes how much of that revenue is left to cover the fixed cost.</p>`+
 table(['Instruments per case','Remaining per case','Authors’ rounded result','First whole case covering costs','Balance at 254 cases'],[300000,350000,400000].map(i=>{
 const margin=650000-i,vol=47500000/margin;return ['¥'+fmt(i),'¥'+fmt(margin),Math.round(vol),Math.ceil(vol),'¥'+fmt((margin*254-47500000)/1e6,1)+'m']}),'Recalculation of the study equation on page 4 · Japanese yen','numeric')+
 note('Why the article also says 200–250','The authors built a buffer for instrument mix, case variability and the schedule. Their middle estimate rounds to 158 operations. At that volume the selected costs still exceed revenue by ¥100,000. The 159th case takes the balance to positive ¥200,000.')+
 `<div class="ir-result"><h3>Rebuild the local threshold</h3><p>These are study assumptions. Enter incremental costs omitted by the article to see how quickly the apparent margin changes.</p>
 <div class="ir-fields">
 <label>Operations per year<input id="fuku-cases" type="number" step="1" min="0" max="2000" value="254"></label>
 <label>Revenue uplift per case (¥)<input id="fuku-rev" type="number" step="1" min="0" max="5000000" value="650000"></label>
 <label>Instruments per case (¥)<input id="fuku-cost" type="number" step="1" min="0" max="5000000" value="350000"></label>
 <label>Other net costs per case (¥)<input id="fuku-extra" type="number" step="1" min="-5000000" max="5000000" value="0"></label>
 </div><div class="ir-actions"><button type="button" class="ir-btn" id="fuku-base">Study midpoint</button><button type="button" class="ir-btn" id="fuku-roll">150 cases, 2024</button><button type="button" class="ir-btn" id="fuku-omit">Add ¥125,000 per case</button><button type="button" class="ir-btn" id="fuku-none">No revenue uplift</button></div><div id="fuku-answer" role="status"></div></div>`+
 fine('Annual balance = cases × (incremental revenue − instrument expense − other net costs) − ¥47,500,000. The paper omits theatre time and expenses such as anaesthesia, admission and transfusions. The added ¥125,000 is a hypothetical stress. Enter a negative other cost only for verified savings. These estimates cannot establish cash payback or the hospital’s actual profit.')+
 docs('pubcap','fukuc')+fine('Open the hospital PDF on page 5. The reproduced article on that page contains the model on page 4 and figures on pages 5–6. The article and hospital publication count as a single underlying study.')+
 `<div class="ir-cross">${to('fukuyama-rollout','How the programme grew')}${to('fukuyama-activity','Check volumes')}${to('fukuyama-cost','Check the model')}${jump('costs','Build a separate cash forecast')}</div>`,'Volume  /  Fukuyama')+
 section('switch','How many of the new machine’s cases are additional?','The urology department at Tokyo Metropolitan Komagome Hospital identifies the SP subset within a wider series. It installed SP in October 2024. The first reporting window is shorter than the next one.',
 callouts([['+15','SP prostatectomies','14 to 29 in the first two fiscal years with SP activity.'],['−8','Other robotic prostatectomies','45 to 37, calculated as the residual.'],['+7','Total robotic prostatectomies','59 to 66. The change cannot establish how many would otherwise have occurred.']])+
 table(['Fiscal year','All robotic','SP','Other robotic','SP share'],komagome.map(([y,a,b])=>[y,a,b,a-b,(b/a*100).toFixed(1)+'%']),'Komagome · robotic prostatectomies · SP is included in the total')+
 fine('The SP share rose from 23.7% to 43.9%. The difference could reflect time in service, referrals, a change in patient selection or cases moving between machines. Ask which sessions the other units released and what filled them.')+
 table(['Fiscal year','All routes','SP','Xi','Route unspecified'],komagome.map(([y,a,b,t,s,x])=>[y,t,s,x,t-s-x]),'Komagome · removal of kidney and ureter · all routes in the denominator')+
 docs('jpkom','jpkom2')+
 detail('Second test','Can new specialties sustain the programme?',graph('Toda Central General Hospital · robotic activity',toda.map(([y,a])=>['FY'+y,a]),'cases')+
 table(['Fiscal year','All cases','Prostate','Kidney','Rectum','Colon','Other listed'],toda.map(([y,t,p,k,b,h,r,c])=>[y,t,p,k,r??'–',c??'–',t-p-k-(r||0)-(c||0)]),'Toda · activity by diagnosis, including all listed specialties')+
 fine('A dash preserves an empty category in the source. FY2021 to FY2024 saw 75 more cases in total, nine fewer prostate cases and 58 colorectal cases in the last year. The urology report also identifies support from another university. Check who provided that time and who paid for it.')+docs('jptoda','toda24'))+
 note('Implication for the board and the investor','Model the incremental work separately. A supplier can place another system, while the hospital reallocates much of its existing work. Count the new capacity, the change in recurring purchases and the cash effect on the existing programme independently.')+
 `<div class="ir-cross">${to('komagome-prostate','Check the prostate series')}${to('komagome-renal','Check both models')}${to('toda-mix','All Toda categories')}${to('koga-activity','A shorter baseline')}</div>`,'Volume  /  Tokyo')+
 joinedWork(to,docs)+
 section('histories','Follow one decision across several records',`${stories.length} linked histories and comparisons from ${references.size} observations. Start with a question. Follow the records in reading order and check the dates at each step. Some link multiple hospitals or reporting levels.`,
 `${stories.map(x=>`<span id="history-${x.id}" class="ir-story-anchor"></span><noscript><div class="ir-obs"><h3>${h(x.title)} · ${h(x.market)}</h3><p>${h(x.question)} ${h(x.lesson)}</p><p>${observationLinks(x.links)}</p><a href="#text-registers">Back to the registers ↑</a></div></noscript>`).join('')}<div class="ir-tools ir-story-select"><label>Question area<select id="story-topic"><option value="">All topics</option>${Array.from(new Set(stories.map(s=>s.topic))).sort().map(x=>`<option>${h(x)}</option>`).join('')}</select></label><label>Programme or comparison<select id="story-pick">${stories.map(x=>`<option value="${x.id}">${h(x.title+' / '+x.market)}</option>`).join('')}</select></label>
 <div class="ir-toolbar"><button type="button" class="ir-btn" id="story-back" aria-label="Previous history">←</button><button type="button" class="ir-btn" id="story-next" aria-label="Next history">→</button></div></div>
 <div id="story-body" aria-live="polite"></div><div class="ir-cross">${link('programme-histories.csv','Download history index')}${link('hospital-records.csv','Download observations')}</div>`,'03  /  Programme histories')+
 section('contrasts','One award, several possible outcomes','These cases identify specific questions for due diligence. Each link opens an observation with the supporting record, scope and remaining uncertainty.',
 cards([
 tile('Spain  /  Melilla','Who pays before first use?','A €2.1m Xi award dates to February 2023. In December 2026 a report citing management and another citing a union still described the service as pending. The cause and the warranty start date remain unknown.',`<div class="ir-refs">${to('melilla-award','Award')}${to('melilla-management','Management')}${to('melilla-use','Union')}</div>`),
 tile('Germany  /  Heidelberg','Can a loan become a service?','A research loan began in 2017. A €3m donation later helped make the system permanent. Funding the equipment and paying each year for consumables require separate decisions.',`<div class="ir-refs">${to('heidelberg-study','Study loan')}${to('heidelberg','Permanent access')}</div>`),
 tile('Australia  /  Three launches','Which “first” matters?','Epworth reported first installation of a 5, Sydney Adventist first surgery and Mater Springfield a first in public urology. Each describes a different milestone.',`<div class="ir-refs">${to('epworth','Installation')}${to('sydney','First use')}${to('mater','Public care')}</div>`),
 tile('Spain  /  Toledo','Where was the operation?','A Toledo service described using a hospital in Madrid. A later regional announcement named da Vinci. A tender covered five surgical systems. The supplier for those five still needs the award notice.',`<div class="ir-refs">${to('hla','Referral')}${to('clm','Stated intent')}${to('clm-tender','Tender')}</div>`),
 tile('France  /  Paris','What does €52m cover?','AP-HP described nine systems for as many hospitals, with education, service and supplies over seven years. Dividing by nine gives a bundled allocation. A physical handover is a separate record.',`<div class="ir-refs">${to('aphp','Programme')}${to('pitie','Delivery')}</div>`),
 tile('United States  /  Michigan','Where did the work go?','A surgery centre took selected cases from two hospitals. The supplier describes time released and estimates capacity for more complex cases. Only the hospitals’ actual lists could show whether those slots were used.',`<div class="ir-refs">${to('lake','Outpatient centre')}${to('community','Compare another programme')}</div>`),
 tile('China  /  Guangzhou','How fast was the start?','The Huadu campus dates the Xi introduction to February 2025 and reports ten operations by mid-April. Its training centre and remote teaching were described as plans.',`<div class="ir-refs">${to('huadu-delivery','Introduction')}${to('huadu','First ten operations')}</div>`),
 tile('South Africa  /  Cape Town','Where does the total belong?','A provincial speech gives 260 cases across two hospitals. Keeping one network total prevents double counting when the two hospital records appear in the same search.',`<div class="ir-refs">${to('westerncape','Network')}${to('groote','Groote Schuur')}${to('tygerberg','Tygerberg')}</div>`),
 tile('Japan  /  Fujita','Which platform did the work?','The operator describes da Vinci, hinotori and Hugo. A thousand operations across a mixed programme cannot measure utilisation of a particular system.',`<div class="ir-refs">${to('fujita','Japanese programme')}${to('ucsf','Compare UCSF')}</div>`)
 ]),'04  /  Questions to transfer')+
 section('field','Review the hospital records','Choose a market, milestone, scope, question or source role. Each entry describes one observation in its own period. Select up to three to compare. “Use reported” means the source describes use without establishing first use or a sustained series.',
 tool('field','Hospital, product or question','Xi, Calgary, urology, award…',['Market','Milestone','Scope','Platform','Question','Source role'],`<div id="comparison" hidden></div>`)+
 `<div class="ir-cross">${link('hospital-records.csv','All observations')}${link('hospital-metrics.csv','Selected measures')}${link('hospital-evidence.json','Claims and sources')}${link('robot-evidence.schema.json','JSON schema')}</div>`+
 fine('Keep filters open to see prototypes, programme-level counts, proposals and comparators with unconfirmed platforms. Site names are counted as written. The same instrument can move. Currency, tax basis, horizon and scope must match for costs to be comparable. Exports contain the research records without names or medical histories of patients.'),'05  /  Source by source')+
 section('directory','Find other hospital leads','Lists from suppliers, public authorities, hospital groups, professional directories and an analysis of German procedure codes. A directory can be incomplete, historical or include several names for one organisation.',
 tool('leads','Hospital or location','Hospital, city, operator…',['Market','Evidence','List'])+
 detail('Scope','What the listed markets cover',dl([
 ['Spain and France','The public Madrid and Quirónsalud lists describe programme sites. AP-HP’s phased announcement is a plan.'],
 ['Belgium','KU Leuven’s SURPASS table names 21 da Vinci entries, of which 19 are marked provisional. Registration is a source attribute. The table’s total also covers another platform.'],
 ['Canada and Czechia','Wong and colleagues describe four Canadian starts in 2024. The Czech map shows eleven historical sites and named models on slide 12 of a presentation hosted by the health ministry. Current fleets may differ.'],
 ['Germany','Klinik Kompass names 50 facilities and uses OPS 5-987 for 2024. The code alone cannot attribute a procedure to Intuitive.'],
 ['Italy and Poland','Urologia Robotica da Vinci and Synektik. We retained the health facilities we could extract. The number of named entries may differ from a site headline.'],
 ['Taiwan, India and Japan','Local directories or networks only. Some Indian listings include multiple vendors and alternative names. Search the original script where available.'],
 ['United States and South Africa','Sutter and Mediclinic operator lists. A group can report multiple campuses together. The original Delta entry was a planned arrival.']
 ]))+`<div class="ir-cross">${link('directory-leads.csv','Download directory')}</div>`,'06  /  Discovery only')+
 transferView(tool,link)+
 section('trials','Find hospitals in clinical research','ClinicalTrials.gov identifies possible sites and research questions. A study can mention a device as a comparator or in its background. A listed facility may never enrol a participant.',
 callouts([[st.studies,'Studies retained',st.terms+' candidate records screened'],[st.locations,'Location entries','Repeated sites across protocols are retained'],[st.results,'Results posted','Registry flag, independent of study status']])+
 tool('trials','Study, hospital, city or identifier','NCT, SP, bronchoscopy, Germany…',['System mention','Status','Results','Country'])+
 detail('Methods','How to interpret this search',`<p>Registry snapshot, ${db.asOf}. We searched for ${h(criteria.query)}. We kept references to da Vinci in a surgical context, Ion near bronchoscopy, navigation or robotic terms, or a lead sponsor matching Intuitive Surgical. Sponsor-only records may concern other technologies. We omitted ambiguous hits lacking a match in the protocol fields screened.</p><p>Only named institutional locations passing basic filters are displayed. We dropped missing locations, contacts, obvious identifiers and many unrecognised names. Protocol dates can be prospective, enrolment can be estimated and locations can change. Outcome labels are the first three primary measures in the source. A registry result flag says nothing about the direction, quality or publication of a result. Read the protocol, enrolment, denominators, results and any review before using it.</p>${refs([criteria.url,'Repeat the query'],['https://clinicaltrials.gov/data-api/about-api/study-data-structure','Registry data fields'])}`)+
 `<div class="ir-cross">${link('study-register.json','All retained study records')}${jump('outcomes','Read comparative clinical evidence')}</div>`,'08  /  Registry search')+
 section('reported','What did the studies actually measure?','These are the posted registry tables. Each measurement belongs to its own study, population and time frame. An adverse event listed during a study may be unrelated to the device.',
 callouts([[Object.keys(findings).length,'Results records','Including terminated studies'],[measures.length,'Endpoints listed',measures.filter(r=>r[8]==='NOT_POSTED').length+' marked as not posted'],[measurements,'Measurement entries',events.length+' separate safety groups']])+
 note('An example of a denominator changing the conclusion','OpeRa compared robotic and open partial nephrectomy. Each group had 41 patients with at least one complication by day 30. The results registry uses 117 and 90 for this outcome. The paper treats those as operated patients and identifies 112 and 89 with assessable outcomes. Use the paper’s endpoint definition for its estimate. The underpowered trial found a difference of −9.5 percentage points, 95% CI −23.1 to +4.2. The interval includes zero. '+refs(['https://clinicaltrials.gov/study/NCT03849820?tab=results','Registry, outcome 1 and events'],['operab','Peer-reviewed analysis']))+
 tool('findings','Find an endpoint or participant group','NCT03849820, complications, SP, length of stay…',['System mention','Endpoint type','Status','Study'])+
 detail('Safety','Events as reported for each group',fine('Values count participants affected and at risk in the corresponding registry section. A missing entry is unavailable. Follow-up may differ for deaths and other outcomes. Categories can overlap. Use each source to check collection thresholds and attribution.')+table(['Study','Group','Deaths','Serious events','Other events','Observation period'],events.map(([id,,,p,g,d,nd,s,ns,o,no,ref])=>[source(ref,id),h(g),...[[d,nd],[s,ns],[o,no]].map(([v,n])=>v==null||n==null?'Not listed':h(v+' / '+n)),h(p||'See study')]),'Participants affected / participants at risk'))+
 fine('Read the protocol and complete statistical results together. Values, denominators, precision measures and reporting status are transcribed from the results section. Terms differ between trials. Identical counts are not interchangeable. No pooled estimate, treatment recommendation or product ranking is produced.')+
 `<div class="ir-cross">${link('study-measures.csv','Download outcome tables')}${link('study-events.csv','Download safety groups')}${source('https://clinicaltrials.gov/prs-info/results-definitions','Registry definitions')}</div>`,'09  /  Posted outcomes')+
 `<noscript><p><a href="#text-registers">Read all centres, histories and observations without JavaScript</a>. Enable JavaScript for filters. Use the linked CSV and JSON files for the full registers.</p></noscript>`;
export const contractEvidence=()=>contractsPage(tool,link);

// Render a text alternative only after the existing search snapshot has been
// built. Exact links to an observation, a history or a site survive without JS.
const observationLinks=ids=>ids.map(id=>{
   const c=byId[id];
   return `<a href="#record-${h(id)}">${h(c.observedPeriod)} · ${h(c.scope.task)} (${h(id)})</a>`;
 }).join(' · ');
export function hospitalReader(){
 const sites=facilities.map(g=>`<article class="ir-obs" id="${h(decodeURIComponent(profilePath(g).split('#')[1]))}">
<h3>${h(g.facility)} · ${h(g.country)}</h3><p>${observationLinks(g.claims)}</p></article>`).join('');
 const history=stories.map(s=>`<p><a href="#history-${h(s.id)}">${h(s.title)} · ${h(s.market)} · ${h(s.topic)}</a></p>`).join('');
 const observations=db.claims.map(c=>{
   const {entity,facility,task,product,version,country}=c.scope;
   const sources=c.sourceIds.map(id=>{
     const src=register[id];
     return `<li><a href="${h(src.url)}" rel="noopener noreferrer">${h(src.publisher)} ↗</a> · ${h([src.role,src.published,src.locator].filter(Boolean).join(' · '))}</li>`;
   });
   return `<article class="ir-obs" id="record-${h(c.id)}">
<p class="ir-k">${h([c.observedPeriod,country,product,version,c.stage,c.status].filter(Boolean).join(' · '))}</p>
<h3>${h(facility||entity)} · ${h(task)}</h3><p>${h(c.assertion)}</p>
<p><strong>Limits.</strong> ${h(hospitalText.readerLimit(c))}</p><p><strong>Next check.</strong> ${h(c.nextEvidence)}</p>
<ul>${sources.join('')}</ul><a href="#text-registers">Back to the registers ↑</a></article>`;
 }).join('');
 const block=(title,body)=>`<details class="ir-detail" open><summary>${title}</summary>${body}</details>`;
 return `<noscript><section class="ir-section" id="text-registers"><h2>Hospital records in plain text</h2>
<p>Use your browser’s find command to locate a hospital. You can collapse each register. Dates describe the period in the source. Several observations can describe a single machine. See the downloads for the complete data and individual measures.</p>
${block(facilities.length+' centres',sites)}${block(stories.length+' histories',history)}${block(db.claims.length+' observations and sources',observations)}</section></noscript>`;
}
