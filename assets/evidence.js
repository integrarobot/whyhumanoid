// The browser presents structured operations; every answer comes from the shared server engine.
(() => {
  const form=document.querySelector('#evidence-form'); if(!form)return;
  const api=form.dataset.api, choose=form.querySelector('select'), fields=document.querySelector('#evidence-fields'), output=document.querySelector('#evidence-answer'), button=form.querySelector('button');
  let examples=[];
  const questionText=document.createElement('p');questionText.id='evidence-question-scope';choose.setAttribute('aria-describedby',questionText.id);choose.parentElement.after(questionText);
  const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
  const showError=(message)=>{delete output.dataset.status;delete output.dataset.snapshot;output.replaceChildren(el('p',message));};
  function draw(){
    fields.replaceChildren(); const example=examples[choose.selectedIndex],request=example?.request;if(!request)return;questionText.textContent=example.label;
    for(const [key,value] of Object.entries(request)) {
      if(['operation','metrics','dimensions','fields','bilateral','repeated','without_remote_intervention'].includes(key))continue;
      if(key==='filters') {
        for(const [filter,v] of Object.entries(value)){ const label=el('label',filter.replaceAll('_',' '));const input=el('input');input.name='filter:'+filter;input.value=Array.isArray(v)?v.join('; '):v;label.append(input);fields.append(label); }
      } else {
        const label=el('label',key.replaceAll('_',' ')), input=el('input');input.name=key;input.value=value;input.required=true;
        if(['known_on','delivery_before','published_on_or_before'].includes(key))input.type='date';
        if(key==='load_kg'){input.type='number';input.min='0.001';input.step='any';}
        label.append(input);fields.append(label);
      }
    }
  }
  choose.addEventListener('change',()=>{draw();showError('Scope changed. Run the check to see its evidence.');});
  fields.addEventListener('input',()=>showError('Scope changed. Run the check to see its evidence.'));
  form.addEventListener('submit',async(event)=>{
    event.preventDefault(); const example=examples[choose.selectedIndex];if(!example)return;
    const request=structuredClone(example.request);
    for(const input of fields.querySelectorAll('input')) {
      if(input.name.startsWith('filter:'))request.filters[input.name.slice(7)]=input.value.includes(';')?input.value.split(';').map(x=>x.trim()):input.value;
      else request[input.name]=input.name==='load_kg'?Number(input.value):input.value;
    }
    button.disabled=true;output.setAttribute('aria-busy','true');showError('Checking the current public evidence…');
    try{
      const response=await fetch(api+'/v1/evidence/query',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request)});
      if(!response.ok)throw Error('Evidence checks are temporarily unavailable. Please try again.');
      const answer=await response.json();output.replaceChildren(el('h2',answer.status==='answerable'?'Recorded evidence':answer.status==='insufficient_evidence'?'Evidence insufficient':'Request not evaluated'),el('p',answer.explanation));
      if(answer.rows?.length){const wrap=el('div');wrap.className='evidence-table';const table=el('table'),head=el('tr');for(const key of Object.keys(answer.rows[0]))head.append(el('th',key.replaceAll('_',' ')));const thead=el('thead');thead.append(head);table.append(thead);const body=el('tbody');for(const row of answer.rows){const tr=el('tr');for(const value of Object.values(row))tr.append(el('td',value??'Not recorded'));body.append(tr);}table.append(body);wrap.append(table);output.append(wrap);}
      if(answer.rows?.length===0)output.append(el('p','No matching records in this snapshot. This does not establish incapacity.'));
      for(const requirement of answer.requirements??[])output.append(el('p',requirement.requirement.replaceAll('_',' ')+': '+requirement.status.replaceAll('_',' ')));
      if(answer.observed_catalogue_text){const notes=el('section');notes.append(el('h3','Recorded catalogue notes'));const dl=el('dl');const labels={robot_label:'Robot',availability_text:'Availability',autonomy_text:'Autonomy and supervision',sources_checked:'Sources and checks',model_checked:'Model reviewed',payload_carry_text:'Payload notes'};for(const [key,value]of Object.entries(answer.observed_catalogue_text)){dl.append(el('dt',labels[key]??key.replaceAll('_',' ')));const dd=el('dd');for(const part of String(value??'Not recorded').split(/(https?:\/\/[^\s]+)/g)){if(/^https?:\/\//.test(part)){try{const u=new URL(part);const a=el('a',part);a.href=u.href;a.rel='noopener noreferrer';dd.append(a);}catch{dd.append(document.createTextNode(part));}}else dd.append(document.createTextNode(part));}dl.append(dd);}notes.append(dl);output.append(notes);}
      if(answer.provenance){const details=el('details'), summary=el('summary',`Sources (${answer.provenance.record_ids.length} deployment records, ${answer.provenance.case_ids.length} distinct cases, ${answer.provenance.catalogue_ids.length} robot entries)`);details.append(summary);const list=el('ul');for(const source of answer.provenance.sources){const li=el('li',`${source.record_id} · ${source.publication_date??'Date unknown'} · ${source.verification_status} `);try{const u=new URL(source.url);if(['https:','http:'].includes(u.protocol)){const a=el('a','Source');a.href=u.href;a.rel='noopener noreferrer';li.append(a);}}catch{}list.append(li);}details.append(list);output.append(details);}
      const details=el('details');details.append(el('summary','Reproduce this check'),el('pre',JSON.stringify({request,result:answer},null,2)));output.append(details);
      output.dataset.status=answer.status;output.dataset.snapshot=answer.trace?.snapshot_sha256??'';
    }catch(error){showError(error.message);}finally{button.disabled=false;output.removeAttribute('aria-busy');}
  });
  fetch(api+'/v1/evidence/contract').then(async(r)=>{if(!r.ok)throw Error('Evidence checks are temporarily unavailable.');return r.json();}).then((data)=>{
    const values=data.values, catalogue=data.catalogue;
    const findRobot=(pattern)=>catalogue.find((r)=>pattern.test(r.robot_label));
    const neo=findRobot(/^NEO \(Home Robot\)$/i), atlas=findRobot(/^Atlas/i), figure=findRobot(/Figure 03/i);
    const dep=data.case_choices.find(c=>c.organization_names.some(name=>/^GXO\b/i.test(name)))?.deployment_id??values.deployment_id[0];
    const bmw=values.organization_name.filter(x=>/^BMW\b/i.test(x));
    const agg=(metrics,dimensions=[],filters={})=>({operation:'aggregate',metrics,dimensions,filters});
    examples=[
      {label:'Count distinct deployment cases and evidence records',request:agg(['cases','records'])},
      {label:'Count cases and records for one deployment',request:agg(['cases','records'],[],{deployment_id:dep})},
      {label:'Count BMW cases by robot model',request:agg(['cases'],['robot_model'],{organization_name:bmw})},
      {label:'Count evidence records by operational and verification status',request:agg(['records'],['operational_status','verification_status'])},
      {label:'Find the latest source for a deployment',request:{operation:'latest_evidence',deployment_id:dep}},
      {label:'Find the latest source by a publication cutoff',request:{operation:'latest_evidence',deployment_id:dep,published_on_or_before:'2023-12-31',fields:['record_id','publication_date','operational_status','source_url']}},
      {label:'Count cases with at least one planned record',request:agg(['cases'],[],{operational_status:'planned'})},
      {label:'Count cases by deployment country',request:agg(['cases'],['country'])},
      {label:'Can Figure 02 evidence establish Figure 03 performance?',request:{operation:'assess_version_transfer',evidence_robot_model:'Figure 02',catalogue_id:figure?.catalogue_id??'',filters:{organization_name:bmw}}},
      {label:'Does the evidence establish NEO delivery without remote intervention?',request:{operation:'assess_delivery_autonomy',robot:neo?.robot_label??'NEO',country:'Spain',delivery_before:'2026-12-31',without_remote_intervention:true}},
      {label:'Can Atlas repeatedly handle 25 kg bilaterally under a compatible task protocol?',request:{operation:'assess_task',robot:atlas?.robot_label??'Atlas',load_kg:25,bilateral:true,repeated:true,protocol:'a compatible task protocol'}},
      {label:'What did the deployment catalogue know about GXO on a past date?',request:{operation:'known_at',organization:'GXO',known_on:'2024-01-01'}},
    ];
    choose.replaceChildren(...examples.map((x)=>el('option',x.label)));choose.disabled=false;button.disabled=false;draw();showError('Choose a question, adjust its scope and check the evidence.');
  }).catch((error)=>showError(error.message));
})();
