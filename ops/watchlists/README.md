# Watchlists and relevant change summaries (WH-WATCHLISTS-20261207)

Authorised by Javier on 7 December 2026: persistent, account-owned watchlists with a source-linked summary of relevant changes, the same from the web app and from authorised agents. On-demand only: no scheduled emails, social integrations, payments, plans, trials or discounts.

Code: `server/src/watchlists/` (pure model `model.js`, storage and access `service.js`, HTTP `routes.js`, MCP `mcp.js`, schema `schema.js`), migration `server/migrations/0017_watchlists.sql`, tests `server/test/watchlists.test.js`.

## Entitlements

- Any signed-in Why Humanoid? account may keep up to 20 watchlists. Keeping a list is account storage, not a catalogue category, a plan or a charge.
- What a summary shows follows the existing access decision (`accessOf`, `server/src/entitlements.js`) and nothing else. An active data subscription or internal access shows the full Deployments detail. Any other account, including one whose only right is a Deployment Planner right from a delivered report, sees the public Deployments fields (`server/src/access/fields.js`). A Planner right is not a subscription and gives no paid catalogue detail here.
- An OAuth connection sees full detail only if it also holds `catalogue:read` and the account has full access.
- Matching reads only public values and identities. Two readers with different access see the same matches; only the detail differs.

## Who may read and change lists

| Credential | Lists |
| --- | --- |
| Browser session (HttpOnly cookie, same origin, JSON writes) | read and write |
| Session token as Bearer | read and write |
| Agent API key (`whk_`) | none by default; `read` or `write` only through an explicit grant |
| OAuth MCP connection (`who_`) | only the consented scopes `watchlists:read` or `watchlists:write` (unchecked by default) |
| Planner case grant (`planner:*`) | none: a project grant never becomes account-level monitoring |

- Grants are set by the browser session in the app (API keys section): `GET /v1/watchlists/agents` and `POST /v1/watchlists/agents/<key id>` with `{"access":"none"|"read"|"write"}`. Revoking the key or setting `none` applies to the next call.
- Existing keys keep exactly their earlier rights. A read grant never allows create, edit, delete or review.
- Ownership is enforced in every query. Another account's list is answered as `404 watchlist_not_found`.
- Fair use is unchanged: 60 requests a minute and 5,000 a day per API key, HTTP and MCP together.

## Criteria and matching

A criterion is `{ "type", "value" }`. Values are chosen from `GET /v1/watchlists/targets?type=<type>&q=<text>` (MCP `find_watch_targets`).

| type | value | matches a milestone when one of its records… |
| --- | --- | --- |
| `company` | relations graph company id (catalogue maker `mfr_…` or Deployments organisation id) | has that maker, or that organisation |
| `robot` | catalogue robot id | is linked to that robot **at model level** by the relations graph |
| `deployment` | `deployment_id` | belongs to that case |
| `sector` | recorded sector | has that sector |
| `task_category` | recorded task category | has that task category |
| `country` | recorded deployment country | names that country |
| `benchmark` | benchmark id `bm-…` | (benchmark evidence milestone) is about that benchmark |
| `benchmark_protocol` | protocol id `bp-…` | lists that protocol (an adaptation is never its parent: following `bp-robodojo` never matches RoboDojo-RC) |
| `evaluated_configuration` | configuration id `cfg-…` | lists that configuration |
| `evaluation_task` | task key `<bm-id>|<task scope>` | lists that benchmark task |
| `software_profile` | published software profile id, for example `unitree-robotskills` | (reviewed software event) is about that exact profile |
| `commercial_offer` | offer id `off_…` | (offer version) belongs to that offer |

Benchmark criteria (WH-EVAL3, 7 Dec 2026) take their targets only from the published `data/benchmarks/evidence-events.json` catalogue (`server/src/benchmarks/events.js`). They match benchmark evidence milestones only, and Deployments criteria match Deployments milestones only.

- `match: "any"` (default): at least one criterion matches. `match: "all"`: every criterion matches (each through any record of the same milestone). `all` across the four families (Deployments, benchmark, software, offers), or with two software profiles or two offers, is refused with 400 `incompatible_criteria` (no change is both); a mixed `any` list keeps all its items in one review ledger.
- Refused, never broadened: unknown types (`unsupported_predicate`), regions instead of countries (`unsupported_predicate`), values that do not exist in the current catalogue (`unknown_target`). No substring, name or topical matching; knowing only the maker never matches a robot model; a family-level link is not a model.
- One milestone matched by several criteria is one item with several `matched_because` reasons. Distinct milestones stay distinct.

## Coverage

Summaries cover **reviewed milestones of Deployments case histories** (the Deployment Updates tab, `server/src/deployments/history.js`), with the same withholding as every reader: draft, withdrawn and review-held milestones are never served. Every response repeats the coverage and lists `followed_without_history` criteria. They also cover **published benchmark evidence milestones** (`data/benchmarks/evidence-events.json`, read with the bounded validated reader of `server/src/benchmarks/public.js`): coverage expansion, measured change (same protocol, measure, task, model and recorded configuration factors; ordered only with equal denominators and no unknown factor), correction, revision and withdrawal. Baseline milestones are history. A product-update milestone enters the review ledger only once its batch carries a publication receipt (`node tools/benchmark-events.mjs seal`). Served values follow the current snapshot, so a withdrawn observation or measured change disappears on the next read. If the events file cannot be read, a list with benchmark criteria answers 503 `benchmark_evidence_unavailable` (counts `null`), never "no changes"; Deployments-only lists are unaffected. Software events and commercial offers are covered as described in the next section. Robot, company, component, integrator, dataset, report and news pages have no versioned change stream yet and are never reported as tracked.

At 7 December 2026 production serves 72 milestones, all `historical_backfill`, and no product-update receipt. A new list therefore shows that history and an honest empty "since your last review" view. No production event is created to test notifications.

## Software events and commercial offers (WH-AGENTS P2, 17 December 2026)

Both are public data, identical for every scope. No migration: they use the existing lists, ledger, tokens and grants.

**Commercial offers** (`offer-events.js`) reuse `offerChanges` over the published `data/commercial-offers/atlas.json`: one item per immutable offer version, compared with the previous one (terms, charges, responsibilities).

| `publication.state` | Meaning | Can be new |
| --- | --- | --- |
| `published` | `first_published_at` is known | yes |
| `recorded_only` | only `recorded_at` is known | no, history |
| `unknown` | neither is known | no, history |

**Software events** (`software-events.js`) come from `data/software/decision-events.json`, contract `software-decision-events/1`, append-only:

- `event_id` is `se_<profile_id>_r<n>`. Revisions are contiguous and each supersedes the previous one.
- Each event states the prior and new claim, public sources, at least one point of missing evidence, the affected decisions and the next check.
- `baseline` is material already in the catalogue when tracking began. It is history and can never carry a receipt.
- `product_update` is new material. It stays history (`not_published`) until it is sealed with a publication receipt. Source and review dates never stand in for that time.
- An event whose profile is not in the published Software atlas is withheld.

Seal only after the event and its profile are verified live on Pages. `publishedAt` is the verified publication time:

```
node --input-type=module -e '
import { readFileSync, writeFileSync } from "node:fs";
import { sealSoftwareEvent } from "./server/src/watchlists/software-events.js";
const [eventId, publishedAt, pagesRun, commit] = process.argv.slice(1);
const p = "data/software/decision-events.json";
writeFileSync(p, JSON.stringify(sealSoftwareEvent(JSON.parse(readFileSync(p, "utf8")), { eventId, publishedAt, pagesRun, commit }), null, 1) + "\n");
' <event_id> <ISO UTC> <pages run id> <commit sha>
```

**Decision impact** (`impact.js`): each item lists the decisions it can affect with `revisit`, `recheck`, `hold` or `no_change` and a reason. It approves nothing, changes no plan and sends nothing.

- A withdrawn or unavailable offer sets `economics` and `commercial_route` to `revisit` and `technical_fit` to `no_change`. Earlier versions and their evidence stay in history.
- A new offer version reopens only the decisions fed by the terms that changed.

**Failures.** If a source cannot be read, the lists that need it answer 503 `software_events_unavailable` or `commercial_offers_unavailable`, with `null` counts. Other lists and their cursors keep working. Every call that syncs the ledger reads all sources, so following something late does not make a publication from before the last review look new.

**From a plan.** Overview, and Options when the Planner is open, offer "Choose a watchlist". The lists are read only on that click. The plan name and address stay in the page's memory for the "Back to the plan" link, tied to the signed-in account. Nothing about the plan is sent or stored, and neither the plan nor its sharing changes.

## Items

Benchmark items (`source: "benchmark-evidence-events"`) carry the benchmark, change class and kinds, `what_changed`, the observations as reported (value, unit, denominator, task, model, result date with its stated meaning, source), measured changes with `limits`, `superseded_result_ids`, source publication dates and `first_published_at`, and the evidence note (not replicated; never a ranking, cause, transfer or readiness claim). They are public data and identical for every scope.

Each item: `event_id` (the stable `update_id`), case id, name and permanent `case_url`, change types, a deterministic `what_changed` sentence, `correction` and `regressive` flags, origin, three separate times (source publication dates; product publication time `first_published_at`; event date for full access only), the evidence records with source title, URL, publisher, date and recorded statuses, `before_after.established: false` (a milestone adds evidence; previous values are not invented), `evidence_status` and `matched_because`. Full access adds summary, limitations, previous records, superseded event, correction reason and open questions. Public access says these come with the subscription.

## New since review, baseline and edits

- The review ledger (`watch_event_ledger`) gives each served product update one sequence number, the first time the service sees it, in product publication order. Historical backfill never enters it, so it is never new. Repeated reads add nothing.
- On creation the list's boundary is the current end of the ledger: everything already published is history.
- `since_review` (default view): matched items after the boundary, oldest first, with a `review_token` (`wr2.<revision>.<seq of the last item on the page>.<signature>`). The signature is an HMAC with the list's private random `proof_key` (stored in its row, never returned, deleted with the list; no new secret) over the account, the list, the revision and the page cutoff. A made-up, altered, unissued or other list's token is refused with 400 `invalid_review_token`; a genuine token of an earlier revision with 409 `review_token_stale`. `history`: every matched item, newest source date first, optional `from`/`to` on source publication dates (an item partly in the window is marked `window_match: partial`).
- Reading never marks anything reviewed. `POST /v1/watchlists/<id>/review` with a `review_token` moves the boundary forward only, only up to that page: later pages and items published after the read stay unread for every client. An older token never moves it back. The response records who reviewed (web app, agent API key id or OAuth connection).
- Editing criteria or the match rule increments `revision`. Earlier tokens and cursors are refused with 409 and must be read again. The boundary is kept: matching changes published after the last review appear as new; earlier ones are history. A rename keeps the revision. `PATCH` takes an optional `revision` precondition.
- Pages: `limit` 1 to 50 (default 20), `next_cursor` keyed on the item order and signed like review tokens, bound to the account, list, view, window and revision (history cursors also to the published history snapshot). Its payload is checked field by field. A malformed, altered or other list's cursor is 400 `invalid_cursor`; a cursor of an earlier revision is 409 `watchlist_changed`; a history cursor read across a new import is 409 `snapshot_changed`. Start again without a cursor.
- Nothing is cached: every response is `private, no-store` and built from what D1 serves now, so withheld or withdrawn evidence disappears on the next read.

## Routes

HTTP (session or granted API key): `GET/POST /v1/watchlists`, `GET/PATCH/DELETE /v1/watchlists/<id>`, `GET /v1/watchlists/<id>/changes?view=&from=&to=&limit=&cursor=`, `POST /v1/watchlists/<id>/review`, `GET /v1/watchlists/targets`; session only: `GET /v1/watchlists/agents`, `POST /v1/watchlists/agents/<key id>`.

MCP (`/mcp` with a session token or granted key; `/mcp/planner` with an OAuth connection holding the scopes): `list_watchlists`, `find_watch_targets`, `get_watchlist_changes` (read); `create_watchlist`, `update_watchlist`, `mark_watchlist_reviewed`, `delete_watchlist` (write). A connection without watchlist access does not see these tools.

CLI: `node agents/whyhumanoid.mjs watchlists …` (see `agents/guide.txt`).

Web app: **Watchlists** in the account navigation (`/app/#watchlists`, one list at `#watchlists/<id>`). Lists, onboarding, create and edit with pickers from the target lists (no typed ids), the new and history views with dates, sources, reasons and coverage, an explicit review button for the updates on screen, delete with confirmation, and per-key watchlist access (No access, Read only, Read and change) under Agent access. Source `server/public/` (generated `app/` with `node tools/build-app.mjs`).

## Tests

- `cd server && node --test test/watchlists.test.js` (in `npm test`): schema, grants, ownership, validation, matching, baseline, pagination, signed review tokens and cursors (forged, altered, cross-list, stale snapshot), filter edits, redaction, withholding, CSRF, MCP parity.
- `cd server && node --test test/watchlists-benchmarks.test.js` (in `npm test`): benchmark targets, baseline and unsealed batches as history, sealing, exact protocol/configuration/task matching without lineage inheritance, mixed lists through one ledger with pagination and stale cursors, `incompatible_criteria`, withdrawal on the next read, unavailable evidence as 503, MCP parity.
- `cd server && node --test test/watchlists-decisions.test.js` (in `npm test`): withdrawn, repriced and technically changed offers, publication states, software baseline, withholding and seal, event contract, mixed criteria, replay, late follow, failed sources, private access, MCP parity.
- `node tools/verify-watchlists.mjs [--shots <dir>]` (real browser against a local server with synthetic data; `WH_CHROMIUM=<path>` to use an installed Chromium): create, edit by an agent through MCP, reload, new items, review, read-only and revoked grants, error and empty states, public-scope redaction, delete, keyboard focus, 320, 390 and 1280 px.

## Release

1. PR, CI and Codex technical review.
2. Deploy the Worker to TEST, run `schema-0017` with `dry_run` then apply on TEST, exercise the routes.
3. Deploy the Worker to production, run `schema-0017` dry run then apply in production, publish Pages (app and docs), and verify with an owner or internal account and disposable synthetic lists, then delete them.

The schema operation only creates missing objects of migration 0017 and never touches existing tables or rows. No workbook import, secret, Stripe, contract or newsletter change is part of this release.
