import { DEPLOYMENT_DATA_PILOT } from '../server/src/deployments/data-pilot.js';
import { casePath, dayText } from './deployments-view.mjs';
import { esc } from './editorial-view.mjs';

export function renderDeploymentDataPilot(deployments) {
  const { cases, title, reviewed_at, related_analysis: analysis } = DEPLOYMENT_DATA_PILOT;
  const cards = cases.map(({ id, name, evidence_status, what_is_documented, what_remains_open, sources, deployment_url }) => {
    const relatedPath = deployment_url ? new URL(deployment_url).pathname : null;
    const links = sources.map(({ label, url }) => `<a href="${esc(url)}">${esc(label)}</a>`);
    if (relatedPath && deployments.some((record) => casePath(record) === relatedPath)) links.push(`<a href="${esc(relatedPath)}" aria-label="Deployment case for ${esc(name)}">Deployment case</a>`);
    return `<article id="data-pilot-${id}">
<h3>${esc(name)}</h3><p class="meta">${esc(evidence_status)}</p>
<dl><dt>What the source documents</dt><dd>${esc(what_is_documented)}</dd><dt>What remains open</dt><dd>${esc(what_remains_open)}</dd></dl>
<p class="meta">${links.join(' · ')}</p>
</article>`;
  }).join('\n');
  return `<section class="dc-sec field-data" id="deployment-data" aria-labelledby="deployment-data-heading">
<h2 id="deployment-data-heading">${esc(title)}</h2>
<p>What can a robot learn from doing the job? These six examples follow the evidence from collecting training data to testing robots in production. To show that field data improved a task, look for a model update that used those data and a comparable result on the task.</p>
<div class="field-data-grid">${cards}</div>
<p class="meta">Evidence reviewed ${esc(dayText(reviewed_at))} · <a href="${esc(analysis.url)}">${esc(analysis.label)}</a></p>
<p><a href="/datasets/#deployment-data-origins">Compare data origins in the Robot Learning Data Atlas</a> · <a href="/app/#planner">Plan data access, reuse and measurement in your project</a></p>
</section>`;
}
