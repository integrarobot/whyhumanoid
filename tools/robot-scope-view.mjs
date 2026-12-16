// Deployments by robot type (16 Dec 2026): the three entries on /deployments/ (All robots, Humanoids, Other robots),
// their pages /deployments/all-robots/, /deployments/humanoids/ and /deployments/other-robots/, the robot-type line of
// each Deployments case page and the links from the Other Robots section back to Deployments. Rendered only from
// data/deployments/robot-scope.json (tools/export-robot-scope.mjs). Complete without JavaScript: every entry is in
// the HTML; assets/robot-scope.js only filters what is already there and recounts it.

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
<p class="key">The adoption charts, status counts and case list below cover the ${s.counts.deployment_cases} Deployments cases only. The ${s.counts.other_robots_cases} cases that come only from the Other Robots atlas are counted in the robot-type views above.</p>
</section>`;
}

const opt = (v, l, n) => `<option value="${esc(v)}">${esc(l)} (${n})</option>`;
function tally(entries, f) {
  const m = new Map();
  for (const e of entries) for (const v of new Set(f(e))) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m];
}

function entryItem(e) {
  const robots = e.robots.length ? e.robots.map((r) => `${r.page ? `<a href="${esc(r.page)}">${esc(r.name)}</a>` : esc(r.name)}${r.scope ? '' : ' <span class="dim">(type not established)</span>'}`).join('; ') : '<span class="dim">Robot not recorded</span>';
  const bases = e.class_basis.length ? `<ul class="rs-basis">${e.class_basis.map((b) => `<li><span class="rs-ev rs-ev-${esc(b.evidence)}">${b.evidence === 'documented' ? 'Documented' : 'Reading'}</span> ${esc(b.scope === 'humanoid' ? 'Humanoid' : 'Other robot')}: ${esc(BASIS[b.basis].label)}${b.review_state === 'proposed' ? ' <span class="dim">(proposed, under review)</span>' : ''}</li>`).join('')}</ul>` : '<p class="dim">No documented basis for a robot type yet.</p>';
  const links = [
    e.deployment_case ? `<a href="${esc(e.deployment_case.path)}">Deployments case</a> <span class="dim">(${plural(e.deployment_case.records, 'record', 'records')}, ${esc(e.deployment_case.reported_by.toLowerCase())})</span>` : '',
    ...e.other_robots_cases.map((oc) => `<a href="${esc(oc.path)}">Other Robots case</a>${oc.humanoid_coexistence && oc.humanoid_coexistence !== 'none_reported' ? ` <span class="dim">(humanoids: ${esc(oc.humanoid_coexistence === 'documented' ? 'documented alongside' : 'conceptual only')})</span>` : ''}`),
  ].filter(Boolean).join(' · ');
  const text = [e.title, e.organisations.join(' '), e.robots.map((r) => r.name).join(' ')].join(' ').toLowerCase();
  return `<li class="dc rs-item" id="${esc(entryAnchor(e))}" data-scopes="${esc(e.scopes.join('|'))}" data-tasks="${esc(e.tasks.map((t) => t.key).join('|'))}" data-families="${esc(e.families.join('|'))}" data-sector="${esc(e.sectors.join('|'))}" data-country="${esc(e.countries.join('|'))}" data-status="${esc(e.status.key)}" data-text="${esc(text)}">
<h3 class="dc-h"><a href="${esc(e.path)}">${esc(e.title)}</a></h3>
<p class="dc-s"><span class="st ${esc(e.status.key)}">${esc(e.status.as_recorded ?? e.status.label)}</span> <span class="dim">${e.status.as_of ? `as of ${esc(day(e.status.as_of))}` : 'source date unknown'}</span> · <span class="rs-scope">${esc(scopeText(e))}</span> · <span class="dim">${e.kind === 'deployment_case' ? 'Deployments' : 'Other Robots atlas'}</span></p>
<dl class="dc-kv">
<div><dt>Robot as recorded</dt><dd>${robots}</dd></div>
<div><dt>Family</dt><dd>${esc(e.families.map((f) => FAMILY_LABELS[f]).join(', ') || 'Not established')}</dd></div>
<div><dt>Task</dt><dd>${esc(e.tasks.filter((t) => t.match !== 'crosswalk').map((t) => t.label).join('; '))}${e.tasks.some((t) => t.match === 'crosswalk') ? ` <span class="dim">(also listed under ${esc(e.tasks.filter((t) => t.match === 'crosswalk').map((t) => t.label).join(', '))})</span>` : ''}</dd></div>
<div><dt>Sector</dt><dd>${esc(e.sectors.map(sectorLabel).join(', ') || 'Not recorded')}</dd></div>
<div><dt>Country</dt><dd>${esc(e.countries.join(', '))}</dd></div>
</dl>
<details class="dc-more"><summary>Why this robot type</summary>${bases}</details>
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

export function renderRobotScopePage(s, view) {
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
${renderRobotScopeEntries(s, { current: view })}
<p class="caveat">Records are claims as their sources state them, not facts verified by Why Humanoid?. Each case says why it has its robot type: <b>documented</b> (a catalogue relation, a reviewed programme or an Other Robots case) or a <b>reading</b> of the robot name as recorded. A case without either is not given a type. Status and task keep each source's own words. The detail of a Deployments case comes with the <a href="/subscribe/">data subscription</a>; Other Robots cases are free.</p>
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
<ol class="dcs" id="rs-list">${entries.map(entryItem).join('')}</ol>
<p class="empty" id="rs-empty" hidden>No case matches every filter. Clear a filter to see more.</p>
</section>
<section id="by-task" aria-labelledby="rs-task-h"><h2 id="rs-task-h">Compare by task</h2>${taskTable(entries)}</section>
<section id="for-reports" aria-labelledby="rs-rep-h"><h2 id="rs-rep-h">Using this evidence in a report</h2>
<p>The <a href="/deployments/#offer">Robot integration diagnostic</a> and the Industrial diversification report read the same cases. For a task, they compare the humanoid cases with the cases of other robots that already do it, and say which relations are documented and which are a reading or a hypothesis. A conceptual workflow or an announced partnership is never reported as a deployment, and a case is never evidence for a model it does not name.</p>
<p>The same index is public for agents: <code>GET /v1/atlases/deployment-robot-types</code> (optional <code>scope</code>, <code>task</code>, <code>family</code>, <code>sector</code>, <code>country</code> and <code>status</code>) and MCP <code>get_atlas</code> with <code>{"name":"deployment-robot-types"}</code>. See <a href="/agents/#deployment-robot-types">For agents</a>.</p></section>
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
