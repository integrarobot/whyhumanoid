#!/usr/bin/env node
// Simulators ecosystem layer (WH-SIMULATORS-ECOSYSTEM-20261216-01, Javier, 16 December 2026).
// The reviewed registry tools/simulators/ecosystem.json adds roles, documented relations, experiences with access
// routes, goal pathways and tested recipes over the master-derived atlas. It is embedded as `ecosystem` in
// data/simulators/atlas.json, so the web, the public JSON /data/simulators/atlas.json and MCP get_atlas name=simulators read the same records.
//   node tools/simulators-ecosystem.mjs           rewrite the ecosystem field of the atlas
//   node tools/simulators-ecosystem.mjs --check   fail if the atlas field differs from the registry
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { simulatorAccess } from './simulator-access-view.mjs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
export const ECOSYSTEM_SOURCE = 'tools/simulators/ecosystem.json';
export const ATLAS_PATH = 'data/simulators/atlas.json';
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const loadEcosystemSource = () => JSON.parse(read(ECOSYSTEM_SOURCE));
const fail = (message) => { throw new Error(`Simulators ecosystem: ${message}`); };

// Internal routes must resolve to a published page, and a fragment to an element on it.
function checkInternal(path, where) {
  const url = new URL(path, 'https://whyhumanoid.com');
  if (!url.pathname.endsWith('/')) fail(`${where}: ${path} is not a page path`);
  const file = new URL(`${url.pathname.slice(1)}index.html`, root);
  if (!existsSync(file)) return { missing: url.pathname };
  if (url.hash && !readFileSync(file, 'utf8').includes(`id="${url.hash.slice(1)}"`)) fail(`${where}: ${path} has no #${url.hash.slice(1)}`);
  return null;
}

/** Validate the registry against the atlas and the workbench, and return the public projection. */
export function buildEcosystem(atlas, source = loadEcosystemSource(), { workbenchIds, requirePages = true } = {}) {
  if (source.schemaVersion !== 1 || !DATE.test(source.reviewedAt)) fail('schemaVersion 1 and reviewedAt are required');
  const v = source.vocabularies;
  const sets = Object.fromEntries(Object.entries(v).map(([k, items]) => [k, new Set(items.map((i) => i.id))]));
  const ids = new Map([...atlas.simulators.map((s) => [s.id, s]), ...(atlas.resources ?? []).map((r) => [r.id, r])]);
  const seen = new Set();
  for (const p of source.projects) {
    if (!ids.has(p.id)) fail(`project ${p.id} is not in the atlas`);
    if (seen.has(p.id)) fail(`project ${p.id} is listed twice`);
    seen.add(p.id);
    if (!p.roles?.length || p.roles.some((r) => !sets.roles.has(r))) fail(`project ${p.id} has an unknown or missing role`);
    if (!p.goals?.length || p.goals.some((g) => !sets.goals.has(g))) fail(`project ${p.id} has an unknown or missing goal`);
    if (!p.layer) fail(`project ${p.id} needs a layer sentence`);
  }
  for (const id of ids.keys()) if (!seen.has(id)) fail(`atlas record ${id} has no ecosystem role`);
  const relIds = new Set();
  for (const r of source.relations) {
    if (relIds.has(r.id)) fail(`duplicate relation ${r.id}`);
    relIds.add(r.id);
    if (!ids.has(r.from) || !ids.has(r.to) || r.from === r.to) fail(`relation ${r.id} has an unknown endpoint`);
    if (!sets.relationKinds.has(r.kind)) fail(`relation ${r.id} has unknown kind ${r.kind}`);
    if (!r.versionScope || new URL(r.source?.url).protocol !== 'https:' || !r.source.locator) fail(`relation ${r.id} needs a version scope and an https source with locator`);
  }
  // Setup routes: one per catalogue record, derived from the reviewed access layer.
  const setup = [];
  for (const s of atlas.simulators) {
    const route = source.setupRoutes?.[s.slug];
    if (!route) fail(`no setup route for ${s.slug}`);
    if (!sets.accessModes.has(route.mode) || !['none', 'optional', 'required', 'unknown'].includes(route.gpu) || !route.os?.every((o) => sets.systems.has(o))) fail(`invalid setup route for ${s.slug}`);
    for (const c of route.caveats ?? []) {
      if (!c.os?.length || !c.os.every((o) => sets.systems.has(o)) || !c.text || !c.version || new URL(c.source?.url).protocol !== 'https:' || !c.source.locator) fail(`setup route ${s.slug}: a caveat needs systems, text, a version and an https source with locator`);
    }
    const access = simulatorAccess(s, null);
    const project = source.projects.find((p) => p.id === s.id);
    setup.push({
      id: `setup-${s.slug}`, adapterId: null, title: `${s.name}: official setup`, semanticKind: 'documentary', projectIds: [s.id],
      robot: { name: 'As supported by the project', classes: ['any'] }, goals: project.goals,
      question: `How do I start with ${s.name} on my own equipment?`, change: 'Everything the official environment allows.',
      output: access.description, limits: access.note,
      routes: [{ mode: route.mode, url: access.setupUrl, label: access.setupLabel, os: route.os, gpu: route.gpu, support: 'documented', ...(route.account ? { account: true } : {}), ...(route.note ? { note: route.note } : {}), ...(route.caveats ? { caveats: route.caveats } : {}) }],
      mobile: 'not-supported', next: [], profile: `/simulators/${s.slug}/`, generated: true,
    });
  }
  const experiences = [...source.experiences, ...setup];
  const exp = new Map();
  const missingPages = new Set();
  for (const e of experiences) {
    if (exp.has(e.id)) fail(`duplicate experience ${e.id}`);
    exp.set(e.id, e);
    if (!sets.semanticKinds.has(e.semanticKind)) fail(`experience ${e.id}: unknown semantic kind`);
    if (e.projectIds.some((id) => !ids.has(id))) fail(`experience ${e.id}: unknown project`);
    if (!e.goals?.length || e.goals.some((g) => !sets.goals.has(g))) fail(`experience ${e.id}: unknown goal`);
    if (!e.robot?.classes?.length || e.robot.classes.some((c) => !sets.robotClasses.has(c))) fail(`experience ${e.id}: unknown robot class`);
    if (!['works', 'desktop-recommended', 'not-supported', 'unknown'].includes(e.mobile)) fail(`experience ${e.id}: unknown mobile value`);
    for (const field of ['title', 'question', 'change', 'output', 'limits']) if (!e[field]) fail(`experience ${e.id}: ${field} is required`);
    if (!e.routes?.length) fail(`experience ${e.id} has no route`);
    for (const r of e.routes) {
      if (!sets.accessModes.has(r.mode) || !r.label) fail(`experience ${e.id}: invalid route`);
      if (Boolean(r.path) === Boolean(r.url)) fail(`experience ${e.id}: a route has exactly one of path or url`);
      if (r.url && new URL(r.url).protocol !== 'https:') fail(`experience ${e.id}: external route must be https`);
      if (r.path) { const m = checkInternal(r.path, `experience ${e.id}`); if (m) missingPages.add(m.missing); }
      if (r.mode === 'local-install' && (!r.os?.length || !r.gpu)) fail(`experience ${e.id}: an installation route needs os and gpu`);
    }
    // Recorded output must be labelled as such: never a browser route on an adapter whose title claims a replay.
    if (e.routes.every((r) => r.mode === 'recorded-output') && /live/i.test(e.title)) fail(`experience ${e.id}: recorded output titled live`);
  }
  for (const e of experiences) for (const n of e.next) if (!exp.has(n)) fail(`experience ${e.id}: unknown next ${n}`);
  if (workbenchIds) {
    const adapters = source.experiences.filter((e) => e.adapterId).map((e) => e.adapterId);
    for (const id of workbenchIds) if (adapters.filter((a) => a === id).length !== 1) fail(`workbench adapter ${id} needs exactly one experience`);
    for (const a of adapters) if (!workbenchIds.includes(a)) fail(`experience adapter ${a} is not registered in the workbench`);
  }
  const workflowIds = new Set();
  const inWorkflow = new Set();
  for (const w of source.workflows) {
    if (workflowIds.has(w.id) || !sets.goals.has(w.goal)) fail(`workflow ${w.id}: duplicate or unknown goal`);
    workflowIds.add(w.id);
    if (!w.steps?.length || !w.unsupported?.length || !w.audience || !w.prerequisites) fail(`workflow ${w.id}: steps, audience, prerequisites and unsupported transitions are required`);
    for (const s of w.steps) {
      if (!exp.has(s.experienceId) || !s.why || !s.carry) fail(`workflow ${w.id}: invalid step ${s.experienceId}`);
      inWorkflow.add(s.experienceId);
    }
    for (const id of w.nextOutside ?? []) if (!ids.has(id)) fail(`workflow ${w.id}: unknown project ${id}`);
  }
  for (const g of sets.goals) if (!source.workflows.some((w) => w.goal === g)) fail(`goal ${g} has no pathway`);
  // No orphan: every curated experience is a pathway step or the next step of another experience.
  const referenced = new Set(experiences.flatMap((e) => e.next));
  for (const e of source.experiences) if (!inWorkflow.has(e.id) && !referenced.has(e.id)) fail(`experience ${e.id} is not reachable from a pathway or another experience`);
  // Every catalogue record takes part in at least one experience or pathway beyond its own setup route.
  const used = new Set([...source.experiences.flatMap((e) => e.projectIds), ...source.workflows.flatMap((w) => w.nextOutside ?? [])]);
  for (const s of atlas.simulators) if (!used.has(s.id) && !inWorkflow.has(`setup-${s.slug}`)) fail(`catalogue record ${s.id} is not part of any experience or pathway`);
  const recipeIds = new Set();
  for (const r of source.recipes) {
    if (recipeIds.has(r.id) || !exp.has(r.experienceId) || r.projectIds.some((id) => !ids.has(id))) fail(`recipe ${r.id}: duplicate or unknown reference`);
    recipeIds.add(r.id);
    if (!r.steps?.length || !r.environment) fail(`recipe ${r.id}: steps and environment are required`);
    if (r.status === 'tested') { if (!DATE.test(r.testedAt) || !r.observed || !r.testedOs?.length || !r.testedOs.every((o) => sets.systems.has(o))) fail(`recipe ${r.id}: a tested recipe needs testedAt, the systems it ran on and observed output`); }
    else if (r.status === 'not-executed') { if (r.testedAt !== null || r.testedOs || !r.blocker) fail(`recipe ${r.id}: a recipe not executed has no test date and names its blocker`); }
    else fail(`recipe ${r.id}: unknown status`);
    for (const f of r.files) if (!existsSync(new URL(f.slice(1), root))) fail(`recipe ${r.id}: missing file ${f}`);
  }
  for (const e of experiences) for (const r of e.routes) {
    const hash = r.path && new URL(r.path, 'https://x').hash.slice(1);
    if (r.path?.startsWith('/simulators/recipes/') && !recipeIds.has(hash)) fail(`experience ${e.id}: unknown recipe ${hash}`);
  }
  // A route to a tested recipe carries the systems it was actually run on; the project's own documentation is not a test.
  const recipeById = new Map(source.recipes.map((r) => [r.id, r]));
  for (const e of experiences) for (const r of e.routes) {
    const recipe = r.path?.startsWith('/simulators/recipes/') && recipeById.get(new URL(r.path, 'https://x').hash.slice(1));
    if (recipe?.status === 'tested') r.testedOs = recipe.testedOs;
  }
  if (requirePages && missingPages.size) fail(`unpublished pages: ${[...missingPages].join(', ')}`);
  const { setupRoutes, ...rest } = source;
  return { ...rest, experiences };
}

export const serializeAtlas = (atlas) => JSON.stringify(atlas, null, 2) + '\n';

export async function workbenchAdapterIds() {
  const { workbenchProfiles } = await import(new URL('simulators/assets/simulator-workbench-profiles.js', root));
  return workbenchProfiles.map((p) => p.id);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const atlasText = read(ATLAS_PATH);
  const { ecosystem: current, ...atlas } = JSON.parse(atlasText);
  const ecosystem = buildEcosystem(atlas, loadEcosystemSource(), { workbenchIds: await workbenchAdapterIds(), requirePages: !process.argv.includes('--allow-missing-pages') });
  const out = serializeAtlas({ ...atlas, ecosystem });
  if (process.argv.includes('--check')) {
    if (out !== atlasText) throw new Error('The ecosystem field of data/simulators/atlas.json differs from tools/simulators/ecosystem.json. Run node tools/simulators-ecosystem.mjs.');
  } else writeFileSync(new URL(ATLAS_PATH, root), out);
  console.log(`${ecosystem.projects.length} roles, ${ecosystem.relations.length} relations, ${ecosystem.experiences.length} experiences, ${ecosystem.workflows.length} pathways and ${ecosystem.recipes.length} recipes verified.`);
}
