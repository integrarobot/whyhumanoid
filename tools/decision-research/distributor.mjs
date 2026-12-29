/* Disclosures from a regulated market can contain proposed, awarded and signed
   amounts for one procurement. No amounts are summed across disclosures. */
import {root,data,table,h,callouts,rows,note,detail,section,refs,ref,source,jump,fine,go} from './kit.mjs';
import assert from 'node:assert/strict';
export const distributor=data('distributor');
const {header,records}=distributor;
const cohort=data('polish-launches');
export const cohortRows=cohort.map(([name,m,n,k,id])=>[name,'2025-'+m,n,k,records.find(x=>x[0]===k)?.[18]||null,id]);
const lender=key=>records.find(x=>x[0]===key);
const paper=page=>ref['polandrep'].split('#')[0]+'#page='+page;
const started=new Date(2025,0,1);
const month=m=>new Date(Date.UTC(started.getFullYear(),+m-1,1)).toLocaleString('en-GB',{month:'long',timeZone:'UTC'});
const decl=(id,title='')=>source(lender(id)[18],title||lender(id)[2]);
export const distributorIndex=records.map(r=>['Distributor reports',r[4]+' · '+r[2],[r[1],r[3],r[5]].join(' · '),'procurement#lookup=distributor&q=%23'+r[0],['Synektik ESPI',...r.slice(6,18)].join(' ')]);
export const packageTypes=['System and support','System with instruments or supplies','Multiple technologies','Lease with supplies'];
const orders=records.filter(r=>packageTypes.includes(r[5]));
assert.equal(orders.length,108);
assert.equal(records.length,168);assert.equal(new Set(records.map(r=>r[0])).size,168);
assert.equal(cohortRows.reduce((n,r)=>n+r[2],0),950);
assert.ok(records.every(r=>r.length===header.length&&/^https:\/\/synektik\.com\.pl\/wp-content\/uploads\/[^?#]+\.pdf$/i.test(r[18])));
export function writeDistributor(write,csv){
 write('data/distributor-reports.csv',csv(header,records));
 write('data/poland-first-year.csv',csv(['Site, short name','First month in survey','Operations through year end','Related report key','Related issuer report','Evidence ID','Survey source'],cohortRows.map(r=>[...r,paper(12)])));
}
export function channelStudy(){
 return section('channel','How the distributor shapes the contract','In Central Europe, Synektik discloses material transactions on a regulated market. These disclosures can identify the buyer, responsibilities and clock for delivery. Read them alongside the hospital’s record of what actually happened.',
 callouts([['108','System or lease records','Within 168 linked reports. Some packages and buyers overlap.'],['105','Mention training','A reference in a system or lease disclosure. Competence still needs local evidence.'],['23','Supply records','Separate disclosures on instruments or materials, sometimes with other items.']])+
 rows([
 ['Who is responsible?','Check the distributor for the year and place','The 2026 amendment adds Ukraine to a network covering Poland, Czechia, Slovakia and the Baltic states. The distributor describes sales, technical service, instruments, operator training, regulatory work and marketing. Check its current appointment, obligations and escalation route before relying on that description.',refs(['synissuer','Polish issuer archive'],['syninvest','English archive'],['snt-202611','Territory agreement'] )],
 ['Who starts the clock?','Wrocław, Kaunas or Kraków','Completion of building work controls a Wrocław delivery. Kaunas specified 12 weeks from a hospital request. A Kraków SP order names a calendar date. A disclosure date is an unreliable start for all three.',`<div class="ir-refs">${decl('snt-202240','Site work')}${decl('snt-202635','Request')}${decl('snt-202655','Fixed date')}${jump('hospitals','Kaunas through first use','#history-kaunas')}</div>`],
 ['What is the amount for?','Jihlava, Czechia','CZK 72,326,400 net was the selected bid, including five years of support after warranty. The linked supply agreement disclosed CZK 53,576,400 with support during warranty. The hospital describes an Xi costing almost CZK 65m. The missing service schedule and tax basis prevent calling the CZK 18.75m difference a discount.',`<div class="ir-refs">${decl('snt-202230','Bid')}${decl('snt-202235','Agreement')}${source('jihlava2','Hospital account')}${jump('hospitals','See all three','#history-jihlava')}</div>`],
 ['What remains payable?','Ústí nad Labem, Czechia','The follow-up to a da Vinci SP supply agreement explains that €3.43m is a minimum across seven years. Consumables and later service sit outside that estimate. The optional console also needs separate verification.',`<div class="ir-refs">${decl('snt-202548','48/2025 · agreement')}${decl('snt-202549','49/2025 · clarification')}</div>`]
 ])+
 note('Three figures for Gdańsk','Synektik disclosed two-year leases at the same hospital in May 2024 and September 2025, capped at PLN 8.70m and PLN 10.48m net. In March 2026 the distributor reported a PLN 21.20m net da Vinci 5 package with four years of consumables. Obtain the leases, termination dates, supply schedules and running fleet before adding any liabilities.')+
 `<div class="ir-refs">${decl('snt-202428','2024 lease')}${decl('snt-202547','2025 lease')}${decl('snt-202617','2026 order')}${jump('hospitals','Trace both platforms','#history-gdansk')}</div>`+
 `<div class="ir-actions"><a class="ir-go primary" href="#distributor">Search the disclosures ↓</a>${go('buying','Compare your own offers','','#offers')}</div>`)+
 section('poland','The first calendar year is rarely a full year','Poland, 2025. The Modern Healthcare Institute survey lists 19 hospitals starting soft-tissue robotic surgery. Their rows add to 1,224 operations. The 11 da Vinci entries below account for 950. Calendar-month labels cannot measure operating time.',
 table(['Started','Named programme','Operations to December','Related disclosure'],cohort.map(([n,m,v,k,id])=>[month(m),jump('hospitals',h(n),'#record-'+id),v,k?decl(k):'No link here']),'Reported starts · 2025 · check individual programmes before comparing volumes')+
 fine('Links match a named provider or delivery site. Only an asset-level log can tie each procedure to a specific machine. At Łódź, the survey places the launch in April and the distributor announced a contract in May. An earlier device, financing arrangement or date discrepancy remains possible.')+
 `<div class="ir-refs">${source(paper(12),'Survey · tables 1.1 and 1.2')}${jump('hospitals','Follow Łódź','#history-lodz')}<a href="${root+'data/poland-first-year.csv'}" download>Download the cohort ↓</a></div>`+
 detail('Denominators','79 hospitals and an 89.8% share answer different questions',
 table(['Year','Hospitals using da Vinci','Share of procedures'],[[2021,24,'99.8%'],[2022,30,'87.0%'],[2023,45,'80.5%'],[2024,65,'88.0%'],[2025,79,'89.8%']],'Polish soft-tissue robotics · measures as reported by the survey')+
 fine('In 2025 the author identifies 93 hospitals across four manufacturers and 24,585 operations. The platform-specific hospital counts add to 99 because some hospitals used more than one brand. More sites can coexist with a lower share of procedures. No calculation here assigns all of a mixed programme to one supplier.')+
 `<div class="ir-refs">${source(paper(11),'Hospital denominator')}${source(paper(17),'Mixed fleets')}${source(paper(23),'Procedure denominator')}${source(paper(29),'Tables 1.16 and 1.17')}</div>`)+
 detail('Reimbursement','What is the payer’s extra cost in the Polish study?',
 table(['2025 prostatectomy billing','Procedures','NFZ spending','PLN per procedure'],[['Robotic · L31R','10,496','PLN 330,045,659','31,444.90'],['Laparoscopic','4,271','PLN 116,480,369','27,272.39']],'Reported claims and payments · last column recomputed from totals')+
 fine('The difference calculated from unrounded averages is about PLN 4,172.51 per procedure. Multiplying it by 10,496 gives PLN 43,794,675 after rounding, matching the author’s estimate. This assumes the laparoscopic average would apply to the robotic group. Case mix, coding and complications may differ. These are historical payer amounts. Check the local payment agreement and incremental hospital costs before making a margin assumption.')+
 `<div class="ir-refs">${source(paper(37),'Table 1.24')}${jump('costs','Model incremental cash flows')}</div>`)+
 fine('Source · Krzysztof Jakubiak, Chirurgia robotowa 2026, Modern Healthcare Institute, Warsaw, June 2026. Synektik and Medtronic Poland are listed among advertisers and sponsors. These are survey data, separate from the current supplier directory and the distributor’s material disclosures.')+
 `<div class="ir-refs">${source(paper(126),'Sponsors and advertisers')}${jump('hospitals','Compare directory coverage','#directory')}</div>`);
}
export function distributorSearch(tool,link){
 return section('distributor','Find the terms behind the announcement','Search a hospital, town or ESPI report. The source link opens the original Polish disclosure. Filter on the event type before interpreting an amount.',
 tool('distributor','Buyer or report','Gdańsk, Jihlava, 29/2025…',['Market','Event','Reported platform','Year','Trigger','Warranty, months','First currency'],`<div id="ir-dealer-count"></div>`)+
 `<div class="ir-cross">${link('distributor-reports.csv','All 168 disclosures')}${link('poland-first-year.csv','2025 launch cohort')}</div>`+
 detail('Scope','How the 168 records were selected',
 fine('We selected 208 archive rows from 2018 onward using distributor tags and transaction, system and business terms. We checked 207 PDFs and the corrected material in one archive. A text screen retained 169 mentions of Intuitive or da Vinci. One matched a street in Belgium. The 168 remaining records include 13 channel disclosures, 19 submitted or selected bids, three corrections or supplements, one fulfilment, a training programme and separate equipment or supply announcements.')+
 fine('Agreement groups classify the main reported scope. Support, instruments or works can also appear in other groups. Buyer names are abbreviated. A blank date or amount means the field was unavailable or could not be separated. Two values in different currencies remain separate. A ceiling is a maximum, a minimum is a floor and a selected bid does not establish a signed agreement. Training flags describe a mention in the disclosure, with no inference about credentials.')+
 fine('Materiality thresholds favour large deals. Some reports concern the same order or overlap TED. No totals across disclosures, mean system prices or national market sizes are inferred. Check amendments and contracts. Compare buyer, supplier, lots, site, price basis and contractual dates.')+
 refs(['synissuer','Issuer register'],['synannual','Distributor annual report'],['syninvest','English index'])));
}
