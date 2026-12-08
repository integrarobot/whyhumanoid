# Agent roles, outcome verification and lifecycle economics (WH-AGENTIC3-20261208)

Status: **published and independently verified in production (9 Dec 2026, Europe/Madrid)**. This document records the contract as validated by
`server/src/benchmarks/operations.js` and `server/src/planner/acceptance/service.js`; the exact native headers and cell
types below are the ones Codex wrote and read back on 8 Dec 2026, so future master updates reuse them unchanged. It extends WH-EVAL3 (`ops/evaluated-configurations/README.md`); nothing in WH-EVAL3 changes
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

`ROLES`: a JSON object with exactly the four role keys, each with exactly the two phase keys `development` (before or
between evaluated runs: generation, training, adaptation) and `runtime` (during an evaluated attempt). Every phase cell
is `{basis, value, locator | missing_reason, performs}`. Roles compose; they are not a maturity ladder and have no order.

```json
{ "code_generation": {
    "development": { "basis": "source_stated", "value": "…", "locator": "…", "performs": true },
    "runtime": { "basis": "not_established", "value": null, "missing_reason": "…", "performs": null } },
  "policy_training": { … }, "online_orchestration": { … }, "action_production": { … } }
```

- Role keys: `code_generation` (writes a program or skill code), `policy_training` (trains or improves a learned
  policy), `online_orchestration` (selects and sequences skills or tools while the robot runs), `action_production`
  (outputs the robot's actions or motion targets directly). Unknown keys are refused.
- `basis`: `source_stated` (plain-text `value` up to 600 characters, `locator` and boolean `performs` required),
  `not_established` or `not_applicable` (`value` and `performs` null, `missing_reason` required). `performs: false` is
  only ever a stated `no`; `not_established` is never read as `no`.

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

One row per verification method of a protocol, scoped to an explicit list of its results. Exact headers:

```
VERIFICATION_ID | PROTOCOL_ID | RESULT_IDS | SCOPE | FIELDS | SOURCE_URL | SOURCE_LOCATOR | CHECKED_AT | LIMITATIONS |
STATUS
```

- `VERIFICATION_ID`: `vm-<slug>`. `PROTOCOL_ID`: a published `bp-` protocol.
- `RESULT_IDS`: a non-empty JSON list of distinct `res-` ids, each a published result of that protocol. There is no
  protocol-wide default: a result not listed has no method. One published method per result.
- `SCOPE`: required plain text (up to 600 characters) saying which results and population the method covers.
- `FIELDS`: a JSON object with exactly these nine keys, each `{basis, value, locator | missing_reason}` with the bases
  `source_stated`, `not_established` or `not_applicable`. `assessor` and `attempt_policy` also carry a closed `kind`
  (required when stated, null otherwise); the kind is a separate field, never a prefix of `value`.

| Key | Meaning |
|---|---|
| `assessor` | Who or what decides; `kind`: `human`, `instrument`, `model`, `self_declaration` or `other` |
| `signal` | The evidence the assessor uses (video, sensor reading, final state, the agent's own report) |
| `criterion` | The success criterion as the source states it |
| `metric_denominator` | Metric and what it is counted over (episodes, subtasks, trials with a recorded verdict) |
| `attempt_policy` | Source wording; `kind`: `first_attempt`, `retries_within_rollout`, `independent_samples` or `other` |
| `retry_budget` | Retries allowed and their scope (per task, per subtask, within one rollout) |
| `time_window` | Time limit per attempt or rollout |
| `preparation_reset` | Preparation and reset between trials, and who does it |
| `verdict_quality` | Known agreement, false-positive or false-negative measures (described here; numbers are results) |

Shared policy checks (`attemptPolicyProblems`, applied to master rows and again to the served snapshot): a stated
`first_attempt` policy with a stated retry budget is refused (use `not_applicable`), and any other stated policy with a
`not_applicable` budget is refused (state it or leave it `not_established`).

A `self_declaration` assessor is never presented as independent verification; agreement with a human is never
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

Worked example (written natively and read back by Codex on 8 Dec 2026): Poke and Wiggle verdicts. Four
count cells with their own groups, done-and-correct 1691, done-but-wrong 226, failed-but-would-have-succeeded 22,
failed-and-correct 1848, population 3787 episodes with a recorded verdict out of 5400, pooled over six agents and owned by
no configuration. `dm-paw-agentic-false-done-share` = 226 / (1691 + 226) = 11.79 %: the share of done declarations that were
wrong. It is never 226 / 5400, not a per-agent rate, not a failure rate of all trials and not a safety rate.

ENPIRE: pass@8 is a result with `metric` "Success after up to 8 failure-conditioned retries per subtask (pass@8)" and its
own comparability group; it is never placed in a first-attempt group and never read as eight independent samples.

### 2.3 Public projection and APIs

`configurations.json` adds top-level `verification_methods` and `derived_metrics` (recomputed value, numerator,
denominator, formula, population and partition). The page shows each result's method in a "How the outcome was
verified" block with the nine fields and their kinds, or says that no method is documented, and lists derived metrics
under "Metrics computed from source counts" as attributed to no configuration when pooled. HTTP, MCP and CLI as in 1.2.
`compareResults()` compares `assessor`, `attempt_policy`, `retry_budget` and `metric_denominator`
(`VERIFICATION_COMPARE_KEYS`): a stated difference gives `not_comparable` with the fields named; a field not established
on either side gives `comparable_measure_verification_unknown` (or a source contrast with the reason), never a match.

### 2.4 Private acceptance-trial criterion (Planner)

As implemented (contract `whyhumanoid.acceptance-trial-draft/2`, no migration):

- New owner fields: `assessor_kind` (`human`, `instrument`, `model` or `other`; a customer's own criterion is never
  self-declared by the agent), `assessor`, `attempt_policy`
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

## 4. Pilot rows (master first; written natively by Codex)

The proposal `pilot/2026-12-08-native-write-payload.json` (and its generator) is history. The evidence is Codex's full
native read-back of 8 Dec 2026, committed as `pilot/2026-12-08-native-readback.json` (public content only, no workbook
id): seven bounded destinations, 475 written cells, every value read back equal, numeric cells native numbers, all 2731
earlier results and every earlier benchmark, protocol, configuration and comparison row unchanged.

- **Benchmarks / Benchmark Results** (by id, `export-benchmarks.mjs --add-from`): `bm-enpire`; the four pooled PAW
  verdict counts (`res-paw-agentic-verdict-*`, measure kind `count`, each with its own comparability group, N_EVALS
  3787, embodiment "Bimanual robot; exact model not stated in the article") and `res-enpire-pass-at-8` (99 %, N_EVALS
  not stated).
- **Benchmark Protocols**: `bp-paw-agentic` (one reported evaluation family: article of 12 Nov and leaderboard export
  of 20 Nov; identical episodes not claimed) and `bp-enpire`.
- **Evaluated Configurations**: six `cfg-paw-agentic-<model>` rows, each owning only its overall success result, and
  `cfg-enpire-pass-at-8`.
- **Configuration Operations**: the six PAW agents (development code generation stated; runtime online orchestration
  stated as a conditional design, per-episode occurrence unknown; runtime code generation unknown), ENPIRE and the two
  RoboDojo-RC configurations. Original RoboDojo and SET have none.
- **Verification Methods**: `vm-paw-agentic-overall-success` (human raters, Ok or Excellent, attempt policy unknown),
  `vm-paw-agentic-done-verdicts` (teleoperator rating, pooled), `vm-enpire-pass-at-8` (retries within one rollout,
  8 per subtask, assessor unknown) and `vm-rc-t1-mean-score` (mean score with partial credit).
- **Derived Metrics**: `dm-paw-agentic-false-done-share` = 226 / 1917 = 11.79 %, pooled, owned by no configuration.

Deferred: GaP numeric data, the PAW timing statements (until their aggregation conditions are recorded) and the
Berkeley rows. Nothing from commentary is ingested.

Export: `export-benchmarks.mjs --add-from <read-back>`, then `export-evaluations.mjs --from <read-back tabs>
--exported-at 2026-12-08T22:24:29.727Z` (re-read with `--check --from`), then `benchmark-events.mjs record --batch
agentic3-20261208` (unsealed until the Pages publication is verified, then `seal`). No full master import.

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

The release began with production serving `evaluated-configurations/1`. The new Worker reads both contracts (version 1 is upgraded on read
with no operations, methods or derived metrics), proven against the real version 1 file and then on production before
Pages published version 2. The following release sequence was used; the genuine receipts are recorded below:

1. Codex accepts the exact candidate; CI green.
2. Deploy the Worker to TEST, verify both snapshots, then deploy the Worker to production while Pages still serves
   version 1, and verify production reads it unchanged (HTTP, MCP, compare, Planner drafts).
3. Only then merge, so Pages publishes the version 2 snapshot, the ENPIRE benchmark page and the lifecycle editor;
   verify production again (page, HTTP, MCP, CLI, Planner).
4. Seal the `agentic3-20261208` events batch with the verified Pages run and commit, by its own PR.


## 7. Verified production release

The three features are published. Feature PR [689](https://github.com/integrarobot/whyhumanoid/pull/689) merged as
`71a21c6829fa80c84621a3d54f5502928b12ad86`. Candidate CI 48183601836 and merge CI 48186262672 passed. The first
Pages v2 publication, [48186261396](https://github.com/integrarobot/whyhumanoid/actions/runs/48186261396), completed
at 2026-12-08T23:27:29Z (deploy job 147902572690); that actual receipt seals `agentic3-20261208`.

An id-scoped native import at the full production volume exposed an existing performance problem: every unchanged
search document was rebuilt. The failed dry run wrote nothing. Follow-up PR [692](https://github.com/integrarobot/whyhumanoid/pull/692),
accepted head `b900922cbc0b26aa2bcd7bf8d325f422fbfbd616`, changes only the scoped importer and its full-corpus regression.
It preserves whole-corpus validation and untouched rows/documents, and rebuilds search only for selected rows.
Candidate [CI 48188323016](https://github.com/integrarobot/whyhumanoid/actions/runs/48188323016) passed; merge
`315dd50b28d59d72ba0ae7a47942d901047ba717` has the identical tree. Its [Pages run 48190642240](https://github.com/integrarobot/whyhumanoid/actions/runs/48190642240) passed.

Production Worker `db1ed812-c02a-4f32-ba93-938bc924b341` serves 100% of traffic. Runtime, assets routing, headers and
bindings are preserved. No CPU/resource limit, access, price or quota was changed. The actual scoped production
[DRY 48190809751](https://github.com/integrarobot/whyhumanoid/actions/runs/48190809751) passed at 401 ms CPU and
[APPLY 48191009707](https://github.com/integrarobot/whyhumanoid/actions/runs/48191009707) at 336 ms CPU, both HTTP 200.
The apply added one resource and five observations, changing/removing none of the 29 prior resources or 2731 prior
observations. [POSTDRY 48191170199](https://github.com/integrarobot/whyhumanoid/actions/runs/48191170199) has zero
content, search and identity deltas; its 2768 estimated row writes are snapshot metadata, not content changes.
Every one of the 161 native fields of the pilot matches the independent master read-back.

Independent checks: 707/707 server tests, the full-corpus import dry/apply/no-op and out-of-scope preservation, seven
real public HTTP/MCP/CLI checks in each environment, six PAW browser variants, and 15 private production checks through
normal own-account sign-in. The private checks cover criterion versions/history/clears, source retries versus owner
criteria, stale/read-only/anonymous refusals, actual browser downloads, lifecycle provenance and calculations
(0.155 subtotal versus 2.42 core total), HTTP/MCP/export parity and 320/390/1440 layouts. Disposable keys were revoked
and their 401 refusal verified; the fictional trial was removed, the fictional case archived and the session logged out.
No payment, order, model call or physical acceptance was performed. These software tests do not establish a robot's
physical performance.
