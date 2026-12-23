// Reviewed editorial evidence, keyed by the public case slug. An empty side means
// the cited documents do not establish it. Never score a case from its stage.
import { readFileSync } from 'node:fs';
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const outcomesFile = 'assets/deployment-graphics/outcomes.json';
const labels = {
  above:'Above target', below:'Below target', met:'Target met in testing', pending:'Awaiting results',
  open:'No comparable result', progress:'Progress to date', partial:'Reported shortfall',
  evidence:'No stated benchmark', baseline:'Reference comparison', milestone:'Milestone reported'
};
export function validate(data) {
  const valid = s => typeof s === 'string' && s.trim().length > 0;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.reviewed)) throw Error('Missing outcome review date');
  for (const [slug, item] of Object.entries(data.cases)) {
    const {target,result,kind,assessment,cause} = item;
    const require = ok => { if (!ok) throw Error('Invalid outcome review for '+slug); };
    require(/^[a-z0-9][a-z0-9-]*$/.test(slug) && Object.hasOwn(labels,kind));
    require(Array.isArray(target) && Array.isArray(result) && target.length+result.length);
    require(typeof cause==='string' && typeof assessment==='string');
    require((!target.length) === ['baseline','evidence'].includes(kind));
    require((!result.length) === (kind==='pending'));
    require(kind==='evidence' || valid(assessment));
    for (const r of [...target,...result]) {
      require(valid(r.text) && valid(r.publisher) && (r.date===null || valid(r.date)));
      const url = new URL(r.url);
      require(/^https?:$/.test(url.protocol) && !url.username && !url.password);
    }
  }
  return data;
}
const data=validate(JSON.parse(readFileSync(new URL('./outcomes.json',import.meta.url))));
export const reviews=data.cases;
export function exportOutcomes(cases) {
  const items = Object.create(null);
  for(const {slug} of cases) if(Object.hasOwn(reviews,slug)) {
    const item=reviews[slug];
    items[slug]={...item,label:labels[item.kind]};
  }
  return JSON.stringify({reviewed:data.reviewed,guide:'Keys are case slugs under /deployments/. Dates on citations are publication dates. An empty list means no target or result established here. An empty cause means no explanation attributed. A baseline is not a target. Plans do not establish operation.',cases:items})+'\n';
}
function citations(list) {
  return list.map(r=>`<p>${esc(r.text)} <a class="oc-ref" href="${esc(r.url)}">${esc(r.publisher)}${r.date?' · '+esc(r.date):' · undated'} ↗</a></p>`).join('');
}
export function outcomeSection(slug) {
  if(!Object.hasOwn(reviews,slug)) return '';
  const {kind,target,result,assessment,cause}=reviews[slug];
  const paired=target.length>0 && result.length>0;
  const title=paired?'Target and reported result':target.length?'Announced objective':'Reported evidence';
  return `<section class="oc" id="outcomes" aria-labelledby="oc-heading" data-outcome="${kind}">
<div class="oc-head"><h2 id="oc-heading">${title}</h2><span>${labels[kind]}</span></div>
<div class="oc-grid${paired?' oc-pair':''}">
${target.length?`<div>${paired?'<h3>Objective</h3>':''}${citations(target)}</div>`:''}
${result.length?`<div>${paired?'<h3>Reported evidence</h3>':''}${citations(result)}</div>`:''}
</div>
${assessment?`<div class="oc-reading"><h3>${kind==='pending'?'Still to verify':kind==='evidence'?'Scope':'What the comparison shows'}</h3><p>${esc(assessment)}</p></div>`:''}
${cause?`<div class="oc-cause"><h3>Reported explanation</h3><p>${esc(cause)}</p></div>`:''}
<p class="oc-date">Reviewed ${data.reviewed} · Source dates refer to publication.${['above','met','below','partial','progress'].includes(kind)&&!cause?' The sources do not establish a cause.':''}</p>
</section>`;
}
