/* A portable board record. No network, automatic saving, account or patient data. */
(function(){
 'use strict';
 const {all,one,save,exportCSV,fmt,esc:e,table,url}=window.ResearchUI, M=window.DecisionModels;
 const field=(k,name,kind='text',limit=160,hint='')=>`<label${kind==='area'?' class="ir-width"':''}><span>${e(name)}</span>${kind==='area'?`<textarea rows="2"`:`<input type="${kind}"`} data-local="${k}" autocomplete="off" spellcheck="false" maxlength="${limit}" placeholder="${e(hint)}"${kind==='area'?'></textarea>':'>'}</label>`;
 const button=(k,label,cls='')=>`<button type="button" class="ir-btn ${cls}" data-${k}>${label}</button>`;
 const file=k=>`<input type="file" id="${k}-file" aria-label="Local ${k} file" accept=".json,application/json" hidden>`;
 const fields=el=>Object.fromEntries(all('[data-local]',el).map(c=>[c.dataset.local,c.value]));
 const show=(el,v)=>all('[data-local]',el).forEach(c=>c.value=v?.[c.dataset.local]??'');
 const display=x=>x?.trim()?e(x):'Unspecified';
 const quality=row=>row.unresolved?'Blocked':!row.reviewed?'Open':!row.evidence.trim()?'Needs a reference':'Reviewed';
 for(const app of all('[data-check]')){
   const steps=all('details[data-step]',app),bar=one('.ir-toolbar',app);
   const name=app.dataset.check,hospital=name==='hospital',panel=one('[data-local-review]',app),brief=one('[data-brief]',app);
   const title=hospital?'Hospital review':'Integration review';
   const slug='whyhumanoid-'+name+'-review';
   let budget=null,previous=null;
   const offers=hospital?window.irQuotes:null;
   const exercise=hospital?window.irData?.worked:null;
   function linkEvidence(){
    if(!exercise)return;
    for(const step of steps){
      const key=one('[data-local=evidence]',step).value.match(/^\[([a-z0-9-]+)\]/)?.[1];
      const record=key&&Object.hasOwn(exercise.readings,key)?exercise.readings[key]:null;
      const panel=one('[data-example-docs]',step);
      if(!panel||panel.dataset.rendered===(record?.id||''))continue;
      panel.dataset.rendered=record?.id||'';
      panel.innerHTML=record?record.urls.map((u,i)=>url(u,record.by[i])).join(''):'';
      panel.hidden=!record;
    }
   }
   panel.innerHTML=`<h3>Prepare the decision record</h3>
   <p class="ir-fine">Use roles and document references only. Leave out personal, patient and confidential information. These notes stay on this page until you download a copy. Nothing is submitted. Opening a review replaces the current entries.</p>
   <div class="ir-fields">${field('title',hospital?'Service and procedure':'Process and accepted task','text',160,'A defined service at one location')}${field('comparator','Current alternative','text',160,'Existing pathway')}${field('date','Review date','date')}${field('measure','What must improve, by how much and by when?','area',500,'Baseline, target, time window and source')}${field('proposal','Proposed action and reason','area',1600,'State the decision requested, principal uncertainty and condition for reconsideration.')}</div>
   ${hospital?`<div class="ir-budget"><div class="ir-toolbar">${button('attach-budget','Attach cost scenario')}${file('cost')}<span data-budget-status>No cost scenario attached</span>${button('detach-budget','Remove scenario')}</div><p class="ir-fine">Select the JSON calculation exported from Costs. This page recalculates both offers, then tests lower demand and a later opening.</p><div data-budget-output></div><a href="#offers" class="ir-fine">Compare written offers</a> · <span data-offer-status class="ir-fine"></span></div>`:''}
   <div class="ir-toolbar">${button('check-save','Export review','primary')}${button('check-load','Open review')}${file('review')}${button('print-brief','Print board brief')}${button('actions-csv','Export actions')}${button('uncheck','Reset')}${button('undo-review','Undo replacement')}</div>
   <p role="status" class="ir-fine" data-feedback></p><div class="ir-status-row"><p class="ir-fine" data-unassigned></p>${button('next-step','Go to first open step')}</div>`;
   const act=k=>one('[data-'+k+']',panel),undo=act('undo-review');
   undo.hidden=true;
   const msg=s=>{act('feedback').textContent=s};
   for(const step of steps){
    const edit=one('[data-edit]',step);
    edit.innerHTML=`<div class="ir-fields">${field('owner','Assigned role or team','text',160,'Accountable role')}${field('due','Due date','date')}${field('evidence','Evidence reference','text',500,'Document, version, date, page')}${field('notes','Finding or next action','area',1600,'What has been verified? What would change the decision?')}</div>`;
    if(exercise)edit.insertAdjacentHTML('beforeend','<div class="ir-refs" data-example-docs hidden></div>');
    edit.hidden=false;
    one('[data-review]',step).hidden=false;
   }
   const get=()=>steps.map((s,i)=>({sequence:i+1,stage:s.dataset.step,question:one('summary b',s).firstChild.textContent,
     ...Object.fromEntries(all('.ir-dl>div',s).map(x=>[one('dt',x).textContent,one('dd',x).textContent])),
     references:all('a[href]',s).map(a=>a.href),
     reviewed:!!one('input[value=reviewed]',s)?.checked,unresolved:!!one('input[value=block]',s)?.checked,...fields(s)}));
   const snapshot=()=>({version:M.reviewVersion,template:name,exported:new Date().toISOString(),scope:'Local review. No legal, clinical, procurement or safety authorisation.',context:fields(panel),items:get(),budget,comparison:offers?.get()??null});
   function costHtml(){
    if(!budget)return hospital?'<p>No scenario attached. A missing cost is unknown.</p>':'';
    const b=budget,{inputs:a,stress:s,results:r}=b;
    return `<h3>${e(b.scenario)} · ${e(b.currency)}</h3><p class="ir-fine">${fmt(a.demand)} eligible cases per year · ${fmt(a.lag)} months of paid delay · ${fmt(a.years)} years · ${fmt(a.discount,2)}% discount rate</p>`+
    (b.schedule?`<p>Capacity capped by the attached operating lists at ${fmt(M.calendar(b.schedule).capacity)} attempts a year, compared with ${fmt(M.calendar(b.schedule).pooled)} when pooling minutes. The capacity applies to both routes before demand and ramp.</p>`:'')+
    table(['Funding','Initial cash','Completed cases','Cash cost per completion','Extra cost','Stressed extra cost'],['purchase','lease'].map(k=>{
     const x=r[k];return [k==='purchase'?'Purchase':'Lease or usage fee',fmt(x.opening),fmt(x.completed,1),fmt(x.costPerCompleted,2),fmt(x.pvIncrement),fmt(s[k].pvIncrement)];
    }),'Extra present cost relative to usual care · '+e(b.currency),'numeric')+
    `<p class="ir-fine">Completion counts cover the full horizon. Cost per completion uses discounted programme costs and discounted completed cases. A positive gap means higher cash costs than usual care. The stress case uses ${fmt(s.demand)} eligible cases a year and ${s.lag} months of paid delay, with unchanged capacity. “n/a” means the route or unit figure cannot be estimated. Confirm all input assumptions against local quotes.</p>`;
   }
   function refreshBudget(){
    if(!hospital)return;
    act('budget-status').textContent=budget?budget.scenario+' · '+budget.currency:'No cost scenario attached';
    act('detach-budget').hidden=!budget;
    act('budget-output').innerHTML=budget?costHtml():'';
   }
   function update(){
     linkEvidence();
     const values=get(),z=M.reviewState(values);
     const progress=`${z.reviewed}/${steps.length} reviewed · ${z.unresolved} unresolved · ${z.state}`;
     one('[data-progress]',bar).textContent=progress;
     if(offers)act('offer-status').textContent=offers.status();
     one('[data-expand]',bar).textContent=steps.every(x=>x.open)?'Collapse all':'Expand all';
     act('unassigned').textContent=`${z.undocumented} reviewed without a reference · ${z.unassigned} open steps missing an owner or due date`;
     act('next-step').hidden=values.every(x=>quality(x)==='Reviewed');
     steps.forEach((s,i)=>{
      const tag=one('[data-status]',s),q=quality(values[i]);
      tag.hidden=false;tag.textContent=q;tag.classList.toggle('ir-hold',values[i].unresolved);
     });
   }
   const printView=()=>{
     const c=fields(panel),items=get();
     const open=items.filter(x=>quality(x)!=='Reviewed');
     const row=r=>`<section class="ir-action-item"><h4>${r.sequence}. ${e(r.stage)} · ${quality(r)}</h4><p>${e(r.question)}</p><p><strong>Owner</strong> ${display(r.owner)} · <strong>Due</strong> ${display(r.due)}</p><p><strong>Evidence</strong> ${display(r.evidence)}</p><p><strong>Finding or action</strong> ${display(r.notes)}</p></section>`;
     brief.innerHTML=`<p class="ir-k">whyhumanoid / ${title} / ${display(c.date)}</p><h2>${display(c.title)}</h2>
      <p><strong>Alternative</strong> ${display(c.comparator)}</p><p><strong>Success measure</strong> ${display(c.measure)}</p>
      <p><strong>Proposal</strong> ${display(c.proposal)}</p><h3>${e(one('[data-progress]',bar).textContent)}</h3>
      ${offers?`<p><b>Offers</b> ${e(offers.status())}</p>`:''}<p>Draft for discussion. Local evidence and calculations have not been independently checked. Approval and authorisation remain separate decisions.</p>
      ${costHtml()}${offers?.annex()??''}${open.length?`<h3>Open work</h3>${open.sort((a,b)=>Number(b.unresolved)-Number(a.unresolved)).map(row).join('')}`:''}
      ${open.length<items.length?`<h3>Reviewed with references</h3>${items.filter(x=>quality(x)==='Reviewed').map(row).join('')}`:''}`;
   };
   function restore(x){
     show(panel,x?.context);
     steps.forEach((s,i)=>{const item=x?.items[i];show(s,item);
       one('input[value=reviewed]',s).checked=!!item?.reviewed;
       one('input[value=block]',s).checked=!!item?.unresolved;
     });
     budget=x?.budget??null;offers?.set(x?.comparison);refreshBudget();update();
   }
   function remember(){previous=snapshot();undo.hidden=false}
   function choose(kind,fn){
     const control=one('#'+kind+'-file',panel);
     control.onchange=async()=>{
      const f=control.files[0];control.value='';if(!f)return;
      try{
       if(f.size>1048576)throw Error('Choose a JSON file smaller than 1 MB.');
       fn(JSON.parse(await f.text()));
      }catch(err){msg((err instanceof SyntaxError?'The file is not valid JSON.':err.message)+' Current entries are unchanged.')}
     };
     return ()=>control.click();
   }
   bar.hidden=panel.hidden=false;
   if(exercise)for(const trigger of all('[data-example-board]')){
     trigger.hidden=false;
     trigger.onclick=()=>{
       const doc=exercise.files[trigger.dataset.exampleBoard];
       const prepared=M.readReview(doc,name,steps.map(s=>s.dataset.step));
       remember();restore(prepared);
       steps.forEach((s,i)=>s.open=prepared.items[i].unresolved);
       msg('Worked review loaded. No local approvals or due dates have been assumed. Check the three highlighted gaps first. Undo restores the previous record.');
       one('#journey').scrollIntoView({block:'start'});act('feedback').tabIndex=-1;act('feedback').focus({preventScroll:true});
     };
   }
   if(offers){
     window.addEventListener('offer-change',()=>{act('offer-status').textContent=offers.status()});
     one('[data-local="date"]',panel).addEventListener('input',offers.refresh);
   }
   app.addEventListener('input',ev=>{if(ev.target.type!=='file')update()});
   steps.forEach(s=>s.ontoggle=update);
   one('[data-expand]',bar).onclick=()=>{const open=!steps.every(s=>s.open);steps.forEach(s=>s.open=open);update()};
   act('next-step').onclick=()=>{
     const items=get(),i=items.findIndex(x=>x.unresolved),target=steps[i<0?items.findIndex(x=>quality(x)!=='Reviewed'):i];
     if(target){target.open=true;target.scrollIntoView({block:'start'});one('summary',target).focus({preventScroll:true})}
   };
   act('check-load').onclick=choose('review',raw=>{
     const x=M.readReview(raw,name,steps.map(s=>s.dataset.step));
     remember();restore(x);msg('Review restored. Check the original references and any attached budget.');
   });
   if(hospital){
    act('attach-budget').onclick=choose('cost',raw=>{
      const x=M.readBudget(raw,true);
      remember();budget=x;refreshBudget();msg('Scenario recalculated from inputs. Verify all amounts and assumptions.');
    });
    act('detach-budget').onclick=()=>{remember();budget=null;refreshBudget();msg('Cost scenario removed.')};
   }
   undo.onclick=()=>{if(previous)restore(previous);previous=null;undo.hidden=true;msg('Previous review restored.')};
   act('uncheck').onclick=()=>{remember();restore(null);msg('Review cleared. You can undo this replacement.')};
   act('check-save').onclick=()=>{
     try{const x=snapshot();M.readReview(x,name,steps.map(s=>s.dataset.step));save(slug+'.json',x);msg('Keep the JSON file private. Use Open review to continue from it.')}
     catch(err){msg(err.message)}
   };
   act('actions-csv').onclick=()=>exportCSV(slug+'-actions.csv',[['Sequence','Stage','Status','Question','Assigned role','Due date','Evidence','Finding or action','Proposed deliverable','Source'],...get().map(x=>[x.sequence,x.stage,quality(x),x.question,x.owner,x.due,x.evidence,x.notes,x['Record to produce'],x.references.join(' ')])]);
   act('print-brief').onclick=()=>{
    printView();document.body.classList.add('ir-print-brief');
    try{window.print()}finally{document.body.classList.remove('ir-print-brief')}
   };
   window.addEventListener('beforeprint',printView);
   refreshBudget();update();
 }
})();
