# Integrator selection: requirements and proposed acceptance

Version: 0.1.0. Date: 2026-12-14. Process owner and approver: Javier Martín. Builder and technical reviewer: Codex. Operating mode: manually started, supervised MVP. Status: G0 decision and G1 proposal recorded before implementation; owner acceptance, real installation and use validation remain pending.

Publication update: the original draft-only scope below is historical. Javier later authorised making the manual prototype available inside Planner; see [release scope](release-2026-12-14.md). This does not accept a representative real pilot, its results or its business thresholds.

## G0: scope and simplest useful implementation

Help a buyer prepare a comparable integration enquiry or reject an unsuitable route with reasons. The buyer supplies task, territory, handled load and operating environment. Read the existing published Integrators evidence and available public robot/task links. Produce zero to three candidates, exclusions, evidence gaps and three verification questions. A shortlist is a proposal, never a project approval or universal ranking. Membership-based ANIMA proposals are outside the catalogue input.

Use the existing Integrators directory, comparison and decision method. Reuse an existing Planner case or the existing new-case flow; create no case service or separate website. Persist a proposal only after explicit confirmation and the existing Planner checks. Free catalogue reading does not grant paid planning features or access to a private case. Never contact suppliers, make purchases, change access, import catalogue records or deploy production in this task.

Alternatives: the existing filters alone do not retain the reason for an exclusion or attribute-level evidence. A deterministic evidence selector can provide that structure without a model call. A model adds interpretation cost and unsupported inference risk before any incremental benefit is measured. Decision: build a deterministic, supervised prototype; no model, schedule, additional agents or autonomous customer management. Model API consumption is zero; hosting and human review costs remain unmeasured rather than zero.

Fictional reference scenario: palletising at an indoor Spanish warehouse. Load, object variability, reach, cadence and guarding are buyer inputs, not assumed robot capabilities. A fixed cell, cobot or other specialised solution may be a better route. Display task alternatives and ask for acceptance conditions; do not force humanoids.

## Current and proposed process

Current: buyer defines the task, filters the directory, opens provider evidence, compares up to three, completes the decision worksheet, independently records a planning option and asks suppliers to close gaps. Baseline minutes, completion quality and cost have not been measured.

Proposed: buyer enters a bounded brief using its existing case task where relevant, the selector checks exact reviewed task/platform/territory scope, separates evidence by attribute, proposes at most three in a stable non-paid order, and displays exclusions and unknowns. The buyer reviews the proposed comparison, chooses a case and explicitly confirms saving through the Planner. Buyer remains responsible for task requirements, supplier checks and the procurement decision. The tool removes no manual work until G4 acceptance.

## Microtasks and resources

| Step | Input | Action and result | Executor |
|---|---|---|---|
| Define scope | Task, territory, load, environment | Ask only unresolved information affecting fit; preserve unknowns | Buyer and form rules |
| Read knowledge | Published Integrators atlas and public cross-links | Load dated claims; keep sources and snapshot | Read-only browser code |
| Check eligibility | Reviewed task and service scope | Distinguish offered/planned/done and unknown local coverage; exclude unsupported matches | Deterministic contract |
| Compare | Eligible or conditional candidates | Up to three names with attribute evidence, limitations and exclusions; no overall score | Deterministic contract |
| Review | Proposal and three questions | Buyer chooses whether to retain a draft | Buyer |
| Save/reopen | Confirmed proposal, accessible case, current revision | Existing Planner permissions, concurrency and deduplication; retain sources and decision history | Existing Planner service |

Rules/configuration, dated catalogue knowledge, private case state and operation/decision records remain distinct. Source originals and design templates stay outside the repository. The public package contains only fictional examples and references to the method, with no private Drive identifiers, account data or master exports.

| Resource | Availability and boundary | Owner / dependency review |
|---|---|---|
| Procedure rev. 1.1 and original documents 01–04 | Read from the owner's design folder; originals unchanged. Applied through these adapted documents, not copied into the product | Javier / reviewed 2026-12-14 |
| Published Integrators atlas and structured evidence | Available read-only at existing same-origin JSON routes. No proposed ANIMA additions | Catalogue maintainer / dated snapshots and hashes |
| Existing directory, comparison and decision worksheet | Available; shared selection is optional, no second catalogue | Site maintainer / branch build |
| Public related robots and named projects | Only recorded cross-links; unavailable fields remain unknown. No premium Deployments projection fetched by this tool | Catalogue maintainer / reviewed sources |
| Native Planner case and intake transaction | Local fictional account tested separately from production. Real identity, entitlement, feature flag and case verification still pending | Javier or appointed installer / before G3 |
| Node, browser and API dependencies | Reused installed tooling; no external installation in this task | Builder / local software checks |
| Expert time, authorised real sample, manual baseline and cost ceiling | Not supplied; due date not agreed. Blocks real pilot, not fictional prototype | Javier / before G4 |
| Substitute maintainer and retention approval | Not appointed or approved by this prototype | Javier / before live operation |

Expected frequency and population size are unmeasured. Manual demand only; no recurring execution or volume/savings assumption. The need is ongoing catalogue-assisted procurement research, with a bounded prototype rather than a committed service-level promise.

## G1: proposed contract

Unit: one unique buyer case. Development fixtures and reserved technical acceptance fixtures are versioned separately. Reserved fixtures are run after implementation is frozen; if used to adjust, mark them consumed and replace before a subsequent acceptance. Technical fixtures do not substitute for an authorised representative real pilot.

Included: manual supervised discovery for integration tasks within catalogue coverage; English UI accepting Spanish briefs/locations without using headquarters as coverage. Excluded: paid ranking, supplier contact, procurement, autonomous suitability or safety acceptance, claims of SLA from distribution, and unsupported cross-model capability transfer.

Proposed critical failures: exposing inaccessible case or reserved catalogue data; writing without confirmation/entitlement; duplicate creation on retry; treating HQ as coverage; treating offers, plans, demonstrations, simulation or pilots as production; invented attribute/source/date; hiding a known contradiction; recommending a platform whose recorded scope conflicts with a mandatory input. Any critical failure blocks readiness independently of average quality.

Proposed technical acceptance: zero critical failures in the versioned suite; every displayed attribute has an identified source/scope or explicit unknown; outputs contain 0–3 candidates, exclusions and exactly three useful verification questions; changed, replaced, unavailable or contradictory evidence invalidates the affected conclusion; successful and denied persistence paths behave according to current permissions. Test 0/1/3 candidates, location with missing coverage, load/environment conflict, evidence phases, another technology, retries, interrupted save and new-session reopening.

Business acceptance pending: Javier must approve the population, rubric, representative case sample, maximum full cost and minimum useful outcome before a real acceptance pilot. Human manual baseline, expert review time, production account checks and any savings remain unmeasured. Proposed usefulness rubric: sufficient to draft comparable supplier enquiries, to reject a route with reasons, or correctly abstain with a concrete next step. Record these outcomes separately; do not label abstention as complete automation.

G0 decision: build the fictional supervised MVP within the authorised scope. G1 design and criteria: proposed, versioned; not accepted by the process owner. This permits prototype construction, not a real acceptance pilot, production rollout or reduced supervision.
