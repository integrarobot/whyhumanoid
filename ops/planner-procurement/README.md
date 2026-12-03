# Supplier requests, offer scope and requirement tests

Updated: 2026-12-03. Implementation and release procedure; not a production deployment receipt.

## Behaviour

The private Planner has a **Suppliers and tests** section under the existing case entitlement. It contains:

- A common scope-line list and explicit per-supplier selection of requirements, task, scope lines, test protocols and authorised source links.
- A preview of the exact supplier projection. Preparing a version requires reviewing it and confirming authority to share it. This saves an immutable snapshot, its content hash and date. It does not send anything, record a purchase or confirm a meeting. Download Markdown or JSON.
- Supplier quotations with references, versions, price ranges, currencies, tax and price bases, commitment, validity, lead time and source locators. Updating a quotation preserves its previous record in private history.
- One response per quotation and scope line: included, excluded, optional or unknown; bundled, additional or unknown pricing; responsibility, source and conditions. Bundled line prices cannot be entered a second time. No ranking or inferred all-in customer cost is produced.
- Requirement tests with conditions/variant, protocol, agreed criteria, measurement point/window, optional numerical rule, evidence source and execution/acceptance roles and dates. A supplier declaration is distinct from a performed test. Acceptance needs an evidence record; an unmet numerical target cannot be accepted. Accepted and failed results are preserved; another run is a new test. No test operation changes a requirement's status automatically.
- Change indicators for request sources, requirement tests, and quotation/scope responses. Previous request downloads remain byte-identical. An earlier test does not silently apply to a changed requirement.

Only selected outward-facing fields enter a supplier request. Internal requirement notes, company context, other tasks, quotations, competitor data and test results are excluded. Explicitly selected source links remain links; the server does not fetch or distribute original files. The user must verify access to those sources separately. No additional model provider or storage service is used.

## Data and access

`server/migrations/0016_planner_procurement.sql` adds one private table, `planner_procurement`, keyed by case. It does not rebuild existing tables, change the catalogue, import the workbook or touch the community-access migration 0013.

All writes use the existing case revision transaction and history. Long-lived browser editors keep the revision at which editing began, including retries. Stale writes cannot overwrite another edit. Workspace limits: 200 records including quotation history, 30 prepared versions and 512,000 UTF-8 bytes per case. Requests may select up to 100 references and 20 HTTPS source links.

Dedicated routes require the owner's session and the active case entitlement. Another account receives 404. API keys cannot write or download supplier packages through these routes. The existing per-case delegated read model and full private JSON export include the procurement workspace only when the feature and entitlement are active; existing grant revocation and isolation apply. The assistant receives only a bounded summary when invoked through its existing consent flow, without the supplier documents or source links.

No project contents are written to public assets, telemetry, email or Git. Tests, browser screenshots and fixtures committed to this repository must be fictional. Customer acceptance materials belong outside the checkout.

## API

- `GET /v1/planner/cases/:case/procurement`: fields, limits and private workspace/matrix.
- `POST .../procurement`: `{revision, collection, data, id?}`. Collections: requests, lines, offers, responses, tests. An explicit `operation: "archive"` archives an unreferenced record without deleting its stored data.
- `POST .../procurement`: `{revision, collection:"requests", id, operation:"freeze", authorised_to_share:true}`. Creates a prepared version, or returns the identical existing version without a write.
- `GET .../procurement/requests/:id/preview`: exact allowlisted draft content and current case revision.
- `GET .../procurement/versions/:id.md` or `.json`: immutable private package.
- `GET .../procurement/matrix.csv`: formula-safe private comparison.

Source locators and evidence are entered by the team; the software does not independently verify them or certify the installation. Separate charges and missing scope remain visible rather than being silently added to a headline price. A current complete scope does not demonstrate technical feasibility.

## Release

Migration 0016 is reserved for procurement to avoid the parallel intake and report-automation migrations originally numbered 0014. Validate the TEST candidate before merging and publishing its Pages build; production follows the verified TEST source.

1. PR and CI through the normal workflow. Preserve concurrent Planner work, entitlements, subscriptions, prices, runtime and bindings.
2. Deploy the reviewed backend to TEST with `PLANNER_PROCUREMENT_ENABLED` absent/false. Use `ops/worker-deploy.md` and the current active runtime/bindings.
3. Run **Import private workbook** with `operation=schema-0016`, `target=test`, `scope=all`, no IDs, first `dry_run=true` then false. This branch uses only the hardcoded private table statement through `/v1/admin/schema/planner-procurement`; it reads no workbook.
4. Set `PLANNER_PROCUREMENT_ENABLED=true` only after migration, preserving unrelated vars. Verify owner access, free/foreign denial, preview, matrix, change indicators and downloads with a fictional case.
5. Repeat the reviewed backend, schema dry run/application and activation in production. Publish the exact app build through Pages. Verify deployed bytes, model flag and protected routes before claiming release. Rollback: disable the flag without deleting private data.

When another release owns the active TEST deployment, use an isolated version preview of that same TEST Worker:
upload with `--preview-alias rfq-560` and no `versions deploy`. Keep the existing runtime, secrets and bindings; only
the preview version gets its own origins, site pin and feature flag. Record that the uploaded version has zero active
traffic before and after the checks. The workflow on main accepts `planner_preview=true` only with `target=test` and
`operation=schema-0016`, and sends the schema request to the fixed `rfq-560` hostname. It never imports workbook data.
Run the same private fictional checks at the preview URL; production uses the default workflow target and the same
reviewed feature source. An unfinished feature from another branch is not a publication dependency.

## Verification

```bash
cd server
npm test
```

```bash
node tools/verify-planner-procurement.mjs --out /tmp/procurement-browser
node tools/verify-planner.mjs
node --test tools/test-csp.mjs
node tools/check-csp.mjs
node tools/check-public.mjs
node tools/build-app.mjs --check
node --test tools/test-planner-preview-workflow.mjs
```

The browser check supports `PLAYWRIGHT_CHROMIUM_EXECUTABLE` for an already installed local browser. It exercises real UI/API writes and reloads at 320, 390 and 1440 pixels, recipient projection, version downloads, scope responses, declarations and stale editor protection. No external supplier, payment or model call is made.
