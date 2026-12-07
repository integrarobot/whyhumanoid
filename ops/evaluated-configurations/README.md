# Evaluated configurations, acceptance-trial drafts and evidence watchlists (WH-EVAL3-20261207)

Authorised by Javier on 7 December 2026 (through Codex): three connected improvements that reuse the Robotics
Evaluation Atlas, the Deployment Planner and Watchlists. No new tier, price, charge, Stripe change, email or schedule.

Goal: a person or an agent can identify a task-specific evaluated configuration (robot, end effectors, sensors,
model or policy, reasoning settings, harness, tools, adaptation, budgets, task and objects), understand what its
results can and cannot be compared with, prepare an acceptance-trial draft for their own project from that evidence,
and follow published changes to that evidence.

## Authority and data flow

| Data | Authority | Public projection |
| --- | --- | --- |
| Benchmarks and numeric results | Master workbook tabs Benchmarks and Benchmark Results (unchanged contracts) | `data/benchmarks/atlas.json` (`tools/export-benchmarks.mjs`) |
| Protocol lineage, configurations, documented comparisons | Three new optional native master tabs, contract version 1 (below) | `data/benchmarks/configurations.json` (`tools/export-evaluations.mjs`) |
| Evidence change events | Derived from the two public snapshots by `tools/benchmark-events.mjs`; publication receipts appended after a verified Pages run | `data/benchmarks/evidence-events.json` |
| Acceptance-trial drafts | Private, per Planner case, D1 only (migration `0018`) | never public |
| Watchlists | Private, per account, D1 (migration `0017`, unchanged) | never public |

No numeric result lives outside the master. Configuration rows cite result ids; they never restate values. A tab that
is absent leaves everything as it is.

Publication by id: a reviewed batch extends the committed atlas from the exact master-row receipt
(`export-benchmarks.mjs --add-from`): every published benchmark and result, including NVIDIA RoboLab, stays as it is,
an id that already exists is refused, and `--check --from <export>` re-reads every published id against a fresh
export. The 7 December pilot adds 2 resources and 14 observations to the 27 resources and 2,717 observations of main.

## 1. Configurations and comparability

Three optional tabs (exact headers in `server/src/benchmarks/configurations.js`):

- **Benchmark Protocols** (`bp-…`): one protocol identity and version per row, with its benchmark, lineage parent and
  relation (`original`, `adaptation`, `revision`, `independent`), the measures it reports (each with a measure kind:
  `mean_score`, `full_success`, `progress`, `preference_rating`, `other`), the factors that must match for a
  comparison, an optional attributed saturation statement (only with a primary source and date), sources and status.
- **Evaluated Configurations** (`cfg-…`): one configuration of one protocol, with eleven factors, each
  `{ value, basis, locator | missing_reason }` where basis is `source_stated`, `not_established` or `not_applicable`;
  the result ids it produced; the run date (only when the source states it) apart from the source publication date,
  the checked date and the product publication time; supersession and corrections.
- **Configuration Comparisons** (`ccmp-…`): a comparison the source documents, with the configurations, the
  comparability group, the changed and the unknown factors, whether the source isolates one factor, and a short source
  statement.

Rules: results are compared only inside one comparability group of one protocol and only with the same measure kind;
a progress score is never a completion rate and a preference rating never a success; missing is null, never zero; a
difference is described, never attributed to a factor unless the source isolates that single factor; nothing
transfers to another robot, to industrial readiness or to a ranking. Original RoboDojo, RoboDojo-RC Tier 1 and Six Easy
Tasks are three protocol identities; original RoboDojo rows keep their identity and groups.

Served by the static page `/benchmarks/configurations/` (`tools/configurations-view.mjs`, readable without
JavaScript: lineage, configuration cards with the eleven factors and their basis, the four dates kept apart, results
on the source's scale, the documented comparison and one pair that is not comparable, both computed by the same
`compareResults` the API uses), linked from the Atlas Compare section and from the results pages that hold configured
results; `GET /v1/atlases/evaluated-configurations` (`benchmark`, `protocol`, `configuration` or `result`) and
`GET /v1/evaluations/compare?a=&b=`, listed in `GET /v1/atlases`; MCP `get_evaluated_configurations` and
`compare_evaluated_results`; and the CLI. Values keep their unit and measure kind: "x of n unit" only for a count of
full successes, a percentage keeps its sign (`fmtValue`). Below 720 px each factor is a stacked block (factor,
basis, value or missing reason), so every value is visible without horizontal scrolling. Tests:
`tools/test-evaluations.mjs`, `server/test/evaluations-public.test.js`; browser: `node tools/verify-configurations.mjs
[--base <url>]` (every factor cell visible at 320, 390 and 1440 px, with and without JavaScript).

## 2. Acceptance-trial drafts in Planner

A private draft per Planner case and task (unique while not deleted), started from one published result id. The
server resolves the reference from the published snapshot (`evidenceReference`): the flat summary (result, protocol,
configuration label and factor bases, model, task, metric, measure kind, value, unit, n, direction, group, source,
dates, limitations) plus the validated public context it rests on: the full result record, its protocol (definition,
lineage, measures, comparison factors, saturation statement, sources, limitations), its configuration (every factor
with basis, locator or missing reason, dates, sources, limitations, supersession) and the documented comparisons of its
group that include its configuration. Lists that grow when other results are added (the protocol's benchmark versions,
the configuration's result ids) are excluded, so an unrelated addition never changes the reference. A client never
supplies evidence. It is frozen at creation with a fingerprint (without the snapshot build time) and compared with the
current snapshot on every read: `unchanged`, `changed` (with field paths such as `configuration.source_url` or
`protocol.limitations`), `withdrawn`, or `unavailable` when the snapshot cannot be read, which is never shown as
unchanged; creation saves nothing when the evidence cannot be read (503).

The task context is frozen too (the task's status and recorded fields, with a fingerprint). On every read it is
`unchanged`, `changed` (with the changed task fields and the current title; the draft keeps showing the task it was
planned against) or `removed`. A changed task is never rebound implicitly: only `acknowledge_task_change: true` on an
edit refreezes it, recorded as its own event. A removed task's draft stays readable, exportable and removable, but edits
and acknowledgements are refused (409 `task_removed`) and change nothing.

Owner fields only, empty at creation, served with their labels and prompts as `fields` (`FIELD_GUIDE`, the same in the
app, HTTP and MCP): title, objective, required output, objects and variations, full action sequence, target time
(`{ value > 0, unit: seconds|minutes|hours }`), measure, threshold (`at_least` or `at_most`, value, unit), trials
planned, human preparation, allowed interventions, recovery, damage and rejection criteria, site conditions, stop
criteria, unanswered questions and notes. Unknown is absent (null clears), never zero; `open_fields` lists the plan
fields still empty, as a planning aid only. Suggestions (how the source measured, its direction, task scope, its
evaluations, the conditions it states and those it does not establish) carry their provenance and a note, and are
never a threshold or a target time. A draft never passes, validates or accepts a task (`acceptance.established` is
always false), however complete.

Access: the case's Planner right (`requirePlanner`). Reads with the owner's session or a `planner:read` grant; writes
with the owner's session, or an agent key with the intake write grant and, for OAuth, `planner:write`; read-only keys
never write. Every write is revision-guarded in one commit with a private `planner_events` row whose summary never
holds the task name, threshold or notes. Archived cases refuse writes. Migration `0018` (operation `schema-0018`,
additive, dry run first, TEST before production); without the table the routes answer 503
`acceptance_trials_unavailable`.

- HTTP: `GET`/`POST /v1/planner/cases/<case>/acceptance-trials`, `POST …/<pat_id>` (edit), `POST …/<pat_id>/delete`,
  private export `GET …/acceptance-trials.json` (no-store). The full case export `export.json` carries the drafts with
  their frozen reference and task context, without current statuses.
- MCP (`/mcp` and `/mcp/planner`): `get_acceptance_trial_drafts`; with write access `create_acceptance_trial_draft`,
  `update_acceptance_trial_draft` (with `acknowledge_task_change`), `delete_acceptance_trial_draft`. Same service as HTTP.
- The dedicated draft export (`/acceptance-trials.json`) carries every field, the frozen evidence and task context, and
  both current statuses (evidence and task), computed at download. The full case export (`export.json`) carries every
  field and the frozen evidence and task context only, as recorded; it does not compute current statuses and says so.
- App: the Planner tab "Acceptance trials" (`#planner/<case>/acceptance`); the public link from each configured result
  is `/app/#planner/acceptance/<result_id>` (only the public id; nothing private in any URL), which chooses a case.
  A visitor who is not signed in keeps that destination across the sign-in email opened in another tab: the same
  one-time, 15-minute local hint as Reports and OAuth, accepting exactly `#planner/acceptance/<result_id>` and
  `#planner/<case>/acceptance?result=<result_id>`; any other parameter, shape or expired hint lands on the default view.
- Tests: `server/test/planner-acceptance.test.js`; `tools/verify-premium-app.mjs` (accepted and refused sign-in returns);
  browser: `node tools/verify-acceptance.mjs`, including a visitor's Atlas link, sign-in email in a new tab, chooser,
  case and draft (set `WH_CHROMIUM` to a Chromium binary when Playwright's own is absent).

## 3. Evidence events in Watchlists

New criterion types `benchmark`, `benchmark_protocol`, `evaluated_configuration` and `evaluation_task`
(`<benchmark_id>|<recorded task scope>`, exact). Benchmark events come from `data/benchmarks/evidence-events.json`:
grouped per benchmark and publication, classed as coverage expansion, revision, correction, withdrawal, documented gap
or measured change within one comparability group (before and after only when both are published and comparable; no
cause attributed). The initial baseline of 7 December is history; only events with a publication receipt
(`first_published_at`) enter the review ledger, so the shared ledger orders Deployments and benchmark updates together.
`match: "all"` across Deployments and benchmark criteria is refused (`incompatible_criteria`): no event can satisfy
both. Withdrawn evidence disappears from the next read.

## Release

1. PR, CI, Codex technical acceptance of the exact head.
2. Codex writes the three configuration tabs from `ops/evaluated-configurations/pilot/` and re-reads them; the
   snapshots are regenerated from the receipt and checked against a fresh export.
3. Worker to TEST, `schema-0018` dry run then apply on TEST; QA. Then production Worker, `schema-0018` in production.
4. Benchmarks D1 import with `benchmark_ids` (`bm-robodojo-rc-tier1`, `bm-six-easy-tasks`), dry run first.
5. Pages; production QA with an internal owner account and disposable synthetic objects; publication receipt sealed
   in a follow-up PR (`benchmark-events.mjs seal`).
