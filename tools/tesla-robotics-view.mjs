import { readFileSync } from 'node:fs';
const ROOT = new URL('../', import.meta.url);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const https = u => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password && !/^(docs|drive)\.google\.com$/.test(x.hostname); } catch { return false; } };
const date = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v+'T00:00:00Z').toISOString().slice(0,10) === v;
export const teslaCompany = c => c.path === '/companies/tesla/';
const ICONS = {
 capture:'<rect x="3" y="9" width="26" height="19" rx="4"/><path d="m9 9 2-5h10l2 5"/><circle cx="16" cy="18.5" r="5.5"/>',
 models:'<circle cx="16" cy="6" r="3"/><circle cx="7" cy="16" r="3"/><circle cx="25" cy="16" r="3"/><circle cx="16" cy="26" r="3"/><path d="m14 8-5 5m9-5 5 5M9 19l5 5m9-5-5 5M10 16h12"/>',
 robot:'<rect x="6" y="9" width="20" height="16" rx="5"/><path d="M16 9V5m-4 0h8M3 15v5m26-5v5M12 21h8"/><circle cx="11.5" cy="15.5" r="1"/><circle cx="20.5" cy="15.5" r="1"/>',
 integration:'<rect x="7" y="7" width="18" height="18" rx="3"/><path d="M12 3v4m8-4v4M12 25v4m8-4v4M3 12h4m-4 8h4m18-8h4m-4 8h4m-17-4 3 3 6-7"/>',
 infrastructure:'<rect x="4" y="4" width="24" height="9" rx="2"/><rect x="4" y="19" width="24" height="9" rx="2"/><path d="M9 8.5h.01M9 23.5h.01M15 8.5h8M15 23.5h8M10 13v6m12-6v6"/>',
 training:'<rect x="5" y="4" width="22" height="24" rx="3"/><path d="M5 12h22M10 8h.01M15 8h7M10 23l4-5 4 2 4-5"/>',
 workstation:'<rect x="3" y="4" width="26" height="19" rx="3"/><path d="M12 23v5m8-5v5M9 28h14m-9-18 7 4-7 4"/>',
};
const icon = name => `<span class="nv-card-icon"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name]}</svg></span>`;
export function validateTeslaRobotics(d) {
 if (d.version !== 1 || !date(d.reviewed_at) || !d.name || !d.summary || d.assessment.title !== 'Our assessment · inference') throw Error('Invalid Tesla research identity');
 const ids = new Set();
 for (const s of d.sources) { if (!s.id || ids.has(s.id) || !https(s.url) || !s.title || !s.locator || s.checked_at !== d.reviewed_at) throw Error('Invalid Tesla source'); ids.add(s.id); }
 const cited = new Set();
 for (const x of [d.assessment,...d.layers,...d.statuses,...d.versions,...d.evidence,...d.manufacturing,...d.compute,...d.comparison]) {
  if (!x.source_ids?.length || x.source_ids.some(id=>!ids.has(id))) throw Error('Unknown Tesla source citation');
  for (const id of x.source_ids) cited.add(id);
  if (x.icon && !Object.hasOwn(ICONS,x.icon)) throw Error('Unknown Tesla icon');
 }
 if (cited.size !== ids.size) throw Error('Uncited Tesla source');
 const urls = new Set();
 for (const a of d.editorial.coverage) {
  if (!https(a.url) || !['integrarobot.com','www.integrarobot.com'].includes(new URL(a.url).hostname) || !date(a.date) || !a.title || (!a.body && !a.news) || urls.has(a.url)) throw Error('Invalid Integrarobot reference');
  urls.add(a.url);
 }
 for (const a of d.editorial.milestones) if (!urls.has(a.url) || !date(a.date) || !a.text) throw Error('Unresolved Tesla editorial milestone');
 if (/docs\.google\.com|drive\.google\.com|spreadsheets\/d\/|session_01|\/Users\//.test(JSON.stringify(d))) throw Error('Private reference in Tesla research');
 return d;
}
export const loadTeslaRobotics = () => validateTeslaRobotics(JSON.parse(readFileSync(new URL('data/companies/tesla-robotics.json', ROOT), 'utf8')));
export function teslaResearchFeature() { return '<aside class="nv-feature"><p class="kicker">Company focus</p><h2><a href="/companies/tesla/#robotics-research">Tesla: from robot learning to manufacturing</a></h2><p>Explore the Optimus development loop, the hardware generations and the evidence needed to turn a demonstration into useful work.</p></aside>'; }
export function renderTeslaRobotics() {
 const d = loadTeslaRobotics();
 const ref = ids => `<span class="nv-cites">${ids.map(id=>`<a href="#ts-source-${esc(id)}">[${d.sources.findIndex(s=>s.id===id)+1}]</a>`).join(' ')}</span>`;
 const out = (url,label) => `<a href="${esc(url)}" rel="noopener noreferrer">${esc(label)}</a>`;
 const cards = (items,cls='nv-evidence') => `<div class="${cls}">${items.map(x=>`<article>${x.icon?`<div class="nv-card-top"><p class="nv-step">${esc(x.label||'Engineering role')}</p>${icon(x.icon)}</div>`:x.stage?`<p class="nv-tag">${esc(x.stage)}</p>`:''}<h4>${esc(x.title)}</h4><p>${esc(x.text)} ${ref(x.source_ids)}</p>${x.question?`<p class="nv-question">${esc(x.question)}</p>`:''}</article>`).join('')}</div>`;
 const rows = (items,fields) => items.map(x=>`<tr>${fields.map((f,i)=>`<${i?'td':'th scope="row"'}>${esc(x[f])}${i===fields.length-1&&x.source_ids?' '+ref(x.source_ids):''}</${i?'td':'th'}>`).join('')}</tr>`).join('');
 const table = (label,heads,body) => `<div class="nv-scroll" tabindex="0" role="region" aria-label="${esc(label)}"><table><caption>${esc(label)}</caption><thead><tr>${heads.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
 return `<section id="robotics-research" class="nv-research" aria-labelledby="ts-title">
<header class="nv-intro"><p class="kicker">Tesla research map · Reviewed ${esc(d.reviewed_at)}</p><h2 id="ts-title">Can one company close the robot development loop?</h2><p class="lede">Useful work requires the learning system, the machine and the production process to improve together.</p><div class="nv-review"><b>${esc(d.assessment.title)}</b><p>${esc(d.assessment.text)} ${ref(d.assessment.source_ids)}</p></div>
<nav class="nv-nav" aria-label="Tesla research sections">${[['stack','Development loop'],['status','Current evidence'],['versions','Robot generations'],['tasks','Task evidence'],['manufacturing','Manufacturing'],['compute','Compute and software'],['comparison','Tesla and NVIDIA'],['choices','Project questions'],['integrarobot','Our analysis'],['limits','Limits'],['sources','Sources']].map(([id,t])=>`<a href="#ts-${id}">${t}</a>`).join('')}</nav></header>
<section id="ts-stack"><h3>Five connected engineering layers</h3>${cards(d.layers,'nv-stack')}<p class="nv-small">This is an editorial map of engineering roles, not a released product architecture or a claim that every generation shares the same components.</p></section>
<section id="ts-status"><h3>Demonstrated, reported and still to establish</h3>${cards(d.statuses,'nv-computers')}</section>
<section id="ts-versions"><h3>One programme, different hardware generations</h3>${table('Version and evidence scope',['Version / subsystem','Stage','What the source establishes'],rows(d.versions,['title','stage','text']))}<p>Continue to the <a href="/humanoids/tesla-optimus-gen-2-86/">Optimus Gen 2 profile</a> and the <a href="/humanoids/tesla-optimus-gen-2-86/#history">30-event programme history</a>. That profile retains its Gen 2 identity while the history labels later developments separately.</p></section>
<section id="ts-tasks"><h3>What the task evidence establishes</h3>${cards(d.evidence)}<p>For each operation, ask for the task, conditions, elapsed time, unsuccessful attempts and human involvement. See the <a href="#deployment-records">linked deployment records</a> below for their recorded scope.</p></section>
<section id="ts-manufacturing"><h3>Manufacturing, cost and commercial access</h3>${cards(d.manufacturing,'nv-computers')}<p>Read the <a href="#manufacturing">dated manufacturing evidence</a> below for individual claims, original units and conditions. A target is not a delivered robot, and a production-cost ambition does not provide an operating-cost model.</p></section>
<section id="ts-compute"><h3>Training, inference and evaluation have different jobs</h3>${cards(d.compute,'nv-computers')}<p class="nv-small">A company-wide cluster, vehicle chip page or historical prototype does not establish a production robot’s compute. The integration role and version need their own source.</p></section>
<section id="ts-comparison"><h3>Tesla and NVIDIA occupy different parts of the stack</h3>${table('Editorial comparison of business and engineering roles',['Question','Tesla','NVIDIA'],rows(d.comparison,['topic','tesla','nvidia']))}<p>The Tesla column follows the sources above. The NVIDIA column is summarised from our separately sourced <a href="/companies/nvidia/#robotics-research">NVIDIA research map</a>. This comparison does not establish a supply relationship between the two companies or rank their robot performance.</p></section>
<section id="ts-choices"><h3>Questions for your project</h3>${table('Research starting points',['Objective','Start here','Evidence to request'],rows(d.decisions,['objective','start','check']))}<p>Use a <a href="/planner/">deployment plan</a> to connect the task, human support, integration responsibility and cost per accepted result. A corporate roadmap cannot supply those site-specific inputs.</p></section>
<section id="ts-integrarobot"><h3>How our reading of Optimus has developed</h3><p>${esc(d.editorial.thesis)}</p><p>Javier Martín’s <a href="https://www.integrarobot.com/p/tesla-optimus" rel="noopener noreferrer">Optimus dossier</a> supplies the continuing editorial thread. Historical expectations keep their date and do not become current facts.</p><ol class="nv-timeline">${d.editorial.milestones.map(m=>`<li><time datetime="${esc(m.date)}">${esc(m.date)}</time><h4>${out(m.url,m.title)}</h4><p>${esc(m.text)}</p></li>`).join('')}</ol><details class="nv-reading"><summary>${d.editorial.coverage.length} relevant Integrarobot editions, 2025–2026</summary><p class="nv-small">${esc(d.editorial.scope)}</p><ol>${d.editorial.coverage.map(a=>`<li><time datetime="${esc(a.date)}">${esc(a.date)}</time> ${out(a.url,a.title)}<small>${a.body&&a.news?'Article and news sections':a.body?'Article section':'News section'}</small></li>`).join('')}</ol></details></section>
<section id="ts-limits"><h3>What remains uncertain</h3><ul>${d.limits.map(t=>`<li>${esc(t)}</li>`).join('')}</ul><h4>Signals that would change this assessment</h4><ul>${d.watch.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></section>
<section id="ts-sources"><h3>Sources and review scope</h3><ol class="nv-sources">${d.sources.map(s=>`<li id="ts-source-${esc(s.id)}">${out(s.url,s.title)}<span>${esc(s.locator)} · checked ${esc(s.checked_at)}</span></li>`).join('')}</ol><p class="nv-small">${esc(d.review_scope)}</p><p><a href="/data/companies/tesla-robotics.json">Read the structured research map</a></p></section>
</section>`;
}
