// Case-specific task diagrams, one per public deployment case in task-data.json.
// A positive reference marks a sourced claim. Zero marks a check we propose, which must never read as achieved.
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const path = slug => '/deployments/'+slug+'/#task-diagram';
const plural = (n,word) => n+' '+word+(n===1?'':'s');
export const taskFile = 'assets/deployment-graphics/task-diagrams.json';
export const taskStyleFile = 'assets/deployment-graphics/task-diagrams.css';
const css = readFileSync(new URL('./task-view.css',import.meta.url),'utf8');
const stylesheet = `<link rel="stylesheet" href="/${taskStyleFile}?v=${createHash('sha256').update(css).digest('hex').slice(0,10)}">`;

const filled = v => typeof v==='string' && v.trim()!=='';
export function validateTasks(data){
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Task data must be an object keyed by case slug');
  for(const [slug,d] of Object.entries(data)){
    const fail=message=>{throw Error('Task diagram '+slug+': '+message);};
    if(!d||typeof d!=='object')fail('entry must be an object');
    for(const key of ['title','question','safety'])if(!filled(d[key]))fail('missing '+key);
    if(!Array.isArray(d.refs)||!d.refs.length)fail('needs at least one reference');
    d.refs.forEach((r,i)=>{
      const n=i+1;
      if(!Array.isArray(r)||r.length!==4)fail(`reference ${n} must be [publisher, title, url, date]`);
      if(!filled(r[0])||!filled(r[1]))fail(`reference ${n} needs a publisher and a title`);
      let url;
      try{url=new URL(r[2]);}catch{fail(`reference ${n} has an invalid URL`);}
      if(!/^https?:$/.test(url.protocol)||url.username||url.password)fail(`reference ${n} needs a public web URL`);
      if(r[3]!=null&&typeof r[3]!=='string')fail(`reference ${n} date must be text or null`);
    });
    if(!Array.isArray(d.steps)||d.steps.length<3||d.steps.length>4)fail('needs three or four steps');
    d.steps.forEach((s,i)=>{
      if(!Array.isArray(s)||s.length!==3||!filled(s[0])||!filled(s[1]))fail(`step ${i+1} must be [label, explanation, reference]`);
      if(!Number.isInteger(s[2])||s[2]<0||s[2]>d.refs.length)fail(`step ${i+1} cites an unknown reference`);
    });
  }
  return data;
}
const dataURL = new URL('./task-data.json',import.meta.url);
export const taskData = existsSync(dataURL) ? validateTasks(JSON.parse(readFileSync(dataURL,'utf8'))) : {};
const entry = (slug,data) => Object.hasOwn(data,slug) ? data[slug] : null;

const day = date => {
  const text=date?.trim();
  return !text?'Undated':/^\d{4}-\d{2}(-\d{2})?$/.test(text)?`<time datetime="${text}">${text}</time>`:esc(text);
};
function node([label,text,ref],i,refs){
  const r=refs[ref-1];
  return `<li class="tk-node ${ref?'tk-sourced':'tk-proposed'}"><span class="tk-head"><span class="tk-num">${i+1}</span>${label==='Scope and limits'?'Our reading':ref?'Source cited':'Proposed check'}</span>
    <b>${esc(label)}</b><p>${esc(text)}</p>
    <span class="tk-cite">${ref?`<a href="${esc(r[2])}" aria-label="Source ${ref}: ${esc(r[0])}, ${esc(r[1])}">[${ref}] ${esc(r[0])} ↗</a> · ${day(r[3])}`:'Our proposal. No result is claimed.'}</span></li>`;
}
export function taskDiagram(slug,data=taskData){
  const d=entry(slug,data);
  if(!d)return '';
  const sourced=d.steps.filter(s=>s[2]).length, open=d.steps.length-sourced;
  return `${stylesheet}<div class="ev-study tk-study" id="task-diagram">
    <span class="ev-label">Decision diagram · ${d.steps.length} steps</span>
    <h2>${esc(d.title)}</h2>
    <ul class="tk-key">${sourced?`<li><i aria-hidden="true"></i>${plural(sourced,'step')} with a cited source</li>`:''}${open?`<li><i class="tk-dash" aria-hidden="true"></i>${plural(open,'proposed check')}, no result claimed</li>`:''}</ul>
    <ol class="tk-flow tk-n${d.steps.length}">${d.steps.map((s,i)=>node(s,i,d.refs)).join('')}</ol>
    <p class="tk-note">Our reading explains the limits of each report. whyhumanoid has not verified them on site. Arrows show our reading order and do not measure time or performance.</p>
    <div class="ev-ask"><div><span class="ev-label">Question to answer</span><p>${esc(d.question)}</p></div><div><span class="ev-label">Safety review</span><p>${esc(d.safety)}</p></div></div>
    <div class="tk-refs"><span class="ev-label">Diagram sources</span>
    <ol>${d.refs.map(([publisher,title,url,date],i)=>`<li><span>[${i+1}]</span><div>${esc(publisher)} · <a href="${esc(url)}">${esc(title)} ↗</a></div><span>${day(date)}</span></li>`).join('')}</ol></div>
    <div class="ev-tools"><a href="/deployments/humanoids/#task-diagrams">All decision diagrams ↗</a><a href="/${taskFile}" download>Diagram data · JSON ↓</a></div>
  </div>`;
}

// Navigation groups only. The catalogue keeps its own sector values.
const areas=[
  ['Automotive and batteries',/automotive|battery/i],
  ['Logistics',/logistics/i],
  ['Electronics and semiconductors',/electronic|semiconductor/i],
  ['Retail, pharmacy and healthcare',/retail|pharmacy|health/i],
  ['Other manufacturing',/manufactur|shipbuilding|aerospace/i],
  ['Other and unspecified settings',/(?:)/]
];
const present = (cases,data) => cases.filter(c=>entry(c.slug,data));
export function taskIndex(cases,data=taskData){
  const list=present(cases,data);
  if(!list.length)return '';
  const grouped=new Map(areas.map(([name])=>[name,[]]));
  for(const c of list)grouped.get(areas.find(([,match])=>match.test(c.sectors.join(' ')))[0]).push(c);
  const steps=list.flatMap(c=>data[c.slug].steps), open=steps.filter(s=>!s[2]).length;
  return `${stylesheet}<div class="ev-focus tk-index" id="task-diagrams"><span class="ev-label">Decision diagrams · ${plural(list.length,'case')}</span>
    <h3>What is documented and what still needs checking?</h3>
    <p>Compare reported milestones, their limits and the checks we propose. Across these cases, ${plural(steps.length-open,'step')} ${steps.length-open===1?'cites':'cite'} a source and ${plural(open,'step')} ${open===1?'is a check':'are checks'} we propose.</p>
    <div class="ev-index">${[...grouped].filter(([,rows])=>rows.length).map(([name,rows])=>`<details><summary>${name} (${rows.length})</summary><ul>${rows.map(c=>
      `<li><a href="${path(c.slug)}"><b>${esc(c.organisations.map(o=>o.name).filter(Boolean).join(' / ')||'Organisation not recorded')} ↗</b></a><span>${esc(data[c.slug].title)}</span></li>`).join('')}</ul></details>`).join('')}</div>
    <div class="ev-tools"><a href="/${taskFile}" download>All decision diagrams · JSON ↓</a></div></div>`;
}
export function taskFiles(cases,snapshot,data=taskData){
  const items=present(cases,data).map(c=>{
    const d=data[c.slug];
    return {url:'https://whyhumanoid.com'+path(c.slug),title:d.title,
      steps:d.steps.map(([label,explanation,ref])=>({label,explanation,basis:label==='Scope and limits'?'editorial_interpretation':ref?'cited_source':'proposed_check',reference:ref||null})),
      question:d.question,safety:d.safety,
      refs:d.refs.map(([publisher,title,url,date])=>({publisher,title,url,date:date?.trim()||null}))};
  });
  return [[taskStyleFile,css],[taskFile,JSON.stringify({catalogue_snapshot:snapshot,
    scope:'Decision diagrams based on public sources. Editorial interpretations explain the limits of cited reports. No site verification is implied. Proposed checks, questions and safety reviews are suggestions by whyhumanoid and claim no result.',
    guide:'Reference numbers start at 1 in the refs array of each item. A null reference marks a proposed check. A null date means the source date is unknown. Step order is editorial.',items},null,2)+'\n']];
}
