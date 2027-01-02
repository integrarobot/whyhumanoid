import {h,section,callouts,refs,source,detail,table,rows,note,fine,jump,go} from './kit.mjs';
export const ukUnits=[['da Vinci Xi',121],['da Vinci X',31],['Versius',20],['MAKO',10],['da Vinci Si',7],['Neuromate',5],['CORI',5],['Hugo',3],['ROSA',2],['Mazor X Stealth Edition',2],['Navio',1],['Navigator',1],['Ion',1],['VELYS',1],['Micromate',1]];
const studyCount=212;
const summed=ukUnits.reduce((a,x)=>a+x[1],0),dv=ukUnits.filter(([name])=>name.startsWith('da Vinci ')).reduce((a,x)=>a+x[1],0);
const procedureGroups=[15167,11244,7622,2695];
if(summed!==211||dv!==159||procedureGroups.reduce((a,b)=>a+b)!==36728)throw Error('UK study reconciliation');
function dlUK(){
 return table(['Scope','2026 survey','How to read it'],[
 ['Response','120 of 161 organisations by 12 November, full or partial.','Seventy-five per cent after rounding. Absence of a reply is unknown.'],
 ['Inventory','96 respondents had at least one robot. At least 209 units across specialties.','Includes orthopaedics and neurosurgery. Excludes robotic bronchoscopy and training simulators. Two units in one response were still being installed.'],
 ['Arrivals','43 respondents described 55 arrivals in 2025 or 2026. Eight organisations had da Vinci 5.','Arrivals are a flow and can replace retired equipment. The total is a separate survey from the 2024 study.'],
 ['Costs','42 organisations withheld at least some costs. Published purchases exclude rentals, leases and maintenance-inclusive prices.','Check the tax basis and configuration, year of entry into use, warranty, donated assets, support and price per procedure.']
 ],'Accu freedom-of-information exercise · October and November 2026')+
 fine('Accu is a component supplier. The original replies for each price were not supplied in the article. Its separate Censuswide survey covered 1,000 adults from 5 to 9 November.')+refs(['gbbr','Report, methodology and price table']);
}
export function ukEvidence(){
 return section('survey','How many hospitals actually use a robot?','The UK survey by Donald, Sebastian and Preziosi asked 153 NHS trusts about surgical robotics. A trust may operate more than one hospital. Responses cover 149 trusts, with varying completeness.',
 callouts([['100 of 149','Trusts reporting use','67% in 2024. The paper reports 20% in 2014 and notes that the population of trusts changed.'],['212','Active systems reported','Across brands and clinical specialties, excluding two training simulators and orders outside the period.'],['159','da Vinci units identified','121 Xi, 31 X and 7 Si. These represent 75% of the reported active systems. One Ion is listed separately.']])+
 rows([
 ['Units','A single buyer can operate a fleet','Of the 100 trusts using surgical robots, 42 used one and 31 used two. The range was one to nine. Twelve Xi systems had dual consoles. A second console does not add another surgical robot.'],
 ['Activity','Coverage depends on the question','The authors obtained procedure counts for 91 trusts in their volume analysis. Among the trusts reporting use, the study describes a wide distribution of caseloads. The comparison with laparoscopy uses 49 trusts after exclusions.'],
 ['Specialties','A large share outside urology','In the 2024 specialty analysis, urology contributed 15,644 procedures, general surgery 10,735 and gynaecology 6,099. Together they account for about 90% of the 36,209 included. The study pools platforms. It cannot give da Vinci operations per Xi or per trust.']
 ])+
 detail('Table 1','Reconcile every platform in the printed table',table(['Model','Active units in Table 1'],[...ukUnits,['Sum of the 15 named rows',summed],['Study headline across 16 systems',studyCount],['Difference without a model',studyCount-summed]],'UK, end of 2024 · Surgical Endoscopy, p. 4361','numeric')+
 fine('The 249 systems in the time-trend analysis also include retired units. The observer should retain the reported total, store the transcribed rows and ask for the missing record before allocating the difference.'))+
 note('Two more checks before using the study','The abstract dates 3,622 procedures to 2014. The results on page 4361 assign that figure to 2015, also the first year in Figure 3. The four volume groups add up to 36,728, while the specialty analysis includes 36,209. The inclusion criteria can differ. Keep these populations separate and avoid a single growth rate until the starting year is confirmed.')+
 detail('2026 update','Another survey has a different boundary',dlUK())+
 refs(['pubuk','Study record · March 2026'],['uksv3','Original study · pp. 4359–4363'])+
 `<div class="ir-cross">${jump('buying','How NHS buyers request a quotation','#routes')}${jump('financials','Compare with the manufacturer’s figures')}</div>`,'United Kingdom  /  Freedom of Information');
}
export function localRoutes(){
 return section('routes','Who can order it, and who pays?','A clinical assessment, a purchasing route, a reimbursement rule and a billable case each answer a different question. Check the rules in force on the order date with the local buyer and payer.',
 `<h3>One route through the NHS in England</h3>`+
 rows([
 ['01 · Scope','Match the indication and the generation',`${source('ukhta','NICE HTG742, sections 1.1–1.3')} covers selected soft-tissue platforms under evidence generation and regulatory conditions, including DTAC. It names da Vinci SP, X and Xi. It leaves out prostatectomy, which NICE describes as established practice. Confirm the current position separately for da Vinci 5.`],
 ['02 · Offer','Ask NHS Supply Chain for a quotation',`The ${source('nhsframe','framework for robotic medical equipment')} lists CMR Surgical, Intuitive Surgical and Medtronic in Lot 1. The stated term runs from 15 July 2024 through 14 July 2028 including the extension. Confirm the lot, configuration, local approval, eligibility and funding.`],
 ['03 · Award','Document the route to a purchase order','NHS Supply Chain describes further competition as the default. Check whether a direct award meets the stated conditions and obtain the required approvals. Get a unique reference number from the category manager for the purchase order.'],
 ['04 · Handover','Reserve time after delivery','The framework indicates 12–16 weeks from order to delivery. Add site work, engineering acceptance, instrument processing, team training and clinical release to build the actual start date. Obtain written commitments for each milestone.']
 ])+refs(['nhsorder','Original procurement notice'],['nhsframe','Ordering and lead times'],['nic3','NICE resource impact'])+
 `<h3>Seven checks before moving a business case abroad</h3>`+
 table(['Market and source','What the document covers','What still needs local proof'],[
 [source('uxpayer','United States · UHC, 2026R0114A'),'UnitedHealthcare’s Commercial and Individual Exchange professional policy treats robotic assistance code S2900 as included in payment for the procedure.','Check individual contracts, coverage and facility reimbursement. Ask for the actual paid differential by payer. A technology surcharge cannot be assumed.'],
 [source('spred2','Spain · AQuAS and RedETS, 2023'),'The clinical technology assessment starts from specific benign and malignant conditions where surgery is indicated.','For each procedure, verify current regional provision, hospital budgets, local comparators and the terms of the public procurement.'],
 [source('brht','Brazil · SECTICS/MS 72, 2025'),'The ministry’s decision includes robot-assisted radical prostatectomy for clinically localised or locally advanced prostate cancer in SUS. Article 2 gives the technical teams up to 180 days to implement provision.','Confirm eligible centres, tariff, service availability, patient access and local tender. A national decision alone cannot identify the hardware purchased.'],
 [source('gops','Germany · BfArM OPS 2026'),'OPS 5-987 covers several kinds of surgical robots, including single- and multi-arm systems and miniature robots.','Check the precise procedure and the hospital’s equipment inventory. A code can identify a research lead without identifying Intuitive or even a soft-tissue operation.'],
 [source('hdk','Denmark · regional reply RR 012-26'),'This regional assessment distinguishes technical operation from the connectivity required to maintain support under local terms.','Request separate schedules for telemetry, video, remote support, data processing and downtime. Check the exact software generation.'],
 [source('frht','France · HAS historical assessment, 2016'),'At that time the assessment could establish neither superiority nor non-inferiority for robot-assisted total prostatectomy against open or conventional laparoscopic surgery.','Update the evidence by indication, experience, platform and year. Do not treat a historical assessment as a current funding decision.'],
 [source('aush','Australia · MSAC 1091, historical assessment'),'MSAC supported public funding for the assessed prostatectomy procedure while finding that comparative data could not support a reliable cost-effectiveness estimate.','Obtain current benefit rules, private cover, local prices and outcomes. A favourable funding recommendation leaves the local investment question open.']
 ])+fine('These examples illustrate how to check a jurisdiction. For every other market, obtain current regulator documentation, a local comparison, the purchasing authority, payer evidence, named service coverage and contract enforceability. Refresh the record after each rule or version change.')+
 `<div class="ir-cross">${jump('hospitals','Read the UK survey','#survey')}${jump('safety','Check the version and digital services','#privacy')}${jump('costs','Model the resulting cash flows')}</div>`,'Local checks  /  Procurement and payment');
}
