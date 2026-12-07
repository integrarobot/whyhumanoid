# WH-PD3-20261207: work scope, deployment applicability and intervention economics

Status: release candidate on PR 634 (branch `claude/stoic-maxwell-432hsy-pd3`, mirrored at `claude/vertical-robotics-improvements-1-3-g1snj6`). Nothing here is released. No merge, Worker deployment, schema operation or import before Codex's independent technical acceptance; Codex owns deployment, the scoped import and deployed verification.

Scope: improvements 1 to 3 only. Improvements 4 to 6 (repeatability summary, expansion gates, change alerts) are out of scope. No price, plan, entitlement, quota or access-matrix change for existing data; no D1 migration.

This document describes what the code does, with the file that does it. Where the early design differed, the implementation below is authoritative.

## Behaviour inventory: before and after

| Area | Before (main at 0500a2814) | After (this PR) |
| --- | --- | --- |
| Planner task | Process, inputs, outputs, accepted result, frequency, volume, variability, constraints. No split of who does what. | Field `work_scope`: one element per step of the job, with who does it, pilot inclusion, basis, source and optional effort. Server summary `scope_summary` (robot, shared, retained human, not established, not documented, initial pilot, option coverage). No percentages. |
| Planner scenario | One aggregate `support.hours_per_unit`; sensitivity on realization only; no task binding. | Fields `task_ref`, `option_ref` and `intervention` (breakdown, target, threshold input). Server `intervention_analysis` on every read; `scenario_checks` when the binding is broken. Apply-once endpoint; proposals from observations create a new draft. |
| Deployments | Public projection plus subscriber-only native fields. | Optional master tab `Deployment Scope` (subscriber-only), scoped import `deployment-scope`, `GET /v1/deployments/<dep>/scope`, scope in the app's case view, link "Compare with your project". |
| Applicability | None. | Live comparison of one task and one option with one published case across ten dimensions; saved comparisons with opaque staleness; assessments; confirmed suggestions become an open question or requirement. Deep link `#planner/compare/<dep>`. |
| Agents | `get_deployment_plan` and gaps read the case view. | Same case view, so agents read the same `scope_summary`, `evidence_comparisons` (without fingerprints) and `intervention_analysis` as the app. The live comparison endpoint follows `readableCase`; a Planner-only OAuth token never gets paid Deployments evidence. |

## 1. Work scope

### Planner task (`server/src/planner/scope.js`, field `work_scope` in `model.js`)

Up to 40 elements. Unknown keys are refused.

| Key | Values |
| --- | --- |
| `step` (required) | `input`, `preparation`, `robot_subtask`, `output_check`, `exception`, `supervision`, `recovery`, `maintenance`, `other` |
| `description` (required) | text, at most 1,000 characters |
| `responsibility` | `robot`, `human`, `shared` (robot with human assistance), `unknown` (default) |
| `pilot` | `initial_pilot`, `later`, `excluded`, `undecided` |
| `basis` | `measured`, `quoted`, `vendor_claim`, `public_evidence`, `user_assumption`, `unknown` |
| `source`, `source_url` (https), `source_date` | provenance, optional |
| `effort_value` with `effort_unit` | both or neither; units `min_per_accepted_unit`, `min_per_event`, `events_per_100_accepted`, `h_per_year`, `h_once` |
| `covered_by` | an option item of the case |
| `deployment_ref` | a published case identifier, for the user's own reference |

`scope_summary(scope, options)` lists the steps by responsibility, the expected steps without any description (`input`, `preparation`, `robot_subtask`, `output_check`, `exception`, `supervision`, `recovery`) as not documented, the initial pilot slice and the undecided ones. For each option that covers at least one step it says which robot or assisted steps it does not cover, which stay with people, which are not established and how many expected steps are undocumented, and states "This option automates only part of the job as described" whenever any of those exists. It never computes a percentage, a completeness score or a count of robots or people. Unknown responsibility is never shown as robot or autonomous.

### Deployments operational scope (`server/src/deployments/scope.js`, contract `ops/deployments/scope-contract.md`)

Native optional tab `Deployment Scope`, contract version 1, 13 headers frozen on 7 Dec 2026. One row per scope statement; every row cites records of the same case and one of their sources. All fields subscriber-only (`PUBLIC_FIELDS['deployment-scope'] = []`); drafts and withdrawn rows never reach a reader; no search index, no static export.

Reader state of each step:

| State | Meaning |
| --- | --- |
| `not_documented` | No reviewed row for the step. |
| `not_established` | Reviewed rows exist, all with responsibility `unknown`. |
| `partly_established` | One attribution, plus reviewed rows leaving it open. |
| `differing_statements` | Reviewed rows attribute the step differently; each is kept with its attribution. |
| `stated` | One attribution, as the cited source states it (not verified). |

There is no fallback that maps native paid fields into steps: a step without a reviewed row is not documented. The native paid fields appear in the applicability comparison as evidence of their dimension.

## 2. Applicability of a published deployment (`server/src/planner/applicability.js`)

A comparison names one task and, when the project has one, one option. Endpoints (owner session for writes; `readableCase` for the read):

- `GET /v1/planner/cases/<case>/compare?task=&option=&deployment=` live comparison, no write.
- `POST /v1/planner/cases/<case>/comparisons` save or refresh (`comparison_id`), with assessments.
- `POST …/comparisons/<cmp>/delete`, `POST …/comparisons/<cmp>/suggestions` (`dimension`, `type` question or requirement).

Evidence: public fields for every reader; paid fields and reviewed scope rows only when the reader has Deployments access, decided on each request (a report entitlement alone, or a Planner-only OAuth token without `catalogue:read`, never grants it). Paid values are read live and never copied into the private record.

Dimensions and states:

| Dimension | Project side | Evidence side |
| --- | --- | --- |
| Task and steps | title, process, robot-subtask steps of the work scope | task category (public); task description and claim (paid) |
| Materials and inputs | inputs | workflow from (paid); scope `input` |
| Output and acceptance | outputs, accepted result | workflow to and metrics (paid); scope `output_check` |
| Environment and site | context workspace and site | sector, country (public); environment, site, city, region (paid) |
| Volume and rate | volume, frequency | metrics (paid) |
| Variability and exceptions | variability | scope `exception` |
| Integration | existing systems, constraints | integration dependencies (paid); scope `preparation` |
| Human assistance, supervision and recovery | preparation, supervision, recovery and exception steps with who, what and effort | scope rows for those steps |
| Robot model, version and configuration | the selected option's recorded configuration only, shown as the project side (a class-only option shows none; the title never identifies a robot) | manufacturer, model, version (public) |
| Status of the published evidence | none (context) | operational status, verification status, publication date |

States: `project_not_stated`, `evidence_not_documented`, `evidence_not_established` (reviewed scope rows leave the step open; never treated as documented), `subscriber_detail` (non-subscriber; the paid state is not revealed), `to_review`, `assessed_similar | partly | different | unknown` (the user's attributed assessment), and for the robot: `same_model_and_version_named`, `version_differs_or_unstated`, `version_not_documented`, `manufacturer_not_named`, `ambiguous_configuration`, `same_manufacturer_only`, `different_model`.

Robot rule: the option's recorded configuration is the only authority; its title is never used. "Same model and version" needs the manufacturer, the model and every distinguishing token of exactly one published version in the configuration, and no other token shaped like a published version token (S3 against S2, 5 against 4). An accessory code such as a gripper "G1" does not conflict with version "S2".

Output: similarities, differences and unknowns as lists; a statement "Partial applicability. …"; `validates_requirements: false`; the note that a published case is a claim and never validates a requirement of the project. No score, ranking or percentage.

Saved comparisons live in the task's managed field `_managed.evidence_comparisons` (at most 10 per task). Clients cannot write managed fields (`unknown_field`); owner edits and agent batches keep them as stored. Each record keeps the option, case, record IDs, public source URLs and dates, the evidence scope the saver could read (`public` or `subscriber`), the assessments and two opaque SHA-256 fingerprints salted with the comparison ID: the evidence as the saver could read it, and the project side (dimension texts, the whole stored work scope and the option's selection scope, configuration, title and status). Fingerprints are never sent to a client, an export or an agent. Readers get `state: current | stale` with reasons `option_removed`, `evidence_withdrawn`, `evidence_changed`, `records_changed`, `project_changed`. A refresh keeps the assessments.

Suggestions become records only on confirmation: an open question (`asked_by` names the case and dimension) or an open requirement "Pilot test: <dimension>" with the test as its validation question and unknowns stating that the published case does not validate it. The new record, its link in the saved comparison (`created_items`) and the events are one revision-guarded commit: under a competing revision nothing persists (409 `revision_conflict`) and a retry creates the record once.

## 3. Intervention economics (`server/src/planner/economics-analysis.js`)

The reviewed economics core `assets/economics-core.js` is unchanged; every number is `E.compute` on a copy of the scenario file. The analysis is computed on every read of the scenario, so the app and agents read the same output.

### Stored shape: scenario field `intervention`

```
{ scenario_index: 0..3,
  breakdown: { components: [ { id, label, kind, phase, mode, minutes_per_accepted_unit | events_per_100_accepted + minutes_per_event | hours_once + paid_by, basis, source, date, scope_ref: { task_ref, index } } ],
               concurrent_operators, applied_value },
  target: { output, comparison: at_most | at_least, value, currency, unit },
  threshold_parameter }
```

`kind`: preparation, intervention, recovery, rework, supervision, maintenance, other. `phase`: `steady` (recurring, with `mode` `per_unit` or `per_event`) or `installation` (once, with `hours_once` and `paid_by`). Fields of the other phase or mode are refused. `applied_value` is written only by the apply endpoint. The target must be in the scenario's currency and the output's unit (`C/accepted unit`, `C/year` or `C`); otherwise the write is refused (no implicit conversion).

### Formulas

- Steady support per accepted unit, `per_unit`: `minutes_per_accepted_unit / 60`. `per_event`: `(events_per_100_accepted / 100) × (minutes_per_event / 60)`. Total: the sum over steady components; any unknown value makes the total not estimable, with the list.
- Apply once: `POST …/scenarios/<id>/apply-breakdown` sets the scenario's `support.hours_per_unit` to the total and records `applied_value`. The breakdown replaces the aggregate; it is never added to it. States: `applied`; `not_applied`; `not_applied_aggregate_differs`; `breakdown_changed_since_applied`; `aggregate_differs_from_applied`; `applied_but_now_incomplete`. Any applied state other than `applied` makes the analysis not estimable until the user applies again or removes the breakdown; nothing is overwritten silently. The applied total is a calculation of its components, never a separate measurement: its basis is the common core basis of every steady component (all `measured` stays `measured`, all `quoted` or all `vendor_claim` stays so), and any mix, or any unknown component basis, makes it `user_assumption`. The date and source of the earlier aggregate are not inherited; the source states the derivation and the component bases. A proposal that re-applies the breakdown uses the same rule, and each component keeps its own basis (a manual value is `user_assumption`).
- Installation, once, never recurring, by payer:
  - `existing_staff`: an allocated cost of time already paid, `hours × loaded labour rate`, shown and not added to the cash flow;
  - `new_cash`: not added automatically; the user enters it in the scenario's initial costs, so it is counted once;
  - `in_quote`: excluded, because the quoted setup fee already contains it;
  - `unknown`: stays unknown, with the question of who pays.
- Intervention load (necessary condition only): `load = Σ over per_event components of (accepted units per scheduled hour × events per accepted unit × hours per event)`, `rho = load / concurrent_operators`. `rho < 1` is labelled "necessary condition met", never "support confirmed" (`support_confirmed: false`); queues, response time and simultaneous events can still exceed it. `rho ≥ 1` says the stated staffing cannot serve the average load.
- Target outputs: robot-side cost per accepted task, total cost per accepted task, annual net cash, net cash over the horizon, as the core computes them.
- Conditional local sensitivity: each eligible entered input moved by plus and minus 10%, one at a time, clipped to its valid domain, ranked by the larger absolute change of the target. Not varied, and listed with the reason: stated demand, the horizon, the realization range, discrete inputs (whole years or months), unknown inputs, inputs entered as zero, inputs not used by the scenario's kind or capacity mode, and the aggregate support input once a breakdown is applied (its components are varied instead). Not a forecast and not a global bottleneck analysis.
- Threshold on one input (chosen, or the largest local effect): 201 evenly spaced samples over the input's domain (fractions 0 to 1; useful life its valid range; otherwise zero to ten times the entered value), then 80 bisection steps between the two samples where the target changes from met to not met. Refused, with the reason, when the target is not estimable over part of the domain, flat, non-monotonic, jumps by more than a quarter of its range between samples, is met over the whole domain or is not reachable in it. Every other input is held at its entered value.

Hand-checked fixture (`server/test/planner-pd3.test.js`): 450,000 equipment over 5 years plus 90,000 software and 100,000 × 0.02 h × EUR 30 support give EUR 2.40 per accepted task; with the breakdown 0.6 min + 4/100 × 9 min + 2/100 × 12 min per unit, the EUR 2.50 target holds up to 6.2222 interventions per 100 units or up to 14 minutes per intervention; intervention load at 25 units per hour is 0.25 people (rho 0.25 with one person).

### Proposals from pilot observations

`POST …/scenarios/<id>/proposal` (no write) and `…/proposal/accept` (creates a new draft scenario with `provenance` {derived_from, mapping, rejected, accepted_at}; the reviewed scenario is kept unchanged). The draft, its managed provenance and the `scenario_proposal_accepted` event are one revision-guarded commit, through a server-only `internal` option of `writeItem` that no request can set: under a competing revision nothing persists (409 `revision_conflict`), and a retry creates exactly one traceable draft. Each observation names a scenario input (`breakdown.<component>.<field>` or `scenario.<path>`), a value, a unit and a source:

- `procurement_test`: a performed, accepted, failed or supplier-declared test of the case with an observed value; the value must equal its result; its stored "unit and measurement window" must begin with the submitted unit; a test whose requirement belongs to another task, or run on another option, is refused. Basis `measured` (or `vendor_claim`). A failed acceptance test is negative pilot evidence and still a measured rate: it is mapped with `source.status: failed`, `outcome: failed_acceptance` and its acceptance rule and target, shown as failed in the preview and in the draft's provenance, and it never changes the test, promotes it to accepted or validates its requirement. A planned test, or one without an observed value, is refused (`observation_source_not_a_result`).
- `assumption`: an assumption of the case; value and stored unit must match exactly; its own basis is kept.
- `manual`: a labelled value entered by the user; basis `user_assumption`, never measured.

A source without a unit is refused rather than promoted; a mismatched unit is refused with a question naming the stored unit. The submitted unit must also be the scenario input's unit (no conversion). If the breakdown was applied, the proposal re-applies its new total once and shows that as a derived mapping line.

## App (`server/public/premium.js`, built into `app/` by `tools/build-app.mjs`)

- Task editor: the work-scope rows (add, remove, keyboard), the summary and the saved comparisons inside the form.
- Comparison tab `#planner/<case>/compare?task=&option=&dep=`: pick task, option and case; dimensions with both sides; assessments; save and refresh; confirmed suggestions.
- Deep link `#planner/compare/<dep>`: a visitor is asked to sign in and returns to the case chooser (the target is kept in session storage, nothing private in the URL).
- Scenario editor: the intervention inputs; the analysis; "Apply the breakdown to this scenario, once"; "Propose an update from pilot observations" with a preview and "Create a draft scenario from this proposal".
- Deployments case view: the operational scope for subscribers; for others, that it exists and the free comparison link.
- The editor sends back, as stored, any field it does not draw, so an edit never drops one. Operator release forms skip the new field kinds.

## Preservation of deployed behaviour

Rolling release: Pages and the Worker update independently and a session may keep the model it loaded. With the previous model descriptor (no `work_scope`, `intervention`, `task_ref` or `option_ref`), the app draws no PD3 editor and no proposal (nothing is assumed in the browser), and an edit sends back any stored field the model does not describe, so no stored data is dropped. `tools/verify-pd3.mjs` checks this in Chromium.


A release preflight against the active Worker sources (TEST `cd5b83e7cc`, production `1a046d2a89`; their `server/src`, `server/public` and `app` trees are identical) found one deployed compatibility hunk that `main` and this branch lacked: the Software directory section heading "Robotics research and industrial software" in `server/src/datasets.js` and its regression `server/test/directory-section.test.js`. Both are restored exactly as deployed, so shipping PD3 does not remove them. No other non-PD3 runtime difference was found. Software data, snapshots and imports are unchanged.

## Checks

- `node --no-warnings --test server/test/planner-pd3.test.js` (12 tests) and the full `npm test` in `server/`.
- `node tools/verify-pd3.mjs [--shots <dir>]`: browser, fictional data, 320, 390 and 1440 px.
- `node tools/verify-planner.mjs`: Planner regression in the browser.
- `node tools/build-app.mjs --check`, `node --no-warnings --test tools/test-economics.mjs`, CSP and public-data guards.

## Gaps and limits

- The scope tab holds the reviewed cohort only (16 rows written by Codex); every other case shows its steps as not documented.
- Vision observations (`intervention_s_per_cycle`) are not yet a proposal source; they can be entered as a labelled manual value.
- A source unit is matched as text; units with a different spelling are refused rather than interpreted.
- The analysis covers one scenario position at a time and one target.
- Software checks do not validate a robot physically; every output is a conditional scenario of the user's inputs.
