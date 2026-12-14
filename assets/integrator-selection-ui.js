import {TASKS,VERSION,TRANSFER_KEY,selectIntegrators,recheckProposal,plannerDraft,savedSelection,fingerprint} from './integrator-selection-core.js?v=0.1.0';
const element=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const field=(parent,label,tag='input')=>{const l=element('label',label),input=element(tag);input.setAttribute('aria-label',label);l.append(input);parent.append(l);return input;};
const option=(s,value,label)=>{const o=element('option',label);o.value=value;s.append(o);};
function download(value){const a=element('a'),u=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)+'\n'],{type:'application/json'}));a.href=u;a.download='integrator-selection.private.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
const link=(text,url)=>{try{const u=new URL(url,location.origin);if((u.origin!==location.origin&&u.protocol!=='https:')||u.username||u.password)throw Error();const a=element('a',text);a.href=u.href;return a;}catch{return element('span',text+' (link unavailable)');}};
async function loadKnowledge(){const values=await Promise.all(['/data/integrators/atlas.json','/data/integrators/evidence.json'].map(async url=>{const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error('The catalogue evidence could not load. Use the directory and worksheet.');return r.json();}));return {atlas:values[0],evidence:values[1]};}
function style(){if(document.querySelector('[data-is-style]'))return;const l=element('link');l.rel='stylesheet';l.href='/assets/integrator-selection.css?v='+VERSION;l.dataset.isStyle='';document.head.append(l);}
function storage(store,key,value){try{if(value===undefined)return store.getItem(key);if(value===null)store.removeItem(key);else store.setItem(key,value);return true;}catch{return null;}}
export function hasSelectionTransfer(){return !!storage(sessionStorage,TRANSFER_KEY);}
export async function mountSelection(root,{planner=null,knowledge=null,onCompare=null,readSelection=null}={}){
  style();root.classList.add('is-tool');root.replaceChildren();
  const status=element('p');status.className='is-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  root.append(status);const say=text=>status.textContent=text;
  let k;try{k=knowledge||await loadKnowledge();}catch(e){say(e.message);root.append(link('Open the directory','/integrators/#directory'));return;}
  if(!root.isConnected)return;
  let proposal=null,checks=[],filteredIds=null,pendingBody=null;
  const form=element('form');
  const task=field(form,'Task','select');for(const [id,label] of TASKS)option(task,id,label);
  const territory=field(form,'Country or recorded service territory');territory.placeholder='Spain / España';territory.maxLength=80;territory.required=true;
  const load=field(form,'Handled load, kg (blank if unknown)');load.type='number';load.min='0';load.max='100000';load.step='any';
  const env=field(form,'Operating environment','select');for(const [v,t] of [['unknown','Unknown'],['indoor','Indoor'],['outdoor','Outdoor'],['demanding','Demanding: dust, wet, heat or other constraints']])option(env,v,t);
  const platform=field(form,'Platform (optional)','select');option(platform,'','Not selected');for(const x of k.atlas.vocab.platforms.filter(x=>x.id!=='none'))option(platform,x.id,x.label);
  const controls=element('div');controls.className='is-controls';
  const run=element('button','Prepare a proposal');run.type='submit';controls.append(run);
  if(readSelection){const l=element('label'),cb=element('input');cb.type='checkbox';l.append(cb,document.createTextNode('Limit to providers selected in the directory comparison'));controls.append(l);cb.onchange=()=>{filteredIds=cb.checked?readSelection():null;invalidate();};}
  const example=element('button','Use fictional Spanish palletising brief');example.type='button';controls.append(example);
  example.onclick=()=>{task.value='palletising';territory.value='España';load.value='12';env.value='indoor';platform.value='';invalidate();say('Fictional example. These inputs are not a customer project or robot performance evidence.');};
  const clear=element('button','Clear my source-check notes');clear.type='button';clear.onclick=()=>{checks=[];invalidate();say('Buyer-entered checks cleared from this draft. Saved case records are unchanged.');};controls.append(clear);
  const imp=field(controls,'Open a downloaded proposal');imp.type='file';imp.accept='.json,application/json';
  form.append(controls);root.append(form);
  const output=element('div');output.setAttribute('aria-live','polite');root.append(output);
  const raw=()=>({task:task.value,territory:territory.value,load_kg:load.value,environment:env.value,platform:platform.value});
  function invalidate(){proposal=null;pendingBody=null;output.replaceChildren();}
  form.addEventListener('input',e=>{if(e.target!==imp)invalidate();});
  async function prepare(e){e?.preventDefault();run.disabled=true;try{proposal=await selectIntegrators(k,raw(),{sourceChecks:checks,providerIds:filteredIds});render();say('Proposal prepared. Review the sources, gaps and alternatives before saving.');}catch(e){say(e.message);}finally{run.disabled=false;}}
  form.addEventListener('submit',prepare);
  async function open(saved){
    if(saved.contract_version!==VERSION)throw Error('This proposal version is not supported.');
    const b=saved.brief;task.value=b.task;territory.value=b.territory;load.value=b.load_kg??'';env.value=b.environment;platform.value=b.platform||'';checks=saved.source_checks||[];filteredIds=saved.provider_filter??null;
    const check=await recheckProposal(saved,k);proposal=check.current||null;
    if(!proposal)throw Error(check.reason);
    render();say(check.state==='unchanged'?'Opened and compared with current catalogue evidence. Original pages still need checking.':'Evidence or selection changed. The displayed proposal is a fresh draft; review it before saving.');
  }
  imp.onchange=async()=>{const f=imp.files?.[0];if(!f)return;try{if(f.size>250000)throw Error('Open a proposal smaller than 250 kB.');await open(JSON.parse(await f.text()));}catch(e){say('Proposal not opened: '+e.message);}finally{imp.value='';}};
  function attribute(parent,key,a){const dt=element('dt',key.replaceAll('_',' ')),dd=element('dd');dd.append(element('p',`${a.state}: ${a.value||'Not established'}`),element('small',a.note||''));
    for(const s of a.sources){if(!s.url)continue;const line=element('small');line.append(link('Source',s.url),document.createTextNode(` · checked ${s.checked_at||'date unknown'} · phase ${s.phase||'not stated'} · ${s.attribution}`));if(s.locator)line.append(document.createTextNode(' · '+s.locator));line.append(document.createTextNode(' · source publication '+(s.publication_date||'date not established')));dd.append(line);}parent.append(dt,dd);}
  function render(){
    output.replaceChildren();if(!proposal)return;
    output.append(element('h3',proposal.candidates.length?`${proposal.candidates.length} candidate${proposal.candidates.length===1?'':'s'} for review`:'No provider recommended'),element('p',proposal.next_step),element('small',`Catalogue snapshot ${proposal.snapshot}; evidence ${proposal.evidence_snapshot}. ${proposal.ordering}`));
    if(proposal.eligible_count>3)output.append(element('p',`${proposal.eligible_count} providers match the recorded scope. Only the first three alphabetically are shown; use the directory selection to review others.`));
    for(const c of proposal.candidates){const article=element('article');article.append(element('h4',c.name),element('p',c.reason),link('Provider website',c.website));const dl=element('dl');for(const [key,a] of Object.entries(c.attributes))attribute(dl,key,a);article.append(dl,element('p','Limits: '+c.limitations));
      for(const pr of c.projects){const d=element('details');d.append(element('summary',`${pr.name} · ${pr.stage}`),element('p',pr.dates||'Project dates not established'),element('p',pr.limitations||'No further limits recorded.'));
        d.append(element('p','Participants: '+pr.participants.map(p=>`${p.provider_id}: ${p.role}`).join('; ')));for(const s of pr.sources)if(s.url)d.append(link('Project source',s.url));article.append(d);}
      for(const robot of c.robot_links)if(robot.id)article.append(link('Related robot: '+(robot.label||robot.name||robot.id),'/app/#robot/'+encodeURIComponent(robot.id)));
      const review=element('div');review.className='is-review';const state=field(review,'Record a source check for '+c.name,'select');option(state,'','No new original-page check recorded');for(const v of ['consistent','contradiction','changed','replaced','unavailable'])option(state,v,v);
      const url=field(review,'Checked source','select');for(const u of k.atlas.providers.find(p=>p.id===c.id).sources)option(url,u,u);
      const note=field(review,'What did you check or find?');note.maxLength=500;
      const date=field(review,'Source check date');date.type='date';
      const apply=element('button','Apply source check');apply.type='button';apply.onclick=async()=>{try{const next=[...checks.filter(x=>x.provider_id!==c.id),{provider_id:c.id,state:state.value,url:url.value,note:note.value,checked_at:date.value}];const result=await selectIntegrators(k,raw(),{sourceChecks:next,providerIds:filteredIds});checks=next;proposal=result;render();say('Buyer-entered check recorded. It does not update the catalogue or independently verify the source.');}catch(e){say(e.message);}};review.append(apply);article.append(review);output.append(article);}
    const ex=element('details');ex.append(element('summary',`${proposal.excluded.length} providers not retained: reasons and gaps`));const ul=element('ul');for(const x of proposal.excluded){const li=element('li',`${x.name}: ${x.reasons.join(' ')}`);ul.append(li);}ex.append(ul);output.append(ex);
    output.append(element('h4','Three questions to resolve'));const qs=element('ol');for(const q of proposal.questions)qs.append(element('li',q));output.append(qs);
    if(proposal.alternative)output.append(link(proposal.alternative.title,proposal.alternative.url),element('p',proposal.alternative.note));
    const actions=element('div');actions.className='is-actions';const dl=element('button','Download proposal and evidence');dl.type='button';dl.onclick=()=>download(proposal);actions.append(dl);
    if(onCompare&&proposal.candidates.length){const compare=element('button','Compare these providers in the directory');compare.type='button';compare.onclick=()=>onCompare(proposal.candidates.map(c=>c.id));actions.append(compare);}
    if(!planner){const go=element('button','Continue in Planner');go.type='button';go.onclick=()=>{if(!storage(sessionStorage,TRANSFER_KEY,JSON.stringify(proposal))){say('Browser transfer is unavailable. Download the proposal, then open a Planner case and import it in Options.');return;}location.href='/app/#planner';};actions.append(go);output.append(element('small','Continue in Planner keeps this draft in this browser session. Choose or create a case, open Options, then confirm saving. Nothing is sent to Planner yet.'));}
    output.append(actions);
    if(planner){
      const allowed=planner.view.planner.active&&planner.model.agent_intake_enabled&&!planner.view.case.archived;
      if(!allowed){output.append(element('p','Saving this proposal needs an accessible, open Planner case and the existing draft-writing feature. Your current permissions do not allow this action. You can download the draft.'));return;}
      const label=element('label');label.className='is-confirm';const cb=element('input');cb.type='checkbox';label.append(cb,document.createTextNode('I confirm saving this proposal and its cited evidence as candidate options in this case. While pending, the retry request is kept in this browser; no supplier is contacted.'));
      const save=element('button','Save proposal to this Planner case');save.type='button';save.disabled=true;cb.onchange=()=>save.disabled=!cb.checked;output.append(label,save);
      save.onclick=async()=>{
        if(!cb.checked)return;save.disabled=true;
        const key='wh.integrator-selection.pending.'+planner.view.case.id;
        try{
          const signature=await fingerprint({brief:proposal.brief,provider_filter:proposal.provider_filter,knowledge_fingerprint:proposal.knowledge_fingerprint,candidates:proposal.candidates.map(c=>[c.id,c.provider_fingerprint,c.evidence_fingerprint]),source_checks:proposal.source_checks});
          if(planner.view.items.some(i=>savedSelection(i)?.signature===signature)){storage(localStorage,key,null);say('This proposal is already saved in this case. No duplicate was created.');return;}
          const pending=storage(localStorage,key);pendingBody=pending?JSON.parse(pending):plannerDraft(proposal,{revision:planner.view.case.revision,operationId:'isel_'+crypto.randomUUID().replaceAll('-',''),confirmed:true,signature});
          if(!pendingBody.items?.[0]?.data?.notes||JSON.parse(pendingBody.items[0].data.notes).integrator_selection?.signature!==signature)throw Error('An earlier pending request differs from this proposal. Reopen its draft and reconcile the saved case before retrying.');
          if(!storage(localStorage,key,JSON.stringify(pendingBody)))throw Error('Pending-request storage is unavailable. Download the proposal for review; no server write was attempted.');
          const r=await planner.saveDraft(pendingBody);
          if(r.status!==200){if(r.status===409)storage(localStorage,key,null);throw Error(r.status===409?'The case changed or a retry key conflicted. Reload the case before a fresh review. No automatic retry was made.':'The proposal was not confirmed saved. Keep the pending request and retry after checking access or connectivity.');}
          storage(localStorage,key,null);say(r.data.replayed?'The earlier save was confirmed. No duplicate was created.':'Proposal saved as candidate options. This is not supplier selection or acceptance.');await planner.onSaved?.(r.data);
        }catch(e){say(e.message);}finally{save.disabled=!cb.checked;}
      };
    }
  }
  if(planner){
    const saved=planner.view.items.map(i=>({item:i,meta:savedSelection(i)})).filter(x=>x.meta);
    if(saved.length){const box=element('section');box.className='is-saved';box.append(element('h3','Saved integrator proposals'));
      for(const {meta} of saved){const row=element('p',`Draft saved from ${meta.created_at}. `),btn=element('button','Reopen and check current evidence');btn.type='button';btn.onclick=()=>open(meta).catch(e=>say(e.message));row.append(btn);box.append(row);}root.append(box);}
    const transfer=storage(sessionStorage,TRANSFER_KEY);if(transfer){try{await open(JSON.parse(transfer));storage(sessionStorage,TRANSFER_KEY,null);}catch(e){say(e.message);}}
  }
  if(!proposal)say('Manual, supervised selection. Load and site suitability remain questions until supported by exact evidence.');
}
for(const root of document.querySelectorAll('[data-integrator-selection]'))mountSelection(root,{
  readSelection:()=>[...document.querySelectorAll('.ip-cmp-in:checked')].map(e=>e.value).slice(0,3),
  onCompare:ids=>{for(const cb of document.querySelectorAll('.ip-cmp-in')){cb.checked=ids.includes(cb.value);cb.dispatchEvent(new Event('change',{bubbles:true}));}location.hash='compare-selected';},
}).catch(()=>{root.textContent='The selector could not load. Use the directory and decision worksheet.';});
