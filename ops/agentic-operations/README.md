# Agent roles, outcome verification and lifecycle economics (WH-AGENTIC3-20261208)

Status: **design for review**. No code, master write or publication yet. This document is the contract Codex reviews before
any native master write. It extends WH-EVAL3 (`ops/evaluated-configurations/README.md`); nothing in WH-EVAL3 changes
meaning, and every existing record, id, field and consumer keeps working.

The question the three features answer, for one task and one cycle time: which evaluated configuration has relevant
physical evidence, what the agent actually does, which infrastructure and human work it needs, how success was checked,
and how preparation and adaptation costs differ from execution costs. Never: that benchmark evidence accepts a client's
project, that there is a universal winner, that evidence transfers between embodiments, or that a source proves an
industrial deployment.

## 0. Audit of what exists (8 Dec 2026, main `21a703ad5f`)

| Area | Existing contract | Reused as |
|---|---|---|
| Protocols, configurations, comparisons | `server/src/benchmarks/configurations.js` (`evaluated-configurations/1`), three optional tabs, 11 factors with `basis` / `locator` / `missing_reason` | Identities (`bp-`, `cfg-`, `ccmp-`), basis conventions, validator style, exporter, page, HTTP/MCP |
| Numbers | Benchmark Results rows (`res-`), never restated in configuration tabs | All new counts (verdict tables, pass@k, first-attempt) are Benchmark Results rows |
| Evidence for Planner | `evidenceReference()` in `server/src/benchmarks/public.js`, frozen `context` (result, protocol, configuration, comparisons) diffed field by field | Adds `operations` and `verification` to the frozen context, so a change is a visible path |
| Acceptance-trial drafts | `server/src/planner/acceptance/service.js`, 17 owner fields, migration 0018 | Adds a versioned owner criterion; no new table (JSON column already holds `data`) |
| Economics | `assets/economics-core.js` v0.1 (unchanged), `server/src/planner/economics-analysis.js` intervention/support breakdown | New scenario analysis `lifecycle`, built like `intervention`: breakdown and mapping, never a second total |
| Software profiles | `data/software/` (ENPIRE already investigated there) | Linked by id; not duplicated |

Existing pilot identities in the public atlas: `bm-robodojo` (original), `bm-robodojo-rc-tier1` (RC, protocol
`bp-robodojo-rc-tier1`, configurations `cfg-rc-t1-astra-codex` and `cfg-rc-t1-astra-inspect-robots`, comparison
`ccmp-rc-t1-20261122-harness`), `bm-paw` (Poke and Wiggle leaderboard, 24 `Success %` results, no protocol yet),
`bm-six-easy-tasks`. ENPIRE has a software profile, no benchmark rows. GaP has nothing.

## 1. Agent roles and operation dependencies

### 1.1 Master tab `Configuration Operations` (optional, contract `configuration-operations/1`)

One row per evaluated configuration (`CONFIGURATION_ID` must exist in Evaluated Configurations). Exact headers:

```
CONFIGURATION_ID | ROLES | DEPENDENCIES | SOURCE_URL | SOURCE_LOCATOR | CHECKED_AT | LIMITATIONS | STATUS
```

`ROLES`: a JSON array (possibly empty, never guessed). Roles compose; the list is not a maturity ladder and has no order.

```json
[{ "role": "code_generation", "phase": "development", "basis": "source_stated", "value": "…", "locator": "…" }]
```

- `role`: `code_generation` (writes a program or skill code), `policy_training` (trains or improves a learned policy),
  `online_orchestration` (selects and sequences skills or tools while the robot runs), `action_production` (outputs the
  robot's actions or motion targets directly).
- `phase`: `development` (before or between evaluation runs: generation, training, adaptation) or `runtime` (during an
  evaluated attempt). The same role can appear once per phase.
- `basis`: `source_stated` (value and locator required) or `not_established` (value null, `missing_reason` required).
  A role absent from the array is not asserted either way; the page says "roles not established" when the array is
  empty.

`DEPENDENCIES`: a JSON object with exactly these keys, each `{value, basis, locator | missing_reason}` with the same
bases as factors (`source_stated`, `not_established`, `not_applicable`):

| Key | Meaning |
|---|---|
| `runtime_models` | Models or policies that run during an evaluated attempt |
| `compute_placement` | Where runtime compute runs: robot, edge, cloud, or as stated |
| `frontier_model_at_runtime` | Whether a frontier model is called during execution (`value`: `yes`, `no` or source wording) |
| `network_offline` | Network dependency or offline evidence during execution |
| `skills_tools_planner` | Skill library, tools, planner, simulator available to the agent |
| `sensors_calibration` | Sensors and calibration the configuration depends on |
| `human_setup_supervision_reset` | Human setup, supervision and reset work, before and during attempts |
| `tested_variation` | Task, object and layout variation actually tested |

Inference guards (validator and tests):
- `network_offline` and `frontier_model_at_runtime` are never derived from another key. Generated code does not imply
  offline operation; `frontier_model_at_runtime: no` does not imply `runtime_models: none`.
- A shared model name never establishes hardware applicability: dependencies attach to one `cfg-` id only.
- `not_established` is not `no`.

### 1.2 Public projection, page and APIs

- `data/benchmarks/configurations.json` adds, per configuration, an optional `operations` object (roles, dependencies,
  provenance). The contract string becomes `evaluated-configurations/2`; every v1 field is unchanged, so readers that
  ignore `operations` keep working. Exported by id with `tools/export-evaluations.mjs` from the master receipt.
- `/benchmarks/configurations/`: a compact role line near each configuration card ("Code generation (development) ·
  Online orchestration (runtime)" or "Roles not established") and a dependency table in a `<details>` with locators.
- HTTP `GET /v1/atlases/evaluated-configurations` returns it; MCP `get_evaluated_configurations` returns the same
  object; CLI `atlas evaluated-configurations`. Discovery and schema text updated together.
- Planner evidence: `evidenceReference().context.operations` is frozen with the draft; a later change shows as
  `operations.*` paths.

## 2. How success was verified, retries, and acceptance criteria

### 2.1 Master tab `Verification Methods` (optional, contract `verification-methods/1`)

One row per verification method of a protocol, optionally narrowed to configurations or results. Exact headers:

```
VERIFICATION_ID | PROTOCOL_ID | CONFIGURATION_IDS | RESULT_IDS | FIELDS | SOURCE_URL | SOURCE_LOCATOR | CHECKED_AT |
LIMITATIONS | STATUS
```

- `VERIFICATION_ID`: `vm-<slug>`. `CONFIGURATION_IDS` and `RESULT_IDS`: JSON arrays of existing ids (may be empty:
  then it applies to the whole protocol).
- `FIELDS`: a JSON object with exactly these keys, each `{value, basis, locator | missing_reason}`:

| Key | Meaning |
|---|---|
| `assessor` | Who or what decides: `value` starts with one of `human:`, `instrument:`, `model:`, `self_declaration:`, `other:` |
| `signal` | The evidence the assessor uses (video, sensor reading, final state, the agent's own report) |
| `criterion` | The success criterion as the source states it |
| `metric_denominator` | Metric and what it is counted over (episodes, subtasks, trials with a recorded verdict) |
| `attempt_policy` | `first_attempt` or `after_retries`, with source wording |
| `retry_budget` | Retries allowed and their scope (per task, per subtask, within one rollout) |
| `time_window` | Time limit per attempt or rollout |
| `preparation_reset` | Preparation and reset between trials, and who does it |
| `verdict_quality` | Known agreement, false-positive or false-negative measures (described here; numbers are results) |

A `self_declaration:` assessor is never presented as independent verification; agreement with a human is never
presented as task success.

### 2.2 Numbers: Benchmark Results rows and derived metrics

Every count stays a Benchmark Results row with its own denominator (`n_evals`), following the existing numeric rules.
First-attempt and after-retry success are separate results with different `metric` and comparability groups. A derived
metric is declared in a second optional tab, never hard-coded:

`Derived Metrics` (contract 1, as implemented in `server/src/benchmarks/operations.js`):

```
DERIVED_ID | PROTOCOL_ID | VERIFICATION_ID | LABEL | FORMULA | NUMERATOR_RESULT_IDS | DENOMINATOR_RESULT_IDS |
PARTITION_RESULT_IDS | POPULATION | POPULATION_SIZE | PARTITION_BASIS | PARTITION_LOCATOR | SOURCE_URL | SOURCE_LOCATOR |
CHECKED_AT | LIMITATIONS | STATUS
```

- `FORMULA`: only `share` in version 1: sum of numerator counts over sum of denominator counts, as a percentage. The
  exporter computes it and the Worker recomputes it from the served counts before serving; a served value that differs
  from the recomputation makes the snapshot unavailable.
- The inputs are cells of one reviewed partition. `PARTITION_BASIS` is `source_joint_distribution` (the source reports
  the cells as mutually exclusive categories of one population) and `PARTITION_LOCATOR` says where. Distinct ids alone
  never prove that. Numerator ⊂ denominator ⊂ partition; the cells are whole counts (measure kind `count`) of one
  protocol, benchmark version and unit; `n_evals` is empty or equal to `POPULATION_SIZE`; the cells must add up to
  `POPULATION_SIZE`; every cell is covered by the named verification method.
- Each cell keeps its own atlas comparability group and metric: the atlas group contract is not weakened, and a
  category is never disguised as a model or configuration.
- Ownership: all cells belong to one configuration or to none. A pooled count never belongs to one agent, and a query
  for one configuration never returns a pooled derived metric.
- Missing, withdrawn or unreported inputs and a zero denominator give `not_computable` with the reason, never zero. The
  export refuses a published method or derived metric whose input left the atlas.

Worked example (values confirmed by Codex on 8 Dec 2026; rows to be written natively): Poke and Wiggle verdicts. Four
count cells with their own groups, done-and-correct 1691, done-but-wrong 226, failed-but-would-have-succeeded 22,
failed-and-correct 1848, population 3787 episodes with a recorded verdict out of 5400, pooled over six agents and owned by
no configuration. `dm-paw-false-done-share` = 226 / (1691 + 226) = 11.79 %: the share of done declarations that were
wrong. It is never 226 / 5400, not a per-agent rate, not a failure rate of all trials and not a safety rate.

ENPIRE: pass@8 is a result with `metric` "Success after up to 8 failure-conditioned retries per subtask (pass@8)" and its
own comparability group; it is never placed in a first-attempt group and never read as eight independent samples.

### 2.3 Public projection and APIs

`configurations.json` adds top-level `verification_methods` and `derived_metrics` (with computed value, numerator,
denominator, formula, scope). Result views show "Verified by: Human rater (video)" or "Self-declared by the agent",
and "First attempt" or "After up to N retries per subtask". HTTP, MCP and CLI as in 1.2. `compareResults()` refuses a
direct comparison when the two results differ in assessor kind, attempt policy, retry budget or denominator, and says
which.

### 2.4 Private acceptance-trial criterion (Planner)

As implemented (contract `whyhumanoid.acceptance-trial-draft/2`, no migration):

- New owner fields: `assessor_kind` (human, instrument, model, self_declaration, other), `assessor`, `attempt_policy`
  (`first_attempt_only` or `retries_allowed`), `max_retries`, `retry_scope` (`per_trial` or `per_step`),
  `reset_policy` and `time_window`. `first_attempt_only` with a retry budget or scope is refused (422).
- The criterion is the set of outcome and condition fields: required output, objects and variations, action sequence,
  conditions, measure, threshold, target time, trials planned, assessor, attempt policy, retries, reset, time window,
  human preparation, allowed interventions, recovery, damage or rejection criteria and stop criteria. Notes and other
  plan fields are not part of it.
- The server owns the version record, stored as `_criterion` inside the draft data: any semantic change, clearing
  included, increments the version and appends the previous criterion with its validity window and author to the
  history (at most 100 entries, then 409 `criterion_history_full`). A client-sent `_criterion` is refused as an unknown
  field. A draft saved before versioning reads as version 1 (`legacy_unversioned`) and its first change keeps that
  version in history. Delete is soft and keeps the history in the stored row.
- `criterion.source` compares the owner's attempt policy and assessor with the frozen verification method of the
  source result. `comparable_to_source` is `false` (with reasons) or `null`, never `true`: a draft cannot establish
  comparability. A pass@k source is described as counting outcomes after retries, never as a first-attempt rate.
- The frozen evidence context adds the configuration's operations, the result's verification method (without its
  growing result list) and the derived metrics that use the result, only when documented, so earlier drafts are
  unchanged. A change to any of them shows `changed` with the paths.
- Writes use the case revision guard: stale revision 409, read-only keys 403, wrong owner 404, all without writes. A
  criterion never accepts, validates or passes the customer's task.

## 3. Preparation, adaptation and recurring execution in Planner economics

### 3.1 Scenario field `lifecycle` (stored with the scenario, like `intervention`)

`assets/economics-core.js` is unchanged. The new analysis is in `server/src/planner/lifecycle.js`, pure, and runs on the
scenario file exactly like `economics-analysis.js`.

```json
{
  "preparation": [ { "kind": "engineering|calibration|demonstrations|physical_trials|other", "label": "…",
     "amount": 12000, "hours": 80, "basis": "quoted", "source": "…",
     "in_scenario_field": "purchase.setup|purchase.other_initial|raas.setup_fee|none" } ],
  "adaptation": [ { "kind": "new_object|new_sku|layout_change|new_task|other", "label": "…",
     "events_per_year": 6, "amount_per_event": 1500, "hours_per_event": 16, "basis": "user_assumption",
     "in_scenario_field": "operation.other|operation.software|none" } ],
  "execution": {
     "model_charge_per_attempt": { "value": 0.12, "basis": "vendor_claim", "in_scenario_field": "operation.software|none" },
     "cycle_seconds_per_attempt": { "value": 150, "basis": "measured" },
     "attempts_per_accepted": { "value": 1.3, "basis": "measured|user_assumption",
                                "kind": "measured_accepted|modelled_yield", "retries_independent": null },
     "resets_per_attempt": { "value": 0.2, "basis": "…" }, "minutes_per_reset": { "value": 3, "basis": "…" },
     "retained_assistance": "use_intervention_breakdown" }
}
```

Rules:
- Every amount is in the scenario's currency and tax basis (the core excludes VAT and taxes; so does this). No
  conversion. Hours are allocated cost, not new cash, following the intervention rules (`paid_by`).
- **No double counting.** A line with `in_scenario_field` other than `none` is a breakdown of that existing input: the
  sum of lines mapped to a field must not exceed the field's entered value (a larger sum is reported as
  `breakdown_exceeds_field`, never added). Lines with `none` are listed as "not in the scenario's totals" with a proposed
  mapping, like the intervention proposed update; they never change the scenario. Retained human assistance always comes
  from the intervention breakdown, by reference, so it cannot be entered twice.
- **One total only.** The scenario's totals stay those of the economics core. The lifecycle output is a breakdown with
  three subtotals (one-time preparation, adaptation per year, execution per accepted unit) and their coverage.
- Unknown is null and listed; never zero.
- `attempts_per_accepted` is either measured from accepted outputs or a modelled yield; a modelled value is labelled as
  an assumption, and `retries_independent` must be stated by the user (null means "not assumed"). A benchmark pass@k is
  never accepted as an input to it.

### 3.2 Cost per accepted result

`lifecycle_cost_per_accepted` = preparation / (accepted units over the horizon) + adaptation per year / accepted units
per year + model charge per attempt × attempts per accepted (+ reset time cost only through the intervention mapping).

It is returned only when every needed input is known and compatible: one currency, the core's tax basis, demand and
accepted capacity, horizon, and attempts per accepted unit. Otherwise the response is
`{status: "not_estimable", missing: [...], partial: {preparation_total, adaptation_per_year, execution_per_attempt}}`,
never a misleading total. The output also shows what more successes cost: cycle time per accepted unit
(cycle seconds × attempts per accepted) and resets per accepted unit, so a higher yield bought with longer cycles or
more recovery is visible.

### 3.3 Development-heavy versus runtime-heavy comparison

As implemented in `server/src/planner/lifecycle.js` (`whyhumanoid.lifecycle-costs/1`): each category (preparation,
adaptation, execution) has an explicit state, `provided`, `declared_none` (the user states there is none) or
`not_provided` (blocks the subtotal). Mapped lines are checked jointly per scenario input, in that input's unit; an
intervention reference must come from the same scenario and, for assistance, from a current applied aggregate. The
response places scenarios side by side with their category states and whether each subtotal is complete. The subtotal
is labelled incomplete (it is not the scenario total, which stays the economics core's). No break-even or crossover
volume is computed (dropped at Codex's review), and no winner is named.

### 3.4 Surfaces

Planner scenario editor (new "Preparation, adaptation and execution" section), HTTP scenario item routes (existing,
field `lifecycle`), MCP Planner tools (existing item read/write), exports (scenario item includes `lifecycle` and its
analysis), assistant context (read only). Prices, subscriptions, entitlements, Stripe, fair use and paid AI calls are
unchanged.

## 4. Pilot payload (master first; Codex writes natively)

This session cannot reach the primary sources (the network policy blocks robocurve.org, pokeandwiggle.com,
research.nvidia.com, graph-robots.github.io, arxiv.org and berkeleyautomation.github.io), so every value and locator below is a
proposal based on Codex's 8 Dec 2026 source check and must be confirmed or corrected verbatim at native write and full
readback. Nothing is published from this proposal.

- **RoboDojo-RC** (existing): `Configuration Operations` rows for `cfg-rc-t1-astra-codex` and
  `cfg-rc-t1-astra-inspect-robots` (harness, tools, budget as stated; roles as stated). `Verification Methods`
  `vm-rc-t1-scoring` for `bp-robodojo-rc-tier1` (mean score with partial credit, 120 physical attempts per
  configuration). Original RoboDojo is untouched and never labelled RC.
- **Poke and Wiggle**: protocol `bp-paw-agentic` for `bm-paw` (10 bimanual tasks; skill library, planner, task simulator,
  10 teleoperated demonstrations, up to 30 simulation and 10 real adaptation trials; final evaluation 900 trials per
  model). Configurations for the agents with recorded verdicts as the source names them. Results: the four confusion
  counts (pooled, episodes with recorded verdict), best-agent task success as defined by the source (distinct from
  progress), and the timing statements as source-reported durations with their aggregation conditions. Derived
  `dm-paw-false-done-share`. Existing 24 `Success %` leaderboard rows unchanged.
- **ENPIRE**: a benchmark entry only if Codex confirms the project wants one (otherwise configuration operations attach
  through a protocol citing the existing software profile). pass@8 99 % with "up to 8 failure-conditioned retries per
  subtask in one long-horizon rollout"; first-attempt value only if the source states one. Environment module
  dependencies (reset, safety, verification, logging) in `DEPENDENCIES`.
- **GaP** (optional): 8 tasks, four simulated and four real, bounded workcell and task variation, Franka, UR5 and
  bimanual rigs; generated artefacts versus runtime. Never labelled humanoid or factory reconstruction.
- **Berkeley agentic robotics**: may support `code_generation` (development) and ROS2 runtime dependencies; "no frontier
  agent in the final ROS2 loop" maps to `frontier_model_at_runtime: no` only, never to "no learned perception".
- Jack Louis commentary: motivation only; nothing ingested.

Import: by id (`benchmark_ids` for the new results; a new bounded scope for the four tabs), dry run, apply, dry run,
with byte and field comparison against the master receipt. No full master import.

## 5. Tests

- `server/test/evaluations-operations.test.js`: synthetic rows on a synthetic benchmark (never published); roles and
  dependencies without inference; verification policy rules; partition rules; Codex probe 1 (tampered derived metric
  refused by the reader, HTTP and MCP) and probe 2 (a shared method with unknown fields stays not established);
  differing verification blocks comparison; pooled metrics never travel with a configuration; not computable inputs;
  the real version 1 snapshot (`server/test/fixtures/evaluated-configurations-v1-21a703ad.json`, from main `21a703ad`)
  and the version 2 snapshot over HTTP, MCP and compare with the same verdicts.
- `server/test/planner-acceptance.test.js`: criterion versions, clearing, history, client `_criterion` refused, legacy
  drafts, soft delete keeps history, read-only, wrong owner and stale revision without writes.
- `server/test/planner-lifecycle.test.js`: arithmetic by hand, unknowns, joint mapping, assistance, cross-scenario
  references, attempts, empty categories, impossible dates, strict validation and HTTP.
- `tools/test-evaluations.mjs`: the committed snapshots and the SET pair as `comparable_measure_verification_unknown`.

## 6. Release order

Production serves `evaluated-configurations/1` today. The new Worker reads both contracts (version 1 is upgraded on read
with no operations, methods or derived metrics), proven by the tests above against the real version 1 file. Order:

1. Codex accepts the exact candidate; CI green.
2. Deploy the Worker to TEST, verify both snapshots, then deploy the Worker to production while Pages still serves
   version 1, and verify production reads it unchanged (HTTP, MCP, compare, Planner drafts).
3. Only then merge, so Pages publishes the version 2 snapshot; verify production again.
4. Codex writes the pilot rows natively; a bounded export by id, its events record and a second Pages publication follow
   the same verification.
