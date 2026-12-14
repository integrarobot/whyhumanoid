# Integrator selection: evaluation record

Version 0.1.0. Reviewed 2026-12-14. Technical reviewer: Codex. Process acceptance owner: Javier Martín, pending. Scope: actual local software/browser/API execution with fictional providers, identities and cases. This is not a production installation or a real accepted pilot.

## Partitions, expected results and critical errors

Development: inspection in France, fictional offers and local native accounts. Core and browser expectations exercise task/territory/platform rules, explicit unknowns, source attribution and permission-bound persistence. Early development runs exposed accessible-label selection, mobile control overflow and test-harness navigation/acknowledgement timing issues. These were corrected before the final reserved check. API development assertions were aligned with the existing credential-bound replay and 403 access contract; server permissions were not changed.

Reserved technical set: `tools/fixtures/integrator-selection/reserved-v1.json`, 20 separate fictional Spanish warehouse palletising cases, with expected counts and reasons recorded before execution. [Freeze](technical-freeze.json) records implementation and fixture hashes before the first run. [First-run results](technical-results.json) retain expected/observed results, severity and attempts. All 20 passed on the first reserved run; zero critical failures. They were not used to adjust the implementation. Future CI executions are regression of already exposed cases, not new independent acceptance.

These expected outcomes were specified by the builder and checked deterministically. There is no independent expert validation of real procurement usefulness. The owner-agreed business sample, manual reference and prior acceptance contract remain pending. A representative real pilot cannot be inferred from these technical results or their average.

## Recorded verification

| Check | Result | Practical limit |
|---|---|---|
| Core, native Planner, existing intake/access, Integrators, decision/evidence review and CSP unit/regression suites | 121 tests passed | Local code and fictional cases; not a live-account audit |
| Reserved technical partition | 20/20 passed, zero critical failures | Separate fictional set, now available only as regression |
| Integrators → existing/new Planner case → confirmation → native candidate options | Passed in browser | No case write before confirmation; normal create-case form retained |
| Lost acknowledgement after actual local transaction commit | Reload reconciled saved signature without another draft | Browser interruption plus real local native transaction, no production outage claim |
| Repeated confirmation and native operation replay | No duplicate options | New session rereads the saved case; retry key remains credential-bound |
| New browser context and changed catalogue source snapshot | Saved proposals reopened; stale evidence required a fresh review | Original external pages are not automatically reread |
| Inaccessible case, inactive planning access and stale revision | Denied with no unauthorised draft | Existing native access contract unchanged |
| Desktop/mobile | No page overflow at 1440, 390 and 320 px on public selector and Planner | Local Chromium, not an all-browser/device certification |
| Public-data guard and generated pages/app/site parity | Passed locally | Rechecked after staging; CI status belongs to the draft PR |
| CSP contract and browser flow | Existing policy used; no policy relaxation/new inline hash | Real Cloudflare installation not changed |
| Specific execution and lifecycle diagrams | Visually inspected for logo, colours, actual typography and clipping | Engineering SVG artifacts, not publication receipts |

[Browser result](browser-results.json) records 21 completed checks with no JavaScript errors. Detailed screenshots, development output and raw source snapshots are retained in the canonical project's local dated output/raw folders, outside Git. Only non-sensitive fictional summaries are in this package. The browser test is `tools/verify-integrator-selection.mjs`; native API coverage is `server/test/planner-integrator-selection.test.js`.

## Current published-catalogue observation

For the fictional 12 kg indoor palletising brief with España, the published 68-provider snapshot dated 2026-12-11T17:06:43.795Z produces zero candidates. Motion1 has relevant recorded task evidence but lacks established Spanish service coverage in this selector's inputs. The other records do not supply the exact task/territory evidence required. This is a catalogue-evidence limitation, not proof that no company can perform the task. The result correctly abstains, shows the gaps and proposes investigating a dedicated palletising cell or cobot. No ANIMA recommendation was imported to make the output non-empty.

## Work, cost and real acceptance still unknown

Unique real business cases: zero. Real production identities checked: zero. Model calls: zero. Human review/preparation/correction minutes, installation amortisation, hosting and maintenance costs: not measured. No savings, accepted output rate, production success or return on investment is stated.

Pending before G3/G4: authorised actual account/environment and feature-flag verification; original-page review in a bounded real scope; owner-approved sample, rubric, manual baseline, cost ceiling and utility threshold; same-case parallel comparison; maintenance/substitute appointment, training, retention review and signed bounded operating decision. No production deployment or removal of manual supervision is part of this draft.
