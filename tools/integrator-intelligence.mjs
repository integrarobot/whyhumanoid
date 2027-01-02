// Reviewed, public professional facts only. Never read private submissions in the site build.
import { readFileSync } from 'node:fs';

const e = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const external = (url, label) => `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(label)} ↗</a>`;
const kinds = {external:'Third-party store review · unverified', operator:'Operator publication', testimonial:'Provider-selected testimonial', user:'User interview hosted by the provider'};
const roles = {founder:'Founders', leadership:'Management', team:'Team and contributors'};
const data = JSON.parse(readFileSync(new URL('./integrator-intelligence.json', import.meta.url)));
const empty = {people:[],briefs:[],accounts:[]};
export const intel = id => data.providers[id] ?? empty;

export function validateIntelligence(input, ids) {
  function check(ok, what) { if (!ok) throw Error('Integrator intelligence: ' + what); }
  const link = (s, li=false) => {
    const u = new URL(s);
    check(u.protocol === 'https:' && !u.username && !u.password && !u.search && !/\s/.test(s), 'source URL');
    if (li) check(/^(?:[a-z]{2}|www)\.linkedin\.com$/.test(u.hostname) && /^\/in\/[^/]+(?:\/en)?\/?$/.test(u.pathname), 'profile URL');
  };
  function fields(row, required, optional=[]) {
    check(Object.keys(row).every(k => [...required,...optional].includes(k)), 'unexpected field');
    for (const k of required) check(typeof row[k] === 'string' && row[k].trim() && !/@|[<>★]/.test(row[k]), k);
  }
  check(/^\d{4}-\d{2}-\d{2}$/.test(input.checked), 'check date');
  const contexts = new Map();
  for (const [id,r] of Object.entries(input.providers)) {
    check(ids.has(id) && Object.keys(r).every(k => Object.hasOwn(empty,k)), id);
    const names = new Set(), accounts = new Set();
    for (const p of r.people) {
      fields(p,['name','role','source','category'],['linkedin','period']);
      if (p.period) check(typeof p.period==='string' && !/[@<>]/.test(p.period), 'role date');
      check(Object.hasOwn(roles,p.category) && !names.has(p.name), p.name);
      link(p.source);
      if (p.linkedin) {
        check(p.category !== 'team', 'individual contributor profile');
        link(p.linkedin,true);
      }
      names.add(p.name);
    }
    for (const b of r.briefs) { fields(b,['label','summary','source']); link(b.source); }
    for (const a of r.accounts) {
      fields(a,['context','kind','author','task','summary','limit','source','robot'],['date']);
      link(a.source);
      check(Object.hasOwn(kinds,a.kind) && /^[a-z0-9-]+$/.test(a.context), 'account type');
      check(a.date == null || (/^\d{4}-\d{2}(-\d{2})?$/.test(a.date) && a.date <= input.checked), 'account date');
      const key = a.context+'|'+a.author;
      check(!accounts.has(key) && (!contexts.has(a.context) || contexts.get(a.context)===a.source), 'duplicate or inconsistent context');
      accounts.add(key); contexts.set(a.context,a.source);
    }
  }
}
export const searchTerms = id => {
  const x = intel(id);
  return [...x.people.map(p=>p.name+' '+p.role),...x.accounts.map(a=>[a.author,a.task,a.robot].join(' '))].join(' ');
};
export const signals = id => {
  const {people,accounts} = intel(id);
  return [...new Set([...(people.length?['people']:[]),...people.map(p=>p.category),...accounts.map(a=>a.kind)])].join(' ');
};
export function teamSummary(id) {
  const {people} = intel(id);
  return people.length ? people.map(x=>e(x.name)+' · '+e(x.role)+(x.period?' ('+e(x.period)+')':'')).join('<br>') : 'No named team members documented here yet.';
}
export function accountsSummary(id) {
  const {accounts} = intel(id);
  return accounts.length ? accounts.map(x=>`<b>${e(x.author)}</b> · ${e(kinds[x.kind])}<br>${e(x.summary)} <span class="dim">${e(x.limit)}</span> ${external(x.source,'Source')}`).join('<br>') : 'No operator or user account added here yet.';
}
export function intelligenceProfile(id) {
  const {people,briefs,accounts} = intel(id);
  const blocks = Object.entries(roles).map(([key,title]) => {
    const group = people.filter(p=>p.category===key);
    return group.length ? `<h4>${title}</h4><dl class="kv">${group.map(p=>`<dt>${e(p.name)}</dt><dd>${e(p.role)}${p.period ? ' · '+e(p.period):''}<br>${external(p.source,'Source')}${p.linkedin?' · '+external(p.linkedin,'LinkedIn'):''}</dd>`).join('')}</dl>` : '';
  }).join('');
  return `<section aria-labelledby="team-evidence"><h3 id="team-evidence">People and delivery experience</h3>
${people.length || briefs.length || accounts.length ? `<p class="dim">Sources checked ${data.checked}. Roles reflect the cited material. Confirm who would work at your site.</p>` : ''}
${blocks || '<p>Team details have not been documented here yet. Ask who would lead commissioning and provide local support.</p>'}
${briefs.length ? '<h4>Company background and delivery scope</h4><dl class="kv">'+briefs.map(b=>`<dt>${e(b.label)}</dt><dd>${e(b.summary)} ${external(b.source,'Source')}</dd>`).join('')+'</dl>':''}
<h3 id="operator-accounts">Customer and user accounts</h3>
${accounts.length ? accounts.map(a=>`<div><h4>${e(a.author)} · ${e(a.task)}</h4><p class="dim">${e(kinds[a.kind])} · ${e(a.robot)} · ${e(a.date || 'Publication date unknown')}</p><p>${e(a.summary)}</p><p class="note">${e(a.limit)} ${external(a.source,'Read the original')}</p></div>`).join('') : '<p>No customer or user accounts have been added here yet.</p>'}
<p class="key">These public accounts are separate from verified client reviews. <a href="/contact/">Suggest a public source or correction</a>. Include the company, project, date and public link. Omit private records and personal contact details.</p></section>`;
}

export function intelligenceBoard(atlas, companyPath, dossiers, references, statusLabels) {
  const rows = atlas.providers.map(p=>{
    const d = intel(p.id);
    const work = dossiers(p,atlas);
    // A store review is searchable and available in the detail, never a project context or a sort signal.
    const accounts = d.accounts.filter(x=>x.kind!=='external');
    const retail = accounts.length !== d.accounts.length;
    const people = d.people;
    const path = companyPath(p.id);
    const contexts = [...new Set(accounts.map(x=>x.kind+':'+x.context))];
    const refCount = references.filter(x=>x.provider===p.id).length;
    const dated = accounts.filter(x=>x.date).sort((a,b)=>b.date.localeCompare(a.date));
    const first = dated[0] || accounts[0];
    const selected = people.find(x=>x.category==='founder') || people[0];
    const updated = people.length || d.briefs.length || first ? data.checked : p.fields.reviewed_at;
    const names = Array.from(new Set(accounts.map(x=>x.author.split(' · ')[0])));
    const heading = selected ? e(selected.name)+(people.length>1?' +'+(people.length-1):'') : 'Team unknown';
    const match = work.map(x=>`<span data-work="${e(x.id)}">${e(x.dossier.customer)} · ${e(x.dossier.stage)}</span>`).join('');
    return {name:p.display_name,group:first?0:people.length?1:2,html:`<li data-provider="${e(p.id)}" data-people="${people.length}" data-contexts="${e(contexts.join(' '))}" data-reviewed="${e(updated)}" data-published="${e(first?.date)}">
<details><summary>
<span class="ii-name"><span class="ii-sr">Provider. </span><span class="ii-provider">${e(p.display_name)}</span><small class="ii-scope">${e(statusLabels[p.status] || "Humanoid-specific")}</small><small>${e(p.fields.evidenced_location)}</small></span>
<span class="ii-work"><span class="ii-sr">Linked project and stage. </span>${match || '<span>No linked project</span>'}</span>
<span><span class="ii-sr">People. </span>${heading}<small>${selected ? e(roles[selected.category]) : 'Check delivery team'}</small></span>
<span><span class="ii-sr">Public experience. </span>${names.length ? e(names.join(', ')) : refCount ? refCount+' other reference contexts' : retail ? 'Store review only' : 'No account yet'}<small>${first?e(kinds[first.kind])+(first.date?' · '+e(first.date):'')+(accounts.length>1?' +'+(accounts.length-1)+' more':''):refCount?'Participant or partner':retail?'Unverified · excluded from counts':'Evidence gap'}</small></span>
</summary><div class="ii-detail">
<div><b>Team</b><p>${teamSummary(p.id)}</p>${path?`<a href="${e(path)}#team-evidence">Profile and sources →</a>`:''}</div>
<div><b>Local support</b><p>${e(p.fields.service_coverage)}</p><p>${e(p.fields.support)}</p><b>Before selection</b><p>${e(p.fields.limitations)}</p></div>
<div><b>Public experience</b><p>${accountsSummary(p.id)}</p>${path?`<a href="${e(path)}#public-references">References and review status →</a>`:''}<p class="dim">Profile reviewed ${e(p.fields.reviewed_at)}${updated!==p.fields.reviewed_at?' · Additional sources checked '+e(updated):''}</p></div>
</div></details><button type="button" class="ii-select" aria-pressed="false" aria-label="Compare ${e(p.display_name)}">Compare</button></li>`};
  });
  rows.sort((a,b)=>a.group-b.group || a.name.localeCompare(b.name,'en'));
  return `<section id="intelligence" hidden aria-labelledby="ii-heading">
<div class="ii-title"><h2 id="ii-heading">Project intelligence</h2><a href="#if">Change filters ↑</a></div>
<p class="ii-note">Select a row to inspect the team, service coverage and source material. The provider total includes all matching listings. Select “Humanoid-specific providers only” to exclude general, unconfirmed and specialist exceptions. Shared projects count once.</p>
<dl class="ii-stats">${['Listed providers','Linked projects','People listed','Public contexts','Verified reviews'].map((k,i)=>`<div><dt>${k}</dt><dd data-stat="${i}">${i===4?'<span class="ii-off">Not collected</span>':0}</dd></div>`).join('')}</dl>
<div class="ii-controls"><label>Order <select id="ii-sort"><option value="source">Public accounts first</option><option value="projects">Most matching projects</option><option value="published">Newest dated account</option><option value="date">Latest source check</option><option value="name">Name A–Z</option></select></label><span id="ii-range" role="status"></span><button type="button" id="ii-prev">Previous</button><button type="button" id="ii-next">Next</button></div>
<div class="ii-labels" aria-hidden="true"><span>Provider / base</span><span>Project stage</span><span>People</span><span>Public experience</span></div>
<ul id="ii-results">${rows.map(x=>x.html).join('')}</ul>
<p class="ii-note">Project filters narrow the linked work. People and accounts cover the whole provider. The source filter limits the context count to the selected source type. A public context groups accounts of the same event, including provider-selected testimonials. Store reviews appear separately and never contribute to project contexts or account ordering. Dates in the last column refer to publication. A missing review leaves quality unknown.</p>
<a href="#compare-selected">View comparison ↓</a> · <a href="#if-lists">Full directory ↓</a>
</section>`;
}
