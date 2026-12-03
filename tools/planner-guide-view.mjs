import { renderAgenteOverview } from './agente-view.mjs';

const plannerSteps = {
  'agente-goal': 'Record how the task is done today, how much work is needed and what counts as an accepted result.',
  'agente-context': 'Map the work area, handoffs, exceptions and constraints. Add private links to photos and short videos of a typical cycle and the exceptions.',
  'agente-tools': 'Compare process changes, equipment, a robot purchase, rental or a managed service. Record requirements for tools, software and site integration.',
  'agente-tests': 'Define where the pilot runs, what it measures and when to review or stop it. Record observations as your team reports them.',
  'agente-coordination': 'Assign who owns safety review, site changes, training, maintenance and the handoffs among operations, suppliers and integrators.',
  'agente-outcomes': 'Compare accepted output and full cost with the current process. Record whether to proceed, revise the plan or stop, and what the next test needs to establish.',
};

export function renderPlannerGuide({ price, beforePayment }) {
  return `<article class="entity planner-guide">
<header class="planner-hero">
<h1>Deployment Planner</h1>
<p class="lede">Decide what to automate, what it will take to deploy and what the first pilot must prove.</p>
<p>A private workspace for anyone leading a robot deployment, from the operator or site team to an integrator running a client project. Start with one task and take it through to a plan with costs, owners and acceptance criteria.</p>
<p class="planner-actions"><a class="planner-primary" href="/app/#planner">Start a case for free</a><a href="#planner-example">See a worked example</a></p>
</header>
<section id="planner-value">
<h2>What you can decide with the Planner</h2>
<div class="planner-value">
<div><h3>Which task is worth a pilot?</h3><p>Define how the work is done today and what a good result looks like. Capture enough evidence to compare the options and see what is still unknown.</p></div>
<div><h3>What will the rollout cost?</h3><p>Compare the cost per accepted task against your current process. Include the quote, integration, safety, site changes, training, supervision and maintenance over the same period.</p></div>
<div><h3>Who needs to do what?</h3><p>Turn preparation into actions with owners and dates. Agree on the results and stop conditions before the pilot, then record what it actually showed.</p></div>
</div>
</section>
<section id="planner-method">
<h2>How AGENTE guides your project</h2>
<p>Start with context, tasks and requirements. The same case holds the options and costs you compare, the work you assign and the results you review.</p>
${renderAgenteOverview(plannerSteps)}
</section>
<section id="planner-example">
<h2>Worked example: moving cartons to a pallet</h2>
<p>A packing team wants to keep up when carton sizes change. Its case records the current rate of correctly stacked cartons, the variation in size and weight, and who clears jams. A short video of a typical cycle and a changeover helps the team spot where the process breaks down.</p>
<div class="scroll"><table class="planner-example"><thead><tr><th scope="col">Option</th><th scope="col">What you would compare</th></tr></thead><tbody>
<tr><th scope="row">Improve the current workflow</th><td>Can a change in carton staging or layout improve throughput? Record the cost of the change and use it as an alternative to automation.</td></tr>
<tr><th scope="row">Buy a palletising cell</th><td>Include tooling, guarding, installation, changeover time, operator training and ongoing maintenance in the cost.</td></tr>
<tr><th scope="row">Use a managed service</th><td>Check the monthly fee, the included hours and support, and who pays for site changes, downtime or work outside the agreement.</td></tr>
</tbody></table></div>
<p class="planner-example-result"><b>What the case gives you.</b> A pilot plan that measures accepted cartons across the normal size range. It names who checks site readiness, who records interventions and when the team reviews results against the current process. The comparison uses your figures and shows where evidence is still missing.</p>
</section>
<section id="planner-access">
<h2>Start free and open the plan when you need it</h2>
<div class="planner-access">
<div><h3>Free private case</h3><p>Sign in by email and add context, tasks, requirements and evidence. Keep unknowns open and return when you have more information. You can write in English or Spanish.</p></div>
<div><h3>Full planning workspace</h3><p>With the <a href="/subscribe/#data">data subscription</a> at ${price}, manage options, economics, actions and milestones in list, board or timeline views. Record pilot progress and decisions, and export your plan.</p></div>
</div>
<aside class="planner-report">
<h3>Custom Report and populated Planner</h3>
<p>Request a <a href="/subscribe/#report-humanoid-adoption-assessment">Robot integration diagnostic</a> from the same case. Choose a business, technical or mixed audience. You receive a private PDF with priorities, alternatives, preparation, economics and a first pilot proposal. The same release opens and populates your Planner, which you can continue to edit while keeping the issued report and its scope on record.</p>
<p>${beforePayment}</p>
</aside>
</section>
<section id="planner-data"><h2>How your evidence is used</h2>
<p>Your case belongs to your account. Upload authorised photos and short videos, or share private evidence links, so a reviewer can see the work area, equipment and exceptions. Connect ChatGPT, Claude or another supported agent through OAuth, choose one client project and separately allow reading, draft editing, media transfer or requesting the report. You can revoke access at any time. File transfer depends on your client; the web upload form is always available. <a href="/agents/planner-intake.md">Connect your planning agent</a>.</p>
<p><a href="/deployments/">Deployment records</a> provide reference cases. Economics are estimates based on your inputs until you have measured results. Pilot progress comes from your team's observations. Your team owns approvals, supplier contact and on-site execution.</p></section>
<p class="planner-actions"><a class="planner-primary" href="/app/#planner">Open the Deployment Planner</a><a href="/contact/">Ask a question</a></p>
</article>`;
}
