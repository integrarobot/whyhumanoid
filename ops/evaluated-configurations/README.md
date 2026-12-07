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

Served by the Atlas page and `/benchmarks/<slug>/` (configuration cards next to results, technical ids in a
details block), `GET /v1/atlases/benchmarks` (new, with `configuration`, `protocol` and `compare` parameters) listed in
`GET /v1/atlases`, MCP `get_atlas name=benchmarks` and `compare_evaluated_results`, and the CLI.

## 2. Acceptance-trial drafts in Planner

A private draft per Planner case and task, created from a selected result or configuration: required output, objects
and variations, full action sequence, target time, trial count and success threshold (owner-entered only), human
preparation, allowed interventions, recovery, damage and rejection criteria, open questions. The evidence reference is
frozen at creation (result ids, configuration id, protocol, metric, value as published, source, snapshot hash) and
compared with the current snapshot on every read (`unchanged`, `changed`, `withdrawn`). Suggested defaults carry their
provenance and stay suggestions until the owner adopts them. A draft never passes, validates or accepts a task.

Same rights as the plan records of a case (a Planner right on the case, or the owner's subscription or internal
access); writes need the case's write access; existing read-only agent grants (`planner:read`) stay read-only. HTTP
under `/v1/planner/cases/<id>/acceptance-trials`, MCP tools on `/mcp` and `/mcp/planner`, exports include the drafts.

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
