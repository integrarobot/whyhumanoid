import model from '../../assets/universal-robots/cost-engine.js';
import {h,dl,intro,section,jumpbar,note,fine,table,rows,jump,project,refs,ref,lines,download} from './kit.mjs';
const definitions={
 setup:'Paid setup also stops the machine.',
 wait:'Includes waiting for help and release to production.',
 hands:'One person, within the lost interval.',
 routine:'Loading, inspection, refills and paid cover. Exclude setup and fault minutes.',
 cycle:'One attempt per cycle, excluding the separate stops.',
 wage:'Use the same labour basis for both options.',
 otherAnnual:'All-in cost to supply the required annual quantity.',
 otherExit:'Use a negative amount for net proceeds.'
};
const field=k=>{
 const [name,min,max,integer]=model.fields[k];
 return `<label>${h(name)}${definitions[k]?' <span>'+h(definitions[k])+'</span>':''}<input name="${k}" required autocomplete="off" type="number" step="${integer?1:'any'}" min="${min}" max="${max}" inputmode="${min<0?'text':'decimal'}"></label>`;
};
export function costs(){
 return intro('Purchasing / Total cost of ownership','What will a good part cost?','An unattended machine can make money if the shop has the orders, the cell keeps running and the alternative costs more. Start with the number of pieces the customer will accept.')+
 jumpbar([['scenario','Calculator'],['example','Worked example'],['rules','Method'],['evidence','Evidence']])+
 section('scenario','Compare two ways of filling the same order','Use one currency, base date and tax basis throughout. Enter quotes and time studies, or load the fictional example. No prices are prefilled. The calculation runs in your browser.',
 `<div data-ur-cost class="ur-panel">
 <div class="ir-actions"><button type="button" class="ir-btn" data-example>Load example</button><button type="button" class="ir-btn" data-clear>Clear values</button></div>
 <p data-kind class="ir-fine">No scenario loaded.</p>
 <div class="ir-fields"><label>Currency or accounting unit<select name="currency">${'EUR USD GBP CAD AUD NZD DKK PLN SEK JPY CNY INR BRL MXN CHF MYR Other'.split(' ').map(v=>`<option>${v}</option>`).join('')}</select></label></div>
 ${model.groups.map(([title,keys])=>`<fieldset><legend>${h(title)}</legend><div class="ir-fields">${keys.map(field).join('')}</div></fieldset>`).join('')}
 <div class="ir-actions"><button type="button" class="ir-btn" data-compute>Calculate comparison</button><button type="button" class="ir-btn" data-export disabled>Save scenario (.json)</button><button type="button" class="ir-btn" data-print>Print</button></div>
 <div role="status" data-error></div><div class="ir-result" tabindex="-1" data-estimate hidden></div></div>
 <noscript><p>JavaScript is required for the local calculator. The worked example and formulae below can be used without it.</p></noscript>`+
 fine('Use only non-sensitive information. The calculator has no submission or storage service. Save a copy before navigating away. Use a separate cash flow schedule for financing or irregular payments.'))+
 section('example','What if help takes an hour?','A fictional workshop needs 16,000 accepted parts per year for five years. All inputs are teaching assumptions in euros. They are unrelated to the prices in the case register.',
 table(['Item','15 minutes lost per stop','60 minutes lost per stop'],[
 ['Schedule','230 days × 2 shifts × 8 hours','Same'],
 ['Losses per shift','30 min setup + 2 × 15 min','30 min setup + 2 × 60 min'],
 ['Production time','420 minutes','330 minutes'],
 ['Capacity at ten minutes per attempt and 98% yield','18,933 good units per year','14,876 good units per year'],
 ['Unfilled order','0','1,124 good units per year'],
 ['Undiscounted cost per required good unit','€4.44 cell vs €4.88 alternative','Withheld. The two routes no longer supply equal volumes.']
 ],'Only the time to restore production changes')+
 fine('In both scenarios a person spends ten minutes on each interruption. In the slower case the rest of the hour is lost to waiting. The example uses €75,500 upfront, €5,200 fixed annually, €32 per paid hour, €1.80 per attempt and €2,400 net removal cost. The alternative costs €78,000 a year. '+download('illustration.json','Download the complete inputs.')))+
 section('rules','How to reproduce the comparison','One task, a stable shift pattern and a single operator equivalent. Output and costs are annual unless stated.',
 dl([
 ['Capacity','Deduct setup and the mean interruption count times lost minutes from each shift. Divide productive seconds by cycle seconds and round down to whole attempts per shift. Multiply by scheduled shifts and first-pass yield, then round down. No credit for rework or spare capacity.'],
 ['Paid time','Count setup, routine cover and hands-on interruption minutes across all scheduled shifts. Routine attention can overlap machine time. Include coverage still paid when idle. If the person remains on payroll, reallocation only becomes a cash saving if expenditure actually falls.'],
 ['Operating cost','Required attempts equal good annual demand divided by first-pass yield, rounded up. Charge variable costs only on those attempts. Add scheduled labour and fixed costs even if the machine has unused capacity. Use a consistent convention for shared costs and materials in the alternative.'],
 ['Total and unit cost','Add initial investment, years of operating costs and removal less resale at the end. Divide by the total good parts required over the horizon. Treat the alternative the same way. When capacity is insufficient we suppress cost comparisons until the missing work has a priced solution.'],
 ['Present value','Initial outlays occur now. Discount annual costs at each year end and final net costs at the horizon. A positive difference equals alternative present cost less cell present cost. The break-even alternative annual cost holds the other initial and closing payments fixed.'],
 ['Stress tests','The tool compares the same order with 50% longer downtime and with ten additional staff minutes per shift. A capacity failure blocks that scenario. Averages omit clustered faults, ramp-up, uncertain demand, financing, taxes, inflation and safety constraints. Include covered costs consistently or analyse them separately.']
 ]))+
 section('evidence','Which numbers can a buyer reuse?','Use the mechanics of the comparison. Replace the amounts and rates with evidence from your own plant.',
 dl(lines([
  ['JC Gibbons','An $80,000 investment and $25,000 in reported savings since implementation lack a common annual period. Dividing the two cannot establish years to payback. '+project('gibbons','Check the loan and assessment.'),'jgnist','gibbons'],
  ['Schaeffler','The account reports $150,000 in annual savings alongside reassignment of a person. Ask for the change in paid hours, contribution elsewhere, rejects and operating cost. '+project('schaeffler','See the line assumptions.'),'sch'],
  ['Raumland','The webinar advertises a 14-month return. The underlying cash schedule remains unavailable. '+project('raumland','Examine the pallet exchange.'),'rmpost','rmi']
 ]))+fine(jump('contracts','Which public purchases include tooling?')+' · '+jump('buying','Get an itemised offer.')));
}
