# WH-PD3-20261207: work scope, deployment applicability and intervention economics

Status: design and implementation in progress on branch `claude/stoic-maxwell-432hsy-pd3`. Nothing here is released. No merge, Worker deployment or schema operation before Codex's independent technical acceptance.

Scope: improvements 1 to 3 only (actual work scope and retained human work; applicability of a published deployment to a private project; intervention and failure evidence in economic scenarios and thresholds). Improvements 4 to 6 (repeatability summary, expansion gates, change alerts) are out of scope.

## Audit of the existing behaviour (main at 0500a2814)

| Area | Today | Gap for PD3 |
| --- | --- | --- |
| Planner task (`server/src/planner/model.js`) | Free kind with process, inputs, outputs, accepted_result, frequency, volume, variability, constraints, characteristics, notes. | No split between robot work, retained human work and unknown responsibility; no setup, exception, supervision or recovery steps; nothing links a step to the option that covers it. |
| Planner scenario (`assets/economics-core.js`) | One aggregate `support.hours_per_unit`, `internal_share`, optional `incremental_staffing`; sensitivity varies realization only. | Interventions, preparation, recovery, rework and supervision are not separable or sourced; no target, threshold or dominant parameter; no binding to a task, so a scenario can silently be reused for another task. |
| Pilot evidence | Procurement requirement tests (`result_value`, comparison, target) and vision observations (`intervention_s_per_cycle`). | No reviewed mapping from an accepted observation to a scenario update. |
| Deployments | Public projection (`server/src/access/fields.js`) plus subscriber-only native fields (task_description, workflow_from/to, integration_dependencies, metrics). Evidence engine is public-scope only. | No structured operational scope; no path from a published case into a private comparison. |
| Agents | `get_deployment_plan`, `get_deployment_plan_gaps` read `agentPlan(view)` and `planGaps(view)`. | Must carry scope, comparisons, targets, analysis and proposals with the UI's numbers. |

## Design

### 1. Work scope (Planner)

A new field kind `scope` on the task item: a list of up to 40 elements.

| Field | Values |
| --- | --- |
| `step` | input, preparation, robot_subtask, output_check, exception, supervision, recovery, maintenance, other |
| `description` | text |
| `responsibility` | robot, human, shared, unknown |
| `pilot` | initial_pilot, later, excluded, undecided |
| `basis` | measured, quoted, vendor_claim, user_assumption, public_evidence, unknown |
| `source`, `source_url`, `source_date` | provenance; optional |
| `effort` | optional `{value, unit}` with unit `min_per_accepted_unit`, `min_per_event`, `events_per_100_accepted`, `h_per_year` or `h_once` (installation, never recurring) |
| `covered_by` | optional option item reference |

Summary (server and UI, same function): counts by responsibility, retained human steps, unknown steps, the initial pilot slice, and `partial_automation` when an option covers some but not all non-human steps or leaves human steps that the task's accepted result depends on. Unknown responsibility is never shown as robot or autonomous.

### 1b. Operational scope (Deployments)

Optional master tab `Deployment Scope`, one atomic row per element (`dos_` IDs): deployment_id, element (same vocabulary as `step`), responsibility, statement, record_ids (must belong to the case), source_url (must be one of those records' sources), locator, conditions, review_state (`reviewed` only reaches a reader), reviewed_on. All fields are subscriber-only; the public projection is unchanged and no field is added to `fields.js` public lists. Scoped import `deployment-scope`, dry run first, following `deployment-updates`. Without the tab the view falls back to the native paid fields, mapped for subscribers only (workflow_from to input, task_description to robot subtask, workflow_to and metrics to output, integration_dependencies to setup); every unmapped slot is shown as not documented.

### 2. Applicability comparison

Stored inside the task item as the managed field `evidence_comparisons` (written only by a dedicated endpoint; a generic PATCH cannot change it). No D1 migration. Each comparison stores the deployment_id, record_ids, public source URL and publication date, a hash of the public values and of the project side, and the user's assessments per dimension (similar, different, partly, unknown, plus note). Paid evidence is read live, only by readers with Deployments access; it is never copied into the private record.

Dimensions: task, material_input, output_acceptance, environment, volume, variability, integration, assistance, robot (exact label and version against the selected option configuration; a family or manufacturer match is not an exact-version relationship) and operational status. Status per dimension: `evidence_not_documented`, `project_not_stated`, `subscriber_detail`, `to_review`. No numerical score. A change to either side marks the comparison stale; a refresh keeps previous assessments. Each relevant difference proposes a question or requirement template, created as an existing item only after confirmation. Deep link `#planner/compare/<deployment_id>` (deployment_id is public), with login return and no private data in URLs.

### 3. Intervention economics

Scenario fields added: `task_ref` (prevents silent reuse across tasks), `target` (output, comparison, value), `derived_from` (prior reviewed scenario), `mapping` (provenance entries), `support_breakdown` (components with phase `installation` or `steady`).

Formulas, in the economics core, shared by browser, server and agents:

- Steady support per accepted unit: `s = prep_min/60 + (interventions_per_100/100) * (person_min_per_intervention/60) + recovery + rework terms`; it replaces `support.hours_per_unit`, never adds to it. One value per component; a conflict is refused.
- Installation hours are one-off cash (`h_once * rate`) and never feed recurring fields.
- Attended supervision for new staff goes to `incremental_staffing`; wages are never divided by a robots-per-operator ratio. Queue check: utilisation `rho = intervention_rate * duration / operators`; `rho >= 1` makes supported capacity not estimable for that staffing.
- Sensitivity: one at a time, plus and minus 10% on every numeric input, ranked by effect on the target output.
- Threshold: bisection on the chosen parameter over its valid domain, only when the output is monotonic there; otherwise not estimable with the reason.
- Unknown stays null and the missing inputs are listed. Conditional scenario, not a forecast.

Review fixture (from Codex): EUR 2.40 per accepted inspection at 0.02 h/unit retained support; target EUR 2.50 requires 0.0233333333 h/unit; slope 30 EUR/h times internal share.

Proposal: from accepted tests or observations, build a new draft scenario with a visible mapping; the reviewed scenario is kept. Insufficient data returns the precise missing inputs and a question proposal.

## Blockers and dependencies

- Cohort content for `Deployment Scope` requires master rows written by Codex. I can draft candidate rows from public sources privately; until then the operational-scope view runs on the native subscriber fields and shows unmapped slots as not documented.
- TEST and production Worker deployment and any scoped import run only after acceptance, with receipts.
