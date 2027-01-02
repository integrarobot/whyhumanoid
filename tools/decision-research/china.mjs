/* The procurement clock, clinical milestones and supplier revenue have different start dates. */
import {fmt,source,refs,jump,note,table,rows,section,callouts,detail,fine} from './kit.mjs';
export const delay=(start,end)=>(Date.parse(end)-Date.parse(start))/86400000;
export const offset=loss=>1/(1-loss)-1;
export const effect=(volume,loss)=>(1+volume)*(1-loss)-1;
const percent=(v,d=1)=>fmt(100*v,d)+'%';
export const cnPriceRows=[
 ['2025-08-14','National Health Commission project',4,60000000,'aqc06','Pooled purchase named for 2024'],
 ['2025-09-26','Inner Mongolia Autonomous Region People’s Hospital',1,18900000,'aqc01','Award line, package unresolved'],
 ['2025-10-28','Puyang People’s Hospital',1,18300000,'aqhn','Installation, trials, training and warranty'],
 ['2026-03-13','Ningbo University Affiliated People’s Hospital',1,16850000,'aqc03','Award line, package unresolved'],
 ['2026-09-07','Guangxi Maternal and Child Health Hospital',1,12500000,'aqgxcontractref','Secondary extract with masked identifiers']
];
const days=dt=>String(delay('2025-10-28',dt));
export function chinaTenders(){
 return section('china','What a local model changes','The tender at Puyang People’s Hospital in Henan excluded imported products. The award still names da Vinci. The model was IS4000CN, the locally produced variant identified by the joint venture in the business press.',
 refs(['aqpnew','Tender · HXZB 20250842'],['aqhn','Published result'],['aqcsm','Fosun · local Xi production'],['aqcamer','Joint venture interview'])+
 callouts([['CNY 19m','Self-funded ceiling','25 September 2025 · one package'],['CNY 18.3m','Published award','28 October · CNY 700,000 below the ceiling'],[days('2026-04-11')+' days','Award notice to launch','Calendar interval between public events']])+
 rows([
 ['Terms','Three clocks for one system','The order includes shipping, insurance, handling, installation, testing, trial operation, acceptance, training, software upgrades and support. The contract signature starts the 30-working-day deadline for delivery, installation and commissioning. Acceptance starts the 12-month warranty. Clinical release requires its own records.',refs(['aqhn','Result, sections II and III'])],
 ['11 Apr 2026','A public launch and a workshop','The regional press reported a fourth-generation system, invited experts, live demonstrations and presentations. The ceremony alone leaves the dates of equipment receipt and first surgery open.',refs(['aqpstart','Report published 12 April'])],
 ['25 Apr 2026','A supervised colorectal case',`A procedure ${days('2026-04-25')} calendar days after the award notice involved a visiting mentor, a surgeon returning from training elsewhere, a team supporting contingency management and another handling the instrument workflow. The city’s first for this procedure may follow earlier cases of other types.`,refs(['aqpuse','Report published 29 April'])],
 ['18 Sep 2026','Another operation, another support team','A hospital account describes a sigmoid resection with visiting guidance, imaging and pathology. The publication establishes a second indication. For the board, the open question is which lists can run without visiting staff.',refs(['aqpuse2','Hospital report via Sina'])]
 ])+
 note('The record to request','Ask for the signature, acceptance certificate, asset number, first operating list and date the local team started working independently. The launch date cannot be used to claim a late delivery.')+
 fine(jump('hospitals','Follow all five Puyang observations','#history-puyang'))+
 `<h3>One model, several transaction boundaries</h3>`+
 table(['Signed or published','Buying organisation','Units','CNY per unit','Scope'],cnPriceRows.map(([date,buyer,n,value,key,scope])=>[source(key,date),buyer,n,fmt(value/n),scope]),'IS4000CN · first four dates are result notices. The Guangxi date is the reported signature.')+
 fine('These are nominal amounts. Tax, options, instruments, warranties and channel margins may differ. The central result lists four systems at CNY 15 million each. It does not identify four distinct operating hospitals. Several central notices were reviewed in indexed government text because the direct pages restricted access.')+
 detail('Guangxi','Why CNY 14.46m, CNY 25m and CNY 12.5m do not add up to three purchases',
 table(['Date','Record','What changed'],[
 [source('aqgxinitial','22 May 2026'),'Initial result','Lot 2 in procurement GXZC2026-G1-000466-JYZX originally went to another supplier. The correction identifies that value as CNY 14.46m.'],
 [source('aqgxcorrect','15 June'),'Correction','A supplier challenge was partly upheld. Intuitive Fosun, previously second, became the winner at CNY 25m. The two buyers were the Guangxi maternal and child hospital and Qinzhou First People’s Hospital.'],
 [source('aqcamer','14 August'),'Two systems','The interview reports two systems and a combined CNY 25m. Its later reference to CNY 12m per unit is less precise than the implied CNY 12.5m.'],
 [source('aqgxcontractref','7 September'),'One hospital','A contract extract published on 15 October reports one IS4000CN for CNY 12.5m and 30 calendar days for performance. The project identifiers are masked. Avoid adding it to the lot without the original link.']
 ],'How to treat the replacement award and a later contract extract')+
 fine(jump('hospitals','Review the lot and the hospital separately','#history-guangxi')))+
 detail('Zhengzhou','Who maintains a system ten years later?',
 rows([
 ['2014 to 2023','A clinical programme becomes a teaching centre','Zhengzhou University reported opening cases in 2014. By December 2023 the hospital reported over 13,000 cumulative da Vinci operations including 5,500 in urology. The count covers the whole programme.',refs(['aqzdate','University report'],['aqzop','Zhengzhou Daily'])],
 ['2025 to 2026','Competition for service','A second public competition ended without an award. The buyer reported only one supplier at each opening and described Intuitive Fosun as the sole authorised after-sales provider in mainland China. The second invitation page is dated 10 December. The later explanation says 9 December.',refs(['aqzzbid','Second competition'],['aqz2bid','5 January cancellation'],['aqhg2','30 January rationale'])],
 ['Buyer test','CNY 1.17m per system-year','The proposal covers two IS 3000 units for three years at a combined CNY 7.02m. The arithmetic assumes equal coverage. Verify the signed fee, exclusions and support between contracts. The earlier hospital-wide activity is a different denominator.',fine(jump('hospitals','Open the Zhengzhou history','#history-zhengzhou'))]
 ]))+
 detail('Pricing','The price of the operation is a separate decision',
 rows([
 ['National','What is included in the charge?','On 20 January 2026 the national payer described three levels of robotic assistance, a coefficient linked to the main procedure, local floors and ceilings and inclusion of necessary dedicated supplies. The issuer later dates its account of national guidance to Q2. The publications may refer to different policy steps.',refs(['aqnhsa','National Healthcare Security Administration'],['q326','Issuer discussion of the rollout'])],
 ['Hunan','Read the local implementation','A May example for the first price category describes participation in execution at 150% of the main procedure, subject to a CNY 5,000 floor and CNY 12,000 ceiling. At an illustrative base of CNY 10,000 this produces CNY 12,000 after the cap. The example includes the associated consumables. Do not assign a billing category based on brand.',refs(['aqhunan','Government description · 18 May'])],
 ['Henan','Check again at the actual hospital','Hunan and Henan are separate provinces. The Hunan illustration establishes neither the approved local price at Puyang nor what its payer or patient pays. Obtain the current local schedule, billing decision and settled claim before including extra revenue.']
 ]))+
 `<div class="ir-cross">${jump('investment','How pricing reaches the investor','#pricing')}${jump('hospitals','Compare four IS4000CN results','#history-china-scope')}${jump('costs','Model operating costs')}</div>`,'China  /  Procurement, launch and service');
}
export function supplyPricing(){
 return section('pricing','Can volume offset lower revenue per case?','A price reduction on an instrument can help a hospital and dilute revenue per procedure for the supplier. The effects enter different accounts and can arrive in different quarters.',
 rows([
 ['China','Access and price move separately','The Q3 filing describes 559 new robots allowed under the original 2023 quota across suppliers. Intuitive reported 176 placements under it by 30 September and three more on special approval. Quota headroom cannot be read as orders or market share. Local eligibility, competing bids and funding can all affect timing.',refs(['q326','10-Q · geographic discussion'],['aqhn','Domestic-product tender in Henan'])],
 ['Timing','Two changes to monitor','Intuitive expected instrument pricing changes in China from Q4 2026. A separate set of changes planned from the first half of 2027 includes more permitted uses for a subset of instruments on fourth- and fifth-generation systems and volume pricing. Verify the local product label and contract before changing a budget.',refs(['q326','10-Q · revenue model'],['aqnhsa','National policy overview'],['aqhunan','Provincial example'])],
 ['Mix','Measure the combined effect','Management expects the combined pricing actions to reduce da Vinci instrument and accessory revenue per procedure by around 3% to 5% once fully implemented, holding mix constant. The range covers more than China and applies to one revenue stream. It is not a forecast of the change in total sales.']
 ])+
 table(['Revenue per procedure falls by','Activity needed for flat revenue','With 5% more procedures','With 10% more','With 15% more'],[.03,.04,.05].map(loss=>[percent(loss,0),percent(offset(loss),2),...[.05,.10,.15].map(v=>percent(effect(v,loss),2))]),'Illustrative changes in da Vinci instrument and accessory revenue at constant mix')+
 fine('Multiply the procedure factor by the new price factor. A 5% cut and 5% more procedures leave revenue 0.25% lower. A one-time reset does not imply the same price cut every year. The broader valuation model also includes Ion and other revenue streams.')+
 `<div class="ir-cross">${jump('procurement','Follow the Puyang purchase','#china')}${jump('systems','Check product life and cost per use','#unitcost')}<a href="#valuation">Test the business assumptions ↓</a></div>`);
}
