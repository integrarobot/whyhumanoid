#!/usr/bin/env node
// Integrators atlas (Javier, 24 Nov 2026): the public snapshot behind /integrators/ and the integrator profiles on
// company pages. Integrators is free in full, so this needs no private source: it reads the committed public preview
// (data/preview/integrators.json, written from the live workbook by tools/export-database.mjs --only integrators) and
// the reviewed reading tools/integrators-review.json, checks every reviewed statement against the provider's own cell,
// and writes data/integrators/atlas.json.
//
//   node tools/export-integrators.mjs           write data/integrators/atlas.json
//   node tools/export-integrators.mjs --check   fail if it is out of date or the review no longer matches the sheet
//
// Counting rule: CATALOG STATUS decides who is a humanoid-specific provider (server/src/integrators/catalogue.js). The
// requested specialist exception and the records whose humanoid scope is unconfirmed are listed, never counted as
// humanoid providers. A project shared by several providers (Novares Seseña) is one project.
// General robotics providers (24 Dec 2026) are listed with every field, project and capability, but `counts` and
// `coverage` leave them out, so each earlier figure keeps its meaning; their own totals are in counts.general. A project
// is general when all its participants are. Without any such provider the snapshot is exactly the earlier one.
//
// Linked evidence (1 Dec 2026): when data/integrators/evidence.json (tools/export-integrator-evidence.mjs) holds
// capability statements and project dossiers, they are merged here. The reviewed projects above keep their ids and
// anchors; a workbook project that is the same project is linked to it in tools/integrators-review.json
// (project_links: legacy id -> proj_ id) and becomes its dossier, never a second project. Capability tasks, delivery
// kinds, territories and platforms are kept apart from the tags read from the 26 catalogue cells.

import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  COVERAGE_FIELDS, FIELD_LABELS, INTEGRATOR_FIELDS, NO_PLATFORM, NO_TERRITORY, PLATFORMS, PRICE_KINDS, REGIONS, ROLE_CLASSES,
  SECTORS, SERVICE_CLASSES, STATUS_CLASSES, TERRITORIES, confirmedPlatformsOf, displayName, isUnknown, priceKindsOf,
  regionsOf, serviceTagsOf, sourceUrls, statusClass, tagsOf, territoriesOfStatement, statedCoverageOf,
} from '../server/src/integrators/catalogue.js';
import { DELIVERY_KINDS, PROJECT_STAGES, TASKS, TASK_STATUSES, contextualKind, evidenceSnapshotProblems, evidenceVocab, hasOemContext, linkedProjectOf, taskStatusOf } from '../server/src/integrators/evidence.js';
import { readEvidenceSnapshot } from './export-integrator-evidence.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const OUT = 'data/integrators/atlas.json';
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return null; } };

const normName = (v) => String(v ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const union = (...lists) => [...new Set(lists.flat())];

// evidence: the linked-evidence snapshot; defaults to the committed data/integrators/evidence.json (null when absent).
// review: the reviewed reading; defaults to tools/integrators-review.json. rows: the 26-column rows; defaults to the
// committed preview (tests pass their own).
export function buildAtlas({ evidence, review: reviewOverride, rows: rowsOverride } = {}) {
  const problems = [];
  const index = read('data/preview/index.json').tabs.find((t) => t.id === 'integrators');
  const rows = rowsOverride ?? read('data/preview/integrators.json').rows;
  const review = reviewOverride ?? read('tools/integrators-review.json');
  const catalogue = read('data/humanoids-catalogue.json').records;
  const software = read('data/preview/software.json').rows;
  const cases = new Set(Object.values(read('tools/permalinks.json').deployments ?? {}).flat());
  const groups = new Map(review.evidence_groups.map((g) => [g.id, g]));
  const byId = new Map(rows.map((r) => [r.provider_id, r]));

  if (JSON.stringify(index.fields) !== JSON.stringify(INTEGRATOR_FIELDS)) problems.push('data/preview/integrators.json does not hold the 26 Integrators fields in sheet order');
  for (const id of Object.keys(review.providers)) if (!byId.has(id)) problems.push(`review names ${id}, which is not in the sheet`);
  const cell = (id, field) => String(byId.get(id)?.[field] ?? '');
  const cites = (where, id, field, excerpt) => {
    if (!byId.has(id)) return problems.push(`${where}: provider ${id} is not in the sheet`);
    if (!INTEGRATOR_FIELDS.includes(field)) return problems.push(`${where}: ${field} is not an Integrators field`);
    if (!excerpt || !cell(id, field).includes(excerpt)) problems.push(`${where}: "${excerpt}" is not in ${id} ${field}`);
    return true;
  };

  const robotPage = (lab, robot) => catalogue.find((r) => r.Lab === lab && r.Robot === robot)?.id ?? null;
  const tagRobots = new Map();
  const providerRobots = new Map();
  for (const l of review.robot_links) {
    const id = robotPage(l.lab, l.robot);
    if (!id) { problems.push(`robot link: ${l.lab} ${l.robot} is not in the Humanoids catalogue`); continue; }
    if (l.platform) {
      if (!PLATFORMS.some((p) => p.id === l.platform)) problems.push(`robot link: unknown platform ${l.platform}`);
      tagRobots.set(l.platform, { id, name: `${l.lab} ${l.robot}` });
    } else if (cites(`robot link ${l.lab} ${l.robot}`, l.provider, l.field, l.excerpt)) {
      (providerRobots.get(l.provider) ?? providerRobots.set(l.provider, []).get(l.provider)).push({ id, name: `${l.lab} ${l.robot}`, excerpt: l.excerpt });
    }
  }
  const softwareLinks = new Map();
  for (const l of review.software_links) {
    const sw = software.find((s) => host(s.url) === l.software_host);
    if (!sw) problems.push(`software link: no Software entry at ${l.software_host}`);
    else if (cites('software link', l.provider, l.field, l.excerpt)) softwareLinks.set(l.provider, { name: sw.name, url: sw.url, row: sw._row });
  }

  const projects = review.projects.map((p) => {
    if (!review.project_types[p.type]) problems.push(`project ${p.id}: unknown type ${p.type}`);
    for (const x of p.providers) cites(`project ${p.id}`, x.id, x.field, x.excerpt);
    for (const x of p.results ?? []) cites(`project ${p.id} result`, x.id, x.field, x.excerpt);
    if (p.deployment_case && !cases.has(p.deployment_case)) problems.push(`project ${p.id}: deployment case ${p.deployment_case} is not a published case`);
    return {
      id: p.id, name: p.name, type: p.type, type_label: review.project_types[p.type], summary: p.summary,
      providers: p.providers.map((x) => ({ id: x.id, role: x.role })),
      results_note: p.results_note ?? null,
      results: (p.results ?? []).map((x) => ({ id: x.id, text: x.excerpt })),
      deployment_case: p.deployment_case ?? null,
    };
  });

  // ---- linked evidence
  const ev = evidence === undefined ? readEvidenceSnapshot() : evidence;
  const providerIds = new Set(rows.map((r) => r.provider_id));
  if (ev) for (const p of evidenceSnapshotProblems(ev, providerIds)) problems.push(`linked evidence: ${p}`);
  const caps = ev?.capabilities ?? [];
  const evProjects = ev?.projects ?? [];
  const evById = new Map(evProjects.map((p) => [p.id, p]));
  const links = review.project_links ?? {};
  const linkedTo = new Map();
  for (const [legacy, projId] of Object.entries(links)) {
    const pr = projects.find((p) => p.id === legacy);
    if (!pr) { problems.push(`project_links: ${legacy} is not a reviewed project`); continue; }
    if (!evById.has(projId)) { problems.push(`project_links: ${legacy} -> ${projId}, which is not in the linked evidence`); continue; }
    if (linkedTo.has(projId)) { problems.push(`project_links: ${projId} is linked to both ${linkedTo.get(projId)} and ${legacy}; one project, one record`); continue; }
    linkedTo.set(projId, legacy);
    const parts = evById.get(projId).participants.map((x) => x.provider_id);
    for (const x of pr.providers) if (!parts.includes(x.id)) problems.push(`project ${legacy}: ${x.id} is a reviewed participant but not in ${projId} PARTICIPANTS (the two records disagree on who took part)`);
  }
  const legacyNames = new Map(projects.map((p) => [normName(p.name), p.id]));
  for (const p of evProjects) if (!linkedTo.has(p.id) && legacyNames.has(normName(p.name))) problems.push(`${p.id} has the name of reviewed project ${legacyNames.get(normName(p.name))}: link it in project_links instead of listing it twice`);
  // Who reports each dossier: the evidence stage of the participants' capability statements that cite one of its sources.
  const rolesOf = new Map(rows.map((r) => [r.provider_id, r.roles]));
  const dossier = (p) => {
    const { id, ...d } = p;
    // Participant kinds read in the provider's Roles context (OEM-led); the role text is unchanged.
    d.participants = p.participants.map((x) => { const k = contextualKind(x.kind, rolesOf.get(x.provider_id), { participant: true }); return { ...x, kind: k.kind, kind_basis: k.basis }; });
    const urls = new Set(p.sources.map((x) => x.url));
    // An offer citing the same page does not report the project.
    const reported = caps.filter((c) => c.evidence_stage !== 'offered' && urls.has(c.source.url) && p.participants.some((x) => x.provider_id === c.provider_id))
      .map((c) => ({ provider_id: c.provider_id, capability_id: c.id, evidence_stage: c.evidence_stage }));
    return { evidence_id: id, ...d, reported };
  };
  for (const pr of projects) {
    const projId = Object.entries(links).find(([legacy]) => legacy === pr.id)?.[1];
    const ep = projId ? evById.get(projId) : null;
    pr.dossier = ep ? dossier(ep) : null;
    if (ep) for (const x of ep.participants) if (!pr.providers.some((y) => y.id === x.provider_id)) pr.providers.push({ id: x.provider_id, role: x.role });
  }
  for (const ep of evProjects) {
    if (linkedTo.has(ep.id)) continue;
    projects.push({
      id: ep.id, name: ep.name, type: 'linked', type_label: PROJECT_STAGES[ep.stage]?.label ?? ep.stage, summary: null,
      providers: ep.participants.map((x) => ({ id: x.provider_id, role: x.role })),
      results_note: null, results: [], deployment_case: null, dossier: dossier(ep),
    });
  }
  const inProjects = (id, pred = () => true) => projects.filter((pr) => pr.dossier && pr.dossier.participants.some((x) => x.provider_id === id) && pred(pr.dossier));
  const projectRoleKinds = (id, pred) => inProjects(id, pred).map((pr) => pr.dossier.participants.find((x) => x.provider_id === id).kind).filter(Boolean);
  const done = (d) => d.stage !== 'announced';
  const projectTasks = (id, pred) => inProjects(id, pred).flatMap((pr) => pr.dossier.tasks);

  const providers = rows.map((r) => {
    const id = r.provider_id;
    const status = statusClass(r);
    const rv = review.providers[id];
    if (!rv) problems.push(`${id} has no reviewed evidence group in tools/integrators-review.json`);
    const g = rv ? groups.get(rv.group) : null;
    if (rv && !g) problems.push(`${id}: unknown evidence group ${rv.group}`);
    if (g && g.status !== status) problems.push(`${id}: evidence group ${g.id} is for ${g.status} records, the sheet says ${status}`);
    if (rv && !String(r.evidence_stage).includes(rv.basis)) problems.push(`${id}: basis "${rv.basis}" is not in its evidence stage`);
    // Per statement: territories named (descriptive), confirmed platforms (no roadmap or evaluation qualifier) and the
    // catalogue's service tags read from its words.
    const own = caps.filter((c) => c.provider_id === id).map((c) => {
      const k = contextualKind(c.delivery_kind, r.roles);
      const lp = linkedProjectOf(c, evProjects);
      return { ...c, delivery_kind: k.kind, delivery_kind_basis: k.basis, project_id: lp?.id ?? null, task_status: taskStatusOf(c, evProjects), territories: (statusClass(r) === 'general' ? statedCoverageOf : territoriesOfStatement)(c.service_territory), platforms: confirmedPlatformsOf(c.platform), services: serviceTagsOf(c) };
    });
    const tags = tagsOf(r);
    const taskOrder = (a, b) => Object.keys(TASKS).indexOf(a) - Object.keys(TASKS).indexOf(b);
    // Documented: a demonstration, trial, pilot or deployment dossier, or a statement beyond an offer that is not tied to an
    // announced project. Planned: tied to an announced project (whoever reports it). Offered: named only in an offer.
    const byStatus = (st) => own.filter((c) => c.task_status === st).flatMap((c) => c.tasks);
    tags.tasks = union(byStatus('documented'), projectTasks(id, done)).filter((t) => TASKS[t]).sort(taskOrder);
    tags.tasks_planned = union(byStatus('planned'), projectTasks(id, (d) => !done(d))).filter((t) => TASKS[t] && !tags.tasks.includes(t)).sort(taskOrder);
    tags.tasks_offered = union(byStatus('offered')).filter((t) => TASKS[t] && !tags.tasks.includes(t) && !tags.tasks_planned.includes(t)).sort(taskOrder);
    // Delivery role stated (offers and announced work included), and the part documented in done project work.
    const kindOrder = (a, b) => Object.keys(DELIVERY_KINDS).indexOf(a) - Object.keys(DELIVERY_KINDS).indexOf(b);
    tags.delivery = union(own.map((c) => c.delivery_kind).filter(Boolean), projectRoleKinds(id), hasOemContext(r.roles) ? ['oem'] : []).sort(kindOrder);
    tags.delivery_documented = union(own.filter((c) => c.task_status === 'documented').map((c) => c.delivery_kind).filter(Boolean), projectRoleKinds(id, done)).sort(kindOrder);
    tags.capability_territories = union(own.flatMap((c) => c.territories));
    // The platform vocabulary is of humanoid makers: a general provider's Spot or Go2 is not a humanoid platform.
    if (status === 'general') for (const c of own) c.platforms = [];
    tags.capability_platforms = union(own.flatMap((c) => c.platforms));
    tags.regions = regionsOf(union(tags.territories, tags.capability_territories));
    tags.price_kinds = priceKindsOf(r.pricing);
    const robots = [...(providerRobots.get(id) ?? []), ...tags.platforms.filter((t) => tagRobots.has(t)).map((t) => ({ ...tagRobots.get(t), excerpt: null }))];
    return {
      id, sheet_row: r._row, name: r.name, display_name: displayName(r), url: r.url, status, group: rv?.group ?? null,
      basis: rv?.basis ?? null, tags,
      fields: Object.fromEntries(INTEGRATOR_FIELDS.map((f) => [f, r[f] ?? null])),
      unknown: INTEGRATOR_FIELDS.filter((f) => isUnknown(r[f])),
      sources: sourceUrls(r.source_urls),
      projects: projects.filter((p) => p.providers.some((x) => x.id === id)).map((p) => p.id),
      capabilities: own,
      links: { robots, software: softwareLinks.get(id) ?? null, makers: [...new Set(PLATFORMS.filter((p) => tags.platforms.includes(p.id) && p.maker).map((p) => p.maker))] },
    };
  });

  const humanoid = providers.filter((p) => p.status === 'humanoid');
  // Everything counted before general robotics providers existed, and the general part apart.
  const generalIds = new Set(providers.filter((p) => p.status === 'general').map((p) => p.id));
  // A general provider has no established humanoid work, so a project it takes part in is not a humanoid project, whoever
  // else is in it. With a humanoid provider in the same project the reading is ambiguous: a person reviews it first.
  const generalProject = (ids) => ids.some((id) => generalIds.has(id));
  const humanoidIds = new Set(humanoid.map((p) => p.id));
  for (const p of projects) if (generalProject(p.providers.map((x) => x.id)) && p.providers.some((x) => humanoidIds.has(x.id))) problems.push(`project ${p.id} joins a general robotics provider and a humanoid provider: review its scope before publishing`);
  for (const p of projects) if (generalProject(p.providers.map((x) => x.id))) p.scope = 'general';
  const base = providers.filter((p) => !generalIds.has(p.id));
  const baseProjects = projects.filter((p) => p.scope !== 'general');
  const baseEvidence = evProjects.filter((p) => !generalProject(p.participants.map((x) => x.provider_id)));
  const baseCaps = caps.filter((c) => !generalIds.has(c.provider_id));
  const count = (list, key, vocab, extra = []) => [...vocab, ...extra].map((v) => ({ id: v.id, label: v.label, count: list.filter((p) => p.tags[key].includes(v.id)).length }));
  const atlas = {
    title: 'Integrators',
    note: 'Public snapshot of the Integrators tab of the whyhumanoid master workbook: every provider with all 26 fields, as the sheet states them, plus tags read from the cells with fixed vocabularies and a reviewed evidence grouping. Records are provider and partner claims as recorded, not independently verified results. Free.',
    snapshot: index.snapshot ?? null,
    source: { tab: 'Integrators', table: 'IntegratorsCatalog', columns: INTEGRATOR_FIELDS.length, rows: rows.length },
    statuses: Object.entries(STATUS_CLASSES).map(([id, s]) => ({ id, ...s, count: providers.filter((p) => p.status === id).length, ids: providers.filter((p) => p.status === id).map((p) => p.id) })).filter((s) => s.id !== 'general' || s.count),
    groups: review.evidence_groups.map((g) => ({ ...g, count: providers.filter((p) => p.group === g.id).length })).filter((g) => g.status !== 'general' || g.count),
    counts: {
      providers: base.length,
      humanoid: humanoid.length,
      projects: baseProjects.filter((p) => p.type !== 'partnership' && p.type !== 'linked').length,
      linked_projects: baseEvidence.length,
      capabilities: baseCaps.length,
      tasks: count(humanoid, 'tasks', Object.entries(TASKS).map(([tid, t]) => ({ id: tid, label: t.label }))),
      delivery: count(humanoid, 'delivery', Object.entries(DELIVERY_KINDS).map(([kid, label]) => ({ id: kid, label }))),
      regions: count(humanoid, 'regions', REGIONS),
      price_kinds: count(base, 'price_kinds', PRICE_KINDS),
      priced: base.filter((p) => p.tags.price_kinds.length).length,
      corroborated_projects: baseProjects.filter((p) => p.type === 'customer_project').length,
      named_projects: baseProjects.length,
      reviewed_projects: baseProjects.filter((p) => p.type !== 'linked').length,
      dossier_stages: Object.keys(PROJECT_STAGES).map((st) => ({ id: st, label: PROJECT_STAGES[st].label, count: baseEvidence.filter((p) => p.stage === st).length })),
      roles: count(humanoid, 'roles', ROLE_CLASSES),
      services: count(humanoid, 'services', SERVICE_CLASSES),
      platforms: count(humanoid, 'platforms', PLATFORMS, [NO_PLATFORM]),
      sectors: count(humanoid, 'sectors', SECTORS),
      territories: count(humanoid, 'territories', TERRITORIES, [NO_TERRITORY]),
      ...(generalIds.size ? { general: { providers: generalIds.size, projects: projects.length - baseProjects.length, capabilities: caps.length - baseCaps.length } } : {}),
    },
    coverage: COVERAGE_FIELDS.map((f) => ({ field: f, label: FIELD_LABELS[f], established: base.filter((p) => !p.unknown.includes(f)).length, unknown: base.filter((p) => p.unknown.includes(f)).length })),
    vocab: {
      roles: ROLE_CLASSES.map(({ id, label }) => ({ id, label })),
      services: SERVICE_CLASSES.map(({ id, label }) => ({ id, label })),
      platforms: [...PLATFORMS.map(({ id, label, maker }) => ({ id, label, maker })), NO_PLATFORM],
      sectors: SECTORS.map(({ id, label }) => ({ id, label })),
      territories: [...TERRITORIES.map(({ id, label }) => ({ id, label })), NO_TERRITORY],
      regions: REGIONS.map(({ id, label, territories }) => ({ id, label, territories })),
      price_kinds: PRICE_KINDS.map(({ id, label }) => ({ id, label })),
      tasks: Object.entries(TASKS).map(([tid, t]) => ({ id: tid, label: t.label, definition: t.definition })),
      task_statuses: Object.entries(TASK_STATUSES).map(([tid, label]) => ({ id: tid, label })),
      delivery: Object.entries(DELIVERY_KINDS).map(([kid, label]) => ({ id: kid, label })),
      evidence: evidenceVocab(),
      fields: INTEGRATOR_FIELDS.map((f) => ({ id: f, label: FIELD_LABELS[f] })),
    },
    evidence: { version: ev?.version ?? null, exported_at: ev?.exported_at ?? null, present: ev?.source?.present ?? { capabilities: false, projects: false }, capabilities: caps.length, projects: evProjects.length, linked_to_reviewed: [...linkedTo.entries()].map(([proj, legacy]) => ({ evidence_id: proj, project: legacy })) },
    providers,
    projects,
  };
  return { atlas, problems };
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const { atlas, problems } = buildAtlas();
  if (problems.length) {
    console.error(`Integrators atlas: the review does not match the sheet:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  const text = `${JSON.stringify(atlas, null, 1)}\n`;
  const summary = `${atlas.counts.providers} providers (${atlas.counts.humanoid} humanoid-specific, ${atlas.statuses.find((s) => s.id === 'exception').count} specialist exception, ${atlas.statuses.find((s) => s.id === 'unconfirmed').count} scope unconfirmed)${atlas.counts.general ? ` and ${atlas.counts.general.providers} general robotics providers apart (${atlas.counts.general.projects} projects, ${atlas.counts.general.capabilities} capability statements)` : ''}, ${atlas.source.columns} fields, ${atlas.projects.length} named projects and collaborations, ${atlas.counts.capabilities} linked capability statements, ${atlas.counts.linked_projects} linked project dossiers`;
  if (process.argv.includes('--check')) {
    if (!existsSync(new URL(OUT, root)) || readFileSync(new URL(OUT, root), 'utf8') !== text) {
      console.error(`${OUT} is out of date. Run node tools/export-integrators.mjs`);
      process.exit(1);
    }
    console.log(`${OUT} is current: ${summary}.`);
  } else {
    mkdirSync(new URL('data/integrators/', root), { recursive: true });
    writeFileSync(new URL(OUT, root), text);
    console.log(`Wrote ${OUT}: ${summary}.`);
  }
}
