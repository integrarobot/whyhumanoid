import {h,financial,fmt,source,refs,detail,section,note,fine,rows,table} from './kit.mjs';
const a=financial.annual,q=financial.quarters;
const sum=(arr,k)=>arr.reduce((s,x)=>s+x[k],0);
const p=(x,d=1)=>fmt(100*x,d)+'%';
const f=n=>fmt(n,1);
const five=a.slice(-5),ttm=q.slice(-4);
const reference=()=>refs(['q326','Q3 2026 10-Q · cash flow, notes 5 and 6 and pp. 47–48'],['annual25','FY 2025 10-K · notes 4 to 6']);
export const bridgeRows=[
 ['Consolidated net income',2077.1,2173.6],
 ['Depreciation and disposal loss',446.3,559.0],
 ['Amortisation',37.3,85.0],
 ['Investment adjustments',-42.3,-28.1],
 ['Gain on business and asset sales',0,-7.9],
 ['Deferred taxes',58.6,315.9],
 ['Share-based compensation',584.9,632.0],
 ['Trade receivables',-34.2,-103.2],
 ['Inventories',-810.4,-822.0],
 ['Prepayments and other assets',-248.9,-167.7],
 ['Payables',97.0,26.1],
 ['Accrued pay and benefits',-80.2,-149.6],
 ['Deferred revenue',47.6,52.1],
 ['Other liabilities',5.2,631.8]
];
export const capitalRows=a.filter(x=>x.year>=2019).map(x=>{
 const base=x.assets-x.liquid-x.liabilities;
 const prior=a.find(y=>y.year===x.year-1);
 const opening=prior.assets-prior.liquid-prior.liabilities;
 return {year:x.year,filing:x.filing,base,opening,op:x.op*.8,rate:x.op*.8/((opening+base)/2),rd:x.rd,
  fcf:x.fcf,sbc:x.sbc,net:x.fcf-x.sbc,buybacks:x.buybacks,stock:x.stock};
});
export const cashBases=[ttm,five].map((x,i)=>({
 label:i?'FY 2021–25 margins on trailing sales':'Trailing 12 months',
 cfo:sum(x,'cfo'),capex:sum(x,'capex'),sbc:sum(x,'sbc'),revenue:sum(x,'sales'),sales:sum(ttm,'sales'),shares:346.643718
}));
export function reinvestment(){
 const c=capitalRows,final=c.at(-1),delta=y=>(final.op-y.op)/(final.base-y.base);
 const t=(row)=>[row[0],f(row[1]),f(row[2]),f(row[2]-row[1])];
 return section('capital','What changed in cash generation?','Operating cash grew by $1,059.0m in the first nine months of 2026. Other liabilities and deferred taxes together explain $883.9m of the change in the cash flow statement. Both can reverse.',
 note('Follow the liability','Other liabilities contributed $631.8m this period against $5.2m a year earlier. Management cites the litigation accrual and tax timing. The filing does not assign that entire amount to the court case. Deferred taxes contributed a separate $315.9m, up from $58.6m. Together the two year-on-year changes represent 83.5% of the improvement. The remaining $175.1m still contains working capital movements.')+
 detail('01','Reconcile every operating cash movement',table(['USD million','9M 2025','9M 2026','Change'],[...bridgeRows,['Cash from operations',2138,3197],['Cash purchases of productive assets',-377.3,-329],['Simple free cash flow',1760.7,2868]].map(t),'Cash flow bridge · signed contributions, before distributions','numeric')+
 fine('Start with consolidated profit including minority interests. The operating table elsewhere uses profit attributable to the parent. Subtract cash capex once. Asset transfers from inventory and purchases on credit have different cash timing.')+reference())+
 detail('02','Compare reinvestment with the growth in operating income',
 table(['Year','Net capital','Taxed operating income','Return on mean capital','R&D expensed','Free cash flow','Share pay','Cash after share pay','Cash buybacks','End shares, m'],c.map(r=>[source(r.filing,String(r.year)),f(r.base),f(r.op),p(r.rate),f(r.rd),f(r.fcf),f(r.sbc),f(r.net),f(r.buybacks),r.stock==null?'n/a':f(r.stock)]),'Analyst measures · USD million unless stated','numeric')+
 rows([
 ['Definition','An operating proxy','Use total assets less cash, short and long investments and all liabilities. Multiply operating profit by 80% to impose the same illustrative 20% tax each year. Divide by the average of opening and closing net capital. This unlevered approximation treats all liabilities as operating funding. It is sensitive to leases, unusual accruals and how much cash is needed to run the business.'],
 ['Timing','The base year moves the result',`From 2021 to 2025 the increase in tax-adjusted operating income divided by the increase in closing capital is ${p(delta(c.find(x=>x.year===2021)))}. Starting from the depressed 2020 result gives ${p(delta(c.find(x=>x.year===2020)))}. These are endpoint ratios. They cannot establish a return on a new factory, lease or individual project.`],
 ['Research','Keep the development cost in earnings',`The five years to 2025 include $${f(sum(five,'rd'))}m of expensed R&D. Its successful output is largely absent from book capital. Capitalising it would require a useful life, failures and amortisation. Keep the expense intact and examine new products separately.`],
 ['Owners','Separate cash outlay and dilution',`From 2021 through 2025 the company spent $${f(sum(five,'buybacks'))}m on repurchases. Split-adjusted period-end shares still rose from 353.1m at December 2020 to 355.1m at December 2025. Share awards, options and withholding also move the count. The comparison does not imply a repurchase price.`]
 ])+fine('Cash after share pay subtracts the accounting expense as a proxy for the economic cost of awards. It is a sensitivity, not a second cash outflow. Do not also charge the full buyback programme as an expense. Historical share quantities are shown only on a consistent split basis.'))+
 detail('03','Which part of leasing depends on activity?',
 table(['USD million','FY 2024','FY 2025','9M 2025','9M 2026','Trailing 12m'],[
 ['Operating lease revenue',654.2,874.3,632,787,1029.3],
 ['Variable component',338.4,530.9,380,503.8,654.7],
 ['Remainder',315.8,343.4,252,283.2,374.6],
 ['Variable share',...[[338.4,654.2],[530.9,874.3],[380,632],[503.8,787],[654.7,1029.3]].map(([x,y])=>p(x/y))]
 ].map(r=>r.map(x=>typeof x==='number'?f(x):x)),'Revenue of the lessor, including all systems · variable revenue primarily relates to usage','numeric')+
 rows([
 ['Exposure','A busy room matters to the owner','Variable lease revenue was about 63.6% of operating lease revenue over the four quarters to September 2026. It is already part of systems revenue. The remaining balance cannot be equated to future enforceable cash. A hospital may have a minimum fee while the supplier still bears volume risk.'],
 ['Capital','Equipment stays with Intuitive','Operating lease assets at cost grew from $1,579.1m to $2,096.6m in 2025. After accumulated depreciation of $574.5m and $725.2m, carrying value grew 36.5% to $1,371.4m. The FY 2025 report also lists $1,100.9m in future scheduled receipts. Profitability still requires utilisation, servicing, residual value, conversion and loss data by cohort.'],
 ['Credit','A different contract creates a receivable','At September 2026 the sales-type lease schedule shows $358.4m gross less $27.1m of unearned income, leaving $331.3m before losses. Subtract the $2.6m allowance to reach $328.7m net. Of the total increase since December, the acquisition contributed $75.2m at closing. Other movements therefore offset part of that addition.'],
 ['Exit','A customer can later buy the equipment','Intuitive reported about $130m in 2025 lease buyout revenue compared with $109m in 2024. The buyout changes ownership of a system already in use. Counting it as a new installation would inflate deployment growth.']
 ])+reference())+reference());
}
export function ownerCash(field){
 return section('owner-cash','What if cash sets the limit?','An independent sensitivity based on cash that could be distributed after reinvestment. Use the share price, holding period and required return from the earnings model above.',
 table(['Cash basis','Revenue','Operating cash','Cash capex','Simple free cash','Share pay','After share pay','Margin'],cashBases.map((b,i)=>[i?'FY 2021–25 total':'12m to Sep 2026',f(b.revenue),f(b.cfo),f(b.capex),f(b.cfo-b.capex),f(b.sbc),f(b.cfo-b.capex-b.sbc),p((b.cfo-b.capex-b.sbc)/b.revenue)]),'USD million · historical inputs before rescaling','numeric')+
 `<div id="ir-owner"><div class="ir-fields"><label>Starting basis<select id="iv-cashBasis">${cashBases.map((b,i)=>`<option value="${i}" data-values="${h(JSON.stringify(b))}">${h(b.label)}</option>`).join('')}</select></label>
 ${field('cashGrowth','Annual owner cash growth',12,'%',-90,100)}
 ${field('terminalGrowth','Long-run nominal growth',3,'%',-5,10)}
 ${field('awards','Share pay charged to cash',100,'%',0,100)}
 ${field('cashDrag','Additional annual cash needed at base',0,'USD m',0,20000)}
 ${field('oneOff','One-time outflow in year one',0,'USD m',0,50000)}
 </div><div class="ir-toolbar" hidden><button type="button" class="ir-btn" data-cash-reset>Reset cash inputs</button><button type="button" class="ir-btn" data-invest-export>Export both models</button><a href="#valuation">Edit price, term and return</a></div>
 <div data-owner-result aria-live="polite"></div></div>`+
 note('Why the two answers differ','At the original $436.40 price, a ten-year horizon and a 10% return, the 30× exit earnings model requires about 16.0% annual profit growth per share. With a 3% perpetuity and the full cost of share pay, the trailing cash proxy needs about 20.8% annual growth. The cash test allows for annual distributions and values subsequent cash at about 14.7 times the last explicit year. Averaging the two results would hide how much depends on the exit assumptions.')+
 detail('Method','Reproduce the cash test',
 fine('Subtract cash capex, the selected share-pay charge and any extra annual need from operating cash. The five-year option first applies aggregate historical cash and share-pay margins to current trailing sales. A positive extra annual need may represent more maintenance capex or cash tied up in growth. It reduces the starting cash that compounds in every projected year.')+
 fine('Divide by 346.643718 million reference shares. Hold the count constant. Grow annual cash at the selected rate for the forecast period. Deduct a one-time hit only from year one and discount each amount. Add the final recurring cash times one plus long-run growth, divided by the required return less long-run growth, discounted to today. Solve for the first-stage growth that produces the entered price.')+
 fine('The proxy includes earnings on financial assets and consolidated operating cash. No separate treasury balance, financing flows or minority-interest adjustment is added. Acquisitions are outside simple free cash flow. The forecast assumes cash remains available after all spending needed to sustain growth. This can be optimistic if growth needs more leased equipment, inventories or new facilities. Long-run growth must be below the discount rate. The exercise estimates no dividends or promised distribution.')+
 fine('The one-time field starts at zero. Use it for an explicit cash-timing scenario, after considering tax, timing and what has already been paid. Keep the same item out of the annual adjustment. The earnings adjustment above has no effect on this cash model.'))+
 reference());
}
