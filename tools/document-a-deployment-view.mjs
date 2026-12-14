// Public documentation service approved by Javier, 14 December 2026.
// Original public-source example only. No workbook export, catalogue mutation, payment or form integration.
export const DOCUMENT_DEPLOYMENT_PATH = '/deployments/document-a-deployment/';
export const DOCUMENT_DEPLOYMENT_EXAMPLE_PATH = `${DOCUMENT_DEPLOYMENT_PATH}example/`;
export const DOCUMENT_DEPLOYMENT_PATHS = [DOCUMENT_DEPLOYMENT_PATH, DOCUMENT_DEPLOYMENT_EXAMPLE_PATH];

export function renderDocumentDeploymentEntry() {
  return `<aside class="service" id="document-a-deployment" aria-labelledby="document-deployment-entry-title">
<p class="kicker">For manufacturers and integrators</p><h3 id="document-deployment-entry-title">Give your next customer a deployment case they can examine.</h3>
<p>Document one installation, site and task, with the evidence, human involvement and remaining gaps. A paid research and documentation pilot; editorial and catalogue decisions are separate.</p>
<p><a href="${DOCUMENT_DEPLOYMENT_PATH}">Document a deployment →</a></p></aside>`;
}

const offerBody = `
 <section class="hero" aria-labelledby="offer-title">
  <div>
   <p class="kicker">Document a deployment · Research and documentation</p>
   <h1 id="offer-title">Make your deployment evidence useful to the next buyer.</h1>
   <p class="lede">Give your next customer a deployment case they can take to their buying committee.</p>
   <p class="intro">For manufacturers and integrators with a demonstrable installation. We research and check the evidence, then document one site and task: what ran, under which conditions, and what remains unknown.</p>
   <div class="actions"><a class="button" href="#prepare">Document a deployment</a><a class="button secondary" href="/deployments/document-a-deployment/example/">View the public example</a></div>
   <p class="small">Start by reviewing the example and preparing the case outline below. A fixed quote follows a scope and evidence review.</p>
  </div>
  <aside class="file" aria-labelledby="file-title">
   <p class="label">A case a buyer can examine</p>
   <h2 id="file-title">From installation<br>to a decision brief.</h2>
   <div class="row"><span>Scope</span><span>One operator, site and task</span></div>
   <div class="row"><span>Setup</span><span>Robot, software and dependencies</span></div>
   <div class="row"><span>Operation</span><span>Phase and human involvement</span></div>
   <div class="row"><span>Results</span><span>Metric, denominator and conditions</span></div>
   <div class="row"><span>Evidence</span><span>Who reports each claim, and when</span></div>
   <div class="row"><span>Gaps</span><span>Visible “not reported” fields</span></div>
   <p class="file-footer">An executive case sheet and a structured evidence record. Built for a factual review with the people responsible for the installation.</p>
  </aside>
 </section>
 <div class="scope-strip" aria-label="Pilot scope"><div><b>01</b><span>deployment case</span></div><div><b>01</b><span>site and task</span></div><div><b>02</b><span>deliverables</span></div></div>
 <section aria-labelledby="receive-title">
  <p class="section-label">What you receive</p>
  <h2 class="section-head" id="receive-title">A useful brief, with evidence behind it.</h2>
  <div class="two">
   <article class="card"><p class="label">01 · Executive case sheet</p><h3>For the buying committee</h3><p>A concise account of the application, configuration, reported phase and results. Human work and unanswered questions stay visible, so the next customer can judge what is relevant to their own site.</p></article>
   <article class="card"><p class="label">02 · Structured evidence record</p><h3>For technical scrutiny</h3><p>A small JSON record with source references, claimants, dates, measurement conditions and material permissions. The core terms stay consistent: operator, robot, task, phase and source.</p></article>
  </div>
 </section>
 <section id="process" aria-labelledby="process-title">
  <p class="section-label">The manual pilot</p>
  <h2 class="section-head" id="process-title">Agree the scope. Check the case. Deliver.</h2>
  <div class="steps">
   <div class="step"><p class="label">01 · Scope</p><h3>Choose a bounded case</h3><p>Identify the operator, installation, task and intended buyer. Confirm which evidence can be examined and what can be shared.</p></div>
   <div class="step"><p class="label">02 · Research</p><h3>Trace each claim</h3><p>Review the available records and clarify the configuration, measurement basis and human involvement with the integrator and operator.</p></div>
   <div class="step"><p class="label">03 · Delivery</p><h3>Review facts together</h3><p>One consolidated factual review, then the case sheet and evidence record. Unresolved claims retain their attribution or remain unknown.</p></div>
  </div>
 </section>
 <section class="boundary" aria-labelledby="boundary-title"><h2 id="boundary-title">Commercial documentation. Separate editorial decisions.</h2><p>The fee covers research, verification against the agreed evidence, and documentation. Catalogue inclusion and editorial coverage follow a separate assessment. The service includes no purchased listing, ranking, endorsement, certification or promise of publication.</p></section>
 <section class="prepare" id="prepare" aria-labelledby="prepare-title">
  <p class="label">Next step · Prepare locally</p>
  <h2 id="prepare-title">Is there a case we can document?</h2>
  <p>Review the <a href="/deployments/document-a-deployment/example/">LOXXESS Bor example</a>, then prepare these points for a scoping conversation:</p>
  <ol>
   <li><strong>The case:</strong> operator, site, task, robot configuration and reported phase.</li>
   <li><strong>The evidence:</strong> a public reference or records you are authorised to share, with dates and measurement conditions.</li>
   <li><strong>The review:</strong> who can confirm technical facts and who can authorise use of names, statements and materials.</li>
   <li><strong>The use:</strong> intended audience, language, confidentiality and timing.</li>
  </ol>
  <p class="actions"><a class="button" href="/contact/">Discuss a deployment case</a></p>
  <p class="small">Mention “Document a deployment” in your enquiry. Start with a short description; we will agree evidence access, scope and a fixed quote.</p>
  <p class="small"><a href="/deployments/document-a-deployment/preparation.txt" download>Download the preparation outline</a>. Preparation stays with you until you choose to contact us.</p>
 </section>
<p class="small">The LOXXESS example uses public evidence. LOXXESS is not a customer of this service.</p>`;

const exampleBody = `
 <div class="case-head">
  <p class="label">Executive case sheet · Logistics</p>
  <h1>LOXXESS Bor<br>A palletising pilot, with a clear evidence boundary.</h1>
  <p class="lede">LOXXESS reports that the UBTECH Cruzr S2 stacks filled small load carriers at Bor, Czechia. A separate PUDU MP2000 supplies empty pallets and moves loaded pallets to dispatch.</p>
  <p class="case-meta">Phase: pilot, reported 8 December 2026 · Source checked: 14 December 2026</p>
 </div>
 <p class="case-notice"><strong>Public example, not a commissioned case.</strong> LOXXESS is not a customer of this service. No operator interview, site visit or independent performance test was conducted.</p>
 <div class="case-grid">
  <section class="case-panel" aria-labelledby="configuration-title">
   <h2 id="configuration-title">The reported configuration</h2>
   <dl class="fact-list">
    <dt>Operator / site</dt><dd>LOXXESS · Bor, Czechia. Exact facility: not reported.</dd>
    <dt>Task / flow</dt><dd>Filled containers: transfer station → pallet. Empty and full pallet transport is assigned to the MP2000.</dd>
    <dt>Equipment</dt><dd>Cruzr S2 for stacking; MP2000 for pallet transport. Software versions, interfaces and fleet size: not reported.</dd>
    <dt>Phase / dates</dt><dd>Testing had begun by the announcement. Exact start, duration and subsequent operating status: not reported.</dd>
    <dt>Claimant</dt><dd>LOXXESS, the customer/operator. Source confirmation establishes attribution, not measured performance.</dd>
    <dt>Integrator</dt><dd>Not reported.</dd>
    <dt>Human work</dt><dd>Supervision, teleoperation, recovery and intervention frequency: not reported.</dd>
   </dl>
  </section>
  <section class="case-panel" aria-labelledby="results-title">
   <h2 id="results-title">Results and measurement gaps</h2>
   <p class="basis">No measured result is established by this brief. The denominator and conditions must travel with any future number.</p>
   <dl class="metric-list">
    <dt>Throughput</dt><dd><span class="nr">Not reported</span><br>Need: accepted containers per elapsed operating hour; observation window and stoppages.</dd>
    <dt>Task success</dt><dd><span class="nr">Not reported</span><br>Need: accepted completions / all eligible attempts; inclusion rules and sample period.</dd>
    <dt>Human intervention / autonomy</dt><dd><span class="nr">Not reported</span><br>Need: interventions / attempts or operating hours, with supervision and remote operation identified. AMR descriptions do not establish end-to-end autonomy.</dd>
    <dt>Availability / economics</dt><dd><span class="nr">Not reported</span><br>Need: available / scheduled time; comparable cost and accepted output from the same period.</dd>
   </dl>
  </section>
 </div>
 <section class="case-panel case-wide" aria-labelledby="decision-title"><h2 id="decision-title">What a buyer can take from this</h2><p>The source supports a dated pilot and an allocation of tasks. A capacity, staffing or investment decision still needs an agreed operating window, attempt and intervention logs, failure categories and costs. Product specifications cannot fill those gaps.</p></section>
 <section class="case-panel case-wide" aria-labelledby="permissions-title"><h2 id="permissions-title">Attribution and material permissions</h2><p>Only public-source paraphrases and the Why Humanoid? brand are used. No LOXXESS, UBTECH or PUDU photographs, videos or logos are reproduced. Permission for commissioned case publication, quotations and third-party media has not been requested or established. Public availability is not a reuse licence.</p></section>
 <section class="case-panel case-wide" id="sources" aria-labelledby="sources-title">
  <h2 id="sources-title">Sources and existing case</h2>
  <ol class="source-list">
   <li><a href="https://www.loxxess.com/en/press-releases/loxxess-is-testing-humanoid-robotics-for-palletizing-tasks/" rel="noreferrer">LOXXESS operator announcement, 8 December 2026</a>. Opening description and sections “What Humanoid Robots Do at LOXXESS” and “What AMR Does at LOXXESS”.</li>
   <li><a href="https://whyhumanoid.com/deployments/ubtech-cruzr-s2-loxxess-bor-2026/" rel="noreferrer">Existing Why Humanoid? deployment case</a>. One case with two evidence records. This sample references the operator record; it creates no new catalogue entry.</li>
  </ol>
 </section>
 <div class="sample-links"><a href="/deployments/document-a-deployment/example/evidence.json" download>Download structured record (JSON)</a><a href="/deployments/document-a-deployment/#prepare">Prepare your own case</a><a href="#sources">Sources and evidence boundary</a></div>`;

export const publicDeploymentDocumentationExample = {
  "documentType": "public_source_deployment_example",
  "schemaVersion": 1,
  "preparedOn": "2026-12-14",
  "commissionedCase": false,
  "operatorIsServiceCustomer": false,
  "existingCaseUrl": "https://whyhumanoid.com/deployments/ubtech-cruzr-s2-loxxess-bor-2026/",
  "operator": "LOXXESS",
  "site": {
    "city": "Bor",
    "country": "Czechia",
    "exactFacility": null
  },
  "phase": {
    "value": "pilot",
    "asReportedOn": "2026-12-08",
    "exactStart": null,
    "duration": null,
    "subsequentStatus": null
  },
  "configuration": [
    {
      "maker": "UBTECH",
      "model": "Cruzr S2",
      "role": "Stack filled small load carriers on pallets."
    },
    {
      "maker": "PUDU",
      "model": "MP2000",
      "role": "Supply empty pallets and transport loaded pallets."
    }
  ],
  "configurationGaps": {
    "softwareVersions": null,
    "interfaces": null,
    "fleetSize": null,
    "integrator": null
  },
  "humanWork": {
    "supervision": null,
    "teleoperation": null,
    "recovery": null,
    "interventionFrequency": null
  },
  "endToEndAutonomy": {
    "state": "not_reported",
    "value": null
  },
  "measurements": [
    {
      "name": "throughput",
      "state": "not_reported",
      "value": null,
      "unit": null,
      "numerator": null,
      "denominator": null,
      "period": null
    },
    {
      "name": "task_success",
      "state": "not_reported",
      "value": null,
      "unit": null,
      "numerator": null,
      "denominator": null,
      "period": null
    },
    {
      "name": "intervention_rate",
      "state": "not_reported",
      "value": null,
      "unit": null,
      "numerator": null,
      "denominator": null,
      "period": null
    },
    {
      "name": "availability",
      "state": "not_reported",
      "value": null,
      "unit": null,
      "numerator": null,
      "denominator": null,
      "period": null
    },
    {
      "name": "cost_per_accepted_unit",
      "state": "not_reported",
      "value": null,
      "unit": null,
      "numerator": null,
      "denominator": null,
      "period": null
    }
  ],
  "source": {
    "publisher": "LOXXESS",
    "role": "customer/operator",
    "type": "operator announcement",
    "publishedOn": "2026-12-08",
    "checkedOn": "2026-12-14",
    "url": "https://www.loxxess.com/en/press-releases/loxxess-is-testing-humanoid-robotics-for-palletizing-tasks/",
    "locator": "Opening workflow; What Humanoid Robots Do at LOXXESS; What AMR Does at LOXXESS"
  },
  "review": {
    "basis": "public source check",
    "operatorInterview": false,
    "siteVisit": false,
    "independentPerformanceTest": false
  },
  "permissions": {
    "commissionedCaseRelease": "not_requested",
    "operatorFactualReview": "not_conducted",
    "thirdPartyMediaPermission": "not_established",
    "thirdPartyMediaReproduced": false,
    "thirdPartyLogosReproduced": false
  },
  "missingValueConvention": "null means not reported in the reviewed source; never zero. No measurement is inferred from a product specification.",
  "scope": "Original public-source example, not a catalogue export, new deployment entry, certification or promise of publication."
};

const preparation = `PREPARE A DEPLOYMENT CASE

Research and documentation pilot · 14 December 2026

Prepare this outline locally for a scoping conversation. Start with a short case description via https://whyhumanoid.com/contact/ and mention “Document a deployment”. Agree evidence access before sharing detailed records.

1. **Case:** operator, country/site, one task, robot/model/configuration and phase. Identify a demonstrable installation rather than a future product offer.
2. **Evidence:** public references or records you are authorised to share; source, date, observation period and conditions for each claim. For a metric, retain the numerator, denominator, unit, exclusions and human interventions.
3. **Review and rights:** identify the technical reviewer and the role authorised to confirm operator statements and approve use of names, quotations and materials. Permission is agreed separately for each asset and intended use.
4. **Purpose:** next buyer/audience, language, confidentiality, target date and intended distribution. Publication on Why Humanoid? is not included.

Proposed scope: one case, one site, one task; an executive case sheet and a structured evidence record; one consolidated factual review. Scope, evidence access, effort, price and delivery date must be agreed before work starts.

The fee is for research, verification against the agreed evidence and documentation. Listing, ranking, recommendation, certification and editorial coverage cannot be purchased through this service.

Offer: https://whyhumanoid.com/deployments/document-a-deployment/
Example: https://whyhumanoid.com/deployments/document-a-deployment/example/
`;

export function documentDeploymentFiles({ page, crumbs, assetVersion }) {
  const head = `<link rel="stylesheet" href="/assets/document-a-deployment.css?v=${assetVersion('assets/document-a-deployment.css')}">
`;
  return new Map([
    [`${DOCUMENT_DEPLOYMENT_PATH.slice(1)}index.html`, page({
      title: 'Document a deployment: an evidence-based case for your next buyer · Why Humanoid?',
      description: 'For manufacturers and integrators with a demonstrable installation. One site and task, an executive case sheet and a structured evidence record. Scope and quote agreed first.',
      path: DOCUMENT_DEPLOYMENT_PATH, section: 'deployments', head,
      body: `${crumbs([['/', 'Why Humanoid?'], ['/deployments/', 'Deployments'], [null, 'Document a deployment']])}<article class="doc-service">${offerBody}</article>`,
    })],
    [`${DOCUMENT_DEPLOYMENT_EXAMPLE_PATH.slice(1)}index.html`, page({
      title: 'LOXXESS Bor: public-source deployment documentation example · Why Humanoid?',
      description: 'An example case sheet for the reported Cruzr S2 and MP2000 pilot at LOXXESS Bor. Sources, roles, measurement gaps and permissions. Not a commissioned case.',
      path: DOCUMENT_DEPLOYMENT_EXAMPLE_PATH, type: 'article', section: 'deployments', head,
      body: `${crumbs([['/', 'Why Humanoid?'], ['/deployments/', 'Deployments'], [DOCUMENT_DEPLOYMENT_PATH, 'Document a deployment'], [null, 'Public example']])}<article class="doc-service">${exampleBody}</article>`,
    })],
    [`${DOCUMENT_DEPLOYMENT_EXAMPLE_PATH.slice(1)}evidence.json`, `${JSON.stringify(publicDeploymentDocumentationExample, null, 2)}
`],
    [`${DOCUMENT_DEPLOYMENT_PATH.slice(1)}preparation.txt`, preparation],
  ]);
}
