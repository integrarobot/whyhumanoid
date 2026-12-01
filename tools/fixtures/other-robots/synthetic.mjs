// Synthetic Other Robots workbook for tests only (tools/test-other-robots.mjs). Every name is invented and every source
// points to example.org: these rows are never exported, written to data/ or published. The real content comes only
// from the master tabs through tools/export-other-robots.mjs.

import { CORE_FAMILIES, FAMILIES, HEADERS, TABS } from '../../../server/src/other-robots/atlas.js';

export const SRC = Object.freeze({ url: 'https://example.org/source', title: 'Synthetic source', publisher: 'Example', published_at: '2025-06', locator: 'Section 1', checked_at: '2026-12-01', claim_scope: 'Synthetic test claim' });
const J = (v) => JSON.stringify(v);

// Rows keyed by column, per tab; review status published unless given.
export function syntheticRows() {
  return {
    families: CORE_FAMILIES.map((id) => ({ 'FAMILY ID': id, TITLE: FAMILIES[id], OVERVIEW: `Synthetic overview of ${id}.`, 'USE CASES': J(['Synthetic use case']), 'HUMANOID QUESTION': 'Synthetic question.', REQUIREMENTS: J(['Synthetic requirement']), LIMITATIONS: 'Synthetic limitation.' })),
    models: [
      { 'MODEL ID': 'OR-M-001', NAME: 'Synthetic Mover', VERSION: 'A', MANUFACTURER: 'Example Robotics', FAMILIES: J(['transport-logistics']), ARCHITECTURE: 'wheeled_base', PURPOSES: J(['commercial']), TASKS: J(['transport']), ENVIRONMENTS: J(['warehouse']), 'CONTROL MODE': 'supervised_autonomy', CAPABILITIES: J(['Moves totes between stations (maker statement)']), AVAILABILITY: 'commercially_available', 'COMMERCIAL TERMS': J([{ terms: 'Lease on request', as_of: '2026-11', source_url: 'https://example.org/terms' }]), REQUIREMENTS: J(['Marked routes']), 'HUMANOID RELATIONSHIP': J({ kind: 'coexistence_documented', note: 'Worked next to a humanoid in OR-C-001.', case_ids: ['OR-C-001'] }), 'OFFICIAL URL': 'https://example.org/mover', SOURCES: J([SRC]), LIMITATIONS: 'Synthetic.' },
      { 'MODEL ID': 'OR-M-002', NAME: 'Synthetic Arm', MANUFACTURER: 'Example Arms', FAMILIES: J(['arms-workcells', 'mobile-manipulators']), ARCHITECTURE: 'fixed_arm', TASKS: J(['manipulate']), 'HUMANOID RELATIONSHIP': J({ kind: 'alternative_for_task', note: 'Picks parts a humanoid could also pick.' }), SOURCES: J([SRC]), LIMITATIONS: 'Synthetic.' },
      { 'MODEL ID': 'OR-M-003', NAME: 'Synthetic Dog', MANUFACTURER: 'Example Legs', FAMILIES: J(['legged-inspection']), ARCHITECTURE: 'legged', TASKS: J(['inspect']), 'HUMANOID RELATIONSHIP': J({ kind: 'none_stated' }), SOURCES: J([SRC]), LIMITATIONS: 'Synthetic.', 'REVIEW STATUS': 'unverified' },
    ],
    cases: [
      { 'CASE ID': 'OR-C-001', TITLE: 'Synthetic tote moves', OPERATOR: 'Example Logistics', SITE: 'Example site', COUNTRY: 'Spain', 'MODEL IDS': J(['OR-M-001']), TASK: 'transport', SECTOR: 'logistics', STATUS: 'operation', 'EVIDENCE ORIGIN': 'operator', 'REPORTED DATE': '2025-05', DESCRIPTION: 'Synthetic description.', 'HUMANOID COEXISTENCE': J({ kind: 'documented', note: 'A humanoid hands totes to the mover.', humanoid_path: '/humanoids/example/' }), SOURCES: J([SRC]), LIMITATIONS: 'Synthetic.' },
      { 'CASE ID': 'OR-C-002', TITLE: 'Synthetic arm cell', OPERATOR: 'Example Factory', 'MODEL IDS': J(['OR-M-002']), TASK: 'manipulate', SECTOR: 'manufacturing', STATUS: 'pilot', 'EVIDENCE ORIGIN': 'maker', DESCRIPTION: 'Synthetic description.', 'HUMANOID COEXISTENCE': J({ kind: 'none_reported' }), SOURCES: J([SRC]), LIMITATIONS: 'Synthetic.' },
      { 'CASE ID': 'OR-C-003', TITLE: 'Synthetic unnamed fleet', OPERATOR: 'Example Retail', 'MODEL IDS': '[]', FAMILIES: J(['transport-logistics']), TASK: 'transport', SECTOR: 'retail', STATUS: 'operation', 'EVIDENCE ORIGIN': 'operator', 'EXISTING DEPLOYMENT URL': '/deployments/example-case/', 'HUMANOID COEXISTENCE': J({ kind: 'documented', note: 'The source names an earlier humanoid generation without an exact catalogue page.', humanoid_path: null, reported_humanoid: 'Example Humanoid, generation 4 (as reported)' }), SOURCES: J([SRC]), LIMITATIONS: 'Synthetic.' },
    ],
    providers: [
      { 'PROVIDER ID': 'OR-P-001', NAME: 'Example Integrator', ROLES: J(['integrator']), FAMILIES: J(['transport-logistics']), PLATFORMS: J(['OR-M-001']), TASKS: J(['transport']), 'SERVICE TERRITORIES': J(['Spain']), 'TERRITORY BASIS': 'provider_stated', 'PROJECT EVIDENCE': J([{ text: 'Integrated the synthetic mover.', case_id: 'OR-C-001' }]), SOURCES: J([SRC]), LIMITATIONS: 'Synthetic.' },
    ],
    links: [
      { 'LINK ID': 'OR-L-001', 'FROM ID': 'OR-M-001', RELATION: 'supplied_by', 'TO ID OR URL': 'OR-P-001', LABEL: 'Integrated by Example Integrator', 'EVIDENCE STATUS': 'documented', SOURCES: J([SRC]), LIMITATIONS: 'Synthetic.' },
    ],
    scenarios: [
      { 'SCENARIO ID': 'OR-S-001', TITLE: 'Synthetic warehouse flow', SECTOR: 'logistics', STATUS: 'conceptual', STEPS: J([{ task: 'Move totes', actor: { kind: 'robot_model', label: 'Synthetic Mover', ref: 'OR-M-001' }, handoff: 'Tote at station', exception: 'Blocked aisle', oversight: 'Shift lead' }, { task: 'Place totes', actor: { kind: 'humanoid', label: 'A humanoid robot', ref: null }, handoff: null, exception: null, oversight: 'Operator' }]), 'HUMANOID ROLE': 'Places totes.', EXCEPTIONS: J(['Damaged tote']), ORCHESTRATION: 'A warehouse system assigns moves.', READINESS: J(['handoffs', 'charging']), 'RELATED IDS': J(['OR-M-001', 'transport-logistics']), LIMITATIONS: 'Conceptual.' },
    ],
  };
}

// A workbook export ({ tab title: rows, header first }) from keyed rows.
export function workbookOf(rows) {
  const wb = {};
  for (const [k, t] of Object.entries(TABS)) {
    wb[t] = [HEADERS[k].slice(), ...(rows[k] ?? []).map((o) => HEADERS[k].map((h) => (h === 'REVIEW STATUS' ? o[h] ?? 'published' : o[h] ?? '')))];
  }
  return wb;
}

// Site references for the synthetic rows (paths the exporter resolves).
export const syntheticRefs = (places) => ({
  pages: new Set(['/humanoids/example/', '/deployments/example-case/', '/companies/example-integrator/', '/other-robots/legacy-entry/']),
  integrators: new Set(['/companies/example-integrator/']),
  legacy: [{ name: 'Legacy Entry', list: 'other_robot' }, { name: 'Twice', list: 'edubot' }, { name: 'Twice', list: 'other_robot' }],
  places,
});
