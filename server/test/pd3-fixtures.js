// WH-PD3-20261207 fictional fixtures shared by server/test/planner-pd3.test.js and tools/verify-pd3.mjs. Every company,
// site, robot, rate and cost is invented. PRIVATE_PD3 marks subscriber-only Deployments values and Deployment Scope
// statements, which must never reach an anonymous reader, a non-subscriber, an export or an agent view.
import E from '../../assets/economics-core.js';
import { fixtureWorkbook } from './helpers.js';
import { DEPLOYMENT_HEADERS } from '../src/deployments/records.js';
import { SCOPE_HEADERS, SCOPE_TAB } from '../src/deployments/scope.js';

export const MARK = 'PRIVATE_PD3';
export const dep = (over) => {
  const v = {
    organization_id: 'org_fx_alpha', organization_name: 'Example Logistics Alpha (fictional)', organization_role: 'customer_operator', organization_country: 'Germany',
    deployment_id: 'dep_fx_alpha', manufacturer: 'Example Robotics', robot_model: 'Strider', robot_version: 'S2', site_name: `${MARK}_SITE`, city: 'Example City', country: 'Germany',
    sector: 'logistics', environment: `${MARK}_ENV`, operational_status: 'operational', task_category: 'material_handling', task_description: `${MARK}_TASK`,
    workflow_from: `${MARK}_FROM`, workflow_to: `${MARK}_TO`, integration_dependencies: `${MARK}_INTEGRATION`, claim_text: `${MARK}_CLAIM`, verification_status: 'vendor_reported',
    source_title: 'Synthetic source', source_publisher: 'Example News', publication_date: '2025-06-01', ...over,
  };
  return DEPLOYMENT_HEADERS.map((h) => v[h] ?? '');
};
export const REC1 = { record_id: 'rec_fx_alpha_1', source_url: 'https://news.example.com/alpha-1' };
export const REC2 = { record_id: 'rec_fx_alpha_2', source_url: 'https://news.example.com/alpha-2', publication_date: '2025-09-01' };
export const scopeRow = (o) => SCOPE_HEADERS.map((h) => ({ conditions: '', record_ids: JSON.stringify(['rec_fx_alpha_1']), source_url: REC1.source_url, source_locator: 'para 3', attribution: 'manufacturer', limitations: 'Vendor statement only.', review_state: 'reviewed', reviewed_on: '2026-12-07', deployment_id: 'dep_fx_alpha', ...o })[h] ?? '');
export const SCOPE = [
  scopeRow({ scope_id: 'dos_000000000001', element: 'robot_subtask', responsibility: 'robot', statement: `${MARK}_SUBTASK` }),
  scopeRow({ scope_id: 'dos_000000000002', element: 'supervision', responsibility: 'unknown', statement: `${MARK}_SUPERVISION_OPEN` }),
  scopeRow({ scope_id: 'dos_000000000003', element: 'recovery', responsibility: 'human', statement: `${MARK}_RECOVERY_HUMAN` }),
  scopeRow({ scope_id: 'dos_000000000004', element: 'recovery', responsibility: 'robot', statement: `${MARK}_RECOVERY_ROBOT`, record_ids: JSON.stringify(['rec_fx_alpha_2']), source_url: REC2.source_url, attribution: 'customer' }),
  scopeRow({ scope_id: 'dos_000000000005', element: 'preparation', responsibility: 'human', statement: `${MARK}_DRAFT`, review_state: 'draft', reviewed_on: '' }),
];
export function workbook({ scope = SCOPE } = {}) {
  const v = fixtureWorkbook();
  v.Deployments = [[...DEPLOYMENT_HEADERS], dep(REC1), dep(REC2), dep({ record_id: 'rec_fx_beta_1', deployment_id: 'dep_fx_beta', organization_name: 'Example Beta (fictional)', robot_model: 'Lifter', robot_version: '', source_url: 'https://news.example.com/beta-1', task_description: '', workflow_from: '' })];
  if (scope) v[SCOPE_TAB] = [[...SCOPE_HEADERS], ...scope];
  return v;
}
export const scenarioFile = () => {
  const f = E.emptyFile('EUR');
  f.scenarios = [f.scenarios[0]];
  const sc = f.scenarios[0];
  sc.kind = 'purchase'; sc.capacity_mode = 'observed';
  const set = (o, p, v) => { const [a, b] = p.split('.'); o[a][b].value = v; };
  set(f, 'task.demand', 100000); set(f, 'task.horizon_years', 5); set(f, 'baseline.hours_per_unit', 0.05); set(f, 'baseline.labour_rate', 30);
  for (const [p, v] of Object.entries({ 'capacity.hours': 4000, 'capacity.accepted_per_hour': 25, 'support.hours_per_unit': 0.02, 'support.internal_share': 1, 'support.incremental_staffing': 0, 'purchase.equipment': 450000, 'purchase.setup': 0, 'purchase.other_initial': 0, 'purchase.useful_life_years': 5, 'operation.software': 90000, 'operation.maintenance': 0, 'operation.energy': 0, 'operation.other': 0, 'economics.realization': 0.5 })) set(sc, p, v);
  return f;
};
export const BREAKDOWN = () => ({ components: [
  { id: 'prep', label: 'Preparation', kind: 'preparation', phase: 'steady', mode: 'per_unit', minutes_per_accepted_unit: 0.6 },
  { id: 'int', label: 'Interventions', kind: 'intervention', phase: 'steady', mode: 'per_event', events_per_100_accepted: 4, minutes_per_event: 9 },
  { id: 'rec', label: 'Recovery', kind: 'recovery', phase: 'steady', mode: 'per_event', events_per_100_accepted: 2, minutes_per_event: 12 },
  { id: 'inst', label: 'Commissioning support', kind: 'other', phase: 'installation', hours_once: 40, paid_by: 'existing_staff' },
  { id: 'inst2', label: 'Supplier commissioning', kind: 'other', phase: 'installation', hours_once: 60, paid_by: 'in_quote' },
], applied_value: 0.02, concurrent_operators: 1 });
export const TARGET = { output: 'robot_cost_per_accepted_task', comparison: 'at_most', value: 2.5, currency: 'EUR', unit: 'EUR/accepted unit' };
