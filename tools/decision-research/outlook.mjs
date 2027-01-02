import {h,data,financial,source,refs,fmt,root,section,callouts,go,detail,table,fine,note} from './kit.mjs';
const a=financial.annual,c=data('operating').values;
export const outlook=data('outlook');
const q=outlook.updates.at(-1),byYear=y=>a.find(t=>t.year===y);
const amount=i=>c.adjSGA[i]+c.adjRD[i];
export const basis={
 asOf:q[0],source:q.at(-1),prior:{calls:c.procedures[12],q4Calls:c.procedures[7],costs:amount(12),q4Sales:c.rev[7]},
 stub:{calls:c.procedures[13],sales:c.rev[13],gross:c.adjOp[13]+amount(13),costs:amount(13)},
 ranges:{volume:q.slice(1,3),margin:q.slice(3,5),spend:q.slice(5,7)}
};
const range=(x,y)=>x===null?'No range':x+'–'+y+'%';
export const ledger=outlook.january.map(([day,lo,hi,_,est,precision,ref],i)=>{
 const yr=+day.slice(0,4),next=outlook.january[i+1],previous=byYear(yr-1),result=byYear(yr);
 const calculated=result?100*(result.procedures/previous.procedures-1):null;
 const comparison=yr===2020?'Withdrawn':lo===null?'No range':!result?'Year open':calculated>hi?'Above':calculated<lo?'Below':'Inside';
 return {day,yr,ref,initial:[lo,hi],reported:next?.[3]??null,next:next?.[6]??null,calculated,comparison,
   priorYearRevenue:{est,precision,sales:previous.sales,filing:previous.filing}};
});
export const guidanceTable=outlook.updates.map(([day,u,v,g,j,e,f,t,b,ref])=>[source(ref,day),range(u,v),range(g,j),range(e,f),t===null?'Excluded new tariffs':t.toFixed(1)+'%'+(b?' ± '+b+' pp':'')]);
export function expectations(){
 return section('outlook','What would the last quarter have to deliver?','On 20 October 2026 Intuitive expected worldwide da Vinci procedure growth near the midpoint of 14–15% for the year. Its three months to September recorded 906,000 estimated procedures. The fourth quarter is still open at the research date.',
 callouts([['≈952,000','Lower end','14% full-year growth'],['≈968,000','Midpoint','14.5% full-year growth'],['≈984,000','Upper end','15% full-year growth']])+
 fine(`3,153,000 procedures in 2025 × (1 + annual growth) less 2,642,000 in the first nine months of 2026. These implied thresholds use rounded totals. Ion is outside this calculation. ${source(q.at(-1),'Company outlook')} · ${source('irdata','Operating tables')}.`)+
 `<div class="ir-result" id="ir-quarter" hidden data-inputs="${h(JSON.stringify(basis))}">
 <h3>Test a fourth-quarter scenario</h3>
 <p>Start with Q4 2025 sales held flat and a rounded volume close to the growth midpoint. Both inputs are illustrations, independent of the long-term valuation below.</p>
 <div class="ir-fields">
 <label>Q4 da Vinci procedures<input type="number" step="1" autocomplete="off" value="968000" required min="0" max="100000000" id="iv-q4cases"></label>
 <label>Q4 group revenue, USD m<input type="number" step="any" autocomplete="off" value="${basis.prior.q4Sales}" required min="1" max="1000000" id="iv-q4sales"></label>
 </div>
 <div aria-live="polite" id="iv-q4output"></div>
 <div class="ir-actions"><button type="button" class="ir-btn" id="iv-q4reset">Reset</button><button type="button" class="ir-btn" id="iv-q4export">Download the calculation ↓</button></div>
 </div>`+
 detail('Method','How to reconcile costs and margin',
 table(['Measure','Prior year','First nine months of 2026','Implied fourth quarter'],[
 ['da Vinci procedures','3,153,000 · Q4 849,000','2,642,000','Annual target less nine months. Check against the same quarter a year earlier.'],
 ['Group gross profit, adjusted','Margin of 67.6%','$6,032.6m on $8,711.8m of revenue','Target margin × scenario full-year sales less nine-month adjusted gross profit. Divide the balance by scenario Q4 revenue.'],
 ['Operating costs, adjusted','$3,039.2m','$2,468.1m','Prior full year × (1 + guided cost growth) less nine-month costs.']
 ])+fine('Adjusted costs are adjusted SG&A and R&D. Nine-month adjusted gross profit is adjusted operating income plus those costs. This avoids multiplying by a rounded margin. The issuer’s non-GAAP measures exclude expenses borne by shareholders. The three rows are separate arithmetic tests. Guidance endpoints need not occur together.'))+
 detail('Eight updates','Which assumptions changed after January?',
 table(['Release','da Vinci growth','Adj. gross margin','Adj. cost growth','Tariff impact / sales'],guidanceTable,'Annual ranges for the calendar year of each release. Each date links to the original exhibit.')+
 fine('In October 2026 the company specified that its tariff estimate excluded recognised refunds. January 2025 excluded new tariffs. The other percentages show the effect assumed in each release, including a tolerance where stated.')+
 note('2025 illustrates the distinction','The company reported 18% procedure growth, 67.6% adjusted gross margin and approximately 12% adjusted cost growth. Rounded procedure counts imply 17.52% growth, almost exactly the October upper bound of 17.5%. The gross margin was 0.1 percentage point above the latest range. Small apparent gaps may reflect rounding.'))+
 note('Investigate the initial range','From 2015 through 2025, nine comparable January preliminary releases gave a da Vinci volume range that remained relevant to the exercise below. Growth calculated from published annual counts finished above the initial upper end in all nine. The 2020 range was withdrawn and the January 2021 release supplied no comparable range. This small, selected history gives no probability for 2026.')+
 detail('2015 to 2026','Check the opening range against the outcome',
 table(['Target year','January range','Issuer’s next January estimate','From annual counts','Against initial range'],ledger.slice().reverse().map(r=>[r.yr,source(r.ref,range(...r.initial)),r.next?source(r.next,r.reported+'%'):'Open',r.calculated===null?'Pending':source(byYear(r.yr).filing,fmt(r.calculated,2)+'%'),r.comparison]),'Worldwide da Vinci procedures. Click a range, estimate or calculated rate for the source.')+
 fine(`This test uses the first January preliminary results release for each year from 2015. The comparison uses rounded annual procedure totals from the filings. Each January document can describe one year’s results and the next year’s guidance. We retain ${source(outlook.withdrawn,'the 8 April 2020 withdrawal')}. The company’s percentages can be based on unrounded figures and can change with later estimates. This exercise cannot measure the accuracy of intervening calls, the final revised range or consensus.`))+
 detail('Reconciliation','Were the January revenue estimates precise enough?',
 table(['FY','Preliminary, USD m','10-K, USD m','Difference, USD m','Preliminary precision'],ledger.slice().reverse().map(({yr,ref,priorYearRevenue:r})=>[yr-1,source(ref,fmt(r.est)),source(r.filing,fmt(r.sales,1)),fmt(r.sales-r.est,1),'$'+r.precision+'m']),'January preliminary annual revenue compared with the reporting year in the annual series.')+
 fine('These twelve preliminary figures are within half their printed reporting increment of the annual amounts. For example, the 2025 preliminary $10.06bn and later $10,064.7m differ by $4.7m. A rounded release is unsuitable for a precise cash or margin reconciliation.'))+
 `<div class="ir-actions"><a class="ir-go" href="${root}data/annual-outlook.csv" download>Download the annual record ↓</a><a class="ir-go" href="${root}data/outlook-updates.csv" download>Download the revisions ↓</a>${go('financials','Check operating data','','#movements')}</div>`);
}
