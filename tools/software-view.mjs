// Software (Javier, 30 Nov 2026): the static HTML of /software/ (task access, reviewed profiles, the comparison and every
// directory entry with its classification), of the reviewed /software/<id>/ profiles and of /software/compare/<id>/, from the
// public snapshot data/software/atlas.json (tools/export-software.mjs). Free in full. Every page is complete without
// JavaScript; assets/software.js only filters the entries already on the page.
//
// Rules the pages keep: a task or type is an editorial classification of the catalogue description, not a primary-source
// verification; a cited source is not an independent performance verification; unknown stays unknown and every entry stays
// reachable; robot relationships come only from reviewed profiles, never from a list or group membership; the catalogue
// entry keeps its own type (a company stays a company) apart from its reviewed profile's type.

import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
export const softwareAtlasExists = () => existsSync(new URL('data/software/atlas.json', root));
export const readSoftwareAtlas = () => JSON.parse(readFileSync(new URL('data/software/atlas.json', root), 'utf8'));
export const profilePath = (id) => `/software/${id}/`;
const linkedProfile = (id) => ({ 'isaac-sim': '/simulators/isaac-sim/', genesis: '/simulators/genesis-world/', gazebo: '/simulators/gazebo/' })[id] ?? profilePath(id);
export const comparisonPath = (id) => `/software/compare/${id}/`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const ext = (u, label) => `<a href="${esc(u)}" rel="noopener noreferrer">${esc(label ?? host(u))}</a>`;
const lower = (s) => String(s ?? '').toLowerCase();
const LIST_LABEL = { software: 'Software and robot foundation models', world_model: 'World models' };
const listName = (l) => String(l).replace(/_/g, ' ');

const vocab = (atlas) => ({
  task: Object.fromEntries(atlas.tasks.map((t) => [t.id, t])),
  type: Object.fromEntries(atlas.types.map((t) => [t.id, t.label])),
  access: Object.fromEntries(atlas.access_tags.map((t) => [t.id, t.label])),
  rel: Object.fromEntries(atlas.relationships.map((r) => [r.id, r])),
  cls: Object.fromEntries(atlas.relation_classes.map((r) => [r.id, r.label])),
  section: Object.fromEntries(atlas.fact_sections.map((s) => [s.id, s.label])),
  kind: Object.fromEntries(atlas.fact_kinds.map((s) => [s.id, s.label])),
  scope: Object.fromEntries(atlas.scope_relationships.map((s) => [s.id, s.label])),
});
const tags = (ids, labels, cls = '') => (ids.length ? `<ul class="sw-tags ${cls}">${ids.map((id) => `<li>${esc(labels[id] ?? id)}</li>`).join('')}</ul>` : '');
// A robot name as one filter token; robot and evidence filters together must hold for the same relation (data-pairs).
export const robotKey = (name) => String(name).replace(/\s+/g, '_');
const taskIds = (e) => [...new Set([...e.task_ids, ...e.profile_task_ids])];

// ---------- /software/ ----------
function taskSection(atlas, v) {
  const n = atlas.counts;
  const card = (href, label, count, def, cls = '') => `<li class="sw-task${cls}"><a href="${esc(href)}"><span class="sw-task-l">${esc(label)}</span><span class="sw-task-n">${count}<span class="sr"> entries</span></span></a><p>${esc(def)}</p></li>`;
  return `<section class="atlas-sec" id="tasks" aria-labelledby="tasks-h">
<div class="sec-h"><h2 id="tasks-h">Find software by task</h2><p>Start from what you need to do. Each task opens the entries whose catalogue description, or reviewed profile, describes that work. An entry can serve several tasks. The definitions say what counts.</p></div>
<ul class="sw-tasks">${atlas.tasks.map((t) => card(`?task=${t.id}#explore`, t.label, t.count, t.definition)).join('')}
${card('/software/#explore', 'All entries', n.entries, 'Every entry in the catalogue, classified or not.', ' sw-task-all')}
${card('?task=none#explore', 'No task established', n.without_task, 'Entries whose description does not establish a task workflow, or has none recorded. They stay listed; nothing is inferred from a name, an address or a list.', ' sw-task-none')}</ul>
<p class="sw-fine">Tasks are an editorial reading of each catalogue description, not a verification against primary sources. Counts are of the ${n.entries} entries; an entry listed both as software and as a world model counts once.</p>
</section>`;
}

function profileCard(p, v) {
  return `<li class="sw-pc"><p class="eyebrow">${esc(p.resource_type_label)} · ${esc(p.provider)}</p>
<h3><a href="${esc(linkedProfile(p.id))}">${esc(p.name)}</a></h3>
<p class="sw-pc-s">${esc(p.summary)}</p>
<p class="sw-pc-v"><span class="dim">Scope:</span> ${esc(p.version_scope)}</p>
${tags(p.task_ids, Object.fromEntries(Object.entries(v.task).map(([k, t]) => [k, t.label])))}
<p class="sw-pc-a"><span class="dim">Access, as reviewed:</span> ${esc(p.access_tags.map((t) => v.access[t]).join(' · '))}</p>
<p class="sw-pc-l"><a href="${esc(linkedProfile(p.id))}">Profile, sources and limits</a><span class="dim">Reviewed ${esc(p.reviewed_at)}</span></p></li>`;
}
// The number of reviewed profiles in words (it grows by addition: ten on 30 Nov 2026, then Qualia).
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty'];
const countWord = (n) => WORDS[n] ?? String(n);
function profilesSection(atlas, v) {
  return `<section class="atlas-sec" id="profiles" aria-labelledby="profiles-h">
<div class="sec-h"><h2 id="profiles-h">Source-reviewed profiles</h2><p>${countWord(atlas.profiles.length)} resources with a profile written from official public documentation: what each is for, what it needs, how it can be obtained, its licence scope, its evidence and its limits, each statement with its source. A cited source is not an independent verification of performance; no installation or shared benchmark was run.</p></div>
<ul class="sw-pcs">${atlas.profiles.map((p) => profileCard(p, v)).join('')}</ul>
</section>`;
}

function compareSection(atlas) {
  const byId = Object.fromEntries(atlas.profiles.map((p) => [p.id, p]));
  return `<section class="atlas-sec" id="compare" aria-labelledby="compare-h">
<div class="sec-h"><h2 id="compare-h">Compare in context</h2><p>Comparisons only within one reviewed group, criterion by criterion, each cell with its source. No global ranking and no speed or accuracy claim without a shared test.</p></div>
<ul class="sw-cmps">${atlas.comparisons.map((c) => {
    const g = atlas.groups.find((x) => x.id === c.group);
    return `<li class="sw-cmp"><p class="eyebrow">${esc(g?.label ?? '')}</p><h3><a href="${esc(c.id === "isaac-sim-vs-genesis" ? "/simulators/compare/isaac-sim-vs-genesis/" : comparisonPath(c.id))}">${esc(c.title)}</a></h3><p>${esc(c.profile_ids.map((id) => byId[id].name).join(' and '))}: workflow, development environment, hardware and platform gate, source licence and concrete robot evidence, then a selection test you can run yourself.</p><p class="dim">${esc(c.scope)}</p></li>`;
  }).join('')}</ul>
</section>`;
}

function entryAttrs(e, atlas, v) {
  const p = e.profile ? atlas.profiles.find((x) => x.id === e.profile) : null;
  const text = [e.name, e.description, ...e.other_names, ...e.other_descriptions, e.group, listName(e.list), p?.name, p?.provider, p?.summary, ...taskIds(e).map((t) => v.task[t]?.label), v.type[e.resource_type], p ? p.resource_type_label : '', ...e.robots.map((r) => r.robot)].filter(Boolean).join(' ');
  const types = [...new Set([e.resource_type ?? 'not-classified', e.profile_type].filter(Boolean))];
  return `data-key="${esc(e.key ?? '')}" data-list="${esc(e.list)}" data-canonical="${e.canonical ? '1' : '0'}" data-identity="${esc(e.identity)}" data-tasks="${esc([...taskIds(e), ...(e.no_task ? ['none'] : [])].join(' '))}" data-types="${esc(types.join(' '))}" data-access="${esc(e.access_tags.join(' ') || 'not-reviewed')}" data-robots="${esc(e.robots.map((r) => robotKey(r.robot)).join(' '))}" data-evidence="${esc([...new Set(e.robots.flatMap((r) => r.classes))].join(' '))}" data-pairs="${esc([...new Set(e.robots.flatMap((r) => r.classes.map((c) => `${robotKey(r.robot)}:${c}`)))].join(' '))}" data-q="${esc(lower(text).replace(/\s+/g, ' '))}"`;
}
function entryRow(e, atlas, v) {
  const p = e.profile ? atlas.profiles.find((x) => x.id === e.profile) : null;
  const extra = [
    e.group ? `<span class="dim">Group: ${esc(e.group)}${e.group === 'Software for Unitree' ? ' (a list heading; it does not establish compatibility)' : ''}</span>` : '',
    e.other_groups.length ? `<span class="dim">Also under: ${esc(e.other_groups.join(', '))}</span>` : '',
    e.other_names.length ? `<span class="dim">Also recorded as: ${esc(e.other_names.join(', '))}</span>` : '',
    e.also_listed_as.length ? `<span class="dim">Also listed as: ${esc(e.also_listed_as.map(listName).join(', '))}</span>` : '',
    !e.canonical ? `<span class="dim">Same entry as “${esc(e.canonical_name)}” (${esc(listName(e.canonical_list))}): listed here, counted once</span>` : '',
  ].filter(Boolean).join('<br>');
  const tasksHtml = taskIds(e).length ? tags(taskIds(e), Object.fromEntries(Object.entries(v.task).map(([k, t]) => [k, t.label]))) : `<span class="na">${!e.classified ? 'Not yet classified' : e.no_task ? 'No task established' : 'No task in this listing (see its other list)'}</span>`;
  const typeHtml = e.classified ? `<span class="sw-type${e.resource_type === 'unknown' ? ' na' : ''}">${esc(v.type[e.resource_type])}</span>` : '<span class="na">Type not yet classified</span>';
  const profileHtml = p ? `<a class="sw-prof" href="${esc(linkedProfile(p.id))}">Reviewed profile: ${esc(p.name)}</a><span class="dim"> ${esc(p.resource_type_label)}${p.filter_type !== e.resource_type ? ` (the catalogue entry is a ${esc(lower(v.type[e.resource_type]))})` : ''}</span>` : '';
  const robots = e.robots.length ? `<span class="dim">Robots in reviewed sources: ${esc(e.robots.map((r) => `${r.robot} (${lower(v.rel[r.relationship].label)})`).join('; '))}</span>` : '';
  const desc = e.description ? esc(e.description) : '<span class="na">No description recorded</span>';
  return `<tr ${entryAttrs(e, atlas, v)}>
<td class="sw-n">${e.url ? ext(e.url, e.name) : esc(e.name)}${extra ? `<br>${extra}` : ''}</td>
<td class="sw-d">${desc}${e.other_descriptions.map((d) => `<br><span class="dim">Also described as: ${esc(d)}</span>`).join('')}</td>
<td class="sw-c">${typeHtml}${tasksHtml}${profileHtml ? `<p>${profileHtml}</p>` : ''}${robots ? `<p>${robots}</p>` : ''}</td>
<td class="sw-u">${e.url ? ext(e.url) : '<span class="na">Not recorded</span>'}</td>
</tr>`;
}
function filterForm(atlas, v) {
  const canon = atlas.entries.filter((e) => e.canonical);
  const opt = (value, label, count) => `<option value="${esc(value)}">${esc(label)} (${count})</option>`;
  const sel = (id, label, options, any = 'Any') => `<label class="if-f" for="sf-${id}"><span>${esc(label)}</span><select id="sf-${id}" name="${id}"><option value="">${esc(any)}</option>${options}</select></label>`;
  const ids = (test) => new Set(atlas.entries.filter(test).map((e) => e.identity)).size;
  const notClassified = ids((e) => !e.classified);
  const taskOpts = atlas.tasks.map((t) => opt(t.id, t.label, t.count)).join('') + opt('none', 'No task established', atlas.counts.without_task);
  const typeOpts = atlas.types.filter((t) => t.count).map((t) => opt(t.id, t.label, t.count)).join('') + (notClassified ? opt('not-classified', 'Not yet classified', notClassified) : '');
  const accessOpts = atlas.access_tags.filter((t) => t.count).map((t) => opt(t.id, t.label, t.count)).join('') + opt('not-reviewed', 'Access not reviewed', ids((e) => !e.access_tags.length));
  const robotOpts = atlas.robots.map((r) => opt(robotKey(r.robot), r.robot, r.count)).join('');
  const evOpts = atlas.relation_classes.filter((c) => c.count).map((c) => opt(c.id, c.label, c.count)).join('');
  return `<form class="if sw-if" id="sf" role="search" aria-label="Filter software entries" hidden>
<label class="if-f if-q" for="sf-q"><span>Search</span><input id="sf-q" name="q" type="search" autocomplete="off" placeholder="Name, description, provider, robot"></label>
${sel('task', 'Task', taskOpts, 'All tasks')}
${sel('type', 'Type', typeOpts, 'All types')}
${sel('access', 'Access, reviewed from sources', accessOpts)}
${sel('robot', 'Robot in reviewed sources', robotOpts)}
${sel('evidence', 'Robot evidence', evOpts)}
<button type="reset" class="if-clear" id="sf-clear">Reset filters</button>
</form>
<p class="if-count" id="sf-count" aria-live="polite">${atlas.counts.entries} entries</p>`;
}
function explorer(atlas, v) {
  const head = '<thead><tr><th scope="col">Name</th><th scope="col">Description as recorded</th><th scope="col">Type, tasks and profile</th><th scope="col">Link</th></tr></thead>';
  const lists = Object.keys(LIST_LABEL).map((list) => {
    const rows = atlas.entries.filter((e) => e.list === list);
    return `<h3 class="sw-lh" data-list-h="${esc(list)}">${esc(LIST_LABEL[list])} <span class="dim">(${rows.length})</span></h3>
<div class="scroll sw-scroll"><table class="dir sw-t" data-list-t="${esc(list)}">${head}<tbody>${rows.map((e) => entryRow(e, atlas, v)).join('')}</tbody></table></div>`;
  }).join('\n');
  return `<section class="atlas-sec" id="explore" aria-labelledby="explore-h">
<div class="sec-h"><h2 id="explore-h">All entries</h2><p>All ${atlas.counts.entries} entries are listed across ${atlas.counts.memberships} rows. Each is free, with its link, its description as recorded, its editorial type and tasks, and its source-reviewed profile where there is one. An entry listed both as software and as a world model appears in both lists and is counted once. Filters combine: an entry shows when it matches all of them. Type filters find an entry by its catalogue type or by its reviewed profile’s type, so Physical Intelligence stays a company and its π0.5 / openpi profile is found as a model.</p></div>
${filterForm(atlas, v)}
<div id="sf-lists">${lists}</div>
<div class="empty" id="sf-empty" hidden><p>No entry matches these filters. Try fewer filters, or reset them to see all ${atlas.counts.entries} entries.</p><button type="button" class="if-clear" data-sf-clear>Reset filters</button></div>
</section>`;
}
function method(atlas) {
  const n = atlas.counts;
  return `<section class="atlas-sec" id="method" aria-labelledby="method-h">
<div class="sec-h"><h2 id="method-h">How to read this</h2></div>
<ul class="fine">
<li><b>Entries.</b> ${n.entries} entries in ${n.memberships} list memberships: an entry listed both as software and as a world model appears in both lists and is counted once. Similar names stay separate entries; nothing is merged without an identity decision. How the list is kept: <a href="/method/#directories">method</a>.</li>
<li><b>Tasks and types.</b> An editorial reading of each catalogue description, with the phrase it rests on; not a verification against primary sources. Where the description does not establish a workflow or a type, the entry shows “No task established” or “Type not established”, never a guess from its name, address or list.</li>
<li><b>Catalogue type and profile type.</b> A catalogue entry keeps its own type. A reviewed profile can cover a named model or release related to it (π0.5 / openpi for Physical Intelligence, GR00T N1.7 for the GR00T entry); the entry and its original link stay as they are.</li>
<li><b>Access.</b> Reviewed only for the ${countWord(atlas.profiles.length).toLowerCase()} source-reviewed profiles, from their sources. Source code, model weights, an application download, a hosted service and a gated dependency are separate tags; an entry can have several, and code, weights, assets and services can carry different licences.</li>
<li><b>Robots.</b> Only robots named in a reviewed profile’s sources, with what the source shows: a virtual asset or simulation, a documented hardware integration, a provider’s demonstration on a physical robot or a published adapted checkpoint. A list heading such as “Software for Unitree” does not establish compatibility.</li>
<li><b>Sources.</b> Official public pages, accessed ${esc(atlas.reviewed_at)}. A citation is not an independent performance verification; Why Humanoid? installed nothing and ran no shared benchmark.</li>
<li><b>Free.</b> The whole category and every profile, with no account.</li>
</ul>
<p class="meta">Directory snapshot ${esc(String(atlas.directory_snapshot).slice(0, 10))}; editorial classification and source-reviewed profiles dated ${esc(atlas.reviewed_at)}.</p>
</section>`;
}

export function renderSoftwareCategory(atlas, { index, total, badgeHtml, capabilitiesHtml = '' }) {
  const v = vocab(atlas);
  const n = atlas.counts;
  return `<div class="atlas software">
<header class="atlas-head">
<p class="kicker">Category ${index} of ${total}${badgeHtml}</p>
<h1>Software</h1>
<p class="lede">Find the models and software that make robots work, by the job you need done: simulate robots, train robot models, control motion, collect data, operate fleets, develop software or evaluate behaviour.</p>
<dl class="atlas-counts">
<div><dt>Entries</dt><dd>${n.entries}</dd></div>
<div><dt>With a task established</dt><dd>${n.with_task}</dd></div>
<div><dt>Source-reviewed profiles</dt><dd>${n.profiles}</dd></div>
<div><dt>Simulators</dt><dd><a href="/simulators/">Explore</a></dd></div>
</dl>
<p class="ip-caveat"><b>Tasks and types are an editorial reading of each catalogue description, not a verification.</b> ${n.profiles} resources have a source-reviewed profile with a source for every statement; citations are not independent performance tests. Entries with no task or type established stay listed as such.</p>
<nav class="views" aria-label="Sections"><a href="#tasks">By task</a><a href="#profiles">Source-reviewed profiles</a>${capabilitiesHtml ? '<a href="#capabilities">Robot tasks and agents</a>' : ''}<a href="/simulators/#comparison">Simulators</a><a href="#explore">All entries</a><a href="#method">How to read this</a></nav>
</header>
${taskSection(atlas, v)}
${profilesSection(atlas, v)}
${capabilitiesHtml}
${atlas.comparisons.length ? compareSection(atlas) : ""}
${explorer(atlas, v)}
${method(atlas)}
</div>`;
}

// ---------- /software/<id>/ ----------
const srcAnchor = (id) => `src-${id}`;
const citeLinks = (ids, sources) => `<span class="sw-cite">${ids.map((id) => { const s = sources.find((x) => x.id === id); return `<a href="#${esc(srcAnchor(id))}" title="${esc(s?.title ?? id)}">${esc(s?.title ?? id)}</a>`; }).join('<span aria-hidden="true"> · </span>')}</span>`;

// Ordinary links to what the sources point at, labelled only when the address says what it is.
function officialLinks(p) {
  const out = [];
  const seen = new Set();
  const add = (label, url) => { if (!seen.has(url)) { seen.add(url); out.push([label, url]); } };
  add('Catalogue link', p.catalogue.url);
  for (const s of p.sources) {
    let u;
    try { u = new URL(s.url); } catch { continue; }
    const parts = u.pathname.split('/').filter(Boolean);
    if (u.hostname === 'github.com' && parts.length === 2) add('Code repository', s.url);
    else if (u.hostname === 'huggingface.co' && parts[0] !== 'docs' && parts.length === 2) add('Model card and weights', s.url);
    else if (u.hostname === 'arxiv.org') add('Paper', s.url);
  }
  // Documentation only where the address says so (a docs host or path, a user guide, a getting-started page).
  const docs = p.sources.find((s) => /\/\/docs\.|readthedocs\.io|\/docs\/|\/user_guide\/|\/getting_started\//.test(s.url) && !/githubusercontent\.com|github\.com\/[^/]+\/[^/]+\/blob\//.test(s.url));
  if (docs) add('Documentation', docs.url);
  return out;
}

export function renderSoftwareProfile(p, atlas) {
  const v = vocab(atlas);
  const entryType = v.type[p.catalogue.resource_type];
  const sameType = p.filter_type === p.catalogue.resource_type;
  const comps = atlas.comparisons.filter((c) => c.profile_ids.includes(p.id));
  const group = atlas.groups.find((g) => g.profile_ids.includes(p.id));
  const facts = atlas.fact_sections.map(({ id, label }) => `<section class="sw-facts" id="${esc(id.replace(/_/g, '-'))}" aria-labelledby="h-${esc(id)}"><h2 id="h-${esc(id)}">${esc(label)}</h2><ul>${p.facts[id].map((f) => `<li><p>${esc(f.text)}</p><p class="sw-meta"><span class="sw-kind sw-kind-${esc(f.kind)}">${esc(v.kind[f.kind])}</span>${citeLinks(f.source_ids, p.sources)}</p></li>`).join('')}</ul></section>`).join('\n');
  const relations = p.robot_relations.length ? `<section id="robots" aria-labelledby="h-robots"><h2 id="h-robots">Robots in the reviewed sources</h2>
<div class="scroll"><table class="dir sw-rel"><thead><tr><th scope="col">Robot</th><th scope="col">What the source shows</th><th scope="col">Evidence</th><th scope="col">Sources</th></tr></thead><tbody>${p.robot_relations.map((r) => `<tr><td>${esc(r.robot)}</td><td>${esc(v.rel[r.relationship].label)}<br><span class="dim">${esc(v.rel[r.relationship].classes.map((c) => v.cls[c]).join(' · '))}</span></td><td>${esc(r.evidence)}</td><td>${citeLinks(r.source_ids, p.sources)}</td></tr>`).join('')}</tbody></table></div>
<p class="key">A named robot is a documented setting, not general compatibility. Virtual assets and simulated examples do not establish physical deployment; variant limits apply as written.</p></section>` : `<section id="robots" aria-labelledby="h-robots"><h2 id="h-robots">Robots in the reviewed sources</h2><p>No robot relationship is recorded for this profile. Nothing is inferred from the catalogue lists.</p></section>`;
  return `<p class="kicker">Source-reviewed profile<span class="badge">Free</span></p>
<h1>${esc(p.name)}</h1>
<p class="lede">${esc(p.summary)}</p>
<dl class="kv">
<dt>Provider</dt><dd>${esc(p.provider)}</dd>
<dt>Resource type</dt><dd>${esc(p.resource_type_label)}</dd>
<dt>Scope of this profile</dt><dd>${esc(p.version_scope)}</dd>
<dt>Reviewed</dt><dd>${esc(p.reviewed_at)}; sources accessed ${esc([...new Set(p.sources.map((s) => s.accessed))].join(', '))}</dd>
<dt>Tasks</dt><dd>${tags(p.task_ids, Object.fromEntries(Object.entries(v.task).map(([k, t]) => [k, t.label])))}</dd>
<dt>Access, as reviewed</dt><dd>${tags(p.access_tags, v.access)}<span class="dim">Separate tags: each can carry its own terms.</span></dd>
<dt>Links</dt><dd><ul class="sw-links">${officialLinks(p).map(([label, url]) => `<li>${esc(label)}: ${ext(url, url.replace(/^https:\/\//, ''))}</li>`).join('')}</ul></dd>
</dl>
<p class="note"><b>${esc(v.scope[p.scope_relationship])}.</b> In the <a href="/software/">Software</a> catalogue as “${esc(p.catalogue.name)}” (${esc(listName(p.catalogue.list))}), a ${esc(lower(entryType))}, with its original link ${ext(p.catalogue.url)}.${sameType ? '' : ` That entry stays a ${esc(lower(entryType))}; this profile covers a ${esc(lower(p.resource_type_label))}.`} Statements below are labelled as documented, editorial inference, provider claim, research demonstration or not verified, each with its sources. A citation is not an independent performance verification; Why Humanoid? installed nothing and ran no shared benchmark.</p>
${facts}
${relations}
${comps.length ? `<section id="compare"><h2>Compare</h2><ul class="links">${comps.map((c) => `<li><a href="${esc(c.id === "isaac-sim-vs-genesis" ? "/simulators/compare/isaac-sim-vs-genesis/" : comparisonPath(c.id))}">${esc(c.title)}</a></li>`).join('')}</ul>${group ? `<p class="key">Same reviewed group (${esc(group.label.toLowerCase())}): ${group.profile_ids.filter((id) => id !== p.id).map((id) => { const o = atlas.profiles.find((x) => x.id === id); return `<a href="${esc(linkedProfile(id))}">${esc(o.name)}</a>`; }).join(', ')}.</p>` : ''}</section>` : group ? `<section id="compare"><h2>Same reviewed group</h2><p>${esc(group.label)}: ${group.profile_ids.filter((id) => id !== p.id).map((id) => { const o = atlas.profiles.find((x) => x.id === id); return `<a href="${esc(linkedProfile(id))}">${esc(o.name)}</a>`; }).join(', ')}. ${atlas.comparisons.filter((c) => c.group === group.id).map((c) => `See <a href="${esc(c.id === "isaac-sim-vs-genesis" ? "/simulators/compare/isaac-sim-vs-genesis/" : comparisonPath(c.id))}">${esc(c.title.split(':')[0])}</a>.`).join(' ')}</p></section>` : ''}
<section id="sources" aria-labelledby="h-sources"><h2 id="h-sources">Sources</h2>
<ol class="sources sw-sources">${p.sources.map((s) => `<li id="${esc(srcAnchor(s.id))}">${ext(s.url, s.title)} <span class="dim">${esc(s.locator)}. Accessed ${esc(s.accessed)}.</span></li>`).join('')}</ol>
<p class="key">Official public pages only. <a href="/software/#profiles">All reviewed profiles</a> · <a href="/software/#explore">All Software entries</a>.</p></section>`;
}

// ---------- /software/compare/<id>/ ----------
const cellCites = (cites) => (cites.length ? `<span class="sw-cite">${cites.map((s) => `<a href="${esc(s.url)}" rel="noopener noreferrer" title="${esc(`${s.title}: ${s.locator}`)}">${esc(s.title)}</a>`).join('<span aria-hidden="true"> · </span>')}</span>` : '');

export function renderSoftwareComparison(c, atlas) {
  const v = vocab(atlas);
  const byId = Object.fromEntries(atlas.profiles.map((p) => [p.id, p]));
  const ps = c.profile_ids.map((id) => byId[id]);
  const group = atlas.groups.find((g) => g.id === c.group);
  const others = group.profile_ids.filter((id) => !c.profile_ids.includes(id)).map((id) => byId[id]);
  const head = `<tr><th scope="col">Criterion</th>${ps.map((p) => `<th scope="col"><a href="${esc(linkedProfile(p.id))}">${esc(p.name)}</a></th>`).join('')}</tr>`;
  const rows = c.rows.map((r) => `<tr${r.editorial ? ' class="sw-ed"' : ''}><th scope="row">${esc(r.criterion)}${r.editorial ? '<br><span class="dim">Editorial evaluation plan</span>' : ''}</th>${ps.map((p) => `<td data-label="${esc(p.name)}"><p>${esc(r.cells[p.id].text)}</p>${cellCites(r.cells[p.id].cites)}</td>`).join('')}</tr>`).join('');
  return `<p class="kicker">Compare in context<span class="badge">Free</span></p>
<h1>${esc(c.title)}</h1>
<p class="sw-scope"><b>Reviewed ${esc(c.reviewed_at)}.</b> ${esc(c.scope)}</p>
<ul class="sw-cmp-p">${ps.map((p) => `<li><a href="${esc(linkedProfile(p.id))}">${esc(p.name)}</a><span class="dim">${esc(p.version_scope)}</span></li>`).join('')}</ul>
<section id="decision" aria-labelledby="h-decision"><h2 id="h-decision">Quick decision</h2>
${c.decision.map((d) => `<p class="sw-dec"><b>${esc(d.lead)}</b> ${esc(d.text)} <span class="sw-meta"><span class="sw-kind sw-kind-${esc(d.kind)}">${esc(v.kind[d.kind] ?? d.kind)}</span>${cellCites(d.cites)}</span></p>`).join('\n')}
<p class="key">Conditional advice, not a ranking: the right choice depends on your robot, sensors, hardware and next experiment.</p></section>
<section id="criteria" aria-labelledby="h-criteria"><h2 id="h-criteria">Compare the requirements that affect the decision</h2>
<div class="scroll sw-ct-wrap" role="region" aria-labelledby="h-criteria" tabindex="0"><table class="sw-ct"><caption class="sr">${esc(ps.map((p) => p.name).join(' and '))}, criterion by criterion, with the source of each cell</caption><thead>${head}</thead><tbody>${rows}</tbody></table></div>
<p class="key">${esc(c.editorial_row_note)}</p></section>
<section id="selection-test" aria-labelledby="h-test"><h2 id="h-test">A useful selection test</h2>${c.selection_test.map((t) => `<p>${esc(t)}</p>`).join('')}</section>
<section id="version-scope" aria-labelledby="h-version"><h2 id="h-version">Version and scope notes</h2><ul class="sw-vn">${c.version_notes.map((n) => `<li><p>${esc(n.text)}</p>${cellCites(n.cites)}</li>`).join('')}</ul></section>
${others.length ? `<section id="group"><h2>Same reviewed group</h2><p>${esc(group.label)} also includes ${others.map((p) => `<a href="${esc(linkedProfile(p.id))}">${esc(p.name)}</a>`).join(', ')}, with its own reviewed profile. It is not part of this comparison: no cell here was reviewed for it.</p></section>` : ''}
<p class="key"><a href="/simulators/#comparison">Simulators and experiments</a> · <a href="/software/#profiles">All reviewed profiles</a> · <a href="/software/">Software</a></p>`;
}
