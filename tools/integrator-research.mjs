import { readFileSync } from 'node:fs';

const research = JSON.parse(readFileSync(new URL('./integrator-research.json', import.meta.url)));
const stages = { deployment:'Reported use', trial:'Test', pilot:'Pilot', demonstration:'Demonstration', announced:'Announcement' };
const e = x => String(x).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Promoting a research card to a dossier keeps its existing directory link by evidence ID.
const linkedCases = new Map(research.projects.flatMap(({ id, link }) => {
  const match = /^\/deployments\/([a-z0-9-]+)\/$/.exec(link ?? '');
  return match ? [[id, match[1]]] : [];
}));
export function priorResearchCase(evidenceId, casePath) {
  const slug = linkedCases.get(evidenceId);
  return slug ? casePath(slug) : null;
}

export function pendingResearch(atlas, data = research) {
  const listed = new Set([...atlas.providers.map(x => x.id), ...atlas.projects.map(x => x.dossier?.evidence_id)]);
  const ids = new Set();
  function pending(x) {
    if (!/^(int|proj)_[a-z0-9_]+$/.test(x.id) || ids.has(x.id) || !x.sources.length || !x.name || !x.country) throw Error('Invalid research entry '+x.id);
    const fields = x.id.startsWith('proj_') ? ['result','site','time','limit','conditions','stage'] : ['role','place','area','sector','desc','limits','level'];
    if (![...fields,'task','platform'].every(k=>typeof x[k] === 'string' && x[k].trim())) throw Error('Incomplete research entry '+x.id);
    ids.add(x.id);
    for (const url of x.sources) {
      const u = new URL(url);
      if (u.protocol !== 'https:' || u.username || u.password || u.search) throw Error('Invalid research source');
    }
    if (x.link && !/^\/deployments\/[a-z0-9-]+\/$/.test(x.link)) throw Error('Expected a public deployment URL');
    return !listed.has(x.id);
  }
  for (const p of data.projects) if (!Object.hasOwn(stages,p.stage) || !p.team.length) throw Error('Missing stage or role '+p.id);
  return {projects:data.projects.filter(pending),providers:data.providers.filter(pending)};
}

function card(x, related) {
  const project = !!x.stage;
  const sources = x.sources.map((href,i) => `<a href="${e(href)}" rel="noopener noreferrer">${i+1}. ${e(new URL(href).hostname.replace(/^www\./,''))}</a>`).join(' · ');
  const info = project ? `<p>${e(x.result)}</p>
<p><b>Roles</b> ${x.team.map(t=>e(t.name)+' · '+e(t.role)).join('<br>')}</p>
<p>${e(x.site)} · ${e(x.time)}</p><p>${e(x.conditions)}</p>
<p class="dim">${e(x.limit)}</p>${x.link ? `<p><a href="${e(x.link)}">Existing deployment record</a></p>` : ''}` :
    `<p>${e(x.desc)}</p><p><b>Task</b> ${e(x.task)} · ${e(x.sector)}</p>
<p><b>Location in source</b> ${e(x.place)}<br><b>Service area</b> ${e(x.area)}</p>
<p>${e(x.level)}</p><p class="dim">${e(x.limits)}</p>
${related ? `<button hidden type="button" data-related="${e(x.name)}">Find projects with ${e(x.name)}</button>` : ''}`;
  return `<details class="ir-item" data-country="${e(x.country)}" data-stage="${e(x.stage || '')}">
<summary><span>${e(x.country)} · ${project ? stages[x.stage] : 'Organisation'}</span>
<strong>${e(x.name)}</strong>${e(project ? x.task : x.role)}<small>${e(x.platform)}</small></summary>
${info}<p class="ir-sources">Sources · ${sources}</p></details>`;
}

export function renderResearch(atlas) {
  const {projects,providers} = pendingResearch(atlas);
  if (!projects.length && !providers.length) return '';
  const linked = new Set(projects.flatMap(p=>p.team.map(t=>t.name)));
  const countries = [...new Set([...projects,...providers].map(x=>x.country))].sort();
  return `<section class="atlas-sec" id="project-research" aria-labelledby="ir-title">
<p class="eyebrow">Research · Under review</p>
<h2 id="ir-title">Projects and providers under review</h2>
<p>Explore ${projects.length} project leads and ${providers.length} organisations outside the directory totals. Some projects already appear in Deployments. We are checking the participants’ roles, including those of manufacturers and research partners.</p>
<p class="dim">Country identifies the project site or a location mentioned for the organisation. Confirm service coverage locally. Stages describe the cited period. Reported use may have ended. These notes are separate from customer reviews.</p>
<div class="ir-filters" hidden>
<label>Explore<select id="ir-view"><option value="projects">Projects</option><option value="providers">Organisations</option></select></label>
<label>Search<input type="search" id="ir-q" placeholder="Organisation, city, robot or task"></label>
<label>Country<select id="ir-country"><option value="">All countries</option>${countries.map(c=>`<option>${e(c)}</option>`).join('')}</select></label>
<label>Stage<select id="ir-stage"><option value="">All stages</option>${Object.entries(stages).map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label>
<button type="button" id="ir-clear">Reset</button></div>
<div class="ir-pager" hidden><span id="ir-range" role="status"></span><button type="button" id="ir-prev">Previous</button><button type="button" id="ir-next">Next</button></div>
<div class="ir-list">${projects.map(x=>card(x,false)).join('')}${providers.map(x=>card(x,linked.has(x.name))).join('')}</div>
</section>`;
}
