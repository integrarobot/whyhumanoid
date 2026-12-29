/* Local worksheets. Inputs are never sent, added to URLs or stored. */
(function(){
 'use strict';
 const {one,all,fmt,esc,save,numbers,table}=window.ResearchUI;
 const panel=one('[data-screen]');
 if(panel){
  const fields=all('input',panel),out=one('[data-candidates]',panel);
  one('[data-compare]',panel).onclick=()=>{
   const bad=fields.find(node=>!node.checkValidity()||(node.name!=='tool'&&node.valueAsNumber<=0));
   if(bad){out.textContent='Enter positive part mass and reach, and zero or positive tool mass. The limits are 500 kg per mass and 10,000 mm.';bad.focus();return}
   const [pieces,tool,reach]=fields.map(node=>node.valueAsNumber);
   const kg=pieces+tool;
   const options=window.urData.arms.filter(r=>r.controller!=='Earlier'&&r.reachMm!==null&&r.kg>=kg&&r.reachMm>=reach);
   out.innerHTML=`<p><strong>${esc(Number(kg.toPrecision(10)))} kg · ${esc(reach)} mm</strong></p>`+
    (options.length?table(['Nominal match','Controller','Rated kg','Reach mm','Check'],options.map(r=>[esc(r.model),esc(r.controller),r.kg,r.reachMm,esc(r.note)]),'Figures to check with the supplier'):'<p>No configuration in the comparison clears both thresholds.</p>')+
    '<p>These are numerical comparisons only. Obtain a reviewed application drawing, load profile and risk assessment. See exclusions below.</p>';
  };
  fields.forEach(x=>x.oninput=()=>{out.textContent=''});
  one('[data-clear]',panel).onclick=()=>{fields.forEach(x=>x.value='');out.textContent='';fields[0].focus()};
 }
 const brief=one('[data-request]');
 if(brief){
  const fields=all('textarea',brief),status=one('[data-progress]',brief);
  function refresh(){status.textContent=fields.filter(t=>t.value.trim()).length+' of '+fields.length+' sections drafted. No message is sent.'}
  fields.forEach(t=>t.oninput=refresh);
  refresh();
  one('[data-rfq]',brief).onclick=()=>{
   const txt=['Request for quotation · draft for review','',...fields.map(t=>t.dataset.topic+'\n'+(t.value.trim()||'[Open · '+t.placeholder+']')+'\n'),'Requested reply',...all('li',brief).map(t=>'- '+t.textContent)].join('\n');
   save('cell-request.txt',txt+'\n','text/plain;charset=utf-8');status.textContent='Local draft generated. Review open fields before sharing.';
  };
 }
 const box=one('[data-ur-cost]');
 if(!box)return;
 const {fields,example,run}=window.URCost;
 const input=k=>one('[name="'+k+'"]',box);
 const keys=Object.keys(fields);
 const output=one('[data-estimate]',box),error=one('[data-error]',box),kind=one('[data-kind]',box),button=one('[data-export]',box);
 let saved=null,sample=false;
 function reset(){
  saved=null;button.disabled=true;error.textContent='';output.innerHTML='';output.hidden=true;
 }
 function state(){
  kind.textContent=sample?'Fictional example · no vendor prices.':'Local scenario · confirm the inputs against your own records.';
 }
 all('input,select',box).forEach(n=>n.oninput=()=>{reset();sample=false;state()});
 one('[data-clear]',box).onclick=()=>{
   reset();sample=false;keys.forEach(k=>input(k).value='');kind.textContent='No scenario loaded.';input('years').focus();
 };
 function compute(move){
  reset();
  const currency=input('currency').value;
  const a=Object.fromEntries(keys.map(k=>[k,input(k).valueAsNumber]));
  const b=run(a);
  if(b.error){
   error.textContent=b.error;input(b.key).focus();return;
  }
  const money=(x,d=2)=>esc(currency)+' '+fmt(x,d);
  const variants=[
    ['Entered values',b],
    ['50% longer loss per stop',run({...a,wait:a.wait*1.5})],
    ['10 more paid min per shift',run({...a,routine:a.routine+10})]
  ];
  const stresses=table(['Scenario','Good capacity per year','Shortfall','Present value difference'],variants.map(([title,r])=>[title,r.error?'Outside model':fmt(r.capacity),r.error?'n/a':fmt(r.shortfall),r.error?esc(r.error):r.shortfall?'Insufficient output':money(r.net)]),'Sensitivity at the same demand');
  saved={version:1,illustration:sample,currency,inputs:a,units:Object.fromEntries(keys.map(k=>[k,fields[k][0]])),results:b,sensitivity:variants.slice(1)};
  button.disabled=false;
  output.hidden=false;
  output.innerHTML=`<p class="ir-k">${sample?'Fictional example':'Local comparison'} · ${fmt(a.years)} years</p><h3>${b.shortfall?'Capacity falls short':'Planned capacity covers the order'}</h3>`+
   numbers([[fmt(b.capacity),'Good capacity / year',fmt(b.attempts)+' possible attempts'],[fmt(a.demand),'Required / year',fmt(b.shortfall)+' short'],[fmt(b.hours,1),'Paid hours / year',money(b.annualPaid)+' in labour']])+
   (b.shortfall?'<p>Price a fallback for the missing units or change the schedule. The alternatives do not deliver equal output. The cost comparison is withheld.</p>':
    table(['Cost at the required volume','Cell','Alternative'],[
    ['Initial',money(b.capital),money(a.otherStart)],
    ['Each year',money(b.spend),money(a.otherAnnual)],
    ['Final removal less proceeds',money(a.exit-a.residual),money(a.otherExit)],
    ['Total, undiscounted',money(b.total),money(b.alternative)],
    ['Per good unit',money(b.unit),money(b.otherUnit)],
    ['Present cost',money(b.presentCost),money(b.presentOther)]
    ],'Comparable output across the horizon')+
    `<p>${fmt(b.need)} attempts required per year. ${fmt(b.minutes,1)} productive minutes per shift.</p>
    <p><strong>Alternative less cell in present value · ${money(b.net)}</strong></p>
    <p>${Math.abs(b.net)<0.005?'The present costs are equal to the nearest cent.':b.net>0?'The cell costs less under these assumptions.':'The alternative costs less under these assumptions.'} At ${money(b.equalAnnual)} per year for the alternative, both have the same present cost. Check staff redeployment and validation separately.</p>`)+stresses+
   '<p>Capacity uses a mean shift. Retest against actual lots and the longest interruptions. These estimates do not establish that the job is safe or feasible.</p>';
  if(move){output.focus({preventScroll:true});output.scrollIntoView({block:'start'})}
 }
 one('[data-example]',box).onclick=()=>{
  keys.forEach(k=>input(k).value=example[k]);input('currency').value='EUR';sample=true;state();compute(true);
 };
 one('[data-compute]',box).onclick=()=>compute(true);
 button.onclick=()=>{if(saved)save('cell-cost-scenario.json',saved)};
})();
