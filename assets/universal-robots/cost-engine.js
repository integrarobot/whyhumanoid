/* One shift pattern, one item per attempt. No external data or persistence. */
(function(host,make){
  const api=make();
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else host.URCost=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
 'use strict';
 // label, minimum, maximum, integer-only, illustration
 const fields={
   years:['Horizon · years',1,25,true,5],
   discount:['Annual discount rate · %',0,100,false,8],
   demand:['Good parts required per year',1,1e8,true,16000],
   days:['Working days per year',1,366,true,230],
   shifts:['Shifts per day',1,12,true,2],
   hours:['Hours per shift',0.1,24,false,8],
   setup:['Changeovers · min per shift',0,1440,false,30],
   stops:['Interruptions per shift · mean',0,1000,false,2],
   wait:['Lost min per interruption',0,1440,false,15],
   hands:['Staff min per interruption',0,1440,false,10],
   routine:['Other staff min per shift',0,1440,false,35],
   cycle:['Seconds per attempt while running',0.1,86400,false,600],
   yield:['First-pass yield · %',0.01,100,false,98],
   wage:['Cost of one paid hour',0,1e5,false,32],
   arm:['Arm, controller and pendant',0,1e8,false,35000],
   equipment:['Tool, sensing and fixture',0,1e8,false,12500],
   integration:['Engineering, machine and safeguards',0,1e8,false,20000],
   start:['Freight, downtime, training and sign-off',0,1e8,false,8000],
   fixed:['Annual service, software and fixed costs',0,1e8,false,5200],
   variable:['Consumables and material per attempt',0,1e5,false,1.8],
   exit:['Removal cost at end of horizon',0,1e8,false,2400],
   residual:['Resale proceeds at end of horizon',0,1e8,false,0],
   otherStart:['Alternative · initial cost',0,1e8,false,0],
   otherAnnual:['Alternative · annual cost at same output',0,1e10,false,78000],
   otherExit:['Alternative · final net cost',-1e8,1e8,false,0]
 };
 const groups=[
   ['Volume and comparison dates',['years','discount','demand']],
   ['One scheduled shift',['days','shifts','hours','setup','stops','wait','hands','routine','cycle','yield','wage']],
   ['Installed cell and operation',['arm','equipment','integration','start','fixed','variable','exit','residual']],
   ['A different way to deliver the same quantity',['otherStart','otherAnnual','otherExit']]
 ];
 const example=Object.fromEntries(Object.entries(fields).map(([k,a])=>[k,a[4]]));
 const whole=v=>Math.floor(v+Number.EPSILON*Math.max(1,v)*4);
 function run(a){
   for(const [k,[label,lo,hi,integer]] of Object.entries(fields)){
     if(!Number.isFinite(a[k])||a[k]<lo||a[k]>hi||(integer&&!Number.isSafeInteger(a[k])))return {error:label+' requires '+(integer?'a whole number':'a number')+' from '+lo+' to '+hi+'.',key:k};
   }
   if(a.shifts*a.hours>24)return {error:'Scheduled hours exceed 24 per day.',key:'shifts'};
   if(a.hands>a.wait)return {error:'Staff minutes during one interruption cannot exceed lost minutes in this single-person model.',key:'hands'};
   const shifts=a.days*a.shifts;
   const minutes=60*a.hours-a.setup-a.stops*a.wait;
   if(minutes<0)return {error:'Changeovers and interruptions exceed the length of the shift.',key:'wait'};
   const touch=a.setup+a.stops*a.hands+a.routine;
   if(touch>60*a.hours)return {error:'Paid attention exceeds one person per shift. Check for overlapping entries.',key:'routine'};
   const attempts=whole(60*minutes/a.cycle)*shifts;
   const capacity=whole(attempts*a.yield/100);
   const hours=shifts*touch/60;
   const capital=a.arm+a.equipment+a.integration+a.start;
   const annualPaid=hours*a.wage;
   const base={shifts,minutes,attempts,capacity,hours,annualPaid,capital,shortfall:Math.max(a.demand-capacity,0)};
   if(base.shortfall)return base;
   const need=Math.ceil(a.demand*100/a.yield-Number.EPSILON*Math.max(1,a.demand*100/a.yield)*4);
   const spend=annualPaid+a.fixed+need*a.variable;
   const end=a.exit-a.residual;
   const total=capital+a.years*spend+end;
   const alternative=a.otherStart+a.years*a.otherAnnual+a.otherExit;
   const r=a.discount/100;
   const factor=1/(1+r)**a.years;
   const yearsPV=Array.from({length:a.years},(_,i)=>1/(1+r)**(i+1)).reduce((x,y)=>x+y,0);
   const presentCost=capital+yearsPV*spend+factor*end;
   const presentOther=a.otherStart+yearsPV*a.otherAnnual+factor*a.otherExit;
   return {...base,need,spend,total,alternative,presentCost,presentOther,
    unit:total/(a.demand*a.years),otherUnit:alternative/(a.demand*a.years),
    net:presentOther-presentCost,annualGap:a.otherAnnual-spend,
    equalAnnual:(presentCost-a.otherStart-factor*a.otherExit)/yearsPV};
 }
 return {fields,groups,example,run};
});
