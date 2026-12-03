// Public demo data only. The Planner preview and the sample PDF read this same fictional case.
import E from '../assets/economics-core.js';

export const DEMO_PATH = '/deployment-planner/#planner-example';
export const DEMO_PDF_PATH = '/assets/palletising-custom-report-sample.pdf';

const taskName = 'Stack mixed-size cartons on pallets';
const acceptance = 'Correct cartons and count, stable stack within the pallet footprint, labels visible and no damage.';
const purchaseSetup = 32000;
const purchaseTraining = 10000;
const serviceOnboarding = 12000;
const formatBudget = (value) => `USD ${value.toLocaleString('en-US')}`;
const alternatives = [
  {
    title: 'Improve the current workflow', approach: 'process_change', commercial_mode: 'process_improvement', investment: 'no_capex',
    proposal: 'Set marked staging positions for each carton size and standardise the changeover.',
    setup_scope: 'Use existing benches and equipment. Brief the shift team before the trial.',
    operating_scope: 'Keep manual handling. Allow for periodic refreshers and replacements for staging markers.',
    responsibility: 'The site shift lead owns the trial and the revised work instructions.',
    proof_needed: 'Measure handling time and check stack quality across both carton sizes.',
  },
  {
    title: 'Buy a palletising cell', approach: 'industrial_robot', commercial_mode: 'purchase', investment: 'capex',
    proposal: 'Install a palletising arm, adjustable gripper and guarded cell on one packing line.',
    setup_scope: `Allow ${formatBudget(purchaseSetup)} for tooling, guarding and commissioning and ${formatBudget(purchaseTraining)} for site changes and training.`,
    operating_scope: 'Budget for software, energy, planned maintenance and staff interventions.',
    responsibility: 'The integrator commissions the cell. The site owns safety sign-off and ongoing operation.',
    proof_needed: 'Validate the full weight range, recovery from jams and acceptance at changeover.',
    quote_amount: 78000, quote_currency: 'USD', quote_scope: 'Illustrative equipment price only', quote_basis: 'illustrative',
  },
  {
    title: 'Use a managed service', approach: 'industrial_robot', commercial_mode: 'managed_service', investment: 'recurring',
    proposal: 'Use a provider to operate and support the palletising cell for a monthly fee.',
    setup_scope: `Allow ${formatBudget(serviceOnboarding)} for onboarding. Agree guarding responsibilities and site acceptance with the provider.`,
    operating_scope: 'Define covered hours, service response, on-site labour, energy and exit terms.',
    responsibility: 'The provider supports the cell. The site owns access, safety acceptance and shift handoffs.',
    proof_needed: 'Ask for a service scope that covers changeovers, intervention and downtime.',
    quote_amount: 2600, quote_currency: 'USD', quote_scope: 'Illustrative monthly fee before onboarding and site costs', quote_basis: 'illustrative',
  },
];

const expenseInputs = [
  { hours: 0.19, yearly: { software: 0, maintenance: 0, energy: 0, other: 1200 }, initial: { equipment: 0, setup: 0, other_initial: 0, useful_life_years: 3 } },
  { hours: 0.06, yearly: { software: 2500, maintenance: 6500, energy: 2000, other: 0 }, initial: { equipment: alternatives[1].quote_amount, setup: purchaseSetup, other_initial: purchaseTraining, useful_life_years: 3 } },
  { hours: 0.075, yearly: { software: 0, maintenance: 0, energy: 2000, other: 1200 }, fees: { setup_fee: serviceOnboarding, annual_fees: alternatives[2].quote_amount * 12, minimum_term_years: 3 } },
];

function setInputs(group, values) {
  for (const [key, value] of Object.entries(values)) Object.assign(group[key], { value, basis: 'illustrative', source: 'Fictional palletising demo inputs' });
}

const scenario = E.emptyFile('USD');
Object.assign(scenario.task, { name: taskName, unit: 'accepted pallet', acceptance });
setInputs(scenario.task, { demand: 12000, horizon_years: 3 });
setInputs(scenario.baseline, { hours_per_unit: 0.24, labour_rate: 28, other_costs: 0 });
const [purchase, service] = scenario.scenarios;
scenario.scenarios = [structuredClone(purchase), purchase, service].map((entry, index) => {
  const inputs = expenseInputs[index];
  entry.id = `palletising-${index + 1}`;
  entry.label = alternatives[index].title;
  setInputs(entry.capacity, { hours: 1500, accepted_per_hour: 8 });
  setInputs(entry.support, { hours_per_unit: inputs.hours, internal_share: 1, incremental_staffing: 0 });
  setInputs(entry.operation, inputs.yearly);
  if (inputs.initial) setInputs(entry.purchase, inputs.initial);
  if (inputs.fees) setInputs(entry.raas, inputs.fees);
  return entry;
});

const demand = scenario.task.demand.value.toLocaleString('en-US');
const { hours_per_unit: labourHours, labour_rate: labourRate } = scenario.baseline;

export const palletisingDemo = {
  caseId: 'DEMO-PALLETISING',
  date: '2026-12-03',
  scope: {
    case_revision: 1,
    answers: {
      company_name: 'Example Packing Line',
      report_audience: 'mixed',
      decision: 'Keep manual palletising with a workflow change, buy a cell, or contract a managed service.',
      tasks: ['Move incoming cartons from the end of one packing line and stack them on a pallet. Check count, alignment and damage before handoff.'],
      rules_and_exceptions: 'Two carton sizes, 5 to 18 kg. Changeovers can interrupt flow. People need access to clear jams and exchange pallets.',
      context_sources: `Illustrative baseline: ${demand} accepted pallets per year, ${labourHours.value} labour hours per pallet and ${scenario.currency} ${labourRate.value} per loaded labour hour.`,
    },
  },
  content: {
    summary: 'Trial the staging and changeover improvements first. Use the same mix and quality checks to test whether a robot cell or managed service adds value.',
    recommendation: 'prepare',
    recommendation_rationale: 'The three options have similar estimated unit costs. The workflow trial uses existing equipment and can replace assumptions on handling time and quality with observations.',
    priorities: [{ task: taskName, priority: 'high', rationale: 'It is one repeatable task with a clear quality check and a baseline the site can measure.' }],
    visual_findings: 'The sample intake describes a side view of the handoff and a short changeover clip. Collect both in a real project to check reach, operator access and where flow stops.',
    alternatives,
    economics: {
      currency: scenario.currency, period: 'Three-year comparison',
      notes: `All figures and rates are fictional. Compare ${demand} accepted pallets per year at the same quality. Include internal labour, setup and annual operation. Payroll savings are not assumed.`,
      scenario,
    },
    preparation: [{ title: 'Log five baseline shifts', details: 'Break down work by carton size. Record operator minutes, correct pallets and reasons for rework.' }],
    requirements: [{ title: 'Consistent pallet acceptance', level: 'mandatory', evidence: acceptance, unknowns: 'Baseline rework by carton size', validation_questions: 'Can the team measure rework through changeovers?' }],
    provider_scope_note: 'This fictional sample compares commercial models. A real case would shortlist providers where evidence supports site fit and service coverage.',
    pilot: {
      scope: 'Two weeks on one line. Trial the new staging layout first and record both carton sizes and routine changeovers.',
      measures: 'Accepted pallets per scheduled hour, labour minutes per accepted pallet, rework and interventions.',
      targets: 'At least eight accepted pallets per scheduled hour and no increase in rework from the measured baseline.',
      acceptance: acceptance + ' Meet the throughput target on both carton sizes before extending the trial.',
      review_criteria: 'Operations and quality review measurements at the end of each week.',
      stop_criteria: 'Stop the trial if a stack becomes unstable, access is blocked or a safety incident occurs.',
      next_decisions: 'Keep the workflow change if the evidence supports it. Otherwise test the cell and managed service under the same acceptance rules.',
    },
    actions: [
      { title: 'Record baseline and changeover evidence', owner_label: 'Operations lead', details: 'Log five shifts and gather authorised photos and brief clips.' },
      { title: 'Confirm site and safety requirements', owner_label: 'Site safety lead', details: 'Review access, handoffs, guarding and the procedure for clearing jams.' },
      { title: 'Review the trial and decide next steps', owner_label: 'Operations and quality', details: 'Compare throughput, labour minutes and rework with the baseline.' },
    ],
    milestones: [{ title: 'Go, revise or stop', details: 'Review at the end of week two.' }],
  },
};

export function demoCosts() {
  const result = E.computeAll(scenario);
  if (!result.ok) throw new Error(`Invalid palletising demo inputs: ${result.errors.join('; ')}`);
  const baseline = result.results[0].outputs.baseline_cost_per_accepted_task;
  const rows = result.results.map(({ label, outputs }) => ({ label, cost: outputs.total_cost_per_accepted_task }));
  const costs = [{ label: 'Current process', cost: baseline }, ...rows];
  if (costs.some(({ cost }) => cost.status !== 'ok')) throw new Error('All demo scenarios must have a cost per accepted pallet');
  return costs.map(({ label, cost }) => ({ label, cost: cost.value }));
}
