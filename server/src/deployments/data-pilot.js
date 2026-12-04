// The reviewed public cards used by Deployments, HTTP and MCP.
export const DEPLOYMENT_DATA_PILOT_WEB_PATH = '/deployments/#deployment-data';
const SITE_ORIGIN = 'https://whyhumanoid.com';

export const DEPLOYMENT_DATA_PILOT_ATLAS = Object.freeze({
  id: 'deployment-data-pilot',
  title: 'Deployment data pilot: collection, model updates and open evidence',
  access: 'public',
  path: '/v1/atlases/deployment-data-pilot',
  collections: ['cases'],
});

const cases = [
  {
    id: 'mecka', name: 'Mecka', evidence_status: 'Commercial offer announced',
    what_is_documented: 'Mecka describes an offer that combines hardware, on-site data collection, post-training, integration and ongoing operations.',
    what_remains_open: 'A named deployment, rights to reuse customer data and a measured improvement from the data.',
    sources: [{ label: 'Mecka · 7 Oct 2026', url: 'https://www.mecka.ai/news/series-b' }],
  },
  {
    id: 'xdof', name: 'XDOF · ABC-130K', evidence_status: 'Public training dataset',
    what_is_documented: 'XDOF published bimanual manipulation episodes collected by teleoperation on YAM arms under Apache 2.0.',
    what_remains_open: 'A link between this dataset and learning from a customer’s recurring robot operation.',
    sources: [{ label: 'XDOF · 17 Jun 2026', url: 'https://www.xdof.ai/blog/abc-130k' }],
  },
  {
    id: 'tesla', name: 'Tesla · Optimus Academy', evidence_status: 'Internal collection announced',
    what_is_documented: 'Tesla said it planned to use its initial Optimus units at its Academy to collect training data and develop functionality.',
    what_remains_open: 'Performance after training on those data and evidence of the resulting capability in a customer workflow.',
    sources: [{ label: 'Tesla Q2 update · Jul 2026', url: 'https://assets-ir.tesla.com/tesla-contents/IR/TSLA-Q2-2026-Update.pdf#page=6' }],
  },
  {
    id: 'mind-rivian', name: 'Mind Robotics · Rivian', evidence_status: 'Capture and training reported',
    what_is_documented: 'Mind Robotics describes capturing video of skilled workers in a live Rivian production facility and training on active vehicle lines.',
    what_remains_open: 'The partner’s data reuse terms, autonomous robot output and a comparable before-and-after measure.',
    sources: [{ label: 'Mind Robotics · programme description', url: 'https://www.mindrobotics.com/' }],
  },
  {
    id: 'xpeng', name: 'XPENG · IRON retail', evidence_status: 'Store training planned', public_deployment_slug: 'xpeng-iron-stores-plan-2027',
    what_is_documented: 'XPENG describes an internal Robot Data Factory and schedules IRON’s store-assistant training for Q1 2027.',
    what_remains_open: 'The actual start of store training, which data go into subsequent releases and how the store task improves.',
    sources: [{ label: 'XPENG · 25 Nov 2026', url: 'https://www.xpeng.com/news/01a212b0d830a1e838d68a02a2110174' }],
  },
  {
    id: 'bmw-figure', name: 'BMW · Figure 02', evidence_status: 'Work in production reported by BMW', public_deployment_slug: 'figure-bmw-spartanburg-2025',
    what_is_documented: 'BMW reports about 1,250 operating hours at Spartanburg in a 2025 pilot that handled sheet metal parts for welding.',
    what_remains_open: 'Which 2025 pilot data were used to train which model version, the reuse terms and any improvement attributable to those data.',
    sources: [{ label: 'BMW · 27 Feb 2026', url: 'https://www.press.bmwgroup.com/global/article/detail/T0455864EN/bmw-group-to-deploy-humanoid-robots-in-production-in-germany-' }],
  },
];

export const DEPLOYMENT_DATA_PILOT = Object.freeze({
  version: 1,
  title: 'Data collection and model updates',
  reviewed_at: '2026-12-04',
  source_page: SITE_ORIGIN + DEPLOYMENT_DATA_PILOT_WEB_PATH,
  scope: 'Six reviewed public examples, including data collection programmes and deployment evidence. A measured improvement from field data requires a model update that used those data and a comparable task result.',
  related_analysis: { label: 'Related analysis from Core Matter', url: 'https://read.corematter.com/p/state-of-physical-ai-2026' },
  cases: cases.map(({ public_deployment_slug, ...entry }) => ({
    ...entry,
    source_page: `${SITE_ORIGIN}/deployments/#data-pilot-${entry.id}`,
    ...(public_deployment_slug ? { deployment_url: `${SITE_ORIGIN}/deployments/${public_deployment_slug}/` } : {}),
  })),
});
