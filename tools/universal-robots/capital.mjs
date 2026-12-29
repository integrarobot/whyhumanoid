import {h,fmt,dl,intro,section,jumpbar,note,fine,table,tile,cards,callouts,rows,search,graph,go,jump,project,refs,ref,lines,download,split,finance,contracts,ext} from './kit.mjs';
const m=(n,d=3)=>n==null?'n/a':fmt(n/1000,d);
const pct=(x,y)=>fmt(100*x/y,1)+'%';
const {annual,quarters,interim}=finance;
const [now,prior]=[quarters.at(-1),quarters.at(-5)];
const [oldNine,nine]=interim;
const last=annual.at(-1),prev=annual.at(-2);
const cited=q=>`<span class="ur-links">${q.sources.map((v,i)=>ref(v,q.q===4?i?'Q'+(i+(q.year===2015?1:0)):'10-K':q.q?'10-Q':'10-K')).join(' · ')}</span>`;
const metrics=q=>[h(q.period)+(q.q===4?' *':'')+'<br>'+q.end,m(q.revenue),m(q.pretax),pct(q.pretax,q.revenue),m(q.parentRevenue),q.parentRevenue?pct(q.revenue,q.parentRevenue):'n/a',m(q.parentPretax),q.filed+'<br>'+cited(q)];
const metricTable=(items,caption)=>table(['Period · end','Segment revenue','Segment pre-tax','Pre-tax margin','Group revenue','Segment share','Group pre-tax','Filed · evidence'],items.map(metrics),caption+' · USD millions');
const costs=[['revenue','Revenue'],['cost','Cost of revenue'],['engineering','Engineering and development'],['selling','Selling and marketing'],['admin','General and administrative'],['other','Other segment items'],['pretax','Pre-tax result']];
function bridge(a,b){
 return table(['Robotics',a.period,b.period,'Effect on result'],costs.map(([k,n])=>[n,m(a[k]),m(b[k]),m((k==='revenue'||k==='pretax'?1:-1)*(b[k]-a[k]))]),'USD millions · '+a.period+' to '+b.period)+fine('Originals · '+cited(a)+' / '+cited(b)+'. An expense reduction contributes positively. The final row is the total change.');
}
const cash=()=>table(['Period','Net income','Operating cash','Capital spending','Cash after capex','Cash at close','Filing'],[...annual,...interim].reverse().map(q=>[q.period,m(q.parentNetIncome),m(q.parentOperatingCash),m(q.parentCapex),m(q.parentOperatingCash-q.parentCapex),m(q.parentCash),cited(q)]),'Teradyne consolidated only · USD millions');
export function investment(){
 return intro('NASDAQ · TER / Segment analysis','What does Teradyne disclose?','The factory buys a complete installation. Universal Robots sells an arm and related products through its channel. The shareholder buys Teradyne, whose testing businesses account for most of its sales. Start by separating those three amounts.',go('investment','Read the numbers','primary','#annual')+go('contracts','See the buyer’s bill'))+
 jumpbar([['latest','Latest quarter'],['scope','Who is included'],['bridge','Costs'],['annual','Annual'],['quarterly','Quarterly'],['cash','Group cash'],['decision','Investment tests']])+
 section('latest','A profitable quarter after a loss-making year','The latest quarterly filing in this study covers the period to 27 September 2026. A positive quarter leaves a loss for the first nine months.',
 callouts([['$'+m(now.revenue,1)+'m','Q3 2026 · Robotics sales',pct(now.revenue-prior.revenue,prior.revenue)+' growth year on year.'],['$'+m(now.pretax)+'m','Q3 · Pre-tax profit','Prior year loss of $'+m(-prior.pretax)+'m.'],[pct(nine.revenue,nine.parentRevenue),'9M · Share of group revenue','Robotics includes mobile robots.']])+
 metricTable([prior,now,oldNine,nine],'Like periods')+
 split(dl(lines([
  ['Volume and costs','Management attributes revenue growth to both collaborative arms and mobile robots. It points to higher volume, better mix and lower expenses after restructuring in explaining the recovery. The segment still lost $3.195m before tax in nine months.','terq','terer'],
  ['The denominator changed','Robotics sales rose 31.1% over nine months. Its share of group sales fell from '+pct(oldNine.revenue,oldNine.parentRevenue)+' to '+pct(nine.revenue,nine.parentRevenue)+'. The other businesses grew faster in aggregate.','terq']
 ])),note('Investment reading','The 2026 improvement justifies following the next comparable quarters. The size of one quarter’s profit leaves little room for a weaker product mix. A buyer of TER also needs a view on semiconductor test demand, cash use and the price paid for the whole company. '+ref('tercalls','Results material'))))+
 section('scope','Where does Universal Robots end?','Read each number at the perimeter and date at which it was reported.',
 dl(lines([
  ['2015 to 2017 · Industrial Automation','Teradyne acquired UR on 11 June 2015. The 10-K describes about $284m in cash and up to $65m contingent on results through 2018. UR’s anniversary account rounds the deal to $285m. The FY 2015 segment figures cover the post-acquisition period.','ter15','first','ter17'],
  ['2018 to 2021 · A wider perimeter','MiR and Energid entered the group in 2018. AutoGuide followed in 2019. Treat the segment series as a changing group of activities from this point.','ter18','ter18release','ter19','ter21'],
  ['From 2022 · Robotics','The annual report uses Robotics and describes UR alongside Mobile Industrial Robots, with AutoGuide combined into MiR. The filings do not give a continuous standalone profit series for UR.','ter22','ter25','terq']
 ]))+table(['Year','UR announcement','Reported segment','Both sources'],[[2017,170,'sa2017'],[2021,311,'sa2021'],[2022,326,'salew'],[2023,304,'sa2023']].map(([year,v,k])=>{
  const q=annual.find(r=>r.year===year);
  return [year,fmt(v),m(q.revenue),refs([k,'UR'],[q.sources[0],'Teradyne'])];
 }),'USD millions · selected company figures beside the segment')+
 fine('The announcements round to whole millions and can differ in perimeter. Subtracting the two columns is insufficient to identify MiR sales. There is no estimate of revenue by arm model.'))+
 section('bridge','What closed the gap?','Start from revenue. Subtract the five reported cost lines to reproduce pre-tax results. A decline in “other” can move profit considerably even when repeat orders are unchanged.',
 bridge(prev,last)+bridge(oldNine,nine)+
 split(dl(lines([
  ['FY 2025','The segment lost $99.367m before tax on $308.295m of revenue. Teradyne describes lower sales of arms and mobile robots and a $6m Robotics inventory provision within cost of revenues. Adding that provision to expenses again would count it twice.','ter25'],
  ['First nine months','The pre-tax improvement was $70.082m. Revenue less cost of revenue improved by $36.717m. The remaining $33.365m came from lower expenses on the other four lines, including a $19.968m decline in other segment items.','terq']
 ])),note('Testing a one-point margin change','At Q3 sales of $95.828m, a one percentage point change in gross margin would move the result by about $0.958m with all other expenses fixed. This is larger than Q3’s $0.345m profit. Check pricing, mix and reported charges before assuming a durable margin.')))+
 section('annual','Eleven fiscal years','Industrial Automation through 2021, then Robotics in the annual series. The chart follows the filing perimeter in each year. Use the table for exact values and links.',
 split(graph('Segment revenue',annual.map(q=>[String(q.year),q.revenue/1000]),'USD m',x=>fmt(x,0)),graph('Pre-tax result',annual.map(q=>[String(q.year),q.pretax/1000]),'USD m',x=>fmt(x,0)))+
 metricTable([...annual].reverse(),'Annual observations')+
 fine('2015 combines a partial first segment year with a full group year. We keep FY 2023’s originally reported segment loss of $54.251m. The later comparative in FY 2025 shows $54.252m. '+ref('ter23','Original')+' · '+ref('ter25','Comparative')))+
 section('quarterly','Forty-six quarters from the acquisition','The 35 quarters from 10-Q reports and 11 derived fourth quarters are shown separately in the export. An asterisk marks our calculation.',
 metricTable([...quarters].reverse(),'Quarterly observations')+
 fine('Q4 equals the filed annual figure less that year’s earlier filed quarters. For the segment in 2015 we subtract Q2 and Q3 only because the acquisition occurred in June. We omit the 2015 Q4 group figures. The date for a derived period is the annual filing date. Differences can include changes to prior comparatives.')+
 note('Reconciliation','The three quarterly segment results agree with the nine-month figures in both years. The sum of group pre-tax results in the original quarters falls short of the nine-month comparative by $1,000 in 2025 and $2,000 in 2026. We retain both disclosures without attributing a cause. '+ref('terq','Q3 2026 filing')))+
 section('cash','Whose cash is available?','The group cash flow statements provide context for funding. They do not identify Universal Robots’ cash generation or the cost to support each active cell.',
 cash()+fine('Cash after capex is our subtraction of purchases of property, plant and equipment from operating cash flow. It excludes acquisitions, financing flows and other investing items. Cash at close is cash and cash equivalents, with no deduction for debt. Nine-month figures use the 2026 comparative statement.'))+
 section('decision','What would change the investment view?','Keep evidence about a project separate from evidence about the business model.',
 rows([
 ['Demand','Check repeat orders against channel sales','Teradyne says Robotics sells mainly through distributors and original equipment manufacturers. Ask how much growth is channel inventory, end-user demand, price, exchange rates or mix. Track replacements separately from new sites.',refs('ter25','terq')],
 ['Profitability','Look for a result that survives a slower quarter','Compare gross profit with engineering and selling costs over several quarters. Separate changes in inventory, restructuring and other segment charges. An isolated return to profit cannot establish a full-cycle return.',refs('ter25','terq')],
 ['Value captured','Find where the customer spends the next dollar','The integrator, machine builder and tool vendor can capture recurring work. Ask for the share UR retains from services, software and replacement arms before assigning a recurring-revenue multiple.',fine(project('wst','WST Fab')+' · '+project('bobs','Bob’s Red Mill')+' · '+ref('o-service-plan','Manufacturer plan'))],
 ['Valuation','Price the parent before making a share decision','Update the share price, diluted count, debt, liquid investments, capital needs and through-cycle earnings of each business. Reconcile any separate valuations to group costs. A robotics margin recovery alone is insufficient to value TER.',refs('terq','ter25','secsub')]
 ])+fine('Research dated 29 December 2026. No live market price, price target or personalised investment recommendation. '+download('financials.csv','Download financial series and filing URLs')+' · '+download('segment.json','Source units in JSON')));
}

function contract(r){
 const money=r.value==null?r.basis:r.currency+' '+fmt(r.value,2);
 const us=r.country==='United States';
 const link=r.record?ext(r.record,'Award data (JSON)'):'';
 return `<details class="ir-detail" id="order-${h(r.id)}" data-record="${h(r.id)}" data-filter="${h([r.country,r.type,r.match,r.model].join('|'))}">
 <summary><span>${h(r.country)}<br>${h(r.model)}</span><b>${h(money)} · ${h(r.type)}<small data-status>${h(r.date+' · '+r.buyer+' · '+r.id)}</small></b></summary>
 <div class="ir-in">${dl([
 ['Scope',h(r.scope)],
 ['Basis',h(r.basis+' · '+r.match)+'. '+(us?'Performance start and end dates are contractual. Obligations can change.':'Date shown is the publication of the notice.')],
 [us?'Performance dates':'Publication date',h(r.date+(r.end?' to '+r.end:''))],
 [us?'Awarding agency':'Purchaser',h(r.buyer)],
 ['Named recipient',h(r.supplier||'No single recipient attributed here')],
 ...(r.procedure?[['Procedure identifier',h(r.procedure)]]:[]),
 ['Original record',ref(r.ref,r.id)+(link?' · '+link:'')]
 ])}</div></details>`;
}
export function orders(){
 return intro('Purchasing evidence','What did the buyer order?','An arm with a measuring tool, an installation contract and a replacement joint can all appear in the same search. Look at the scope before using any figure in a budget.',go('contracts','Search 33 records','primary','#register')+go('costs','Calculate a complete cost'))+
 section('prices','Why the amounts differ','Purchases and notices preserve different information. Prices in this sample are historical, in the original currency, with no adjustments for taxes, inflation or geography.',
 table(['Record','Amount and basis','What it includes','What remains open'],[
  [ref('us-w911qx24p0135','US Army · 2024'),'USD 41,555 obligated','UR5e with precision gripper and caliper.','Price of the arm alone, guarding and production acceptance.'],
  [ref('us-1333nd20pnb730820','NIST · 2020'),'USD 63,299.90 obligated','Two UR5e arms, tooling and flange in the recorded scope.','Allocation to either arm. A simple division would also split the accessories.'],
  [ref('us-1232sc18p0650','USDA · 2018'),'USD 30,000 obligated','UR3e supply, delivery and installation at the named facility.','Proof of final acceptance and ongoing operation.'],
  [ref('ted-687059-2026','Riga · 2026'),'EUR 13,298.76 notice result','A gripper set, motors and accessories for a UR10e.','The arm itself falls outside this scope. '+ref('ted-483445-2026','Earlier procedure closed without a winner.')],
  [project('gibbons','JC Gibbons · reported 2022'),'USD 80,000 investment','The public programme includes integration in its figure.','Component prices, ongoing costs and the period over which savings accrued. '+ref('jgnist','Programme account')]
 ],'Four public entries and a separate operator example')+fine('The JC Gibbons account sits outside the award register. The contract values do not set a market price or a minimum budget.'))+
 section('register','Look up a purchase or notice','US rows show net obligations at the check date, with the performance start on the summary line. European rows show publication dates. Open the record to see the supplier, search match, original and limits.',
 search('orders','Search by customer or award','Agency, part, vendor or ID',['Market','Scope','Match strength','Model'])+
 `<div data-cards="orders">${contracts.map(contract).join('')}</div>`+
 fine(download('contracts.csv','Download the 33 records with sources (CSV)')))+
 section('selection','How the register was selected','Keyword matches identify possible records. This is a screened sample of public purchases. There is no global installed-base estimate.',
 dl([
 ['United States · 28 of 40 candidates','USAspending contract types A to D. Performance search window 1 January 2008 to 29 December 2026. We combined the quoted company name with a separate search for UR5E, UR10E, UR3E and UR16E. Each included description and obligation was checked against its award data. Eleven use the brand, nine use a name variant and eight identify only a model. Model-only matches need supplier confirmation.'],
 ['European Union · 5 of 58 candidates','TED full-text search for the company name or the same four model names. The two Latvian notices have distinct procedure IDs. Three Romanian notices refer to one procurement mentioning compatibility with an existing UR5e. We withhold the mixed lot totals and count no new robot for that reference.'],
 ['Coverage limits','The sample keeps interpretable descriptions, including accessories, installation and compatibility records. Different spellings, framework calls, reseller names, private orders and unindexed attachments can all change coverage. The absence of a match cannot establish the absence of a purchase.']
 ])+note('An award is one event','Confirm the serial, delivery, acceptance record and first approved batch separately. Ask for the latest run log before treating any system as active. '+jump('cases','Search the operating accounts.')));
}
