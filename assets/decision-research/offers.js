/* Local procurement review. Every attached cost scenario is recomputed from its inputs. */
(function(){
 'use strict';
 const {one,all,esc:e,fmt,save,exportCSV,table}=window.ResearchUI,M=window.DecisionModels;
 const app=one('#ir-offers');
 if(!app)return;
 const q=s=>one(s,app);
 const action=(id,label,style='')=>`<button class="ir-btn ${style}" type="button" data-quote-action="${id}">${label}</button>`;
 const field=(id,label,type='text')=>`<label>${e(label)}<input type="${type}" data-offer-value="${id}" autocomplete="off" ${type==='date'?'min="1000-01-01" max="9999-12-31"':'maxlength="160"'}></label>`;
 const file=`<input id="offer-file" type="file" accept=".json,application/json" hidden aria-label="Offer worksheet or cost calculation">`;
 app.hidden=false;
 app.innerHTML=`<div class="ir-toolbar">${action('add','Add an offer','primary')}${action('sample','See a fictional comparison')}${action('load','Open comparison')}${action('undo','Undo replacement')}${file}</div>
 <p class="ir-fine" data-offer-feedback role="status"></p>
 <div data-offer-body hidden>
 <div class="ir-fields ir-terms">
 <label>Review date<input id="offer-date" type="date" min="1000-01-01" max="9999-12-31"></label>
 <label>Common procedure, patient group, current alternative and tax treatment<textarea id="offer-basis" rows="2" maxlength="500" placeholder="State what is being compared and how tax is treated."></textarea></label>
 </div>
 <label class="ir-align"><input id="offer-aligned" type="checkbox">I have checked the same clinical scope, tax treatment and price basis across the offers.</label>
 <div data-offer-rows></div><div class="ir-toolbar">${action('add-more','Add another offer')}${action('save','Export comparison')}${action('csv','Export checks as CSV')}${action('brief','Print board brief')}</div>
 <div data-offer-summary></div></div>`;
 const rows=q('[data-offer-rows]'),summary=q('[data-offer-summary]'),basis=q('#offer-basis'),date=q('#offer-date'),aligned=q('#offer-aligned');
 const fileEl=q('#offer-file'),undoButton=q('[data-quote-action="undo"]');
 let previous=null,doc=M.blankComparison(),pending=null;
 undoButton.hidden=true;
 const say=t=>q('[data-offer-feedback]').textContent=t;
 const snapshot=()=>M.readComparison(doc);
 const evaluate=()=>{
    const result=M.assessComparison(doc);
    const date=one('[data-check="hospital"] [data-local="date"]')?.value;
    if(date&&doc.offers.length&&doc.date!==date){
      result.blocks.push('Match the quote review date to the board review date of '+date+'.');
      result.comparable=false;
      for(const row of result.rows){row.gap=null;row.stressGap=null}
    }
    return result;
 };
 const notify=()=>window.dispatchEvent(new Event('offer-change'));
 const status=()=>{
   if(!doc.offers.length)return 'No offers attached';
   try{
    const r=evaluate(),held=r.rows.filter(x=>x.status==='Hold').length;
    return doc.offers.length+' offer'+(doc.offers.length===1?'':'s')+' · '+(r.comparable?'Common basis recorded':held?held+' on hold · review terms':'Review outstanding');
   }catch{return 'Offer review incomplete'}
 };
 const remember=()=>{previous=snapshot();undoButton.hidden=false};
 const human=m=>m==='purchase'?'Purchase':'Lease or usage fee';
 const label={pending:'Pending',confirmed:'Confirmed',hold:'Hold'};
 const usd=(v,d=0)=>v==null?'Unknown':fmt(v,d);
 const budgetLabel=b=>b?b.scenario+' · '+b.currency+' · '+b.inputs.years+' years · '+fmt(b.inputs.demand)+' cases a year':'No worksheet attached';
 const safeValue=s=>s?.trim()?e(s):'Missing';
 function matrix(result,full=false){
    const {sheet,rows:analysed,blocks,comparable}=result;
    if(!analysed.length)return '';
    const names=analysed.map((r,i)=>e((i+1)+'. '+r.id));
    const metrics=[
      ['Configuration',(r,x)=>safeValue(x.system)],
      ['Reference',(r,x)=>safeValue(x.reference)],
      ['Valid until',(r,x)=>safeValue(x.expires)],
      ['Route',(r,x)=>human(x.mode)],
      ['Scenario',r=>e(r.scenario??'Missing')],
      ['Review',r=>`<b>${r.status}</b>`],
      ['Currency',r=>e(r.currency??'Missing')],
      ['Annual capacity · attempts',r=>usd(r.capacity)],
      ['Expected completions over full term',r=>usd(r.completed,1)],
      ['Initial payment',r=>usd(r.opening)],
      ['Year one incl. initial cash',r=>usd(r.yearOne)],
      ['Unused minimum fees · full term',r=>r.minimumPaidUnused==null?'N/A':usd(r.minimumPaidUnused)],
      ['All pathways · present cost',r=>usd(r.pv)],
      ['Extra vs usual care',r=>usd(r.increment)],
      ['Extra under stress',r=>usd(r.stress)]
    ];
    if(comparable)metrics.push(['Cost vs first offer',r=>usd(r.gap)],['Under stress vs first offer',r=>usd(r.stressGap)]);
    const status=comparable?'Common basis recorded':'Resolve before comparing offers';
    const intro=`<h3>${status}</h3><p class="ir-fine">${safeValue(sheet.date)} · ${safeValue(sheet.basis)}</p>`;
    const gaps=blocks.map(t=>`<li>${e(t)}</li>`).concat(analysed.flatMap((r,i)=>r.issues.map(t=>`<li><b>${names[i]}.</b> ${e(t)}</li>`)));
    const main=table(['Review',...names],metrics.map(([k,fn])=>[k,...analysed.map((r,i)=>fn(r,sheet.offers[i]))]),'Source currency · results recalculated from each worksheet');
    const checks=table(['Evidence',...names],M.lines.map(([id,title],i)=>[e(title),...sheet.offers.map(o=>{
      const r=o.checks[i];
      return `<b>${label[r.state]}</b>${!r.evidence.trim()?' · no reference':full?'<br>'+e(r.evidence):''}`;
    })]),'Evidence supplied by the reviewer · clinical sign-off remains separate');
    return intro+(gaps.length?`<ul class="ir-bullets">${gaps.join('')}</ul>`:'')+main+
    `<p class="ir-fine">Year one is programme cash, including initial costs and any closing adjustment. Unused minimums are undiscounted usage fees. Present costs include usual care for remaining patients. A positive extra cost is more spending. Stress halves annual demand, rounds down to at least one case and adds six months of delay up to 300 months. Each funding route retains its original fees.</p>`+
    (comparable?'<p class="ir-fine">Differences use the first offer as a reference. A negative amount means less spending. Different capacity or completions can change service and clinical value. No award or clinical approval is implied.</p>':'')+checks;
 }
 function refresh(){
   try{
    const result=evaluate();
    summary.innerHTML=matrix(result);
    all('[data-offer-label]',rows).forEach((el,i)=>{
       const r=result.rows[i],x=doc.offers[i];
       el.textContent=(x.supplier.trim()||'Offer '+(i+1))+' · '+(x.system.trim()||human(x.mode))+' · '+r.status;
    });
   }catch(error){summary.textContent=error.message}
   notify();
 }
 function chooseFile(fn){pending=fn;fileEl.click()}
 function inputCard(x,i){
    return `<details class="ir-detail ir-proposal"><summary><span>Offer ${i+1}</span><b data-offer-label></b></summary>
    <div class="ir-in"><div class="ir-fields">${field('supplier','Supplier or proposal ID')}${field('system','Model, version and package')}${field('reference','Quotation or tender reference')}${field('expires','Quote valid through','date')}
    <label>Pricing route<select data-offer-value="mode"><option value="purchase">Purchase</option><option value="lease">Lease or usage fee</option></select></label></div>
    <div class="ir-toolbar">${action('attach','Attach cost file')}${action('download','Save inputs for Costs')}${action('detach','Remove worksheet')}${action('remove','Remove offer')}</div>
    <p class="ir-fine" data-attached>${e(budgetLabel(x.budget))}</p>
    <div class="ir-offer-checks">${M.lines.map(([k,t,help])=>`<div class="ir-check-line"><p><b>${e(t)}</b><small>${e(help)}</small></p>
    <label><span>Review</span><select data-offer-state="${k}" aria-label="${e(t)} status"><option value="pending">Pending</option><option value="confirmed">Confirmed</option><option value="hold">Hold</option></select></label>
    <label><span>Source, clause or remaining question</span><textarea rows="2" maxlength="440" data-offer-evidence="${k}" aria-label="${e(t)} evidence"></textarea></label></div>`).join('')}</div>
    </div></details>`;
 }
 function draw(open=-1){
    const offers=doc.offers;
    q('[data-offer-body]').hidden=!offers.length;
    q('[data-quote-action="add"]').hidden=!!offers.length;
    q('[data-quote-action="add-more"]').disabled=offers.length>=5;
    rows.innerHTML=offers.map(inputCard).join('');
    date.value=doc.date;basis.value=doc.basis;aligned.checked=doc.aligned;
    all('.ir-proposal',rows).forEach((card,i)=>{
      const x=offers[i];
      card.open=i===open;
      all('[data-offer-value]',card).forEach(el=>{el.value=x[el.dataset.offerValue]});
      all('[data-offer-state]',card).forEach((el,n)=>{el.value=x.checks[n].state});
      all('[data-offer-evidence]',card).forEach((el,n)=>{el.value=x.checks[n].evidence});
      for(const k of ['download','detach'])one('[data-quote-action="'+k+'"]',card).hidden=!x.budget;
      card.oninput=ev=>{
        const el=ev.target,f=el.dataset.offerValue,k=el.dataset.offerState||el.dataset.offerEvidence;
        if(f)x[f]=el.value;
        if(k)x.checks.find(c=>c.id===k)[el.dataset.offerState?'state':'evidence']=el.value;
        doc.aligned=aligned.checked=false;refresh();
      };
    });
    refresh();
 }
 const set=raw=>{doc=raw?M.readComparison(raw):M.blankComparison();previous=null;undoButton.hidden=true;say('');draw()};
 const replace=(raw,open=-1)=>{
   const next=M.readComparison(raw);remember();doc=next;draw(open);
 };
 function sample(){
   const offers=['purchase','lease'].map((mode,i)=>{
     const x=M.blankOffer();
     const b={modelVersion:M.version,currency:'EUR',inputs:M.example,scenario:M.origins.example,schedule:null};
     Object.assign(x,{supplier:'Example '+(i+1),system:'Illustrative package',reference:'DEMO-'+(i+1),expires:i?'2026-12-10':'2027-01-10',mode,budget:b});
     x.checks[5]={id:'support',state:'hold',evidence:i?'Restoration time absent.':'Response time supplied. Confirm replacement terms.'};
     return x;
   });
   replace({...M.blankComparison(),basis:'Fictional example with the same eligible cohort and conventional care alternative.',date:'2026-12-29',offers});
   say('Two fictional offers. Expand each to see the unresolved terms. Undo replacement restores your entries.');
 }
 function csv(){
   const {sheet,rows}=M.assessComparison(doc);
   exportCSV('whyhumanoid-offer-checks.csv',[['Review date','Basis','Scope checked','Supplier','System','Reference','Expires','Mode','Status','Review area','Finding','Evidence or question','Source currency','Cost vs usual care, PV','Stressed cost vs usual care, PV','Source scenario'],
    ...sheet.offers.flatMap((x,i)=>x.checks.map((r,j)=>[sheet.date,sheet.basis,String(sheet.aligned),x.supplier,x.system,x.reference,x.expires,x.mode,rows[i].status,M.lines[j][1],label[r.state],r.evidence,rows[i].currency,rows[i].increment,rows[i].stress,rows[i].scenario]))]);
 }
 fileEl.onchange=async()=>{
    const file=fileEl.files[0],handler=pending;fileEl.value='';pending=null;
    if(!file||!handler)return;
    try{
       if(file.size>1048576)throw Error('Choose a JSON file smaller than 1 MB.');
       const raw=JSON.parse(await file.text());handler(raw);
    }catch(error){say((error instanceof SyntaxError?'Choose a valid JSON file.':error.message)+' Current entries are unchanged.')}
 };
 date.oninput=basis.oninput=()=>{doc.date=date.value;doc.basis=basis.value;doc.aligned=aligned.checked=false;refresh()};
 aligned.onchange=()=>{doc.aligned=aligned.checked;refresh()};
 app.addEventListener('click',ev=>{
   const el=ev.target.closest('[data-quote-action]');if(!el)return;
   const act=el.dataset.quoteAction,i=all('.ir-proposal',rows).indexOf(el.closest('details')),x=doc.offers[i];
   try{
    switch(act){
     case 'add':case 'add-more':
       if(doc.offers.length>=5)return;
       remember();doc.offers.push(M.blankOffer());doc.aligned=false;draw(doc.offers.length-1);
       all('[data-offer-value="supplier"]',rows).at(-1).focus();say('Add the terms and cost file for this offer.');break;
     case 'remove':remember();doc.offers.splice(i,1);doc.aligned=false;draw();say('Offer removed. Undo replacement restores it.');break;
     case 'undo':if(previous){const old=previous;set(old);say('Previous comparison restored.')}break;
     case 'save':save('whyhumanoid-offer-comparison.json',snapshot());say('Inputs exported. Open comparison to continue the review.');break;
     case 'load':chooseFile(raw=>{replace(raw.template==='hospital'?raw.comparison:raw);say('Comparison restored. Check references, prices and review date.')});break;
     case 'sample':sample();break;
     case 'attach':chooseFile(raw=>{
       if(doc.offers[i]!==x)throw Error('Choose the intended offer again.');
       const budget=M.readBudget(raw.template==='hospital'?raw.budget:raw,true);
       const next=snapshot();next.offers[i].budget=budget;next.aligned=false;replace(next,i);
       say('Cost file recalculated. Confirm the selected route. Changes to terms require a new scope check.');
     });break;
     case 'detach':remember();x.budget=null;doc.aligned=false;draw(i);say('Worksheet removed from the offer.');break;
     case 'download':if(x.budget)save('whyhumanoid-offer-'+(i+1)+'-costs.json',x.budget);break;
     case 'csv':csv();break;
     case 'brief':one('[data-print-brief]')?.click();break;
    }
   }catch(error){say(error.message)}
 });
 window.irQuotes={get:snapshot,set,refresh,status,annex:()=>{
   try{return doc.offers.length?'<h3>Offer comparison</h3>'+matrix(evaluate(),true):''}
   catch(error){return '<p>Offer comparison incomplete. '+e(error.message)+'</p>'}
 }};
 draw();
})();
