/* Pure decision models. Browser, offline file and Node share these definitions. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DecisionModels = api;
})(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';
  const version = '2026.12.29.3';
  const present = x => typeof x === 'number' && Number.isFinite(x);
  const fields = {
    years: ['Planning horizon', 'years', 1, 25, 1],
    discount: ['Discount rate', '%', 0, 100, .1],
    demand: ['Eligible cases each year', 'cases', 1, 100000, 1],
    minutes: ['Staffed room time each year', 'min', 1, 10000000, 1],
    duration: ['Room time per attempt, including turnover', 'min', 1, 10000, 1],
    availability: ['Available share of staffed time', '%', 0, 100, .1],
    lag: ['Delay from billing start to first service', 'months', 0, 300, 1],
    ramp: ['First 12 operating months vs steady volume', '%', 0, 100, .1],
    completion: ['Attempts completed as planned', '%', 0, 100, .1],
    preparation: ['Room, IT and installation', 'money', 0, 1e10, .01],
    training: ['Initial training and backfill', 'money', 0, 1e10, .01],
    overhead: ['Added staffing, software and insurance per year', 'money', 0, 1e10, .01],
    followup: ['Refresher training and quality audits per year', 'money', 0, 1e10, .01],
    other: ['Reprocessing, logistics and extra labour per attempt', 'money', 0, 1e8, .01],
    fallback: ['Extra cost per conversion beyond usual care', 'money', 0, 1e8, .01],
    alternative: ['Avoidable cash cost of one usual operation', 'money', 0, 1e8, .01],
    price: ['System, carts and initial instruments', 'money', 0, 1e10, .01],
    upkeep: ['Service per uncovered year', 'money', 0, 1e10, .01],
    covered: ['Service years included', 'years', 0, 25, 1],
    parts: ['Consumables per attempt', 'money', 0, 1e8, .01],
    residual: ['Resale proceeds at end', 'money', 0, 1e10, .01],
    disposal: ['Decommissioning at end', 'money', 0, 1e10, .01],
    leaseStart: ['Initial lease fee', 'money', 0, 1e10, .01],
    leaseFixed: ['Fixed fee per year, including service', 'money', 0, 1e10, .01],
    leaseUse: ['Usage fee per billable attempt', 'money', 0, 1e8, .01],
    minimum: ['Minimum billable attempts per year', 'cases', 0, 100000, 1],
    leaseParts: ['Consumables outside fee per attempt', 'money', 0, 1e8, .01],
    leaseExit: ['Return and end-of-term cost', 'money', 0, 1e10, .01]
  };
  const shared = Object.keys(fields).slice(0,16);
  const buyKeys = Object.keys(fields).slice(16,22);
  const rentKeys = Object.keys(fields).slice(22);
  const example = {years:7,discount:4,demand:420,minutes:96000,duration:185,availability:92,lag:0,ramp:50,completion:96,
    preparation:126000,training:52000,overhead:58000,followup:14500,other:315,fallback:450,alternative:2250,
    price:1900000,upkeep:157000,covered:1,parts:1425,residual:150000,disposal:33000,
    leaseStart:18000,leaseFixed:145000,leaseUse:985,minimum:320,leaseParts:1300,leaseExit:25000};
  function issues(a,keys) {
    return keys.filter(k => !present(a[k]) || a[k]<fields[k][2] || a[k]>fields[k][3] ||
      (fields[k][4]===1 && !Number.isInteger(a[k])));
  }
  function useProfile(a,year){
    const last=year*12-a.lag;
    const steady=Math.max(0,Math.min(last-12,12));
    const ramp=Math.max(0,Math.min(last,12))-steady;
    return {idleMonths:12-ramp-steady,rampMonths:ramp,steadyMonths:steady,
      availableFraction:(steady*100+ramp*a.ramp)/1200};
  }
  const attemptCount=(slots,fraction)=>Math.floor(slots*fraction+1e-9);
  // One comparable case mix. Remainders in different sessions cannot be pooled.
  const sessionFields={planned:['Booked sessions per year',1,5000],lost:['Sessions unavailable',0,5000],length:['Minutes per session',1,1440],fixed:['Non-case minutes per session',0,1440],sets:['Ready instrument sets per session',0,1440],recovery:['Recovery slots per session',0,1440]};
  const sampleSchedule={duration:185,fictional:true,groups:[
   {name:'Full lists',planned:144,lost:12,length:480,fixed:20,sets:3,recovery:2},
   {name:'Reduced set availability',planned:48,lost:4,length:480,fixed:20,sets:1,recovery:2},
   {name:'Short lists',planned:46,lost:6,length:240,fixed:20,sets:1,recovery:1}
  ]};
  function calendar(input){
   const valid=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
   if(!record(input)||!valid(input.duration,1,10000)||typeof input.fictional!=='boolean'||!Array.isArray(input.groups)||!valid(input.groups.length,1,12))throw Error('Use 1–12 session types and a whole number of minutes per attempt.');
   const {duration,fictional}=input;
   let minutes=0,delivered=0,usable=0,roomSlots=0,capacity=0,afterSets=0,sessions=0,cancelled=0;
   const groups=[],detail=[];
   for (const [i,row] of input.groups.entries()){
    if(!record(row)||!bounded(row.name,64))throw Error('Check the name of session type '+(i+1)+'.');
    const g={name:row.name};
    for (const [k,[label,lo,hi]] of Object.entries(sessionFields)){
     if(!valid(row[k],lo,hi))throw Error('Session '+(i+1)+' · '+label+' must be a whole number from '+lo+' to '+hi+'.');
     g[k]=row[k];
    }
    if(g.lost>g.planned||g.fixed>g.length)throw Error('Session '+(i+1)+' has too many lost lists or too much non-case time.');
    groups.push(g);
    const count=g.planned-g.lost,working=g.length-g.fixed,room=Math.floor(working/duration),slots=Math.min(room,g.sets,g.recovery);
    sessions+=g.planned;cancelled+=g.lost;minutes+=g.length*g.planned;delivered+=g.length*count;usable+=working*count;
    roomSlots+=room*count;afterSets+=Math.min(g.sets,room)*count;capacity+=slots*count;
    const constraints=[['Room',room],['Sets',g.sets],['Recovery',g.recovery]].filter(([,n])=>n===slots).map(z=>z[0]);
    detail.push({name:g.name||'Session '+(i+1),count,room,slots,capacity:count*slots,constraints:count?constraints:['No sessions']});
   }
   if(minutes>fields.minutes[3])throw Error('Total booked room time exceeds the calculator limit.');
   const pooled=Math.floor(delivered/duration),net=Math.floor(usable/duration);
   const availability=Number((100*delivered/minutes).toFixed(5));
   return {inputs:{duration,fictional,groups},duration,minutes,availability,sessions,cancelled,delivered,usable,pooled,roomSlots,capacity,
    lostToSetup:pooled-net,lostToFragments:net-roomSlots,lostToSets:roomSlots-afterSets,lostToRecovery:afterSets-capacity,detail};
  }
  function model(a,mode) {
    if(mode!=='purchase' && mode!=='lease') throw new TypeError('Unknown funding route');
    const buy=mode==='purchase';
    const missing=issues(a,shared.concat(buy?buyKeys:rentKeys));
    if(missing.length) return {status:'not_estimable',missing,mode};
    const docket=a.schedule?calendar(a.schedule):null;
    if(docket&&['minutes','availability','duration'].some(k=>a[k]!==docket[k]))throw Error('The schedule and budget disagree. Reapply the schedule.');
    const capacity=docket?docket.capacity:Math.floor(a.minutes*a.availability/100/a.duration+1e-9);
    const opening=a.preparation+a.training+(buy?a.price:a.leaseStart);
    const rows=[];
    let pv=opening, full=opening, base=0, nominal=opening, cases=0, pvCases=0;
    for(let i=1;i<=a.years;i++){
      const profile=useProfile(a,i);
      const attempts=attemptCount(Math.min(a.demand,capacity),profile.availableFraction);
      // Expected values, not rounded patients. Unserved or converted cases use the fallback pathway.
      const completed=attempts*a.completion/100;
      const converted=attempts-completed;
      const conventional=a.demand-completed;
      const fee=buy?(i>a.covered?a.upkeep:0):a.leaseFixed+a.leaseUse*Math.max(a.minimum,attempts);
      const closing=i===a.years?(buy?a.disposal-a.residual:a.leaseExit):0;
      const running=a.overhead+a.followup+fee+attempts*(a.other+(buy?a.parts:a.leaseParts))+converted*a.fallback;
      const program=running+closing;
      const avoided=completed*a.alternative;
      const change=program-avoided;
      const factor=(1+a.discount/100)**(-i);
      const yearBaseline=a.demand*a.alternative;
      const portfolio=program+conventional*a.alternative;
      pv+=program*factor; full+=portfolio*factor; base+=yearBaseline*factor;
      nominal+=program; cases+=completed; pvCases+=completed*factor;
      rows.push({year:i,...profile,attempts,completed,converted,conventional,fee,running,closing,avoided,change,
        portfolio,yearBaseline,discountedChange:change*factor,unusedMinimum:buy?0:Math.max(0,a.minimum-attempts),
        staffedMinutesUsed:attempts*a.duration});
    }
    return {mode,status:'estimated',opening,capacity,rows,pvProgram:pv,undiscountedProgram:nominal,
      pvPortfolio:full,pvBaseline:base,pvIncrement:full-base,completed:cases,discountedCompleted:pvCases,
      costPerCompleted:pvCases?pv/pvCases:null,additionalValueNeeded:pvCases?(full-base)/pvCases:null};
  }
  function breakEven(a,mode) {
    const m=model(a,mode);
    if(m.status!=='estimated'||!m.capacity||!a.completion)return null;
    // Test integer demand at attainable plateaux. A lease floor makes the function piecewise linear
    // and flooring the ramp creates small steps, so do not assume globally monotonic costs.
    const max=Math.min(100000,m.capacity);
    const low=Math.max(1,Math.floor((a.preparation+a.training+(mode==='purchase'?a.price:a.leaseStart)
      -(mode==='purchase'?a.residual:0))/(Math.max(1,a.alternative)*a.years)));
    const discount=(1+a.discount/100)**-1;
    const c=a.completion/100, unit=a.other+(mode==='purchase'?a.parts:a.leaseParts)+(1-c)*a.fallback-c*a.alternative;
    const usage=n=>unit*n+(mode==='purchase'?0:a.leaseUse*Math.max(a.minimum,n));
    const weights=new Map();
    let constant=m.pvIncrement;
    for(const row of m.rows){
      const factor=discount**row.year,f=row.availableFraction;
      if(f>0){
        weights.set(f,(weights.get(f)||0)+factor);
        constant-=usage(row.attempts)*factor;
      }
    }
    if(!weights.size)return null;
    const periods=Array.from(weights);
    for(let n=low;n<=max;n++){
      let total=constant,any=false;
      for(const [f,w] of periods){const attempts=attemptCount(n,f);any ||= attempts>0;total+=usage(attempts)*w}
      if(any&&total<=1e-6)return n;
    }
    return null;
  }
  function valuation(a) {
    const v=['price','earnings','years','growth','multiple','required'];
    if(v.some(k=>!present(a[k]))||a.price<=0||a.earnings<=0||a.multiple<=0||a.years<1||a.years>30||
      !Number.isInteger(a.years)||a.growth<=-100||a.required<=-100||v.some(k=>Math.abs(a[k])>1e6))return null;
    const futureEPS=a.earnings*(1+a.growth/100)**a.years,terminal=a.multiple*futureEPS;
    const presentPrice=terminal/(1+a.required/100)**a.years;
    const impliedGrowth=((a.price/(a.earnings*a.multiple))**(1/a.years)*(1+a.required/100)-1)*100;
    return {futureEPS,terminal,presentPrice,impliedGrowth,annualReturn:((terminal/a.price)**(1/a.years)-1)*100,
      initialMultiple:a.price/a.earnings};
  }
  function bridge(a){
    const keys=['volume','value','placements','asp','service','margin','shareChange','years'];
    if(keys.some(k=>!present(a[k])||Math.abs(a[k])>100)||a.years<1||a.years>25||!Number.isInteger(a.years)||
      keys.slice(0,5).some(k=>a[k]<=-100)||a.shareChange<=-100)return null;
    const f=k=>(1+a[k]/100)**a.years;
    const accessories=6877*f('volume')*f('value');
    const systems=2890.7*f('placements')*f('asp');
    const service=1810.3*f('service');
    const sales=accessories+systems+service;
    const shares=346.643718*f('shareChange');
    const profit=sales*a.margin/100;
    return {accessories,systems,service,sales,shares,profit,eps:profit/shares};
  }
  // Equity sensitivity. Cash is assumed available for distribution after any reinvestment.
  function ownerValue(a){
    if(!a||!a.base)return null;
    const b=a.base,initial=['price','years','required','cashGrowth','terminalGrowth','awards','cashDrag','oneOff'];
    if(initial.some(k=>!present(a[k]))||['cfo','capex','sbc','revenue','sales','shares'].some(k=>!present(b[k])||b[k]<0||b[k]>1e9)||
      !b.shares||!b.revenue||!b.sales||a.price<=0||a.price>100000||!Number.isInteger(a.years)||a.years<1||a.years>25||
      a.required<=0||a.required>100||a.cashGrowth< -90||a.cashGrowth>100||
      a.terminalGrowth< -5||a.terminalGrowth>10||a.terminalGrowth>=a.required||
      a.awards<0||a.awards>100||a.cashDrag<0||a.cashDrag>20000||a.oneOff<0||a.oneOff>50000)return null;
    const cash=(b.cfo-b.capex-b.sbc*a.awards/100)*b.sales/b.revenue-a.cashDrag,first=cash/b.shares;
    if(!present(first)||first<=0)return null;
    const required=a.required/100,g=a.terminalGrowth/100;
    const hit=a.oneOff/b.shares;
    function project(rate,keep=false){
      let recurring=first,explicit=0;
      const rows=[];
      for(let y=1;y<=a.years;y++){
        recurring*=1+rate/100;
        const net=recurring-(y===1?hit:0),pv=net/(1+required)**y;
        explicit+=pv;
        if(keep)rows.push({year:y,recurring,net,pv});
      }
      const terminal=recurring*(1+g)/(required-g);
      const residual=terminal/(1+required)**a.years;
      const value=explicit+residual;
      return {value,terminal,residual,explicit,rows};
    }
    const result=project(a.cashGrowth,true);
    if(!present(result.value))return null;
    // The one-time payment is fixed. With a positive starting cash amount, value rises with growth.
    let lo=-90,hi=100,impliedGrowth=null;
    if(project(lo).value<=a.price&&a.price<=project(hi).value){
      for(let i=0;i<80;i++){
        const mid=(lo+hi)/2;
        if(project(mid).value<=a.price)lo=mid;else hi=mid;
      }
      impliedGrowth=(lo+hi)/2;
    }
    return {cash,first,hit,...result,impliedGrowth,terminalShare:result.value>0?100*result.residual/result.value:null};
  }
  // A worksheet is an interchange file, never a trusted result or an instruction.
  const currencies='EUR USD GBP CAD AUD CHF BRL MXN JPY CNY KRW INR PLN SGD TWD ZAR SAR AED SEK NOK DKK TRY THB NZD CZK HUF RON UAH HKD VND IDR MYR PHP BDT PKR LKR EGP MAD KES QAR OMR KWD BHD ILS COP CLP UYU ARS PEN CRC DOP CAD RSD ISK GEL KZT ZMW NGN XOF XAF TND DZD GHS TZS UGX NPR'.split(' ').filter((x,i,a)=>a.indexOf(x)===i);
  const reviewVersion='2026.12.29.3';
  const origins={empty:'Awaiting local inputs',example:'Fictional example',local:'Your scenario',modified:'Edited fictional example'};
  const bounded=(v,size=160)=>typeof v==='string' && v.length<=size && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
  const dateOK=s=>s===''||(typeof s==='string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s);
  const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  function readBudget(src,requireEstimate=false){
    if(!record(src)||![version,'2026.12.29.2'].includes(src.modelVersion)||!record(src.inputs)||!currencies.includes(src.currency))throw Error('Choose a compatible programme cost export.');
    const origin=Object.keys(origins).find(k=>origins[k]===src.scenario);
    const a=src.inputs,clean={};
    if(!origin||Object.keys(a).length!==Object.keys(fields).length)throw Error('The worksheet has a different set of inputs.');
    for(const k of Object.keys(fields)){
      if(!Object.hasOwn(a,k)||(a[k]!==null&&issues(a,[k]).length))throw Error('Check the input for '+fields[k][0]+'.');
      clean[k]=a[k];
    }
    const docket=src.schedule==null?null:calendar(src.schedule);
    const schedule=docket?.inputs??null;
    if(docket&&['minutes','availability','duration'].some(k=>clean[k]!==docket[k]))throw Error('The saved schedule and budget disagree.');
    const compute=schedule?{...clean,schedule}:clean;
    const basedOnExample=schedule?.fictional||origin==='modified'||origin==='example'||Object.keys(fields).every(k=>clean[k]===example[k]);
    const exactExample=Object.keys(fields).every(k=>clean[k]===example[k]);
    const label=basedOnExample?(exactExample?'example':'modified'):(Object.values(clean).every(v=>v==null)?'empty':'local');
    const changed={...compute,demand:Math.max(1,Math.floor(clean.demand/2)),lag:Math.min(clean.lag+6,300)};
    const purchase=model(compute,'purchase'),lease=model(compute,'lease');
    if(requireEstimate&&!purchase.rows&&!lease.rows)throw Error('Complete at least one funding route in Costs before attaching it.');
    const stress=purchase.rows||lease.rows?{demand:changed.demand,lag:changed.lag,purchase:model(changed,'purchase'),lease:model(changed,'lease')}:null;
    return {modelVersion:version,scenario:origins[label],origin:label,currency:src.currency,inputs:clean,schedule,
      results:{purchase,lease,purchaseLessLease:purchase.rows&&lease.rows?purchase.pvPortfolio-lease.pvPortfolio:null},stress};
  }
  // A monetary comparison is only meaningful for one stated population and alternative.
  const offerVersion='1.0';
  const lines=[
   ['scope','Clinical scope and eligibility','Approved local indications, software, accessories, alternative and selection policy.'],
   ['quote','Cash, terms and exit','Price date, tax, volume floors, included years, indexation, early exit and decommissioning.'],
   ['kit','Inventory and reprocessing','Bill of materials, permitted uses, sterile capacity, cycle time and replenishment.'],
   ['estate','Delivery and acceptance','Route and floor survey, works, commissioning, defect resolution and handover.'],
   ['learning','People and credentials','Initial and continuing education, assessment, travel, cover and supervised lists.'],
   ['support','Safety and continuity','Open notices, response and restoration, spare access, conversion and ongoing support.'],
   ['data','IT, security and privacy','Interfaces, remote access, recording, lawful use, licences, retention and deletion.'],
   ['effects','Clinical and operating evidence','Relevant comparator, harms, follow-up, case mix, failed attempts and transferability.']
  ];
  const offerChecks=Object.fromEntries(lines.map(([k,t])=>[k,t]));
  const blankOffer=()=>({supplier:'',system:'',reference:'',expires:'',mode:'purchase',budget:null,checks:lines.map(([id])=>({id,state:'pending',evidence:''}))});
  const blankComparison=()=>({version:offerVersion,basis:'',date:'',aligned:false,offers:[]});
  function readComparison(x){
   if(!record(x)||x.version!==offerVersion||!bounded(x.basis,500)||!dateOK(x.date)||typeof x.aligned!=='boolean'||!Array.isArray(x.offers)||x.offers.length>5)throw Error('Choose a compatible offer comparison with up to five offers.');
   const offers=x.offers.map((o,i)=>{
    const prefix='Offer '+(i+1)+' · ';
    if(!record(o)||!bounded(o.supplier)||!bounded(o.system)||!bounded(o.reference)||!dateOK(o.expires)||!['purchase','lease'].includes(o.mode)||!Array.isArray(o.checks)||o.checks.length!==lines.length)throw Error(prefix+'check the terms and quote date.');
    const checks=o.checks.map((r,j)=>{
     if(!record(r)||r.id!==lines[j][0]||!['pending','confirmed','hold'].includes(r.state)||!bounded(r.evidence,440))throw Error(prefix+'check '+lines[j][1].toLowerCase()+'.');
     const {id,state,evidence}=r;
     return {id,state,evidence};
    });
    let budget=null;
    if(o.budget!=null){
      const {modelVersion,currency,inputs,scenario,schedule}=readBudget(o.budget,true);
      budget={modelVersion,currency,inputs,scenario,schedule};
    }
    const {supplier,system,reference,expires,mode}=o;
    return {supplier,system,reference,expires,mode,checks,budget};
   });
   return {version:offerVersion,basis:x.basis,date:x.date,aligned:x.aligned,offers};
  }
  function assessComparison(raw){
    const sheet=readComparison(raw);
    const rows=sheet.offers.map((o,i)=>{
      const b=o.budget&&readBudget(o.budget,true),r=b?.results?.[o.mode];
      const id=o.supplier.trim()||'Offer '+(i+1),expired=!!(o.expires&&sheet.date&&o.expires<sheet.date);
      const issues=[];
      if(!o.supplier.trim()||!o.reference.trim()||!o.system.trim())issues.push('Missing supplier, configuration or quote reference');
      if(!o.expires)issues.push('No validity date');
      if(expired)issues.push('Quote expired on the review date');
      const holds=o.checks.filter(r=>r.state==='hold').map(r=>offerChecks[r.id]);
      if(holds.length)issues.push('Hold on '+holds.join(', '));
      const pending=o.checks.filter(r=>r.state==='pending'||r.state==='confirmed'&&!r.evidence.trim());
      if(pending.length)issues.push(pending.length+' checks awaiting a decision or reference');
      if(!r?.rows)issues.push('No complete '+o.mode+' scenario');
      else if(!r.completed)issues.push('No expected robotic completions');
      const demo=!!b&&['example','modified'].includes(b.origin);
      if(demo)issues.push('Based on a fictional example');
      const status=expired||holds.length?'Hold':demo?'Illustration only':issues.length?'Open':'Documented';
      return {id,status,issues,expired,pending:pending.length,holds:holds.length,demo,currency:b?.currency??null,scenario:b?.scenario??null,
       annualDemand:b?.inputs.demand??null,capacity:r?.capacity??null,opening:r?.opening??null,completed:r?.completed??null,
       used:r?.rows?Math.round(r.rows.reduce((s,v)=>s+v.attempts,0)):null,
       yearOne:r?.rows?r.opening+r.rows[0].running+r.rows[0].closing:null,
       pv:r?.pvPortfolio??null,increment:r?.pvIncrement??null,stress:b?.stress?.[o.mode]?.pvIncrement??null,
       minimumPaidUnused:r?.rows&&o.mode==='lease'?r.rows.reduce((s,v)=>s+v.unusedMinimum*b.inputs.leaseUse,0):null};
    });
    const blocks=[];
    if(rows.length<2)blocks.push('Add two or more offers.');
    if(!sheet.date)blocks.push('Set the review date.');
    if(!sheet.basis.trim()||!sheet.aligned)blocks.push('Describe and confirm the common scope, alternative and tax basis.');
    const keys=sheet.offers.map(x=>[x.supplier,x.system,x.reference,x.mode].map(s=>s.toLowerCase().trim()).join('|'));
    if(new Set(keys).size<keys.length)blocks.push('Resolve duplicate quote identifiers.');
    const set=sheet.offers.map(o=>o.budget).filter(Boolean);
    const mismatch=[];
    if(new Set(set.map(x=>x.currency)).size>1)mismatch.push('currency');
    for(const k of ['years','discount','demand','alternative'])if(new Set(set.map(x=>x.inputs[k])).size>1)mismatch.push(fields[k][0].toLowerCase());
    if(mismatch.length)blocks.push('Align '+mismatch.join(', ')+'.');
    if(rows.some(r=>r.status!=='Documented'))blocks.push('Address each open, held or illustrative offer before comparing cash differences.');
    const comparable=blocks.length===0;
    for(const r of rows){
      r.gap=comparable?r.pv-rows[0].pv:null;
      r.stressGap=comparable?r.stress-rows[0].stress:null;
    }
    return {sheet,rows,blocks,comparable};
  }
  function readReview(raw,template,stages){
    if(!record(raw)||raw.template!==template||![reviewVersion,'2026.12.29.2'].includes(raw.version)||!Array.isArray(raw.items)||raw.items.length!==stages.length)throw Error('Choose a review exported from this version of this template.');
    const context=raw.context;
    if(!record(context)||!bounded(context.title)||!bounded(context.comparator)||!bounded(context.measure,500)||!bounded(context.proposal,1600)||!dateOK(context.date))throw Error('Review heading or review date is invalid.');
    const items=raw.items.map((row,i)=>{
      if(!record(row)||row.sequence!==i+1||row.stage!==stages[i]||typeof row.reviewed!=='boolean'||typeof row.unresolved!=='boolean'||!bounded(row.owner)||!bounded(row.evidence,500)||!bounded(row.notes,1600)||!dateOK(row.due))throw Error('Check review step '+(i+1)+'.');
      const {reviewed,unresolved,owner,due,evidence,notes}=row;
      return {reviewed,unresolved,owner,due,evidence,notes};
    });
    const {title,comparator,date,measure,proposal}=context;
    const budget=template==='hospital'&&raw.budget!=null?readBudget(raw.budget,true):null;
    const comparison=template==='hospital'&&raw.comparison!=null?readComparison(raw.comparison):null;
    return {context:{title,comparator,date,measure,proposal},items,budget,comparison};
  }
  function reviewState(items){
    const reviewed=items.filter(x=>x.reviewed).length,unresolved=items.filter(x=>x.unresolved).length;
    const undocumented=items.filter(x=>x.reviewed&&!x.evidence.trim()).length;
    const incomplete=items.filter(x=>!x.reviewed||x.unresolved||!x.evidence.trim());
    const unassigned=incomplete.filter(x=>!x.owner.trim()||!x.due).length;
    const state=unresolved?'Hold for review':reviewed<items.length?'Review incomplete':undocumented?'Evidence references missing':'Review recorded, sign-off separate';
    return {reviewed,unresolved,undocumented,unassigned,state};
  }
  function closingQuarter(base,sales,cases){
    if(!base||!present(sales)||sales<1||sales>1e6||!Number.isSafeInteger(cases)||cases<0||cases>1e8)return null;
    const {prior,stub,ranges}=base,pairs=['volume','margin','spend'];
    if(!prior||!stub||!ranges||!['calls','q4Calls','costs'].every(k=>present(prior[k])&&prior[k]>0)||
      !['calls','sales','gross','costs'].every(k=>present(stub[k])&&stub[k]>=0)||
      !pairs.every(k=>Array.isArray(ranges[k])&&ranges[k].length===2&&ranges[k].every(present)&&ranges[k][1]>=ranges[k][0]))return null;
    const values=x=>[x[0],(x[0]+x[1])/2,x[1]];
    const procedures=values(ranges.volume).map(g=>{
      const implied=prior.calls*(1+g/100)-stub.calls;
      return {annualGrowth:g,quarter:implied,growth:100*(implied/prior.q4Calls-1)};
    });
    const margins=values(ranges.margin).map(g=>({target:g,required:((stub.sales+sales)*g/100-stub.gross)/sales*100}));
    const expense=values(ranges.spend).map(g=>({target:g,required:prior.costs*(1+g/100)-stub.costs}));
    const implied=100*((stub.calls+cases)/prior.calls-1);
    return {sales,cases,procedures,margins,expense,annualCases:stub.calls+cases,annualGrowth:implied,
      annualSales:stub.sales+sales,quarterGrowth:100*(cases/prior.q4Calls-1),
      position:implied<ranges.volume[0]-1e-8?'Below':implied>ranges.volume[1]+1e-8?'Above':'Within'};
  }
  return {closingQuarter,version,fields,example,shared,buyKeys,rentKeys,model,breakEven,valuation,bridge,ownerValue,currencies,origins,sessionFields,sampleSchedule,calendar,reviewVersion,readBudget,readReview,reviewState,offerVersion,lines,blankOffer,blankComparison,readComparison,assessComparison};
});
