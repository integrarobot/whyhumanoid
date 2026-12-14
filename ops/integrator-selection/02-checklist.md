# Integrator selection: development checklist

Version 0.1.0. Reviewed 2026-12-14. Adaptation of checklist rev. 1.1 (2026-12-09), base standard 1.0. All 84 original IDs and the 16 additions are retained. The labels below translate the original criteria; evidence and state are project-specific.

P = pending; D = defined; PR = tested within the stated scope; V = accepted by the competent owner; NA = not applicable, with a reason. V is assigned only to the owner's limited prototype-publication approval in 7.11. PR entries describe fictional local software execution, never a real installation. Pending critical controls block the dependent real operation. Javier Martín is the process approver; Codex supplies technical evidence. Review date does not imply completion.

References: [01 requirements](01-requirements.md), [03 operation](03-operation.md), [04 diagrams](04-diagrams.md), [evaluation](evaluation.md), [procedure records](records.md). Browser evidence is private/local and summarised in evaluation.

## 0. Agent definition

| ID | Criterion | State | Evidence / observations, including NA reason | Responsible | Reviewed |
|---|---|---|---|---|---|
| 0.01 | Identify the business process | D | 01: scope and current process | Codex; Javier approves scope | 2026-12-14 |
| 0.02 | Define the objective | D | 01: comparable enquiry, exclusion or abstention | Codex; Javier approves scope | 2026-12-14 |
| 0.03 | Identify users | D | 01: buyer/planning professional; Javier owns the process | Codex; Javier approves scope | 2026-12-14 |
| 0.04 | Analyse the current process | D | 01: existing manual route; timings not measured | Codex; Javier approves scope | 2026-12-14 |
| 0.05 | Map inputs, action, output and owner by microtask | D | 01: microtask table | Codex; Javier approves scope | 2026-12-14 |
| 0.06 | Bound the first version and exclusions | D | 01: G0 scope | Codex; Javier approves scope | 2026-12-14 |
| 0.07 | Allocate deterministic tools and human work | D | 01: no model justified; buyer review retained | Codex; Javier approves scope | 2026-12-14 |
| 0.08 | Define success indicators | D | 01: proposed G1 rubric and critical failures; owner agreement pending | Codex; Javier approves scope | 2026-12-14 |
| 0.09 | Estimate time, cost and quality improvement | P | records B/D: no measured manual baseline or savings estimate | Javier Martín | 2026-12-14 |

## 1. Activation and interaction

| ID | Criterion | State | Evidence / observations, including NA reason | Responsible | Reviewed |
|---|---|---|---|---|---|
| 1.01 | Assess conversational interface | D | 01: bounded form, no chat needed | Codex; Javier approves scope | 2026-12-14 |
| 1.02 | Assess scheduled tasks | D | 03: manual only; scheduling rejected for this MVP | Codex; Javier approves scope | 2026-12-14 |
| 1.03 | Assess event triggers | D | 03: no automatic trigger | Codex; Javier approves scope | 2026-12-14 |
| 1.04 | Assess a dedicated application | D | 01: existing Integrators and Planner; no separate site | Codex; Javier approves scope | 2026-12-14 |
| 1.05 | Define result communication | PR | Browser development: in-page result, download and native case proposal; no external message | Codex; Javier approves scope | 2026-12-14 |
| 1.06 | Define human intervention on exceptions | D | 03: missing proof, conflict and access handling | Codex; Javier approves scope | 2026-12-14 |

## 2. Organisation and coordination

| ID | Criterion | State | Evidence / observations, including NA reason | Responsible | Reviewed |
|---|---|---|---|---|---|
| 2.01 | Assess a dedicated workspace | D | 01: isolated branch; existing private Planner case store | Codex; Javier approves scope | 2026-12-14 |
| 2.02 | Define behaviour, goals and limits | D | 01 and 03; versioned core contract | Codex; Javier approves scope | 2026-12-14 |
| 2.03 | Catalogue reusable procedures by microtask | D | 03: selection, source review, save/reopen, stop | Codex; Javier approves scope | 2026-12-14 |
| 2.04 | Specify procedure purpose, triggers, inputs, steps, outputs and acceptance | D | 03 and 01 G1 | Codex; Javier approves scope | 2026-12-14 |
| 2.05 | Separate instructions, procedures, knowledge and task state | PR | Core, public snapshots, native case options and decision records are distinct | Codex; Javier approves scope | 2026-12-14 |
| 2.06 | Version operating instructions/configuration | D | Version 0.1.0; Git source and documents | Codex; Javier approves scope | 2026-12-14 |
| 2.07 | Assess iterative loops | D | 03: manual refinement only, no autonomous loop | Codex; Javier approves scope | 2026-12-14 |
| 2.08 | Assess multiple specialised agents | D | 01: no delegation or multi-agent graph needed | Codex; Javier approves scope | 2026-12-14 |
| 2.09 | Assess a task database | D | Existing Planner database reused; no new schema | Codex; Javier approves scope | 2026-12-14 |
| 2.10 | Plan interrupted-work recovery | PR | Local API/browser: pending request, reload and new-session reopening | Codex; Javier approves scope | 2026-12-14 |
| 2.11 | Control versions and rollback | D | 03 and records E: reviewed change and commit revert; preserve case history | Codex; Javier approves scope | 2026-12-14 |

## 3. Tools and connections

| ID | Criterion | State | Evidence / observations, including NA reason | Responsible | Reviewed |
|---|---|---|---|---|---|
| 3.01 | Identify connected applications | D | 01 resource inventory: public catalogue and native Planner only | Codex; Javier approves scope | 2026-12-14 |
| 3.02 | Assess direct APIs | D | 03: existing same-origin read and authorised intake transaction | Codex; Javier approves scope | 2026-12-14 |
| 3.03 | Assess MCP | D | MCP remains an existing catalogue/Planner channel; no additional connection required by this UI | Codex; Javier approves scope | 2026-12-14 |
| 3.04 | Identify conventional-code tasks | PR | Core deterministic eligibility and proposal conversion tests | Codex; Javier approves scope | 2026-12-14 |
| 3.05 | Separate fixed rules from model judgement | D | 01: fixed rules; expert judgement remains human | Codex; Javier approves scope | 2026-12-14 |
| 3.06 | Define permitted operations | PR | Local native API: owner/entitlement/revision enforced, candidate option writes only | Codex; Javier approves scope | 2026-12-14 |
| 3.07 | Test operations with the actual executing identity | P | Real installation account, entitlement and flag not verified | Javier Martín | 2026-12-14 |
| 3.08 | Identify missing access and sample workaround | D | 01 inventory: fictional local accounts; G3 real identity dependency | Codex; Javier approves scope | 2026-12-14 |
| 3.09 | Separate simulated from real connection evidence | D | evaluation/records: real local code/API execution with fictional data; no production installation | Codex; Javier approves scope | 2026-12-14 |
| 3.10 | Handle connection/tool failures | PR | Browser: aborted acknowledgement; local API: denied/conflicting operation | Codex; Javier approves scope | 2026-12-14 |
| 3.11 | Prevent duplicate execution | PR | Native ledger replay plus UI signature reconciliation; credential-bound retry checked | Codex; Javier approves scope | 2026-12-14 |

## 4. Knowledge and context

| ID | Criterion | State | Evidence / observations, including NA reason | Responsible | Reviewed |
|---|---|---|---|---|---|
| 4.01 | Define retained memory versus knowledge and case state | D | 03 component/data table and retention boundary | Codex; Javier approves scope | 2026-12-14 |
| 4.02 | Include process-specific documentation | D | 01–04 and records adapt the read originals | Codex; Javier approves scope | 2026-12-14 |
| 4.03 | Identify necessary knowledge sources | D | Published atlas/evidence; original pages require separate review | Codex; Javier approves scope | 2026-12-14 |
| 4.04 | Assess current company information access | D | No private company feed; published snapshot only | Codex; Javier approves scope | 2026-12-14 |
| 4.05 | Assess entity relationships | D | Reuse recorded provider, project participant and robot links; no inferred ownership | Codex; Javier approves scope | 2026-12-14 |
| 4.06 | Include real examples of correct work | P | Fictional examples only; authorised representative cases pending | Javier Martín | 2026-12-14 |
| 4.07 | Define knowledge refresh | D | 03: published snapshots and fingerprint review; no catalogue writes | Codex; Javier approves scope | 2026-12-14 |
| 4.08 | Identify authorised sources | D | Existing reviewed public catalogue with attribute-level provenance; not ANIMA proposals | Codex; Javier approves scope | 2026-12-14 |
| 4.09 | Handle conflict, gaps and stale data | PR | Core/browser checks: abstain, exclude and recompute; originals checked manually | Codex; Javier approves scope | 2026-12-14 |
| 4.10 | Set confidentiality boundaries | D | 03: no sensitive data; private native case permissions retained | Codex; Javier approves scope | 2026-12-14 |

## 5. Evaluation and supervision

| ID | Criterion | State | Evidence / observations, including NA reason | Responsible | Reviewed |
|---|---|---|---|---|---|
| 5.01 | Define result quality | D | 01 proposed G1 contract; business acceptance unsigned | Codex; Javier approves scope | 2026-12-14 |
| 5.02 | Define ordinary, exceptional and incomplete test cases before running | D | Development and reserved technical partitions; real pilot sample not approved | Codex; Javier approves scope | 2026-12-14 |
| 5.03 | Test clear, ambiguous and out-of-scope activation | PR | Core input vocabulary/unknown handling; no overlapping skills/model routing | Codex; Javier approves scope | 2026-12-14 |
| 5.04 | Test end-to-end data, conflict, duplicates and connection loss | PR | Local browser/API and core regression; not production | Codex; Javier approves scope | 2026-12-14 |
| 5.05 | Retain cases, results and evaluated version for regression | D | Versioned test files and evaluation record | Codex; Javier approves scope | 2026-12-14 |
| 5.06 | Automate fixed-rule checks | PR | Deterministic core and native API tests | Codex; Javier approves scope | 2026-12-14 |
| 5.07 | Assess AI evaluators | D | No AI evaluator; deterministic assertions and human source review | Codex; Javier approves scope | 2026-12-14 |
| 5.08 | Assess review/correction stages | D | 03 manual source review, confirmation and conflict gate | Codex; Javier approves scope | 2026-12-14 |
| 5.09 | Define decisions requiring authorisation | PR | No native draft write before explicit checkbox; buyer decides supplier/pilot | Codex; Javier approves scope | 2026-12-14 |
| 5.10 | Assess result-review interface | PR | Existing Integrators/Planner UI at desktop and mobile widths | Codex; Javier approves scope | 2026-12-14 |
| 5.11 | Test anomalous/difficult cases | PR | Local unknown coverage, platform mismatch, denied/stale/repeated requests and changed evidence | Codex; Javier approves scope | 2026-12-14 |
| 5.12 | Protect irreversible actions | D | No contact, procurement, payment, publishing or permission action; draft saves need confirmation | Codex; Javier approves scope | 2026-12-14 |
| 5.13 | Validate operation with process owner | P | Javier has not accepted operational results or a real pilot | Javier Martín | 2026-12-14 |

## 6. Security, cost and technology

| ID | Criterion | State | Evidence / observations, including NA reason | Responsible | Reviewed |
|---|---|---|---|---|---|
| 6.01 | Select models by task | D | 01: no model; deterministic form and human review | Codex; Javier approves scope | 2026-12-14 |
| 6.02 | Document runtime and outbound data | D | 03: browser catalogue reads, native private case write; no model/source scraping | Codex; Javier approves scope | 2026-12-14 |
| 6.03 | Apply least privilege | PR | Existing local native access tests; no new grant or entitlement | Codex; Javier approves scope | 2026-12-14 |
| 6.04 | Define user, maintainer and supervisor roles/revocation | D | Javier owns process; existing account controls; substitute appointment pending | Codex; Javier approves scope | 2026-12-14 |
| 6.05 | Verify applicable data-protection compliance | P | No legal/compliance certification performed; live retention review pending | Javier Martín | 2026-12-14 |
| 6.06 | Consider attacks and instruction manipulation | PR | Text rendering, safe links, bounded imports and native ownership checks; catalogue prose never executes | Codex; Javier approves scope | 2026-12-14 |
| 6.07 | Estimate per-run/monthly full cost | P | Zero model calls; hosting, human review and maintenance cost unmeasured | Javier Martín | 2026-12-14 |
| 6.08 | Define execution/consumption limits | PR | 03: candidate/import/body/native limits; no autonomous consumption | Codex; Javier approves scope | 2026-12-14 |
| 6.09 | Plan action logging | D | Existing native case history and intake receipts; no new public telemetry | Codex; Javier approves scope | 2026-12-14 |
| 6.10 | Trace results to inputs/evidence | PR | Dated source metadata and provider/project/knowledge fingerprints | Codex; Javier approves scope | 2026-12-14 |
| 6.11 | Assess model/provider portability | D | Portable JSON and deterministic JS; native case remains authoritative | Codex; Javier approves scope | 2026-12-14 |
| 6.12 | Assess an AI gateway | NA | No model calls or model credentials, so no gateway is required | Codex; Javier approves scope | 2026-12-14 |
| 6.13 | Define deactivation | D | 03: stop before confirmation, reconcile committed work, rollback rules/UI | Codex; Javier approves scope | 2026-12-14 |

## 7. Launch and continuous improvement

| ID | Criterion | State | Evidence / observations, including NA reason | Responsible | Reviewed |
|---|---|---|---|---|---|
| 7.01 | Run a real pilot | P | Fictional software run does not satisfy this criterion | Javier Martín | 2026-12-14 |
| 7.02 | Measure quality, time and full cost versus manual work | P | No authorised same-case manual baseline | Javier Martín | 2026-12-14 |
| 7.03 | Compare pilot value with agreed thresholds | P | G1 thresholds and real pilot acceptance pending | Javier Martín | 2026-12-14 |
| 7.04 | Define usage/error/intervention tracking | D | records E: private unique-case measures proposed; no telemetry activated | Codex; Javier approves scope | 2026-12-14 |
| 7.05 | Train users/supervisors | P | Instructions provided; training not completed | Javier Martín | 2026-12-14 |
| 7.06 | Document operation | D | 03 and specific 04 diagrams | Codex; Javier approves scope | 2026-12-14 |
| 7.07 | Assign maintenance owner | D | Javier is process owner; operating maintainer/substitute appointment pending | Codex; Javier approves scope | 2026-12-14 |
| 7.08 | Define incident reporting | D | 03 and records E: private evidence and maintainer review; response window pending | Codex; Javier approves scope | 2026-12-14 |
| 7.09 | Define user feedback collection | D | Private case/issue note without personal data; owner reviews | Codex; Javier approves scope | 2026-12-14 |
| 7.10 | Define periodic quality/cost review | D | records E: monthly review proposed; not scheduled | Codex; Javier approves scope | 2026-12-14 |
| 7.11 | Obtain production launch approval | V | Javier authorised publication of the manual prototype inside Planner; release scope records the limit. Real operational acceptance remains pending under 5.13 and G4 | Javier Martín | 2026-12-14 |

## 8. Evidence-based progress, revision 1.1

| ID | Criterion | State | Evidence / observations, including NA reason | Responsible | Reviewed |
|---|---|---|---|---|---|
| 8.01 | Document viability alternatives and decision | D | 01 G0 and records A: deterministic supervised build | Codex; Javier approves scope | 2026-12-14 |
| 8.02 | Record readiness, resource dependencies, owners and dates | D | 01 inventory; unknown due dates explicit and dependent gates blocked | Codex; Javier approves scope | 2026-12-14 |
| 8.03 | Agree/version prior acceptance before real pilot | P | 01/records B are proposed; owner has not closed criteria, baseline or full cost | Javier Martín | 2026-12-14 |
| 8.04 | Authorise representative input sample with source/date | P | Technical fixtures preserve structure only; real sample pending | Javier Martín | 2026-12-14 |
| 8.05 | Keep acceptance examples separate from tuning | D | Separate reserved technical set after implementation freeze; real business set still pending | Codex; Javier approves scope | 2026-12-14 |
| 8.06 | Separate rules, rubric, expert review and critical errors | D | 01 and evaluation: technical assertions distinct from owner judgement | Codex; Javier approves scope | 2026-12-14 |
| 8.07 | Link failure families to bounded changes/version/regression | D | records E and development corrections; budget for live operation unagreed | Codex; Javier approves scope | 2026-12-14 |
| 8.08 | Test controls as effective/manual/unavailable | PR | Local native access/revision/idempotence and browser confirmation; real identity pending | Codex; Javier approves scope | 2026-12-14 |
| 8.09 | Complete applicable C01–C09 continuity | PR | records C: fictional local software evidence; real G3 protocol remains pending | Codex; Javier approves scope | 2026-12-14 |
| 8.10 | Separate package, installation and validated use states | D | records D and evaluation; no equivalence claimed | Codex; Javier approves scope | 2026-12-14 |
| 8.11 | Compare person and agent in parallel on same rubric | P | No authorised representative real parallel pilot | Javier Martín | 2026-12-14 |
| 8.12 | Measure full work and total cost per correct result | P | Human minutes, omissions, maintenance and installation amortisation unmeasured | Javier Martín | 2026-12-14 |
| 8.13 | Record bounded acceptance/adjustment/insufficient-evidence decision | D | records D: evidence insufficient for real operational acceptance | Codex; Javier approves scope | 2026-12-14 |
| 8.14 | Plan open cases, training, substitute and gradual transition | D | 03 and records D: existing manual route retained; training/substitute pending | Codex; Javier approves scope | 2026-12-14 |
| 8.15 | Set quality, omission, cost review and ownership | D | records E: proposed review and stop thresholds; no live alert schedule | Codex; Javier approves scope | 2026-12-14 |
| 8.16 | Review corrections, regression and rollback before change | D | records E and 03: no expanded autonomy; preserve open native cases | Codex; Javier approves scope | 2026-12-14 |

## 9. Decision records and remaining work

A initial sheet, B acceptance contract, C evaluation and continuity, D use/launch act, E operation/change record are completed to their actual scope in [records](records.md). Owner: Javier Martín. Limited prototype-publication approval: 2026-12-14, [release scope](release-2026-12-14.md). Real installation, representative sample, manual baseline, cost/utility thresholds, training, maintenance substitute and operational acceptance remain pending. The prototype removes no human review and changes no live permission or schedule.
