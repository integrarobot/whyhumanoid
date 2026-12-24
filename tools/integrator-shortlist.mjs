#!/usr/bin/env node
// Integrator shortlist qualification for the Robot integration diagnostic (Javier, 1 Dec 2026; procedure in
// ops/agente-robot-integration.md, section "Integration options: three providers"). Pure functions shared by the
// report procedure and the tests: eligibility gates first, then confidence (high, medium, low) with its reasons. It never
// scores, ranks or picks: the reviewer chooses three case-specific options and one preferred, in writing.
//
// Rules this code keeps:
// - Gates before comparison. A provider that fails or leaves a critical gate unknown is not an option until resolved.
// - Coverage comes only from service-territory statements (a capability's SERVICE TERRITORY, or the catalogue's SERVICE
//   COVERAGE cell) that name the site's country as a service territory. A headquarters never establishes coverage, and
//   a documented case, project or demonstration in a country ("China: documented case only") is a case, not service
//   eligibility. A regional or worldwide statement is a question to resolve with a source.
// - A platform mentioned with a roadmap, evaluation, reference-only or retirement qualifier is not compatibility.
// - OEM-led delivery is an option when the case allows it, but it is never presented as an independent system
//   integrator: integration by a provider whose Roles cell states OEM-led reads as OEM-led.
// - Announced or planned work is not a documented case and never gives high confidence, whoever reports it.
//
// Scope: this helper reads the humanoid Integrators directory only. When the diagnostic recommends another robot class
// (a conventional industrial robot, an AMR, a cobot), the three providers must fit that technology and task: build that
// shortlist by a separately sourced manual or wider search, before payment, with the same territory, role,
// compatibility, evidence and disclosure checks. "Humanoid scope unconfirmed" in this directory does not make a provider
// ineligible for such a project, and the directory's humanoid admission rule does not change.
// - A specialist complements a lead unless the evidence shows it leads. CA3 and providers with unconfirmed humanoid
//   scope are never options.
// - A project shared by several providers is one project: counted once, and two options that share it are not
//   independent evidence.
// - Conflicting role evidence (a provider offers to lead, but its documented project for this task shows it as a
//   specialist under another lead) is recorded and must be resolved before the provider is an option.
// - Conflicts of interest and sponsorship are recorded separately and never change eligibility or order.
// - No quotas by region and no universal best provider.
// - Fewer than three eligible options: resolve before payment, or record a changed scope the client agreed in writing.
// - When the recommendation is to postpone or stop, the options address prerequisites and never trigger a purchase.
//
// CLI (private use; the case file and the output stay outside Git):
//   node tools/integrator-shortlist.mjs --case <private-case.json> [--out <path outside the repository>]
//   node tools/integrator-shortlist.mjs --fixture tools/fixtures/integrator-shortlist/<case>.json   (synthetic)

import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BROAD_TERRITORIES, CATALOG_STATUS, TERRITORIES, confirmedPlatformsOf, serviceTagsOf, serviceTerritoriesOf, tagsOf, territoriesOfStatement } from '../server/src/integrators/catalogue.js';
import {
  CAPABILITIES_TAB, CAPABILITY_HEADERS, EVIDENCE_STAGES, PROJECTS_TAB, PROJECT_HEADERS, TASKS,
  contextualKind, publicCapability, publicProject, readIntegratorEvidence, taskStatusOf,
} from '../server/src/integrators/evidence.js';

const repo = fileURLToPath(new URL('../', import.meta.url));
const STAGE_RANK = Object.fromEntries(Object.keys(EVIDENCE_STAGES).map((k, i) => [k, i]));
const PROJECT_RANK = { announced: 0, demonstration: 1, trial: 2, pilot: 3, deployment: 4 };
const RECOMMENDATIONS = ['proceed', 'postpone', 'stop'];
const SCOPES = ['lead', 'specialist'];
const CONFLICT_KINDS = ['sponsorship', 'commercial_relationship', 'referral_fee', 'other'];
const PREREQ_NOTE = 'The recommendation is to postpone or stop: these options address prerequisites and do not trigger a robot purchase.';
const ROBOT_CLASSES = ['humanoid', 'conventional_robot', 'amr', 'cobot', 'other'];
export const OTHER_CLASS_NOTE = 'The diagnostic recommends a robot class other than a humanoid. This helper reads the humanoid Integrators directory only: build the three options for that technology and task by a separately sourced manual or wider search, before payment, with the same territory, role, compatibility, evidence and disclosure checks. Humanoid scope unconfirmed in this directory is not a reason to exclude a provider from that search.';

// ---- inputs
// The catalogue providers in the shape the gates need. From the public atlas, or from a synthetic fixture.
export function providersFromAtlas(atlas) {
  return atlas.providers.map((p) => ({ id: p.id, name: p.display_name, status: p.status, fields: p.fields, tags: p.tags }));
}
function providerFromFixture(r) {
  const fields = {
    canonical_name: r.name,
    roles: r.roles ?? '', service_coverage: r.service_coverage ?? 'Not established in reviewed sources',
    evidenced_location: r.evidenced_location ?? '', humanoid_platforms: r.humanoid_platforms ?? '', services: r.services ?? '',
    support: r.support ?? '', teleoperation_and_data: '', delivery_model: '', sectors: '', pricing: r.pricing ?? 'Not published in reviewed sources',
    catalog_status: r.catalog_status ?? 'Humanoid-specific provider',
  };
  const status = CATALOG_STATUS[fields.catalog_status];
  if (!status) throw new Error(`fixture provider ${r.provider_id}: unknown catalogue status`);
  return { id: r.provider_id, name: r.name, status, fields, tags: tagsOf(fields) };
}
export const tabFromObjects = (headers, rows) => [headers, ...rows.map((o) => headers.map((h) => o[h] ?? ''))];

// A synthetic fixture: its own providers and evidence tabs, read with the production reader.
export function loadFixture(fx) {
  if (fx.synthetic !== true) throw new Error('fixtures must be marked synthetic: true');
  const providers = fx.providers.map(providerFromFixture);
  const rolesOf = new Map(providers.map((p) => [p.id, p.fields.roles]));
  const values = {
    [CAPABILITIES_TAB]: tabFromObjects(CAPABILITY_HEADERS, fx.capabilities ?? []),
    [PROJECTS_TAB]: tabFromObjects(PROJECT_HEADERS, fx.projects ?? []),
  };
  const read = readIntegratorEvidence(values, providers.map((p) => p.id));
  // The same readings as the atlas: kinds in the provider's Roles context, task status from linked announced projects.
  const projects = read.projects.map(publicProject).map((p) => ({ ...p, participants: p.participants.map((x) => ({ ...x, kind: contextualKind(x.kind, rolesOf.get(x.provider_id), { participant: true }).kind })) }));
  const capabilities = read.capabilities.map(publicCapability).map((c) => ({ ...c, delivery_kind: contextualKind(c.delivery_kind, rolesOf.get(c.provider_id)).kind, task_status: taskStatusOf(c, projects), services: serviceTagsOf(c) }));
  return { providers, capabilities, projects, problems: read.problems };
}

// ---- case validation
export function caseProblems(c) {
  const out = [];
  if (!c || typeof c !== 'object') return ['case must be an object'];
  if (!c.case_id) out.push('case_id is required');
  if (!TERRITORIES.some((t) => t.id === c.site?.territory)) out.push(`site.territory must be a country id of the catalogue vocabulary (${TERRITORIES.filter((t) => !BROAD_TERRITORIES.includes(t.id)).map((t) => t.id).join(', ')})`);
  if (BROAD_TERRITORIES.includes(c.site?.territory)) out.push('site.territory must be a country, not a region');
  if (!RECOMMENDATIONS.includes(c.recommendation)) out.push(`recommendation must be one of ${RECOMMENDATIONS.join(', ')}`);
  if (c.recommendation === 'proceed') {
    if (!TASKS[c.task]) out.push(`task must be one of ${Object.keys(TASKS).join(', ')}`);
    if (!SCOPES.includes(c.scope)) out.push(`scope must be one of ${SCOPES.join(', ')}`);
  } else if (!Array.isArray(c.prerequisites) || !c.prerequisites.length) out.push('prerequisites (services) are required when the recommendation is to postpone or stop');
  if (!Array.isArray(c.needs) && c.recommendation === 'proceed') out.push('needs (services) is required');
  for (const x of c.conflicts ?? []) if (!x.provider_id || !CONFLICT_KINDS.includes(x.kind)) out.push(`conflict entries need provider_id and kind (${CONFLICT_KINDS.join(', ')})`);
  if (!c.source_cutoff || !/^\d{4}-\d{2}-\d{2}$/.test(c.source_cutoff)) out.push('source_cutoff (YYYY-MM-DD) is required');
  if (!c.reviewer) out.push('reviewer (role or name) is required');
  if (c.robot_class !== undefined && !ROBOT_CLASSES.includes(c.robot_class)) out.push(`robot_class must be one of ${ROBOT_CLASSES.join(', ')}`);
  return out;
}

// ---- gates
const capsOf = (id, caps) => caps.filter((c) => c.provider_id === id);
const projectsOf = (id, projects) => projects.filter((p) => p.participants.some((x) => x.provider_id === id));
const roleIn = (id, p) => p.participants.find((x) => x.provider_id === id)?.role;
const kindIn = (id, p) => p.participants.find((x) => x.provider_id === id)?.kind ?? null;
const capServices = (x) => x.services ?? serviceTagsOf(x);

function roleGate(p, caps, projects, c, prereq) {
  if (prereq || c.scope === 'specialist') return { result: 'not_required', note: prereq ? 'Prerequisite work: any delivery role.' : 'The client leads integration; specialists qualify.' };
  const leadCaps = caps.filter((x) => x.delivery_kind === 'lead' || x.delivery_kind === 'oem');
  const leadProjects = projects.filter((x) => ['lead', 'oem'].includes(kindIn(p.id, x)));
  const taskProjectsAsSpecialist = projects.filter((x) => x.tasks.includes(c.task) && kindIn(p.id, x) === 'specialist' && x.participants.some((y) => y.provider_id !== p.id && y.kind === 'lead'));
  if (leadCaps.length && !leadProjects.length && taskProjectsAsSpecialist.length) {
    return { result: 'conflict', note: `Offers to lead (${leadCaps.map((x) => x.id).join(', ')}), but its documented project for this task shows it as a specialist under another lead (${taskProjectsAsSpecialist.map((x) => x.id).join(', ')}). Resolve with a source before treating it as an option.` };
  }
  // OEM-led delivery is named as such, never as an independent system-integrator lead.
  const kinds = new Set([...leadProjects.map((x) => kindIn(p.id, x)), ...leadCaps.map((x) => x.delivery_kind)]);
  const as = kinds.has('lead') ? (kinds.has('oem') ? 'lead integration and OEM-led delivery' : 'lead integration') : 'OEM-led delivery, not an independent system integrator';
  const delivery = kinds.has('lead') ? 'lead' : 'oem';
  const doneProjects = leadProjects.filter((x) => x.stage !== 'announced');
  if (doneProjects.length) return { result: 'pass', strength: 'documented', delivery, note: `Documented ${as} in ${doneProjects.map((x) => `${x.id} (${x.stage})`).join(', ')}.` };
  const documented = leadCaps.filter((x) => (x.task_status ?? (x.evidence_stage === 'offered' ? 'offered' : 'documented')) === 'documented');
  if (documented.length) return { result: 'pass', strength: 'documented', delivery, note: `Documented ${as}: ${documented.map((x) => `${x.id} (${EVIDENCE_STAGES[x.evidence_stage].label})`).join(', ')}.` };
  if (leadCaps.length || leadProjects.length) return { result: 'pass', strength: 'offered', delivery, note: `${as[0].toUpperCase()}${as.slice(1)} offered or announced only (${[...leadCaps.map((x) => x.id), ...leadProjects.map((x) => x.id)].join(', ')}).` };
  const specialist = caps.some((x) => x.delivery_kind === 'specialist') || projects.some((x) => kindIn(p.id, x) === 'specialist');
  if (specialist) return { result: 'fail', complement: true, note: 'Specialist evidence only: a complement to a lead, not an option to lead.' };
  if ((p.tags?.roles ?? []).includes('integration')) return { result: 'pass', strength: 'offered', note: `The catalogue Roles cell states integration (“${p.fields.roles}”); no linked statement documents it.` };
  return { result: 'unknown', note: 'No linked source establishes who leads delivery.' };
}

function territoryGate(p, caps, c, services) {
  const site = c.site.territory;
  // SERVICE is free source text: match the service tags read from it, as the services gate does.
  const relevant = caps.filter((x) => !services.length || capServices(x).some((s) => services.includes(s)));
  const fromCaps = relevant.map((x) => ({ id: x.id, service: serviceTerritoriesOf(x.service_territory), named: territoriesOfStatement(x.service_territory), text: x.service_territory })).filter((x) => x.text);
  const cell = p.fields.service_coverage;
  const cellService = serviceTerritoriesOf(cell);
  const cellNamed = territoriesOfStatement(cell);
  const named = [...fromCaps.filter((x) => x.service.includes(site)).map((x) => `${x.id}: “${x.text}”`), ...(cellService.includes(site) ? [`catalogue coverage: “${cell}”`] : [])];
  if (named.length) return { result: 'pass', strength: fromCaps.some((x) => x.service.includes(site)) ? 'capability' : 'catalogue', note: `Site country named as a service territory: ${named.join('; ')}.` };
  if ([...fromCaps.flatMap((x) => x.named), ...cellNamed].includes(site)) return { result: 'unknown', note: 'The site country is named only for a documented case, project, demonstration or distribution agreement: a case, not service eligibility. Confirm service coverage with a source.' };
  const broad = [...fromCaps.flatMap((x) => x.service), ...cellService].filter((t) => BROAD_TERRITORIES.includes(t));
  if (broad.length) return { result: 'unknown', note: `Only a regional or worldwide statement (${[...new Set(broad)].join(', ')}); confirm coverage of the site's country with a source.` };
  const hq = p.fields.evidenced_location ? ` Location recorded (${p.fields.evidenced_location}) is not coverage.` : '';
  return { result: 'unknown', note: `No source names the site's country as a service territory.${hq}` };
}

function platformGate(p, caps, projects, c, prereq) {
  const required = c.platforms?.required ?? [];
  if (prereq || !required.length) return { result: 'not_required', note: prereq ? 'Prerequisite work: no platform commitment.' : 'Platform open.' };
  const named = new Set([...confirmedPlatformsOf(p.fields.humanoid_platforms), ...caps.flatMap((x) => confirmedPlatformsOf(x.platform)), ...projects.flatMap((x) => confirmedPlatformsOf(x.platforms))]);
  const hit = required.filter((r) => named.has(r));
  if (hit.length) return { result: 'pass', note: `Names ${hit.join(', ')} in its sources without a roadmap or evaluation qualifier. Named is not integrated: check the stage.` };
  return { result: 'unknown', note: `No source names ${required.join(' or ')} without a roadmap, evaluation, reference-only or retirement qualifier.` };
}

function servicesGate(p, caps, services) {
  const covered = services.filter((s) => caps.some((x) => capServices(x).includes(s)) || (p.tags?.services ?? []).includes(s));
  const missing = services.filter((s) => !covered.includes(s));
  if (!services.length) return { result: 'not_required', covered, missing };
  if (!covered.length) return { result: 'fail', covered, missing, note: `States none of ${services.join(', ')}.` };
  if (missing.length) return { result: 'partial', covered, missing, note: `Not stated: ${missing.join(', ')}. Needs a complement or a source.` };
  return { result: 'pass', covered, missing, note: `States ${covered.join(', ')}.` };
}

// Relevant cases: this provider's projects for the case task (or the prerequisite services' tasks), strongest first.
function relevantCases(p, projects, c, prereq) {
  // Announced work is not a documented case; it is listed apart as planned.
  const list = projects.filter((x) => x.stage !== 'announced' && (prereq ? true : x.tasks.includes(c.task)));
  return list.sort((a, b) => PROJECT_RANK[b.stage] - PROJECT_RANK[a.stage] || a.id.localeCompare(b.id)).slice(0, 2)
    .map((x) => ({ project_id: x.id, name: x.name, stage: x.stage, role: roleIn(p.id, x), shared_with: x.participants.filter((y) => y.provider_id !== p.id).map((y) => y.provider_id) }));
}

function confidence(g, caps, cases, c, prereq, services) {
  const reasons = [];
  let level = 'high';
  const lower = (to, why) => { reasons.push(why); if (to === 'low' || (to === 'medium' && level === 'high')) level = to; };
  if (g.role.strength === 'offered') lower('low', 'Lead delivery is only offered, not documented.');
  if (g.territory.strength === 'catalogue') lower('medium', 'Coverage comes from the catalogue cell, not from a source for this service.');
  if (g.services.result === 'partial') lower('medium', `Services not stated: ${g.services.missing.join(', ')}.`);
  const relevantCaps = prereq ? caps.filter((x) => capServices(x).some((s) => services.includes(s))) : caps.filter((x) => x.tasks.includes(c.task));
  // A statement tied to an announced project counts as planned, never as delivered task evidence, whatever its stage.
  const statusOf = (x) => x.task_status ?? (x.evidence_stage === 'offered' ? 'offered' : 'documented');
  const taskCaps = relevantCaps.filter((x) => statusOf(x) !== 'planned');
  const planned = relevantCaps.filter((x) => statusOf(x) === 'planned');
  if (planned.length) reasons.push(`Announced or planned only, not counted as delivered: ${planned.map((x) => `${x.id} (${EVIDENCE_STAGES[x.evidence_stage].label}, as recorded)`).join(', ')}.`);
  const bestCap = Math.max(-1, ...taskCaps.map((x) => STAGE_RANK[x.evidence_stage]));
  const bestCase = Math.max(-1, ...cases.map((x) => PROJECT_RANK[x.stage]));
  if (bestCase >= PROJECT_RANK.pilot || bestCap >= STAGE_RANK.partner_documented) reasons.push('Task documented at pilot or deployment, or by a partner or customer.');
  else if (bestCase >= PROJECT_RANK.demonstration || bestCap >= STAGE_RANK.provider_documented) lower('medium', 'Task documented by the provider or in a demonstration or trial only.');
  else if (bestCap >= STAGE_RANK.offered) lower('low', 'Task only offered; no documented case.');
  else lower('low', planned.length ? 'Only announced or planned work for this task: explicit gap in delivered evidence.' : 'No source documents this task for this provider: explicit gap.');
  if (cases.some((x) => x.shared_with.length)) reasons.push('Its case is shared with other providers: one project, counted once.');
  return { level, reasons };
}

// ---- qualification
export function qualifyShortlist(c, { providers, capabilities, projects }) {
  const problems = caseProblems(c);
  if (problems.length) throw new Error(`case ${c?.case_id ?? '?'} is not valid:\n- ${problems.join('\n- ')}`);
  if (c.robot_class && c.robot_class !== 'humanoid' && c.recommendation === 'proceed') {
    return { case_id: c.case_id, mode: 'other_robot_class', mode_note: OTHER_CLASS_NOTE, status: 'manual_search_required', action: OTHER_CLASS_NOTE, eligible: [], complements: [], to_resolve: [], documented_projects: [], shared_projects: [], source_cutoff: c.source_cutoff, reviewer: c.reviewer, supplier_contact: c.client_consent_to_contact_suppliers === true ? 'Client consent recorded: supplier replies, quotes and availability are a separate phase.' : 'No client consent to contact suppliers: do not share the brief; replies, quotes and availability stay a separate phase.' };
  }
  const prereq = c.recommendation !== 'proceed';
  const services = prereq ? c.prerequisites : c.needs;
  const candidates = [];
  const complements = [];
  const toResolve = [];
  for (const p of providers) {
    const caps = capsOf(p.id, capabilities);
    const projs = projectsOf(p.id, projects);
    const gates = {
      catalogue_status: p.status === 'humanoid' ? { result: 'pass' } : { result: 'fail', note: p.status === 'exception' ? 'Requested specialist exception: never an option.' : p.status === 'general' ? 'General robotics provider: no humanoid scope established; search it apart when another robot class is recommended.' : 'Humanoid scope unconfirmed: never an option.' },
      role: roleGate(p, caps, projs, c, prereq),
      territory: territoryGate(p, caps, c, services),
      platform: platformGate(p, caps, projs, c, prereq),
      services: servicesGate(p, caps, services),
    };
    if (gates.catalogue_status.result === 'fail') continue;
    if (gates.services.result === 'fail' && !caps.length && !projs.length) continue; // nothing relevant to say
    const servicesOk = ['pass', 'partial', 'not_required'].includes(gates.services.result);
    const eligible = ['pass', 'not_required'].includes(gates.role.result) && gates.territory.result === 'pass' && ['pass', 'not_required'].includes(gates.platform.result) && servicesOk;
    const cases = relevantCases(p, projs, c, prereq);
    const disclosures = (c.conflicts ?? []).filter((x) => x.provider_id === p.id);
    const entry = { provider_id: p.id, name: p.name, gates, eligible, cases, case_gap: cases.length ? null : 'No documented case for this task: state the gap.', disclosures, commercial_unknowns: commercialUnknowns(p, c) };
    if (eligible) { entry.confidence = confidence(gates, caps, cases, c, prereq, services); candidates.push(entry); continue; }
    // A specialist complements a lead when it offers a needed service or has evidence on this task.
    if (gates.role.complement) { if (servicesOk || caps.some((x) => x.tasks.includes(c.task))) complements.push(entry); continue; }
    if (!servicesOk) continue;
    for (const [k, g] of Object.entries(gates)) if (g.result === 'unknown' || g.result === 'conflict') toResolve.push({ provider_id: p.id, gate: k, result: g.result, note: g.note });
  }
  // Projects behind the eligible options, each once.
  const projIds = [...new Set(candidates.flatMap((x) => x.cases.map((y) => y.project_id)))];
  const shared = projIds.filter((id) => candidates.filter((x) => x.cases.some((y) => y.project_id === id)).length > 1);
  let status = candidates.length >= 3 ? 'ready' : 'insufficient';
  if (status === 'insufficient' && c.agreed_scope_change?.agreed_in_writing === true && c.agreed_scope_change.summary) status = 'scope_change_agreed';
  return {
    case_id: c.case_id,
    mode: prereq ? 'prerequisites' : 'integration',
    mode_note: prereq ? PREREQ_NOTE : null,
    status,
    action: status === 'ready'
      ? 'Choose three case-specific options from the eligible providers and one preferred, with written reasons. No score; no regional quota.'
      : status === 'scope_change_agreed'
        ? `Fewer than three options; the client agreed a changed scope in writing: ${c.agreed_scope_change.summary}`
        : 'Fewer than three defensible options: resolve before payment (sources for the open gates, or a wider search), or agree a changed scope with the client in writing. Never fill the list with ineligible providers.',
    eligible: candidates,
    complements,
    to_resolve: toResolve,
    documented_projects: projIds,
    shared_projects: shared,
    source_cutoff: c.source_cutoff,
    reviewer: c.reviewer,
    supplier_contact: c.client_consent_to_contact_suppliers === true ? 'Client consent recorded: supplier replies, quotes and availability are a separate phase.' : 'No client consent to contact suppliers: do not share the brief; replies, quotes and availability stay a separate phase.',
  };
}

function commercialUnknowns(p, c) {
  const out = [];
  if (!p.fields.pricing || /not (published|established|disclosed)/i.test(p.fields.pricing)) out.push('Price not published');
  out.push('Availability and lead time not established without supplier contact');
  if (!c.budget || /unknown/i.test(String(c.budget))) out.push('Client budget unknown');
  return out;
}

// ---- worksheet draft (private): the reusable template filled with the gates. Never committed.
export function worksheetDraft(r) {
  const g = (x) => `${x.result}${x.note ? `: ${x.note}` : ''}`;
  const lines = [
    `# Integrator shortlist worksheet: ${r.case_id}`, '',
    `Private. Source cut-off ${r.source_cutoff}. Reviewer ${r.reviewer}. Mode: ${r.mode}.${r.mode_note ? ` ${r.mode_note}` : ''}`, '',
    `Status: ${r.status}. ${r.action}`, '', `Supplier contact: ${r.supplier_contact}`, '',
    '## Eligible providers (gates passed)', '',
    ...r.eligible.flatMap((x) => [`### ${x.name} (${x.provider_id})`, '',
      `- Confidence: ${x.confidence.level}. ${x.confidence.reasons.join(' ')}`,
      ...Object.entries(x.gates).map(([k, v]) => `- Gate ${k}: ${g(v)}`),
      `- Cases: ${x.cases.length ? x.cases.map((y) => `${y.name} (${y.stage}, role ${y.role}${y.shared_with.length ? `, shared with ${y.shared_with.join(', ')}` : ''})`).join('; ') : x.case_gap}`,
      `- Commercial unknowns: ${x.commercial_unknowns.join('; ')}`,
      `- Disclosures: ${x.disclosures.length ? x.disclosures.map((d) => `${d.kind}: ${d.note ?? ''}`).join('; ') : 'none recorded'}`, '']),
    '## Complements (specialists, not options to lead)', '', ...(r.complements.length ? r.complements.map((x) => `- ${x.name} (${x.provider_id}): ${x.gates.services.note}`) : ['- None']), '',
    '## To resolve before payment', '', ...(r.to_resolve.length ? r.to_resolve.map((x) => `- ${x.provider_id}, ${x.gate} (${x.result}): ${x.note}`) : ['- Nothing open']), '',
    `Documented projects behind the options, each once: ${r.documented_projects.join(', ') || 'none'}. Shared: ${r.shared_projects.join(', ') || 'none'}.`, '',
    '## Reviewer choice', '', '- Option 1:', '- Option 2:', '- Option 3:', '- Preferred and why:', '',
  ];
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
  try {
    let inputs;
    let c;
    if (arg('--fixture')) {
      const fx = JSON.parse(readFileSync(arg('--fixture'), 'utf8'));
      inputs = loadFixture(fx);
      if (inputs.problems.length) throw new Error(`fixture evidence is not valid:\n- ${inputs.problems.join('\n- ')}`);
      c = fx.case;
    } else if (arg('--case')) {
      const atlas = JSON.parse(readFileSync(new URL('../data/integrators/atlas.json', import.meta.url), 'utf8'));
      const caps = atlas.providers.flatMap((p) => p.capabilities ?? []);
      inputs = { providers: providersFromAtlas(atlas), capabilities: caps, projects: atlas.projects.filter((p) => p.dossier).map((p) => ({ id: p.dossier.evidence_id, ...p.dossier })) };
      c = JSON.parse(readFileSync(arg('--case'), 'utf8'));
    } else {
      console.error('usage: node tools/integrator-shortlist.mjs --case <private-case.json> [--out <file outside the repository>] | --fixture <synthetic.json>');
      process.exit(2);
    }
    const md = worksheetDraft(qualifyShortlist(c, inputs));
    const out = arg('--out');
    if (out) {
      const abs = resolve(out);
      if (abs.startsWith(repo)) throw new Error('--out must be outside the repository: the worksheet is private.');
      writeFileSync(abs, md);
      console.log(`Wrote ${abs}`);
    } else process.stdout.write(md);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
