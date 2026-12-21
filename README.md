## Current access decision (3 December 2026)

Components is free in full, without an account: every published passport, technical specification, source, classification, filter and comparison. Premium covers complete Deployments, the Deployment Planner and authenticated agent access. Existing report-based Planner rights and subscription contracts remain valid; custom reports remain separate services. This supersedes historical Components paywall descriptions below. The access matrix, public search and read-time SQL also handle snapshots imported before this decision, without a workbook re-import.

# Why Humanoid?

Source of [whyhumanoid.com](https://whyhumanoid.com): a sourced database of humanoid robotics for people and
agents preparing enterprise deployment plans.

## Access model: two paths (Javier, 24 Nov 2026)

The offer of 24 Nov 2026 replaces the 16 Nov paywall of 12 premium tabs (d-0008) and its 10-row previews. Access is
decided only by `server/src/access/matrix.js`, with the public field allowlist of `server/src/access/fields.js`.

- A. Full data access: one data subscription, US$100 per year billed annually, no free trial (`server/src/pricing.js`),
  for complete Deployments, the Deployment Planner and authenticated agent access. Components is free in full. New live sales open since 24 Nov 2026 (`LIVE_SALES_OPEN`).
  Subscriptions bought at the former EUR 100 per year price keep their contract, currency and renewal
  (`STRIPE_LEGACY_PRICE_IDS`). Checkout computes and collects no tax; any tax change is Javier's decision.
- B. Custom company reports (Robot integration diagnostic, Industrial diversification report), US$1,000 each, separate
  from the subscription. Companies submit private information first; an operator reviews sufficiency and emails a payment link. The PDF is due within 24 hours of confirmed payment. See `ops/informes-a-medida.md`; legacy orders and investment theses keep their original terms.
- Every other category is free.

Full rows of the subscription tabs exist only in the backend database (Cloudflare D1) and are served after a
server-side subscription check on every request. Never publish a paid field in Git, the site or any public file: the
guard (`tools/check-public.mjs`), the export checks, CI and `tools/check-reserved.mjs --from <export>` fail if one appears.

| What | Who | Where |
|---|---|---|
| Humanoids: every robot row the sheet publishes, 32 fields, public values | Anyone | `index.html`, `data/humanoids-catalogue.*` |
| Integrators (since 24 Nov 2026): every provider with its 26 fields, a directory with filters, a capability comparison, named projects and a free profile per provider on its company page (`data/integrators/atlas.json`, `tools/export-integrators.mjs`); since 1 Dec 2026 also linked capability statements and project dossiers from the optional tabs Integrator Capabilities and Integrator Projects (`data/integrators/evidence.json`: `node --no-warnings tools/export-integrator-evidence.mjs --from <export> --exported-at <ISO>`, then `export-integrators.mjs` and `build-pages.mjs`), task and delivery filters and a comparison of up to three providers; free tabs Software, Other robots and Task evaluations, every row and field; Investment, every listed company (name, ticker, exchange and country beyond row 10 until the next full export; GOOGLEFINANCE quote columns left out); the Reports, Benchmarks and Datasets atlases | Anyone | `data/preview/<tab>.json`, `data/reports/`, `data/benchmarks/`, `data/datasets/` |
| Deployments: every case at its public fields, with sources and caveats; Components: every published product in full, with technical passports, filters and comparison; a permanent page per case (`/deployments/<slug>/`) and product; claim-to-evidence links and tabs outside the offer counted, not listed; global search over these public values | Anyone | `data/preview/<tab>.json`, `data/public/projection.json`, pages, Database section of `index.html` |
| Safety & Standards (since 1 Dec 2026): a section at `/deployments/#safety` (between AGENTE and the economics guide), the hub `/deployments/safety/` (deployment safety guide, standards with edition, status, scope and exclusions) and one profile per maker at `/deployments/safety/<slug>/` (first: Agility), linked from the maker's company page and from a named model's robot page. From the optional master tabs Safety Standards (15 columns) and Safety Evidence (24 columns), validated by `server/src/safety/catalogue.js`: `node --no-warnings tools/export-safety.mjs --from <export> --exported-at <ISO>`, then `node tools/build-pages.mjs`; `--check [--from <export>]` in CI. Tests: `node --no-warnings --test tools/test-safety.mjs`; browser: `node tools/verify-safety.mjs [--base <url>]`. Static pages only: no API or MCP coverage | Anyone | `data/safety/atlas.json` |
| Maker and providers on every humanoid robot page (since 1 Dec 2026), after Market: the maker's website and recorded price and availability, reviewed actions from the optional master tab Robot Commercial Links (16 columns, `server/src/robots/commercial-links.js`: `node --no-warnings tools/export-robot-links.mjs --from <export> --exported-at <ISO>`, then `node tools/build-pages.mjs` and `node tools/build-site.mjs`; `--check [--from <export>]` in CI), and the Integrators providers that name the model or its maker (`tools/robot-routes.mjs`). Tests: `node --no-warnings --test tools/test-robot-routes.mjs`; browser: `node tools/verify-robot-routes.mjs [--base <url>]`. Static pages only | Anyone | `data/robots/commercial-links.json` |
| Internal hardware on every humanoid robot page (since 1 Dec 2026): sourced facts on actuators, motors, transmissions, encoders and bearings from the optional master tab Robot Hardware Facts (19 columns, `server/src/robots/hardware-facts.js`: `node --no-warnings tools/export-robot-hardware.mjs --from <export> --exported-at <ISO>`, then `node tools/build-pages.mjs`; `--check [--from <export>]` in CI), with the robot's documented Components relations and the reciprocal link on each linked component page. Tests: `node --no-warnings --test tools/test-robot-hardware.mjs`. Static pages only | Anyone | `data/robots/hardware-facts.json` |
| Deployment case history (since 1 Dec 2026): "What changed" on `/deployments/` and a history line on each case page, with milestone ids, change types, record ids, source publication dates, origin and first publication time. Built from the optional tab Deployment Updates (`tools/export-deployment-updates.mjs`); absent until its first reviewed export | Anyone | `data/deployments/updates.json`, `data/deployments/update-receipts.json`, `data/deployments/update-review-state.json` |
| Complete Deployments, the private Deployment Planner and authenticated catalogue access for agents | Active subscribers | premium app at `https://whyhumanoid.com/app/` (static, holds no data), API on the Cloudflare Worker, data in D1 |
| Left out everywhere | Nobody | rows the sheet marks as duplicates or not for publication; private links (workbook, Drive, mailto:, local addresses), personal contacts and internal editor notes; the backend row key, raw sheet-row pointers (`source_rows`) and importer bookkeeping; Source workbook and row numbers of Components |

Refresh: the site preview with `node --no-warnings tools/export-database.mjs --from <private export>`, then
`tools/sync-humanoids.mjs`, `tools/export-humanoids.mjs`, `tools/export-public.mjs --from`, `tools/build-pages.mjs`, `tools/build-site.mjs` and
`tools/build-app.mjs`; the full data with the
`Import private workbook` workflow (target `production`). The private export stays outside Git.

Components classification and robot relations (since 30 Nov 2026): the optional tabs Component Classification and
Component Robot Relations are published, without touching the rest of Components, by:
1. `node --no-warnings tools/export-component-links.mjs --from <export> --exported-at <ISO>` (public facets and documented
   relations only, checked against the published Components and Humanoids catalogues), then `build-pages` and `build-site`;
2. the import workflow with scope `component-links` (dry run first). A new product that arrives with its classification
   is added by id only: `node --no-warnings tools/export-database.mjs --from <export> --only hardware --add-ids <IDs>
   --snapshot <ISO>` and `node --no-warnings tools/export-components.mjs --from <export> --add-ids <IDs> --exported-at
   <ISO>`, a reviewed maker in `tools/components-makers.json`, and the scope `component-links-products` with those
   `component_ids`. Never the whole-tab `components` scope or a full import while the workbook's product table and the
   published catalogue differ: they would remove published products and publish unreviewed ones.
3. `node --no-warnings tools/export-component-links.mjs --check --from <export>` fails while the workbook differs from what
   is published.

Wiki (since 30 Nov 2026): the articles live in `knowledge/wiki/articles.json` (not published), byte-identical to the
latest reviewed packet (`ops/wiki/2026-11-30-course/articles.en.json`; the first packet stays in `ops/wiki/2026-11-30/`). After a reviewed
content change, run `node tools/build-pages.mjs` (validates and renders `/wiki/`, the sitemap, the page registry and
`llms.txt`) and update the reviewed hash in `tools/test-wiki.mjs`.

Software (since 30 Nov 2026): a change to the Software tab, in its lists (A:F) or in its enrichment block (H:W), is
published only by regenerating both from the same export, before the pages:
1. `node --no-warnings tools/export-database.mjs --from <export> --only software --snapshot <ISO>`;
2. `node --no-warnings tools/export-software.mjs --from <export> --exported-at <the same ISO>`;
3. `tools/build-pages.mjs` and `tools/build-site.mjs`;
4. `node --no-warnings tools/export-software.mjs --check --from <export>` and `--check`, then
   `node tools/verify-software.mjs --base <url>` on the published site.

D1 does not store H:W and CI only checks the committed snapshot. So `--check --from` is what detects an H:W change that
leaves `data/preview/software.json` unchanged; run it on every workbook export.
Reviewed profiles also use the same public Software atlas through `GET /v1/atlases/software` and MCP `get_atlas`
with `name=software` and optional exact `profile` (for example `openvla`). The basic D1 directory remains separate.
See `ops/software-profiles.md` for the public contract and publication sequence.
The API and MCP serve the Software directory from D1: publish it with the import workflow's `software` scope, or
`software-benchmarks` when the Benchmarks tabs change in the same batch (dry run first), never a full import while
Components is published by id.
`datasets` imports Datasets and Dataset Metrics as one scope, with a dry run first. It validates metric foreign keys, parent resources and both directions of benchmark links against D1, while preserving all unrelated rows, search documents and Components. Both tabs are required; neither may be imported alone. Deploy the Worker that accepts this scope before running the workflow.

Both `benchmarks` and `software-benchmarks` accept an optional `benchmark_ids` input (1 to 50 distinct ids): only
those benchmarks and their results are taken from the workbook, and every other benchmark and result stays as D1 holds
it, so one reviewed batch can be published while another one is still being reviewed in the same tabs.

Deployment case history (since 1 Dec 2026, `ops/deployments/history-contract.md`): the optional tab Deployment Updates
(17 columns, `server/src/deployments/updates.js`) groups existing Deployments records into reviewed milestones. Nothing
changes while the tab is absent. Release and refresh:
1. Schema once per environment, after deploying the Worker that ships it: the import workflow with
   `operation=schema-0007` (dry run first). It creates only the four tables of `server/migrations/0007_deployment_history.sql`
   and reads no workbook.
2. If Deployments records changed, the `deployments` scope (dry run first). Then the `deployment-updates` scope (dry run
   first). It fails when a referenced record differs from the copy D1 serves, when a reviewed milestone changed in place,
   was removed, or its records changed after review, or when a correction cites an unknown revision. Keep the import log.
3. `node --no-warnings tools/export-deployment-updates.mjs --add-receipts <import log JSON>` after every such import:
   it appends the log's `publications` (product updates; backfill never has any) and its review state (milestones
   withheld because their records changed). The export refuses to run without a review state. Then
   `node --no-warnings tools/export-deployment-updates.mjs --from <export> --exported-at <ISO>` after the Deployments
   preview of the same export, then `tools/build-pages.mjs`. Never commit a snapshot built from fixtures.
4. `node --no-warnings tools/export-deployment-updates.mjs --check [--from <export>]` (in CI, with
   `tools/check-public.mjs`), `node --no-warnings --test tools/test-deployment-updates.mjs` and the server tests
   `test/deployment-history.test.js` and `test/deployment-schema.test.js`.

Deployment Planner (since 2 Dec 2026, `server/src/planner/`): private planning cases in the subscriber app (`#planner`),
stored only in D1 (migration `server/migrations/0010_deployment_planner.sql`). The context, tasks and requirements of a
case are free and are the shared intake of the Robot integration diagnostic; the plan (actions, milestones, options,
assumptions, scenarios, pilot, decisions, exports and agent grants) opens with a delivered diagnostic. Release:
1. Schema once per environment, after deploying the Worker that ships it: the import workflow with
   `operation=schema-0010`, `dry_run=true` first and then `false`, on TEST and then on production. It runs only the
   hardcoded statements of migration 0010 (`server/src/planner/schema.js`, route `POST /v1/admin/schema/deployment-planner`,
   the import's OIDC authentication), reads no workbook and alters no existing row.
2. Operator delivery of a diagnostic order: `#ops/planner/<order>` (operator passkey; a fresh assertion to create the case
   or the release, attach the PDF and deliver). Delivery issues the release, seeds the buyer's case, opens the Planner and
   records the order as delivered in one transaction; it is refused, and changes nothing, when the release is incomplete,
   the PDF is missing, the reviewed draft changed or the approved scope does not match the paid order. An earlier
   delivered order gets its case from the information the buyer submitted (no new payment, the order unchanged).
3. Tests: `test/planner*.test.js` in `npm test` (routes, revisions and conflicts, the diagnostic flow, delivery, exports,
   agent grants with the MCP client, D1 calls per request, the schema operation).

Industrial Diversification Planner (since 21 Dec 2026, `server/src/planner/industrial/`): private plans per plant in the
same app (`#industrial`), in the same D1 tables, with no schema operation. Contract, release and rollback in
`ops/industrial-planner/README.md`.

The full rows published between 16 Nov 2026 (open database) and the paywall stay in this repository's history and in
copies made then; they cannot be made secret again. See DEPLOYMENT.md, "Exposure of the open-database period".

## Layout

```
index.html, CNAME          public catalogue page, built from data/ (complete free Humanoids catalogue)
robots/, companies/        permanent public pages, one per catalogue robot and per company in the database,
                           readable without JavaScript; with sitemap.xml, 404.html and data/pages.json, built by
                           tools/build-pages.mjs from public inputs only (tools/permalinks.json keeps old addresses)
data/public/projection.json  public projection: counts and summaries of every record through the allowlist of
                           server/src/public/projection.js (tools/export-public.mjs; also used by the visitor search)
data/                      humanoids-catalogue.json, humanoids-catalogue.csv, manifest.json, preview/ (10-row previews)
tools/                     export-humanoids.mjs, build-site.mjs, verify-site.mjs, check-public.mjs
app/                       premium app served at whyhumanoid.com/app/, built from server/public by tools/build-app.mjs
server/src/relations/      Deployments-robot-company relations, rebuilt by every import (graph.js)
server/src/search/         global search and common tags, rebuilt by every import (index.js, vocabulary.js); regions in
                           English and Spanish resolved at query time over recorded geography (geo.js: UN M49, EU-27)
data/evolution/charts.json the seven evolution charts (section pages and home carousel), from public snapshots and
                           the reviewed dates of tools/evolution-review.json (tools/export-evolution.mjs)
tools/relations-aliases.json  reviewed aliases: public maker and robot model names only
server/public/             full-database app source (holds no data; calls the API on the Worker over CORS)
server/src/                API: sign-in, sessions, API keys, entitlements, Stripe, previews, full data
server/src/import/         13-tab import (service account, read-only), cleaning, persistent ids
server/migrations/         D1 / SQLite schema
server/test/               tests, synthetic fixtures only
DEPLOYMENT.md              exact remaining settings for test and production
AGENTS.md, CLAUDE.md       agent instructions (Spanish), including the mandatory close of every delivery
ops/entregas/              delivery register: one immutable close per piece of work, read by Codex (README inside)
ops/weekly-update/         state and public run records of the update; ejemplo-darwin.md is the worked example
```

## Commands

```
node tools/entregas.mjs --check             # delivery register is valid (ops/entregas)
node tools/audit-deployments.mjs --from <export.json>   # Deployments sheet vs published data, cell by cell
node tools/export-humanoids.mjs --check     # free catalogue export is current
node tools/build-site.mjs --check           # index.html is the build of data/, parity with the legacy page
node tools/build-app.mjs --check            # app/ is the build of server/public (premium app at whyhumanoid.com/app/)
node tools/build-pages.mjs --check          # robot and company pages, sitemap and 404 are the build of public inputs
(cd tools && node verify-pages.mjs)         # pages read without JavaScript: titles, canonicals, links, redirects
node --no-warnings tools/export-public.mjs --from <export>   # public projection (allowlisted counts and summaries)
node --no-warnings tools/check-reserved.mjs --from <export>  # private: no reserved value in what the site publishes
node tools/relations.mjs --check            # aliases match the catalogue; robot pages link only public preview rows
node tools/relations.mjs --from <export>    # private review report of the relations (stdout only)
node --no-warnings tools/search-tags.mjs --from <export>   # private review of search tags (stdout only)
python3 -I tools/workbook-xlsx-to-json.py <book.xlsx> <export.json> [--compare <old export>]
                                            # private export from the workbook's .xlsx download (needs openpyxl)
(cd tools && npm ci && node verify-site.mjs) # headless render: the whole free catalogue, search and filters work
node tools/check-public.mjs                 # public data guard
node tools/export-evolution.mjs --check     # evolution charts (data/evolution/charts.json) are the build of public snapshots
node --no-warnings --test tools/test-evolution.mjs   # each evolution series recomputed from its source; no paid field
node tools/verify-evolution.mjs [--base <url>] [--quick]   # browser: 10-second rotation, controls, keyboard, mobile
(cd server && npm ci && npm test)           # API tests
node server/scripts/dev.mjs                 # local app and catalogue with synthetic data, port 8787
```

## API

| Method | Path | Access |
|---|---|---|
| GET | `/v1/datasets` | public: the 13 datasets, no rows |
| GET | `/v1/datasets/{id}/preview` | public: every row of a free tab; every row of Deployments at its public fields (`public_fields`); Components is free in full; counted-only tabs return no rows; no search |
| GET | `/v1/datasets/{id}?limit&offset&q` | public for free datasets including Components; complete Deployments requires an active right, checked on every request |
| GET | `/v1/billing/plan` | public: US$100 per year, whether checkout is available |
| POST | `/v1/billing/checkout` | browser session; Stripe price verified as USD 10000 / year, no trial, first; refused while a payment is pending |
| POST | `/v1/billing/portal` | browser session of a paying account: Stripe customer portal (card, invoices, cancellation) |
| POST | `/v1/stripe/webhook` | Stripe signature, same mode (test or live) as the environment |
| GET / POST | `/v1/me`, `/v1/auth/*`, `/v1/api-keys` | sign-in flow, agent keys |
| POST | `/v1/agent/task-plan` | active subscription: candidates, dated source-linked claims with stage and conditions, missing measurements, pilot checks, evidence gaps |
| POST | `/v1/admin/import` | `x-admin-token` |


### Structured Other Robots: public HTTP and MCP

The task-led Other Robots atlas is also available at `GET /v1/atlases/other-robots` (discovery: `GET /v1/atlases`) and MCP `get_atlas` with `{"name":"other-robots"}`. CLI: `node agents/whyhumanoid.mjs atlas other-robots`. The complete public snapshot includes all six collections, provenance, limitations, version and content hash, matching the website. It has no search filters or pagination. The mixed legacy dataset remains at `/v1/datasets/other-robots` and MCP `get_rows`. No D1 import is required. Invalid public source content fails closed; see [the contract](ops/other-robots/master-contract.md).

Public release counts, wording and publication checks: [coherence procedure](ops/publication-coherence.md).

Manufacturing evidence (3 December 2026): company profiles and `/companies/#manufacturing-coverage` show selected sourced manufacturing claims, keeping capacity, targets, cumulative/period production, shipments and cycle time separate. The optional master tab `Manufacturing Evidence` (22 columns) is the source. Refresh it with `node tools/manufacturing.mjs --from <private export> --exported-at <ISO>`, verify `node tools/manufacturing.mjs --check --from <private export>`, then rebuild pages, site and app (the app embeds the public company routes). The same check must run whenever this tab changes during master reconciliation. Procedure and publication scope: `ops/manufacturing/README.md`. This is a static public-web projection, without API or MCP changes.

Manufacturing API/MCP (3 December 2026): `GET /v1/atlases/manufacturing`, MCP `get_atlas` with `name=manufacturing`, and CLI `atlas manufacturing` return the exact public company manufacturing snapshot. Shared validation preserves reported production, capacity, shipments, cadence and targets as distinct metric types, with provenance, original units, dates, null unknowns and limitations. No D1 import or access change. Contract: `ops/manufacturing/README.md`.
