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
    if (item.research !== undefined) {
      const note = item.research;
      require(note && Object.keys(note).sort().join(',') === 'calculation,check,question,title,topic');
      require([note.topic, note.title, note.question, note.check].every(valid));
      require(typeof note.calculation === 'string' && note.question.endsWith('?'));
    }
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
  return JSON.stringify({reviewed:data.reviewed,guide:'Keys are case slugs under /deployments/. Dates on citations are publication dates. An empty list means no target or result established here. An empty cause means no explanation attributed. A baseline is not a target. Plans do not establish operation. Optional research notes pair a question with the evidence needed to answer it. Calculations are editorial examples, never measured results.',cases:items})+'\n';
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
${researchBlock(reviews[slug].research)}<p class="oc-date">Reviewed ${data.reviewed} · Source dates refer to publication.${['above','met','below','partial','progress'].includes(kind)&&!cause?' The sources do not establish a cause.':''}</p>
</section>`;
}

function researchBlock(note) {
  if (!note) return '';
  return `<div class="oc-reading" id="research">
${note.calculation ? `<h3>whyhumanoid calculation</h3><p>${esc(note.calculation)}</p></div><div class="oc-reading">` : ''}
<h3>What would change our assessment?</h3>
<p><strong>${esc(note.question)}</strong></p><p>${esc(note.check)}</p>
<a class="oc-ref" href="/deployments/#research-notes">Browse research notes →</a></div>`;
}

export function researchDirectory(cases) {
  const notes = cases.filter(c => Object.hasOwn(reviews, c.slug) && reviews[c.slug].research)
    .map(c => ({ slug: c.slug, ...reviews[c.slug].research }))
    .sort((a,b) => a.title.localeCompare(b.title, 'en'));
  if (!notes.length) return '';
  const groups = [...new Set(notes.map(n => n.topic))].sort();
  const example = cases.some(c => c.slug === 'dyna-din-tai-fung-2026');
  return `<section class="rn" id="research-notes" aria-labelledby="rn-heading">
<h2 id="rn-heading">What would change our assessment?</h2>
<p>Explore ${notes.length} deployments by the question that matters most for the next decision. Each case links the stated objective to the available evidence and explains what we would check next. We distinguish supplier claims from operator accounts. A purchase order establishes a commitment. The buyer’s costs and results determine whether it paid off.</p>
<p>${notes.filter(n => n.calculation).length} cases include a calculation by whyhumanoid. These examples show how a conclusion depends on its assumptions. They are separate from reported results.</p>
<div class="rn-groups">${groups.map(topic => {
    const group = notes.filter(n => n.topic === topic);
    return `<details><summary>${esc(topic)} · ${group.length}</summary><ul>${group.map(n =>
      `<li><a href="/deployments/${esc(n.slug)}/#outcomes">${esc(n.title)}${n.calculation ? ' · Calculation' : ''}</a><br>${esc(n.question)}</li>`).join('')}</ul></details>`;
  }).join('')}</div>
${example ? `<div class="rn-demo" id="folding-example">
<h3>Can Dyna still deliver 1,500 napkins if each fold takes longer?</h3>
<p><a href="/deployments/dyna-din-tai-fung-2026/#outcomes">Dyna reports</a> 95 folds per hour with 93% accepted. Din Tai Fung needs 1,500 usable napkins per robot in 18 hours, according to Dyna. The supplier also describes a worn gripper that caused retries at one site.</p>
<p>At that quality level the implied average is 3,600 ÷ 95 ≈ 37.89 seconds per fold. The limit is 18 × 3,600 × 0.93 ÷ 1,500 ≈ 40.18 seconds. That leaves about 2.28 seconds of extra time per fold before output falls below the target.</p>
<div id="rn-model" hidden>
<label for="rn-delay">Extra seconds per fold <output id="rn-seconds" for="rn-delay"></output></label>
<input id="rn-delay" type="range" min="0" max="8" step="0.1" value="0">
<label for="rn-quality">Folds passing inspection <output id="rn-pct" for="rn-quality"></output></label>
<input id="rn-quality" type="range" min="80" max="100" step="0.5" value="93">
<p aria-live="polite" id="rn-result"></p>
<button type="button" id="rn-try">Set delay to 3 seconds</button> <button type="button" id="rn-reset">Reset</button>
</div>
<p>We assume a steady pace across the shift. Count only delays outside the reported rate. The actual slowdown from wear and the share of shifts reaching the target remain unknown. <a href="https://www.dyna.co/research/scaling-customer-deployments">Read Dyna’s account ↗</a></p></div>` : ''}
</section>`;
}
