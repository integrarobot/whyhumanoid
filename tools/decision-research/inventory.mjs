/* This register describes the unit behind each number. Do not sum unlike datasets. */
import {data,financial,h,jump,section,root,fmt,table,fine,detail} from './kit.mjs';
import {geo,korea,japan} from './markets.mjs';
import {siteProfiles,useFilter} from './facilities.mjs';
import {visualRecords} from './media.mjs';
import {coverage,voiceRecords} from './evidence.mjs';
const {db,stats,stories,directories,trials,findings}=data('programmes');
const sites=siteProfiles(db.claims),web=data('website'),filings=data('filings'),screen=data('disclosures'),facts=data('xbrl'),parts=data('parts'),maude=data('surveillance'),reg=data('regulatory');
const reviewed=web.filter(a=>a[5]),paper=screen.records.filter(r=>r[0]==='Paper index'),decisions=reg.premarket;
const at='2026-12-29';
const period=(records,index)=>{const a=records.map(r=>r[index]).filter(Boolean).sort();return a[0]+' to '+a.at(-1)};
const count=(rows,fn)=>fmt(rows.filter(fn).length);
const total=(rows,fn)=>fmt(rows.reduce((n,r)=>n+fn(r),0));
const unique=(rows,i)=>fmt(new Set(rows.map(a=>a[i])).size);
export const collections=[
 ['Programme evidence',[
  ['Markets',geo.markets.length,'market or territory',at,'Cross-index of available evidence. A country can appear through a tender alone.','markets','countries'],
  ['Hospital records',db.claims.length,'observation',at,`${fmt(db.sources.length)} sources in ${stats.countries} markets. Includes networks, contracts, unresolved reports and cases where an order did not proceed.`,'hospitals','field'],
  ['Named sites',sites.length,'site and market pair',at,`${count(sites,r=>r.signals.includes(useFilter))} with da Vinci use reported. Sites can appear for more than one device and may later change ownership or retire a system.`,'hospitals','facilities'],
  ['Case histories',stories.length,'linked history',at,'Selections from the hospital records. One history can involve multiple sites or purchases.','hospitals','histories'],
  ['Directory leads',directories.length,'directory entry',at,'A named lead needs an operator check, a date and a model. Duplicates across sources are possible.','hospitals','directory'],
  ['South Korea',korea.rows.length,'equipment row','2021 to 2025','Annual declarations can repeat the same equipment. Read the quantity and permit before counting units.','markets','registered'],
  ['Japan',japan.programmes.length,'training document','2025 edition',`${total(japan.programmes,r=>r[4])} pages screened. Programmes can name the same partner hospitals and describe planned access.`,'markets','jua']
 ]],
 ['Buying and selling',[
  ['European tenders',data('ted-notices').length,'TED publication',period(data('ted-notices'),1),'Full-text search. Follow the procedure ID through corrections, lots and results, including unsuccessful tenders.','procurement','eu-search'],
  ['US federal contracts',data('federal-awards').length,'federal award key',period(data('federal-awards'),1),'Period refers to base obligation dates returned. Obligations and payments have different dates. Private buyers are outside these records.','procurement','us-search'],
  ['Distributor reports',data('distributor').records.length,'Synektik report',period(data('distributor').records,1),'Includes bids, contract changes and channel disclosures. One report can cover several buyers.','procurement','distributor'],
  ['Teaching hospitals',data('institutional-transfers').length,'US transfer record','2019 to 2025','General and research payments reported to CMS for teaching hospitals. Includes in-kind transfers and loans.','hospitals','payments']
 ]],
 ['Clinical and safety records',[
  ['Trial register',trials.length,'screened study',at,`${stats.terms} initial hits and ${stats.locations} retained location rows. A proposed study can change or close before enrolment.`,'hospitals','trials'],
  ['Posted results',Object.keys(findings).length,'study with results',at,`${total(Object.values(findings),r=>r.results.length)} endpoints listed. Several can describe the same participants. Follow the original denominators.`,'hospitals','reported'],
  ['PubMed',data('pubmed').records.length,'unique citation','1988 to 2026-12-29','Entry-date searches and title tags. Includes possible false matches, corrections and retractions. Only selected comparisons receive a clinical review.','outcomes','pubmed'],
  ['US premarket',decisions.length,'510(k) record',period(decisions,1),'Applicant search. A record can concern an accessory and some outcomes are unknown. Check the decision letter.','safety','pre'],
  ['US recalls',reg.recalls.length,'product record',reg.sources.recall.updated,`${unique(reg.recalls,2)} event groups. Check affected versions, serial numbers, lots and the action in each jurisdiction.`,'safety','recall'],
  ['US adverse events',maude.receivedByMonth.reduce((n,r)=>n+r[1],0),'dated report','Through 2026-11','Manufacturer-name search in MAUDE. Repeated reports, reporting practice and incomplete denominators preclude a complication rate.','safety','maude'],
  ['Photos and videos',visualRecords.length,'visual source',at,'Six licensed stills and 21 links to original material. Publisher descriptions provide context for the films. A public demonstration cannot verify clinical use.','media','videos'],
  ['Published experiences',voiceRecords.length,'account or study',at,'Selected accounts include staff and patient perspectives. Selection, sponsorship and publication bias affect the sample.','voices','accounts'],
  ['Press',coverage.length,'reading note',at,'Selected reporting with follow-up sources. More than one story can refer to the same event.','press','coverage']
 ]],
 ['Company and financial records',[
  ['Manufacturer website',web.length,'sitemap address',at,`Text available at ${fmt(reviewed.length)} addresses including ${count(reviewed,r=>r[3]==='Utility')} utility entries. ${web.length-reviewed.length} were inaccessible. The same content can appear in several languages.`,'library','map'],
  ['Linked files',data('documents').length,'PDF address',at,'Four entries have file information only. Includes translations and legal variants. The collection covers selected links discovered on public pages.','library','downloads'],
  ['Instruments',parts.catalog.length,'catalogue line',at,`${unique(parts.catalog,2)} distinct product codes. Conflicting references need the current local label and instructions.`,'systems','parts'],
  ['Device identification',parts.udi.length,'US device record',parts.date,'Match the model string and device identifier. A listing cannot establish compatibility, availability or safe reuse.','systems','identifiers'],
  ['SEC submissions',filings.length,'accession',period(filings,2),`${fmt(filings.length-paper.length)} electronic documents screened at varying depths. ${paper.length} paper index entry. Some exhibits are outside the review.`,'library','sec'],
  ['Financial history',financial.quarters.length,'quarter','2000 Q1 to 2026 Q3',`${financial.annual.length} complete financial years. Fourth-quarter residuals, historical reclassifications and data gaps are flagged in the series.`,'financials','series'],
  ['Company facts',facts.length,'concept and unit',at,`${total(facts,r=>r[4].length)} fact entries including repeated comparative periods and different filing dates.`,'financials','facts'],
  ['Operating metrics',Object.keys(data('operating').values).length,'measure','2024 Q1 to 2026 Q3','Quarterly, annual and year-to-date observations overlap. Use the reporting period shown on each field.','financials','movements']
 ]]
];
const lines=collections.flatMap(([group,items])=>items.map(([name,n,unit,date,limits,chapter,fragment])=>[at,group,name,n,unit,date,limits,root+chapter+'/#'+fragment]));
if(lines.some(r=>!Number.isSafeInteger(r[3])||r[3]<1||!r[5]))throw new Error('Review the coverage register');
const csvCell=s=>'"'+String(s).replaceAll('"','""')+'"';
export const inventoryCsv='\ufeff'+[['Review date','Group','Dataset','Count','Unit','Period or snapshot','Interpretation','Site path'],...lines].map(row=>row.map(csvCell).join(',')).join('\n')+'\n';
export function inventory(){
 return section('inventory','What did the search cover?',`${lines.length} collections reviewed on 29 December 2026. A named hospital can also appear in a tender, a study, a directory and an annual equipment return. Never add those counts together.`,
 `<div class="ir-actions"><a class="ir-go" href="${root}data/coverage.csv" download>Download the coverage register ↓</a></div>`+
 fine('Each date is a source period, a feed update or the date of this review. A search date cannot establish that the source covers every event through that day.')+
 collections.map(([group,items],i)=>detail('0'+(i+1),group,table(['Collection','Count and unit','Period or snapshot','How to read the result'],items.map(([name,n,unit,date,limits,chapter,fragment])=>[jump(chapter,name,'#'+fragment),`<strong>${fmt(n)}</strong><br>${h(unit)}`,h(date),h(limits)]),group),i===0)).join(''));
}
