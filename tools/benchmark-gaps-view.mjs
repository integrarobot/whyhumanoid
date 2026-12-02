import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { settingOf } from '../server/src/benchmarks/atlas.js';
import { REVIEW_LABELS, STATUS_DETAIL } from '../server/src/public/cases.js';
import { casePath } from './deployments-view.mjs';

const { esc, fmtValue, locate } = createRequire(import.meta.url)('../assets/atlas-core.js');
export const gapSpec = () => JSON.parse(readFileSync(new URL('./benchmark-gaps.json', import.meta.url), 'utf8'));

const environments = {
  sim: 'Simulation',
  real: 'Controlled physical test',
  paired: 'Simulation with physical validation',
  observation: 'Observation without robot actuation',
  field: 'Field test or pilot',
  operation: 'Reported operation',
};
const deploymentEnvironments = { operational: 'operation', pilot: 'field', testing: 'field' };
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function benchmarkGapModel(atlas, cases, profiles, spec) {
  const rowsById = new Map(atlas.results.map((r) => [r.id, r]));
  const benchById = new Map(atlas.benchmarks.map((b) => [b.id, b]));
  const casesBySlug = new Map(cases.map((c) => [c.slug, c]));
  const locations = locate(atlas);
  const evidence = new Map();
  for (const [id, entry] of Object.entries(spec.evidence)) {
    const robot = spec.robots[entry.robot];
    if (!robot?.label || !entry.context || Boolean(entry.result) === Boolean(entry.case)) {
      throw new Error(`Industrial gap evidence ${id}: expected one source and an identified robot`);
    }
    if (entry.result) {
      const r = rowsById.get(entry.result);
      const benchmark = benchById.get(r?.benchmark_id);
      const env = settingOf(r?.environment);
      if (!r || r.value == null || !benchmark || !env || !robot.embodiments?.includes(r.embodiment) || !locations[r.id]) {
        throw new Error(`Industrial gap evidence ${id}: result, setting or embodiment does not match the Atlas`);
      }
      const profile = entry.profile && profiles[r.benchmark_id];
      if (entry.profile && !profile) throw new Error(`Industrial gap evidence ${id}: benchmark profile is missing`);
      const value = r.unit === 'episodes' && r.n_evals ? `${r.value}/${r.n_evals}` : fmtValue(r);
      evidence.set(id, {
        ...entry, robotLabel: robot.label, env, title: benchmark.name, value, metric: r.metric,
        model: r.model, url: `${locations[r.id]}#${r.id}`, profile,
      });
    } else {
      const deployment = casesBySlug.get(entry.case);
      const records = deployment?.public_records.filter((r) => r.source_url === entry.source && r.task_category === entry.publicTask
        && r.manufacturer === robot.deployment?.[0] && r.robot_model === robot.deployment?.[1]) ?? [];
      const [record] = records;
      const env = deploymentEnvironments[record?.operational_status];
      if (!env || !robot.deployment || !entry.publicTask || !/^https:\/\/[^\s]+$/.test(entry.source ?? '')
        || records.some((r) => r.operational_status !== record.operational_status || r.verification_status !== record.verification_status || r.publication_date !== record.publication_date)) {
        throw new Error(`Industrial gap evidence ${id}: public case, sourced status, robot or task does not match`);
      }
      evidence.set(id, {
        ...entry, robotLabel: robot.label, env, title: deployment.organisations.map((o) => o.name).filter(Boolean).join(' and '),
        url: casePath(deployment), status: STATUS_DETAIL[record.operational_status], reportedBy: REVIEW_LABELS[record.verification_status],
        source: record.source_url, date: record.publication_date,
      });
    }
  }

  const ids = new Set();
  const tasks = new Map();
  const robots = new Map();
  const scope = new Set();
  const rows = spec.rows.map((row) => {
    if (!slug.test(row.id) || ids.has(row.id) || !slug.test(row.task) || !row.taskLabel || !row.requirement || !row.missing
      || (tasks.has(row.task) && tasks.get(row.task) !== row.taskLabel) || !row.evidence.length
      || new Set(row.evidence).size !== row.evidence.length || row.evidence.some((id) => !evidence.has(id))) {
      throw new Error(`Industrial gap row ${row.id}: invalid task or evidence selection`);
    }
    ids.add(row.id);
    tasks.set(row.task, row.taskLabel);
    const sources = row.evidence.map((id) => {
      const item = evidence.get(id);
      robots.set(item.robot, item.robotLabel);
      scope.add(item.env);
      return item;
    });
    return { ...row, sources };
  });
  return { rows, tasks, robots, settings: Object.entries(environments).filter(([env]) => scope.has(env)) };
}

function renderEvidence(e) {
  const caseLabel = `Deployments: ${e.title}`;
  const link = e.case ? caseLabel : `View ${e.title} observation`;
  const source = e.case
    ? `<small>${esc(e.status)}${e.reportedBy ? ` · ${esc(e.reportedBy)}` : ''}${e.date ? ` · ${esc(e.date)}` : ''}</small>`
    : `<small>${esc(e.title)} · ${esc(e.model)} · ${esc(e.metric)} ${esc(e.value)}</small>`;
  return `<li data-gap-evidence data-robot="${esc(e.robot)}" data-env="${esc(e.env)}">
<div class="gap-source-h"><strong>${esc(e.robotLabel)}</strong><span>${esc(environments[e.env])}</span></div>
${source}<p>${esc(e.context)}</p>
<div class="gap-links"><a href="${esc(e.url)}">${esc(link)}</a>${e.profile ? ` <a href="${esc(e.profile)}">Benchmark protocol</a>` : ''}${e.source ? ` <a href="${esc(e.source)}" rel="noopener noreferrer">Source report</a>` : ''}</div>
</li>`;
}

export function renderBenchmarkGaps(atlas, cases, profiles, spec = gapSpec()) {
  const { rows, tasks, robots, settings } = benchmarkGapModel(atlas, cases, profiles, spec);
  const filter = (name, label, all, choices) => `<label>${label}<select name="${name}"><option value="">${all}</option>${[...choices].map(([key, text]) => `<option value="${esc(key)}">${esc(text)}</option>`).join('')}</select></label>`;
  return `<section class="atlas-sec gap-map" id="industrial-gaps" aria-labelledby="gap-h">
<div class="sec-h"><h2 id="gap-h">Industrial evidence gaps</h2>
<p>What the reviewed evidence says about a task, and what still needs to be measured for industrial use.</p></div>
<p class="gap-scope">Selected public observations and deployment reports, reviewed <time datetime="${esc(spec.reviewed)}">${esc(spec.reviewed)}</time>. Each result or case applies to its own reported conditions.</p>
<form class="gap-filters" aria-label="Filter industrial evidence" hidden>
${filter('gap_task', 'Task', 'All tasks', tasks)}
${filter('gap_robot', 'Robot', 'All robots', robots)}
${filter('gap_env', 'Environment', 'All environments', settings)}
<button type="reset">Clear filters</button></form>
<p class="gap-count" role="status" hidden></p>
<p class="gap-empty" hidden>No reviewed evidence matches these filters. Try another task, robot or environment.</p>
<div class="gap-rows">${rows.map((row) => `<article class="gap-row" id="gap-${esc(row.id)}" data-gap-row data-task="${esc(row.task)}">
<div class="gap-task"><small>${esc(row.requirement)}</small><h3>${esc(row.taskLabel)}</h3></div>
<div class="gap-evidence"><h4>Reviewed evidence</h4><ul>${row.sources.map(renderEvidence).join('')}</ul></div>
<div class="gap-missing"><h4>Missing measurement</h4><p>${esc(row.missing)}</p></div>
</article>`).join('')}</div>
</section>`;
}
