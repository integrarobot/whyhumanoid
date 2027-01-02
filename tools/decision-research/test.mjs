import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const M=require('../../assets/decision-research/core.js');
const read=f=>JSON.parse(readFileSync(new URL(f+'.json',import.meta.url)));
const {annual,quarters}=read('statements');
const filings=read('filings'), xbrl=read('xbrl'), ids=new Set(filings.map(x=>x[0]));
const near=(x,y,d=.21,tag='')=>assert.ok(Math.abs(x-y)<d,`${tag} ${x} vs ${y}`);
const sum=(list,metric)=>list.reduce((s,x)=>s+x[metric],0);
test('SEC inventory and catalogue have provenance. No gaps in the selected periods',()=>{
  assert.equal(annual.length,26);assert.equal(quarters.length,107);
  assert.equal(filings.length,2399);assert.equal(ids.size,filings.length);
  assert.equal(xbrl.length,601);assert.equal(xbrl.reduce((s,x)=>s+x[4].length,0),28249);
  for(const [,tag,,unit,values] of xbrl) for(const [accn,,end,n] of values){
    assert.ok(ids.has(accn)&&tag&&unit&&end&&Number.isFinite(n),accn+' '+tag);
  }
  for(const [i,y] of annual.entries())assert.equal(y.year,2000+i);
  for(const [i,q] of quarters.entries()){
    assert.equal(q.year,2000+Math.floor(i/4));assert.equal(q.q,1+i%4);
    if(q.q===4)assert.ok(q.derived&&q.eps==null&&q.shares==null);
  }
  for(const s of annual.concat(quarters)){
    assert.ok(ids.has(s.accession));assert.ok(s.filing.startsWith('https://www.sec.gov/'));
    for(const src of Object.values(s.sources)) for(const key of src.slice(1))if(/^\d{10}-/.test(key))assert.ok(ids.has(key),key);
  }
});
test('Accounting identities and no double counting of leasing revenue',()=>{
  for(const r of annual.concat(quarters)){
    for(const [a,keys] of Object.entries({sales:['instruments','systems','service'],recurring:['leaseRevenue','service','instruments'],liquid:['cash','short','long']})){
      if(r[a]!=null&&keys.every(k=>r[k]!=null)) near(r[a],keys.reduce((s,k)=>s+r[k],0),.21,r.end+' '+a);
    }
    if(r.fcf!=null)near(r.fcf,r.cfo-r.capex,.11,r.end+' FCF');
    if(r.cost!=null&&r.gross!=null)near(r.sales,r.cost+r.gross,.11,r.end);
    if(r.leased!=null&&r.placed!=null)assert.ok(r.leased<=r.placed);
  }
});
test('Calendar quarter flows reconcile with independently indexed annual rows and closing stocks',()=>{
  for(const y of annual){
    const group=quarters.filter(q=>q.year===y.year);
    assert.equal(group.length,4);
    for(const k of 'sales gross op profit rd sga cfo capex fcf sbc buybacks placed trade leased procedures ionPlaced biopsies dv5placed instruments systems service recurring leaseRevenue'.split(' ')){
      if(y[k]!=null&&group.every(q=>q[k]!=null))near(y[k],sum(group,k),.21,y.year+' '+k);
    }
    for(const k of 'dv dv5 ion assets cash inventory stock'.split(' '))if(y[k]!=null&&group[3][k]!=null)near(y[k],group[3][k],.11,k);
  }
});
test('Independent bridge to September 2026 via nine months and FY 2025',()=>{
  for(const [k,n] of Object.entries({sales:11578,gross:7779.5,profit:2957.2,op:3284.1,fcf:3598,cfo:4089.5,capex:491.5,
    instruments:6877,systems:2890.7,service:1810.3,recurring:9716.6,leaseRevenue:1029.3,
    procedures:3491000,placed:1977,trade:559,leased:1038,biopsies:180500,sbc:835.3,buybacks:4620.2})){
    near(sum(quarters.slice(-4),k),n,.01,k);
    near(annual.at(-1)[k]+sum(quarters.slice(-3),k)-sum(quarters.slice(-7,-4),k),n,.21,k);
  }
  assert.equal(quarters.at(-1).dv,12094);assert.equal(quarters.at(-1).ion,1152);
  assert.equal(quarters.at(-1).dv-quarters.at(-2).dv,384);
});
test('Distinct regulatory records and site status',()=>{
  const {recalls,premarket}=read('regulatory');assert.equal(recalls.length,277);assert.equal(new Set(recalls.map(r=>r[2])).size,122);
  assert.equal(premarket.length,201);assert.equal(new Set(premarket.map(r=>r[0])).size,201);
  const pages=read('website');assert.equal(pages.length,592);assert.equal(pages.filter(p=>p[5]).length,584);
  assert.equal(new Set(pages.map(p=>p[0])).size,pages.length);
});
test('Unknown is distinct from zero and each option stands on its own',()=>{
  const example=M.example;
  for (const mode of ['purchase','lease']) {
    assert.equal(M.model({},mode).status,'not_estimable');
    for (const key of M.shared.concat(mode==='purchase'?M.buyKeys:M.rentKeys)){
      for(const value of [null,NaN,Infinity,undefined,'',-1])assert.ok(M.model({...example,[key]:value},mode).missing.includes(key),key);
    }
  }
  assert.equal(M.model({...example,leaseUse:null},'purchase').status,'estimated');
  assert.equal(M.model({...example,price:null},'lease').status,'estimated');
  assert.equal(M.model({...example,completion:0},'purchase').costPerCompleted,null);
  assert.equal(M.model({...example,duration:1.5},'lease').status,'not_estimable');
});
test('Same demand, conversions, service cover, ramp and floor. Manual two-year example',()=>{
  const a={...Object.fromEntries(Object.keys(M.fields).map(k=>[k,0])),years:2,demand:100,minutes:800,duration:10,
    availability:100,ramp:50,completion:75,alternative:100,price:2000,upkeep:100,covered:1,parts:20,
    other:10,fallback:30,residual:100,minimum:70,leaseUse:20,leaseFixed:40};
  const b=M.model(a,'purchase'),l=M.model(a,'lease');
  assert.equal(b.capacity,80);assert.deepEqual(b.rows.map(x=>x.completed),[30,60]);
  assert.equal(b.pvProgram,2000+120*30+30*30+100-100);
  assert.equal(b.pvPortfolio,b.pvProgram+110*100);assert.equal(b.pvIncrement,b.pvProgram-9000);
  assert.equal(l.pvProgram,150*20+2*40+120*10+30*30);
  assert.deepEqual(l.rows.map(x=>x.unusedMinimum),[30,0]);
  near(M.model({...a,discount:10},'purchase').pvProgram,2000+1500/1.1+3000/1.21,.00001);
});
test('Cash break-even reproduces exhaustive integer search for bounded cases',()=>{
  for(const r of [0,35,90,100])for(const alt of [800,2200,2700,4500])for(const years of [1,6])for(const mode of ['purchase','lease']){
    const a={...M.example,years,ramp:r,alternative:alt};
    let answer=null;
    for(let i=1;i<=M.model(a,mode).capacity;i++)if(M.model({...a,demand:i},mode).pvIncrement<=1e-6){answer=i;break}
    assert.equal(M.breakEven(a,mode),answer);
  }
});
test('Investment sensitivity is reversible and zero-growth bridge reproduces trailing figures',()=>{
  const a={price:436.40,earnings:2957.2/346.643718,years:10,growth:12,multiple:30,required:10};
  const b=M.valuation(a);near(M.valuation({...a,growth:b.impliedGrowth}).presentPrice,a.price,.000001);
  assert.equal(M.valuation({...a,earnings:0}),null);
  const c=M.bridge({volume:0,value:0,placements:0,asp:0,service:0,margin:2957.2/115.78,shareChange:0,years:10});
  near(c.sales,11578,.001);near(c.eps,a.earnings,.00001);
});

import {validate,example as sample} from './model.mjs';
test('The evidence schema checks source links, dates, cost scope, enums and type edges',()=>{
  assert.deepEqual(validate(sample),[]);
  for(const mutate of [
    x=>x.claims[0].sourceIds=['missing'],
    x=>x.claims[0].stage='merely-hoping',
    x=>x.sources[0].url='javascript:alert(1)',
    x=>x.claims[0].scope.facility=null,
    x=>x.claims[0].asOf='2026-02-29',
    x=>x.claims[0].metrics[0].denominator=0,
    x=>x.claims[0].metrics[0].value=Infinity,
    x=>x.claims[0].metrics[0].currency='USD',
    x=>x.claims[0].status='independently-confirmed',
    x=>x.claims[0].contradicts=['example-one'],
    x=>x.sources.push(x.sources[0])
  ]){const x=structuredClone(sample);mutate(x);assert.ok(validate(x).length);}
});
test('Delay consumes the contract clock, cover and minimum without creating operating volume',()=>{
  const a={...M.example,years:3,demand:240,lag:6,ramp:50};
  assert.deepEqual(M.model(a,'purchase').rows.map(r=>r.attempts),[60,180,240]);
  const b={...a,lag:14};
  assert.deepEqual(M.model(b,'lease').rows.map(r=>r.attempts),[0,100,220]);
  assert.deepEqual(M.model(b,'purchase').rows.map(r=>r.fee),[0,a.upkeep,a.upkeep]);
  const c={...b,lag:36};
  assert.equal(M.breakEven(c,'lease'),null);
  const r=M.model(c,'lease');assert.equal(r.completed,0);assert.equal(r.costPerCompleted,null);
  assert.equal(r.rows[0].unusedMinimum,c.minimum);
  assert.equal(r.rows[0].fee,c.leaseFixed+c.leaseUse*c.minimum);
  for(const lag of [1,6,14,24,30])for(const mode of ['purchase','lease']){
   const cfg={...a,lag,alternative:9500,ramp:41};
   let answer=null;
   for(let n=1;n<=M.model(cfg,mode).capacity;n++){
    const v=M.model({...cfg,demand:n},mode);
    if(v.completed>0&&v.pvIncrement<=1e-6){answer=n;break;}
   }
   assert.equal(M.breakEven(cfg,mode),answer);
  }
});

test('The investor tables reconcile additions, operating leases, procedures and the GAAP bridge',()=>{
 const cube=read('operating'),v=cube.values;
 assert.equal(Object.keys(cube.labels).length,112);
 for(const [k,series] of Object.entries(v)){
  assert.ok(cube.labels[k]&&cube.page[k]>=2&&cube.page[k]<=10);assert.equal(series.length,14);
  assert.ok(series.every(Number.isFinite));
 }
 for(let i=0;i<14;i++){
   for(const [key,components] of Object.entries({
      rev:'inst machines service',rec:'inst service lease',ionRev:'ionInst ionSys ionService',
      usRev:'usInst usSvc usSys',ouRev:'ouInst ouSvc ouSys',
      placed:'x2 x1 xi2 xi1 five2 five1 sp',usPlaced:'usX1 usXi1 usXi2 us51 us52 usSP',ouPlaced:'ouX1 ouX2 ouXi1 ouXi2 ou51 ou52 ouSP',
      base:'opening placed out',usBase:'usOpen usPlaced usOut',ouBase:'ouOpen ouPlaced ouOut',
      procedures:'usProc ouProc',ionBase:'ionStart ionP ionOut',
      adjProfit:'profit stockPay incentive amort facility litigation gains acq assets taxAdj jvAdj'
   }))near(v[key][i],components.split(' ').reduce((n,k)=>n+v[k][i],0),.21,key+' '+cube.periods[i]);
   for(const [total,parts] of [['rev',['usRev','ouRev']],['base',['usBase','ouBase']],['ionBase',['ionUS','ionOU']],['placed',['usPlaced','ouPlaced']],['use',['usUse','ouUse']],['fixed',['usFixed','ouFixed']]])near(v[total][i],parts.reduce((n,k)=>n+v[k][i],0),.21,total+' '+i);
   if(i<11){
    const row=quarters.slice(-11)[i];
    for(const [k,field] of Object.entries({rev:'sales',gross:'gross',op:'op',profit:'profit',rec:'recurring',lease:'leaseRevenue',base:'dv',placed:'placed',procedures:'procedures',ionBase:'ion',ionP:'ionPlaced'})) near(v[k][i],row[field],.21,k+' '+i);
    if(i>0){assert.equal(v.opening[i],v.base[i-1]);assert.equal(v.ionStart[i],v.ionBase[i-1]);}
    assert.equal(v.five1[i]+v.five2[i],row.dv5placed);assert.equal(v.use[i]+v.fixed[i],row.leased);
   }
 }
 assert.equal(v.biopsies[2],24900);assert.equal(quarters.slice(-11)[2].biopsies,25000);
 assert.equal(v.usBase[10]-v.usOpen[10],192);assert.equal(v.ouBase[10]-v.ouOpen[10],192);
 near(v.repurchases[13]-sum(quarters.slice(-3),'buybacks'),27.1,.01);
});
test('Historical income and cash were extracted without filling early balance-sheet gaps',()=>{
 for(const r of quarters)for(const k of ['sales','profit','gross','op','rd','sga','cfo'])assert.ok(Number.isFinite(r[k]),k+' '+r.end);
 assert.equal(quarters[0].sales,2.933);assert.equal(quarters[0].assets,undefined);
 near(annual[0].gross,8.593,.001);near(annual[3].cfo,-7.854,.001);
 near(annual[4].profit,23.478,.001);near(annual[5].fcf,40.733,.001);
 for (const a of annual.slice(0,8))assert.ok(Number.isFinite(a.liquid)&&a.liquid<a.assets&&a.receivable>1);
});

test('Session capacity removes unusable fragments without double counting unavailable sessions',()=>{
 const s=M.calendar(M.sampleSchedule);
 assert.deepEqual([s.sessions,s.cancelled,s.minutes,s.delivered,s.pooled,s.capacity],[238,22,103200,94080,508,348]);
 for(let t=0;t<200;t++){
  const input=structuredClone(M.sampleSchedule);input.duration=t+1;
  for(const [i,g] of input.groups.entries()){
   g.lost=t%(g.planned+1);g.fixed=(13*t+i)%(g.length+1);g.sets=(i*t+4)%8;g.recovery=(7*t+i)%9;
  }
  const plan=M.calendar(input);
  let brute=0;
  for(const g of input.groups)for(let k=g.lost;k<g.planned;k++){
   let n=0,room=g.length-g.fixed;
   while(room>=input.duration&&n<g.sets&&n<g.recovery){room-=input.duration;n++}
   brute+=n;
  }
  assert.equal(plan.capacity,brute);
  assert.equal(plan.pooled,plan.lostToSetup+plan.lostToFragments+plan.lostToSets+plan.lostToRecovery+plan.capacity);
  const a={...M.example,duration:plan.duration,minutes:plan.minutes,availability:plan.availability,schedule:input};
  for(const mode of ['purchase','lease'])assert.equal(M.model(a,mode).capacity,brute);
 }
 const blank=structuredClone(M.sampleSchedule);blank.groups.forEach(g=>g.lost=g.planned);
 const z=M.calendar(blank);assert.equal(z.capacity,0);assert.equal(z.availability,0);
 assert.throws(()=>M.calendar({...blank,duration:0}));
 blank.groups[0].lost+=1;assert.throws(()=>M.calendar(blank));
});
test('Reopening estimates recomputes the receipt, rejects inconsistent schedule and retains fictional origin',()=>{
 const p=M.calendar(M.sampleSchedule);
 const x={modelVersion:M.version,currency:'EUR',scenario:M.origins.local,
 inputs:{...M.example,duration:p.duration,minutes:p.minutes,availability:p.availability},schedule:p.inputs,results:{purchase:{capacity:100000}}};
 const y=M.readBudget(x,true);
 assert.equal(y.results.purchase.capacity,348);assert.equal(y.stress.lease.capacity,348);assert.equal(y.stress.lag,6);
 assert.equal(y.results.purchase.rows[0].attempts,174);assert.equal(y.stress.lease.rows[0].attempts,52);
 assert.equal(y.origin,'modified');
 assert.throws(()=>M.readBudget({...x,inputs:{...x.inputs,availability:100}}));
 assert.throws(()=>M.readBudget({...x,inputs:{...x.inputs,price:'1'}}));
 assert.throws(()=>M.readBudget({...x,currency:'INVALID'}));
 const item={stage:'Funding',sequence:1,owner:'Finance',notes:'',evidence:'budget',reviewed:true,unresolved:false,due:'2027-01-30'};
 const raw={template:'hospital',items:[item],context:{title:'Case',comparator:'Usual',proposal:'Review',measure:'Cost',date:'2027-02-13'},budget:x,version:M.reviewVersion};
 const saved=M.readReview(raw,'hospital',['Funding']);
 assert.equal(saved.budget.results.lease.capacity,348);assert.equal(M.reviewState(saved.items).unresolved,0);
 assert.throws(()=>M.readReview({...raw,items:[{...item,due:'2027-02-29'}]},'hospital',['Funding']));
 assert.throws(()=>M.readReview(raw,'robot-integration',['Funding']));
});
test('SEC coverage, exhibits, reporting forms and sale rows reconcile at their respective levels',()=>{
 const book=read('disclosures'),rows=book.records;
 assert.equal(rows.length,filings.length);
 assert.equal(rows.filter(x=>x[0]!=='Paper index').length,2398);
 assert.equal(rows.filter(x=>x[2].length).length,177);
 assert.equal(rows.flatMap(x=>x[2]).length,218);
 assert.ok(rows.every(x=>x[1].every(n=>book.tags[n])));
 const forms=rows.filter((x,i)=>filings[i][1]==='4'&&filings[i][2].startsWith('2026'));
 assert.equal(forms.length,88);assert.equal(forms.filter(r=>r[3].S).length,44);
 assert.equal(forms.filter(r=>r[3].S&&r[5]).length,44);
 assert.equal(forms.reduce((sum,r)=>sum+(r[3].S||0),0),76);
 assert.equal(book.ownership['2026'].notice,38);
});
test('Regional pages and literature have unique source identifiers and explicit limitations',()=>{
 const sites=read('website'),docs=read('documents'),p=read('pubmed');
 assert.equal(new Set(sites.map(r=>r[0])).size,592);assert.equal(sites.filter(r=>r[5]&&r[3]!=='Utility').length,581);
 assert.equal(sites.filter(r=>!r[5]).length,8);assert.equal(new Set(docs.map(r=>r[0])).size,278);
 assert.equal(docs.filter(x=>x[3]==='Data processing').length,48);
 assert.ok(docs.every(x=>x.length===6 && /^https:\/\//.test(x[0])&&sites.some(s=>s[0]===x[5])));
 assert.equal(new Set(p.records.map(t=>t[0])).size,6142);
 assert.equal(p.records.filter(t=>t[10]==='Retracted Publication').length,5);
 for(const [k,n] of Object.entries(p.counts))assert.equal(p.records.filter(r=>r[7].includes(k)).length,n);
});
test('Instrument codes, conflicts and US primary device identifiers are distinct units',()=>{
 const {catalog,udi}=read('parts'),ids=new Set(udi.map(r=>r[1])),codes=new Set(catalog.map(r=>r[2]));
 assert.equal(catalog.length,196);assert.equal(codes.size,184);assert.equal(udi.length,473);
 assert.equal(ids.size,455);assert.equal([...codes].filter(k=>ids.has(k)).length,132);
 for(const r of catalog)if(['470246','430250'].includes(r[2])){assert.equal(r[6],null);assert.match(r[8],/Hold/)}
});
test('CMS public totals use cents, years match and device loans remain a subset',()=>{
 const d=read('transfers');assert.deepEqual(d.totals,[298,7280,7925590261,242,458957200,3206,3992148061,131]);
 assert.equal(d.annual.length,7);
 for(const [i,j] of [[6,1],[7,2],[8,3],[9,4],[10,5],[11,6]])assert.equal(d.annual.reduce((n,r)=>n+(r[i]||0),0),d.totals[j]);
 for(const r of d.annual){assert.ok(r[10]<=r[6]);assert.ok(r[11]<=r[7])}
});

function quoteSet(){
 const offers=['purchase','lease'].map((mode,i)=>({
  supplier:'Bidder '+(i+1),system:'Package',reference:'Quote '+(i+1),expires:'2027-01-01',mode,
  budget:{modelVersion:M.version,currency:'EUR',inputs:{...M.example,price:2000010},scenario:M.origins.local,schedule:null,results:{purchase:{pvPortfolio:2}}},
  checks:M.lines.map(([id])=>({id,state:'confirmed',evidence:'Schedule '+id}))
 }));
 return {...M.blankComparison(),date:'2026-12-29',basis:'Common group and procedure, same local comparator',aligned:true,offers};
}
test('Only comparable quotes receive a recalculated cost difference, including the stress test',()=>{
 const raw=quoteSet(),result=M.assessComparison(raw);
 assert.equal(result.comparable,true);assert.equal(result.rows[0].gap,0);
 const b=M.readBudget(raw.offers[0].budget,true);
 near(result.rows[0].pv,b.results.purchase.pvPortfolio);
 near(result.rows[1].gap,b.results.lease.pvIncrement-b.results.purchase.pvIncrement,.00001);
 near(result.rows[1].stressGap,b.stress.lease.pvPortfolio-b.stress.purchase.pvPortfolio,.00001);
 assert.equal(result.rows[1].minimumPaidUnused,110*M.example.leaseUse);
 assert.equal(result.sheet.offers[0].budget.results,undefined);
 assert.ok(result.rows.every(r=>r.status==='Documented'));
 assert.equal(M.assessComparison({...raw,offers:[...raw.offers].reverse()}).rows[1].gap,-result.rows[1].gap);
});
test('Hold gaps for missing, expired, duplicated or inconsistent proposals and unreconciled scope',()=>{
 for(const patch of [
  (x,o)=>{o.checks[0].state='hold'},(x,o)=>{o.checks[7].evidence=' '},(x,o)=>{o.expires='2026-12-28'},
  (x,o)=>{o.reference=''},(x,o)=>{o.budget=null},(x,o)=>{o.budget.inputs.completion=0},
  (x,o)=>{o.budget.scenario=M.origins.modified},(x,o)=>{o.budget.inputs={...M.example}},
  (x,o)=>{o.budget.currency='JPY'},(x,o)=>{o.budget.inputs.price=null},
  (x,o)=>{o.budget.inputs.years++},(x,o)=>{o.budget.inputs.discount++},
  (x,o)=>{o.budget.inputs.alternative++},(x,o)=>{o.budget.inputs.demand--},
  x=>{x.aligned=false},x=>{x.basis=' '},x=>{x.date=''},x=>{x.offers.pop()},
  x=>{x.offers[0]=x.offers[1]}
 ]){
  const x=quoteSet();patch(x,x.offers[0]);const a=M.assessComparison(x);
  assert.equal(a.comparable,false,String(patch));assert.ok(a.blocks.length);
  assert.ok(a.rows.every(r=>r.gap===null&&r.stressGap===null));
 }
});
test('A malformed comparison cannot replace an attached review',()=>{
 for(const patch of [
  (x,o)=>{o.expires='2026-02-29'},(x,o)=>{o.checks[1].id='kit'},
  (x,o)=>{o.budget.inputs.minimum=-1},(x,o)=>{o.checks.pop()},
  (x,o)=>{o.mode='grant'},x=>{x.offers=Array(6).fill(x.offers[0])},
  (x,o)=>{o.supplier='x'.repeat(161)},x=>{x.aligned=1}
 ]){
  const x=quoteSet();patch(x,x.offers[0]);assert.throws(()=>M.readComparison(x));
  assert.throws(()=>M.readReview({version:M.reviewVersion,template:'hospital',context:{title:'',comparator:'',date:'',measure:'',proposal:''},items:[],comparison:x},'hospital',[]));
 }
});

import {bridgeRows,capitalRows,cashBases} from './capital.mjs';
test('The cash reconciliation and award sensitivity tie to annual accounts and nine-month reports',()=>{
 for(const [i,target] of [[1,2138],[2,3197]])near(bridgeRows.reduce((acc,r)=>acc+r[i],0),target,.001);
 near(bridgeRows[5][2]-bridgeRows[5][1]+bridgeRows.at(-1)[2]-bridgeRows.at(-1)[1],883.9,.001);
 const [last,cycle]=cashBases;
 near(last.cfo-last.capex,3598,.001);near(last.sbc,835.3,.001);
 near(cycle.cfo-cycle.capex,7252.4,.001);near(cycle.sbc,3020.2,.001);
 near(capitalRows.at(-1).base,8907.6,.001);near(capitalRows.at(-1).opening,capitalRows.at(-2).base,.001);
 near(capitalRows.find(r=>r.year===2020).stock,353.1,.001);
});
test('Discount cash once, invert growth, account for a one-time hit, fail closed for infeasible perpetuities',()=>{
 const a={base:cashBases[0],price:436.40,years:10,required:10,cashGrowth:12,terminalGrowth:3,awards:100,cashDrag:0,oneOff:0};
 const x=M.ownerValue(a);near(x.value,228.54385845,.000001);near(x.impliedGrowth,20.76679,.00001);
 for(const base of cashBases)for(const years of [1,3,7,10,20,25])for(const terminalGrowth of [-2,0,3,7]){
   const v={...a,years,base,terminalGrowth};
   const r=M.ownerValue(v);
   near(r.explicit,r.rows.reduce((s,t)=>s+t.pv,0),.000001);
   if(r.impliedGrowth!=null)near(M.ownerValue({...v,cashGrowth:r.impliedGrowth}).value,a.price,.000001);
   near(M.ownerValue({...v,oneOff:base.shares*1.1}).value,r.value-1,.000001);
   near(M.ownerValue({...v,cashGrowth:terminalGrowth}).value,r.first*(1+terminalGrowth/100)/(.1-terminalGrowth/100),.000001);
 }
 assert.equal(M.ownerValue({...a,required:3}),null);
 assert.equal(M.ownerValue({...a,oneOff:-5}),null);
 assert.equal(M.ownerValue({...a,awards:101}),null);
 assert.equal(M.ownerValue({...a,cashDrag:5000}),null);
 assert.equal(M.ownerValue({...a,years:1,price:20000}).impliedGrowth,null);
});

test('Each study record and history resolves to the cited evidence at the correct level',()=>{
 const {db,stories,stats,directories,trials,findings}=read('programmes');
 assert.deepEqual(validate(db),[]);
 const ids=new Set(db.claims.map(x=>x.id)),unique=key=>new Set(db.claims.map(key)).size;
 assert.equal(stats.assertions,ids.size);
 assert.equal(stats.facilities,new Set(db.claims.filter(c=>c.scope.level==='site').map(c=>c.scope.country+'|'+c.scope.facility)).size);
 assert.equal(stats.countries,unique(c=>c.scope.country));
 assert.equal(stats.metrics,db.claims.reduce((n,c)=>n+c.metrics.length,0));
 assert.equal(stats.sources,new Set(db.claims.flatMap(x=>x.sourceIds)).size);
 assert.equal(stats.leads,directories.length);assert.equal(trials.length,stats.studies);
 assert.equal(Object.keys(findings).length,stats.results);
 assert.equal(new Set(stories.map(s=>s.id)).size,stories.length);
 for(const s of stories){
  assert.ok(s.question&&s.lesson&&s.market,s.id);
  assert.ok(s.links.length>=2&&s.links.every(x=>ids.has(x)),s.id);
  assert.equal(new Set(s.links).size,s.links.length,s.id);
 }
 for(const s of db.sources)assert.ok(s.publisher&&s.interest&&s.url.startsWith('http'),s.id);
});
test('Institutional transfers retain CCNs, definition, cents and distinct publication identifiers',()=>{
 const p=read('institutional-transfers');
 assert.equal(new Set(p.map(x=>x[3])).size,7522);
 assert.equal(new Set(p.map(x=>x[6])).size,298);
 assert.equal(new Set(p.map(x=>x[5])).size,791);
 const totals=filter=>{const rows=p.filter(filter);return [rows.length,rows.reduce((s,x)=>s+x[10],0)]};
 assert.deepEqual(totals(x=>x[1]==='General'),[7280,7925590261]);
 assert.deepEqual(totals(x=>x[1]==='Research'),[242,458957200]);
 assert.deepEqual(totals(x=>x[11]==='Long term medical supply or device loan'),[3206,3992148061]);
 assert.equal(p.filter(x=>x[14]==='Yes').length,1);
});
test('Procurement differentiates short award numbers, obligations, procedure IDs and no award',()=>{
 const eu=read('ted-notices'),usa=read('federal-awards');
 assert.equal(eu.length,1370);assert.equal(new Set(eu.map(x=>x[0])).size,eu.length);
 assert.equal(new Set(eu.map(x=>x[2])).size,25);
 assert.equal(eu.filter(x=>x[3]==='Result').length,618);
 assert.equal(eu.filter(x=>x[3]==='Direct award proposal').length,385);
 assert.equal(eu.filter(x=>x[20]==='Closed without winner').length,9);
 const closed=eu.find(x=>x[0]==='702942-2026');
 assert.equal(closed[20],'Closed without winner');assert.deepEqual(closed[21],['ins-fund']);
 assert.equal(eu.filter(x=>x[13]===closed[13]).length,4);
 assert.equal(usa.length,15567);assert.equal(new Set(usa.map(x=>x[14])).size,usa.length);
 assert.equal(new Set(usa.map(x=>x[0])).size,15524);
 assert.equal(usa.reduce((v,x)=>v+x[4],0),86982969980);
 assert.equal(usa.filter(x=>x[5]==null).length,7727);
 assert.equal(usa.filter(x=>x[5]===0).length,7099);
 assert.equal(usa.find(x=>x[0]==='36C10G24K0080')[4],4810758108);
});
import {siteProfiles,useFilter} from './facilities.mjs';
import {distributor,cohortRows,packageTypes} from './distributor.mjs';
test('Profiles do not promote network evidence, mixed fleets or a delivery to named clinical use',()=>{
 const {db,stats}=read('programmes');
 const grouped=siteProfiles(db.claims);assert.equal(grouped.length,stats.facilities);
 const has=(id,key)=>grouped.find(g=>g.id===id).signals.includes(key);
 const count=key=>grouped.filter(g=>g.signals.includes(key)).length;
 assert.equal(count(useFilter),169);assert.equal(count('da Vinci · Repeat use or expansion'),98);
 assert.equal(count('Ion · Clinical use'),20);
 assert.equal(has('melilla-award',useFilter),false);
 assert.equal(has('gd-versius','Versius · Clinical use'),true);
 assert.equal(has('gd-versius',useFilter),true);
 assert.equal(has('gd-versius','da Vinci · Order'),true);
 assert.equal(has('gd-versius','Versius · Order'),false);
 const without=siteProfiles(db.claims.filter(c=>c.id!=='gd-first'));
 assert.ok(!without.find(g=>g.id==='gd-versius').signals.includes(useFilter));
 const included=grouped.flatMap(g=>g.claims);
 assert.deepEqual(included.sort(),db.claims.filter(x=>x.scope.level==='site').map(x=>x.id).sort());
});
test('Regional announcements keep correction, bid, confirmed scope, trigger and currency separate',()=>{
 const rows=distributor.records;
 const packageRows=rows.filter(r=>packageTypes.includes(r[5]));
 assert.equal(packageRows.length,108);
 assert.equal(packageRows.filter(r=>r[16]==='Mentioned').length,105);
 assert.equal(rows.filter(r=>r[13]==='Hospital request').length,10);
 assert.equal(rows.filter(r=>r[5]==='Correction or clarification').length,3);
 assert.equal(rows.filter(r=>r[5]==='Instruments or supplies').length,23);
 assert.equal(rows.filter(r=>r[5]==='Distribution and territory').length,13);
 assert.equal(rows.filter(r=>r[5].startsWith('Bid ')).length,19);
 const record=n=>rows.find(r=>r[0]==='snt-'+n);
 assert.equal(+record(202230)[8]-record(202235)[8],18750000);
 assert.equal(record(202230)[9],'CZK');assert.equal(record(202235)[9],'CZK');
 assert.deepEqual(record(202504).slice(8,12),['57002700','CZK','960000','USD']);
 assert.equal(record(202635)[13],'Hospital request');assert.equal(record(202240)[13],'Site readiness');
 assert.equal(record(202650)[8],null);assert.equal(record(202442),undefined);
 assert.ok(rows.every(r=>!r[8]||Number(r[8])>0));
 assert.ok(rows.every(r=>!r[12]||r[13]));
 const {db}=read('programmes');
 assert.equal(cohortRows.length,11);assert.equal(cohortRows.filter(r=>r[3]).length,8);
 for(const [,m,n,key,src,claim] of cohortRows){
  const c=db.claims.find(x=>x.id===claim);
  assert.ok(c.sourceIds.includes('polandrep')&&c.observedPeriod.startsWith(m));
  assert.equal(c.metrics[0].value,n);
  if(key)assert.ok(db.sources.find(s=>s.id===key&&s.url===src));
 }
 assert.equal(Math.round((330045659/10496-116480369/4271)*10496),43794675);
});
import {appendObservation} from './model.mjs';
import {comparisons} from './transfer-studies.mjs';
const submission={
 studyId:'illustration',...sample.claims[0].scope,stage:'evaluation',kind:'requirement',status:'hypothetical',
 assertion:'Illustration only',limitations:'Unmeasured criterion',decision:'Request a trial',nextEvidence:'Logged attempts',period:'2026',
 ...sample.sources[0],measure:'Target',value:'7',unit:'cases per shift',numerator:'7',denominator:'1'
};
test('An edit adds a claim while keeping conflicting evidence, source scope and existing values',()=>{
 const original=structuredClone(sample);
 const a=appendObservation(original,{...submission,relation:'contradicts',related:'example-one'});
 assert.deepEqual(original,sample);assert.deepEqual(a.claims[0],sample.claims[0]);
 assert.equal(a.claims.length,2);assert.equal(a.sources.length,1);
 assert.deepEqual(a.claims[1].contradicts,['example-one']);
 const later=appendObservation(a,{...submission,checked:'2027-01-04',relation:'supersedes',related:a.claims[1].id});
 assert.equal(later.sources.length,2);assert.deepEqual(later.claims[2].supersedes,[a.claims[1].id]);
 assert.equal(later.asOf,'2027-01-04');
 assert.deepEqual(validate(later),[]);assert.deepEqual(validate(comparisons),[]);
 assert.deepEqual(validate(appendObservation(null,submission)),[]);
 const hospital=read('programmes').db;
 const copy=appendObservation(hospital,{...submission,relation:'contradicts',related:hospital.claims[0].id});
 assert.deepEqual(copy.claims.slice(0,-1),hospital.claims);assert.deepEqual(validate(copy),[]);
});
test('Reject incomplete observations and avoid accidental rewriting or invented corroboration',()=>{
 for(const bad of [{checked:'2026-01-01'},{role:'fiction'},{url:'http://j:p@example.org'},{status:'independently-confirmed'},{stage:''},{period:''},{relation:'supersedes'},{related:'example-one'},{relation:'contradicts',related:'missing'},{value:'2,34'},{value:'1e309'},{denominator:'0'},{numerator:''},{facility:''},{unit:'GBP'},{unit:'KRW',currency:'KRW',costScope:'asset'},{checked:'2026-09-31'}]){
   assert.throws(()=>appendObservation(sample,{...submission,...bad}),JSON.stringify(bad));
 }
 const x=appendObservation(sample,{...submission,relation:'supersedes',related:'example-one'});
 x.claims[0].supersedes=[x.claims[1].id];
 assert.ok(validate(x).includes('replacement cycle'));
 x.claims[0].supersedes=[];x.claims[1].metrics[0].denominator=null;
 assert.ok(validate(x).length);
 x.claims[1].metrics=[];x.sources.push({...x.sources[0],id:'duplicate',publisher:'Other',url:x.sources[0].url+'#section'});
 x.claims[1].sourceIds.push('duplicate');x.claims[1].status='independently-confirmed';
 assert.ok(validate(x).some(s=>s.includes('independent source needed')));
});

import {total,received,referenceJoin,noticesData} from './surveillance.mjs';
test('Reports reconcile by receipt date, event type and channel without mixing report revisions or exposure',()=>{
 assert.deepEqual(total('2000','2026-11'),[157887,1269,15272,974,140272,100]);
 assert.deepEqual(total('2009','2026-11'),[155765,926,15236,962,138555,86]);
 assert.equal(received.filter(r=>r[0]>='2009').length,215);
 for(const [,n,...types] of received)assert.equal(n,types.reduce((a,x)=>a+x,0));
 for(const [year,url,values] of noticesData.reporters){
  assert.ok(url.startsWith('https://api.fda.gov/'));
  assert.equal(total(String(year),year+'-12')[0],Object.values(values).reduce((a,v)=>a+v,0));
 }
 assert.equal(total('2015','2025-06')[0],70957);
 const a=total('2025','2025-11'),b=total('2026','2026-11');
 assert.deepEqual(b.map((v,i)=>v-a[i]),[-34,103,564,2,-703,0]);
 assert.deepEqual(total('2025','2025-12').map((v,i)=>v-total('2024','2024-12')[i]),[36549,-3,21,23,36508,0]);
});
test('Reference overlaps preserve distinct US field actions, Swiss appendix, device identifiers and catalogue gaps',()=>{
 const r=referenceJoin;
 assert.equal(r.length,40);assert.equal(r.filter(x=>x[3]).length,38);
 assert.equal(r.filter(x=>x[3]==='First six').length,6);
 assert.equal(r.filter(x=>x[3]==='February group').length,8);
 assert.equal(r.filter(x=>x[3]&&x[4]).length,35);
 assert.deepEqual(r.filter(x=>x[3]&&!x[4]).map(x=>x[0]),['470048','470190','470400']);
 assert.deepEqual(r.filter(x=>x[6]&&x[4]).map(x=>x[0]),['470207','470318']);
 assert.equal(r.find(x=>x[0]==='470246')[1],'00886874112397');
 assert.ok(r.every(r=>/^\d{14}$/.test(r[1])));
});

import {episodes} from './model.mjs';
import {coverage,voiceRecords} from './evidence.mjs';
test('The press and voice registers are complete rows with evidence and citations',()=>{
 const refs=read('references');
 for(const [list,size] of [[coverage,9],[voiceRecords,8]]){
  for(const item of list){assert.ok(item&&item.length===size&&item.every(Boolean),JSON.stringify(item));}
 }
 for(const v of voiceRecords)assert.match(refs[v[6]]||v[6],/^https:/);
 for(const a of coverage)for(const k of a.slice(6,8))assert.match(refs[k]||k,/^https:/);
});
test('Episode identity separates work from testimony and preserves two steps for one operation',()=>{
 const {db}=read('programmes');
 const job=episodes(db).find(e=>e.id==='epworth-relay');
 assert.equal(job.observations.length,3);assert.equal(job.steps.length,2);
 assert.deepEqual(job.accounts,['ep-choice']);assert.equal(job.steps[1].claims[0],'ep-remove');
 const legacy={...sample,schemaVersion:'1.0.0'};
 assert.deepEqual(validate(legacy),[]);
 const first={...submission,episodeId:'cell-a-load',episodeUnit:'One assembly',episodeLabel:'Load',episodeStep:'1'};
 const one=appendObservation(legacy,first);
 const more=appendObservation(one,{...first,assertion:'A second description of the same step.'});
 const note=appendObservation(more,{...first,episodeLabel:'Operator feedback',episodeStep:''});
 const two=appendObservation(note,{...first,episodeLabel:'Weld',episodeStep:'2'});
 assert.equal(episodes(two).length,1);assert.equal(episodes(two)[0].steps.length,2);
 assert.equal(episodes(two)[0].accounts.length,1);assert.equal(episodes(two)[0].steps[0].claims.length,2);
 for(const x of [{episodeUnit:'Second unit'},{episodeStep:'-1'},{episodeLabel:'Something else'},{episodeStep:'1.5'},{episodeId:''}]){
  assert.throws(()=>appendObservation(two,{...first,...x}));
 }
});
test('Hospital totals do not add networks to their facilities or registered targets to published cases',()=>{
 const {db}=read('programmes'),get=id=>db.claims.find(a=>a.id===id);
 const sites=['fjd','rey','villalba','elena'].map(id=>get('q-paed-'+id));
 assert.equal(sites.reduce((v,s)=>v+s.metrics[0].value,0),get('q-paed').metrics[0].value);
 assert.equal(sites.reduce((v,s)=>v+s.metrics[1].value,0),8);
 assert.equal(get('q-models').status,'contested');
 assert.equal(get('q-paed').scope.level,'network');
 assert.equal(get('ulsan-plan').metrics[0].value,100);
 for(const id of ['ulsan-read','fjd-yield'])for(const m of get(id).metrics){
  if(m.numerator!==null)near(m.value,100*m.numerator/m.denominator,.05);
 }
});

import {basis,ledger,outlook} from './outlook.mjs';
test('The annual outlook preserves the withdrawal, open period and measurement precision',()=>{
 assert.equal(ledger.length,12);assert.equal(outlook.updates.length,8);
 assert.deepEqual(ledger.filter(r=>r.comparison!=='Above').map(r=>[r.yr,r.comparison]),[[2020,'Withdrawn'],[2021,'No range'],[2026,'Year open']]);
 for(const r of ledger){
   const p=r.priorYearRevenue;
   assert.ok(Math.abs(p.sales-p.est)<=p.precision/2+1e-8);
   assert.match(r.ref,/^https:\/\/www\.sec\.gov\//);
   if(r.comparison==='Above'){
     const volume=y=>annual.find(a=>a.year===y).procedures;
     assert.ok(100*((volume(r.yr)-500)/(volume(r.yr-1)+500)-1)>r.initial[1]);
   }
 }
 assert.equal(ledger.at(-2).reported,18);
 near(ledger.at(-2).calculated,17.52,.01);
 assert.equal(ledger.at(-1).calculated,null);assert.match(outlook.withdrawn,/2020|200000/);
});
test('Fourth quarter volume, adjusted spending and required margins are independent reconciliations',()=>{
 const run=(x,n)=>M.closingQuarter(basis,x,n),r=run(3400,900000);
 assert.equal(r.position,'Below');assert.equal(r.annualCases,3542000);near(r.annualSales,12111.8,.001);
 assert.deepEqual(r.procedures.map(v=>Math.round(v.quarter)),[952420,968185,983950]);
 for(const v of r.procedures) near(100*((2642000+v.quarter)/3153000-1),v.annualGrowth,1e-8);
 for(const v of r.expense) near(100*((2468.1+v.required)/3039.2-1),v.target,1e-8);
 for(const v of r.margins) near(100*(6032.6+3400*v.required/100)/12111.8,v.target,1e-8);
 near(r.margins[0].required,67.3002,.0001);near(r.expense.at(-1).required,966.196,.00001);
 for(const n of [952420,968185,983950])assert.equal(run(2000,n).position,'Within');
 assert.equal(run(4000,983951).position,'Above');assert.equal(run(4000,952419).position,'Below');
 for(const args of [[0,0],[NaN,1],[1,.1],[1,-1],[1,'2'],[Infinity,2],[null,0],[1,1e8+1]])assert.equal(run(...args),null);
 assert.equal(M.closingQuarter({...basis,ranges:{...basis.ranges,volume:[15,14]}},100,1),null);
});

import {geo,korea,japan,bridgeRows as krChanges} from './markets.mjs';
test('The geographic index preserves separate populations, histories and local study labels',()=>{
 const m=geo.markets,values=i=>m.reduce((n,x)=>n+x.row[i],0);
 assert.equal(m.length,new Set(m.map(x=>x.id)).size);
 assert.equal(m.filter(x=>x.row[1]).length,67);
 assert.deepEqual(m.filter(x=>!x.row[1]).map(x=>x.row[0]),['Guadeloupe']);
 assert.deepEqual(Array.from({length:11},(_,i)=>values(i+1)),[496,252,169,98,20,4,110,436,806,new Set(read('programmes').trials.flatMap(r=>r[14].map(l=>r[0]+' '+l[0]))).size,1370]);
 assert.ok(values(10)>0&&values(10)<=806);
 for(const x of m){
   const [country,n,sites,dv,repeat,ion,both,hist]=x.row;
   assert.ok(sites<=n&&both<=ion&&both<=dv&&dv<=sites&&repeat<=dv&&ion<=sites,country);
   assert.equal(sites,x.facilities.length);assert.equal(hist,x.histories.length);
 }
});
test('Equipment declarations preserve the original permit, year, quantities and inference boundaries',()=>{
 const {totals:years,rows}=korea;
 assert.equal(rows.length,758);
 assert.equal(rows.length,new Set(rows.map(r=>r[1]+'.'+r[2])).size);
 for(const [index,[y,all,catUnits,catEntries,n,institutions,units,multi,via,...models]] of years.entries()){
   const selected=rows.filter(r=>r[1]===y);
   const count=group=>group.reduce((n,r)=>n+r[11],0);
   const keys=new Set(selected.map(r=>r[0]));
   assert.equal(korea.meta[index].rows,all);
   assert.ok(selected.every(r=>r.length===korea.header.length&&r[2]>1&&r[2]<=all+1&&/^kr-\d{3}$/.test(r[0])));
   assert.equal(selected.length,n);assert.equal(keys.size,institutions);assert.equal(count(selected),units);
   assert.equal(catUnits-units,y>=2023?1:0);assert.equal(catEntries-n,catUnits-units);
   assert.equal([...keys].filter(k=>count(selected.filter(r=>k===r[0]))>1).length,multi);
   assert.equal(count(selected.filter(r=>r[14]==='Permit only')),via);
   for(const r of selected.filter(r=>r[14]==='Permit only'))assert.ok(r[10]==='Si'&&r[13]==='수허09-1358호');
   assert.deepEqual(models,['S','Si','Xi','X','SP','5'].map(k=>count(selected.filter(r=>r[10]===k))));
 }
 assert.deepEqual(years.map(r=>r[6]),[217,190,159,136,113]);
 assert.deepEqual(years.map(r=>r[5]),[120,111,97,83,71]);
 assert.equal(rows.filter(r=>r[0]==='kr-057'&&r[1]===2025).length,2);
 assert.equal(rows.filter(r=>r[0]==='kr-109'&&r[1]===2025).reduce((n,r)=>n+r[11],0),5);
 const retained=krChanges.filter(r=>r[1]==='Ongoing'),newly=krChanges.filter(r=>r[1]==='New in later file');
 assert.equal(krChanges.length,120);assert.equal(retained.length,111);assert.equal(newly.length,9);
 assert.deepEqual([4,5,6,7,8,9,10].map(i=>retained.reduce((s,r)=>s+r[i],0)),[18,0,-3,2,1,14,4]);
 assert.ok(newly.every(r=>r[4]===1));
});
test('A training file or an equipment listing is never a completed operation',()=>{
 const {db}=read('programmes');
 const cases=db.claims.filter(c=>c.stage==='equipment-registered');
 assert.equal(cases.length,2);
 assert.ok(siteProfiles(cases).every(r=>!r.signals.includes(useFilter)&&!r.signals.includes('da Vinci · On site')));
 assert.equal(db.claims.find(c=>c.id==='kiryu-hugo').scope.manufacturer,'Medtronic');
 assert.ok(!siteProfiles(db.claims).find(g=>g.id==='kiryu-hugo').signals.includes(useFilter));
 const list=japan.programmes;
 assert.equal(new Set(list.map(x=>x[7])).size,119);
 assert.equal(list.filter(x=>x[5].length).length,78);
 assert.equal(list.reduce((n,x)=>n+x[4],0),3129);
 assert.equal(list.flatMap(x=>x[5]).length,126);
 for(const x of list)assert.ok(x[5].every(n=>n>0&&n<=x[4]));
});
test('Isesaki volume reconciles by indication and year after reversing the columns',()=>{
 const {periods,rows}=japan.ise;
 assert.equal(periods.length,12);assert.equal(periods[0],2014);assert.equal(periods.at(-1),2025);
 for(const row of rows)assert.equal(row.slice(2).reduce((s,n)=>s+(n||0),0),row[1]);
 for(let i=1;i<periods.length+2;i++)assert.equal(rows.slice(0,-1).reduce((s,r)=>s+(r[i]||0),0),rows.at(-1)[i]);
 assert.equal(rows.at(-1)[1],2755);
 const other=i=>rows.at(-1)[i]-rows[0][i];
 assert.equal(other(13)-other(7),210);assert.equal(other(13)-other(8),212);
});

import {gates} from './buyer.mjs';
import {boardExercises} from './board-examples.mjs';
test('The three worked hospital exercises resolve every reference without granting sign-off',()=>{
 const {readings,files}=boardExercises(gates);
 assert.equal(Object.keys(files).length,3);
 for(const file of Object.values(files)){
  const document=M.readReview(file,'hospital',gates.map(x=>x[0]));
  const status=M.reviewState(document.items);
  assert.equal(document.items.length,12);assert.equal(document.budget,null);assert.equal(document.comparison,null);
  assert.equal(status.unresolved,3);assert.equal(status.reviewed,0);assert.equal(status.state,'Hold for review');
  for(const item of document.items){
   const id=item.evidence.match(/^\[([a-z0-9-]+)\]/)[1];assert.ok(readings[id].urls.length);
   for(const url of readings[id].urls)assert.ok(url.startsWith('https://'));
  }
 }
 assert.ok(files['valdecilla-sp'].items[10].evidence.includes('val-sp-colorectal'));
 const study=read('programmes').db;const series=study.claims.find(x=>x.id==='val-sp-colorectal');
 assert.equal(series.stage,'use-reported');assert.deepEqual(series.metrics.map(m=>m.value),[10,3,2]);
 assert.equal(study.claims.find(x=>x.id==='val-sp-test').stage,'pending-use');
});
import {collections,inventoryCsv} from './inventory.mjs';
import {cnPriceRows,delay,effect,offset} from './china.mjs';
test('The coverage download indexes independent populations without summing them',()=>{
 const rows=collections.flatMap(g=>g[1]);
 assert.equal(rows.length,28);
 assert.equal(new Set(rows.map(r=>r[0])).size,rows.length);
 assert.equal(inventoryCsv.trim().split('\n').length,rows.length+1);
 for(const [name,n,k,date,limit,section,fragment] of rows){
   assert.ok(Number.isInteger(n)&&n>0&&k&&date&&limit&&section&&fragment,name);
   assert.ok(inventoryCsv.includes('/research/intuitive-surgical/'+section+'/#'+fragment));
 }
 assert.equal(rows.find(r=>r[0]==='Operating metrics')[1],112);
 assert.equal(rows.find(r=>r[0]==='Company facts')[1],601);
 assert.equal(rows.find(r=>r[0]==='Published experiences')[1],voiceRecords.length);
 assert.equal(rows.find(r=>r[0]==='Press')[1],coverage.length);
});
test('Chinese procurement keeps clocks, competing awards, amounts and facility boundaries separate',()=>{
 const d=read('programmes').db,claims=new Map(d.claims.map(r=>[r.id,r]));
 const bid=claims.get('puyang-tender'),award=claims.get('puyang-award');
 assert.equal(award.stage,'award');assert.equal(bid.scope.product,'Unconfirmed robotic platform');
 assert.equal(bid.metrics[0].value-award.metrics[0].value,700000);
 assert.equal(delay(award.observedPeriod,claims.get('puyang-launch').observedPeriod),165);
 assert.equal(delay(award.observedPeriod,claims.get('puyang-rectal').observedPeriod),179);
 assert.equal(award.metrics[1].unit,'working days');
 assert.equal(claims.get('zhengzhou-service').metrics[0].value/(2*3),1170000);
 assert.equal(claims.get('guangxi-correction').scope.level,'contract');
 assert.equal(claims.get('guangxi-mch').stage,'ordered');
 assert.equal(claims.get('guangxi-correction').metrics[1].value/2,12500000);
 for(const [date,,n,v,key] of cnPriceRows){
  const c=d.claims.find(c=>c.sourceIds[0]===key&&c.observedPeriod===date);
  assert.equal(c.metrics[0].value,v);assert.equal(c.metrics[0].currency,'CNY');
  assert.equal(c.scope.version,'IS4000CN');
  assert.ok(Number.isSafeInteger(v/n));
 }
});
test('One-time pricing offset is compounded, independent of overall system sales',()=>{
 for(const r of [.03,.04,.05])near(effect(offset(r),r),0,1e-10);
 near(effect(.05,.05),-.0025,1e-10);
 assert.deepEqual([.03,.04,.05].map(d=>Number((offset(d)*100).toFixed(2))),[3.09,4.17,5.26]);
});
import {traceReview,candidates} from './case-links.mjs';
import {mediaGuide,videoRecords,visualRecords,mediaCsv} from './media.mjs';
test('A matching site and product family identifies a lead, not a joined asset or a complete timeline',()=>{
 const db=read('programmes').db;
 const {count,pairs,rows}=traceReview(db);
 assert.deepEqual(['da Vinci','Ion'].map(p=>[count(p),count(p,'use'),count(p,'money','use'),count(p,'award','use'),count(p,'arrival','award','use'),count(p,'arrival','award','training','use')]),[[229,169,37,16,4,2],[24,20,1,1,0,0]]);
 assert.equal(pairs.length,17);assert.equal(rows.length,253);
 assert.deepEqual(pairs.filter(x=>x.g.arrival.length).map(x=>x.name),['Doncaster','Kaunas','Puyang','Valdecilla']);
 const v=pairs.find(x=>x.name==='Valdecilla');
 assert.deepEqual(v.g.acceptance,['valdecilla-receipt']);
 assert.notEqual(v.buy,v.g.acceptance[0]);
 assert.ok(pairs.find(x=>x.name==='Łódź').check.includes('April'));
 const a=db.claims.find(r=>r.id==='doncaster-order');
 const b=db.claims.find(r=>r.id==='doncaster-use');
 for(const key of ['country','facility','product','manufacturer'])assert.equal(candidates({claims:[a,{...b,scope:{...b.scope,[key]:'Other'}}]}).length,2);
});
test('Public media links are labelled and there are no external players or remote thumbnails',()=>{
 const html=mediaGuide();
 assert.equal(visualRecords.length,27);assert.equal(new Set(visualRecords.map(r=>r[9])).size,27);
 assert.equal(videoRecords.length,8);
 assert.doesNotMatch(html,/<(?:video|audio|iframe|embed|object|script)\b|autoplay|<img[^>]+(?:https?:|data:)/i);
 assert.equal((html.match(/<img [^>]+alt="[^"]+"/g)||[]).length,6);
 assert.equal((html.match(/href="https:\/\/(?:www\.youtube\.com\/watch|vimeo\.com\/)/g)||[]).length,9);
 assert.equal(mediaCsv.trim().split('\n').length,28);
 for(const [id,,stage,,product,where,when,basis,author,link,boundary] of visualRecords){
  assert.ok(stage&&product&&where&&when&&basis&&author&&boundary&&/^https:\/\//.test(link));
  assert.equal(html.split('id="visual-'+id+'"').length,2,id);
 }
});
