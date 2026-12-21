// Deployments by robot type (16 Dec 2026): the three entries on /deployments/ (All robots, Humanoids, Other robots),
// their pages /deployments/all-robots/, /deployments/humanoids/ and /deployments/other-robots/, the robot-type line of
// each Deployments case page and the links from the Other Robots section back to Deployments. Rendered only from
// data/deployments/robot-scope.json (tools/export-robot-scope.mjs). Complete without JavaScript: every entry is in
// the HTML; assets/robot-scope.js only filters what is already there and recounts it.

import { mini } from './deployment-graphics/view.mjs';
import { BASIS, FAMILY_LABELS, SCOPE_VIEWS, STATUS_LABELS, TASK_LABELS, robotScopePath } from '../server/src/deployments/robot-scope.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (d) => { const [y, m, x] = String(d ?? '').split('-'); return x ? `${Number(x)} ${MONTHS[m - 1]} ${y}` : m ? `${MONTHS[m - 1]} ${y}` : y || ''; };
const sectorLabel = (k) => { const s = String(k ?? '').replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const VIEWS = Object.freeze(['all', 'humanoid', 'other']);
// The anchor of an entry on the three pages: the case slug of a Deployments case, the case id of an atlas case.
export const entryAnchor = (e) => (e.kind === 'deployment_case' ? e.path.split('/').filter(Boolean).pop() : e.entry_id);
const inView = (e, view) => view === 'all' || e.scopes.includes(view);
const scopeText = (e) => (e.scopes.length ? e.scopes.map((x) => (x === 'humanoid' ? 'Humanoid' : 'Other robot')).join(' and ') : 'Robot type not established');

// The three entries, on /deployments/ and on each subsection page.
export function renderRobotScopeEntries(s, { current = null } = {}) {
  const c = s.counts;
  const card = (view, n, text) => `<li${current === view ? ' class="rs-on"' : ''}><a href="${robotScopePath(view)}"${current === view ? ' aria-current="page"' : ''}><b>${esc(SCOPE_VIEWS[view])}</b> <span class="rs-n">${n}</span><span class="rs-t">${esc(text)}</span></a></li>`;
  return `<nav class="rs-entries" aria-label="Deployments by robot type"><ul>
${card('all', c.all, `Every case once: ${c.deployment_cases} Deployments cases and ${c.other_robots_cases} cases from the Other Robots atlas`)}
${card('humanoid', c.humanoid, 'Cases with a humanoid robot')}
${card('other', c.other, 'Cases with specialised robots, mobile manipulators, quadrupeds, drones and other systems')}
</ul><p class="dim rs-note">${plural(c.both, 'case is', 'cases are')} in both Humanoids and Other robots and counted once in All robots. ${plural(c.not_established, 'case has', 'cases have')} no documented robot type yet: ${c.not_established === 1 ? 'it is' : 'they are'} counted in All robots only. ${plural(c.linked_other_robots_cases, 'Other Robots case names', 'Other Robots cases name')} an existing Deployments case and ${c.linked_other_robots_cases === 1 ? 'is' : 'are'} shown as that case.</p></nav>`;
}

// The section on /deployments/, near the top.
export function renderRobotScopeSection(s) {
  return `<section class="rs-sec" id="robot-type" aria-labelledby="robot-type-h">
<h2 id="robot-type-h">Deployments by <em>robot type</em></h2>
<p>Compare humanoid deployments with the specialised robots that already do similar work. The Other robots view brings together the Deployments cases of non-humanoid robots and the cases of the <a href="/other-robots/">Other Robots</a> section, with links both ways.</p>
${renderRobotScopeEntries(s)}
<p class="ev-tools"><a href="/deployments/humanoids/#evidence">Compare humanoid evidence ↗</a><a href="/deployments/humanoids/#unitree">Explore Unitree field charts ↗</a></p>
<p class="key">The adoption charts, status counts and case list below cover the ${s.counts.deployment_cases} Deployments cases only. The ${s.counts.other_robots_cases} cases that come only from the Other Robots atlas are counted in the robot-type views above.</p>
</section>`;
}

const opt = (v, l, n) => `<option value="${esc(v)}">${esc(l)} (${n})</option>`;
function tally(entries, f) {
  const m = new Map();
  for (const e of entries) for (const v of new Set(f(e))) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m];
}

// Card titles (16 Dec 2026). The contract title (organisations · robots as recorded) stays the search text and the API
// title; a card shows it when it is short and otherwise the reviewed short title of tools/robot-scope-card-titles.json,
// whose excerpts must appear in the case's own organisations or robot names. Presentation only.
export const CARD_TITLE_MAX = 90;
const fold = (v) => String(v ?? '').toLowerCase();
export function cardTitleProblems(s, titles) {
  const out = [];
  const t = titles?.titles ?? {};
  const byId = new Map(s.entries.map((e) => [e.path, e]));
  for (const [id, x] of Object.entries(t)) {
    const e = byId.get(id);
    if (!e) { out.push(`${id}: no such entry`); continue; }
    if (Object.keys(x).some((k) => !['title', 'excerpts'].includes(k))) out.push(`${id}: unknown field`);
    if (typeof x.title !== 'string' || !x.title.trim() || x.title.length > 64 || /[<>]/.test(x.title)) out.push(`${id}: title must be plain text of 1-64 characters`);
    if (!Array.isArray(x.excerpts) || !x.excerpts.length) { out.push(`${id}: excerpts required`); continue; }
    const hay = fold([...e.organisations, ...e.robots.map((r) => r.name)].join(' \n '));
    for (const q of x.excerpts) {
      if (typeof q !== 'string' || !q.trim() || !hay.includes(fold(q))) out.push(`${id}: excerpt "${q}" is not in the organisations or robot names as recorded`);
      else if (!fold(x.title).includes(fold(q).replace(/^not disclosed$/, 'undisclosed').replace(/^customers not disclosed$/, 'undisclosed customers'))) out.push(`${id}: excerpt "${q}" is not used in the title`);
    }
  }
  for (const e of s.entries) if (e.title.length > CARD_TITLE_MAX && !t[e.path]) out.push(`${e.path}: title of ${e.title.length} characters needs a reviewed card title`);
  return out;
}
const cardTitle = (e, titles) => titles?.titles?.[e.path]?.title ?? e.title;

// The robot name of the contract (server/src/deployments/robot-scope.js): maker and model, without repeating a prefix.
const nameOf = (m, x) => (m && x && x.toLowerCase().startsWith(m.toLowerCase()) ? x : [m, x].filter(Boolean).join(' ')) || 'Robot not recorded';
const TYPE = { humanoid: 'Humanoid', other: 'Other robot' };
const STATUS_WORDS = Object.freeze({ operational: 'In operation', pilot: 'Pilot', testing: 'Testing or demonstration', planned: 'Announced (planned or agreed)', vendor_claimed_operational: 'Operation claimed by the vendor, unconfirmed', unresolved: 'Unresolved' });
const statusWords = (v) => STATUS_WORDS[String(v ?? '').trim().toLowerCase()] ?? (String(v ?? '').trim() || 'Not recorded');

// The names of a card, in record order: each maker and model exactly as recorded once, with the statuses its own records
// give, then the catalogue or atlas models the case links. A name is a denomination in the records, not a count of robots.
function cardRobots(e, c) {
  const scopeOf = new Map(e.robots.map((r) => [r.name, r]));
  const evidenceOf = (r) => {
    if (!r?.scope) return null;
    if (r.page?.startsWith('/humanoids/') || r.other_robots_model_id) return 'documented';
    return e.class_basis.find((b) => b.basis === 'reviewed_class' && b.scope === r.scope)?.evidence ?? 'reading';
  };
  const list = [];
  for (const rec of c?.public_records ?? []) {
    const name = nameOf(rec.manufacturer?.trim() || null, rec.robot_model?.trim() || null);
    let x = list.find((y) => y.name === name);
    if (!x) { const r = scopeOf.get(name); x = { name, maker: rec.manufacturer?.trim() || null, model: rec.robot_model?.trim() || null, r, evidence: evidenceOf(r), statuses: [], records: [] }; list.push(x); }
    x.records.push(rec);
    const st = statusWords(rec.operational_status);
    if (!x.statuses.includes(st)) x.statuses.push(st);
  }
  for (const r of e.robots) if (!list.some((y) => y.name === r.name)) list.push({ name: r.name, maker: null, model: r.name, r, evidence: evidenceOf(r), statuses: [], records: [], linked: Boolean(c) });
  return list;
}

function entryItem(e, ctx = {}) {
  const c = e.deployment_case ? ctx.cases?.get(e.deployment_case.deployment_id) : null;
  const names = cardRobots(e, c);
  const named = names.filter((x) => !x.linked);
  const linked = names.filter((x) => x.linked);
  const makers = [...new Set(named.map((x) => x.maker ?? ''))];
  const shared = makers.length === 1 && makers[0] && named.length > 1 ? makers[0] : null;
  // The summary: each name as recorded once, without the shared maker prefix; the rest is in the details.
  const short = (x) => (shared && x.maker === shared ? (x.model ?? x.name) : x.name);
  const robotsHtml = named.length ? `<ul class="rs-names">${named.map((x) => `<li>${x.r?.page ? `<a href="${esc(x.r.page)}">${esc(short(x))}</a>` : esc(short(x))}</li>`).join('')}</ul>` : '<p class="dim">Robot not recorded</p>';

  // Robot type, with a short note when the records cover different types or phases. Never a claim that they work together.
  const statuses = [...new Set(named.flatMap((x) => x.statuses))];
  const mixedTypes = e.scopes.length > 1 && !e.other_robots_cases.some((oc) => oc.humanoid_coexistence === 'documented');
  // A short note, only for the conditions present; the full statuses by name are in the details.
  const notes = [mixedTypes ? 'robot types' : '', statuses.length > 1 ? 'stages' : ''].filter(Boolean);
  const note = notes.length ? ` <span class="rs-note2">Records cover different ${notes.join(' and ')}${mixedTypes ? '; joint operation is not established' : ''}.</span>` : '';
  const evid = [...new Set(e.class_basis.map((b) => b.evidence))];
  const typeText = e.scopes.length ? `${esc(scopeText(e))} <span class="dim">(${esc(evid.length > 1 ? 'documented and inferred' : evid[0] === 'documented' ? 'documented' : 'inferred from recorded names')})</span>` : 'Not established from the records';
  const classLine = `<p class="rs-class"><span class="rs-lbl">Robot type</span> ${typeText}.${note}</p>`;

  const task = `${esc(e.tasks.filter((t) => t.match !== 'crosswalk').map((t) => t.label).join('; '))}${e.tasks.some((t) => t.match === 'crosswalk') ? ` <span class="dim">(also under ${esc(e.tasks.filter((t) => t.match === 'crosswalk').map((t) => t.label).join(', '))})</span>` : ''}`;

  // The details keep the rigour: every maker, type, evidence and status by name, each record with its version and
  // source, and why the case has its robot type.
  const CASE_BASIS = { catalogue_relation: 'a relation to a Humanoids catalogue robot', catalogue_family: 'a Humanoids catalogue family, generation not stated', programme_family: 'a reviewed programme family', other_robots_case: 'an Other Robots atlas case' };
  const n = (sc) => named.filter((x) => x.r?.scope === sc).length;
  const none = named.filter((x) => !x.r?.scope).length;
  const parts = [n('humanoid') ? `Humanoid for ${plural(n('humanoid'), 'name', 'names')}` : '', n('other') ? `Other robot for ${plural(n('other'), 'name', 'names')}` : '', none ? `no type of its own for ${plural(none, 'name', 'names')}` : ''].filter(Boolean);
  const caseBases = e.class_basis.filter((b) => b.basis !== 'reviewed_class');
  const byName = `<p><span class="rs-lbl">By name as recorded</span> ${plural(named.length, 'name', 'names')}${parts.length ? `: ${esc(parts.join(', '))}` : ''}.${caseBases.length ? ` Case type documented by ${esc([...new Set(caseBases.map((b) => CASE_BASIS[b.basis]))].join('; '))}.` : ''}${e.families.length ? ` Family: ${esc(e.families.map((f) => FAMILY_LABELS[f]).join(', '))}.` : ' Family not established.'}</p>`;
  const nameRow = (x) => `<li><b>${x.r?.page ? `<a href="${esc(x.r.page)}">${esc(x.model ?? x.name)}</a>` : esc(x.model ?? x.name)}</b>${x.maker ? ` <span class="dim">by</span> ${esc(x.maker)}` : ''}<br><span class="dim">Type:</span> ${x.r?.scope ? `${esc(TYPE[x.r.scope])} (${x.evidence === 'documented' ? 'documented' : 'reading'})` : 'none of its own'}${x.r?.families?.length ? ` · <span class="dim">Family:</span> ${esc(x.r.families.map((f) => FAMILY_LABELS[f]).join(', '))}` : ''}${x.statuses.length ? ` · <span class="dim">Status in its records:</span> ${esc(x.statuses.join('; '))}` : ''}${x.linked ? ` · ${x.r?.page?.startsWith('/humanoids/') ? 'catalogue robot linked to the case' : 'model linked to the case'}` : ''}</li>`;
  const bases = e.class_basis.length ? `<ul class="rs-basis">${e.class_basis.map((b) => `<li><span class="rs-ev rs-ev-${esc(b.evidence)}">${b.evidence === 'documented' ? 'Documented' : 'Reading'}</span> ${esc(TYPE[b.scope])}: ${esc(BASIS[b.basis].label)}${b.basis === 'reviewed_class' ? ` <span class="dim">(${esc(String(b.ref).split('|').pop())})</span>` : ''}${b.review_state === 'proposed' ? ' <span class="dim">(proposed, under review)</span>' : ''}</li>`).join('')}</ul>` : '<p class="dim">No documented basis for a robot type yet.</p>';
  const recs = (c?.public_records ?? []).map((r) => `<li><b>${esc(r.robot_model || 'Robot not recorded')}</b>${r.manufacturer ? ` <span class="dim">by</span> ${esc(r.manufacturer)}` : ''}<br><span class="dim">Version:</span> ${esc(r.robot_version || 'Not recorded')} · <span class="dim">Status as recorded:</span> ${esc(statusWords(r.operational_status))}<br><span class="dim">Source:</span> ${r.source_url ? `<a href="${esc(r.source_url)}" rel="noopener">${esc(r.source_title || r.source_url)}</a>` : esc(r.source_title || 'Not recorded')}${r.source_publisher ? `, ${esc(r.source_publisher)}` : ''}${r.publication_date ? ` (${esc(day(r.publication_date))})` : ''}</li>`).join('');
  const detail = `<details class="dc-more rs-detail"><summary>${c ? `All names, versions, sources and robot type (${plural(c.public_records.length, 'record', 'records')})` : 'Names as recorded and robot type'}</summary>
${e.organisations.length ? `<p><span class="rs-lbl">Organisations as recorded</span> ${esc(e.organisations.join('; '))}</p>` : ''}
<p class="rs-lbl">Robots as named in the records</p><ul class="rs-recs rs-byname">${[...named, ...linked].map(nameRow).join('')}</ul>
${byName}
${recs ? `<p class="rs-lbl">Records</p><ol class="rs-recs">${recs}</ol>` : ''}
<p class="rs-lbl">Why this robot type</p>${bases}</details>`;

  const links = [
    e.deployment_case ? `<a href="${esc(e.deployment_case.path)}">Deployments case</a> <span class="dim">(${plural(e.deployment_case.records, 'record', 'records')}, ${plural(e.deployment_case.sources, 'source', 'sources')}, ${esc(e.deployment_case.reported_by.toLowerCase())})</span>` : '',
    ...e.other_robots_cases.map((oc) => `<a href="${esc(oc.path)}">Other Robots case</a>${oc.humanoid_coexistence && oc.humanoid_coexistence !== 'none_reported' ? ` <span class="dim">(humanoids: ${esc(oc.humanoid_coexistence === 'documented' ? 'documented alongside' : 'conceptual only')})</span>` : ''}`),
    ...linked.filter((x) => x.r?.page).map((x) => `<a href="${esc(x.r.page)}">${esc(x.name)}</a>`),
  ].filter(Boolean).join(' · ');
  const title = cardTitle(e, ctx.titles);
  const text = [...new Set([e.title, title, ...e.organisations, ...e.robots.map((r) => r.name), ...(c?.public_records ?? []).flatMap((r) => [r.manufacturer, r.robot_model, r.robot_version])].filter(Boolean).map((v) => String(v).trim().toLowerCase()))].join(' ');
  return `<li class="dc rs-item" id="${esc(entryAnchor(e))}" data-scopes="${esc(e.scopes.join('|'))}" data-tasks="${esc(e.tasks.map((t) => t.key).join('|'))}" data-families="${esc(e.families.join('|'))}" data-sector="${esc(e.sectors.join('|'))}" data-country="${esc(e.countries.join('|'))}" data-status="${esc(e.status.key)}" data-text="${esc(text)}">
<h3 class="dc-h rs-h"><a href="${esc(e.path)}">${esc(title)}</a></h3>
${title !== e.title ? `<p class="rs-org">${esc(e.organisations.join('; ') || 'Organisation not recorded')}</p>\n` : ''}<p class="dc-s"><span class="rs-lbl">Latest recorded status</span> <span class="st ${esc(e.status.key)}">${esc(e.status.as_recorded ?? e.status.label)}</span> <span class="dim">${e.status.as_of ? `as of ${esc(day(e.status.as_of))}` : 'source date unknown'} · ${e.kind === 'deployment_case' ? 'Deployments' : 'Other Robots atlas'}</span></p>
<div class="rs-body">
<div class="rs-robots"><p class="rs-lbl">${named.length > 1 ? 'Robots' : 'Robot'}</p>${robotsHtml}</div>
<dl class="dc-kv rs-facts">
<div><dt>Task</dt><dd>${task}</dd></div>
<div><dt>Sector</dt><dd>${esc(e.sectors.map(sectorLabel).join(', ') || 'Not recorded')}</dd></div>
<div><dt>Country</dt><dd>${esc(e.countries.join(', '))}</dd></div>
<div><dt>Known families</dt><dd>${esc(e.families.map((f) => FAMILY_LABELS[f]).join(', ') || 'Not established')}</dd></div>
</dl>
</div>
${classLine}
${detail}${e.scopes.includes('humanoid') && ctx.view!=='other' ? mini(c,true) : ''}
<p class="rs-links">${links}</p>
</li>`;
}

// Cases per task and robot type, in the view: a side-by-side reading, not a ranking.
function taskTable(entries) {
  const tasks = Object.keys(TASK_LABELS).filter((k) => entries.some((e) => e.tasks.some((t) => t.key === k)));
  const n = (k, scope) => entries.filter((e) => e.tasks.some((t) => t.key === k) && (scope === 'none' ? !e.scopes.length : e.scopes.includes(scope))).length;
  return `<div class="adopt-scroll"><table class="rs-tasks"><caption>Cases per task and robot type</caption><thead><tr><th scope="col">Task</th><th scope="col">Humanoids</th><th scope="col">Other robots</th><th scope="col">Type not established</th></tr></thead><tbody>${tasks.map((k) => `<tr><th scope="row">${esc(TASK_LABELS[k])}</th><td>${n(k, 'humanoid')}</td><td>${n(k, 'other')}</td><td>${n(k, 'none')}</td></tr>`).join('')}</tbody></table></div>
<p class="key">A case can count under more than one task and both robot types. The Deployments task categories and the Other Robots tasks are kept as recorded; machine tending, assembly and grinding are also listed under Manipulate, and internal transport under Transport. Material handling is not split. Counts show where evidence exists, not which robot performs better.</p>`;
}

export function renderRobotScopePage(s, view, ctx = {}) {
  const entries = s.entries.filter((e) => inView(e, view));
  const families = tally(entries, (e) => e.families).sort((a, b) => Object.keys(FAMILY_LABELS).indexOf(a[0]) - Object.keys(FAMILY_LABELS).indexOf(b[0]));
  const tasks = tally(entries, (e) => e.tasks.map((t) => t.key)).sort((a, b) => Object.keys(TASK_LABELS).indexOf(a[0]) - Object.keys(TASK_LABELS).indexOf(b[0]));
  const sectors = tally(entries, (e) => e.sectors).sort((a, b) => a[0].localeCompare(b[0]));
  const countries = tally(entries, (e) => e.countries).sort((a, b) => a[0].localeCompare(b[0]));
  const statuses = tally(entries, (e) => [e.status.key]).sort((a, b) => Object.keys(STATUS_LABELS).indexOf(a[0]) - Object.keys(STATUS_LABELS).indexOf(b[0]));
  const title = { all: 'All robots', humanoid: 'Humanoids', other: 'Other robots' }[view];
  const lede = {
    all: 'Every deployment case once, humanoid or not: the Deployments cases and the cases of the Other Robots atlas that are not already a Deployments case.',
    humanoid: 'Deployment cases with a humanoid robot, by a documented relation to the Humanoids catalogue, a reviewed programme or a reviewed reading of the robot as recorded.',
    other: 'Deployment cases with specialised robots: the Deployments cases of non-humanoid robots and the cases of the Other Robots atlas, linked both ways. Use them to see what already does a task today, next to the humanoid evidence.',
  }[view];
  return `<p class="kicker">Deployments · by robot type</p>
<h1>${esc(title)} <em>· ${entries.length} cases</em></h1>
<p class="lede">${esc(lede)}</p>
${renderRobotScopeEntries(s, { current: view })}${view==='humanoid' ? (ctx.overview||'') : ''}
<p class="caveat">Records are claims as their sources state them, not facts verified by whyhumanoid. Each case says why it has its robot type: <b>documented</b> (a catalogue relation, a reviewed programme or an Other Robots case) or a <b>reading</b> of the robot name as recorded. A case without either is not given a type. Status and task keep each source's own words. The detail of a Deployments case comes with the <a href="/subscribe/">data subscription</a>; Other Robots cases are free.</p>
<section class="dc-sec" id="cases" aria-labelledby="rs-cases-h"><h2 id="rs-cases-h">${esc(title)}: <span id="rs-total">${entries.length}</span> cases</h2>
<form class="dc-filters" id="rs-filters" hidden role="search" aria-label="Filter the cases">
<label class="dcf dcf-q"><span>Company or robot</span><input type="search" name="q" autocomplete="off" placeholder="e.g. Spot, GXO, Digit"></label>
<label class="dcf"><span>Task</span><select name="task"><option value="">Any task</option>${tasks.map(([k, n]) => opt(k, TASK_LABELS[k], n)).join('')}</select></label>
<label class="dcf"><span>Family</span><select name="family"><option value="">Any family</option>${families.map(([k, n]) => opt(k, FAMILY_LABELS[k], n)).join('')}</select></label>
<label class="dcf"><span>Sector</span><select name="sector"><option value="">Any sector</option>${sectors.map(([k, n]) => opt(k, sectorLabel(k), n)).join('')}</select></label>
<label class="dcf"><span>Country</span><select name="country"><option value="">Any country</option>${countries.map(([k, n]) => opt(k, k, n)).join('')}</select></label>
<label class="dcf"><span>Status</span><select name="status"><option value="">Any status</option>${statuses.map(([k, n]) => opt(k, STATUS_LABELS[k], n)).join('')}</select></label>
<button type="reset" class="dcf-clear">Clear</button>
<p class="dcf-count" id="rs-count" role="status" aria-live="polite"></p>
</form>
<ol class="dcs" id="rs-list">${entries.map((e) => entryItem(e, { ...ctx, view })).join('')}</ol>
<p class="empty" id="rs-empty" hidden>No case matches every filter. Clear a filter to see more.</p>
</section>
<section id="by-task" aria-labelledby="rs-task-h"><h2 id="rs-task-h">Compare by task</h2>${taskTable(entries)}</section>
<section id="for-reports" aria-labelledby="rs-rep-h"><h2 id="rs-rep-h">How to read this evidence</h2>
<p>For a task, compare the humanoid cases with the cases of other robots that already do it. Each case says whether its robot type is documented or a reading. A conceptual workflow or an announced partnership is not a deployment, a pilot is not general availability, and a case is evidence only for the model it names, in that case.</p></section>
<section id="sources-scope" aria-labelledby="rs-src-h"><h2 id="rs-src-h">Where these cases come from</h2><ul>${s.sources.map((x) => `<li><b>${esc(x.title)}</b>${x.snapshot ? ` <span class="dim">(${esc(String(x.snapshot).slice(0, 10))})</span>` : ''}: ${esc(x.scope)}</li>`).join('')}</ul></section>`;
}

// The robot-type line of a Deployments case page (inside its public summary list).
export function caseRobotTypeHtml(e) {
  if (!e) return '';
  const views = e.scopes.map((x) => `<a href="${robotScopePath(x)}#${esc(entryAnchor(e))}">${esc(SCOPE_VIEWS[x])}</a>`).join(' and ');
  const models = e.robots.filter((r) => r.other_robots_model_id && r.page).map((r) => `<a href="${esc(r.page)}">${esc(r.name)}</a>`);
  const ors = e.other_robots_cases.map((oc) => `<a href="${esc(oc.path)}">${esc(oc.title)}</a>`);
  return `<dt>Robot type</dt><dd>${views || 'Not established from the records'}${e.class_basis.length ? ` <span class="dim">(${esc([...new Set(e.class_basis.map((b) => (b.evidence === 'documented' ? 'documented' : 'reading of the robot as recorded')))].join('; '))})</span>` : ''}${models.length ? `<br>Other Robots model: ${models.join(', ')}` : ''}${ors.length ? `<br>Other Robots case: ${ors.join(', ')}` : ''}</dd>`;
}

// For the Other Robots pages: the Deployments cases (and atlas cases) that name an Other Robots model.
export function entriesOfModel(s, modelId) {
  return s.entries.filter((e) => e.robots.some((r) => r.other_robots_model_id === modelId));
}
export function modelDeploymentsHtml(s, modelId, { name }) {
  const list = entriesOfModel(s, modelId).filter((e) => e.kind === 'deployment_case');
  if (!list.length) return '';
  return `<section class="orx-sec" id="deployments"><h2>In Deployments <span class="dim">(${list.length})</span></h2><p>Deployments cases whose records name ${esc(name)}. Each opens its public summary and sources; the robot type comes from the basis shown on the case.</p><ul>${list.map((e) => `<li><a href="${esc(e.path)}">${esc(e.title)}${list.filter((x) => x.title === e.title).length > 1 ? ` (${esc(entryAnchor(e))})` : ''}</a> <span class="dim">· ${esc(e.status.as_recorded ?? e.status.label)}${e.status.as_of ? `, ${esc(day(e.status.as_of))}` : ''}</span></li>`).join('')}</ul><p class="orx-scope"><a href="${robotScopePath('other')}">All Other robots deployments</a></p></section>`;
}
