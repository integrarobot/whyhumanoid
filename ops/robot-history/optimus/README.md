# WH-OPTIMUS-20261207: Optimus development history, checkpoint

Branch `claude/stoic-maxwell-432hsy-optimus-history`. The page keeps its identity: `/humanoids/tesla-optimus-gen-2-86/`, catalogue record 86, `hum_1duoLD2yt48taF5T`. The history covers the Tesla Bot / Optimus programme, and says so on every row.

## For Codex: rows to write

[`rows.json`](rows.json) holds 30 rows in the exact header order of [`../master-contract.md`](../master-contract.md):

- 28 rows `published` and 2 rows `draft`;
- 30 distinct sources;
- every cell is final text.

The two contract checks pass on these rows with no problem:

- `readRobotHistory`;
- `robotHistoryProblems`, against the published page path.

Please write them as the native tab `Robot History`, reread them exactly, and tell me the export time. I then export, build and test from the real workbook.

The two `draft` rows are `optimus-2024-05-05-trying-to-be-useful` and `optimus-2025-12-02-lab-record`. Their post, author and date are verified, but nobody has reviewed their footage. Switch either to `published` only after reviewing that footage. If it shows a specific task, its summary can then say more.

## Dates: three kinds, kept apart

- `EVENT_DATE` is the original event or the original publication.
  - It is at day precision only where an original source or an official event date establishes it.
  - The two events with only the editorial source are at month precision: April 2025 production line and July 2025 popcorn.
- `published_at` of each source is filled only where an upload date or a post date was checked.
  - These are:
    - Sort & Stretch;
    - Gen 2;
    - Work it;
    - Poptimus;
    - red carpet;
    - the X posts;
    - the IR updates;
    - the patent;
    - Master Plan.
  - Otherwise it is `null`. The earlier Tesla uploads only had their channel confirmed through oEmbed. Their watch-page dates can be added.
- `ARTICLE_UPDATE_DATE` is the Integrarobot dossier date, kept as given. For example, the Tesla Bot event is 2021-08-19 and the article date is 2021-08-20.

## The 21 dossier sections, reconciled

| Dossier section | Event id | Original source |
|---|---|---|
| 2021-08-20 Tesla Bot | `optimus-2021-08-19-tesla-bot-announced` | AI Day 2021 (event 2021-08-19) |
| 2022-10-01 AI Day 2022 | `optimus-2022-09-30-first-prototypes` | AI Day 2022 (event 2022-09-30) |
| 2022-10-20 piano | `optimus-2022-10-20-piano-actuator` | Tesla video |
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
| `optimus-2024-05-05-trying-to-be-useful` | Draft |
| `optimus-2025-09-07-poptimus` | Published |
| `optimus-2025-12-02-lab-record` | Draft |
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
- Watch-page `published_at` for the Tesla uploads that only had oEmbed channel checks.
- Search-index leads, not opened from this session (its network blocks x.com and youtube.com):
  - the Tesla post of 2025-11-06 on the pilot line (`x.com/Tesla/status/1986558797947580555`);
  - the original kung fu clip (`x.com/Tesla_Optimus/status/1974340712260120734`).

## State

- [x] Humanoids row 88 is static, for record 86 only, from the export of 2026-12-07 07:10 UTC. The other rows and the live formula valuations are not refreshed.
  - The row will be refreshed again after Codex's latest amendments to the hand, autonomy, buyer-check and source cells, and to F88.
- [x] Contract, validator and reviewed rows.
- [ ] Exporter, page section, JSON and Markdown, tests, browser checks.
- [ ] Codex writes the tab; export from the real workbook; PR ready; CI; merge; Pages; public checks.
- [ ] Codex runs the scoped import (the `stocks-humanoids` scope imports the whole Humanoids tab: Codex decides) and checks the API and MCP.
- [ ] Delivery record.
