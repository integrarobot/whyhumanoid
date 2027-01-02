import atlas from '../data/integrators/atlas.json' with { type: 'json' };
import { matrixCase, linkedSite } from './case-matrix.mjs';
import scopeData from '../data/deployments/robot-scope.json' with { type: 'json' };
import commercialData from '../data/deployments/commercial.json' with { type: 'json' };
import { commercialAlerts } from './commercial-alerts-view.mjs';
// Deployments, complete public listing (Javier, 24 Nov 2026): every deployment case with its public summary, basic
// search and filters, adoption views from the same cases, and one permanent page per case (/deployments/<slug>/).
// Built only from the public Deployments rows (data/preview/deployments.json: the fields of server/src/access/fields.js)
// grouped by server/src/public/cases.js. The full detail of each case (site, task description, workflow, integration,
// timeline, metrics, claims, evidence relations, confidence, open questions) is free since 22 Dec 2026 but is not in
// this static input: the pages link it at /app/#case/<deployment_id>, and the API, MCP and CLI serve it without a key.

import { CASE_CAVEAT, ROLE_LABELS, STATUS_DETAIL, REVIEW_LABELS, robotText } from '../server/src/public/cases.js';
import { CASE_RANK, currentStatus, sourceStart } from '../server/src/public/status.js';
import { STATUS_KEYS, STATUS_LABELS, statusKey } from '../server/src/public/projection.js';
import { outcomeSection, researchDirectory } from './deployment-graphics/outcomes.mjs';
import { mini } from './deployment-graphics/view.mjs';
import { fieldNotes } from './deployment-graphics/field-notes.mjs';
import { pilots } from './deployment-graphics/pilot-notes.mjs';
import { renderAgenteFramework } from './agente-view.mjs';
import { renderEconomics } from './economics-view.mjs';
import { renderEvidenceSummary } from './evidence-summary-view.mjs';
import { renderDeploymentStory, drawer } from './deployments-story-view.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const human = (v) => String(v ?? '').replace(/_/g, ' ');
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const sectorLabel = (v) => cap(human(v));
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'source'; } };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayText = (d) => { const [y, m, day] = String(d ?? '').split('-'); return day ? `${Number(day)} ${MONTHS[m - 1]} ${y}` : m ? `${MONTHS[m - 1]} ${y}` : y || 'date not recorded'; };
export const casePath = (c) => `/deployments/${c.slug}/`;

// The full detail of a case (Javier, 22 Dec 2026: free for everyone, no account), named the same way on every page.
// The static pages keep the public summary; the full detail opens in the app at /app/#case/<deployment_id>.
export const appCasePath = (c) => `/app/#case/${encodeURIComponent(c.id)}`;
const fullDetailLink = (c, text = 'Open the full case detail, free') => `<a href="${esc(appCasePath(c))}">${esc(text)} →</a>`;
export const PAID_CASE = ['site, city, region and environment', 'commercial relationship where documented', 'the full task description and workflow (from and to)', 'integration dependencies', 'the detailed timeline and every source claim', 'metrics with operator, value, unit, period and conditions', 'claim and evidence relations', 'confidence and review notes', 'discrepancies and open questions'];

const statusBadge = (c) => `<span class="st ${esc(c.status.key)}">${esc(c.status.detail)}</span>`;
// The tie-break, said next to the status (Codex review, 25 Nov 2026): the latest sources disagree, or their dates
// overlap, and the most advanced of their statuses is shown. Not new evidence of operation.
export const tieNote = (c) => (!c.status.dated ? 'Every source of this case is undated: its status is the most advanced one recorded, not a current status by date.'
  : c.status.tie && c.slug === 'chinapost-jianggao' && c.sources?.length === 1 && c.status.as_of === '2026-11-23'
    ? 'China Post describes both the pilot and routine operation in the same report. Of the two reported stages, the most advanced is shown. Only some of the robots entered routine use.'
  : c.status.tie ? `The latest sources disagree (${c.status.latest.map((x) => `${x.date}: ${STATUS_LABELS[x.key].toLowerCase()}`).join('; ')})${c.status.order === 'ambiguous' ? ' and their dates overlap, so their order is not known' : ''}; the most advanced is shown. This is a reading rule, not new evidence.`
    : c.status.order === 'ambiguous' ? 'The latest sources\' dates overlap (a year or month and a day inside it), so their order is not known; they agree on this status.' : null);
const countryText = (c) => [...c.countries, ...(c.country_multiple ? ['several countries, not named'] : [])].join(', ') || 'not disclosed or not confirmed';
const orgHtml = (o, links) => {
  const path = links.company(o.id);
  return `${path ? `<a href="${path}">${esc(o.name)}</a>` : esc(o.name ?? 'Organisation not recorded')} <span class="dim">${esc((ROLE_LABELS[o.role] ?? human(o.role ?? 'organisation')).toLowerCase())}${o.country ? `, ${esc(o.country)}` : ''}</span>`;
};
const robotHtml = (c, links) => {
  const own = links.robots(c);
  return `${esc(robotText(c))}${own.length ? ` · ${own.map((r) => `<a href="${r.path}">${esc(r.name)}${r.family ? ' (model line)' : ''}</a>`).join(', ')}` : ''}`;
};
const sourcesHtml = (c) => `<ul class="dc-src">${c.sources.map((s) => `<li>${s.url ? `<a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.publisher || host(s.url))} ↗</a>` : esc(s.publisher || 'Source without a link')}${s.title ? ` <span class="dim">${esc(s.title)}</span>` : ''} <span class="dim">· ${esc(s.date ? dayText(s.date) : 'date not recorded')}</span></li>`).join('')}</ul>`;
export const reporterLabel = (record) => REVIEW_LABELS[record.verification_status];
export const recordsHtml = (c) => `<details class="dc-records"><summary>${c.records} evidence record${c.records === 1 ? '' : 's'}</summary><ol>${c.public_records.map((r, i) => `<li><details><summary>Record ${i + 1} · ${esc(dayText(r.publication_date))} · ${esc(STATUS_DETAIL[r.operational_status] ?? 'Status not established')}</summary><dl class="dc-kv">${[
  ['Organisation', r.organization_name], ['Robot', [r.manufacturer, r.robot_model, r.robot_version].filter(Boolean).join(' ')],
  ['Sector', r.sector], ['Country', r.country], ['Task category', r.task_category],
  ['Reported status', STATUS_DETAIL[r.operational_status]], ['Reported by', reporterLabel(r)],
  ['Source title', r.source_title], ['Publisher', r.source_publisher], ['Publication date', r.publication_date],
].map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value || 'Not documented')}</dd></div>`).join('')}<div><dt>Source</dt><dd>${r.source_url && /^https?:\/\//.test(r.source_url) ? `<a href="${esc(r.source_url)}" rel="noopener noreferrer">Open source</a>` : 'Link not available'}</dd></div></dl><p><a href="${esc(casePath(c))}#full-detail">Open the full case record</a></p></details></li>`).join('')}</ol></details>`;

// One case as a card: the public summary in full, with its sources and its review state.
export function caseCard(c, links, { level = 3, directory = false, chart = false, title = null } = {}) {
  const text = [c.organisations.map((o) => o.name).join(' '), robotText(c), c.sectors.map(sectorLabel).join(' '), c.countries.join(' '), displayedTasks(c).join(' ')].join(' ').toLowerCase();
  return `<li class="dc" id="${esc(c.slug)}" data-status="${esc(c.status.dated ? c.status.key : 'undated')}" data-sector="${esc(c.sectors.join('|'))}" data-country="${esc([...c.countries, ...(c.country_multiple ? ['Multiple countries (not named)'] : []), ...(c.country_unknown && !c.country_multiple ? ['Not disclosed or not confirmed'] : [])].join('|'))}" data-review="${esc(c.review.key ?? '')}" data-text="${esc(text)}">
<h${level} class="dc-h"><a href="${casePath(c)}">${title ? esc(title) : `${esc(c.organisations.map((o) => o.name).filter(Boolean).join(' and ') || 'Organisation not recorded')} · ${esc(robotText(c))}`}</a></h${level}>
<p class="dc-s">${statusBadge(c)} <span class="dim">${c.status.dated ? `as of ${esc(dayText(c.status.as_of))}` : 'source date unknown'}</span> · <span class="rv rv-${esc(c.review.key ?? 'none')}">${esc(c.review.label)}</span></p>${tieNote(c) ? `<p class="dim dc-tie">${esc(tieNote(c))}</p>` : ''}
${directory ? `<p class="dc-task">${esc(displayedTasks(c).join(' · '))} <span>· ${esc(countryText(c))}</span></p>
<details class="dc-info"><summary>Names, versions and sources (${c.sources.length})</summary>` : ''}<dl class="dc-kv">
<div><dt>Organisation</dt><dd>${c.organisations.map((o) => orgHtml(o, links)).join('<br>')}</dd></div>
<div><dt>Robot as recorded</dt><dd>${robotHtml(c, links)}</dd></div>
<div><dt>Sector</dt><dd>${esc(c.sectors.map(sectorLabel).join(', ') || 'Not recorded')}</dd></div>
<div><dt>Country</dt><dd>${esc(countryText(c))}${c.country_notes.length ? ` <span class="dim">(as recorded: ${esc(c.country_notes.join('; '))})</span>` : ''}</dd></div>
<div><dt>Task</dt><dd>${esc(displayedTasks(c).join('; '))}</dd></div>
<div><dt>Evidence dates</dt><dd>${esc(c.first_date === c.last_date ? dayText(c.last_date) : `${dayText(c.first_date)} to ${dayText(c.last_date)}`)} · ${c.records} record${c.records === 1 ? '' : 's'}</dd></div>
</dl>
<details class="dc-more"><summary>${c.sources.length} source${c.sources.length === 1 ? '' : 's'}</summary>${sourcesHtml(c)}</details>
${recordsHtml(c)}${directory ? '</details>' : ''}${mini(c, chart)}
</li>`;
}

function tally(cases, key) {
  const m = new Map();
  for (const c of cases) for (const v of [].concat(key(c))) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
}
const bars = (rows, label, fmt, n, showsStatus = false) => {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return `<div class="dv"><h3>${esc(label)}</h3><ol class="dv-l">${rows.slice(0, n ?? rows.length).map(([k, v]) => `<li${showsStatus ? ` data-stage="${esc(k)}"` : ''}><span class="dv-k">${esc(fmt(k))}</span><span class="dv-b" aria-hidden="true"><i style="width:${Math.round((v / max) * 100)}%"></i></span><b>${v}</b></li>`).join('')}</ol>${n && rows.length > n ? `<p class="dim">${rows.length - n} more in the full listing.</p>` : ''}</div>`;
};

const sectorCounts = (cases) => tally(cases, (c) => c.sectors);
const countryCounts = (cases) => tally(cases, (c) => [...c.countries, ...(c.country_multiple ? ['Multiple countries (not named)'] : []), ...(c.country_unknown && !c.country_multiple ? ['Not disclosed or not confirmed'] : [])]);
const statusCounts = (cases) => STATUS_KEYS.map((key) => [key, cases.filter((c) => c.status.key === key).length]);

const operationGroups = [
  { key: 'latest', id: 'latest-operation-cases', label: 'Latest reported status',
    meaning: 'In operation according to the latest dated source for each case.' },
  { key: 'vendor', id: 'manufacturer-declared-operation-cases', label: 'Manufacturer-declared operation',
    countLabel: 'cases',
    meaning: 'Operation is declared by the manufacturer in the latest dated source. This claim is not independent confirmation of operation. These cases are separate from the latest reported in-operation group.' },
  { key: 'highest', id: 'highest-operation-cases', label: 'Highest documented status',
    meaning: 'In operation according to any dated source, even if a later report lists a different status.' },
];

export function deploymentOperationCases(cases, snapshot) {
  const cutoff = String(snapshot).slice(0, 10);
  const result = { cutoff, dated: 0, total: cases.length, latest: [], vendor: [], highest: [] };
  const keyOf = (record) => statusKey(record.operational_status);
  for (const deployment of cases) {
    const dated = deployment.public_records.filter((record) => {
      const start = sourceStart(record.publication_date);
      return start && start <= cutoff;
    });
    if (!dated.length) continue;
    result.dated += 1;
    const latest = currentStatus(dated, keyOf);
    if (latest.record.operational_status === 'vendor_claimed_operational') {
      result.vendor.push({ deployment, latest, evidence: latest.record });
    }
    const operation = dated.filter((record) => keyOf(record) === 'op');
    if (!operation.length) continue;
    const item = { deployment, latest, evidence: currentStatus(operation, keyOf).record };
    result.highest.push(item);
    if (latest.key === 'op') result.latest.push(item);
  }
  return result;
}

const operationCutoff = ({ cutoff, dated, total }) => `Evidence through <time datetime="${esc(cutoff)}">${esc(dayText(cutoff))}</time> · ${dated} of ${total} cases with dated sources`;

export function renderHomeDeploymentOperation(summary) {
  return renderEvidenceSummary({
    id: 'deployment-operation', title: 'Deployments in operation', cutoff: operationCutoff(summary), action: 'View cases',
    metrics: operationGroups.map(({ key, id, label, meaning }) => ({ key, href: `/deployments/#${id}`, count: summary[key].length, label, meaning })),
  });
}

function renderOperationCaseLists(summary) {
  return operationGroups.map(({ key, id, label, meaning, countLabel = 'in operation' }) => `<section class="deployment-operation-cases" aria-labelledby="${id}">
<h3 id="${id}" tabindex="-1">${label} · ${summary[key].length} ${countLabel}</h3>
<p class="dim">${operationCutoff(summary)}. ${meaning}</p>
${summary[key].length ? `<ol>${summary[key].map(({ deployment, latest, evidence }) => {
    const record = key === 'highest' ? evidence : latest.record;
    const publisher = record.source_publisher || record.source_title || 'Source';
    const url = String(record.source_url ?? '').match(/https?:\/\/[^\s|,;]+/)?.[0];
    const citation = url ? `<a href="${esc(url)}" rel="noopener noreferrer">${esc(publisher)}</a>` : esc(publisher);
    return `<li><a href="${casePath(deployment)}">${esc(caseOrgText(deployment))} · ${esc(robotText(deployment))}</a>
<span class="dim">${key === 'vendor' ? 'Manufacturer-declared operation · ' : ''}${citation} · ${esc(dayText(record.publication_date))}${key === 'highest' && latest.key !== 'op' ? ` · Latest status: ${esc(STATUS_LABELS[latest.key])}` : ''}</span></li>`;
  }).join('')}</ol>` : '<p>No cases match this definition at the cutoff.</p>'}
</section>`).join('\n');
}

export function renderAdoptionSummary(cases, { home = false, snapshot, table = '' } = {}) {
  const dated = cases.filter((c) => c.status.dated);
  const undated = cases.filter((c) => !c.status.dated);
  const recorded = statusCounts(undated).filter(([, count]) => count)
    .map(([key, count]) => `${count} ${STATUS_LABELS[key].toLowerCase()}`).join(', ');
  return `<section class="dv-sec" id="adoption" aria-labelledby="adoption-h">
<h2 id="adoption-h"${home ? ' class="h2"' : ''}>Adoption <em>at a glance</em></h2>
<p class="dim">Latest reported status for ${dated.length} dated cases. Sector and country include all ${cases.length} cases. A case can span more than one sector or country.</p>
<div class="dv-grid">
${bars(statusCounts(dated), `Current status (${dated.length} dated cases)`, (key) => STATUS_LABELS[key], undefined, true)}
${bars(sectorCounts(cases), 'Sector', sectorLabel, 10)}
${bars(countryCounts(cases), 'Deployment country', (value) => value, 10)}
</div>
${undated.length ? `<p class="key">Source date unknown for ${undated.length} ${undated.length === 1 ? 'case' : 'cases'} (${esc(recorded)} as recorded). These cases sit outside the current-status chart.</p>` : ''}
<p class="key">Status follows the latest dated source for each case. The <a href="${home ? '/deployments/' : ''}#evolution">historical chart</a> uses the same rule at each date. Cases reflect the available public evidence. See the <a href="/method/#deployments">status definitions</a>.</p>
${table}
${home ? `<p class="key">Snapshot ${esc(snapshot)} · <a href="/deployments/#cases">Explore the cases and sources</a></p>` : ''}
</section>`;
}

export function renderHomeAdoption(cases, companies, snapshot) {
  const paths = new Map(companies.flatMap((c) => [c.id, ...(c.organization_ids ?? [])].map((id) => [id, `/companies/${c.slug}/`])));
  const ordered = [...cases].sort((a, b) => CASE_RANK[a.status.key] - CASE_RANK[b.status.key]
    || String(a.organisations[0]?.name ?? '').localeCompare(String(b.organisations[0]?.name ?? ''))
    || robotText(a).localeCompare(robotText(b)));
  const rows = ordered.map((c) => {
    const organisations = c.organisations.map((o) => {
      const path = paths.get(o.id);
      const name = esc(o.name || 'Organisation not recorded');
      return path ? `<a href="${esc(path)}">${name}</a>` : name;
    }).join('<br>');
    const status = `${STATUS_LABELS[c.status.key]}${c.status.dated ? '' : ' (sources undated)'}`;
    const years = [...new Set([c.first_date, c.last_date].filter(Boolean).map((date) => date.slice(0, 4)))].join(' to ');
    return `<tr><td class="adopt-status ${esc(c.status.key)}">${esc(status)}</td><td class="adopt-org">${organisations}</td><td><a href="${casePath(c)}">${esc(robotText(c))}</a></td><td>${esc(c.sectors.map(sectorLabel).join(', ') || 'Not recorded')}</td><td>${esc(countryText(c))}</td><td>${esc(years || 'Not recorded')}</td><td>${c.records}</td></tr>`;
  }).join('');
  const table = `<details class="adopt-table"><summary>All ${cases.length} cases as a table</summary><div class="adopt-scroll"><table><thead><tr><th scope="col">Status as recorded</th><th scope="col">Organisation</th><th scope="col">Robot as recorded</th><th scope="col">Sector</th><th scope="col">Country</th><th scope="col">Years</th><th scope="col">Records</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
  return renderAdoptionSummary(cases, { home: true, snapshot, table });
}

// The two rates overlap. Keep the published metrics separate and on identical scales.
function fieldExample(cases) {
  const slug = 'bd-atlas-hmgma-rmac-2026';
  const study = pilots[slug];
  if (!study || !cases.some(c => c.slug === slug)) return '';
  const measures = study.chart.rows;
  const bars = measures.map(({ label, amount, value }) =>
    `<div class="field-measure"><span>${esc(label)}</span><b>${esc(value)}</b>
    <svg aria-hidden="true" viewBox="0 0 100 4" preserveAspectRatio="none"><rect width="100" height="4" fill="var(--line-2)"/><rect width="${Number(amount)}" height="4" fill="currentColor"/></svg></div>`
  ).join('');
  return `<section class="field-example" id="atlas-trial" aria-labelledby="atlas-trial-title">
  <img loading="lazy" src="/assets/robots/boston-dynamics-atlas-industrial-electric/atlas-industrial-electric-full-body.webp" alt="Atlas, the industrial electric humanoid from Boston Dynamics" width="292" height="846">
  <div><p class="kicker">Factory trial · Hyundai · Georgia, US</p>
  <h2 id="atlas-trial-title">How much help did Atlas need?</h2>
  <p>Atlas had to put the right parts in the right slots. A sequence could count as complete even when a person stepped in. Boston Dynamics reports one intervention roughly every 20 minutes, usually a spoken prompt.</p>
  <a href="/deployments/${slug}/#evidence-chart">See the trial and its limits ↗</a></div>
  <figure>${bars}<figcaption>Both rates can include the same sequence. The share completed unaided is unknown.<br>Source and image · <a href="${esc(study.refs[0].url)}">Boston Dynamics ↗</a></figcaption></figure>
  </section>`;
}

// Page order (22 Dec 2026): compact intro, the three-chapter story, the evolution chart (when given), the page
// navigation, then the tools. Long tools and essays sit in short native drawers; every section id is unchanged.
export function renderDeploymentsCategory({ cases, chartCases = new Set(), cardTitles = new Map(), links, offer, head, snapshot, safety = '', whatChanged = '', programmes = '', dataPilot = '', documentation = '', robotTypes = '', commercial = '', offersPath = null, evolution = '' }) {
  const types = new Map(scopeData.entries.map(e => [e.entry_id, e.scopes]));
  const events = commercialData.relationships.flatMap(r => r.events);
  const matrix = Object.fromEntries(cases.map(c => [c.slug, { ...matrixCase(c, types.get(c.id) || [], events, String(snapshot).slice(0,10)), site: linkedSite(c, atlas) }]));
  const tasks = [...new Set(cases.flatMap(c => c.public_records.map(r => r.task_category).filter(Boolean)))].sort();
  const byStatus = statusCounts(cases.filter((c) => c.status.dated));
  const operation = deploymentOperationCases(cases, snapshot);
  const sectors = sectorCounts(cases);
  const countries = countryCounts(cases);
  const reviews = tally(cases, (c) => c.review.key ?? 'none');
  const opt = (v, l, n) => `<option value="${esc(v)}">${esc(l)} (${n})</option>`;
  const REVIEW = Object.fromEntries(cases.map((c) => [c.review.key ?? 'none', c.review.label]));
  return `${head}
${renderDeploymentStory(cases, { snapshot })}
${fieldExample(cases)}
${drawer('Research notes', 'What would change our assessment of each deployment?', researchDirectory(cases))}
${evolution ? `${evolution}\n` : ''}<nav class="views dc-jump" aria-label="On this page">${robotTypes ? '<a href="#robot-type">By robot type</a>' : ''}${commercial ? '<a href="#buyers">Buyers and orders</a>' : ''}${programmes ? '<a href="#programmes">Programme matrix</a>' : ''}${dataPilot ? '<a href="#deployment-data">Data collection and model updates</a>' : ''}${whatChanged ? '<a href="#what-changed">What changed</a>' : ''}<a href="#commercial-alerts">Commercial alerts</a><a href="#deal-model">Buyer and provider economics</a><a href="#cases">Browse all ${cases.length} cases</a><a href="#agente">The AGENTE framework</a>${safety ? '<a href="#safety">Safety and standards</a>' : ''}<a href="#economics">Economics and ROI calculator</a><a href="#adoption">Adoption at a glance</a><a href="#offer">Custom reports</a>${documentation ? '<a href="#document-a-deployment">Document a deployment</a>' : ''}</nav>
${robotTypes ? `${robotTypes}\n` : ''}${drawer('Buyers, orders and commercial alerts', 'Signed agreements, extensions and closures, and what buyers and providers pay', `${commercial ? `${commercial}\n` : ''}${commercialAlerts()}`)}
${drawer('Programmes and data collection', 'Multi-site programmes, and cases that feed robot learning', `${programmes}${dataPilot ? `\n${dataPilot}` : ''}`)}
${drawer('Custom reports and studies', 'Tailored reports and documenting your deployment', offer + documentation)}
${drawer('Countries, sectors and adoption', 'Compare coverage and different measures of operation', renderAdoptionSummary(cases) + renderHomeDeploymentOperation(operation))}
${drawer('The in-operation cases, one by one', 'Each case behind the three operation counts, with its source', renderOperationCaseLists(operation))}
${drawer('The AGENTE framework', 'Six stages for planning, testing and evaluating a deployment', renderAgenteFramework())}
${drawer('Safety and standards', 'Plan a site assessment and check manufacturer evidence', safety)}
${drawer('Costs and ROI calculator', 'Compare the cost per accepted task', renderEconomics({ offersPath }))}
${drawer('What changed', 'Recent reports and updates to existing cases', whatChanged)}
<section class="dc-sec" id="cases" aria-labelledby="cases-h"><h2 id="cases-h">All ${cases.length} cases</h2>
<form class="dc-filters" id="dc-filters" hidden role="search" aria-label="Filter the cases">
<label class="dcf dcf-q"><span>Company or robot</span><input type="search" name="q" autocomplete="off" placeholder="e.g. Agility, BMW, Digit"></label>
<label class="dcf"><span>Status</span><select name="status"><option value="">Any status</option>${byStatus.filter(([, n]) => n).map(([k, n]) => opt(k, STATUS_LABELS[k], n)).join('')}${opt('dated', 'All dated cases', cases.filter(c => c.status.dated).length)}${opt('undated', 'Source date unknown', cases.filter((c) => !c.status.dated).length)}</select></label>
<label class="dcf"><span>Sector</span><select name="sector"><option value="">Any sector</option>${sectors.map(([k, n]) => opt(k, sectorLabel(k), n)).join('')}</select></label>
<label class="dcf"><span>Country</span><select name="country"><option value="">Any country</option>${[...countries].sort((a, b) => a[0].localeCompare(b[0])).map(([k, n]) => opt(k, k, n)).join('')}</select></label>
<label class="dcf"><span>Task</span><select name="task"><option value="">Any recorded task</option>${tasks.map(t => `<option value="${esc(t)}">${esc(cap(human(t)))}</option>`).join('')}</select></label>
<label class="dcf"><span>Robot type</span><select name="robotType"><option value="">All cases</option><option value="humanoid">Includes humanoid</option><option value="other">Includes other robot</option><option value="unknown">Not established</option></select></label>
<label class="dcf"><span>Reported by</span><select name="review"><option value="">Anyone</option>${reviews.map(([k, n]) => opt(k, REVIEW[k], n)).join('')}</select></label>
<button type="reset" class="dcf-clear">Clear</button>
<p class="dcf-count" id="dc-count" role="status" aria-live="polite"></p>
</form>
<script type="application/json" id="dc-index">${JSON.stringify(matrix).replaceAll('<','\\u003c')}</script>
<details class="dc" id="dc-matrix" hidden><summary>Compare makers, operators and deployment locations</summary>
<p id="dc-flow" role="status"></p>
<p>Each step counts cases with strictly later source periods. Trials include tests. Operation may be limited to one task. Extensions must name just this case. This sequence measures reporting history, not conversion rates or fleet size.</p>
<p>Task, sector and deployment country match one record. Robot type and history describe the whole case. Open the case for site details and sources. A partner role alone does not establish integration.</p>
<div id="dc-pairs"></div></details>
<ol class="dcs" id="dcs">${cases.map((c) => caseCard(c, links, { directory: true, chart: chartCases.has(c.id), title: cardTitles.get(casePath(c)) })).join('')}</ol>
<p class="empty" id="dcs-empty" hidden>No case matches every filter. Clear a filter to see more.</p>
</section>
<section id="paid"><h2>The full detail of each case, free</h2><p>Every case opens in full in the app, without an account: ${esc(PAID_CASE.join('; '))}, and its case history. The same detail is in the API, MCP and CLI without a key. Missing information stays missing: nothing fills gaps with estimates.</p></section>
<p class="meta">Public summaries, data as of ${esc(String(snapshot).slice(0, 10))}. Cases group the research team's claim-level records by its own deployment id: several sources about one deployment are one case.</p>`;
}

// historyLine: the public latest-update line and coverage label (tools/deployment-updates-view.mjs), or '' without the
// public history snapshot.
// Historical field reports keyed by slug, original source, publication date and reported status.
const fieldReports = new Map(Object.entries({
  "robic-hnp-toledo": [
    "https://www.aei.gob.es/noticias/robic-robot-social-servicio-rehabilitacion-infantil",
    "2026-05-25",
    "Pilot",
    "Supervised rehabilitation exercises",
    "The Toledo hospital evaluated a physical robot in a paediatric study. The programme also included home exercises with a virtual avatar."
  ],
  "robic-nino-jesus": [
    "https://www.aei.gob.es/noticias/robic-robot-social-servicio-rehabilitacion-infantil",
    "2026-05-25",
    "Pilot",
    "Supervised rehabilitation exercises",
    "Niño Jesús evaluated Robic in a separate patient group within the same research programme as Toledo."
  ],
  "robic-gaudem": [
    "https://www.comunidad.madrid/noticias/2026/08/17/comunidad-madrid-amplia-diez-centros-educativos-robotica-e-ia-reforzar-atencion-temprana-alumnos-necesidades-especiales",
    "2026-08-17",
    "Pilot",
    "School activities with teachers and therapists",
    "Madrid reported an eight-month pilot at Colegio Gaudem. Its announcement identified nine more schools for a future expansion."
  ],
  "juande-cordoba": [
    "https://hsjdcordoba.es/el-cait-del-hospital-san-juan-de-dios-de-cordoba-incorpora-un-robot-como-apoyo-a-sus-terapias-para-ninos-con-dificultades-neuromotoras/",
    "2024-06-27",
    "In operation",
    "Therapist-led motor exercises",
    "The Córdoba centre reported that 20 children had interacted with Juande in therapist-led activities."
  ],
  "juande-sevilla": [
    "https://www.sspa.juntadeandalucia.es/agenciadecalidadsanitaria/cait-sjd-sevilla/",
    "2024-09-23",
    "In operation",
    "Motor and cognitive rehabilitation support",
    "Andalusia’s quality agency documented Juande at the San Juan de Dios early intervention centre in Seville."
  ],
  "curro-virgen-rocio": [
    "https://www.sspa.juntadeandalucia.es/servicioandaluzdesalud/todas-noticia/el-robot-curro-da-paso-haru-en-el-virgen-del-rocio-para-detectar-senales-sociales-y-emocionales-en",
    "2023-11-15",
    "In operation",
    "Paediatric activity support",
    "Historical use only. In 2023 the Andalusian Health Service described Curro’s earlier work and announced a planned transition to Haru."
  ],
  "ameca-hnf-paderborn": [
    "https://www.hnf.de/das-hnf/presse/pressemitteilungen/ansicht/artikel/neue-attraktion-im-hnf-humanoider-roboter-ameca.html",
    "2025-07-22",
    "In operation",
    "Visitor conversations",
    "The Heinz Nixdorf MuseumsForum reported a stationary Ameca that could converse with visitors using ChatGPT."
  ],
  "ameca-nuremberg": [
    "https://www.deutsches-museum.de/en/nuernberg/news?cHash=f56cce393fe14c0729c4501cb9ea5b46&tx_news_pi1%5Baction%5D=detail&tx_news_pi1%5Bcontroller%5D=News&tx_news_pi1%5Bnews%5D=491",
    "2024-07-09",
    "In operation",
    "Visitor interaction",
    "The Deutsches Museum described Ameca joining the Nuremberg exhibition after a guest appearance in 2022."
  ],
  "ameca-chm-mountain-view": [
    "https://computerhistory.org/press-releases/computer-history-museum-unveils-chatbots-decoded-exploring-ai-exhibit/",
    "2024-11-20",
    "In operation",
    "Multilingual visitor interaction",
    "The Computer History Museum introduced Ameca as part of Chatbots Decoded in Mountain View."
  ],
  "neura-founders-forum-palletizing-2026": [
    "https://neura-robotics.com/neura-gym-stuttgart-physical-ai-training/",
    "2026-12-17",
    "Testing or demonstration",
    "Joint palletizing with MAiRA",
    "NEURA presented this logistics demonstration at the Founders Forum in Leinfelden-Echterdingen. MiPA prepared shopping baskets in a separate cell at the same event. The demonstration leaves open how often the robots can repeat the task without help."
  ],
  "neura-founders-forum-baskets-2026": [
    "https://neura-robotics.com/neura-gym-stuttgart-physical-ai-training/",
    "2026-12-17",
    "Testing or demonstration",
    "Preparing click-and-collect baskets",
    "NEURA showed MiPA preparing shopping baskets for a simulated click-and-collect order at its Founders Forum in Leinfelden-Echterdingen. The company gave no order accuracy figures or evidence of routine use by a retailer. A separate cell at the same event demonstrated palletizing."
  ],
  "pepper-uz-brussel": [
    "https://uz-brussel.prezly.com/uz-brussel-test-sociale-robot-uit-in-de-strijd-tegen-covid-19",
    "2020-05-26",
    "Pilot",
    "Patient reception",
    "UZ Brussel tested one Pepper robot under supervision to explain precautions to patients in Dutch and French."
  ],
  "changzhou-first-guidance": [
    "https://hospital-admin.suda.edu.cn/87/fc/c7767a690172/page.htm",
    "2026-03-04",
    "In operation",
    "Outpatient guidance",
    "Changzhou First People’s Hospital described two humanoids guiding visitors. Its earlier interaction count belongs to the underlying digital system."
  ]
}));
// Hospital reports apply only while the recorded sources and status still match.
const nursingReports = new Map(Object.entries({
  "nurabot-tc-vgh-taichung": {
    "status": "Operation claimed by the vendor, unconfirmed",
    "sources": [
      [
        "https://global.kawasaki.com/en/corp/newsroom/news/detail/?f=20250704_7252",
        "2025-07-04"
      ],
      [
        "https://blogs.nvidia.com/blog/foxconn-smart-hospital-robot/",
        "2025-05-18"
      ],
      [
        "https://www.foxconn.com/en-us/press-center/events/industry-events/1794",
        "2025-07-22"
      ],
      [
        "https://inews.setn.com/news/1741578",
        "2025-10-27"
      ],
      [
        "https://www.honhai.com/zh-tw/press-center/events/csr-events/1924",
        "2025-12-04"
      ]
    ],
    "task": "Ward deliveries and patient guidance",
    "note": "During the trial, the hospital’s deputy nursing director described bedside deliveries of wound care kits and patient education materials. Other reports describe medicine and specimen transport, patient guidance and night patrols. Foxconn reported entry into service in December 2025. We found no hospital confirmation of routine use."
  },
  "nurabot-tpe-vgh-chemotherapy": {
    "status": "Testing or demonstration",
    "sources": [
      [
        "https://www.vghtpe.gov.tw/vghtpe/News!one.action?nid=16749",
        "2026-11-26"
      ]
    ],
    "task": "Chemotherapy medication handoff",
    "note": "Taipei Veterans General Hospital demonstrated how Nurabot linked patient identity and the medication order to a nurse’s confirmation at handoff. A separate FARobot vehicle transported the medicine. The demonstration did not establish routine use or autonomous drug administration."
  },
  "nurabot-tungs-taichung": {
    "status": "In operation",
    "sources": [
      [
        "https://www.foxconn.com/en-us/press-center/events/csr-events/2045",
        "2026-06-01"
      ],
      [
        "https://global.sltung.com.tw/news_d/486/502/1014/0/0/13005",
        "2026-12-07"
      ]
    ],
    "task": "Nursing support on hospital wards",
    "note": "Tungs’ Taichung MetroHarbor Hospital confirmed in December 2026 that Nurabot assists nurses on the wards. The hospital assigned deliveries of supplies, medicines and specimens to a separate FARobot mobile robot. The start date of Nurabot’s service remains unknown."
  }
}));
function nursingReport(c) {
  const report = nursingReports.get(c.slug);
  if (!report || report.status !== c.status.detail || report.sources.length !== c.sources?.length) return null;
  return report.sources.every(([url, date]) => c.sources.some((s) => s.url === url && s.date === date)) ? report : null;
}
// Source-specific context. A later source or change of status requires a fresh reading.
const sourceContext = (c) => {
  const nursing = nursingReport(c);
  if (nursing) return nursing.note;
  if (c.sources?.length !== 1) return '';
  const [source] = c.sources;
  const report = fieldReports.get(c.slug);
  if (report && source.url === report[0] && source.date === report[1] && c.status.detail === report[2]) return report[4];
  switch (c.slug) {
    case 'mimic-audi-ingolstadt-doors':
      return source.date === '2026-12-10' && source.url?.endsWith('/mimic-robotics-black-forest-labs-schielt-auf-roboter-2612-216211.html') && c.status.detail === 'Pilot'
        ? 'Golem describes a pilot with robot arms handling door seals. The report leaves regular production use unconfirmed.' : '';
    case 'state-grid-ordos-inspection':
      return source.date === '2026-12-17' && source.url?.endsWith('/c/8yvhyYcgws4') && c.status.detail === 'Testing or demonstration'
        ? 'The report covers one inspection trial on 14 December. It does not establish how often the robot ran after the test.' : '';
    case 'state-grid-beijing-cigezhuang':
      return source.date === '2026-07-14' && source.url?.endsWith('/t20260714_4761361.html') && c.status.detail === 'Testing or demonstration'
        ? 'The municipal notice lists TianGong among the robots admitted to a validation and training programme. It gives no individual test result for TianGong.' : '';
    case 'state-grid-hangzhou-vr-training':
      return source.date === '2026-02-09' && source.url?.endsWith('/c1008-40662105.html') && c.status.detail === 'Testing or demonstration'
        ? 'Staff used VR headsets and controllers to guide humanoids through switching exercises. The training session provides no evidence of autonomous switching on a live grid.' : '';
    default: return '';
  }
};

function displayedTasks(c) {
  const nursing = nursingReport(c);
  if (nursing) return [nursing.task];
  if (c.slug.startsWith('neura-founders-forum-') && fieldReports.has(c.slug) && sourceContext(c)) return [fieldReports.get(c.slug)[3]];
  if (c.sources?.length === 1 && c.tasks.length === 1 && c.tasks[0] === 'Task not specified in the sources' && sourceContext(c)) {
    if (fieldReports.has(c.slug)) return [fieldReports.get(c.slug)[3]];
    if (c.slug === 'state-grid-beijing-cigezhuang') return ['Validation and training programme'];
    if (c.slug === 'state-grid-hangzhou-vr-training') return ['Teleoperated switching practice'];
  }
  return c.tasks;
}

export function renderCasePage(c, links, { historyLine = '', graphic = '' } = {}) {
  // Dated editorial findings and the historical catalogue state are different layers.
  // Keep the full original identities, versions and status in the public summary.
  const review = graphic && (fieldNotes[c.slug] || pilots[c.slug]);
  const intro = review ? `<h1 class="deployment-case-title">${esc(review.org)} <em>· ${esc(review.model)}</em></h1>
<p class="lede">${esc(review.finding)}</p>` : `<h1 class="deployment-case-title">${partnerOnly(c) ? 'Technology partner · ' : ''}${esc(c.organisations.map((o) => o.name).filter(Boolean).join(' and ') || 'Organisation not recorded')} <em>· ${esc(robotText(c))}</em></h1>
<p class="lede">${statusBadge(c)} ${c.status.dated ? `as of ${esc(dayText(c.status.as_of))}` : '(source date unknown)'}. ${esc(c.review.label)}.</p>${tieNote(c) ? `<p class="caveat">${esc(tieNote(c))}</p>` : ''}
<p class="caveat">The records are claims from named sources, not facts verified by whyhumanoid. Status reflects the latest dated reports. It does not establish current service or prove that a target was met.</p>`;
  const scope = review ? `<p class="caveat">The catalogue records claims from named sources. They are not facts verified by whyhumanoid. The status reflects the latest dated entries${c.status.tie ? ', which carry different stages. The most advanced stage is displayed below' : ''}. These entries cannot establish current service. The dated field review above gives our interpretation of the linked publications.</p>` : '';
  return `<p class="kicker">Deployment case · ${esc(c.records)} record${c.records === 1 ? '' : 's'}</p>
${intro}${sourceContext(c) ? `<p class="caveat">${esc(sourceContext(c))}</p>` : ''}
${outcomeSection(c.slug)}
${graphic}<section><h2>Public summary</h2>${scope}
<dl class="kv">
<dt>Organisation</dt><dd>${c.organisations.map((o) => orgHtml(o, links)).join('<br>')}</dd>
<dt>Robot as recorded</dt><dd>${robotHtml(c, links)}${c.robots.some((r) => !r.version) ? '<br><span class="dim">Version not disclosed in the sources where it is missing.</span>' : ''}</dd>
<dt>Sector</dt><dd>${esc(c.sectors.map(sectorLabel).join(', ') || 'Not recorded')}</dd>
<dt>Country</dt><dd>${esc(countryText(c))}${c.country_notes.length ? ` <span class="dim">(as recorded: ${esc(c.country_notes.join('; '))})</span>` : ''}</dd>
<dt>Task</dt><dd>${esc(displayedTasks(c).join('; '))}</dd>
<dt>Latest status</dt><dd>${esc(c.status.detail)} (${esc(c.status.label)}), as of ${esc(dayText(c.status.as_of))}</dd>
<dt>Reported by</dt><dd>${esc(c.review.label)}</dd>
<dt>Evidence dates</dt><dd>${esc(c.first_date === c.last_date ? dayText(c.last_date) : `${dayText(c.first_date)} to ${dayText(c.last_date)}`)}</dd>
${historyLine}</dl></section>${c.slug === 'ubtech-cruzr-s2-loxxess-bor-2026' ? '\n<section><h2>Try the workflow</h2><p><a href="/simulators/labs/palletizing-flow/">Palletizing flow lab</a>: compare stacking and transport with invented timings. This exercise is not a reconstruction or a measured result of the LOXXESS pilot.</p></section>' : ''}
<section><h2>Sources</h2>${sourcesHtml(c)}<p class="key">Each source is a public document as recorded by the research team. Its claims are summarised above as a status, not quoted.</p></section>
<section><h2>Evidence records</h2>${recordsHtml(c)}</section>
<section class="dc-paid" id="full-detail"><h2>Full case detail</h2><p>For this case, free and without an account: ${esc(PAID_CASE.join('; '))}, and its case history. Missing information stays missing.</p><p class="cta">${fullDetailLink(c)}</p></section>`;
}

// Document titles of the case pages (SEO, 1 Dec 2026): one distinct, readable title per case, built only from the
// public summary the page already shows (server/src/access/fields.js: organisation, robot, country, task category,
// status as recorded, source publication dates and the deployment id). Pattern: "<robot> at <organisation>: <status>",
// then, only for cases that still share that text, the first public values that tell them apart (deployment country,
// years of the sources, task category); a group that no public value separates gets its case id (the URL slug).
// The status in metadata says whose claim it is: "reported in operation", and a vendor claim stays "unconfirmed".
const TITLE_STATUS = { 'In operation': 'reported in operation', Pilot: 'pilot', 'Testing or demonstration': 'testing or demonstration', 'Announced (planned or agreed)': 'announced', 'Operation claimed by the vendor, unconfirmed': 'operation claimed by the vendor, unconfirmed', Unresolved: 'status unresolved' };
const listText = (xs) => (xs.length <= 2 ? xs.join(' and ') : `${xs[0]}, ${xs[1]} and ${xs.length - 2} more`);
export const caseOrgText = (c) => listText(c.organisations.map((o) => o.name).filter(Boolean)) || 'an organisation not recorded';
// The robot as recorded, without versions (they stay on the page): a model that repeats its maker's name is shown once.
export const caseRobotShort = (c) => {
  const names = [];
  for (const r of c.robots) {
    const m = r.manufacturer, model = r.model;
    const n = m && model && model.toLowerCase().startsWith(m.toLowerCase()) ? model : [m, model].filter(Boolean).join(' ');
    if (n && !names.some((x) => x.toLowerCase() === n.toLowerCase())) names.push(n);
  }
  return names.length > 2 ? `${names.length} robots` : names.join(' and ');
};
const yearsText = (c) => { const ys = [...new Set([c.first_date, c.last_date].filter(Boolean).map((d) => String(d).slice(0, 4)))]; return ys.length ? `reported ${ys.join(' to ')}` : 'source dates not recorded'; };
const countryTitle = (c) => (c.countries.length ? listText(c.countries) : c.country_multiple ? 'several countries' : 'country not disclosed');
const TITLE_KEYS = [countryTitle, yearsText, (c) => c.tasks.map((t) => t.charAt(0).toLowerCase() + t.slice(1)).join(' and ')];
// The operator is not named in the public record of the Cartesius project.
const partnerOnly = (c) => c.slug === 'baubot-cartesius-utrecht' && c.organisations.length === 1 && c.organisations[0].role === 'technology_partner';
export function caseTitles(cases) {
  const base = (c) => `${caseRobotShort(c) ? `${caseRobotShort(c)}${partnerOnly(c) ? ' · technology partner ' : ' at '}${caseOrgText(c)}` : `Robot deployment at ${caseOrgText(c)}`}: ${TITLE_STATUS[c.status.detail] ?? c.status.detail.toLowerCase()}`;
  const titles = new Map(cases.map((c) => [c, base(c)]));
  const clashes = () => { const g = new Map(); for (const [c, t] of titles) g.set(t, [...(g.get(t) ?? []), c]); return [...g.values()].filter((x) => x.length > 1); };
  // Each step only adds a value that differs inside the clashing group, so no title carries a value that tells nothing.
  for (const key of TITLE_KEYS) for (const group of clashes()) if (new Set(group.map(key)).size > 1) for (const c of group) titles.set(c, `${titles.get(c)}, ${key(c)}`);
  for (const group of clashes()) for (const c of group) titles.set(c, `${titles.get(c)}, case ${c.slug}`);
  return new Map([...titles].map(([c, t]) => [c.slug, t]));
}

// The meta description of a case page: its distinct title first, then the public summary (the status date, sector,
// country, task category and the number of sources). Nothing the page does not already show.
export const caseDescription = (c, title) => `${title} (${c.status.dated ? `status as of ${dayText(c.status.as_of)}` : 'source date unknown'}). ${c.sectors.map(sectorLabel).join(', ') || 'sector not recorded'}; ${countryText(c)}; task: ${c.tasks.map((t) => t.charAt(0).toLowerCase() + t.slice(1)).join('; ')}. Public summary with ${c.sources.length} source${c.sources.length === 1 ? '' : 's'}.`;

// Cases that name a robot or a company, for their own pages.
export function casesHtml(list, links, { heading = 'Deployment cases' } = {}) {
  if (!list.length) return '';
  return `<section><h2>${esc(heading)} <span class="dim">(${list.length})</span></h2><ol class="dcs dcs-compact">${list.map((c) => caseCard(c, links, { level: 3 })).join('')}</ol><p class="key">${esc(CASE_CAVEAT)} <a href="/deployments/">All cases</a>.</p></section>`;
}
