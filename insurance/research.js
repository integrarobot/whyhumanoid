// Client-only worksheets. No network calls, persistent storage, URL parameters or third-party scripts.
(() => {
  'use strict';
  const get=id=>document.getElementById(id);
  const all=(selector,root=document)=>[...root.querySelectorAll(selector)];
  const show=(items,current)=>items.forEach(el=>{el.hidden=el!==current});
  const normal=text=>text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const current=(a,on)=>on?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current');
  const paragraph=(where,value)=>{where.textContent=value};
  const sections=all('main > section:not(#method)');
  const menu=all('.tabs a');
  const cases=all('.case');
  const histories=all('.history-panel');
  const scenarios=all('.risk-panel');
  const caseFields=['case-query','case-type','case-place','case-risk'].map(get);
  const flags=all('.assessment');
  const profile=get('profile');
  const selected=()=>profile.selectedOptions[0];
  const riskIds=()=>selected().dataset.ids.split(' ');
  const answers=new Map();
  const riskLinks=all('#risk-menu a');
  const entryFor=id=>get('risk-'+id);
  const optionsFor=id=>all('.assessment',entryFor(id));
  const outcomes=()=>riskIds().flatMap(optionsFor);
  let riskId='fall', currentHistory=histories[0];

  function saveFile(name,text,type='text/plain'){
    const url=URL.createObjectURL(new Blob([text+'\n'],{type:type+';charset=utf-8'}));
    const a=document.createElement('a');
    a.href=url;
    a.download='whyhumanoid-'+name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  }

  const checks=all('#claim-file select');
  const reviewClaim=()=>{
    const count=value=>checks.filter(el=>el.value===value).length;
    const progress=count('held')+' on file · '+count('missing')+' missing · '+count('open')+' to check · '+count('na')+' not applicable';
    paragraph(get('claim-progress'),progress);
    return progress;
  };
  checks.forEach(el=>{el.value='open';el.addEventListener('change',reviewClaim)});
  get('claim-reset').onclick=()=>{checks.forEach(el=>el.value='open');reviewClaim()};
  get('save-claim').onclick=()=>{
    const lines=['whyhumanoid · Evidence checklist for one incident','https://whyhumanoid.com/insurance/#claim-file',reviewClaim(),''];
    for(const control of checks){
      const row=control.closest('li');
      lines.push(row.querySelector('b').textContent+' · '+control.selectedOptions[0].textContent,row.querySelector('p').textContent,'');
    }
    lines.push('No notice has been sent to an insurer. Check the applicable deadlines and policy wording.');
    saveFile('claim-checklist.txt',lines.join('\n'));
  };
  reviewClaim();

  function filterCases(){
    const [query,kind,market,topic]=caseFields.map(el=>el.value);
    const words=normal(query).split(/\s+/);
    const paid=['Settlement','Paid claim'];
    let matches=0;
    for(const card of cases){
      const d=card.dataset;
      const rightKind=kind==='money' ? paid.includes(d.kind)
        : kind==='all-paid' ? paid.includes(d.kind)||d.kind==='Insurance proceeds'
        : kind==='justice' ? d.ruling==='true'
        : !kind||d.kind===kind;
      card.hidden=!rightKind||(!!market&&market!==d.market)||(!!topic&&topic!==d.risk)||
        !words.every(word=>normal(card.textContent).includes(word));
      if(!card.hidden) matches++;
    }
    paragraph(get('case-count'),matches+' of '+cases.length+' records');
    get('case-empty').hidden=matches!==0;
  }
  function clearFilters(){
    for(const field of caseFields)field.value='';
    filterCases();
  }
  caseFields.forEach(el=>el.addEventListener('input',filterCases));
  get('case-reset').onclick=clearFilters;

  function summary(list){
    const count=value=>list.filter(el=>el.value===value).length;
    return ['verified','open','gap','skip'].map((value,i)=>[count(value),['documented','to verify','with gaps','N/A'][i]])
      .filter(pair=>pair[0]).map(pair=>pair.join(' ')).join(' · ');
  }
  const answerKey=el=>[profile.value,el.dataset.scenario,el.dataset.step].join('/');
  const frequencies=all('.frequency');
  const g1=get('g1-view'), g1Market=get('g1-market');
  const marketRows=all('details',g1);
  function g1Evidence(){
    g1.hidden=profile.value!=='hire';
    get('jump-g1').hidden=g1.hidden;
    if(!g1.hidden)paragraph(get('jump-g1'),'Compare G1 cover · '+entryFor(riskId).dataset.title+' ↓');
    if(g1.hidden)return;
    entryFor(riskId).querySelector('.g1-slot').append(g1);
    const market=g1Market.value;
    let n=0;
    for(const row of marketRows){
      row.hidden=!!market && market!==row.dataset.country;
      row.open=false;
      if(!row.hidden)n++;
      paragraph(row.querySelector('.reading'),row.getAttribute('data-note-'+riskId)||'This source does not establish a payment for this scenario.');
    }
    get('g1-all').hidden=!market;
    paragraph(get('g1-count'),n+' of '+marketRows.length+' records');
  }
  get('jump-g1').onclick=()=>{
    g1Market.focus({preventScroll:true});
    g1.scrollIntoView({block:'start'});
  };
  g1Market.onchange=g1Evidence;
  get('g1-all').onclick=()=>{g1Market.value='';g1Evidence()};
  function priority(id){
    const freq=entryFor(id).querySelector('.frequency').value;
    const [control,policy]=optionsFor(id).map(el=>el.value);
    const message=freq==='none'?'Reassess if the task or environment changes.':
      control==='gap'?'Review the control gap with the person responsible for safety.':
      freq==='open'?'Identify who or what is exposed and how often the task occurs.':
      control==='open'? 'Verify the operating control for this '+freq+' task.':
      policy==='gap'?'Document which losses the operator would retain.':
      policy==='open'?'Request written terms for this activity.':
      [control,policy].includes('skip')?'Record why the omitted check does not apply.':'Review again when conditions change.';
    paragraph(entryFor(id).querySelector('.priority'),message);
    return message;
  }
  for(const field of frequencies)field.onchange=()=>{
    answers.set(answerKey(field),field.value);
    priority(field.dataset.scenario);
  };
  function updateReview(){
    const ids=riskIds();
    for(const link of riskLinks){
      const id=link.hash.slice(6);
      link.hidden=!ids.includes(id);
      const opts=optionsFor(id);
      link.classList.toggle('gap',opts.some(el=>el.value==='gap'));
      paragraph(link.querySelector('small'),summary(opts));
      current(link,id===riskId);
    }
    for(const id of ids)get('risk-menu').append(riskLinks.find(el=>el.hash==='#risk-'+id));
    const choices=outcomes();
    paragraph(get('risk-status'),choices.length+' checks · '+summary(choices));
    paragraph(get('use-focus'),selected().dataset.focus);
    show(scenarios,entryFor(riskId));
    priority(riskId);
    g1Evidence();
  }
  function loadReview(){
    for(const flag of [...flags,...frequencies]) flag.value=answers.get(answerKey(flag))||'open';
    updateReview();
  }
  for(const flag of flags)flag.addEventListener('change',()=>{
    answers.set(answerKey(flag),flag.value);
    priority(flag.dataset.scenario);
    // Keep keyboard focus while updating the status of both controls.
    paragraph(get('risk-status'),outcomes().length+' checks · '+summary(outcomes()));
    const opts=optionsFor(flag.dataset.scenario);
    const link=riskLinks.find(el=>el.hash==='#risk-'+flag.dataset.scenario);
    link.classList.toggle('gap',opts.some(el=>el.value==='gap'));
    paragraph(link.querySelector('small'),summary(opts));
  });
  profile.onchange=()=>{
    riskId=riskIds()[0];
    loadReview();
    if(location.hash!=='#risk')location.hash='risk';
  };
  get('clear-risk').onclick=()=>{
    for(const flag of [...flags,...frequencies])answers.delete(answerKey(flag));
    loadReview();
  };
  get('save-risk').onclick=()=>{
    const lines=['whyhumanoid · Robot risk review',selected().textContent,selected().dataset.focus,get('risk-status').textContent,
      'User assessment only. Confirm safety and coverage with qualified professionals.'];
    for(const id of riskIds()){
      const card=entryFor(id);
      lines.push('',card.dataset.title,'https://whyhumanoid.com/insurance/#risk-'+id);
      lines.push('Task exposure · '+card.querySelector('.frequency').selectedOptions[0].textContent,
        'Potential consequence · '+card.querySelector('.exposure b').textContent,'Next check · '+priority(id));
      for(const field of optionsFor(id)){
        const control=field.dataset.step==='control';
        lines.push((control?'Control':'Policy')+' · '+field.selectedOptions[0].textContent,
          card.querySelector(control?'.control':'.question').textContent);
      }
    }
    saveFile('risk-review.txt',lines.join('\n'));
  };

  function route(scroll){
    const fromRisk=!get('risk').hidden && document.body.classList.contains('interactive');
    const target=get(location.hash.slice(1));
    let section=target?.closest('main > section');
    if(!location.hash)section=get('directory');
    if(!section || section.id==='method')section=sections.find(el=>!el.hidden)||get('directory');
    get('quick-section').value=section.id;
    show(sections,section);
    for(const link of menu)current(link,link.hash==='#'+section.id);
    let focus=section;
    if(section.id==='market-size' && target?.matches('.mr-heading,.mr-focus'))focus=target;
    if(target?.tagName==='ARTICLE'){
      if(target.hidden)get('clear').click();
      target.querySelector('details').open=true;
      focus=target;
    }
    if(target?.classList.contains('case')){
      if(target.hidden)clearFilters();
      target.open=true;
      focus=target;
    }
    if(histories.includes(target)){
      currentHistory=target;
      focus=target;
    }
    if(target===get('log')||target===get('method')||target===get('rental-prices')||target===get('service-rates')||target===get('mower-cover')||target===get('age-pricing')||target===get('subsea-pricing')||target===get('usage-pricing')||target===get('rental-terms')||target===get('claim-file'))focus=target;
    show(histories,currentHistory);
    for(const a of all('#history .side a'))current(a,a.hash==='#'+currentHistory.id);
    if(scenarios.includes(target)){
      riskId=target.id.slice(5);
      if(!riskIds().includes(riskId))profile.value='all';
      focus=!fromRisk && riskId==='fall'?get('risk'):target;
    }
    if(!riskIds().includes(riskId))riskId=riskIds()[0];
    loadReview();
    if(scroll && target){
      const first=focus.matches('article,details')?focus.querySelector('summary'):focus;
      if(!first.matches('summary'))first.setAttribute('tabindex','-1');
      first.focus({preventScroll:true});
      focus.scrollIntoView({block:'start'});
    }
  }
  window.addEventListener('hashchange',()=>route(true));
  for(const a of all('a[href^="#"]'))a.addEventListener('click',ev=>{
    if(ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey)return;
    if(a.classList.contains('callout')){
      profile.value='hire';
      riskId='fall';
      loadReview();
    }
    if(a.hash===location.hash){
      ev.preventDefault();
      route(true);
    }
  });
  // Keep history entries on this device. Strictly validate the local, size-bounded file before replacing a log.
  const logFields=['log-model','log-date','log-event','log-version','log-hours','log-stop','log-proof'].map(get);
  const [model,when,action,version,hours,stop,proof]=logFields;
  const localToday=()=>{const t=new Date();return new Date(+t-t.getTimezoneOffset()*60000).toISOString().slice(0,10)};
  const options=el=>[...el.options].map(o=>o.value);
  const safe=(s,n)=>typeof s==='string' && s.length<=n && !/[<>@\u0000-\u001F\u007F]/.test(s);
  const validHours=x=>x===null||(Number.isFinite(x)&&x>=0&&x<=1000000&&Number.isInteger(x*10));
  const fieldsAre=(r,keys)=>r && Object.getPrototypeOf(r)===Object.prototype &&
    Object.keys(r).sort().join(' ')===keys.split(' ').sort().join(' ');
  function validRow(r){
    return fieldsAre(r,'date event version hours stop evidence') && safe(r.version,36) &&
      typeof r.date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.date>='1900-01-01' &&
      r.date<=localToday() && Number.isFinite(Date.parse(r.date)) && new Date(r.date).toISOString().slice(0,10)===r.date &&
      options(action).includes(r.event) && options(proof).includes(r.evidence) && validHours(r.hours) && validHours(r.stop);
  }
  const validName=s=>safe(s,70)&&s.trim().length>0;
  let log=[];
  const message=text=>paragraph(get('log-message'),text);
  function showLog(){
    const root=get('my-history');
    root.replaceChildren();
    log.sort((a,b)=>a.date.localeCompare(b.date));
    log.forEach((row,index)=>{
      const item=document.createElement('li');
      const info=document.createElement('span');
      info.textContent=[row.date,row.event,row.version?'v. '+row.version:'Version unknown',
        row.hours===null?'Hours unknown':row.hours+' h',row.stop===null?'Downtime unknown':row.stop+' h down',row.evidence].join(' · ');
      const remove=document.createElement('button');
      remove.textContent='Remove';
      remove.setAttribute('aria-label','Remove '+row.event+' on '+row.date);
      remove.onclick=()=>{log.splice(index,1);showLog();message('Entry removed.')};
      item.append(info,remove);
      root.append(item);
    });
    model.readOnly=log.length>0;
    get('clear-log').disabled=get('save-log').disabled=!log.length;
    get('read-log').disabled=!!log.length;
  }
  when.max=localToday();
  get('add-log').onclick=()=>{
    const optional=input=>input.value===''?null:input.valueAsNumber;
    const row={date:when.value,event:action.value,version:version.value.trim(),hours:optional(hours),stop:optional(stop),evidence:proof.value};
    if(log.length>=500)return message('Save this log before starting another. Maximum 500 entries.');
    if(!validName(model.value)||!logFields.every(i=>i.validity.valid)||!validRow(row))
      return message('Enter a model and a valid date up to today. Use non-negative hours with at most one decimal place. Omit personal details.');
    if(log.some(r=>Object.keys(row).every(k=>r[k]===row[k])))return message('This entry is already in your log.');
    model.value=model.value.trim();
    log.push(row);
    showLog();
    message(log.length+' saved in this tab. Download your file to keep it.');
    hours.value=stop.value='';
  };
  get('clear-log').onclick=()=>{
    log=[];
    for(const el of logFields)el.tagName==='SELECT'?el.selectedIndex=0:el.value='';
    showLog();
    message('Log cleared.');
  };
  get('save-log').onclick=()=>saveFile('robot-history.json',JSON.stringify({format:'robot-log-1',model:model.value,entries:log},null,2),'application/json');
  get('read-log').onchange=async e=>{
    const file=e.target.files[0];
    e.target.value='';
    if(!file)return;
    try{
      if(file.size>500000)throw Error();
      const f=JSON.parse(await file.text());
      if(log.length||!fieldsAre(f,'format model entries')||f.format!=='robot-log-1'||!validName(f.model)||
        !Array.isArray(f.entries)||!f.entries.length||f.entries.length>500||!f.entries.every(validRow))throw Error();
      log=f.entries;
      model.value=f.model;
      showLog();
      message('Restored '+log.length+' entries from your file.');
    }catch{message('Could not open this file. Use an unmodified robot history exported here and an empty log.')}
  };
  // Amounts stay in hundredths. Empty inputs represent unknown values, including unknown cash payments.
  const costs=all('#cost-tool input');
  const currency=get('currency');
  const display=c=>c===null?'Unknown':currency.value+' '+(c/100).toLocaleString('en-GB',{maximumFractionDigits:2});
  const read=id=>get(id).value===''?null:Math.round(get(id).valueAsNumber*100);
  const known=(...values)=>values.every(Number.isSafeInteger);
  const resultRows=all('.cost-result tbody tr');
  const sample=[300000,0,0,0,10780*12,150000,19580*12,300000];
  const sampleText='SoftBank Japan · A is Pack 90, B is Pack 100. One qualifying negligent accident with a ¥300,000 repair. Twelve monthly fees, no common basic plan or extra losses. Other figures are your own assumptions.';
  function calculate(){
    const invalid=costs.some(el=>!el.validity.valid);
    const [repair,extra,days,margin]=['repair','extra','days','margin'].map(read);
    const lost=days===0?0:known(days,margin)?Math.round(days*margin/100):null;
    const gross=known(repair,extra,lost)?repair+extra+lost:null;
    const sampleNote=get('sample-note');
    const exact=currency.value==='JPY' && costs.every((el,i)=>el.valueAsNumber===sample[i]);
    sampleNote.hidden=!exact;
    paragraph(sampleNote,exact?sampleText:'');
    const tooBig=gross!==null && (!Number.isSafeInteger(days*margin)||!Number.isSafeInteger(gross+100000000000));
    let msg=invalid?'Use non-negative numbers up to one billion with at most two decimal places.':
      tooBig?'The amounts exceed the calculation range.':'';
    const available=!msg;
    let complete=available;
    const comparison=[];
    for(const k of ['A','B']){
      const annual=read('annual-'+k), payment=read('paid-'+k);
      const over=known(payment,gross)&&payment>gross;
      if(over && available)msg+=' Option '+k+' pays more than the listed loss. Check the amounts.';
      const own=known(gross,payment)&&!over?gross-payment:null;
      const total=known(annual,own)?annual+own:null;
      if(total===null)complete=false;
      comparison.push({annual,total});
      for(const [id,value] of Object.entries({free:annual,gross,own,total}))
        paragraph(get(id+'-'+k),available?display(value):'Check inputs');
    }
    const difference=key=>{
      const delta=comparison[0][key]-comparison[1][key];
      if(!delta)return 'both cost the same';
      return 'option '+(delta<0?'A':'B')+' costs '+display(Math.abs(delta))+' less';
    };
    paragraph(get('cost-status'),msg||(complete?
      'Without a loss, '+difference('annual')+'. With this one loss, '+difference('total')+'.':
      'Some amounts are missing. Unknown values stay open.'));
    get('save-cost').disabled=!complete;
  }
  function emptyCost(){
    costs.forEach(i=>i.value='');
    calculate();
  }
  get('reset-cost').onclick=emptyCost;
  get('sample-cost').onclick=()=>{
    currency.value='JPY';
    costs.forEach((el,i)=>el.value=sample[i]);
    calculate();
  };
  get('save-cost').onclick=()=>{
    const rows=['whyhumanoid · One loss in one year ('+currency.value+')',
      get('sample-note').hidden?'User inputs. No quotation or expected loss estimate.':sampleText,
      ...costs.map(el=>(el.closest('.options>div')?.querySelector('h3')?.textContent||'Loss')+' '+el.parentElement.textContent.trim()+' = '+(el.value||'Unknown')),
      'Metric | Option A | Option B',...resultRows.map(tr=>all('th,td',tr).map(cell=>cell.textContent).join(' | ')),
      get('cost-status').textContent,'Use net payments after deductions. No claim frequency assumed.'];
    saveFile('cost-comparison.txt',rows.join('\n'));
  };
  for (const field of costs)field.addEventListener('input',calculate);
  currency.onchange=()=>{
    emptyCost();
    paragraph(get('cost-status'),'Currency changed. Re-enter amounts in the selected currency. No conversion was applied.');
  };

  get('quick-section').onchange=ev=>{location.hash=ev.target.value};
  get('jump-top').onclick=()=>window.scrollTo({top:0});
  filterCases();
  showLog();
  calculate();
  route(!!location.hash);
  document.body.classList.add('interactive');
})();
