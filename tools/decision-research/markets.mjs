/* Country coverage is an index of this research, never an estimate of penetration. */
import {data,table,h,callouts,rows,note,detail,section,refs,ref,source,jump,fine,go,root,search,intro,jumpbar,graph,fmt,url,dl} from './kit.mjs';
import {siteProfiles,useFilter} from './facilities.mjs';
const {db,directories,trials,stories}=data('programmes');
export const korea=data('korea'),japan=data('japan');
const profiles=siteProfiles(db.claims),eu=data('ted-notices'),dealers=data('distributor').records;
const territory=s=>({'Hong Kong':'Hong Kong SAR, China','Turkey (Türkiye)':'Türkiye'})[s]||s;
const a=new Set(db.claims.map(x=>x.scope.country));
const markets=[...new Set([...a,...eu.map(r=>r[2]),...directories.map(r=>r[0]),...trials.flatMap(r=>r[14].map(l=>territory(l[0])))])].sort();
const marketHeader=['Market','Reviewed observations, all scopes','Named sites','Named sites with da Vinci use reported','Sites with repeat use or expansion, da Vinci','Sites reporting Ion use','Sites with both','Programme histories','Directory entries','Trial location rows','Distinct study registrations','TED notices','Single-market distributor reports','Named sites with cost evidence','Named sites with training evidence'];
const countRows=markets.map((m,i)=>{
 const records=db.claims.filter(c=>c.scope.country===m),f=profiles.filter(c=>c.country===m);
 const withDv=x=>x.signals.includes(useFilter),withIon=x=>x.signals.includes('Ion · Clinical use');
 const inTrial=trials.map(r=>r[14].filter(l=>territory(l[0])===m)).filter(x=>x.length);
 const contract=eu.filter(r=>r[2]===m),reports=dealers.filter(r=>r[3]===m);
 const row=[m,records.length,f.length,f.filter(withDv).length,f.filter(x=>x.signals.includes('da Vinci · Repeat use or expansion')).length,f.filter(withIon).length,f.filter(x=>withDv(x)&&withIon(x)).length,
 stories.filter(s=>s.market===m).length,directories.filter(r=>r[0]===m).length,inTrial.flat().length,inTrial.length,contract.length,reports.length,
 f.filter(x=>x.signals.some(v=>v.endsWith('Cost or funding figure'))).length,f.filter(x=>x.signals.some(v=>v.endsWith('Training'))).length];
 const signals=['Reviewed observations','Site record','da Vinci use','da Vinci repeat use','Ion use','Both platforms','Programme history','Directory','Clinical study sites',null,'TED procurement','Distributor','Cost or funding','Training'].filter((n,j)=>n&&row[j+1]);
 const label=m==='Hong Kong SAR, China'?'Hong Kong':m==='Türkiye'?'Turkey (Türkiye)':m;
 return {id:m.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z]+/g,'-'),row,signals,trialName:label,
  facilities:f.map(x=>[x.id,x.facility]),histories:stories.filter(s=>s.market===m).map(s=>[s.id,s.title]),
  keywords:[...new Set(records.map(x=>x.scope.entity))].join(' ')};
});
const fieldTotal=i=>countRows.reduce((n,r)=>n+r.row[i],0);
if(fieldTotal(1)!==db.claims.length||fieldTotal(2)!==profiles.length||fieldTotal(9)!==trials.flatMap(x=>x[14]).length||fieldTotal(11)!==eu.length)throw Error('Check market coverage');
const permitURL='https://www.data.go.kr/data/15051055/fileData.do';
const annualHeader=['Year end','CSV data records','D21900 units','D21900 rows','Mapped rows','Reporting institutions','Mapped da Vinci units','Multi-unit institutions','Of mapped units inferred from permit only','S','Si incl. permit only','Xi','X','SP','5'];
function delta(a,b){
 const map=y=>{
  const totals=new Map();
  for(const [k,yr,,,,,,,,,model,n] of korea.rows)if(yr===y){
    if(!totals.has(k))totals.set(k,{all:0});
    const v=totals.get(k);v.all+=n;v[model]=(v[model]||0)+n;
  }
  return totals;
 };
 const before=map(a),after=map(b);
 const changes=[...new Set([...before.keys(),...after.keys()])].map(k=>{
   const t=before.get(k),u=after.get(k);
   return [k,t&&u?'Ongoing':t?'Absent in later file':'New in later file',t?.all||0,u?.all||0,...['all','S','Si','Xi','X','SP','5'].map(m=>(u?.[m]||0)-(t?.[m]||0))];
 });
 return changes;
}
export const bridgeRows=delta(2024,2025);
const priorRows=delta(2023,2024);
const bridgeHead=['Group','Institution identifier status','Opening units','Closing units','Change','S change','Si change','Xi change','X change','SP change','5 change'];
const byScope=list=>['Ongoing','New in later file','Absent in later file','Total'].map(name=>{
 const matches=list.filter(r=>name==='Total'||r[1]===name);
 return [name,matches.length,...bridgeHead.slice(2).map((_,i)=>matches.reduce((n,r)=>n+r[i+2],0))];
});
export const geo={marketHeader,markets:countRows,krRows:korea.rows,krHeader:korea.header,krLink:permitURL,jpRows:japan.programmes};
const ids=[...new Set(korea.rows.map(r=>r[0]))];
const lookup=(k,id)=>'markets#lookup='+k+'&q=%23'+id;
export const regionalIndex=[
 ...countRows.map(({id,row:r,signals})=>['Markets',r[0],r[1]+' observations · '+r[2]+' named sites · '+r[3]+' with da Vinci use',lookup('markets',id),signals.join(' ')]),
 ...ids.map(id=>{
    const a=korea.rows.filter(r=>r[0]===id),x=a[0];
    return ['Korean register',x[4],x[3]+' · '+x[5]+' · South Korea · equipment records',lookup('korea',id),[id,...new Set(a.flatMap(r=>[r[1],r[3],r[7],r[10],r[12],r[13]]))].join(' ')];
 }),
 ...japan.programmes.map(([k,n,rg,yr,pg,match,hits])=>['Japanese training',n,rg+' · '+yr+' PDF · '+match.length+' flagged pages',lookup('jua',k),['Japan',k,...hits].join(' ')])
];
export function registerLocal(write,csv){
 const file=(name,head,recs)=>write('data/'+name+'.csv',csv(head,recs));
 file('market-coverage',marketHeader,countRows.map(x=>x.row));
 file('korea-registered-systems',[...korea.header,'Source','Category'],korea.rows.map(r=>[...r,permitURL,'D21900']));
 file('korea-register-check',[...annualHeader,'Portal','SHA256 of source CSV','Source bytes'],korea.totals.map((r,i)=>[...r,permitURL,korea.meta[i].sha256,korea.meta[i].bytes]));
 file('korea-register-changes',['From','To',...bridgeHead],[...priorRows.map(r=>[2023,2024,...r]),...bridgeRows.map(r=>[2024,2025,...r])]);
 file('japan-training',['Key','Programme','Region','URL folder','PDF pages','Flagged pages','Text clues','PDF','Listing'],japan.programmes.map(r=>r.map(x=>Array.isArray(x)?x.join(' | '):x)));
 file('isesaki-activity',['Indication as grouped locally','Reported total',...japan.ise.periods,'Operator source'],japan.ise.rows.map(r=>[...r,japan.ise.site]));
}
const download=(file,label)=>`<a class="ir-go" href="${root}data/${file}.csv" download>${h(label)} ↓</a>`;
const tool=(key,label,name,opts,extra='')=>search(key,label,name,opts,'<button class="ir-btn" data-download type="button">Export CSV</button>')+extra+`<div data-show="${key}"></div><div class="ir-pages" data-nav="${key}" hidden></div>`;
const caseRef=(id,text)=>jump('hospitals',text,'#record-'+id);
const jp=()=>{const {ise,programmes}=japan;
 const presented=ise.periods.map((year,i)=>{
  const total=ise.rows.at(-1)[i+2],prostate=ise.rows[0][i+2];
  return [year,total,prostate,total-prostate,fmt(prostate/total*100,1)+'%'];
 });
 const flagged=programmes.filter(r=>r[5].length);
 return section('japan','Japan · Read the training network carefully','A urology department can teach across several hospitals. The hospitals can share mentors and use different robots. An annual number alongside a platform name may include every surgical approach.',
  callouts([[fmt(programmes.length),'Training programmes','Seven Japanese Urological Association regions'],[fmt(flagged.length),'Text matches','A hit can refer only to a simulator'],['10 of 15','Gunma partner table','Sites with a number in either da Vinci column']])+
  note('A check against the printed table',`Gunma University’s training roster lists eleven Xi and two X at ten institutions. One other hospital appears in the Hugo column. The 2024 or fiscal 2024 count includes urology surgery generally and excludes prostate biopsies and shock-wave lithotripsy. Using that count for robot utilisation would be a category error. ${source('jpurol','Programme 015, PDF p. 13')} · ${caseRef('gunma-network','Review the network')}.`)+
  table(['Hospital in or near the network','What the operator actually describes','Dated evidence'],[
   ['Gunma University','A robotic prostatectomy in June 2014. The later training document shows one Xi and one X.',caseRef('gunma-prostate','First procedure')],
   ['Ashikaga Red Cross','A June 2020 prostate start, then robotic partial nephrectomy sixteen months later.',jump('hospitals','Two indications','#history-ashikaga')],
   ['Tatebayashi','The April 2023 introduction was followed by an announced July start. A completed case needs separate evidence.',caseRef('tatebayashi-list','Open milestone')],
   ['Kiryu Kosei','Simulation, observation and hospital safety work led to prostate and then rectal surgery on Medtronic’s Hugo.',caseRef('kiryu-hugo','Different vendor')],
   ['Gunma Prefectural Cancer Center','A three-month gap to the first service in 2019. A second system arrived in July 2024 before the 1,000-case milestone.',jump('hospitals','Expansion','#history-gunma-cancer')],
   ['Isesaki Municipal','Si in 2014, then an Xi and an X in 2021. The hospital describes two systems in the new configuration.',jump('hospitals','Equipment history','#history-isesaki')],
   ['Maebashi Red Cross','500 cases by October 2024, 700 by July 2025 and 1,108 by November 2026. Each later number includes earlier cases.',jump('hospitals','Three reports','#history-maebashi')],
   ['Takasaki General','The programme reported nearly 20 robotic procedures per month across four departments. Urology identifies an Xi.',caseRef('takasaki-service','Check scope')],
   ['Shibukawa Medical Center','Colorectal and gastric services started eighteen months apart. Confirm the facility name against the roster’s longer wording.',jump('hospitals','Two pathways','#history-shibukawa')],
   ['Kurosawa','An Xi arrived in March 2022 and the new service started in June after over 150 laparoscopic procedures.',caseRef('kurosawa-intro','Comparator experience')],
   ['Hidaka','The operator describes prostate and kidney activity. The cited departmental text gives no robotic utilisation rate.',caseRef('hidaka-service','Service scope')]
  ],'Selected cross-checks against operator material. A teaching affiliation alone cannot establish that trainees have permission to use the console independently.')+
  `<div class="ir-actions">${source('jaulist','All regional training lists')}${download('japan-training','Download the 119 document references')}</div>`)+
 section('isesaki','Which cases filled the extra room?','Isesaki Municipal Hospital started with a da Vinci Si in September 2014. New surgical indications and wider insurance coverage accompanied the move to Xi and X in June 2021. Its public table lets us test whether growth came from the original indication.',
  `<div class="ir-split">${graph('Annual robotic volume at Isesaki',presented.map(([y,n])=>[y,n]),'Reported operations · 2014 to 2025')}<div>${dl([
    ['Pandemic baseline','From 197 in 2020 to 416 in 2025, a rise of 219. Prostate cases rose from 121 to 128, only seven of the increase. The other categories account for 212.'],
    ['Earlier baseline','From 215 in 2019 to 416 in 2025, a rise of 201. Prostate cases fell from 137 to 128. Other indications contributed a net 210.'],
    ['Implication','Ask each department which sessions and eligible patients it will commit. The figures do not isolate the effect of an extra system, coverage, staffing or changes in demand.']
  ])}</div></div>`+
  table(['Year','Total','Prostate','Other indications','Prostate share'],presented.slice().reverse(),'The first year is partial. 2021 contains both equipment configurations.')+
  detail('Reconciliation','All thirteen categories, 2014–2025',table(['Clinical category','Total',...ise.periods],ise.rows.map(r=>r.map(x=>x==null?'':h(x))),'13 indications plus the reported total. Blank cells remain blank in the export. Every row and column reconciles.'))+
  fine('The hospital groups cases by indication, including different gastric procedures. These reports do not measure clinical benefit, annual capacity or paid claims. Dates and operating costs must be matched before using a volume for pricing.')+
  `<div class="ir-actions">${source('jpisesaki','Operator data')}${source('jpisesakinew','2021 service review, pp. 2–3')}${download('isesaki-activity','Export case mix')}</div>`)+
 section('jua','Search the training programmes','The current index linked to 119 distinct PDFs containing 3,129 pages. We flagged 126 pages across 78 documents by matching text, including Japanese and English variations of da Vinci, surgical assistance and robot type. Start at the linked page and check the whole programme.',
  fine(`The ${source('jaulist','association')} warns that proposals can change. Years below refer to URL folders. Selected lines inform the labels. PDFs may use images, split characters across lines or mention training equipment. A missing hit cannot establish absence. The programme links are discovery material, separate from the individual site findings above.`)+
  tool('jua','Name, region or file identifier','Gunma, 群馬, 015, Kanto…',['Region','URL folder','Text clue']));
};
export function marketView(){
 const {totals}=korea;
 return intro('07  /  Geography','What can we verify in each market?','Use the same question in two countries and the evidence can look very different. Start with a named hospital, then check the programme, the equipment return and the funding decision separately.')+
 jumpbar([['countries','Browse markets'],['korea','Korea · five years'],['registered','Equipment by institution'],['japan','Japan · programme checks'],['isesaki','Case mix'],['jua','Training references']])+
 section('countries','Find the evidence for a market','A country label counts the material in this collection. A blank is an invitation to investigate. The coverage depends on the sources available, reporting obligations, language and the search design.',
 callouts([[a.size,'Markets with observations','All scopes, including networks and contracts'],[fieldTotal(2),'Named sites','Across all platforms and stages'],[fieldTotal(3),'da Vinci use reported','At a named site, at some point in time']])+
 `<div class="ir-refs"><a data-markets-link="hospitals" href="${url('hospitals')}">All hospitals ↗</a><a data-markets-link="procurement" href="${url('procurement')}">All procurement ↗</a></div>`+
 fine(`${fieldTotal(5)} site profiles report Ion use and ${fieldTotal(6)} report use of both platforms. Screen each period and version before inferring simultaneous service. The index also includes a market found only in European procurement. ${download('market-coverage','Download country evidence counts')}`)+
 `<div class="ir-examples ir-market-actions"><span>Explore</span>${['Spain','United States','United Kingdom','Poland','South Korea','Japan'].map(label=>`<a class="ir-go" href="#lookup=markets&amp;q=%23${countRows.find(x=>x.row[0]===label).id}">${h(label)}</a>`).join('')}</div>`+
 tool('markets','Market or hospital name','Japan, Valdecilla, Waterford, Korea…',['Market','Evidence'])+
 detail('Scope','What can be compared?',rows([
 ['Unit','Read counts within each source','The site count groups an exact facility label within one market. Network and market records remain outside. Two names could describe the same organisation. Several locations may share one reporting authority.'],
 ['Procurement','A notice is a lead','TED notices and distributor disclosures can describe the same transaction. The country follows the source field, which may be the authority’s location. The US federal archive and provider transfers have their own units.'],
 ['Studies','A research site is a lead','Study locations and directory entries are displayed separately. A study can cite the product only as a comparator. We align the registry labels for Türkiye and Hong Kong with the field records.'],
 ['Decision','Recheck the local pathway','Confirm the model, clearance, specialty, reimbursement, language, tender route, service territory, training site and practical travel time for engineers. One hospital’s procurement terms apply to its contract.',go('buying','Review local terms','','#routes')]
 ])))+
 section('korea','South Korea · Separating expansion from entry','The Health Insurance Review and Assessment Service publishes annual equipment declarations by institution. These files help separate a new reporting institution from a change inside an existing one. The unit is a registered device, subject to reporting errors.',
  callouts([['+27','Mapped devices','Year-end 2024 to 2025, net'],['+18','At continuing institutions','Change across 111 continuing identifiers'],['+9','At nine new identifiers','New to the comparison, one unit each']])+
  table(['December','Institutions','At least two','Units','S','Si*','Xi','X','SP','5'],totals.map(r=>[r[0],r[5],r[7],r[6],...r.slice(9)]),'Equipment mapped to the da Vinci family. Counts are separate year-end snapshots.')+
  fine('The 2025 count comprises 213 units identifiable by model with a matching permit and four inferred from the same permit as the explicit Si records. Removing those permit-only assignments in both years gives 183 units in 2024 and 213 in 2025, a change of 30. Exact modelling choices affect the result.')+
  note('What changed inside the 111','SP contributed 14 of the 18 net units at continuing identifiers. Xi and 5 added two and four, X added one, and Si declined by three. We found no disappearing 2024 identifier in 2025. This evidence supports investigating expansion at existing sites. It cannot measure sales, retention, retirement, removals or cases completed.')+
  detail('Reconciliation','Inspect registrations by cohort and model',
   table(['2024 → 2025','Identifiers','Start','End','Net','S','Si','Xi','X','SP','5'],byScope(bridgeRows),'Change in declared quantities. Platform columns show net differences.')+
   table(['2023 → 2024','Identifiers','Start','End','Net','S','Si','Xi','X','SP','5'],byScope(priorRows),'A prior transition with one disappearing identifier. The same hospital label reappears with a different identifier.')+
   fine('For 2023–25 the comparison uses exact matching of provider identifiers as published. We keep the original identifiers private and assign local reference keys. For 2021–22, the displayed group uses the same Korean name and region where possible. A matching name alone cannot establish identity or continuity. An earlier Severance label is separate.'))+
  detail('Source audit','How do we get 217 rather than 218?',
   table(['Year','All source rows','Category rows','Category units','Linked rows','Linked units','Permit-only units'],totals.map(r=>[r[0],fmt(r[1]),r[3],r[2],r[4],r[6],r[8]]),'The search begins with the surgical robot category D21900. Rows can report more than one device.')+
   rows([
    ['Filter','Exclude unrelated technology','The 2025 file includes an IS5000 infrared device in a different category, at CSV record 225768 including the header. Within the surgical category we exclude one REAL INTELLIGENCE CORI unit. Our filters do not capture every robot stored under other categories.'],
    ['Model','Read the model and the permit together','We group four Xi name forms under 14-2817 and two X forms under 17-464. The S family uses 07-362 and 09-13. Si uses 09-1358, SP uses 18-153, and 5 uses 24-20. Generic endoscopic controller rows under 09-1358 are marked as inferred. The export keeps the source wording.'],
    ['Limits','Do not annualise a stock','No individual serial numbers, usable hours, case logs or payment terms appear here. A registration can be stale. Reporting may be late or incomplete. These numbers cannot reconcile group placements or establish market share.']
   ]))+
  rows([
   ['Yangsan','A four-system report and a two-unit return',`In October 2025 the university reported two Xi, one SP and one 5. The December return contains one Xi and one 5. In February 2026 the hospital again reported four systems and 6,000 cumulative da Vinci procedures. Obtain the asset movement log before calculating use per robot.`,
   `<div class="ir-refs">${jump('hospitals','All three observations','#history-yangsan')}<a href="#lookup=korea&amp;q=%23kr-057">Inspect the return</a>${source('pnu2','University account')}${source('kryang6','Yonhap')}</div>`],
   ['Seoul','Four rows, five units','Seoul St. Mary’s reports four Xi and one SP. The 2025 register also reaches five after adding quantities across three Xi rows and an SP entry. A matching total cannot verify the same individual assets.',
   `<div class="ir-refs">${jump('hospitals','Hospital timeline','#history-seoul')}<a href="#lookup=korea&amp;q=%23kr-109">Inspect the return</a></div>`]
  ])+
  fine(`Source · ${source(permitURL,'HIRA, medical equipment by institution, 15051055')}, December 2021–25 CSVs. The 2025 edition was released on 23 February 2026. Data selected, translated, classified and compared by whyhumanoid under ${source('https://www.kogl.or.kr/info/licenseType1.do','Korea Open Government License Type 1')}. ${source('skint','Intuitive Korea model reference')}.`)+
  `<div class="ir-actions">${download('korea-registered-systems','758 mapped rows')}${download('korea-register-check','Annual cross-checks')}${download('korea-register-changes','Changes by identifier')}</div>`)+
 section('registered','Follow a registered institution','Search Korean institution names and editorial English keywords. Some reporting entities are clinics. A local reference groups related rows. The label is a search aid, not an official English translation. Open the source records to check the location, permit, spelling and quantity.',
  tool('korea','Institution, device or permit','Yangsan, 양산, IS4000, 18-153…',['Year end','Region','Mapped platform','Institution type','Link method'],
  '<div class="ir-result" id="kr-summary"></div>')+
  fine('A filter limits the rows before producing the group totals. Select one year to obtain a stock count. Source record numbers count the header as 1 in the relevant original CSV. English keyword searches are partial.'))+
 jp();
}
