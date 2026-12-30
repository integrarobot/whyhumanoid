'use strict';
const el=id=>document.getElementById(id);
const add=(parent,tag,text,href)=>{
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(href)node.href=href;
  parent.append(node);
  return node;
};
const fmt=n=>Number.isInteger(n)?n.toLocaleString('en-US'):'—';
const stamp=d=>d.utc.slice(0,19).replace('T',' ')+' UTC';
const groups={
  'Robots & companies':'hum maker companies customer_operator manufacturer_operator customer_investor technology_partner other-robots edubot other_robot models othercases otherproviders ce facts commercial-links',
  'Deployment evidence':'cases records scope-humanoid scope-other status-op status-pilot status-ann status-unc status-undated updates programs commercial entities evaluations evidence-links container-handling',
  'Integrators & hardware':'providers projects dossiers capabilities hardware suppliers links component-software offers',
  'Software & evaluation':'software profiles resources data-space bench results checkpoints configs sim tasks',
  'Research & markets':'studies findings stocks funding investors theses standards frameworks education answers claims',
  'Publishing':'news daily blog wiki'
};
function show({metrics,days}){
  if(!days?.length||!metrics)throw Error();
  // The stored history stays intact. Only the presentation of each series changes.
  const labels = {
    hum:'Humanoid records', maker:'Makers in deployments', providers:'Directory providers',
    projects:'Named projects and collaborations', dossiers:'Project dossiers',
    software:'Distinct software entries', cases:'Deployment cases', records:'Deployment evidence rows',
    ce:'CE catalogue records', 'other-robots':'Other robot listings', models:'Other Robots atlas models'
  };
  metrics = Object.fromEntries(Object.entries(metrics).map(([k,[label,...rest]])=>[k,[labels[k] ?? label,...rest]]));
  const keys=Object.keys(metrics);
  const sections={...groups,'Site coverage':keys.filter(k=>k.startsWith('pages-')).join(' ')};
  if(!days.every(d=>Number.isFinite(Date.parse(d.utc))&&typeof d.delta==='object'&&d.counts))throw Error();
  for(const k of keys) {
    const [label,section,src]=metrics[k];
    if(!/^[a-z-]*$/.test(section)||!/^\/(data\/[a-z0-9./-]+\.json|sitemap\.xml)$/.test(src))throw Error();
    add(el('series'),'option',label).value=k;
  }
  days.forEach((d,i)=>add(el('day'),'option',stamp(d)).value=i);
  el('day').value=days.length-1;
  el('series').value='cases';
  function draw(){
    const pos=Number(el('day').value),d=days[pos],chart=el('chart');
    const stale=Date.now()-Date.parse(days.at(-1).utc)>36*3600000;
    el('stamp').textContent=(pos===days.length-1?'Latest historical cut · ':'Historical cut · ')+stamp(d);
    el('error').textContent=stale?'Last successful measurement is over 36 hours old. Counts may be out of date.':'';
    const available=Object.keys(d.delta).length>0;
    el('note').textContent=available?'Changes in the 24 hours ending at this cut. Each group has its own denominator.':'No comparable cut 24 hours earlier. Totals are available. Changes are not yet measured.';
    el('filter').lastElementChild.disabled=!available;
    if(!available)el('filter').value='all';
    el('cards').replaceChildren();
    for(const k of ['hum','companies','cases','records']){
      const [label,section]=metrics[k],box=add(el('cards'),'a',label,'/'+section+'/');
      add(box,'strong',fmt(d.counts[k]));
      add(box,'small',d.delta[k]?'+'+fmt(d.delta[k][0])+' new':'— new');
    }
    chart.replaceChildren();
    const key=el('series').value, recent=days.slice(Math.max(0,pos-13),pos+1);
    const max=Math.max(1,...recent.map(r=>r.counts[key]||0));
    recent.forEach((r,i)=>{
      if(i && Date.parse(r.utc.slice(0,10))-Date.parse(recent[i-1].utc.slice(0,10))>86400000)add(chart,'small','Missing day(s)');
      const bar=add(chart,'div');bar.className='day-bar';
      add(bar,'span',r.utc.slice(5,10));const track=add(bar,'div');
      if(r.counts[key]!=null)add(track,'i').style.width=r.counts[key]*100/max+'%';
      add(bar,'b',fmt(r.counts[key]));
    });
    const checks=el('checks');checks.replaceChildren();
    for(const k of ['records','hum'])add(checks,'p',metrics[k][0]+' · Web '+fmt(d.counts[k])+' / API '+fmt(d.api[k])).className=d.counts[k]===d.api[k]?'':'warn';
    for(const [k,n] of Object.entries(d.release)){
      if(k==='hum')add(checks,'p',fmt(d.counts.hum)+' catalogue records · '+fmt(n)+' identified models at this cut');
      else add(checks,'p',metrics[k][0]+' · Web '+fmt(d.counts[k])+' / release manifest '+fmt(n)).className='warn';
    }
    add(checks,'a','Current release manifest','/data/public/release.json');
    add(checks,'p','MCP not independently sampled. API checks use the public preview totals.');
    const grid=el('grid');grid.replaceChildren();
    for(const [name,items] of Object.entries(sections)){
      const rows=items.split(' ').filter(k=>metrics[k]&&metrics[k][0].toLowerCase().includes(el('search').value.trim().toLowerCase())&&
        (el('filter').value==='all'||d.delta[k]?.some(n=>n>0)));
      if(!rows.length)continue;
      const box=add(grid,'section');box.className='group';add(box,'h3',name);
      const table=add(box,'table');table.setAttribute('aria-label',name);
      const head=add(add(table,'thead'),'tr');
      for(const title of ['Records','Total','New','Edited','Removed'])add(head,'th',title).scope='col';
      const body=add(table,'tbody');
      for(const k of rows){
        const [title,section,src,description]=metrics[k],row=add(body,'tr');
        const info=add(add(row,'td'),'details');add(info,'summary',title);
        add(info,'p',description+'. '+stamp(d));
        add(info,'a','Explore',section==='es'?'/es/despliegue-de-robots/':section?'/'+section+'/':'/');add(info,'span',' · ');add(info,'a','Source',src);
        for(const n of [d.counts[k],...(d.delta[k]||[null,null,null])])add(row,'td',fmt(n));
      }
    }
    if(!grid.children.length)add(grid,'p','No matching records.');
  }
  for(const name of ['search','day','series','filter'])el(name).addEventListener('input',draw);
  draw();el('content').hidden=false;
}
// An unavailable current release must never turn a historical count into a current figure.
fetch('/data/public/release.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(({counts,deployments})=>{
  const values=[counts.humanoids,counts.deployments,deployments.records];
  if(!values.every(n=>Number.isSafeInteger(n)&&n>=0)||counts.deployments!==deployments.cases)return;
  const current=el('current');
  current.replaceChildren();
  add(current,'a','Current release','/data/public/release.json');
  add(current,'span',' · '+fmt(counts.humanoids)+' identified humanoid models · '+fmt(counts.deployments)+' deployment cases · '+fmt(deployments.records)+' evidence rows');
}).catch(()=>{});
fetch('history.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(show).catch(()=>{
  el('stamp').textContent='Measurement unavailable. Please check again later.';
});
