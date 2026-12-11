# Deployment case history and What changed: contract, version 1 (proposal)

Status: accepted contract with the implementation notes of section 8. It describes the optional master tab, the private revision record, the
shared model and the API and MCP integration. It is not an import receipt.

Javier authorised the scope on 1 Dec 2026. Codex reviewed the content of the ten-case pilot: 27 milestones over 47
existing records.

## Principles

- **The baseline stays.** 138 cases and 230 records keep their IDs, URLs and values. The Deployments tab (47 columns)
  does not change.
- **The tab is optional.** Without the new tab, every reader behaves as today.
- **A milestone groups evidence.** It groups existing records about one event. It never replaces them, and every
  record stays reachable from it.
- **Three separate times:**
  - event time, only when a source establishes it;
  - source publication date, with its original precision;
  - product publication time, taken only from a successful import receipt.
- **Backfill is not news.** Historical backfill never has a product publication time and never enters a "new since"
  feed.
- **Corrections supersede.** A correction is a new row that supersedes the old one, with its reason. The prior record
  values are retained privately (see "Private record revisions").
- **Interpretation is paid data.** Summaries, limitations, previous-record links and the interpreted timeline belong to
  the subscription. Public pages show only public deployment fields plus the explicitly public update metadata listed
  below.

## 1. Optional native tab "Deployment Updates" (exact title; snake_case headers like Deployments)

The header row has 17 columns, in this order:

| # | Header | Kind | Rule |
|---|---|---|---|
| 1 | `update_id` | text | `du_` followed by 12 lowercase hex characters; unique and stable for ever |
| 2 | `deployment_id` | text | An existing `deployment_id` of the Deployments tab |
| 3 | `change_types` | JSON list | One or more of the vocabulary below |
| 4 | `record_ids` | JSON list | The current evidence `record_id`s of this deployment. Every record of a reviewed case belongs to exactly one milestone that is not superseded |
| 5 | `previous_record_ids` | JSON list | Records of the same deployment that this milestone follows; `[]` for the first |
| 6 | `source_ids` | JSON list | Must equal the set of `source_id` values of `record_ids` |
| 7 | `source_publication_dates` | JSON list | Must equal the set of `publication_date` values of `record_ids`, with the same precision (YYYY, YYYY-MM or YYYY-MM-DD) |
| 8 | `event_date` | text | YYYY, YYYY-MM or YYYY-MM-DD, or empty |
| 9 | `event_date_basis` | text | `stated_in_source` (needs `event_date`) or `not_established_for_this_group` (needs it empty) |
| 10 | `summary` | text | Required; subscription only |
| 11 | `limitations` | text | Required; subscription only |
| 12 | `origin` | text | `historical_backfill` or `product_update` |
| 13 | `review_state` | text | `reviewed`, `draft` or `withdrawn`; only `reviewed` reaches any reader |
| 14 | `recorded_at` | text | ISO 8601 UTC time the row was written after review (the editorial receipt), not a publication time |
| 15 | `supersedes_update_id` | text | Optional `du_` ID of the row this one corrects (that row is then `withdrawn`) |
| 16 | `correction_reason` | text | Required with `supersedes_update_id` or with change type `catalogue_correction` |
| 17 | `prior_revisions` | JSON list | `[{"record_id","sha256"}]` of the private record revisions a correction relies on (see section 3); required with `catalogue_correction` |

The `change_types` vocabulary is closed, and a new value fails the import until it is reviewed:

- `additional_evidence`
- `documented_stage_change`
- `new_task_or_expansion` (planned expansion is stated as planned in the summary and the limitations)
- `additional_corroboration` (syndicated news is not corroboration)
- `reported_results`
- `catalogue_correction` (an editorial correction, never an operational event)
- `reported_pause_or_closure` (only when a source states it; silence is not a pause)

Codex's `change_type_candidate` values map one to one: write them as a one-element list, for example
`["reported_results"]`.

The validator lives in `server/src/deployments/updates.js` and is shared by the Worker import and the static
exporter. It checks:

- exact headers, ID formats and uniqueness;
- that every reference resolves (deployment, records, previous records, superseded row);
- that sources and publication dates equal those of the referenced records;
- the vocabularies and partial dates;
- that within a case each record belongs to exactly one reviewed, non-superseded milestone;
- `previous_record_ids` within the same deployment and without cycles;
- strict JSON, no markup, and the backfill and publication rules below.

Any failure stops the import, so nothing is published by accident.

## 2. Product publication time (never edited by hand)

- `first_published_at` is not a sheet column.
- On the first successful scoped import that contains a reviewed `product_update` row, the Worker records it in a new
  D1 table, `deployment_update_publications(update_id PRIMARY KEY, first_published_at, import_run)`. The time is the
  completion time of that import, with its run ID.
- The value is written once. Retries and reimports keep it (`INSERT OR IGNORE`), so a rerun never creates duplicates
  or moves a date.
- `historical_backfill` rows never receive a publication time. The ten-case pilot is entirely backfill, so the
  product-update feed starts empty.
- The static site gets receipts from an append-only public ledger, `data/deployments/update-receipts.json`
  (`update_id`, `first_published_at`, `import_run`). It is added after a successful import by the release PR, from the
  import log, never from a source date or a message time.

## 3. Private record revisions (corrections stay reproducible)

- Every Deployments import computes, for each record, the SHA-256 of its canonical payload: the 47 values in header
  order, as a JSON array of trimmed strings, with null for an empty cell.
- The Worker stores each new `(record_id, sha256)` with its full payload in a new private D1 table,
  `deployment_record_revisions(record_id, sha256, payload_json, first_seen_at, import_run)`, using `INSERT OR IGNORE`.
  The table is never served by any route or tool and never exported.
- The first import after the deploy stores the 230 baseline revisions. Codex's local baseline hashes, computed the
  same way, cross-check them.
- A later overwrite of a Deployments row keeps the earlier payload in the table, so "before and after" can always be
  rebuilt. A `catalogue_correction` row cites the exact prior revision in `prior_revisions`, and the import fails if
  that hash is unknown.
- Nothing private enters Git: no payloads, hashes of private values or summaries in public files.

## 4. Shared model and access (web, API and MCP)

One module, `server/src/deployments/history.js`, is used by the Worker and by `tools/` to group, order and filter.

- **Order:** by source publication interval, then `update_id`. A partial date is an interval (a month covers all its
  days). Overlapping intervals are reported as "order not established", never forced into a sequence. Undated
  entries form an explicit group.
- **Filters:**
  - two separate date modes, product publication and source publication;
  - change type;
  - the existing company, robot, sector and country filters (public fields of the records).
  A partial date that only overlaps a range boundary is returned as an uncertain match.
- **Public projection** (`DEPLOYMENT_UPDATES_PUBLIC` in `server/src/access/fields.js`, the only allowlist):
  - `update_id`, `deployment_id`, `change_types`, `record_ids`, `source_publication_dates`, `origin` and
    `first_published_at`;
  - joined, for display, only with the 18 public Deployments fields.
- **Subscription only:** `summary`, `limitations`, `previous_record_ids`, `event_date`, `event_date_basis`,
  `supersedes_update_id`, `correction_reason`, the case history view and the drill-down to every field of every
  record.
- **API.** The new dataset `deployment-updates` (category Deployments, supporting) uses the two existing dataset
  routes, with their existing authentication (amended 1 Dec 2026; there is no `/rows` route):
  - `GET /v1/datasets/deployment-updates` returns every field to subscribers (401 without a credential, 403 without
    an active subscription, as for every subscription dataset);
  - `GET /v1/datasets/deployment-updates/preview` returns the public projection to anyone;
  - both take the section-7 filters, page with `limit` (1 to 100, default 25) and `offset`, and search with `q`.
  Naming one `deployment_id` adds `case` (coverage and the latest milestone, see section 8) on both routes, and
  `history` (milestones in model order, with their order flags) for subscribers. The app reads the case history
  through that subscriber call.
- **MCP.** There is no new tool. `get_rows` with `table: "deployment-updates"` uses the same access rule and the same
  model; its input schema gains the optional history filters (section 7). Free text keeps its existing MCP name,
  `query` (HTTP `q`).
- **Agent contract.** `/agents/` and `server/src/evidence/contract.json` document IDs, paging, the date bases and
  access. A general `known_at` query stays unsupported.

## 5. Web

- **What changed.** A compact block on `/deployments/`, just before the catalogue, with a jump link at the top.
  - Default mode is product publication: it lists the latest six product updates. While there are none it says so,
    for example "No product updates published yet", and offers source history.
  - In source-publication mode it lists backfill and other updates by source date.
  - Each entry shows the date basis, the case link and only public values.
- **Case pages** (`/deployments/<slug>/`) show the public latest-update line and a history coverage label:
  - "History reviewed (n milestones)";
  - "History not yet reviewed";
  - "Single evidence record".
  The detailed timeline stays in the subscriber app.
- Filter state lives in the URL. There is keyboard access, an empty state, and the page reads without JavaScript.

## 6. Release order

0. **Schema first** (amended 1 Dec 2026). The new Worker reads and writes the four tables of migration 0007, so they
   must exist before it is deployed. D1 REST is not available to the release identity, so the schema is applied
   through the existing GitHub OIDC import path: workflow `import-workbook.yml` with `operation=schema-0007`. It runs
   only the hardcoded `CREATE TABLE IF NOT EXISTS` statements of `server/src/deployments/schema.js` (a test proves they
   equal the migration file), sends no SQL or identifiers, reads no workbook, and prints a receipt (operation,
   dry_run, migration, each table `existed`, `created` or `planned`, time). The route
   (`POST /v1/admin/schema/deployment-history`) ships with this release, so the first schema call runs against the
   new Worker. The order is therefore: (a) deploy this Worker to test; (b) schema dry run on test; (c) schema run on
   test; (d) the same three steps on production. Until step (c) imports that write Deployments fail with "no such
   table" (they write nothing), and the history routes answer with no receipts and no withheld milestones. Run no
   import between the deploy and the schema run. The workflow must be dispatched on `main`:

   ```sh
   # test: read-only check, then create
   gh api -X POST repos/integrarobot/whyhumanoid/actions/workflows/import-workbook.yml/dispatches \
     -f ref=main -f 'inputs[target]=test' -f 'inputs[operation]=schema-0007' -f 'inputs[scope]=all' -f 'inputs[dry_run]=true'
   gh api -X POST repos/integrarobot/whyhumanoid/actions/workflows/import-workbook.yml/dispatches \
     -f ref=main -f 'inputs[target]=test' -f 'inputs[operation]=schema-0007' -f 'inputs[scope]=all' -f 'inputs[dry_run]=false'
   # production: the same, with target production
   gh api -X POST repos/integrarobot/whyhumanoid/actions/workflows/import-workbook.yml/dispatches \
     -f ref=main -f 'inputs[target]=production' -f 'inputs[operation]=schema-0007' -f 'inputs[scope]=all' -f 'inputs[dry_run]=true'
   gh api -X POST repos/integrarobot/whyhumanoid/actions/workflows/import-workbook.yml/dispatches \
     -f ref=main -f 'inputs[target]=production' -f 'inputs[operation]=schema-0007' -f 'inputs[scope]=all' -f 'inputs[dry_run]=false'
   ```

   The default `operation=import` is the import exactly as before. A rerun of the schema operation reports every table
   as `existed` and changes nothing.
1. This compatibility release ships the reader, the validator, the model, the D1 migration, the Worker,
   the web and the app. The tab is absent, so behaviour does not change. Codex deploys the Worker and verifies.
2. Codex writes the tab (27 reviewed rows, `origin=historical_backfill`, `review_state=reviewed`) and reads it back.
3. A scoped dry run, then the import: scope `deployment-updates`, which reads only this tab and the Deployments record
   hashes. That import stores the baseline revisions.

   ```sh
   gh api -X POST repos/integrarobot/whyhumanoid/actions/workflows/import-workbook.yml/dispatches \
     -f ref=main -f 'inputs[target]=production' -f 'inputs[operation]=import' -f 'inputs[scope]=deployment-updates' -f 'inputs[dry_run]=true'
   ```

   then the same with `inputs[dry_run]=false`. If the dry run reports a record that differs from the served copy, run
   the `deployments` scope (dry run first) before it. Keep the import log: its `run_id` and `publications` feed
   `node --no-warnings tools/export-deployment-updates.mjs --add-receipts <log.json>` (none for the backfill pilot).
4. A static export and publication (`node --no-warnings tools/export-deployment-updates.mjs --from <export>
   --exported-at <ISO>`, after the Deployments preview of the same export, then `node tools/build-pages.mjs`), then
   verification of web, API and MCP. The register follows.

## 7. Clarifications after Codex's review of 5b1c532 (1 Dec 2026)

1. **Filter parity.** Every history filter is a parameter of the same model in both transports:
   - `deployment_id`;
   - `change_type` (repeatable);
   - `basis` = `product` | `source`, with `from` and `to` (YYYY, YYYY-MM or YYYY-MM-DD);
   - `include_uncertain` = `true` | `false` (default `true`; uncertain matches carry `match: "uncertain"`);
   - `company`, `robot`, `sector` and `country` (the existing public Deployments values);
   - `q`;
   - `limit` and `offset`.

   `GET /v1/datasets/deployment-updates` and its `/preview` take them as query parameters, and MCP `get_rows` takes
   the same names in its input schema, except free text, which keeps its existing MCP name `query` (HTTP `q`). Both call `filterUpdates(model, params)`. A malformed date or an unknown `basis` or
   `change_type` returns `400` with `invalid_filter` (MCP: `{ error: "invalid_filter" }`). Existing `get_rows` calls
   without these parameters behave exactly as before, and the parameters only apply to `deployment-updates`. Tests
   assert identical result IDs, in the same order, for combined filters through HTTP and MCP.
2. **Correction of the same record.** A correction that overwrites the same `record_id` is expressed by
   `prior_revisions: [{"record_id": "rec_x", "sha256": "<before>"}]` together with that record in `record_ids`, and
   never by listing the record in its own `previous_record_ids`: the validator rejects a self-reference there. The
   pair (`record_id`, before hash) must exist in `deployment_record_revisions`, and the record's current hash must
   differ from it. The before payload is never deleted, even when the source row changes again or the group is
   superseded. A synthetic regression covers this case.
3. **Scoped import against the live revision.** The `deployment-updates` scope reads the Deployments tab only to hash
   the referenced records. It aborts unless each referenced record's hash in the export equals the hash of the record
   currently served from D1. In that case the coordinated release first runs the existing `deployments` scope with
   its dry run, and only then `deployment-updates`. Publication rows (`first_published_at`) are written in the same
   D1 batch as the updates, only after every validation, so a failed import writes nothing. A retry keeps the original
   value (`INSERT OR IGNORE`). The public receipts ledger is appended only from a successful import log.

A ledger stored from now on records what Why Humanoid? published and when; it does not establish general historical
`known_at`.

## 8. As implemented (1 Dec 2026, after Codex's reviews of 06d7676 and bb0848c)

1. **Validation by review state.** Reviewed rows get every check of section 1. Draft and withdrawn rows reach no
   reader, so they are checked for shape only (IDs, vocabularies, strict JSON, dates, markup, supersession), not
   against the current Deployments records they may no longer match.
2. **Source-date filters match each source period, never the envelope.** A milestone matches with certainty when one
   of its source publication dates lies wholly inside the window; it is an uncertain match (`match: "uncertain"`)
   when none does but one overlaps a boundary; otherwise it does not match. The envelope (earliest start to latest
   end) only orders and displays. Feeds are newest first: `basis=product` by first publication, otherwise by source
   date, undated last.
3. **The latest milestone is never forced.** The candidates are every dated milestone whose interval ends on or after
   the latest start among them; `established` is true only when one remains. The API and MCP return
   `case.latest = { established, candidates }` (public fields), subscribers also `history.latest`, and the case page
   names every candidate "in no established order" instead of one latest update.
4. **A public model holds only public values.** For visitors the shared model keeps the projection plus derived
   ordering aids (source periods, envelope, order flag), so no accessor can return a subscriber value. It is read in
   one SQL statement per request (milestones and Deployments at the scope's values, receipts, withheld IDs).
5. **Reviewed milestones are immutable and tied to the records they were reviewed against.** Two more private D1
   tables, in migration 0007:
   - `deployment_update_record_revisions(update_id, record_id, sha256, first_seen_at, import_run)` records, once,
     the revision of each record a milestone was accepted against;
   - `deployment_update_stale(update_id, record_id, detected_at, import_run)` withholds a milestone from every
     reader when a Deployments-only import changes one of those records. The case then reads "History under review
     after a source change".
   An import of the Updates tab (full or scoped) fails closed when a reviewed milestone's record changed since review,
   when a reviewed row is removed, moved back to draft or changed in place (every field except `recorded_at`, compared
   after trimming and sorting unordered lists), and when it is withdrawn without a reviewed same-case row that
   supersedes it with a `correction_reason`. Whitespace and row order alone change nothing.
6. **Receipts in the import log.** The import response and the workflow log print `run_id`, `history` (counts) and
   `publications` (`update_id`, `first_published_at`, `import_run`), from which
   `node tools/export-deployment-updates.mjs --add-receipts <log.json>` appends `data/deployments/update-receipts.json`.
7. **The static site follows the accepted review state.** Every import that writes Deployments or the Updates tab
   prints `history.review_state` (`at`, `withheld_update_ids`, `under_review_deployment_ids`; ids only). The release PR
   appends it, with the receipts, to the append-only public ledger `data/deployments/update-review-state.json`
   (`--add-receipts <log>`). The exporter refuses to run without a review state, or when its withheld milestones or
   cases do not match the export, and the snapshot omits the withheld milestones and names their cases as under
   review, so the web says what the API and MCP say.
8. **Discovery.** What changed filters the whole set before showing the first six product updates, offers the rest,
   and links to the complete explorer in the app (`/app/#deployment-updates`, public values without signing in) with
   the current basis and change type. Each case page links to its own timeline and records in the app
   (`/app/#case/<deployment_id>`), with words that fit its coverage; under review it names no latest update.
   Every milestone has a stable address in the app, `/app/#case/<deployment_id>/<update_id>`, which scrolls to it below
   the header, highlights it and survives reload; each public What changed entry links to it.


## Static export with reviewed corrections (11 December 2026)

A fresh in-memory export has no private record revision store. For a workbook containing a `catalogue_correction`, supply authentic, retained private workbook exports with `--history-from <private-export.json>` (repeatable) to `tools/export-database.mjs`, `tools/audit-deployments.mjs`, `tools/check-workbook.mjs`, `tools/search-tags.mjs` and `tools/sync-humanoids.mjs --from-export`. The tool validates their Deployments schemas and computes the shared canonical revisions into only the fresh private cache; it imports neither their current catalogue rows nor their history milestones. No payload, revision hash or private path enters public output. An unavailable or wrong prior payload still fails validation. The source and its independent native readback must be recorded in the release evidence.

This supports reproducible static checks; it is not evidence that a revision exists in production. The unchanged live `deployments` then `deployment-updates` dry runs and imports must validate the exact old hash in D1, current served records, immutable milestones and the same-case supersession before publication is complete.
