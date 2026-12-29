import {h,source,refs,go,jump,section,intro,jumpbar,fine,rows,table,callouts,detail,note} from './kit.mjs';
import {chinaTenders} from './china.mjs';
import {channelStudy} from './distributor.mjs';
import {contractEvidence} from './field-evidence.mjs';
export function procurement(){
 return intro('14  /  Public purchasing','What did the buyer commit to?','Start with the purchasing authority, the procurement procedure and the exact thing being supplied. A result can close without a winner. One contract can cover many hospitals, instruments or years.')+
 jumpbar([['eu','European notices'],['prices','What a value covers'],['china','China · purchase and launch'],['channel','Distributor contracts'],['poland','Polish launches'],['federal','US contracts'],['distributor','Search Synektik'],['eu-search','Search TED'],['us-search','Search USAspending'],['scope','Coverage and method']])+
 section('eu','Five searches, one set of notices','TED, the online Supplement to the Official Journal of the European Union. The search spans records returned from January 2017 through 29 December 2026, including notices from countries outside the EU.',
 callouts([['1,370','Distinct notices','Five overlapping searches · 25 buyer country or territory codes'],['618','Result notices','300 lack structured winner status in this extract'],['385','Direct award proposals','A declaration of intent can precede a later result']])+
 note('The same €4.3m appears twice','A German Xi procedure has a February 2025 advance notice and a March result with the same procedure identifier. Each shows €4.3m. Counting both would turn one procedure into €8.6m. The award rationale cites a local assessment of cross-specialty requirements. That assessment needs independent testing if used for a different procurement.')+
 refs(['kbed','Advance notice · 96747-2025'],['kbaward','Result · 177512-2025'])+
 rows([
 ['No award','Why a €6.35m proposal can disappear','An Irish procedure links a January 2024 proposal with two more in 2026. The original justification covers a surgical system, supplies, training and maintenance. The October 2026 result reports the value as an estimate. It lists no winner and codes insufficient funding. This procedure cannot establish a purchase. A separate procurement would need its own evidence.',refs(['mercyp0','2024 proposal'],['mercyp1','August 2026'],['mercyp2','September 2026'],['mercynone','12 October result'],['nonaward','Reason codes'])],
 ['Timing','Which two dates belong together?','51 procedure identifiers in the search have a direct award proposal and a result. The median time between the first publication of each type was 40 days, with a range of 12 to 993. For the Irish procedure the interval from the first proposal was 993 days. Starting at the last proposal gives 40 days. Neither measures delivery, installation or first use.',refs(['clotd','TED outcome codes'],['tedcolumns','Field definitions'])]
 ])+
 `<a class="ir-go primary" href="#eu-search">Browse the 1,370 notices ↓</a>`)+
 section('prices','Three purchases after the equipment decision','All three notices name a da Vinci context. The value in each row is at notice level. Check the original contract, term, tax and call-off terms before budgeting.',
 table(['Authority','Publication','Notice value','Scope to verify'],[
 ['Castilla y León',source('cylref','2 Dec 2026'),'€20,699,545.84','Consumables for multiple regional health service sites. The technical schedule determines the covered centres.'],
 ['Vigo health area',source('vigref','16 Dec 2026'),'€1,915,846.71','Successive supplies of consumables. Confirm quantities, ordering and the period covered.'],
 ['Hospital Clínic, Barcelona',source('hcbref','27 May 2026'),'€407,543.75','Compatible optics for hospital operating rooms. Check kinds, quantities, replacements and exchange terms.']
 ],'Spanish result notices · source currencies preserved')+
 fine('All three results list ABEX. A change to direct distribution at group level does not necessarily change the legal name on an individual agreement. Match the named supplier, legal entity and service provider on the contract date.')+
 refs(['acq','Issuer acquisition disclosure'],['esnews','Local announcement'],['sanref','Another mix of equipment and materials'])+
 note('One number to request','Ask for actual invoices by product code and period, matched to attempts, opened but unused packs, reprocessing, changes in stock and applicable rebates. A framework limit or a multi-year award cannot provide that numerator.')+
 `<div class="ir-cross">${jump('systems','Check product numbers','#parts')}${jump('costs','Build a local cash forecast')}${jump('buying','Compare supplier terms','#offers')}</div>`)+
 chinaTenders()+channelStudy()+
 section('federal','US federal purchasing','USAspending records for Intuitive Surgical Inc, recipient identifier LLNKWMBRNH69. The award search covers four contract types and federal actions from 1 October 2007 through the research date. The last base obligation in these results is dated 25 June 2026.',
 callouts([['15,567','Distinct award records','15,697 rows before matching federal record keys'],['14,062','Delivery orders','Plus 1,413 purchase orders and 92 definitive contracts'],['5,360','Da Vinci text matches','Automated screen of award descriptions · not a system count']])+
 table(['Awarding department','Records','Check before using'],[
 ['Defense','12,782','One buyer can place many orders through a common vehicle.'],
 ['Veterans Affairs','2,711','A consolidated order may contain several locations and periods.'],
 ['Health and Human Services','74','A recipient match alone does not establish which product was supplied.']
 ],'Counts are by award key, regardless of award amount or outlay')+
 note('What a $48.1m order covers','The Veterans Affairs delivery order 36C10G24K0080 groups orders from July 2022 to March 2024. The agency records $48,107,581.08 of total obligations. Its outlay field is missing here. To price a system, obtain the order breakdown and the service, equipment and supply schedules.')+
 refs(['usamount','Award · 36C10G24K0080'],['usamountapi','Federal award record'],['usdef','Official search specification'])+
 fine('7,727 outlay fields are blank, 7,099 show zero and 741 are non-zero. Blank and zero must remain distinct. An obligation is a commitment of funds. Even a recorded outlay may span multiple items and need not equal revenue recognised by the supplier in the same year.')+
 `<a class="ir-go primary" href="#us-search">Browse the 15,567 awards ↓</a>`)+
 contractEvidence()+
 section('scope','Where this evidence stops','Purchaser selection, a commercial commitment, a paid invoice and an operating service require different records.',
 detail('TED','How to repeat the search',
 rows([
 ['01','Run five full-text families','Search for Intuitive Surgical, named da Vinci generations, joined spellings and robot terms, da Vinci paired with vendor or robot terms, and names of selected instruments and Ion. The five searches returned 638, 734, 428, 731 and 64 matches. They overlap. TED is the source. whyhumanoid selected, grouped and annotated the results.'],
 ['02','Preserve both levels','Deduplicate on publication number. Keep the 653 entries with a procedure identifier linked to their 458 distinct identifiers. Preserve the rest as individual notices. Besides results and direct awards the extract includes 263 competitions, 51 plans, 26 contract modifications, 23 changes and four consultations.'],
 ['03','Account for missing fields','The structured procedure description is available for 671 notices. Earlier formats and translated headings vary. A named brand in an excluded option, a compatibility clause or a benchmark can trigger a match. Multiple lots can have different outcomes. No market share, sales total or hospital count is inferred.']
 ])+refs(['tedsearch','Search API'],['tedcolumns','Field list'],['teduse','TED reuse terms']))+
 detail('USA','How the federal award count was reconciled',
 fine('Search prime contracts A, B, C and D for the recipient name using three windows ending December 2018, December 2022 and 29 December 2026. The windows yield 6,001, 5,505 and 4,191 records. Merge by generated internal award ID and require the same recipient identifier. Repeated keys matched across all retained fields. There are 15,524 distinct short award numbers. They omit the agency and parent context.')+
 fine('Amounts are award-level snapshots. Calendar filtering selects records, without isolating spending during a period. Classification uses words in descriptions. A missing product marker is unclassified. Recipient-based search misses distributors and subcontracts. Coverage of recent records may lag. No data are inferred for the gap after the latest observed base date.')+refs(['usdef','Search fields'],['https://www.usaspending.gov/search','USAspending search']))+
 `<div class="ir-actions">${go('hospitals','Follow hospital programmes','primary')}${go('financials','Check reported revenue')}</div>`);
}
