import { otherField } from './model-field.mjs';
// Other Robots, task-led section (Javier, 1 Dec 2026, phase 1): the landing /other-robots/, six family pages, the model
// directory and model pages, the cases and providers pages and the workflow pages, rendered only from the public
// snapshot data/other-robots/atlas.json (tools/export-other-robots.mjs, from six optional master tabs). The legacy list
// of the Other Robots tab keeps its entry pages and moves to /other-robots/archive/ (rendered by build-pages).
// Plain HTML, complete without JavaScript; assets/other-robots.js only filters what is already on the page.
//
// Interpretation, built into the markup:
// - Humanoids stay the editorial centre. A model that already has a canonical page (a Humanoids entry or a legacy entry
//   that is that model) is shown at that page, never as a second identity.
// - Capabilities, roles and availability are what the sources state (maker statements or reported results), not
//   verified performance. A family or task tag is an editorial access, not proof that a robot does the task well.
// - Case status (announced, pilot, operation, research, unconfirmed), who reports it and control mode are separate.
//   A case without an exact model stays in its families and is never evidence for a model it does not name.
// - A workflow is conceptual unless a documented case stands behind it; a conceptual workflow says nothing about
//   whether the platforms it names work together.

import {
  ACTOR_KINDS, ARCHITECTURES, AVAILABILITY, CASE_STATUS, COEXISTENCE, CONTROL_MODES, ENVIRONMENTS, EVIDENCE_ORIGIN,
  FAMILIES, HUMANOID_RELATIONSHIP, LINK_EVIDENCE, LINK_RELATIONS, PROVIDER_ROLES, PURPOSES, READINESS, SCENARIO_STATUS,
  SECTORS, TASKS, TERRITORY_BASIS, caseFamilies,
} from '../server/src/other-robots/atlas.js';
import { familyIcon, taskIcon } from './icons.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const ext = (u, label) => `<a href="${esc(u)}" rel="noopener noreferrer">${esc(label ?? host(u))}</a>`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const fmtDate = (s) => { const [y, m, d] = String(s ?? '').split('-').map(Number); return d ? `${d} ${MONTHS[m - 1]} ${y}` : m ? `${MONTHS[m - 1]} ${y}` : y ? String(y) : ''; };
const label = (vocab, k) => (k ? vocab[k] ?? k : '');
const na = (t = 'Not stated in the sources') => `<span class="na">${esc(t)}</span>`;
const list = (xs, f = String) => (xs?.length ? xs.map(f).join(', ') : '');
const slugify = (s) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const familyCount = (n) => NUMBER_WORDS[n] ?? String(n);
export const OR_PATH = '/other-robots/';
export const OR_PATHS = Object.freeze({
  models: '/other-robots/models/',
  cases: '/other-robots/cases/',
  providers: '/other-robots/providers/',
  archive: '/other-robots/archive/',
  education: '/other-robots/education/',
  family: (id) => `/other-robots/families/${id}/`,
  model: (slug) => `/other-robots/models/${slug}/`,
  workflow: (slug) => `/other-robots/workflows/${slug}/`,
});
// Sub-paths reserved for the section: a legacy entry slug can never take one of them.
export const RESERVED_SLUGS = Object.freeze(['models', 'cases', 'providers', 'archive', 'education', 'families', 'workflows', 'tasks']);

// Tasks of the published cases that name the exact model, minus the model's own tasks. Shared by the pages and the
// home page entry so a task count and a task filter always agree.
export function caseTasksOfModel(snap, id) {
  const own = new Set(snap.models.find((x) => x.model_id === id)?.tasks ?? []);
  return [...new Set(snap.cases.filter((c) => (c.model_ids ?? []).includes(id)).map((c) => c.task))].filter((t) => !own.has(t));
}
const modelHasTask = (snap, x, t) => x.tasks.includes(t) || caseTasksOfModel(snap, x.model_id).includes(t);

// The page model. registry: append-only slugs per OR id (tools/permalinks.json other_robot_atlas); legacy: legacy entry
// pages ({path, name}); companyOfIntegrator: path -> name of the Integrators profile.
// companyPaths: the company pages that exist (/companies/<slug>/); a maker association needs one of them.
export function otherRobotsModel(snap, { registry = {}, legacy = [], integratorName = () => null, companyPaths = new Set() } = {}) {
  const taken = new Set();
  const slugOf = (id, base) => {
    const prev = registry[id] ?? [];
    // The stable id gives the address (OR-M-HELLO-STRETCH-3 -> hello-stretch-3): names and versions may be edited.
    let slug = prev.length ? prev[prev.length - 1] : slugify(id.replace(/^OR-[A-Z]-/, '')) || slugify(base);
    if (taken.has(slug)) slug = `${slug}-${id.toLowerCase()}`;
    taken.add(slug);
    return slug;
  };
  const legacyByPath = new Map(legacy.map((e) => [e.path, e]));
  const models = snap.models.map((m) => {
    const canonical = m.canonical_catalogue_url;
    const kind = canonical?.startsWith('/humanoids/') ? 'humanoid' : canonical?.startsWith('/other-robots/') ? 'legacy' : 'page';
    const slug = kind === 'page' ? slugOf(m.model_id, [m.manufacturer, m.name, m.version].filter(Boolean).join(' ')) : null;
    const legacyEntry = m.legacy_name ? legacy.find((e) => e.name === m.legacy_name) ?? null : null;
    return { ...m, kind, slug, path: kind === 'page' ? OR_PATHS.model(slug) : canonical, legacyEntry, legacyPage: kind === 'legacy' ? legacyByPath.get(canonical) ?? null : null };
  });
  const modelsById = new Map(models.map((m) => [m.model_id, m]));
  const cases = snap.cases.map((c) => ({ ...c, all_families: caseFamilies(c, modelsById), path: `${OR_PATHS.cases}#${c.case_id}` }));
  const providers = snap.providers.map((p) => ({ ...p, path: `${OR_PATHS.providers}#${p.provider_id}`, integrator: p.existing_integrator_url ? { path: p.existing_integrator_url, name: integratorName(p.existing_integrator_url) ?? p.name } : null }));
  const scenarios = snap.scenarios.map((s) => ({ ...s, slug: slugOf(s.scenario_id, s.title), get path() { return OR_PATHS.workflow(this.slug); } }));
  // Published families only, in vocabulary order: a family enters the section once its reviewed row is published.
  const families = Object.keys(FAMILIES).filter((id) => snap.families.some((f) => f.family_id === id)).map((id) => ({ ...snap.families.find((f) => f.family_id === id), id, path: OR_PATHS.family(id) }));
  const byId = new Map([...models.map((m) => [m.model_id, m]), ...cases.map((c) => [c.case_id, c]), ...providers.map((p) => [p.provider_id, p]), ...scenarios.map((s) => [s.scenario_id, s]), ...families.map((f) => [f.id, f])]);
  const m = { snap, models, modelsById, cases, providers, scenarios, families, links: snap.links, byId };
  m.casesOfModel = (id) => cases.filter((c) => (c.model_ids ?? []).includes(id));
  // Tasks documented by a published case that names this exact model, apart from the model's own tasks (16 Dec 2026):
  // a pilot makes the model findable under that task, never a maker task, a capability or an availability.
  m.caseTasksOf = (id) => caseTasksOfModel(snap, id);
  m.providersOfModel = (id) => providers.filter((p) => (p.platforms ?? []).includes(id));
  m.linksOf = (id) => snap.links.filter((l) => l.from_id === id || l.to_id_or_url === id);
  m.inFamily = (fid) => ({
    models: models.filter((x) => x.families.includes(fid)),
    cases: cases.filter((c) => c.all_families.includes(fid)),
    providers: providers.filter((p) => p.families.includes(fid)),
    scenarios: scenarios.filter((s) => (s.related_ids ?? []).includes(fid) || (s.steps ?? []).some((st) => (st.actor?.kind === 'robot_family' && st.actor.ref === fid) || (st.actor?.kind === 'robot_model' && modelsById.get(st.actor.ref)?.families.includes(fid)))),
  });
  // Maker associations (Javier, 2 Dec 2026): a company page lists the Other Robots models of a provider only when that
  // provider's roles include manufacturer, it has exactly one reviewed related_page link to an existing company page,
  // and its platforms name the models by id. Never from a maker name, an integrator's platform list or a website. A
  // model claimed for two different companies is attributed to neither. Humanoid models stay with the Humanoids list.
  // Only a documented link counts: a conceptual or merely announced link never establishes who makes a model.
  const makerLinks = (pid) => [...new Set(snap.links.filter((l) => l.relation === 'related_page' && l.evidence_status === 'documented' && l.from_id === pid && /^\/companies\/[a-z0-9-]+\/$/.test(l.to_id_or_url ?? '')).map((l) => l.to_id_or_url))];
  const claims = new Map();
  for (const p of providers) {
    if (!(p.roles ?? []).includes('manufacturer')) continue;
    const to = makerLinks(p.provider_id);
    if (to.length !== 1 || !companyPaths.has(to[0])) continue;
    for (const id of p.platforms ?? []) { const x = modelsById.get(id); if (x && x.kind !== 'humanoid') (claims.get(id) ?? claims.set(id, new Set()).get(id)).add(to[0]); }
  }
  const makerOfModel = new Map([...claims].filter(([, set]) => set.size === 1).map(([id, set]) => [id, [...set][0]]));
  m.makerCompanyOf = (id) => makerOfModel.get(id) ?? null;
  m.makerModelsOf = (companyPath) => models.filter((x) => makerOfModel.get(x.model_id) === companyPath).sort((a, b) => a.name.localeCompare(b.name) || String(a.version ?? '').localeCompare(String(b.version ?? '')) || a.model_id.localeCompare(b.model_id));
  m.tasksOfProvider = (p) => [...new Set([...(p.tasks ?? []), ...(p.platforms ?? []).flatMap((id) => modelsById.get(id)?.tasks ?? [])])];
  m.tasks = shownTasks(snap);
  return m;
}

// Every page path of the section (sitemap, registry). Models shown at a canonical page of their own are not listed.
export function otherRobotsPaths(m) {
  return [OR_PATHS.models, OR_PATHS.cases, OR_PATHS.providers, OR_PATHS.archive, OR_PATHS.education, ...m.families.map((f) => f.path), ...m.models.filter((x) => x.kind === 'page').map((x) => x.path), ...m.scenarios.map((s) => s.path)];
}

// ---- Shared pieces.
const chip = (t, cls = '') => `<span class="orx-chip${cls ? ` ${cls}` : ''}">${esc(t)}</span>`;
const statusChip = (s) => chip(label(CASE_STATUS, s), `orx-st-${s}`);
function refLink(m, ref) {
  if (!ref) return '';
  if (/^OR-|^[a-z]+-[a-z-]+$/.test(ref) && m.byId.has(ref)) { const r = m.byId.get(ref); return `<a href="${esc(r.path)}">${esc(r.name ?? r.title ?? r.case_id)}</a>`; }
  if (ref.startsWith('/')) return `<a href="${esc(ref)}">${esc(ref)}</a>`;
  return ext(ref);
}
// Reviewed relations of one record (Other Robot Links), in both directions, with their label, relation and evidence
// status. A context link is not documented compatibility: only a relation marked documented reports one. skip: targets
// already shown as the record's canonical link (its Deployments case, its Integrators profile).
export function relatedHtml(m, id, { skip = [], heading = 'Related', level = 'h3' } = {}) {
  const items = m.links.filter((l) => (l.from_id === id || l.to_id_or_url === id) && !skip.includes(l.to_id_or_url));
  if (!items.length) return '';
  return `<div class="orx-related"><${level}>${esc(heading)}</${level}><ul>${items.map((l) => {
    const other = l.from_id === id ? l.to_id_or_url : l.from_id;
    const target = m.byId.get(other);
    const link = target ? `<a href="${esc(target.path)}">${esc(target.name ?? target.title)}</a>` : other.startsWith('/') ? `<a href="${esc(other)}">${esc(l.label)}</a>` : ext(other, l.label);
    const text = target ? `${esc(l.label)}: ${link}` : link;
    return `<li data-or-link="${esc(l.link_id)}">${text} <span class="dim">(${esc(LINK_RELATIONS[l.relation].toLowerCase())}; ${esc(LINK_EVIDENCE[l.evidence_status].toLowerCase())})</span>${l.evidence_status !== 'conceptual' ? sourcesHtml(l.sources, 'Link sources') : ''}</li>`;
  }).join('')}</ul><p class="orx-scope">Context links. A link marked conceptual or announced does not mean the systems work together.</p></div>`;
}
export function sourcesHtml(sources, heading = 'Sources') {
  if (!sources?.length) return '';
  return `<details class="orx-sources"><summary>${esc(heading)} (${sources.length})</summary><ol>${sources.map((s) => `<li>${ext(s.url, s.title)} <span class="dim">· ${esc(s.publisher)}${s.published_at ? `, ${esc(fmtDate(s.published_at))}` : ''} · ${esc(s.locator)} · checked ${esc(fmtDate(s.checked_at))}</span><br><span class="orx-scope">Supports: ${esc(s.claim_scope)}</span></li>`).join('')}</ol></details>`;
}
const limits = (t) => (t ? `<p class="orx-limits"><b>Limits:</b> ${esc(t)}</p>` : '');
const dataAttrs = (tasks, families) => ` data-orf-item data-tasks="${esc((tasks ?? []).join(' '))}" data-families="${esc((families ?? []).join(' '))}"`;

function modelCard(m, x) {
  const where = x.kind === 'humanoid' ? '<span class="orx-tag">Humanoids profile</span>' : '';
  const cases = m.casesOfModel(x.model_id).length;
  const caseTasks = m.caseTasksOf(x.model_id);
  return `<li class="orx-card"${dataAttrs([...x.tasks, ...caseTasks], x.families)}>
<p class="orx-card-k">${esc(x.manufacturer)}${x.version ? ` · ${esc(x.version)}` : ''}</p>
<h3 class="orx-card-t"><a href="${esc(x.path)}">${esc(x.name)}</a> ${where}</h3>
<p class="orx-chips">${x.tasks.map((t) => chip(TASKS[t])).join('')}${caseTasks.map((t) => `<span class="orx-chip orx-chip-case" title="Task documented by a case that names this model; not a maker task or availability">${esc(TASKS[t])} · in a case</span>`).join('')}</p>
<dl class="orx-mini"><dt>Architecture</dt><dd>${x.architecture ? esc(ARCHITECTURES[x.architecture]) : na('Not stated')}</dd><dt>Availability</dt><dd>${x.availability ? esc(AVAILABILITY[x.availability]) : na('Not established')}</dd><dt>Cases here</dt><dd>${cases ? `${cases} with this exact model` : na('None with this exact model')}</dd></dl>
</li>`;
}

// showId: the stable case ID as plain, selectable text (full cards of /other-robots/cases/ only). The card already
// wraps long values (assets/other-robots.css: .orx-case overflow-wrap, .orx-mini dd min-width), so it never overflows.
function caseItem(m, c, { compact = false, showId = false } = {}) {
  const models = (c.model_ids ?? []).map((id) => m.modelsById.get(id)).filter(Boolean);
  const hc = c.humanoid_coexistence ?? {};
  const coexist = hc.kind === 'documented'
    ? `${esc(hc.note)} ${hc.humanoid_path ? `<a href="${esc(hc.humanoid_path)}">Humanoid profile</a>` : `<span class="dim">Reported humanoid: ${esc(hc.reported_humanoid)}; no exact catalogue page for that generation.</span>`}`
    : hc.kind === 'conceptual' ? `<span class="dim">Conceptual only:</span> ${esc(hc.note ?? '')}` : na('None reported');
  const body = c.existing_deployment_url
    ? `<p><a href="${esc(c.existing_deployment_url)}">Explore the deployment case and its sources</a> · <a href="${DEPLOYMENTS_OTHER_ROBOTS}#${esc(c.existing_deployment_url.split('/').filter(Boolean).pop())}">In Deployments: Other robots</a></p>`
    : `<p>${esc(c.description)}</p><p><a href="${DEPLOYMENTS_OTHER_ROBOTS}#${esc(c.case_id)}">In Deployments: Other robots</a></p>`;
  return `<li class="orx-case" id="${esc(c.case_id)}"${dataAttrs([c.task], c.all_families)}>
<p class="orx-card-k">${statusChip(c.status)} ${esc(SECTORS[c.sector])}${c.country ? ` · ${esc(c.country)}` : ''}${c.reported_date ? ` · reported ${esc(fmtDate(c.reported_date))}` : ''}</p>
<h3 class="orx-case-t">${esc(c.title)}</h3>
<dl class="orx-mini">
${showId && !compact ? `<dt>Case ID</dt><dd><code class="orx-case-id" translate="no">${esc(c.case_id)}</code></dd>\n` : ''}<dt>Operator</dt><dd>${esc(c.operator)}${c.site ? `, ${esc(c.site)}` : ''}</dd>
<dt>Robot</dt><dd>${models.length ? models.map((x) => `<a href="${esc(x.path)}">${esc(x.manufacturer)} ${esc(x.name)}</a>`).join(', ') : `${na('Exact model or generation not linked in this atlas')} <span class="dim">(${esc(list(c.all_families.map((f) => FAMILIES[f])))})</span>`}</dd>
<dt>Task</dt><dd>${esc(TASKS[c.task])}</dd>
<dt>Reported by</dt><dd>${esc(EVIDENCE_ORIGIN[c.evidence_origin])}</dd>
<dt>Control</dt><dd>${c.control_mode ? esc(CONTROL_MODES[c.control_mode]) : na()}</dd>
<dt>With humanoids</dt><dd>${compact ? (hc.kind === 'none_reported' || !hc.kind ? na('None reported') : esc(COEXISTENCE[hc.kind])) : coexist}</dd>
</dl>
${compact ? '' : body}${compact ? `<p class="orx-more"><a href="${esc(c.path)}">Case, sources and limits</a> · <a href="${DEPLOYMENTS_OTHER_ROBOTS}#${esc(c.existing_deployment_url ? c.existing_deployment_url.split('/').filter(Boolean).pop() : c.case_id)}">In Deployments: Other robots</a></p>` : `${relatedHtml(m, c.case_id, { skip: [c.existing_deployment_url].filter(Boolean), level: 'h4' })}${limits(c.limitations)}${sourcesHtml(c.sources)}`}
</li>`;
}

function providerItem(m, p, { compact = false } = {}) {
  const name = p.integrator ? `<a href="${esc(p.integrator.path)}">${esc(p.name)}</a>` : p.official_url ? ext(p.official_url, p.name) : esc(p.name);
  const platforms = (p.platforms ?? []).map((id) => m.modelsById.get(id)).filter(Boolean);
  return `<li class="orx-prov" id="${esc(p.provider_id)}"${dataAttrs(m.tasksOfProvider(p), p.families)}>
<p class="orx-card-k">${esc(list(p.roles.map((r) => PROVIDER_ROLES[r])))}</p>
<h3 class="orx-case-t">${name}${p.integrator ? ' <span class="orx-tag">Integrators profile</span>' : ''}</h3>
<dl class="orx-mini">
<dt>Platforms</dt><dd>${platforms.length ? platforms.map((x) => `<a href="${esc(x.path)}">${esc(x.name)}</a>`).join(', ') : na('No platform documented here')}</dd>
<dt>Territory</dt><dd>${p.territory_basis === 'not_established' ? na('Not established') : `${esc(list(p.service_territories))} <span class="dim">(${esc(TERRITORY_BASIS[p.territory_basis])})</span>`}</dd>
${compact ? '' : `<dt>Families</dt><dd>${esc(list(p.families.map((f) => FAMILIES[f])))}</dd>`}
</dl>
${compact ? `<p class="orx-more"><a href="${esc(p.path)}">Evidence, sources and limits</a></p>` : `${(p.project_evidence ?? []).length ? `<ul class="orx-ev">${p.project_evidence.map((e) => `<li>${esc(e.text)} ${e.case_id && m.byId.has(e.case_id) ? `<a href="${esc(m.byId.get(e.case_id).path)}">Case</a>` : e.source_url ? ext(e.source_url, 'Source') : ''}</li>`).join('')}</ul>` : ''}${relatedHtml(m, p.provider_id, { skip: [p.existing_integrator_url].filter(Boolean), level: 'h4' })}${limits(p.limitations)}${sourcesHtml(p.sources)}`}
</li>`;
}

// The filter bar: hidden without JavaScript (everything is then listed), revealed by assets/other-robots.js.
function filterBar(id, { withFamily = true, families = Object.keys(FAMILIES), tasks = CORE_TASKS } = {}) {
  return `<div class="orx-filter" data-orf-bar hidden>
<label>Task <select data-orf-task aria-controls="${id}"><option value="">All tasks</option>${tasks.map((k) => `<option value="${k}">${esc(TASKS[k])}</option>`).join('')}</select></label>
${withFamily ? `<label>Family <select data-orf-family aria-controls="${id}"><option value="">All families</option>${families.map((k) => `<option value="${k}">${esc(FAMILIES[k])}</option>`).join('')}</select></label>` : ''}
<button type="button" data-orf-reset>Reset</button>
<p class="orx-status" data-orf-status role="status" aria-live="polite"></p>
</div>`;
}
const group = (key, title, items, empty, more = '', { disclose = false } = {}) => (disclose
  // Landing only (Codex, 1 Dec 2026): a closed native disclosure per group, opened by a task or family choice; the
  // records stay in the HTML and open without JavaScript too.
  ? `<details class="orx-group orx-disclose" data-orf-group="${key}" data-orf-disclose><summary><h3>${esc(title)} <span class="dim" data-orf-count>(${items.length})</span></h3></summary>${items.length ? `<ul class="orx-${key}">${items.join('')}</ul>` : ''}<p class="orx-empty" data-orf-empty${items.length ? ' hidden' : ''}>${esc(empty)}</p></details>${more}`
  : `<section class="orx-group" data-orf-group="${key}"><h3>${esc(title)} <span class="dim" data-orf-count>(${items.length})</span></h3>${items.length ? `<ul class="orx-${key}">${items.join('')}</ul>` : ''}<p class="orx-empty" data-orf-empty${items.length ? ' hidden' : ''}>${esc(empty)}</p>${more}</section>`);

// The six tasks of phase 1 are always shown; a task added later (interact, 1 Dec 2026) appears once a published model,
// case or provider names it, so the section never offers a task with nothing behind it.
const CORE_TASKS = ['transport', 'manipulate', 'clean', 'inspect', 'deliver', 'learn'];
export function shownTasks(snap) {
  const named = new Set([...snap.models.flatMap((x) => x.tasks ?? []), ...snap.cases.map((c) => c.task), ...snap.providers.flatMap((p) => p.tasks ?? [])]);
  return Object.keys(TASKS).filter((k) => CORE_TASKS.includes(k) || named.has(k));
}
const TASK_TEXT = {
  transport: 'Move goods, carts, totes and materials between places.',
  manipulate: 'Pick, place, assemble and handle objects.',
  clean: 'Clean floors and surfaces.',
  inspect: 'Patrol, read gauges, scan and record conditions.',
  deliver: 'Bring items to people, rooms or doors.',
  learn: 'Teach, research and prototype.',
  interact: 'Greet, guide and answer people in shops, venues and public spaces.',
  cultivate: 'Seed, weed and care for crops, including crop treatment.',
};
const READINESS_TEXT = {
  process_measurement: 'Measure the current task first: volumes, times, variation and errors, so a scenario has a baseline.',
  task_exceptions: 'List what goes wrong today and who resolves it; exceptions decide how much people stay involved.',
  handoffs: 'Define each handoff between robots, people and systems: where, when and who confirms it.',
  access_doors_elevators: 'Check doors, lifts, ramps, aisles and floors the robot must cross.',
  charging: 'Plan charging points, times and what covers the task while a robot charges.',
  connectivity: 'Check network coverage where the robot works and what it does if the connection drops.',
  wms_mes_erp: 'Decide what the robot needs from warehouse, production or business systems, and who integrates it.',
  risk_assessment: 'Assess the risks of the task at the site; a robot’s documentation does not replace it.',
  training: 'Train the people who work with, supervise and recover the robot.',
  maintenance: 'Agree maintenance, spare parts and response times before the pilot.',
};

// The Other robots view of Deployments (tools/robot-scope-view.mjs): every case here is listed there, once.
export const DEPLOYMENTS_OTHER_ROBOTS = '/deployments/other-robots/';
const relatedNav = `<ul class="orx-rel">
<li><a href="${DEPLOYMENTS_OTHER_ROBOTS}">Deployments: Other robots</a><span>These cases next to the Deployments cases, by task</span></li>
<li><a href="/deployments/#economics">Economics and ROI scenarios</a><span>Cost per accepted task, in your own numbers</span></li>
<li><a href="/deployments/safety/">Safety &amp; Standards</a><span>Standards, evidence and the site risk assessment</span></li>
<li><a href="/deployments/#agente">AGENTE</a><span>Robot integration diagnostic method</span></li>
<li><a href="/integrators/">Integrators</a><span>Providers for humanoid robots</span></li>
</ul>`;
const techNav = `<ul class="orx-rel">
<li><a href="/components/">Components</a><span>Actuators, reducers, sensors, hands</span></li>
<li><a href="/software/">Software</a><span>Robot software and foundation models</span></li>
<li><a href="/simulators/">Simulators</a><span>Simulation for training and testing</span></li>
<li><a href="/datasets/">Datasets</a><span>Robot learning data</span></li>
<li><a href="/benchmarks/">Benchmarks</a><span>How robot skills are evaluated</span></li>
<li><a href="/wiki/">Wiki</a><span>Robotics concepts</span></li>
</ul>`;

// ---- Landing.
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export function renderLanding(m, { legacyCounts, head }) {
  const taskCount = (t) => ({ models: m.models.filter((x) => modelHasTask(m.snap, x, t)).length, cases: m.cases.filter((c) => c.task === t).length });
  const models = m.models.map((x) => modelCard(m, x));
  const cases = m.cases.map((c) => caseItem(m, c, { compact: true }));
  const providers = m.providers.map((p) => providerItem(m, p, { compact: true }));
  return `${head}
<p class="orx-centre">Specialised robots can automate defined tasks today. Explore what they do, where they are used and how they could complement versatile humanoids. Deployment records link to dated sources; proposed shared workflows are marked conceptual.</p>
<nav class="orx-jump" aria-label="On this page"><a href="#tasks">Tasks</a><a href="#families">Families</a><a href="#results">Models, cases, providers</a><a href="#workflows">Workflows</a><a href="#readiness">Readiness and economics</a><a href="#technology">Shared technology</a><a href="#archive">Archive</a></nav>
<nav class="orx-directories" aria-label="Education"><span>Learning and teaching</span><a href="${OR_PATHS.education}">Education: open robot projects and educational robots</a></nav>
<section id="tasks" class="orx-sec"><h2>Start with a task</h2>
<ul class="orx-taskstrip">${m.tasks.map((k) => [k, TASKS[k]]).map(([k, v]) => { const n = taskCount(k); return `<li><a href="?task=${k}#results" data-orf-pick="${k}">${taskIcon(k, { size: 44, cls: 'orx-ti' })}<span class="orx-task-t">${esc(v)}</span><span class="orx-task-d">${esc(TASK_TEXT[k])}</span><span class="orx-task-n">${plural(n.models, 'model')} · ${plural(n.cases, 'case')}</span></a></li>`; }).join('')}</ul>
<p class="key">Open a model to check its capabilities, operating conditions and evidence.</p></section>
<section id="families" class="orx-sec"><h2>${familyCount(m.families.length)} families</h2><p class="key">Families are ways in and may overlap. Architecture, task, sector and maturity are recorded separately.</p>
<ul class="orx-famdir">${m.families.map((f) => { const n = m.inFamily(f.id); return `<li><a href="${f.path}">${familyIcon(f.id, { size: 36, cls: 'orx-fi' })}<span class="orx-famdir-b"><span class="orx-famdir-t">${esc(f.title ?? FAMILIES[f.id])}</span><span class="orx-famdir-n">${plural(n.models.length, 'model')} · ${plural(n.cases.length, 'case')} · ${plural(n.providers.length, 'provider')}</span></span><span class="orx-famdir-go" aria-hidden="true">&#8594;</span></a></li>`; }).join('')}</ul></section>
<section id="results" class="orx-sec" data-orf>
<h2>Models, cases and providers</h2>
<div class="orx-results-panel">
${filterBar('results', { families: m.families.map((f) => f.id), tasks: m.tasks })}
${group('models', 'Robot models', models, 'No model matches this task and family yet.', '', { disclose: true })}
${group('cases', 'Real cases', cases, 'No documented case matches this task and family yet.', '', { disclose: true })}
${group('providers', 'Providers', providers, 'No provider matches this task and family yet.', '', { disclose: true })}
<nav class="orx-directories" aria-label="Full directories"><span>Full directories</span><a href="${OR_PATHS.models}">Models</a><a href="${OR_PATHS.cases}">Cases</a><a href="${OR_PATHS.providers}">Providers</a><a href="${OR_PATHS.education}">Education</a></nav>
</div>
</section>

<section id="workflows" class="orx-sec"><h2>Workflows with humanoids</h2><p class="key">Each workflow follows a task from robot or person to handoff, exception and human oversight. A conceptual workflow is an illustration, not a documented deployment, and does not mean the platforms named work together.</p>
<ol class="orx-wflist">${m.scenarios.map((s) => `<li><a href="${s.path}"><span class="orx-wf-k">${chip(SCENARIO_STATUS[s.status], `orx-sc-${s.status}`)} ${esc(SECTORS[s.sector])}</span><span class="orx-wf-t">${esc(s.title)}</span><span class="orx-wf-d">${esc(s.humanoid_role)}</span></a></li>`).join('')}</ol></section>
<section id="readiness" class="orx-sec"><h2>Readiness and economics</h2><p class="key">Before comparing robots, prepare the process. Reusing a robot, a map or an integration later depends on actual compatibility, not on a promise that it will carry over.</p>
<ul class="orx-ready">${Object.entries(READINESS).map(([k, v]) => `<li><b>${esc(v)}</b> ${esc(READINESS_TEXT[k])}</li>`).join('')}</ul>
${relatedNav}</section>
<section id="technology" class="orx-sec"><h2>Shared technology</h2><p class="key">Many parts and tools are shared between specialised robots and humanoids: actuators and sensors, simulation, learning data and evaluation.</p>${techNav}</section>
<section id="archive" class="orx-sec"><h2>Archive: the earlier list</h2><p>All ${legacyCounts.total} entries of the earlier Other Robots list stay free, each at its own address: ${legacyCounts.other} general entries and ${legacyCounts.edu} educational robots. Some are makers, projects or kits rather than robot models. <a href="${OR_PATHS.archive}">Open the archive</a>. The educational robots are also searchable with the open robot projects on <a href="${OR_PATHS.education}">Education</a>.</p></section>
<p class="meta">Research as of ${esc(fmtDate(m.snap.exported_at.slice(0, 10)))}: ${m.models.length} models, ${m.cases.length} cases, ${m.providers.length} providers and ${m.scenarios.length} workflows, each with its sources. Free.</p>`;
}

// ---- Family page.
export function renderFamily(m, f) {
  const n = m.inFamily(f.id);
  const rel = (kind) => n.models.filter((x) => x.humanoid_relationship?.kind === kind);
  const statusCount = Object.keys(CASE_STATUS).map((s) => [s, n.cases.filter((c) => c.status === s).length]).filter(([, k]) => k);
  const techLinks = m.links.filter((l) => ['uses_component', 'runs_software'].includes(l.relation) && n.models.some((x) => x.model_id === l.from_id));
  return `<header class="orx-head"><p class="kicker">Other Robots · family</p><h1>${esc(f.title)}</h1><p class="lede">${esc(f.overview)}</p>
<nav class="orx-jump" aria-label="On this page"><a href="#use-cases">Use cases</a><a href="#models">Models</a><a href="#cases">Real cases</a><a href="#providers">Providers</a><a href="#humanoids">With humanoids</a><a href="#technology">Technology</a><a href="#requirements">Requirements</a><a href="#evidence">Evidence</a></nav></header>
<section id="use-cases" class="orx-sec"><h2>Use cases</h2><ul>${f.use_cases.map((u) => `<li>${esc(u)}</li>`).join('')}</ul></section>
<section id="models" class="orx-sec" data-orf><h2>Models</h2>${filterBar('models', { withFamily: false, tasks: m.tasks })}${group('models', 'Robot models in this family', n.models.map((x) => modelCard(m, x)), 'No model of this family is documented for this task yet.')}</section>
<section id="cases" class="orx-sec" data-orf><h2>Real cases</h2>${filterBar('cases', { withFamily: false, tasks: m.tasks })}${group('cases', 'Cases', n.cases.map((c) => caseItem(m, c)), 'No case of this family is documented for this task yet.')}</section>
<section id="providers" class="orx-sec"><h2>Providers</h2>${n.providers.length ? `<ul class="orx-providers">${n.providers.map((p) => providerItem(m, p, { compact: true })).join('')}</ul>` : '<p class="na">No provider of this family is documented yet. That is a gap in our research, not evidence that none exists.</p>'}</section>
<section id="humanoids" class="orx-sec"><h2>Working with humanoids</h2><p>${esc(f.humanoid_question)}</p>
${Object.keys(HUMANOID_RELATIONSHIP).filter((k) => k !== 'none_stated' && rel(k).length).map((k) => `<p><b>${esc(HUMANOID_RELATIONSHIP[k])}:</b> ${rel(k).map((x) => `<a href="${esc(x.path)}">${esc(x.name)}</a>`).join(', ')}</p>`).join('')}
${n.scenarios.length ? `<p>Workflows: ${n.scenarios.map((s) => `<a href="${s.path}">${esc(s.title)}</a> (${esc(SCENARIO_STATUS[s.status].toLowerCase())})`).join(', ')}.</p>` : ''}</section>
${relatedHtml(m, f.id, { heading: 'Related across Why Humanoid?', level: 'h2' }) ? `<section id="related" class="orx-sec">${relatedHtml(m, f.id, { heading: 'Related across Why Humanoid?', level: 'h2' })}</section>` : ''}
<section id="technology" class="orx-sec"><h2>Shared technology</h2>${techLinks.length ? `<ul>${techLinks.map((l) => `<li>${esc(l.label)}: ${refLink(m, l.to_id_or_url)} <span class="dim">(${esc(LINK_EVIDENCE[l.evidence_status].toLowerCase())})</span></li>`).join('')}</ul>` : ''}${techNav}</section>
<section id="requirements" class="orx-sec"><h2>Requirements and economics</h2>${f.requirements?.length ? `<ul>${f.requirements.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}${relatedNav}</section>
<section id="evidence" class="orx-sec"><h2>Current evidence</h2><p>${n.models.length} models, ${n.cases.length} cases${statusCount.length ? ` (${statusCount.map(([s, k]) => `${k} ${CASE_STATUS[s].toLowerCase()}`).join(', ')})` : ''} and ${n.providers.length} providers are documented here. This is the first phase of the section, not a census of the family.</p>${limits(f.limitations)}</section>
<p class="orx-back"><a href="${OR_PATH}">All Other Robots tasks and families</a></p>`;
}

// ---- Model profile (its own page, or a section on the legacy entry page that already is this model).
export function renderModelProfile(m, x, { asSection = false } = {}) {
  const h = asSection ? 'h3' : 'h2';
  const cases = m.casesOfModel(x.model_id);
  const providers = m.providersOfModel(x.model_id);
  const hr = x.humanoid_relationship ?? {};
  const kv = [
    ['Manufacturer', m.makerCompanyOf?.(x.model_id) ? `<a href="${esc(m.makerCompanyOf(x.model_id))}">${esc(x.manufacturer)}</a> <span class="dim">(company page)</span>` : esc(x.manufacturer)],
    ['Version', x.version ? esc(x.version) : na('Not stated')],
    ['Families', list(x.families, (f) => `<a href="${OR_PATHS.family(f)}">${esc(FAMILIES[f])}</a>`)],
    ['Architecture', x.architecture ? esc(ARCHITECTURES[x.architecture]) : na()],
    ['Tasks', esc(list(x.tasks.map((t) => TASKS[t])))],
    ...(m.caseTasksOf(x.model_id).length ? [['Tasks in documented cases', `${esc(list(m.caseTasksOf(x.model_id).map((t) => TASKS[t])))} <span class="dim">(from cases that name this model, listed below; not a maker task, capability or availability)</span>`]] : []),
    ['Purposes', x.purposes?.length ? esc(list(x.purposes.map((p) => PURPOSES[p]))) : na()],
    ['Environments', x.environments?.length ? esc(list(x.environments.map((e) => ENVIRONMENTS[e]))) : na()],
    ['Control', x.control_mode ? esc(CONTROL_MODES[x.control_mode]) : na()],
    ['Human assistance', x.human_assistance ? esc(x.human_assistance) : na()],
    ['Availability', x.availability ? `${esc(AVAILABILITY[x.availability])} <span class="dim">(as the sources state it)</span>` : na('Not established')],
    ['Commercial terms', x.commercial_terms?.length ? x.commercial_terms.map((t) => `${esc(t.terms)} <span class="dim">(as of ${esc(fmtDate(t.as_of))}, ${ext(t.source_url, 'source')})</span>`).join('<br>') : na('No dated terms recorded')],
    ['Website', x.official_url ? ext(x.official_url) : na('Not recorded')],
  ];
  return `${asSection ? `<section class="orx-sec" id="model-profile"><h2>Model profile</h2>` : ''}
${otherField(x,cases,h)}<dl class="kv">${kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>
<${h}>Capabilities as the sources state them</${h}>${x.capabilities?.length ? `<ul>${x.capabilities.map((c) => `<li>${esc(c)}</li>`).join('')}</ul><p class="key">Maker statements or results as their sources report them, not verified by Why Humanoid?.</p>` : `<p>${na('No capability recorded')}</p>`}
<${h}>Requirements</${h}>${x.requirements?.length ? `<ul>${x.requirements.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : `<p>${na()}</p>`}
<${h}>With humanoids</${h}><p><b>${esc(HUMANOID_RELATIONSHIP[hr.kind] ?? '')}.</b> ${esc(hr.note ?? '')}</p>
<${h}>Cases with this exact model</${h}>${cases.length ? `<ul class="orx-cases">${cases.map((c) => caseItem(m, c, { compact: true })).join('')}</ul>` : `<p>${na('No case with this exact model is documented yet')}</p>`}
<${h}>Providers</${h}>${providers.length ? `<ul class="orx-providers">${providers.map((p) => providerItem(m, p, { compact: true })).join('')}</ul>` : `<p>${na('No provider documented for this model yet')}</p>`}
${relatedHtml(m, x.model_id, { level: h })}
${limits(x.limitations)}${sourcesHtml(x.sources)}${asSection ? '</section>' : ''}`;
}

// ---- Researched models on a legacy entry page (Javier, 1 Dec 2026, thin legacy pages). A legacy entry often names a
// maker or a family; the models that relate to it are only those tied to it explicitly: the model's reviewed LEGACY NAME
// resolves exactly to this entry, or a reviewed related_page link goes from the model to this address. Never a website
// host, a maker name or a mention in a description. A model that IS this entry (CANONICAL CATALOGUE URL) is shown as
// the page's own profile, never again here. Each summary uses only the model's published fields and links to the
// model's single canonical page for its cases, providers and relations.
export function legacyRelatedModels(m, legacyPath) {
  const linkOf = (x) => m.links.find((l) => l.relation === 'related_page' && l.from_id === x.model_id && l.to_id_or_url === legacyPath) ?? null;
  return m.models
    .filter((x) => x.path !== legacyPath)
    .map((x) => ({ x, byName: x.legacyEntry?.path === legacyPath, link: linkOf(x) }))
    .filter((r) => r.byName || r.link)
    .sort((a, b) => a.x.manufacturer.localeCompare(b.x.manufacturer) || a.x.name.localeCompare(b.x.name) || a.x.model_id.localeCompare(b.x.model_id));
}

function relatedSummary(m, { x, link }) {
  const cases = m.casesOfModel(x.model_id).length;
  const providers = m.providersOfModel(x.model_id).length;
  const where = x.kind === 'humanoid' ? ' <span class="orx-tag">Humanoids profile</span>' : '';
  // Plain wording for the visitor; only a relation its sources do not document says so (never implied compatibility).
  const qualified = link && link.evidence_status !== 'documented' ? ` Its sources only report this relation as ${LINK_EVIDENCE[link.evidence_status].toLowerCase()}; it is not documented.` : '';
  const kv = [
    ['Version', x.version ? esc(x.version) : na('Not stated')],
    ['Tasks', esc(list(x.tasks.map((t) => TASKS[t])))],
    ['Architecture', x.architecture ? esc(ARCHITECTURES[x.architecture]) : na()],
    ['Control', x.control_mode ? esc(CONTROL_MODES[x.control_mode]) : na()],
    ['Availability', x.availability ? `${esc(AVAILABILITY[x.availability])} <span class="dim">(as the sources state it)</span>` : na('Not established')],
    ['Cases and providers in this atlas', `${cases ? `${cases} ${cases === 1 ? 'case' : 'cases'} with this exact model` : 'No case with this exact model linked yet'}; ${providers ? `${providers} ${providers === 1 ? 'provider' : 'providers'}` : 'no provider linked yet'}`],
  ];
  return `<article class="orx-legacy-model" data-or-model="${esc(x.model_id)}">
<h3><a href="${esc(x.path)}">${esc(x.name)}</a> <em>by ${esc(x.manufacturer)}</em>${where}</h3>
<dl class="kv">${kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>
${x.capabilities?.length ? `<p><b>Capabilities as the sources state them:</b></p><ul>${x.capabilities.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : `<p><b>Capabilities:</b> ${na('No capability recorded')}</p>`}
${x.requirements?.length ? `<p><b>Requirements:</b></p><ul>${x.requirements.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
${limits(x.limitations)}${sourcesHtml(x.sources)}
<p class="orx-scope">${esc(x.name)} relates to this entry.${esc(qualified)} <a href="${esc(x.path)}">Full ${esc(x.name)} profile</a>, with its cases, providers and related pages.</p>
</article>`;
}

// '' for every legacy entry without an explicit relation.
export function renderLegacyRelated(m, legacyPath) {
  const rows = legacyRelatedModels(m, legacyPath);
  if (!rows.length) return '';
  const n = rows.length;
  return `<section class="orx-sec" id="researched-models"><h2>Researched models</h2>
<p>This entry is kept as recorded in the earlier list; it may name a maker, a project or a family rather than one model. ${n === 1 ? 'One researched model relates' : `${familyCount(n)} researched models relate`} to it. Each summary comes from the model's own record, with its sources; capabilities are maker statements or reported results, not verified by Why Humanoid?.</p>
${rows.map((r) => relatedSummary(m, r)).join('\n')}
</section>`;
}

export function renderModelPage(m, x, { purchases = '', deployments = '' } = {}) {
  const legacy = x.legacyEntry ? `<p class="note">The earlier Other Robots list records <a href="${esc(x.legacyEntry.path)}">${esc(x.legacyEntry.name)}</a>, which may name the maker, a project or a family rather than this model.</p>` : '';
  return `<header class="orx-head"><p class="kicker">Other Robots · robot model</p><h1>${esc(x.name)} <em>by ${esc(x.manufacturer)}</em></h1>${legacy}</header>
${purchases ? `${purchases}\n` : ''}${renderModelProfile(m, x)}${deployments}
<p class="orx-back"><a href="${OR_PATHS.models}">All models</a> · <a href="${OR_PATH}">Other Robots</a></p>`;
}

export function renderModelsDirectory(m) {
  return `<header class="orx-head"><p class="kicker">Other Robots</p><h1>Robot models</h1><p class="lede">${m.models.length} researched models with their sources. Models that already have a Humanoids profile are shown there.</p></header>
<section class="orx-sec" data-orf>${filterBar('models', { families: m.families.map((f) => f.id), tasks: m.tasks })}${group('models', 'Models', m.models.map((x) => modelCard(m, x)), 'No model matches this task and family yet.')}</section>
<p class="orx-back"><a href="${OR_PATH}">Other Robots</a> · <a href="${OR_PATHS.education}">Education</a></p>`;
}
export function renderCasesPage(m) {
  return `<header class="orx-head"><p class="kicker">Other Robots</p><h1>Real cases</h1><p class="lede">${m.cases.length} cases from public sources, each with its status, who reports it and its limits. A case that does not name the exact model stays with its family.</p></header>
<section class="orx-sec" data-orf>${filterBar('cases', { families: m.families.map((f) => f.id), tasks: m.tasks })}${group('cases', 'Cases', m.cases.map((c) => caseItem(m, c, { showId: true })), 'No case matches this task and family yet.')}</section>
<p class="orx-back"><a href="${OR_PATH}">Other Robots</a> · <a href="${OR_PATHS.education}">Education</a></p>`;
}
export function renderProvidersPage(m) {
  return `<header class="orx-head"><p class="kicker">Other Robots</p><h1>Providers</h1><p class="lede">${m.providers.length} providers by role, platform and territory as their sources state them. Territory never comes from a headquarters.</p></header>
<section class="orx-sec" data-orf>${filterBar('providers', { families: m.families.map((f) => f.id), tasks: m.tasks })}${group('providers', 'Providers', m.providers.map((p) => providerItem(m, p)), 'No provider matches this task and family yet.')}</section>
<p class="orx-back"><a href="${OR_PATH}">Other Robots</a> · <a href="${OR_PATHS.education}">Education</a></p>`;
}

// ---- Workflow page.
export function renderWorkflow(m, s) {
  const actor = (a) => (a.kind === 'robot_model' && m.modelsById.has(a.ref) ? `<a href="${esc(m.modelsById.get(a.ref).path)}">${esc(a.label)}</a>` : a.kind === 'robot_family' ? `<a href="${OR_PATHS.family(a.ref)}">${esc(a.label)}</a>` : a.kind === 'humanoid' && a.ref ? `<a href="${esc(a.ref)}">${esc(a.label)}</a>` : esc(a.label));
  return `<header class="orx-head"><p class="kicker">Other Robots · workflow · ${esc(SECTORS[s.sector])}</p><h1>${esc(s.title)}</h1>
<p class="orx-chips">${chip(SCENARIO_STATUS[s.status], `orx-sc-${s.status}`)}</p>
${s.status === 'conceptual' ? '<p class="note"><b>Conceptual workflow.</b> It illustrates how work could be divided. It is not a documented deployment and does not mean that the platforms named work together.</p>' : '<p class="note"><b>Documented workflow.</b> The related case shows this arrangement at one operator; it does not mean other platforms work together the same way.</p>'}</header>
<section class="orx-sec"><h2>Steps</h2><div class="scroll"><table class="orx-steps"><thead><tr><th scope="col">#</th><th scope="col">Task</th><th scope="col">Who</th><th scope="col">Handoff</th><th scope="col">Exception</th><th scope="col">Oversight</th></tr></thead><tbody>${s.steps.map((st, i) => `<tr><td>${i + 1}</td><td>${esc(st.task)}</td><td>${actor(st.actor)} <span class="dim">(${esc(ACTOR_KINDS[st.actor.kind].toLowerCase())})</span></td><td>${st.handoff ? esc(st.handoff) : '<span class="na">None</span>'}</td><td>${st.exception ? esc(st.exception) : '<span class="na">None stated</span>'}</td><td>${st.oversight ? esc(st.oversight) : '<span class="na">None stated</span>'}</td></tr>`).join('')}</tbody></table></div></section>
<section class="orx-sec"><h2>Role of the humanoid</h2><p>${esc(s.humanoid_role)}</p></section>
<section class="orx-sec"><h2>Exceptions and orchestration</h2><ul>${s.exceptions.map((e) => `<li>${esc(e)}</li>`).join('')}</ul><p>${esc(s.orchestration)}</p></section>
<section class="orx-sec"><h2>Readiness</h2><ul class="orx-ready">${s.readiness.map((k) => `<li><b>${esc(READINESS[k])}</b> ${esc(READINESS_TEXT[k])}</li>`).join('')}</ul>${relatedNav}</section>
${(s.related_ids ?? []).length ? `<section class="orx-sec"><h2>Related records</h2><ul>${s.related_ids.map((id) => `<li>${refLink(m, id)}</li>`).join('')}</ul></section>` : ''}
${relatedHtml(m, s.scenario_id) ? `<section class="orx-sec" id="related">${relatedHtml(m, s.scenario_id, { heading: 'Related pages', level: 'h2' })}</section>` : ''}
${limits(s.limitations)}${sourcesHtml(s.sources)}
<p class="orx-back"><a href="${OR_PATH}#workflows">All workflows</a></p>`;
}

// ---- Home page entry (index.html, "Explore by task", tools/build-site.mjs): one link per task into the filtered results.
export function homeTasks(snap) {
  return shownTasks(snap).map((k) => [k, TASKS[k]]).map(([k, v]) => ({
    key: k, label: v, text: TASK_TEXT[k], href: `${OR_PATH}?task=${k}#results`,
    models: snap.models.filter((x) => modelHasTask(snap, x, k)).length,
    cases: snap.cases.filter((c) => c.task === k).length,
  }));
}

// ---- Company page section (tools/build-pages.mjs companyPage): the Other Robots models of this maker, from the
// reviewed association above, apart from its humanoids. Each card is the shared atlas record at its canonical address.
export function renderMakerModels(m, companyPath, { humanoids = false } = {}) {
  const xs = m?.makerModelsOf(companyPath) ?? [];
  if (!xs.length) return '';
  const card = (x) => `<li><a href="${esc(x.path)}"><b>${esc(x.name)}</b></a><span>${esc([x.version, x.architecture ? ARCHITECTURES[x.architecture] : null, list(x.families.map((f) => FAMILIES[f])), x.availability ? `${AVAILABILITY[x.availability]} (as the sources state it)` : 'Availability not established'].filter(Boolean).join(' · '))}</span></li>`;
  return `<section id="${MAKER_SECTION_ID}" class="orx-sec"><h2>Other robots from this maker</h2><p class="key">Models documented in <a href="${OR_PATH}">Other Robots</a>${humanoids ? ", listed separately from this maker's humanoids" : ''}. Each profile includes sources and configuration details. Availability labels describe the status in the cited sources; contact the manufacturer for a current offer.</p><ul class="cards">${xs.map(card).join('')}</ul></section>`;
}
export const MAKER_SECTION_ID = 'other-robots-from-this-maker';
// The header jump to that section, beside the Integrarobot news jump (same native text-link style).
export const makerModelsJump = (n) => (n ? `<p class="co-news-jump"><a href="#${MAKER_SECTION_ID}">Other robots: ${n}</a></p>` : '');
