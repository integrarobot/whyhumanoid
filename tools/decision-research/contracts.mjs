/* Reconciled public purchasing registers. No account data, tender contacts, staff records or award free text. */
import {distributor,distributorIndex,writeDistributor,distributorSearch} from './distributor.mjs';
import {data as read,jump,section,note,table,h,fine,refs} from './kit.mjs';
import assert from 'node:assert/strict';
export const european=read('ted-notices'),us=read('federal-awards');
const allQueries=read('notice-searches');
const agent={HHS:'Health and Human Services',DoD:'Defense',VA:'Veterans Affairs'};
const cols=x=>x.map(v=>Array.isArray(v)?v.join(' | '):v);
const euLink=id=>'https://ted.europa.eu/en/notice/-/detail/'+id;
const usLink=id=>'https://www.usaspending.gov/award/'+id+'/';
const cash=v=>v==null?'':(v/100).toFixed(2);
const eHeader=['Publication number','Publication date','Buyer country or territory','Notice stage','Buyer','Title, possibly shortened','Reported winner names, summary','Product or supplier signal','Word matches, may span lots','Reported result value','Result currency','Estimated value','Estimate currency','Procedure identifier','Local identifier','Conclusion dates, up to 4','Notice code','Search family numbers','Distinct winner strings','Procedure description returned','Selection field','Non-award reason codes','Listed lot duration, distinct terms','Procedure type code','TED source'];
const uHeader=['Award ID','Base obligation date','Agency','Type','Obligation USD','Outlays USD','State or territory field','Performance country','Product signals','Description signals','PSC','Start','End','Last modified','Generated award identifier','Recipient UEI','Recipient','Source'];
const eq=x=>[...cols(x),euLink(x[0])];
const uq=x=>[...cols(x).slice(0,4),cash(x[4]),cash(x[5]),...cols(x).slice(6),'LLNKWMBRNH69','Intuitive Surgical Inc',usLink(x[14])];
const stages=european.filter(x=>x[3]==='Result');
const keyCount=(a,k)=>new Set(a.map(x=>x[k])).size;
const dates=Object.groupBy(european.filter(x=>x[13]),x=>x[13]);
const intervals=Object.entries(dates).flatMap(([id,rows])=>{
 const min=t=>rows.filter(r=>r[3]===t).sort((a,b)=>a[1].localeCompare(b[1]))[0];
 const a=min('Direct award proposal'),b=min('Result');
 return a&&b?[[id,a[4],a[2],a[0],a[1],b[0],b[1],(Date.parse(b[1])-Date.parse(a[1]))/86400000,b[20],euLink(a[0]),euLink(b[0])]]:[];
}).sort((a,b)=>a[7]-b[7]);
assert.deepEqual([european.length,keyCount(european,0),stages.length,keyCount(european,2),stages.filter(r=>r[20]==='No status here').length],[1370,1370,618,25,300]);
assert.deepEqual([Object.keys(dates).length,intervals.length,intervals[0][7],intervals[25][7],intervals[50][7]],[458,51,12,40,993]);
assert.equal(european.find(r=>r[0]==='702942-2026')[21][0],'ins-fund');
assert.ok(european.every(x=>x.length===24&&eq(x).length===eHeader.length&&/^\d+-\d{4}$/.test(x[0])));
assert.deepEqual([us.length,keyCount(us,14),keyCount(us,0),us.filter(x=>x[5]==null).length,us.filter(x=>x[5]===0).length],[15567,15567,15524,7727,7099]);
assert.equal(us.reduce((acc,r)=>acc+r[4],0),86982969980);
assert.ok(us.every(x=>x.length===15&&uq(x).length===uHeader.length&&/^CONT_AWD_[A-Z0-9._-]+$/.test(x[14])&&Number.isSafeInteger(x[4])));
assert.deepEqual(['DoD','VA','HHS'].map(k=>us.filter(x=>x[2]===k).length),[12782,2711,74]);
assert.deepEqual(['Delivery order','Purchase order','Definitive contract'].map(k=>us.filter(x=>x[3]===k).length),[14062,1413,92]);
export const compactIndex=[
 ...distributorIndex,
 ...european.map(x=>['TED notices',x[4]+' · '+x[0],x[1]+' · '+x[2]+' · '+x[3]+' · '+x[20],'procurement#lookup=ted&q=%23'+x[0],[x[5],x[6],x[14],x[13],x[7].join(' '),x[21].join(' ')].join(' ')]),
 ...us.map(x=>['US contracts',x[0],x[1]+' · '+agent[x[2]]+' · '+x[3],'procurement#lookup=usa&q=%23'+x[14],[x[6],x[8][0],x[9][0],x[10]].join(' ')])
];
export const purchasing={distributor,european,us,eHeader,uHeader,agent};
export function registerContracts(write,csv){
 writeDistributor(write,csv);
 write('data/european-notices.csv',csv(eHeader,european.map(eq)));
 write('data/usa-contracts.csv',csv(uHeader,us.map(uq)));
 write('data/ted-searches.json',JSON.stringify({asOf:'2026-12-29',endpoint:'https://api.ted.europa.eu/v3/notices/search',scope:'ALL',queries:allQueries,note:'Match across search families on publication-number. Never total notice values across lots or versions without direct verification.'},null,2));
 write('data/publication-intervals.csv',csv(['Procedure','Buyer','Country or territory','First proposal notice','Proposal publication','First result notice','Result publication','Calendar days','Status','Start source','End source'],intervals));
}
export function contractsPage(tool,link){
 const e=section('eu-search','Find a European procurement notice','Search the notice title in its original language, a buyer or a reference. Select a procedure ID to inspect all its linked notices. The same procedure can include different sites, lots and results.',
 note('Try two histories','Search Mercy University Hospital for the unfunded purchase or 177512-2025 for the German Xi acquisition. Open the procedure below a record. Use the date and outcome fields together.')+
 `<div class="ir-cross">${jump('hospitals','Follow the Mercy decision','#history-mercy-ireland')}${jump('hospitals','Separate two hospitals in Bochum','#history-bochum-sites')}</div>`+
 tool('ted','Buyer, title, procedure or notice','Mercy University Hospital, 177512-2025, ABEX…',['Country or territory','Stage','Winner field','Product or supplier','Scope term','Year','Result amount'],'<div id="ir-eu-counts"></div>')+
 fine('Scope and product labels are automated word matches in available text, sometimes in a justification or another lot. “Search hit only” means that no specific product or supplier signal was recovered from the structured extract. The title, buyer, winner list and dates can be shortened. Confirm all lines in the official notice. A result value can also appear on an advance notice. No amounts are added together.')+
 `<div class="ir-cross">${link('european-notices.csv','All notice rows')}${link('publication-intervals.csv','51 paired publication dates')}${link('ted-searches.json','Five reproducible searches')}</div>`+
 refs(['clotd','Status codes'],['nonaward','Non-award codes'],['teduse','TED reuse terms']));
 const u=section('us-search','Look up a federal award','The award number opens USAspending. The state field refers to performance and may describe the vendor location. It is not a hospital address. Match a product term to the original description before using a record.',
 tool('usa','Award ID, agency, state, product or PSC','36C10G24K0080, VA, training, 6515…',['Department','Award type','Product signal','Scope term','Base year','Outlay','State or territory'],'<div id="ir-us-counts"></div>')+
 fine('The full award ID in exports retains the parent and agency. The product and scope filters are keyword screens. A label may identify a related item or an order for supplies. Dates, missing values and all three agency categories come from the federal extract. Agreement and ordering activity can overlap.')+
 `<div class="ir-cross">${link('usa-contracts.csv','All award rows')}${jump('hospitals','Transfers in the opposite direction','#payments')}</div>`);
 return distributorSearch(tool,link)+e+u;
}
