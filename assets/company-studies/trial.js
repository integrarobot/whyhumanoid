/* Observations from a single trial. Never infer a Tesla price, uptime, or ROI. */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else api.attach(root.document);
})(globalThis,function(){
 'use strict';
 const fields=[
  ['hours','Scheduled hours for this trial','hours'],
  ['attempts','Jobs attempted','whole jobs'],
  ['accepted','Jobs accepted','whole jobs'],
  ['assisted','Accepted jobs with human input','whole jobs'],
  ['staff','Total staff time including remote input','person-hours'],
  ['rate','Fully loaded staff cost per hour','currency / hour'],
  ['equipment','Equipment and integration cost allocated to the trial','currency'],
  ['other','Energy, service, scrap and other costs','currency'],
  ['baseline','Current cost per accepted job','currency / job']
 ];
 function run(values){
   const whole=new Set(['attempts','accepted','assisted']);
   for(const [key,label] of fields){
     const n=values[key];
     if(!Number.isFinite(n)||n<0||n>1e12||(whole.has(key)&&!Number.isSafeInteger(n)))
       return {error:label+' must be '+(whole.has(key)?'a whole number':'a number')+' between 0 and 1 trillion.'};
   }
   const {hours,attempts,accepted,assisted,staff,rate,equipment,other,baseline}=values;
   if(!hours||!attempts)return {error:'Use a positive number of scheduled hours and attempts.'};
   if(accepted>attempts||assisted>accepted)return {error:'Assisted acceptances cannot exceed acceptances. Acceptances cannot exceed attempts.'};
   if(assisted>0&&staff===0)return {error:'Include the time spent assisting the accepted jobs.'};
   const labour=staff*rate,total=labour+equipment+other,output=accepted/hours;
   if(!Number.isFinite(output)||Math.max(total,output,baseline*accepted)>Number.MAX_SAFE_INTEGER)
     return {error:'The result is too large to report accurately. Check units, hours and currency.'};
   return {total,labour,output,acceptedShare:100*accepted/attempts,unassisted:accepted-assisted,
     cost:accepted?total/accepted:null,room:accepted?baseline*accepted-labour-other:null,delta:accepted?baseline-total/accepted:null};
 }
 function attach(doc){
   if(!doc)return;
   const form=doc.querySelector('[data-trial]');
   if(!form)return;
   const panel=form.querySelector('output'),inputs=Array.from(form.querySelectorAll('input'));
   const show=n=>n.toLocaleString('en-US',{maximumFractionDigits:4});
   function paint(){
     panel.replaceChildren();
     const obj={};
     for(const [name] of fields){
       const el=form.elements.namedItem(name);
       if(el.validity.badInput){panel.textContent='Check your number format.';return;}
       if(el.value.trim()===''){
         panel.textContent='Complete all fields to calculate. Keep the form blank when costs are unknown.';
         return;
       }
       obj[name]=el.valueAsNumber;
     }
     const r=run(obj);
     if(r.error){panel.textContent=r.error;return;}
     const items=[['Total trial cost',r.total],['Accepted jobs per scheduled hour',r.output],['Accepted share of attempts (%)',r.acceptedShare],['Accepted jobs without recorded human input',r.unassisted]];
     if(r.cost!==null)items.push(['Cost per accepted job',r.cost],['Current cost less trial cost per accepted job',r.delta],['Amount available for equipment and integration at parity',r.room]);
     for(const [key,value] of items){
       const line=doc.createElement('span'),number=doc.createElement('b');
       number.textContent=show(value);line.append(key+' ',number);panel.append(line);
     }
     if(obj.staff===0||obj.rate===0)panel.append('This result includes no labour cost. Check training, monitoring, recovery, remote support and supervision before using it.');
     if(r.cost===null)panel.append('No accepted jobs. Unit cost and parity cannot be calculated.');
     else if(r.room<0)panel.append('Staff and other costs already exceed the current cost of the same accepted work.');
   }
   form.addEventListener('submit',e=>{e.preventDefault();clearTimeout(settled);panel.setAttribute('aria-live','polite');paint();});
   // Keep the visual calculation immediate. Announce only a settled edit.
   let settled;
   for(const el of inputs)el.addEventListener('input',()=>{
     clearTimeout(settled);
     panel.setAttribute('aria-live','off');
     paint();
     settled=setTimeout(()=>{panel.setAttribute('aria-live','polite');paint();},500);
   });
   form.addEventListener('reset',event=>{
     event.preventDefault();clearTimeout(settled);panel.setAttribute('aria-live','polite');
     for(const el of inputs)el.value=el.defaultValue;
     paint();
   });
   form.hidden=false;paint();
 }
 return {fields,run,attach};
});
