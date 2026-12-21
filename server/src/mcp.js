import { COMMERCIAL_ATLAS, readCommercial } from './deployments/commercial-atlas.js';
import { PROGRAMS_PATH, readPublicProgrammes } from './deployments/programs-public.js';
import { ROBOT_SCOPE_PATH, readPublicRobotScope } from './deployments/robot-scope-public.js';
import { filterRobotScope } from './deployments/robot-scope.js';
import { filterProgrammes } from './deployments/programs.js';
import { DEPLOYMENT_DATA_PILOT, DEPLOYMENT_DATA_PILOT_ATLAS } from './deployments/data-pilot.js';
// MCP server (Model Context Protocol, 25 Nov 2026) on the same Worker as the HTTP API, built with the official SDK
// (@modelcontextprotocol/sdk, Streamable HTTP transport for web-standard runtimes, stateless, JSON responses).
// Same credentials (an agent API key or a session as a Bearer token), same entitlement check, same public/paid field
// boundary and same fair-use limits as the HTTP API: a tool never returns what the matching API route would not.
// Catalogue tools only read. No custom report data, accounts, orders or operational tables are reachable, except the
// account's own watchlists (explicit watchlist access only, server/src/watchlists/mcp.js) and
// Deployment Planner cases an API key was explicitly granted (planner:read, per case, revocable): for such a key only,
// get_deployment_plan and get_deployment_plan_gaps read those cases. A key without a grant sees neither tool.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { HttpError } from './http.js';
import { DATASETS_BY_ID, publicDatasetList, publicRowLimit, queryDatasetRows, queryPreview } from './datasets.js';
import { canReadFull } from './access/matrix.js';
import { search } from './search/index.js';
import { readRelations } from './relations/store.js';
import { SUPPORT_EMAIL } from './support.js';
import { USAGE_LIMITS } from './usage.js';
import { publicVerificationStandard, verificationForRows } from './verification/snapshot.js';
import { queryEvidence } from './evidence/service.js';
import { queryUpdates } from './deployments/service.js';
import { CHANGE_TYPES } from './deployments/updates.js';
import { OTHER_ROBOTS_PATH, readPublicOtherRobots } from './other-robots/public.js';
import { OFFERS_PATH, readPublicOffers } from './offers/public.js';
import { SOFTWARE_PATH, readPublicSoftware } from './catalogue/software-public.js';
import { MANUFACTURING_PATH, readPublicManufacturing } from './manufacturing/public.js';
import { ACTUATION_PATH, actuationAnswer } from './actuation/public.js';
import { TACTILE_PATH, tactileAnswer } from './tactile/public.js';
import { BATTERY_PATH, batteryAnswer } from './battery/public.js';
import { FORCE_TORQUE_PATH, forceTorqueAnswer } from './force-torque/public.js';
import { POWER_ELECTRONICS_PATH, powerElectronicsAnswer } from './power-electronics/public.js';
import { OfferInputError, COMPARE_SIZE, FIND_LIMIT, CHANGES_LIMIT, compareOffers, findOffers, getOffer, offerChanges, offerIndex } from './offers/service.js';
import { MODALITIES, OFFER_STATUS, PARTY_ROLES } from './offers/contract.js';
import { caseView, readableCase } from './planner/service.js';
import { registerIntakeTools } from './planner/intake/mcp.js';
import { registerAcceptanceTools } from './planner/acceptance/mcp.js';
import { plannerModel } from './planner/routes.js';
import { agentPlan, planGaps } from './planner/export.js';
import { registerWatchlistTools } from './watchlists/mcp.js';
import { registerCapabilityTool } from './capabilities/mcp.js';
import { CONFIGURATIONS_PATH, EVENTS_PATH, EvaluationInputError, answerEvaluations, compareEvaluations, queryEvaluations, queryEvents, readEvaluations, readEvidenceEvents } from './benchmarks/public.js';

// Published public snapshots that are not database tables.
export const ATLASES = Object.freeze({
  datasets: { title: 'Robot Learning Data Atlas', path: '/data/datasets/atlas.json' },
  benchmarks: { title: 'Robotics Evaluation Atlas', path: '/data/benchmarks/atlas.json' },
  simulators: { title: 'Robotics Simulators', path: '/data/simulators/atlas.json' },
  reports: { title: 'Research Conclusions Atlas', path: '/data/reports/atlas.json' },
  integrators: { title: 'Integrators atlas', path: '/data/integrators/atlas.json' },
  evolution: { title: 'Evolution charts (seven categories)', path: '/data/evolution/charts.json' },
  'other-robots': { title: 'Other Robots atlas (structured models, cases and providers)', path: OTHER_ROBOTS_PATH },
  software: { title: 'Reviewed robot software and model profiles', path: SOFTWARE_PATH },
  'deployment-programs': { title: 'Reviewed deployment programmes and progress markers', path: PROGRAMS_PATH },
  'deployment-robot-types': { title: 'Deployments and Other Robots cases by robot type', path: ROBOT_SCOPE_PATH },
  [COMMERCIAL_ATLAS.id]: COMMERCIAL_ATLAS,
  [DEPLOYMENT_DATA_PILOT_ATLAS.id]: DEPLOYMENT_DATA_PILOT_ATLAS,
  manufacturing: { title: 'Manufacturing capacity, reported output and targets', path: MANUFACTURING_PATH },
  'actuation-supply-chain': { title: 'Actuation supply chain', path: ACTUATION_PATH },
  'tactile-sensing-supply-chain': { title: 'Tactile sensing supply chain', path: TACTILE_PATH },
  'battery-supply-chain': { title: 'Battery supply chain', path: BATTERY_PATH },
  'force-torque-sensing-supply-chain': { title: 'Force/torque sensing supply chain', path: FORCE_TORQUE_PATH },
  'power-electronics-motor-control-supply-chain': { title: 'Power electronics and motor control supply chain', path: POWER_ELECTRONICS_PATH },
  'commercial-offers': { title: 'Commercial offers atlas (purchase, rental, RaaS and robot-delivered services)', path: OFFERS_PATH },
  'evaluated-configurations': { title: 'Benchmark protocols, evaluated configurations and source contrasts', path: CONFIGURATIONS_PATH },
  'benchmark-evidence-events': { title: 'Published changes to benchmark evidence', path: EVENTS_PATH },
});

const text = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
// A loader failure is atlas_unavailable; a bad id or filter is its own bounded error, never a partial answer.
async function evaluationTool(run) {
  try { return text(await run()); } catch (e) {
    if (e instanceof EvaluationInputError) return { ...text({ error: e.code, detail: e.detail ?? null }), isError: true };
    if (e instanceof HttpError) return { ...text({ error: 'atlas_unavailable' }), isError: true };
    throw e;
  }
}

// Input bounds (security CY-02, 1 Dec 2026), applied by the official SDK before any schema validation, for every caller
// with or without a credential. MAX_TOOL_INPUT_ELEMENTS counts every key and array item of one tool call's arguments,
// nested records included: the largest valid call is a query_evidence request with 100 values in each of the 12 filter
// fields (about 1,230 elements, measured in test/mcp-limits.test.js), so 1,500 keeps headroom while a crafted array or
// record can never make validation allocate more than that many issues. MAX_REQUEST_BODY_BYTES caps the streamed
// request body (the SDK default is 4 MiB); a declared larger Content-Length is refused before reading.
export const MAX_TOOL_INPUT_ELEMENTS = 1500;
export const MAX_REQUEST_BODY_BYTES = 64 * 1024;

// Catalogue tool annotations (MCP spec; added 25 Nov 2026). Private Planner write tools use separate annotations. Each catalogue tool only reads: it never writes, deletes or
// charges, and the same call returns the same answer for the same data and access. The world is closed: tools read
// this catalogue's own database and its own published atlases (fixed paths on whyhumanoid.com), never an arbitrary
// external source, so openWorldHint is false. The title is repeated in the annotations for clients that read it there.
export const READ_ONLY_ANNOTATIONS = Object.freeze({ readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });
const readOnly = (title) => ({ title, annotations: { title, ...READ_ONLY_ANNOTATIONS } });

// accessOfAccount: the central access decision (server/src/entitlements.js, accessOf) for the caller's account, or null.
export async function handleMcp(request, { db, now, authed, accessOfAccount, plannerCases = async () => [], fetchPublic, config, mailer, notify, plannerFileFetch, companyDocuments, contentScope = null }) {
  // A missing credential is a visitor (public values only); a wrong, revoked or expired one is refused.
  const hasCredential = request.headers.has('authorization');
  const account = hasCredential ? await authed(request, now) : null;
  if ((hasCredential || new URL(request.url).pathname === '/mcp/planner') && !account) throw new HttpError(401, 'authentication_required');
  const access = account ? await accessOfAccount(account) : { active: false, source: 'none' };
  const entitled = Boolean(access?.active && (!account?.oauthScopes || account.oauthScopes.includes('catalogue:read')));
  const scope = entitled ? 'full' : 'public';
  const fullReason = access?.source === 'internal' ? 'internal access' : 'active data subscription';

  const server = new McpServer(
    { name: 'whyhumanoid', version: '1.1.0' },
    {
      instructions:
        'Why Humanoid? research catalogue of humanoid robots, deployments, components, integrators, software, datasets, benchmarks, investment, other robots and reports. ' +
        `This connection reads ${entitled ? `the full catalogue (${fullReason})` : 'the public catalogue: free categories including Components in full, and Deployments at its public fields'}. ` +
        'Records are claims as recorded from public sources. Humanoid row responses include attribute-scoped verification metadata and comparison caveats. Pending_Audit is not verified; never infer an entire robot is verified from one attribute. ' +
        `Explicitly granted private Planner tools may prepare drafts, transfer user-authorised project media and request report review within their stated scopes; they never authorise payment. Fair use: ${USAGE_LIMITS.perMinute} requests a minute and ${USAGE_LIMITS.perDay} a day per API key. Support: ${SUPPORT_EMAIL}.`,
      maxToolInputElements: MAX_TOOL_INPUT_ELEMENTS,
    },
  );

  server.registerTool('list_categories', {
    ...readOnly('List categories'),
    description: 'The catalogue categories and tables, what each holds, and what this connection can read from each.',
    inputSchema: {},
  }, async () => text({
    scope,
    tables: publicDatasetList().filter((d) => d.offer).map((d) => ({ ...d, readable_here: d.access.full === 'public' || entitled ? 'all fields' : d.access.preview_rows === 'none' ? 'count only' : 'public fields' })),
    atlases: Object.entries(ATLASES).map(([id, a]) => ({ id, title: a.title, access: 'public' })),
    support: SUPPORT_EMAIL,
    verification_standard: publicVerificationStandard(),
  }));

  server.registerTool('search_catalogue', {
    ...readOnly('Search the catalogue'),
    description: 'Full-text search across the categories, with common tags. Subscribers search every field; others search the public values. Region words in English or Spanish (Europe/Europa, European Union/UE, Asia, Africa/África, Oceania/Oceanía, Americas/América, North America/Norteamérica, South America/Sudamérica, Latin America) match recorded geography only: company country, deployment country, a provider\'s stated service coverage or a report finding\'s geography (UN M49 regions; the EU as its 27 member states); each result says which field and country matched. Search by site or maker before reading a large atlas, inspect identity_disambiguation and identity_gap before assigning a model version, and treat incomplete: true as unread sources, not absence.',
    inputSchema: {
      query: z.string().max(200).describe('Words to look for'),
      category: z.string().max(40).optional().describe('Optional category id, e.g. deployments'),
      tags: z.string().max(400).optional().describe('Optional comma-separated tag ids from earlier results'),
      page: z.number().int().min(1).max(50).optional().describe('Optional results page, from 1 to 50; default 1'),
    },
  }, async ({ query, category, tags, page }) => text(await search(db, { companyDocuments, fetchPublic, scope: entitled ? 'full' : 'preview', q: query, tags: tags ?? '', category: category ?? '', page: String(page ?? 1) })));

  server.registerTool('get_rows', {
    ...readOnly('Read rows of a table'),
    description: 'Rows of one table (ids from list_categories), in catalogue order, optionally filtered by text. Free tables return every field; Deployments returns every field with an active subscription and its public fields otherwise. Components is free in full. The table deployment-updates (deployment case history milestones) also takes the history filters deployment_id, change_type, basis with from and to, include_uncertain, company, robot, sector and country, the same as GET /v1/datasets/deployment-updates; they are ignored for every other table.',
    inputSchema: {
      table: z.string().max(40).describe('Table id, e.g. deployments, hardware, humanoids, software'),
      query: z.string().max(100).optional().describe('Optional text to search within row values, up to 100 characters; ignores case for A-Z letters'),
      limit: z.number().int().min(1).max(100).optional().describe('Optional number of rows to return, from 1 to 100; default 25'),
      offset: z.number().int().min(0).max(100000).optional().describe('Optional number of rows to skip before returning, from 0 to 100000; default 0'),
      deployment_id: z.string().max(200).optional().describe('deployment-updates only: the milestones of one deployment case (its deployment_id); subscribers also get its case history'),
      change_type: z.union([z.string().max(60), z.array(z.string().max(60)).max(7)]).optional().describe(`deployment-updates only: one change type or a list (any of them matches): ${CHANGE_TYPES.join(', ')}`),
      basis: z.string().max(10).optional().describe('deployment-updates only: date basis for from and to, product (first publication on Why Humanoid?; historical backfill never matches) or source (source publication date)'),
      from: z.string().max(10).optional().describe('deployment-updates only: start of the date range, YYYY, YYYY-MM or YYYY-MM-DD; needs basis'),
      to: z.string().max(10).optional().describe('deployment-updates only: end of the date range, YYYY, YYYY-MM or YYYY-MM-DD; needs basis'),
      include_uncertain: z.boolean().optional().describe('deployment-updates only: keep source dates that only partly overlap the range, marked match uncertain; default true'),
      company: z.string().max(200).optional().describe('deployment-updates only: organisation or maker named by the milestone records (public field values)'),
      robot: z.string().max(200).optional().describe('deployment-updates only: robot model named by the milestone records (public field values)'),
      sector: z.string().max(200).optional().describe('deployment-updates only: sector of the milestone records, as recorded'),
      country: z.string().max(200).optional().describe('deployment-updates only: deployment country of the milestone records, as recorded'),
    },
  }, async ({ table, query, limit = 25, offset = 0, ...history }) => {
    const spec = DATASETS_BY_ID.get(table);
    if (!spec || spec.offer === false) return text({ error: 'unknown_table' });
    // Deployment Updates (1 Dec 2026): the shared history model with the same access rule and filters as HTTP.
    if (spec.id === 'deployment-updates') {
      const result = await queryUpdates(db, { scope: entitled ? 'full' : 'public', params: { ...history, q: query, limit, offset } });
      if (!result.ok) return text({ error: result.error, detail: result.detail });
      const { ok, ...page } = result;
      return text({ table: spec.id, fields: entitled ? 'all' : 'public', ...(entitled ? {} : { public_fields: spec.publicFields ?? null, note: 'Public fields only. Summaries, limitations and the case history come with the data subscription (US$100 per year).' }), ...page });
    }
    const q = (query ?? '').trim() || null;
    if (entitled || canReadFull(spec.id, { entitled: false })) {
      const page = await queryDatasetRows(db, spec.id, { limit, offset, q, publicValues: !entitled });
      return text({ table: spec.id, fields: entitled ? 'all' : 'public', ...page, limit, offset, ...(spec.id === 'humanoids' ? { verification: verificationForRows(page.rows, new Date(now * 1000).toISOString().slice(0, 10)) } : {}) });
    }
    // No subscription: exactly the public rows the preview route serves, never the stored full values.
    if (publicRowLimit(spec) === 0) return text({ table: spec.id, fields: 'none', note: 'This table is counted only; its rows come with the data subscription.' });
    const preview = await queryPreview(db, spec);
    const rows = q ? preview.rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q.toLowerCase())) : preview.rows;
    return text({ table: spec.id, fields: 'public', public_fields: spec.publicFields ?? null, total: rows.length, rows: rows.slice(offset, offset + limit), limit, offset, note: 'Public fields only. Every field comes with the data subscription (US$100 per year).' });
  });

  server.registerTool('get_atlas', {
    ...readOnly('Read a published atlas'),
    description: 'Use commercial-evidence with optional profile (buyer, supplier or event type) for dated customer commitments and follow-up signals. Use deployment-data-pilot to read six reviewed cases, their evidence status, sources and what remains open for each. ' +
      'A published snapshot: evaluated-configurations (benchmark protocols, evaluated configurations and source contrasts; filters and comparison in get_evaluated_configurations and compare_evaluated_results), benchmark-evidence-events (published changes to benchmark evidence), deployment-robot-types (every Deployments case and every Other Robots atlas case once, as humanoid, other, both or not established, with the documented or reading basis of each type and the source and scope of each collection; optional scope, task, family, sector, country and status filters; Deployments aggregates do not include the atlas-only cases), deployment-programs (reviewed programme-to-case grouping, robot families, attributed operational/commercial/lifecycle markers; optional program, family and phase filters; marker dates are source dates, not assumed start dates; source records are available through get_rows), software (reviewed model/tool profiles with version, requirements, claim kinds, robot relations and sources; optional exact profile id), datasets, benchmarks, simulators, reports (research conclusions), integrators, evolution (the seven charts) other-robots (structured models, cases, providers, links, families and workflows with sources and limitations) commercial-offers (offers, charges, responsibilities and evidence), manufacturing (company/factory/model-scoped claims: stated capacity, reported production and shipments, cadence and targets), or actuation-supply-chain (two illustrative branches, permanent-magnet motor and geared transmission: nodes for catalogue products, material and part families, processes and equipment; relations labelled documented_relationship, general_dependency or hypothesis; optional exact node or component filter), or tactile-sensing-supply-chain (two frozen reference designs, DIGIT optical and AnySkin magnetic, each with its revision, licence and source revision: parts, materials, processes, equipment, firmware and signal outputs; same evidence labels and optional exact node or component filter; a context-only product returns its branch marked context_only, never the bill of materials of another design), or battery-supply-chain (cell-to-pack integration in two scopes that never mix: an illustrative architecture of generic blocks and sourced assembly checks, and the TI TIDA-010208 BMS reference design frozen to its guide, BOM rev E1 and schematic rev E1; each branch has its own design root, and a catalogue product inside the reference design is an identified constituent returned with component_role identified_constituent and its board-level role, never the other board parts as parts of the product; a context product returns its branch only with component_role context_only; same evidence labels and optional exact node or component filter; no voltage, capacity, cost, safety or certification values), or force-torque-sensing-supply-chain (six-axis force/torque sensing with silicon strain gauges in two scopes that never mix: the ATI family architecture, with no catalogue constituent, and the DAQ F/T system as manual 9620-05-DAQ-25 Figure 2.1 illustrates it; each node has a scope_level of family, illustrated_configuration or serial_specific, and calibration and its file are serial-specific with no coefficients reproduced or inferred; catalogue sensors are context only, returned with component_role context_only and their branch only; bias is subtracted from the six channels before matrix conversion; same evidence labels and optional exact node or component filter; no range, overload, accuracy, resolution, sampling or price values), or power-electronics-motor-control-supply-chain (one documented three-phase motor-drive evaluation board, the ST EVSPIN32G4 with heatsink as manual UM2850 Rev 1 documents it, with the current STSPIN32G4 datasheet cited only for the functions inside the IC; every node has a population: system, fitted, not_mounted, open_by_default, embedded_in_ic, firmware_dependent, alternative_configuration or external, and unfitted, open or alternative items are never joined as installed parts; the catalogue IC STSPIN32G4 is an identified constituent returned with component_role identified_constituent, its board-level role and the functions it integrates, never the external MOSFETs or other board parts as its own; the comparator overcurrent protection needs firmware configuration and the installed firmware is unknown; same evidence labels and optional exact node or component filter; no motor-drive performance, rating, safety or certification claims; nominal rail labels identify circuit roles only). A general dependency explains a family, not a product bill of materials or supplier; a hypothesis is not established; its generic family, process and equipment nodes are counted separately from catalogue product records, and linked product or material examples keep their catalogue record. Manufacturing metric and evidence fields distinguish plans from reported results; these are source claims, not independently audited output. Keep original units and dates; never annualise or sum capacities. Public for everyone. Legacy Other Robots rows remain in get_rows.',
    inputSchema: z.object({ name: z.enum(Object.keys(ATLASES)).describe(`Atlas to read: ${Object.keys(ATLASES).join(', ')}`), program: z.string().max(80).optional().describe('deployment-programs only: exact program filter; omit for all reviewed programmes'), family: z.string().max(80).optional().describe('deployment-programs or deployment-robot-types only: exact family filter (programme family, or robot family such as humanoid, legged-inspection, drones-delivery); omit for all'), scope: z.enum(['all', 'humanoid', 'other']).optional().describe('deployment-robot-types only: all, humanoid or other'), task: z.string().max(40).optional().describe('deployment-robot-types only: task key, e.g. deliver, inspect, transport, manipulate, material_handling'), sector: z.string().max(80).optional().describe('deployment-robot-types only: exact sector key as listed'), country: z.string().max(80).optional().describe('deployment-robot-types only: exact country as listed'), status: z.string().max(20).optional().describe('deployment-robot-types only: op, pilot, ann, unc, research or undated'), phase: z.string().max(80).optional().describe('deployment-programs only: exact phase filter; omit for all reviewed programmes'), profile: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(80).optional().describe('commercial-evidence: lower-case search slug such as gxo or expansion-reported. For software: exact profile id, e.g. helix-02, openvla, v-jepa-2; omit for all reviewed profiles'), node: z.string().max(80).optional().describe('actuation-supply-chain, tactile-sensing-supply-chain, battery-supply-chain, force-torque-sensing-supply-chain or power-electronics-motor-control-supply-chain only: exact node id (asc_n_..., tsc_n_..., bsc_n_..., ftsc_n_... or pesc_n_...), returns the node, its relations, the nodes at the other end and their branches (and metrics, for actuation)'), component: z.string().max(20).optional().describe('actuation-supply-chain, tactile-sensing-supply-chain, battery-supply-chain, force-torque-sensing-supply-chain or power-electronics-motor-control-supply-chain only: exact Components id CMP-..., returns the nodes that reference it and their neighbourhood, or a context product\'s branch only') }).strict(),
  }, async ({ name, profile, program, family, phase, node, component, scope, task, sector, country, status }) => {
    if ([scope, task, sector, country, status].some((v) => v !== undefined) && name !== 'deployment-robot-types') return { ...text({ error: 'unsupported_atlas_parameters' }), isError: true };
    if (name === 'deployment-robot-types') {
      if ([profile, program, phase, node, component].some((v) => v !== undefined)) return { ...text({ error: 'unsupported_atlas_parameters' }), isError: true };
      let snapshot; try { snapshot = await readPublicRobotScope(fetchPublic); } catch { return { ...text({ error: 'atlas_unavailable' }), isError: true }; }
      const q = Object.fromEntries(Object.entries({ scope, task, family, sector, country, status }).filter(([, v]) => v !== undefined));
      if (!Object.keys(q).length) return text(snapshot);
      try { return text(filterRobotScope(snapshot, q)); } catch { return { ...text({ error: 'unsupported_atlas_parameters' }), isError: true }; }
    }
    if ([program,family,phase].some(v=>v!==undefined) && name!=='deployment-programs') return { ...text({ error: 'unsupported_atlas_parameters' }), isError: true };
    const graph = { 'actuation-supply-chain': actuationAnswer, 'tactile-sensing-supply-chain': tactileAnswer, 'battery-supply-chain': batteryAnswer, 'force-torque-sensing-supply-chain': forceTorqueAnswer, 'power-electronics-motor-control-supply-chain': powerElectronicsAnswer }[name];
    if ([node, component].some((v) => v !== undefined) && !graph) return { ...text({ error: 'unsupported_atlas_parameters' }), isError: true };
    if (graph) {
      if (profile !== undefined || (node !== undefined && component !== undefined)) return { ...text({ error: 'unsupported_atlas_parameters' }), isError: true };
      try { return text(await graph(fetchPublic, { ...(node !== undefined ? { node } : {}), ...(component !== undefined ? { component } : {}) })); }
      catch (e) { return { ...text({ error: e?.code ?? 'atlas_unavailable' }), isError: true }; }
    }
    if (name==='deployment-programs') {
      if (profile!==undefined) return { ...text({ error: 'unsupported_atlas_parameters' }), isError: true };
      let snapshot; try { snapshot=await readPublicProgrammes(fetchPublic); } catch { return { ...text({ error:'atlas_unavailable' }), isError:true }; }
      try { return text(filterProgrammes(snapshot,{program,family,phase})); } catch { return { ...text({ error:'unsupported_atlas_parameters' }), isError:true }; }
    }
    if (name === COMMERCIAL_ATLAS.id) {
      const result = readCommercial(profile);
      return result ? text(result) : { ...text({ error: 'unsupported_atlas_parameters' }), isError: true };
    }
    if (profile !== undefined && name !== 'software') return { ...text({ error: 'unsupported_atlas_parameters' }), isError: true };
    if (name === DEPLOYMENT_DATA_PILOT_ATLAS.id) return text(DEPLOYMENT_DATA_PILOT);
    if (name === 'software') {
      try { return text(await readPublicSoftware(fetchPublic, { profile })); }
      catch { return { ...text({ error: 'atlas_unavailable' }), isError: true }; }
    }
    if (name === 'other-robots') {
      try { return text(await readPublicOtherRobots(fetchPublic)); }
      catch { return { ...text({ error: 'atlas_unavailable' }), isError: true }; }
    }
    if (name === 'manufacturing') {
      try { return text(await readPublicManufacturing(fetchPublic)); }
      catch { return { ...text({ error: 'atlas_unavailable' }), isError: true }; }
    }
    if (name === 'commercial-offers') {
      try { return text(await readPublicOffers(fetchPublic)); }
      catch { return { ...text({ error: 'atlas_unavailable' }), isError: true }; }
    }
    if (name === 'evaluated-configurations') return evaluationTool(async () => queryEvaluations(await readEvaluations(fetchPublic), {}));
    if (name === 'benchmark-evidence-events') return evaluationTool(async () => queryEvents(await readEvidenceEvents(fetchPublic), {}));
    if (!fetchPublic) return text({ error: 'atlas_unavailable' });
    const response = await fetchPublic(ATLASES[name].path);
    if (!response.ok) return text({ error: 'atlas_unavailable', status: response.status });
    return { content: [{ type: 'text', text: await response.text() }] };
  });

  // Evaluated configurations (WH-EVAL3, 7 Dec 2026): the same validated snapshot and service as the HTTP routes.
  server.registerTool('get_evaluated_configurations', {
    ...readOnly('Read evaluated configurations'),
    description: 'Agent roles (code generation, policy training, online orchestration, action production; development and runtime separate) and eight operating dependencies per configuration where documented; verification methods (assessor, signal, criterion, metric and denominator, attempt policy, retry budget and scope, time window, preparation and reset, verdict quality); and derived metrics computed from a reviewed partition of source counts with formula, numerator, denominator and population (a pooled count is never one agent\'s). Also: benchmark protocols (with lineage: an adaptation is never its original), the evaluated configurations behind published results (robot/embodiment, hands/grippers, sensors, model/policy, reasoning settings, harness/runtime, tools/controller, adaptation/practice, time budget, model-call budget, task/objects; each with basis source_stated, not_established or not_applicable, its locator and missing reason) and reviewed source contrasts. Run date, source publication date, checked date and product publication are separate. A not_established factor is unknown, never equal and never zero. A published benchmark without curated configurations returns coverage_gap (code no_curated_configuration_snapshot) with empty lists, which is not a zero result. At most one filter. Public for everyone; same as GET /v1/atlases/evaluated-configurations.',
    inputSchema: {
      benchmark: z.string().max(90).optional().describe('Benchmark id bm-...'),
      protocol: z.string().max(90).optional().describe('Protocol id bp-...'),
      configuration: z.string().max(90).optional().describe('Configuration id cfg-...'),
      result: z.string().max(130).optional().describe('Result id res-...'),
    },
  }, async (args) => evaluationTool(async () => answerEvaluations(fetchPublic, drop(args))));
  server.registerTool('compare_evaluated_results', {
    ...readOnly('Compare two evaluated results'),
    description: 'Whether two published results may be compared, and on what terms: not_comparable (different protocol, measure, task scope or comparability group, with reasons), comparable_measure_configuration_unknown, comparable_measure_verification_unknown (assessor, attempt policy, retry budget or denominator not known to match; a different verifier, retry policy or denominator is not_comparable), source_contrast (a source shows both, but it is not a controlled comparison), comparable_within_scope, or controlled_comparison only when a reviewed single-factor isolation holds and nothing else differs or is unknown. Lists the differing and unknown factors. Never a ranking, a cause the source does not isolate, transfer to another robot or readiness. Progress is not completion; preference is not success. Same as GET /v1/evaluations/compare.',
    inputSchema: { a: z.string().max(130).describe('First result id res-...'), b: z.string().max(130).describe('Second result id res-...') },
  }, async ({ a, b }) => evaluationTool(async () => compareEvaluations(await readEvaluations(fetchPublic), a, b)));
  server.registerTool('benchmark_evidence_events', {
    ...readOnly('Benchmark evidence changes'),
    description: 'Published changes to benchmark evidence, newest first: coverage expansion, measured change (same protocol, configuration and task; no cause attributed), correction, revision and withdrawal. Historical baseline milestones are history, never new; a product update counts from its publication receipt (first_published_at). Withdrawn values disappear from earlier milestones. Same as GET /v1/atlases/benchmark-evidence-events.',
    inputSchema: { benchmark: z.string().max(90).optional().describe('Benchmark id bm-...; omit for all') },
  }, async (args) => evaluationTool(async () => queryEvents(await readEvidenceEvents(fetchPublic), drop(args))));

  // Commercial offers (2 Dec 2026): the same deterministic service as /v1/offers, over the validated public snapshot.
  const offerTool = async (run) => {
    let ix;
    try { ix = offerIndex(await readPublicOffers(fetchPublic)); } catch { return { ...text({ error: 'atlas_unavailable' }), isError: true }; }
    try { return text(run(ix)); } catch (e) {
      if (e instanceof OfferInputError) return { ...text({ error: e.code, detail: e.detail ?? null }), isError: true };
      throw e;
    }
  };
  const drop = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  server.registerTool('find_offers', {
    ...readOnly('Find commercial offers'),
    description: 'Ways to obtain a robot or a robot-delivered result, as their sources state them: equipment purchase, rental, RaaS and robotized services, each with its provider, task, territory basis and price status. Filters are strict and bounded; results are ordered by offer id, never ranked. territory_match separates stated coverage from documented project countries and not established. Public for everyone.',
    inputSchema: {
      q: z.string().max(100).optional().describe('Words that must all appear in the title, provider, task, sector, environment or deliverable. If the whole text is a reviewed task phrase in English or Spanish (e.g. industrial inspection rounds, rondas de inspección industrial), it selects that task instead and task_resolution says so'),
      task: z.string().max(80).optional().describe('Reviewed task id task_<slug>_v<n>, or its exact reviewed phrase in English or Spanish; each result lists the task ids present (tasks)'),
      modality: z.enum(Object.keys(MODALITIES)).optional().describe(`Acquisition mode: ${Object.keys(MODALITIES).join(', ')}`),
      territory: z.string().length(2).optional().describe('ISO 3166-1 alpha-2 country code; offers outside a stated territory are counted in excluded'),
      provider: z.string().max(220).optional().describe('provider_ref: other_provider:OR-P-..., integrator:int_... or organisation_url:https://...'),
      model: z.string().max(100).optional().describe('humanoid:<catalogue id> or other_robot_model:OR-M-...; family refs are marked model_family'),
      operation: z.enum(Object.keys(PARTY_ROLES)).optional().describe('Who does day-to-day operation: provider, customer, third_party, shared, unknown'),
      status: z.enum(Object.keys(OFFER_STATUS)).optional().describe(`Offer status: ${Object.keys(OFFER_STATUS).join(', ')}`),
      include_withdrawn: z.boolean().optional().describe('Include withdrawn offers; default false'),
      as_of: z.string().max(10).optional().describe('Date the validity windows are checked against, YYYY-MM-DD; default the snapshot date'),
      limit: z.number().int().min(1).max(FIND_LIMIT.max).optional().describe(`Offers to return, 1 to ${FIND_LIMIT.max}; default ${FIND_LIMIT.default}`),
      offset: z.number().int().min(0).max(100000).optional().describe('Offers to skip before returning; default 0'),
    },
  }, async (args) => offerTool((ix) => findOffers(ix, drop(args))));
  server.registerTool('get_offer', {
    ...readOnly('Read one commercial offer'),
    description: 'One offer (its current version) or one exact version: conditions, every charge, the responsibility matrix (who owns, operates, maintains...), every source with its checked date, the version history and typed gaps. Not a quotation or an availability check.',
    inputSchema: { id: z.string().max(170).describe('Offer id (off_...) or offer version id (ofv_..._v<n>)') },
  }, async ({ id }) => offerTool((ix) => getOffer(ix, id)));
  server.registerTool('compare_offers', {
    ...readOnly('Compare commercial offers'),
    description: `Compare ${COMPARE_SIZE.min} to ${COMPARE_SIZE.max} offers for one request. Returns technical fit, commercial eligibility, validity at as_of and economics separately: supplier charge components with typed missing reasons, a supplier charge subtotal only when charge_comparability holds (task supplied and matching, complete charges, one currency and tax basis, known minimum commitments, same acceptance units, valid offers), and costs the customer keeps as customer_retained_cost_not_modelled. total_customer_cost is always null and decision_comparability always false in this version. Never a ranking or a winner; unknown is never zero or an exclusion.`,
    inputSchema: {
      offers: z.array(z.string().max(170)).min(COMPARE_SIZE.min).max(COMPARE_SIZE.max).describe('Offer ids (off_...) or offer version ids (ofv_..._v<n>) to compare'),
      task: z.string().max(80).optional().describe('Reviewed task id task_<slug>_v<n> the work must match'),
      territory: z.string().length(2).optional().describe('ISO 3166-1 alpha-2 country code'),
      period_months: z.number().int().min(1).max(240).optional().describe('Period of the comparison in months, 1 to 240'),
      robots: z.number().int().min(1).max(10000).optional().describe('Robots or systems needed'),
      output_quantity: z.number().int().min(1).max(100000000).optional().describe('Accepted outputs over the period; needs output_unit'),
      output_unit: z.enum(['accepted_inspection', 'accepted_output']).optional().describe('Unit of output_quantity: accepted_inspection or accepted_output'),
      operating_hours: z.number().int().min(1).max(10000000).optional().describe('System hours over the period'),
      as_of: z.string().max(10).optional().describe('Date the validity windows are checked against, YYYY-MM-DD; default the snapshot date'),
    },
  }, async (args) => offerTool((ix) => compareOffers(ix, drop(args))));
  server.registerTool('offer_changes', {
    ...readOnly('Commercial offer changes'),
    description: 'New offers, new versions and withdrawals. basis recorded (when the research recorded a version) or published (when first verified live on Why Humanoid?; versions without a publication time never match and are counted).',
    inputSchema: {
      offer: z.string().max(170).optional().describe('One offer id (off_...)'),
      basis: z.enum(['recorded', 'published']).optional().describe('Date basis: recorded (research) or published (first verified live); default recorded'),
      since: z.string().max(10).optional().describe('Earliest date on that basis, YYYY-MM-DD'),
      limit: z.number().int().min(1).max(CHANGES_LIMIT.max).optional().describe(`Changes to return, 1 to ${CHANGES_LIMIT.max}; default ${CHANGES_LIMIT.default}`),
      offset: z.number().int().min(0).max(100000).optional().describe('Changes to skip before returning; default 0'),
    },
  }, async (args) => offerTool((ix) => offerChanges(ix, drop(args))));

  // Robot tasks and agent capabilities (17 Dec 2026): the same service as GET /v1/capabilities.
  registerCapabilityTool(server, { fetchPublic, readOnly });

  server.registerTool('get_relations', {
    ...readOnly('Read the relations graph'),
    description: 'Links between deployment records, catalogue robots and companies, and the documented component-robot relations (component_robot: relation id, component and robot ids, evidence status, sources and limits). Subscribers get the full deployments graph; others the graph built from public values.',
    inputSchema: {},
  }, async () => {
    const data = await readRelations(db, entitled ? 'full' : 'preview');
    return data ? { content: [{ type: 'text', text: data }] } : text({ error: 'relations_not_ready' });
  });

  server.registerTool('query_evidence', {
    ...readOnly('Query public evidence with semantic controls'),
    description: 'Deterministic public evidence operations: aggregate (distinct cases or records), latest_evidence (publication cutoff), assess_version_transfer, assess_delivery_autonomy, assess_task and known_at. Always public scope, including for subscribers. Returns canonical rows, typed evidence gaps, references and snapshot hashes. No arbitrary SQL or general natural-language input. Read /v1/evidence/contract and https://whyhumanoid.com/evidence/ for fields and examples.',
    inputSchema: { request: z.record(z.string(), z.unknown()).describe('Structured operation from /v1/evidence/contract; e.g. {"operation":"aggregate","metrics":["cases","records"]}') },
  }, async ({request}) => text(await queryEvidence(db,request)));

  server.registerTool('account_status', {
    ...readOnly('Account status'),
    description: 'Whether this connection reads the full catalogue (an active data subscription or internal access), and the fair-use limits.',
    inputSchema: {},
  }, async () => text({ authenticated: Boolean(account), credential: account?.kind ?? null, subscription_active: entitled && access.source === 'subscription', full_access: entitled, access: entitled ? access.source : 'public', limits: USAGE_LIMITS, manage: `${config.appUrl}#account`, support: SUPPORT_EMAIL }));

  // Deployment Planner (2 Dec 2026): only for an API key with at least one active planner:read grant. Each call checks
  // the grant again, so a revocation applies to the next call.
  const granted = await plannerCases(account);
  if (granted.length) {
    const PLAN_ANNOTATIONS = { ...READ_ONLY_ANNOTATIONS, idempotentHint: true };
    const planCase = async (caseId) => {
      try { return await caseView(db, await readableCase(db, account, caseId), now, { config }); } catch (e) { if (e instanceof HttpError && e.status === 404) return null; throw e; }
    };
    const caseInput = { case_id: z.string().regex(/^case_[A-Za-z0-9_-]{6,64}$/).describe(`Deployment Planner case id granted to this key: ${granted.join(', ')}`) };
    server.registerTool('get_deployment_plan', {
      title: 'Read a deployment plan', annotations: { title: 'Read a deployment plan', ...PLAN_ANNOTATIONS },
      description: 'A private Deployment Planner case this API key was granted (planner:read): context, tasks, requirements, actions, milestones, options, assumptions, scenarios, pilot, decisions, review needs and recent changes. Owner records are the company\'s working plan, not professionally reviewed; declared progress is as entered. Read-only.',
      inputSchema: caseInput,
    }, async ({ case_id: id }) => { const v = await planCase(id); return v ? text(agentPlan(v)) : { ...text({ error: 'case_not_found' }), isError: true }; });
    server.registerTool('get_deployment_plan_gaps', {
      title: 'Gaps in a deployment plan', annotations: { title: 'Gaps in a deployment plan', ...PLAN_ANNOTATIONS },
      description: 'What a granted Deployment Planner case does not establish yet: requirement unknowns and conflicts, open questions, blocked or overdue actions, missing owners or dates, options without cost values, assumptions to check, scenario outputs that are not estimable, an incomplete pilot and review needs. Never a score. Read-only.',
      inputSchema: caseInput,
    }, async ({ case_id: id }) => { const v = await planCase(id); return v ? text(planGaps(v)) : { ...text({ error: 'case_not_found' }), isError: true }; });
  }

  // Watchlists (WH-WATCHLISTS-20261207): private list tools only for a connection with explicit watchlist access.
  await registerWatchlistTools(server, { db, account, now, fetchPublic, scope: contentScope ? await contentScope(account) : scope });

  await registerIntakeTools(server,{db,config,account,now,cases:granted,model:()=>plannerModel(config),mailer,notify,plannerFileFetch});
  // WH-EVAL3: acceptance-trial drafts of granted cases (read with planner:read; write tools only with the write scope).
  await registerAcceptanceTools(server, { db, config, account, now, cases: granted, fetchPublic });

  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: MAX_REQUEST_BODY_BYTES });
  await server.connect(transport);
  const response = await transport.handleRequest(request);
  const headers = new Headers(response.headers);
  headers.set('cache-control', 'private, no-store');
  headers.set('vary', 'Authorization');
  return new Response(response.body, { status: response.status, headers });
}
