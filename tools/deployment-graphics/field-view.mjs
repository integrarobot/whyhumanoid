// Public, source-linked explainers. Only the public case slug crosses the catalogue boundary.
import { fieldNotes, reviewedOn } from './field-notes.mjs';

const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const number = n => n.toLocaleString('en-US');
const path = slug => '/deployments/'+slug+'/#evidence-chart';
const index = '/deployments/humanoids/#field-reviews';
export const fieldFile = 'assets/deployment-graphics/case-studies.json';
const source = (n,refs)=>{
  const ref = refs[n-1];
  if (!ref || !/^https:\/\//.test(ref.url)) throw Error('Missing public reference '+n);
  return `<a class="fr-cite" aria-label="Source ${n}, ${esc(ref.label)}" href="${esc(ref.url)}">[${n}]</a>`;
};
const fill = (v,max,kind='') => {
  if(!(max>0 && v>=0 && v<=max))throw Error('Value outside bar scale');
  return `<svg class="fr-bar ${kind}" aria-hidden="true" focusable="false" width="100%" height="13" viewBox="0 0 100 10" preserveAspectRatio="none"><rect class="ev-base" width="100" height="10"/><rect class="ev-fill" width="${100*v/max}" height="10"/></svg>`;
};

// A displayed percentage describes a band after rounding. Keep lower/upper ties
// explicit and use integer comparisons, avoiding floating point boundary errors.
export function possibleFailures({tasks,reported,decimals}){
  const scale=10**decimals, pct=Math.round(reported*scale);
  if(!Number.isSafeInteger(tasks)||tasks<1||!Number.isSafeInteger(tasks*scale*201)||pct<0||pct>100*scale)
    throw Error('Invalid rounding inputs');
  const low=Math.max(0, Math.floor(tasks*(200*scale-2*pct-1)/(200*scale))+1);
  const high=Math.min(tasks,Math.floor(tasks*(200*scale-2*pct+1)/(200*scale)));
  if(low>high)throw Error('No integer count can give this rounded percentage');
  return {low,high};
}
function sequence(c,refs){
  return `<ol class="fr-sequence">${c.steps.map(([date,label,text,ref,style])=>
    `<li${style==='open'?' class="fr-open"':''}><span>${esc(date)}</span><b>${esc(label)}</b><p>${esc(text)} ${source(ref,refs)}</p></li>`).join('')}</ol>`;
}
function milestones(c,refs){
  const max=Math.max(...c.rows.map(r=>r[1]));
  return `<div class="fr-milestones">${c.rows.map(([date,n,bots,ref])=>
    `<div class="fr-mark"><div><b>&gt;${number(n)}</b><span>${esc(date)} · ${bots} robots ${source(ref,refs)}</span></div>${fill(n,max)}</div>`).join('')}</div>`;
}
function routes(c,refs){
  return c.rows.map(([label,first,second,third,ref])=>
    `<div class="fr-route"><strong>${esc(label)} ${source(ref,refs)}</strong><ol>${[first,second,third].map(v=>`<li>${esc(v)}</li>`).join('')}</ol></div>`).join('');
}
function matrix(c,refs){
  return `<table class="fr-matrix"><thead><tr><th scope="col">Office task ${source(c.source,refs)}</th>${c.rows.map(r=>`<th scope="col">${esc(r[0])}</th>`).join('')}</tr></thead>
  <tbody>${c.columns.map((task,i)=>`<tr><th scope="row">${esc(task)}</th>${c.rows.map(r=>
    `<td><span class="fr-tick" role="img" aria-label="${r[i+1]?'Reported':'Unspecified'}">${r[i+1]?'●':'–'}</span></td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function fleet(c,refs){
  return `<div class="fr-fleet">${c.groups.map(([n,label])=>
    `<div><span class="fr-dots" aria-hidden="true">${'<i></i>'.repeat(n)}</span><strong>${n} ${esc(label)}</strong></div>`).join('')}</div>
    <div class="fr-numbers">${c.counts.map(([n,label])=>`<div><b>&gt;${number(n)}</b><span>${esc(label)} ${source(c.source,refs)}</span></div>`).join('')}</div>`;
}
function rounding(c,refs){
  const {low,high}=possibleFailures(c);
  const marks=Array.from({length:high+3},(_,n)=>`<span class="${n>=low&&n<=high?'fr-possible':'fr-outside'}">${n}</span>`);
  return `<div class="fr-numbers"><div><b>${number(c.tasks)}</b><span>production tasks ${source(c.source,refs)}</span></div><div><b>${number(c.output)}</b><span>units of line output ${source(c.source,refs)}</span></div></div>
    <div class="fr-calc"><strong>Can a rounded ${c.reported}% tell us how many tasks failed?</strong>
    <p>Only conditionally. If all ${number(c.tasks)} tasks were the denominator and the percentage was rounded to the nearest hundredth, <b>${low} to ${high} failures</b> would fit. The actual count is unknown.</p>
    <div class="fr-marks" aria-hidden="true">${marks.join('')}</div><small>Possible failed-task counts under those assumptions are highlighted.</small>
    <details><summary>Check the rounding</summary><p>Divide successful tasks by total tasks. With ${low-1} failures the result rounds to ${(100*(1-(low-1)/c.tasks)).toFixed(c.decimals)}%. With ${high+1} it rounds to ${(100*(1-(high+1)/c.tasks)).toFixed(c.decimals)}%. AGIBOT does not specify the rounding rule or which attempts were eligible.</p></details></div>`;
}
function windowChart(c,refs){
  const x=c.threshold/c.limit*100;
  return `<div class="fr-numbers"><div><b>${c.threshold}+ s</b><span>reported inspection ${source(c.source,refs)}</span></div><div><b>${c.limit} s</b><span>station allowance ${source(c.source,refs)}</span></div></div>
  <svg class="fr-time" aria-hidden="true" focusable="false" width="100%" height="50">
    <rect class="ev-base" y="7" height="10" width="100%"/><rect class="ev-fill" y="7" height="10" width="${x}%"/>
    <line x1="${x}%" x2="${x+7}%" y1="12" y2="12" stroke="var(--amber)" stroke-dasharray="4 4" stroke-width="2"/>
    <circle cx="${x}%" cy="12" r="6" fill="var(--ink-0)" stroke="var(--amber)" stroke-width="2"/>
    <line x1="100%" x2="100%" y1="2" y2="22" stroke="currentColor" stroke-width="2"/>
    <text y="44">0 s</text><text x="${x}%" y="44" text-anchor="middle">${c.threshold} s</text>
    <text x="100%" y="44" text-anchor="end">${c.limit} s</text></svg>`;
}
function sensitivity(c,refs){
  const hours=m=>Math.round(c.tasks*m/60);
  const max=hours(Math.max(...c.scenarios));
  return `<div class="fr-calc"><strong>${number(c.tasks)} tasks × ${c.minutes} min ÷ 60 ≈ ${number(hours(c.minutes))} hours ${source(c.source,refs)}</strong>
  <p>How the estimate changes with minutes saved per task</p>
  ${c.scenarios.map(m=>`<div class="fr-scenario"><span>${m} min</span>${fill(hours(m),max,m===c.minutes?'':'fr-hypothesis')}<b>${number(hours(m))} h</b></div>`).join('')}
  <small>Amber marks the published assumption. Grey bars are illustrative calculations. All three start at zero.</small></div>`;
}
const plots={sequence,milestones,routes,matrix,fleet,rounding,window:windowChart,sensitivity};

export function fieldStudy(slug){
  const s=fieldNotes[slug];
  if(!s)return '';
  const c=s.chart;
  return `<div class="ev-study fr-study">
    <span class="ev-label">Field review · ${esc(s.tag)}</span>
    <h2>${esc(s.title)}</h2>
    <div class="fr-sub">${esc(s.model)} · ${esc(s.site)}</div>
    <p class="ev-intro">${esc(s.lead)}</p>
    <figure class="fr-chart"><figcaption>${esc(c.caption)}</figcaption>${plots[c.type](c,s.refs)}
    <p class="fr-note">${esc(c.note)}</p></figure>
    <p class="fr-reading">${esc(s.reading)}</p>
    <div class="ev-ask"><div><span class="ev-label">What to measure next</span><p>${esc(s.next)}</p></div><div><span class="ev-label">Safety review</span><p>${esc(s.safety)}</p></div></div>
    <div class="fr-bibliography"><span class="ev-label">Editorial sources · ${reviewedOn}</span>
    <ol>${s.refs.map((r,i)=>{
      if(!/^https:\/\//.test(r.url))throw Error('Editorial sources require HTTPS');
      return `<li><a href="${esc(r.url)}">[${i+1}] ${esc(r.label)} ↗</a></li>`;
    }).join('')}</ol>
    <small>This review draws on the publications above. The catalogue history below counts only the documents attached to the original records.</small></div>
    <div class="ev-tools">${s.related?`<a href="/deployments/${esc(s.related[0])}/">${esc(s.related[1])} ↗</a>`:''}<a href="${index}">Browse the field reviews ↗</a><a href="/${fieldFile}" download>Review data · JSON ↓</a></div>
  </div>`;
}

const existing=cases=>{
  const publicSlugs=new Set(cases.map(c=>c.slug));
  return Object.entries(fieldNotes).filter(([slug])=>publicSlugs.has(slug));
};
export function reviewIndex(cases){
  const list=existing(cases);
  if(!list.length)return '';
  const groups=[['stage','Why the stages differ'],['operation','What the operating figures cover']];
  return `<div class="ev-focus fr-index" id="field-reviews"><span class="ev-label">Field reviews · ${reviewedOn}</span>
   <h3>What happened at each site?</h3>
   <p>Separate a trial from a rollout and a site count from a fleet total. These dated reviews keep the original catalogue entries visible.</p>
   <div class="fr-columns">${groups.map(([group,title])=>{
     const items=list.filter(([,v])=>v.group===group);
     if(!items.length)return '';
     return `<div><h4>${title}</h4>${items.map(([slug,v])=>`<a href="${path(slug)}"><b>${esc(v.org)} ↗</b><span>${esc(v.short)}</span></a>`).join('')}</div>`;
   }).join('')}</div>
   <div class="ev-tools"><a href="/${fieldFile}" download>Download the reviews · JSON ↓</a><a href="#cases">Browse all cases ↓</a></div></div>`;
}
export function reviewFile(cases){
  const items=existing(cases).map(([slug,v])=>({url:'https://whyhumanoid.com'+path(slug),...v}));
  return JSON.stringify({reviewed:reviewedOn,scope:'Selected public reports interpreted by whyhumanoid. Safety checks and questions are proposals. Review groups refer to the selection date.',
    guide:{sources:'Reference numbers start at 1 in the refs array of each review.',sequence:'Date, label, explanation, reference, optional open marker.',routes:'Route name, three actions, reference.',matrix:'Model followed by reported actions in column order. False means unspecified.',milestones:'Date, exclusive lower bound on cumulative deliveries, fleet size, reference.',fleet:'Groups are counts and labels. Counts are exclusive lower bounds and labels.',rounding:'Illustration only. Task denominator and rounding method are assumptions.',sensitivity:'Minutes per task are illustrative except for the reported assumption.',window:'The threshold is a lower bound in seconds, not an exact measurement.'},items},null,2)+'\n';
}

export { esc, source, fill };
