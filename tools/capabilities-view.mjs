// Static HTML and agent documentation for robot tasks and agent capabilities (data/capabilities/relations.json, 17 Dec
// 2026): the #capabilities section of /software/, the section of /agents/ and the guide text of llms.txt and agents.md.
// Complete without JavaScript. Everything comes from the validated relation file; live answers are linked, not copied.
import { readFileSync } from 'node:fs';
import { EVIDENCE_STAGES, capabilityProblems, refId, refKind } from '../server/src/capabilities/contract.js';
import { OPERATIONS } from '../server/src/capabilities/service.js';
import { offerPath } from '../server/src/offers/service.js';
import { paths as reportPaths } from './deployment-report/offer.mjs';

export const FILE = 'data/capabilities/relations.json';
// One note on the page, right after the assessment of this task.
const REPORT_NOTE_TASK = 'task_industrial_inspection_rounds_v1';
const REPORT_NOTE = `<div class="note" id="capabilities-next"><p>Assessing one of these tasks for your own site? See how a deployment report compares robots, integrators and costs. The example is a fictional packing company, Envases del Tajo, with illustrative figures and a palletising task.</p>
<p class="views"><a href="${reportPaths.en}#example">See a deployment report example</a><a href="${reportPaths.en}#enquiry">Request a deployment report</a></p></div>`;
const root = new URL('../', import.meta.url);
export function readRelationFile() {
  const file = JSON.parse(readFileSync(new URL(FILE, root), 'utf8'));
  const problems = capabilityProblems(file);
  if (problems.length) throw new Error(`${FILE}: ${problems.slice(0, 10).join('; ')}`);
  return file;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// The public page of a referenced record.
export function refPath(ref) {
  const id = refId(ref);
  return { offer: () => offerPath(id), software_profile: () => `/software/${id}/`, other_robot_model: () => `/other-robots/models/${id.replace(/^OR-M-/, '').toLowerCase()}/`, other_robot_case: () => `/other-robots/cases/#${id}`, other_robot_family: () => `/other-robots/families/${id}/` }[refKind(ref)]();
}
const BASIS = { source_published: 'published', source_updated: 'page updated', source_checked: 'checked, source undated', record_reported: 'reported', record_source_published: 'published', record_checked: 'checked' };
const ROLE = { robot: 'Robot record', robot_family: 'Robot family', case: 'Reported case', offer: 'Offer', offer_inclusion_unknown: 'Offer, inclusion not stated', software_profile: 'Software profile' };
export const queryUrl = (api, params) => `${api}/v1/capabilities?${new URLSearchParams(params)}`;

function claimItem(file, k) {
  const s = file.sources.find((x) => x.id === k.source_id);
  const link = s ? `<a href="${esc(s.url)}" rel="noopener noreferrer" title="${esc(s.locator)}">${esc(s.publisher)}</a>` : `<a href="${esc(refPath(k.record))}">catalogue record and its sources</a>`;
  return `<li><p>${esc(k.text)}</p><p class="sw-meta"><span class="sw-cite">${link}, ${esc(BASIS[k.as_of.basis])} <time datetime="${esc(k.as_of.date)}">${esc(k.as_of.date)}</time></span></p></li>`;
}
function capabilityCard(file, c, api, profileIds) {
  // A planned profile has no page yet: it is left out of the links until the software data holds it.
  const links = c.refs.filter((r) => refKind(r.ref) !== 'software_profile' || profileIds.has(refId(r.ref))).map((r) => [ROLE[r.role], refPath(r.ref), refId(r.ref)]);
  return `<li class="cap-card" id="${esc(c.id)}"><p class="eyebrow">${esc(EVIDENCE_STAGES[c.evidence_stage])}</p>
<h4>${esc(c.title)}</h4>
<p class="sw-pc-s">${esc(c.summary)}</p>
<details class="sw-facts"><summary>Evidence and open questions</summary>
${[['Documented actions', c.actions], ['Documented observations', c.observations]].filter(([, items]) => items.length).map(([label, items]) => `<h5>${label}</h5><ul>${items.map((i) => `<li><p>${esc(i.text)}</p></li>`).join('')}</ul>`).join('')}
${c.interface_id ? `<h5>Permission and version</h5><ul><li><p>${esc(c.permission.text)}</p></li><li><p>${esc(c.enabled_version.text)}</p></li></ul>` : ''}
<h5>What the sources say</h5><ul>${c.claims.map((k) => claimItem(file, k)).join('')}</ul>
<h5>Not established</h5><ul>${c.unknowns.map((u) => `<li><p>${esc(u.text)}</p></li>`).join('')}</ul>
${links.length ? `<h5>Catalogue records</h5><ul>${links.map(([role, path, id]) => `<li><p>${esc(role)}: <a href="${esc(path)}">${esc(id)}</a></p></li>`).join('')}</ul>` : ''}</details>
<p class="sw-pc-l"><a href="${esc(queryUrl(api, { op: 'get_capability_history', capability: c.id }))}">Dated history (JSON)</a></p></li>`;
}
// profileIds: the ids of the published software profiles.
export function renderCapabilities(file, api, profileIds) {
  return `<section class="atlas-sec" id="capabilities" aria-labelledby="capabilities-h">
<div class="sec-h"><h2 id="capabilities-h">Robot tasks and agent capabilities</h2><p>Start from a task and see what robots and software agents are documented to do, where, and what you still need to ask. Demonstrations, reported operation and commercial offers are kept apart.</p></div>
${file.tasks.map((t) => `<section id="${esc(t.id.replace(/_/g, '-'))}"><h3>${esc(t.label)}</h3><p>${esc(t.summary)}</p>
<ul class="sw-pcs">${file.capabilities.filter((c) => c.task_id === t.id).map((c) => capabilityCard(file, c, api, profileIds)).join('\n')}</ul>
<details class="sw-facts"><summary>Before you decide</summary><h4>Validate</h4><ul>${t.validation.map((v) => `<li><p>${esc(v)}</p></li>`).join('')}</ul><h4>Ask next</h4><ul>${t.next_checks.map((c) => `<li><p>${esc(c.text)}</p></li>`).join('')}</ul></details>
<p class="sw-fine"><a href="${esc(queryUrl(api, { op: 'assess_task_feasibility', task: t.id }))}">Full assessment with requirements, offers and sources (JSON)</a></p></section>${t.id === REPORT_NOTE_TASK ? `\n${REPORT_NOTE}` : ''}`).join('\n')}
<p class="sw-fine">Reviewed ${esc(file.reviewed_at)}. These are source statements, not our tests, and none establishes that a task is feasible at your site. <a href="/agents/#capabilities">Use this from your agent</a>.</p>
</section>`;
}

const EXAMPLES = [
  { op: 'assess_task_feasibility', task: 'rondas de inspección industrial', territory: 'ES' },
  { op: 'check_agent_compatibility', interface: 'orbit', robot: 'Spot' },
  { op: 'find_capabilities', task: 'multi cobot coordination' },
  { op: 'get_capability_history', capability: 'cap-mhs-multi-cobot' },
  { op: 'get_relevant_changes', since: '2026-12-01' },
];
// The Model Hardware Standard has its own examples in the guides: the compatibility check and the entry, brief and full.
const MHS = {
  check: { op: 'check_agent_compatibility', interface: 'mhs', robot: 'Universal Robots' },
  brief: { op: 'find_capabilities', interface: 'mhs' },
  full: { op: 'find_capabilities', interface: 'mhs', detail: 'full' },
};
export function renderCapabilitiesAgents(file, api) {
  return `<section id="capabilities"><h2>Robot tasks and agent capabilities</h2><p>Ask what is documented for a task, a robot or an agent interface before you plan around it. MCP <code>robot_capabilities</code>, <code>GET /v1/capabilities</code> and the command-line tool give the same answers, without an API key. Browse the <a href="/software/#capabilities">reviewed tasks and their sources</a>.</p>
<dl class="kv">${Object.entries(OPERATIONS).map(([op, o]) => `<dt><code>${esc(op)}</code></dt><dd>${esc(o.summary)} Parameters: ${o.params.map((p) => `<code>${esc(p)}</code>${o.required.includes(p) ? ' (required)' : ''}`).join(', ')}.</dd>`).join('')}</dl>
<p>Try it:</p><ul>${EXAMPLES.map((e) => `<li><a href="${esc(queryUrl(api, e))}"><code>${esc(JSON.stringify(e))}</code></a></li>`).join('')}</ul>
<p><code>find_capabilities</code> and <code>assess_task_feasibility</code> answer in brief by default. Add <code>detail=full</code> for every field; <code>detail=brief</code> is the same as the default. The other operations have a single, complete answer.</p>
<h3 id="mhs">Model Hardware Standard (MHS)</h3><p>Check MHS with Universal Robots cobots: <a href="${esc(queryUrl(api, MHS.check))}">compatibility answer</a>. Read the MHS entry: <a href="${esc(queryUrl(api, MHS.brief))}">brief</a> or <a href="${esc(queryUrl(api, MHS.full))}">full</a>. The source names the manufacturer but no exact model, so the status is <code>model_not_identified_by_source</code>, compatibility is not established and nothing transfers to a specific model.</p>
<p>Tasks: ${file.tasks.map((t) => `${esc(t.label)} / <span lang="es">${esc(t.label_es)}</span>`).join('; ')}. Use an exact id or phrase; anything else returns an error with the accepted values. Call <code>GET /v1/capabilities</code> without parameters to list them all.</p>
<p>Feasibility and compatibility are never certified. Each gap says what is missing, and <code>next_checks</code> says what to ask. <code>baseline</code> is history entered in the first review; only <code>product_updates</code> and <code>offer_changes</code> are dated product changes. The tool reads published data and never controls a robot.</p></section>`;
}

export const capabilitiesGuide = (site, api) => `## Robot tasks and agent capabilities

Check what is documented for a robot task or an agent interface. MCP \`robot_capabilities\` with \`op\`, or \`GET ${api}/v1/capabilities?op=…\`; CLI \`node whyhumanoid.mjs capabilities <operation>\`. Public, read-only, no key needed. Reviewed tasks: ${site}/software/#capabilities.

${Object.entries(OPERATIONS).map(([op, o]) => `- \`${op}\` (${o.params.map((p) => `\`${p}\`${o.required.includes(p) ? ', required' : ''}`).join('; ')}): ${o.summary}`).join('\n')}

Example: \`${JSON.stringify(EXAMPLES[0])}\`. Tasks match an exact id or a reviewed English or Spanish phrase. Call the route without parameters for every accepted value. Unsupported values and unknown parameters return an error, never a guess.

\`find_capabilities\` and \`assess_task_feasibility\` answer in brief by default. Add \`detail=full\` (CLI \`--detail full\`) for every field; \`detail=brief\` is the same as the default. The other operations have a single, complete answer and do not take \`detail\`.

### Model Hardware Standard (MHS)

- Compatibility: \`${JSON.stringify(MHS.check)}\`, or ${queryUrl(api, MHS.check)}
- MHS entry, brief: \`${JSON.stringify(MHS.brief)}\`, or ${queryUrl(api, MHS.brief)}
- MHS entry, full: \`${JSON.stringify(MHS.full)}\`, or ${queryUrl(api, MHS.full)}

The source names the manufacturer but no exact model: \`status\` is \`model_not_identified_by_source\`, \`compatibility_established\` is \`false\` and nothing transfers to a specific model.

Read \`evidence_stage\` before using a claim: a demonstration or proof of concept is not operation, and an offer is not local availability. \`actions\` and \`observations\` are separate, and \`permission\` and \`enabled_version\` say when they are not established. \`feasibility\` is always \`not_established\`, \`compatibility_established\` always \`false\` and \`total_customer_cost\` always \`null\`. \`baseline\` claims are history; \`product_updates\` and \`offer_changes\` carry their publication time. The service never controls a robot.
`;
