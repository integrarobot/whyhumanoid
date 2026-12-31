import { graph } from './evidence-series.mjs';
import relations from '../data/components/robot-relations.json' with { type: 'json' };
import products from '../data/preview/hardware.json' with { type: 'json' };
import robots from '../data/humanoids-catalogue.json' with { type: 'json' };
import { campaignLinks, paths as deploymentPaths } from './deployment-report/offer.mjs';
import { REPORT_PRICE, REPORT_SERVICES } from '../server/src/orders/services.js';
import { USAGE_LIMITS } from '../server/src/usage.js';
import { categoryIcon } from './icons.mjs';
import { isOrderable as dvOrderable, DELIVERY as DV_DELIVERY, PATHS as DV_PATHS, PRICE as DV_PRICE } from './diversification/offer.mjs';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const action = (href, label, secondary = false) => `<a class="svc-button${secondary ? ' secondary' : ''}" href="${href}">${label}</a>`;
const faq = (q, a) => `<details><summary>${q}</summary><p>${a}</p></details>`;

function reportContents(label, rows) {
  return `<table class="report-contents" aria-label="${esc(label)}">
<thead><tr><th scope="col">Decision</th><th scope="col">What you receive</th></tr></thead>
<tbody>
${rows.map(([icon, decision, deliverable]) => `<tr><th scope="row"><span class="report-decision">${categoryIcon(icon, { size: 23 })}<span>${esc(decision)}</span></span></th><td>${esc(deliverable)}</td></tr>`).join('\n')}
</tbody>
</table>`;
}

const diagnosticCoverage = 'What the integration diagnostic covers';
const diversificationCoverage = 'What the diversification report covers';

function integrationDiagnosticDetails() {
  const rows = [
    ['deployments', 'Which tasks to test', 'Priorities based on your workflow, task volumes, site constraints and what counts as an acceptable result.'],
    ['other-robots', 'Which approach fits', 'A comparison of applicable options, from changes to the process or conventional automation to mobile robots, cobots or humanoids.'],
    ['integrators', 'Who could help', 'Integrator options for your country and ways to buy or request a quote for the proposed configurations, where evidence supports them.'],
    ['investment', 'What it could cost', 'Scenarios based on your inputs, with assumptions, missing quotes and cost per accepted task where it can be estimated.'],
    ['benchmarks', 'How to run the pilot', 'Preparation, tests and acceptance criteria to help your team decide whether to proceed, revise the plan or stop.'],
  ];
  return `${reportContents(diagnosticCoverage, rows)}
<p class="report-example"><strong>Fictional example.</strong> For palletising, the diagnostic compares ways to build an accepted pallet, identifies what needs testing with your formats and defines what a supplier trial must demonstrate. <a href="#report-samples-title">See the executive and technical sample reports.</a></p>`;
}

// Links to the dedicated diversification pages and the free casebook (WH-DIVERSIFICATION-ES-20261216, draft).
export const diversificationCampaignLinks = () => `<p class="report-campaign"><a href="${DV_PATHS.en}">Explore the competitor map by component and ten European cases →</a> · <a href="${DV_PATHS.es}" hreflang="es" lang="es">Leer en español</a></p>`;

export function diversificationReportDetails() {
  const rows = [
    ['components', 'Where you could enter', 'A ranked shortlist based on technical fit, evidence of demand, access to buyers and the effort to adapt.'],
    ['deployments', 'Competitor map by component', 'A filterable list of manufacturers by part and country, with production capabilities, documented customers and sources.'],
    ['benchmarks', 'What you would need to prove', 'Gaps in tolerances, testing, tooling or qualification, plus cost and volume scenarios where your data supports them.'],
    ['integrators', 'Who you could approach', 'Potential buyers or partners, such as robot makers, subsystem suppliers and integrators, where the evidence supports a fit.'],
    ['investment', 'What to do first', 'A plan to validate the strongest opportunity through buyer conversations, a prototype or a test, with criteria for deciding whether to invest.'],
  ];
  return `<p>Find out where your company could supply the robotics industry. We match your processes, materials, equipment and quality systems to the requirements of specific robot components, subsystems and manufacturing services.</p>
${reportContents(diversificationCoverage, rows)}
<details><summary>Which components have documented uses?</summary>
<p>Each link describes one configuration. A research modification does not establish factory fitment. Naming a part maker does not establish a supply contract.</p>
<ul>${graph(relations.relations, products.rows, robots.records).map(r => `<li><a href="${esc(r.robot_path)}">${esc(r.robot_name)}</a> · ${esc(r.robot_version || 'Version unspecified')} · ${esc(r.joint_or_subsystem || 'Subsystem unspecified')} · <a href="${esc(r.component_path)}">${esc(r.component_name)}</a> (${esc(r.componentMaker || 'Maker unknown')}). Configuration: ${esc(r.configuration_kind.replaceAll('_',' '))}. ${esc(r.limitations)} <a href="${esc(r.sources.find(s => /^https?:/.test(s.url)).url)}">Evidence</a></li>`).join('')}</ul>
<p><a href="/components/suppliers/">Explore component suppliers and their stated capabilities</a></p></details>
<p class="report-example"><strong>Example.</strong> A precision machining supplier could prototype robot joint housings. The report would identify the tolerances, inspection requirements and order volumes to confirm before investing in dedicated tooling.</p>
${diversificationCampaignLinks()}`;
}

export function plannerServiceBody() {
  return `<article class="svc-page">
<header class="svc-hero">
<div><p class="kicker">Planner · Private workspace for your deployment decisions</p><h1>Your research.<br>Your deployment plan.</h1>
<p class="lede">Make your own robotics decisions with the evidence and tools in one place. Work through the options yourself, or bring your agents into the process.</p>
<p>From the first task to supplier comparisons and a pilot: keep the requirements, sources, costs and next steps in a private case you can return to.</p>
<div class="svc-actions">${action('/app/#planner', 'Open your Planner')}${action('/deployments/', 'Explore Deployments, free', true)}</div>
<p class="svc-small">Already have access through a subscription or a delivered report? Open your Planner and sign in with the same email.</p></div>
<aside class="svc-price"><p class="kicker">How access works</p><ul><li>Complete Deployments data: free, no account</li><li>A private case with context, tasks and requirements: free with an account</li><li>The full planning workspace: existing Planner subscriptions and delivered integration diagnostics</li></ul><p class="svc-small">New subscriptions are not on sale. For a new project, the <a href="/robot-deployment-report/">Robot integration diagnostic</a> delivers a populated Planner for that case.</p><a href="#included">See what is included ↓</a></aside>
</header>
<nav class="svc-jump" aria-label="Planner page"><a href="#included">What you get</a><a href="#workflow">How you use it</a><a href="#industrial">For industrial plants</a><a href="#agents">For your agents</a><a href="#questions">Questions</a></nav>
<section id="included"><p class="kicker">Do the work with a better starting point</p><h2>Evidence to investigate. Tools to make it useful.</h2>
<div class="svc-grid"><div><span class="svc-number">01</span><h3>Research the real options</h3><p>Read complete deployment records, free: sites, tasks, integration, dates, source claims, reported metrics and open questions. Connect them to robots, integrators and the rest of the catalogue.</p><a href="/deployments/">Explore Deployments →</a></div>
<div><span class="svc-number">02</span><h3>Build your private plan</h3><p>Set out the task and requirements. Compare robot approaches and process changes, cost scenarios, responsibilities and milestones. Add authorised photos or short videos and review the observations.</p><a href="/deployment-planner/">See the Planner in action →</a></div>
<div><span class="svc-number">03</span><h3>Compare suppliers and agree tests</h3><p>Prepare a separate request for each supplier. Compare included and excluded scope, keep unknown prices visible, and link requirements to the tests and evidence they need.</p><p class="svc-small">Your team reviews requests before sharing them and records what each trial actually establishes.</p></div>
<div><span class="svc-number">04</span><h3>Keep the project moving</h3><p>Use list, board and timeline views. Record decisions and pilot results, export your plan and get contextual AI help with proposals you can review before applying.</p><p class="svc-small">Your inputs and assumptions remain visible as the plan changes.</p></div></div></section>
<p><a href="/deployments/#deal-model">Check buyer savings and provider break-even before negotiating a service fee</a></p><section id="workflow" class="svc-workflow"><div><p class="kicker">One case, from question to pilot</p><h2>Turn a possibility into something you can test.</h2><ol class="svc-steps"><li><b>Define the job.</b> Describe the process, its constraints and an accepted result.</li><li><b>Compare the approaches.</b> Bring together evidence, suppliers, costs and missing information.</li><li><b>Prepare the pilot.</b> Assign the work and agree what to measure, accept or stop.</li></ol><p><a href="/deployment-planner/#planner-example">Try the free fictional demo →</a></p><p><a href="/planner/box-transfer/">Compare box transfer routes in 3D →</a></p></div>
<div class="svc-example" aria-label="Fictional Planner example"><p class="kicker">Example case · fictional</p><h3>Machine tending</h3><dl><div><dt>Task</dt><dd>Load and unload one machine</dd></div><div><dt>Options to compare</dt><dd>Process change · industrial arm · cobot · humanoid</dd></div><div><dt>Requirement</dt><dd>Accepted output without damaged parts</dd></div><div><dt>Evidence gap</dt><dd>Gripper and cycle test needed</dd></div><div><dt>Next step</dt><dd>Agree a measured trial with the supplier</dd></div></dl><p class="svc-small">Illustrative planning example, not a deployment result.</p></div></section>
<section id="industrial"><p class="kicker">Industrial Diversification Planner</p><h2>Which robot parts could your plant make?</h2><p>For machining, plastics and other industrial plants. Describe what your plant can do, then keep one card per candidate part and see which one deserves the next test.</p>
<div class="svc-grid"><div><h3>Check the evidence</h3><p>Separate what you have made and measured from what you expect, and a named buyer from a market signal. Record competitors and open questions with their sources.</p></div><div><h3>Test the numbers</h3><p>Enter your own price, volume, costs and investment. See the margin, payback, capacity and the minimum price that would work. Missing data stay missing.</p></div><div><h3>Follow a 90-day plan</h3><p>Get dated actions from the gaps in each card, assign them, and issue a version you can print and compare later.</p></div></div>
<p>Plant data and cards are free with an account. Costs, priorities, the 90-day plan, versions and reports need an active Planner, as existing subscriptions provide. Results are scenarios on the data you enter, not a forecast of orders. In English and Spanish.</p>
<div class="svc-actions">${action('/app/#industrial', 'Open the Industrial Planner')}${action('/app/#industrial/example-machining', 'Try the machining example', true)}${action('/app/#industrial/example-plastics', 'Try the plastics example', true)}</div>
<p class="svc-small">Both example plants are fictional. If you want us to research your company instead, see the <a href="/industrial-diversification/">Industrial diversification report</a>, a separate service.</p></section>
<section id="planner-agent-packages"><h2>Download the AGENTE and PERSONA agents</h2><p>Plan the robot task with AGENTE and redesign the team’s work with PERSONA.</p><p><a href="/planner/agents/">View workflows and download the agents →</a></p></section>
<section id="agents"><p class="kicker">You and your agents</p><h2>Give your agents the same research foundation.</h2><div class="svc-grid two"><div><h3>Connect to the catalogue</h3><p>Use the API, remote MCP server or command-line tool without a key: the whole catalogue, including complete Deployments data, is free for your agents. A key from your account is only for the private projects and watchlists you grant it.</p><p>Fair use: ${USAGE_LIMITS.perMinute} requests a minute and ${USAGE_LIMITS.perDay.toLocaleString('en-GB')} a day per API key.</p><a href="/agents/">Connect an agent →</a></div><div><h3>Choose access to a private case</h3><p>Connect a supported agent to a specific project and choose its permissions separately. Review access to reading, draft editing, media transfer or a report request, and revoke it when needed.</p><a href="/agents/#planner">Private project permissions →</a></div></div></section>
<section id="questions" class="svc-faq"><h2>Questions</h2>${faq('What can I use for free?', 'The whole catalogue, including complete Deployments with every case and its history, on the web and for your agents. With an account you can also start a private case with context, tasks, requirements and evidence. The public demo shows the planning method.')}${faq('Can I still buy a subscription?', 'No. New subscriptions are not on sale. The full planning workspace stays available to existing subscribers and comes with a delivered integration diagnostic for its case.')}${faq('I already subscribe. What changes?', 'Your subscription keeps its contract, currency, Planner rights and renewal. Cancel renewal in your account at any time and retain access until the end of the paid year.')}${faq('Does it include a report prepared for my company?', 'A company-specific report is a separate one-off service. The integration diagnostic includes its populated Planner for that case. Existing report-based access is preserved. <a href="/reports/">See Reports</a>.')}${faq('Will the Planner validate a robot or its safety?', 'It helps organise evidence, assumptions, comparisons and tests. Measured performance, site safety and deployment approval require the appropriate work by your team and suppliers.')}</section>
<section class="svc-finish"><div><h2>Start with the task you want to improve.</h2><p>Give the decision a home, from your first question to the evidence behind the next step.</p></div><div class="svc-actions">${action('/app/#planner', 'Open your Planner')}${action('/robot-deployment-report/', 'Robot deployment report', true)}</div></section>
<aside class="svc-cross"><h3>Want us to prepare the analysis?</h3><p>Reports applies our research to your company and delivers a specific report. <a href="/reports/">Explore Reports →</a></p></aside>
</article>`;
}

// The diversification package (revision 3, draft) is priced in euros. Until EUR ordering opens (GATES in
// tools/diversification/offer.mjs) its cards send visitors to the package page, never to the USD checkout.
const deploymentActions = () => `<div class="svc-actions">${action(deploymentPaths.en, 'Robot deployment report')}<a class="svc-button secondary" href="${deploymentPaths.es}" lang="es" hreflang="es">Informe de despliegue de robots</a></div>`;
// Access decision of 22 Dec 2026: the two custom reports are sold only through their dedicated pages.
const diversificationCardAction = () => `${action(DV_PATHS.en, dvOrderable() ? 'Start your request' : 'See the package and ten case studies')}<p class="svc-small">The request form is in Spanish. A standalone sector report and an AI agent are under validation and are not included.</p>`;

export function reportsServiceBody({ samples, legacyHashes }) {
  const cards = REPORT_SERVICES.map(service => {
    const diagnostic = service.id === 'humanoid-adoption-assessment';
    const summary = diagnostic
      ? 'Decide where robots could improve your operations and what to test before committing to a deployment. Start with your real tasks, compare the options and get a pilot plan your team can use.'
      : service.summary;
    const details = diagnostic ? integrationDiagnosticDetails() : diversificationReportDetails();
    return `<article class="svc-report" id="report-${service.id}">
<p class="kicker">${diagnostic ? 'Robot deployment' : 'Industrial opportunity'}</p>
<h3>${esc(service.name)}</h3>
<p>${esc(summary)}</p>
<p class="svc-report-price">${diagnostic ? REPORT_PRICE.display : DV_PRICE.display.en} <span>${diagnostic ? 'plus VAT per company · bank transfer · no subscription required' : `per company · ${DV_PRICE.tax.en} · one-off · no subscription required`}</span></p>
<ul>${diagnostic ? '<li>Private PDF and populated Planner for the same project</li><li>Business, technical or mixed audience</li><li>Questionnaire by email, invoice on receipt of your answers</li>' : '<li>Personalised report</li><li>Sector analysis within your report and a 90-day plan</li><li>Questionnaire by email, invoice on receipt of your answers</li>'}</ul>
<p>${diagnostic ? 'We deliver within 7 days of receiving your completed questionnaire.' : esc(DV_DELIVERY.en)}</p>
${diagnostic ? deploymentActions() + '<p class="svc-small">Before accepting an order, we confirm the recipient’s right to access the editable, populated Planner project and the email they will use. CAD and digital twin prototypes are optional and outside the quoted scope. <a href="/contact/">Contact us to discuss your case.</a></p>' : ''}
<details class="svc-report-details" open><summary>${diagnostic ? diagnosticCoverage : diversificationCoverage}</summary>${details}</details>
${diagnostic ? campaignLinks() : diversificationCardAction()}
</article>`;
  }).join('');
  return `<article class="svc-page">
<header class="svc-hero"><div><p class="kicker">Reports · Research prepared for your company</p><h1>Your question.<br>Our analysis.</h1><p class="lede">Tell us what your company needs to decide. We research the options, check the sources and turn the findings into a report with practical next steps.</p><p>You provide the context. We prepare the analysis, with the evidence, assumptions and gaps made clear.</p><div class="svc-actions">${action('#report-options', 'Choose your report')}${action('/app/#reports', 'Open your reports', true)}</div><p class="svc-small">Already ordered? Sign in to view your delivery.</p>${campaignLinks()}</div><aside class="svc-price"><p class="kicker">Company reports</p><p class="svc-amount">${REPORT_PRICE.display}</p><p>Plus VAT per company · robot deployment report · bank transfer</p><p><b>${DV_PRICE.display.en}</b> · industrial diversification package, per company, ${DV_PRICE.tax.en}</p><ul><li>Company-specific scope</li><li>Source-linked conclusions</li><li>Actions and questions to validate</li></ul><p class="svc-small">No subscription required. Read the scope and payment conditions for the report you choose before ordering.</p><a href="#process">How the service works ↓</a></aside></header>
<nav class="svc-jump" aria-label="Reports page"><a href="#report-options">Choose a report</a><a href="#deliverables">What you receive</a><a href="#process">How it works</a><a href="#report-questions">Questions</a></nav>
<section id="report-options"><p class="kicker">Two company decisions</p><h2>What would you like us to investigate?</h2><div class="svc-grid two">${cards}</div></section>
<section id="deliverables"><p class="kicker">A decision you can work with</p><h2>Understand the options and the next step.</h2><div class="svc-grid"><div><h3>A company-specific answer</h3><p>Research shaped around your tasks, capabilities, constraints and the decision agreed in your brief.</p></div><div><h3>Evidence and its limits</h3><p>Sources behind the conclusions, alternatives worth considering and explicit gaps where information is missing.</p></div><div><h3>A practical way forward</h3><p>Priorities, preparation, responsibilities and what to validate before committing to a deployment or new industrial activity.</p></div><div><h3>A private delivery</h3><p>A PDF you can share with your team. The integration diagnostic also delivers a populated Planner so you can continue the project.</p></div></div>${samples}</section>
<section id="process"><p class="kicker">From your brief to the report</p><h2>Provide the context. We do the research.</h2><ol class="svc-steps"><li><b>Choose a report.</b> Your initial enquiry carries no charge and does not start the delivery period. We clarify any special tax arrangements by email and send you a questionnaire.</li><li><b>Complete the questionnaire.</b> Describe your operations and the decision you need to make. Return your answers by email.</li><li><b>Make a single bank transfer.</b> When we receive the completed questionnaire, we start work and invoice you for EUR 1,000 plus VAT per company.</li><li><b>Receive your analysis.</b> We deliver within 7 days of receiving your completed questionnaire. The deployment report includes a populated Planner.</li></ol><p class="svc-small">The integration diagnostic uses AI for the assessment, research, report and source checks. No subscription required.</p></section>
<section id="report-questions" class="svc-faq"><h2>Before you order</h2>${faq('Do I need a subscription?', 'No. Reports are separate one-off purchases, and the catalogue, including complete Deployments, is free. The integration diagnostic includes its populated Planner for the delivered case.')}${faq('Can I see an example?', 'The fictional palletising samples above show business and technical versions of the same case. They illustrate the deliverable rather than promising the same outcome for another company.')}${faq('Does the report include buying or installing a robot?', 'The report supports the decision and planning work. Equipment, integration, site work, trials and deployment are separate activities to agree with suppliers and your team.')}${faq('How do I return to a request or a delivery?', 'Use <a href="/app/#reports">Open your reports</a> and sign in with the email used for your request. Your integration report and its populated Planner remain connected to the same case.')}</section>
<section class="svc-finish"><div><h2>Bring us the decision you need to make.</h2><p>Choose your report and request the questionnaire by email.</p></div><div class="svc-actions">${action('#report-options', 'Choose your report')}${action('/app/#reports', 'Open your reports', true)}</div></section>
<aside class="svc-cross"><h3>Prefer to do the research yourself?</h3><p>The whole catalogue, including complete <a href="/deployments/">Deployments</a>, is free, and the <a href="/planner/">Planner</a> keeps a private case for your project. For public publications and findings, visit <a href="/research/">Research</a>.</p></aside>
</article>
<script id="research-legacy-hashes" type="application/json">${JSON.stringify(legacyHashes).replace(/</g, '\\u003c')}</script>`;
}
