(function(){
 const {one,all,esc,fmt,save,numbers,table}=window.ResearchUI, M=window.DecisionModels;
 const app=one('#ir-calculator'),currency=one('#ir-currency'),dest=one('#ir-results');
 const group=(title,keys,desc)=>`<fieldset><legend>${title}</legend><p class="ir-fine">${desc}</p><div class="ir-fields">${keys.map(k=>{
  const [name,unit,min,max,step]=M.fields[k];
  return `<label><span>${name}<small>${unit==='money'?'<span data-unit></span>':unit}</small></span><input id="cost-${k}" inputmode="${step===1?'numeric':'decimal'}" type="number" step="${step===1?'1':'any'}" min="${min}" max="${max}" autocomplete="off" placeholder="Required"></label>`;
 }).join('')}</div></fieldset>`;
 one('[data-inputs]',app).innerHTML=group('01 · Demand and capacity',M.shared.slice(0,9),'Use whole minutes and counts. Keep availability separate from ramp-up and completion. Enter zero delay if billing starts with patient service. Paid time lost before opening reduces available slots.')+
 group('02 · Costs shared by both offers',M.shared.slice(9),'Count incremental cash only. Leave unknown amounts empty. Use zero only for an item you know is free or absent.')+
 group('03 · Purchase offer',M.buyKeys,'The purchase can be evaluated without a lease quote. Service begins after the covered years.')+
 group('04 · Lease or pay per use',M.rentKeys,'Include service in the recurring fees. Enter only the parts that are billed outside the package.');
 one('.ir-toolbar',app).hidden=false;
 currency.replaceChildren(...M.currencies.map(c=>new Option(c,c)));
 const keys=Object.keys(M.fields),input=k=>one('#cost-'+k);
 let origin='empty',report,schedule=null;
 const linked=['duration','minutes','availability'];
 const editor=window.irSessionEditor(one('#ir-calendar'),v=>{
   remember();
   const valuesNow=values();
   if(v){
     const cal=M.calendar(v);for(const k of linked)valuesNow[k]=cal[k];
   }
   fill(valuesNow,v?.fictional||origin==='example'||origin==='modified'?'modified':'local',v);
   message.textContent=v?'Session limits applied. Verify the three linked capacity fields and operating costs.':'Capacity now pools annual minutes. Check the three editable fields.';
 });
 const values=()=>Object.fromEntries(keys.map(k=>[k,input(k).value===''||!Number.isFinite(input(k).valueAsNumber)?null:input(k).valueAsNumber]));
 function render(){
  const data={...values(),...(schedule?{schedule}:{})},code=currency.value;
  all('[data-unit]',app).forEach(x=>x.textContent=code);
  const label=M.origins[origin];
  one('[data-origin]',app).textContent=label;
  const money=(x,d=0)=>x==null?'n/a':fmt(x,d)+' '+code;
  const a=M.model(data,'purchase'),b=M.model(data,'lease'),both=!!a.rows&&!!b.rows;
  const errors=new Set([...(a.missing||[]),...(b.missing||[])]);
  for(const k of keys)input(k).setAttribute('aria-invalid',String(errors.has(k)&&(input(k).value!==''||input(k).validity.badInput)));
  function route(m){
   const title=m.mode==='purchase'?'Purchase':'Lease or usage contract';
   if(!m.rows)return `<div class="ir-empty"><h3>${title}</h3><p>Cannot estimate yet. ${m.missing.length} required fields are missing or outside their range.</p><details class="ir-detail"><summary><span>Inputs</span><b>What is missing?</b></summary><div class="ir-in">${m.missing.map(k=>`<a href="#cost-${k}">${M.fields[k][0]}</a>`).join(' · ')}</div></details></div>`;
   m.firstParityDemand=M.breakEven(data,m.mode);
   const v=m.pvIncrement;
   return `<section class="ir-result"><p class="ir-k">${label} · ${code} · ${data.years} years</p><h3>${title}</h3>${numbers([
    [fmt(m.costPerCompleted,2),'Per completion','Discounted programme cost per completed robotic case'],
    [fmt(m.pvProgram),'Programme cost','Present value, including initial and exit costs'],
    [fmt(v),'Extra cost vs usual care',v<0?'Modelled saving across all cases':'Present value across all cases']
   ])}<p>${m.completed?`${fmt(m.completed,1)} expected robotic completions across the horizon. ${m.additionalValueNeeded>0?`An additional ${money(m.additionalValueNeeded,2)} of cash benefit per completion would be needed for parity.`:`This scenario meets cash parity at the entered demand.`}`:'No robot-assisted completions. A unit cost cannot be estimated.'}</p>
   <p>${m.firstParityDemand?`The first modelled annual demand at cash parity is ${fmt(m.firstParityDemand)} cases.`:`No cash parity within the tested capacity of ${fmt(Math.min(m.capacity,100000))} attempts per year.`} ${m.mode==='lease'?`Unused billable attempts over the term: ${fmt(m.rows.reduce((s,x)=>s+x.unusedMinimum,0))}.`:''}</p>
   ${table(['Period','Attempts','Completed','Usual care','Service or fees','Programme','Extra cash cost','Discounted difference'],[
    ['Start','n/a','n/a','n/a','n/a',fmt(m.opening),fmt(m.opening),fmt(m.opening)],
    ...m.rows.map(r=>[String(r.year),fmt(r.attempts),fmt(r.completed,1),fmt(r.conventional,1),fmt(r.fee),fmt(r.running+r.closing),fmt(r.change),fmt(r.discountedChange)])
   ],'Annual schedule · '+code+' · expected counts','numeric')}
   <p class="ir-fine">Full programme cash before discounting is ${money(m.undiscountedProgram)}. Discounted cost for all patients is ${money(m.pvPortfolio)} including usual care for cases outside the robot pathway. All-usual-care reference is ${money(m.pvBaseline)}. Figures are rounded only for display.</p></section>`;
  }
  const lines=[a,b].map(route).join('');
  const tests=[.5,.75,1,1.25,1.5].map(multiplier=>{
    const v={...data,demand:Math.round(data.demand*multiplier)};
    const purchase=M.model(v,'purchase'),lease=M.model(v,'lease');
    return {percent:multiplier*100,demand:v.demand,attempts:purchase.rows?.[0]?.attempts??lease.rows?.[0]?.attempts??null,purchase:purchase.pvIncrement??null,lease:lease.pvIncrement??null};
  });
  const sensitivity=(a.rows||b.rows)?table(['Demand vs input','Eligible each year','First-year attempts','Purchase vs usual','Lease vs usual'],tests.map(x=>[x.percent+'%',fmt(x.demand),fmt(x.attempts),fmt(x.purchase),fmt(x.lease)]),'Sensitivity · discounted extra cost in '+code+' · negative means lower cash cost','numeric'):'';
  const difference=both?a.pvPortfolio-b.pvPortfolio:null;
  const overview=both?`<aside class="ir-note"><strong>${label} · same ${fmt(data.demand)} cases per year</strong><p>${Math.abs(difference)<.01?'Equal present costs in this scenario.':`${difference<0?'Purchase':'The lease or usage contract'} costs ${money(Math.abs(difference))} less in present value than ${difference<0?'the lease or usage contract':'purchase'}.`} ${a.capacity<data.demand?`The room can accommodate only ${fmt(a.capacity)} attempts in a full year.`:'The input demand fits inside the stated room capacity.'} ${Math.min(a.pvIncrement,b.pvIncrement)>0?'Both offers cost more than usual care.':''}</p></aside>`:'';
  const delays=(a.rows||b.rows)?Array.from(new Set([0,3,6,12,24,data.lag])).sort((a,b)=>a-b).map(lag=>{
    const buy=M.model({...data,lag},'purchase'),lease=M.model({...data,lag},'lease');
    return {lag,firstYear:(buy.rows||lease.rows)[0].attempts,totalCompleted:buy.completed??lease.completed,purchase:buy.pvIncrement??null,lease:lease.pvIncrement??null,
      fullIdleYears:(buy.rows||lease.rows).filter(r=>r.idleMonths===12).length,
      idleLeaseFees:lease.rows?.filter(r=>r.idleMonths===12).reduce((s,r)=>s+r.fee,0)??null,
      unusedMinimum:lease.rows?.reduce((s,r)=>s+r.unusedMinimum,0)??null};
  }):[];
  const delayTable=delays.length?`<h3>What if billing starts before the first case?</h3>${table(['Paid delay','Year 1 attempts','Total completions','Extra PV · purchase','Extra PV · lease','Lease fees in fully idle years','Unused minimum cases'],delays.map(x=>[x.lag+' months',fmt(x.firstYear),fmt(x.totalCompleted,1),fmt(x.purchase),fmt(x.lease),x.fullIdleYears?fmt(x.idleLeaseFees):'n/a',fmt(x.unusedMinimum)]),'Fixed horizon · '+code+' · versus usual care','numeric')}<p class="ir-fine">The contract, service cover and staff costs start on schedule. Only usable time changes. The fee column sums nominal fixed and minimum charges for wholly idle years, excluding staffing, initial outlay and partial years. The last column covers the whole term. The cash gap already includes these fees. Ask suppliers to start the payment clock at acceptance and define extensions if a site is delayed.</p>`:'';
  dest.innerHTML=overview+lines+sensitivity+delayTable;
  report={modelVersion:M.version,scenario:label,currency:code,inputs:values(),schedule,fields:M.fields,results:{purchase:a,lease:b,purchaseLessLease:difference},sensitivity:(a.rows||b.rows)?tests:[],delayScenarios:delays,basis:'Local planning scenario. Equal demand, fallback care, year-end discounting. No clinical or purchasing approval.',method:'whyhumanoid · Intuitive · Costs · How the comparison works',references:all('#benchmarks a.ir-out').map(e=>e.href)};
 }
 function fill(data,type,v=null){schedule=v;editor.set(v);for(const k of keys){input(k).value=data[k]??'';input(k).readOnly=!!v&&linked.includes(k)}origin=type;render()}
 const file=one('#budget-file'),message=one('[data-cost-message]'),undo=one('[data-undo-cost]');
 let restore=null;
 const remember=()=>{if(Object.values(values()).some(v=>v!==null)){restore={currency:currency.value,origin,inputs:values(),schedule};undo.hidden=false}};
 const open=x=>{currency.value=x.currency;fill(x.inputs,x.origin,x.schedule)};
 undo.onclick=()=>{if(restore)open(restore);undo.hidden=true;restore=null;message.textContent='Previous entries restored.'};
 one('[data-load-cost]').onclick=()=>file.click();
 file.onchange=async()=>{
  const item=file.files[0];file.value='';if(!item)return;
  try{
   if(item.size>1048576)throw Error('Choose a JSON file smaller than 1 MB.');
   const raw=JSON.parse(await item.text());
   const src=raw.template==='hospital'?raw.budget:raw;
   const local=M.readBudget(src);
   remember();open(local);message.textContent='Inputs restored and recalculated. Check the original assumptions before use.';
  }catch(e){message.textContent=(e instanceof SyntaxError?'The file is not valid JSON.':e.message)+' Current inputs are unchanged.'}
 };
 one('[data-example]').onclick=()=>{remember();currency.value='EUR';fill(M.example,'example');message.textContent='Fictional figures for practising the comparison.'};
 one('[data-clean]').onclick=()=>{remember();fill({},'empty');message.textContent='Inputs cleared.'};
 one('[data-export]').onclick=()=>save('whyhumanoid-programme-costs.json',{exported:new Date().toISOString(),...report});
 for(const k of keys)input(k).oninput=()=>{origin=['example','modified'].includes(origin)?'modified':'local';render()};
 currency.onchange=()=>{if(origin==='example')origin='modified';message.textContent='The currency label changed. Amounts were not converted.';render()};render();
})();
