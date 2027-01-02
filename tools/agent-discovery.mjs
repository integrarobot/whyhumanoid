import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../server/src/access/matrix.js';
import { USAGE_LIMITS } from '../server/src/usage.js';
import { loadWiki } from './wiki-model.mjs';
import { wikiLlmsEntries } from './wiki-view.mjs';
import { capabilitiesGuide } from './capabilities-view.mjs';

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const registry = readJson('../ops/mcp-registry/server.json');
const tools = readJson('./mcp-public-tools.json');
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const fence = '```';
const tagExample = 'platform:bipedal,hq:united_states';
const searchArgs = { query: '', category: 'humanoids', tags: tagExample, page: 1 };
const rowArgs = { table: 'humanoids', query: 'Atlas', limit: 10, offset: 0 };
const payloadField = 'payload_sustained_bilateral_kg';
const searchableTags = {
  companyCountry: 'hq:united_states',
  deploymentCountry: 'site:united_states',
  robotPlatform: 'platform:bipedal',
};

const publicAccess = 'Public access needs no account or key. The whole catalogue is free, including complete Deployments with every case, its full detail and its case history, and Components, on the web, in the app, through the API, MCP and the CLI. Explicit /preview endpoints keep returning public summaries. Private Planner projects, personal watchlists and account API keys stay private to their owner; agent access to a private case needs its own permission.';
const robotFirst = (site) => `## Robot-first discovery

Start from a robot when the question is "who uses this robot, and how?". [Robot deployments index](${site}/data/robot-deployments.json) lists each catalogue robot once with \`id\`, \`name\`, \`lab\` (maker), \`path\` (its permanent page), \`cases\` (each with \`id\`, \`path\`, \`status\` and \`rows\`, the Deployments records behind the case), \`family_cases\` (kept separate), \`integrators\` and \`evidence\`. Count unique cases that name the exact model. Never add \`family_cases\` to that count: a case that names only a maker or family is not evidence for a specific model. Never count plans, announcements or records as operation; read each case's \`status\` as its sources state it. Open a case at its public page or at ${site}/app/#case/<deployment_id> for the full detail, free.
`;
const evidence = 'Catalogue entries report what their sources say. Check the original source, date, model and test conditions. Missing values are left blank or marked as unknown.';
const payloadNote = `Humanoid row responses include verification.by_row_id keyed by the unchanged row id. Read metrics.${payloadField} for sustained bilateral payload; Pending_Audit and not_disclosed are not zero. Do not parse the legacy Payload/carry (kg) string into this metric. Apply client-side thresholds only to this exact metric with its evidence tier, freshness and conditions; compare only matching reviewed comparison_group values. Peak, single-arm and unclassified payload remain separate. The server has no numeric payload filter.`;
const tagNote = 'Use comma-separated IDs from earlier search facets in tags. The hq: prefix filters company country, site: filters deployment country, and platform: filters robot mobility. Only records with the corresponding tags can match.';

const evaluationsGuide = (site, api) => `## Evaluated configurations and comparable results

Benchmark results are read with the conditions behind them: robot/embodiment, end effectors, sensors, model/policy, reasoning settings, harness/runtime, tools/controller, adaptation/practice, time and model-call budgets, and task/objects, each stated by the source, not established or not applicable, with its locator. Run date, source publication date, checked date and product publication time are separate. HTTP: \`GET ${api}/v1/atlases/evaluated-configurations\` (one of \`benchmark\`, \`protocol\`, \`configuration\`, \`result\`), \`GET ${api}/v1/evaluations/compare?a=<res-…>&b=<res-…>\` and \`GET ${api}/v1/atlases/benchmark-evidence-events\` (\`benchmark\`). MCP: \`get_evaluated_configurations\`, \`compare_evaluated_results\`, \`benchmark_evidence_events\`. CLI: \`evaluations\`, \`compare-results\`, \`evidence-events\`. A source contrast is not a controlled comparison; a factor not established is unknown, never equal. No ranking, no cause the source does not isolate, no transfer to another robot and no readiness claim. Progress is not completion and preference is not success. Public; see ${site}/benchmarks/.
`;

const decisionGuide = site => `## Project-specific integrator decision matrix

Read the [decision matrix](${site}/integrators/#decision-framework), [versioned method](${site}/data/integrators/decision-framework.json), [blank private worksheet](${site}/data/integrators/decision-worksheet.json) and [structural schema](${site}/data/integrators/decision-worksheet.schema.json). Keep project evidence privately. The [pure JavaScript rules](${site}/assets/integrator-decision-core.js) export parseWorksheet(text, framework), evaluateWorksheet(worksheet, framework), newProvider(framework, id, name) and scopeKey(worksheet). Capture source, locator, publication/observation date, checking date, attribution, conditions and limits. Source references are not independently verified. Record reviewed_scope=scopeKey(worksheet) after reviewing the actual scope and must-haves. Unknown/conflicting mandatory items require resolution; a failed requirement cannot be offset by other strengths. Passing gates permits a scoped pilot, not automatic procurement; rollout needs buyer-accepted results for the same scope. Static method files do not add an API endpoint or MCP tool. get_atlas(integrators) remains catalogue evidence. No global rating or invented supplier grades.

The [integrator evidence review](${site}/integrators/evidence-review/) applies the eight criteria to every catalogue provider; fetch the same content as [static JSON](${site}/data/integrators/decision-assessments.json). Each provider x criterion record gives coverage (limited, stated_only or unknown), a summary, addressed sub-criteria with basis reported or stated, unresolved sub-criteria with reasons, a buyer question and cited evidence. Each evidence item is an exact excerpt of a catalogue, capability or project record (curated text, not a verbatim quote of the original page), with attribution relative to the assessed provider, claim kind (offer, plan_or_target and agreement are never achieved results), the date its sources were last checked for the catalogue and the source links. Coverage describes the sources, not supplier quality; there are no scores, ranks or winners and no criterion is marked met. It is not a project assessment: gates, task, site and suitability stay unknown, and unknown means not shown in the reviewed sources, not a failure. It is a static file, not an API endpoint or MCP tool.
`;

function dataSupplyGuide(site, api) {
  return `## Robotics Data Supply

Read the [data provider profiles](${site}/datasets/#data-supply) as structured records in \`data_supply.providers\` from \`GET ${api}/v1/atlases/datasets\`, or MCP \`get_atlas\` with \`{"name":"datasets"}\`. The existing call returns the complete public atlas; filter the provider array locally. CLI: \`atlas datasets\`.

Profiles keep provider IDs, services, capture methods, signals, tasks, access conditions, sources with field-level support, review dates and exact linked resource IDs. Provider capabilities are claims, not tested performance, guaranteed availability or quotations. Signals may belong to different configurations. Null means unknown; collection geography is distinct from service coverage. \`data_supply.counts.providers\` counts organisations separately from \`counts.resources\`; do not add them as independent corpora or infer named buyers from technical fit.

`;
}

function llms(site, api, mcp, answers = []) {
  const summaries = {
    humanoids: 'Public robot specifications, manufacturers, market information and links to sources where recorded.',
    deployments: 'Reported use, pilots and announcements, with their sources and evidence.',
    components: 'Hardware and software building blocks, specifications and documented constraints.',
    integrators: 'Providers, supported platforms, territories and evidence of integration capabilities.',
    software: 'Robot foundation models, vision-language-action models, world models and tools.',
    simulators: 'Robot and physics simulators, source-linked profiles, experiments and execution requirements.',
    datasets: 'Robot learning resources and source-reviewed data suppliers, their services, signals and conditions where known.',
    benchmarks: 'Robotics evaluations, reported results and the evidence behind them.',
    investment: 'Listed companies with robotics exposure and recorded humanoid-maker funding.',
    'other-robots': 'Service, industrial and educational robots beyond humanoids.',
    reports: 'Research findings, differences and assumptions across published reports.',
  };
  const additional = [
    { label: '1X NEO at home', path: '/data/robots/1x-neo-home.json', summary: 'Public editorial JSON with dated rollout phases, purchase conditions, software, maker tests, media, recipient accounts and separate household observations. See /neo/ for the story and /neo/feed.xml for changes. Unknown quantities are null.' },
    { label: 'Manufacturing capacity and production', path: '/companies/#manufacturing-coverage', summary: 'Source-linked claims by manufacturer, facility and model: stated capacity, reported production and shipments, cadence and targets kept separate. Public HTTP /v1/atlases/manufacturing and MCP get_atlas with name manufacturing return the same dated claims, original units, qualifiers and limitations.' },
    { label: 'Reviewed deployment programmes', path: '/data/deployments/programs.json', summary: 'Programme-to-case grouping and reviewed progress markers, shared by the matrix, API and MCP; resolve evidence IDs through Deployments public records.' },
    { label: 'Structured Other Robots atlas', path: '/data/other-robots/atlas.json', summary: 'Models, cases, providers, links, families and workflows with sources, limitations and a content hash; also available through HTTP and MCP get_atlas with name other-robots. The legacy table stays separate.' },
    { label: 'Commercial offers', path: '/offers/', summary: 'Purchase, rental, RaaS and robot-delivered service offers as their sources state them: charges, who owns, operates and maintains, territory basis, sources and gaps. Free; not quotations or recommendations. HTTP /v1/offers and MCP find_offers, get_offer, compare_offers, offer_changes.' },
    { label: 'Companies', path: '/companies/', summary: 'Public company profiles with links to robots and deployment evidence.' },
    { label: 'Blog', path: '/blog/', summary: 'Integrarobot articles about humanoids and physical AI.' },
    { label: 'News', path: '/news/', summary: 'Dated news briefs with links to the original reporting.' },
    { label: 'Industry Voices', path: '/protagonistas/', summary: 'Written interviews in English. Attribute statements to each speaker and check the linked sources.' },
    { label: 'Wiki', path: '/wiki/', summary: 'Robotics concepts with numbered references: actuation, robot mechanics, perception and sensing, locomotion and control, robot learning, and deployment and operations.' },
  ];
  const entries = (items) => items.map(({ label, path, summary }) => `- [${label}](${site}${path}): ${summary}`).join('\n');
  return `# Why Humanoid?

> Integrarobot's research catalogue on humanoid robots and the surrounding physical AI ecosystem, with source-linked specifications and evidence.

${publicAccess} ${evidence}

## Agent access

- [Setup guide in Markdown](${site}/agents.md): Public access, filters, examples, and account API keys.
- [MCP server](${mcp}): Streamable HTTP. Connect and call tools/list to discover the live schema.
- [MCP discovery manifest](${site}/.well-known/mcp.json): Endpoint, tool schemas and example calls.
- [AI Catalog](${site}/.well-known/ai-catalog.json): Domain discovery entry for the MCP server.
- [HTTP API](${api}/v1/datasets): JSON table directory. Use /v1/search for search.
- [Evidence checks](${site}/evidence/): Source-linked case counts and typed evidence gaps. POST structured operations to ${api}/v1/evidence/query or call MCP query_evidence. Read ${api}/v1/evidence/contract for fields and scope.
- [Download the CLI](${site}/agents/whyhumanoid.mjs): Single JavaScript file for Node.js 18 or later.
- [Atlas robot record in Markdown](${site}/robots/atlas.md): Example of a public robot specification.

${robotFirst(site)}
## Catalogue categories

${entries(CATEGORIES.map((category) => ({ ...category, summary: summaries[category.id] ?? category.summary })))}

${evaluationsGuide(site, api)}
${decisionGuide(site)}
${dataSupplyGuide(site, api)}
${capabilitiesGuide(site, api)}
## Additional public collections

${entries(additional)}

${answers.length ? `## Answers

Source-linked answers derived from the public snapshots, with filters, denominators, dates and gaps. Index: [Answers](${site}/answers/); all answers as [JSON](${site}/data/answers/answers.json). Static pages only: no API or MCP tool.

${answers.map(({ label, path, markdown, summary }) => `- [${label}](${site}${path}) ([Markdown](${site}${markdown})): ${summary}`).join('\n')}

` : ''}## Wiki articles

${entries(wikiLlmsEntries(loadWiki()))}

## Optional

- [Method](${site}/method/): Sources, evidence, and interpretation.
- [Verification coverage baseline](${site}/reports/verification/): Initial 25-model source review and open evidence gaps, not independent robot audits.
- [Terms of use](${site}/terms/): Terms for the catalogue and MCP connection.
- [Custom reports](${site}/reports/): Robot integration diagnostic (${site}/robot-deployment-report/) and Industrial diversification report (${site}/industrial-diversification/), one-off and separate from the free catalogue.
- [Existing subscriptions](${site}/subscribe/): Help for existing subscribers and Planner rights. New subscriptions are not sold; the catalogue, including Deployments, is free.
`;
}

function setupGuide(site, api, mcp) {
  const search = new URL('/v1/search', api);
  search.searchParams.set('category', searchArgs.category);
  search.searchParams.set('tags', searchArgs.tags);
  return `# Why Humanoid? agent setup

${publicAccess} ${evidence}

## MCP

Connect to ${mcp} using Streamable HTTP. For public data, omit the Authorization header. Initialize the session and use \`tools/list\` to read the current tools and argument schemas. Then call \`tools/call\` with a tool name and its arguments.

${fence}json
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search_catalogue","arguments":${JSON.stringify(searchArgs)}}}
${fence}

${fence}json
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_rows","arguments":${JSON.stringify(rowArgs)}}}
${fence}

[Discovery manifest](${site}/.well-known/mcp.json) · [Domain AI Catalog](${site}/.well-known/ai-catalog.json)

${robotFirst(site)}
${evaluationsGuide(site, api)}
${decisionGuide(site)}
## HTTP API

Base URL: ${api}

${fence}sh
curl -fsS '${api}/v1/datasets'
curl -fsS '${search}'
curl -fsS '${api}/v1/datasets/humanoids?q=Atlas&limit=10'
curl -fsS '${api}/v1/datasets/deployments?limit=10'
curl -fsS '${api}/v1/datasets/deployments/preview'
curl -fsS '${site}/data/robot-deployments.json'
curl -fsS '${api}/v1/verification'
curl -fsS '${api}/v1/atlases/other-robots'
curl -fsS '${api}/v1/atlases/manufacturing'
curl -fsS '${api}/v1/offers?modality=raas'
${fence}

${tagNote} Send free text as \`q\` over HTTP and \`query\` in MCP. Search returns paginated results and the available facets. ${payloadNote}

## Reading search results

Search by site, case ID or maker before reading a large atlas. Check the following fields when present.

- \`identity_disambiguation\` · compare exact model IDs by maker. Keep launch dates separate from installations. A missing version stays unknown.
- \`identity_gap\` · if the exact version is absent, use known_models only as leads.
- \`case_evidence\` · compare the case's reported_date with each source's published_at. Dates may be missing. A targeted site or case query can return the complete description and limitations together in \`linked_evidence\`. If omitted for size, open the case link.
- \`assembly_evidence\` · a named company can supply a demonstration note, video and section link. Check what changed in the workstation and what a person still does. A demonstration alone cannot establish cause, sustained output or the role of software at runtime.
- \`incomplete\` · report unavailable sources before drawing conclusions about missing records.

## Deployment case history

The table \`deployment-updates\` lists reviewed milestones of deployment cases, each with a stable \`update_id\` and the Deployments \`record_ids\` it groups. \`basis=product\` filters by first publication on Why Humanoid? (historical backfill never matches) and \`basis=source\` by source publication date, with \`from\` and \`to\` as YYYY, YYYY-MM or YYYY-MM-DD. A source date that only overlaps the edge of the range returns \`"match": "uncertain"\`; \`include_uncertain=false\` leaves it out. Other filters: \`deployment_id\`, \`change_type\` (repeatable), \`company\`, \`robot\`, \`sector\`, \`country\`, \`q\` (MCP \`query\`), \`limit\` up to 100 and \`offset\`. The full table, with summaries, limitations and a case's \`history\`, is free and needs no key; the \`/preview\` endpoint keeps returning public fields only. General \`known_at\` is not supported.

${fence}sh
curl -fsS '${api}/v1/datasets/deployment-updates/preview?basis=source&from=2025'
${fence}

${dataSupplyGuide(site, api)}
## Structured Other Robots

Read the complete public snapshot at \`${api}/v1/atlases/other-robots\`, or call MCP \`get_atlas\` with \`{"name":"other-robots"}\`. It contains models, cases, providers, links, families and scenarios, plus \`version\`, \`exported_at\`, \`counts\` and \`content_sha256\`. Web, API and MCP read the same reviewed public snapshot. The legacy \`get_rows\` table and \`/v1/datasets/other-robots\` remain the mixed archive; they are not a list of the structured models.

The full atlas is returned without pagination or search filters. Check model versions, dated case status, control modes, sources and limitations. A case without a linked reviewed model stays family-only; its description can still name an unprofiled model. conceptual workflows are not deployments. Invalid or unavailable source content returns \`atlas_unavailable\` (HTTP 503 or MCP tool error). These data need no key; an invalid, expired or revoked credential is refused. Reconnect MCP clients to refresh the tool schema when adding this atlas.

## Reviewed software and model profiles

Read the same profiles as the Software pages at \`${api}/v1/atlases/software\`, or MCP \`get_atlas\` with \`{"name":"software","profile":"helix-02"}\`. Omit \`profile\` for all reviewed profiles. Other pilot IDs: \`openvla\` and \`v-jepa-2\`. HTTP accepts the optional exact \`?profile=\` parameter; an unknown valid ID returns an empty profiles list. CLI: \`node whyhumanoid.mjs atlas software --profile openvla\`.

Each profile keeps version scope, requirements, access, licence scope, attributed facts, robot relationships, source locators and review date. The result includes \`snapshot\`, \`total\` (all reviewed profiles) and \`profiles\`. A model family is not a tested robot configuration; demonstrations are not industrial reliability. V-JEPA 2 robot evidence belongs to its action-conditioned 2-AC variant. The legacy Software rows remain the basic directory. Invalid or unavailable profile data returns \`atlas_unavailable\`. Refresh tools/list or reconnect a client that cached the older schema.

## Deployment programmes

Read the same reviewed programme grouping as the Deployments matrix with \`GET /v1/atlases/deployment-programs\`, MCP \`get_atlas\` with \`name=deployment-programs\`, or CLI \`atlas deployment-programs\`. Optional filters: \`program\`, \`family\`, \`phase\`. Progress markers reference public evidence record IDs; resolve them with \`get_rows\` in Deployments for dates, source links and attribution. Marker dates are source publication dates, not assumed operating starts. Programmes may contain an operating site, planned sites and closed earlier generations together; counts overlap and do not estimate market conversion. Full case details and histories are free through \`get_rows\` and \`${site}/app/#case/<deployment_id>\`.

## Deployment data pilot

Read the [six public cases](${site}/deployments/#deployment-data) with MCP \`get_atlas\` and \`{"name":"deployment-data-pilot"}\`, or at \`${api}/v1/atlases/deployment-data-pilot\`. Each case includes \`evidence_status\`, \`what_is_documented\`, \`what_remains_open\` and attributed \`sources\`. The response also includes the review date and links to the web cards. It returns all six cases and works without an API key.

## Manufacturing capacity and production

Read the same public source as the company profiles at \`${api}/v1/atlases/manufacturing\`, or MCP \`get_atlas\` with \`{"name":"manufacturing"}\`. The snapshot has \`version\`, \`exported_at\` and \`claims\`. It is returned in full without query filters or pagination; use \`company_id\` and \`company_path\` for exact company matching. CLI: \`node whyhumanoid.mjs atlas manufacturing\`.

Each claim retains \`metric\`, \`value\`, \`qualifier\`, \`unit\`, \`period\`, \`facility\`, \`models\`, \`facility_status\`, \`as_of\`, \`target_period\`, \`evidence\`, source URL/publisher/date/locator, limitations and review date. \`capacity\` is stated capability; \`production_total\` and \`production_period\` are reported completed robots; \`production_rate\` is a reported rate; \`shipments_period\` is the source's deliveries. \`capacity_target\`, \`production_target\`, \`shipments_target\` and \`cycle_time_target\` are plans, never achieved results. \`cycle_time\` is a stated cadence, not sustained output. Source claims are not independently audited output; \`unverified_claim\` remains unsubstantiated, and \`identity\` is not a manufacturing quantity.

Keep original annual, monthly or daily units and approximate qualifiers. Capacity in \`robots\` has no stated time denominator. Do not annualise, add capacities, infer model allocations or turn orders, sales, components or unfinished assembly into completed robots. Unknown quantities are \`null\`, never zero; undated fields remain empty, and a review date does not make an older figure current. Invalid or unavailable source content returns \`atlas_unavailable\`; credentials follow the existing access rules. Refresh an existing MCP connection's tools/list schema to discover this atlas.

## Commercial offers

How a customer can get robot work done, offer by offer: \`equipment_purchase\`, \`equipment_rental\`, \`raas\` or \`robotized_service\`. Ownership, operation and billing are separate fields: RaaS never implies that the provider operates, and an hourly price never implies a rental. Each offer has charges (an unknown price is \`null\`, never zero), a responsibility matrix (who owns, operates, maintains...), a territory basis (a documented project country is not coverage), sources with checked dates, typed gaps and a version history.

${fence}sh
curl -fsS '${api}/v1/offers?task=task_industrial_inspection_rounds_v1&territory=US'
curl -fsS '${api}/v1/offers/off_anybotics_anymal_x_raas'
curl -fsS '${api}/v1/offers/compare?offers=off_anybotics_anymal_x_purchase,off_anybotics_anymal_x_raas&period_months=36&robots=2'
curl -fsS '${api}/v1/offers/changes?basis=recorded'
${fence}

MCP: \`find_offers\`, \`get_offer\`, \`compare_offers\` and \`offer_changes\`, the same deterministic service; \`get_atlas\` with \`{"name":"commercial-offers"}\` returns the whole snapshot with its \`content_sha256\`. Parameters are strict: an unknown one is an error. \`compare_offers\` returns technical fit, commercial eligibility, validity at \`as_of\` and economics separately. \`supplier_charges.subtotal\` is what the provider bills, shown only when \`charge_comparability\` holds (task supplied and matching, complete charges, one currency and tax basis, known minimum commitments, same acceptance units, valid offers). What the customer keeps doing is listed in \`customer_retained_costs\` as not modelled, never zero; \`total_customer_cost\` is always \`null\` and \`decision_comparability\` always false in this version. There is no ranking and no winner. Tasks are reviewed task ids (\`task_<slug>_v<n>\`); different ids are different tasks. A connected client that cached its tool list before these tools existed must refresh it (reconnect or call tools/list); the server lists them for everyone.

${capabilitiesGuide(site, api)}
## Watchlists

Private, account-owned lists that follow companies, catalogue robot models, Deployments cases, sectors, task categories, deployment countries, benchmarks, benchmark protocols, evaluated configurations and benchmark tasks, exact software profiles (\`software_profile\`, including agent interfaces) and exact commercial offers (\`commercial_offer\`), with a source-linked summary of matching changes. \`match\` is any or all; all cannot mix Deployments, benchmark, software and offer criteria, or hold two software profiles or two offers. Coverage: reviewed Deployments case history milestones, published benchmark evidence milestones, reviewed software events and recorded commercial offer versions. Other pages, and software profile edits without a reviewed event, are not tracked yet. An API key has no watchlist access until the owner grants \`read\` or \`write\` under [API keys](${site}/app/#keys); OAuth connections ask for \`watchlists:read\` or \`watchlists:write\`. MCP tools: \`list_watchlists\`, \`find_watch_targets\`, \`get_watchlist_changes\`, and with write access \`create_watchlist\`, \`update_watchlist\`, \`mark_watchlist_reviewed\` and \`delete_watchlist\`. Reading never marks changes reviewed: review with the \`review_token\` of a \`since_review\` page, which covers that page and earlier ones only. Changes published before a list existed, historical backfill and entries without a known publication time are history, never new.

Software and offer items add \`decision_impact\`: each affected decision with \`revisit\`, \`recheck\`, \`hold\` or \`no_change\` and a reason, plus \`missing_evidence\` and \`next_check\`. Read \`publication.state\` before calling something new, and keep source, review, recording and publication dates apart. A withdrawn offer reopens the economics and the commercial route; earlier versions and technical evidence stay in history. Impact is guidance: it approves nothing, edits no plan, notifies nobody and never connects to a device. Ask the owner before changing a plan. A watchlist grant gives no access to a private Planner project, and a project grant gives none to watchlists. If a followed source cannot be read, the changes request returns HTTP 503 (\`software_events_unavailable\`, \`commercial_offers_unavailable\` or \`benchmark_evidence_unavailable\`); do not report that as no changes.

Keep historical backfill in history with the original source date. Count a published withdrawal once, even after a second read. Reusing the same review token returns already_reviewed. Preserve the original assessment and link the earlier version and its sources to the withdrawal using event_id, offer_id, offer_version_id and current_version. Revisit the commercial and economic conclusions that depend on the offer. Keep the technical conclusion where technical_fit is no_change. State the access scope and grant used. Reading a list does not change a saved plan or send a notification.

${fence}sh
curl -fsS -H 'Authorization: Bearer YOUR_API_KEY' '${api}/v1/watchlists'
curl -fsS -H 'Authorization: Bearer YOUR_API_KEY' '${api}/v1/watchlists/targets?type=company&q=agility'
curl -fsS -H 'Authorization: Bearer YOUR_API_KEY' '${api}/v1/watchlists/targets?type=software_profile&q=unitree'
curl -fsS -H 'Authorization: Bearer YOUR_API_KEY' '${api}/v1/watchlists/targets?type=commercial_offer&q=anymal'
${fence}

## Attribute verification

The public \`/v1/verification\` endpoint describes Verification Standard v1.0. Add \`?entity=<canonical-humanoid-slug>\` for a robot's structured attributes and append-only history. Optional \`valid_at=YYYY-MM-DD\` and \`known_at=YYYY-MM-DD\` distinguish the specification period from the information recorded by that date. Unknown effective dates are not backdated. Each metric includes \`verification_tier\`, \`verified_at\`, \`conditions\` and \`freshness\`; the response adds \`comparison_caveats\`. The whole profile remains \`Pending_Audit\`. V1 records a manufacturer claim, V2 documents a scoped attribute, and V3/V4 require the independent evidence in [the standard](${site}/method/#verification-standard).

## CLI

Use Node.js 18 or later. [Read the source](${site}/agents/whyhumanoid.mjs) before running it.

${fence}sh
curl -fsSLO '${site}/agents/whyhumanoid.mjs'
node whyhumanoid.mjs categories
node whyhumanoid.mjs search '' --category humanoids --tags '${tagExample}'
node whyhumanoid.mjs rows humanoids --query Atlas --limit 10
${fence}

## Account API keys

Catalogue data, including complete Deployments, needs no key. A key is only for private account features: Planner projects and watchlists you grant to it. Create one in [Agent access](${site}/app/#keys). Send it as \`Authorization: Bearer YOUR_API_KEY\` to the API or MCP server, or set \`WHYHUMANOID_API_KEY\` for the CLI. Rates are ${USAGE_LIMITS.perMinute} requests per minute and ${USAGE_LIMITS.perDay.toLocaleString('en-US')} per day per key. Follow \`Retry-After\` if you receive HTTP 429. Catalogue tools are read-only; private Planner and watchlist tools appear only with the grants you give.

[Catalogue index](${site}/llms.txt) · [Atlas in Markdown](${site}/robots/atlas.md) · [Method](${site}/method/) · [Terms](${site}/terms/)
`;
}

export function agentDiscoveryFiles(site, api, { answers = [] } = {}) {
  const { name, title, description, version, websiteUrl, repository, icons } = registry;
  const mcp = `${api}/mcp`;
  const card = {
    $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
    name, title, description, version, websiteUrl, repository, icons,
    remotes: [{ type: 'streamable-http', url: mcp }],
  };
  const manifest = {
    ...card,
    _meta: {
      'com.whyhumanoid/catalogue': {
        documentation: `${site}/agents.md`,
        index: `${site}/llms.txt`,
        apiBaseUrl: api,
        datasetDirectory: `${api}/v1/datasets`,
        cliDownload: `${site}/agents/whyhumanoid.mjs`,
        publicAccess,
        toolsListMethod: 'tools/list',
        tools,
        filters: {
          tags: { description: tagNote, examples: searchableTags },
          payload: { mode: 'client-side', field: payloadField, path: 'verification.by_row_id[<row.id>].metrics.payload_sustained_bilateral_kg', unit: 'kg', description: payloadNote },
        },
        examples: [
          { method: 'tools/call', params: { name: 'search_catalogue', arguments: searchArgs } },
          { method: 'tools/call', params: { name: 'get_rows', arguments: rowArgs } },
        ],
      },
    },
  };
  return new Map([
    ['llms.txt', llms(site, api, mcp, answers)],
    // Jekyll publishes the plain text at /agents.md. Keep the source name distinct from AGENTS.md on macOS.
    ['agents/guide.txt', `---\npermalink: /agents.md\nlayout: null\n---\n${setupGuide(site, api, mcp)}`],
    ['.well-known/mcp.json', json(manifest)],
    ['.well-known/ai-catalog.json', json({
      specVersion: '1.0',
      entries: [{
        identifier: 'urn:air:whyhumanoid.com:mcp:whyhumanoid',
        type: 'application/mcp-server-card+json',
        data: card,
      }],
    })],
  ]);
}

export const robotMarkdownPath = (robot) => `/robots/${robot.path.split('/')[2]}.md`;

const plain = (value) => String(value ?? '').trim().replace(/\s+/g, ' ')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replace(/[\\*_[\]`]/g, '\\$&');
const fields = (pairs) => pairs.filter(([, value]) => value != null && String(value).trim() !== '')
  .map(([label, value]) => `- **${label}**: ${plain(value)}`).join('\n');
const url = (value) => {
  try {
    const parsed = new URL(value);
    return /^https?:$/.test(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
};

export function renderRobotMarkdown({ site, robot, classification, snapshot, checks, buyerChecks, sections, links, cases }) {
  const lines = [
    `# ${plain(robot.name)} by ${plain(robot.lab)}`,
    `[Canonical robot page](${site}${robot.path}) · [Method](${site}/method/)`,
    `Catalogue snapshot: ${snapshot}. ${evidence}`,
  ];
  if (robot.path === '/humanoids/1x-neo-home-robot-1/') {
    lines.push(`[NEO at home](${site}/neo/) · [Dated evidence in JSON](${site}/data/robots/1x-neo-home.json) · [RSS updates](${site}/neo/feed.xml)`,
      'On 29 December 2026, 1X reported first deliveries to friends and family and removal of Expert Mode from the core product. Treat older references to Redwood and Expert Mode as launch history. Check the installed version and invitation terms. A recipient identified Carlton as a Friends & Family unit. Payment and task autonomy remain unverified.');
  }
  if (classification) {
    lines.push(`Classification: ${plain(classification.label)}.`,
      ...classification.excerpts.map(({ field, text }) => `- **${plain(field)}**: ${plain(text)}`));
  }
  if (buyerChecks) lines.push(`## Before comparing\n\n${plain(buyerChecks)}`);
  for (const [heading, pairs] of sections) {
    const block = fields(pairs);
    if (block) lines.push(`## ${heading}\n\n${block}`);
  }
  if (robot.maker) lines.push(`[Company profile](${site}${robot.maker.path})`);
  const makerLinks = links.map(([label, target]) => [label, url(target)])
    .filter(([, address]) => address)
    .map(([label, address]) => `- [${label}](<${address}>)`);
  if (makerLinks.length) lines.push(makerLinks.join('\n'));
  if (cases.length) lines.push('## Public deployment cases', cases.map(([name, path]) => `- [${plain(name)}](${site}${path})`).join('\n'));
  const sources = [...new Set(checks.urls.map(url).filter(Boolean))].map((address) => `- <${address}>`);
  const checkDetails = fields([
    ['Initial review', checks.date],
    ['Latest dated source note (may cover one field)', checks.latestNote],
    ['Checks recorded', checks.statements.join('; ')],
    ['Model identity', robot.record['Model checked']],
  ]);
  const sourceNotes = (checks.notes ?? []).map((note) => `- ${plain(note)}`);
  lines.push('## Sources and checks', [checkDetails, ...sourceNotes, ...sources].filter(Boolean).join('\n') || 'No linked sources or checks recorded.');
  return `${lines.join('\n\n')}\n`;
}
