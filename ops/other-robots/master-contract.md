# Other Robots atlas: master contract, version 1

Approved scope: Javier, 1 Dec 2026 (phase 1 of the task-led Other Robots section). The validator is
`server/src/other-robots/atlas.js`. The exporter is `tools/export-other-robots.mjs` and writes the public snapshot
`data/other-robots/atlas.json`.

## What does not change

- The legacy native tab **Other Robots** keeps its layout:
  - A:C hold NAME, URL and DESCRIPTION of other robots;
  - E:G hold EDUBOTS, URL and DESCRIPTION.
  It is never overwritten, migrated or read by this contract.
- Its 555 mixed entries keep their identity routes `/other-robots/<slug>/` and their list membership. Some entries are
  makers, projects or kits, so they are not called 555 robot models.
- The Worker import does not read the six tabs below. The legacy Other Robots HTTP dataset and MCP `get_rows` stay as they are.
- Phase 2 (Javier, 1 Dec 2026) additionally exposes the reviewed public snapshot through HTTP and MCP, using the contract below. The native master remains the source; no new D1 table or import is needed.
- A workbook without the six tabs stays valid everywhere. Without them the exporter writes nothing, and the published
  snapshot stays as it is.

## Public machine access (phase 2)

- `GET /v1/atlases` discovers the structured Other Robots route and its six collections.
- `GET /v1/atlases/other-robots` returns the complete `data/other-robots/atlas.json` snapshot, with `version`, `exported_at`, `counts`, `content_sha256` and all six collections. No pagination or search filters are implemented.
- MCP `get_atlas` with `{"name":"other-robots"}` returns exactly that same snapshot; `list_categories` advertises it. Existing clients may need to reconnect to refresh their schema. CLI: `node whyhumanoid.mjs atlas other-robots`.
- Public data needs no key. Supplied credentials must be valid; existing per-key metering still applies. Subscriber access does not add fields to this public atlas. Prices and entitlement rules do not change.
- The server fetches only the fixed public site path, refuses redirects, limits the response to 2 MiB and 15 seconds, and validates the complete snapshot including its field boundaries, references, counts and content hash. It keeps no second data cache. Invalid, unavailable or oversized source data returns HTTP 503 `atlas_unavailable` or a bounded MCP tool error, never source diagnostics or an unchecked body.
- `server/src/other-robots/contract.js` is the portable schema and snapshot core. The Worker hashes with the existing Web Crypto helper; `atlas.js` keeps the synchronous Node hashing facade for static tools. The dashboard bundle must build with the existing runtime and no new compatibility flags. Both hashing paths must reproduce the published content hash.
- The native tables are still published by the deterministic static exporter. Publish valid Pages content before a Worker whose validator requires a newer vocabulary. Source hash parity across web, HTTP and MCP is the release check.

## Six native tabs (exact titles, exact header rows)

Each tab follows these rules:

- one record per row;
- an empty cell means unknown (null), never zero or a default;
- the cells marked **JSON** hold strict JSON (double quotes, no trailing commas);
- `REVIEW STATUS` is `published`, `unverified` or `internal`, and only `published` rows reach any reader.

### Other Robot Models (22 columns, `OR-M-`)

| Column | Kind | Rule |
|---|---|---|
| MODEL ID | text | `OR-M-` + upper-case letters, digits and hyphens; unique |
| NAME | text | required |
| VERSION | text | optional; the version or generation the sources cover |
| MANUFACTURER | text | required |
| FAMILIES | JSON list | at least one family id (below); families may overlap |
| ARCHITECTURE | text | one architecture key, or empty |
| PURPOSES | JSON list | purpose keys; education is a purpose, not a morphology |
| TASKS | JSON list | at least one task key |
| ENVIRONMENTS | JSON list | environment keys |
| CONTROL MODE | text | one control key, or empty |
| HUMAN ASSISTANCE | text | as the source states it, or empty |
| CAPABILITIES | JSON list | short capability statements attributed to their source: a maker statement or a demonstrated result as the source reports it; never a blanket verified demonstration |
| AVAILABILITY | text | one availability key as of the source date, or empty; never inferred |
| COMMERCIAL TERMS | JSON list | `{"terms", "as_of", "source_url"}`; every term is dated |
| REQUIREMENTS | JSON list | integration and site requirements stated by sources |
| HUMANOID RELATIONSHIP | JSON object | `{"kind", "note", "case_ids"}`; kind from the list below. `coexistence_documented` needs `case_ids` of published cases in pilot or operation that name this model and whose HUMANOID COEXISTENCE kind is `documented`; an announcement, a research arrangement or a case of another model never upgrades it |
| CANONICAL CATALOGUE URL | text | an existing page that already is this model: `/humanoids/<slug>/` or `/other-robots/<slug>/` (a maker or company page is never a model page) |
| LEGACY NAME | text | exact NAME of a legacy Other Robots entry related to this model (often its maker) |
| OFFICIAL URL | text | https maker page, or empty |
| SOURCES | JSON list | at least one source object |
| LIMITATIONS | text | required |
| REVIEW STATUS | text | `published`, `unverified` or `internal` |

### Other Robot Cases (19 columns, `OR-C-`)

| Column | Kind | Rule |
|---|---|---|
| CASE ID | text | `OR-C-…`; unique |
| TITLE, OPERATOR | text | required |
| SITE | text | as the source names it, or empty |
| COUNTRY | text | a reviewed country name, or empty |
| MODEL IDS | JSON list | published `OR-M-` ids of the exact models the source names; `[]` (or empty) when the exact model/generation is unnamed, ambiguous or not yet represented by a reviewed profile; keep any source-named model in DESCRIPTION and LIMITATIONS, without inventing an id |
| FAMILIES | JSON list | reviewed family ids that establish the scope of a case without an exact model; MODEL IDS or FAMILIES needs at least one value. A case belongs to its FAMILIES plus the families of its models, and is never evidence for a model it does not name |
| TASK | text | one task key |
| SECTOR | text | one sector key |
| STATUS | text | `announced`, `pilot`, `operation`, `research` or `unconfirmed` |
| CONTROL MODE | text | one control key, or empty (independent of status) |
| EVIDENCE ORIGIN | text | who reports it (below) |
| REPORTED DATE | text | YYYY, YYYY-MM or YYYY-MM-DD, or empty |
| EXISTING DEPLOYMENT URL | text | `/deployments/<slug>/` when the case already exists in Deployments; then SITE and DESCRIPTION stay empty, because its paid detail stays there. Its paid metrics and site details also stay out of LIMITATIONS, source locators and model capability text (reviewed by hand: the validator cannot read meaning) |
| DESCRIPTION | text | required unless EXISTING DEPLOYMENT URL is set |
| HUMANOID COEXISTENCE | JSON object | `{"kind": "documented" \| "conceptual" \| "none_reported", "note", "humanoid_path", "reported_humanoid"}`. `documented` needs a note, and either `humanoid_path` (`/humanoids/<slug>/`, only for an exact match of the reported robot and generation) or, when no exact catalogue page exists, `humanoid_path: null` with `reported_humanoid` (maker, model and generation as the source reports them). A near generation is never linked |
| SOURCES | JSON list | at least one source object |
| LIMITATIONS | text | required |
| REVIEW STATUS | text | as above |

### Other Robot Providers (14 columns, `OR-P-`)

| Column | Kind | Rule |
|---|---|---|
| PROVIDER ID | text | `OR-P-…`; unique |
| NAME | text | required |
| ROLES | JSON list | role keys, as the provider's sources state them |
| FAMILIES | JSON list | at least one family id |
| PLATFORMS | JSON list | published `OR-M-` ids that sources show this provider supplies or supports; never inferred |
| TASKS | JSON list | task keys |
| SERVICE TERRITORIES | JSON list | reviewed country or region names |
| TERRITORY BASIS | text | `provider_stated`, `documented_projects` or `not_established` (then territories are empty); never the headquarters |
| EXISTING INTEGRATOR URL | text | `/companies/<slug>/` of the existing Integrators profile, which keeps its own humanoid eligibility untouched |
| OFFICIAL URL | text | https, or empty |
| PROJECT EVIDENCE | JSON list | `{"text", "case_id", "source_url"}`; a case id or an https source |
| SOURCES | JSON list | at least one source object |
| LIMITATIONS | text | required |
| REVIEW STATUS | text | as above |

### Other Robot Links (9 columns, `OR-L-`)

| Column | Kind | Rule |
|---|---|---|
| LINK ID | text | `OR-L-…`; unique |
| FROM ID | text | a published `OR-` id |
| RELATION | text | relation key |
| TO ID OR URL | text | a published `OR-` id, a current site path, or an https page |
| LABEL | text | reader-facing text |
| EVIDENCE STATUS | text | `documented`, `announced` or `conceptual` |
| SOURCES | JSON list | required unless the link is conceptual |
| LIMITATIONS | text | required |
| REVIEW STATUS | text | as above |

### Other Robot Families (8 columns, one row per family id)

The columns are FAMILY ID, TITLE, OVERVIEW, USE CASES (JSON list), HUMANOID QUESTION, REQUIREMENTS (JSON list),
LIMITATIONS and REVIEW STATUS. The six phase-1 families must always be published. A family added to the vocabulary later (`underwater-robots`, 1 Dec 2026) is published once its reviewed row exists, and it must exist as soon as any published record names it.

### Other Robot Scenarios (13 columns, `OR-S-`)

| Column | Kind | Rule |
|---|---|---|
| SCENARIO ID | text | `OR-S-…`; unique |
| TITLE | text | required |
| SECTOR | text | sector key |
| STATUS | text | `conceptual` (default) or `documented`; documented needs a related case in pilot or operation |
| STEPS | JSON list | `{"task", "actor": {"kind", "label", "ref"}, "handoff", "exception", "oversight"}`; actor kind is `robot_model` (ref `OR-M-`), `robot_family` (ref family id), `humanoid` (ref `/humanoids/<slug>/` or empty), `person` or `system` |
| HUMANOID ROLE | text | required |
| EXCEPTIONS | JSON list | at least one |
| ORCHESTRATION | text | required |
| READINESS | JSON list | readiness keys |
| RELATED IDS | JSON list | published `OR-` ids or family ids |
| SOURCES | JSON list | required when documented |
| LIMITATIONS | text | required |
| REVIEW STATUS | text | as above |

## Source object

```json
{"url": "https://…", "title": "…", "publisher": "…", "published_at": "2025-06" , "locator": "section or page", "checked_at": "2026-12-01", "claim_scope": "what this source supports"}
```

- `url` is https, with no credentials and no referral or tracking parameters.
- `published_at` is a real partial date, or null.
- `checked_at` is a real day.
- The other fields are required.

## Vocabularies (keys)

- **Families:** `transport-logistics`, `arms-workcells`, `mobile-manipulators`, `service-robots`,
  `legged-inspection`, `drones-delivery`; and, since 1 Dec 2026, `underwater-robots` for teleoperated underwater vehicles.
- **Tasks:** `transport`, `manipulate`, `clean`, `inspect`, `deliver`, `learn`, `interact` (added 1 Dec 2026,
  reader label "Guide and interact": greeting, guiding and answering people). The six earlier IDs and their links do
  not change. `cultivate` (added 17 Dec 2026) means seeding, weeding and crop treatment, not an autonomy or operating-status claim.
- **Architecture:** `fixed_arm`, `cartesian_gantry`, `wheeled_base`, `tracked_base`, `wheeled_base_with_arm`,
  `legged`, `legged_with_arm`, `aerial`, `underwater_rov`, `fixed_installation`, `modular_kit`.
- **Purposes:** `commercial`, `industrial`, `research`, `education`, `consumer`.
- **Environments:** `warehouse`, `factory`, `hospital`, `hospitality`, `retail`, `office`, `home`,
  `outdoor_urban`, `outdoor_industrial`, `energy_utilities`, `agriculture`, `construction`, `laboratory`,
  `classroom`, `underwater`.
- **Control:** `autonomous`, `supervised_autonomy`, `shared_control`, `teleoperated`, `preprogrammed`.
- **Availability:** `commercially_available`, `limited_or_pilot`, `in_development`, `research_platform`,
  `discontinued`.
- **Humanoid relationship:** `coexistence_documented`, `complement_conceptual`, `alternative_for_task`,
  `shared_technology`, `none_stated`.
- **Sectors:** `logistics`, `manufacturing`, `healthcare`, `hospitality`, `retail`, `home`, `agriculture`,
  `energy_utilities`, `construction`, `public_services`, `education_research`.
- **Evidence origin:** `operator`, `maker`, `provider`, `independent_media`, `academic`, `public_authority`.
- **Provider roles:** `manufacturer`, `integrator`, `distributor`, `rental_raas`, `service_maintenance`,
  `software_platform`.
- **Link relations:** `works_with`, `supplied_by`, `uses_component`, `runs_software`, `successor_of`,
  `related_deployment`, `related_page`, `related_source`.
- **Readiness:** `process_measurement`, `task_exceptions`, `handoffs`, `access_doors_elevators`, `charging`,
  `connectivity`, `wms_mes_erp`, `risk_assessment`, `training`, `maintenance`.

A new value fails the export until it is reviewed in the validator.

Countries and territories use the reviewed geography of the regional search (`server/src/search/geo.js`): a country
name or alias, or a region label such as Europe or European Union. A country that is missing there is added with its
explicit region before the export.

## Mapping from the research package

The arrays and fields of the package map one to one onto the tabs and columns above: models, cases, providers, links,
families and scenarios. A `sources` array becomes the SOURCES cell of each row. There is no separate Sources tab, so
provenance stays with the claim it supports.

## Export

```
node --no-warnings tools/export-other-robots.mjs --from <export.json> --exported-at <ISO>
node --no-warnings tools/export-other-robots.mjs --check [--from <export.json>]
```

The export does the following:

- validates every row;
- resolves every site path against the current pages (`sitemap.xml`);
- writes the published rows only, with a SHA-256 of their canonical JSON;
- records the six tab titles.

It never writes fixtures. Test rows live in memory in `tools/test-other-robots.mjs`.

## Additive crop-care vocabulary, 17 December 2026

`cultivate` means seeding, weeding and crop treatment. It is an editorial task category, not an autonomy, efficacy or operating-status claim. Crop monitoring may also use `inspect`. All earlier task ids and routes retain their meaning and order. The task appears in the UI only after a published model, case or provider names it.

Publish the compatible Worker before a snapshot containing this task. Compatibility alone publishes no model, case or new source claim.
