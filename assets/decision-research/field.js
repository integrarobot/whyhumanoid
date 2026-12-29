(function(D){'use strict';
// Preserve the original research file while keeping the on-screen wording
// identical in the interactive and plain-text hospital readers.
function readerLimit(c){
 return c.id==='devon-wonford'
   ? c.limitations.replace('Do not infer that every earlier unit is da Vinci.','The source does not identify every earlier unit as a da Vinci system.')
   : c.limitations;
}
if(typeof module!=='undefined'&&module.exports){module.exports={readerLimit};return;}
const {one,all,esc:e,fmt:f,norm,url,save,exportCSV,table,numbers,renderList}=window.ResearchUI;
const {db,st,directories,trials}=D;
const catalogue=Object.fromEntries(db.sources.map(s=>[s.id,s]));
const records=Object.fromEntries(db.claims.map(s=>[s.id,s]));
const selected=new Set();
const cap=t=>t?t[0].toUpperCase()+t.slice(1).replaceAll('-',' '):'Unspecified';
const cinput=k=>one('#mtw-'+k);
function stress(){
 const el=cinput('impact'),v=['ss','private','cost'].map(cinput);
 if(v.some(i=>!i.validity.valid||!Number.isFinite(i.valueAsNumber))){el.textContent='Complete all inputs. Shares must be from 0 to 100 and net costs from −17,227 to 100,000.';return}
 const [x,y,z]=v.map(i=>i.valueAsNumber);
 const ss=11019*(100-x)/100,priv=4464*(100-y)/100,net=5615-ss-priv-z,threshold=100*(11019-5615+priv+z)/11019;
 const cash=n=>(n<0?'−':'')+'£'+f(Math.abs(n)/1000,3)+'m';
 const q=threshold<=0?'Break-even at zero additional short-stay income':threshold>100?'Break-even exceeds the original plan':'Short-stay income needed for break-even';
 el.innerHTML=numbers([[cash(net),net<0?'Forecast deficit':'Forecast surplus','Across all eight fiscal years'],[cash(ss+priv),'Income lost','Both activities combined'],[threshold>100?'Above 100%':f(Math.max(0,threshold),1)+'%','Short-stay threshold',q]])+
 `<p class="ir-fine">Projected income ${cash(22842-ss-priv)}. Expenditure ${cash(17227+z)}. Negative values in the final input assume savings.</p>`;
}
for(const k of ['ss','private','cost'])cinput(k).oninput=stress;
for(const [id,n] of [['baseline',100],['half',50],['none',0]])cinput(id).onclick=()=>{cinput('ss').value=n;cinput('private').value=100;cinput('cost').value=0;stress()};
stress();
const model=c=>[c.scope.product,c.scope.version].filter(Boolean).join(' · ');
const metrics=c=>c.metrics.map(m=>`<li>${e(m.measure)} <b>${e(f(m.value,Math.min(4,String(m.value).split('.')[1]?.length||0)))} ${e(m.unit)}</b> · ${e([m.period,m.tax,m.costScope].filter(Boolean).join(' · '))}</li>`).join('');
const boxMetrics=c=>!c.metrics.length?'No comparable measure extracted':(c.metrics.length>5?`<details><summary>${c.metrics.length} reported and calculated measures</summary><ul class="ir-bullets">${metrics(c)}</ul></details>`:`<ul class="ir-bullets">${metrics(c)}</ul>`);
const src=c=>c.sourceIds.map(id=>{const s=catalogue[id];return `<div class="ir-citation">${url(s.url,s.publisher)}<p>${e([cap(s.role),s.published,s.locator].filter(Boolean).join(' · '))}</p><small>${e(s.interest)}</small></div>`}).join('');
const related=c=>D.stories.filter(s=>s.links.includes(c.id)).map(s=>`<a class="ir-story-link" href="#history-${s.id}">${e(s.title)} · ${e(s.question)} ↗</a>`).join('');
const recordKey=c=>[c.id,c.episode?.id,c.episode?.unit,c.episode?.label,c.scope.entity,c.scope.facility,c.scope.task,c.scope.country,c.scope.product,c.scope.version,c.scope.level,c.stage,c.kind,c.observedPeriod,c.assertion,c.limitations,c.nextEvidence,...c.sourceIds.map(id=>catalogue[id].publisher)].join(' ');
const extract=cs=>exportCSV('whyhumanoid-observations.csv',['ID|Country|Record|Level|Platform|Period|Stage|Kind|Task|Finding|Limits|Next evidence|References|Episode ID|Shared unit|Step|Step or account'.split('|'),...cs.map(c=>[c.id,c.scope.country,c.scope.entity,c.scope.level,model(c),c.observedPeriod,c.stage,c.kind,c.scope.task,c.assertion,c.limitations,c.nextEvidence,c.sourceIds.map(id=>catalogue[id].url).join(' | '),c.episode?.id,c.episode?.unit,c.episode?.step,c.episode?.label])]);
const profileByClaim=new Map(D.facilities.flatMap(g=>g.claims.map(id=>[id,g.id])));
const profileHref=id=>'#lookup=facilities&q=%23'+id;
const profileLink=c=>profileByClaim.has(c.id)?`<a href="${profileHref(profileByClaim.get(c.id))}">All records for this site ↗</a>`:'';
const depth=g=>g.claims.length===1?'One observation':g.sources.length===1?'Several observations · one source':'Several observations and sources';
const siteExport=rows=>exportCSV('whyhumanoid-site-profiles.csv',[D.profilesHeader,...rows.map(x=>[x.id,x.country,x.facility,...[x.devices,x.signals,x.claims,x.sources].map(a=>a.join(' | '))])]);
const sitePhases=['Decision','Order','On site','Training','Clinical use','Repeat use or expansion','Pending, paused or ended'];
const signalsFor=(g,brand)=>g.signals.filter(x=>x.startsWith(brand+' · ')).map(x=>x.slice(brand.length+3));
const siteBreakdown=(g,cs)=>{
 const jobs=[...new Set(cs.map(x=>x.scope.product))];
 return `<div class="ir-site-box">${jobs.map(brand=>{
  const signals=signalsFor(g,brand);
  return `<div><b>${e(brand)}</b><ul class="ir-site-strip">${sitePhases.map(k=>`<li class="${signals.includes(k)?'ir-on':''}"><span class="ir-site-key">${signals.includes(k)?'Recorded':'No record'}</span>${e(k)}</li>`).join('')}</ul></div>`
 }).join('')}<p class="ir-fine">Amber marks a documented step for this family in any period. A grey mark means the step is missing here. Use the record below to check the model and date.</p></div>`;
};
const siteView=g=>{
 const cs=g.claims.map(id=>records[id]);
 return `<details class="ir-site" data-profile="${g.id}"><summary><span><span class="ir-k">${e(g.country)}</span><strong>${e(g.facility)}</strong></span>
 <span>${e(g.devices.join(' / '))}</span><span>${cs.length} ${cs.length===1?'record':'records'}<br>${g.sources.length} ${g.sources.length===1?'source':'sources'}</span></summary>
 ${siteBreakdown(g,cs)}
 <div class="ir-refs"><a href="${profileHref(g.id)}">Link to this hospital ↗</a>${[...new Set(cs.flatMap(x=>D.stories.filter(s=>s.links.includes(x.id))))].map(s=>`<a href="#history-${s.id}">${e(s.question)} ↗</a>`).join('')}</div>
 ${cs.map(c=>`<div class="ir-site-record"><div><p class="ir-k">${e(c.observedPeriod)}</p><b>${e(cap(c.stage))}</b><p class="ir-fine">${e(model(c))} · ${e(cap(c.status))}</p></div>
 <div><b>${e(c.scope.task)}</b><p>${e(c.assertion)}</p><p class="ir-fine">${e(readerLimit(c))}</p><div class="ir-refs"><a href="#record-${c.id}">Evidence and next check ↗</a>${c.sourceIds.map(id=>url(catalogue[id].url,catalogue[id].publisher)).join('')}</div></div></div>`).join('')}</details>`;
};
const zSite=one('[data-search="facilities"]');
const siteSignals=all('select',zSite)[1];
renderList('facilities',{items:D.facilities,fields:[g=>g.country,g=>g.signals,depth],exactId:g=>g.id,
 hay:g=>[g.facility,g.country,...g.devices,...g.signals,...g.claims.map(k=>recordKey(records[k]))].join(' '),
 size:8,plural:'named sites',view:rows=>rows.map(siteView).join(''),download:siteExport,
 hook:rows=>{
  const cases=rows.flatMap(g=>g.claims.map(id=>records[id]));
  const ul=one('#site-focus');
  if(rows.length===1)one('[data-profile]').open=true;
  const keys=['da Vinci · Clinical use','da Vinci · Repeat use or expansion','da Vinci · Cost or funding figure','Ion · Clinical use'];
  const labels=['da Vinci use','Repeat use or expansion','Cost or funding figure','Ion use'];
  ul.innerHTML=`<div class="ir-site-figures">${keys.map((k,i)=>`<button type="button" class="ir-site-filter" aria-pressed="${siteSignals.value===k}" data-signal="${e(k)}" aria-label="Filter by ${e(k)}"><b>${f(rows.filter(g=>g.signals.includes(k)).length)}</b><span>${e(labels[i])}</span></button>`).join('')}</div>
  <p class="ir-fine">${f(cases.length)} ${cases.length===1?'observation':'observations'} · ${f(new Set(rows.map(g=>g.country)).size)} ${new Set(rows.map(g=>g.country)).size===1?'market':'markets'}. Counts overlap across profiles. First three figures refer to da Vinci. Select a figure to change the evidence filter.</p>`;
  for(const a of all('[data-signal]',ul))a.onclick=()=>{
    const k=a.dataset.signal;siteSignals.value=siteSignals.value===k?'':k;
    siteSignals.onchange();all('[data-signal]',ul)[keys.indexOf(k)].focus({preventScroll:true});
  };
 }
});
function compare(){
 const el=one('#comparison'),rows=Array.from(selected).map(k=>records[k]);
 for(const b of all('[data-choose]')){
  const active=selected.has(b.dataset.choose);
  b.disabled=selected.size>=3&&!active;
  b.setAttribute('aria-pressed',String(active));b.textContent=active?'Remove from comparison':'Compare +';
 }
 el.hidden=!rows.length;
 el.innerHTML=!rows.length?'':`<div class="ir-result"><p class="ir-k">${rows.length} of 3 selected</p><h3>Compare the evidence</h3>${rows.length===1?'<p>Add another entry. Your selection stays while you filter.</p>':''}${table(['Record',...rows.map(c=>e(c.scope.entity))],[
   ['Scope',c=>[c.scope.country,cap(c.scope.level),c.observedPeriod].join(' · ')],
   ['Platform',model],['Reported figures',boxMetrics],['Milestone',c=>cap(c.stage)],['Use',c=>c.scope.task],['Observation',c=>c.assertion],['Limits',readerLimit],['Next evidence',c=>c.nextEvidence]
 ].map(([label,fn])=>[label,...rows.map(c=>fn===boxMetrics?fn(c):e(fn(c)))]).concat([['Sources',...rows.map(c=>c.sourceIds.map(id=>url(catalogue[id].url,catalogue[id].publisher)).join('<br>'))],['Selection',...rows.map(c=>`<button class="ir-btn" type="button" data-remove="${c.id}">Remove</button>`)]]),'Side by side · different durations, markets and bundles are preserved','evidence-compare')}
 <div class="ir-actions"><button type="button" class="ir-btn" id="compare-csv">Export comparison</button><button type="button" class="ir-btn" id="compare-clear">Clear selection</button></div></div>`;
 if(!rows.length)return;
 for(const b of all('[data-remove]'))b.onclick=()=>{selected.delete(b.dataset.remove);compare()};
 one('#compare-clear').onclick=()=>{selected.clear();compare()};
 one('#compare-csv').onclick=()=>extract(rows);
}
const CaseList=renderList('field',{items:db.claims,fields:[c=>c.scope.country,c=>cap(c.stage),c=>cap(c.scope.level),c=>c.scope.product,c=>cap(c.kind),c=>c.sourceIds.map(id=>cap(catalogue[id].role))],exactId:c=>c.id,hay:recordKey,size:8,plural:'observations',download:extract,
 view:rows=>rows.map(c=>`<article class="ir-hit ir-obs" id="record-${c.id}">
 <div class="ir-dateline"><p class="ir-k">${e([c.scope.country,c.observedPeriod,cap(c.stage)].join('  ·  '))}</p><button type="button" class="ir-btn" data-choose="${c.id}" aria-label="Compare ${e(c.scope.entity+' · '+c.scope.task)}">Compare +</button></div>
 <h3>${e(c.scope.entity)}</h3><p class="ir-byline">${e([model(c),c.scope.task].join('  /  '))}</p>
 <p>${e(c.assertion)}</p>${c.episode?`<p class="ir-fine">${e(c.episode.unit)} · ${c.episode.step?'Step '+c.episode.step:'Account'} · ${e(c.episode.label)} · <a href="#lookup=field&q=${e(c.episode.id)}">See the episode ↗</a></p>`:''}<p><strong>Limit.</strong> ${e(readerLimit(c))}</p>
 <details class="ir-reference"><summary>Evidence, measures and next check</summary><p>${e(cap(c.scope.level)+' · '+cap(c.kind)+' · '+cap(c.status)+' · As of '+c.asOf)}</p>
 ${c.metrics.length?boxMetrics(c):''}
 <p><strong>Decision.</strong> ${e(c.decision)}</p><p><strong>Check next.</strong> ${e(c.nextEvidence)}</p>${src(c)}${related(c)}
 <a href="#record-${c.id}" data-key="${c.id}">Link to this observation</a><div class="ir-refs">${profileLink(c)}</div></details></article>`).join(''),
 hook:()=>{for(const b of all('[data-choose]'))b.onclick=()=>{const id=b.dataset.choose;selected.has(id)?selected.delete(id):selected.add(id);compare();if(selected.size)one('#comparison').scrollIntoView({block:'start'})};compare()}
});
function showCurrent(id){
 if(!id||!records[id])return;
 const bar=one('[data-search="field"]');
 all('select',bar).forEach(s=>s.selectedIndex=0);one('input',bar).value='#'+id;CaseList.refresh();
 const article=one('#record-'+id);
 if(!article)return;
 one('details',article).open=true;
 article.tabIndex=-1;article.focus({preventScroll:true});article.scrollIntoView({block:'start'});
}
window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#record-'))showCurrent(location.hash.slice(8))});
for(const a of all('[data-claim]'))a.addEventListener('click',()=>{if(location.hash===a.hash)showCurrent(a.dataset.claim)});
if(location.hash.startsWith('#record-'))showCurrent(location.hash.slice(8));
renderList('leads',{items:directories,fields:[r=>r[0],r=>r[5],r=>r[3]],size:12,plural:'directory entries',
 view:rows=>table(['Market','Facility or organisation','Source','Basis'],rows.map(([country,name,area,org,link,type,product])=>[e(country),e(name)+(area?'<br><small>'+e(area)+'</small>':''),url(link,org),e(type+' · '+product)]),'Reference leads only · check institution and date'),
 download:rows=>exportCSV('whyhumanoid-directory.csv',[['Market','Name','Area','Publisher','URL','Type','Platform'],...rows])
});
const storyBox=one('#story-body'),storySelect=one('#story-pick'),topic=one('#story-topic');
function storyList(){return D.stories.filter(s=>!topic.value||s.topic===topic.value)}
function story(id,scroll=false){
 const index=D.stories.findIndex(s=>s.id===id);
 if(index<0)return;
 const s=D.stories[index],c=s.links.map(k=>records[k]);
 if(topic.value&&topic.value!==s.topic)topic.value='';
 const options=storyList();
 storySelect.replaceChildren(...options.map(x=>new Option(x.title+' / '+x.market,x.id)));storySelect.value=id;
 const pos=options.findIndex(x=>x.id===id);
 one('#story-back').disabled=one('#story-next').disabled=options.length<2;
 const n=new Set(c.flatMap(x=>x.sourceIds)).size;
 storyBox.innerHTML=`<article class="ir-story" data-history="${s.id}"><p class="ir-k">${pos+1} / ${options.length} · ${e(s.topic)} · ${e(s.market)}</p><h3>${e(s.title)}</h3><h4>${e(s.question)}</h4><p>${e(s.lesson)}</p>
  <div class="ir-cross"><a href="#history-${s.id}">Link to this history</a><button type="button" class="ir-btn" id="export-story">Export ${c.length} observations</button><span>${n} source ${n===1?'record':'records'}</span></div>
  <ol>${c.map(x=>`<li><div><p class="ir-k">${e(x.observedPeriod)}</p><p class="ir-fine">${e(cap(x.stage))} · ${e(cap(x.scope.level))}</p></div><div><b>${e(x.scope.entity)} / ${e(model(x))}</b>
  <p>${e(x.assertion)}</p><p class="ir-fine">${e(readerLimit(x))}</p><div class="ir-refs"><a href="#record-${x.id}">Inspect observation ↗</a>${x.sourceIds.map(k=>url(catalogue[k].url,catalogue[k].publisher)).join('')}</div></div></li>`).join('')}</ol>
  <p class="ir-fine"><b>Next evidence to seek</b> ${e(c.at(-1).nextEvidence)}</p></article>`;
 one('#export-story').onclick=()=>extract(c);
 if(scroll)one('#histories').scrollIntoView({block:'start'});
}
function selectStory(id){if(location.hash==='#history-'+id)story(id,true);else location.hash='history-'+id}
topic.onchange=()=>selectStory(storyList()[0].id);
storySelect.onchange=()=>selectStory(storySelect.value);
for(const [button,direction] of [['#story-back',-1],['#story-next',1]])one(button).onclick=()=>{const options=storyList();selectStory(options[(storySelect.selectedIndex+options.length+direction)%options.length].id)};
story(D.stories[0].id);
function onStoryLink(){if(location.hash.startsWith('#history-'))story(location.hash.slice(9),true)}
window.addEventListener('hashchange',onStoryLink);onStoryLink();
const reg=id=>'https://clinicaltrials.gov/study/'+id;
const status=x=>x?'Results posted':'No posted results';
renderList('trials',{items:trials,fields:[r=>r[2],r=>r[3],r=>status(r[10]),r=>r[14].length?r[14].map(l=>l[0]):['No named locations retained']],size:8,plural:'registry studies',
 view:rows=>rows.map(([id,title,product,overall,start,end,last,type,n,basis,results,reason,measures,first,sites])=>`<article class="ir-hit"><p class="ir-k">${e([id,product,overall,status(results)].join(' · '))}</p><h3>${e(title)}</h3>
 <p>${e([type,n!=null?f(n)+' participants ('+basis+')':'Enrollment unknown',start?'Start '+start:'',end?'Completion field '+end:'',last?'Updated '+last:''].filter(Boolean).join(' · '))}</p>
 ${reason?`<p><strong>Reason recorded for stopping.</strong> ${e(reason)}</p>`:''}
 ${measures.length?`<p><strong>Primary measures.</strong> ${e(measures.join(' · '))}</p>`:''}
 <div class="ir-refs">${url(reg(id),'Read protocol')}${results?url(reg(id)+'?tab=results','Inspect results'):''}</div>
 ${sites.length?`<details class="ir-reference"><summary>${sites.length} location ${sites.length===1?'entry':'entries'} across the study</summary>${table(['Market','City','Facility','Site status'],sites.map(r=>r.map(x=>e(x||'Not listed'))),'Named locations · participating or listed only')}</details>`:'<small>No named location retained</small>'}</article>`).join(''),
 download:rows=>exportCSV('whyhumanoid-research-sites.csv',[['Identifier','Title','Mention','Study status','Start','Completion field','Last update','Enrollment','Basis','Results posted','Stop reason','Primary outcomes','Country','City','Facility','Location status','Source'],...rows.flatMap(r=>(r[14].length?r[14]:[['','','','']]).map(l=>[r[0],r[1],r[2],r[3],r[4],r[5],r[6],r[8],r[9],r[10],r[11],r[12].join(' | '),...l,reg(r[0])]))])
});

const registry=Object.fromEntries(trials.map(t=>[t[0],t]));
const outcomeRows=Object.entries(D.findings).flatMap(([id,v])=>v.results.map((r,j)=>[id,j+1,...r]));
const words=s=>s?cap(s.replaceAll('_',' ').toLowerCase()):'Unspecified';
const den=x=>x.map(([u,n])=>[n,u].filter(Boolean).join(' ')).join(' · ');
const spread=(a,b,s)=>s??(a!=null||b!=null?(a??'n/a')+' to '+(b??'n/a'):'n/a');
renderList('findings',{items:outcomeRows,fields:[r=>registry[r[0]][2],r=>words(r[2]),r=>words(r[8]),r=>r[0]],size:5,plural:'endpoints',
 hay:r=>[r[0],registry[r[0]][1],registry[r[0]][2],...r].join(' '),
 view:rows=>rows.map(([id,i,type,measure,when,unit,param,disp,state,rs])=>`<article class="ir-hit"><p class="ir-k">${e([id,'#'+i,words(type),words(state)].join(' · '))}</p><h3>${e(measure)}</h3>
 <p>${e(registry[id][1])}</p>
 <p>${e([registry[id][3],when,words(param),unit,disp].filter(Boolean).join(' · '))}</p>
 ${rs.length?table(['Group','Denominator','Class or category','Value',disp||'Spread','Notes'],rs.map(([g,counts,c,k,v,a,b,s,t])=>[g,den(counts)||'n/a',[c,k].filter(Boolean).join(' · ')||'All',v??'n/a',spread(a,b,s),t||''].map(e)),'As reported by the study · check the unit and parameter above'):'<p>No measurements in this outcome table.</p>'}
 <div class="ir-refs">${url(reg(id)+'?tab=results','Read full analysis · updated '+D.findings[id].date)}</div></article>`).join(''),
 download:rows=>exportCSV('whyhumanoid-outcomes.csv',[['NCT','Sequence','Type','Measure','Period','Units','Parameter','Dispersion','Status','Group','Denominator','Class','Category','Value','Lower','Upper','Spread','Notes','Source'],...rows.flatMap(r=>(r[9].length?r[9]:[[]]).map(x=>[...r.slice(0,-1),x[0],den(x[1]||[]),...Array.from({length:7},(_,j)=>x[2+j]),reg(r[0])+'?tab=results']))])
});

{
 const api=x=>'https://openpaymentsdata.cms.gov/api/1/datastore/query/'+x[15]+'/0?conditions%5B0%5D%5Bproperty%5D=record_id&conditions%5B0%5D%5Bvalue%5D='+x[3]+'&conditions%5B0%5D%5Boperator%5D=%3D&limit=1';
 const short=x=>x[11].startsWith('Compensation')?'Other service compensation':x[11].startsWith('Long term')?'Long-term supply or device loan':x[11].startsWith('Space rental')?'Space or facility fees':x[11];
 const money=c=>'$'+f(c/100,2);
 const label=x=>x[1]==='General'?'Intuitive Surgical, Inc.':'Intuitive Surgical Operations, Inc.';
 const columns=x=>[...x.slice(0,10),(x[10]/100).toFixed(2),x[11],x[12],x[13].join(' | '),x[14],x[15],api(x)];
 renderList('transfers',{items:D.payments,fields:[x=>x[0],x=>x[1],short,x=>x[9],x=>x[13],x=>x[14]],
  hay:x=>[...x.slice(0,15),short(x),x[13][0].replace('DAVINCI','Da Vinci'),label(x)].join(' '),plural:'transfer records',size:10,
  view:rows=>table(['Recipient','Reported date','Product field','Class and nature','Value · USD','Original'],rows.map(r=>[
   e(r[7])+`<br><small>${e(r[8])}, ${e(r[9])}</small><br><button type="button" class="ir-ccn" data-ccn="${r[6]}">CCN ${r[6]}</button>`,
   e([r[4].slice(6),r[4].slice(0,2),r[4].slice(3,5)].join('-')),e(r[13][0]),e(r[1])+' · '+e(short(r))+(r[14]==='Yes'?'<br><b>Disputed at publication</b>':'')+(r[12]&&+r[12]!==1?'<br>'+e(r[12])+' payments':''),
   money(r[10]),url(api(r),r[3])
  ]),'Select a CCN to see related records for that number. The record number opens the CMS source.'),
  hook:rs=>{
   const sum=k=>rs.reduce((s,x)=>s+(x[1]===k?x[10]:0),0);
   one('#ir-payment-values').innerHTML=numbers([[f(new Set(rs.map(x=>x[6])).size),'Hospital codes','In the current selection'],[money(sum('General')),'General transfers','Includes relevant loans'],[money(sum('Research')),'Research transfers','Separate reporting entity']]);
   for(const a of all('[data-ccn]'))a.onclick=()=>{
    const bar=one('[data-search="transfers"]');all('select',bar).forEach(s=>s.selectedIndex=0);
    const input=one('input',bar);input.value='#'+a.dataset.ccn;input.dispatchEvent(new Event('input'));
    one('#payments').scrollIntoView({block:'start'});
   };
  },exactId:x=>x[6],download:rs=>exportCSV('whyhumanoid-us-hospital-transfers.csv',[D.transferFields,...rs.map(columns)])
 });
}

const fuku=k=>one('#fuku-'+k);
const fukuInputs=['cases','rev','cost','extra'].map(fuku);
function fukuyama(){
 const el=fuku('answer');
 if(fukuInputs.some(i=>!i.validity.valid||!Number.isFinite(i.valueAsNumber))){el.textContent='Use whole values within the displayed input limits. Volume ranges from 0 to 2,000. Monetary inputs can reach ¥5m and only other net costs can be negative.';return}
 const [qty,rev,cost,extra]=fukuInputs.map(i=>i.valueAsNumber),contribution=rev-cost-extra,fixed=47500000;
 const first=contribution>0?Math.ceil(fixed/contribution):null,diff=qty*contribution-fixed;
 const yen=n=>(n<0?'−':'')+'¥'+f(Math.abs(n));
 el.innerHTML=numbers([[yen(contribution),'Contribution per operation','Before annual depreciation and service'],[first==null?'Unreachable':f(first),'Minimum whole cases',first==null?'Each extra case contributes zero or less':first>qty?f(first-qty)+' more than entered':f(qty-first)+' cases above the minimum'],[yen(diff),'Annual model balance','Before any other omitted effects']])+
 (first==null?'<p>More procedures cannot cover this fixed cost under the current assumptions.</p>':'<p>At '+f(first-1)+' cases the balance would be '+yen((first-1)*contribution-fixed)+'. At '+f(first)+' it would be '+yen(first*contribution-fixed)+'.</p>');
}
fukuInputs.forEach(i=>i.addEventListener('input',fukuyama));
for(const [id,values] of Object.entries({base:[254,650000,350000,0],roll:[150,650000,350000,0],omit:[254,650000,350000,125000],none:[254,0,350000,0]}))fuku(id).addEventListener('click',()=>{fukuInputs.forEach((v,i)=>{v.value=values[i]});fukuyama()});
fukuyama();

})(typeof window==='undefined'?null:window.irData.hospitalStudy);
