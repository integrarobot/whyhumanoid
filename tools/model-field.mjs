// Only use published case summaries and the reviewed model links supplied by the catalogue.
import { readFileSync } from 'node:fs';
import { digitStyles } from './field-styles.mjs';
import { publicCases } from '../server/src/public/cases.js';
const read = file => JSON.parse(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
const guides = new Map(['task-diagrams','pilots','unitree','case-studies'].flatMap(file =>
  read('assets/deployment-graphics/'+file+'.json').items.map(item=>[new URL(item.url).pathname,item])));
const esc = s => String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const unique = a => [...new Set(a.filter(Boolean))];
const outcomes=new Map(read('data/deployments/commercial.json').cases.map(c=>[c.case_id,c.outcome]));
const phases = {op:'Reported in use',pilot:'Trials or research',ann:'Announced',unc:'Use unconfirmed'};
export function fromCase(c, family=false) {
  const path='/deployments/'+c.slug+'/';
  const g=guides.get(path);
  const outcome=outcomes.get(c.id);
  const closed=['ended','paused'].includes(outcome?.stage);
  const versions=unique(c.robots.map(r=>r.version && r.version!==r.model ? r.model+' · '+r.version : r.model));
  const cited=g?.steps?.filter(s=>s.basis==='cited_source')||[];
  const gfSite = {'bd-spot-gf-burlington':'Burlington','bd-spot-gf-malta':'Malta, New York','bd-spot-gf-dresden':'Dresden','bd-spot-gf-singapore':'Singapore','bd-spot-gf-inspection-program':'Multi-site programme'}[c.slug];
  const task=gfSite?'Semiconductor plant inspections':g?.short||g?.task||g?.title||c.tasks.join(', ');
  return {
    path, phase:closed?outcome.stage:c.status.key, org:c.organisations.map(o=>o.name).join(' / ')||c.slug,
    place:gfSite||g?.site||c.countries.join(', '), task,
    finding:g?.finding||g?.lead||cited[0]?.explanation||c.sources[0]?.title,
    note:closed?outcome.after:g?.limit, question:closed?'Has the operator documented a restart or a follow-up deployment?':g?.next||g?.question,
    version:versions.join(' / ')||'Model unspecified',family,
    review:[c.status.detail,c.review.label,c.status.as_of,c.status.tie?'Reports for the same period also list: '+unique(c.status.latest.map(l=>l.key).filter(k=>k!==c.status.key)).map(k=>phases[k]).join(', '):''].filter(Boolean).join(' · '),
    sources:[...(closed?outcome.sources:[]),...(g?.refs||[]),...c.sources]
  };
}
function render(rows, h='h2', scopeNote='') {
  if(!rows.length)return '';
  const labels={...phases};
  for(const key of ['ended','paused'])if(rows.some(r=>r.phase===key))labels[key]=key==='ended'?'Completed or ended':'Paused';
  if(Object.keys(labels).length>4)for(const k of Object.keys(labels))if(!rows.some(r=>r.phase===k))delete labels[k];
  const count=Object.keys(labels).map(key=>rows.filter(r=>r.phase===key).length);
  if(count.reduce((a,b)=>a+b,0)!==rows.length)throw Error('Unhandled field status');
  const groups=new Map();
  for(const r of rows){
    const key=(r.family?'Model line · ':'')+r.version;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(r.org);
  }
  const sub=h==='h2'?'h3':'h4';
  return `<section class="df" id="model-field">
${digitStyles}
<div class="df-meta">Field review · ${rows.length} documented case${rows.length===1?'':'s'}</div>
<${h}>Where has this robot been reported?</${h}>
${scopeNote}<div class="df-grid">${Object.values(labels).map((label,i)=>`<div><b>${count[i]}</b>${label}</div>`).join('')}</div>
<small>Counts cover cases, including programmes that may span several sites. A documented end or pause takes precedence over the original activity. Reports can overlap and do not establish current fleet size.</small>
<${sub}>Tasks and evidence</${sub}>
${rows.map((r,i)=>{
  const seen=new Set();
  const links=r.sources.filter(s=>/^https?:/.test(s.url)&&!seen.has(s.url)&&seen.add(s.url)).slice(0,3);
  return `<details${i===0?' open':''}><summary><span><b>${esc(r.org)}</b><small>${esc(r.place)}</small></span><span>${esc(r.task)}<small class="df-status">${esc(labels[r.phase])}</small></span></summary>
<div class="df-inner"><strong>${esc(r.review)}</strong>
<p>${esc(r.finding)}</p>${r.note?`<p>${esc(r.note)}</p>`:''}
<p><b>What to check.</b> ${esc(r.question||({op:'How much work was accepted per shift, including stops and human assistance?',pilot:'Which tasks passed the trial, and did the operator approve routine use?',ann:'Has the operator confirmed commissioning at the intended site?',unc:'Has the operator confirmed the task, location and start date?'})[r.phase])}</p>
<div class="df-links"><a aria-label="View case for ${esc(r.org)}: ${esc(r.task)} ${esc(r.place)}" href="${esc(r.path)}">View case →</a>${links.map(s=>`<a href="${esc(s.url)}">${esc(s.label||s.publisher||s.title||'Source')} ↗</a>`).join('')}</div></div></details>`;
}).join('')}
<${sub}>Which model did the sources name?</${sub}>
<div class="df-gen">${[...groups].map(([label,orgs])=>`<div><b>${esc(label)}</b>${esc(unique(orgs).join(' · '))}</div>`).join('')}</div>
<p>When a source names only a model line, the results cannot be assigned to a specific generation.</p></section>`;
}
export function humanoidField(rb,model){
  return render(rb.cases.map(c=>fromCase(c,model.caseLinks.robots(c).find(x=>x.path===rb.path)?.family)));
}
let scope, deployments;
function otherFieldRows(x,cases){
  scope??=read('data/deployments/robot-scope.json').entries;
  deployments??=publicCases(read('data/preview/deployments.json').rows);
  const ids=new Set(scope.filter(e=>e.kind==='deployment_case'&&e.robots.some(r=>r.other_robots_model_id===x.model_id)).map(e=>e.entry_id));
  const rows=deployments.filter(c=>ids.has(c.id)).map(c=>fromCase(c));
  for(const c of cases){
    // Both catalogues cover the same DHL network. Preserve both sources in a single case.
    const path=c.case_id==='OR-C-DHL-STRETCH-UNLOADING'?'/deployments/dhl-stretch-network/':c.existing_deployment_url;
    const match=rows.find(r=>r.path===path);
    if(match){match.task=c.title;match.finding=c.description||match.finding;match.sources.unshift(...c.sources);continue;}
    rows.push({path:c.path,phase:({operation:'op',research:'pilot',pilot:'pilot',announced:'ann'})[c.status],
      org:c.operator,place:[c.site,c.country].filter(Boolean).join(', '),task:c.title,finding:c.description||c.title,
      review:[c.evidence_origin.replaceAll('_',' '),c.reported_date].filter(Boolean).join(' · '),
      version:[x.name,x.version].filter(Boolean).join(' · '),sources:c.sources});
  }
  return rows;
}
// Reuse the reviewed model links and the same overlap rules as the full field review.
export function otherFieldCount(x, cases){
  return otherFieldRows(x,cases).length;
}
export function otherField(x,cases,h){
  const rows=otherFieldRows(x,cases);
  const scopeNote = rows.length > cases.length
    ? `<p class="key">${cases.length ? `The ${cases.length} atlas case${cases.length===1?' is':'s are'} included in this total alongside linked reports from Deployments. Count each case once.` : 'These reports come from Deployments. The Other Robots atlas has no separate case for this model.'}</p>`
    : '';
  return render(rows,h,scopeNote);
}
