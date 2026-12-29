/* No inputs are retained or transmitted. Applying a list replaces three linked inputs. */
(function(){
 const {one,all,esc:e,fmt:f,numbers,table}=window.ResearchUI,M=window.DecisionModels;
 window.irSessionEditor=(host,apply)=>{
  host.innerHTML=`<div data-attached></div>
  <details class="ir-detail ir-slots"><summary><span>Optional</span><b>What fits into the actual operating lists?</b></summary>
  <div class="ir-in"><p>Use one comparable procedure and case mix. Build a year from non-overlapping session types. A spare hour on Friday cannot finish a case booked on Tuesday.</p>
  <div class="ir-fields"><label>Room minutes per attempt, with turnover<input type="number" step="1" min="1" max="10000" inputmode="numeric" id="list-duration"></label></div>
  <div class="ir-toolbar"><button type="button" class="ir-btn" data-sample>Try fictional lists</button><button type="button" class="ir-btn" data-blank>Start blank</button><button type="button" class="ir-btn" data-reload hidden>Reload applied lists</button></div>
  <p class="ir-fine">Count only sessions staffed for this service. Set aside unavailable lists once. Include any fixed setup outside the per-case time. Count complete sets usable within each session and available recovery places. Enter 0 for a known absence of supply. Leave an unknown constraint blank. Use no patient identifiers.</p>
  <div data-groups></div>
  <div class="ir-toolbar"><button type="button" class="ir-btn" data-add>Add a session type</button></div>
  <div data-totals role="status"></div>
  <div class="ir-actions"><button type="button" class="ir-btn primary" data-apply>Apply to both offers</button><button type="button" class="ir-btn" data-rm-plan hidden>Use annual minutes instead</button></div>
  <p class="ir-fine" data-dirty></p>
  </div></details>`;
  const get=q=>one(q,host),groups=get('[data-groups]'),time=get('#list-duration'),use=get('[data-apply]');
  let draft=null,applied=null,fictional=false;
  function show(row={}){
    const block=document.createElement('fieldset');
    block.innerHTML=`<legend>Session type</legend><div class="ir-fields"><label>List name (optional)<input type="text" data-name maxlength="64" value="${e(row.name||'')}" autocomplete="off"></label>${Object.entries(M.sessionFields).map(([field,[label,lo,hi]])=>`<label>${e(label)}<input type="number" step="1" inputmode="numeric" data-part="${field}" min="${lo}" max="${hi}" value="${row[field]??''}"></label>`).join('')}</div>
    <button class="ir-btn" type="button" data-cut>Remove session type</button>`;
    block.querySelector('button').onclick=()=>{block.remove();update()};
    groups.append(block);
  }
  function update(){
    const gs=all('fieldset',groups);
    gs.forEach((g,i)=>{one('legend',g).textContent='Session type '+(i+1);one('[data-cut]',g).disabled=gs.length<=1});
    get('[data-add]').disabled=gs.length>=12;
    const input={duration:time.valueAsNumber,fictional,groups:gs.map(g=>({name:one('[data-name]',g).value,...Object.fromEntries(all('[data-part]',g).map(i=>[i.dataset.part,i.valueAsNumber]))}))};
    const output=get('[data-totals]');
    try{
     const s=M.calendar(input);
     draft=s.inputs;
     output.innerHTML=numbers([[f(s.pooled),'If minutes were interchangeable',f(s.delivered)+' available minutes before fixed setup'],[f(s.roomSlots),'Whole attempts that fit',f(s.sessions-s.cancelled)+' available sessions'],[f(s.capacity),'After other constraints',f(s.pooled-s.capacity)+' fewer than the pooled estimate']])+
       table(['Session type','Lists held','Room slots per list','Usable per list','Binding limit','Annual slots'],s.detail.map(r=>[e(r.name),f(r.count),f(r.room),f(r.slots),r.constraints.join(' + '),f(r.capacity)]),'One year before demand, ramp and completion adjustments')+
       `<p>${f(s.pooled)} possible attempts − ${f(s.lostToSetup)} for fixed time − ${f(s.lostToFragments)} for leftover minutes − ${f(s.lostToSets)} for incomplete sets − ${f(s.lostToRecovery)} for recovery capacity = <strong>${f(s.capacity)} slots.</strong></p><p class="ir-fine">Losses are attributed in that order. Tied constraints may both need work. This represents capacity at the stated mix, before any cancellations already included in the separate ramp or clinical conversion rate. Do not deduct an event twice.</p>`;
    }catch(error){draft=null;output.textContent=error.message}
    const same=!!applied&&JSON.stringify(applied)===JSON.stringify(draft);
    use.disabled=!draft||same;
    get('[data-dirty]').textContent=(fictional?'Fictional template. ':'')+(same?'Applied to both offers. The three capacity fields are linked to these lists.':'Draft only. Apply changes to recalculate both offers and include this schedule in your export.');
    get('[data-rm-plan]').hidden=get('[data-reload]').hidden=!applied;
  }
  function load(v){
   fictional=!!v?.fictional;time.value=v?.duration??'';
   groups.replaceChildren();(v?.groups||[{}]).forEach(show);update();
  }
  function set(v){
   const s=v?M.calendar(v):null;applied=s?.inputs??null;
   get('[data-attached]').innerHTML=s?`<aside class="ir-note"><strong>Session plan in use · ${f(s.capacity)} attempts a year</strong><p>${f(s.sessions)} lists booked, ${f(s.cancelled)} unavailable. At ${s.duration} minutes per attempt the pooled estimate is ${f(s.pooled)}. All figures below use the lower session limit. Open the plan to change the three linked fields.</p></aside>`:'';
   load(applied);
  }
  get('[data-add]').onclick=()=>{show();update();one('fieldset:last-child [data-name]',groups).focus()};
  get('[data-sample]').onclick=()=>load(M.sampleSchedule);
  get('[data-blank]').onclick=()=>load(null);
  get('[data-reload]').onclick=()=>load(applied);
  use.onclick=()=>{if(draft)apply(draft)};
  get('[data-rm-plan]').onclick=()=>apply(null);
  groups.addEventListener('input',update);time.addEventListener('input',update);
  set(null);
  return {set};
 };
})();
