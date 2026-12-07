import {newWorksheet,newProvider,scopeKey,parseWorksheet,evaluateWorksheet} from './integrator-decision-core.js';
const root=document.getElementById('integrator-decision-workspace');
if(root) start().catch(()=>{document.getElementById('decision-message').textContent='The worksheet could not load. The decision matrix and downloads remain available.';root.hidden=false;});
async function start(){
  const res=await fetch('/data/integrators/decision-framework.json');if(!res.ok)throw Error('Framework unavailable');const f=await res.json();
  let w=newWorksheet(f);
  const $=id=>document.getElementById(id);
  const element=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
  const say=text=>{$('decision-message').textContent=text;};
  function field(parent,label,value,onChange,{options=null,type='text'}={}){
    const l=element('label',label);const input=element(options?'select':type==='textarea'?'textarea':'input');
    if(options)for(const option of options){const o=element('option',option.label??option);o.value=option.value??option;input.append(o);}
    else if(type!=='textarea')input.type=type;
    if(type==='checkbox')input.checked=!!value;else input.value=value??'';
    if(!options&&type!=='checkbox')input.maxLength=8000;
    input.addEventListener(type==='checkbox'||options?'change':'input',()=>{onChange(type==='checkbox'?input.checked:input.value);outcome();});l.append(input);parent.append(l);return input;
  }
  function outcome(){
    const out=$('decision-outcome');out.replaceChildren();
    try{
      const result=evaluateWorksheet(w,f);
      if(!result.providers.length)out.append(element('p','No provider selected. Select up to three in the directory, then choose “Use directory selection”.'));
      for(const p of result.providers){const box=element('div');box.className='decision-result';box.append(element('h4',`${p.name}: ${p.label}`));for(const reason of p.reasons)box.append(element('p',reason));box.append(element('p',`${p.gaps.length} comparison criteria need evidence or attention. ${p.next_step}`));out.append(box);}
    }catch(error){out.append(element('p',`Complete the evidence before an assessment can be made: ${error.message}`));}
  }
  function assessment(parent,p,type,row){
    const x=p[type][row.id];const details=element('details');details.append(element('summary',row.label));details.append(element('p',row.question));
    if(row.evidence)details.append(element('p',`Evidence to request: ${row.evidence}`));if(row.caution)details.append(element('p',row.caution));
    field(details,'Assessment',x.state,v=>{x.state=v;},{options:f.assessment_states.map(s=>({value:s,label:s.replaceAll('_',' ')}))});
    field(details,'Your requirement, assessment reason and remaining question',x.reason,v=>{x.reason=v;},{type:'textarea'});
    field(details,'Buyer accepts this item as not applicable (explain why above)',x.accepted_na,v=>{x.accepted_na=v;},{type:'checkbox'});
    editEvidence(details,x);
    parent.append(details);
  }
  function editEvidence(parent,item){
    const group=element('fieldset');group.append(element('legend','Evidence for this assessment'));const grid=element('div');grid.className='decision-evidence';
    const e={kind:'provider_reported',source:'',locator:'',observed_at:'',checked_at:'',claim:'',limitations:'',...item.evidence[0]};
    const additional=item.evidence.slice(1);
    const sync=()=>{item.evidence=e.source.trim()?[{...e},...additional]:[...additional];};
    const labels={source:'Source URL or private document label',locator:'Section, page or test reference',observed_at:'Publication or observation date',checked_at:'Date checked',claim:'What this evidence establishes, including units, period and conditions',limitations:'Limits and applicability to this scope'};
    field(grid,'Evidence type',e.kind,v=>{e.kind=v;sync();},{options:f.evidence_kinds.map(s=>({value:s,label:s.replaceAll('_',' ')}))});
    for(const [key,label] of Object.entries(labels))field(grid,label,e[key],v=>{e[key]=v;sync();},{type:key.endsWith('_at')?'date':['claim','limitations'].includes(key)?'textarea':'text'});
    group.append(grid);if(item.evidence.length>1)group.append(element('p',`${item.evidence.length-1} further imported evidence references are preserved in downloads. This form edits the first reference.`));parent.append(group);
  }
  function render(){
    const context=$('decision-context');context.replaceChildren();
    for(const row of f.scope_fields)field(context,row.label,w.scope[row.id],v=>{w.scope[row.id]=v;});
    field(context,'Decision stage',w.scope.stage,v=>{w.scope.stage=v;},{options:['shortlist','pilot','rollout']});
    field(context,'Evidence cut-off',w.cutoff,v=>{w.cutoff=v;},{type:'date'});
    const priorities=$('decision-priorities');priorities.replaceChildren();for(const row of f.criteria)field(priorities,row.label,w.must_have.includes(row.id),v=>{w.must_have=v?[...w.must_have,row.id]:w.must_have.filter(x=>x!==row.id);},{type:'checkbox'});
    const providers=$('decision-providers');providers.replaceChildren();
    for(const p of w.providers){const section=element('section');section.append(element('h3',p.name));const review=element('button','Record my review for the current scope and must-haves');review.type='button';review.onclick=()=>{p.reviewed_scope=scopeKey(w);say('Your review scope was recorded. This does not verify the evidence.');outcome();};section.append(review);
      section.append(element('h4','Required gates'));for(const row of f.gates)assessment(section,p,'gates',row);
      section.append(element('h4','Eight comparison criteria'));for(const row of f.criteria)assessment(section,p,'criteria',row);
      const accept=element('details');accept.append(element('summary','Buyer acceptance before rollout'));field(accept,'Buyer has accepted results, requirements and economics for this exact scope',p.rollout.accepted,v=>{p.rollout.accepted=v;p.rollout.scope=v?scopeKey(w):'';},{type:'checkbox'});field(accept,'Acceptance note and test scope',p.rollout.note,v=>{p.rollout.note=v;},{type:'textarea'});editEvidence(accept,p.rollout);section.append(accept);providers.append(section);
    }outcome();
  }
  function download(value,name){const blob=new Blob([JSON.stringify(value,null,2)+'\n'],{type:'application/json'});const url=URL.createObjectURL(blob);const link=element('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  $('decision-use-selected').onclick=()=>{
    const selected=[...document.querySelectorAll('.ip-cmp-in:checked')].slice(0,3).map(x=>x.value);
    if(w.providers.some(p=>!selected.includes(p.id))){say('Keep the existing providers selected, or download your current worksheet and reload before starting a different selection.');return;}
    w.providers=selected.map(id=>w.providers.find(p=>p.id===id)??newProvider(f,id,[...document.querySelectorAll('template[data-cmp]')].find(t=>t.dataset.cmp===id)?.dataset.name??id));render();say('Identities copied from the directory. No supplier assessment was inferred.');
  };
  $('decision-download').onclick=()=>{download(w,'integrator-worksheet.private.json');say('Private worksheet downloaded. Treat it as your project information.');};
  $('decision-download-result').onclick=()=>{try{download(evaluateWorksheet(w,f),'integrator-decision.private.json');}catch(e){say(e.message);}};
  $('decision-import').onchange=async event=>{const file=event.target.files?.[0];if(!file)return;if(file.size>262144){say('Choose a worksheet smaller than 256 KiB.');return;}try{const next=parseWorksheet(await file.text(),f);w=next;render();say('Worksheet opened locally. Imported evidence has not been independently verified.');}catch(e){say(`Worksheet not opened: ${e.message}`);}finally{event.target.value='';}};
  root.hidden=false;render();
}
