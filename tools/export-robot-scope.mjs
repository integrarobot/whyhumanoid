// Deployments by robot type (16 Dec 2026): writes data/deployments/robot-scope.json from the published public inputs
// only: data/preview/deployments.json (public Deployments fields), the public relations graph, the reviewed programmes
// (data/deployments/programs.json), the Other Robots atlas (data/other-robots/atlas.json) and the reviewed class table
// tools/deployment-robot-classes.json. No workbook, no paid field, no D1. Rules: server/src/deployments/robot-scope.js.
//
//   node --no-warnings tools/export-robot-scope.mjs            write the snapshot
//   node --no-warnings tools/export-robot-scope.mjs --check    regenerate in memory and compare (CI)
//   node --no-warnings tools/export-robot-scope.mjs --review   list cases whose class is not established, and the
//                                                              possible duplicates between the two sources, for review

import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { publicCases } from '../server/src/public/cases.js';
import { ROBOT_SCOPE_FILE, buildRobotScope, classTableProblems, robotScopeProblems } from '../server/src/deployments/robot-scope.js';
import { catalogueIndex, previewGraph } from './relations.mjs';
import { otherRobotsModel } from './other-robots-view.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
export const CLASSES_FILE = 'tools/deployment-robot-classes.json';
const humanoidPath = (slug) => `/humanoids/${slug.replace(/^r-/, '')}/`;

export function robotScopeInputs() {
  const dep = read('data/preview/deployments.json');
  const atlas = read('data/other-robots/atlas.json');
  const permalinks = read('tools/permalinks.json');
  const orm = otherRobotsModel(atlas, { registry: permalinks.other_robot_atlas ?? {} });
  const robotPages = new Map(catalogueIndex().map((r) => [r.id, { path: humanoidPath(r.slug), name: `${r.robot} by ${r.lab}` }]));
  return {
    cases: publicCases(dep.rows), deploymentsSnapshot: dep.snapshot, graphRecords: previewGraph().graph.records, robotPages,
    programmes: read('data/deployments/programs.json'), atlas, classes: read(CLASSES_FILE),
    orModelPath: (id) => orm.modelsById.get(id)?.path ?? null,
  };
}

export function buildFromRepository() {
  const inputs = robotScopeInputs();
  const problems = classTableProblems(inputs.classes, { orModelIds: new Set(inputs.atlas.models.map((m) => m.model_id)) });
  if (problems.length) throw new Error(problems.join('\n'));
  const s = buildRobotScope(inputs);
  if (s.unused_classes.length) throw new Error(`Class entries that match no recorded robot (stale): ${s.unused_classes.join('; ')}`);
  const errors = robotScopeProblems(s);
  if (errors.length) throw new Error(errors.join('\n'));
  return s;
}

const words = (s) => new Set(String(s ?? '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3));
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = buildFromRepository();
  const text = `${JSON.stringify(s, null, 1)}\n`;
  const c = s.counts;
  const line = `${c.all} entries: ${c.humanoid} humanoids, ${c.other} other robots (${c.both} in both), ${c.not_established} class not established; ${c.deployment_cases} Deployments cases, ${c.other_robots_cases} atlas-only cases, ${c.linked_other_robots_cases} atlas cases linked to a Deployments case`;
  if (process.argv.includes('--check')) {
    if (readFileSync(new URL(ROBOT_SCOPE_FILE, root), 'utf8') !== text) throw new Error(`${ROBOT_SCOPE_FILE} is out of date: run node --no-warnings tools/export-robot-scope.mjs`);
    console.log(`${ROBOT_SCOPE_FILE} is current. ${line}`);
  } else if (process.argv.includes('--review')) {
    console.log(line);
    console.log('\nClass not established:');
    for (const e of s.entries.filter((x) => !x.class_established)) console.log(`  ${e.entry_id} | ${e.robots.map((r) => r.name).join('; ')}`);
    console.log('\nPossible duplicates (same Other Robots model, shared operator words; review by hand):');
    const atlasOnly = s.entries.filter((e) => e.kind === 'other_robots_case');
    for (const d of s.entries.filter((e) => e.kind === 'deployment_case')) {
      const models = new Set(d.robots.map((r) => r.other_robots_model_id).filter(Boolean));
      for (const o of atlasOnly) {
        const shared = o.robots.some((r) => models.has(r.other_robots_model_id));
        const ow = words(o.organisations.join(' '));
        if (shared && d.organisations.some((n) => [...words(n)].some((w) => ow.has(w)))) console.log(`  ${d.entry_id} <-> ${o.entry_id}`);
      }
    }
  } else {
    writeFileSync(new URL(ROBOT_SCOPE_FILE, root), text);
    console.log(`Wrote ${ROBOT_SCOPE_FILE}. ${line}`);
  }
}
