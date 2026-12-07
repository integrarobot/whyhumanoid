# WH-OPTIMUS-20261207: Optimus development history, checkpoint

Branch `claude/stoic-maxwell-432hsy-optimus-history`. The page keeps its identity: `/humanoids/tesla-optimus-gen-2-86/`, catalogue record 86, `hum_1duoLD2yt48taF5T`. The history covers the Tesla Bot / Optimus programme, and says so on every row.

## Source receipt

[`rows.json`](rows.json) holds the 30 rows of the native tab `Robot History`, exactly as read from the workbook export of 2026-12-07 07:33:19 UTC (content freeze after Codex checked the eleven Tesla watch pages), in the header order of [`../master-contract.md`](../master-contract.md).

- All 30 rows are `published`: 25 linked to an original source and 5 still pending (editorial-only or awaiting a content check).
- 33 sources.
- Codex reviewed the footage of the two former drafts (`optimus-2024-05-05-trying-to-be-useful` and `optimus-2025-12-02-lab-record`) and published them; row 23 (pilot line) now cites the Tesla post of 2025-11-06.
- `data/robots/history.json` is exported from that same read with `--exported-at 2026-12-07T07:33:19Z`, and `--check --from <that export>` matches it.
- The eleven original Tesla uploads carry `published_at` as the platform-local calendar day of their watch page, with the full timestamp and time zone in the locator. The piano-actuator upload (`dliVT8cKOsc`) was published on 2022-10-28, so its event keeps the stable id `optimus-2022-10-20-piano-actuator` but is dated 2022-10-28; the test date is not established by the upload, and the dossier's 20 October date is kept apart.
- The kung fu post (`x.com/Tesla_Optimus/status/1974340712260120734`) has its author and date confirmed; no capability is added from it until its footage is inspected.

## Dates: three kinds, kept apart

- `EVENT_DATE` is the original event or the original publication.
  - It is at day precision only where an original source or an official event date establishes it.
  - The two events with only the editorial source are at month precision: April 2025 production line and July 2025 popcorn.
- `published_at` of each source is filled only where an upload date or a post date was checked.
  - These are every Tesla upload (its watch page, as the platform-local calendar day, with the full timestamp in the locator), the X posts, the IR updates, the patent and Master Plan.
  - Otherwise it is `null`, as for the two shareholder-meeting videos.
- `ARTICLE_UPDATE_DATE` is the Integrarobot dossier date, kept as given. For example, the Tesla Bot event is 2021-08-19 and the article date is 2021-08-20.

## The 21 dossier sections, reconciled

| Dossier section | Event id | Original source |
|---|---|---|
| 2021-08-20 Tesla Bot | `optimus-2021-08-19-tesla-bot-announced` | AI Day 2021 (event 2021-08-19) |
| 2022-10-01 AI Day 2022 | `optimus-2022-09-30-first-prototypes` | AI Day 2022 (event 2022-09-30) |
| 2022-10-20 piano | `optimus-2022-10-20-piano-actuator` | Tesla upload 2022-10-28 (stable id kept; test date not established) |
| 2023-01-21 actuators team | `optimus-2023-01-21-actuators-team` | Tesla video |
| 2023-05-16 | `optimus-2023-05-16-walking-and-learning` | Tesla video |
| 2023-09-25 | `optimus-2023-09-24-sort-and-stretch` | Tesla upload 2023-09-24 |
| 2023-12-14 | `optimus-2023-12-13-gen-2` | Tesla upload 2023-12-13 |
| 2024-10-11 We, Robot | `optimus-2024-10-10-we-robot` | event 2024-10-10 |
| 2024-10-18 | `optimus-2024-10-18-navigation-and-charging` | Tesla video |
| 2024-11-29 ball catching | `optimus-2024-11-28-new-hand` | Kovac post 2024-11-28 (teleoperated, 22+3 DoF), plus Tesla upload |
| 2024-12-10 | `optimus-2024-12-10-learning-to-stumble` | Tesla video |
| 2025-01-09 CES | `optimus-2025-01-09-ces-roadmap` | X Live post 2025-01-09 UTC (not replayed) |
| 2025-01-29 Q4 call | `optimus-2025-01-29-internal-use-and-cost` | Tesla IR release (not replayed); its two embedded clips are TechCrunch and Robots Humanoides |
| 2025-04-11 walk | `optimus-2025-04-09-work-it` | Tesla upload 2025-04-09 |
| 2025-04-22 production line | `optimus-2025-04-production-line` | editorial only |
| 2025-07-21 popcorn | `optimus-2025-07-popcorn` | editorial only; Poptimus (2025-09-07) is a separate event |
| 2025-09-01 Master Plan | `optimus-2025-09-01-master-plan` | tesla.com |
| 2025-10-07 Tron, kung fu | `optimus-2025-10-06-red-carpet` | Tesla upload 2025-10-06; kung fu original not linked |
| 2025-11-06 pilot line | `optimus-2025-11-06-pilot-line` | official meeting video (remarks need a timestamp) |
| 2026-03-25 recruiting | `optimus-2026-03-25-recruiting` | Tesla Optimus post |
| 2026-04-17 hand patent | `optimus-2026-04-16-hand-patent` | WO2026080687A1, published 2026-04-16 |

### Added from original sources

These events are not dossier sections:

| Event id | Status |
|---|---|
| `optimus-2024-01-15-shirt-folding` | Published. Musk states that the folding was not autonomous. |
| `optimus-2024-05-05-trying-to-be-useful` | Published after Codex reviewed the footage |
| `optimus-2025-09-07-poptimus` | Published |
| `optimus-2025-12-02-lab-record` | Published after Codex reviewed the footage |
| Q4 2025, Q1, Q2 and Q3 2026 investor updates | Published |
| `optimus-2026-12-03-shareholder-meeting` | Published. Its content is still pending review. |

## Open source checks

None of these blocks publication. Each is shown as such on the page.

- Original Tesla links for two editorial-only events:
  - the April 2025 production-line footage;
  - the July 2025 popcorn event.
- Clip timestamps for three meetings and calls, to confirm their content:
  - the Q4 2024 call;
  - the 2025 shareholder meeting;
  - the 2026 shareholder meeting.
- The original kung fu clip (`x.com/Tesla_Optimus/status/1974340712260120734`): author and date confirmed by Codex; footage not yet inspected, so no capability is added.
- The Tesla post of 2025-11-06 on the pilot line (`x.com/Tesla/status/1986558797947580555`) was verified by Codex and is now cited on row 23.

## State

- [x] Humanoids row 88 is static, for record 86 only (13 public fields), from the export of 2026-12-07 07:26:01 UTC, including Codex's amendments to F88 and the hand, autonomy, buyer-check and source cells. The other rows and the live formula valuations are not refreshed.
- [x] Contract, validator and reviewed rows; identity checked against `tools/robot-identities.json`.
- [x] Exporter, page section, JSON and Markdown, tests (15) and browser checks (88/88 at 320, 390 and 1440 px, keyboard, touch and no-JS).
- [x] Codex wrote the tab; export from the real workbook.
- [ ] PR ready; CI; merge; Pages; public checks.
- [x] Id-selected Humanoids import (`humanoids-ids` with `humanoid_ids=hum_1duoLD2yt48taF5T`): code, workflow choice and tests in this PR. The broad `stocks-humanoids` scope is not used.
- [ ] Worker with the importer change deployed to TEST, then `humanoids-ids` dry run and apply in TEST; then the same in production; API and MCP checks.
- [ ] Delivery record.

## Publication sequence

The id-selected import adds one Worker release to the minimal sequence, because the Worker serving production today does not accept `humanoid_ids`.

Who does what: Claude owns the code, exact-head CI, the merge and Pages. Codex, after independently accepting the merged source, runs the guarded Worker release (snapshot of the active version, prepare, upload, activate, preserving runtime, assets and bindings) and the scoped import from its local, already established deployment workflow, then verifies independently. Nothing is activated or imported concurrently.

1. PR: CI green on the exact head, merge. Pages publishes the static history section and record 86's static page; neither depends on D1.
2. Worker from the merged `main`, deployed to TEST with its current bindings unchanged. `wrangler.toml` is not touched by this PR. Re-read the active versions first: any other pending Worker change on `main` ships with it.
3. `Import private workbook`, target `test`, scope `humanoids-ids`, `humanoid_ids=hum_1duoLD2yt48taF5T`:
   - the workflow first probes the Worker with a dry run and an empty selector; a Worker that does not answer `400 invalid_humanoid_ids` (one that would ignore the selector) stops the run before the real request;
   - first `dry_run`: expect `changes.humanoids` = 1 changed, 0 added, 0 removed, and `identities` = 0 inserted, 1 updated;
   - `humanoid_rows[0].fields_changed` must list only the 13 intended public fields; if normalisation yields more, stop and inspect;
   - then apply.
4. The same Worker version deployed to production, then the same dry run and apply.
5. Check `GET /v1/datasets/humanoids` and MCP `get_rows` for Optimus: the 13 fields match the static page, every other row is unchanged, and the snapshot is one value for the whole tab.

The final evidence (merge commit, Pages run, Worker versions, dry-run and apply receipts, API and MCP readback) is recorded in the delivery closeout `WH-OPTIMUS-20261207`, written only after those receipts exist.

What the import does:

- It reads only the Humanoids tab.
- The selected id must already be registered and served, and its natural key (its Web page, `web|tesla.com/ai`) must appear exactly once in the tab.
- The row is replaced in place, keeping its id, position, preview rank and order.
- It never adds, removes or reallocates a row.
- Unselected rows keep their stored bytes and their search documents.
- The identity registry is written only for the selected row (aliases and last_seen).
- Every row of the tab moves to the new snapshot id, as with every scoped import, because the evidence service refuses a mixed Humanoids snapshot.
- Graphs, the public projection, company dossiers and other datasets are not touched.
- A missing or malformed selector stops before any request, and a Worker that does not read the selector receives only the dry-run probe. There is no whole-tab humanoids scope in the workflow.
