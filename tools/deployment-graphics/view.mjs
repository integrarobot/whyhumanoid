import { taskDiagram, taskFiles, taskIndex } from './task-view.mjs';
// Public deployment charts. Input is the publicCases projection, never the paid workbook.
import { studies, reviewed } from './unitree.mjs';
import { fieldNotes } from './field-notes.mjs';
import { fieldFile, fieldStudy as fieldStudyBySlug, reviewFile, reviewIndex } from './field-view.mjs';
import { pilotFile, pilotStudy, pilotIndex, pilotData } from './pilot-view.mjs';
import { runs, casePaths } from '../deployment-report/novares.mjs';
import { STATUS_DETAIL } from '../../server/src/public/cases.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const base = '/deployments/humanoids/';
const assets = '/assets/deployment-graphics/';
const caseURL = c => '/deployments/'+c.slug+'/';
const plural = (n,word) => n+' '+word+(n===1?'':'s');
const unique = xs => [...new Set(xs)];
const sum = xs => xs.reduce((a,b)=>a+b,0);
const firstURL = value => String(value??'').match(/https?:\/\/[^\s|,;]+/)?.[0] ?? null;
const roles = {vendor_reported:'Vendor',customer_confirmed:'Customer or operator',partner_reported:'Partner',media_reported:'Media',regulator_reported:'Regulator',unresolved:'Unresolved'};
const statusName = {op:'Reported in operation',pilot:'Pilot or test',ann:'Announced',unc:'Unconfirmed or unresolved',tie:'Conflicting latest reports',undated:'No dated status'};
const phase = c => !c.status.dated?'undated':c.status.tie?'tie':c.status.key;
const bands = [[1,'One source'],[2,'Two sources'],[3,'Three or more']];
const chartFile = 'humanoid-evidence.csv', dataFile = 'unitree.json';
const dot = (x,y,r,style='fill') => `<circle cx="${x}" cy="${y}" r="${r}" class="ev-${style}"/>`;
const svg = (view,body) => `<svg aria-hidden="true" focusable="false" viewBox="${view}" preserveAspectRatio="none">${body}</svg>`;
const bar = (n,d) => svg('0 0 300 10', `<path class="ev-base" d="M0 0H300V10H0Z"/><rect width="${d ? +(300*n/d).toFixed(3) : 0}" height="10" class="ev-fill"/>`);
const safeURL = href => /^https?:\/\//i.test(href??'') ? esc(href) : '';
const roleText = role => roles[role] ?? 'Role undisclosed';

export function documentRows(c) {
  // Mirror the URL / publisher-title fallback used by server/src/public/cases.js.
  return c.sources.map(s=>{
    const rows=c.public_records.filter(r=>s.url?firstURL(r.source_url)===s.url:
       !firstURL(r.source_url) && (r.source_publisher??null)===s.publisher && (r.source_title??null)===s.title);
    return {
      publisher:s.publisher||'Publisher unknown',url:s.url,
      dates:unique(rows.map(r=>r.publication_date||'Undated')),
      roles:unique(rows.map(r=>roleText(r.verification_status))),
      states:unique(rows.map(r=>STATUS_DETAIL[r.operational_status]??'Unknown status')),
      count:rows.length
    };
  });
}
export function humanoidCases(cases,scope){
  if(!scope) return [];
  const allowed=new Set(scope.entries.filter(e=>e.deployment_case&&e.scopes.includes('humanoid')).map(e=>e.deployment_case.deployment_id));
  return cases.filter(c=>allowed.has(c.id));
}
export function groups(cases) {
  const count=fn=>cases.filter(fn).length;
  return {
    phase:Object.entries(statusName).map(([k,name])=>[name,count(c=>phase(c)===k)]).filter(([,n])=>n),
    breadth:bands.map(([k,name])=>[name,count(c=>Math.min(c.sources.length,3)===k)]),
    n:cases.length
  };
}
function dotStrip(rows){
  const n=rows.length;
  return `<svg class="ev-dots" width="${12*n}" height="14" viewBox="0 0 ${12*n} 14" aria-hidden="true">${rows.map((r,i)=>dot(6+12*i,7,3.8,r.date?'fill':'open')).join('')}</svg>`;
}
export function mini(c, includeBase=false) {
  const note=studies[c?.slug];
  if(!c?.sources?.length||(!note&&!includeBase)) return '';
  const label=note?note.task+' · ':'';
  return `<a class="ev-mini" href="${caseURL(c)}#evidence-chart">${dotStrip(c.sources)}<span>${esc(label)}${plural(c.sources.length,'source')} · ${plural(c.records,'record')}</span><b>View chart ↗</b></a>`;
}
function listBars(pairs,n){
  return pairs.map(([label,count])=>`<div class="ev-bar"><span>${esc(label)}</span>${bar(count,n)}<strong>${count}</strong></div>`).join('');
}
export function overview(cases) {
  if(!cases?.length) return '';
  const g=groups(cases),fieldIndex=reviewIndex(cases),pilotList=pilotIndex(cases),tasks=taskIndex(cases);
  const known=Object.entries(studies).map(([slug,study])=>({study,c:cases.find(c=>c.slug===slug)})).filter(r=>r.c);
  const same=known.filter(r=>r.c.status.key==='pilot'&&!r.c.status.tie).length;
  return `<section class="ev-overview" id="evidence" aria-labelledby="ev-h">
  <span class="ev-label">Humanoid evidence · all ${g.n} cases</span>
  <h2 id="ev-h">How far has the work progressed?</h2>
  <div class="ev-tools"><a href="#cases">Browse and filter cases ↓</a>${known.length?'<a href="#unitree">Go to Unitree ↓</a>':''}${pilotList?'<a href="#pilot-reviews">Explore the pilots ↓</a>':''}${fieldIndex?'<a href="#field-reviews">Explore field reviews ↓</a>':''}${tasks?'<a href="#task-diagrams">Explore decision diagrams ↓</a>':''}</div>
  <div class="ev-grid"><figure><figcaption>Latest reported stage</figcaption>${listBars(g.phase,g.n)}</figure>
  <figure><figcaption>Documents per case</figcaption>${listBars(g.breadth,g.n)}
  <p>${plural(g.breadth[0][1],'case')} ${g.breadth[0][1]===1?'has':'have'} a single listed source. Different articles can repeat one announcement. Each dot on a case card stands for one source. An open dot means the date is missing.</p></figure></div>
  <div class="ev-end"><p>Each bar uses all ${g.n} cases before filters. Conflicting latest reports are counted separately. Publication dates can differ from operating dates.</p><a download href="${assets+chartFile}">Download sources · CSV ↓</a></div>
  <div class="ev-index">${[['Cases with one source',cases.filter(c=>c.sources.length===1)],['Cases with conflicting latest reports',cases.filter(c=>c.status.tie)]].map(([label,rows])=>rows.length?`<details><summary>${label} (${rows.length})</summary><ul>${rows.map(c=>`<li><a href="${caseURL(c)}#evidence-chart">${esc(c.organisations.map(o=>o.name).join(' / '))} · ${esc(unique(c.robots.map(r=>r.model||r.manufacturer||'Model unknown')).join(' / '))} · ${esc(c.countries.join(' / ')||'Location undisclosed')}</a></li>`).join('')}</ul></details>`:'').join('')}</div>
  ${known.length?`<div class="ev-focus" id="unitree"><span class="ev-label">Field guide · ${reviewed}</span>
  <h3>Unitree in the field</h3><p>${same===known.length?'All '+known.length:same+' of '+known.length} cases describe pilots or tests. Explore each task, the evidence and what a buyer still needs to measure.</p>
  <div class="ev-tiles">${known.map(({c,study:s})=>`<a href="${caseURL(c)}#evidence-chart"><b>${esc(s.org)} ↗</b><span>${esc(s.task)}</span><small>${esc(s.model)} · ${plural(c.sources.length,'source')}</small></a>`).join('')}</div>
  <div class="ev-end"><p>Each site keeps its own record. The two German teams trained in parallel. The guide excludes quadrupeds and unassigned orders.</p><a href="${assets+dataFile}" download>Field guide · JSON ↓</a></div></div>`:''}
  ${pilotList}${fieldIndex}${tasks}</section>`;
}

const extra = {
  trials:{measure:'Parts packed as a percentage of parts received',scale:[85,100],reference_pct:99,
    runs:runs.map((r,i)=>({trial:i+1,visit:r.visit,minutes:r.min,packed:r.packed??null,received:r.parts??null,percent:+r.rate.toFixed(1),exact_95_pct:r.ci??null})),
    assumption:'Two-sided exact binomial intervals assume independent trials at a stable probability. Batch and temperature effects can violate this assumption.'},
  range:{measure:'Share of eggs laid outside the nest in some cage-free settings',unit:'percent of all eggs',low:2,high:15,meaning:'Workload context only'},
  reach:{measure:'Social media views claimed by Series',views:1000000,window_hours:24,meaning:'Campaign reach only'}
};
function interval(r){
  const x=v=>((v-85)*100/15).toFixed(3)+'%';
  return `<svg aria-hidden="true" focusable="false">
    ${[85,90,95,100].map(v=>`<line stroke="#43474b" x1="${x(v)}" x2="${x(v)}" y2="100%"/>`).join('')}
    <line stroke="#ffba5e" x1="${x(99)}" x2="${x(99)}" y2="100%" stroke-dasharray="3 2"/>
${r.ci?`<g stroke="#eae6dd" stroke-width="1.7"><line x1="${x(r.ci[0])}" x2="${x(r.ci[1])}" y1="50%" y2="50%"/>${r.ci.map(v=>`<line x1="${x(v)}" x2="${x(v)}" y1="30%" y2="70%"/>`).join('')}</g>`:''}
    ${dot(x(r.rate),'50%',4.5,r.ci?'fill':'open')}</svg>`;
}
function runChart(){
  return `<figure class="ev-runs"><figcaption>Parts packed across five separate trials</figcaption>
  <div class="ev-ruler"><span>Visit · min</span><div><span>85%</span><span>90%</span><span>95%</span><span>100%</span></div><span>Packed</span></div>
  ${runs.map(r=>`<div class="ev-run"><span>${r.visit} · ${r.min}</span>${interval(r)}<b>${r.rate.toFixed(1)}%</b>
  <small>${r.ci?`${r.packed} of ${r.parts} · 95% CI ${r.ci[0].toFixed(2)}–${r.ci[1].toFixed(2)}%`:'Counts unavailable'}</small></div>`).join('')}
  <p>Two runs exceeded the dashed 99% target. All three exact 95% intervals extend below 99%. Open circles lack counts. Each line shows one trial, with no pooling across setups.</p>
  <div class="ev-tools"><a href="${casePaths.en}#nv-3">Compare targets ↗</a><a href="${casePaths.es}" lang="es">Informe en español ↗</a><a href="/assets/novares-sesena/novares-g1-d.csv" download>Trial CSV ↓</a></div></figure>`;
}
function contextChart(s,slug) {
  if(s.kind==='trials')return runChart();
  if(s.kind==='range')return `<figure class="ev-range"><figcaption>Floor eggs as a share of all eggs laid</figcaption><strong>2% to 15%</strong>
  ${svg('0 0 500 21','<rect class="ev-base" x="0" y="6" width="500" height="9"/><rect class="ev-fill" x="10" y="6" width="65" height="9"/><path stroke="#ffba5e" d="M10 1V20M75 1V20"/>')}
  <div class="ev-scale"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div><p>NC State’s range for some farms. Howl’s recovery rate remains unknown.</p></figure>`;
  if(s.kind==='reach')return `<figure class="ev-reach"><figcaption>What Series counted in the first 24 hours</figcaption><strong>1 million views</strong><p>Reported social media views · unique viewers and completed robot interactions unknown</p></figure>`;
  if(s.kind==='pair'){
    const other=Object.entries(studies).find(([id,x])=>x.kind==='pair'&&id!==slug);
    return `<figure class="ev-pair"><figcaption>One training task at two sites</figcaption><div><span><b>IDA</b>Griesheim</span><strong>Parcel sorting</strong><span><b>Heinz</b>Löhne</span></div><a href="/deployments/${other[0]}/#evidence-chart">Compare with ${esc(other[1].org)} ↗</a></figure>`;
  }
  return '';
}
function fieldStudy(c,s){
  return `<div class="ev-study"><span class="ev-label">${esc(s.tag)} · ${esc(s.model)}</span><h2>${esc(s.question)}</h2>
    <p class="ev-intro">${esc(s.lead)}</p>
${contextChart(s,c.slug)}
    <ol class="ev-flow">${s.steps.map(([action,detail],i)=>`<li><small>0${i+1} / ${esc(action)}</small><b>${esc(detail)}</b></li>`).join('')}</ol>
    <p>${esc(s.limit)}</p>
    <div class="ev-ask"><div><span class="ev-label">What to measure next</span><p>${esc(s.next)}</p></div><div><span class="ev-label">Safety review</span><p>${esc(s.safety)}</p></div></div>
    <div class="ev-tools"><span>Reviewed ${reviewed}</span>${s.refs.map(x=>`<a href="${safeURL(x.url)}">${esc(x.label)} ↗</a>`).join('')}<a href="${base}#unitree">All Unitree charts ↗</a></div>
  </div>`;
}
export function evidenceChart(c) {
  const rows=documentRows(c), s=studies[c.slug];
  if(!rows.length)return '';
  const max=Math.max(...rows.map(r=>r.count),1);
  const n=rows.length;
  const question=c.status.tie?'What do the conflicting reports cover?':n===1?'What does the single source cover?':'Who reported what, and when?';
  return `<section class="ev-case" id="evidence-chart" aria-label="Deployment evidence">${s?fieldStudy(c,s):fieldStudyBySlug(c.slug)||pilotStudy(c.slug)||taskDiagram(c.slug)}
  <figure class="ev-sources">
    <figcaption><span class="ev-label">Source history · ${plural(n,'document')} · ${plural(c.records,'record')}</span><strong>${question}</strong></figcaption>
    <div class="ev-doc-head"><span>Publication</span><span>Source and reported stage</span><span>Records</span></div>
    ${rows.map(r=>`<div class="ev-doc"><div>${esc(r.dates.join(' · '))}</div><div>${r.url?`<a href="${safeURL(r.url)}">${esc(r.publisher)} ↗</a>`:esc(r.publisher)}<span>${esc(r.roles.join(' / '))} · ${esc(r.states.join(' / '))}</span></div><div>${bar(r.count,max)}<b>${r.count}</b></div></div>`).join('')}
    <p>Bar length shows records per source, from zero to ${max} in this case. One document can support several records. A publication date does not establish a start date or time in service.</p>
${c.status.tie?(fieldNotes[c.slug]?'<p>The latest catalogue records carry different stages. See the field review above for the scope of each claim.</p>':'<p>The latest sources differ. Check the original accounts before assigning a stage.</p>'):''}
    <div class="ev-tools"><a href="${base}#evidence">All humanoid cases ↗</a><a href="${assets+chartFile}" download>Source data for all cases · CSV ↓</a></div>
  </figure></section>`;
}
const csvCell = value => {
  const text=String(value??'');
  return '"'+(/^\s*[=+@-]/.test(text)?"'":'')+text.replaceAll('"','""')+'"';
};
export function graphicFiles(cases, snapshot) {
  const csv=[['case_url','case_stage_group','publication_dates','publisher','source_url','reported_by','reported_stage','records_from_source','catalogue_snapshot']];
  const items=[];
  for(const c of cases){
    const records=documentRows(c);
    if(sum(records.map(r=>r.count))!==c.records)throw Error('Source record count mismatch in '+c.slug);
    const url='https://whyhumanoid.com'+caseURL(c);
    for(const r of records)csv.push([url,statusName[phase(c)],r.dates.join(' | '),r.publisher,r.url,r.roles.join(' | '),r.states.join(' | '),r.count,snapshot]);
    const d=studies[c.slug];
    if(d)items.push({url:url+'#evidence-chart',...d,figure:extra[d.kind]??null});
  }
  return new Map([...taskFiles(cases,snapshot),[pilotFile,pilotData(cases)],[fieldFile,reviewFile(cases)], [assets.slice(1)+chartFile,csv.map(row=>row.map(csvCell).join(',')).join('\n')+'\n'],
    [assets.slice(1)+dataFile,JSON.stringify({reviewed,scope:'Editorial case notes from public sources. Research questions and safety checks are proposed by whyhumanoid.',items},null,2)+'\n']]);
}
