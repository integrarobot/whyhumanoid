# Robot History: master contract v1 (7 Dec 2026)

Optional native tab of the master workbook, titled exactly `Robot History`. One row is one dated development milestone of one catalogue robot page. Without the tab, everything stays valid and no robot page shows a history.

Reader and validator: `server/src/robots/history.js`. Public snapshot: `data/robots/history.json` (`tools/export-robot-history.mjs`). Rendered on the robot page as "Development history" (`tools/robot-history-view.mjs`). The Worker, D1, API and MCP do not read this tab.

## Headers (17, exact order, row 1)

| # | Header | Content |
|---|---|---|
| 1 | `EVENT_ID` | Stable id, lowercase letters, digits and hyphens, unique in the tab (for example `optimus-2023-12-13-gen-2`). It never changes after publication. |
| 2 | `ROBOT_ID` | Catalogue id of the robot, `hum_` + 16 base64url characters (letters, digits, `-` or `_`). |
| 3 | `ROBOT_PATH` | The robot's published page, `/humanoids/<slug>/`. One id has one path. |
| 4 | `EVENT_DATE` | When it happened, at the precision a source establishes: `YYYY-MM-DD`, `YYYY-MM`, `YYYY-Qn` or `YYYY`. |
| 5 | `DATE_PRECISION` | `day`, `month`, `quarter` or `year`, matching `EVENT_DATE`. |
| 6 | `TITLE` | Plain English, up to 90 characters. |
| 7 | `KIND` | `concept`, `prototype`, `generation`, `demonstration`, `component_demonstration`, `locomotion_demonstration`, `public_demonstration`, `engineering`, `recruitment`, `strategy`, `patent_application`, `manufacturing_statement`, `official_event`, `official_plan` or `historical_target`. |
| 8 | `GENERATION` | What the milestone is about: concept, prototype, generation, part or programme. Up to 90 characters. |
| 9 | `SUMMARY` | What the source shows or says, up to 700 characters, plain text. |
| 10 | `LIMITATIONS` | What it does not establish, up to 700 characters, plain text. Required. |
| 11 | `SOURCE_IDS_JSON` | JSON array of the source ids this row cites, for example `["cpraXaw7dyc"]`. |
| 12 | `SOURCES_JSON` | JSON array of those sources, each `{"id","title","url","kind","publisher","published_at","locator","checked_at"}`. |
| 13 | `SOURCE_STATUS` | `primary-source-linked`, `event-metadata-verified-content-pending`, `editorial-transcription-primary-replay-pending` or `editorial-only-primary-pending`. |
| 14 | `ARTICLE_UPDATE_DATE` | Optional `YYYY-MM-DD`: when an editorial dossier recorded it. It never stands in for `EVENT_DATE`. |
| 15 | `CHECKED_AT` | `YYYY-MM-DD` of the review of this row. |
| 16 | `HISTORY_SCOPE` | What the history covers, the same text on every row of a robot, up to 300 characters. |
| 17 | `STATUS` | `published` or `draft`. Only `published` reaches a reader. |

Source `kind`, and its tier:

| Tier | Kinds |
|---|---|
| Primary | `official-video`, `official-post`, `official-investor-update`, `official-strategy`, `official-event`, `executive-statement`, `patent-application` |
| Editorial | `editorial-dossier` |
| Secondary | `secondary-video`, `secondary-report` |

`published_at` is the source's own publication day, or `null` when it was not checked.

## Rules the validator enforces

The export fails on any problem, naming the row and the field.

### Headers and identity

- The headers are exact.
- Event ids are unique.
- Vocabularies are closed.
- Text has no markup.
- The robot path is a published humanoid page.
- One robot id has one path and one scope, and two robots never share a path.
- `ROBOT_ID` and `ROBOT_PATH` must both match the reviewed catalogue identity in `tools/robot-identities.json`. That file maps each page to its catalogue id and is checked against `data/humanoids-catalogue.json` and `tools/permalinks.json`: the legacy record must exist and be published at exactly that path. A path without a reviewed identity fails, and so does a well-formed id that is not the page's id, even when it is the only robot in the tab.

### Dates

- `EVENT_DATE` matches its precision and is a real calendar date.
- No event, editorial or source date is after `CHECKED_AT`.
- A source's `published_at` is not after its own `checked_at`.

### Sources

- Every id in `SOURCE_IDS_JSON` is a source on the same row, and every source on the row is cited.
- A source id means the same source on every row.
- URLs are https, with no credentials and no private Drive or Sheets links.

### Source status

- `primary-source-linked` needs a cited primary source.
- `event-metadata-verified-content-pending` needs the cited official event.
- The two `editorial-*` statuses need the cited editorial dossier.
- `editorial-only-primary-pending` cannot cite a primary source.

### Generation scope

A row whose `GENERATION` names a generation introduced by a `generation` row of the same robot cannot be dated before that introduction. An earlier robot's milestone is never attributed to a later generation, or the reverse.

## What the page shows

The history is in chronological order, by the first day its date can mean. Each card shows:

- the date at its precision;
- the generation;
- the kind;
- one of three evidence classes:
  - shown by the source: selected footage, not a measured result;
  - statement or disclosure;
  - plan, target or projection: not an achieved result;
- the summary;
- the limitations and sources, in a native `<details>` element.

A row that is not `primary-source-linked` says so visibly, with its status. Dates are kept apart:

- the event date;
- each source's publication date;
- the editorial update date.

The same events and fields are published, for people and agents, at:

- `/humanoids/<slug>/history.json`;
- the robot's Markdown page.

## Order of work

1. Codex writes and rereads the tab.
2. Export: `node --no-warnings tools/export-robot-history.mjs --from <private export> --exported-at <ISO>`.
3. Build: `build-pages`, then `build-site`.
4. Check: `--check --from <export>` proves the snapshot equals the workbook.
