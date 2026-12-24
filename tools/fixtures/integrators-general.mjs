// Fictional general robotics providers for tests (24 Dec 2026): one of each kind the catalogue has to keep apart
// (independent integrator, manufacturer, distributor, software specialist). Never published: the tests render them in
// memory and the browser check runs in a temporary copy of the site.
import { INTEGRATOR_HEADERS, INTEGRATOR_FIELDS } from '../../server/src/integrators/catalogue.js';
import { CAPABILITIES_TAB, CAPABILITY_HEADERS, PROJECTS_TAB, PROJECT_HEADERS } from '../../server/src/integrators/evidence.js';

export const GENERAL_STATUS = 'General robotics provider; no humanoid scope established';
const NONE = 'Not established in reviewed sources';
const row = (id, name, roles, over = {}) => {
  const site = `https://${id.replace(/^int_/, '').replace(/_/g, '-')}.example.com/`;
  return {
    name, url: site, description: `Fictional ${name}: a synthetic provider of robots other than humanoids.`, provider_id: id, canonical_name: name, roles,
    evidenced_location: 'Exampleville, Spain', service_coverage: NONE, humanoid_platforms: NONE, services: 'Installation; maintenance', sectors: 'Logistics',
    humanoid_claim_status: NONE, evidence_stage: 'Provider-reported project with other robots', humanoid_project: NONE, software_stack: NONE,
    teleoperation_and_data: NONE, support: NONE, delivery_model: NONE, pricing: 'Not published', source_urls: `${site}case`, source_dates: '2020-03-01',
    reviewed_at: '2026-12-24', verification: 'Synthetic record', limitations: 'Synthetic record for tests; no humanoid work.', catalog_status: GENERAL_STATUS,
    selection_basis: 'Synthetic', ...over,
  };
};
export const generalRows = () => [
  row('int_fixture_cells', 'Fixture Cells', 'Independent system integrator'),
  row('int_fixture_storage', 'Fixture Storage', 'Manufacturer; OEM-led delivery of its own warehouse systems'),
  row('int_fixture_supply', 'Fixture Supply', 'Distributor', { evidence_stage: 'Provider-described offering of other robots', services: 'Supply' }),
  row('int_fixture_mes', 'Fixture MES', 'MES software specialist'),
];
// The same rows as sheet rows (26 cells in order).
export const generalSheetRows = () => generalRows().map((r) => INTEGRATOR_FIELDS.map((f) => r[f]));
export const generalReview = () => Object.fromEntries(generalRows().map((r) => [r.provider_id, { group: 'general_robotics', basis: r.evidence_stage }]));

const cap = (n, provider, over) => ({
  'CAPABILITY ID': `cap_fixture_general_${n}`, 'PROVIDER ID': provider, SERVICE: 'Implementation', TASK: '', PLATFORM: '', 'SERVICE TERRITORY': '', DELIVERY: '',
  INTERFACES: '', SUPPORT: '', 'EVIDENCE STAGE': 'provider_documented', STATEMENT: 'Synthetic statement.', 'SOURCE URL': `https://${provider.slice(4).replace(/_/g, '-')}.example.com/case`,
  'SOURCE LOCATOR': 'Case page', 'CHECKED AT': '2026-12-24', LIMITATIONS: 'Synthetic; no humanoid work.', ...over,
});
const proj = (n, provider, role, over) => ({
  'PROJECT ID': `proj_fixture_general_${n}`, NAME: `Synthetic general project ${n}`, CUSTOMER: 'Example customer', SITE: 'Exampleville', COUNTRY: 'Spain', PLATFORMS: '', TASK: '',
  STAGE: 'deployment', PARTICIPANTS: JSON.stringify([{ provider_id: provider, role }]), DATES: '', RESULTS: '', CONDITIONS: '',
  'SOURCE URLS': `https://${provider.slice(4).replace(/_/g, '-')}.example.com/case`, 'SOURCE LOCATORS': 'Case page', 'CHECKED AT': '2026-12-24', LIMITATIONS: 'Synthetic; no humanoid work.', ...over,
});
export const generalCapabilities = () => [
  cap(1, 'int_fixture_cells', { TASK: 'palletising', PLATFORM: 'Example industrial arm (palletising robot)', DELIVERY: 'lead_integration' }),
  // A maker's name of the humanoid platform vocabulary, with a robot that is not a humanoid.
  cap(2, 'int_fixture_supply', { SERVICE: 'Supply', PLATFORM: 'Unitree Go2; Unitree G1 accessories', 'EVIDENCE STAGE': 'offered' }),
];
export const generalProjects = () => [
  proj(1, 'int_fixture_cells', 'lead_integrator', { SITE: '', TASK: 'palletising', PLATFORMS: 'Example industrial arm' }),
  proj(2, 'int_fixture_storage', 'supplier of its own system', { TASK: 'internal transport', PLATFORMS: 'Example pallet warehouse' }),
  proj(3, 'int_fixture_mes', 'specialist_software', { STAGE: 'pilot', PLATFORMS: 'Example monitoring software; no robot supplied' }),
];
const tab = (headers, list) => [[...headers], ...list.map((o) => headers.map((h) => o[h] ?? ''))];
export const generalEvidenceTabs = () => ({ [CAPABILITIES_TAB]: tab(CAPABILITY_HEADERS, generalCapabilities()), [PROJECTS_TAB]: tab(PROJECT_HEADERS, generalProjects()) });
export { INTEGRATOR_HEADERS };
