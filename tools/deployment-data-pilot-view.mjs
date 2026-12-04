import { casePath } from './deployments-view.mjs';
import { esc } from './editorial-view.mjs';

const cases = [
  {
    id: 'mecka', name: 'Mecka', status: 'Commercial offer announced',
    evidence: 'Mecka describes an offer that combines hardware, on-site data collection, post-training, integration and ongoing operations.',
    gap: 'A named deployment, rights to reuse customer data and a measured improvement from the data.',
    sources: [['Mecka · 7 Oct 2026', 'https://www.mecka.ai/news/series-b']],
  },
  {
    id: 'xdof', name: 'XDOF · ABC-130K', status: 'Public training dataset',
    evidence: 'XDOF published bimanual manipulation episodes collected by teleoperation on YAM arms under Apache 2.0.',
    gap: 'A link between this dataset and learning from a customer’s recurring robot operation.',
    sources: [['XDOF · 17 Jun 2026', 'https://www.xdof.ai/blog/abc-130k']],
  },
  {
    id: 'tesla', name: 'Tesla · Optimus Academy', status: 'Internal collection announced',
    evidence: 'Tesla said it planned to use its initial Optimus units at its Academy to collect training data and develop functionality.',
    gap: 'Performance after training on those data and evidence of the resulting capability in a customer workflow.',
    sources: [['Tesla Q2 update · Jul 2026', 'https://assets-ir.tesla.com/tesla-contents/IR/TSLA-Q2-2026-Update.pdf#page=6']],
  },
  {
    id: 'mind-rivian', name: 'Mind Robotics · Rivian', status: 'Capture and training reported',
    evidence: 'Mind Robotics describes capturing video of skilled workers in a live Rivian production facility and training on active vehicle lines.',
    gap: 'The partner’s data reuse terms, autonomous robot output and a comparable before-and-after measure.',
    sources: [['Mind Robotics · programme description', 'https://www.mindrobotics.com/']],
  },
  {
    id: 'xpeng', name: 'XPENG · IRON retail', status: 'Store training planned', deployment: 'dep_xpeng_iron_stores_plan_2027',
    evidence: 'XPENG describes an internal Robot Data Factory and schedules IRON’s store-assistant training for Q1 2027.',
    gap: 'The actual start of store training, which data go into subsequent releases and how the store task improves.',
    sources: [['XPENG · 25 Nov 2026', 'https://www.xpeng.com/news/01a212b0d830a1e838d68a02a2110174']],
  },
  {
    id: 'bmw-figure', name: 'BMW · Figure 02', status: 'Work in production reported by BMW', deployment: 'dep_figure_bmw_spartanburg_2025',
    evidence: 'BMW reports about 1,250 operating hours at Spartanburg in a 2025 pilot that handled sheet metal parts for welding.',
    gap: 'Which 2025 pilot data were used to train which model version, the reuse terms and any improvement attributable to those data.',
    sources: [['BMW · 27 Feb 2026', 'https://www.press.bmwgroup.com/global/article/detail/T0455864EN/bmw-group-to-deploy-humanoid-robots-in-production-in-germany-']],
  },
];

export function renderDeploymentDataPilot(deployments) {
  const cards = cases.map(({ id, name, status, evidence, gap, sources, deployment }) => {
    const related = deployment && deployments.find((record) => record.id === deployment);
    const links = sources.map(([label, url]) => `<a href="${esc(url)}">${esc(label)}</a>`);
    if (related) links.push(`<a href="${esc(casePath(related))}" aria-label="Deployment case for ${esc(name)}">Deployment case</a>`);
    return `<article id="data-pilot-${id}">
<h3>${esc(name)}</h3><p class="meta">${esc(status)}</p>
<dl><dt>What the source documents</dt><dd>${esc(evidence)}</dd><dt>What remains open</dt><dd>${esc(gap)}</dd></dl>
<p class="meta">${links.join(' · ')}</p>
</article>`;
  }).join('\n');
  return `<section class="dc-sec field-data" id="deployment-data" aria-labelledby="deployment-data-heading">
<h2 id="deployment-data-heading">Data collection and model updates</h2>
<p>What can a robot learn from doing the job? These six examples follow the evidence from collecting training data to testing robots in production. To show that field data improved a task, look for a model update that used those data and a comparable result on the task.</p>
<div class="field-data-grid">${cards}</div>
<p class="meta">Evidence reviewed 4 Dec 2026 · <a href="https://read.corematter.com/p/state-of-physical-ai-2026">Related analysis from Core Matter</a></p>
<p><a href="/datasets/#deployment-data-origins">Compare data origins in the Robot Learning Data Atlas</a> · <a href="/app/#planner">Plan data access, reuse and measurement in your project</a></p>
</section>`;
}
