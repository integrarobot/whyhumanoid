import E from '../../assets/economics-core.js';
import { AGENTE_STEPS, AGENTE_URL } from '../../server/src/planner/agente-method.js';
import { esc } from '../editorial-view.mjs';
import { DEMO_PATH, demoCosts, palletisingDemo } from '../planner-demo.mjs';

const { scope: { answers }, content } = palletisingDemo;
const { scenario } = content.economics;
const { task, baseline } = scenario;
const [manual, purchase, service] = scenario.scenarios;
const [workflowOption, purchaseOption, serviceOption] = content.alternatives;
const { pilot } = content;
const demand = task.demand.value;
const horizon = task.horizon_years.value;
const rate = baseline.labour_rate.value;
const cost = demoCosts();
const number = (value) => value.toLocaleString('en-US', { maximumFractionDigits: 2 });
function money(value, fraction = 0) {
  if (!Number.isFinite(value)) throw new Error('The palletising report needs a numerical cost for this item');
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: scenario.currency, minimumFractionDigits: fraction, maximumFractionDigits: fraction,
  }).format(value);
}
const costUnit = (value) => money(value, 2);
const total = (fields) => fields.reduce((sum, field) => sum + field.value, 0);
const boughtInitial = total([purchase.purchase.equipment, purchase.purchase.setup, purchase.purchase.other_initial]);
const supported = purchase.capacity.hours.value * purchase.capacity.accepted_per_hour.value;
const purchasedUpkeep = total(Object.values(purchase.operation));
const managedSiteCosts = total(Object.values(service.operation));
const managedTermFee = service.raas.annual_fees.value;
const operations = (option) => total(Object.values(option.operation));
const assumedHours = (option) => option.support.hours_per_unit.value;

export const DEMO_URL = 'https://whyhumanoid.com' + DEMO_PATH;
export { AGENTE_URL };
const para = (...texts) => texts.map((value) => `<p>${esc(value)}</p>`).join('');
const head = (text) => `<h2>${esc(text)}</h2>`;
const callout = (label, text) => `<aside class="callout"><strong>${esc(label)}</strong><p>${esc(text)}</p></aside>`;
const stats = (items) => `<dl class="stats">${items.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
const list = (items) => `<ul class="check-list">${items.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>`;
const rows = (items) => items.map((item) => `<tr><th scope="row">${esc(item[0])}</th>${item.slice(1).map((text) => `<td>${esc(text)}</td>`).join('')}</tr>`).join('');
const table = (labels, data, widths) => `<table><colgroup>${widths.map((width) => `<col style="width:${width}%">`).join('')}</colgroup><thead><tr>${labels.map((label) => `<th scope="col">${esc(label)}</th>`).join('')}</tr></thead><tbody>${rows(data)}</tbody></table>`;
const chapter = (title, group, lead, html) => ({ title, group, lead, html });
const compareBars = () => `<figure class="comparison"><figcaption>Estimated total cost per accepted pallet</figcaption><ol>${cost.map(({ label, cost: value }, i) =>
  `<li><span>${esc(label)}</span><div aria-hidden="true" class="bar-track"><i style="width:${(value / 7 * 100).toFixed(2)}%" class="${i === 0 ? 'baseline' : i === 1 ? 'trial' : 'option'}"></i></div><b>${costUnit(value)}</b></li>`
).join('')}</ol><small>USD per accepted pallet · zero-based scale to USD 7.00 · illustrative inputs</small></figure>`;

function sensitivity(demandTarget, extraServiceHours = 0) {
  const assumptions = structuredClone(scenario);
  assumptions.task.demand.value = demandTarget;
  assumptions.scenarios[2].support.hours_per_unit.value += extraServiceHours;
  const { ok, results, errors } = E.computeAll(assumptions);
  if (!ok) throw new Error(errors.join('; '));
  const options = results.map((item) => item.outputs.total_cost_per_accepted_task.value);
  const uncovered = results[0].outputs.demand_served_by_baseline.value;
  return { options, uncovered };
}

const review = [
  chapter('The decision we recommend', 'Decision', 'Run the workflow trial before committing to a cell or a service contract.',
    para(content.summary, content.recommendation_rationale) +
    stats([['Current process', costUnit(cost[0].cost)], ['Workflow change', costUnit(cost[1].cost)], ['Purchase', costUnit(cost[2].cost)], ['Managed service', costUnit(cost[3].cost)]]) +
    table(['Decision now', 'Reason', 'What could change it'], [
      ['Start a limited trial', 'A staging and changeover change uses the site’s existing equipment and team.', 'The trial fails the throughput or quality gate across the carton mix.'],
      ['Invite comparable offers later', 'Equipment and service quotes cover different work and share different risks.', 'Both offers cover the same site, scope, throughput, support and acceptance terms.'],
      ['Defer purchase approval', 'The comparison uses illustrative cost and capacity.', 'Measured performance and validated commercial inputs support a decision with an accountable owner.'],
    ], [26,35,39]) +
    callout('Decision owner', 'Operations and quality review the trial. A commitment to equipment or recurring service follows a separate decision on safety, evidence and budget.')),

  chapter('What the case covers', 'Context', 'One packing line, two carton sizes and the handoff of a correctly accepted pallet.',
    para(answers.decision, answers.rules_and_exceptions, 'The same case defines the unit of work, records the constraints and carries the assumptions into the economics. The evidence below shows what a real site needs to collect before it can rely on the estimates.') +
    table(['Item', 'Working basis', 'To verify on site'], [
      ['Demand', `${number(demand)} accepted pallets per year.`, 'Reconcile the quantity to shift logs, peak periods and the actual mix.'],
      ['Labour', `${number(baseline.hours_per_unit.value)} hours per accepted pallet at ${money(rate)} per loaded hour.`, 'Time each task and rework. Count operator minutes when two people work together.'],
      ['Physical task', 'Two carton sizes, 5 to 18 kg in the fictional intake.', 'Confirm dimensions, weights, firmness, closures and the full range of pallet patterns.'],
      ['Readiness', 'An existing manual workflow and an identifiable quality check.', 'Measure access, separation, floor constraints, changeovers and how rework is routed.'],
    ], [24,37,39]) +
    callout('Evidence status', 'This is a fictional case. Inputs are illustrative, pilot thresholds are proposals and a real purchase requires a site-specific assessment and supplier scope.')),

  chapter('The task and the handoffs', 'Context', 'Follow the cartons from the end of the line to the point where a pallet is accepted.',
    para(answers.tasks[0], 'Measure the full handling cycle from the first transfer into the work area to the release check. When a changeover interrupts flow, keep the downtime inside the observation window so the baseline and the trial use the same boundary.') +
    table(['Step', 'What has to happen', 'Exceptions to record'], [
      ['Receive', 'Confirm carton type and condition at the handoff from the line.', 'Damaged cases, mislabelled cartons and temporary accumulation.'],
      ['Stage', 'Keep the right cartons within reach and separate mixed-size batches.', 'Cartons crossing marked positions, awkward reaches and restart delays.'],
      ['Stack', 'Place cartons to the agreed pattern. Keep alignment and label visibility.', 'Crushed cases, incomplete patterns and rework after a misplacement.'],
      ['Inspect and release', 'Check count, stability, footprint, labels and condition.', 'Rejected pallets, mixed orders and wait time at handover.'],
      ['Reset', 'Exchange the pallet and prepare the next cycle or changeover.', 'Missing pallets, jam recovery, access blocked and product changes.'],
    ], [23,39,38]) +
    callout('What counts as accepted', task.acceptance)),

  chapter('Photos, videos and work records', 'Context', 'Collect enough evidence to see the normal flow and the situations most likely to break it.',
    para('A wide photo shows how the station connects to upstream and downstream work. Short clips show where people reach, reposition a carton or intervene during a changeover. Record the date, carton type and what the clip covers so an observation can be checked against the baseline. Use authorised media and avoid identifiable people or confidential details.') +
    table(['Evidence to collect', 'What it should show', 'Decision it informs'], [
      ['Wide station photo', 'Conveyor, pallet access, traffic routes, staging and adjoining equipment.', 'Where a cell could fit and where people must still be able to work.'],
      ['Carton and pallet photos', 'Both carton sizes, the labels and a correctly completed stack. Include a measurement reference where authorised.', 'Tooling needs and the acceptance check for both formats.'],
      ['Normal-cycle clip', 'The complete sequence from a carton handoff to a released pallet.', 'Handling steps, cycle boundaries and time that the comparison must include.'],
      ['Changeover clip', 'Product or size change, pallet exchange and the restart.', 'How often stoppages occur and whether staging work can remove them.'],
      ['Exception log', 'A timestamp, category, recovery time and who intervened.', 'The operating burden and the test conditions a provider must cover.'],
    ], [24,40,36]) +
    para(content.visual_findings, 'Link each finding to a clip or record. Estimates based on a brief sample stay provisional until the site verifies them over the proposed baseline shifts.')),

  chapter('Requirements and acceptance', 'Design', 'Keep the same quality and evidence rules for manual improvements, ownership and managed service.',
    table(['Requirement', 'Acceptance or evidence', 'Review owner'], [
      ['Stable and complete pallet', task.acceptance, 'Quality lead'],
      ['Throughput', 'Provisional target of eight accepted pallets per scheduled hour, demonstrated across both carton sizes.', 'Operations lead'],
      ['Quality performance', 'Compare rework and rejected pallets with the measured baseline and investigate differences by carton size.', 'Quality lead'],
      ['Access and work safety', 'Review access, handoffs, guarding and recovery arrangements with the site before testing a change.', 'Site safety lead'],
      ['Changeover and continuity', 'Record changeover time, planned stoppages and interventions during the test.', 'Shift lead'],
      ['Evidence traceability', 'Keep each observation tied to a shift, carton size, option and source.', 'Pilot owner'],
    ], [29,49,22]) +
    para('Use the same denominator throughout. A rejected or unfinished pallet stays in the work log and outside the accepted output count. Time spent making it and correcting it remains in the total.') +
    callout('Open requirement', content.requirements[0].validation_questions)),

  chapter('Compare the three options', 'Options', 'Start with total cost per accepted pallet. Then compare who carries the operational risks.',
    compareBars() +
    table(['Option', 'What it buys', 'What to verify'], [
      ['Improve the workflow', 'A low-commitment trial and useful baseline data for later choices.', 'How much labour time improves while both carton sizes meet the quality rules.'],
      ['Buy a palletising cell', 'An owned setup that the site can configure for its process.', 'Delivered setup cost, maintainability and the real rate through changeovers.'],
      ['Use a managed service', 'A recurring service with a defined operating and support scope.', 'Covered shifts, interventions, response times, extra charges and exit terms.'],
    ], [27,35,38]) +
    para('The estimated spread is small enough that modest differences in support time or site costs can change the order. Treat readiness and quality as gates, then compare costs on the same accepted work.')),

  chapter('Option A · Improve the workflow', 'Options', 'Trial marked staging positions and a consistent changeover routine on the current line.',
    para(workflowOption.proposal, workflowOption.setup_scope, workflowOption.operating_scope) +
    stats([['Initial investment in the model', money(0)], ['Annual materials and refreshers', money(operations(manual))], ['Estimated cost per accepted pallet', costUnit(cost[1].cost)]]) +
    table(['Change', 'Test', 'Evidence to keep'], [
      ['Separate carton staging', 'Time movement to and from each marked position on both sizes.', 'Operator minutes per accepted pallet, paired with the carton mix and shift.'],
      ['Standardise the changeover', 'Use a consistent sequence for the next run and time the restart.', 'Stoppage duration, missing inputs and extra handling.'],
      ['Record quality at release', 'Apply the same check as the current process.', 'Accepted, reworked and rejected counts with the main reason for each exception.'],
    ], [28,39,33]) +
    para(workflowOption.responsibility) +
    callout('Gate to keep the change', 'Repeat the improvement across normal shifts and both carton sizes, with a stable quality result and a practical handoff to the shift team.')),

  chapter('Option B · Buy a palletising cell', 'Options', 'The equipment price is one line in the purchase case. Installation, acceptance and operation have owners and costs of their own.',
    para(purchaseOption.proposal, purchaseOption.responsibility, purchaseOption.proof_needed) +
    table(['Illustrative starting cost', 'Amount', 'Scope to confirm'], [
      ['Palletising equipment', money(purchase.purchase.equipment.value), 'Arm, tooling configuration, controls and what the supplier price includes.'],
      ['Integration and commissioning', money(purchase.purchase.setup.value), 'Guarding, commissioning and integration scope at the nominated site.'],
      ['Site and training work', money(purchase.purchase.other_initial.value), 'Site preparation, shift training and the required acceptance work.'],
      ['Total initial modelled cost', money(boughtInitial), 'Document who pays for changes once the site and tooling needs are clear.'],
      ['Annual operation before internal labour', money(purchasedUpkeep), 'Software, scheduled maintenance and energy.'],
    ], [43,17,40]) +
    para(`The model estimates ${costUnit(cost[2].cost)} per accepted pallet over ${horizon} years. At ${number(assumedHours(purchase) * 60)} assumed internal labour minutes per accepted pallet, the annual workload still includes supervision and interventions.`) +
    callout('Before a commitment', 'Validate gripping, a stable stack and recovery with both carton sizes. Ask for the same acceptance test to be written into the offer.')),

  chapter('Option C · Use a managed service', 'Options', 'Evaluate which tasks and risks the monthly fee covers, and price the work the site still has to do.',
    para(serviceOption.proposal, serviceOption.responsibility) +
    stats([['Illustrative monthly fee', money(serviceOption.quote_amount)], ['Onboarding at the site', money(service.raas.setup_fee.value)], ['Estimated cost per accepted pallet', costUnit(cost[3].cost)]]) +
    table(['Contract question', 'What the case needs'], [
      ['Volume and coverage', 'Which shifts, volumes, carton sizes and changeovers are covered? How are exceptions billed?'],
      ['Availability and response', 'Who monitors interruptions, how are they recorded, and when does the provider have to respond?'],
      ['Work left at the site', 'Who handles site access, handoffs, guarding sign-off, replacements and routine recovery?'],
      ['Onboarding and exit', 'Which site changes are included, and who owns reinstatement, access and exports when the agreement ends?'],
      ['Commercial comparison', 'List recurring fees, the minimum term, overage, exit costs and the parts the site supplies.'],
    ], [35,65]) +
    para(`The sample models ${money(managedTermFee)} per year in fees, ${money(managedSiteCosts)} per year in site operating costs and ${number(assumedHours(service) * 60)} internal labour minutes per accepted pallet. A provider offer should identify these obligations explicitly.`)),

  chapter('Economics of the deployed task', 'Economics', 'Compare the same accepted work over three years and include the costs around the equipment.',
    para(`The model compares ${number(demand)} accepted pallets per year at the same quality. The site values internal labour at ${money(rate)} per hour. Allocation spreads initial costs over ${horizon} years for this comparison. The table shows annual allocated cost in USD.`) +
    table(['Scenario', 'Annual allocation and fees', 'Annual operation', 'Internal labour', 'Cost per accepted pallet'], [
      ['Current process', money(0), money(0), money(demand * baseline.hours_per_unit.value * rate), costUnit(cost[0].cost)],
      ['Workflow change', money(0), money(operations(manual)), money(demand * assumedHours(manual) * rate), costUnit(cost[1].cost)],
      ['Purchase', money(boughtInitial / horizon), money(purchasedUpkeep), money(demand * assumedHours(purchase) * rate), costUnit(cost[2].cost)],
      ['Managed service', money(service.raas.setup_fee.value / horizon + managedTermFee), money(managedSiteCosts), money(demand * assumedHours(service) * rate), costUnit(cost[3].cost)],
    ], [26,19,17,17,21]) +
    head('Read each figure before using it') +
    list([
      'The purchase allocation covers the full initial outlay. An equipment quote gives only one line of that outlay.',
      'Managed service includes recurring fees and the allocated setup fee, plus the site’s running costs and retained labour.',
      'The model keeps any demand beyond confirmed capacity on the current process. The comparison uses allocated costs. A cash forecast needs separate evidence of savings that can be realised.',
      'The sample excludes taxes, financing and discounting. A purchase decision needs actual payment terms and a cash profile.',
    ]) +
    callout('What to measure first', 'Replace the illustrative labour baseline, changeover time and retained support minutes with on-site observations. Those three inputs shape whether a small cost gap survives in practice.')),

  chapter('What moves the comparison', 'Economics', 'The decision is sensitive to volume and to the labour that remains around the cell.',
    para(`The comparison assumes ${number(purchase.capacity.hours.value)} scheduled hours and ${number(purchase.capacity.accepted_per_hour.value)} accepted pallets per hour for each option. That supports ${number(supported)} accepted pallets annually. Above this level, the model keeps the excess demand in the current workflow. The table varies annual demand and holds the economics of each option fixed.`) +
    table(['Annual demand', 'Workflow change', 'Purchase', 'Managed service', 'Manual fallback'], [0.8, 1, 1.2].map((factor) => {
      const units = demand * factor;
      const { options, uncovered } = sensitivity(units);
      return [number(units), ...options.map(costUnit), number(uncovered) + ' pallets'];
    }), [22,20,16,20,22]) +
    head('Support time can change the order') +
    para(`At the base demand, the managed service estimate is ${costUnit(cost[1].cost - cost[3].cost)} per accepted pallet below the workflow change. If the service needs 1.5 more internal minutes per accepted pallet, its estimate rises to ${costUnit(sensitivity(demand, 0.025).options[2])} given the same loaded labour rate.`,
      'These sensitivities vary assumptions separately so the owner can see which gaps matter. A real case should pair measured changeover time and interventions with an agreed level of service and workload.') +
    callout('Decision implication', 'A lower modelled cost is useful for shortlisting. Measure the intervention burden and confirm commercial coverage before treating the small difference as a reliable advantage.')),

  chapter('Safety and site readiness', 'Readiness', 'Make site approval a prerequisite for changing how people, cartons and equipment share the work area.',
    para('The case records access, line handoffs and changeovers because they determine where people need to be during real work. A qualified site team owns the risk assessment, the safeguarding decision and approval before any trial with powered equipment.') +
    table(['Where to look', 'What needs review', 'Who should confirm'], [
      ['Carton transfer', 'Reach, lifting load, repetitive handling, unstable cartons and the normal positions of operators.', 'Site safety and shift lead'],
      ['Pallet exchange', 'Pedestrian routes, truck access, pallet positioning and potential overlap with other work.', 'Site safety and logistics'],
      ['Cell footprint', 'Space around the equipment, guarding requirements, access for maintenance and the approved commissioning plan.', 'Integrator and site safety'],
      ['Faults and restart', 'Who can intervene, how the line is stopped and who authorises restart after a jam or incident.', 'Shift lead and the responsible site engineer'],
      ['Trial boundaries', 'Which shifts and layouts are in scope, what triggers a stop and who signs the acceptance record.', 'Pilot owner and site safety'],
    ], [26,47,27]) +
    callout('Stop conditions', pilot.stop_criteria) +
    para('Record the required review in the case before scheduling a trial or approving an offer. The public sample illustrates the decision record for that review.')),

  chapter('Integration, training and operations', 'Readiness', 'A supplier can deliver a cell. A site team still has to run it through carton changes, shift handoffs and exceptions.',
    table(['Workstream', 'Before the pilot', 'Evidence of readiness'], [
      ['Line integration', 'Map signal handoffs, where a carton is ready for transfer and how a stopped downstream station affects upstream work.', 'Reviewed interface list and agreed contact for each system.'],
      ['Site and utilities', 'Check the floor, space, routes, power and other services with the integrator.', 'Accepted layout and itemised site work with an owner.'],
      ['Training', 'Prepare work instructions for normal operation, quality checks, escalation and the scope of permitted interventions.', 'Operators demonstrate the approved routine and where to escalate.'],
      ['Maintenance', 'Agree the scope of routine attention, spare parts and support hours.', 'A service schedule, response commitments and named responsibility.'],
      ['Shift coordination', 'Define the information that needs to pass from one shift or provider to the next.', 'A handoff log that captures faults, unfinished work and changed assumptions.'],
    ], [26,43,31]) +
    para('For an operated service, assign each responsibility in writing. The provider may maintain the cell, while the site retains approval of safety, line access, product release and escalation. These boundaries belong in both the plan and the commercial comparison.') +
    callout('Readiness question', 'Who can suspend the trial and who can approve a restart, after what evidence has been recorded?')),

  chapter('Design the first pilot', 'Pilot', pilot.scope,
    table(['Stage', 'Work and record', 'Gate'], [
      ['Baseline', 'Log five shifts under the existing process. Separate carton sizes and changeovers, and capture accepted output and rework.', 'Operations and quality agree that the baseline covers the usual work and exceptions.'],
      ['Preparation', 'Mark staging positions, test the proposed handoff and agree the observation window and stop conditions.', 'Shift lead and site safety approve the limited trial conditions.'],
      ['Week one', 'Try the revised workflow on a normal run and on both carton sizes. Record all interventions and exceptions.', 'Check the records for missing periods, quality issues or an unsafe condition.'],
      ['Week two', 'Repeat under the usual mix and routine changeovers. Check that results carry across shifts.', 'Compare the same measures against the baseline.'],
      ['Go, revise or stop', 'Review the evidence and decide whether to retain the change or run an equivalent equipment or service test.', 'Record the decision, remaining conditions and the responsible owner.'],
    ], [23,46,31]) +
    para(pilot.review_criteria, 'A follow-on equipment trial should use the same quality and throughput rules as the workflow trial. Require comparable evidence for both carton formats and for the normal recovery workload.') +
    callout('Before expanding scope', 'Record why the first test is insufficient, what the next test must establish and who will approve it.')),

  chapter('How to measure and decide', 'Pilot', 'A pallet counts toward throughput only when it passes the same check in the baseline and the trial.',
    table(['Measure', 'Calculation or observation', 'Proposed decision rule'], [
      ['Throughput', 'Accepted pallets divided by scheduled hours within the agreed window. Include normal stoppages.', 'At least eight accepted pallets per scheduled hour across both carton sizes.'],
      ['Handling time', 'Total operator minutes inside the scope divided by accepted pallets. Include rework and interventions.', 'Show whether the staging change reduces labour minutes relative to the baseline.'],
      ['Quality and rework', 'Count rejected and reworked pallets by carton type. Record the first reason and the corrective work.', 'Rework does not rise relative to the measured baseline.'],
      ['Exceptions', 'Record interventions, recovery minutes and blocked time with a reason and a timestamp.', 'Test recurring exceptions before accepting any new scope.'],
      ['Safety', 'Report unstable stacks, blocked access and any incident immediately to the designated owner.', 'Stop under the approved trial rules and require review before a restart.'],
    ], [22,42,36]) +
    para(pilot.acceptance, 'A short trial can show whether to continue testing. Use more representative evidence before extrapolating across lines, shifts or seasonal volume.') +
    callout('Weekly review', pilot.review_criteria)),

  chapter('Responsibilities and the next actions', 'Execution', 'Give the pilot one owner and assign each evidence, readiness and acceptance task to the role that can complete it.',
    table(['Owner to assign', 'Action', 'Completion evidence'], [
      [content.actions[0].owner_label, content.actions[0].title, 'Five shift records, carton mix, accepted output and authorised media.'],
      [content.actions[1].owner_label, content.actions[1].title, 'Reviewed access, handoffs, safeguarding and approved process for exceptions.'],
      ['Shift lead', 'Run the staging and changeover trial.', 'Signed trial record with the shift and carton type on each entry.'],
      ['Procurement lead', 'Ask for equivalent purchase and service scope if the case calls for another option.', 'Itemised assumptions, setup, operation, provider obligations and exclusions.'],
      [content.actions[2].owner_label, content.actions[2].title, 'Comparison of throughput, labour minutes and rework against the baseline.'],
    ], [27,38,35]) +
    head('What the Planner carries forward') +
    para('Store the initial scope, the working notes and the decision together. Assign action owners and record which items are waiting for site or supplier evidence. At the end of week two, issue a decision on the tested scope and create a separate gate for anything larger.') +
    callout('Milestone', `${content.milestones[0].title}. ${content.milestones[0].details}`)),

  chapter('Build a comparable supplier brief', 'Execution', 'Ask about the specific work package, evidence and ownership that drive whether an offer fits the site.',
    table(['Ask for', 'What a usable answer includes'], [
      ['Proposed equipment and tooling', 'Configuration, the supported carton range, stack patterns, footprint and how changes are handled.'],
      ['Throughput evidence', 'A named test condition, accepted output, scheduled time, interventions and results across both carton sizes.'],
      ['Deliverable scope', 'Equipment, setup, guarding, training and commissioning, with site work and responsibilities listed.'],
      ['Operating and exit terms', 'Service hours, fault response, maintenance, parts, overage, rental terms, cancellation and reinstatement.'],
      ['Acceptance on site', 'A test protocol, the quality rules, who signs acceptance and what happens if a target is missed.'],
    ], [39,61]) +
    para(content.provider_scope_note, 'Request source documents and date each offer. Keep the provider’s estimate distinct from work already measured on the site. Where an offer excludes a line item, add the site cost before comparing alternatives.') +
    callout('Useful comparison unit', 'Ask all suppliers to state their price, throughput and assumptions for the same accepted pallet and the same operating window.')),

  chapter('Record the decision and update the case', 'Execution', 'Use the pilot evidence to choose the next action and keep the reason visible to the team.',
    para(pilot.next_decisions) +
    table(['Stage', 'What to leave in the case'], AGENTE_STEPS.map((step, index) => [step.title, [
      'The decision owner, the accepted output and the expected value of a better workflow.',
      'The baseline, carton mix, source records and the unanswered questions.',
      'The candidate options, responsibilities, site requirements and commercial scope.',
      'The trial record, review triggers and what changed after each test.',
      'The work assigned to the site, shift team, integrator and service provider.',
      'The comparison against the baseline and the evidence for go, revise or stop.',
    ][index]]), [37,63]) +
    head('Where the information comes from') +
    para('The public fictional Planner case supplies the task, requirements, three options and pilot scope. The shared cost model calculates the comparative values and the sensitivities. The added acceptance, provider and readiness questions illustrate how a full report develops the case.') +
    `<div class="report-links"><a href="${DEMO_URL}">Open the same Planner case</a><a href="${AGENTE_URL}">Learn how AGENTE works</a></div>`),
];

export const chapters = review;
