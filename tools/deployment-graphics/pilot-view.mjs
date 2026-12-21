// Hand-authored studies. Public cases select routes, never the values plotted on them.
import { pilots, pilotDate } from './pilot-notes.mjs';
import { esc, source, fill } from './field-view.mjs';

export const pilotFile = 'assets/deployment-graphics/pilots.json';
const hub = '/deployments/humanoids/#pilot-reviews';
const path = slug => '/deployments/'+slug+'/#evidence-chart';
const themes = {
  task:'Tasks and handoffs',
  rate:'Rates and timing',
  scale:'Trial size and workload',
  claim:'Claims still to verify',
};
const measures = {
  task:'A task result at one site',
  context:'Only a broader or partial result',
  other:'No output or performance figure plotted',
};
const definition='We count a task if a source gives completed work, cycle time, pace or accuracy for the robot or same-model fleet doing that job at one site. Sales, shared results across sites or robot types, other operations and timings for a single substep count as context. Targets, equipment specifications, attendance and trial size alone do not qualify.';
const descriptions = {
  flow:'Steps in the reported process. Arrows indicate the order of work.',
  timeline:'Events in order. Spacing does not represent elapsed time.',
  lanes:'Read each row separately. These accounts can cover different tasks, versions or settings.',
  figures:'Each figure has its own unit and scope.',
  threshold:'A target states what the team wants to achieve. An unreported result has no numeric value here.',
  bars:'Bars start at zero and use a common unit.',
  percent:'Each percentage uses a 0–100% scale. The rows are separate measures.',
};
const visible = cases => {
  const routes=new Set(cases.map(c=>c.slug));
  return Object.entries(pilots).filter(([slug])=>routes.has(slug));
};
function robotTest(c,refs){
  const {tested,passed,totalTasks,source:ref}=c.robotTest;
  if(!Number.isInteger(tested)||!Number.isInteger(passed)||passed<0||tested<passed||
    c.rows.reduce((n,r)=>n+r.amount,0)!==totalTasks)throw Error('Pilot totals do not reconcile');
  return `<div class="pt-counts"><div><b>${totalTasks.toLocaleString('en-US')}</b> tasks completed</div>
    <div><span class="pt-units" aria-hidden="true">${Array.from({length:tested},(_,i)=>i<passed?'<i class="pt-pass"></i>':'<i></i>').join('')}</span>
    <strong>${passed} of ${tested} robots</strong> passed the assessment ${source(ref,refs)}</div></div>`;
}
function bars(c,refs){
  const percent=c.type==='percent';
  const max=percent?100:Math.max(...c.rows.map(r=>r.amount));
  const subtitle=percent?'100%':max;
  return `${c.robotTest?robotTest(c,refs):''}<div class="pt-bars">
    <div class="pt-axis" aria-hidden="true"><span>0</span><span>${subtitle}</span></div>
    ${c.rows.map(r=>{
      const hasBar=Number.isFinite(r.amount);
      if(!hasBar&&!percent)throw Error('Bar missing a count');
      return `<div class="pt-bar${hasBar?'':' pt-context'}">
        <div><strong>${esc(r.label)} ${source(r.ref,refs)}</strong><b>${esc(r.value)}</b></div>
        ${hasBar?fill(r.amount,max,r.variant==='target'?'pt-target':''):''}<p>${esc(r.detail)}</p></div>`;
    }).join('')}</div>`;
}
function series(c,refs){
  const flow=c.type==='flow',timeline=c.type==='timeline';
  const cls=flow||timeline?'fr-sequence pt-'+c.type:'pt-grid pt-'+c.type;
  return `<ol class="${cls}">${c.rows.map((r,i)=>{
    const flag=r.variant;
    if(flag&&!['plan','target','gap'].includes(flag))throw Error('Unknown pilot row annotation');
    const icon=flow?`<i aria-hidden="true">${i+1}</i>`:'';
    return `<li${flag?' class="pt-'+flag+'"':''}><span>${icon}${esc(r.value)}</span><b>${esc(r.label)}</b>
      <p>${esc(r.detail)} ${source(r.ref,refs)}</p></li>`;
  }).join('')}</ol>`;
}
export function pilotStudy(slug){
  const s=pilots[slug];
  if(!s)return '';
  const c=s.chart;
  if(!Object.hasOwn(descriptions,c.type)||!Object.hasOwn(themes,s.group))throw Error('Unknown pilot chart for '+slug);
  const plot=['bars','percent'].includes(c.type)?bars:series;
  const links=s.refs.map((r,i)=>{
    const url=new URL(r.url);
    if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid public pilot reference');
    return `<li><a href="${esc(r.url)}">[${i+1}] ${esc(r.label)} ↗</a></li>`;
  });
  return `<div class="ev-study fr-study pt-study">
    <span class="ev-label">Pilot review · ${themes[s.group]}</span>
    <h2>${esc(s.title)}</h2>
    <div class="fr-sub">${esc(s.org)} · ${esc(s.site)}</div>
    <figure class="fr-chart"><figcaption>${esc(c.caption)}</figcaption>
      ${plot(c,s.refs)}
      <p class="fr-note">${descriptions[c.type]}</p>
      <div class="pt-question"><span class="ev-label">Still to establish</span><strong>${esc(s.gap)}</strong></div>
    </figure>
    <p class="fr-reading">${esc(s.limit)}</p>
    <div class="ev-ask"><div><span class="ev-label">What to measure next</span><p>${esc(s.next)}</p></div>
      <div><span class="ev-label">Safety review</span><p>${esc(s.safety)}</p></div></div>
    <div class="fr-bibliography"><span class="ev-label">Editorial sources · ${pilotDate}</span>
      <ol>${links.join('')}</ol>
      <small>These publications may share a source. The checks above are proposals from whyhumanoid. The history below counts only the original catalogue documents.</small></div>
    <div class="ev-tools">${(s.related||[]).map(([other,title])=>`<a href="${path(other)}">Compare · ${esc(title)} ↗</a>`).join('')}
      <a href="${hub}">Explore all pilot reviews ↗</a><a href="/${pilotFile}" download>Pilot data · JSON ↓</a></div>
  </div>`;
}
function coverage(list){
  const sections=Object.entries(measures).map(([kind,label])=>{
    const rows=list.filter(([,s])=>s.measure.kind===kind);
    const links=kind==='other'?'':`<ol>${rows.map(([slug,s])=>{
      const r=s.chart.rows[s.measure.exampleRow-1];
      if(!r||!/[0-9]/.test(r.value)||r.variant)throw Error('Missing reported example for '+slug);
      return `<li><a href="${path(slug)}">${esc(s.org)} · ${esc(s.short)} ↗</a><span>${esc(r.value)} · ${esc(s.measure.scope||r.label)}</span></li>`;
    }).join('')}</ol>`;
    return {kind,label,n:rows.length,links};
  });
  return `<figure class="pt-reporting"><figcaption>How many reviews quantify the robot’s work at one site?</figcaption>
    <div class="pt-strip" aria-hidden="true">${sections.map(s=>`<div class="pt-${s.kind}">${'<i></i>'.repeat(s.n)}</div>`).join('')}</div>
    <div class="pt-legend">${sections.map(s=>`<div class="pt-${s.kind}"><b>${s.n}</b><span>${s.label}</span></div>`).join('')}</div>
    <p>Each mark represents one review. The same programme can appear in more than one review. The count measures reporting coverage. Robot success rates require separate tests.</p>
    <details><summary>How we counted · see the figures</summary><p>${definition}</p>${sections.filter(s=>s.links&&s.n).map(s=>`<h4>${s.label}</h4>${s.links}`).join('')}</details>
  </figure>`;
}
export function pilotIndex(cases){
  const list=visible(cases);
  if(!list.length)return '';
  const blocks=Object.entries(themes).map(([key,title])=>{
    const rows=list.filter(([,s])=>s.group===key);
    if(!rows.length)return '';
    return `<details><summary><span>${title}</span>${fill(rows.length,list.length)}<b>${rows.length}</b></summary>
      <div class="pt-list">${rows.map(([slug,s])=>`<a href="${path(slug)}"><b>${esc(s.org)} ↗</b>
        <span>${esc(s.short)}</span><small>${esc(s.title)}</small></a>`).join('')}</div></details>`;
  }).join('');
  return `<div class="ev-focus pt-index" id="pilot-reviews"><span class="ev-label">Pilot reviews · ${pilotDate}</span>
    <h3>What did these ${list.length} trials show?</h3>
    ${coverage(list)}
    <p>Open a row to explore the trials by question. Each bar shows a share of the ${list.length} reviews.</p>
    <div class="pt-groups">${blocks}</div>
    <div class="ev-tools"><a href="/${pilotFile}" download>Download the pilot reviews · JSON ↓</a><a href="#cases">Browse all cases ↓</a></div></div>`;
}
export function pilotData(cases){
  const entries=visible(cases);
  const available=new Set(entries.map(([slug])=>slug));
  const items=entries.map(([slug,{related,...study}])=>({
    url:'https://whyhumanoid.com'+path(slug),...study,
    related:(related||[]).filter(([other])=>available.has(other)).map(([other,label])=>({url:'https://whyhumanoid.com'+path(other),label})),
  }));
  return JSON.stringify({reviewed:pilotDate,scope:'Editorial reading of public reports selected as pilots or tests. The questions, measurements to request and safety checks are proposals. Review groups are independent of later catalogue status changes.',
    guide:{themes,descriptions,measures,definition,exampleRow:'One representative row per review, starting at 1. Count reviews, never sum results across sites.',ref:'One-based reference to the source in the same item. Additional references give context.',
      value:'Preserve the displayed unit and qualifiers. Only amount is drawn to scale. A missing amount is never zero.',
      variant:'Targets and plans refer to future or desired performance. A gap is an unspecified result.'},items},null,2)+'\n';
}
