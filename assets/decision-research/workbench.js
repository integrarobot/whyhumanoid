/* A portable study stays in memory. Users explicitly open and download files. */
(function(M,U,D){
 'use strict';
 const {one,all,esc:e,url,save,numbers,exportCSV}=U;
 const get=id=>one('#study-'+id);
 const form=get('form'),edit=get('edit'),msg=get('msg'),m=get('form-msg'),subject=get('subject'),pick=get('pick');
 const input=k=>form.elements.namedItem(k);
 const human=k=>k.charAt(0).toUpperCase()+k.slice(1).replaceAll('-',' ');
 const title=c=>[c.scope.entity,c.scope.product,c.scope.version].filter(Boolean).join(' · ');
 const choice=c=>[c.observedPeriod,human(c.stage),c.scope.task,c.id].filter(Boolean).join(' · ');
 const val=(v,empty='Unknown')=>e(v==null||v===''?empty:v);
 const field=(k,v)=>`<div><dt>${e(k)}</dt><dd>${v}</dd></div>`;
 const listOpts=(el,xs)=>el.replaceChildren(...xs.map(([k,t])=>new Option(t,k)));
 const date=()=>{const t=new Date();return new Date(+t-t.getTimezoneOffset()*60000).toISOString().slice(0,10)};
 let current=null,byId,src,dirty=false,typing=false;
 function controls(){
  for(const key of ['new','sample','open'])get(key).disabled=dirty||typing;
  for(const key of ['export','csv'])get(key).disabled=!current;
  msg.textContent=typing?'Finish or clear the current entry before changing studies.':dirty?'Download the updated JSON before changing studies or leaving.':'';
 }
 function reset(){
  form.reset();m.textContent='';
  input('studyId').readOnly=!!current;input('studyId').value=current?.studyId||'';
  input('checked').value=current?.asOf>date()?current.asOf:date();
  listOpts(input('related'),[['','None'],...(current?.claims||[]).map(c=>[c.id,c.id+' · '+c.scope.entity])]);
  typing=false;controls();
 }
 function display(){
  const c=byId.get(pick.value),el=get('view');
  if(!c){el.innerHTML='';return}
  const scope=c.scope;
  const links=[];
  const job=c.episode&&M.episodes(current).find(g=>g.id===c.episode.id);
  const related=(k,id)=>links.push(`<button class="ir-btn" type="button" data-relative="${e(id)}">${e(k)} · ${e(id)} ↗</button>`);
  for(const k of ['contradicts','supersedes'])for(const id of c[k])related(human(k),id);
  for(const a of current.claims){
    if(job&&a.id!==c.id&&a.episode?.id===job.id)related(a.episode.step===null?'Account':('Step '+a.episode.step),a.id);
    if(a.supersedes.includes(c.id))related('Superseded by',a.id);
    if(a.contradicts.includes(c.id)&&!c.contradicts.includes(a.id))related('Challenged by',a.id);
  }
  el.innerHTML=`<p class="ir-k">${e(c.id)} · ${e(human(c.status))} · ${val(c.observedPeriod,'Undated')}</p>
  <h3>${e(title(c))}</h3>
  <p>${e(c.assertion)}</p>
  <dl class="ir-study-dl">
  ${field('Scope',e([human(scope.level),scope.facility,scope.country].filter(Boolean).join(' · ')))}
  ${field('System',e([scope.manufacturer,scope.product,scope.version,scope.configuration].filter(Boolean).join(' · ')))}
  ${field('Task',e(scope.task))}
  ${job?field('Shared episode',e(job.unit+' · '+job.id)+'<small>'+e(c.episode.label+' · '+job.steps.length+' distinct step(s), '+job.accounts.length+' account(s), '+job.observations.length+' observation(s). Confirm completion separately.')+'</small>'):''}
  ${field('Proposed unit',val(scope.acceptedUnit,'Establish an acceptance test'))}
  ${field('Alternative',val(scope.alternative,'Establish the baseline'))}
  ${c.metrics.length?field('Measures',c.metrics.map(r=>`<p><b>${e(r.measure)}</b> · ${e(r.value)} ${e(r.unit)}${r.numerator!=null?' · '+e(r.numerator)+' / '+val(r.denominator):''}<small>${e([r.period,r.currency,r.tax,r.costScope].filter(Boolean).join(' · '))}</small></p>`).join('')):''}
  ${field('Limits',e(c.limitations))}${field('Decision',e(c.decision))}
  ${field('Check next',e(c.nextEvidence)+`<small>${val(c.nextReview,'Review date to set')}</small>`)}
  ${field('Sources',c.sourceIds.map(id=>{const s=src.get(id);return `<p>${url(s.url,s.publisher)} · ${e(human(s.role))}<small>${e([s.published,s.locator,s.interest].filter(Boolean).join(' · '))}</small><small>Checked ${e(s.checked)}</small></p>`}).join(''))}
  </dl>${links.length?`<div class="ir-actions">${links.join('')}</div>`:''}`;
  for(const b of all('[data-relative]',el))b.onclick=()=>{choose(b.dataset.relative);subject.closest('div').scrollIntoView({block:'start'});pick.focus({preventScroll:true})};
 }
 function focus(id){
  const cs=current.claims.filter(c=>!subject.value||title(c)===subject.value);
  listOpts(pick,cs.map(c=>[c.id,choice(c)]));
  if(id&&cs.some(c=>c.id===id))pick.value=id;
  get('next').disabled=cs.length<2;display();
 }
 function choose(id){
  const c=byId.get(id);
  subject.value=c?title(c):'';
  focus(id);
 }
 function load(study,changed=false){
  if(study){const issues=M.validate(study);if(issues.length)throw Error(issues.slice(0,3).join(' · ').slice(0,460))}
  current=study;dirty=changed;
  const claims=study?.claims||[],sources=study?.sources||[];
  src=new Map(sources.map(s=>[s.id,s]));byId=new Map(claims.map(c=>[c.id,c]));
  const labels=[...new Set(claims.map(title))].sort((a,b)=>a.localeCompare(b,'en'));
  const disputed=claims.filter(c=>c.status==='contested'||c.contradicts.length||claims.some(x=>x.contradicts.includes(c.id))).length;
  listOpts(subject,[['','All platforms'],...labels.map(v=>[v,v])]);
  get('summary').innerHTML=study?`<p class="ir-k">${e(study.studyId)} · ${e(study.asOf)}</p>`+numbers([[claims.length,'Observations','All scopes'],[sources.length,'Sources','Source records'],[disputed,'Disputed or linked','Flag for review']]):'<p>New file. Add the first source-backed observation below.</p>';
  get('pickers').hidden=!study;
  reset();
  if(study)choose(changed?claims.at(-1).id:null);else get('view').innerHTML='';
  edit.open=!study;
 }
 form.oninput=()=>{typing=true;m.textContent='';controls()};
 form.onsubmit=ev=>{
   ev.preventDefault();
   try{
    const added=M.appendObservation(current,Object.fromEntries(new FormData(form)));
    load(added,true);
    get('summary').scrollIntoView({block:'start'});get('export').focus({preventScroll:true});
   }catch(err){m.textContent=err.message; m.scrollIntoView({block:'nearest'})}
 };
 get('clear-form').onclick=reset;
 get('new').onclick=()=>{load(null);edit.scrollIntoView({block:'start'});input('studyId').focus({preventScroll:true})};
 get('sample').onclick=()=>load(D);
 get('open').onclick=()=>get('file').click();
 get('file').onchange=async ev=>{
    const f=ev.target.files?.[0];ev.target.value='';
    if(!f)return;
    const before=current;
    try{
     if(!f.size||f.size>8*1024*1024)throw Error('Use a JSON study of up to 8 MB.');
     const data=JSON.parse(await f.text());
     if(before!==current||dirty||typing)throw Error('The review changed while opening the file.');
     if(!Array.isArray(data?.sources)||!Array.isArray(data?.claims)||data.claims.length>5000||data.sources.length>5000)throw Error('Choose a study with up to 5,000 observations and 5,000 sources.');
     load(data);msg.textContent='Opened and validated '+data.claims.length+' observations. Source accuracy requires human review.';
    }catch(err){msg.textContent='The file was not loaded. '+(err instanceof SyntaxError?'The JSON could not be read.':err.message)}
 };
 get('export').onclick=()=>{if(current){save('whyhumanoid-study-'+current.studyId.slice(0,72)+'.json',current);dirty=false;controls();if(!typing)msg.textContent='Download requested. Keep the saved JSON for the next review.'}};
 get('csv').onclick=()=>{
  const header=['Observation ID','Study','Reviewed','Entity','Facility','Market','Scope','Manufacturer','Product','Version','Configuration','Task','Proposed accepted unit','Alternative','Period','Stage','Kind','Status','Claim','Limit','Decision','Next evidence','Next review','Supersedes','Contradicts','Sources','Episode ID','Shared unit','Step','Step or account'];
  const records=current.claims.map(c=>{const s=c.scope;return [c.id,current.studyId,c.asOf,s.entity,s.facility,s.country,s.level,s.manufacturer,s.product,s.version,s.configuration,s.task,s.acceptedUnit,s.alternative,c.observedPeriod,c.stage,c.kind,c.status,c.assertion,c.limitations,c.decision,c.nextEvidence,c.nextReview,c.supersedes.join(' | '),c.contradicts.join(' | '),c.sourceIds.map(id=>src.get(id).url).join(' | '),c.episode?.id,c.episode?.unit,c.episode?.step,c.episode?.label]});
  exportCSV('whyhumanoid-claims.csv',[header,...records]);
 };
 subject.onchange=()=>focus();pick.onchange=display;
 get('next').onclick=()=>{pick.selectedIndex=(pick.selectedIndex+1)%pick.options.length;display()};
 one('#ir-study-tool').hidden=false;load(D);
})(window.RobotStudy,window.ResearchUI,window.irData.comparisons);
