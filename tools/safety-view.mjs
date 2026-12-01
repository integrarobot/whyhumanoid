// Safety & Standards (Javier, 1 Dec 2026): the section on /deployments/#safety, the hub /deployments/safety/ and one
// profile per maker at /deployments/safety/<slug>/, rendered only from the public snapshot data/safety/atlas.json
// (tools/export-safety.mjs, from the master tabs Safety Standards and Safety Evidence). Plain HTML, readable without
// JavaScript; layout in assets/safety.css.
//
// Interpretation, built into the markup:
// - A standard entry states its edition, status and scope. It never says a robot complies.
// - Records are grouped so that scopes never mix: assessments of a site, features whose robot generation the source
//   does not identify, and statements about a named model. A named model inherits nothing from the other groups.
// - Blank assessor, certificate or validity reads as "not named" or "none listed", never as a certificate.
// - No score, seal, ranking or safe/unsafe verdict. Missing documentation does not prove a function is absent.

import { DOCUMENT_STATUS, EVIDENCE_TYPE, MODEL_SCOPE, STANDARD_STATUS } from '../server/src/safety/catalogue.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ext = (href, label, cls = '') => `<a${cls ? ` class="${cls}"` : ''} href="${esc(href)}" rel="noopener">${esc(label)} <span aria-hidden="true">↗</span></a>`;
const fmtDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`; };

export const SAFETY_ANCHOR = 'safety';
export const SAFETY_HUB_PATH = '/deployments/safety/';
export const safetyProfilePath = (slug) => `${SAFETY_HUB_PATH}${slug}/`;
export const safetyPaths = (snap) => (snap ? [SAFETY_HUB_PATH, ...snap.profiles.map((p) => safetyProfilePath(p.slug))] : []);
const ASSESSMENT_TYPES = new Set(['manufacturer_reported_assessment', 'third_party_test_report', 'third_party_certificate']);

// The deployment-safety guide: what a company settles for one task and one site before a pilot.
const GUIDE = [
  ['task', 'Task', 'Name the work, the objects handled, the forces and the cycle. Hazards follow the task and the site, not the robot’s shape.'],
  ['environment', 'Environment', 'Floors, slopes, steps, lighting, clutter, temperature, and other vehicles and machines sharing the space.'],
  ['people', 'People exposed', 'Who can be near the robot (operators, maintenance staff, visitors, contractors), how often and how close.'],
  ['limits', 'Limits of movement', 'Speeds, reach and the zones the robot may enter, and how each limit is enforced, monitored and checked.'],
  ['falls', 'Stability and falls', 'A legged robot that balances actively can fall. Ask where it can fall, how a fall is detected and contained, and what it hits. ISO 10218 does not by itself cover mobility hazards.'],
  ['load', 'Dropped load', 'What the robot carries and at what height, and what happens to the load on a stop, a fall or a loss of power.'],
  ['tool', 'Tool and load', 'End effectors, sharp or hot tools, and payload limits under the actual conditions of the task.'],
  ['stop', 'Stopping and recovery', 'Emergency and protective stops, their category, stopping time and distance, and how the robot is recovered and restarted after a stop or a fall.'],
  ['loss', 'Loss of energy or network', 'What the robot does when power, battery or connection is lost, and which safety functions, if any, depend on a network.'],
  ['supervision', 'Supervision', 'Who watches, from where, with what authority to stop the robot, and how remote assistance works and how fast it responds.'],
  ['change', 'Change control', 'How changes to software, models, maps and tasks are reviewed, tested and approved before they reach the site, and which version the safety work covers.'],
  ['evidence', 'Evidence before the pilot', 'Documented safety functions with their configuration and performance, test reports, the standards and editions applied, and what remains open. A manufacturer statement is a claim to check, not a result.'],
  ['roles', 'Responsibilities', 'Who carries out the risk assessment, who validates the installation, who approves the pilot and who maintains the safety functions: maker, integrator, operator and site.'],
];

// Groups never mix scopes. An assessment, report or certificate with a SITE SCOPE is grouped with others of the same
// site (first group: #site-assessments). Everything else stays with its robot model and model scope, so a named-model
// report or certificate is never presented as a site assessment.
const groupsOf = (records) => {
  const out = [];
  let sites = 0;
  for (const e of records) {
    if (ASSESSMENT_TYPES.has(e.evidence_type) && e.site_scope) {
      let g = out.find((x) => x.kind === 'assessment' && x.site === e.site_scope);
      if (!g) { sites += 1; out.push(g = { kind: 'assessment', site: e.site_scope, n: sites, records: [] }); }
      g.records.push(e);
    }
  }
  for (const e of records) {
    if (ASSESSMENT_TYPES.has(e.evidence_type) && e.site_scope) continue;
    let g = out.find((x) => x.kind !== 'assessment' && x.model === e.robot_model && x.scope === e.model_scope);
    if (!g) out.push(g = { kind: { named_model: 'named', model_family: 'family' }[e.model_scope] ?? 'unidentified', model: e.robot_model, scope: e.model_scope, records: [] });
    g.records.push(e);
  }
  return out;
};
const modelSlug = (m) => m.toLowerCase().replace(/\(.*?\)/g, '').trim().replace(/[^a-z0-9]+/g, '-');
const groupId = (g) => (g.kind === 'assessment' ? `site-assessments${g.n > 1 ? `-${g.n}` : ''}` : `${{ named: 'model', family: 'family', unidentified: 'unidentified' }[g.kind]}-${modelSlug(g.model)}`);
const isDevelopment = (g) => g.records.some((e) => e.evidence_type === 'development_target');
const allDevelopment = (g) => g.records.every((e) => e.evidence_type === 'development_target');
function groupHeading(g, maker) {
  if (g.kind === 'assessment') {
    const own = g.records.every((e) => e.evidence_type === 'manufacturer_reported_assessment');
    return [`Site assessment${own ? ` reported by ${maker}` : ''}${g.n > 1 ? `: ${g.site}` : ''}`, `${own ? 'Reported by the manufacturer and not independently verified here. ' : ''}Each record applies to its own site, task and configuration (${g.site}): it is not linked to any other site in Why Humanoid? and does not extend to other robots or model versions.`];
  }
  if (g.kind === 'unidentified') return [`Features listed for ${g.model}`, `The source does not say which robot generation these records belong to. They are not attributed to any named version, including the current one.`];
  if (g.kind === 'family') return [`Records for the ${g.model} family`, `The source names the model family, not a version. These records are not attributed to any single version.`];
  return [`${g.model}${allDevelopment(g) ? ': design and development statements' : ''}`, `Records by ${maker}’s sources about ${g.model} by name. They are kept apart from site assessments and from records whose generation is not identified.`];
}
const DEV_LIMIT = 'These design statements do not establish delivery, validation under the conditions of your site or completed certification.';
const devNotice = (g, maker) => `<p class="safe-dev" role="note"><b>${esc(g.model)} is still in development.</b> ${esc(maker)} states that the robot and certain safety features remain in development and may change. ${DEV_LIMIT}</p>`;

function evidenceCard(e, standards, { badge = '' } = {}) {
  const cited = e.standard_ids.map((id) => standards.find((s) => s.standard_id === id)).filter(Boolean);
  const rows = [
    ['Evidence', esc(EVIDENCE_TYPE[e.evidence_type])],
    ['Model scope', e.model_scope === 'unspecified_generation' ? `${esc(e.robot_model)}` : `${esc(MODEL_SCOPE[e.model_scope])}: ${esc(e.robot_model)}`],
    ...(e.hardware_software ? [['Hardware or software', esc(e.hardware_software)]] : []),
    ...(e.site_scope ? [['Site', esc(e.site_scope)]] : []),
    ...(e.task_scope ? [['Task', esc(e.task_scope)]] : []),
    ['Standards cited', cited.length ? cited.map((s) => `<a href="${SAFETY_HUB_PATH}#${esc(s.standard_id)}">${esc(s.reference)}</a>`).join(', ') : '<span class="safe-na">No standard edition is cited in this record</span>'],
    ['Assessor', e.assessor ? esc(e.assessor) : '<span class="safe-na">Not named in the source</span>'],
    ['Certificate', e.certificate_id ? `${esc(e.certificate_id)}${e.valid_until ? `, valid until ${esc(fmtDate(e.valid_until))}` : ''}` : '<span class="safe-na">None listed</span>'],
    ['Document', esc(DOCUMENT_STATUS[e.document_status])],
  ];
  return `<article class="safe-ev" id="${esc(e.evidence_id)}">
<header><h4>${esc(e.safety_function)}</h4>${badge ? `<p class="safe-badge">${esc(badge)}</p>` : ''}</header>
<p class="safe-claim">${esc(e.claim)}</p>
<dl class="safe-dl">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
<p class="safe-limits"><b>Limits and open questions.</b> ${esc(e.conditions)}</p>
<p class="safe-src">Source: ${ext(e.document_url, e.source_title)}<span>${esc(e.source_locator)}</span>${e.source_date ? `<span>Date in the source: ${esc(fmtDate(e.source_date))}</span>` : ''}<span>Reviewed ${esc(fmtDate(e.reviewed_at))}</span></p>
</article>`;
}

function standardEntry(s, all) {
  const rel = (id, label) => { const o = all.find((x) => x.standard_id === id); return o ? `<p class="safe-rel">${label} <a href="#${esc(o.standard_id)}">${esc(o.reference)}</a></p>` : ''; };
  return `<article class="safe-std" id="${esc(s.standard_id)}">
<h3>${esc(s.reference)}</h3>
<p class="safe-std-title">${esc(s.title)}</p>
<p class="safe-tags"><span>Edition ${esc(s.edition)}</span><span class="safe-status safe-status-${esc(s.status)}">${esc(STANDARD_STATUS[s.status])}</span>${s.stage ? `<span>ISO stage ${esc(s.stage)}</span>` : ''}</p>
<dl class="safe-dl">
<dt>Applies to</dt><dd>${esc(s.application)}</dd>
<dt>Scope</dt><dd>${esc(s.scope)}</dd>
<dt>Not covered</dt><dd>${esc(s.exclusions)}</dd>
${s.notes ? `<dt>Note</dt><dd>${esc(s.notes)}</dd>` : ''}
</dl>
${rel(s.supersedes_id, 'Supersedes')}${rel(s.replaced_by_id, 'Replaced by')}
<p class="safe-src">Source: ${ext(s.official_url, `ISO page for ${s.reference}`)}<span>${esc(s.source_locator)}</span><span>Reviewed ${esc(fmtDate(s.reviewed_at))}</span></p>
</article>`;
}

const profileRecords = (snap, p) => p.evidence_ids.map((id) => snap.evidence.find((e) => e.evidence_id === id));
function profileCard(snap, p) {
  const groups = groupsOf(profileRecords(snap, p));
  return `<a class="safe-card safe-card-link" href="${safetyProfilePath(p.slug)}"><span class="safe-card-kicker">Safety profile</span><span class="safe-card-title">${esc(p.maker)}</span><span class="safe-card-text">${p.evidence_ids.length} source-backed records in ${groups.length} separate groups: ${groups.map((g) => esc(groupHeading(g, p.maker)[0])).join('; ')}.</span><span class="safe-card-go">Open the profile <span aria-hidden="true">→</span></span></a>`;
}

// /deployments/#safety, between AGENTE and the economics guide.
export function renderSafetySection(snap) {
  if (!snap) return '';
  return `<section class="safe safe-section" id="${SAFETY_ANCHOR}" aria-labelledby="safe-h">
<header class="safe-head"><p class="safe-kicker">Guide, standards and evidence</p><h2 id="safe-h">Safety & Standards: what to settle before a pilot</h2>
<p>Safety depends on the task, site and configuration. Use the guide to frame the questions, read what each standard covers and what it leaves out, and check what makers’ own sources say, kept separate by scope. Nothing here certifies a robot or replaces the risk assessment of your site.</p></header>
<div class="safe-cards">
<a class="safe-card safe-card-link" href="${SAFETY_HUB_PATH}#guide"><span class="safe-card-kicker">Guide</span><span class="safe-card-title">Deployment safety guide</span><span class="safe-card-text">Task, environment, people exposed, falls and dropped loads, stopping and recovery, loss of power or network, supervision, change control, evidence and responsibilities.</span><span class="safe-card-go">Read the guide <span aria-hidden="true">→</span></span></a>
<a class="safe-card safe-card-link" href="${SAFETY_HUB_PATH}#standards"><span class="safe-card-kicker">Standards</span><span class="safe-card-title">${snap.standards.length} standards, with their scope</span><span class="safe-card-text">${snap.standards.map((s) => esc(s.reference)).join(', ')}: edition, status, scope and exclusions, from the official ISO pages.</span><span class="safe-card-go">See the standards <span aria-hidden="true">→</span></span></a>
${snap.profiles.map((p) => profileCard(snap, p)).join('\n')}
</div>
<p class="safe-foot">Free. Records are statements as their sources make them, reviewed ${esc(fmtDate(latestReview(snap)))}. Safety work, safeguarding and supervision belong in the <a href="#economics">economics scenarios</a> as costs and limits on accepted throughput.</p>
</section>`;
}
const latestReview = (snap) => [...snap.standards.map((s) => s.reviewed_at), ...snap.evidence.map((e) => e.reviewed_at)].sort().at(-1);

// Stopping case and evidence questions (Javier, 1 Dec 2026): a research case next to "Stopping and recovery" and the
// six questions to put to a maker and integrator. Educational guide copy in original words, linked to the versioned
// preprint; its limits stay next to every figure. Not a rating, not a certification, not engineering advice.
export const STOPPING_SOURCE = Object.freeze({
  url: 'https://arxiv.org/abs/2611.15928v1',
  title: 'Runtime Safety and Emergency Stops on a Full-Size Humanoid: Deployment Lessons and a Case for Graduated Force Authority',
  label: 'Conway et al., arXiv:2611.15928v1',
  locator: 'sections III, IV and VI',
  reviewed: '2026-12-01',
});
export const STOPPING_QUESTIONS = Object.freeze([
  ['Operating conditions', 'What happens when a stop is requested while standing, walking, turning or manipulating, in the configuration being considered?'],
  ['Trigger and response', 'Which function responds to the emergency button, lost communication, stale state estimates, a controller fault or an exceeded limit, and what dependencies remain?'],
  ['Resulting state', 'What posture and supports remain, and what happens to the tool, load and anyone within the possible fall area?'],
  ['Test evidence', 'Which tests document the response, including load, floor, speed, controller, restraint, repetitions, failures and hardware/software versions?'],
  ['Timing and movement', 'What are the detection time, command delay and time to the final state, and the distance and movement envelope where relevant? Report human reaction time separately.'],
  ['Recovery and changes', 'Who authorizes recovery and restart, and which changes to the task, tool, model or controller require the evidence to be reviewed?'],
]);
const stoppingCase = () => `<article class="safe-case" id="stopping-case" aria-labelledby="stopping-case-h">
<p class="safe-case-label">Research case · Unitree H1-2 with GOLEM · Preprint, 11 November 2026</p>
<h3 id="stopping-case-h">What happens after a humanoid stop?</h3>
<p>In one H1-2 research setup, an emergency stop switched off motor torque and removed the active balance control keeping the robot upright. The robot then fell, with an overhead safety line catching it. The researchers also reported that footstrike loads during walking could exceed an elbow limit chosen for manipulation, which would request the same torque-off response across the body.</p>
<p>In standing push trials, with 15 trials per controller, the operator activated the stop in all MJPC trials; the learned ALMI controller recovered a positive balance margin in 14 of 15 trials. These results concern balance recovery in this configuration, not industrial safety reliability or a general comparison of learned and model-based control.</p>
<p>The practical question is what state a stop leaves behind: the body, tool, load and surrounding people all matter. The study did not measure fall damage, and its proposed stop hierarchy was not implemented. It does not validate a stopping solution or establish the safety of other robots or configurations.</p>
<p class="safe-case-src">Source: <a href="${STOPPING_SOURCE.url}" rel="noopener">${esc(STOPPING_SOURCE.title)}</a> (${esc(STOPPING_SOURCE.label)}, ${esc(STOPPING_SOURCE.locator)}; preprint, peer review not verified), reviewed ${esc(fmtDate(STOPPING_SOURCE.reviewed))}.</p>
</article>
<section class="safe-qs" id="stopping-evidence" aria-labelledby="stopping-evidence-h"><h3 id="stopping-evidence-h">Evidence to request before a pilot</h3>
<p>Ask the maker and integrator to document the trigger, the response and the resulting physical state for your task and configuration.</p>
<ol>${STOPPING_QUESTIONS.map(([h, t]) => `<li><b>${esc(h)}.</b> ${esc(t)}</li>`).join('')}</ol>
<p class="safe-qs-note">These are questions for documented evidence, not instructions to conduct hazardous tests. Use them alongside the site risk assessment and validation.</p>
</section>`;

// /deployments/safety/
export function renderSafetyHub(snap) {
  const html = `<header class="safe-head safe-page-head"><p class="safe-kicker">Deployments · Safety & Standards</p><h1>Safety & Standards for robot deployments</h1>
<p class="lede">How to frame the safety of one robot deployment, what the main standards cover and leave out, and what makers’ own sources say. Safety depends on the task, site and configuration; no standard, profile or statement on this page certifies a robot or approves an installation.</p>
<nav class="views safe-jump" aria-label="On this page"><a href="#guide">Guide</a><a href="#stopping-case">Stopping case</a><a href="#stopping-evidence">Stop evidence questions</a><a href="#standards">Standards</a><a href="#profiles">Safety profiles</a><a href="#reading">How to read this page</a></nav></header>
<section class="safe" id="guide" aria-labelledby="guide-h"><h2 id="guide-h">Deployment safety guide</h2>
<p class="safe-intro">For each task and site, settle these points with the maker, the integrator and the people who will work next to the robot. Write down the answer, its source and who owns it.</p>
<ol class="safe-guide">${GUIDE.map(([id, h, t]) => `<li id="guide-${id}"><h3>${esc(h)}</h3><p>${esc(t)}</p>${id === 'stop' ? '<p class="safe-more"><a href="#stopping-case">A research case</a> and <a href="#stopping-evidence">the evidence to request</a>.</p>' : ''}</li>`).join('')}</ol>
${stoppingCase()}
<div class="safe-must" role="note"><h3>The site risk assessment remains necessary</h3><p>Every installation needs its own risk assessment and validation by the people responsible for it, following a method such as the one in <a href="#std_iso_12100_2010">ISO 12100</a>. A maker’s statement, a standard reference or an assessment at another site does not replace it.</p></div>
<div class="safe-links">
<article><h3>In AGENTE</h3><p>Safety limits belong in the <a href="/deployments/#agente-tools">tools and permissions</a> plan and in each <a href="/deployments/#agente-tests">test plan, with its stop conditions</a>. Name who may stop the robot in the <a href="/deployments/#agente-coordination">responsibilities map</a>, and count incidents when you <a href="/deployments/#agente-outcomes">evaluate</a> results.</p></article>
<article><h3>In the economics scenarios</h3><p>Safety work, safeguarding and site changes are initial costs; supervision and remote help are support time; speed and zone limits, stops and recoveries lower accepted throughput. Enter them in the <a href="/deployments/#economics">ROI calculator</a> as they are, with their source. The calculation itself does not change.</p></article>
</div>
</section>
<section class="safe" id="standards" aria-labelledby="standards-h"><h2 id="standards-h">Standards: edition, status and scope</h2>
<p class="safe-intro">Each entry comes from the official ISO page. It states what the document is and covers; it does not show that any robot or installation complies. Which standards apply depends on the intended use, the system and the jurisdiction.</p>
<div class="safe-stds">${snap.standards.map((s) => standardEntry(s, snap.standards)).join('\n')}</div>
</section>
<section class="safe" id="profiles" aria-labelledby="profiles-h"><h2 id="profiles-h">Safety profiles</h2>
<p class="safe-intro">What a maker’s own public sources say about safety, one record per statement, grouped so that a site assessment, features of an unidentified generation and statements about a named model never mix.</p>
<div class="safe-cards">${snap.profiles.map((p) => profileCard(snap, p)).join('\n')}</div>
</section>
${readingNotes()}`;
  return { html, description: `A deployment safety guide for humanoid and mobile robots, ${snap.standards.length} standards with their edition, status, scope and exclusions, and source-backed safety profiles. Informational: no certification or ranking.` };
}

const readingNotes = () => `<section class="safe" id="reading" aria-labelledby="reading-h"><h2 id="reading-h">How to read this page</h2>
<ul class="safe-notes">
<li>The status of a standard (published, draft, under revision) and the status of a record about a robot (a manufacturer statement, a reported assessment, a development target) are separate. A published standard does not make a statement stronger.</li>
<li>A rating of one component, such as a performance level for a safety controller, is not a rating for the whole robot or for every safety function.</li>
<li>When a record cites no standard edition, none is assumed from a family name.</li>
<li>The absence of public documentation for a function does not prove the function is absent; it means the evidence is not public.</li>
<li>No ranking, score or safe or unsafe verdict is given, between robots or within a profile.</li>
<li>Records come from public sources reviewed by Why Humanoid?; they are statements as recorded, not verified facts. Free, with no account.</li>
</ul></section>`;

// /deployments/safety/<slug>/
export function renderSafetyProfile(snap, p) {
  const records = profileRecords(snap, p);
  const groups = groupsOf(records);
  const robotLinks = [...new Map(records.filter((e) => e.related_robot_path).map((e) => [e.related_robot_path, e.robot_model])).entries()];
  const html = `<header class="safe-head safe-page-head"><p class="safe-kicker">Safety profile · ${esc(p.maker)}</p><h1>${esc(p.maker)}: safety evidence</h1>
<p class="lede">What ${esc(p.maker)}’s public sources say about safety, in ${groups.length} groups kept apart by scope. Each record is a statement as its source makes it, with its limits and open questions. Not a certification, a ranking or a verdict on any site.</p>
<p class="safe-meta">${p.company_path ? `<a href="${esc(p.company_path)}">${esc(p.maker)} company page</a>` : ''}${robotLinks.map(([path, model]) => ` · <a href="${esc(path)}">${esc(model)} robot page</a>`).join('')} · <a href="${SAFETY_HUB_PATH}">Safety & Standards guide</a></p>
<nav class="views safe-jump" aria-label="On this page">${groups.map((g) => `<a href="#${groupId(g)}">${esc(groupHeading(g, p.maker)[0])}</a>`).join('')}<a href="#reading">How to read this page</a></nav></header>
${groups.map((g) => {
    const [h, intro] = groupHeading(g, p.maker);
    return `<section class="safe" id="${groupId(g)}" aria-labelledby="${groupId(g)}-h"><h2 id="${groupId(g)}-h">${esc(h)}</h2>
${g.kind === 'named' && isDevelopment(g) ? devNotice(g, p.maker) : ''}<p class="safe-intro">${esc(intro)}</p>
<div class="safe-evs">${g.records.map((e) => evidenceCard(e, snap.standards, { badge: e.evidence_type === 'manufacturer_reported_assessment' ? `Assessment reported by ${p.maker}` : '' })).join('\n')}</div>
</section>`;
  }).join('\n')}
${readingNotes()}`;
  return { html, title: `${p.maker} safety evidence: site assessment, listed features and development targets`, description: `${p.maker} safety statements from its public sources, ${records.length} records in ${groups.length} groups kept apart by scope, each with its limits and source. Not a certification or a ranking.` };
}

// On a robot page: only the records that name this robot's page (a named model). Nothing is inherited from a site
// assessment or from features whose generation the source does not identify.
export function robotSafetyHtml(snap, robotPath) {
  if (!snap) return '';
  const recs = snap.evidence.filter((e) => e.related_robot_path === robotPath && e.model_scope === 'named_model' && !(ASSESSMENT_TYPES.has(e.evidence_type) && e.site_scope));
  if (!recs.length) return '';
  const p = snap.profiles.find((x) => x.profile_id === recs[0].profile_id);
  const dev = recs.some((e) => e.evidence_type === 'development_target');
  return `<section class="safe-robot" id="safety"><h2>Safety evidence</h2>
${dev ? `<p class="note"><b>${esc(recs[0].robot_model)} is still in development.</b> ${esc(p.maker)} states that the robot and certain safety features remain in development and may change. ${DEV_LIMIT}</p>` : ''}
<ul class="safe-robot-list">${recs.map((e) => `<li><b>${esc(e.safety_function)}.</b> ${esc(e.claim)} <span class="dim">${esc(EVIDENCE_TYPE[e.evidence_type])} · ${ext(e.document_url, e.source_title)}</span></li>`).join('')}</ul>
<p>Only records that name ${esc(recs[0].robot_model)} are listed here. <a href="${safetyProfilePath(p.slug)}#${groupId({ kind: 'named', model: recs[0].robot_model })}">See them with their limits in the ${esc(p.maker)} safety profile</a>, kept apart from other records of the maker. Not a certification.</p>
</section>`;
}

// On a company page: a link to its safety profile with what each group holds.
export function companySafetyHtml(snap, companyPath) {
  if (!snap) return '';
  const p = snap.profiles.find((x) => x.company_path === companyPath);
  if (!p) return '';
  const groups = groupsOf(profileRecords(snap, p));
  return `<section class="safe-robot" id="safety"><h2>Safety evidence</h2>
<p>${p.evidence_ids.length} source-backed safety records from ${esc(p.maker)}’s public sources, in ${groups.length} groups kept apart by scope:</p>
<ul class="safe-robot-list">${groups.map((g) => `<li><a href="${safetyProfilePath(p.slug)}#${groupId(g)}">${esc(groupHeading(g, p.maker)[0])}</a> <span class="dim">(${g.records.length} record${g.records.length === 1 ? '' : 's'})</span></li>`).join('')}</ul>
<p><a href="${safetyProfilePath(p.slug)}">Open the ${esc(p.maker)} safety profile</a>. Statements as their sources make them; not a certification or a ranking.</p>
</section>
`;
}
