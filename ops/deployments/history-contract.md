# Deployment case history and What changed: contract, version 1 (proposal)

Status: a checkpoint for review. It describes the proposed optional master tab, the private revision record, the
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
- **API.** The new dataset `deployment-updates` (category Deployments, supporting) uses the existing routes:
  - `GET /v1/datasets/deployment-updates/rows` returns every field to subscribers and the public projection to
    others, with the existing paging and `q`;
  - two filters are added: `deployment_id` and `basis=product|source` with `from` and `to`.
  The existing case read in the app adds `history` (milestones in model order) for subscribers.
- **MCP.** There is no new tool. `get_rows` with `table: "deployment-updates"` uses the same access rule, and its
  input schema gains the optional `deployment_id`.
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

1. This compatibility release ships the reader, the validator, the model, the D1 migration, the Worker,
   the web and the app. The tab is absent, so behaviour does not change. Codex deploys the Worker and verifies.
2. Codex writes the tab (27 reviewed rows, `origin=historical_backfill`, `review_state=reviewed`) and reads it back.
3. A scoped dry run, then the import: scope `deployment-updates`, which reads only this tab and the Deployments record
   hashes. That import stores the baseline revisions.
4. A static export and publication, then verification of web, API and MCP. The register follows.

## 7. Clarifications after Codex's review of 5b1c532 (1 Dec 2026)

1. **Filter parity.** Every history filter is a parameter of the same model in both transports:
   - `deployment_id`;
   - `change_type` (repeatable);
   - `basis` = `product` | `source`, with `from` and `to` (YYYY, YYYY-MM or YYYY-MM-DD);
   - `include_uncertain` = `true` | `false` (default `true`; uncertain matches carry `match: "uncertain"`);
   - `company`, `robot`, `sector` and `country` (the existing public Deployments values);
   - `q`;
   - `limit` and `offset`.

   `GET /v1/datasets/deployment-updates/rows` takes them as query parameters, and MCP `get_rows` takes the same names
   in its input schema. Both call `filterUpdates(model, params)`. A malformed date or an unknown `basis` or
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
