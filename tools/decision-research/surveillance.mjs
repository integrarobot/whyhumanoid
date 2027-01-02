/* Receipt dates and reference joins are screening aids. No patient narratives or clinical release decisions. */
import {section,h,data,refs,note,fine,dl,table,source,go,root,fmt,graph,detail,jump,rows} from './kit.mjs';
const m=data('surveillance'),d=data('regulatory'),p=data('parts');
export const received=m.receivedByMonth;
export const total=(from,to)=>received.filter(r=>r[0]>=from&&r[0]<=to).reduce((a,r)=>a.map((n,i)=>n+r[i+1]),[0,0,0,0,0,0]);
const notice='https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfres/res.cfm?id=';
const partsOf=n=>new Map(d.recalls.filter(r=>r[2]===n).map(r=>[r[8].match(/\b47\d{4}\b/)?.[0],r]));
const grip=partsOf('95938'),pitch=partsOf('95939'),swap=new Map(m.appendix.map(r=>[r[0],r]));
export const referenceJoin=[...new Set([...swap.keys(),...grip.keys()])].sort().map(k=>{
 const app=swap.get(k),us=grip.get(k),other=pitch.get(k);
 const u=p.udi.filter(d=>d[1]===k&&(!app||app[1]===d[0]));
 if(u.length!==1)throw Error('Ambiguous device identifier '+k);
 const [di,,,name]=u[0],printed=p.catalog.filter(c=>c[2]===k);
 return [k,di,name,app?.[2]||'',us?.[0]||'',us?notice+us[1]:'',other?.[0]||'',other?notice+other[1]:'',printed.map(c=>c[1]).join(' | ')];
});
const date=y=>y===2026?'2026 Jan–Nov':String(y);
const reportRow=(y,eleven=false)=>{
 const [sum,other,injury,death,mal,blank]=total(y+'-01',y+(eleven?'-11':'-12'));
 return [eleven?y+' Jan–Nov':date(y),...[sum,mal,injury,death,other,blank].map(x=>fmt(x))];
};
const labels=['Received','Reports','Malfunction','Injury','Death','Other','Blank'];
export const noticesData=m;
export function surveillance(){
 const recent=received.filter(t=>t[0]>='2022-01');
 const q=m.queries;
 const coded=(a,label)=>a.map(([y,link,x])=>[source(link,date(y)),...label.map(k=>fmt(x[k]))]);
 const reports=['Manufacturer report','User Facility report','Voluntary report'];
 const problemTags=Object.keys(m.problems[0][2]);
 return section('maude','What changed in the FDA reports?','In 2025 the FDA received 36,549 more matching reports than in 2024. The malfunction category accounts for 36,508 of the increase. A reporting spike is a reason to investigate. This dataset cannot measure the likelihood of harm.',
 graph('Reports received by month',recent.map(r=>r.slice(0,2)),'Jan 2022 to Nov 2026')+
 fine('The search matches “Intuitive Surgical” in a device manufacturer field. It includes instruments and different platforms, can include other manufacturers in the same report and may miss other spellings. The date is when the FDA received a report. A field value of “Death” or “Injury” describes the report classification. It does not establish cause.')+
 table(labels,[2022,2023,2024,2025].map(y=>reportRow(y)).concat([reportRow(2025,true),reportRow(2026,true)]),'MAUDE · receipt counts by event type. Compare the final two rows only with each other.')+
 note('The same total can hide a change in mix','January to November 2026 had 34 fewer reports than the corresponding period in 2025. Reports coded as injury increased by 564 while malfunction reports fell by 703. No comparable count of devices used, attempts or patients is available in these reports. Never divide by Intuitive’s worldwide procedure estimate to compare patient risk.')+
 detail('Source mix','Who filed, and which problems appear in the data?',
 table(['Received','Manufacturer','User facility','Voluntary'],coded(m.reporters,reports),'Reporting sources. Each period links to the live count query.')+
 fine('The manufacturer group rose by 36,745 between 2024 and 2025. Facility and voluntary submissions together fell by 196. These are reporting channels. A report might be based on a complaint from a customer.')+
 table(['Receipt year','Split, cut or torn','Frayed','Break','Fragmentation','Persistent visual prompts','Output'],coded(m.problems,problemTags),'Selected product problem terms. Reports may carry several terms.')+
 fine('Material split, cut or torn rose from 704 to 26,881 reports in the two calendar years. That label does not identify a grip cable. These figures cannot isolate an instrument, an event or the effect of a specific corrective action.'))+
 detail('Method','Reconcile the time series, the source and a published study',
 table(labels,Array.from({length:13},(_,i)=>reportRow(2009+i)),'2009 to 2021 · same query and fields')+
 dl([
 ['Source window',`The ${source('mdmaudeapi','API overview')} lists 2009 as a start year. The actual count query also returns 2,122 earlier receipts back to February 2000. Across all dates the event-type and reporting-source queries each return 157,887. We restrict the comparable monthly export to 155,765 reports from January 2009 through 30 November 2026. Data update ${h(m.sourceUpdate)}. This choice does not establish constant coverage.`],
 ['Revisions',`FDA reporting includes mandatory and voluntary reports. Supplemental information can change a report. Initial and follow-up indicators overlap. Some eligible malfunctions can be grouped under ${source('mdmauderep','summary reporting')}. Do not add successive downloads, equate a report with one incident, or use these data to rank devices.`],
 ['Historical check',`In ${source('mdstatement','March 2013')}, Intuitive attributed a rise in reports to a September 2012 change in reporting practices. This explanation belongs to that period. We have no equivalent evidence here to explain the entire 2025 change.`],
 ['Different cohorts',`A ${source('mdpaper','published da Vinci analysis')} identified 66,651 reports for January 2015 to June 2025. Our broader manufacturer screen counts 70,957 receipts over these months. The search, timing and selection rules differ. The gap cannot be assigned to another platform or interpreted as missed cases.`],
 ['Decision', 'Ask the supplier and hospital safety lead for the affected reference, local incidents with exposed sets and procedures, return records, revisions, unresolved failures, context and verification of the corrective action. Keep local event rates separate from this reporting series.']
 ])+
 refs(['mdmaude','FDA limitations and updates'],['mdfields','openFDA field definitions'],[q.all,'All receipt dates'],[q['event-type'],'Event types'],[q['report-source-code'],'Sources'],[q.malfunction,'Malfunction'],[q.injury,'Injury'],[q.death,'Death'],[q.other,'Other']))+
 fine('Do not rely on openFDA for medical care decisions. Check current regulatory notices and local reporting requirements. Live queries can change.')+
 `<div class="ir-actions"><a class="ir-go" href="${root}data/fda-months.csv" download>Monthly counts and queries ↓</a></div>`)+
 section('returns','When two returned instruments yield one replacement','A field action can remove capacity from two rooms at once. The replacement settlement may cover the uses left on two tools with one physical unit. Check both the number of instruments and remaining uses.',
 rows([
 ['US · Dec 2024','Two cable issues, two event numbers',`The FDA lists 37 products in grip-cable event 95938. References 470207 and 470318 also occur in pitch-cable event 95939. Keep both records. A shared product number does not make the corrective actions interchangeable.`,refs(['mdclip','Grip · 470327'],['md95939','Pitch · 470207'],['md95939b','Pitch · 470318'])],
 ['Ireland · Feb 2026','Which designs are available?',`The Irish regulator hosts an Intuitive update addressing eight product references for grip cables. The pitch-cable communication uses a different identifier. Record the notice revision, model, item, lot, country and any later amendment.`,refs(['mdhr','ISIFA2024-09-C'],['mdpnotice2','ISIFA2024-10-C · Swiss record'],['mdpnotice','German regulator · updated notice'])],
 ['Switzerland · 1 Sep 2026','Trace every unit across sites',`Intuitive identifies six additional references above its own 0.5% complaint threshold and includes other products as a precaution. Its example pools three and five remaining uses into one replacement of the same type after verification. Replacements are based on remaining lives, with rounding where applicable. This term belongs to that notice.`,refs(['mdexp','Intuitive via Swissmedic · pp. 1, 3, 5–6'])],
 ['Buyer’s question','Can two rooms still run at once?',`Check the location of each set, any transfers, processing time, usable spares on site, shipping and replacement dates, cancelled lists and who pays the difference. A no-charge replacement can still leave the hospital short of a concurrent set. Request signed closure from each receiving service.`,go('costs','Test room capacity','','#ir-calendar')]
 ] )+
 note('35 common references out of 40 distinct numbers',`Appendix A of the Swiss notice has 38 numbers, three absent from the US grip-cable group (470048, 470190, 470400). Two US numbers are absent from this appendix (470207 and 470318). Different dates, notices and markets can produce different lists. Never use a missing match to clear a unit.`)+
 detail('Reference check','Compare 40 item numbers across the two markets',
 table(['Number and US device ID','US device name','Swiss grip appendix','US grip · 95938','US pitch · 95939'],referenceJoin.map(([k,di,name,sw,g,urlG,p,urlP])=>[jump('systems',k,'#lookup=udi&q='+di)+'<br>'+h(di),h(name),sw||'Absent here',g?source(urlG,g):'Absent here',p?source(urlP,p):'Absent here']),'Screening only. Follow the notice and its local revisions for the actual scope.')+
 fine(`All 38 identifiers in the Swiss appendix match a US model and device identifier after padding to 14 digits. The six marked references and the eight February entries describe separate groups in the notice. A complete match still cannot establish the affected version or lot. Read the footnotes for 471405 and 470179. The list preserves leading zeros in the displayed identifiers. ${source('mdexp','Read the source appendix')}.`))+
 fine(`Check the disputed code 470246 against the ${source('md95938a','US recall record')}, the Swiss appendix and the ${jump('systems','instrument catalogue','#parts')}. Both safety sources identify the retractor. The catalogue also prints that number against another instrument. Hold the disputed line until the exact reference is confirmed in writing.`)+
 `<div class="ir-actions"><a class="ir-go" href="${root}data/instrument-field-actions.csv" download>Reference comparison ↓</a></div>`);
}
